import { SimpleView, ToolDetails } from '../components/SimpleView';
import v26Ablation from '../../reports/v26_robustness_ablation.json';
import pairedStudy from '../../reports/v24_paired.json';
import largeStudy from '../../reports/v24_robustness.json';
import combinedStudy from '../../reports/v24_combined_1000.json';
import thermalEnvelope from '../../reports/v24_thermal_envelope.json';
const historicalV24Rows = [...pairedStudy.rows.filter(row=>!row.name.startsWith('Combined adverse')), ...largeStudy.rows.filter(row=>row.n===10000 && !row.name.startsWith('Combined adverse')), ...combinedStudy.rows];
const v26FaultRows = v26Ablation.rows.filter((r) => !r.isTradeStudy);
const v26TradeRows = v26Ablation.rows.filter((r) => r.isTradeStudy);
const V26_CTRL_LABEL: Record<string, string> = {
  local_pd: 'Local PD (E)',
  local_predictive: 'Scalar Predictive (F)',
  local_adaptive: 'Adaptive Observer',
  phase_locked: 'Phase Locked (Exp.)',
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ConfigKey,
  ControllerId,
  DeliveryPresetId,
  ExperimentSnapshot,
  FaultModel,
  MonteCarloSummary,
  PitchConditionId,
  SimulationParams,
  ThemeMode,
  UncertaintyConfig,
} from '../types/domain';
import { DEFAULT_UNCERTAINTY, NOMINAL_FAULTS, ZERO_UNCERTAINTY } from '../types/domain';
import { CONFIG_META, plannedLandingX } from '../physics/configs';
import { PITCH_CONDITIONS, resolveEffectiveParams } from '../physics/effectiveParams';
import {
  checkControllerFaultCompatibility,
  defaultControllerForConfig,
} from '../controllers/controllerModels';
import { simulateDelivery } from '../physics/simulator';
import { PARAMETER_DATABASE } from '../validation/parameterDatabase';
import { getPlotly } from '../utilities/plotlyClient';
import { createExperimentSnapshot } from '../validation/snapshotManager';

type ResearchTab = 'montecarlo' | 'sensitivity' | 'history' | 'provenance' | 'validation';

interface ResearchWorkbenchProps {
  visible: boolean;
  theme: ThemeMode;
  activeSnapshot: ExperimentSnapshot;
  userOverrides: Partial<SimulationParams>;
  presetId: DeliveryPresetId;
  experimentHistory: ExperimentSnapshot[];
  onRecordCompletedExperiment: (snap: ExperimentSnapshot) => void;
  onSelectHistoricalSnapshot: (snap: ExperimentSnapshot) => void;
  onOpenReportForSnapshot: (snap: ExperimentSnapshot) => void;
}

const BATCH_SIZES = [6, 60, 100, 1000, 10000, 100000];

export const ResearchWorkbench: React.FC<ResearchWorkbenchProps> = ({
  theme,
  visible,
  activeSnapshot,
  userOverrides: activeUserOverrides,
  presetId: activePresetId,
  experimentHistory,
  onRecordCompletedExperiment,
  onSelectHistoricalSnapshot,
  onOpenReportForSnapshot,
}) => {
  const simple = React.useContext(SimpleView);
  const [subTab, setSubTab] = useState<ResearchTab>('montecarlo');

  // Experiment draft parameters — initialised from the active snapshot and editable without mutating history
  const [mcConfig, setMcConfig] = useState<ConfigKey>(activeSnapshot.configKey);
  const [controllerMode, setControllerMode] = useState<'active' | ControllerId>('active');
  const [pitchCondition, setPitchCondition] = useState<PitchConditionId>(activeSnapshot.pitchCondition);
  const [faults, setFaults] = useState<FaultModel>({ ...activeSnapshot.faultModel });
  const [uncertainty, setUncertainty] = useState<UncertaintyConfig>({ ...DEFAULT_UNCERTAINTY });
  const [zeroUncertainty, setZeroUncertainty] = useState<boolean>(false);
  const [batchSize, setBatchSize] = useState<number>(60);
  const [seed, setSeed] = useState<number>(771);
  const [targetX, setTargetX] = useState<number>(plannedLandingX(activePresetId));
  const [targetY, setTargetY] = useState<number>(0.0);

  useEffect(() => { setTargetX(plannedLandingX(activePresetId)); setTargetY(0); }, [activePresetId]);

  // Worker lifecycle
  const workerRef = useRef<Worker | null>(null);
  const activeRunIdRef = useRef<number>(0);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; etaMs: number }>({ done: 0, total: 0, etaMs: 0 });
  const [selectedExp, setSelectedExp] = useState<ExperimentSnapshot | null>(
    activeSnapshot.monteCarlo ? activeSnapshot : null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draftDirty, setDraftDirty] = useState<boolean>(false);

  // Sensitivity Sweep
  const [sweepParam, setSweepParam] = useState<'jitter' | 'ma' | 'grip' | 'eta'>('jitter');
  const [sweepResults, setSweepResults] = useState<{ x: number; speed: number; angle: number; pass: boolean }[]>([]);

  // Provenance filter
  const [provFilter, setProvFilter] = useState<string>('ALL');
  const [provSearch, setProvSearch] = useState<string>('');
  const provCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const e of PARAMETER_DATABASE) out[e.category] = (out[e.category] ?? 0) + 1;
    return out;
  }, []);

  const heatmapRef = useRef<HTMLDivElement | null>(null);
  const angleDistRef = useRef<HTMLDivElement | null>(null);
  const sweepPlotRef = useRef<HTMLDivElement | null>(null);

  // Sync draft when user picks a different config/override in the main shell
  useEffect(() => {
    setMcConfig(activeSnapshot.configKey);
    setPitchCondition(activeSnapshot.pitchCondition);
    setFaults({ ...activeSnapshot.faultModel });
    if (activeSnapshot.monteCarlo) setSelectedExp(activeSnapshot);
    else setDraftDirty(true);
  }, [activeSnapshot.experimentId]);

  useEffect(() => {
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, []);

  const effectiveController: ControllerId =
    controllerMode === 'active'
      ? mcConfig === activeSnapshot.configKey
        ? activeSnapshot.controllerId
        : defaultControllerForConfig(mcConfig)
      : controllerMode;

  const rawOverrides: Partial<SimulationParams> = useMemo(() => {
    if (mcConfig === activeSnapshot.configKey) return activeUserOverrides;
    return {};
  }, [mcConfig, activeSnapshot.configKey, activeUserOverrides]);

  const effectivePresetId: DeliveryPresetId | undefined =
    mcConfig === 'C' ? undefined : activePresetId;

  const effectivePreview = useMemo(
    () =>
      resolveEffectiveParams({
        configKey: mcConfig,
        presetId: effectivePresetId,
        pitchCondition,
        userOverrides: rawOverrides,
        faultModel: faults,
      }),
    [mcConfig, effectivePresetId, pitchCondition, rawOverrides, faults]
  );

  const compat = checkControllerFaultCompatibility(mcConfig, effectiveController, faults);
  const markDirty = () => setDraftDirty(true);

  const handleCancel = () => {
    if (workerRef.current) {
      try { workerRef.current.postMessage({ type: 'cancel', runId: activeRunIdRef.current }); } catch { /* ignore */ }
      workerRef.current.terminate();
      workerRef.current = null;
    }
    activeRunIdRef.current = 0;
    setRunning(false);
  };

  const commitCompletedExperiment = (
    summary: MonteCarloSummary,
    runRawOverrides: Partial<SimulationParams>,
    runPreset: DeliveryPresetId | undefined,
    snapFaults: FaultModel,
    snapConfig: ConfigKey,
    snapCtrl: ControllerId,
    snapPitch: PitchConditionId,
    snapUnc: UncertaintyConfig,
    snapZeroUnc: boolean,
    snapSeed: number,
    snapCount: number,
    snapTx: number,
    snapTy: number
  ) => {
    // Solve deterministic reference from raw overrides (never double-applying fault multipliers!)
    const detResult = simulateDelivery(snapConfig, runRawOverrides, {
      controllerId: snapCtrl,
      faultModel: snapFaults,
      presetId: runPreset,
      pitchCondition: snapPitch,
      targetX: snapTx, targetY: snapTy, targetRadiusM: 1,
      dt: activeSnapshot.dt,
    });
    const completedSnap = createExperimentSnapshot({
      configKey: snapConfig,
      controllerId: snapCtrl,
      params: detResult.p,
      faultModel: snapFaults,
      pitchCondition: snapPitch,
      uncertainty: snapUnc,
      zeroUncertainty: snapZeroUnc,
      seed: snapSeed,
      sampleCount: snapCount,
      targetX: snapTx,
      targetY: snapTy,
      targetRadiusM: 1.0,
      dt: activeSnapshot.dt,
      deliveryResult: detResult,
      monteCarlo: summary,
      parentExperimentId: activeSnapshot.experimentId,
      label: `Config ${snapConfig} · ${snapCtrl}${snapFaults.sharedTimingDelay ? ' · Shared Delay' : ''}${snapFaults.unpredictableSeparationShift ? ' · Sep Shift' : ''}${snapFaults.gripWear ? ' · Grip Wear' : ''}${snapFaults.motorThermalDerate ? ' · Thermal' : ''}`,
    });
    setSelectedExp(completedSnap);
    setDraftDirty(false);
    onRecordCompletedExperiment(completedSnap);
  };

  const handleRunMonteCarlo = () => {
    setErrorMsg(null);
    if (!compat.compatible) {
      setErrorMsg(compat.reason || 'Incompatible controller and fault combination.');
      return;
    }
    if (mcConfig === 'C') {
      setErrorMsg('Monte Carlo is disabled for Config C (published literature reference).');
      return;
    }
    handleCancel();

    const runId = Date.now();
    activeRunIdRef.current = runId;

    // Capture exact immutable run inputs at launch time
    const runConfig = mcConfig;
    const runCtrl = effectiveController;
    const runPitch = pitchCondition;
    const runFaults: FaultModel = { ...faults };
    const runUnc: UncertaintyConfig = zeroUncertainty ? { ...ZERO_UNCERTAINTY } : { ...uncertainty };
    const runZero = zeroUncertainty;
    const runSeed = seed;
    const runCount = batchSize;
    const runTx = targetX;
    const runTy = targetY;
    const runOverrides: Partial<SimulationParams> = { ...rawOverrides };
    const runPreset: DeliveryPresetId | undefined = effectivePresetId;
    const runEffectiveParams = { ...effectivePreview.params };

    // Build canonical immutable snapshot fingerprint WITHOUT overwriting later
    const previewSnap = createExperimentSnapshot({
      configKey: runConfig,
      controllerId: runCtrl,
      params: runEffectiveParams,
      faultModel: runFaults,
      pitchCondition: runPitch,
      uncertainty: runUnc,
      zeroUncertainty: runZero,
      seed: runSeed,
      sampleCount: runCount,
      targetX: runTx,
      targetY: runTy,
      targetRadiusM: 1.0,
      dt: activeSnapshot.dt,
      deliveryResult: activeSnapshot.deliveryResult,
    });

    setRunning(true);
    setProgress({ done: 0, total: runCount, etaMs: 0 });

    const req = {
      runId,
      experimentId: previewSnap.experimentId,
      inputFingerprint: previewSnap.inputFingerprint,
      configKey: runConfig,
      controllerId: runCtrl,
      faultModel: runFaults,
      presetId: runPreset,
      pitchCondition: runPitch,
      overrides: runOverrides,
      uncertainty: runUnc,
      zeroUncertainty: runZero,
      seed: runSeed,
      count: runCount,
      targetX: runTx,
      targetY: runTy,
      targetRadiusM: 1.0,
    };

    try {
      const worker = new Worker(new URL('../workers/monteCarlo.worker.ts', import.meta.url), {
        type: 'module',
      });
      workerRef.current = worker;

      worker.onmessage = (ev: MessageEvent) => {
        const msg = ev.data;
        if (!msg || msg.runId !== activeRunIdRef.current || msg.experimentId !== req.experimentId || msg.inputFingerprint !== req.inputFingerprint) return;

        if (msg.error) {
          setErrorMsg(msg.error);
          setRunning(false);
          worker.terminate();
          workerRef.current = null;
          return;
        }
        if (msg.summary) {
          const summary: MonteCarloSummary = msg.summary;
          setProgress({ done: summary.completed, total: summary.total, etaMs: summary.etaMs });
          if (msg.done) {
            setRunning(false);
            worker.terminate();
            workerRef.current = null;
            commitCompletedExperiment(
              summary, runOverrides, runPreset, runFaults, runConfig, runCtrl,
              runPitch, runUnc, runZero, runSeed, runCount, runTx, runTy
            );
          }
        }
      };

      worker.onerror = () => {
        worker.terminate();
        workerRef.current = null;
        setRunning(false);
        setErrorMsg('Worker failed. No partial result was committed. Retry the requested batch.');
      };

      worker.postMessage(req);
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'Unable to launch Monte Carlo worker.');
      setRunning(false);
    }
  };

  const runSweep = () => {
    const cfg = mcConfig === 'C' ? 'F' : mcConfig;
    const ranges: Record<typeof sweepParam, number[]> = {
      jitter: [-3, -2.5, -2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2, 2.5, 3],
      ma: [0.35, 0.45, 0.55, 0.75, 1.0, 1.5, 2.0, 2.79],
      grip: [0.35, 0.42, 0.5, 0.58, 0.65, 0.75, 0.85],
      eta: [0.80, 0.84, 0.88, 0.90, 0.92, 0.95, 0.98],
    };
    const pts = ranges[sweepParam].map((val) => {
      const r = simulateDelivery(
        cfg,
        { ...rawOverrides, [sweepParam]: val },
        { controllerId: effectiveController, faultModel: faults, presetId: effectivePresetId, pitchCondition }
      );
      return { x: val, speed: r.out ? r.out.speed : 0, angle: r.out ? r.out.angle : 0, pass: r.acceptance.combinedSuccess };
    });
    setSweepResults(pts);
  };

  useEffect(() => {
    if (subTab === 'sensitivity' && sweepResults.length === 0) runSweep();
  }, [subTab]);

  const displayedMc = selectedExp?.monteCarlo ?? null;

  useEffect(() => {
    const Plotly = getPlotly();
    if (!visible || !Plotly || !displayedMc || subTab !== 'montecarlo') return;
    const isDark = theme === 'dark';
    const textCol = isDark ? '#f5f7fa' : '#0f172a';
    const gridCol = isDark ? '#1e2833' : '#e2e8f0';
    const bgCol = isDark ? '#10161c' : '#ffffff';

    if (heatmapRef.current) {
      const passPts = displayedMc.points.filter((p) => p.pass && p.bounced === true);
      const failPts = displayedMc.points.filter((p) => !p.pass && p.bounced === true);
      Plotly.react(
        heatmapRef.current,
        [
          { x: passPts.map((p) => p.x), y: passPts.map((p) => p.y), name: `Pass (${passPts.length})`, type: 'scatter', mode: 'markers', marker: { color: '#c5f82a', size: 6, opacity: 0.75 } },
          { x: failPts.map((p) => p.x), y: failPts.map((p) => p.y), name: `Fail (${failPts.length})`, type: 'scatter', mode: 'markers', marker: { color: '#ff5263', size: 6, opacity: 0.75 } },
          { x: [displayedMc.targetX], y: [displayedMc.targetY], name: 'Target', type: 'scatter', mode: 'markers', marker: { color: '#ffb547', size: 12, symbol: 'x' } },
        ],
        {
          title: { text: '2D Pitch Landing Dispersion (Derived from 3D Flight)', font: { size: 13, color: textCol } },
          paper_bgcolor: bgCol,
          plot_bgcolor: bgCol,
          font: { color: textCol, size: 11.5 },
          margin: { l: 55, r: 20, t: 48, b: 44 },
          legend: { orientation: 'h', y: 1.15 },
          xaxis: { title: 'Down-Pitch X (m)', gridcolor: gridCol, range: [6, 20.5] },
          yaxis: { title: 'Lateral Y (m)', gridcolor: gridCol, range: [-1.2, 1.2] },
        },
        { responsive: true, displaylogo: false }
      );
    }

    if (angleDistRef.current) {
      Plotly.react(
        angleDistRef.current,
        [
          {
            x: displayedMc.angleHistBins.map((b) => (b.x0 + b.x1) * 0.5),
            y: displayedMc.angleHistBins.map((b) => b.count),
            name: 'Release Angle',
            type: 'bar',
            marker: { color: '#54c8ff' },
          },
        ],
        {
          title: { text: 'Release Elevation Distribution (±1° Acceptance)', font: { size: 13, color: textCol } },
          paper_bgcolor: bgCol,
          plot_bgcolor: bgCol,
          font: { color: textCol, size: 11.5 },
          margin: { l: 52, r: 20, t: 48, b: 44 },
          xaxis: { title: 'Elevation (deg)', gridcolor: gridCol },
          yaxis: { title: 'Deliveries', gridcolor: gridCol },
          shapes: [
            { type: 'line', x0: selectedExp!.params.angle - 1, x1: selectedExp!.params.angle - 1, yref: 'paper', y0: 0, y1: 1, line: { color: '#ffb547', dash: 'dash' } },
            { type: 'line', x0: selectedExp!.params.angle + 1, x1: selectedExp!.params.angle + 1, yref: 'paper', y0: 0, y1: 1, line: { color: '#ffb547', dash: 'dash' } },
          ],
        },
        { responsive: true, displaylogo: false }
      );
    }
  }, [displayedMc, theme, subTab, visible]);

  useEffect(() => {
    const Plotly = getPlotly();
    if (!visible || !Plotly || subTab !== 'sensitivity' || !sweepPlotRef.current || !sweepResults.length) return;
    const isDark = theme === 'dark';
    const textCol = isDark ? '#f5f7fa' : '#0f172a';
    const gridCol = isDark ? '#1e2833' : '#e2e8f0';
    const bgCol = isDark ? '#10161c' : '#ffffff';

    Plotly.react(
      sweepPlotRef.current,
      [
        { x: sweepResults.map((p) => p.x), y: sweepResults.map((p) => p.angle), name: 'Elevation (deg)', type: 'scatter', mode: 'lines+markers', line: { color: '#54c8ff', width: 2.4 } },
        { x: sweepResults.map((p) => p.x), y: sweepResults.map((p) => p.speed), name: 'Speed (km/h)', type: 'scatter', mode: 'lines+markers', yaxis: 'y2', line: { color: '#c5f82a', width: 2.2 } },
      ],
      {
        title: { text: `Deterministic Parameter Sweep — ${sweepParam}`, font: { size: 13.5, color: textCol } },
        paper_bgcolor: bgCol,
        plot_bgcolor: bgCol,
        font: { color: textCol, size: 12 },
        margin: { l: 58, r: 58, t: 50, b: 48 },
        legend: { orientation: 'h', y: 1.13 },
        xaxis: { title: sweepParam, gridcolor: gridCol },
        yaxis: { title: 'Release Angle (deg)', gridcolor: gridCol },
        yaxis2: { title: 'Speed (km/h)', overlaying: 'y', side: 'right', showgrid: false },
      },
      { responsive: true, displaylogo: false }
    );
  }, [sweepResults, sweepParam, theme, subTab, visible]);

  const filteredParams = useMemo(() => {
    return PARAMETER_DATABASE.filter((e) => {
      if (provFilter !== 'ALL' && e.category !== provFilter) return false;
      if (provSearch.trim()) {
        const q = provSearch.toLowerCase();
        return e.name.toLowerCase().includes(q) || e.symbol.toLowerCase().includes(q) || e.source.toLowerCase().includes(q);
      }
      return true;
    });
  }, [provFilter, provSearch]);

  const exportMonteCarloJson = () => {
    if (!selectedExp || !displayedMc) return;
    const payload = {
      experimentId: selectedExp.experimentId,
      inputFingerprint: selectedExp.inputFingerprint,
      effectiveParams: selectedExp.params,
      faultModel: selectedExp.faultModel,
      pitchCondition: selectedExp.pitchCondition,
      monteCarlo: displayedMc,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BowlingLab_V26_Experiment_${selectedExp.configKey}_${selectedExp.inputFingerprint.slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="v20-research">
      <div
        style={{
          padding: '10px 20px',
          background: 'var(--bg-charcoal)',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div className="v20-nav">
          {(
            [
              ['montecarlo', 'Monte Carlo Studio'],
              ['validation', 'V26 Validation'],
              ['sensitivity', 'Parameter Sweep'],
              ['history', `Experiment History (${experimentHistory.length})`],
              ['provenance', `Provenance (${PARAMETER_DATABASE.length})`],
            ] as [ResearchTab, string][]
          ).map(([id, label]) => (
            <button key={id} className={`v20-nav-btn ${subTab === id ? 'active' : ''}`} onClick={() => setSubTab(id)}>
              {label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          {selectedExp && (
            <span className="v20-badge v20-badge-ice mono">
              Selected: {selectedExp.configKey} · {selectedExp.inputFingerprint.slice(0, 11)}
            </span>
          )}
          <button
            className="v20-btn v20-btn-ice"
            onClick={() => onOpenReportForSnapshot(selectedExp ?? activeSnapshot)}
          >
            Open Selected Report
          </button>
        </div>
      </div>

      <div className="v20-research-body">
        {subTab === 'validation' && (
          <div style={{ display: 'grid', gap: 14 }}>
            {/* Primary Authoritative V26.0 Robustness Ablation Study */}
            <div className="v20-card">
              <div className="v20-card-title">
                <span>BowlingLab V26 · Paired CRN Robustness Ablation (125 km/h)</span>
                <span className="v20-badge v20-badge-ok mono">
                  DATASET V{v26Ablation.softwareVersion} · {(v26Ablation.rows.length * v26Ablation.trialsPerCell).toLocaleString()} TRIALS · SEED {v26Ablation.seed}
                </span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 12 }}>
                Numerical Monte Carlo simulation (<code>reports/v26_robustness_ablation.json</code>): {v26Ablation.trialsPerCell.toLocaleString()} seeded trials/cell, ±{v26Ablation.jitterMs} ms upstream jitter, fixed {v26Ablation.targetLandingM} m ± {v26Ablation.targetRadiusM} m landing target, full 7-gate mechanical + landing criteria with zero relaxed tolerances. <strong>External ANSYS FEA and physical hardware validation remain PENDING.</strong>
              </div>
              <div className="v20-grid-3">
                {(['nominal', 'shared_delay', 'sep_shift', 'grip_wear', 'thermal_derate', 'combined_adverse_all'] as const).map((sid) => {
                  const row = v26FaultRows.find((r) => r.scenarioId === sid && r.controllerId === 'local_predictive');
                  if (!row) return null;
                  const pass95 = row.mechanicalCi95LowPct > 95;
                  return (
                    <div key={sid} style={{ padding: 12, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-midnight)' }}>
                      <div style={{ fontWeight: 650, fontSize: 12.5, marginBottom: 4 }}>{row.label}</div>
                      <div className="v20-kpi-v" style={{ fontSize: 28, color: pass95 ? 'var(--accent-lime)' : 'var(--status-warn)' }}>
                        {row.mechanicalCombinedPct.toFixed(2)}%
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                        Config F (Scalar Predictive) · n = {row.n.toLocaleString()}
                      </div>
                      <div style={{ fontSize: 11.5 }}>
                        Mech + landing: <strong className="mono">{row.mechPlusLandingPct.toFixed(2)}%</strong> · Mean <strong className="mono">{row.meanSpeedKmh.toFixed(2)} km/h</strong>
                      </div>
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                        Wilson 95% CI: [{row.mechanicalCi95LowPct.toFixed(2)}%, {row.mechanicalCi95HighPct.toFixed(2)}%]
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="v20-card" style={{ overflowX: 'auto' }}>
              <div className="v20-card-title">
                <span>V26.0 Single-Fault &amp; Combined-Adverse Ablation Matrix ({v26FaultRows.length} cells)</span>
                <span className="v20-badge v20-badge-ice mono">NUMERICAL SIMULATION · SEED {v26Ablation.seed}</span>
              </div>
              <table className="v20-table" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
                <thead>
                  <tr>
                    {['Scenario', 'Controller', 'Trials', 'Mechanical %', '95% CI [Low–High]', 'Mech + Landing %', 'Landing Only %', 'Mean km/h'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {v26FaultRows.map((r) => (
                    <tr key={`${r.scenarioId}-${r.controllerId}`}>
                      <td>{r.label}</td>
                      <td>{V26_CTRL_LABEL[r.controllerId] ?? r.controllerId}</td>
                      <td className="mono">{r.n.toLocaleString()}</td>
                      <td className="mono" style={{ color: r.mechanicalCi95LowPct > 95 ? 'var(--accent-lime)' : 'var(--status-warn)', fontWeight: 700 }}>
                        {r.mechanicalCombinedPct.toFixed(2)}%
                      </td>
                      <td className="mono">[{r.mechanicalCi95LowPct.toFixed(2)}, {r.mechanicalCi95HighPct.toFixed(2)}]%</td>
                      <td className="mono">{r.mechPlusLandingPct.toFixed(2)}%</td>
                      <td className="mono">{r.landingOnlyPct.toFixed(2)}%</td>
                      <td className="mono">{r.meanSpeedKmh.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 10, marginBottom: 0 }}>
                Honest finding: under simultaneous 5-fault combined adverse conditions (shared clock delay, physical separation shift, worn TPU pads, 82% thermal derate, +1 ms encoder lag), baseline Config F hardware yields 0.00% combined mechanical + landing acceptance because thermal current clipping and premature pad slip are physical hardware limits that no software controller can erase.
              </p>
            </div>

            <div className="v20-card" style={{ overflowX: 'auto' }}>
              <div className="v20-card-title">
                <span>V26.0 Hardware &amp; Operating-Envelope Trade Studies ({v26TradeRows.length} cells)</span>
                <span className="v20-badge v20-badge-warn mono">DESIGN TRADE STUDIES · NOT BASELINE PASS</span>
              </div>
              <table className="v20-table" style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>
                <thead>
                  <tr>
                    {['Trade Study', 'Controller', 'Target km/h', 'Trials', 'Mechanical %', '95% CI Low', 'Mech + Landing %', 'Mean km/h'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {v26TradeRows.map((r) => (
                    <tr key={`${r.scenarioId}-${r.controllerId}`}>
                      <td>{r.label}</td>
                      <td>{V26_CTRL_LABEL[r.controllerId] ?? r.controllerId}</td>
                      <td className="mono">{r.targetGoalKmh}</td>
                      <td className="mono">{r.n.toLocaleString()}</td>
                      <td className="mono" style={{ color: r.mechanicalCi95LowPct > 95 ? 'var(--accent-lime)' : 'var(--status-warn)', fontWeight: 700 }}>
                        {r.mechanicalCombinedPct.toFixed(2)}%
                      </td>
                      <td className="mono">{r.mechanicalCi95LowPct.toFixed(2)}%</td>
                      <td className="mono">{r.mechPlusLandingPct.toFixed(2)}%</td>
                      <td className="mono">{r.meanSpeedKmh.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Retained Historical Baseline Archive (Explicitly Separated & Labeled Historical) */}
            <div className="v20-card" style={{ overflowX: 'auto', borderColor: 'var(--border)' }}>
              <div className="v20-card-title">
                <span>Historical Baseline Archive (Retained Reference — Not V26 Output)</span>
                <span className="v20-badge v20-badge-neutral mono">HISTORICAL · v24_paired / v24_robustness / v24_combined_1000</span>
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 10 }}>
                Preserved historical 10,000-trial and 1,000-trial reference studies from the earlier release baseline for cross-version auditability. These rows are NOT V26 results.
              </div>
              <table className="v20-table" style={{ fontSize: 11.5, fontVariantNumeric: 'tabular-nums' }}>
                <thead>
                  <tr>
                    {['Historical Scenario', 'Controller', 'Trials', 'Mechanical %', '95% CI Low', 'Mech + Landing %', 'Wicket %', 'Mean km/h'].map((h) => (
                      <th key={h}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {historicalV24Rows.map((r) => (
                    <tr key={r.name + r.controllerId + r.n}>
                      <td>{r.name}</td>
                      <td>{r.controllerId === 'phase_locked' ? 'Phase Locked (Exp.)' : 'Scalar Predictive (F)'}</td>
                      <td className="mono">{r.n.toLocaleString()}</td>
                      <td className="mono" style={{ color: r.combined.lowerPct > 95 ? 'var(--accent-lime)' : 'var(--status-warn)', fontWeight: 700 }}>
                        {r.combined.pct.toFixed(2)}%
                      </td>
                      <td className="mono">{r.combined.lowerPct.toFixed(2)}%</td>
                      <td className="mono">{r.delivery?.pct.toFixed(2)}%</td>
                      <td className="mono">{r.wicketPct.toFixed(1)}%</td>
                      <td className="mono">{r.meanSpeedKmh.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="v20-card">
              <div className="v20-card-title">
                <span>Thermal Derate · Deterministic Operating-Envelope Advisory (Historical Baseline)</span>
                <span className="v20-badge v20-badge-neutral mono">HISTORICAL · v24_thermal_envelope</span>
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 9 }}>
                82% motor-current limit analytical/numerical sweep. Lower-speed options are explicit speed-derate tradeoffs, not 125 km/h passes.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 8 }}>
                {thermalEnvelope.rows.map((row) => (
                  <div key={row.goal} style={{ padding: 10, borderRadius: 8, border: '1px solid var(--border)' }}>
                    <div>{row.goal} km/h target</div>
                    <strong className="mono">{row.actual?.toFixed(2)} km/h</strong>
                    <div style={{ color: row.mechanical ? 'var(--status-ok)' : 'var(--status-warn)' }}>
                      {row.mechanical ? 'MECH PASS' : 'MECH FAIL'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {subTab === 'montecarlo' && (
          <>
            <div className="v20-card experiment-setup">
              <div className="v20-card-title">
                <span>{simple ? 'Set up a Monte Carlo experiment' : 'Experiment Setup & Effective Parameter Resolution'}</span>
                <span className={compat.compatible ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-err'}>
                  {compat.compatible ? 'READY' : 'INCOMPATIBLE'}
                </span>
              </div>

              <div className="v20-grid-3">
                <div>
                  <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Mechanical Configuration</label>
                  <select aria-label="Monte Carlo Config" className="v20-select" style={{ width: '100%' }} value={mcConfig} onChange={(e) => { setMcConfig(e.target.value as ConfigKey); markDirty(); }}>
                    {(['A', 'B', 'D', 'E', 'F'] as ConfigKey[]).map((k) => <option key={k} value={k}>{CONFIG_META[k].fullName}</option>)}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Controller Policy</label>
                  <select aria-label="Monte Carlo Controller Policy" className="v20-select" style={{ width: '100%' }} value={controllerMode} onChange={(e) => { setControllerMode(e.target.value as 'active' | ControllerId); markDirty(); }}>
                    <option value="active">Active Config Default ({defaultControllerForConfig(mcConfig)})</option>
                    <option value="open_loop">Open-Loop Feedforward (A/B)</option>
                    <option value="v16_delayed">Delayed Release Controller (D)</option>
                    <option value="local_pd">Local Encoder PD (E)</option>
                    <option value="local_predictive">Local Scalar Predictive (F)</option>
                    <option value="local_adaptive">Causal Latency Observer</option>
                    <option value="phase_locked">Phase Locked Trigger (Exp.)</option>
                    <option value="slow_calibration">Slow 100-Ball Calibration</option>
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.9fr 0.9fr', gap: 8, alignItems: 'end' }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Pitch</label>
                    <select className="v20-select" style={{ width: '100%', whiteSpace: 'nowrap' }} value={pitchCondition} onChange={(e) => { setPitchCondition(e.target.value as PitchConditionId); markDirty(); }}>
                      {Object.values(PITCH_CONDITIONS).map((pc) => <option key={pc.id} value={pc.id}>{pc.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Runs (n)</label>
                    <select aria-label="Batch Size" className="v20-select mono" style={{ width: '100%' }} value={batchSize} onChange={(e) => { setBatchSize(Number(e.target.value)); markDirty(); }}>
                      {BATCH_SIZES.map((n) => <option key={n} value={n}>{n.toLocaleString()}</option>)}
                    </select>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>Seed</label>
                    <input aria-label="Random Seed" type="number" className="v20-input mono" style={{ width: '100%' }} value={seed} onChange={(e) => { setSeed(Number(e.target.value)); markDirty(); }} />
                  </div>
                </div>
              </div>

              <ToolDetails title="Effective parameters">
              <div style={{ marginTop: 10, padding: '7px 10px', background: 'var(--bg-midnight)', borderRadius: 6, fontSize: 12, color: 'var(--text-secondary)', display: 'flex', flexWrap: 'wrap', gap: 16 }}>
                <span>Effective Arm Mass: <strong className="mono" style={{ color: 'var(--accent-lime)' }}>{effectivePreview.params.ma.toFixed(4)} kg</strong></span>
                <span>Wrist: <strong className="mono">{effectivePreview.params.mh.toFixed(3)} kg</strong></span>
                <span>Ball: <strong className="mono">{(effectivePreview.params.ball * 1000).toFixed(1)} g</strong></span>
                <span>Grip μ / Cap: <strong className="mono">{effectivePreview.params.grip.toFixed(2)} / {effectivePreview.params.retention.toFixed(0)} N</strong></span>
                <span>η: <strong className="mono">{effectivePreview.params.eta.toFixed(2)}</strong></span>
                <span>Pitch e / μ: <strong className="mono">{effectivePreview.params.cor.toFixed(2)} / {effectivePreview.params.mu.toFixed(2)}</strong></span>
              </div>

              </ToolDetails>
              <ToolDetails title={`Fault conditions · ${Object.values(faults).filter(v => v === true).length} enabled · ${faults.extraSensorLagMs} ms extra latency`}>
              {/* Fault Conditions */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                {(
                  [
                    ['sharedTimingDelay', 'Shared Upstream + Local Clock Delay'],
                    ['unpredictableSeparationShift', 'Unpredictable Physical Separation Shift'],
                    ['gripWear', 'Worn TPU Grip Pads (210 N, μ = 0.42)'],
                    ['motorThermalDerate', 'Motor Thermal Derate (82%)'],
                  ] as [keyof FaultModel, string][]
                ).map(([fk, label]) => (
                  <label key={fk} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer' }}>
                    <input type="checkbox" checked={Boolean(faults[fk])} onChange={(e) => { setFaults({ ...faults, [fk]: e.target.checked }); markDirty(); }} />
                    {label}
                  </label>
                ))}
              </div>

              <div style={{display:'flex',alignItems:'center',gap:12,marginTop:10,flexWrap:'wrap'}}>
                <label>Extra encoder latency (ms) <input aria-label="Extra encoder latency (ms)" className="v20-input mono" type="number" min={0} max={5} step={0.1} value={faults.extraSensorLagMs} onChange={e=>{setFaults({...faults,extraSensorLagMs:Math.min(5,Math.max(0,Number(e.target.value)))});markDirty();}} /></label>
                <button className="v20-btn v20-btn-sm" onClick={()=>{setFaults({sharedTimingDelay:true,unpredictableSeparationShift:true,gripWear:true,motorThermalDerate:true,extraSensorLagMs:1,encoderNoiseMult:1});markDirty();}}>Combined adverse conditions</button>
              </div>
              </ToolDetails>
              <ToolDetails title={`Uncertainty · ${zeroUncertainty ? 'Off' : Object.keys(uncertainty).some(k => uncertainty[k as keyof UncertaintyConfig] !== DEFAULT_UNCERTAINTY[k as keyof UncertaintyConfig]) ? 'Custom' : 'Default'}`}>
              {/* Explicit Uncertainty Controls with Units */}
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, cursor: 'pointer', color: 'var(--accent-ice)', marginLeft: 'auto' }}>
                  <input type="checkbox" checked={zeroUncertainty} onChange={(e) => { setZeroUncertainty(e.target.checked); markDirty(); }} />
                  <strong>Zero-Uncertainty Mode</strong>
                </label>
              {!zeroUncertainty && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                  {(
                    [
                      ['jitterRangeMs', 'Timing ± (ms)', 0.25, 0, 6],
                      ['armMassPct', 'Arm Mass ± (%)', 1, 0, 30],
                      ['wristMassPct', 'Wrist Mass ± (%)', 1, 0, 30],
                      ['thumbMassPct', 'Thumb Mass ± (%)', 1, 0, 30],
                      ['ballMassRangeKg', 'Ball ± (kg)', 0.0005, 0, 0.02],
                      ['gripRange', 'Grip μ ±', 0.01, 0, 0.4],
                      ['windXRangeMs', 'Wind X ± (m/s)', 0.5, 0, 8],
                      ['spinRangeRadS', 'Spin ± (rad/s)', 10, 0, 150],
                      ['aimYawDegRange', 'Aim Yaw ± (deg)', 0.05, 0, 2],
                    ] as [keyof UncertaintyConfig, string, number, number, number][]
                  ).map(([uk, label, step, min, max]) => (
                    <label key={uk} style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 3 }}>
                      <span>{label}</span>
                      <input
                        type="number"
                        className="v20-input mono"
                        style={{ padding: '4px 7px', fontSize: 12 }}
                        step={step} min={min} max={max}
                        value={uncertainty[uk]}
                        onChange={(e) => { setUncertainty({ ...uncertainty, [uk]: Number(e.target.value) }); markDirty(); }}
                      />
                    </label>
                  ))}
                </div>
              )}

              </ToolDetails>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 12, alignItems: 'center' }}>
                <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  Target X
                  <input type="number" className="v20-input mono" style={{ width: 64, padding: '4px 6px' }} step={0.5} min={8} max={19} value={targetX} onChange={(e) => { setTargetX(Number(e.target.value)); markDirty(); }} />
                  m
                </label>
                <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  Target Y
                  <input type="number" className="v20-input mono" style={{ width: 64, padding: '4px 6px' }} step={0.1} min={-1} max={1} value={targetY} onChange={(e) => { setTargetY(Number(e.target.value)); markDirty(); }} />
                  m
                </label>

                <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                  {running ? (
                    <button className="v20-btn v20-btn-danger" onClick={handleCancel}>
                      Cancel ({progress.done.toLocaleString()} / {progress.total.toLocaleString()})
                    </button>
                  ) : (
                    <button className="v20-btn v20-btn-bowl" disabled={!compat.compatible || mcConfig === 'C'} onClick={handleRunMonteCarlo}>
                      RUN BATCH ({batchSize.toLocaleString()})
                    </button>
                  )}
                  <button className="v20-btn" onClick={() => { setFaults({ ...NOMINAL_FAULTS }); setUncertainty({ ...DEFAULT_UNCERTAINTY }); setZeroUncertainty(false); markDirty(); }}>
                    Nominal Reset
                  </button>
                  {displayedMc && <button className="v20-btn" onClick={exportMonteCarloJson}>Export JSON</button>}
                </div>
              </div>

              {draftDirty && selectedExp && (
                <div style={{ marginTop: 10, padding: '6px 10px', borderRadius: 5, background: 'var(--status-warn-bg)', color: 'var(--status-warn)', fontSize: 12 }}>
                  Draft settings differ from the last completed experiment shown below ({selectedExp.configKey} · {selectedExp.inputFingerprint.slice(0, 11)}). Run a new batch to refresh statistics.
                </div>
              )}

              {errorMsg && (
                <div style={{ marginTop: 8, padding: 8, borderRadius: 5, background: 'var(--status-err-bg)', color: 'var(--status-err)', fontSize: 12.5 }}>{errorMsg}</div>
              )}

              {running && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ height: 6, background: 'var(--bg-midnight)', borderRadius: 4, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%`, background: 'var(--accent-lime)', transition: 'width 0.15s' }} />
                  </div>
                  <div className="mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                    Completed {progress.done.toLocaleString()} / {progress.total.toLocaleString()} · ETA {(progress.etaMs / 1000).toFixed(1)} s
                  </div>
                </div>
              )}
            </div>

            {selectedExp && displayedMc && (
              <>
                <div className="v20-grid-3">
                  <div className="v20-card">
                    <div className="v20-card-title">
                      <span>{(running || draftDirty) ? "Previous run · " : ""}Mechanical acceptance</span>
                      <span className={(displayedMc.combined.lowerPct > 95) ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-err'}>
                        {(displayedMc.combined.lowerPct > 95) ? '95% CONFIRMED' : displayedMc.combined.pct >= 95 ? 'CI INCONCLUSIVE' : 'BELOW 95%'}
                      </span>
                    </div>
                    <div className="v20-kpi-v" style={{ fontSize: 30, color: (displayedMc.combined.lowerPct > 95) ? 'var(--accent-lime)' : 'var(--status-err)' }}>
                      {displayedMc.combined.pct.toFixed(2)}<span className="v20-kpi-u">%</span>
                    </div>
                    <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                      Wilson 95% CI: [{displayedMc.combined.lowerPct.toFixed(2)}%, {displayedMc.combined.upperPct.toFixed(2)}%]
                    </div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 3 }}>
                      Config {displayedMc.configKey} · {displayedMc.controllerId} · n={displayedMc.completed.toLocaleString()} · Seed {displayedMc.seed}
                      {displayedMc.zeroUncertainty ? ' · Zero-Unc' : ''}
                    </div>
                  </div>

                  <div className="v20-card">
                    <div className="v20-card-title">Acceptance breakdown</div>
                    <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:12}}>
                    {([['Release', displayedMc.passPct], ['Motor', displayedMc.motor.pct], ['Thermal', displayedMc.thermal.pct], ['Full cycle', displayedMc.fullCycle.pct]] as [string,number][]).map(([label,v]) => <div key={label}><div style={{fontSize:11,color:'var(--text-secondary)'}}>{label}</div><strong className="mono">{v.toFixed(2)}%</strong></div>)}
                    </div>
                    <div style={{fontSize:11,color:'var(--text-muted)',marginBottom:8}}>Structural verification pending · model estimates only</div>
                    <div className="v20-card-title">Released Ball Distribution</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Mean Speed</div>
                        <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{displayedMc.meanSpeedKmh.toFixed(2)} km/h</div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>SD {displayedMc.speedSdKmh.toFixed(2)} · P5–95 [{displayedMc.p05SpeedKmh.toFixed(1)}, {displayedMc.p95SpeedKmh.toFixed(1)}]</div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Mean Angle</div>
                        <div className="mono" style={{ fontSize: 18, fontWeight: 700 }}>{displayedMc.meanAngleDeg.toFixed(2)}°</div>
                        <div className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>SD {displayedMc.angleSdDeg.toFixed(2)}° · P5–95 [{displayedMc.p05AngleDeg.toFixed(1)}°, {displayedMc.p95AngleDeg.toFixed(1)}°]</div>
                      </div>
                    </div>
                  </div>

                  <div className="v20-card">
                    <div className="v20-card-title">Failure Classification</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5, fontSize: 12.5 }}>
                      <div>Angle Miss: <strong className="mono">{displayedMc.angleMissCount}</strong></div>
                      <div>Speed Miss: <strong className="mono">{displayedMc.speedMissCount}</strong></div>
                      <div>Early / Slip: <strong className="mono">{displayedMc.earlyCount}</strong></div>
                      <div>Pre-Rel Clip: <strong className="mono">{displayedMc.clipCount}</strong></div>
                      <div>Retained: <strong className="mono">{displayedMc.retainedCount}</strong></div>
                      <div>Wicket Hit: <strong className="mono">{displayedMc.flightEvaluated ? displayedMc.wicketHitPct.toFixed(1)+'%' : 'Not evaluated'}</strong></div>
                      <div style={{ gridColumn: '1 / -1' }}>Mechanical + landing: <strong className="mono">{displayedMc.deliveryAcceptance ? displayedMc.deliveryAcceptance.pct.toFixed(2)+'%' : 'Not evaluated'}</strong></div>
                      <div style={{ gridColumn: '1 / -1' }}>Landing target (±1 m): <strong className="mono">{displayedMc.flightEvaluated ? displayedMc.targetHitPct.toFixed(1)+'%' : 'Not evaluated'}</strong> · {(displayedMc.elapsedMs / 1000).toFixed(2)} s</div>
                    </div>
                  </div>
                </div>

                <div className="v20-grid-2">
                  <div className="v20-card" style={{ padding: 8 }}><div ref={heatmapRef} style={{ width: '100%', height: 320 }} /></div>
                  <div className="v20-card" style={{ padding: 8 }}><div ref={angleDistRef} style={{ width: '100%', height: 320 }} /></div>
                </div>
              </>
            )}
          </>
        )}

        {subTab === 'sensitivity' && (
          <div className="v20-card">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <strong>1D Deterministic Parameter Sweep</strong>
                <select className="v20-select" value={sweepParam} onChange={(e) => setSweepParam(e.target.value as typeof sweepParam)}>
                  <option value="jitter">Timing Disturbance (ms)</option>
                  <option value="ma">Main Arm Mass (kg)</option>
                  <option value="grip">Grip Friction μ_grip</option>
                  <option value="eta">Transmission Efficiency η</option>
                </select>
              </div>
              <button className="v20-btn v20-btn-ice" onClick={runSweep}>Recompute Sweep</button>
            </div>
            <div ref={sweepPlotRef} style={{ width: '100%', height: 380 }} />
          </div>
        )}

        {subTab === 'history' && (
          <div className="v20-card">
            <div className="v20-card-title">
              <span>Completed Experiment Archive</span>
              <span className="v20-badge v20-badge-ice">IMMUTABLE RECORDS</span>
            </div>
            <div className="v20-table-wrap">
              <table className="v20-table">
                <thead>
                  <tr><th>Status</th><th>Config / Controller / Faults</th><th>Fingerprint</th><th>Det Release</th><th>Monte Carlo</th><th>Actions</th></tr>
                </thead>
                <tbody>
                  {experimentHistory.map((snap) => (
                    <tr key={snap.experimentId}>
                      <td><span className={snap.monteCarlo ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-neutral'}>{snap.status}</span></td>
                      <td>
                        <div className="mono" style={{ fontSize: 12 }}>Config {snap.configKey} · {snap.controllerId}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{snap.label ?? snap.pitchCondition}</div>
                      </td>
                      <td className="mono" style={{ fontSize: 11.5 }}>{snap.inputFingerprint.slice(0, 12)}</td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {snap.deliveryResult.out ? `${snap.deliveryResult.out.speed.toFixed(2)} km/h, ${snap.deliveryResult.out.angle.toFixed(2)}°` : snap.deliveryResult.reason}
                      </td>
                      <td className="mono" style={{ fontSize: 12 }}>
                        {snap.monteCarlo ? `n=${snap.monteCarlo.completed} · ${snap.monteCarlo.passPct.toFixed(1)}%` : '—'}
                      </td>
                      <td style={{ display: 'flex', gap: 5 }}>
                        <button className="v20-btn v20-btn-sm" onClick={() => { setSelectedExp(snap); setDraftDirty(false); onSelectHistoricalSnapshot(snap); }}>Select</button>
                        <button className="v20-btn v20-btn-sm v20-btn-ice" onClick={() => onOpenReportForSnapshot(snap)}>Report</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subTab === 'provenance' && (
          <div className="v20-card">
            <div className="v20-card-title">
              <span>Parameter Provenance Database</span>
              <span className="v20-badge v20-badge-warn">SIMULATION-FIRST</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 10 }}>
              <button className={`v20-btn v20-btn-sm ${provFilter === 'ALL' ? 'v20-btn-ice' : ''}`} onClick={() => setProvFilter('ALL')}>All ({PARAMETER_DATABASE.length})</button>
              {Object.entries(provCounts).map(([cat, count]) => (
                <button key={cat} className={`v20-btn v20-btn-sm ${provFilter === cat ? 'v20-btn-ice' : ''}`} onClick={() => setProvFilter(cat)}>
                  {cat.replace(/_/g, ' ')} ({String(count)})
                </button>
              ))}
              <input type="search" className="v20-input" style={{ marginLeft: 'auto', minWidth: 220 }} placeholder="Search parameter or source…" value={provSearch} onChange={(e) => setProvSearch(e.target.value)} />
            </div>
            <div className="v20-table-wrap">
              <table className="v20-table">
                <thead><tr><th>Parameter</th><th>Symbol</th><th>Value</th><th>Provenance</th><th>Source</th><th>Uncertainty</th></tr></thead>
                <tbody>
                  {filteredParams.map((p) => (
                    <tr key={p.id}>
                      <td style={{ fontWeight: 600 }}>{p.name}</td>
                      <td className="mono">{p.symbol}</td>
                      <td className="mono">{p.value} {p.unit}</td>
                      <td><span className={p.category === 'MANUFACTURER' || p.category === 'CAD_DERIVED' || p.category === 'FEA_VERIFIED' ? 'v20-badge v20-badge-ok' : 'v20-badge v20-badge-warn'}>{p.category}</span></td>
                      <td style={{ fontSize: 12 }}><div>{p.source}</div><div style={{ color: 'var(--text-muted)', fontSize: 11 }}>{p.sourceRef}</div></td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.uncertainty.startsWith('±') ? p.uncertainty : `± ${p.uncertainty}`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
