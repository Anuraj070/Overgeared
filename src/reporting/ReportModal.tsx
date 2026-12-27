import React from 'react';
import type { ExperimentSnapshot, RecordedDelivery } from '../types/domain';
import { CONFIG_META, DELIVERY_PRESETS } from '../physics/configs';
import { CONTROLLER_SPECS } from '../controllers/controllerModels';
import stepReport from '../../cad/V26_geometry_verification.json';

interface ReportModalProps {
  snapshot: ExperimentSnapshot;
  viewportImageUrl: string;
  activeDeliveryRecord?: RecordedDelivery;
  onClose: () => void;
}

export const ReportModal: React.FC<ReportModalProps> = ({
  snapshot,
  viewportImageUrl,
  activeDeliveryRecord,
  onClose,
}) => {
  const res = activeDeliveryRecord ? activeDeliveryRecord.result : snapshot.deliveryResult;
  const meta = CONFIG_META[snapshot.configKey];
  const ctrl = CONTROLLER_SPECS[snapshot.controllerId];

  // Strict exact-identity match — never attach statistics from a different snapshot
  const validMc =
    snapshot.monteCarlo &&
    snapshot.monteCarlo.inputFingerprint === snapshot.inputFingerprint &&
    snapshot.monteCarlo.configKey === snapshot.configKey &&
    snapshot.monteCarlo.controllerId === snapshot.controllerId
      ? snapshot.monteCarlo
      : null;

  const validAnsys =
    snapshot.ansys &&
    snapshot.ansys.compatible &&
    snapshot.ansys.configKey === snapshot.configKey &&
    snapshot.ansys.cadRevision === snapshot.cadRevision &&
    snapshot.ansys.loadHistoryFingerprint === snapshot.loadHistoryFingerprint &&
    (!snapshot.ansys.structuralAnalysisSha256 ||
      !snapshot.structuralAnalysisSha256 ||
      snapshot.ansys.structuralAnalysisSha256 === snapshot.structuralAnalysisSha256)
      ? snapshot.ansys
      : null;

  const activeFaultLabels = [
    snapshot.faultModel.sharedTimingDelay && 'Shared Timing Delay',
    snapshot.faultModel.unpredictableSeparationShift && 'Unpredictable Separation Shift',
    snapshot.faultModel.gripWear && 'Worn TPU Grip Pads',
    snapshot.faultModel.motorThermalDerate && 'Motor Thermal Derate (82%)',
  ].filter(Boolean) as string[];

  const gateRows: [string, string][] = [
    ['1. Ball Released', res.isLiteratureReference ? 'REF' : res.acceptance.ballReleased ? 'PASS' : 'FAIL'],
    ['2. Target Velocity (±3%)', res.isLiteratureReference ? 'REF' : res.acceptance.targetVelocityAchieved ? 'PASS' : 'FAIL'],
    ['3. Release Accuracy (±1° & clear)', res.isLiteratureReference ? 'REF' : res.acceptance.releaseAccuracyAchieved ? 'PASS' : 'FAIL'],
    ['4. Actuator Feasible', res.isLiteratureReference ? 'REF' : res.acceptance.actuatorFeasible ? 'PASS' : 'FAIL'],
    ['5. Thermal Feasible', res.isLiteratureReference ? 'REF' : res.acceptance.thermalFeasible ? 'PASS' : 'FAIL'],
    ['6. Structurally Verified (FEA)', res.acceptance.structurallyVerified ? 'VERIFIED' : 'PENDING'],
    ['7. Mechanical Acceptance (1–5)', res.isLiteratureReference ? 'PUBLISHED REF' : res.acceptance.overallCombinedAcceptance ? 'PASS' : 'FAIL'],
  ];

  const replayNote = activeDeliveryRecord?.isReplaySource
    ? `REPLAY SOURCE · ${activeDeliveryRecord.deliveryId} · Ball #${activeDeliveryRecord.ballNumber} · ${DELIVERY_PRESETS[activeDeliveryRecord.presetId]?.label ?? activeDeliveryRecord.presetId}`
    : null;

  const buildPrintableHtml = () => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>BowlingLab V26 Engineering Report — Config ${snapshot.configKey}</title>
<style>
  body { font-family: Inter, -apple-system, sans-serif; color: #0f172a; max-width: 920px; margin: 28px auto; padding: 0 20px; line-height: 1.5; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  h2 { font-size: 15px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-top: 22px; }
  .meta { font-size: 11.5px; color: #475569; font-family: monospace; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0; font-size: 12.5px; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; }
  th { background: #f1f5f9; }
  .fig { background: #080c10; padding: 10px; border-radius: 6px; text-align: center; }
  .fig img { max-width: 100%; max-height: 360px; border-radius: 4px; }
  .warn { background: #fef3c7; border-left: 4px solid #d97706; padding: 8px 12px; font-size: 12.5px; margin: 10px 0; }
</style>
</head>
<body>
  <h1>BowlingLab V26 — Professional Engineering Simulation Report</h1>
  <div class="meta">
    Experiment ID: ${snapshot.experimentId} | Fingerprint: ${snapshot.inputFingerprint}<br/>
    ${replayNote ? `${replayNote}<br/>` : ''}
    Load SHA-256: ${snapshot.loadHistoryFingerprint}<br/>
    ${snapshot.structuralAnalysisSha256 ? `Structural SHA-256: ${snapshot.structuralAnalysisSha256}<br/>` : ''}
    STEP SHA-256: ${stepReport.stepGeometrySha256}<br/>
    Solver: ${snapshot.solverVersion} | CAD: ${snapshot.cadRevision} | Acceptance: ${snapshot.acceptanceRevision} | Timestamp: ${snapshot.timestampIso}
  </div>
  <p><strong>Configuration:</strong> ${meta.fullName}<br/>
  <strong>Controller:</strong> ${ctrl.label} (${ctrl.exactClassification})<br/>
  <strong>Fault Conditions:</strong> ${activeFaultLabels.length ? activeFaultLabels.join(', ') : 'None (Nominal)'} | <strong>Pitch:</strong> ${snapshot.pitchCondition}<br/>
  <strong>Effective Params:</strong> ma=${snapshot.params.ma.toFixed(4)} kg, mh=${snapshot.params.mh.toFixed(3)} kg, ball=${(snapshot.params.ball * 1000).toFixed(1)} g, η=${snapshot.params.eta.toFixed(2)}, μ_grip=${snapshot.params.grip.toFixed(2)}, cap=${snapshot.params.retention.toFixed(0)} N</p>
  ${viewportImageUrl ? `<div class="fig"><img src="${viewportImageUrl}" alt="3D Viewport Snapshot"/><div style="color:#cbd5e1;font-size:11px;margin-top:6px;">Figure 1: Live 3D Stadium &amp; CAD Snapshot (Config ${snapshot.configKey})</div></div>` : ''}
  <h2>1. Deterministic Release &amp; 7-Gate Acceptance Summary</h2>
  <table>
    <tr><th>Metric</th><th>Value</th><th>Acceptance / Reference</th></tr>
    <tr><td>Release Speed</td><td>${res.out ? res.out.speed.toFixed(2) + ' km/h' : 'Retained'}</td><td>${res.p.goal.toFixed(1)} km/h ± 3%</td></tr>
    <tr><td>Release Elevation</td><td>${res.out ? res.out.angle.toFixed(2) + ' deg' : '—'}</td><td>${res.p.angle.toFixed(1)}° ± 1.0°</td></tr>
    <tr><td>Separation / Time</td><td>${res.reason} (${res.out ? (res.out.time * 1000).toFixed(2) + ' ms' : 'N/A'})</td><td>Gate clear, no premature slip</td></tr>
    <tr><td>Energy Residual</td><td>${res.energyResidualPct.toFixed(4)}% (${res.err.toFixed(4)} J)</td><td>&lt; 1.0%</td></tr>
    <tr><td>Bounce / Wicket</td><td>${res.bouncePoint ? res.bouncePoint.x.toFixed(2) + ' m' : 'Full'} / ${res.wicket.anyHit ? 'HIT (' + res.wicket.stumpsHit.join('+') + ')' : 'MISS'}</td><td>5-body rigid collision</td></tr>
    ${gateRows.map(([k, v]) => `<tr><td>${k}</td><td><strong>${v}</strong></td><td>V22 7-gate matrix</td></tr>`).join('')}
  </table>
  <h2>2. Monte Carlo Reliability (Exact Identity Bound)</h2>
  ${validMc
    ? `<table>
      <tr><th>Seed</th><th>n</th><th>Combined acceptance</th><th>Wilson 95% CI</th><th>Mean Speed</th><th>Mean Angle</th><th>Retained</th></tr>
      <tr><td>${validMc.seed}</td><td>${validMc.completed}</td><td>${validMc.combined.pct.toFixed(2)}%</td><td>[${validMc.combined.lowerPct.toFixed(2)}%, ${validMc.combined.upperPct.toFixed(2)}%]</td><td>${validMc.meanSpeedKmh.toFixed(2)} km/h</td><td>${validMc.meanAngleDeg.toFixed(2)}°</td><td>${validMc.retainedCount}</td></tr>
    </table>`
    : `<div class="warn">No Monte Carlo batch is attached to this exact experiment fingerprint (${snapshot.inputFingerprint}). Runs from other configurations, faults, or parameters are excluded.</div>`}
  <h2>3. Structural Validation (ANSYS Status: ${validAnsys ? 'VERIFIED IMPORTED' : 'PENDING'})</h2>
  <p>Hollow Al 6061-T6 tube (40 OD × 36 ID × 710 mm, V26 OpenCASCADE STEP verified 169,520.34 mm³, 0.457705 kg; ${stepReport.measured.structuralSolidCount} closed structural solids / ${stepReport.measured.fullAssemblySolidCount} full assembly solids): peak bending ${res.structural.peakTubeBendNm.toFixed(1)} N·m, stress ${res.structural.tubeRootBendStressMPa.toFixed(1)} MPa, analytical FoS ${res.structural.tubeFoS.toFixed(2)}×. Shaft torque ${res.structural.peakShaftTorqueNm.toFixed(1)} N·m (vM ${res.structural.shaftVonMisesMPa.toFixed(1)} MPa, FoS ${res.structural.shaftFoS.toFixed(2)}×).</p>
</body>
</html>`;

  const handleDownloadHtml = () => {
    const blob = new Blob([buildPrintableHtml()], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BowlingLab_V26_Report_Config${snapshot.configKey}_${snapshot.inputFingerprint.slice(0, 10)}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="v20-modal-backdrop" role="dialog" aria-modal="true" aria-label="Single-Experiment Engineering Report">
      <div className="v20-modal">
        <div className="v20-panel-hdr">
          <div>
            <div style={{ fontSize: 14.5 }}>
              BowlingLab V26 — Engineering Report · Config {snapshot.configKey} · {ctrl.label.replace(/\s*\(Config [A-F]\)/i, '')}
              {replayNote && <span className="v20-badge v20-badge-lime" style={{ marginLeft: 8 }}>REPLAY</span>}
            </div>
            <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)', fontWeight: 400 }}>
              ID: {snapshot.experimentId} · FP: {snapshot.inputFingerprint.slice(0, 16)}… · Load SHA-256: {snapshot.loadHistoryFingerprint.slice(0, 14)}…
              {activeDeliveryRecord ? ` · Delivery: ${activeDeliveryRecord.deliveryId} (Ball #${activeDeliveryRecord.ballNumber})` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="v20-btn v20-btn-sm" onClick={handleDownloadHtml}>Download HTML</button>
            <button className="v20-btn v20-btn-sm v20-btn-ice" onClick={() => window.print()}>Print / PDF</button>
            <button className="v20-btn v20-btn-sm v20-btn-bowl" style={{ padding: '4px 12px' }} onClick={onClose}>Close</button>
          </div>
        </div>

        <div className="v20-panel-scroll" style={{ padding: 18 }}>
          {replayNote && (
            <div className="v20-card" style={{ borderColor: '#38bdf8', background: 'rgba(14,116,144,0.2)', padding: '8px 12px', fontSize: 12.5 }}>
              <strong>Synchronized Replay Record:</strong> {replayNote}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1.15fr 1fr', gap: 14 }}>
            <div className="v20-card">
              <div className="v20-card-title">Experiment Identity &amp; Effective Inputs</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 4 }}>{meta.fullName}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
                Faults: <strong>{activeFaultLabels.length ? activeFaultLabels.join(', ') : 'None (Nominal)'}</strong> · Pitch: <strong>{snapshot.pitchCondition}</strong>
                {activeDeliveryRecord && ` · Preset: ${DELIVERY_PRESETS[activeDeliveryRecord.presetId]?.label ?? activeDeliveryRecord.presetId}`}
              </div>
              <div style={{ fontSize: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                <div>Arm Mass: <strong className="mono">{snapshot.params.ma.toFixed(4)} kg</strong></div>
                <div>Wrist Mass: <strong className="mono">{snapshot.params.mh.toFixed(3)} kg</strong></div>
                <div>Release Speed: <strong className="mono">{res.out ? `${res.out.speed.toFixed(2)} km/h` : 'Retained'}</strong></div>
                <div>Release Angle: <strong className="mono">{res.out ? `${res.out.angle.toFixed(2)}°` : '—'}</strong></div>
                <div>Bounce X: <strong className="mono">{res.bouncePoint ? `${res.bouncePoint.x.toFixed(2)} m` : 'Full'}</strong></div>
                <div>Wicket: <strong className="mono">{res.wicket.anyHit ? res.wicket.stumpsHit.join('+') : 'Miss'}</strong></div>
                <div>CAD / Acceptance: <strong className="mono">{snapshot.cadRevision} / {snapshot.acceptanceRevision}</strong></div>
                <div>
                  Combined (1–5):{' '}
                  <strong style={{ color: res.acceptance.overallCombinedAcceptance ? 'var(--status-ok)' : 'var(--status-err)' }}>
                    {res.isLiteratureReference ? 'PUBLISHED REF' : res.acceptance.overallCombinedAcceptance ? 'PASS' : 'FAIL'}
                  </strong>
                </div>
              </div>
            </div>

            {viewportImageUrl && (
              <div className="v20-card" style={{ padding: 8, textAlign: 'center', background: '#080c10' }}>
                <img src={viewportImageUrl} alt="Captured 3D Stadium Viewport" style={{ width: '100%', maxHeight: 190, objectFit: 'contain', borderRadius: 4 }} />
                <div style={{ fontSize: 11, color: '#a9b5c1', marginTop: 4 }}>Figure 1: Live 3D Stadium Viewport (Config {snapshot.configKey})</div>
              </div>
            )}
          </div>

          <div className="v20-card">
            <div className="v20-card-title">7-Gate Independent Acceptance Matrix</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 6, fontSize: 12 }}>
              {gateRows.map(([k, v]) => (
                <div key={k} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 8px', background: 'var(--bg-midnight)', borderRadius: 4 }}>
                  <span>{k}</span>
                  <strong style={{ color: v === 'PASS' || v === 'VERIFIED' ? 'var(--status-ok)' : v === 'PENDING' || v === 'REF' || v === 'PUBLISHED REF' ? 'var(--status-warn)' : 'var(--status-err)' }}>{v}</strong>
                </div>
              ))}
            </div>
          </div>

          <div className="v20-card">
            <div className="v20-card-title">
              <span>Monte Carlo Reliability (Exact Identity Bound)</span>
              <span className={validMc ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-neutral'}>
                {validMc ? `EXACT MATCH · n=${validMc.completed} · Seed ${validMc.seed}` : 'NO MATCHED BATCH'}
              </span>
            </div>
            {validMc ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, fontSize: 12.5 }}>
                <div>Combined simulated acceptance: <strong className="mono">{validMc.combined.pct.toFixed(2)}%</strong></div>
                <div>Wilson 95% CI: <strong className="mono">[{validMc.combined.lowerPct.toFixed(1)}%, {validMc.combined.upperPct.toFixed(1)}%]</strong></div>
                <div>Mean Speed: <strong className="mono">{validMc.meanSpeedKmh.toFixed(2)} km/h</strong></div>
                <div>Release-only: <strong>{validMc.passPct.toFixed(2)}%</strong> · Motor: <strong>{validMc.motor.pct.toFixed(2)}%</strong> · Thermal: <strong>{validMc.thermal.pct.toFixed(2)}%</strong></div>
                <div>Retained: <strong className="mono">{validMc.retainedCount}</strong></div>
              </div>
            ) : (
              <div style={{ fontSize: 12.5, color: 'var(--status-warn)' }}>
                No Monte Carlo batch matches this exact experiment fingerprint ({snapshot.inputFingerprint}). Runs from other configurations, parameters, or fault states are strictly excluded.
              </div>
            )}
          </div>

          <div className="v20-card">
            <div className="v20-card-title">
              <span>Structural Validation &amp; ANSYS Status</span>
              <span className={validAnsys ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-warn'}>
                {validAnsys ? 'VERIFIED IMPORTED' : 'ANALYTICAL ONLY · FEA PENDING'}
              </span>
            </div>
            <div style={{ fontSize: 12.5, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              <div>Shaft Torque: <strong className="mono">{res.structural.peakShaftTorqueNm.toFixed(1)} N·m</strong></div>
              <div>Tube Root M: <strong className="mono">{res.structural.peakTubeBendNm.toFixed(1)} N·m</strong></div>
              <div>Tube Stress: <strong className="mono">{res.structural.tubeRootBendStressMPa.toFixed(1)} MPa ({res.structural.tubeFoS.toFixed(2)}×)</strong></div>
              <div>Shaft vM: <strong className="mono">{res.structural.shaftVonMisesMPa.toFixed(1)} MPa ({res.structural.shaftFoS.toFixed(2)}×)</strong></div>
              <div>1st Nat Freq: <strong className="mono">{res.structural.firstNaturalFreqHz.toFixed(1)} Hz</strong></div>
              <div>STEP Solids: <strong className="mono">{stepReport.measured.structuralSolidCount} struct / {stepReport.measured.fullAssemblySolidCount} full</strong></div>
            </div>
            <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 6 }}>
              STEP SHA-256: {stepReport.stepGeometrySha256}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
