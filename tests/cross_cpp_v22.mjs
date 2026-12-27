import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runMonteCarloBatch } from '../src/experiments/monteCarloCore.ts';
import { DEFAULT_UNCERTAINTY, NOMINAL_FAULTS } from '../src/types/domain.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const cppSrc = path.join(root, 'cpp', 'bench.cpp');
const binPath = path.join(root, 'cpp', 'bench_v22');

console.log('=== BowlingLab V22 — Independent C++17 vs TypeScript Cross-Check (150 draws, dt=0.10 ms) ===');
if (!fs.existsSync(binPath)) {
  execFileSync('clang++', ['-O3', '-std=c++17', cppSrc, '-o', binPath], { stdio: 'inherit' });
}

const cases = [
  { label: 'Config D (Open Timing)', cfg: 'D', ctrl: 'v16_delayed', fault: NOMINAL_FAULTS, cppMode: '5', lead: '1.95', gain: '25' },
  { label: 'Config E (Local PD)', cfg: 'E', ctrl: 'local_pd', fault: NOMINAL_FAULTS, cppMode: '6', lead: '2.10', gain: '25' },
  { label: 'Config F (Scalar Predictive)', cfg: 'F', ctrl: 'local_predictive', fault: NOMINAL_FAULTS, cppMode: '7', lead: '2.55', gain: '35' },
  { label: 'Config F + Shared Timing Delay', cfg: 'F', ctrl: 'local_predictive', fault: { ...NOMINAL_FAULTS, sharedTimingDelay: true }, cppMode: '9', lead: '2.55', gain: '35' },
];

const report = [];
for (const c of cases) {
  const cppCsv = execFileSync(binPath, ['150', c.cppMode, c.lead, c.gain, '17192027', '0.0001'], {
    encoding: 'utf8',
  }).trim();
  const lines = cppCsv.split('\n');
  let cppPassed = 0, cppSpeedSum = 0, cppAngleSum = 0, cppN = 0;
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map(Number);
    if (cols.length < 15) continue;
    cppN++;
    cppSpeedSum += cols[10];
    cppAngleSum += cols[11];
    if (Math.abs(cols[10] - 125) <= 3.75 && Math.abs(cols[11] - -3) <= 1.0 && cols[13] === 0 && cols[14] === 0) cppPassed++;
  }
  const cppPassPct = cppN ? (cppPassed / cppN) * 100 : 0;
  const cppMeanV = cppN ? cppSpeedSum / cppN : 0;
  const cppMeanAng = cppN ? cppAngleSum / cppN : 0;

  const tsRes = runMonteCarloBatch({
    runId: 220, experimentId: `cpp-x-${c.cfg}`, inputFingerprint: `fp-cpp-${c.cfg}`,
    configKey: c.cfg, controllerId: c.ctrl, faultModel: c.fault, overrides: {},
    uncertainty: DEFAULT_UNCERTAINTY, seed: 17192027, count: 150,
    targetX: 16, targetY: 0, targetRadiusM: 1,
  });

  const deltaSpeedPct = (Math.abs(cppMeanV - tsRes.meanSpeedKmh) / Math.max(cppMeanV, 1)) * 100;
  const deltaAngleDeg = Math.abs(cppMeanAng - tsRes.meanAngleDeg);
  console.log(
    `${c.label}: C++ pass=${cppPassPct.toFixed(2)}% (v=${cppMeanV.toFixed(2)} km/h, ang=${cppMeanAng.toFixed(2)}°) | ` +
    `TS V22 pass=${tsRes.passPct.toFixed(2)}% (v=${tsRes.meanSpeedKmh.toFixed(2)} km/h, ang=${tsRes.meanAngleDeg.toFixed(2)}°) | ` +
    `Δv=${deltaSpeedPct.toFixed(3)}%, Δang=${deltaAngleDeg.toFixed(3)}°`
  );
  if (deltaSpeedPct > 1.0 || deltaAngleDeg > 0.5) {
    throw new Error(`C++ vs TS disagreement exceeded tolerance on ${c.label}`);
  }
  report.push({
    case: c.label, n: cppN,
    dtSec: 0.0001,
    cppPassPct: Number(cppPassPct.toFixed(2)),
    tsPassPct: Number(tsRes.passPct.toFixed(2)),
    cppMeanSpeedKmh: Number(cppMeanV.toFixed(3)),
    tsMeanSpeedKmh: Number(tsRes.meanSpeedKmh.toFixed(3)),
    deltaSpeedPct: Number(deltaSpeedPct.toFixed(4)),
    cppMeanAngleDeg: Number(cppMeanAng.toFixed(3)),
    tsMeanAngleDeg: Number(tsRes.meanAngleDeg.toFixed(3)),
    deltaAngleDeg: Number(deltaAngleDeg.toFixed(4)),
    tsWilson95: [Number(tsRes.wilsonLowerPct.toFixed(2)), Number(tsRes.wilsonUpperPct.toFixed(2))],
    passed: true,
  });
}

fs.writeFileSync(path.join(root, 'cpp', 'v22_cpp_crosscheck.json'), JSON.stringify(report, null, 2));
console.log('Saved cpp/v22_cpp_crosscheck.json cleanly. ALL C++17 CROSS-CHECKS PASSED.');
