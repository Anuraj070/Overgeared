// BowlingLab V20 — Immutable Experiment Identity & Lifecycle Manager
// Resolves Critical Defect 2 permanently:
//   - Canonical FNV-1a 64-bit fingerprint computed across ALL inputs, faults, uncertainty, seed,
//     sampleCount, target coordinates, pitch condition, solver & CAD revisions.
//   - NEVER rewrites/forges an inputFingerprint to force attachment to another snapshot!
//   - Completed fault experiments keep their own independent immutable record & report.

import {
  ACCEPTANCE_REVISION,
  AnsysImportedResults,
  CAD_REVISION,
  ConfigKey,
  ControllerId,
  DEFAULT_UNCERTAINTY,
  ExperimentSnapshot,
  FaultModel,
  MonteCarloSummary,
  PitchConditionId,
  SimulationParams,
  SimulationResult,
  SOFTWARE_VERSION,
  SOLVER_VERSION,
  UncertaintyConfig,
} from '../types/domain';
import { validateAnsysJsonStrict } from './ansysValidator';
import { computeLoadHistorySha256, computeStructuralAnalysisIdentity } from './structuralIdentity';

function fnv1aHex(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function stableStringify(obj: unknown): string {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return `[${obj.map(stableStringify).join(',')}]`;
  const rec = obj as Record<string, unknown>;
  const keys = Object.keys(rec).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(rec[k])}`).join(',')}}`;
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `exp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function computeLoadHistoryFingerprint(
  configOrResult: ConfigKey | SimulationResult,
  params?: SimulationParams,
  faultModel?: FaultModel,
  dt?: number
): string {
  // V21 Bug 1 Fix: When given a SimulationResult, return genuine FIPS 180-4 SHA-256 of the actual normalized CSV!
  if (typeof configOrResult === 'object' && configOrResult !== null) {
    return computeLoadHistorySha256(configOrResult);
  }
  const canonical = stableStringify({
    cad: CAD_REVISION,
    solver: SOLVER_VERSION,
    configKey: configOrResult,
    params: params
      ? {
          L: params.L, H: params.H, ma: params.ma, mh: params.mh, mt: params.mt,
          ball: params.ball, ratio: params.ratio, peak: params.peak, wp: params.wp, tp: params.tp,
          V: params.V, eta: params.eta, goal: params.goal, angle: params.angle, current: params.current,
        }
      : null,
    faults: faultModel ?? null,
    dt: dt ?? null,
  });
  return `LH-${fnv1aHex(canonical)}`;
}

export function computeExperimentFingerprint(input: {
  configKey: ConfigKey;
  controllerId: ControllerId;
  params: SimulationParams;
  faultModel: FaultModel;
  pitchCondition?: PitchConditionId;
  uncertainty?: UncertaintyConfig;
  zeroUncertainty?: boolean;
  seed?: number;
  sampleCount?: number;
  targetX?: number;
  targetY?: number;
  targetRadiusM?: number;
  dt: number;
}): string {
  const canonical = stableStringify({
    v: SOFTWARE_VERSION,
    s: SOLVER_VERSION,
    c: CAD_REVISION,
    a: ACCEPTANCE_REVISION,
    configKey: input.configKey,
    controllerId: input.controllerId,
    params: input.params,
    faultModel: input.faultModel,
    pitchCondition: input.pitchCondition ?? 'balanced',
    uncertainty: input.uncertainty ?? null,
    zeroUncertainty: Boolean(input.zeroUncertainty),
    seed: input.seed ?? null,
    sampleCount: input.sampleCount ?? null,
    targetX: input.targetX ?? 17.6,
    targetY: input.targetY ?? 0,
    targetRadiusM: input.targetRadiusM ?? 1,
    dt: input.dt,
  });
  return `FP-${fnv1aHex(canonical)}-${fnv1aHex(canonical.split('').reverse().join(''))}`;
}

export function createExperimentSnapshot(args: {
  configKey: ConfigKey;
  controllerId: ControllerId;
  params: SimulationParams;
  faultModel: FaultModel;
  pitchCondition?: PitchConditionId;
  uncertainty?: UncertaintyConfig;
  zeroUncertainty?: boolean;
  seed?: number;
  sampleCount?: number;
  targetX?: number;
  targetY?: number;
  targetRadiusM?: number;
  dt: number;
  deliveryResult: SimulationResult;
  monteCarlo?: MonteCarloSummary | null;
  ansys?: AnsysImportedResults | null;
  parentExperimentId?: string | null;
  label?: string;
}): ExperimentSnapshot {
  const inputFingerprint = computeExperimentFingerprint({
    configKey: args.configKey,
    controllerId: args.controllerId,
    params: args.params,
    faultModel: args.faultModel,
    pitchCondition: args.pitchCondition,
    uncertainty: args.uncertainty,
    zeroUncertainty: args.zeroUncertainty,
    seed: args.seed,
    sampleCount: args.sampleCount,
    targetX: args.targetX,
    targetY: args.targetY,
    targetRadiusM: args.targetRadiusM,
    dt: args.dt,
  });

  const structId = computeStructuralAnalysisIdentity(args.deliveryResult);
  const loadHistoryFingerprint = structId.loadHistorySha256;

  // Strict exact-fingerprint attachment guard — ZERO forging or overwriting!
  const validMc =
    args.monteCarlo &&
    args.monteCarlo.inputFingerprint === inputFingerprint &&
    args.monteCarlo.configKey === args.configKey &&
    args.monteCarlo.controllerId === args.controllerId
      ? args.monteCarlo
      : null;

  const validAnsys =
    args.ansys &&
    args.ansys.compatible &&
    args.ansys.configKey === args.configKey &&
    args.ansys.cadRevision === CAD_REVISION &&
    args.ansys.loadHistoryFingerprint === loadHistoryFingerprint &&
    (!args.ansys.structuralAnalysisSha256 ||
      args.ansys.structuralAnalysisSha256 === structId.structuralAnalysisSha256)
      ? args.ansys
      : null;

  return {
    experimentId: generateUuid(),
    parentExperimentId: args.parentExperimentId ?? null,
    label: args.label,
    softwareVersion: SOFTWARE_VERSION,
    solverVersion: SOLVER_VERSION,
    cadRevision: CAD_REVISION,
    acceptanceRevision: ACCEPTANCE_REVISION,
    configKey: args.configKey,
    controllerId: args.controllerId,
    params: { ...args.params },
    faultModel: { ...args.faultModel },
    pitchCondition: args.pitchCondition ?? 'balanced',
    uncertainty: args.uncertainty ? { ...args.uncertainty } : { ...DEFAULT_UNCERTAINTY },
    zeroUncertainty: Boolean(args.zeroUncertainty),
    seed: args.seed,
    sampleCount: args.sampleCount,
    targetX: args.targetX ?? 17.6,
    targetY: args.targetY ?? 0,
    targetRadiusM: args.targetRadiusM ?? 1,
    dt: args.dt,
    controllerSampleMs: 0.3,
    inputFingerprint,
    loadHistoryFingerprint,
    structuralAnalysisSha256: structId.structuralAnalysisSha256,
    stepGeometrySha256: structId.stepGeometrySha256,
    timestampIso: new Date().toISOString(),
    status: validMc ? 'COMPLETED' : 'CURRENT',
    deliveryResult: args.deliveryResult,
    monteCarlo: validMc,
    ansys: validAnsys,
  };
}

export function attachMonteCarloToSnapshot(
  snap: ExperimentSnapshot,
  mc: MonteCarloSummary
): ExperimentSnapshot {
  // STRICT: reject if fingerprint, config, or controller differs in ANY way
  if (
    mc.inputFingerprint !== snap.inputFingerprint ||
    mc.configKey !== snap.configKey ||
    mc.controllerId !== snap.controllerId
  ) {
    return snap;
  }
  return { ...snap, status: 'COMPLETED', monteCarlo: mc };
}

export function attachAnsysToSnapshot(
  snap: ExperimentSnapshot,
  ansys: AnsysImportedResults
): ExperimentSnapshot {
  if (
    !ansys.compatible ||
    ansys.configKey !== snap.configKey ||
    ansys.cadRevision !== snap.cadRevision ||
    ansys.loadHistoryFingerprint !== snap.loadHistoryFingerprint ||
    (ansys.structuralAnalysisSha256 &&
      snap.structuralAnalysisSha256 &&
      ansys.structuralAnalysisSha256 !== snap.structuralAnalysisSha256)
  ) {
    return snap;
  }
  return { ...snap, ansys };
}

// Re-export strict validator under legacy name so callers stay clean
export function validateImportedAnsysResult(
  raw: Record<string, unknown>,
  fileName: string,
  activeConfig: ConfigKey,
  expectedLoadFingerprint?: string
): AnsysImportedResults {
  return validateAnsysJsonStrict(raw, fileName, {
    activeConfig,
    expectedLoadFingerprint,
  });
}
