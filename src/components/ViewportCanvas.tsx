import React, { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type {
  CameraPresetId,
  CrowdDensityId,
  EnvironmentTheme,
  FlightSample3D,
  GraphicsPresetId,
  OverlayFlags,
  PitchConditionId,
  RenderDiagnostics,
  SimulationResult,
  ThemeMode,
} from '../types/domain';
import { WALKTHROUGH_STEPS } from '../rendering/walkthroughSteps';
import { CINEMATIC_PHASES } from '../rendering/cameraPresets';
import { SceneCameraState, SceneViewport } from '../rendering/SceneViewport';
import type { ScoreboardData } from '../rendering/stadiumBuilder';

export interface ViewportCanvasHandle {
  setCameraPreset: (id: CameraPresetId, instant?: boolean) => void;
  focusComponent: (group: string, instant?: boolean) => void;
  captureDataUrl: () => string;
  getCameraState: () => SceneCameraState | null;
  applyCameraState: (st: SceneCameraState) => void;
  addGhostTrajectory: (samples: FlightSample3D[], colorHex?: number) => void;
  clearGhostTrajectories: () => void;
  updateScoreboard: (data: ScoreboardData) => void;
  setPerfStats: (simMs: number, workerMs: number) => void;
}

interface ViewportCanvasProps {
  mechanismView?: boolean;
  simResult: SimulationResult;
  simTime: number;
  theme: ThemeMode;
  environment: EnvironmentTheme;
  graphicsPreset: GraphicsPresetId;
  crowdDensity: CrowdDensityId;
  pitchCondition: PitchConditionId;
  cameraPreset: CameraPresetId;
  focusGroupOverride?: string | null;
  overlays: OverlayFlags;
  exploded: boolean;
  explodedAmount?: number;
  sectionCut: boolean;
  sectionOffset?: number;
  xray: boolean;
  cameraLocked: boolean;
  hiddenGroups: Set<string>;
  isolatedGroup: string | null;
  selectedGroup: string | null;
  targetX?: number;
  targetY?: number;
  showTargetMarker?: boolean;
  labelBadge?: string;
  cinematicActive?: boolean;
  cinematicPhaseIdx?: number;
  walkthroughStepIdx?: number | null;
  onSelectComponent?: (grp: string | null) => void;
  onWalkthroughStepChange?: (idx: number | null) => void;
  onCameraSync?: (st: SceneCameraState) => void;
  onDiagnostics?: (diag: RenderDiagnostics) => void;
}

export const ViewportCanvas = React.forwardRef<ViewportCanvasHandle, ViewportCanvasProps>(
  function ViewportCanvas(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const vpRef = useRef<SceneViewport | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [showDetailedStep, setShowDetailedStep] = useState(false);
    const onSelectRef = useRef(props.onSelectComponent);
    const onSyncRef = useRef(props.onCameraSync);
    const onDiagRef = useRef(props.onDiagnostics);
    onSelectRef.current = props.onSelectComponent;
    onSyncRef.current = props.onCameraSync;
    onDiagRef.current = props.onDiagnostics;

    useEffect(() => {
      if (!mountRef.current) return;
      const vp = new SceneViewport(mountRef.current, {
        onSelectComponent: (grp) => onSelectRef.current?.(grp),
        onCameraChange: () => {
          const st = vpRef.current?.getCameraState();
          if (st) onSyncRef.current?.(st);
        },
        onDiagnostics: (diag) => onDiagRef.current?.(diag),
        onContextLost: (lost) => setContextLost(lost),
      });
      vpRef.current = vp;
      vp.setMechanismView(Boolean(props.mechanismView));
      vp.setTheme(props.theme);
      vp.setEnvironment(props.environment);
      vp.setGraphicsPreset(props.graphicsPreset);
      vp.setCrowdDensity(props.crowdDensity);
      vp.setPitchCondition(props.pitchCondition);
      vp.setOverlays(props.overlays);
      vp.setExploded(props.exploded, props.explodedAmount);
      vp.setSectionCut(props.sectionCut, props.sectionOffset ?? 0);
      vp.setXray(props.xray);
      vp.setCameraLocked(props.cameraLocked);
      vp.setSimulationResult(props.simResult, props.targetX ?? 16, props.targetY ?? 0);
      vp.setTargetMarker(props.targetX ?? 16, props.targetY ?? 0, Boolean(props.showTargetMarker));
      vp.setCameraPreset(props.cameraPreset, true);
      vp.setSimulationTime(props.simTime);

      return () => {
        vp.dispose();
        vpRef.current = null;
      };
    }, []);

    useEffect(() => {
      if (!props.mechanismView) return;
      if (props.focusGroupOverride) vpRef.current?.focusComponentByGroup(props.focusGroupOverride, true);
      else vpRef.current?.setCameraPreset(props.cameraPreset, true);
    }, [props.cameraPreset, props.focusGroupOverride, props.mechanismView]);
    useEffect(() => { vpRef.current?.setTheme(props.theme); }, [props.theme]);
    useEffect(() => { vpRef.current?.setEnvironment(props.environment); }, [props.environment]);
    useEffect(() => { vpRef.current?.setGraphicsPreset(props.graphicsPreset); }, [props.graphicsPreset]);
    useEffect(() => { vpRef.current?.setCrowdDensity(props.crowdDensity); }, [props.crowdDensity]);
    useEffect(() => { vpRef.current?.setPitchCondition(props.pitchCondition); }, [props.pitchCondition]);
    useEffect(() => { vpRef.current?.setOverlays(props.overlays); }, [props.overlays]);
    useEffect(() => { vpRef.current?.setExploded(props.exploded, props.explodedAmount); }, [props.exploded, props.explodedAmount]);
    useEffect(() => { vpRef.current?.setSectionCut(props.sectionCut, props.sectionOffset ?? 0); }, [props.sectionCut, props.sectionOffset]);
    useEffect(() => { vpRef.current?.setXray(props.xray); }, [props.xray]);
    useEffect(() => { vpRef.current?.setCameraLocked(props.cameraLocked); }, [props.cameraLocked]);
    useEffect(() => { vpRef.current?.setHiddenGroups(props.hiddenGroups); }, [props.hiddenGroups]);
    useEffect(() => { vpRef.current?.setIsolatedGroup(props.isolatedGroup); }, [props.isolatedGroup]);
    useEffect(() => { vpRef.current?.setSelectedGroup(props.selectedGroup); }, [props.selectedGroup]);
    useEffect(() => {
      vpRef.current?.setSimulationResult(props.simResult, props.targetX ?? 16, props.targetY ?? 0);
    }, [props.simResult]);
    useEffect(() => {
      vpRef.current?.setTargetMarker(props.targetX ?? 16, props.targetY ?? 0, Boolean(props.showTargetMarker));
    }, [props.targetX, props.targetY, props.showTargetMarker]);
    useEffect(() => { vpRef.current?.setSimulationTime(props.simTime); }, [props.simTime]);

    useImperativeHandle(ref, () => ({
      setCameraPreset: (id, instant = false) => vpRef.current?.setCameraPreset(id, instant),
      focusComponent: (group, instant = false) => vpRef.current?.focusComponentByGroup(group, instant),
      captureDataUrl: () => vpRef.current?.captureDataUrl() ?? '',
      getCameraState: () => vpRef.current?.getCameraState() ?? null,
      applyCameraState: (st) => vpRef.current?.applyCameraState(st),
      addGhostTrajectory: (samples, colorHex) => vpRef.current?.addGhostTrajectory(samples, colorHex),
      clearGhostTrajectories: () => vpRef.current?.clearGhostTrajectories(),
      updateScoreboard: (data) => vpRef.current?.setScoreboardData(data),
      setPerfStats: (simMs, workerMs) => vpRef.current?.setPerfStats(simMs, workerMs),
    }));

    const activeWalkStep =
      props.walkthroughStepIdx !== null && props.walkthroughStepIdx !== undefined
        ? WALKTHROUGH_STEPS[props.walkthroughStepIdx]
        : null;

    const activeCinPhase =
      props.cinematicActive && props.cinematicPhaseIdx !== undefined
        ? CINEMATIC_PHASES[Math.min(props.cinematicPhaseIdx, CINEMATIC_PHASES.length - 1)]
        : null;

    return (
      <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
        <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

        {props.labelBadge && (
          <div style={{ position: 'absolute', top: 12, left: 12, zIndex: 12 }}>
            <span className="v20-badge v20-badge-ice" style={{ background: 'rgba(10,15,20,0.88)' }}>
              {props.labelBadge}
            </span>
          </div>
        )}

        {contextLost && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(8,12,16,0.9)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
            <div className="v20-card" style={{ borderColor: 'var(--status-warn)' }}>
              <strong>WebGL Context Interrupted</strong> — Recovering viewport automatically…
            </div>
          </div>
        )}

        {activeCinPhase && !activeWalkStep && (
          <div
            style={{
              position: 'absolute',
              left: 16,
              bottom: 86,
              background: 'rgba(10,15,20,0.9)',
              border: '1px solid var(--accent-lime)',
              borderRadius: 8,
              padding: '9px 14px',
              zIndex: 22,
              maxWidth: 420,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--accent-lime)', letterSpacing: '0.05em' }}>
              CINEMATIC · {activeCinPhase.id} / {CINEMATIC_PHASES.length} — {activeCinPhase.title}
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              {activeCinPhase.subtitle}
            </div>
          </div>
        )}

        {activeWalkStep && props.onWalkthroughStepChange && (
          <div className="v20-walkthrough-card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
              <span className="v20-badge v20-badge-ice">
                Step {activeWalkStep.step} / {WALKTHROUGH_STEPS.length} — {activeWalkStep.title}
              </span>
              <button className="v20-btn v20-btn-sm" onClick={() => props.onWalkthroughStepChange?.(null)}>
                Close
              </button>
            </div>
            <div
              className="mono"
              style={{
                fontSize: 12,
                color: 'var(--accent-lime)',
                background: 'var(--bg-midnight)',
                padding: '6px 9px',
                borderRadius: 5,
                marginBottom: 8,
                border: '1px solid var(--border)',
              }}
            >
              {activeWalkStep.equation}
            </div>
            <p style={{ margin: '0 0 8px', fontSize: 13.5, color: 'var(--text-primary)' }}>
              {activeWalkStep.plainSummary(props.simResult)}
            </p>
            {showDetailedStep && (
              <p style={{ margin: '0 0 8px', fontSize: 12.5, color: 'var(--text-secondary)', borderLeft: '2px solid var(--accent-ice)', paddingLeft: 9 }}>
                {activeWalkStep.engineeringDetail(props.simResult)}
              </p>
            )}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
              <div className="mono" style={{ fontSize: 12.5, color: 'var(--status-ok)' }}>
                {activeWalkStep.liveMetric(props.simResult).label}: <strong>{activeWalkStep.liveMetric(props.simResult).value}</strong>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="v20-btn v20-btn-sm" onClick={() => setShowDetailedStep((s) => !s)}>
                  {showDetailedStep ? 'Hide Detail' : 'Eng Detail'}
                </button>
                <button className="v20-btn v20-btn-sm" disabled={activeWalkStep.step <= 1} onClick={() => props.onWalkthroughStepChange?.(activeWalkStep.step - 2)}>
                  Prev
                </button>
                <button
                  className="v20-btn v20-btn-sm v20-btn-bowl"
                  style={{ padding: '5px 12px' }}
                  onClick={() => props.onWalkthroughStepChange?.(activeWalkStep.step < WALKTHROUGH_STEPS.length ? activeWalkStep.step : null)}
                >
                  {activeWalkStep.step < WALKTHROUGH_STEPS.length ? 'Next' : 'Finish'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }
);
