// BowlingLab V22 — Unified Immutable Active Delivery Record & Zero-Recompute Replay
// Solves V21 Bug 1 architecturally:
//   - Every delivery record stores complete provenance, parameters, sampled inputs, SHA-256 load &
//     structural identities, dynamics/flight/wicket histories, motor feasibility, and acceptance.
//   - Simulation, Engineering, Machine, Graphs, Reports, ANSYS CSV & JSON exports ALL read this
//     exact same immutable record when viewing or replaying a delivery!

import {
  ACCEPTANCE_REVISION,
  CAD_REVISION,
  ConfigKey,
  ControllerId,
  DeliveryPresetId,
  FaultModel,
  PitchConditionId,
  RecordedDelivery,
  RecordedDeliverySampledInputs,
  SimulationParams,
  SimulationResult,
  SOLVER_VERSION,
} from '../types/domain';
import { generateUuid } from '../validation/snapshotManager';
import { computeStructuralAnalysisIdentity } from '../validation/structuralIdentity';

function deepFreeze<T>(obj: T): T {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Object.isFrozen(obj)) return obj;
  Object.freeze(obj);
  for (const key of Object.keys(obj as Record<string, unknown>)) {
    deepFreeze((obj as Record<string, unknown>)[key]);
  }
  return obj;
}

export function createRecordedDelivery(args: {
  overId: string | null;
  experimentId?: string;
  ballNumber: number;
  presetId: DeliveryPresetId;
  configKey: ConfigKey;
  controllerId: ControllerId;
  pitchCondition: PitchConditionId;
  faultModel: FaultModel;
  inputParameters?: Partial<SimulationParams>;
  effectiveParams: SimulationParams;
  sampledInputs: RecordedDeliverySampledInputs;
  seed?: number;
  dt: number;
  isReplaySource?: boolean;
  result: SimulationResult;
}): RecordedDelivery {
  const structId = computeStructuralAnalysisIdentity(args.result);
  const rec: RecordedDelivery = {
    deliveryId: `DLV-${generateUuid().slice(0, 12)}`,
    experimentId: args.experimentId ?? `EXP-${generateUuid().slice(0, 10)}`,
    overId: args.overId,
    ballNumber: args.ballNumber,
    presetId: args.presetId,
    configKey: args.configKey,
    controllerId: args.controllerId,
    controllerRevision: `${args.controllerId}@v22.0`,
    solverVersion: SOLVER_VERSION,
    cadRevision: CAD_REVISION,
    acceptanceRevision: ACCEPTANCE_REVISION,
    pitchCondition: args.pitchCondition,
    faultModel: { ...args.faultModel },
    inputParameters: args.inputParameters ? { ...args.inputParameters } : {},
    effectiveParams: { ...args.effectiveParams },
    sampledInputs: { ...args.sampledInputs },
    seed: args.seed ?? args.sampledInputs.seedUsed,
    dt: args.dt,
    recordedAtIso: new Date().toISOString(),
    loadHistorySha256: structId.loadHistorySha256,
    structuralAnalysisSha256: structId.structuralAnalysisSha256,
    stepGeometrySha256: structId.stepGeometrySha256,
    isReplaySource: args.isReplaySource ?? false,
    result: args.result,
  };
  return deepFreeze(rec);
}

export function verifyRecordedDeliveryIntegrity(a: RecordedDelivery, b: RecordedDelivery): {
  identical: boolean;
  diffs: string[];
} {
  const diffs: string[] = [];
  if (a.deliveryId !== b.deliveryId) diffs.push('deliveryId differs');
  if (a.result.reason !== b.result.reason) diffs.push(`reason: ${a.result.reason} vs ${b.result.reason}`);
  if (a.result.out?.speed !== b.result.out?.speed) diffs.push('release speed differs');
  if (a.result.out?.angle !== b.result.out?.angle) diffs.push('release angle differs');
  if (a.result.bouncePoint?.x !== b.result.bouncePoint?.x) diffs.push('bounce x differs');
  if (a.result.bouncePoint?.y !== b.result.bouncePoint?.y) diffs.push('bounce y differs');
  if (JSON.stringify(a.result.wicket.stumpsHit) !== JSON.stringify(b.result.wicket.stumpsHit)) {
    diffs.push(`stumpsHit: ${a.result.wicket.stumpsHit} vs ${b.result.wicket.stumpsHit}`);
  }
  if (JSON.stringify(a.result.wicket.bailsDislodged) !== JSON.stringify(b.result.wicket.bailsDislodged)) {
    diffs.push('bailsDislodged differs');
  }
  if (a.result.flight.length !== b.result.flight.length) diffs.push('flight sample count differs');
  if (a.result.err !== b.result.err) diffs.push('energy residual differs');
  return { identical: diffs.length === 0, diffs };
}
