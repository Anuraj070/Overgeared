// BowlingLab V19 — Coupled 3-DOF Forward Dynamics Solver
// M(q) q̈ + C(q, q̇) q̇ + G(q) + F(q, q̇) = B τ_act + Jᵀ F_contact
//
// Phase 1 Architectural Guarantee (Fixes Critical Bug 1 permanently):
//   Controller algorithm (`controllerId`) and physical/timing faults (`faultModel`)
//   are strictly orthogonal arguments — NEVER encoded in a single overloaded integer.
//   Therefore Active Config F and Explicit Config F produce bit-identical results
//   under every fault condition.

import {
  classifyActuatorFeasibility,
  stepperAvailableTorque,
} from '../actuators/motorDatabase';
import { defaultControllerForConfig } from '../controllers/controllerModels';
import {
  ConfigKey,
  ControllerId,
  DynamicsRecord,
  FaultModel,
  MotorSample,
  MotorSummary,
  NOMINAL_FAULTS,
  ReleaseEvent,
  SimulationParams,
} from '../types/domain';
import { BASE_CONFIG_PARAMS, CONFIG_META, shoulderHeightM } from '../physics/configs';

const RAD = Math.PI / 180;
const RPM_PER_RAD_S = 30 / Math.PI;

export function clip(x: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, x));
}

export interface ForwardDynamicsOutput {
  configKey: ConfigKey;
  controllerId: ControllerId;
  faultModel: FaultModel;
  isLiteratureReference: boolean;
  referenceNote?: string;
  p: SimulationParams;
  dt: number;
  T: number;
  records: DynamicsRecord[];
  out: ReleaseEvent | null;
  stats: [MotorSummary, MotorSummary, MotorSummary];
  reason: 'Gate clear' | 'Grip overload' | 'Pocket slip' | 'Retained' | 'Published reference';
  peakForce: number;
  peakSlip: number;
  peakBend: number;
  peakShaftTorqueNm: number;
  peakTubeBendNm: number;
  gross: number;
  braking: number;
  elec: number;
  loss: number;
  work: number;
  delta: number;
  err: number;
  energyResidualPct: number;
  peakQ: number;
  massMatrixSymmetric: boolean;
  massMatrixPD: boolean;
}

function isServoHardware(key: ConfigKey): boolean {
  return key !== 'A';
}

function isImprovedGateHardware(key: ConfigKey): boolean {
  return key === 'D' || key === 'E' || key === 'F';
}

function computeLinkForce(
  mass: number,
  lengths: number[],
  q: [number, number, number],
  w: [number, number, number],
  a: [number, number, number],
  gAccel: number
): [number, number] {
  let ax = 0;
  let az = gAccel;
  for (let i = 0; i < lengths.length; i++) {
    const l = lengths[i];
    const d = l * Math.sin(q[i]);
    const h = l * Math.cos(q[i]);
    ax += h * a[i] - d * w[i] * w[i];
    az -= d * a[i] + h * w[i] * w[i];
  }
  return [mass * ax, mass * az];
}

function addVec2(...vs: [number, number][]): [number, number] {
  let sx = 0;
  let sz = 0;
  for (const v of vs) {
    sx += v[0];
    sz += v[1];
  }
  return [sx, sz];
}

// Sylvester's criterion for 3x3 symmetric positive-definiteness
function checkMassMatrixProperties(
  M: [[number, number, number], [number, number, number], [number, number, number]]
): { symmetric: boolean; pd: boolean } {
  const sym =
    Math.abs(M[0][1] - M[1][0]) < 1e-12 &&
    Math.abs(M[0][2] - M[2][0]) < 1e-12 &&
    Math.abs(M[1][2] - M[2][1]) < 1e-12;
  const d1 = M[0][0];
  const d2 = M[0][0] * M[1][1] - M[0][1] * M[1][0];
  const d3 =
    M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) -
    M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) +
    M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
  return { symmetric: sym, pd: d1 > 0 && d2 > 0 && d3 > 0 };
}

export function runForwardDynamics(
  configKey: ConfigKey,
  overrides: Partial<SimulationParams> = {},
  options: {
    controllerId?: ControllerId;
    faultModel?: Partial<FaultModel>;
    dt?: number;
    thin?: boolean;
    preResolved?: boolean;
  } = {}
): ForwardDynamicsOutput {
  const dt = options.dt ?? 0.0001;
  const thin = options.thin ?? false;
  const controllerId: ControllerId = options.controllerId ?? defaultControllerForConfig(configKey);
  const faultModel: FaultModel = { ...NOMINAL_FAULTS, ...(options.faultModel ?? {}) };

  const baseParams: SimulationParams = { ...BASE_CONFIG_PARAMS[configKey], ...overrides };
  // Apply orthogonal physical faults cleanly (unless caller already resolved them via resolveEffectiveParams).
  const preResolved = Boolean((options as { preResolved?: boolean }).preResolved);
  const p: SimulationParams = preResolved
    ? { ...baseParams }
    : {
        ...baseParams,
        retention: faultModel.gripWear ? Math.min(baseParams.retention, 210) : baseParams.retention,
        grip: faultModel.gripWear ? Math.min(baseParams.grip, 0.42) : baseParams.grip,
        current: faultModel.motorThermalDerate ? baseParams.current * 0.82 : baseParams.current,
        delaySense: baseParams.delaySense + Math.max(0, faultModel.extraSensorLagMs),
        noise: baseParams.noise * Math.max(0, faultModel.encoderNoiseMult),
      };

  // Config C: Research-paper spring-machine published reference — NOT solved as spring ODE
  if (configKey === 'C' || controllerId === 'published_reference') {
    const vMs = p.goal / 3.6;
    const angRad = p.angle * RAD;
    const yawRad = p.aimYawDeg * RAD;
    const vx = vMs * Math.cos(angRad) * Math.cos(yawRad);
    const vy = vMs * Math.cos(angRad) * Math.sin(yawRad);
    const vz = vMs * Math.sin(angRad);
    const qRel = -angRad;
    const rx = (p.L + p.H) * Math.sin(qRel);
    const shZ = shoulderHeightM(configKey);
    const rz = shZ + (p.L + p.H) * Math.cos(qRel);

    const refMotor = (name: string): MotorSummary => ({
      name,
      model: 'Published Spring Reference (HIJ 2021)',
      peak: 0,
      peakJointTorque: 0,
      rpm: 0,
      maxRpmRating: 0,
      over: 0,
      preReleaseOver: 0,
      sq: 0,
      work: 0,
      brake: 0,
      heat: 0,
      power: 0,
      peakElecPower: 0,
      peakCurrentA: 0,
      maxCurrentRatingA: 0,
      need: 0,
      rms: 0,
      rated: 0,
      peakRating: 0,
      copper: 0,
      temp: 25,
      torqueMarginPct: 0,
      rmsMarginPct: 0,
      feasibility: 'INSUFFICIENT_EVIDENCE',
      feasibilityReason: 'Published HIJ 2021 spring-machine reference — electric actuators not solved.',
    });

    const ballKE = 0.5 * p.ball * vMs * vMs;
    const dummyRec: DynamicsRecord = {
      time: 0,
      q: [qRel, qRel, qRel + 0.85],
      w: [0, 0, 0],
      a: [0, 0, 0],
      spin: p.spin,
      phi: 0,
      x: rx,
      z: rz,
      vx,
      vz,
      ax: 0,
      az: -p.gravity,
      force: 0,
      normal: 0,
      slip: 0,
      gap: 0.85,
      alpha: 0,
      seen: 0,
      phaseEst: 0,
      adjust: 0,
      reactionT: 0,
      E: ballKE,
      KE: ballKE,
      PE: 0,
      ballTransKE: ballKE,
      ballRotKE: 0.5 * 0.4 * p.ball * 0.036 ** 2 * p.spin ** 2,
      pin: 0,
      diss: 0,
      motors: [
        { rpm: 0, cmd: 0, applied: 0, limit: 0, current: 0, power: 0, elecPower: 0 },
        { rpm: 0, cmd: 0, applied: 0, limit: 0, current: 0, power: 0, elecPower: 0 },
        { rpm: 0, cmd: 0, applied: 0, limit: 0, current: 0, power: 0, elecPower: 0 },
      ],
      tau: [0, 0, 0],
      shoulderReaction: [0, 0],
      wristReaction: [0, 0],
      ballOnGrip: [0, 0],
      held: false,
    };

    return {
      configKey: 'C',
      controllerId: 'published_reference',
      faultModel,
      isLiteratureReference: true,
      referenceNote:
        'Config C uses the published 80 mph (128.75 km/h) spring-machine reference from Bickramdass, Persad & Loutan Jr. (HIJ 2021, DOI: 10.28991/HIJ-2021-02-02-04). Spring-cam multibody dynamics are NOT independently solved and Config C is never awarded a simulated PASS.',
      p,
      dt,
      T: 0,
      records: [dummyRec],
      out: {
        time: 0,
        x: rx,
        y: 0,
        z: rz,
        vx,
        vy,
        vz,
        speed: p.goal,
        angle: p.angle,
        spin: p.spin,
        phi: 0,
        gap: 0.85,
        seen: 0,
        force: 0,
        normal: 0,
        slip: 0,
        adjust: 0,
        intendedX: rx,
        intendedZ: rz,
        positionErrorMm: 0,
        timingErrorMs: 0,
      },
      stats: [refMotor('Shoulder (Ref)'), refMotor('Wrist (Ref)'), refMotor('Gate (Ref)')],
      reason: 'Published reference',
      peakForce: 0,
      peakSlip: 0,
      peakBend: 0,
      peakShaftTorqueNm: 0,
      peakTubeBendNm: 0,
      gross: 0,
      braking: 0,
      elec: 0,
      loss: 0,
      work: 0,
      delta: 0,
      err: 0,
      energyResidualPct: 0,
      peakQ: 0,
      massMatrixSymmetric: true,
      massMatrixPD: true,
    };
  }

  const B = isServoHardware(configKey);
  const improved = isImprovedGateHardware(configKey);
  const usesLocalLoop =
    controllerId === 'local_pd' ||
    controllerId === 'local_predictive' ||
    controllerId === 'local_adaptive' || controllerId === 'phase_locked';
  const usesPrediction = controllerId === 'local_predictive';
  const usesAdaptiveObserver = controllerId === 'local_adaptive';
  const usesPhaseLock = controllerId === 'phase_locked';
  const isV16Delayed = controllerId === 'v16_delayed' || controllerId === 'slow_calibration';

  // Orthogonal Unpredictable Separation Shift Fault:
  // Applies cleanly to ANY active controller (open_loop, v16_delayed, local_pd, local_predictive)!
  let cutTime = -1;
  let effectiveJitter = p.jitter;
  if (faultModel.unpredictableSeparationShift) {
    const nominalRun = runForwardDynamics(
      configKey,
      { ...p, jitter: faultModel.sharedTimingDelay ? p.jitter : 0 },
      {
        controllerId,
        faultModel: { ...faultModel, unpredictableSeparationShift: false },
        dt,
        thin: true,
        preResolved: true,
      } as Parameters<typeof runForwardDynamics>[2]
    );
    if (nominalRun.out) {
      cutTime = nominalRun.out.time + Math.round(((p.separationShiftMs ?? p.jitter) * 0.001) / dt) * dt;
    }
    effectiveJitter = faultModel.sharedTimingDelay ? p.jitter : 0; // Do not erase the shared-clock fault when both faults are enabled.
  }

  const { L, H, ma, mh, mt, ball: m, ratio: g, eta, gravity } = p;
  const R = 0.036;
  const Ib = 0.4 * m * R * R;

  const ratios: [number, number, number] = [g, 4, 3];
  const rot: [number, number, number] = [
    B ? 0.00433 : 0.0004,
    0.0000371,
    improved ? 0.0000221 : 0.00000777,
  ];
  const J: [number, number, number] = [
    rot[0] * ratios[0] ** 2,
    rot[1] * ratios[1] ** 2,
    rot[2] * ratios[2] ** 2,
  ];
  const cap: [number, number, number] = [p.peak, p.wp, p.tp];
  const rated: [number, number, number] = [B ? 22.3 : 4, 1.3, improved ? 0.64 : 0.32];
  const amps: [number, number, number] = [B ? 34 : 6, 2.6, improved ? 1.3 : 0.8];
  const maxCurrentRating: [number, number, number] = [B ? 103 : 10, 9.1, improved ? 4.6 : 2.5];
  const maxrpm: [number, number, number] = [B ? 5000 : p.V >= 60 ? 1200 : 900, 6000, 6000];
  const rWind: [number, number, number] = [B ? 0.095 : 0.6, 0.95, 2.0];

  const start = -(B ? 110 : 65) * RAD;
  const end = -p.angle * RAD;
  const arc = end - start;
  const sw = p.mode ? 0 : 0.20;
  const om = (p.goal / 3.6) / (L + H + (H * sw * 2) / arc);
  const T = (2 * arc) / om;
  const stop = (2 * (1.75 - end)) / om;
  const tg = B ? 0.032 : 0.054;
  // V24 phase trigger is calibrated once on the deterministic nominal stroke, before random trials.
  const open = T - 0.58 * tg + (p.lead - (usesPhaseLock ? 0.24 : 0)) * 0.001;
  const tf = T * 0.48;
  const tw = T - tf + p.flick * 0.001;
  const duration = T + Math.max(0.24, stop + 0.09);

  const shZ = shoulderHeightM(configKey);
  const intendedX = L * Math.sin(end) + H * Math.sin(end + sw);
  const intendedZ = shZ + L * Math.cos(end) + H * Math.cos(end + sw);

  const motorNames = CONFIG_META[configKey].motors;
  const jointLabels: [string, string, string] = ['Shoulder', 'Wrist', 'Thumb Gate'];
  const stats: [MotorSummary, MotorSummary, MotorSummary] = [0, 1, 2].map((i) => ({
    name: jointLabels[i],
    model: motorNames[i],
    peak: 0,
    peakJointTorque: 0,
    rpm: 0,
    maxRpmRating: maxrpm[i],
    over: 0,
    preReleaseOver: 0,
    sq: 0,
    work: 0,
    brake: 0,
    heat: 0,
    power: 0,
    peakElecPower: 0,
    peakCurrentA: 0,
    maxCurrentRatingA: maxCurrentRating[i],
    need: 0,
    rms: 0,
    rated: rated[i],
    peakRating: cap[i],
    copper: 0,
    temp: 25,
    torqueMarginPct: 100,
    rmsMarginPct: 100,
    feasibility: 'WITHIN_MODELLED_LIMITS' as const,
    feasibilityReason: '',
  })) as [MotorSummary, MotorSummary, MotorSummary];

  const records: DynamicsRecord[] = [];
  let held = true;
  let reason: ForwardDynamicsOutput['reason'] = 'Retained';
  let out: ReleaseEvent | null = null;
  let spin = 0;
  let phi = 0;
  let loss = 0;
  let work = 0;
  let E0 = 0;
  let Ef = 0;
  let peakForce = 0;
  let peakSlip = 0;
  let peakBend = 0;
  let peakShaftTorqueNm = 0;
  let peakTubeBendNm = 0;
  let peakQ = 0;
  let massMatrixSymmetric = true;
  let massMatrixPD = true;

  function matrices(q: [number, number, number], w: [number, number, number], load: number, nom = false) {
    const maUse = nom ? 0.457705 : p.ma;
    const mhUse = nom ? 0.17 : p.mh;
    const [a, b, c] = q;
    const l = H * 0.58;
    const d = H * 0.5;
    const t = 0.027;
    const I = B
      ? maUse * ((L * L) / 3 + (0.02 ** 2 + 0.018 ** 2) / 4)
      : 0.022581 + maUse * 0.06463 ** 2;
    const handI = B ? (mhUse * (H * H + 0.05 ** 2)) / 12 : 0.0017;

    const P = mhUse + mt + load;
    const F = L * (mhUse * d + mt * l + load * H);
    const Gc = L * mt * t;
    const U = l * mt * t;

    const diag = [
      I + P * L * L,
      handI + mhUse * d * d + mt * l * l + load * H * H,
      mt * (t * t + (0.054 ** 2 + 0.025 ** 2) / 12),
    ];
    const C = [F * Math.cos(a - b), Gc * Math.cos(a - c), U * Math.cos(b - c)];
    const S = [F * Math.sin(a - b), Gc * Math.sin(a - c), U * Math.sin(b - c)];
    const grav = [
      gravity * (maUse * (B ? L / 2 : 0.06463) + P * L),
      gravity * (mhUse * d + mt * l + load * H),
      gravity * mt * t,
    ];
    const bias: [number, number, number] = [
      S[0] * w[1] ** 2 + S[1] * w[2] ** 2 - grav[0] * Math.sin(q[0]),
      -S[0] * w[0] ** 2 + S[2] * w[2] ** 2 - grav[1] * Math.sin(q[1]),
      -S[1] * w[0] ** 2 - S[2] * w[1] ** 2 - grav[2] * Math.sin(q[2]),
    ];
    const M: [[number, number, number], [number, number, number], [number, number, number]] = [
      [diag[0] + J[0] + J[1], C[0] - J[1], C[1]],
      [C[0] - J[1], diag[1] + J[1] + J[2], C[2] - J[2]],
      [C[1], C[2] - J[2], diag[2] + J[2]],
    ];
    const mul = (v: [number, number, number]): [number, number, number] => [
      M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
      M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
      M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
    ];
    const mv = mul(w);
    const KE = 0.5 * (mv[0] * w[0] + mv[1] * w[1] + mv[2] * w[2]);
    const PE = grav[0] * Math.cos(q[0]) + grav[1] * Math.cos(q[1]) + grav[2] * Math.cos(q[2]);
    return { M, mul, bias, KE, PE, E: KE + PE };
  }

  function solve3(
    M: [[number, number, number], [number, number, number], [number, number, number]],
    v: [number, number, number]
  ): [number, number, number] {
    const a = M[0][0], b = M[0][1], c = M[0][2];
    let d = M[1][1], e = M[1][2], f = M[2][2];
    let [x, y, z] = v;
    d -= (b * b) / a;
    e -= (b * c) / a;
    f -= (c * c) / a;
    y -= (b * x) / a;
    z -= (c * x) / a;
    z = (z - (e * y) / d) / (f - (e * e) / d);
    y = (y - e * z) / d;
    return [(x - b * y - c * z) / a, y, z];
  }

  // Time-stamped physical encoder history. Only completed integration steps enter this buffer.
  type EncoderFrame = { t: number; gate: number; shoulder: number };
  const encoderHistory: EncoderFrame[] = [];
  const delayedEncoder = (when: number): EncoderFrame => {
    let hi = encoderHistory.length - 1, lo = 0;
    if (when <= encoderHistory[0].t) return encoderHistory[0];
    if (when >= encoderHistory[hi].t) return encoderHistory[hi];
    while (hi - lo > 1) {
      const mid = (hi + lo) >> 1;
      if (encoderHistory[mid].t <= when) lo = mid; else hi = mid;
    }
    const a = encoderHistory[lo], b = encoderHistory[hi];
    const f = (when - a.t) / (b.t - a.t);
    return { t: when, gate: a.gate + f * (b.gate - a.gate), shoulder: a.shoulder + f * (b.shoulder - a.shoulder) };
  };
  const quantize = (v: number) => Math.round(v * 65536) / 65536;
  let lastSample = -1;
  let adjust = 0;
  let seen = 0;
  let phaseEst = 0;
  let gVelFilt = 0;
  let gVelPrev = 0;
  let gAccPast = 0;
  let lastLocalClock = -1;
  let measuredPhase = 0;
  let previousShoulderVelocity = 0;
  // Invert the monotonic reference shoulder displacement, not any future plant state.
  const phaseFromAngle = (angle: number) => {
    let low = 0, high = T + stop;
    for (let i = 0; i < 15; i++) {
      const t = (low + high) / 2;
      const u = clip(t / T, 0, 1), h = clip((t - T) / stop, 0, 1);
      const pos = (x: number) => x ** 3 - 0.5 * x ** 4;
      const refAngle = start + om * (T * pos(u) + stop * (h - pos(h)));
      if (refAngle < angle) low = t; else high = t;
    }
    return (low + high) / 2;
  };

  function ref(
    t: number,
    q: [number, number, number],
    w: [number, number, number]
  ): [[number, number, number], [number, number, number], [number, number, number]] {
    const u = clip(t / T, 0, 1);
    const h = clip((t - T) / stop, 0, 1);
    const pos = (x: number) => x ** 3 - 0.5 * x ** 4;
    const vel = (x: number) => x * x * (3 - 2 * x);
    const A: [number, number, number] = [
      start + om * (T * pos(u) + stop * (h - pos(h))),
      om * (vel(u) - vel(h)),
      om * 6 * ((u * (1 - u)) / T - (h * (1 - h)) / stop),
    ];
    const ramp = (s: number, len: number, x: number): [number, number, number] => {
      const v = clip(s / len, 0, 1);
      return [
        x * v * v * (3 - 2 * v),
        (6 * x * v * (1 - v)) / len,
        v > 0 && v < 1 ? (6 * x * (1 - 2 * v)) / (len * len) : 0,
      ];
    };
    const W = ramp(t - tw, 2 * tf, 2 * sw);
    W[0] -= sw;

    // Upstream command path ALWAYS includes effectiveJitter
    let phase = t - open - effectiveJitter * 0.001;
    if (improved && phase >= 0) {
      // On V16 delayed, local PD, and local predictive: upstream feedforward still carries jitter!
      const includeJitterInFF = isV16Delayed || usesLocalLoop;
      phase = t - open + (includeJitterInFF ? -effectiveJitter * 0.001 : 0);
      phase += clip((q[0] - A[0] + 0.003 * (w[0] - A[1])) / om, -0.001, 0.001);
    }

    // Independent local 0.30 ms optical encoder loop (Config E / F)
    if (usesLocalLoop && (usesPhaseLock || t > open - 0.004) && t - lastSample >= 0.00029999 && Math.abs(t / dt - Math.round(t / dt)) < 1e-6) {
      lastSample = t;
      const age = Math.max(0, p.delaySense * 0.001);
      const sampleTime = t - age;
      const sample = delayedEncoder(sampleTime);
      const previous = delayedEncoder(sampleTime - 0.0003);
      const interval = Math.max(sample.t - previous.t, 1e-9);
      const gVel = (quantize(sample.gate) - quantize(previous.gate)) / interval;
      const shVel = (quantize(sample.shoulder) - quantize(previous.shoulder)) / interval;
      seen = quantize(sample.gate) + p.noise * RAD * Math.sin(sample.t * 2921);
      phaseEst = clip((quantize(sample.shoulder) + age * shVel - A[0] + 0.003 * (shVel - A[1])) / om, -0.001, 0.001);

      // ORTHOGONAL FAULT: sharedTimingDelay corrupts local clock on BOTH local_pd AND local_predictive!
      if (usesPhaseLock) {
        const a = lastLocalClock < 0 ? 0 : clip((shVel - previousShoulderVelocity) / Math.max(t - lastLocalClock, 0.0001), -3000, 3000);
        measuredPhase = phaseFromAngle(quantize(sample.shoulder) + age * shVel + 0.5 * a * age * age);
        previousShoulderVelocity = shVel;
      }
      const localClock = usesPhaseLock ? measuredPhase - open : t - open + phaseEst - (faultModel.sharedTimingDelay ? effectiveJitter * 0.001 : 0);
      const goal = ramp(localClock, tg, 1.48);
      const ig = mt * (0.027 ** 2 + (0.054 ** 2 + 0.025 ** 2) / 12) + J[2];
      const kp = p.gateGain * p.gain;
      adjust = kp * (goal[0] - seen) + 1.76 * Math.sqrt(kp * ig) * (goal[1] - gVel);

      // 4 ms constrained scalar predictive gate correction (Config F — exact V21 baseline preserved)
      if (usesPrediction) {
        let lin = 0;
        let quad = 0.00004;
        for (const hor of [0.001, 0.002, 0.003, 0.004]) {
          const influence = (0.5 * hor * hor - 0.00075 * hor + 0.00075 ** 2 * (1 - Math.exp(-hor / 0.00075))) / ig;
          const error = seen + gVel * (age + hor) + 0.5 * goal[2] * hor * hor - ramp(localClock + hor, tg, 1.48)[0];
          lin += influence * error;
          quad += influence * influence;
        }
        adjust += clip(-lin / quad, -0.55, 0.55);
      }

      // V22 Causal Past-Only Latency-Compensated Local Observer:
      // Uses ONLY past & current encoder readings — zero future-state access, zero hidden plant parameters.
      // Filters encoder velocity across sampling period, estimates past acceleration from backward difference,
      // predicts gate angle across measured sensor lag `age`, and applies bounded PD + residual-free damping.
      if (usesAdaptiveObserver || usesPhaseLock) {
        const dtS = lastLocalClock >= 0 ? Math.max(t - lastLocalClock, 0.0001) : 0.0003;
        const alphaV = 1 - Math.exp(-dtS / 0.00045);
        gVelFilt = lastLocalClock < 0 ? gVel : gVelFilt + alphaV * (gVel - gVelFilt);
        const rawAcc = lastLocalClock >= 0 ? clip((gVelFilt - gVelPrev) / dtS, -3000, 3000) : 0;
        gAccPast = lastLocalClock < 0 ? 0 : gAccPast + 0.35 * (rawAcc - gAccPast);
        gVelPrev = gVelFilt;
        lastLocalClock = t;

        const gPred = seen + gVelFilt * age + 0.5 * gAccPast * age * age;
        const wPred = gVelFilt + gAccPast * age;
        // Gain scheduling reduces derivative amplification when pursuing the final settled position.
        const kpObs = p.gateGain * p.gain * (usesPhaseLock && localClock >= tg ? 0.4 : 1);
        const kdObs = 1.88 * Math.sqrt(kpObs * ig);
        const posErr = goal[0] - gPred;
        const velErr = goal[1] - wPred;
        adjust = kpObs * posErr + kdObs * velErr + clip(0.65 * ig * (goal[2] - gAccPast), -0.35, 0.35);
      }
    }

    if (usesPhaseLock) phase = measuredPhase - open + Math.max(0, t - lastSample);
    const G = ramp(phase, tg, 1.48);
    return [A, W, G];
  }

  let drive: [number, number, number] = [0, 0, 0];
  let contact = 0;
  let q: [number, number, number] = [start, start - sw, start - sw];
  let w: [number, number, number] = [0, 0, 0];

  function calc(
    t: number,
    qNow: [number, number, number],
    wNow: [number, number, number],
    sNow: number,
    ampsNow: [number, number, number] = drive,
    reaction = contact,
    checkM = false
  ) {
    const r = ref(t, qNow, wNow);
    const abs = (i: number): [number, number, number] => [r[0][i], r[0][i] + r[1][i], r[0][i] + r[1][i] + r[2][i]];
    const load = held ? m : 0;
    const ideal = matrices(abs(0), abs(1), improved && held ? 0.1575 : load, improved);
    const ffMul = ideal.mul(abs(2));
    const ff: [number, number, number] = [
      ffMul[0] + ideal.bias[0],
      ffMul[1] + ideal.bias[1],
      ffMul[2] + ideal.bias[2],
    ];
    const sys = matrices(qNow, wNow, load);
    if (checkM) {
      const prop = checkMassMatrixProperties(sys.M);
      if (!prop.symmetric) massMatrixSymmetric = false;
      if (!prop.pd) massMatrixPD = false;
    }

    const u: [number, number, number] = [qNow[0], qNow[1] - qNow[0], qNow[2] - qNow[1]];
    const v: [number, number, number] = [wNow[0], wNow[1] - wNow[0], wNow[2] - wNow[1]];
    const gap = u[2];

    const normal = held ? p.pre * clip(1 - (Math.max(0, gap) / 0.81) ** 10, 0, 1) : 0;
    const pad = clip(0.039 - p.spin * 0.00005, 0.008, 0.085);
    const slip = held ? 0.036 * (wNow[1] - sNow) - pad * v[2] : 0;
    const friction = clip(25 * slip, -normal * p.grip, normal * p.grip);

    const motors: MotorSample[] = [];
    const tau: [number, number, number] = [0, 0, 0];
    const di: [number, number, number] = [0, 0, 0];
    let diss = friction * slip;
    let pin = 0;

    for (let i = 0; i < 3; i++) {
      const rpm = v[i] * ratios[i] * RPM_PER_RAD_S;
      const vr = i ? 1 : p.V / (B ? 200 : 60);
      const f = Math.abs(rpm) / maxrpm[i] / vr;
      let limit =
        Math.min(cap[i], [66.8, 4.5, improved ? 2.2 : 1.1][i]) *
        (p.current / 100) *
        clip((1 - f) / (i ? 0.5 : 0.4), 0, 1);
      if (!B && i === 0) {
        limit = Math.min(cap[0] * (p.current / 100), 0.7 * stepperAvailableTorque(rpm, p.V >= 60 ? 60 : 48));
      }
      const damp = [0.045, 0.006, 0.001][i] * p.damping;
      const ks = [B ? 1400 : 75, 24, improved ? p.gateGain : 3.2][i] * p.gain;
      const kd = 2 * Math.sqrt(ks * (improved ? ideal : sys).M[i][i]) * 0.88;
      const noise =
        improved && i === 2 && !usesLocalLoop
          ? p.noise * RAD * Math.sin(t * 2921) - p.delaySense * 0.001 * v[i]
          : 0;
      let ffSum = 0;
      for (let k = i; k < 3; k++) ffSum += ff[k];
      const backlashRad = i === 0 ? Math.max(0, p.gearBacklashDeg ?? 0) * RAD : 0;
      const rawPosErr = r[i][0] - u[i] - noise;
      const effPosErr =
        backlashRad > 0
          ? Math.abs(rawPosErr) <= backlashRad * 0.5
            ? 0
            : rawPosErr - Math.sign(rawPosErr) * backlashRad * 0.5
          : rawPosErr;
      let request =
        ffSum + ks * effPosErr + kd * (r[i][1] - v[i]) + damp * v[i] + (i === 2 ? p.spring * gap : 0);
      if (i === 2 && usesLocalLoop && (usesPhaseLock || t > open - 0.004)) {
        request += adjust - ks * (r[i][0] - u[i] - noise) - kd * (r[i][1] - v[i]);
      }
      if (i === 1 && p.mode === 1) request = 0;
      const est = improved ? 0.92 : eta;
      const cmd = (request / ratios[i]) * (request * v[i] >= 0 ? 1 / est : est);
      const kt = rated[i] / amps[i];
      const target = clip(cmd, -limit, limit) / kt;
      const imax = maxCurrentRating[i] * (p.current / 100);
      const response = p.lag * 0.001 * (i ? 0.75 : 1);
      di[i] = (clip(target, -imax, imax) - ampsNow[i]) / response;
      const applied = ampsNow[i] * kt;
      const power = applied * v[i] * ratios[i];
      const eff = power >= 0 ? eta : 1 / eta;
      const current = !B && i === 0 ? 6 * (p.current / 100) : (Math.abs(applied) * amps[i]) / rated[i];
      const elecPower = (power >= 0 ? power / 0.92 : power * 0.85) + current * current * rWind[i];
      tau[i] = applied * ratios[i] * eff - damp * v[i] - (i === 2 ? p.spring * gap : 0);
      pin += power;
      diss += power * (1 - eff) + damp * v[i] * v[i];
      motors.push({ rpm, cmd, applied, limit, current, power, elecPower });
    }

    const reactionT = held ? reaction * p.lever * 0.001 * (improved ? 0.5 : 1) : 0;
    tau[2] += pad * friction - reactionT;
    diss += reactionT * v[2];

    let springE = 0;
    for (const i of [1, 2]) {
      const def = u[i] - clip(u[i], i === 1 ? -0.72 : 0, i === 1 ? 0.72 : 1.60);
      const k = i === 1 ? 1800 : 450;
      if (def) {
        const dStop = i === 1 ? 2 : 0.22;
        tau[i] -= k * def + dStop * v[i];
        diss += dStop * v[i] * v[i];
        springE += 0.5 * k * def * def;
      }
    }

    const a = solve3(sys.M, [
      tau[0] - tau[1] - sys.bias[0],
      tau[1] - tau[2] - friction * R - sys.bias[1],
      tau[2] - sys.bias[2],
    ]);

    let x = 0, z = shZ, vx = 0, vz = 0, ax = 0, az = gravity;
    for (let i = 0; i < 2; i++) {
      const len = i ? H : L;
      const X = len * Math.sin(qNow[i]);
      const Z = len * Math.cos(qNow[i]);
      x += X;
      z += Z;
      vx += Z * wNow[i];
      vz -= X * wNow[i];
      ax += Z * a[i] - X * wNow[i] * wNow[i];
      az -= X * a[i] + Z * wNow[i] * wNow[i];
    }
    const force = held ? m * Math.hypot(ax, az) : 0;

    const ballF = computeLinkForce(m * (held ? 1 : 0), [L, H], qNow, wNow, a, gravity);
    const wristReaction = addVec2(
      ballF,
      computeLinkForce(mh, [L, H / 2], qNow, wNow, a, gravity),
      computeLinkForce(mt, [L, 0.58 * H, 0.027], qNow, wNow, a, gravity)
    );
    const shoulderReaction = addVec2(
      wristReaction,
      computeLinkForce(ma, [B ? L / 2 : 0.06463], qNow, wNow, a, gravity)
    );
    const ballOnGrip: [number, number] = [-ballF[0], -ballF[1]];

    const ballTransKE = held ? 0.5 * m * (vx * vx + vz * vz) : 0;
    const ballRotKE = 0.5 * Ib * sNow * sNow;
    const totalKE = sys.KE + ballRotKE;
    const totalPE = sys.PE + springE + 0.5 * p.spring * gap * gap;

    return {
      seen, phaseEst, adjust, di, reactionT, a, x, z, vx, vz, ax, az,
      force, normal, slip, gap,
      alpha: (friction * R) / Ib,
      motors: motors as [MotorSample, MotorSample, MotorSample],
      tau,
      shoulderReaction,
      wristReaction,
      ballOnGrip,
      KE: totalKE,
      PE: totalPE,
      ballTransKE,
      ballRotKE,
      E: totalKE + totalPE,
      pin,
      diss,
    };
  }

  let releasedEnergy = 0;
  let prevGap = 0;
  let prevMargin = Infinity; // capacity - force (positive while held)
  let prevTime = 0;
  const totalSteps = Math.ceil(duration / dt);
  for (let j = 0; j <= totalSteps; j++) {
    const time = j * dt;
    if (usesLocalLoop) encoderHistory.push({ t: time, gate: q[2] - q[1], shoulder: q[0] });
    let y = calc(time, q, w, spin, drive, contact, j === 0 || j === Math.floor(totalSteps / 2));
    if (j === 0) E0 = y.E;

    const capacity = held
      ? p.retention * (improved ? 1.45 : 1) * clip(1 - (Math.max(y.gap, 0) / 0.81) ** 10, 0, 1) + p.grip * y.normal
      : 0;
    const margin = capacity - y.force;
    const fail = held && y.force > capacity;
    const clear = held && (cutTime >= 0 ? time >= cutTime : y.gap >= 0.72);
    const event = held && (fail || clear);

    if (event) {
      // Sub-step linear event-location root comparison (prevents dt-dependent flip between fail & clear)
      let releaseIsClear = clear && !fail;
      let eventTime = time;
      if (j > 0) {
        const alphaFail = fail && prevMargin > 0 && prevMargin - margin > 1e-9
          ? clip(prevMargin / (prevMargin - margin), 0, 1)
          : fail ? 0 : 2;
        const alphaClear = clear && cutTime < 0 && prevGap < 0.72 && y.gap - prevGap > 1e-9
          ? clip((0.72 - prevGap) / (y.gap - prevGap), 0, 1)
          : clear ? (cutTime >= 0 ? clip((cutTime - prevTime) / Math.max(time - prevTime, 1e-12), 0, 1) : 0) : 2;
        if (clear && fail) {
          // Whichever physical crossing occurs strictly first in continuous time wins
          releaseIsClear = alphaClear < alphaFail;
        }
        const aWin = releaseIsClear ? alphaClear : alphaFail;
        if (aWin <= 1) eventTime = prevTime + aWin * (time - prevTime);
      }
      held = false;
      reason = releaseIsClear ? 'Gate clear' : y.gap < 0.08 ? 'Grip overload' : 'Pocket slip';
      const speedKmh = Math.hypot(y.vx, y.vz) * 3.6;
      const yawRad = p.aimYawDeg * RAD;
      const horiz = y.vx;
      out = {
        time: eventTime,
        x: y.x,
        y: 0,
        z: y.z,
        vx: horiz * Math.cos(yawRad),
        vy: horiz * Math.sin(yawRad),
        vz: y.vz,
        speed: speedKmh,
        angle: Math.atan2(y.vz, y.vx) / RAD,
        spin,
        phi,
        gap: y.gap,
        seen: y.seen,
        force: y.force,
        normal: y.normal,
        slip: y.slip,
        adjust: y.adjust,
        intendedX,
        intendedZ,
        positionErrorMm: Math.hypot(y.x - intendedX, y.z - intendedZ) * 1000,
        timingErrorMs: (eventTime - T) * 1000,
      };
      releasedEnergy = m * (0.5 * (y.vx ** 2 + y.vz ** 2) + gravity * (y.z - shZ));
    }
    prevGap = y.gap;
    prevMargin = margin;
    prevTime = time;

    // Thin mode omits record storage only. Always solve braking and collect full-cycle statistics.
    if (!thin && (j % 5 === 0 || event)) {
      records.push({
        time,
        q: [...q] as [number, number, number],
        w: [...w] as [number, number, number],
        a: [...y.a] as [number, number, number],
        spin,
        phi,
        x: y.x,
        z: y.z,
        vx: y.vx,
        vz: y.vz,
        ax: y.ax,
        az: y.az,
        force: y.force,
        normal: y.normal,
        slip: y.slip,
        gap: y.gap,
        alpha: y.alpha,
        seen: y.seen,
        phaseEst: y.phaseEst,
        adjust: y.adjust,
        reactionT: y.reactionT,
        E: y.E,
        KE: y.KE,
        PE: y.PE,
        ballTransKE: y.ballTransKE,
        ballRotKE: y.ballRotKE,
        pin: y.pin,
        diss: y.diss,
        motors: y.motors,
        tau: y.tau,
        shoulderReaction: y.shoulderReaction,
        wristReaction: y.wristReaction,
        ballOnGrip: y.ballOnGrip,
        held: !event && held,
      });
    }

    peakForce = Math.max(peakForce, y.force);
    peakSlip = Math.max(peakSlip, Math.abs(y.slip));
    peakShaftTorqueNm = Math.max(peakShaftTorqueNm, Math.abs(y.tau[0]));
    peakTubeBendNm = Math.max(peakTubeBendNm, Math.abs(y.tau[0] - J[0] * y.a[0]));
    peakQ = Math.max(peakQ, Math.abs(q[1] - q[0]), Math.abs(y.gap));
    if (event) y = calc(time, q, w, spin);
    Ef = y.E + releasedEnergy;
    if (j === totalSteps) break;

    const plus3 = (a3: [number, number, number], b3: [number, number, number], h: number): [number, number, number] => [
      a3[0] + h * b3[0],
      a3[1] + h * b3[1],
      a3[2] + h * b3[2],
    ];
    const vm = plus3(w, y.a, dt / 2);
    const mid = calc(
      time + dt / 2,
      plus3(q, w, dt / 2),
      vm,
      spin + y.alpha * (dt / 2),
      plus3(drive, y.di, dt / 2),
      y.force
    );
    drive = plus3(drive, mid.di, dt);
    contact = mid.force;
    q = plus3(q, vm, dt);
    w = plus3(w, mid.a, dt);
    phi += (spin + 0.5 * dt * y.alpha) * dt;
    spin += mid.alpha * dt;
    work += mid.pin * dt;
    loss += mid.diss * dt;

    for (let i = 0; i < 3; i++) {
      const mtr = mid.motors[i];
      const st = stats[i];
      st.rpm = Math.max(st.rpm, Math.abs(mtr.rpm));
      st.peak = Math.max(st.peak, Math.abs(mtr.applied));
      st.peakJointTorque = Math.max(st.peakJointTorque, Math.abs(mid.tau[i]));
      st.need = Math.max(st.need, Math.abs(mtr.cmd));
      st.sq += mtr.applied * mtr.applied * dt;
      st.heat += mtr.current * mtr.current * dt;
      st.power = Math.max(st.power, Math.abs(mtr.power));
      st.peakElecPower = Math.max(st.peakElecPower, Math.abs(mtr.elecPower));
      st.peakCurrentA = Math.max(st.peakCurrentA, Math.abs(mtr.current));
      st.work += Math.max(mtr.power, 0) * dt;
      st.brake += Math.max(-mtr.power, 0) * dt;
      if (Math.abs(mtr.cmd) > mtr.limit + 0.00001) {
        st.over += dt;
        if (held) st.preReleaseOver += dt;
      }
      if (i === 0) peakBend = Math.max(peakBend, Math.abs((mtr.applied * g) / eta));
    }
  }

  let gross = 0;
  let braking = 0;
  let elec = 0;
  const tauTh = [160, 90, 60];
  const capTh = [800, 100, 35];
  for (let i = 0; i < 3; i++) {
    const st = stats[i];
    st.rms = Math.sqrt(st.sq / p.cycle);
    st.rated = rated[i];
    st.copper = st.heat * rWind[i];
    let temp = 25;
    for (let k = 0; k < 100; k++) {
      temp = 25 + (temp - 25) * Math.exp(-p.cycle / tauTh[i]) + st.copper / capTh[i];
    }
    st.temp = temp;
    st.torqueMarginPct = ((st.peakRating - st.peak) / Math.max(st.peakRating, 1e-6)) * 100;
    st.rmsMarginPct = ((st.rated - st.rms) / Math.max(st.rated, 1e-6)) * 100;
    st.thermalMarginC = 95 - st.temp;
    const vr = i === 0 ? p.V / (B ? 200 : 60) : 1;
    st.backEmfMarginPct = ((st.maxRpmRating * vr - st.rpm) / Math.max(st.maxRpmRating * vr, 1)) * 100;
    // Estimate sustainable delivery rate [balls/min] keeping RMS <= rated AND steady-state temp <= 80 °C
    const minCycleRms = st.sq / Math.max(st.rated * st.rated, 1e-9);
    const maxDeltaT = 55; // 80 °C continuous target minus 25 °C ambient
    const minCycleTh = st.copper > 0 ? Math.max(0.5, -tauTh[i] * Math.log(Math.max(0.01, 1 - st.copper / (capTh[i] * maxDeltaT)))) : 0.5;
    const minCycle = Math.max(1.5, minCycleRms, Number.isFinite(minCycleTh) ? minCycleTh : 60);
    st.sustainableBallsPerMin = Number(Math.min(40, 60 / minCycle).toFixed(1));
    if (st.over > 0) st.limitingFactor = 'Peak torque envelope';
    else if (st.rpm > st.maxRpmRating * 0.92) st.limitingFactor = 'Back-EMF / speed ceiling';
    else if (st.rms > st.rated * 0.85) st.limitingFactor = 'Continuous RMS torque';
    else if (st.temp > 75) st.limitingFactor = 'Winding thermal rise';
    else st.limitingFactor = 'Within modelled limits';
    const feas = classifyActuatorFeasibility({
      isLiteratureReference: false,
      overSec: st.over,
      rmsNm: st.rms,
      ratedNm: st.rated,
      peakNm: st.peak,
      peakRatingNm: st.peakRating,
      maxRpm: st.rpm,
      maxRpmRating: st.maxRpmRating,
      tempC: st.temp,
    });
    st.feasibility = feas.status;
    st.feasibilityReason = feas.reason;
    gross += st.work;
    braking += st.brake;
    elec += st.work / 0.92 + st.copper;
  }

  const delta = Ef - E0;
  const err = Math.abs(work - loss - delta);
  const energyResidualPct = (err / Math.max(Math.abs(work), Math.abs(delta), 1e-6)) * 100;

  return {
    configKey,
    controllerId,
    faultModel,
    isLiteratureReference: false,
    p,
    dt,
    T,
    records,
    out,
    stats,
    reason,
    peakForce,
    peakSlip,
    peakBend,
    peakShaftTorqueNm,
    peakTubeBendNm,
    gross,
    braking,
    elec,
    loss,
    work,
    delta,
    err,
    energyResidualPct,
    peakQ,
    massMatrixSymmetric,
    massMatrixPD,
  };
}
