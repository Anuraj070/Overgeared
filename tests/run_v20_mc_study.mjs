import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMonteCarloBatch } from '../src/experiments/monteCarloCore.ts';
import { defaultControllerForConfig } from '../src/controllers/controllerModels.ts';
import { DEFAULT_UNCERTAINTY, NOMINAL_FAULTS } from '../src/types/domain.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const scenarios = [
  { id: 'D_nominal', label: 'Config D — Delayed Release (Nominal ±2 ms)', cfg: 'D', ctrl: 'v16_delayed', fault: NOMINAL_FAULTS, ov: {} },
  { id: 'E_nominal', label: 'Config E — Local Encoder PD (Nominal ±2 ms)', cfg: 'E', ctrl: 'local_pd', fault: NOMINAL_FAULTS, ov: {} },
  { id: 'F_nominal', label: 'Config F — Scalar Predictive (Nominal ±2 ms)', cfg: 'F', ctrl: 'local_predictive', fault: NOMINAL_FAULTS, ov: {} },
  { id: 'F_active_shared', label: 'Active Config F + Shared Clock Delay', cfg: 'F', ctrl: defaultControllerForConfig('F'), fault: { ...NOMINAL_FAULTS, sharedTimingDelay: true }, ov: {} },
  { id: 'F_explicit_shared', label: 'Explicit local_predictive + Shared Clock Delay', cfg: 'F', ctrl: 'local_predictive', fault: { ...NOMINAL_FAULTS, sharedTimingDelay: true }, ov: {} },
  { id: 'F_explicit_sep', label: 'Explicit local_predictive + Separation Shift', cfg: 'F', ctrl: 'local_predictive', fault: { ...NOMINAL_FAULTS, unpredictableSeparationShift: true }, ov: {} },
  { id: 'F_grip_wear', label: 'Config F + Worn TPU Grip (210 N, μ=0.42)', cfg: 'F', ctrl: 'local_predictive', fault: { ...NOMINAL_FAULTS, gripWear: true }, ov: {} },
  { id: 'F_thermal', label: 'Config F + Hot Motor Thermal Derate (82%)', cfg: 'F', ctrl: 'local_predictive', fault: { ...NOMINAL_FAULTS, motorThermalDerate: true }, ov: {} },
  { id: 'F_ma_1_5', label: 'Config F + Modified Arm Mass 1.50 kg (Defect 1 Proof)', cfg: 'F', ctrl: 'local_predictive', fault: NOMINAL_FAULTS, ov: { ma: 1.5 } },
  { id: 'F_ma_2_79', label: 'Config F + Modified Arm Mass 2.79 kg (Defect 1 Proof)', cfg: 'F', ctrl: 'local_predictive', fault: NOMINAL_FAULTS, ov: { ma: 2.79 } },
];

console.log('=== BowlingLab V20 — 1,000-Delivery Paired Monte Carlo Study (Seed 771) ===');
const out = [];
for (const sc of scenarios) {
  const r = runMonteCarloBatch({
    runId: 1, experimentId: sc.id, inputFingerprint: `study-${sc.id}`,
    configKey: sc.cfg, controllerId: sc.ctrl, faultModel: sc.fault, overrides: sc.ov,
    uncertainty: DEFAULT_UNCERTAINTY, seed: 771, count: 1000,
    targetX: 16, targetY: 0, targetRadiusM: 1,
  });
  console.log(
    `${sc.label}: pass=${r.passPct.toFixed(2)}% [${r.wilsonLowerPct.toFixed(2)}%, ${r.wilsonUpperPct.toFixed(2)}%] ` +
    `>95%=${r.exceeds95LowerBound} | meanV=${r.meanSpeedKmh.toFixed(2)} km/h | meanAng=${r.meanAngleDeg.toFixed(2)}° | ` +
    `early=${r.earlyCount} clip=${r.clipCount} ret=${r.retainedCount} | ${r.elapsedMs.toFixed(0)} ms`
  );
  out.push({
    id: sc.id, label: sc.label, configKey: sc.cfg, controllerId: sc.ctrl,
    overrides: sc.ov, n: r.completed, seed: 771, passed: r.passed,
    passPct: Number(r.passPct.toFixed(2)),
    wilsonLowerPct: Number(r.wilsonLowerPct.toFixed(2)),
    wilsonUpperPct: Number(r.wilsonUpperPct.toFixed(2)),
    exceeds95LowerBound: r.exceeds95LowerBound,
    meanSpeedKmh: Number(r.meanSpeedKmh.toFixed(2)),
    speedSdKmh: Number(r.speedSdKmh.toFixed(2)),
    meanAngleDeg: Number(r.meanAngleDeg.toFixed(2)),
    angleSdDeg: Number(r.angleSdDeg.toFixed(2)),
    earlyCount: r.earlyCount, clipCount: r.clipCount, retainedCount: r.retainedCount,
    wicketHitPct: Number(r.wicketHitPct.toFixed(1)),
    targetHitPct: Number(r.targetHitPct.toFixed(1)),
    elapsedMs: Math.round(r.elapsedMs),
  });
}

fs.writeFileSync(path.join(root, 'reports', 'v20_mc_1000_study.json'), JSON.stringify(out, null, 2));
console.log('Saved reports/v20_mc_1000_study.json');
