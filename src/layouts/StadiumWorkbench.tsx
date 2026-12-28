import { SimpleView } from '../components/SimpleView';
import { MechanismLab } from '../components/MechanismLab';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnsysImportedResults,
  CadMassPropertiesFile,
  CameraPresetId,
  ConfigKey,
  ControllerId,
  CrowdDensityId,
  DeliveryLifecycleState,
  DeliveryPresetId,
  EnvironmentTheme,
  ExperimentSnapshot,
  FaultModel,
  GraphicsPresetId,
  OverlayFlags,
  PitchConditionId,
  RecordedDelivery,
  RenderDiagnostics,
  SimulationParams,
  ThemeMode,
  WorkspaceId,
} from '../types/domain';
import { NOMINAL_FAULTS } from '../types/domain';
import { CONFIG_META, DELIVERY_PRESETS, plannedLandingX } from '../physics/configs';
import { PITCH_CONDITIONS, resolveEffectiveParams } from '../physics/effectiveParams';
import { checkControllerFaultCompatibility, defaultControllerForConfig } from '../controllers/controllerModels';
import { simulateDelivery } from '../physics/simulator';
import { createRecordedDelivery } from '../experiments/recordedDelivery';
import { CAMERA_PRESET_LIST, CINEMATIC_PHASES } from '../rendering/cameraPresets';
import { WALKTHROUGH_STEPS } from '../rendering/walkthroughSteps';
import {
  createExperimentSnapshot,
} from '../validation/snapshotManager';
import { ViewportCanvas, ViewportCanvasHandle } from '../components/ViewportCanvas';
import { BroadcastHud } from '../components/BroadcastHud';
import { OverRunnerDrawer } from '../components/OverRunnerDrawer';
import { PerformanceDiagnosticsModal } from '../components/PerformanceDiagnosticsModal';
import { MachineWorkspace } from '../components/MachineWorkspace';
import { TelemetryPanel } from '../components/TelemetryPanel';
import { EngineeringInspector } from '../components/EngineeringInspector';
import { ResearchWorkbench } from '../experiments/ResearchWorkbench';
import { CompareWorkspace } from '../components/CompareWorkspace';
import { ReportModal } from '../reporting/ReportModal';

const DEFAULT_OVERLAYS: OverlayFlags = {
  velocityVectors: false,
  accelerationVectors: false,
  angularVelocity: false,
  appliedTorque: false,
  gravitationalForce: false,
  contactForces: false,
  jointReactionForces: false,
  centresOfGravity: false,
  jointAxes: false,
  angularDisplacement: false,
  ballTrajectory: false,
  predictedTrajectory: false,
  actualReleasePoint: false,
  intendedReleasePoint: false,
  positionError: false,
  mechanicalLoading: false,
};

const SPEED_OPTIONS = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0];

const BowlingLabLogo: React.FC = () => (
  <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
    <circle cx="14" cy="14" r="12" stroke="var(--accent-lime)" strokeWidth="2" />
    <path d="M5.5 18.5C9.5 13 18.5 15 22.5 9.5" stroke="var(--accent-lime)" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2.5 2" />
    <line x1="14" y1="14" x2="21.5" y2="6.5" stroke="var(--accent-ice)" strokeWidth="2.4" strokeLinecap="round" />
    <circle cx="14" cy="14" r="2.8" fill="var(--accent-ice)" />
  </svg>
);

export const StadiumWorkbench: React.FC = () => {
  const vpRef = useRef<ViewportCanvasHandle | null>(null);

  // Core Navigation & Visual Settings
  const [workspace, setWorkspace] = useState<WorkspaceId>('simulation');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const [environment, setEnvironment] = useState<EnvironmentTheme>('day_match');
  const [graphicsPreset, setGraphicsPreset] = useState<GraphicsPresetId>('medium');
  const [crowdDensity, setCrowdDensity] = useState<CrowdDensityId>('partial');
  const [pitchCondition, setPitchCondition] = useState<PitchConditionId>('balanced');
  const [presentationMode, setPresentationMode] = useState(false);

  // Active Machine & Delivery Setup (single authoritative defaultControllerForConfig across ALL workspaces!)
  const [configKey, setConfigKey] = useState<ConfigKey>('F');
  const [controllerId, setControllerId] = useState<ControllerId>(() => defaultControllerForConfig('F'));
  const [presetId, setPresetId] = useState<DeliveryPresetId>('good_length');
  const [faultModel, setFaultModel] = useState<FaultModel>({ ...NOMINAL_FAULTS });
  const [userOverrides, setUserOverrides] = useState<Partial<SimulationParams>>({});
  const [undoStack, setUndoStack] = useState<Partial<SimulationParams>[]>([]);
  const [redoStack, setRedoStack] = useState<Partial<SimulationParams>[]>([]);
  // Bug 4 fix: starts strictly at 0; first real BOWL click displays Ball #1!
  const [executedDeliveryCount, setExecutedDeliveryCount] = useState(0);
  // Bug 3 fix: immutable recorded replay state (ZERO simulateDelivery calls during replay!)
  const [activeReplayDelivery, setActiveReplayDelivery] = useState<RecordedDelivery | null>(null);
  const [replayOverQueue, setReplayOverQueue] = useState<RecordedDelivery[]>([]);
  const [replayOverIdx, setReplayOverIdx] = useState(0);
  const [showMoreDock, setShowMoreDock] = useState(false);

  // Playback & Camera
  const [simTime, setSimTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [hasPlayed, setHasPlayed] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(0.05);
  const [viewLayout, setViewLayout] = useState<'dual' | 'mechanism' | 'pitch'>('dual');
  const [mechSplitPct, setMechSplitPct] = useState(65);
  const viewsContainerRef = useRef<HTMLDivElement | null>(null);
  const [loopReplay, setLoopReplay] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId>('full_pitch');
  const [cinematicActive, setCinematicActive] = useState(false);
  const [cinematicPhaseIdx, setCinematicPhaseIdx] = useState(0);
  const [walkthroughStepIdx, setWalkthroughStepIdx] = useState<number | null>(null);

  // Overlays & Drawers
  const [overlays, setOverlays] = useState<OverlayFlags>(DEFAULT_OVERLAYS);
  const [showDeliveryDrawer, setShowDeliveryDrawer] = useState(false);
  const [showOverModal, setShowOverModal] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [ghostEnabled, setGhostEnabled] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<string | null>(null);
  const [simpleGraphs, setSimpleGraphs] = useState(false);
  const [bottomPanelOpen, setBottomPanelOpen] = useState(true);
  const [rightWidth, setRightWidth] = useState(386);
  const [diagnostics, setDiagnostics] = useState<RenderDiagnostics | null>(null);

  // CAD Mass Database & Experiment History
  const [cadMassData, setCadMassData] = useState<CadMassPropertiesFile | null>(null);
  const [experimentHistory, setExperimentHistory] = useState<ExperimentSnapshot[]>([]);
  const [ansysMap, setAnsysMap] = useState<Record<string, AnsysImportedResults | null>>({});

  // Report Modal (explicitly bound to ONE selected ExperimentSnapshot)
  const [reportSnapshot, setReportSnapshot] = useState<ExperimentSnapshot | null>(null);
  const [reportImgUrl, setReportImgUrl] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    fetch('./models/V26_mass_properties.json')
      .then((r) => (r.ok ? r.json() : fetch('./models/V24_mass_properties.json').then((r2) => (r2.ok ? r2.json() : null))))
      .then((d) => {
        if (d) setCadMassData(d as CadMassPropertiesFile);
      })
      .catch(() => {/* optional in headless preview */});
  }, []);

  // Authoritative effective parameter resolution (Base -> Preset -> Pitch -> User Overrides -> Faults)
  const resolved = useMemo(
    () =>
      resolveEffectiveParams({
        configKey,
        presetId,
        pitchCondition,
        userOverrides,
        faultModel,
      }),
    [configKey, presetId, pitchCondition, userOverrides, faultModel]
  );

  // Real-time 3-DOF physics solve
  const { simResult, simComputeMs } = useMemo(() => {
    const t0 = performance.now();
    const res = simulateDelivery(configKey, userOverrides, {
      controllerId,
      presetId,
      pitchCondition,
      faultModel,
      dt: 0.0001,
    });
    return { simResult: res, simComputeMs: performance.now() - t0 };
  }, [configKey, userOverrides, controllerId, presetId, pitchCondition, faultModel]);

  useEffect(() => {
    vpRef.current?.setPerfStats(simComputeMs, 0);
  }, [simComputeMs]);

  // Bug 1 Fix (V22 Architectural Unification):
  // Single authoritative immutable activeDeliveryRecord consumed by ALL workspaces,
  // graphs, telemetry, Machine CAD view, ReportModal, and ANSYS exports.
  const liveDeliveryRecord = useMemo(
    () =>
      createRecordedDelivery({
        overId: null,
        ballNumber: Math.max(executedDeliveryCount, 1),
        presetId,
        configKey,
        controllerId,
        pitchCondition,
        faultModel: resolved.faultModel,
        inputParameters: userOverrides,
        effectiveParams: resolved.params,
        sampledInputs: {
          jitterMs: resolved.params.jitter,
          aimYawDeg: resolved.params.aimYawDeg,
          seedUsed: 0,
          drawIndex: 0,
        },
        seed: 0,
        dt: 0.0001,
        isReplaySource: false,
        result: simResult,
      }),
    [simResult, executedDeliveryCount, presetId, configKey, controllerId, pitchCondition, resolved, userOverrides]
  );

  const activeDeliveryRecord = activeReplayDelivery ?? liveDeliveryRecord;
  const displayResult = activeDeliveryRecord.result;
  const displayConfigKey = activeDeliveryRecord.configKey;
  const displayControllerId = activeDeliveryRecord.controllerId;
  const displayPresetId = activeDeliveryRecord.presetId;
  const displayPitchCondition = activeDeliveryRecord.pitchCondition;
  const displayFaultModel = activeDeliveryRecord.faultModel;
  const displayParams = activeDeliveryRecord.effectiveParams;
  const displayDeliveryNum = activeReplayDelivery ? activeReplayDelivery.ballNumber : executedDeliveryCount;
  const isReplay = Boolean(activeReplayDelivery);

  const maxSimTime = useMemo(() => {
    const flEnd = displayResult.flight.length ? displayResult.flight[displayResult.flight.length - 1].t : 0.85;
    const wkEnd = displayResult.wicket.frames.length
      ? displayResult.wicket.frames[displayResult.wicket.frames.length - 1].t
      : flEnd;
    return Math.max(displayResult.T, flEnd, wkEnd);
  }, [displayResult]);

  // Active immutable snapshot bound strictly to activeDeliveryRecord
  const activeSnapshot = useMemo(() => {
    return createExperimentSnapshot({
      configKey: displayConfigKey,
      controllerId: displayControllerId,
      params: displayParams,
      faultModel: displayFaultModel,
      pitchCondition: displayPitchCondition,
      seed: activeDeliveryRecord.seed,
      dt: activeDeliveryRecord.dt,
      targetX: plannedLandingX(displayPresetId), targetY: 0, targetRadiusM: 1,
      deliveryResult: displayResult,
      ansys: ansysMap[displayConfigKey] ?? null,
      label: isReplay
        ? `REPLAY · ${activeDeliveryRecord.deliveryId} · Ball #${activeDeliveryRecord.ballNumber} (${DELIVERY_PRESETS[displayPresetId]?.label ?? displayPresetId})`
        : `Live · Config ${displayConfigKey} (${DELIVERY_PRESETS[displayPresetId]?.label ?? displayPresetId})`,
    });
  }, [activeDeliveryRecord, displayConfigKey, displayControllerId, displayParams, displayFaultModel, displayPitchCondition, displayPresetId, displayResult, ansysMap, isReplay]);

  // Record initial snapshot cleanly into history on config/param changes (keep MC records intact!)
  useEffect(() => {
    setExperimentHistory((prev) => {
      if (prev.some((s) => s.inputFingerprint === activeSnapshot.inputFingerprint)) return prev;
      return [activeSnapshot, ...prev.slice(0, 39)];
    });
  }, [activeSnapshot.inputFingerprint]);

  const activeCompat = useMemo(
    () => checkControllerFaultCompatibility(displayConfigKey, displayControllerId, displayFaultModel),
    [displayConfigKey, displayControllerId, displayFaultModel]
  );

  // Bug 2 Fix (V22 Explicit 8-State Lifecycle):
  // READY | RUNNING | PAUSED | COMPLETED | REPLAYING | REPLAY_PAUSED | MODIFIED | INVALID
  const lifecycleState: DeliveryLifecycleState = useMemo(() => {
    if (!activeCompat.compatible) return 'INVALID';
    if (isReplay) return playing ? 'REPLAYING' : 'REPLAY_PAUSED';
    if (playing) return 'RUNNING';
    if (Object.keys(userOverrides).length > 0 && !hasPlayed && simTime <= 0.0005) return 'MODIFIED';
    if (hasPlayed && simTime >= maxSimTime - 0.002) return 'COMPLETED';
    if (hasPlayed && simTime > 0.0005) return 'PAUSED';
    return 'READY';
  }, [activeCompat.compatible, isReplay, playing, userOverrides, hasPlayed, simTime, maxSimTime]);

  // Push live telemetry to the 3D Stadium Scoreboard (never says IN PLAY when paused at t=0!)
  useEffect(() => {
    const released = hasPlayed && simTime >= (displayResult.out?.time ?? Infinity) && displayResult.out !== null;
    const bounced = hasPlayed && simTime >= (displayResult.bouncePoint?.t ?? Infinity) && displayResult.bouncePoint !== null;
    const finished = hasPlayed && simTime >= (displayResult.wicket.strikeTime ?? displayResult.stumpPlaneCrossing?.t ?? Infinity);
    const spinRpm = Math.round((Math.abs(displayResult.p.spin) * 60) / (2 * Math.PI));
    const sbOutcome = finished
      ? displayResult.wicket.anyHit
        ? `HIT · ${displayResult.wicket.stumpsHit.join('+')}`
        : 'MISS'
      : lifecycleState === 'REPLAYING'
        ? 'REPLAYING'
        : lifecycleState === 'REPLAY_PAUSED'
          ? 'REPLAY PAUSED'
          : lifecycleState === 'RUNNING'
            ? 'LIVE DELIVERY'
            : lifecycleState;
    vpRef.current?.updateScoreboard({
      configKey: displayResult.configKey,
      deliveryNum: displayDeliveryNum || 1,
      speedKmh: released ? `${displayResult.out!.speed.toFixed(1)}` : `${displayResult.p.goal.toFixed(0)} tgt`,
      angleDeg: released ? `${displayResult.out!.angle.toFixed(2)}°` : `${displayResult.p.angle.toFixed(1)}°`,
      spinRpm: `${spinRpm} rpm`,
      bounceM: bounced ? `${displayResult.bouncePoint!.x.toFixed(2)} m` : '—',
      outcome: sbOutcome,
      presetLabel: DELIVERY_PRESETS[displayPresetId]?.label ?? 'Delivery',
    });
  }, [displayResult, displayPresetId, displayDeliveryNum, simTime, hasPlayed, lifecycleState, workspace]);

  // Smooth RAF playback loop + 14-phase cinematic controller
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dtReal = Math.min((now - last) / 1000, 0.05);
      last = now;
      const rate = cinematicActive
        ? CINEMATIC_PHASES[Math.min(cinematicPhaseIdx, CINEMATIC_PHASES.length - 1)].playbackRate
        : playbackSpeed;

      setSimTime((prev) => {
        const next = prev + dtReal * rate;
        if (next >= maxSimTime) {
          if (loopReplay && !cinematicActive) {
            return 0;
          }
          setPlaying(false);
          setCinematicActive(false);
          return maxSimTime;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, playbackSpeed, maxSimTime, loopReplay, cinematicActive, cinematicPhaseIdx]);

  // Auto-advance 14-phase cinematic cameras synced to real physical events
  useEffect(() => {
    if (!cinematicActive || !playing) return;
    const relT = displayResult.out?.time ?? 0.1;
    const bncT = displayResult.bouncePoint?.t ?? relT + 0.35;
    const wkT = displayResult.wicket.strikeTime ?? displayResult.stumpPlaneCrossing?.t ?? bncT + 0.25;
    const p = simTime;
    let idx = 0;
    if (p < relT * 0.12) idx = 0;
    else if (p < relT * 0.25) idx = 1;
    else if (p < relT * 0.38) idx = 2;
    else if (p < relT * 0.48) idx = 3;
    else if (p < relT * 0.65) idx = 4;
    else if (p < relT * 0.78) idx = 5;
    else if (p < relT * 0.87) idx = 6;
    else if (p < relT * 0.94) idx = 7;
    else if (p < relT + 0.015) idx = 8;
    else if (p < bncT - 0.04) idx = 9;
    else if (p < bncT + 0.07) idx = 10;
    else if (p < wkT + 0.08) idx = 11;
    else if (p < maxSimTime * 0.9) idx = 12;
    else idx = 13;

    if (idx !== cinematicPhaseIdx) {
      setCinematicPhaseIdx(idx);
      const cam = CINEMATIC_PHASES[idx].camera;
      setCameraPreset(cam);
      vpRef.current?.setCameraPreset(cam, false);
    }
  }, [simTime, cinematicActive, playing, displayResult, maxSimTime, cinematicPhaseIdx]);

  const handleBowl = useCallback(() => {
    setActiveReplayDelivery(null);
    setReplayOverQueue([]);
    if (ghostEnabled && simResult.flight.length > 5) {
      vpRef.current?.addGhostTrajectory(simResult.flight, 0x54c8ff);
    }
    setWalkthroughStepIdx(null);
    setCinematicActive(false);
    setExecutedDeliveryCount((n) => n + 1);
    setHasPlayed(true);
    setSimTime(0);
    setPlaying(true);
  }, [ghostEnabled, simResult.flight]);

  const handleStartCinematic = () => {
    setWalkthroughStepIdx(null);
    setCinematicActive(true);
    setCinematicPhaseIdx(0);
    setHasPlayed(true);
    setSimTime(0);
    setCameraPreset('stadium_aerial');
    vpRef.current?.setCameraPreset('stadium_aerial', true);
    setPlaying(true);
  };

  const handleSkipIntro = () => {
    setCinematicActive(false);
    setCameraPreset('broadcast_bowling');
    vpRef.current?.setCameraPreset('broadcast_bowling', false);
    setPlaybackSpeed(0.5);
  };

  const handleSwitchConfig = (next: ConfigKey) => {
    setActiveReplayDelivery(null);
    setReplayOverQueue([]);
    setConfigKey(next);
    setControllerId(defaultControllerForConfig(next));
    setUserOverrides({});
    setUndoStack([]);
    setRedoStack([]);
    setHasPlayed(false);
    setSimTime(0);
    setPlaying(false);
  };

  const handleUpdateParam = <K extends keyof SimulationParams>(key: K, val: SimulationParams[K]) => {
    setActiveReplayDelivery(null);
    setUndoStack((s) => [...s.slice(-24), userOverrides]);
    setRedoStack([]);
    setUserOverrides((prev) => ({ ...prev, [key]: val }));
  };

  const handleResetParam = <K extends keyof SimulationParams>(key: K) => {
    setActiveReplayDelivery(null);
    setUndoStack((s) => [...s.slice(-24), userOverrides]);
    setRedoStack([]);
    setUserOverrides((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleUndo = () => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, userOverrides]);
    setUndoStack((s) => s.slice(0, -1));
    setUserOverrides(prev);
  };
  const handleRedo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((s) => [...s, userOverrides]);
    setRedoStack((r) => r.slice(0, -1));
    setUserOverrides(next);
  };

  const handleCameraPreset = (id: CameraPresetId) => {
    setCinematicActive(false);
    setCameraPreset(id);
    vpRef.current?.setCameraPreset(id, false);
  };

  const handleToggleOverlay = (key: keyof OverlayFlags) => {
    setOverlays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleOpenReport = (snap: ExperimentSnapshot) => {
    const img = vpRef.current?.captureDataUrl() ?? '';
    setReportImgUrl(img);
    setReportSnapshot(snap);
  };

  const handleRecordCompleted = (completedSnap: ExperimentSnapshot) => {
    setExperimentHistory((prev) => [completedSnap, ...prev.filter((s) => s.experimentId !== completedSnap.experimentId).slice(0, 49)]);
  };

  const handleSelectHistorical = (snap: ExperimentSnapshot) => {
    setConfigKey(snap.configKey);
    setControllerId(snap.controllerId);
    setFaultModel({ ...snap.faultModel });
    setPitchCondition(snap.pitchCondition);
    setUserOverrides({ ...snap.params });
  };

  const handleWalkthroughChange = (idx: number | null) => {
    setWalkthroughStepIdx(idx);
    if (idx !== null && WALKTHROUGH_STEPS[idx]) {
      const st = WALKTHROUGH_STEPS[idx];
      setPlaying(false);
      setHasPlayed(true);
      setCameraPreset(st.camera);
      vpRef.current?.setCameraPreset(st.camera, false);
      setSimTime(st.simTimeSelector(simResult));
    }
  };

  // Bug 3 Fix: Exact zero-recompute replay of immutable RecordedDelivery (NEVER calls simulateDelivery!)
  const handleOverReplay = (recorded: RecordedDelivery) => {
    setReplayOverQueue([]);
    setActiveReplayDelivery(recorded);
    setHasPlayed(true);
    setSimTime(0);
    setPlaying(true);
    setCameraPreset('broadcast_bowling');
    vpRef.current?.setCameraPreset('broadcast_bowling', false);
  };

  const handleFullOverReplay = (deliveries: RecordedDelivery[]) => {
    if (!deliveries.length) return;
    setReplayOverQueue(deliveries);
    setReplayOverIdx(0);
    setActiveReplayDelivery(deliveries[0]);
    setHasPlayed(true);
    setSimTime(0);
    setPlaying(true);
    setCameraPreset('broadcast_bowling');
    vpRef.current?.setCameraPreset('broadcast_bowling', false);
  };

  const handleExitReplay = () => {
    setActiveReplayDelivery(null);
    setReplayOverQueue([]);
    setPlaying(false);
    setSimTime(0);
  };

  // Auto-advance sequential full-over replay when a recorded delivery ends
  useEffect(() => {
    if (!playing && replayOverQueue.length > 0 && simTime >= maxSimTime - 0.002) {
      const nextIdx = replayOverIdx + 1;
      if (nextIdx < replayOverQueue.length) {
        const timer = window.setTimeout(() => {
          setReplayOverIdx(nextIdx);
          setActiveReplayDelivery(replayOverQueue[nextIdx]);
          setSimTime(0);
          setPlaying(true);
        }, 700);
        return () => window.clearTimeout(timer);
      } else {
        setReplayOverQueue([]);
      }
    }
  }, [playing, replayOverQueue, replayOverIdx, simTime, maxSimTime]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else document.exitFullscreen?.().catch(() => {});
  };

  const stepFrame = (dir: 1 | -1) => {
    setPlaying(false);
    setHasPlayed(true);
    setSimTime((t) => Math.max(0, Math.min(maxSimTime, t + dir * 0.005)));
  };

  const relPct = displayResult.out ? (displayResult.out.time / maxSimTime) * 100 : null;
  const bncPct = displayResult.bouncePoint ? (displayResult.bouncePoint.t / maxSimTime) * 100 : null;
  const wkPct = displayResult.wicket.strikeTime ? (displayResult.wicket.strikeTime / maxSimTime) * 100 : null;

  const [simpleMode, setSimpleMode] = useState(true);
  const simple = simpleMode && !presentationMode;
  const graphsVisible = simple ? simpleGraphs : bottomPanelOpen;
  const isSimWorkspace = workspace === 'simulation';

  return (
    <SimpleView.Provider value={simple}>
    <div className={simple ? "v20-shell simple" : "v20-shell"} data-workspace={workspace}>
      {/* Top Primary Navigation Bar — Always Docked (Zero Overlap with Layout Controls!) */}
      {!presentationMode && (
        <header className="v20-topbar no-print">
          <div className="v20-brand" title="Overgeared — BOWLINGLAB V26 · Stadium & Mechanism Studio">
            <BowlingLabLogo />
            <div>
              <div className="v20-brand-name">BOWLINGLAB <span>V26</span></div>
              <div className="v20-brand-edition">STADIUM &amp; MECHANISM STUDIO</div>
            </div>
          </div>

          <nav className="v20-nav" aria-label="Primary Workspaces">
            {(
              [
                ['simulation', 'Simulation'],
                ['machine', 'Machine'],
                ['engineering', 'Engineering'],
                ['research', 'Research'],
                ['compare', 'Compare'],
              ] as [WorkspaceId, string][]
            ).map(([id, lbl]) => (
              <button key={id} className={`v20-nav-btn ${workspace === id ? 'active' : ''}`} onClick={() => setWorkspace(id)}>
                {lbl}
              </button>
            ))}
          </nav>

          {!isSimWorkspace && <button className="mode-switch" onClick={() => setSimpleMode(!simpleMode)}>
            {simple ? 'Advanced tools' : 'Simple view'}
          </button>}
          <div className="v20-top-actions">
            <select aria-label="Machine Configuration" className="v20-select" style={{ maxWidth: 168 }} value={displayConfigKey} onChange={(e) => handleSwitchConfig(e.target.value as ConfigKey)}>
              {(['A', 'B', 'C', 'D', 'E', 'F'] as ConfigKey[]).map((k) => (
                <option key={k} value={k}>{CONFIG_META[k].shortName}</option>
              ))}
            </select>

            <select aria-label="Lighting Environment" className="v20-select" value={environment} onChange={(e) => setEnvironment(e.target.value as EnvironmentTheme)}>
              <option value="day_match">Day Match</option>
              <option value="golden_hour">Golden Hour</option>
              <option value="overcast">Overcast</option>
              <option value="night_match">Night Match</option>
              <option value="engineering_studio">Studio</option>
            </select>

            <button className="v20-btn v20-btn-sm" title="Performance & Graphics Diagnostics" onClick={() => setShowDiagnostics(true)}>
              {diagnostics ? `${Math.round(diagnostics.fps)} FPS` : 'Perf'}
            </button>
            <button className="v20-btn v20-btn-sm" title="Toggle Dark/Light Theme" onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}>
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button className="v20-btn v20-btn-sm" title="Fullscreen" onClick={toggleFullscreen}>Full</button>
          </div>
        </header>
      )}

      {/* Persistent Cross-Workspace REPLAY Banner (V22 Bug 1 Fix) */}
      {!presentationMode && activeReplayDelivery && (
        <div
          className="no-print"
          role="status"
          aria-live="polite"
          style={{
            position: isSimWorkspace ? 'absolute' : 'relative',
            bottom: isSimWorkspace ? 66 : undefined,
            left: isSimWorkspace ? '50%' : undefined,
            transform: isSimWorkspace ? 'translateX(-50%)' : undefined,
            zIndex: 35,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: '5px 14px',
            background: 'rgba(14, 116, 144, 0.94)',
            borderBottom: '1px solid #38bdf8',
            borderRadius: isSimWorkspace ? 8 : 0,
            color: '#f8fafc',
            fontSize: 12,
            fontWeight: 600,
            flexWrap: 'wrap',
            boxShadow: isSimWorkspace ? '0 8px 24px rgba(0,0,0,0.4)' : undefined,
          }}
        >
          <span className="v20-badge v20-badge-lime" style={{ letterSpacing: '0.06em' }}>REPLAY</span>
          <span className="mono">{activeReplayDelivery.deliveryId}</span>
          <span>
            Ball #{activeReplayDelivery.ballNumber} · {DELIVERY_PRESETS[activeReplayDelivery.presetId]?.label ?? activeReplayDelivery.presetId} ·{' '}
            <strong className="mono">
              {activeReplayDelivery.result.out ? `${activeReplayDelivery.result.out.speed.toFixed(2)} km/h` : 'Retained'}
            </strong>{' '}
            · Config {activeReplayDelivery.configKey}
          </span>
          <span style={{ opacity: 0.8, fontWeight: 400 }}>Locked across all views</span>
          <button
            className="v20-btn v20-btn-sm v20-btn-danger"
            style={{ padding: '2px 9px', fontSize: 11.5 }}
            onClick={handleExitReplay}
          >
            Return to Live
          </button>
        </div>
      )}

      {/* WORKSPACE 1 — SIMULATION (Default, 85–90% 3D Stadium!) */}
      {workspace === 'simulation' && (
        <main className="v20-workspace v25-workspace">
          {!presentationMode && (
            <div className="v25-layoutbar">
              <button className="mode-switch" onClick={() => setSimpleMode(!simpleMode)}
                title={simple ? 'Show inspection tools, telemetry and all V26 controls' : 'Return to simplified controls'}>
                {simple ? 'Advanced tools' : 'Simple view'}
              </button>
              {simple ? <label className="quick-preset">Delivery
                <select aria-label="Delivery preset" className="v20-select" disabled={isReplay} value={displayPresetId}
                  onChange={e => { setPlaying(false); setPresetId(e.target.value as DeliveryPresetId); setHasPlayed(false); setSimTime(0); }}>
                  {Object.values(DELIVERY_PRESETS).map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
                </select>
              </label> : <div className="workbench-title">
                <strong>Delivery workbench</strong>
                <span>One delivery clock · {mechSplitPct}% mechanism / {100 - mechSplitPct}% stadium</span>
              </div>}
              <div className="v25-layout-switch" role="group" aria-label="Operating mode shortcuts">
                <button
                  className={'v25-tab ' + (viewLayout === 'mechanism' && playbackSpeed <= 0.05 ? 'active' : '')}
                  onClick={() => { setViewLayout('mechanism'); setPlaybackSpeed(0.025); setWalkthroughStepIdx(null); }}
                >
                  Stroke inspect
                </button>
                <button
                  className={'v25-tab ' + (viewLayout === 'dual' ? 'active' : '')}
                  onClick={() => { setViewLayout('dual'); setWalkthroughStepIdx(null); }}
                >
                  Dual view
                </button>
                <button
                  className={'v25-tab ' + (viewLayout === 'pitch' ? 'active' : '')}
                  onClick={() => { setViewLayout('pitch'); setPlaybackSpeed(0.25); setWalkthroughStepIdx(null); }}
                >
                  Pitch only
                </button>
                <button
                  className={'v25-tab ' + (viewLayout === 'mechanism' && (simple || playbackSpeed > 0.05) ? 'active' : '')}
                  onClick={() => { setViewLayout('mechanism'); if (simple) setWalkthroughStepIdx(null); }}
                >
                  {simple ? 'Machine only' : 'Mechanism only'}
                </button>
                <button
                  className={'v25-tab ' + (walkthroughStepIdx !== null ? 'active' : '')}
                  onClick={() => { setViewLayout('dual'); handleWalkthroughChange(walkthroughStepIdx === null ? 0 : null); }}
                >
                  Guided demo
                </button>
              </div>
            </div>
          )}
          <div
            ref={viewsContainerRef}
            className={'v25-views ' + (presentationMode ? 'pitch' : viewLayout) + (presentationMode ? ' presentation' : '')}
            style={{ '--mech-split': `${mechSplitPct}%` } as React.CSSProperties}
          >
            {!presentationMode && viewLayout !== 'pitch' && (
              <MechanismLab simple={simple}
                result={displayResult}
                time={simTime}
                theme={theme}
                graphics={graphicsPreset}
                pitch={displayPitchCondition}
                overlays={overlays}
                playing={playing}
                isExpanded={viewLayout === 'mechanism'}
                onRequestExpand={() => setViewLayout((v) => (v === 'mechanism' ? 'dual' : 'mechanism'))}
                onSeek={(t) => { setCinematicActive(false); setPlaying(false); setHasPlayed(true); setSimTime(t); }}
                onSlowPlay={() => { if (playing) { setPlaying(false); return; } setCinematicActive(false); setPlaybackSpeed(0.025); setHasPlayed(true); setSimTime(0); setPlaying(true); }}
              />
            )}
            {!presentationMode && viewLayout === 'dual' && (
              <div
                className="v26-split-divider"
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize mechanism and stadium panes"
                aria-valuemin={35}
                aria-valuemax={80}
                aria-valuenow={mechSplitPct}
                tabIndex={0}
                title="Drag to resize panes (or use Left/Right arrow keys)"
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') setMechSplitPct((p) => Math.max(35, p - 3));
                  if (e.key === 'ArrowRight') setMechSplitPct((p) => Math.min(80, p + 3));
                }}
                onPointerDown={(e) => {
                  e.preventDefault();
                  const el = viewsContainerRef.current;
                  if (!el) return;
                  const rect = el.getBoundingClientRect();
                  const move = (ev: PointerEvent) => {
                    const pct = Math.round(((ev.clientX - rect.left) / Math.max(rect.width, 1)) * 100);
                    setMechSplitPct(Math.max(35, Math.min(80, pct)));
                  };
                  const up = () => {
                    window.removeEventListener('pointermove', move);
                    window.removeEventListener('pointerup', up);
                  };
                  window.addEventListener('pointermove', move);
                  window.addEventListener('pointerup', up);
                }}
              />
            )}
            {(presentationMode || viewLayout!=='mechanism') && <section className="v25-pitch">
            {!presentationMode && <header className="v25-pane-title"><div><strong>{simple ? 'Stadium' : 'Stadium & delivery'}</strong><small>20.12 m · full-scale flight and wicket impact</small></div>
              {simple && <select aria-label="Stadium camera" className="v20-select" value={cameraPreset} onChange={e => handleCameraPreset(e.target.value as CameraPresetId)}>
                {CAMERA_PRESET_LIST.map(c => <option key={c.id} value={c.id}>{c.label.replace(/^\d+\s*·\s*/, '').replace('Full Cricket Pitch (20.12 m)', 'Full pitch')}</option>)}
              </select>}
            </header>}
            <div className="v25-pitch-stage">
          <ViewportCanvas
            ref={vpRef}
            simResult={displayResult}
            simTime={simTime}
            theme={theme}
            environment={environment}
            graphicsPreset={graphicsPreset}
            crowdDensity={crowdDensity}
            pitchCondition={pitchCondition}
            cameraPreset={cameraPreset}
            overlays={overlays}
            exploded={false}
            sectionCut={false}
            xray={false}
            cameraLocked={false}
            hiddenGroups={new Set()}
            isolatedGroup={null}
            selectedGroup={selectedGroup}
            cinematicActive={cinematicActive}
            cinematicPhaseIdx={cinematicPhaseIdx}
            walkthroughStepIdx={walkthroughStepIdx}
            onSelectComponent={(grp) => setSelectedGroup(grp)}
            onWalkthroughStepChange={handleWalkthroughChange}
            onDiagnostics={(d) => setDiagnostics(d)}
          />

          {/* Exit Presentation Button when clean mode active */}
          {presentationMode && (
            <button
              className="v20-btn v20-btn-sm"
              style={{ position: 'absolute', top: 14, right: 14, zIndex: 50 }}
              onClick={() => setPresentationMode(false)}
            >
              Exit Presentation
            </button>
          )}

          {/* Event-Gated Broadcast Corner Card */}
          {!presentationMode && (
            <BroadcastHud simple={simple}
              deliveryNumber={displayDeliveryNum}
              deliveryId={activeReplayDelivery?.deliveryId}
              lifecycleState={lifecycleState}
              presetId={displayPresetId}
              simResult={displayResult}
              simTime={simTime}
              hasPlayed={hasPlayed}
              isReplay={isReplay}
              compact={viewLayout === 'dual'}
              onExitReplay={handleExitReplay}
            />
          )}

            </div></section>}
          </div>
          {/* Expandable Right Delivery Control Drawer */}
          {!presentationMode && showDeliveryDrawer && (
            <aside className="v20-float-drawer" aria-label="Delivery Controls">
              <div className="v20-panel-hdr">
                <span>Delivery &amp; Stadium Controls</span>
                <button className="v20-btn v20-btn-sm" onClick={() => setShowDeliveryDrawer(false)}>Close</button>
              </div>
              <div className="v20-panel-scroll">
                <div>
                  <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Delivery Preset</label>
                  <select className="v20-select" style={{ width: '100%' }} value={presetId} onChange={(e) => { setPresetId(e.target.value as DeliveryPresetId); setHasPlayed(false); setSimTime(0); }}>
                    {Object.values(DELIVERY_PRESETS).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                  </select>
                </div>

                {configKey !== 'C' && (
                  <div>
                    <label style={{ fontSize: 11.5, display: 'block', color: 'var(--text-secondary)', marginBottom: 4 }}>Release controller</label>
                    <select aria-label="Release controller" className="v20-select" style={{ width: '100%' }} value={controllerId} onChange={(e) => { setActiveReplayDelivery(null); setControllerId(e.target.value as ControllerId); }}>
                      <option value="open_loop">Open-Loop Feedforward (A/B)</option>
                      <option value="v16_delayed">V16 Open-Timing Release (D)</option>
                      <option value="local_pd">Local Encoder PD (E)</option>
                      <option value="local_predictive">Local Scalar Predictive (F)</option>
                      <option value="local_adaptive">Causal Latency Observer</option>
                      <option value="phase_locked">Sampled Shoulder-Phase Trigger (Exp.)</option>
                      <option value="slow_calibration">Slow 100-Ball Calibration</option>
                    </select>
                  </div>
                )}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <div>
                    <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Pitch Condition</label>
                    <select className="v20-select" style={{ width: '100%' }} value={pitchCondition} onChange={(e) => setPitchCondition(e.target.value as PitchConditionId)}>
                      {Object.values(PITCH_CONDITIONS).map((pc) => <option key={pc.id} value={pc.id}>{pc.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'block', marginBottom: 4 }}>Crowd Density</label>
                    <select className="v20-select" style={{ width: '100%' }} value={crowdDensity} onChange={(e) => setCrowdDensity(e.target.value as CrowdDensityId)}>
                      <option value="empty">Empty</option>
                      <option value="practice">Practice</option>
                      <option value="partial">Partial</option>
                      <option value="full">Full Stadium</option>
                    </select>
                  </div>
                </div>

                {(
                  [
                    ['goal', 'Target Speed', 'km/h', 70, 150, 1],
                    ['angle', 'Release Elevation', 'deg', -10, 2, 0.2],
                    ['aimYawDeg', 'Lateral Aim', 'deg', -2.5, 2.5, 0.1],
                    ['spin', 'Backspin / Topspin', 'rad/s', -600, 300, 10],
                    ['sidespin', 'Sidespin', 'rad/s', -400, 400, 10],
                    ['seamAngleDeg', 'Seam Angle', 'deg', -25, 25, 1],
                    ['windX', 'Tail / Head Wind', 'm/s', -8, 8, 0.5],
                    ['windY', 'Crosswind', 'm/s', -8, 8, 0.5],
                  ] as [keyof SimulationParams, string, string, number, number, number][]
                ).map(([k, lbl, unit, min, max, step]) => {
                  const val = resolved.params[k] as number;
                  return (
                    <div className="v20-param-row" key={String(k)}>
                      <div className="v20-param-top">
                        <span>{lbl}</span>
                        <input
                          type="number"
                          className="v20-input mono"
                          style={{ width: 82, padding: '2px 6px', fontSize: 12 }}
                          step={step} min={min} max={max}
                          value={Number(val.toFixed(2))}
                          disabled={configKey === 'C'}
                          onChange={(e) => handleUpdateParam(k, Number(e.target.value) as SimulationParams[typeof k])}
                        />
                      </div>
                      <input type="range" className="v20-range" min={min} max={max} step={step} value={val} disabled={configKey === 'C'} onChange={(e) => handleUpdateParam(k, Number(e.target.value) as SimulationParams[typeof k])} />
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>Range {min} to {max} {unit}</div>
                    </div>
                  );
                })}

                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 12.5 }}>
                    <input type="checkbox" checked={ghostEnabled} onChange={(e) => { setGhostEnabled(e.target.checked); if (!e.target.checked) vpRef.current?.clearGhostTrajectories(); }} />
                    Overlay Previous Delivery Ghost Path
                  </label>
                  <button className="v20-btn v20-btn-ice" onClick={() => setShowOverModal(true)}>Bowl 6-Ball Over…</button>
                  <button className="v20-btn" onClick={() => handleOpenReport(activeSnapshot)}>Generate Delivery Report</button>
                  <button className="v20-btn" onClick={() => { setShowDeliveryDrawer(false); setPresentationMode(true); }}>Clean Presentation Mode</button>
                </div>
              </div>
            </aside>
          )}

          {/* Floating Bottom Playback Dock */}
          {!presentationMode && (
            <div className="v20-sim-dock no-print">
              <button className="v20-btn v20-btn-bowl" onClick={handleBowl}>{simple ? 'Bowl' : 'BOWL'}</button>
              <button className="v20-btn v20-btn-sm" onClick={() => { setHasPlayed(true); if (!playing && simTime >= maxSimTime - .001) setSimTime(0); setPlaying((p) => !p); }}>
                {playing ? 'Pause' : 'Play'}
              </button>
              <button className="v20-btn v20-btn-sm" onClick={() => stepFrame(-1)} title="Step back 5 ms">◀</button>
              <button className="v20-btn v20-btn-sm" onClick={() => stepFrame(1)} title="Step forward 5 ms">▶</button>

              <div className="v20-timeline-wrap">
                <div className="v20-timeline-pins">
                  {relPct !== null && displayResult.out && <span className="v20-pin" style={{ left: `${relPct}%`, background: 'var(--accent-lime)', color: '#080c10' }} onClick={() => { setPlaying(false); setHasPlayed(true); setSimTime(displayResult.out!.time); }}>REL</span>}
                  {bncPct !== null && displayResult.bouncePoint && <span className="v20-pin" style={{ left: `${bncPct}%`, background: 'var(--status-warn)', color: '#080c10' }} onClick={() => { setPlaying(false); setHasPlayed(true); setSimTime(displayResult.bouncePoint!.t); }}>BNC</span>}
                  {wkPct !== null && displayResult.wicket.strikeTime && <span className="v20-pin" style={{ left: `${wkPct}%`, background: 'var(--status-ok)', color: '#080c10' }} onClick={() => { setPlaying(false); setHasPlayed(true); setSimTime(displayResult.wicket.strikeTime!); }}>WK</span>}
                </div>
                <input
                  aria-label="Simulation Timeline"
                  type="range"
                  className="v20-range"
                  min={0} max={maxSimTime} step={0.001}
                  value={Math.min(simTime, maxSimTime)}
                  onChange={(e) => { setPlaying(false); setHasPlayed(true); setSimTime(Number(e.target.value)); }}
                />
              </div>

              <span className="mono v26-dock-time" title="Current simulation time / total delivery duration">
                {(simTime * 1000).toFixed(0)} / {(maxSimTime * 1000).toFixed(0)} ms
              </span>

              <select aria-label="Playback Speed" title="Playback speed multiplier" className="v20-select mono" style={{ padding: '4px 7px', fontSize: 12, flexShrink: 0 }} value={playbackSpeed} onChange={(e) => setPlaybackSpeed(Number(e.target.value))}>
                {SPEED_OPTIONS.map((s) => <option key={s} value={s}>{s}×</option>)}
              </select>

              <button className={`dock-loop v20-btn v20-btn-sm ${loopReplay ? 'v20-btn-ice' : ''}`} onClick={() => setLoopReplay((l) => !l)}>Loop</button>

              <select aria-label="Camera View" title="Stadium camera preset" className="v20-select v26-dock-camera" value={cameraPreset} onChange={(e) => handleCameraPreset(e.target.value as CameraPresetId)}>
                {CAMERA_PRESET_LIST.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>

              <div style={{ position: 'relative' }}>
                <button className={`v20-btn v20-btn-sm ${showMoreDock ? 'v20-btn-ice' : ''}`} onClick={() => setShowMoreDock((m) => !m)}>
                  More ▾
                </button>
                {showMoreDock && (
                  <div
                    style={{
                      position: 'absolute',
                      right: 0,
                      bottom: 42,
                      background: 'var(--bg-charcoal)',
                      border: '1px solid var(--border)',
                      borderRadius: 8,
                      padding: 8,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                      minWidth: 168,
                      boxShadow: 'var(--shadow-float)',
                      zIndex: 45,
                    }}
                  >
                    <button className={`v20-btn v20-btn-sm ${loopReplay ? 'v20-btn-ice' : ''}`} onClick={() => { setLoopReplay((l) => !l); setShowMoreDock(false); }}>
                      {loopReplay ? 'Loop: ON' : 'Loop: OFF'}
                    </button>
                    {cinematicActive ? (
                      <button className="v20-btn v20-btn-sm v20-btn-danger" onClick={() => { handleSkipIntro(); setShowMoreDock(false); }}>Skip Intro</button>
                    ) : (
                      <button className="v20-btn v20-btn-sm v20-btn-ice" onClick={() => { handleStartCinematic(); setShowMoreDock(false); }}>Cinematic Intro</button>
                    )}
                    <button className="v20-btn v20-btn-sm" onClick={() => { handleWalkthroughChange(walkthroughStepIdx === null ? 0 : null); setShowMoreDock(false); }}>
                      20-Step Tour
                    </button>
                    <button className="v20-btn v20-btn-sm" onClick={() => { setShowOverModal(true); setShowMoreDock(false); }}>
                      Bowl 6-Ball Over…
                    </button>
                  </div>
                )}
              </div>
              <button className={`v20-btn v20-btn-sm ${showDeliveryDrawer ? 'v20-btn-ice' : ''}`} onClick={() => setShowDeliveryDrawer((s) => !s)}>{simple ? 'Settings' : 'Controls'}</button>
            </div>
          )}
        </main>
      )}

      {/* WORKSPACE 2 — MACHINE (Engineering Studio CAD Inspection) */}
      {workspace === 'machine' && (
        <MachineWorkspace
          simResult={displayResult}
          simTime={simTime}
          configKey={displayConfigKey}
          theme={theme}
          graphicsPreset={graphicsPreset}
          crowdDensity={crowdDensity}
          pitchCondition={displayPitchCondition}
          overlays={overlays}
          cadMassData={cadMassData}
          activeDeliveryRecord={activeDeliveryRecord}
          isReplay={isReplay}
          onToggleOverlay={handleToggleOverlay}
          onSimTimeChange={(t) => { setPlaying(false); setHasPlayed(true); setSimTime(t); }}
          onDiagnostics={setDiagnostics}
        />
      )}

      {/* WORKSPACE 3 — ENGINEERING (Resizable Workbench + Stroke-Window Telemetry) */}
      {workspace === 'engineering' && (
        <div className="engineering-view" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div style={{ flex: 1, minHeight: 0, display: 'flex', overflow: 'hidden' }}>
            <main style={{ flex: 1, minWidth: 0, position: 'relative', background: 'var(--bg-midnight)' }}>
              <ViewportCanvas
                ref={vpRef}
                simResult={displayResult}
                simTime={simTime}
                theme={theme}
                environment={environment}
                graphicsPreset={graphicsPreset}
                crowdDensity={crowdDensity}
                pitchCondition={displayPitchCondition}
                cameraPreset={cameraPreset}
                overlays={overlays}
                exploded={false}
                sectionCut={false}
                xray={false}
                cameraLocked={false}
                hiddenGroups={new Set()}
                isolatedGroup={null}
                selectedGroup={selectedGroup}
                onSelectComponent={(grp) => setSelectedGroup(grp)}
                onDiagnostics={setDiagnostics}
              />
              <div className="engineering-tools" style={{ position: 'absolute', bottom: 12, left: 12, display: 'flex', gap: 6, flexWrap: 'wrap', zIndex: 18 }}>
                <button className="v20-btn v20-btn-bowl v20-btn-sm" onClick={handleBowl}>{simple ? "Bowl" : "BOWL"}</button>
                <button className={`v20-btn v20-btn-sm ${overlays.velocityVectors ? 'v20-btn-ice' : ''}`} onClick={() => handleToggleOverlay('velocityVectors')}>{simple ? 'Velocity' : 'Vel Vec'}</button>
                <button className={`v20-btn v20-btn-sm ${overlays.jointReactionForces ? 'v20-btn-ice' : ''}`} onClick={() => handleToggleOverlay('jointReactionForces')}>Reactions</button>
                <button className={`v20-btn v20-btn-sm ${overlays.jointAxes ? 'v20-btn-ice' : ''}`} onClick={() => handleToggleOverlay('jointAxes')}>Axes</button>
                <button className="v20-btn v20-btn-sm" onClick={() => simple ? setSimpleGraphs(v => !v) : setBottomPanelOpen(o => !o)}>
                  {graphsVisible ? 'Hide Graphs' : 'Show Graphs'}
                </button>
                <button className="v20-btn v20-btn-sm v20-btn-ice" style={{ background: 'rgba(10,15,20,0.9)' }} onClick={() => handleOpenReport(activeSnapshot)}>Report</button>
              </div>
            </main>

            <div
              className="v20-resizer"
              onMouseDown={(e) => {
                const startX = e.clientX;
                const startW = rightWidth;
                const move = (ev: MouseEvent) => setRightWidth(Math.max(300, Math.min(540, startW + (startX - ev.clientX))));
                const up = () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up); };
                window.addEventListener('mousemove', move);
                window.addEventListener('mouseup', up);
              }}
            />

            <aside className="v20-sidebar-right" style={{ width: rightWidth }}>
              <EngineeringInspector
                simResult={displayResult}
                simTime={simTime}
                configKey={displayConfigKey}
                controllerId={displayControllerId}
                pitchCondition={displayPitchCondition}
                loadHistoryFingerprint={activeSnapshot.loadHistoryFingerprint}
                params={displayParams}
                faultModel={displayFaultModel}
                selectedGroup={selectedGroup}
                cadMassData={cadMassData}
                ansysResult={ansysMap[displayConfigKey] ?? null}
                activeDeliveryRecord={activeDeliveryRecord}
                isReplay={isReplay}
                canUndo={undoStack.length > 0}
                canRedo={redoStack.length > 0}
                onUpdateParam={handleUpdateParam}
                onResetParam={handleResetParam}
                onResetAllParams={() => { setActiveReplayDelivery(null); setUserOverrides({}); setFaultModel({ ...NOMINAL_FAULTS }); }}
                onControllerChange={(c) => { setActiveReplayDelivery(null); setControllerId(c); }}
                onPitchConditionChange={(pc) => { setActiveReplayDelivery(null); setPitchCondition(pc); }}
                onFaultChange={(fm) => { setActiveReplayDelivery(null); setFaultModel(fm); }}
                onUndo={handleUndo}
                onRedo={handleRedo}
                onImportAnsys={(r) => setAnsysMap((prev) => ({ ...prev, [displayConfigKey]: r }))}
                onClearAnsys={() => setAnsysMap((prev) => ({ ...prev, [displayConfigKey]: null }))}
              />
            </aside>
          </div>

          {graphsVisible && (
            <div style={{ height: 270, minHeight: 210, borderTop: '1px solid var(--border)', background: 'var(--bg-charcoal)', flexShrink: 0 }}>
              <TelemetryPanel
                simResult={displayResult}
                simTime={simTime}
                theme={theme}
                monteCarlo={activeSnapshot.monteCarlo}
                heightPx={220}
              />
            </div>
          )}
        </div>
      )}

      {/* WORKSPACE 4 — RESEARCH (Full-Screen Experimentation Studio) */}
      {/* Keep the research worker and draft mounted across workspace changes. */}
      <div hidden={workspace !== 'research'} style={{display: workspace === 'research' ? 'flex' : 'none', flex: 1, minHeight: 0, overflow: 'hidden'}}>
        <ResearchWorkbench
          theme={theme}
          activeSnapshot={activeSnapshot}
          userOverrides={userOverrides}
          presetId={presetId}
          experimentHistory={experimentHistory}
          onRecordCompletedExperiment={handleRecordCompleted}
          onSelectHistoricalSnapshot={handleSelectHistorical}
          onOpenReportForSnapshot={handleOpenReport}
          visible={workspace === 'research'}
        />
      </div>

      {/* WORKSPACE 5 — COMPARE (Side-by-Side Synchronised Stadium Comparison) */}
      {workspace === 'compare' && (
        <CompareWorkspace
          theme={theme}
          environment={environment}
          graphicsPreset={graphicsPreset}
          crowdDensity={crowdDensity}
          pitchCondition={pitchCondition}
          overlays={overlays}
          simTime={simTime}
          onClose={() => setWorkspace('simulation')}
        />
      )}

      {/* Modals */}
      {showOverModal && (
        <OverRunnerDrawer
          configKey={configKey}
          controllerId={controllerId}
          pitchCondition={pitchCondition}
          faultModel={resolved.faultModel}
          baseOverrides={userOverrides}
          onReplayDelivery={handleOverReplay}
          onReplayFullOver={handleFullOverReplay}
          onClose={() => setShowOverModal(false)}
        />
      )}

      {showDiagnostics && (
        <PerformanceDiagnosticsModal
          diagnostics={diagnostics}
          graphicsPreset={graphicsPreset}
          onChangePreset={setGraphicsPreset}
          onClose={() => setShowDiagnostics(false)}
        />
      )}

      {reportSnapshot && (
        <ReportModal
          snapshot={reportSnapshot}
          viewportImageUrl={reportImgUrl}
          activeDeliveryRecord={
            reportSnapshot.inputFingerprint === activeSnapshot.inputFingerprint ? activeDeliveryRecord : undefined
          }
          onClose={() => setReportSnapshot(null)}
        />
      )}
    </div>
    </SimpleView.Provider>
  );
};
