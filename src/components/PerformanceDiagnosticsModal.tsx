import React from 'react';
import type { GraphicsPresetId, RenderDiagnostics } from '../types/domain';

interface PerformanceDiagnosticsModalProps {
  diagnostics: RenderDiagnostics | null;
  graphicsPreset: GraphicsPresetId;
  onChangePreset: (preset: GraphicsPresetId) => void;
  onClose: () => void;
}

const PRESETS: { id: GraphicsPresetId; label: string; desc: string }[] = [
  { id: 'auto', label: 'Auto', desc: 'Adaptive DPR scaling based on measured FPS' },
  { id: 'low', label: 'Low', desc: '1.0× DPR, crisp essentials, lowest GPU load' },
  { id: 'medium', label: 'Medium', desc: '1.5× DPR, shadows & PBR reflections (default)' },
  { id: 'high', label: 'High', desc: '2.0× DPR, 2048 px shadows & full stadium crowd' },
  { id: 'ultra', label: 'Ultra', desc: 'Native DPR cap, 2048 px shadow map, full detail' },
];

export const PerformanceDiagnosticsModal: React.FC<PerformanceDiagnosticsModalProps> = ({
  diagnostics,
  graphicsPreset,
  onChangePreset,
  onClose,
}) => {
  return (
    <div className="v20-modal-backdrop" role="dialog" aria-modal="true" aria-label="Render & Simulation Performance Diagnostics">
      <div className="v20-modal" style={{ width: 'min(680px, 94vw)' }}>
        <div className="v20-panel-hdr">
          <div>
            <strong style={{ fontSize: 15 }}>Performance &amp; WebGL Diagnostics</strong>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontWeight: 400 }}>
              Live renderer telemetry sampled directly from Three.js `renderer.info` and the physics engine.
            </div>
          </div>
          <button className="v20-btn v20-btn-sm" onClick={onClose}>Close</button>
        </div>

        <div className="v20-panel-scroll">
          <div className="v20-grid-3">
            <div className="v20-kpi">
              <div className="v20-kpi-l">Measured FPS</div>
              <div className="v20-kpi-v" style={{ color: (diagnostics?.fps ?? 0) >= 45 ? 'var(--status-ok)' : 'var(--status-warn)' }}>
                {diagnostics ? diagnostics.fps.toFixed(0) : '—'}
                <span className="v20-kpi-u">fps</span>
              </div>
            </div>
            <div className="v20-kpi">
              <div className="v20-kpi-l">Frame Time</div>
              <div className="v20-kpi-v">
                {diagnostics ? diagnostics.frameTimeMs.toFixed(1) : '—'}
                <span className="v20-kpi-u">ms</span>
              </div>
            </div>
            <div className="v20-kpi">
              <div className="v20-kpi-l">Active Tier</div>
              <div className="v20-kpi-v" style={{ fontSize: 17, textTransform: 'uppercase', color: 'var(--accent-ice)' }}>
                {diagnostics?.activeQuality ?? graphicsPreset}
              </div>
            </div>
            <div className="v20-kpi">
              <div className="v20-kpi-l">Draw Calls</div>
              <div className="v20-kpi-v">{diagnostics ? diagnostics.drawCalls.toLocaleString() : '—'}</div>
            </div>
            <div className="v20-kpi">
              <div className="v20-kpi-l">Triangles</div>
              <div className="v20-kpi-v" style={{ fontSize: 18 }}>
                {diagnostics ? diagnostics.triangles.toLocaleString() : '—'}
              </div>
            </div>
            <div className="v20-kpi">
              <div className="v20-kpi-l">Geometries / Tex</div>
              <div className="v20-kpi-v" style={{ fontSize: 18 }}>
                {diagnostics ? `${diagnostics.geometries} / ${diagnostics.textures}` : '—'}
              </div>
            </div>
          </div>

          <div className="v20-card">
            <div className="v20-card-title">Solver Execution Timings</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 13 }}>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Single Delivery Solve:</span>{' '}
                <strong className="mono">{diagnostics ? `${diagnostics.simComputeMs.toFixed(2)} ms` : '—'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)' }}>Last Worker Batch:</span>{' '}
                <strong className="mono">{diagnostics && diagnostics.workerMs > 0 ? `${(diagnostics.workerMs / 1000).toFixed(2)} s` : 'Idle'}</strong>
              </div>
            </div>
          </div>

          <div className="v20-card">
            <div className="v20-card-title">Graphics Quality Preset</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  className={`v20-btn ${graphicsPreset === p.id ? 'v20-btn-ice' : ''}`}
                  style={{ justifyContent: 'space-between', padding: '9px 12px' }}
                  onClick={() => onChangePreset(p.id)}
                >
                  <span>{p.label}</span>
                  <span style={{ fontSize: 12, fontWeight: 400, color: 'var(--text-secondary)' }}>{p.desc}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
