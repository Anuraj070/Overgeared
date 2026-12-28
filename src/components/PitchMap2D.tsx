// BowlingLab V20 — Interactive 2D Pitch Map with Configurable Length Analysis Zones
// Note: Conventional length zone boundaries are configurable analysis conventions, NOT universal MCC laws.
import React from 'react';

export interface PitchMapPoint {
  label: string;
  x: number; // down-pitch from release [0..19.146 m]
  y: number; // cross-pitch lateral [-1.5..+1.5 m]
  color?: string;
  pass?: boolean;
}

interface PitchMap2DProps {
  points: PitchMapPoint[];
  targetX?: number;
  targetY?: number;
  heightPx?: number;
  title?: string;
}

export const PitchMap2D: React.FC<PitchMap2DProps> = ({
  points,
  targetX = 16.0,
  targetY = 0.0,
  heightPx = 180,
  title = '2D Pitch Map (Release → Stumps, 19.15 m Travel)',
}) => {
  const W = 520;
  const H = 164;
  const mapX = (xm: number) => 22 + (Math.max(0, Math.min(20, xm)) / 19.6) * (W - 44);
  const mapY = (ym: number) => H / 2 - (Math.max(-1.45, Math.min(1.45, ym)) / 1.525) * (H / 2 - 14);

  // Conventional analysis zone boundaries (distance from release plane toward batter stumps at 19.146 m)
  const zones = [
    { x0: 0, x1: 9.5, label: 'SHORT / BOUNCER', fill: 'rgba(255, 82, 99, 0.10)' },
    { x0: 9.5, x1: 13.5, label: 'GOOD LENGTH', fill: 'rgba(66, 211, 146, 0.14)' },
    { x0: 13.5, x1: 17.2, label: 'FULL LENGTH', fill: 'rgba(84, 200, 255, 0.13)' },
    { x0: 17.2, x1: 19.15, label: 'YORKER', fill: 'rgba(197, 248, 42, 0.16)' },
  ];

  return (
    <div style={{ width: '100%' }}>
      <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 4, display: 'flex', justifyContent: 'space-between' }}>
        <span>{title}</span>
        <span style={{ fontWeight: 500, color: 'var(--text-muted)' }}>Configurable zones</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: heightPx, background: '#121a21', borderRadius: 6, border: '1px solid var(--border)' }}>
        {/* Pitch Strip */}
        <rect x={mapX(0)} y={14} width={mapX(19.15) - mapX(0)} height={H - 28} fill="#252019" stroke="#3a3328" />
        {/* Analysis Zones */}
        {zones.map((z) => (
          <g key={z.label}>
            <rect x={mapX(z.x0)} y={14} width={mapX(z.x1) - mapX(z.x0)} height={H - 28} fill={z.fill} />
            <text x={(mapX(z.x0) + mapX(z.x1)) / 2} y={26} fill="#94a3b8" fontSize="8.5" fontWeight="700" textAnchor="middle">
              {z.label}
            </text>
          </g>
        ))}
        {/* Stump Line Centerline */}
        <line x1={mapX(0)} y1={mapY(0)} x2={mapX(19.15)} y2={mapY(0)} stroke="#475569" strokeDasharray="4 4" strokeWidth="1" />
        {/* Batter Stumps */}
        {[-0.096, 0, 0.096].map((sy) => (
          <circle key={sy} cx={mapX(19.15)} cy={mapY(sy)} r="3.2" fill="#e6c486" />
        ))}
        {/* Popping Crease */}
        <line x1={mapX(17.926)} y1={14} x2={mapX(17.926)} y2={H - 14} stroke="#cbd5e1" strokeWidth="1.2" opacity="0.6" />
        {/* Target Zone Ring */}
        <circle cx={mapX(targetX)} cy={mapY(targetY)} r="10" fill="none" stroke="#ffb547" strokeWidth="1.5" strokeDasharray="3 2" />
        {/* Plotted Bounce Points */}
        {points.map((pt, idx) => (
          <g key={idx}>
            <circle
              cx={mapX(pt.x)}
              cy={mapY(pt.y)}
              r="5.5"
              fill={pt.color ?? (pt.pass === false ? '#ff5263' : '#c5f82a')}
              stroke="#080c10"
              strokeWidth="1.4"
            />
            <title>{`${pt.label}: x=${pt.x.toFixed(2)} m, y=${(pt.y * 100).toFixed(1)} cm`}</title>
          </g>
        ))}
        {/* Scale Ticks */}
        {[0, 4, 8, 12, 16, 19.15].map((tick) => (
          <text key={tick} x={mapX(tick)} y={H - 3} fill="#788696" fontSize="9" fontFamily="var(--font-mono)" textAnchor="middle">
            {tick === 19.15 ? '19.15m' : `${tick}m`}
          </text>
        ))}
      </svg>
    </div>
  );
};
