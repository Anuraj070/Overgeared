// BowlingLab V20 — Authoritative Deterministic Monte Carlo & Parameter Sweep Engine
// Resolves Critical Defect 1:
//   - Uses resolveEffectiveParams() + sampleUncertainParams() exclusively.
//   - Every user-selected mechanical/actuator/control/aero parameter is preserved and sampled around.
//   - Explicit zeroUncertainty mode reproduces single-delivery deterministic physics identically.
//   - Every batch carries immutable experimentId & canonical inputFingerprint (never rewritten).

import { simulateFlight3D } from '../aerodynamics/flight3d';
import { simulateWicket5Body } from '../contact/wicket5Body';
import { checkControllerFaultCompatibility } from '../controllers/controllerModels';
import { clip, runForwardDynamics } from '../dynamics/forwardDynamics';
import { evaluateDeliveryAcceptance, wilsonConfidenceInterval } from '../physics/acceptance';
import { resolveEffectiveParams, sampleUncertainParams } from '../physics/effectiveParams';
import {
  ConfigKey,
  ControllerId,
  DEFAULT_UNCERTAINTY,
  DeliveryPresetId,
  FaultModel,
  MonteCarloSummary,
  NOMINAL_FAULTS,
  PitchConditionId,
  PracticeRunPoint,
  SimulationParams,
  UncertaintyConfig,
  ZERO_UNCERTAINTY,
} from '../types/domain';

export interface MonteCarloRequest {
  runId: number;
  experimentId: string;
  inputFingerprint: string;
  count: number;
  configKey: ConfigKey;
  controllerId: ControllerId;
  faultModel: FaultModel;
  presetId?: DeliveryPresetId;
  pitchCondition?: PitchConditionId;
  seed: number;
  targetX: number;
  targetY: number;
  targetRadiusM: number;
  uncertainty: UncertaintyConfig;
  zeroUncertainty?: boolean;
  overrides: Partial<SimulationParams>;
  skipFlightForLargeN?: boolean;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function makeHistogram(values: number[], numBins: number): { x0: number; x1: number; count: number }[] {
  if (!values.length) return [];
  let minV = values[0];
  let maxV = values[0];
  for (const v of values) {
    if (v < minV) minV = v;
    if (v > maxV) maxV = v;
  }
  if (Math.abs(maxV - minV) < 1e-6) {
    minV -= 0.5;
    maxV += 0.5;
  }
  const width = (maxV - minV) / numBins;
  const bins = Array.from({ length: numBins }, (_, i) => ({
    x0: minV + i * width,
    x1: minV + (i + 1) * width,
    count: 0,
  }));
  for (const v of values) {
    const idx = Math.min(numBins - 1, Math.max(0, Math.floor((v - minV) / width)));
    bins[idx].count++;
  }
  return bins;
}

export function runMonteCarloBatch(
  req: MonteCarloRequest,
  onProgress?: (summary: MonteCarloSummary, done: boolean) => void,
  shouldCancel?: () => boolean
): MonteCarloSummary {
  const compat = checkControllerFaultCompatibility(req.configKey, req.controllerId, req.faultModel);
  if (!compat.compatible) {
    throw new Error(`Incompatible experiment setup: ${compat.reason}`);
  }
  if (req.configKey === 'C' || req.controllerId === 'published_reference') {
    throw new Error('Monte Carlo simulation is disabled for Config C (published literature reference).');
  }

  const zeroUnc = Boolean(req.zeroUncertainty);
  const unc: UncertaintyConfig = zeroUnc
    ? { ...ZERO_UNCERTAINTY }
    : { ...DEFAULT_UNCERTAINTY, ...req.uncertainty };

  // Authoritative effective parameter resolution (Base -> Preset -> Pitch -> User Overrides -> Fault Model)
  const { params: effectiveBase, faultModel: faults } = resolveEffectiveParams({
    configKey: req.configKey,
    presetId: req.presetId,
    pitchCondition: req.pitchCondition,
    userOverrides: req.overrides,
    faultModel: { ...NOMINAL_FAULTS, ...req.faultModel },
  });

  const tStart = performance.now();
  let seed = req.seed >>> 0;
  let separationSeed = (seed ^ 0x9e3779b9) >>> 0;
  // Deterministic 32-bit LCG (common random numbers across paired runs)
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (2 * seed) / 4294967296 - 1;
  };

  const maxPointsStored = 2500;
  const pointStride = Math.max(1, Math.ceil(req.count / maxPointsStored));
  const points: PracticeRunPoint[] = [];
  const releasedSpeeds: number[] = [];
  const releasedAngles: number[] = [];

  let passed = 0;
  let combined = 0, motor = 0, thermal = 0, fullCycle = 0;
  let releasedCount = 0;
  let retainedCount = 0;
  let speedSum = 0;
  let angleSum = 0;
  let angleSqSum = 0;
  let speedSqSum = 0;
  let earlyCount = 0;
  let clipCount = 0;
  let angleMissCount = 0;
  let speedMissCount = 0;
  let wicketHits = 0;
  let targetHits = 0, deliveryAccepted = 0;

  let trim = 0;
  let fixedSample: SimulationParams | null = null;
  const isSlowCal = req.controllerId === 'slow_calibration';
  const goalAng = effectiveBase.angle;
  const runFlight = !(req.skipFlightForLargeN && req.count >= 5000);

  const buildSummary = (completed: number, finalBuild: boolean): MonteCarloSummary => {
    const elapsedMs = performance.now() - tStart;
    const etaMs = completed > 0 ? Math.max(0, (elapsedMs / completed) * (req.count - completed)) : 0;
    const wilson = wilsonConfidenceInterval(passed, completed);
    const metric = (count: number) => ({ count, ...wilsonConfidenceInterval(count, completed) });
    const meanV = releasedCount > 0 ? speedSum / releasedCount : 0;
    const meanA = releasedCount > 0 ? angleSum / releasedCount : 0;
    const varV = releasedCount > 1 ? Math.max(0, speedSqSum / releasedCount - meanV * meanV) : 0;
    const varA = releasedCount > 1 ? Math.max(0, angleSqSum / releasedCount - meanA * meanA) : 0;

    let medV = meanV, p05V = meanV, p95V = meanV;
    let medA = meanA, p05A = meanA, p95A = meanA;
    let angleHistBins: { x0: number; x1: number; count: number }[] = [];
    let speedHistBins: { x0: number; x1: number; count: number }[] = [];

    if (finalBuild && releasedSpeeds.length > 0) {
      const sV = [...releasedSpeeds].sort((a, b) => a - b);
      const sA = [...releasedAngles].sort((a, b) => a - b);
      medV = percentile(sV, 0.5);
      p05V = percentile(sV, 0.05);
      p95V = percentile(sV, 0.95);
      medA = percentile(sA, 0.5);
      p05A = percentile(sA, 0.05);
      p95A = percentile(sA, 0.95);
      angleHistBins = makeHistogram(releasedAngles, 24);
      speedHistBins = makeHistogram(releasedSpeeds, 24);
    }

    return {
      experimentId: req.experimentId,
      inputFingerprint: req.inputFingerprint,
      configKey: req.configKey,
      controllerId: req.controllerId,
      faultModel: faults,
      zeroUncertainty: zeroUnc,
      seed: req.seed,
      total: req.count,
      completed,
      releasedCount,
      retainedCount,
      passed,
      combined: metric(combined), motor: metric(motor), thermal: metric(thermal), fullCycle: metric(fullCycle), flightEvaluated: runFlight,
      deliveryAcceptance: runFlight ? metric(deliveryAccepted) : null,
      passPct: wilson.pct,
      wilsonLowerPct: wilson.lowerPct,
      wilsonUpperPct: wilson.upperPct,
      exceeds95LowerBound: completed > 0 && metric(combined).lowerPct > 95.0,
      meanSpeedKmh: meanV,
      medianSpeedKmh: medV,
      speedSdKmh: Math.sqrt(varV),
      p05SpeedKmh: p05V,
      p95SpeedKmh: p95V,
      meanAngleDeg: meanA,
      medianAngleDeg: medA,
      angleSdDeg: Math.sqrt(varA),
      p05AngleDeg: p05A,
      p95AngleDeg: p95A,
      earlyCount,
      clipCount,
      angleMissCount,
      speedMissCount,
      wicketHitPct: completed > 0 ? (wicketHits * 100) / completed : 0,
      targetHitPct: completed > 0 ? (targetHits * 100) / completed : 0,
      targetX: req.targetX,
      targetY: req.targetY,
      targetRadiusM: req.targetRadiusM,
      elapsedMs,
      etaMs,
      points: finalBuild ? points : [],
      angleHistBins,
      speedHistBins,
    };
  };

  for (let i = 0; i < req.count; i++) {
    if (shouldCancel && shouldCancel()) {
      return buildSummary(i, true);
    }

    // Consume deterministic random stream in fixed order for paired common random numbers
    const draws = {
      rMa: rand(),
      rMh: rand(),
      rBall: rand(),
      rLag: rand(),
      rJit: rand(),
      rFlick: rand(),
      rRet: rand(),
      rLev: rand(),
      rEta: rand(),
      rGrip: rand(),
      rYaw: rand(),
      rCd: rand(),
      rCor: rand(),
      rWindY: rand(),
      rMt: rand(),
      rMu: rand(),
      rWindX: rand(),
      rSpin: rand(),
    };

    let sampleParams = sampleUncertainParams(effectiveBase, unc, draws, zeroUnc);
    if (faults.sharedTimingDelay && faults.unpredictableSeparationShift && !zeroUnc) {
      separationSeed = (Math.imul(separationSeed, 1664525) + 1013904223) >>> 0;
      sampleParams.separationShiftMs = unc.jitterRangeMs * (2 * separationSeed / 4294967296 - 1);
    }

    if (isSlowCal && !zeroUnc) {
      if (i % 100 === 0 || !fixedSample) {
        fixedSample = { ...sampleParams };
        trim = 0;
      }
      sampleParams = {
        ...sampleParams,
        ma: fixedSample.ma,
        mh: fixedSample.mh,
        mt: fixedSample.mt,
        lag: fixedSample.lag,
        retention: fixedSample.retention,
        lever: fixedSample.lever,
        eta: fixedSample.eta,
        jitter:
          fixedSample.jitter +
          0.075 * (sampleParams.jitter - effectiveBase.jitter) +
          0.001 * (i % 100),
        lead: effectiveBase.lead + trim,
      };
    }

    // Run authoritative forward dynamics with pre-resolved parameters (NO baseline overwrite!)
    const dyn = runForwardDynamics(req.configKey, sampleParams, {
      controllerId: req.controllerId,
      faultModel: faults,
      dt: 0.0001,
      thin: true,
      preResolved: true,
    });

    const o = dyn.out;
    let bouncePoint: { x: number; y: number } | null = null;
    let wicketHit = false;
    if (o && runFlight) {
      const fl = simulateFlight3D(o, dyn.p);
      if (fl.bouncePoint) bouncePoint = { x: fl.bouncePoint.x, y: fl.bouncePoint.y };
      const wk = simulateWicket5Body(fl.endState, dyn.p.ball);
      wicketHit = wk.anyHit;
    }

    const acc = evaluateDeliveryAcceptance({
      isLiteratureReference: false,
      out: o,
      reason: dyn.reason,
      stats: dyn.stats,
      p: dyn.p,
      bouncePoint,
      wicketHit,
      targetX: req.targetX,
      targetY: req.targetY,
      targetRadiusM: req.targetRadiusM,
    });

    if (acc.releaseAccurate) passed++;
    if (acc.overallCombinedAcceptance) combined++;
    if (acc.motorFeasible) motor++;
    if (acc.thermalFeasible) thermal++;
    if (acc.fullCycleFeasible) fullCycle++;
    if (!acc.passClear) earlyCount++;
    if (!acc.passNoPreReleaseClip) clipCount++;
    if (o) {
      releasedCount++;
      speedSum += o.speed;
      angleSum += o.angle;
      speedSqSum += o.speed * o.speed;
      angleSqSum += o.angle * o.angle;
      if (releasedSpeeds.length < 50000) {
        releasedSpeeds.push(o.speed);
        releasedAngles.push(o.angle);
      }
      if (!acc.passAngle) angleMissCount++;
      if (!acc.passVelocity) speedMissCount++;
      if (isSlowCal && !zeroUnc) trim = clip(trim + 0.28 * (o.angle - goalAng), -3, 3);
    } else {
      retainedCount++;
    }

    if (wicketHit) wicketHits++;
    const targetHit =
      bouncePoint !== null &&
      Math.hypot(bouncePoint.x - req.targetX, bouncePoint.y - req.targetY) <= req.targetRadiusM;
    if (targetHit) targetHits++;
    if (targetHit && acc.overallCombinedAcceptance) deliveryAccepted++;

    if (i % pointStride === 0 && points.length < maxPointsStored) {
      points.push({
        i,
        x: bouncePoint ? bouncePoint.x : o ? 19.146 : 0,
        y: bouncePoint ? bouncePoint.y : 0,
        angle: o ? o.angle : 0,
        speed: o ? o.speed : 0,
        timingErrMs: o ? o.timingErrorMs : 0,
        pass: acc.overallCombinedAcceptance,
        bounced: bouncePoint !== null,
        retained: !o,
        reason: dyn.reason,
        clipped: !acc.passNoPreReleaseClip,
        wicketHit,
        targetHit,
      });
    }

    if (onProgress && ((i + 1) % Math.max(10, Math.floor(req.count / 25)) === 0 || i + 1 === req.count)) {
      const done = i + 1 === req.count;
      onProgress(buildSummary(i + 1, done), done);
    }
  }

  return buildSummary(req.count, true);
}
