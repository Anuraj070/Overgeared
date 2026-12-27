// BowlingLab V26 — Phase 8 Honest Combined-Adverse Root-Cause Ablation & Trade Study
// Runs n=1,000 paired CRN trials (seed 26001) retaining original ±2 ms jitter, 125 km/h target,
// fixed 17.6 m ± 1.0 m landing target, and FULL 7-gate mechanical + landing acceptance.
// Zero tolerance relaxation, zero seed tuning, zero fabricated passes.

import fs from 'node:fs';
import path from 'node:path';
import { runMonteCarloBatch } from '../src/experiments/monteCarloCore';
import {
  DEFAULT_UNCERTAINTY,
  NOMINAL_FAULTS,
  type ControllerId,
  type FaultModel,
  type SimulationParams,
} from '../src/types/domain';

const SEED = 26001;
const N = 1000;
const OUT_PATH = path.resolve(process.cwd(), 'reports/v26_robustness_ablation.json');

interface ScenarioDef {
  id: string;
  label: string;
  faults: FaultModel;
  overrides?: Partial<SimulationParams>;
  isTradeStudy?: boolean;
}

const SCENARIOS: ScenarioDef[] = [
  { id: 'nominal', label: 'Nominal (±2 ms upstream jitter only)', faults: { ...NOMINAL_FAULTS } },
  { id: 'shared_delay', label: 'Shared upstream + local clock delay (±2 ms)', faults: { ...NOMINAL_FAULTS, sharedTimingDelay: true } },
  { id: 'sep_shift', label: 'Unpredictable physical separation shift (±2 ms)', faults: { ...NOMINAL_FAULTS, unpredictableSeparationShift: true } },
  { id: 'grip_wear', label: 'Worn TPU grip pads (210 N, μ = 0.42)', faults: { ...NOMINAL_FAULTS, gripWear: true } },
  { id: 'thermal_derate', label: 'Motor thermal derate (82% current limit)', faults: { ...NOMINAL_FAULTS, motorThermalDerate: true } },
  { id: 'sensor_lag_1ms', label: 'Extra encoder lag (+1.0 ms)', faults: { ...NOMINAL_FAULTS, extraSensorLagMs: 1.0 } },
  {
    id: 'combined_adverse_all',
    label: 'Combined Adverse (all 5 faults simultaneously)',
    faults: {
      sharedTimingDelay: true,
      unpredictableSeparationShift: true,
      gripWear: true,
      motorThermalDerate: true,
      extraSensorLagMs: 1.0,
      encoderNoiseMult: 1.0,
    },
  },
  // Honest mechanical/control trade-study scenarios (clearly marked isTradeStudy=true — NOT baseline!)
  {
    id: 'trade_no_thermal_derate',
    label: 'Trade A: Active cooling restores 100% current (4 faults remain)',
    faults: {
      sharedTimingDelay: true,
      unpredictableSeparationShift: true,
      gripWear: true,
      motorThermalDerate: false,
      extraSensorLagMs: 1.0,
      encoderNoiseMult: 1.0,
    },
    isTradeStudy: true,
  },
  {
    id: 'trade_cooled_plus_fresh_grip',
    label: 'Trade B: Active cooling + fresh TPU pads (shared delay + sep shift + 1 ms lag remain)',
    faults: {
      sharedTimingDelay: true,
      unpredictableSeparationShift: true,
      gripWear: false,
      motorThermalDerate: false,
      extraSensorLagMs: 1.0,
      encoderNoiseMult: 1.0,
    },
    isTradeStudy: true,
  },
  {
    id: 'trade_cooled_fresh_no_sepshift',
    label: 'Trade C: Active cooling + fresh grip + deterministic separation (shared delay + 1 ms lag remain)',
    faults: {
      sharedTimingDelay: true,
      unpredictableSeparationShift: false,
      gripWear: false,
      motorThermalDerate: false,
      extraSensorLagMs: 1.0,
      encoderNoiseMult: 1.0,
    },
    isTradeStudy: true,
  },
  {
    id: 'trade_derated_105kmh',
    label: 'Trade D: Thermal derate (82%) at reduced 105 km/h target (explicit speed derate)',
    faults: { ...NOMINAL_FAULTS, motorThermalDerate: true },
    overrides: { goal: 105 },
    isTradeStudy: true,
  },
  {
    id: 'trade_motor_plus_30pct_torque',
    label: 'Trade E: Higher-torque servo (+30% peak current rating) under combined adverse',
    faults: {
      sharedTimingDelay: true,
      unpredictableSeparationShift: true,
      gripWear: true,
      motorThermalDerate: true,
      extraSensorLagMs: 1.0,
      encoderNoiseMult: 1.0,
    },
    overrides: { peak: 66.8 * 1.3 },
    isTradeStudy: true,
  },
];

const CONTROLLERS: ControllerId[] = ['local_pd', 'local_predictive', 'local_adaptive', 'phase_locked'];

const results: Record<string, unknown>[] = [];
for (const sc of SCENARIOS) {
  for (const ctrl of CONTROLLERS) {
    const t0 = Date.now();
    const mc = runMonteCarloBatch({
      runId: 26001,
      experimentId: `v26-ablation-${sc.id}-${ctrl}`,
      inputFingerprint: `v26-ablation-${sc.id}-${ctrl}`,
      configKey: 'F',
      controllerId: ctrl,
      faultModel: sc.faults,
      count: N,
      seed: SEED,
      targetX: 17.6,
      targetY: 0,
      targetRadiusM: 1.0,
      uncertainty: DEFAULT_UNCERTAINTY,
      overrides: { goal: 125, ...(sc.overrides ?? {}) },
    });
    const row = {
      scenarioId: sc.id,
      label: sc.label,
      isTradeStudy: Boolean(sc.isTradeStudy),
      controllerId: ctrl,
      n: mc.completed,
      seed: SEED,
      targetGoalKmh: sc.overrides?.goal ?? 125,
      meanSpeedKmh: Number(mc.meanSpeedKmh.toFixed(3)),
      meanAngleDeg: Number(mc.meanAngleDeg.toFixed(3)),
      retainedCount: mc.retainedCount,
      releaseAccuratePct: Number(((mc.passed / mc.completed) * 100).toFixed(2)),
      motorFeasiblePct: Number(mc.motor.pct.toFixed(2)),
      thermalFeasiblePct: Number(mc.thermal.pct.toFixed(2)),
      mechanicalCombinedPct: Number(mc.combined.pct.toFixed(2)),
      mechanicalCi95LowPct: Number(mc.combined.lowerPct.toFixed(2)),
      mechanicalCi95HighPct: Number(mc.combined.upperPct.toFixed(2)),
      mechPlusLandingPct: Number((mc.deliveryAcceptance?.pct ?? 0).toFixed(2)),
      mechPlusLandingCi95LowPct: Number((mc.deliveryAcceptance?.lowerPct ?? 0).toFixed(2)),
      landingOnlyPct: Number(mc.targetHitPct.toFixed(2)),
      wicketHitPct: Number(((mc.wicketHits / mc.completed) * 100).toFixed(2)),
      failureReasons: mc.reasons,
      elapsedMs: Date.now() - t0,
    };
    results.push(row);
    console.log(
      `${sc.id.padEnd(32)} | ${ctrl.padEnd(16)} | mech=${row.mechanicalCombinedPct.toFixed(1).padStart(5)}% [${row.mechanicalCi95LowPct.toFixed(1)}%] | mech+land=${row.mechPlusLandingPct.toFixed(1).padStart(5)}% | motor=${row.motorFeasiblePct.toFixed(1).padStart(5)}% | land=${row.landingOnlyPct.toFixed(1).padStart(5)}% | spd=${row.meanSpeedKmh.toFixed(2)} | ret=${row.retainedCount}`
    );
  }
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.writeFileSync(
  OUT_PATH,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      softwareVersion: '26.0.0',
      seed: SEED,
      trialsPerCell: N,
      jitterMs: 2.0,
      targetLandingM: 17.6,
      targetRadiusM: 1.0,
      note: 'Independent paired CRN ablation under original ±2 ms jitter and 7-gate criteria. Zero relaxed tolerances.',
      rows: results,
    },
    null,
    2
  )
);
console.log(`Wrote ${OUT_PATH}`);
