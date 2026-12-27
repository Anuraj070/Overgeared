// BowlingLab V22 — Immutable Six-Delivery Recorded Over Experiment
// Fixes V20 Bug 3 & V21 Bug 1 permanently:
//   - Stores complete frozen RecordedDelivery objects (sampled inputs, dynamics, flight, bounce, 5-body wicket, SHA-256 hashes).
//   - Replaying any single delivery OR the entire over restores RecordedDelivery verbatim across ALL views!
import React, { useMemo, useState } from 'react';
import type {
  ConfigKey,
  ControllerId,
  DeliveryPresetId,
  FaultModel,
  OverDeliveryRecord,
  PitchConditionId,
  RecordedDelivery,
  SimulationParams,
} from '../types/domain';
import { DELIVERY_PRESETS } from '../physics/configs';
import { simulateDelivery } from '../physics/simulator';
import { createRecordedDelivery } from '../experiments/recordedDelivery';
import { PitchMap2D } from './PitchMap2D';

interface OverRunnerDrawerProps {
  configKey: ConfigKey;
  controllerId: ControllerId;
  pitchCondition: PitchConditionId;
  faultModel: FaultModel;
  baseOverrides: Partial<SimulationParams>;
  onReplayDelivery: (recorded: RecordedDelivery) => void;
  onReplayFullOver: (deliveries: RecordedDelivery[]) => void;
  onClose: () => void;
}

const DEFAULT_OVER_PRESETS: DeliveryPresetId[] = [
  'good_length',
  'full_length',
  'outswing',
  'good_length',
  'short_pitched',
  'yorker',
];

export const OverRunnerDrawer: React.FC<OverRunnerDrawerProps> = ({
  configKey,
  controllerId,
  pitchCondition,
  faultModel,
  baseOverrides,
  onReplayDelivery,
  onReplayFullOver,
  onClose,
}) => {
  const [presets, setPresets] = useState<DeliveryPresetId[]>([...DEFAULT_OVER_PRESETS]);
  const [seed, setSeed] = useState(2026);
  const [jitterMs, setJitterMs] = useState(0.5);
  const [records, setRecords] = useState<OverDeliveryRecord[]>([]);

  const runOver = () => {
    const overId = `OVR-${Date.now().toString(36).toUpperCase()}`;
    let s = seed >>> 0;
    const rand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return (2 * s) / 4294967296 - 1;
    };
    const out: OverDeliveryRecord[] = presets.map((presetId, idx) => {
      const sampledJitter = jitterMs * rand();
      const sampledYaw = rand() * 0.25;
      const res = simulateDelivery(
        configKey,
        {
          ...baseOverrides,
          jitter: sampledJitter,
          aimYawDeg: (baseOverrides.aimYawDeg ?? 0) + sampledYaw,
        },
        { controllerId, faultModel, presetId, pitchCondition, dt: 0.0001 }
      );
      const recorded = createRecordedDelivery({
        overId,
        ballNumber: idx + 1,
        presetId,
        configKey,
        controllerId,
        pitchCondition,
        faultModel,
        effectiveParams: res.p,
        sampledInputs: {
          jitterMs: sampledJitter,
          aimYawDeg: (baseOverrides.aimYawDeg ?? 0) + sampledYaw,
          seedUsed: seed,
          drawIndex: idx,
        },
        dt: 0.0001,
        result: res,
      });
      return {
        ballNumber: idx + 1,
        presetId,
        result: res,
        seedUsed: seed,
        recorded,
      };
    });
    setRecords(out);
  };

  const stats = useMemo(() => {
    if (!records.length) return null;
    const speeds = records.filter((r) => r.result.out).map((r) => r.result.out!.speed);
    const meanV = speeds.length ? speeds.reduce((a, b) => a + b, 0) / speeds.length : 0;
    const varV = speeds.length > 1 ? speeds.reduce((a, b) => a + (b - meanV) ** 2, 0) / speeds.length : 0;
    const passCount = records.filter((r) => r.result.acceptance.releaseAccurate).length;
    const wicketCount = records.filter((r) => r.result.wicket.anyHit).length;
    const peakUtil = Math.max(...records.map((r) => (r.result.stats[0].peak / Math.max(r.result.stats[0].peakRating, 1)) * 100));
    return { meanV, sdV: Math.sqrt(varV), passCount, wicketCount, peakUtil };
  }, [records]);

  const mapPoints = records
    .filter((r) => r.result.bouncePoint)
    .map((r) => ({
      label: `Ball ${r.ballNumber} (${DELIVERY_PRESETS[r.presetId].label})`,
      x: r.result.bouncePoint!.x,
      y: r.result.bouncePoint!.y,
      color: r.result.wicket.anyHit ? '#c5f82a' : r.result.acceptance.releaseAccurate ? '#54c8ff' : '#ff626f',
    }));

  const recordedList = records.map((r) => r.recorded!).filter(Boolean);

  return (
    <div className="v20-modal-backdrop" role="dialog" aria-modal="true" aria-label="Bowl an Over Experiment">
      <div className="v20-modal" style={{ width: 'min(960px, 95vw)' }}>
        <div className="v20-panel-hdr">
          <div>
            <strong style={{ fontSize: 15 }}>Six-Delivery Recorded Over — Config {configKey}</strong>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 400 }}>
              Every ball is stored as an immutable recorded object. Replays restore exact original trajectories &amp; stump contacts without re-simulating.
            </div>
          </div>
          <button className="v20-btn v20-btn-sm" onClick={onClose}>Close</button>
        </div>

        <div className="v20-panel-scroll">
          <div className="v20-card">
            <div className="v20-card-title">Over Plan &amp; Controlled Uncertainty</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 10 }}>
              {presets.map((pid, idx) => (
                <div key={idx}>
                  <label style={{ fontSize: 11.5, color: 'var(--text-secondary)', display: 'block', marginBottom: 2 }}>
                    Ball {idx + 1}
                  </label>
                  <select
                    className="v20-select"
                    style={{ width: '100%' }}
                    value={pid}
                    onChange={(e) => {
                      const next = [...presets];
                      next[idx] = e.target.value as DeliveryPresetId;
                      setPresets(next);
                    }}
                  >
                    {Object.values(DELIVERY_PRESETS).map((p) => (
                      <option key={p.id} value={p.id}>{p.label}</option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <label style={{ fontSize: 12.5 }}>
                Seed:{' '}
                <input type="number" className="v20-input mono" style={{ width: 90 }} value={seed} onChange={(e) => setSeed(Number(e.target.value))} />
              </label>
              <label style={{ fontSize: 12.5 }}>
                Timing Jitter ±{' '}
                <input type="number" className="v20-input mono" style={{ width: 70 }} step={0.25} min={0} max={4} value={jitterMs} onChange={(e) => setJitterMs(Number(e.target.value))} /> ms
              </label>
              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                {recordedList.length === 6 && (
                  <button
                    className="v20-btn v20-btn-ice"
                    onClick={() => {
                      onReplayFullOver(recordedList);
                      onClose();
                    }}
                  >
                    Replay Full Over
                  </button>
                )}
                <button className="v20-btn v20-btn-bowl" disabled={configKey === 'C'} onClick={runOver}>
                  BOWL 6-BALL OVER
                </button>
              </div>
            </div>
          </div>

          {records.length > 0 && stats && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
                <div className="v20-kpi"><div className="v20-kpi-l">Mean Speed</div><div className="v20-kpi-v">{stats.meanV.toFixed(1)}<span className="v20-kpi-u">km/h</span></div><div style={{ fontSize: 11, color: 'var(--text-muted)' }}>SD {stats.sdV.toFixed(2)} km/h</div></div>
                <div className="v20-kpi"><div className="v20-kpi-l">Release Pass</div><div className="v20-kpi-v">{stats.passCount} / 6</div></div>
                <div className="v20-kpi"><div className="v20-kpi-l">Wicket Contacts</div><div className="v20-kpi-v" style={{ color: stats.wicketCount > 0 ? 'var(--status-ok)' : 'var(--text-secondary)' }}>{stats.wicketCount} / 6</div></div>
                <div className="v20-kpi"><div className="v20-kpi-l">Peak Shoulder Load</div><div className="v20-kpi-v">{stats.peakUtil.toFixed(0)}<span className="v20-kpi-u">%</span></div></div>
              </div>

              <PitchMap2D points={mapPoints} title="Six-Ball Landing Dispersion Map" heightPx={170} />

              <div className="v20-table-wrap">
                <table className="v20-table">
                  <thead>
                    <tr><th>#</th><th>Preset</th><th>Speed</th><th>Angle</th><th>Bounce</th><th>Outcome</th><th>Exact Replay</th></tr>
                  </thead>
                  <tbody>
                    {records.map((r) => (
                      <tr key={r.ballNumber}>
                        <td className="mono">{r.ballNumber}</td>
                        <td>{DELIVERY_PRESETS[r.presetId].label}</td>
                        <td className="mono">{r.result.out ? `${r.result.out.speed.toFixed(2)} km/h` : 'Retained'}</td>
                        <td className="mono">{r.result.out ? `${r.result.out.angle.toFixed(2)}°` : '—'}</td>
                        <td className="mono">{r.result.bouncePoint ? `${r.result.bouncePoint.x.toFixed(2)} m` : 'Full'}</td>
                        <td>
                          <span className={r.result.wicket.anyHit ? 'v20-badge v20-badge-ok' : r.result.acceptance.releaseAccurate ? 'v20-badge v20-badge-ice' : 'v20-badge v20-badge-err'}>
                            {r.result.wicket.anyHit ? `HIT (${r.result.wicket.stumpsHit.join('+')})` : r.result.acceptance.releaseAccurate ? 'PASS' : 'FAIL'}
                          </span>
                        </td>
                        <td>
                          <button
                            className="v20-btn v20-btn-sm v20-btn-ice"
                            onClick={() => {
                              if (r.recorded) onReplayDelivery(r.recorded);
                              onClose();
                            }}
                          >
                            Replay Exact
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
