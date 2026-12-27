import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { simulateDelivery } from '../src/physics/simulator.ts';
import { generateAnsysLoadsCsv } from '../src/structural/structuralAudit.ts';
import { computeStructuralAnalysisIdentity } from '../src/validation/structuralIdentity.ts';
import { CAD_REVISION } from '../src/types/domain.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const stepReport = JSON.parse(fs.readFileSync(path.join(root, 'cad/V24_geometry_verification.json'), 'utf8'));
const stepSha = stepReport.stepGeometrySha256;

const configs = ['A', 'B', 'C', 'D', 'E', 'F'];
console.log('=== BowlingLab V24 Physics Baseline & SHA-256 ANSYS Handoff Package ===');
const summary = {};

for (const cfg of configs) {
  const res = simulateDelivery(cfg, {}, { dt: 0.0001 });
  const id = computeStructuralAnalysisIdentity(res, { stepGeometrySha256: stepSha });
  summary[cfg] = {
    cadRevision: CAD_REVISION,
    loadHistorySha256: id.loadHistorySha256,
    structuralAnalysisSha256: id.structuralAnalysisSha256,
    stepGeometrySha256: stepSha,
    loadHistoryFingerprint: `LH-${id.loadHistorySha256.slice(0, 12)}`,
    speedKmh: res.out ? Number(res.out.speed.toFixed(4)) : null,
    angleDeg: res.out ? Number(res.out.angle.toFixed(4)) : null,
    releaseMs: res.out ? Number((res.out.time * 1000).toFixed(2)) : null,
    reason: res.reason,
    energyErrJ: Number(res.err.toFixed(6)),
    energyResidualPct: Number(res.energyResidualPct.toFixed(5)),
    grossJ: Number(res.gross.toFixed(2)),
    peakShaftTorqueNm: Number(res.peakShaftTorqueNm.toFixed(2)),
    peakTubeBendNm: Number(res.peakTubeBendNm.toFixed(2)),
    armRootStressMPa: Number(res.structural.tubeRootBendStressMPa.toFixed(2)),
    armRootFoS: Number(res.structural.tubeFoS.toFixed(2)),
    shaftVonMisesMPa: Number(res.structural.shaftVonMisesMPa.toFixed(2)),
    shaftFoS: Number(res.structural.shaftFoS.toFixed(2)),
    firstNatFreqHz: Number(res.structural.firstNaturalFreqHz.toFixed(2)),
    fatigueFoS: Number(res.structural.fatigueFoS.toFixed(2)),
    bounceX: res.bouncePoint ? Number(res.bouncePoint.x.toFixed(3)) : null,
    wicketHit: res.wicket.anyHit,
    stumpsHit: res.wicket.stumpsHit,
    bailsDislodged: res.wicket.bailsDislodged,
    releaseAccurate: res.acceptance.releaseAccuracyAchieved,
    motorFeasible: res.acceptance.actuatorFeasible,
    thermalFeasible: res.acceptance.thermalFeasible,
    structurallyVerified: res.acceptance.structurallyVerified,
    combinedSuccess: res.acceptance.overallCombinedAcceptance,
  };
  console.log(`Config ${cfg}: v=${summary[cfg].speedKmh} km/h, ang=${summary[cfg].angleDeg}°, reason=${summary[cfg].reason}, lhSHA=${id.loadHistorySha256.slice(0, 12)}…, structSHA=${id.structuralAnalysisSha256.slice(0, 12)}…`);

  if (cfg !== 'C') {
    const csv = generateAnsysLoadsCsv(res);
    fs.writeFileSync(path.join(__dirname, `${cfg}_loads.csv`), csv);
  }
}

// Verify Bug 1 regression: Config F nominal vs Config F +2 ms shared timing delay MUST differ!
const fNom = simulateDelivery('F', {}, { dt: 0.0001 });
const fSd = simulateDelivery('F', { jitter: 2.0 }, { faultModel: { sharedTimingDelay: true }, dt: 0.0001 });
const shaNom = computeStructuralAnalysisIdentity(fNom, { stepGeometrySha256: stepSha }).loadHistorySha256;
const shaSd = computeStructuralAnalysisIdentity(fSd, { stepGeometrySha256: stepSha }).loadHistorySha256;
if (shaNom === shaSd) throw new Error('BUG 1 REGRESSION: Nominal F and Shared Delay produced identical SHA-256!');
console.log(`Bug 1 SHA-256 Proof: F_nom=${shaNom.slice(0, 16)}…  !=  F_shared_2ms=${shaSd.slice(0, 16)}…`);

fs.writeFileSync(path.join(__dirname, 'baseline_summary.json'), JSON.stringify(summary, null, 2));
console.log('Saved ansys/baseline_summary.json and A/B/D/E/F_loads.csv.');
