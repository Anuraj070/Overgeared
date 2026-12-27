// BowlingLab V21 — 12-Scenario Paired Common-Random-Numbers Controller Study (D vs E vs F)
// Plus timestep refinement check (0.20, 0.10, 0.05, 0.025 ms) on Config F nominal & worn grip.
// Reports honestly whether Config F outperforms Config E under each stress scenario.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMonteCarloBatch } from '../src/experiments/monteCarloCore.ts';
import { simulateDelivery } from '../src/physics/simulator.ts';
import { DEFAULT_UNCERTAINTY, NOMINAL_FAULTS } from '../src/types/domain.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const SEED = 21001;
const N = 200;

const scenarios = [
  { id: 'nominal_2ms', label: 'Nominal (±2 ms jitter)', fault: NOMINAL_FAULTS, ov: {}, unc: {} },
  { id: 'high_jitter_4ms', label: 'High Timing Jitter (±4 ms)', fault: NOMINAL_FAULTS, ov: {}, unc: { jitterRangeMs: 4.0 } },
  { id: 'low_jitter_0_5ms', label: 'Low Timing Jitter (±0.5 ms)', fault: NOMINAL_FAULTS, ov: {}, unc: { jitterRangeMs: 0.5 } },
  { id: 'shared_timing_delay', label: 'Shared Upstream + Local Delay', fault: { ...NOMINAL_FAULTS, sharedTimingDelay: true }, ov: {}, unc: {} },
  { id: 'separation_shift', label: 'Unpredictable Separation Shift', fault: { ...NOMINAL_FAULTS, unpredictableSeparationShift: true }, ov: {}, unc: {} },
  { id: 'sensor_lag_1ms', label: 'Extra Sensor Lag (+1.0 ms)', fault: { ...NOMINAL_FAULTS, extraSensorLagMs: 1.0 }, ov: {}, unc: {} },
  { id: 'sensor_lag_2_5ms', label: 'Extra Sensor Lag (+2.5 ms)', fault: { ...NOMINAL_FAULTS, extraSensorLagMs: 2.5 }, ov: {}, unc: {} },
  { id: 'encoder_noise_3x', label: 'High Encoder Noise (3×)', fault: { ...NOMINAL_FAULTS, encoderNoiseMult: 3.0 }, ov: {}, unc: {} },
  { id: 'grip_wear', label: 'Worn TPU Grip (210 N, μ=0.42)', fault: { ...NOMINAL_FAULTS, gripWear: true }, ov: {}, unc: {} },
  { id: 'motor_thermal_derate', label: 'Motor Thermal Derate (82%)', fault: { ...NOMINAL_FAULTS, motorThermalDerate: true }, ov: {}, unc: {} },
  { id: 'heavy_arm_plus20', label: 'Heavy Arm (+20% ma)', fault: NOMINAL_FAULTS, ov: { ma: 0.457705 * 1.2 }, unc: {} },
  { id: 'fast_135_kmh', label: 'High Speed Target (135 km/h)', fault: NOMINAL_FAULTS, ov: { goal: 135 }, unc: {} },
];

const controllers = [
  { key: 'D', ctrl: 'v16_delayed' },
  { key: 'E', ctrl: 'local_pd' },
  { key: 'F', ctrl: 'local_predictive' },
];

console.log(`=== BowlingLab V21 — 12-Scenario Paired CRN Controller Study (n=${N}, seed=${SEED}) ===`);
const results = [];
for (const sc of scenarios) {
  const row = { id: sc.id, label: sc.label, n: N, seed: SEED, configs: {} };
  for (const c of controllers) {
    try {
      const r = runMonteCarloBatch({
        runId: 21,
        experimentId: `ctrl-study-${sc.id}-${c.key}`,
        inputFingerprint: `v21-study-${sc.id}-${c.key}`,
        configKey: c.key,
        controllerId: c.ctrl,
        faultModel: sc.fault,
        overrides: sc.ov,
        uncertainty: { ...DEFAULT_UNCERTAINTY, ...sc.unc },
        seed: SEED,
        count: N,
        targetX: 16,
        targetY: 0,
        targetRadiusM: 1,
      });
      row.configs[c.key] = {
        controllerId: c.ctrl,
        compatible: true,
        passed: r.passed,
        passPct: Number(r.passPct.toFixed(2)),
        wilsonLowerPct: Number(r.wilsonLowerPct.toFixed(2)),
        wilsonUpperPct: Number(r.wilsonUpperPct.toFixed(2)),
        exceeds95LowerBound: r.exceeds95LowerBound,
        meanSpeedKmh: Number(r.meanSpeedKmh.toFixed(2)),
        speedSdKmh: Number(r.speedSdKmh.toFixed(2)),
        meanAngleDeg: Number(r.meanAngleDeg.toFixed(2)),
        angleSdDeg: Number(r.angleSdDeg.toFixed(2)),
        earlyCount: r.earlyCount,
        clipCount: r.clipCount,
        retainedCount: r.retainedCount,
      };
    } catch (err) {
      row.configs[c.key] = {
        controllerId: c.ctrl,
        compatible: false,
        incompatibleReason: err instanceof Error ? err.message : String(err),
        passPct: null,
      };
    }
  }
  const dPct = row.configs.D.passPct;
  const ePct = row.configs.E.passPct;
  const fPct = row.configs.F.passPct;
  row.deltas = {
    F_minus_E_pp: fPct !== null && ePct !== null ? Number((fPct - ePct).toFixed(2)) : null,
    F_minus_D_pp: fPct !== null && dPct !== null ? Number((fPct - dPct).toFixed(2)) : null,
    E_minus_D_pp: ePct !== null && dPct !== null ? Number((ePct - dPct).toFixed(2)) : null,
  };
  row.fOutperformsE = fPct !== null && ePct !== null && fPct > ePct + 1e-6;
  const fmt = (v) => (v === null ? '  N/A ' : `${v.toFixed(1).padStart(5)}%`);
  const dFE = row.deltas.F_minus_E_pp;
  console.log(
    `${sc.label.padEnd(32)} | D=${fmt(dPct)} | E=${fmt(ePct)} | F=${fmt(fPct)} | F-E=${dFE === null ? 'N/A' : (dFE >= 0 ? '+' : '') + dFE.toFixed(1) + ' pp'}`
  );
  results.push(row);
}

// Timestep refinement study (0.20, 0.10, 0.05, 0.025 ms)
console.log('\n=== Timestep Refinement Study (Config F) ===');
const dts = [0.0002, 0.0001, 0.00005, 0.000025];
const dtStudy = { nominal: [], grip_wear: [] };
for (const [mode, fault] of [['nominal', NOMINAL_FAULTS], ['grip_wear', { ...NOMINAL_FAULTS, gripWear: true }]]) {
  for (const dt of dts) {
    const res = simulateDelivery('F', {}, { controllerId: 'local_predictive', faultModel: fault, dt });
    const entry = {
      dtMs: Number((dt * 1000).toFixed(3)),
      speedKmh: res.out ? Number(res.out.speed.toFixed(4)) : null,
      angleDeg: res.out ? Number(res.out.angle.toFixed(4)) : null,
      releaseTimeMs: res.out ? Number((res.out.time * 1000).toFixed(4)) : null,
      reason: res.reason,
      energyResidualPct: Number(res.energyResidualPct.toFixed(5)),
    };
    dtStudy[mode].push(entry);
    console.log(
      `F_${mode.padEnd(9)} dt=${entry.dtMs.toFixed(3)} ms | ${entry.reason.padEnd(11)} | v=${entry.speedKmh} km/h | ang=${entry.angleDeg}° | t=${entry.releaseTimeMs} ms | err=${entry.energyResidualPct}%`
    );
  }
}

const fBeatsECount = results.filter((r) => r.fOutperformsE).length;
const fTiesECount = results.filter((r) => r.deltas.F_minus_E_pp !== null && Math.abs(r.deltas.F_minus_E_pp) < 1e-6).length;
const fLosesECount = results.filter((r) => r.deltas.F_minus_E_pp !== null && r.deltas.F_minus_E_pp < -1e-6).length;

const output = {
  generatedAt: new Date().toISOString(),
  softwareVersion: '21.0.0',
  seed: SEED,
  samplesPerConfigPerScenario: N,
  summary: {
    totalScenarios: results.length,
    fStrictlyBeatsE: fBeatsECount,
    fTiesE: fTiesECount,
    fTrailsE: fLosesECount,
    honestFinding:
      fBeatsECount > 0
        ? `Config F strictly outperformed Config E in ${fBeatsECount}/${results.length} scenarios, tied in ${fTiesECount}, and trailed in ${fLosesECount}.`
        : `Across all ${results.length} tested scenarios (n=${N}, seed=${SEED}), Config F did not outperform Config E (ties: ${fTiesECount}, trails: ${fLosesECount}). Predictive feedforward offers no clear reliability margin over fast local PD under the current actuator/sensor model.`,
  },
  scenarios: results,
  timestepRefinement: dtStudy,
};

fs.mkdirSync(path.join(root, 'reports'), { recursive: true });
fs.writeFileSync(path.join(root, 'reports', 'v21_controller_study.json'), JSON.stringify(output, null, 2));
console.log(`\nSummary: ${output.summary.honestFinding}`);
console.log('Saved reports/v21_controller_study.json');
