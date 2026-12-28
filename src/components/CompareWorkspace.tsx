import { SimpleView, ToolDetails } from '../components/SimpleView';
import React, { useMemo, useRef, useState } from 'react';
import type {
  CameraPresetId,
  ConfigKey,
  ControllerId,
  CrowdDensityId,
  EnvironmentTheme,
  FaultModel,
  GraphicsPresetId,
  OverlayFlags,
  PitchConditionId,
  ThemeMode,
} from '../types/domain';
import { NOMINAL_FAULTS } from '../types/domain';
import { CONFIG_META } from '../physics/configs';
import { defaultControllerForConfig } from '../controllers/controllerModels';
import { simulateDelivery } from '../physics/simulator';
import { SceneCameraState } from '../rendering/SceneViewport';
import { ViewportCanvas, ViewportCanvasHandle } from './ViewportCanvas';

interface CompareWorkspaceProps {
  theme: ThemeMode;
  environment: EnvironmentTheme;
  graphicsPreset: GraphicsPresetId;
  crowdDensity: CrowdDensityId;
  pitchCondition: PitchConditionId;
  overlays: OverlayFlags;
  simTime: number;
  onClose: () => void;
}

const COMPARE_CONFIGS: ConfigKey[] = ['A', 'B', 'D', 'E', 'F'];

export const CompareWorkspace: React.FC<CompareWorkspaceProps> = ({
  theme,
  environment,
  graphicsPreset,
  crowdDensity,
  pitchCondition,
  overlays,
  simTime,
  onClose,
}) => {
  const simple = React.useContext(SimpleView);
  const [leftCfg, setLeftCfg] = useState<ConfigKey>('D');
  const [rightCfg, setRightCfg] = useState<ConfigKey>('F');
  const [leftCtrl, setLeftCtrl] = useState<ControllerId>(defaultControllerForConfig('D'));
  const [rightCtrl, setRightCtrl] = useState<ControllerId>(defaultControllerForConfig('F'));
  const [lockCommon, setLockCommon] = useState(true);
  const [syncCamera, setSyncCamera] = useState(true);
  const [camPreset, setCamPreset] = useState<CameraPresetId>('broadcast_bowling');

  const [sharedJitter, setSharedJitter] = useState(2.0);
  const [sharedGoal, setSharedGoal] = useState(125);
  const [sharedAngle] = useState(-3.0);
  const [sharedFaults, setSharedFaults] = useState<FaultModel>({ ...NOMINAL_FAULTS });

  const [rightJitter, setRightJitter] = useState(2.0);
  const [rightGoal, setRightGoal] = useState(125);

  const leftVpRef = useRef<ViewportCanvasHandle | null>(null);
  const rightVpRef = useRef<ViewportCanvasHandle | null>(null);
  const syncingRef = useRef(false);

  const leftResult = useMemo(
    () =>
      simulateDelivery(
        leftCfg,
        { goal: sharedGoal, angle: sharedAngle, jitter: sharedJitter },
        { controllerId: leftCtrl, faultModel: sharedFaults, pitchCondition }
      ),
    [leftCfg, leftCtrl, sharedGoal, sharedAngle, sharedJitter, sharedFaults, pitchCondition]
  );

  const effRightGoal = lockCommon ? sharedGoal : rightGoal;
  const effRightJitter = lockCommon ? sharedJitter : rightJitter;

  const rightResult = useMemo(
    () =>
      simulateDelivery(
        rightCfg,
        { goal: effRightGoal, angle: sharedAngle, jitter: effRightJitter },
        { controllerId: rightCtrl, faultModel: sharedFaults, pitchCondition }
      ),
    [rightCfg, rightCtrl, effRightGoal, sharedAngle, effRightJitter, sharedFaults, pitchCondition]
  );

  const handleLeftCamSync = (st: SceneCameraState) => {
    if (!syncCamera || syncingRef.current) return;
    syncingRef.current = true;
    rightVpRef.current?.applyCameraState(st);
    syncingRef.current = false;
  };
  const handleRightCamSync = (st: SceneCameraState) => {
    if (!syncCamera || syncingRef.current) return;
    syncingRef.current = true;
    leftVpRef.current?.applyCameraState(st);
    syncingRef.current = false;
  };

  const handlePreset = (id: CameraPresetId) => {
    setCamPreset(id);
    leftVpRef.current?.setCameraPreset(id);
    rightVpRef.current?.setCameraPreset(id);
  };

  const lAngErr = leftResult.out ? leftResult.out.angle - sharedAngle : null;
  const rAngErr = rightResult.out ? rightResult.out.angle - sharedAngle : null;
  const angImprovement =
    lAngErr !== null && rAngErr !== null && Math.abs(lAngErr) > 1e-4
      ? ((Math.abs(lAngErr) - Math.abs(rAngErr)) / Math.abs(lAngErr)) * 100
      : null;

  const unlockedDiffs = !lockCommon && (rightGoal !== sharedGoal || rightJitter !== sharedJitter);

  const locks = <>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, whiteSpace: 'nowrap' }}>
            <input type="checkbox" checked={lockCommon} onChange={(e) => setLockCommon(e.target.checked)} />
            Lock Inputs
          </label>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11.5, whiteSpace: 'nowrap' }}>
            <input type="checkbox" checked={syncCamera} onChange={(e) => setSyncCamera(e.target.checked)} />
            Sync Cam
          </label>
  </>;

  return (
    <div className="compare-view" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <div className="compare-tools"
        style={{
          padding: '6px 10px',
          background: 'var(--bg-charcoal)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 6,
          flexWrap: 'nowrap',
          overflowX: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'nowrap', flexShrink: 0 }}>
          <strong style={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>{simple ? 'Left' : 'Compare'}</strong>
          <select aria-label="Left Comparison Config" className="v20-select" style={{ padding: '4px 6px', fontSize: 11.5 }} value={leftCfg} onChange={(e) => { const k = e.target.value as ConfigKey; setLeftCfg(k); setLeftCtrl(defaultControllerForConfig(k)); }}>
            {COMPARE_CONFIGS.map((k) => <option key={k} value={k}>{!simple && 'L: '}{CONFIG_META[k].shortName}</option>)}
          </select>
          <select aria-label="Left Controller Override" className="v20-select" style={{ padding: '4px 6px', fontSize: 11, maxWidth: 165 }} value={leftCtrl} onChange={(e) => setLeftCtrl(e.target.value as ControllerId)}>
            <option value="open_loop">Open-Loop</option>
            <option value="v16_delayed">V16 Delayed</option>
            <option value="local_pd">Local PD (E)</option>
            <option value="local_predictive">Scalar Predictive (F)</option>
            <option value="local_adaptive">Causal Observer</option>
            <option value="phase_locked">Phase Locked (Exp.)</option>
          </select>
          <span style={{ color: 'var(--text-secondary)', fontWeight: 700, fontSize: 11.5 }}>{simple ? 'Right' : 'vs'}</span>
          <select aria-label="Right Comparison Config" className="v20-select" style={{ padding: '4px 6px', fontSize: 11.5 }} value={rightCfg} onChange={(e) => { const k = e.target.value as ConfigKey; setRightCfg(k); setRightCtrl(defaultControllerForConfig(k)); }}>
            {COMPARE_CONFIGS.map((k) => <option key={k} value={k}>{!simple && 'R: '}{CONFIG_META[k].shortName}</option>)}
          </select>
          <select aria-label="Right Controller Override" className="v20-select" style={{ padding: '4px 6px', fontSize: 11, maxWidth: 165 }} value={rightCtrl} onChange={(e) => setRightCtrl(e.target.value as ControllerId)}>
            <option value="open_loop">Open-Loop</option>
            <option value="v16_delayed">V16 Delayed</option>
            <option value="local_pd">Local PD (E)</option>
            <option value="local_predictive">Scalar Predictive (F)</option>
            <option value="local_adaptive">Causal Observer</option>
            <option value="phase_locked">Phase Locked (Exp.)</option>
          </select>
          {!simple && locks}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'nowrap', flexShrink: 0 }}>
          <ToolDetails title={`Inputs · ${sharedGoal} km/h · ${sharedJitter} ms${!lockCommon ? ' · Unlocked' : ''}${sharedFaults.sharedTimingDelay ? ' · Delay on' : ''}`}>
          {simple && <div className="compare-locks">{locks}</div>}
          <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
            Jitter
            <input type="number" className="v20-input mono" style={{ width: 52, padding: '3px 5px', fontSize: 11.5 }} step={0.5} min={-4} max={4} value={sharedJitter} onChange={(e) => setSharedJitter(Number(e.target.value))} /> ms
          </label>
          <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
            Goal
            <input type="number" className="v20-input mono" style={{ width: 54, padding: '3px 5px', fontSize: 11.5 }} step={5} min={70} max={150} value={sharedGoal} onChange={(e) => setSharedGoal(Number(e.target.value))} />
          </label>
          {!lockCommon && (
            <>
              <label style={{ fontSize: 11.5, color: 'var(--status-warn)', display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
                R Goal
                <input type="number" className="v20-input mono" style={{ width: 50, padding: '3px 5px', fontSize: 11.5, borderColor: 'var(--status-warn)' }} value={rightGoal} onChange={(e) => setRightGoal(Number(e.target.value))} />
              </label>
              <label style={{ fontSize: 11.5, color: 'var(--status-warn)', display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
                R Jit
                <input type="number" className="v20-input mono" style={{ width: 48, padding: '3px 5px', fontSize: 11.5, borderColor: 'var(--status-warn)' }} step={0.5} value={rightJitter} onChange={(e) => setRightJitter(Number(e.target.value))} />
              </label>
            </>
          )}
          <label style={{ fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 3, whiteSpace: 'nowrap' }}>
            <input type="checkbox" checked={sharedFaults.sharedTimingDelay} onChange={(e) => setSharedFaults({ ...sharedFaults, sharedTimingDelay: e.target.checked })} />
            Shared Delay
          </label>
          </ToolDetails>
          <button className={`v20-btn v20-btn-sm ${camPreset === 'broadcast_bowling' ? 'v20-btn-ice' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => handlePreset('broadcast_bowling')}>Broadcast</button>
          <button className={`v20-btn v20-btn-sm ${camPreset === 'full_pitch' ? 'v20-btn-ice' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => handlePreset('full_pitch')}>Pitch</button>
          <button className={`v20-btn v20-btn-sm ${camPreset === 'isometric_overview' ? 'v20-btn-ice' : ''}`} style={{ whiteSpace: 'nowrap' }} onClick={() => handlePreset('isometric_overview')}>Iso</button>
          <button className="v20-btn v20-btn-sm" style={{ whiteSpace: 'nowrap' }} onClick={onClose}>Exit</button>
        </div>
      </div>

      {unlockedDiffs && (
        <div style={{ padding: '5px 14px', background: 'var(--status-warn-bg)', color: 'var(--status-warn)', fontSize: 12, borderBottom: '1px solid var(--border)' }}>
          Common Inputs UNLOCKED — Left ({sharedGoal} km/h, {sharedJitter >= 0 ? '+' : ''}{sharedJitter} ms) and Right ({effRightGoal} km/h, {effRightJitter >= 0 ? '+' : ''}{effRightJitter} ms) differ. Do not treat as a paired controller comparison.
        </div>
      )}

      <div className="compare-scenes" style={{ flex: '1 1 56%', minHeight: 240, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2, background: 'var(--border)' }}>
        <div style={{ position: 'relative', background: 'var(--bg-midnight)', overflow: 'hidden' }}>
          <ViewportCanvas
            ref={leftVpRef}
            simResult={leftResult}
            simTime={simTime}
            theme={theme}
            environment={environment}
            graphicsPreset={graphicsPreset}
            crowdDensity={crowdDensity}
            pitchCondition={pitchCondition}
            cameraPreset={camPreset}
            overlays={overlays}
            exploded={false}
            sectionCut={false}
            xray={false}
            cameraLocked={false}
            hiddenGroups={new Set()}
            isolatedGroup={null}
            selectedGroup={null}
            labelBadge={`LEFT · Config ${leftCfg} (${leftResult.acceptance.overallCombinedAcceptance ? 'PASS' : 'FAIL'})`}
            onCameraSync={handleLeftCamSync}
          />
        </div>
        <div style={{ position: 'relative', background: 'var(--bg-midnight)', overflow: 'hidden' }}>
          <ViewportCanvas
            ref={rightVpRef}
            simResult={rightResult}
            simTime={simTime}
            theme={theme}
            environment={environment}
            graphicsPreset={graphicsPreset}
            crowdDensity={crowdDensity}
            pitchCondition={pitchCondition}
            cameraPreset={camPreset}
            overlays={overlays}
            exploded={false}
            sectionCut={false}
            xray={false}
            cameraLocked={false}
            hiddenGroups={new Set()}
            isolatedGroup={null}
            selectedGroup={null}
            labelBadge={`RIGHT · Config ${rightCfg} (${rightResult.acceptance.overallCombinedAcceptance ? 'PASS' : 'FAIL'})`}
            onCameraSync={handleRightCamSync}
          />
        </div>
      </div>

      <div className="compare-results" style={{ flex: '0 0 auto', maxHeight: '36%', overflowY: 'auto', padding: '10px 14px', background: 'var(--bg-charcoal)', borderTop: '1px solid var(--border)' }}>
        <div className="v20-table-wrap">
          <table className="v20-table">
            <thead>
              <tr>
                <th>{simple ? 'Metric' : 'Engineering Metric'}</th>
                <th title={leftResult.controllerId}>{simple ? `Left · ${leftCfg}` : `Left — Config ${leftCfg} (${leftResult.controllerId})`}</th>
                <th title={rightResult.controllerId}>{simple ? `Right · ${rightCfg}` : `Right — Config ${rightCfg} (${rightResult.controllerId})`}</th>
                <th>Delta</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Release Speed</td>
                <td className="mono">{leftResult.out ? `${leftResult.out.speed.toFixed(2)} km/h` : 'Retained'}</td>
                <td className="mono">{rightResult.out ? `${rightResult.out.speed.toFixed(2)} km/h` : 'Retained'}</td>
                <td className="mono">
                  {leftResult.out && rightResult.out ? `${rightResult.out.speed - leftResult.out.speed >= 0 ? '+' : ''}${(rightResult.out.speed - leftResult.out.speed).toFixed(2)} km/h` : '—'}
                </td>
              </tr>
              <tr>
                <td>Release Elevation &amp; Error</td>
                <td className="mono">{leftResult.out ? `${leftResult.out.angle.toFixed(2)}° (err ${lAngErr! >= 0 ? '+' : ''}${lAngErr!.toFixed(2)}°)` : '—'}</td>
                <td className="mono">{rightResult.out ? `${rightResult.out.angle.toFixed(2)}° (err ${rAngErr! >= 0 ? '+' : ''}${rAngErr!.toFixed(2)}°)` : '—'}</td>
                <td className="mono" style={{ color: angImprovement !== null && angImprovement > 0 ? 'var(--status-ok)' : 'var(--text-secondary)' }}>
                  {angImprovement !== null ? `${angImprovement >= 0 ? '+' : ''}${angImprovement.toFixed(1)}% error reduction` : '—'}
                </td>
              </tr>
              <tr>
                <td>Peak Shaft / Tube Moment</td>
                <td className="mono">{leftResult.peakShaftTorqueNm.toFixed(1)} / {leftResult.peakTubeBendNm.toFixed(1)} N·m</td>
                <td className="mono">{rightResult.peakShaftTorqueNm.toFixed(1)} / {rightResult.peakTubeBendNm.toFixed(1)} N·m</td>
                <td className="mono">{(rightResult.peakTubeBendNm - leftResult.peakTubeBendNm).toFixed(1)} N·m tube Δ</td>
              </tr>
              <tr>
                <td>Bounce &amp; Wicket Outcome</td>
                <td className="mono">{leftResult.bouncePoint ? `${leftResult.bouncePoint.x.toFixed(2)} m` : 'Full'} · {leftResult.wicket.anyHit ? `HIT (${leftResult.wicket.stumpsHit.join('+')})` : 'MISS'}</td>
                <td className="mono">{rightResult.bouncePoint ? `${rightResult.bouncePoint.x.toFixed(2)} m` : 'Full'} · {rightResult.wicket.anyHit ? `HIT (${rightResult.wicket.stumpsHit.join('+')})` : 'MISS'}</td>
                <td>
                  <span className={leftResult.acceptance.overallCombinedAcceptance ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-err'}>L: {leftResult.acceptance.overallCombinedAcceptance ? 'PASS' : 'FAIL'}</span>{' '}
                  <span className={rightResult.acceptance.overallCombinedAcceptance ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-err'}>R: {rightResult.acceptance.overallCombinedAcceptance ? 'PASS' : 'FAIL'}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
