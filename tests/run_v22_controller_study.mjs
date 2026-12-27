// BowlingLab V22 — Rigorous Paired CRN Controller Robustness & Timestep Convergence Study
// Primary Validation: n = 1,000 trials per config per scenario (independent validation seed 22002)
// Tuning Reference:   separate seed 11001 (never recycled as validation evidence!)
// Final Nominal Check: n = 10,000 trials for D, E, F, and V22 Causal Observer (`local_adaptive`)
// Also runs timestep refinement (0.20, 0.10, 0.05, 0.025 ms) and gear-backlash sensitivity (0..0.5 deg).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMonteCarloBatch } from '../src/experiments/monteCarloCore.ts';
import { simulateDelivery } from '../src/physics/simulator.ts';
import { DEFAULT_UNCERTAINTY, NOMINAL_FAULTS } from '../src/types/domain.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const VAL_SEED = 22002;
const N_PRIMARY = 1000;
const N_NOMINAL_FINAL = 10000;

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
  { key: 'D', ctrl: 'v16_delayed', label: 'D (Open)' },
  { key: 'E', ctrl: 'local_pd', label: 'E (Local PD)' },
  { key: 'F', ctrl: 'local_predictive', label: 'F (V21 Pred)' },
  { key: 'F_OBS', cfg: 'F', ctrl: 'local_adaptive', label: 'F+Obs (V22)' },
];

console.log(`=== BowlingLab V22 — 12-Scenario Paired CRN Study (n=${N_PRIMARY}, valSeed=${VAL_SEED}) ===`);
const results = [];
for (const sc of scenarios) {
  const row = { id: sc.id, label: sc.label, n: N_PRIMARY, seed: VAL_SEED, configs: {} };
  for (const c of controllers) {
    const cfgKey = c.cfg ?? c.key;
    try {
      const r = runMonteCarloBatch({
        runId: 22,
        experimentId: `v22-study-${sc.id}-${c.key}`,
        inputFingerprint: `v22-study-${sc.id}-${c.key}`,
        configKey: cfgKey,
        controllerId: c.ctrl,
        faultModel: sc.fault,
        overrides: sc.ov,
        uncertainty: { ...DEFAULT_UNCERTAINTY, ...sc.unc },
        seed: VAL_SEED,
        count: N_PRIMARY,
        targetX: 16,
        targetY: 0,
        targetRadiusM: 1,
        skipFlightForLargeN: true,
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
        p05SpeedKmh: Number(r.p05SpeedKmh.toFixed(2)),
        p95SpeedKmh: Number(r.p95SpeedKmh.toFixed(2)),
        meanAngleDeg: Number(r.meanAngleDeg.toFixed(2)),
        angleSdDeg: Number(r.angleSdDeg.toFixed(2)),
        p05AngleDeg: Number(r.p05AngleDeg.toFixed(2)),
        p95AngleDeg: Number(r.p95AngleDeg.toFixed(2)),
        earlyCount: r.earlyCount,
        clipCount: r.clipCount,
        angleMissCount: r.angleMissCount,
        speedMissCount: r.speedMissCount,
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
  const fmt = (v) => (v === null ? '  N/A ' : `${v.toFixed(1).padStart(5)}%`);
  const dPct = row.configs.D.passPct;
  const ePct = row.configs.E.passPct;
  const fPct = row.configs.F.passPct;
  const oPct = row.configs.F_OBS.passPct;
  row.deltas = {
    F_minus_E_pp: Number((fPct - ePct).toFixed(2)),
    Obs_minus_E_pp: Number((oPct - ePct).toFixed(2)),
    Obs_minus_F_pp: Number((oPct - fPct).toFixed(2)),
    E_minus_D_pp: dPct !== null ? Number((ePct - dPct).toFixed(2)) : null,
  };
  console.log(
    `${sc.label.padEnd(32)} | D=${fmt(dPct)} | E=${fmt(ePct)} | F=${fmt(fPct)} | Obs=${fmt(oPct)} | Obs-E=${oPct - ePct >= 0 ? '+' : ''}${(oPct - ePct).toFixed(1)} pp`
  );
  results.push(row);
}

// Final 10,000-trial nominal reliability claim validation (independent seed 33003)
console.log(`\n=== Final Nominal Claim Validation (n=${N_NOMINAL_FINAL}, seed=33003) ===`);
const nominal10k = {};
for (const c of controllers) {
  const cfgKey = c.cfg ?? c.key;
  const r = runMonteCarloBatch({
    runId: 2210,
    experimentId: `v22-10k-nom-${c.key}`,
    inputFingerprint: `v22-10k-nom-${c.key}`,
    configKey: cfgKey,
    controllerId: c.ctrl,
    faultModel: NOMINAL_FAULTS,
    overrides: {},
    uncertainty: DEFAULT_UNCERTAINTY,
    seed: 33003,
    count: N_NOMINAL_FINAL,
    targetX: 16,
    targetY: 0,
    targetRadiusM: 1,
    skipFlightForLargeN: true,
  });
  nominal10k[c.key] = {
    controllerId: c.ctrl,
    n: r.completed,
    passed: r.passed,
    passPct: Number(r.passPct.toFixed(3)),
    wilsonLowerPct: Number(r.wilsonLowerPct.toFixed(3)),
    wilsonUpperPct: Number(r.wilsonUpperPct.toFixed(3)),
    exceeds95LowerBound: r.exceeds95LowerBound,
    meanSpeedKmh: Number(r.meanSpeedKmh.toFixed(3)),
    speedSdKmh: Number(r.speedSdKmh.toFixed(3)),
    meanAngleDeg: Number(r.meanAngleDeg.toFixed(3)),
    angleSdDeg: Number(r.angleSdDeg.toFixed(3)),
    elapsedMs: Math.round(r.elapsedMs),
  };
  console.log(
    `${c.label.padEnd(14)}: pass=${r.passPct.toFixed(2)}% [${r.wilsonLowerPct.toFixed(2)}%, ${r.wilsonUpperPct.toFixed(2)}%] >95%=${r.exceeds95LowerBound} (${Math.round(r.elapsedMs)} ms)`
  );
}

// Timestep refinement (0.20, 0.10, 0.05, 0.025 ms)
console.log('\n=== Timestep Refinement (Config F nominal & worn grip) ===');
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
      peakShaftTorqueNm: Number(res.peakShaftTorqueNm.toFixed(2)),
      peakCurrentA: Number(res.stats[0].peakCurrentA.toFixed(2)),
      reason: res.reason,
      energyResidualPct: Number(res.energyResidualPct.toFixed(5)),
      wicketHit: res.wicket.anyHit,
    };
    dtStudy[mode].push(entry);
    console.log(
      `F_${mode.padEnd(9)} dt=${entry.dtMs.toFixed(3)} ms | ${entry.reason.padEnd(11)} | v=${entry.speedKmh} | ang=${entry.angleDeg}° | t=${entry.releaseTimeMs} ms | err=${entry.energyResidualPct}%`
    );
  }
}

// Gear backlash sensitivity (shoulder deadband 0, 0.1, 0.25, 0.5 deg)
console.log('\n=== Gear Backlash Sensitivity (Config F nominal) ===');
const backlashStudy = [0, 0.1, 0.25, 0.5].map((deg) => {
  const res = simulateDelivery('F', { gearBacklashDeg: deg }, { dt: 0.0001 });
  const row = {
    backlashDeg: deg,
    speedKmh: res.out ? Number(res.out.speed.toFixed(3)) : null,
    angleDeg: res.out ? Number(res.out.angle.toFixed(3)) : null,
    reason: res.reason,
    energyResidualPct: Number(res.energyResidualPct.toFixed(5)),
    passRelease: res.acceptance.releaseAccurate,
  };
  console.log(`Backlash ${deg.toFixed(2)}° -> v=${row.speedKmh} km/h, ang=${row.angleDeg}°, ${row.reason}, pass=${row.passRelease}`);
  return row;
});

const obsBeatsE = results.filter((r) => r.deltas.Obs_minus_E_pp > 0).length;
const obsBeatsF = results.filter((r) => r.deltas.Obs_minus_F_pp > 0).length;
const fBeatsE = results.filter((r) => r.deltas.F_minus_E_pp > 0).length;

const output = {
  generatedAt: new Date().toISOString(),
  softwareVersion: '22.0.0',
  tuningSeed: 11001,
  validationSeed: VAL_SEED,
  nominal10kSeed: 33003,
  samplesPerConfigPerScenario: N_PRIMARY,
  summary: {
    fBeatsE,
    obsBeatsE,
    obsBeatsF,
    totalScenarios: results.length,
    honestFinding:
      `Independent validation (n=${N_PRIMARY}/scenario, seed=${VAL_SEED}): V21 Config F beat E in ${fBeatsE}/${results.length} scenarios; ` +
      `V22 Causal Observer (local_adaptive) beat E in ${obsBeatsE}/${results.length} and beat F in ${obsBeatsF}/${results.length}. ` +
      `10,000-trial nominal (seed=33003): E=${nominal10k.E.passPct}% [LB ${nominal10k.E.wilsonLowerPct}%], ` +
      `F=${nominal10k.F.passPct}% [LB ${nominal10k.F.wilsonLowerPct}%], ` +
      `F+Obs=${nominal10k.F_OBS.passPct}% [LB ${nominal10k.F_OBS.wilsonLowerPct}%], D=${nominal10k.D.passPct}%.`,
  },
  scenarios: results,
  nominal10kValidation: nominal10k,
  timestepRefinement: dtStudy,
  gearBacklashSensitivity: backlashStudy,
};

fs.mkdirSync(path.join(root, 'reports'), { recursive: true });
fs.writeFileSync(path.join(root, 'reports', 'v22_controller_study.json'), JSON.stringify(output, null, 2));
console.log(`\n${output.summary.honestFinding}`);
console.log('Saved reports/v22_controller_study.json');
