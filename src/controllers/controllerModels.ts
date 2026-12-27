// BowlingLab V19 — Orthogonal Controller & Fault Compatibility Registry
// Fixes Critical Bug 1 permanently: Controllers and physical/timing faults are
// strictly separate axes. Selecting any explicit controller NEVER overrides faults.

import { ConfigKey, ControllerId, FaultModel } from '../types/domain';

export interface ControllerSpec {
  id: ControllerId;
  label: string;
  shortLabel: string;
  exactClassification: string;
  usesLocalEncoder: boolean;
  usesPrediction: boolean;
  summary: string;
  mathEquation: string;
  assumptions: string;
}

export const CONTROLLER_SPECS: Record<ControllerId, ControllerSpec> = {
  open_loop: {
    id: 'open_loop',
    label: 'Feedforward + Joint PD (Open Timing)',
    shortLabel: 'Joint PD',
    exactClassification: 'Computed-torque feedforward + joint-space PD (Configs A & B)',
    usesLocalEncoder: false,
    usesPrediction: false,
    summary: 'Tracks shoulder, wrist, and gate reference trajectories with joint PD feedback; gate release trigger follows upstream timing directly.',
    mathEquation: 'τ_req = τ_FF(q_d) + K_p(q_d − q) + K_d(q̇_d − q̇) + D·q̇',
    assumptions: 'Assumes rigid shafts, known nominal inertia, and zero upstream-to-local clock separation.',
  },
  v16_delayed: {
    id: 'v16_delayed',
    label: 'V16 Open-Timing Release (Config D)',
    shortLabel: 'V16 Delayed',
    exactClassification: 'Improved pocket + HG-KR23 gate with uncompensated upstream command jitter',
    usesLocalEncoder: false,
    usesPrediction: false,
    summary: 'Uses shoulder phase correction once open, but gate opening onset inherits the full ±2 ms upstream command delay.',
    mathEquation: 'φ_gate = t − t_open − δ_jitter + clip((q₁ − q₁d + 0.003(q̇₁ − q̇₁d))/ω, ±1 ms)',
    assumptions: 'No local independent gate clock; ±2 ms jitter shifts release elevation by ~±5°.',
  },
  local_pd: {
    id: 'local_pd',
    label: 'Independent Local Encoder PD (Config E)',
    shortLabel: 'Local PD',
    exactClassification: '0.30 ms discrete-time local optical encoder PD loop on isolated clock',
    usesLocalEncoder: true,
    usesPrediction: false,
    summary: 'Samples local 16-bit optical gate encoder every 0.30 ms (0.15 ms lag) on an independent local clock to correct delayed upstream gate onset.',
    mathEquation: 'u_local = K_p(g_ref(t_local) − g_enc) + 1.76√(K_p·I_g)(ġ_ref − ġ_enc)',
    assumptions: 'Requires independent local clock uncorrupted by upstream delay (broken under Shared Timing Delay fault).',
  },
  local_predictive: {
    id: 'local_predictive',
    label: 'Local Scalar Predictive (Config F)',
    shortLabel: 'Scalar Predictive',
    exactClassification: 'Constrained 4 ms scalar receding-horizon predictive gate correction on independent local clock (Config F baseline)',
    usesLocalEncoder: true,
    usesPrediction: true,
    summary: 'Adds a 4-point (1–4 ms) analytical least-squares scalar torque correction (±0.55 N·m clamped) on top of the local encoder PD loop using only past/current encoder readings.',
    mathEquation: 'Δu_pred = clip(−Σ(h_k·e_k) / (0.00004 + Σh_k²), −0.55, +0.55) N·m,  k ∈ {1,2,3,4} ms',
    assumptions: 'Scalar gate-axis correction only (shoulder/wrist use PD+FF). Cannot observe shared clock delay or unmeasured separation shifts.',
  },
  local_adaptive: {
    id: 'local_adaptive',
    label: 'Causal Latency-Compensated Observer',
    shortLabel: 'Causal Observer',
    exactClassification: 'Past-only filtered derivative + residual-free latency-compensated gate observer (zero future access)',
    usesLocalEncoder: true,
    usesPrediction: true,
    summary: 'Estimates gate state across measured sensor lag using only past/current encoder samples with a first-order velocity filter, avoiding Config F’s large-jitter double-counting while compensating moderate encoder lag.',
    mathEquation: 'ĝ(t) = g_enc + τ_age·ġ_filt + ½τ_age²·â_past,  u = K_p(g_ref − ĝ) + K_d(ġ_ref − ġ_filt) + clip(u_lead, ±0.42)',
    assumptions: 'Causal (strictly past/current readings only). Cannot defeat unobservable shared clock corruption or physical separation slip.',
  },
  phase_locked: {
    id: 'phase_locked',
    label: 'Sampled Shoulder-Phase Trigger (Experimental)',
    shortLabel: 'Phase Locked',
    exactClassification: 'Measured shoulder encoder position inverse trajectory + delayed gate-state extrapolation (requires independent hardware trigger)',
    usesLocalEncoder: true,
    usesPrediction: true,
    summary: 'Uses physical shoulder encoder position, not the offset command clock, to establish gate phase. Compensates known sensing delay using backward differences.',
    mathEquation: 'phase = inverse(q_shoulder,ref)(q_hat) - t_open; u = PD(g_ref - g_hat)',
    assumptions: 'Needs a prearmed independent hardware position trigger and calibrated encoder latency. Does not observe random physical separation shifts or restore derated motor torque.',
  },
  slow_calibration: {
    id: 'slow_calibration',
    label: 'Shot-to-Shot Slow Lead Calibration',
    shortLabel: 'Slow Trim',
    exactClassification: 'Outer-loop shot-to-shot integral lead trim (0.28 ms/deg) over 100-ball drift blocks',
    usesLocalEncoder: false,
    usesPrediction: false,
    summary: 'Adjusts gate lead offset after each delivery based on observed previous-ball elevation error to compensate slow systematic drift.',
    mathEquation: 'lead_{k+1} = clip(lead_k + 0.28·(θ_k − θ_target), −3, +3) ms',
    assumptions: 'Corrects slow drift across shots; cannot correct independent shot-to-shot random jitter.',
  },
  published_reference: {
    id: 'published_reference',
    label: 'Published Spring Reference (HIJ 2021)',
    shortLabel: 'Published Ref',
    exactClassification: 'Non-simulated literature launch speed reference (128.75 km/h = 80 mph)',
    usesLocalEncoder: false,
    usesPrediction: false,
    summary: 'Displays the published launch speed from Bickramdass, Persad & Loutan Jr. (2021) without solving spring-cam dynamics.',
    mathEquation: 'v_0 = 80 mph = 128.7475 km/h (literature value; spring ODE not solved)',
    assumptions: 'Not an independently simulated controller; active faults and actuator trials are disabled.',
  },
};

export function defaultControllerForConfig(configKey: ConfigKey): ControllerId {
  switch (configKey) {
    case 'A':
    case 'B':
      return 'open_loop';
    case 'C':
      return 'published_reference';
    case 'D':
      return 'v16_delayed';
    case 'E':
      return 'local_pd';
    case 'F':
      return 'local_predictive';
  }
}

export interface CompatibilityCheck {
  compatible: boolean;
  reason: string;
  incompatibleFaults: (keyof FaultModel)[];
}

export function checkControllerFaultCompatibility(
  configKey: ConfigKey,
  controllerId: ControllerId,
  faults: FaultModel
): CompatibilityCheck {
  if (configKey === 'C' || controllerId === 'published_reference') {
    const anyFault =
      faults.sharedTimingDelay ||
      faults.unpredictableSeparationShift ||
      faults.gripWear ||
      faults.motorThermalDerate ||
      faults.extraSensorLagMs > 0;
    if (configKey === 'C' && controllerId !== 'published_reference') {
      return {
        compatible: false,
        reason: 'Config C is a published spring-machine literature reference (HIJ 2021) and cannot execute electric servo controllers.',
        incompatibleFaults: [],
      };
    }
    if (configKey !== 'C' && controllerId === 'published_reference') {
      return {
        compatible: false,
        reason: 'Published Reference mode applies only to Config C (HIJ 2021 spring machine).',
        incompatibleFaults: [],
      };
    }
    if (anyFault) {
      return {
        compatible: false,
        reason: 'Active actuator, grip, and timing faults cannot be applied to Config C because spring-cam mechanics are not simulated.',
        incompatibleFaults: ['sharedTimingDelay', 'unpredictableSeparationShift', 'gripWear', 'motorThermalDerate', 'extraSensorLagMs'],
      };
    }
    return { compatible: true, reason: 'Published reference trajectory only.', incompatibleFaults: [] };
  }

  const ctrl = CONTROLLER_SPECS[controllerId];
  const badFaults: (keyof FaultModel)[] = [];

  // Shared upstream+local clock delay is meaningful specifically on local-clock controllers (E/F),
  // whereas on open-loop/v16_delayed upstream jitter ALREADY affects the entire single path.
  if (!ctrl.usesLocalEncoder && faults.sharedTimingDelay) {
    badFaults.push('sharedTimingDelay');
  }
  if (!ctrl.usesLocalEncoder && faults.extraSensorLagMs > 0) {
    badFaults.push('extraSensorLagMs');
  }

  if (badFaults.length > 0) {
    return {
      compatible: false,
      reason: `Controller "${ctrl.shortLabel}" has no independent local encoder loop, so local-clock faults (${badFaults.join(', ')}) do not physically exist on this controller.`,
      incompatibleFaults: badFaults,
    };
  }

  return {
    compatible: true,
    reason: 'Physically compatible mechanical, controller, and fault combination.',
    incompatibleFaults: [],
  };
}
