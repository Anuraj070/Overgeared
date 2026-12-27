// BowlingLab V19 — Single Authoritative Acceptance Evaluation Function
// Used identically by single deliveries, Monte Carlo workers, side-by-side comparisons,
// exports, and PDF reports. Never silently relaxes acceptance tolerances.
// Config C (Published Reference) is NEVER awarded a simulated PASS.

import {
  AcceptanceEvaluation,
  MotorSummary,
  ReleaseEvent,
  SimulationParams,
} from '../types/domain';

export function evaluateDeliveryAcceptance(args: {
  isLiteratureReference: boolean;
  out: ReleaseEvent | null;
  reason: string;
  stats: [MotorSummary, MotorSummary, MotorSummary];
  p: SimulationParams;
  bouncePoint: { x: number; y: number } | null;
  wicketHit: boolean;
  targetX?: number;
  targetY?: number;
  targetRadiusM?: number;
}): AcceptanceEvaluation {
  if (args.isLiteratureReference) {
    return {
      isLiteratureReference: true,
      ballReleased: false,
      targetVelocityAchieved: false,
      releaseAccuracyAchieved: false,
      actuatorFeasible: false,
      thermalFeasible: false,
      structurallyVerified: false,
      overallCombinedAcceptance: false,
      passVelocity: false,
      passAngle: false,
      passClear: false,
      passNoPreReleaseClip: false,
      passNoFullCycleClip: false,
      releaseAccurate: false, // NEVER award simulated PASS without a solved spring model!
      motorFeasible: false,
      fullCycleFeasible: false,
      landingAccurate: false,
      wicketHit: args.wicketHit,
      combinedSuccess: false,
      failureReasons: ['Published HIJ 2021 spring-machine reference — not independently simulated.'],
    };
  }

  const vTol = args.p.goal * 0.03; // ±3% of target speed
  const ballReleased = args.out !== null;
  const passVelocity = args.out ? Math.abs(args.out.speed - args.p.goal) <= vTol : false;
  const passAngle = args.out ? Math.abs(args.out.angle - args.p.angle) <= 1.0 : false;
  const passClear = args.reason === 'Gate clear';
  const passNoPreReleaseClip = args.stats.every((s) => s.preReleaseOver === 0);
  const passNoFullCycleClip = args.stats.every((s) => s.over === 0);

  // Official V17/V21 release acceptance criteria (preserved unaltered)
  const releaseAccurate = passVelocity && passAngle && passClear && passNoPreReleaseClip;

  const thermalFeasible = args.stats.every((s) => s.temp <= 95 && s.rms <= s.rated);
  const motorFeasible = args.stats.every(
    (s) => s.feasibility === 'WITHIN_MODELLED_LIMITS' || s.feasibility === 'MARGINAL'
  );
  const fullCycleFeasible =
    releaseAccurate && passNoFullCycleClip && args.stats.every((s) => s.rms <= s.rated);
  // Honestly false until genuine ANSYS FEA results pass strict SHA-256 import validation
  const structurallyVerified = false;

  const tx = args.targetX ?? 17.6;
  const ty = args.targetY ?? 0.0;
  const tr = args.targetRadiusM ?? 1.0;
  const landingAccurate = args.bouncePoint
    ? Math.hypot(args.bouncePoint.x - tx, args.bouncePoint.y - ty) <= tr
    : false;

  const failureReasons: string[] = [];
  if (!args.out) failureReasons.push(`Ball retained (${args.reason})`);
  else {
    if (!passVelocity) failureReasons.push(`Speed ${args.out.speed.toFixed(2)} outside ${args.p.goal.toFixed(1)} ±${vTol.toFixed(2)} km/h`);
    if (!passAngle) failureReasons.push(`Elevation ${args.out.angle.toFixed(2)}° outside ${args.p.angle.toFixed(1)}° ±1.0°`);
    if (!passClear) failureReasons.push(`Premature release: ${args.reason}`);
  }
  if (!passNoPreReleaseClip) failureReasons.push('Pre-release motor torque saturation');
  if (!passNoFullCycleClip && passNoPreReleaseClip) failureReasons.push('Post-release braking saturation');
  if (!thermalFeasible) failureReasons.push('Continuous RMS or steady-state copper temperature exceeded');

  const overallCombinedAcceptance = releaseAccurate && motorFeasible && thermalFeasible;

  return {
    isLiteratureReference: false,
    ballReleased,
    targetVelocityAchieved: passVelocity,
    releaseAccuracyAchieved: releaseAccurate,
    actuatorFeasible: motorFeasible,
    thermalFeasible,
    structurallyVerified,
    overallCombinedAcceptance,
    passVelocity,
    passAngle,
    passClear,
    passNoPreReleaseClip,
    passNoFullCycleClip,
    releaseAccurate,
    motorFeasible,
    fullCycleFeasible,
    landingAccurate,
    wicketHit: args.wicketHit,
    combinedSuccess: overallCombinedAcceptance,
    failureReasons,
  };
}

export function wilsonConfidenceInterval(
  successes: number,
  trials: number,
  z = 1.95996398454
): { pct: number; lowerPct: number; upperPct: number } {
  if (trials <= 0) return { pct: 0, lowerPct: 0, upperPct: 0 };
  const p = successes / trials;
  const z2 = z * z;
  const denom = 1 + z2 / trials;
  const center = (p + z2 / (2 * trials)) / denom;
  const half = (z * Math.sqrt((p * (1 - p) + z2 / (4 * trials)) / trials)) / denom;
  return {
    pct: p * 100,
    lowerPct: Math.max(0, (center - half) * 100),
    upperPct: Math.min(100, (center + half) * 100),
  };
}
