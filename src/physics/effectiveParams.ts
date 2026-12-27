// BowlingLab V20 — Single Authoritative Effective Parameter Resolution & Sampling
// Fixes Critical Defect 1 permanently:
//   1. Single source of truth for resolving Base -> Preset -> Pitch Condition -> User Overrides -> Fault Model
//   2. Uncertainty sampling centers strictly around the EFFECTIVE user-selected parameters
//   3. Zero hardcoded baseline overwrites (ma=0.4577, mh=0.17, ball=0.1575, eta=0.92, etc.)
//   4. Explicit zeroUncertainty mode reproduces deterministic single-delivery physics identically.

import {
  ConfigKey,
  DeliveryPresetId,
  FaultModel,
  NOMINAL_FAULTS,
  PitchConditionId,
  SimulationParams,
  UncertaintyConfig,
} from '../types/domain';
import { BASE_CONFIG_PARAMS, DELIVERY_PRESETS } from './configs';

export interface PitchConditionSpec {
  id: PitchConditionId;
  label: string;
  description: string;
  cor: number;
  mu: number;
  uncertaintyNote: string;
  provenance: 'ASSUMED';
  baseColorHex: string;
  crackOpacity: number;
  grassTintOpacity: number;
  roughness: number;
  dustOnBounce: number;
}

export const PITCH_CONDITIONS: Record<PitchConditionId, PitchConditionSpec> = {
  balanced: {
    id: 'balanced',
    label: 'Balanced Pitch',
    description: 'Standard rolled turf baseline (matches V17–V19 benchmark restitution & friction).',
    cor: 0.55,
    mu: 0.32,
    uncertaintyNote: 'Nominal assumption: e = 0.55 ± 0.04, μ = 0.32 ± 0.05.',
    provenance: 'ASSUMED',
    baseColorHex: '#cbb389',
    crackOpacity: 0.16,
    grassTintOpacity: 0.18,
    roughness: 0.86,
    dustOnBounce: 0.25,
  },
  green: {
    id: 'green',
    label: 'Green Seamer',
    description: 'Fresh live grass covering on clay: higher seam grip and skiddier bounce.',
    cor: 0.58,
    mu: 0.38,
    uncertaintyNote: 'Estimated assumption for live-grass surface (not field-measured).',
    provenance: 'ASSUMED',
    baseColorHex: '#a5ad78',
    crackOpacity: 0.05,
    grassTintOpacity: 0.62,
    roughness: 0.82,
    dustOnBounce: 0.08,
  },
  dry: {
    id: 'dry',
    label: 'Dry Pitch',
    description: 'Sun-baked dry clay with hairline cracks; moderate wear and grip.',
    cor: 0.52,
    mu: 0.36,
    uncertaintyNote: 'Estimated assumption for baked clay surface (not field-measured).',
    provenance: 'ASSUMED',
    baseColorHex: '#d3be94',
    crackOpacity: 0.42,
    grassTintOpacity: 0.06,
    roughness: 0.90,
    dustOnBounce: 0.48,
  },
  hard: {
    id: 'hard',
    label: 'Hard & Bouncy',
    description: 'Compacted fast pitch (e.g. drop-in pace strip): higher restitution & pace retention.',
    cor: 0.64,
    mu: 0.27,
    uncertaintyNote: 'Estimated assumption for compacted pace wicket (not field-measured).',
    provenance: 'ASSUMED',
    baseColorHex: '#c9b48f',
    crackOpacity: 0.20,
    grassTintOpacity: 0.12,
    roughness: 0.78,
    dustOnBounce: 0.18,
  },
  dusty: {
    id: 'dusty',
    label: 'Dusty Turner',
    description: 'Abrasive broken top layer: lower restitution, strong tangential friction for spin grip.',
    cor: 0.47,
    mu: 0.46,
    uncertaintyNote: 'Estimated assumption for worn subcontinental surface (not field-measured).',
    provenance: 'ASSUMED',
    baseColorHex: '#ccb081',
    crackOpacity: 0.60,
    grassTintOpacity: 0.02,
    roughness: 0.96,
    dustOnBounce: 0.85,
  },
  damp: {
    id: 'damp',
    label: 'Damp / Slow',
    description: 'Moisture-heavy surface: damped vertical rebound and sluggish pace off the deck.',
    cor: 0.43,
    mu: 0.34,
    uncertaintyNote: 'Estimated assumption for damp turf (not field-measured).',
    provenance: 'ASSUMED',
    baseColorHex: '#928362',
    crackOpacity: 0.08,
    grassTintOpacity: 0.26,
    roughness: 0.68,
    dustOnBounce: 0.04,
  },
};

export interface EffectiveParamsInput {
  configKey: ConfigKey;
  presetId?: DeliveryPresetId;
  pitchCondition?: PitchConditionId;
  userOverrides?: Partial<SimulationParams>;
  faultModel?: Partial<FaultModel>;
}

/**
 * Authoritative parameter resolution order:
 *   1. Base configuration (BASE_CONFIG_PARAMS[configKey])
 *   2. Selected delivery preset (if provided)
 *   3. Pitch condition cor/mu (if provided)
 *   4. User-defined overrides (every supplied numeric/enum field wins cleanly)
 *   5. Explicit physical fault model (applied cleanly on top without hiding user values)
 */
export function resolveEffectiveParams(input: EffectiveParamsInput): {
  params: SimulationParams;
  faultModel: FaultModel;
} {
  const base = BASE_CONFIG_PARAMS[input.configKey];
  const preset = input.presetId ? DELIVERY_PRESETS[input.presetId]?.overrides : undefined;
  const pitch = input.pitchCondition ? PITCH_CONDITIONS[input.pitchCondition] : undefined;

  const merged: SimulationParams = {
    ...base,
    ...(preset ?? {}),
    ...(pitch ? { cor: pitch.cor, mu: pitch.mu } : {}),
    ...(input.userOverrides ?? {}),
  };

  const faultModel: FaultModel = { ...NOMINAL_FAULTS, ...(input.faultModel ?? {}) };

  const effective: SimulationParams = {
    ...merged,
    retention: faultModel.gripWear ? Math.min(merged.retention, 210) : merged.retention,
    grip: faultModel.gripWear ? Math.min(merged.grip, 0.42) : merged.grip,
    current: faultModel.motorThermalDerate ? merged.current * 0.82 : merged.current,
    delaySense: merged.delaySense + Math.max(0, faultModel.extraSensorLagMs),
    noise: merged.noise * Math.max(0, faultModel.encoderNoiseMult),
  };

  return { params: effective, faultModel };
}

export interface UncertaintyRandomDraws {
  rMa: number;
  rMh: number;
  rMt: number;
  rBall: number;
  rLag: number;
  rJit: number;
  rFlick: number;
  rRet: number;
  rLev: number;
  rEta: number;
  rGrip: number;
  rYaw: number;
  rCd: number;
  rCor: number;
  rMu: number;
  rWindX: number;
  rWindY: number;
  rSpin: number;
}

/**
 * Samples uncertainty strictly around the EFFECTIVE parameters.
 * When zeroUncertainty === true, returns an exact copy of `effective` (zero random drift).
 */
export function sampleUncertainParams(
  effective: SimulationParams,
  unc: UncertaintyConfig,
  d: UncertaintyRandomDraws,
  zeroUncertainty: boolean
): SimulationParams {
  if (zeroUncertainty) {
    return { ...effective };
  }

  return {
    ...effective,
    ma: Math.max(0.05, effective.ma * (1 + (unc.armMassPct / 100) * d.rMa)),
    mh: Math.max(0.02, effective.mh * (1 + (unc.wristMassPct / 100) * d.rMh)),
    mt: Math.max(0.005, effective.mt * (1 + (unc.thumbMassPct / 100) * d.rMt)),
    ball: Math.max(0.08, effective.ball + unc.ballMassRangeKg * d.rBall),
    lag: Math.max(0.05, effective.lag + unc.lagRangeMs * d.rLag),
    jitter: effective.jitter + unc.jitterRangeMs * d.rJit,
    flick: effective.flick + unc.flickRangeMs * d.rFlick,
    retention: Math.max(20, effective.retention + unc.retentionRangeN * d.rRet),
    lever: Math.max(0.5, effective.lever + unc.leverRangeMm * d.rLev),
    eta: Math.min(0.995, Math.max(0.45, effective.eta + unc.etaRange * d.rEta)),
    grip: Math.max(0.05, effective.grip + unc.gripRange * d.rGrip),
    aimYawDeg: effective.aimYawDeg + unc.aimYawDegRange * d.rYaw,
    cd: Math.max(0, effective.cd + unc.cdRange * d.rCd),
    cor: Math.min(0.98, Math.max(0.1, effective.cor + unc.corRange * d.rCor)),
    mu: Math.min(0.95, Math.max(0.05, effective.mu + unc.muRange * d.rMu)),
    windX: effective.windX + unc.windXRangeMs * d.rWindX,
    windY: effective.windY + unc.windRangeMs * d.rWindY,
    spin: effective.spin + unc.spinRangeRadS * d.rSpin,
  };
}
