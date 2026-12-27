// BowlingLab V20 — Authoritative Full-Delivery Simulation Orchestrator
// Single entry point shared across Simulation, Machine, Engineering, Research, Compare & Over Runner.

import { simulateFlight3D } from '../aerodynamics/flight3d';
import { simulateWicket5Body } from '../contact/wicket5Body';
import { runForwardDynamics } from '../dynamics/forwardDynamics';
import { computeStructuralValidation } from '../structural/structuralAudit';
import {
  ConfigKey,
  ControllerId,
  DeliveryPresetId,
  FaultModel,
  PitchConditionId,
  SimulationParams,
  SimulationResult,
} from '../types/domain';
import { evaluateDeliveryAcceptance } from './acceptance';
import { resolveEffectiveParams } from './effectiveParams';
import { plannedLandingX } from './configs';

export function simulateDelivery(
  configKey: ConfigKey,
  overrides: Partial<SimulationParams> = {},
  options: {
    controllerId?: ControllerId;
    faultModel?: Partial<FaultModel>;
    presetId?: DeliveryPresetId;
    pitchCondition?: PitchConditionId;
    dt?: number;
    targetX?: number;
    targetY?: number;
    targetRadiusM?: number;
  } = {}
): SimulationResult {
  const { params: effParams, faultModel: effFaults } = resolveEffectiveParams({
    configKey,
    presetId: options.presetId,
    pitchCondition: options.pitchCondition,
    userOverrides: overrides,
    faultModel: options.faultModel,
  });

  const dyn = runForwardDynamics(configKey, effParams, {
    controllerId: options.controllerId,
    faultModel: effFaults,
    dt: options.dt ?? 0.0001,
    thin: false,
    preResolved: true,
  } as Parameters<typeof runForwardDynamics>[2]);

  const fl = simulateFlight3D(dyn.out, dyn.p);
  const wicket = simulateWicket5Body(fl.endState, dyn.p.ball);
  const structural = computeStructuralValidation(dyn);
  const acceptance = evaluateDeliveryAcceptance({
    isLiteratureReference: dyn.isLiteratureReference,
    out: dyn.out,
    reason: dyn.reason,
    stats: dyn.stats,
    p: dyn.p,
    bouncePoint: fl.bouncePoint,
    wicketHit: wicket.anyHit,
    targetX: options.targetX ?? plannedLandingX(options.presetId),
    targetY: options.targetY,
    targetRadiusM: options.targetRadiusM,
  });

  const warnings: { level: 'ok' | 'warn' | 'err'; text: string }[] = [];
  if (dyn.isLiteratureReference) {
    warnings.push({
      level: 'warn',
      text: 'Config C displays the published HIJ 2021 spring-machine reference speed (128.75 km/h). Spring dynamics are NOT solved and no simulated PASS is awarded.',
    });
  } else {
    for (const reason of acceptance.failureReasons) {
      warnings.push({ level: 'err', text: reason });
    }
    for (const st of dyn.stats) {
      if (st.feasibility === 'INFEASIBLE') {
        warnings.push({ level: 'err', text: `${st.name} (${st.model}): ${st.feasibilityReason}` });
      } else if (st.feasibility === 'MARGINAL') {
        warnings.push({ level: 'warn', text: `${st.name} (${st.model}): ${st.feasibilityReason}` });
      }
    }
    if (dyn.energyResidualPct > 1.0) {
      warnings.push({ level: 'warn', text: `Energy balance residual ${dyn.energyResidualPct.toFixed(3)}% exceeds 1% threshold.` });
    }
    if (!dyn.massMatrixSymmetric || !dyn.massMatrixPD) {
      warnings.push({ level: 'err', text: 'Mass matrix symmetry or positive-definiteness check failed.' });
    }
    if (dyn.p.seamSwingCoeff > 0 && Math.abs(dyn.p.seamAngleDeg) > 0) {
      warnings.push({
        level: 'warn',
        text: `Empirical lateral seam swing active (C_seam=${dyn.p.seamSwingCoeff.toFixed(2)}, seam=${dyn.p.seamAngleDeg.toFixed(0)}°).`,
      });
    }
    if (Math.hypot(dyn.p.windX, dyn.p.windY) > 0.1) {
      warnings.push({
        level: 'warn',
        text: `Ambient wind active: (${dyn.p.windX.toFixed(1)}, ${dyn.p.windY.toFixed(1)}) m/s.`,
      });
    }
    if (warnings.length === 0) {
      warnings.push({
        level: 'ok',
        text: `Release criteria satisfied (${dyn.out?.speed.toFixed(2)} km/h, ${dyn.out?.angle.toFixed(2)}°, 0 ms clip, energy err ${dyn.energyResidualPct.toFixed(4)}%).`,
      });
    }
  }

  return {
    ...dyn,
    flight: fl.samples,
    predictedFlight: fl.predictedSamples,
    bouncePoint: fl.bouncePoint,
    stumpPlaneCrossing: fl.stumpPlaneCrossing,
    wicket,
    structural,
    acceptance,
    warnings,
  };
}
