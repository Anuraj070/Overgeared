import { useMemo, useRef, useState } from 'react';
import { ViewportCanvas, ViewportCanvasHandle } from './ViewportCanvas';
import type {
  CameraPresetId,
  GraphicsPresetId,
  OverlayFlags,
  PitchConditionId,
  SimulationResult,
  ThemeMode,
} from '../types/domain';
import { CONTROLLER_SPECS } from '../controllers/controllerModels';

type MechViewId =
  | 'full_machine'
  | 'shoulder_drivetrain'
  | 'motor_shaft'
  | 'bearings'
  | 'wrist_mechanism'
  | 'thumb_grip_closeup'
  | 'ball_separation'
  | 'isometric_overview'
  | 'side_elevation';

const VIEWS: { id: MechViewId; label: string; preset: CameraPresetId; focusGroup?: string }[] = [
  { id: 'full_machine', label: 'Full assembly', preset: 'full_machine' },
  { id: 'shoulder_drivetrain', label: 'Drivetrain', preset: 'shoulder_drivetrain', focusGroup: 'DRIVE' },
  { id: 'motor_shaft', label: 'Motor & shaft', preset: 'shoulder_drivetrain', focusGroup: 'MOTOR' },
  { id: 'bearings', label: 'Bearings', preset: 'shoulder_drivetrain', focusGroup: 'BEARINGS' },
  { id: 'wrist_mechanism', label: 'Wrist', preset: 'wrist_mechanism', focusGroup: 'WRIST' },
  { id: 'thumb_grip_closeup', label: 'Thumb & grip', preset: 'thumb_grip_closeup', focusGroup: 'GATE' },
  { id: 'ball_separation', label: 'Ball release', preset: 'ball_separation', focusGroup: 'BALL' },
  { id: 'isometric_overview', label: 'Isometric', preset: 'isometric_overview' },
  { id: 'side_elevation', label: 'Side ortho', preset: 'side_elevation' },
];

interface GuidedStep {
  num: number;
  title: string;
  view: MechViewId;
  timeOf: (r: SimulationResult) => number;
  detail: string;
  kind: 'A' | 'B' | 'C';
}

const GUIDED_SEQUENCE: GuidedStep[] = [
  { num: 1, title: 'Ready position', view: 'full_machine', timeOf: () => 0, detail: 'Arm cocked, ball seated inside TPU cradle with thumb gate locked.', kind: 'A' },
  { num: 2, title: 'Motor torque generation', view: 'motor_shaft', timeOf: (r) => (r.out ? r.out.time * 0.08 : 0.008), detail: 'Stator current ramps across motor lag constant into initial shaft torque.', kind: 'A' },
  { num: 3, title: 'Transmission acceleration', view: 'shoulder_drivetrain', timeOf: (r) => (r.out ? r.out.time * 0.25 : 0.025), detail: 'Drive pinion/pulley accelerates shoulder shaft through reduction ratio (nominal kinematic viz).', kind: 'B' },
  { num: 4, title: 'Shoulder rotation', view: 'isometric_overview', timeOf: (r) => (r.out ? r.out.time * 0.48 : 0.045), detail: 'Coupled 3-DOF forward dynamics swing the hollow Al 6061-T6 arm upward.', kind: 'A' },
  { num: 5, title: 'Wrist actuation', view: 'wrist_mechanism', timeOf: (r) => (r.out ? r.out.time * 0.78 : 0.07), detail: 'Wrist clevis snaps forward adding terminal linear velocity and spin.', kind: 'A' },
  { num: 6, title: 'Thumb opening', view: 'thumb_grip_closeup', timeOf: (r) => (r.out ? Math.max(0, r.out.time - 0.006) : 0.082), detail: 'Active controller opens the articulated TPU gate before top dead center.', kind: 'A' },
  { num: 7, title: 'Ball separation', view: 'ball_separation', timeOf: (r) => r.out?.time ?? 0.09, detail: 'Contact force drops to zero / gate clears; ball enters free 3D flight.', kind: 'A' },
  { num: 8, title: 'Follow-through', view: 'side_elevation', timeOf: (r) => (r.out ? Math.min(r.records.at(-1)?.time ?? 0.25, r.out.time + 0.08) : 0.16), detail: 'Regenerative braking arrests arm momentum safely clear of pedestal.', kind: 'A' },
  { num: 9, title: 'Ball flight & bounce', view: 'full_machine', timeOf: (r) => r.bouncePoint?.t ?? (r.out ? r.out.time + 0.35 : 0.45), detail: 'Drag, Magnus, seam & wind carry the ball onto the 20.12 m cricket pitch (watch right pane).', kind: 'A' },
  { num: 10, title: 'Wicket impact', view: 'full_machine', timeOf: (r) => r.wicket.strikeTime ?? r.stumpPlaneCrossing?.t ?? 0.65, detail: '5-body rigid-body stump and bail collision check (watch right pane).', kind: 'A' },
];

const deg = (v: number) => (v * 180) / Math.PI;

export function MechanismLab({
  result,
  time,
  theme,
  graphics,
  pitch,
  overlays,
  onSeek,
  onSlowPlay,
  playing,
  onRequestExpand,
  simple = false,
  isExpanded = false,
}: {
  result: SimulationResult;
  time: number;
  theme: ThemeMode;
  graphics: GraphicsPresetId;
  pitch: PitchConditionId;
  overlays: OverlayFlags;
  onSeek: (t: number) => void;
  onSlowPlay: () => void;
  playing: boolean;
  onRequestExpand?: () => void;
  simple?: boolean;
  isExpanded?: boolean;
}) {
  const vpRef = useRef<ViewportCanvasHandle | null>(null);
  const [viewId, setViewId] = useState<MechViewId>('full_machine');
  const [guard, setGuard] = useState(false);
  const [xray, setXray] = useState(false);
  const [explodeAmt, setExplodeAmt] = useState(0);
  const [section, setSection] = useState(false);
  const [sectionOffset, setSectionOffset] = useState(0);
  const [isolated, setIsolated] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [guidedIdx, setGuidedIdx] = useState<number | null>(null);

  const activeView = VIEWS.find((v) => v.id === viewId) ?? VIEWS[0];
  const hidden = useMemo(() => new Set(guard ? [] : ['GUARD']), [guard]);
  const lastTime = result.records.at(-1)?.time ?? 0;
  const strokeTime = Math.min(time, lastTime);
  const rec = result.records.length
    ? result.records.reduce((best, r) => (Math.abs(r.time - strokeTime) < Math.abs(best.time - strokeTime) ? r : best), result.records[0])
    : null;
  const release = result.out?.time;
  const phase =
    release !== undefined && time >= release
      ? `Ball separated (${result.reason})`
      : rec && rec.q[2] - rec.q[1] > 0.12
        ? 'Thumb opening'
        : time > 0
          ? 'Arm acceleration'
          : 'Ready / grip closed';
  const isolateTarget =
    viewId === 'shoulder_drivetrain' || viewId === 'motor_shaft'
      ? 'DRIVE'
      : viewId === 'wrist_mechanism'
        ? 'WRIST'
        : viewId === 'thumb_grip_closeup'
          ? 'GATE'
          : viewId === 'bearings'
            ? 'FIX'
            : null;

  const applyView = (id: MechViewId) => {
    setViewId(id);
    setIsolated(false);
    setSelected(null);
    const v = VIEWS.find((x) => x.id === id)!;
    if (id === 'motor_shaft' || id === 'bearings') {
      setGuard(false);
      vpRef.current?.focusComponent(v.focusGroup!, false);
    } else {
      vpRef.current?.setCameraPreset(v.preset, false);
    }
  };

  const applyGuided = (idx: number | null) => {
    setGuidedIdx(idx);
    if (idx !== null && GUIDED_SEQUENCE[idx]) {
      const s = GUIDED_SEQUENCE[idx];
      applyView(s.view);
      onSeek(s.timeOf(result));
    }
  };

  const ctrlShort = CONTROLLER_SPECS[result.controllerId]?.shortLabel ?? result.controllerId;
  const reactionN = rec ? Math.hypot(rec.shoulderReaction[0], rec.shoulderReaction[1]) : 0;
  const motor0 = rec?.motors[0];
  const mechPowerW = rec ? rec.tau[0] * rec.w[0] : 0;
  const activeStep = guidedIdx !== null ? GUIDED_SEQUENCE[guidedIdx] : null;

  return (
    <section className="v25-mechanism" aria-label="Mechanical inspection">
      <header className="v25-pane-title">
        {simple ? <>
          <strong>Bowling machine</strong>
          <select className="v20-select" aria-label="Machine view" value={viewId} onChange={e => applyView(e.target.value as MechViewId)}>
            {VIEWS.map(v => <option value={v.id} key={v.id}>{v.label}</option>)}
          </select>
        </> : <>
        <div>
          <strong>
            Mechanism studio · Config {result.configKey}
            <span className="v26-ctrl-tag">{ctrlShort}</span>
          </strong>
          <small>
            {result.configKey === 'A'
              ? 'Benchtop stepper · 3:1 external spur gears · 0.55 m shoulder pivot'
              : 'Industrial servo · 6:1 HTD belt · 1.45 m shoulder pivot'}
          </small>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="v26-class-legend" title="A = Solved 3-DOF dynamics, B = Derived kinematic, C = Illustrative viz">
            <b className="cls-a">A</b> Solved · <b className="cls-b">B</b> Kin · <b className="cls-c">C</b> Viz
          </span>
          {onRequestExpand && (
            <button className="v25-tab" onClick={onRequestExpand}>
              {isExpanded ? 'Dual view' : 'Fullscreen'}
            </button>
          )}
          <span className="v25-live">{playing ? 'PLAYING' : 'INSPECT'}</span>
        </div>
        </>}
      </header>

      {/* Camera Views Bar (strictly outside canvas) */}
      <div className="v25-view-tabs" role="tablist" aria-label="Mechanism inspection views">
        {VIEWS.map((v) => (
          <button
            key={v.id}
            role="tab"
            aria-selected={viewId === v.id}
            className={'v25-tab ' + (viewId === v.id ? 'active' : '')}
            onClick={() => applyView(v.id)}
          >
            {v.label}
          </button>
        ))}
      </div>

      {/* Inspection Tool Strip — docked OUTSIDE canvas so machine baseplate is NEVER obscured! */}
      <div className="v26-mech-toolbar">
        <div className="v26-mech-toggles">
          <button aria-pressed={guard} className={'v25-tab ' + (guard ? 'active' : '')} onClick={() => setGuard(!guard)}>Guard</button>
          <button aria-pressed={xray} className={'v25-tab ' + (xray ? 'active' : '')} onClick={() => setXray(!xray)}>X-ray</button>
          <button aria-pressed={isolated} disabled={!isolateTarget} className={'v25-tab ' + (isolated ? 'active' : '')} onClick={() => setIsolated(!isolated)}>Isolate</button>
          <button aria-pressed={section} className={'v25-tab ' + (section ? 'active' : '')} onClick={() => setSection(!section)}>Section</button>
          <button aria-pressed={guidedIdx !== null} className={'v25-tab v26-guide-btn ' + (guidedIdx !== null ? 'active' : '')} onClick={() => applyGuided(guidedIdx === null ? 0 : null)}>
            {guidedIdx !== null ? 'Exit 10-step' : '10-step guide'}
          </button>
        </div>
        <div className="v26-mech-sliders">
          <label title="Adjustable exploded assembly offset">
            <span>Explode {Math.round(explodeAmt * 100)}%</span>
            <input aria-label="Exploded view amount" type="range" min={0} max={1} step={0.05} value={explodeAmt} onChange={(e) => setExplodeAmt(Number(e.target.value))} />
          </label>
          {section && (
            <label title="Sweep cross-section cutting plane across assembly">
              <span>Cut {(sectionOffset * 1000).toFixed(0)} mm</span>
              <input aria-label="Section cut offset" type="range" min={-0.5} max={0.5} step={0.02} value={sectionOffset} onChange={(e) => setSectionOffset(Number(e.target.value))} />
            </label>
          )}
        </div>
      </div>

      {/* Unobstructed 3D Mechanism Viewport */}
      <div className="v25-machine-stage">
        <ViewportCanvas
          ref={vpRef}
          mechanismView
          simResult={result}
          simTime={time}
          theme={theme}
          environment="engineering_studio"
          graphicsPreset={graphics === 'ultra' ? 'high' : graphics}
          crowdDensity="empty"
          pitchCondition={pitch}
          cameraPreset={activeView.preset}
          focusGroupOverride={viewId === 'motor_shaft' || viewId === 'bearings' ? activeView.focusGroup : null}
          overlays={overlays}
          exploded={explodeAmt > 0.01}
          explodedAmount={explodeAmt}
          sectionCut={section}
          sectionOffset={sectionOffset}
          xray={xray}
          cameraLocked={false}
          hiddenGroups={hidden}
          isolatedGroup={isolated ? isolateTarget : null}
          selectedGroup={selected}
          onSelectComponent={setSelected}
        />
        <div className="v25-stage-caption">
          <span className="v25-phase">{phase}</span>
          <span>{(time * 1000).toFixed(1)} ms</span>
          {(!simple || selected || guard) && <span>{selected ? `Selected: ${selected}` : guard ? 'Guard shown' : 'Guard hidden'}</span>}
        </div>

        {activeStep && (
          <div className="v26-guided-banner" role="region" aria-label="Guided mechanical sequence">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <strong>
                <span className={`cls-${activeStep.kind.toLowerCase()}`} style={{ marginRight: 6 }}>{activeStep.kind}</span>
                Step {activeStep.num}/10 · {activeStep.title}
              </strong>
              <div style={{ display: 'flex', gap: 4 }}>
                <button className="v25-tab" disabled={guidedIdx === 0} onClick={() => applyGuided(Math.max(0, (guidedIdx ?? 0) - 1))}>Prev</button>
                <button className="v25-tab active" onClick={() => applyGuided((guidedIdx ?? 0) < 9 ? (guidedIdx ?? 0) + 1 : null)}>{(guidedIdx ?? 0) < 9 ? 'Next' : 'Done'}</button>
              </div>
            </div>
            <p>{activeStep.detail}</p>
          </div>
        )}
        <div className="v25-stage-hint">Drag to orbit · scroll to zoom · click any CAD component</div>
      </div>

      {/* Synchronized Motor-Side vs Joint-Side Telemetry */}
      <div className="v25-motion-panel">
        <div className="v25-motion-head">
          <strong>Synchronized telemetry <span className="cls-a">A</span>/<span className="cls-b">B</span></strong>
          <span>Joint-side vs motor-side · release {release !== undefined ? `${(release * 1000).toFixed(2)} ms` : 'retained'}</span>
        </div>
        {rec ? (
          <>
            <div className="v25-motion-grid">
              {[
                ['Shoulder (J0)', rec.q[0], rec.w[0], rec.a[0], rec.motors[0].rpm, rec.motors[0].applied, rec.tau[0]],
                ['Wrist (J1)', rec.q[1] - rec.q[0], rec.w[1] - rec.w[0], rec.a[1] - rec.a[0], rec.motors[1].rpm, rec.motors[1].applied, rec.tau[1]],
                ['Thumb (J2)', rec.q[2] - rec.q[1], rec.w[2] - rec.w[1], rec.a[2] - rec.a[1], rec.motors[2].rpm, rec.motors[2].applied, rec.tau[2]],
              ].map(([label, q, w, a, mRpm, mTau, jTau]) => {
                const kinText = `ω ${Number(w).toFixed(1)} rad/s · α ${Number(a).toFixed(0)} rad/s²`;
                const torqText = `M: ${Number(mRpm).toFixed(0)} rpm · ${Number(mTau).toFixed(2)} N·m | J: ${Number(jTau).toFixed(1)} N·m`;
                return (
                  <div key={String(label)} title={`${label}: ${deg(Number(q)).toFixed(1)}° | ${kinText} | ${torqText}`}>
                    <small>{label}</small>
                    <strong>{deg(Number(q)).toFixed(1)}°</strong>
                    <span>{kinText}</span>
                    <span>{torqText}</span>
                  </div>
                );
              })}
            </div>
            <div className="v26-telem-strip">
              <span><b>Reaction F</b> {reactionN.toFixed(0)} N</span>
              <span><b>Joint P</b> {mechPowerW.toFixed(0)} W</span>
              <span><b>Motor Elec P</b> {(motor0?.elecPower ?? 0).toFixed(0)} W</span>
              <span><b>Energy</b> {rec.E.toFixed(1)} J</span>
              <span><b>Ratio</b> {result.p.ratio}:1 ({result.configKey === 'A' ? 'gear' : 'belt'})</span>
            </div>
          </>
        ) : (
          <p style={{ margin: '4px 0', fontSize: 11.5, color: 'var(--text-secondary)' }}>
            Published literature reference (HIJ 2021) — internal joint histories are not simulated.
          </p>
        )}
        <div className="v25-scrub">
          <button className="v25-tab" onClick={() => onSeek(0)}>Reset pose</button>
          <button className="v25-tab" onClick={onSlowPlay}>{playing ? 'Pause' : 'Slow demo'}</button>
          <input aria-label="Mechanism stroke timeline" type="range" min={0} max={Math.max(lastTime, 0.001)} step={0.0005} value={strokeTime} onChange={(e) => onSeek(Number(e.target.value))} />
          <button className="v25-tab" disabled={release === undefined} onClick={() => onSeek(release ?? 0)}>Release</button>
        </div>
        <small className="v25-note">
          <b className="cls-a">A</b> 3-DOF dynamics solved · <b className="cls-b">B</b> shaft/pulley/gear/idler ratios kinematic · <b className="cls-c">C</b> belt stripes &amp; witness marks illustrative only (not FEA/contact-solved).
        </small>
      </div>
    </section>
  );
}
