import { SimpleView, ToolDetails } from '../components/SimpleView';
import React, { useMemo, useState } from 'react';
import type {
  AnsysImportedResults,
  BallSurfaceCondition,
  CadMassPropertiesFile,
  ConfigKey,
  ControllerId,
  FaultModel,
  PitchConditionId,
  RecordedDelivery,
  SimulationParams,
  SimulationResult,
} from '../types/domain';
import { BASE_CONFIG_PARAMS } from '../physics/configs';
import { PITCH_CONDITIONS } from '../physics/effectiveParams';
import {
  CONTROLLER_SPECS,
  checkControllerFaultCompatibility,
} from '../controllers/controllerModels';
import { MOTOR_CATALOG } from '../actuators/motorDatabase';
import { generateAnsysLoadsCsv } from '../structural/structuralAudit';
import { evaluateCadConsistency } from '../cad/cadConsistency';
import { validateAnsysJsonStrict } from '../validation/ansysValidator';
import { computeStructuralAnalysisIdentity } from '../validation/structuralIdentity';
import stepReport from '../../cad/V26_geometry_verification.json';
import cadManifest from '../../cad/V26_cad_manifest.json';

export type InspectorTab = 'telemetry' | 'parameters' | 'actuators' | 'structural' | 'cad';

interface EngineeringInspectorProps {
  simResult: SimulationResult;
  simTime: number;
  configKey: ConfigKey;
  controllerId: ControllerId;
  pitchCondition: PitchConditionId;
  loadHistoryFingerprint: string;
  params: SimulationParams;
  faultModel: FaultModel;
  selectedGroup: string | null;
  cadMassData: CadMassPropertiesFile | null;
  ansysResult: AnsysImportedResults | null;
  activeDeliveryRecord?: RecordedDelivery;
  isReplay?: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUpdateParam: <K extends keyof SimulationParams>(key: K, val: SimulationParams[K]) => void;
  onResetParam: <K extends keyof SimulationParams>(key: K) => void;
  onResetAllParams: () => void;
  onControllerChange: (id: ControllerId) => void;
  onPitchConditionChange: (id: PitchConditionId) => void;
  onFaultChange: (next: FaultModel) => void;
  onUndo: () => void;
  onRedo: () => void;
  onImportAnsys: (res: AnsysImportedResults) => void;
  onClearAnsys: () => void;
}

function feasibilityBadgeClass(cls: string): string {
  if (cls === 'WITHIN_MODELLED_LIMITS') return 'v20-badge v20-badge-ok';
  if (cls === 'MARGINAL') return 'v20-badge v20-badge-warn';
  if (cls === 'INFEASIBLE') return 'v20-badge v20-badge-err';
  return 'v20-badge v20-badge-neutral';
}

export const EngineeringInspector: React.FC<EngineeringInspectorProps> = ({
  simResult,
  simTime,
  configKey,
  controllerId,
  pitchCondition,
  loadHistoryFingerprint,
  params,
  faultModel,
  selectedGroup,
  cadMassData,
  ansysResult,
  activeDeliveryRecord,
  isReplay = false,
  canUndo,
  canRedo,
  onUpdateParam,
  onResetParam,
  onResetAllParams,
  onControllerChange,
  onPitchConditionChange,
  onFaultChange,
  onUndo,
  onRedo,
  onImportAnsys,
  onClearAnsys,
}) => {
  const simple = React.useContext(SimpleView);
  const [tab, setTab] = useState<InspectorTab>('telemetry');
  const [ansysError, setAnsysError] = useState<string | null>(null);
  const [lastRejected, setLastRejected] = useState<AnsysImportedResults | null>(null);
  const baseP = BASE_CONFIG_PARAMS[configKey];
  const isRef = simResult.isLiteratureReference;

  const curRec = useMemo(() => {
    const recs = simResult.records;
    if (!recs.length) return null;
    let best = recs[0];
    for (let i = 0; i < recs.length; i++) {
      if (recs[i].time <= simTime) best = recs[i];
      else break;
    }
    return best;
  }, [simResult.records, simTime]);

  const cadReport = useMemo(() => {
    if (!cadMassData) return null;
    return evaluateCadConsistency(cadMassData, configKey, params);
  }, [cadMassData, configKey, params]);

  const selectedCompInfo = useMemo(() => {
    if (!selectedGroup || !cadMassData) return null;
    const asms = cadMassData.assemblies as unknown as Record<
      string,
      { components: { name: string; group: string; material: string; massKg: number; provenance: string; loadBearing: boolean; inertiaTensorKgM2: [[number, number, number], [number, number, number], [number, number, number]] }[] }
    >;
    const asmKey = configKey === 'A' ? 'v26_benchtop' : 'v26_servo';
    const asm = asms[asmKey] ?? asms[configKey === 'A' ? 'v24_benchtop' : 'v24_servo'];
    const matches = asm?.components.filter((c) => c.group === selectedGroup) ?? [];
    if (!matches.length) return null;
    const primary = matches[0];
    const totalMass = matches.reduce((s, m) => s + m.massKg, 0);
    const totalIyy = matches.reduce((s, m) => s + m.inertiaTensorKgM2[1][1], 0);
    const jIdx: 0 | 1 | 2 | null =
      selectedGroup === 'ARM' ? 0 : selectedGroup === 'WRIST' ? 1 : selectedGroup === 'GATE' ? 2 : null;
    return {
      name: primary.name,
      material: primary.material,
      massKg: totalMass,
      inertiaIyy: totalIyy,
      pos: curRec && jIdx !== null ? `${((curRec.q[jIdx] * 180) / Math.PI).toFixed(1)}°` : 'Grounded / Free',
      omega: curRec && jIdx !== null ? `${curRec.w[jIdx].toFixed(2)} rad/s` : '—',
      torque: curRec && jIdx !== null ? `${curRec.tau[jIdx].toFixed(1)} N·m` : '—',
      power: jIdx !== null ? `${(simResult.stats[jIdx].power / 1000).toFixed(2)} kW` : '—',
      temp: jIdx !== null ? `${simResult.stats[jIdx].temp.toFixed(1)} °C` : 'Ambient 25 °C',
      source: primary.provenance,
      status: primary.loadBearing ? 'Load-Bearing (Dynamics Linked)' : 'Cosmetic / Safety Guard',
    };
  }, [selectedGroup, cadMassData, configKey, curRec, simResult.stats]);

  const handleDownloadAnsysCsv = () => {
    const csv = generateAnsysLoadsCsv(simResult);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BowlingLab_V23_Config${configKey}_${loadHistoryFingerprint.slice(0, 12)}_ANSYS_loads.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const structuralIdentity = useMemo(
    () =>
      computeStructuralAnalysisIdentity(simResult, {
        stepGeometrySha256: (stepReport as { stepGeometrySha256?: string }).stepGeometrySha256,
      }),
    [simResult]
  );

  const handleAnsysUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAnsysError(null);
    setLastRejected(null);
    try {
      const txt = await file.text();
      const raw = JSON.parse(txt);
      const validated = validateAnsysJsonStrict(raw, file.name, {
        activeConfig: configKey,
        expectedLoadFingerprint: loadHistoryFingerprint,
        expectedLoadHistorySha256: structuralIdentity.loadHistorySha256,
        expectedStructuralAnalysisSha256: structuralIdentity.structuralAnalysisSha256,
      });
      if (validated.status === 'REJECTED' || validated.status === 'UNCONVERGED_INSPECTION') {
        setLastRejected(validated);
        setAnsysError(validated.compatibilityNote);
      } else {
        onImportAnsys(validated);
      }
    } catch (err) {
      setAnsysError(err instanceof Error ? err.message : 'Invalid JSON format for ANSYS results.');
    } finally {
      e.target.value = '';
    }
  };

  const renderSlider = (
    key: keyof SimulationParams,
    label: string,
    unit: string,
    min: number,
    max: number,
    step: number,
    digits = 2
  ) => {
    const val = params[key] as number;
    const defVal = baseP[key] as number;
    const modified = Math.abs(val - defVal) > step * 0.25;
    return (
      <div className="v20-param-row" key={String(key)}>
        <div className="v20-param-top">
          <span>
            {label} {modified && <span style={{ color: 'var(--status-warn)' }}>•</span>}
          </span>
          <span className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
            {val.toFixed(digits)} {unit}
            {modified && (
              <button
                className="v20-btn v20-btn-sm"
                style={{ padding: '1px 5px', fontSize: 10.5 }}
                onClick={() => onResetParam(key)}
                title={`Reset ${label} to default (${defVal.toFixed(digits)} ${unit})`}
              >
                ↺
              </button>
            )}
          </span>
        </div>
        <input
          type="range"
          className="v20-range"
          min={min}
          max={max}
          step={step}
          value={val}
          disabled={isRef}
          onChange={(e) => onUpdateParam(key, Number(e.target.value) as SimulationParams[typeof key])}
        />
      </div>
    );
  };

  const faultCompat = checkControllerFaultCompatibility(configKey, controllerId, faultModel);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="v20-tabs" role="tablist">
        {(
          [
            ['telemetry', 'Telemetry'],
            ['parameters', 'Params'],
            ['actuators', 'Motors'],
            ['structural', 'ANSYS'],
            ['cad', 'CAD Sync'],
          ] as [InspectorTab, string][]
        ).map(([id, lbl]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={`v20-tab ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {lbl}
          </button>
        ))}
      </div>

      <div className="v20-panel-scroll">
        {isReplay && activeDeliveryRecord && (
          <div className="v20-card" style={{ borderColor: '#38bdf8', background: 'rgba(14,116,144,0.18)', padding: '7px 10px', fontSize: 11.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
              <strong style={{ color: 'var(--accent-ice)' }}>REPLAY · Ball #{activeDeliveryRecord.ballNumber}</strong>
              <span className="mono" style={{ fontSize: 10.5 }}>{activeDeliveryRecord.deliveryId}</span>
            </div>
            <div style={{ color: 'var(--text-secondary)', marginTop: 2 }}>
              Synchronized immutable delivery ({activeDeliveryRecord.presetId.replace(/_/g, ' ')}). Editing any slider forks to live draft.
            </div>
          </div>
        )}
        {tab === 'telemetry' && (
          <>
            <div className="v20-card">
              <div className="v20-card-title">
                <span>{simple ? 'Delivery results' : '7-Gate Release & Acceptance Audit'}</span>
                <span
                  className={
                    simResult.isLiteratureReference
                      ? 'v20-badge v20-badge-warn'
                      : simResult.acceptance.overallCombinedAcceptance
                        ? 'v20-badge v20-badge-ok'
                        : 'v20-badge v20-badge-err'
                  }
                >
                  {simResult.isLiteratureReference
                    ? 'PUBLISHED REF'
                    : simResult.acceptance.overallCombinedAcceptance
                      ? 'SIM PASS (FEA PENDING)'
                      : 'FAIL'}
                </span>
              </div>
              <ToolDetails title="Seven acceptance checks">
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, marginBottom: 8, fontSize: 11 }}>
                {(
                  [
                    ['1. Ball Released', simResult.acceptance.ballReleased],
                    ['2. Target Velocity', simResult.acceptance.targetVelocityAchieved],
                    ['3. Release Accuracy', simResult.acceptance.releaseAccuracyAchieved],
                    ['4. Actuator Feasible', simResult.acceptance.actuatorFeasible],
                    ['5. Thermal Feasible', simResult.acceptance.thermalFeasible],
                  ] as [string, boolean][]
                ).map(([lbl, ok]) => (
                  <div key={lbl} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 6px', borderRadius: 4, background: 'var(--bg-midnight)' }}>
                    <span>{lbl}</span>
                    <strong style={{ color: simResult.isLiteratureReference ? 'var(--status-warn)' : ok ? 'var(--status-ok)' : 'var(--status-err)' }}>
                      {simResult.isLiteratureReference ? 'REF' : ok ? 'PASS' : 'FAIL'}
                    </strong>
                  </div>
                ))}
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 6px', borderRadius: 4, background: 'var(--bg-midnight)' }}>
                  <span>6. FEA Verified</span>
                  <strong style={{ color: 'var(--status-warn)' }}>{simResult.acceptance.structurallyVerified ? 'PASS' : 'PENDING'}</strong>
                </div>
                <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', padding: '3px 7px', borderRadius: 4, background: 'var(--bg-midnight)', border: '1px solid var(--border-subtle)' }}>
                  <strong>7. Mechanical Acceptance (1–5)</strong>
                  <strong style={{ color: simResult.isLiteratureReference ? 'var(--status-warn)' : simResult.acceptance.overallCombinedAcceptance ? 'var(--status-ok)' : 'var(--status-err)' }}>
                    {simResult.isLiteratureReference ? 'PUBLISHED REF' : simResult.acceptance.overallCombinedAcceptance ? 'PASS' : 'FAIL'}
                  </strong>
                </div>
              </div>
              </ToolDetails>
              <div className="v20-kpi-grid">
                <div className="v20-kpi">
                  <div className="v20-kpi-l">Release Speed</div>
                  <div className="v20-kpi-v">
                    {simResult.out ? simResult.out.speed.toFixed(2) : '—'}
                    <span className="v20-kpi-u">km/h</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Target {params.goal.toFixed(0)} ±3%</div>
                </div>
                <div className="v20-kpi">
                  <div className="v20-kpi-l">Release Angle</div>
                  <div className="v20-kpi-v">
                    {simResult.out ? simResult.out.angle.toFixed(2) : '—'}
                    <span className="v20-kpi-u">deg</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Target {params.angle.toFixed(1)}° ±1°</div>
                </div>
                <div className="v20-kpi">
                  <div className="v20-kpi-l">Pitch Bounce</div>
                  <div className="v20-kpi-v" style={{ fontSize: 18 }}>
                    {simResult.bouncePoint ? simResult.bouncePoint.x.toFixed(2) : 'Full'}
                    <span className="v20-kpi-u">{simResult.bouncePoint ? 'm' : ''}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    {simResult.bouncePoint ? `Lat ${(simResult.bouncePoint.y * 100).toFixed(1)} cm` : 'No bounce before crease'}
                  </div>
                </div>
                <div className="v20-kpi">
                  <div className="v20-kpi-l">Energy Residual</div>
                  <div className="v20-kpi-v" style={{ fontSize: 18 }}>
                    {simResult.energyResidualPct.toFixed(4)}
                    <span className="v20-kpi-u">%</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>Gross {simResult.gross.toFixed(1)} J</div>
                </div>
              </div>
            </div>

            <div className="v20-card">
              <div className="v20-card-title">
                <span>5-Body Wicket Impact</span>
                <span className={simResult.wicket.anyHit ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-neutral'}>
                  {simResult.wicket.anyHit ? `HIT: ${simResult.wicket.stumpsHit.join(' + ')}` : 'CLEAN MISS'}
                </span>
              </div>
              <ToolDetails title="Impact details">
              {simResult.wicket.anyHit ? (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12 }}>
                  <div><span style={{ color: 'var(--text-secondary)' }}>In → Out:</span> <span className="mono">{simResult.wicket.incomingSpeedKmh.toFixed(1)} → {simResult.wicket.outgoingSpeedKmh.toFixed(1)} km/h</span></div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Impulse:</span> <span className="mono">{simResult.wicket.totalImpulseNs.toFixed(2)} N·s</span></div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Energy ΔE:</span> <span className="mono">{simResult.wicket.energyTransferJ.toFixed(2)} J</span></div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Deflection:</span> <span className="mono">{simResult.wicket.deflectionAngleDeg.toFixed(1)}°</span></div>
                  <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--text-secondary)' }}>Bails:</span> <span className="mono">{simResult.wicket.bailsDislodged.join(', ') || 'None'}</span></div>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {simResult.stumpPlaneCrossing
                    ? `Crossed plane at z = ${(simResult.stumpPlaneCrossing.z * 100).toFixed(1)} cm, y = ${(simResult.stumpPlaneCrossing.y * 100).toFixed(1)} cm.`
                    : 'Stopped short of stump plane.'}{' '}
                  All stumps &amp; bails undisturbed.
                </div>
              )}
              </ToolDetails>
            </div>

            {selectedCompInfo && (
              <div className="v20-card" style={{ borderColor: 'var(--accent-ice)' }}>
                <div className="v20-card-title">
                  <span>Selected: {selectedGroup}</span>
                  <span className="v20-badge v20-badge-ice">{selectedCompInfo.source}</span>
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 600, marginBottom: 6 }}>{selectedCompInfo.name}</div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, fontSize: 12 }}>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Material:</span> {selectedCompInfo.material}</div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Mass:</span> <span className="mono">{selectedCompInfo.massKg.toFixed(3)} kg</span></div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Iyy:</span> <span className="mono">{selectedCompInfo.inertiaIyy.toFixed(4)} kg·m²</span></div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Pos:</span> <span className="mono">{selectedCompInfo.pos}</span></div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>ω:</span> <span className="mono">{selectedCompInfo.omega}</span></div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Torque:</span> <span className="mono">{selectedCompInfo.torque}</span></div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Power:</span> <span className="mono">{selectedCompInfo.power}</span></div>
                  <div><span style={{ color: 'var(--text-secondary)' }}>Temp:</span> <span className="mono">{selectedCompInfo.temp}</span></div>
                </div>
              </div>
            )}

            <div className="v20-card">
              <div className="v20-card-title">Engineering Diagnostics</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {simResult.warnings.map((w, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '6px 9px',
                      borderRadius: 5,
                      fontSize: 12,
                      background: w.level === 'err' ? 'var(--status-err-bg)' : w.level === 'warn' ? 'var(--status-warn-bg)' : 'var(--status-ok-bg)',
                      color: w.level === 'err' ? 'var(--status-err)' : w.level === 'warn' ? 'var(--status-warn)' : 'var(--status-ok)',
                    }}
                  >
                    {w.text}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'parameters' && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
              <div style={{ display: 'flex', gap: 5 }}>
                <button className="v20-btn v20-btn-sm" disabled={!canUndo} onClick={onUndo}>Undo</button>
                <button className="v20-btn v20-btn-sm" disabled={!canRedo} onClick={onRedo}>Redo</button>
              </div>
              <button className="v20-btn v20-btn-sm" disabled={isRef} onClick={onResetAllParams}>
                Reset Config {configKey}
              </button>
            </div>

            {isRef && (
              <div className="v20-card" style={{ borderColor: 'var(--status-warn)', fontSize: 12 }}>
                <strong>Config C is a Published Literature Reference (HIJ 2021, 128.75 km/h).</strong> Mechanical &amp; controller edits are locked. Switch to B/D/E/F for live dynamics.
              </div>
            )}

            <div className="v20-card">
              <div className="v20-card-title">Controller &amp; Fault Conditions</div>
              <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                Release Controller Policy
              </label>
              <select
                className="v20-select"
                style={{ width: '100%', marginBottom: 8 }}
                value={controllerId}
                disabled={isRef}
                onChange={(e) => onControllerChange(e.target.value as ControllerId)}
              >
                {Object.values(CONTROLLER_SPECS)
                  .filter((c) => (isRef ? c.id === 'published_reference' : c.id !== 'published_reference'))
                  .map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
              </select>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                {CONTROLLER_SPECS[controllerId]?.exactClassification}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {(
                  [
                    ['sharedTimingDelay', 'Shared Upstream + Local Clock Delay'],
                    ['unpredictableSeparationShift', 'Unpredictable Physical Separation Shift'],
                    ['gripWear', 'Worn TPU Grip Pads (210 N, μ = 0.42)'],
                    ['motorThermalDerate', 'Motor Thermal Current Derate (82%)'],
                  ] as [keyof FaultModel, string][]
                ).map(([fk, label]) => (
                  <label key={fk} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12, cursor: isRef ? 'not-allowed' : 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={Boolean(faultModel[fk])}
                      disabled={isRef}
                      onChange={(e) => onFaultChange({ ...faultModel, [fk]: e.target.checked })}
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              {!faultCompat.compatible && (
                <div style={{ marginTop: 8, padding: 6, borderRadius: 4, background: 'var(--status-err-bg)', color: 'var(--status-err)', fontSize: 11.5 }}>
                  {faultCompat.reason}
                </div>
              )}
            </div>

            <div className="v20-card">
              <div className="v20-card-title">Pitch Surface Condition</div>
              <select
                aria-label="Pitch Condition"
                className="v20-select"
                style={{ width: '100%', marginBottom: 6 }}
                value={pitchCondition}
                disabled={isRef}
                onChange={(e) => onPitchConditionChange(e.target.value as PitchConditionId)}
              >
                {Object.values(PITCH_CONDITIONS).map((pc) => (
                  <option key={pc.id} value={pc.id}>{pc.label} (e={pc.cor.toFixed(2)}, μ={pc.mu.toFixed(2)})</option>
                ))}
              </select>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                {PITCH_CONDITIONS[pitchCondition].description}
              </div>
            </div>

            <div className="v20-card">
              <div className="v20-card-title">Delivery &amp; Timing Targets</div>
              {renderSlider('goal', 'Target Speed', 'km/h', 50, 155, 1, 1)}
              {renderSlider('angle', 'Target Elevation', 'deg', -12, 4, 0.2, 1)}
              {renderSlider('jitter', 'Timing Disturbance', 'ms', -4, 4, 0.1, 2)}
              {renderSlider('aimYawDeg', 'Lateral Aim Yaw', 'deg', -2.5, 2.5, 0.1, 1)}
            </div>

            <div className="v20-card">
              <div className="v20-card-title">3D Spin, Seam &amp; Environment</div>
              {renderSlider('spin', 'Backspin / Topspin (ω_y)', 'rad/s', -700, 350, 10, 0)}
              {renderSlider('sidespin', 'Sidespin (ω_z)', 'rad/s', -450, 450, 10, 0)}
              {renderSlider('seamAngleDeg', 'Seam Angle', 'deg', -30, 30, 1, 0)}
              {renderSlider('seamSwingCoeff', 'Seam Swing (Empirical)', '', 0, 0.25, 0.01, 2)}
              {renderSlider('windX', 'Tail / Head Wind', 'm/s', -10, 10, 0.5, 1)}
              {renderSlider('windY', 'Crosswind (+Y)', 'm/s', -10, 10, 0.5, 1)}
              <div className="v20-param-row">
                <div className="v20-param-top"><span>Ball Surface Condition</span></div>
                <select
                  className="v20-select"
                  style={{ width: '100%' }}
                  value={params.surfaceCondition}
                  disabled={isRef}
                  onChange={(e) => onUpdateParam('surfaceCondition', e.target.value as BallSurfaceCondition)}
                >
                  <option value="new_shine">New Shiny Leather (Cd −6%)</option>
                  <option value="standard">Standard Match Ball</option>
                  <option value="scuffed_old">Scuffed Old Ball (Cd +10%)</option>
                </select>
              </div>
              {renderSlider('cd', 'Drag Coeff Cd', '', 0.30, 0.65, 0.01, 2)}
              {renderSlider('cor', 'Pitch Restitution e', '', 0.35, 0.78, 0.01, 2)}
              {renderSlider('mu', 'Pitch Friction μ', '', 0.15, 0.55, 0.01, 2)}
            </div>

            <div className="v20-card">
              <div className="v20-card-title">Mechanical &amp; Actuator Limits</div>
              {renderSlider('ma', 'Arm Mass', 'kg', 0.25, 2.8, 0.01, 3)}
              {renderSlider('mh', 'Wrist Cradle Mass', 'kg', 0.10, 1.0, 0.01, 3)}
              {renderSlider('mt', 'Thumb Gate Mass', 'kg', 0.02, 0.25, 0.005, 3)}
              {renderSlider('ball', 'Ball Mass', 'kg', 0.145, 0.175, 0.001, 3)}
              {renderSlider('ratio', 'Shoulder Ratio', ':1', 2, 10, 0.5, 1)}
              {renderSlider('peak', 'Shoulder Peak Torque', 'N·m', 5, 90, 0.5, 1)}
              {renderSlider('eta', 'Transmission Efficiency η', '', 0.75, 0.98, 0.01, 2)}
              {renderSlider('gearBacklashDeg', 'Gear Backlash Deadband', 'deg', 0, 1.0, 0.05, 2)}
              {renderSlider('grip', 'Pad Friction μ_grip', '', 0.30, 0.95, 0.02, 2)}
              {renderSlider('retention', 'Pocket Retention Cap', 'N', 150, 420, 10, 0)}
              {renderSlider('current', 'Drive Current Limit', '%', 50, 110, 2, 0)}
            </div>
          </>
        )}

        {tab === 'actuators' && (
          <>
            <div className="v20-card">
              <div className="v20-card-title">
                <span>Motor Health &amp; Thermal Dashboard</span>
                <span className={simResult.acceptance.actuatorFeasible && simResult.acceptance.thermalFeasible ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-err'}>
                  {simResult.acceptance.actuatorFeasible && simResult.acceptance.thermalFeasible ? 'WITHIN LIMITS' : 'LIMIT EXCEEDED'}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Motor shaft limits separated from joint output torques (cycle {params.cycle.toFixed(0)} s). Thermal &amp; copper loss estimates use lumped RC model — flagged <strong>ASSUMED</strong> when datasheet omits winding R.
              </div>
            </div>

            {simResult.stats.map((st, idx) => {
              const spec = MOTOR_CATALOG[st.model];
              const utilPct = Math.min(100, (st.peak / Math.max(st.peakRating, 1)) * 100);
              const rmsPct = Math.min(100, (st.rms / Math.max(st.rated, 0.1)) * 100);
              return (
                <div className="v20-card" key={idx}>
                  <div className="v20-card-title">
                    <span>{st.name} — {st.model}</span>
                    <span className={feasibilityBadgeClass(st.feasibility)}>{st.feasibility.replace(/_/g, ' ')}</span>
                  </div>
                  <div style={{ marginBottom: 6, fontSize: 11 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 2 }}>
                      <span>Peak Torque Utilization</span>
                      <span className="mono">{utilPct.toFixed(0)}%</span>
                    </div>
                    <div style={{ height: 5, borderRadius: 3, background: 'var(--bg-midnight)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${utilPct}%`, background: utilPct > 95 ? 'var(--status-err)' : utilPct > 80 ? 'var(--status-warn)' : 'var(--status-ok)' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, marginBottom: 2 }}>
                      <span>Continuous RMS Utilization</span>
                      <span className="mono">{rmsPct.toFixed(0)}%</span>
                    </div>
                    <div style={{ height: 5, borderRadius: 3, background: 'var(--bg-midnight)', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${rmsPct}%`, background: rmsPct > 95 ? 'var(--status-err)' : rmsPct > 80 ? 'var(--status-warn)' : 'var(--accent-ice)' }} />
                    </div>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12 }}>
                    <div>Shaft Peak: <span className="mono">{st.peak.toFixed(2)} / {st.peakRating.toFixed(1)} N·m</span></div>
                    <div>Joint Out: <span className="mono">{st.peakJointTorque.toFixed(1)} N·m</span></div>
                    <div>RMS Duty: <span className="mono">{st.rms.toFixed(2)} / {st.rated.toFixed(2)} N·m</span></div>
                    <div>Speed: <span className="mono">{st.rpm.toFixed(0)} / {st.maxRpmRating} RPM</span></div>
                    <div>Current: <span className="mono">{st.peakCurrentA.toFixed(1)} / {st.maxCurrentRatingA.toFixed(1)} A</span></div>
                    <div>Elec Power: <span className="mono">{(st.peakElecPower / 1000).toFixed(2)} kW</span></div>
                    <div>Temp / Margin: <span className="mono">{st.temp.toFixed(1)} °C ({st.thermalMarginC !== undefined ? `${st.thermalMarginC.toFixed(1)}°C` : '—'})</span></div>
                    <div>Max Rate: <span className="mono">{st.sustainableBallsPerMin !== undefined ? `${st.sustainableBallsPerMin.toFixed(1)} b/min` : '—'}</span></div>
                    <div>Back-EMF Mgn: <span className="mono">{st.backEmfMarginPct !== undefined ? `${st.backEmfMarginPct.toFixed(1)}%` : '—'}</span></div>
                    <div>Copper Loss: <span className="mono">{st.copper.toFixed(1)} J</span></div>
                    <div style={{ gridColumn: '1 / -1' }}>Limiting Factor: <strong style={{ color: 'var(--accent-ice)' }}>{st.limitingFactor ?? 'Within modelled limits'}</strong></div>
                  </div>
                  <div style={{ marginTop: 7, fontSize: 11.5, color: 'var(--text-secondary)' }}>{st.feasibilityReason}</div>
                  {spec && (
                    <div style={{ marginTop: 4, fontSize: 11, color: 'var(--text-muted)' }}>
                      Source: <a href={spec.sourceUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--accent-ice)' }}>{spec.manufacturer} {spec.docRevision}</a>{' '}
                      {spec.windingRIsEstimated && <span className="v20-badge v20-badge-warn" style={{ marginLeft: 4 }}>R_wind ASSUMED</span>}
                    </div>
                  )}
                </div>
              );
            })}
          </>
        )}

        {tab === 'structural' && (
          <>
            <div className="v20-card">
              <div className="v20-card-title">
                <span>Analytical Structural Audit</span>
                <span className="v20-badge v20-badge-ice">ANALYTICAL</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 12 }}>
                <div>Shaft Torque: <span className="mono">{simResult.structural.peakShaftTorqueNm.toFixed(1)} N·m</span></div>
                <div>Tube Root M: <span className="mono">{simResult.structural.peakTubeBendNm.toFixed(1)} N·m</span></div>
                <div>Tube Stress: <span className="mono">{simResult.structural.tubeRootBendStressMPa.toFixed(1)} MPa</span></div>
                <div>Tube FoS: <span className="mono" style={{ color: simResult.structural.tubeFoS >= 2 ? 'var(--status-ok)' : 'var(--status-warn)' }}>{simResult.structural.tubeFoS.toFixed(2)}×</span></div>
                <div>Shaft vM: <span className="mono">{simResult.structural.shaftVonMisesMPa.toFixed(1)} MPa</span></div>
                <div>Shaft FoS: <span className="mono">{simResult.structural.shaftFoS.toFixed(2)}×</span></div>
                <div>Tip Deflect: <span className="mono">{simResult.structural.tubeTipDeflectionMm.toFixed(2)} mm</span></div>
                <div>1st Nat Freq: <span className="mono">{simResult.structural.firstNaturalFreqHz.toFixed(1)} Hz</span></div>
                <div>Bearing Load: <span className="mono">{simResult.structural.peakBearingRadialLoadN.toFixed(0)} N</span></div>
                <div>Fatigue FoS: <span className="mono">{simResult.structural.fatigueFoS.toFixed(2)}×</span></div>
              </div>
              <div style={{ marginTop: 8, fontSize: 11.5, color: 'var(--text-muted)' }}>
                Closed-form hollow-cylinder beam theory matching verified OpenCASCADE STEP arm (40 OD × 36 ID × 710 mm).
              </div>
            </div>

            <div className="v20-card">
              <div className="v20-card-title">
                <span>ANSYS Mechanical Package</span>
                <span className={ansysResult?.compatible ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-warn'}>
                  {ansysResult?.compatible ? 'VERIFIED' : 'FEA PENDING'}
                </span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8, lineHeight: 1.55 }}>
                <div>Load SHA-256: <span className="mono" style={{ color: 'var(--accent-lime)' }} title={structuralIdentity.loadHistorySha256}>{structuralIdentity.loadHistorySha256.slice(0, 16)}…</span></div>
                <div>Analysis SHA-256: <span className="mono" style={{ color: 'var(--accent-ice)' }} title={structuralIdentity.structuralAnalysisSha256}>{structuralIdentity.structuralAnalysisSha256.slice(0, 16)}…</span></div>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="v20-btn v20-btn-sm v20-btn-ice" disabled={isRef} onClick={handleDownloadAnsysCsv}>
                  Export ANSYS CSV
                </button>
                <label className="v20-btn v20-btn-sm" style={{ cursor: 'pointer' }}>
                  Import Strict JSON
                  <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleAnsysUpload} />
                </label>
                {ansysResult && (
                  <button className="v20-btn v20-btn-sm v20-btn-danger" onClick={onClearAnsys}>Clear</button>
                )}
              </div>

              {ansysError && (
                <div style={{ marginTop: 8, padding: 8, borderRadius: 5, background: 'var(--status-err-bg)', color: 'var(--status-err)', fontSize: 12 }}>
                  <div style={{ fontWeight: 700, marginBottom: 3 }}>Validation Rejected</div>
                  <div>{ansysError}</div>
                  {lastRejected && lastRejected.validationErrors.length > 1 && (
                    <ul style={{ margin: '4px 0 0', paddingLeft: 16 }}>
                      {lastRejected.validationErrors.slice(0, 4).map((er, i) => <li key={i}>{er}</li>)}
                    </ul>
                  )}
                </div>
              )}

              {ansysResult && (
                <div style={{ marginTop: 10, padding: 8, background: 'var(--bg-midnight)', borderRadius: 5, fontSize: 12 }}>
                  <div style={{ fontWeight: 600 }}>{ansysResult.fileName} ({ansysResult.analysisType})</div>
                  <div style={{ color: 'var(--status-ok)', margin: '3px 0' }}>{ansysResult.compatibilityNote}</div>
                  <div className="mono">
                    {ansysResult.analysisType === 'modal'
                      ? `Modes: ${(ansysResult.naturalFrequenciesHz ?? []).slice(0, 3).map((f) => f.toFixed(1) + ' Hz').join(', ')}`
                      : ansysResult.analysisType === 'fatigue'
                        ? `Life: ${ansysResult.fatigueLifeCycles?.toExponential(2)} cyc | FoS: ${ansysResult.minFatigueFoS}×`
                        : `σ_vM: ${ansysResult.maxVonMisesMPa} MPa | Def: ${ansysResult.maxTotalDeformationMm} mm | FoS: ${ansysResult.minFactorOfSafety}×`}
                  </div>
                </div>
              )}
            </div>
          </>
        )}

        {tab === 'cad' && (
          <>
            <div className="v20-card" style={{ borderColor: 'rgba(66,211,146,0.35)' }}>
              <div className="v20-card-title">
                <span>CAD Geometry &amp; STEP Re-Import</span>
                <span className="v20-badge v20-badge-ok">{stepReport.allPassed ? 'CAD VERIFIED' : 'CHECK'}</span>
              </div>
              <div className="mono" style={{ fontSize: 11.5, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                <div>Vol: {stepReport.measured.armVolumeMm3.toLocaleString()} mm³</div>
                <div>Err: {stepReport.errorsPct.volumeErrPct.toFixed(5)}%</div>
                <div>Mass: {stepReport.measured.armMassKg_Al6061.toFixed(6)} kg</div>
                <div>Solids: {stepReport.measured.structuralSolidCount} struct / {stepReport.measured.fullAssemblySolidCount} full</div>
              </div>
            </div>

            {cadReport ? (
              <>
                <div className="v20-card">
                  <div className="v20-card-title">
                    <span>CAD ↔ Physics Parity ({cadReport.assemblyKey})</span>
                    <span className={cadReport.overallSynced ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-warn'}>
                      {cadReport.overallSynced ? 'SYNCED' : 'MODIFIED'}
                    </span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {cadReport.rows.map((r) => (
                      <div key={r.parameter} style={{ padding: '6px 8px', background: 'var(--bg-midnight)', borderRadius: 4, fontSize: 12 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span style={{ fontWeight: 600 }}>{r.parameter}</span>
                          <span className={r.status === 'MATCH' ? 'v20-badge v20-badge-ok' : r.status === 'MINOR_DRIFT' ? 'v20-badge v20-badge-warn' : 'v20-badge v20-badge-err'}>
                            {r.diffPct >= 0 ? '+' : ''}{r.diffPct.toFixed(1)}%
                          </span>
                        </div>
                        <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                          CAD {r.cadValue.toFixed(4)} {r.unit} → Sim {r.simValue.toFixed(4)} {r.unit}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="v20-card">
                  <div className="v20-card-title">Omitted Physical Components</div>
                  <ul style={{ margin: 0, paddingLeft: 16, fontSize: 12, color: 'var(--text-secondary)' }}>
                    {cadReport.omittedComponents.map((o, i) => <li key={i} style={{ marginBottom: 4 }}>{o}</li>)}
                  </ul>
                  <div style={{ marginTop: 8, fontSize: 11.5, color: cadManifest.fusionDesktopExecution.startsWith('VERIFIED') ? 'var(--status-ok)' : 'var(--status-warn)' }}>
                    Fusion 360 desktop execution (Servo Configs B–F): {cadManifest.fusionDesktopExecution}. Config A benchtop remains OpenCASCADE-authored. External ANSYS FEA &amp; physical prototype testing remain PENDING.
                  </div>
                </div>
              </>
            ) : (
              <div className="v20-card">Loading CAD mass properties…</div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
