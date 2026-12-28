import { SimpleView } from '../components/SimpleView';
import React, { useMemo, useRef, useState } from 'react';
import type {
  CadMassPropertiesFile,
  CameraPresetId,
  ConfigKey,
  CrowdDensityId,
  GraphicsPresetId,
  OverlayFlags,
  PitchConditionId,
  RecordedDelivery,
  RenderDiagnostics,
  SimulationResult,
  ThemeMode,
} from '../types/domain';
import { ViewportCanvas, ViewportCanvasHandle } from './ViewportCanvas';
import { evaluateCadConsistency } from '../cad/cadConsistency';
import stepReport from '../../cad/V26_geometry_verification.json';
import cadManifest from '../../cad/V26_cad_manifest.json';

const ASSEMBLY_GROUPS: { id: string; label: string; role: string }[] = [
  { id: 'FIX', label: 'Base & Pedestal Frame', role: 'Structural' },
  { id: 'DRIVE', label: 'Shoulder Drivetrain & Belt', role: 'Actuator' },
  { id: 'ARM', label: 'Hollow Al 6061-T6 Arm', role: 'Primary Link' },
  { id: 'WRIST', label: 'Wrist Clevis & Cradle', role: 'Secondary Link' },
  { id: 'GATE', label: 'Thumb Gate & TPU Pad', role: 'Release Mechanism' },
  { id: 'BALL', label: 'Cricket Ball (Seam)', role: 'Payload' },
  { id: 'ENCLOSURE', label: 'Safety Guarding', role: 'Guard (Non-Load)' },
  { id: 'SENSOR', label: 'Optical Encoders', role: 'Feedback' },
];

interface MachineWorkspaceProps {
  simResult: SimulationResult;
  simTime: number;
  configKey: ConfigKey;
  theme: ThemeMode;
  graphicsPreset: GraphicsPresetId;
  crowdDensity: CrowdDensityId;
  pitchCondition: PitchConditionId;
  overlays: OverlayFlags;
  cadMassData: CadMassPropertiesFile | null;
  activeDeliveryRecord?: RecordedDelivery;
  isReplay?: boolean;
  onToggleOverlay: (key: keyof OverlayFlags) => void;
  onSimTimeChange: (t: number) => void;
  onDiagnostics?: (diag: RenderDiagnostics) => void;
}

const cameras: [CameraPresetId, string][] = [
  ['isometric_overview', 'Iso'],
  ['full_machine', 'Front'],
  ['side_elevation', 'Side'],
  ['shoulder_drivetrain', 'Shoulder'],
  ['wrist_mechanism', 'Wrist'],
  ['thumb_grip_closeup', 'Grip'],
  ['ball_separation', 'Separation'],
  ['exploded_assembly', 'Exploded'],
  ['cross_section', 'Section'],
];

export const MachineWorkspace: React.FC<MachineWorkspaceProps> = ({
  simResult,
  simTime,
  configKey,
  theme,
  graphicsPreset,
  crowdDensity,
  pitchCondition,
  overlays,
  cadMassData,
  activeDeliveryRecord,
  isReplay = false,
  onToggleOverlay,
  onSimTimeChange,
  onDiagnostics,
}) => {
  const vpRef = useRef<ViewportCanvasHandle | null>(null);
  const simple = React.useContext(SimpleView);
  const [camPreset, setCamPreset] = useState<CameraPresetId>('isometric_overview');
  const [explodedAmount, setExplodedAmount] = useState(0);
  const [sectionCut, setSectionCut] = useState(false);
  const [xray, setXray] = useState(false);
  const [hiddenGroups, setHiddenGroups] = useState<Set<string>>(new Set());
  const [isolatedGroup, setIsolatedGroup] = useState<string | null>(null);
  const [selectedGroup, setSelectedGroup] = useState<string | null>('ARM');

  const cadReport = useMemo(() => {
    if (!cadMassData) return null;
    return evaluateCadConsistency(cadMassData, configKey, simResult.p);
  }, [cadMassData, configKey, simResult.p]);

  const selectedDetails = useMemo(() => {
    if (!selectedGroup || !cadMassData) return null;
    const asms = cadMassData.assemblies as unknown as Record<
      string,
      { components: { name: string; group: string; material: string; densityKgM3: number; massKg: number; dimensionsMm: string; loadBearing: boolean; provenance: string; inertiaTensorKgM2: [[number, number, number], [number, number, number], [number, number, number]] }[] }
    >;
    const key = configKey === 'A' ? 'v26_benchtop' : 'v26_servo';
    const asm = asms[key] ?? asms[configKey === 'A' ? 'v24_benchtop' : 'v24_servo'];
    const parts = asm?.components.filter((c) => c.group === selectedGroup) ?? [];
    if (!parts.length) return null;
    return {
      parts,
      totalMass: parts.reduce((s, p) => s + p.massKg, 0),
      totalIyy: parts.reduce((s, p) => s + p.inertiaTensorKgM2[1][1], 0),
    };
  }, [selectedGroup, cadMassData, configKey]);

  const toggleHide = (grp: string) => {
    setHiddenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(grp)) next.delete(grp);
      else next.add(grp);
      return next;
    });
  };

  const handleFocusGroup = (grp: string) => {
    setSelectedGroup(grp);
    vpRef.current?.focusComponent(grp, false);
  };

  const handleCamera = (id: CameraPresetId) => {
    setCamPreset(id);
    if (id === 'exploded_assembly') {
      setExplodedAmount((v) => (v > 0.05 ? v : 1));
      setSectionCut(false);
    } else if (id === 'cross_section') {
      setSectionCut(true);
      setExplodedAmount(0);
    } else {
      setExplodedAmount(0);
      setSectionCut(false);
    }
    vpRef.current?.setCameraPreset(id, false);
  };

  const [panel, setPanel] = useState('Parts');
  const maxArmTime = simResult.records.at(-1)?.time ?? .25;

  return (
    <div className="machine-view" data-panel={panel} style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
      {simple && <div className="machine-tools">
        <select aria-label="Machine camera" className="v20-select" value={camPreset} onChange={e => handleCamera(e.target.value as CameraPresetId)}>
          {cameras.map(([id,label]) => <option key={id} value={id}>{label === 'Iso' ? 'Isometric' : label}</option>)}
        </select>
        <div className="v25-layout-switch">
          {['Parts','Inspect','Verification'].map(name =>
            <button key={name} className={'v25-tab ' + (panel === name ? 'active' : '')}
              aria-pressed={panel === name} onClick={() => setPanel(name)}>{name}</button>)}
        </div>
      </div>}
      {/* Left Collapsible CAD Component Tree */}
      <aside className="v20-sidebar-left" style={{ width: 290 }}>
        <div className="v20-panel-hdr">
          <span>{simple ? panel === 'Parts' ? 'Assembly' : 'Inspection tools' : 'CAD Assembly Tree'}</span>
          <span className="v20-badge v20-badge-ice mono">{configKey === 'A' ? 'v26_benchtop' : 'v26_servo'}</span>
        </div>

        <div className="v20-panel-scroll">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {ASSEMBLY_GROUPS.map((g) => {
              const hidden = hiddenGroups.has(g.id);
              const isolated = isolatedGroup === g.id;
              const selected = selectedGroup === g.id;
              return (
                <div
                  key={g.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '7px 9px',
                    borderRadius: 6,
                    background: selected ? 'var(--accent-ice-dim)' : 'var(--bg-graphite)',
                    border: `1px solid ${selected ? 'var(--accent-ice)' : 'var(--border-subtle)'}`,
                    cursor: 'pointer',
                  }}
                  onClick={() => handleFocusGroup(g.id)}
                >
                  <div style={{ flex: 1, minWidth: 0 }} role="button" tabIndex={0}
                    onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); handleFocusGroup(g.id); } }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, opacity: hidden ? 0.45 : 1 }}>{g.label}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{g.role}</div>
                  </div>
                  <button
                    className="v20-btn v20-btn-sm"
                    style={{ padding: '2px 6px', fontSize: 11 }}
                    title={hidden ? 'Show component' : 'Hide component'}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleHide(g.id);
                    }}
                  >
                    {simple ? hidden ? 'Show' : 'Hide' : hidden ? 'Off' : 'On'}
                  </button>
                  <button
                    className={`v20-btn v20-btn-sm ${isolated ? 'v20-btn-ice' : ''}`}
                    style={{ padding: '2px 6px', fontSize: 11 }}
                    title={isolated ? 'Exit isolate' : 'Isolate component'}
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsolatedGroup(isolated ? null : g.id);
                    }}
                  >
                    {simple ? isolated ? 'Restore' : 'Isolate' : 'Iso'}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="v20-card">
            <div className="v20-card-title">CAD Inspection Controls</div>
            <div className="v20-param-row" style={{ borderBottom: 'none' }}>
              <div className="v20-param-top">
                <span>Exploded Assembly</span>
                <span className="mono">{Math.round(explodedAmount * 100)}%</span>
              </div>
              <input
                aria-label="Exploded Assembly Amount"
                type="range"
                className="v20-range"
                min={0}
                max={1}
                step={0.02}
                value={explodedAmount}
                onChange={(e) => setExplodedAmount(Number(e.target.value))}
              />
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
              <button className={`v20-btn v20-btn-sm ${sectionCut ? 'v20-btn-ice' : ''}`} onClick={() => setSectionCut((s) => !s)}>
                Section Cut
              </button>
              <button className={`v20-btn v20-btn-sm ${xray ? 'v20-btn-ice' : ''}`} onClick={() => setXray((s) => !s)}>
                X-Ray
              </button>
              <button className={`v20-btn v20-btn-sm ${overlays.jointAxes ? 'v20-btn-ice' : ''}`} onClick={() => onToggleOverlay('jointAxes')}>
                Joint Axes
              </button>
              <button className={`v20-btn v20-btn-sm ${overlays.centresOfGravity ? 'v20-btn-ice' : ''}`} onClick={() => onToggleOverlay('centresOfGravity')}>
                CoG
              </button>
            </div>
          </div>

          <div className="v20-card">
            <div className="v20-card-title">Mechanism Scrub</div>
            <div className="v20-param-top">
              <span>Stroke Time</span>
              <span className="mono">{(Math.min(simTime,maxArmTime) * 1000).toFixed(1)} ms</span>
            </div>
            <input
              aria-label="Scrub Mechanism Time"
              type="range"
              className="v20-range"
              min={0}
              max={maxArmTime}
              step={0.001}
              value={Math.min(simTime, maxArmTime)}
              onChange={(e) => onSimTimeChange(Number(e.target.value))}
            />
          </div>
        </div>
      </aside>

      {/* Center Engineering Studio 3D Viewport */}
      <main style={{ flex: 1, minWidth: 0, position: 'relative', background: '#11161d' }}>
        <ViewportCanvas
          ref={vpRef}
          simResult={simResult}
          simTime={simTime}
          theme={theme}
          environment="engineering_studio"
          graphicsPreset={graphicsPreset}
          crowdDensity={crowdDensity}
          pitchCondition={pitchCondition}
          cameraPreset={camPreset}
          overlays={overlays}
          exploded={explodedAmount > 0.01}
          explodedAmount={explodedAmount}
          sectionCut={sectionCut}
          xray={xray}
          cameraLocked={false}
          hiddenGroups={hiddenGroups}
          isolatedGroup={isolatedGroup}
          selectedGroup={selectedGroup}
          labelBadge={`${isReplay && activeDeliveryRecord ? `REPLAY ${activeDeliveryRecord.deliveryId} · ` : ''}ENGINEERING STUDIO · CAD ${stepReport.cadRevision.toUpperCase()}`}
          onSelectComponent={(grp) => grp && setSelectedGroup(grp)}
          onDiagnostics={onDiagnostics}
        />

        {/* Bottom Studio Camera Bar */}
        <div className="machine-cameras"
          style={{
            position: 'absolute',
            bottom: 14,
            left: '50%',
            transform: 'translateX(-50%)',
            display: 'flex',
            gap: 6,
            padding: '6px 10px',
            background: 'rgba(16,22,28,0.9)',
            border: '1px solid var(--border)',
            borderRadius: 10,
            zIndex: 20,
            flexWrap: 'wrap',
            justifyContent: 'center',
          }}
        >
          {cameras.map(([id, lbl]) => (
            <button
              key={id}
              className={`v20-btn v20-btn-sm ${camPreset === id ? 'v20-btn-ice' : ''}`}
              onClick={() => handleCamera(id)}
            >
              {lbl}
            </button>
          ))}
        </div>
      </main>

      {/* Right Part Properties & OpenCASCADE STEP Verification Panel */}
      <aside className="v20-sidebar-right" style={{ width: 320 }}>
        <div className="v20-panel-hdr">
          <span>Part &amp; CAD Verification</span>
          <span className="v20-badge v20-badge-ok">FUSION + STEP</span>
        </div>

        <div className="v20-panel-scroll">
          {/* Verified Re-Imported STEP Geometry Card */}
          <div className="v20-card" style={{ borderColor: 'rgba(66,211,146,0.4)' }}>
            <div className="v20-card-title">
              <span>Hollow Tube STEP Verification</span>
              <span className="v20-badge v20-badge-ok">{stepReport.allPassed ? 'PASSED' : 'CHECK'}</span>
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Re-imported via <span className="mono">build123d.import_step</span> (OpenCASCADE kernel).
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px 8px', fontSize: 11.5 }}>
              <div style={{ whiteSpace: 'nowrap' }}>Vol: <strong className="mono">{stepReport.measured.armVolumeMm3.toLocaleString()}&nbsp;mm³</strong></div>
              <div style={{ whiteSpace: 'nowrap' }}>Err: <strong className="mono" style={{ color: 'var(--status-ok)' }}>{stepReport.errorsPct.volumeErrPct.toFixed(5)}%</strong></div>
              <div style={{ whiteSpace: 'nowrap' }}>Mass: <strong className="mono">{stepReport.measured.armMassKg_Al6061.toFixed(6)}&nbsp;kg</strong></div>
              <div style={{ whiteSpace: 'nowrap' }}>Area: <strong className="mono">{stepReport.measured.armCrossSectionAreaMm2.toFixed(2)}&nbsp;mm²</strong></div>
              <div style={{ whiteSpace: 'nowrap' }}>BBox: <strong className="mono">{stepReport.measured.armBoundingBoxMm.join('×')}&nbsp;mm</strong></div>
              <div style={{ gridColumn: '1 / -1' }}>Solids: <strong className="mono">{stepReport.measured.structuralSolidCount} struct / {stepReport.measured.fullAssemblySolidCount} full closed</strong></div>
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
              {stepReport.measured.solidBarMassOverHollowRatio.toFixed(2)}× lighter than a solid 40×40 mm bar. STEP SHA-256:{' '}
              <span className="mono">{cadManifest.files.structuralStep.sha256.slice(0, 12)}…</span> (distinct from V21:{' '}
              <strong style={{ color: cadManifest.distinctFromV21 ? 'var(--status-ok)' : 'var(--status-err)' }}>
                {cadManifest.distinctFromV21 ? 'YES' : 'NO'}
              </strong>, V24:{' '}
              <strong style={{ color: cadManifest.distinctFromV24 ? 'var(--status-ok)' : 'var(--status-err)' }}>
                {cadManifest.distinctFromV24 ? 'YES' : 'NO'}
              </strong>). Fusion 360 (Servo B–F): {cadManifest.fusionDesktopExecution}. External ANSYS FEA &amp; hardware testing remain PENDING.
            </div>
          </div>

          {/* Selected Group Part Properties */}
          {selectedDetails ? (
            <div className="v20-card">
              <div className="v20-card-title">
                <span>Selected: {selectedGroup}</span>
                <span className="mono">{selectedDetails.totalMass.toFixed(3)} kg</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
                Total I_yy: <strong className="mono">{selectedDetails.totalIyy.toFixed(5)} kg·m²</strong>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {selectedDetails.parts.map((pt, i) => (
                  <div key={i} style={{ padding: 7, background: 'var(--bg-midnight)', borderRadius: 5, fontSize: 12 }}>
                    <div style={{ fontWeight: 600 }}>{pt.name}</div>
                    <div style={{ color: 'var(--text-secondary)', fontSize: 11.5 }}>
                      {pt.material} · <span className="mono">{pt.massKg.toFixed(4)} kg</span> · {pt.dimensionsMm}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 3 }}>
                      <span className="v20-badge v20-badge-neutral">{pt.provenance}</span>
                      <span className={`v20-badge ${pt.loadBearing ? 'v20-badge-ok' : 'v20-badge-warn'}`}>
                        {pt.loadBearing ? 'Load-Bearing' : 'Cosmetic'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="v20-card" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Click any component in the 3D studio or assembly tree to inspect its CAD mass, material, and inertia tensor.
            </div>
          )}

          {/* CAD ↔ Physics Parity Table */}
          {cadReport && (
            <div className="v20-card">
              <div className="v20-card-title">
                <span>CAD ↔ Solver Consistency</span>
                <span className={cadReport.overallSynced ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-warn'}>
                  {cadReport.overallSynced ? 'SYNCED' : 'MODIFIED'}
                </span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                {cadReport.rows.map((r) => (
                  <div key={r.parameter} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span>{r.parameter}</span>
                    <span
                      className="mono"
                      style={{ color: r.status === 'MATCH' ? 'var(--status-ok)' : r.status === 'MINOR_DRIFT' ? 'var(--status-warn)' : 'var(--status-err)' }}
                    >
                      {r.diffPct >= 0 ? '+' : ''}{r.diffPct.toFixed(1)}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
