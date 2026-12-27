// BowlingLab V19 — Six Machine Configurations & 10 Calibrated 3D Delivery Presets
// Mechanical configuration is strictly decoupled from controller & fault models.

import {
  ConfigKey,
  ControllerId,
  DeliveryPresetId,
  OverlayFlags,
  SimulationParams,
} from '../types/domain';
import { defaultControllerForConfig } from '../controllers/controllerModels';

export interface ConfigMetadata {
  key: ConfigKey;
  shortName: string;
  fullName: string;
  description: string;
  cadAssembly: 'v26_benchtop' | 'v26_servo';
  shoulderHeightM: number;
  wristGripOffsetM: { x: number; z: number };
  isLiteratureReference: boolean;
  defaultController: ControllerId;
  motors: [string, string, string];
  badge: string;
  color: string;
}

/**
 * Single authoritative shoulder pivot elevation above the playing/floor surface [m].
 * Matches CAD GLB/STEP JOINT_Shoulder T.z:
 *   - Config A benchtop rig (v24_benchtop): 0.55 m
 *   - Configs B–F pedestal servo rigs (v24_servo): 1.45 m
 */
export function shoulderHeightM(configKey: ConfigKey): number {
  return configKey === 'A' ? 0.55 : 1.45;
}

/** Single authoritative thumb-gate hinge offset relative to JOINT_Wrist [m]. */
export function wristGripOffsetM(configKey: ConfigKey): { x: number; z: number } {
  return configKey === 'A' ? { x: 0.046, z: 0.052 } : { x: 0.024, z: 0.052 };
}

export const CONFIG_META: Record<ConfigKey, ConfigMetadata> = {
  A: {
    key: 'A',
    shortName: 'A · Stepper',
    fullName: 'Config A — Original Stepper-Driven Benchtop Machine',
    description: 'V9 320 mm I-beam arm driven by StepperOnline 34HS59-6004D-E1000 (60 V, 3:1). Severely torque-limited under a 125 km/h command (~8.10 km/h actual).',
    cadAssembly: 'v26_benchtop',
    shoulderHeightM: 0.55,
    wristGripOffsetM: { x: 0.046, z: 0.052 },
    isLiteratureReference: false,
    defaultController: defaultControllerForConfig('A'),
    motors: ['34HS59-6004D-E1000', 'HG-KR43', 'HG-KR13'],
    badge: 'OVERLOADED BASELINE',
    color: '#F87171',
  },
  B: {
    key: 'B',
    shortName: 'B · Servo',
    fullName: 'Config B — Optimised Servo-Driven Machine',
    description: '710 mm hollow Al 6061-T6 tube driven by Mitsubishi HG-JR703 (7.0 kW, 6:1), HG-KR43 wrist, HG-KR13 thumb gate (~124.89 km/h nominal).',
    cadAssembly: 'v26_servo',
    shoulderHeightM: 1.45,
    wristGripOffsetM: { x: 0.024, z: 0.052 },
    isLiteratureReference: false,
    defaultController: defaultControllerForConfig('B'),
    motors: ['HG-JR703', 'HG-KR43', 'HG-KR13'],
    badge: 'SERVO OPTIMISED',
    color: '#38BDF8',
  },
  C: {
    key: 'C',
    shortName: 'C · Paper Ref',
    fullName: 'Config C — HIJ 2021 Spring-Machine Published Reference',
    description: 'Published 80 mph (128.75 km/h) spring-driven reference from Bickramdass, Persad & Loutan Jr. (HIJ 2021, DOI: 10.28991/HIJ-2021-02-02-04). Launch trajectory only — NOT an independently simulated PASS.',
    cadAssembly: 'v26_servo',
    shoulderHeightM: 1.45,
    wristGripOffsetM: { x: 0.024, z: 0.052 },
    isLiteratureReference: true,
    defaultController: defaultControllerForConfig('C'),
    motors: ['Published Spring Ref', 'N/A', 'N/A'],
    badge: 'PUBLISHED REFERENCE',
    color: '#FBBF24',
  },
  D: {
    key: 'D',
    shortName: 'D · V16 Delayed',
    fullName: 'Config D — Corrected V16 Open-Timing Mechanism',
    description: 'Upgraded HG-KR23 gate motor (2.2 N·m peak) + 1.45× pocket retention. Nominal 125.21 km/h, drops to ~19.9% pass under ±2 ms release jitter.',
    cadAssembly: 'v26_servo',
    shoulderHeightM: 1.45,
    wristGripOffsetM: { x: 0.024, z: 0.052 },
    isLiteratureReference: false,
    defaultController: defaultControllerForConfig('D'),
    motors: ['HG-JR703', 'HG-KR43', 'HG-KR23'],
    badge: 'OPEN TIMING (~20%)',
    color: '#FBBF24',
  },
  E: {
    key: 'E',
    shortName: 'E · Local PD',
    fullName: 'Config E — Independent Local Encoder PD Feedback',
    description: '0.30 ms local optical encoder loop on isolated clock correcting upstream ±2 ms delay (125.22 km/h nominal).',
    cadAssembly: 'v26_servo',
    shoulderHeightM: 1.45,
    wristGripOffsetM: { x: 0.024, z: 0.052 },
    isLiteratureReference: false,
    defaultController: defaultControllerForConfig('E'),
    motors: ['HG-JR703', 'HG-KR43', 'HG-KR23'],
    badge: 'LOCAL ENCODER PD',
    color: '#34D399',
  },
  F: {
    key: 'F',
    shortName: 'F · Predictive',
    fullName: 'Config F — Constrained Local Scalar Predictive Release',
    description: 'Adds 4 ms scalar receding-horizon gate correction on local clock (gain 35 N·m/rad, 125.23 km/h nominal). Fails honestly under shared delay or separation shift.',
    cadAssembly: 'v26_servo',
    shoulderHeightM: 1.45,
    wristGripOffsetM: { x: 0.024, z: 0.052 },
    isLiteratureReference: false,
    defaultController: defaultControllerForConfig('F'),
    motors: ['HG-JR703', 'HG-KR43', 'HG-KR23'],
    badge: 'SCALAR PREDICTIVE',
    color: '#2DD4BF',
  },
};

export const COMMON_DEFAULTS: Omit<SimulationParams, 'L' | 'H' | 'ma' | 'mh' | 'mt' | 'ratio' | 'peak' | 'wp' | 'tp' | 'V'> = {
  jitter: 0,
  gateGain: 25,
  noise: 0,
  delaySense: 0,
  lag: 1,
  lever: 4,
  retention: 300,
  goal: 125,
  angle: -3,
  spin: -450,
  sidespin: 0,
  rifleSpin: 0,
  seamAngleDeg: 0,
  aimYawDeg: 0,
  windX: 0,
  windY: 0,
  surfaceCondition: 'standard',
  ball: 0.16,
  grip: 0.65,
  pre: 81,
  lead: 0,
  flick: 0,
  spring: 0.045,
  eta: 0.92,
  cycle: 6,
  cor: 0.55,
  mu: 0.32,
  gain: 1,
  mode: 0,
  cd: 0.45,
  lift: 0.6,
  seamSwingCoeff: 0,
  damping: 1,
  current: 100,
  gravity: 9.81,
  gearBacklashDeg: 0,
};

const SERVO_ARM_MASS = Math.PI * (0.02 ** 2 - 0.018 ** 2) * 0.71 * 2700;

export const BASE_CONFIG_PARAMS: Record<ConfigKey, SimulationParams> = {
  A: {
    ...COMMON_DEFAULTS,
    L: 0.32,
    H: 0.09,
    ma: 2.187,
    mh: 0.815,
    mt: 0.143,
    ratio: 3,
    peak: 6.3,
    wp: 2.0,
    tp: 0.45,
    V: 60,
    lead: 0,
  },
  B: {
    ...COMMON_DEFAULTS,
    L: 0.71,
    H: 0.09,
    ma: SERVO_ARM_MASS,
    mh: 0.17,
    mt: 0.032805,
    ratio: 6,
    peak: 66.8,
    wp: 4.5,
    tp: 1.1,
    V: 200,
    lead: -3.5,
  },
  C: {
    ...COMMON_DEFAULTS,
    L: 0.71,
    H: 0.09,
    ma: SERVO_ARM_MASS,
    mh: 0.17,
    mt: 0.032805,
    ratio: 6,
    peak: 66.8,
    wp: 4.5,
    tp: 1.1,
    V: 200,
    goal: 128.74752,
    angle: -7.97,
    spin: -250,
    lead: 0,
  },
  D: {
    ...COMMON_DEFAULTS,
    L: 0.71,
    H: 0.09,
    ma: SERVO_ARM_MASS,
    mh: 0.17,
    mt: 0.032805,
    ratio: 6,
    peak: 66.8,
    wp: 4.5,
    tp: 2.2,
    V: 200,
    lead: 1.95,
  },
  E: {
    ...COMMON_DEFAULTS,
    L: 0.71,
    H: 0.09,
    ma: SERVO_ARM_MASS,
    mh: 0.17,
    mt: 0.032805,
    ratio: 6,
    peak: 66.8,
    wp: 4.5,
    tp: 2.2,
    V: 200,
    lead: 2.1,
    delaySense: 0.15,
    noise: 0.02005352283,
  },
  F: {
    ...COMMON_DEFAULTS,
    L: 0.71,
    H: 0.09,
    ma: SERVO_ARM_MASS,
    mh: 0.17,
    mt: 0.032805,
    ratio: 6,
    peak: 66.8,
    wp: 4.5,
    tp: 2.2,
    V: 200,
    lead: 2.55,
    delaySense: 0.15,
    noise: 0.02005352283,
    gateGain: 35,
  },
};

export interface DeliveryPreset {
  id: DeliveryPresetId;
  label: string;
  description: string;
  aerodynamicNote: string;
  overrides: Partial<SimulationParams>;
}

export const DELIVERY_PRESETS: Record<DeliveryPresetId, DeliveryPreset> = {
  v17_nominal: {
    id: 'v17_nominal',
    label: 'V17/V18 Nominal (−3°)',
    description: 'Exact benchmark baseline: 125 km/h at −3.0° elevation, −450 rad/s backspin (pitches full ~17.6 m).',
    aerodynamicNote: 'Zero wind, standard leather, neutral seam (C_seam = 0).',
    overrides: { goal: 125, angle: -3.0, spin: -450, sidespin: 0, rifleSpin: 0, seamAngleDeg: 0, seamSwingCoeff: 0, aimYawDeg: 0, windX: 0, windY: 0, surfaceCondition: 'standard' },
  },
  good_length: {
    id: 'good_length',
    label: 'Good Length (~13.8 m)',
    description: '125 km/h fast seam delivery at −6.0° pitching in the cricket good-length corridor.',
    aerodynamicNote: 'Pure drag + backspin Magnus lift; neutral seam.',
    overrides: { goal: 125, angle: -6.0, spin: -440, sidespin: 0, rifleSpin: 0, seamAngleDeg: 0, seamSwingCoeff: 0, aimYawDeg: 0 },
  },
  full_length: {
    id: 'full_length',
    label: 'Full Length (~15.7 m)',
    description: '125 km/h pitched fuller at −4.4° elevation to draw a front-foot drive.',
    aerodynamicNote: 'Pure drag + backspin Magnus lift; neutral seam.',
    overrides: { goal: 125, angle: -4.4, spin: -420, sidespin: 0, rifleSpin: 0, seamAngleDeg: 0, seamSwingCoeff: 0, aimYawDeg: 0 },
  },
  yorker: {
    id: 'yorker',
    label: 'Yorker (~18.7 m)',
    description: '128 km/h flat release (−2.7°) pitching inside the batter popping crease.',
    aerodynamicNote: 'Calibrated strictly via physical speed & angle.',
    overrides: { goal: 128, angle: -2.7, spin: -380, sidespin: 0, rifleSpin: 0, seamAngleDeg: 0, seamSwingCoeff: 0, aimYawDeg: 0 },
  },
  short_pitched: {
    id: 'short_pitched',
    label: 'Short Pitched (~12.1 m)',
    description: '125 km/h steep release (−7.8°) pitching short for back-foot bounce.',
    aerodynamicNote: 'Steeper downward angle; bounce governed by e = 0.55.',
    overrides: { goal: 125, angle: -7.8, spin: -460, sidespin: 0, rifleSpin: 0, seamAngleDeg: 0, seamSwingCoeff: 0, aimYawDeg: 0 },
  },
  bouncer: {
    id: 'bouncer',
    label: 'Bouncer (~10.8 m)',
    description: '130 km/h steep release (−9.5°) rising sharply over the stumps.',
    aerodynamicNote: 'High shoulder torque demand — inspect Actuator Dashboard.',
    overrides: { goal: 130, angle: -9.5, spin: -480, sidespin: 0, rifleSpin: 0, seamAngleDeg: 0, seamSwingCoeff: 0, aimYawDeg: 0 },
  },
  inswing: {
    id: 'inswing',
    label: 'Inswing (Empirical Seam)',
    description: '124 km/h new-ball delivery (−4.1°) with +18° angled seam swinging into leg/middle.',
    aerodynamicNote: 'EMPIRICAL SEAM MODEL (C_seam = 0.16, new_shine); clearly labelled assumption.',
    overrides: { goal: 124, angle: -4.1, spin: -420, sidespin: 0, rifleSpin: 25, seamAngleDeg: 18, seamSwingCoeff: 0.16, aimYawDeg: -0.65, surfaceCondition: 'new_shine' },
  },
  outswing: {
    id: 'outswing',
    label: 'Outswing (Empirical Seam)',
    description: '124 km/h new-ball delivery (−4.1°) with −18° angled seam swinging away toward off.',
    aerodynamicNote: 'EMPIRICAL SEAM MODEL (C_seam = 0.16, new_shine); clearly labelled assumption.',
    overrides: { goal: 124, angle: -4.1, spin: -420, sidespin: 0, rifleSpin: -25, seamAngleDeg: -18, seamSwingCoeff: 0.16, aimYawDeg: 0.65, surfaceCondition: 'new_shine' },
  },
  off_spin: {
    id: 'off_spin',
    label: 'Off-Spin (3D Turn)',
    description: '84 km/h flighted off-break (−1.2°) with imposed −185 rad/s seam-roll turning into leg (+Y).',
    aerodynamicNote: 'Imposed 3D spin axis + rigid-body Coulomb turn (~11 cm post-bounce).',
    overrides: { goal: 84, angle: -1.2, spin: 90, sidespin: -35, rifleSpin: -185, seamAngleDeg: 0, seamSwingCoeff: 0, aimYawDeg: -0.75 },
  },
  leg_spin: {
    id: 'leg_spin',
    label: 'Leg-Spin (3D Turn)',
    description: '82 km/h flighted leg-break (−1.0°) with imposed +195 rad/s seam-roll turning to off (−Y).',
    aerodynamicNote: 'Imposed 3D spin axis + rigid-body Coulomb turn (~14 cm post-bounce).',
    overrides: { goal: 82, angle: -1.0, spin: 85, sidespin: 35, rifleSpin: 195, seamAngleDeg: 0, seamSwingCoeff: 0, aimYawDeg: 0.75 },
  },
};

// Explicit pre-shot landing targets from preset definitions, not post-hoc measured outcomes.
export function plannedLandingX(preset: DeliveryPresetId | undefined): number {
  return ({v17_nominal:17.6, good_length:13.8, full_length:15.7, yorker:18.7,
    short_pitched:12.1, bouncer:10.8, inswing:16, outswing:16, off_spin:14, leg_spin:14})[preset ?? 'v17_nominal'];
}

export const DEFAULT_OVERLAYS: OverlayFlags = {
  velocityVectors: true,
  accelerationVectors: false,
  angularVelocity: false,
  appliedTorque: false,
  gravitationalForce: false,
  contactForces: false,
  jointReactionForces: false,
  centresOfGravity: false,
  jointAxes: false,
  angularDisplacement: false,
  ballTrajectory: true,
  predictedTrajectory: true,
  actualReleasePoint: true,
  intendedReleasePoint: false,
  positionError: false,
  mechanicalLoading: false,
};
