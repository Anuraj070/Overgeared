import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { MonteCarloSummary, SimulationResult, ThemeMode } from '../types/domain';
import { getPlotly } from '../utilities/plotlyClient';
import { MOTOR_CATALOG } from '../actuators/motorDatabase';

export type PlotGroup = 'kinematics' | 'dynamics' | 'electrical' | 'energy' | 'reliability';

interface TelemetryPanelProps {
  simResult: SimulationResult;
  simTime: number;
  theme: ThemeMode;
  monteCarlo: MonteCarloSummary | null;
  heightPx?: number;
}

const SUBPLOTS: Record<PlotGroup, { id: string; label: string }[]> = {
  kinematics: [
    { id: 'angles', label: 'Joint Angles (deg)' },
    { id: 'omegas', label: 'Angular Velocities (rad/s)' },
    { id: 'accel_jerk', label: 'Shoulder Accel & Jerk' },
    { id: 'ball_speed', label: 'Ball Height & Speed (20.12 m)' },
  ],
  dynamics: [
    { id: 'torques', label: 'Motor Cmd vs Applied Torque' },
    { id: 'reactions', label: 'Joint Bearing Reactions' },
    { id: 'contact', label: 'Grip Retention Force & Slip' },
  ],
  electrical: [
    { id: 'torque_speed', label: 'Shoulder Torque-Speed Envelope' },
    { id: 'power', label: 'Electrical vs Mechanical Power' },
    { id: 'current', label: 'Motor Currents (A)' },
    { id: 'winding_temp', label: 'Thermal & Copper Heat Estimate' },
  ],
  energy: [
    { id: 'balance', label: 'System Energy Breakdown (J)' },
    { id: 'residual', label: 'Work-Energy Residual (J)' },
  ],
  reliability: [
    { id: 'mc_angle', label: 'Release Angle Distribution' },
    { id: 'mc_speed', label: 'Release Speed Distribution' },
    { id: 'mc_heatmap', label: '2D Pitch Landing Map' },
  ],
};

export const TelemetryPanel: React.FC<TelemetryPanelProps> = ({
  simResult,
  simTime,
  theme,
  monteCarlo,
  heightPx = 230,
}) => {
  const [group, setGroup] = useState<PlotGroup>('dynamics');
  const [subPlot, setSubPlot] = useState<string>('torques');
  const [windowMode, setWindowMode] = useState<'stroke' | 'full'>('stroke');
  const [fullscreen, setFullscreen] = useState(false);
  const plotRef = useRef<HTMLDivElement | null>(null);
  const fsPlotRef = useRef<HTMLDivElement | null>(null);

  const handleGroupChange = (g: PlotGroup) => {
    setGroup(g);
    setSubPlot(SUBPLOTS[g][0].id);
  };

  const plotSpec = useMemo(() => {
    const recs = simResult.records;
    const tMs = recs.map((r) => r.time * 1000);
    const relMs = simResult.out ? simResult.out.time * 1000 : null;
    const strokeEndMs = relMs !== null ? Math.min(Math.max(relMs + 140, 260), 420) : 320;
    const bounceMs = simResult.bouncePoint ? simResult.bouncePoint.t * 1000 : null;
    const wicketMs = simResult.wicket.strikeTime ? simResult.wicket.strikeTime * 1000 : null;

    const isDark = theme === 'dark';
    const textCol = isDark ? '#f5f7fa' : '#0f172a';
    const gridCol = isDark ? '#1e2833' : '#e2e8f0';
    const bgCol = isDark ? '#0e141a' : '#ffffff';

    const baseLayout = (title: string, xTitle: string, yTitle: string, showTime = true, y2Title?: string) => {
      const shapes: Record<string, unknown>[] = [];
      const annotations: Record<string, unknown>[] = [];
      if (showTime) {
        shapes.push({
          type: 'line',
          x0: simTime * 1000,
          x1: simTime * 1000,
          yref: 'paper',
          y0: 0,
          y1: 1,
          line: { color: '#54c8ff', width: 1.5, dash: 'dot' },
        });
        if (relMs !== null) {
          shapes.push({
            type: 'line',
            x0: relMs,
            x1: relMs,
            yref: 'paper',
            y0: 0,
            y1: 1,
            line: { color: '#c5f82a', width: 1.5, dash: 'dash' },
          });
          annotations.push({
            x: relMs,
            y: 0.96,
            yref: 'paper',
            xanchor: 'left',
            xshift: 6,
            text: `Rel ${relMs.toFixed(1)} ms`,
            showarrow: false,
            font: { size: 10.5, color: isDark ? '#c5f82a' : '#4d7c0f' },
          });
        }
        if (bounceMs !== null && windowMode === 'full') {
          shapes.push({
            type: 'line',
            x0: bounceMs,
            x1: bounceMs,
            yref: 'paper',
            y0: 0,
            y1: 1,
            line: { color: '#ffb547', width: 1.2, dash: 'dash' },
          });
          annotations.push({
            x: bounceMs,
            y: 0.85,
            yref: 'paper',
            xanchor: 'left',
            xshift: 4,
            text: `Bounce`,
            showarrow: false,
            font: { size: 9.5, color: '#ffb547' },
          });
        }
        if (wicketMs !== null && windowMode === 'full') {
          shapes.push({
            type: 'line',
            x0: wicketMs,
            x1: wicketMs,
            yref: 'paper',
            y0: 0,
            y1: 1,
            line: { color: '#42d392', width: 1.2, dash: 'dash' },
          });
          annotations.push({
            x: wicketMs,
            y: 0.74,
            yref: 'paper',
            xanchor: 'left',
            xshift: 4,
            text: `Wicket`,
            showarrow: false,
            font: { size: 9.5, color: '#42d392' },
          });
        }
      }
      const xRange = showTime && windowMode === 'stroke' ? [0, strokeEndMs] : undefined;
      return {
        title: { text: title, font: { size: 12.5, color: textCol }, x: 0.01, xanchor: 'left' },
        paper_bgcolor: bgCol,
        plot_bgcolor: bgCol,
        font: { family: 'Inter, sans-serif', size: 11.5, color: textCol },
        margin: { l: 58, r: y2Title ? 60 : 20, t: 54, b: 42 },
        legend: {
          orientation: 'h',
          x: 0,
          y: 1.2,
          font: { size: 10.5, color: textCol },
          bgcolor: 'rgba(0,0,0,0)',
        },
        xaxis: {
          title: { text: xTitle, font: { size: 11 } },
          gridcolor: gridCol,
          zerolinecolor: gridCol,
          ...(xRange ? { range: xRange } : {}),
        },
        yaxis: { title: { text: yTitle, font: { size: 11 } }, gridcolor: gridCol, zerolinecolor: gridCol },
        ...(y2Title
          ? { yaxis2: { title: { text: y2Title, font: { size: 11 } }, overlaying: 'y', side: 'right', showgrid: false } }
          : {}),
        hovermode: 'x unified',
        shapes,
        annotations,
      };
    };

    if (subPlot === 'angles') {
      return {
        data: [
          { x: tMs, y: recs.map((r) => (r.q[0] * 180) / Math.PI), name: 'Shoulder q0', type: 'scatter', mode: 'lines', line: { color: '#54c8ff', width: 2.2 } },
          { x: tMs, y: recs.map((r) => (r.q[1] * 180) / Math.PI), name: 'Wrist q1', type: 'scatter', mode: 'lines', line: { color: '#ffb547', width: 2 } },
          { x: tMs, y: recs.map((r) => (r.q[2] * 180) / Math.PI), name: 'Thumb q2', type: 'scatter', mode: 'lines', line: { color: '#c5f82a', width: 2 } },
        ],
        layout: baseLayout(`Config ${simResult.configKey} — Joint Angles`, 'Time (ms)', 'Angle (deg)'),
      };
    }

    if (subPlot === 'omegas') {
      return {
        data: [
          { x: tMs, y: recs.map((r) => r.w[0]), name: 'Shoulder ω0', type: 'scatter', mode: 'lines', line: { color: '#54c8ff', width: 2.2 } },
          { x: tMs, y: recs.map((r) => r.w[1]), name: 'Wrist ω1', type: 'scatter', mode: 'lines', line: { color: '#ffb547', width: 2 } },
          { x: tMs, y: recs.map((r) => r.w[2]), name: 'Gate ω2', type: 'scatter', mode: 'lines', line: { color: '#c5f82a', width: 2 } },
        ],
        layout: baseLayout('Joint Angular Velocities', 'Time (ms)', 'ω (rad/s)'),
      };
    }

    if (subPlot === 'accel_jerk') {
      const a0 = recs.map((r) => r.a[0]);
      const jerk0 = recs.map((r, i) =>
        i === 0 ? 0 : (r.a[0] - recs[i - 1].a[0]) / Math.max(r.time - recs[i - 1].time, 1e-5) / 1000
      );
      return {
        data: [
          { x: tMs, y: a0, name: 'Accel α0 (rad/s²)', type: 'scatter', mode: 'lines', line: { color: '#54c8ff', width: 2 } },
          { x: tMs, y: jerk0, name: 'Jerk (×10³ rad/s³)', type: 'scatter', mode: 'lines', yaxis: 'y2', line: { color: '#ff5263', width: 1.5, dash: 'dot' } },
        ],
        layout: baseLayout('Shoulder Acceleration & Jerk', 'Time (ms)', 'Accel (rad/s²)', true, 'Jerk (×10³ rad/s³)'),
      };
    }

    if (subPlot === 'ball_speed') {
      const flX = simResult.flight.map((f) => f.x);
      const flZ = simResult.flight.map((f) => f.z);
      const flV = simResult.flight.map((f) => f.speed * 3.6);
      const layout = baseLayout('Ball Trajectory Across 20.12 m Pitch', 'Down-Pitch X (m)', 'Height Z (m)', false, 'Speed (km/h)');
      if (bounceMs !== null && simResult.bouncePoint) {
        (layout.annotations as Record<string, unknown>[]).push({
          x: simResult.bouncePoint.x,
          y: simResult.bouncePoint.z + 0.16,
          text: `Bounce ${simResult.bouncePoint.x.toFixed(2)} m`,
          showarrow: true,
          font: { size: 10, color: '#ffb547' },
          arrowcolor: '#ffb547',
        });
      }
      if (wicketMs !== null) {
        (layout.annotations as Record<string, unknown>[]).push({
          x: 19.15,
          y: 0.85,
          text: `Wicket (${simResult.wicket.stumpsHit.join('+')})`,
          showarrow: true,
          font: { size: 10, color: '#c5f82a' },
          arrowcolor: '#c5f82a',
        });
      }
      return {
        data: [
          { x: flX, y: flZ, name: 'Height Z (m)', type: 'scatter', mode: 'lines', line: { color: '#c5f82a', width: 2.5 } },
          { x: flX, y: flV, name: 'Speed (km/h)', type: 'scatter', mode: 'lines', yaxis: 'y2', line: { color: '#54c8ff', width: 2 } },
        ],
        layout,
      };
    }

    if (subPlot === 'torques') {
      return {
        data: [
          { x: tMs, y: recs.map((r) => r.motors[0].cmd), name: 'Shoulder Cmd', type: 'scatter', mode: 'lines', line: { color: '#788696', width: 1.5, dash: 'dash' } },
          { x: tMs, y: recs.map((r) => r.motors[0].applied), name: 'Shoulder Applied', type: 'scatter', mode: 'lines', line: { color: '#54c8ff', width: 2.3 } },
          { x: tMs, y: recs.map((r) => r.motors[0].limit), name: 'Available Limit', type: 'scatter', mode: 'lines', line: { color: '#ff5263', width: 1.3, dash: 'dot' } },
          { x: tMs, y: recs.map((r) => r.motors[1].applied * 10), name: 'Wrist ×10', type: 'scatter', mode: 'lines', line: { color: '#ffb547', width: 1.8 } },
        ],
        layout: baseLayout(`Motor Shaft Torque (${windowMode === 'stroke' ? 'Stroke Window' : 'Full Window'})`, 'Time (ms)', 'Torque (N·m)'),
      };
    }

    if (subPlot === 'reactions') {
      return {
        data: [
          { x: tMs, y: recs.map((r) => Math.hypot(r.shoulderReaction[0], r.shoulderReaction[1])), name: 'Shoulder |F_sh| (N)', type: 'scatter', mode: 'lines', line: { color: '#54c8ff', width: 2.2 } },
          { x: tMs, y: recs.map((r) => Math.hypot(r.wristReaction[0], r.wristReaction[1])), name: 'Wrist |F_wr| (N)', type: 'scatter', mode: 'lines', line: { color: '#ffb547', width: 1.9 } },
        ],
        layout: baseLayout('Joint Bearing Reaction Forces', 'Time (ms)', 'Force (N)'),
      };
    }

    if (subPlot === 'contact') {
      return {
        data: [
          { x: tMs, y: recs.map((r) => r.force), name: 'Contact Force (N)', type: 'scatter', mode: 'lines', line: { color: '#c5f82a', width: 2 } },
          { x: tMs, y: recs.map((r) => r.normal), name: 'Normal Force (N)', type: 'scatter', mode: 'lines', line: { color: '#54c8ff', width: 1.8 } },
          { x: tMs, y: recs.map((r) => r.slip * 1000), name: 'Slip (mm/s)', type: 'scatter', mode: 'lines', yaxis: 'y2', line: { color: '#ff5263', width: 1.6 } },
        ],
        layout: baseLayout('Grip Retention Force & Slip Velocity', 'Time (ms)', 'Force (N)', true, 'Slip (mm/s)'),
      };
    }

    if (subPlot === 'torque_speed') {
      const m0 = simResult.stats[0];
      const spec = MOTOR_CATALOG[m0.model];
      const maxRpm = spec ? spec.maxRpm : Math.max(m0.maxRpmRating, 3000);
      const ratedRpm = spec ? spec.ratedRpm : maxRpm * 0.65;
      const peakT = spec ? spec.peakTorqueNm : simResult.p.peak;
      const ratedT = spec ? spec.ratedTorqueNm : m0.rated;
      return {
        data: [
          { x: [0, ratedRpm, maxRpm], y: [peakT, peakT, peakT * 0.55], name: `Peak (${m0.model})`, type: 'scatter', mode: 'lines', line: { color: '#ff5263', width: 2, dash: 'dash' } },
          { x: [0, ratedRpm, maxRpm], y: [ratedT, ratedT, ratedT * 0.65], name: 'Rated Continuous', type: 'scatter', mode: 'lines', line: { color: '#42d392', width: 2, dash: 'dot' } },
          { x: recs.map((r) => Math.abs(r.motors[0].rpm)), y: recs.map((r) => Math.abs(r.motors[0].applied)), name: 'Operating Path', type: 'scatter', mode: 'lines', line: { color: '#c5f82a', width: 2.4 } },
        ],
        layout: baseLayout(`Shoulder Torque-Speed Envelope (${m0.model})`, 'Motor Speed (RPM)', '|Torque| (N·m)', false),
      };
    }

    if (subPlot === 'power') {
      return {
        data: [
          { x: tMs, y: recs.map((r) => (r.motors[0].elecPower + r.motors[1].elecPower + r.motors[2].elecPower) / 1000), name: 'Electrical (kW)', type: 'scatter', mode: 'lines', line: { color: '#ff5263', width: 2 } },
          { x: tMs, y: recs.map((r) => (r.motors[0].power + r.motors[1].power + r.motors[2].power) / 1000), name: 'Mechanical (kW)', type: 'scatter', mode: 'lines', line: { color: '#54c8ff', width: 2.1 } },
        ],
        layout: baseLayout('Instantaneous Electrical vs Mechanical Power', 'Time (ms)', 'Power (kW)'),
      };
    }

    if (subPlot === 'current') {
      return {
        data: [
          { x: tMs, y: recs.map((r) => r.motors[0].current), name: 'Shoulder (A)', type: 'scatter', mode: 'lines', line: { color: '#54c8ff', width: 2 } },
          { x: tMs, y: recs.map((r) => r.motors[1].current), name: 'Wrist (A)', type: 'scatter', mode: 'lines', line: { color: '#ffb547', width: 2 } },
          { x: tMs, y: recs.map((r) => r.motors[2].current), name: 'Gate (A)', type: 'scatter', mode: 'lines', line: { color: '#c5f82a', width: 2 } },
        ],
        layout: baseLayout('Actuator Phase Currents', 'Time (ms)', 'Current (A)'),
      };
    }

    if (subPlot === 'winding_temp') {
      const sNames = simResult.stats.map((s) => `${s.name} (${s.model})`);
      const temps = simResult.stats.map((s) => s.temp);
      const coppers = simResult.stats.map((s) => s.copper);
      return {
        data: [
          { x: sNames, y: temps, name: 'Steady Winding Temp (°C)', type: 'bar', marker: { color: temps.map((t) => (t > 100 ? '#ff5263' : t > 75 ? '#ffb547' : '#42d392')) } },
          { x: sNames, y: coppers, name: 'Copper Loss / Delivery (J)', type: 'scatter', mode: 'markers+lines', yaxis: 'y2', marker: { size: 9, color: '#54c8ff' }, line: { color: '#54c8ff', width: 2 } },
        ],
        layout: baseLayout('Steady-State Winding Temperature & Copper Loss (ASSUMED RC)', 'Actuator', 'Temp (°C)', false, 'Copper Loss (J)'),
      };
    }

    if (subPlot === 'balance') {
      return {
        data: [
          { x: tMs, y: recs.map((r) => r.KE), name: 'Total KE', type: 'scatter', mode: 'lines', line: { color: '#54c8ff', width: 2.1 } },
          { x: tMs, y: recs.map((r) => r.PE), name: 'Grav PE', type: 'scatter', mode: 'lines', line: { color: '#42d392', width: 1.8 } },
          { x: tMs, y: recs.map((r) => r.ballTransKE + r.ballRotKE), name: 'Ball KE', type: 'scatter', mode: 'lines', line: { color: '#c5f82a', width: 2 } },
          { x: tMs, y: recs.map((r) => r.diss), name: 'Dissipation', type: 'scatter', mode: 'lines', line: { color: '#ff5263', width: 1.6 } },
        ],
        layout: baseLayout('Mechanical Energy Breakdown', 'Time (ms)', 'Energy (J)'),
      };
    }

    if (subPlot === 'residual') {
      const e0 = recs.length ? recs[0].E : 0;
      return {
        data: [
          { x: tMs, y: recs.map((r) => r.pin - (r.E - e0) - r.diss), name: 'Residual (J)', type: 'scatter', mode: 'lines', line: { color: '#42d392', width: 2 } },
        ],
        layout: baseLayout(`Work-Energy Residual (Final: ${simResult.energyResidualPct.toFixed(4)}%)`, 'Time (ms)', 'Residual (J)'),
      };
    }

    if (!monteCarlo) {
      return {
        data: [],
        layout: {
          ...baseLayout('No Matched Monte Carlo Attached', 'Run batch in Research workspace', 'Count', false),
          annotations: [{ text: 'Run a Monte Carlo experiment in Research mode matching this exact snapshot.', xref: 'paper', yref: 'paper', x: 0.5, y: 0.5, showarrow: false, font: { size: 12.5, color: textCol } }],
        },
      };
    }

    if (subPlot === 'mc_angle') {
      return {
        data: [{ x: monteCarlo.angleHistBins.map((b) => (b.x0 + b.x1) * 0.5), y: monteCarlo.angleHistBins.map((b) => b.count), name: 'Angle (deg)', type: 'bar', marker: { color: '#54c8ff' } }],
        layout: baseLayout(`Release Angle (n=${monteCarlo.completed}, Pass=${monteCarlo.passPct.toFixed(1)}%)`, 'Elevation (deg)', 'Deliveries', false),
      };
    }

    if (subPlot === 'mc_speed') {
      return {
        data: [{ x: monteCarlo.speedHistBins.map((b) => (b.x0 + b.x1) * 0.5), y: monteCarlo.speedHistBins.map((b) => b.count), name: 'Speed (km/h)', type: 'bar', marker: { color: '#c5f82a' } }],
        layout: baseLayout(`Release Speed (Mean=${monteCarlo.meanSpeedKmh.toFixed(2)} km/h)`, 'Speed (km/h)', 'Deliveries', false),
      };
    }

    const passPts = monteCarlo.points.filter((p) => p.pass && !p.retained);
    const failPts = monteCarlo.points.filter((p) => !p.pass && !p.retained);
    return {
      data: [
        { x: passPts.map((p) => p.x), y: passPts.map((p) => p.y), name: 'Pass', type: 'scatter', mode: 'markers', marker: { color: '#c5f82a', size: 5.5, opacity: 0.72 } },
        { x: failPts.map((p) => p.x), y: failPts.map((p) => p.y), name: 'Fail', type: 'scatter', mode: 'markers', marker: { color: '#ff5263', size: 5.5, opacity: 0.72 } },
        { x: [monteCarlo.targetX], y: [monteCarlo.targetY], name: 'Target', type: 'scatter', mode: 'markers', marker: { color: '#ffb547', size: 11, symbol: 'x' } },
      ],
      layout: baseLayout('2D Pitch Landing Dispersion', 'Down-Pitch X (m)', 'Lateral Y (m)', false),
    };
  }, [simResult, simTime, theme, subPlot, monteCarlo, windowMode]);

  useEffect(() => {
    const Plotly = getPlotly();
    if (!Plotly || !plotRef.current) return;
    const ro = new ResizeObserver(() => {
      if (plotRef.current) Plotly.Plots?.resize(plotRef.current);
    });
    ro.observe(plotRef.current);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const Plotly = getPlotly();
    if (!Plotly) return;
    if (plotRef.current) {
      Plotly.react(plotRef.current, plotSpec.data, plotSpec.layout, {
        responsive: true,
        displaylogo: false,
        modeBarButtonsToRemove: ['lasso2d', 'select2d'],
      });
    }
    if (fullscreen && fsPlotRef.current) {
      Plotly.react(fsPlotRef.current, plotSpec.data, plotSpec.layout, { responsive: true, displaylogo: false });
    }
  }, [plotSpec, fullscreen]);

  const exportPlotImage = (format: 'png' | 'svg') => {
    const Plotly = getPlotly();
    const el = fullscreen ? fsPlotRef.current : plotRef.current;
    if (!Plotly || !el) return;
    Plotly.downloadImage(el, {
      format,
      filename: `BowlingLab_V22_Config${simResult.configKey}_${subPlot}`,
      width: 1200,
      height: 620,
      scale: 2,
    });
  };

  const exportCsv = () => {
    const header = 'time_s,q0_rad,q1_rad,q2_rad,w0_rad_s,w1_rad_s,w2_rad_s,tau0_Nm,tau1_Nm,tau2_Nm,KE_J,PE_J,contact_N\n';
    const rows = simResult.records
      .map(
        (r) =>
          `${r.time.toFixed(6)},${r.q[0].toFixed(6)},${r.q[1].toFixed(6)},${r.q[2].toFixed(6)},` +
          `${r.w[0].toFixed(5)},${r.w[1].toFixed(5)},${r.w[2].toFixed(5)},` +
          `${r.tau[0].toFixed(4)},${r.tau[1].toFixed(4)},${r.tau[2].toFixed(4)},` +
          `${r.KE.toFixed(4)},${r.PE.toFixed(4)},${r.force.toFixed(4)}`
      )
      .join('\n');
    const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `BowlingLab_V22_Config${simResult.configKey}_telemetry.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '6px 12px',
          borderBottom: '1px solid var(--border)',
          background: 'var(--bg-charcoal)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div className="v20-nav">
            {(['kinematics', 'dynamics', 'electrical', 'energy', 'reliability'] as PlotGroup[]).map((g) => (
              <button
                key={g}
                className={`v20-nav-btn ${group === g ? 'active' : ''}`}
                style={{ padding: '4px 9px', fontSize: 11.5, textTransform: 'capitalize' }}
                onClick={() => handleGroupChange(g)}
              >
                {g}
              </button>
            ))}
          </div>
          <select
            aria-label="Select Telemetry Graph"
            className="v20-select"
            style={{ padding: '4px 8px', fontSize: 12 }}
            value={subPlot}
            onChange={(e) => setSubPlot(e.target.value)}
          >
            {SUBPLOTS[group].map((s) => (
              <option key={s.id} value={s.id}>{s.label}</option>
            ))}
          </select>
          <button
            className={`v20-btn v20-btn-sm ${windowMode === 'stroke' ? 'v20-btn-ice' : ''}`}
            title="Toggle zoomed Stroke Window (0–320 ms) vs Full Delivery"
            onClick={() => setWindowMode((w) => (w === 'stroke' ? 'full' : 'stroke'))}
          >
            {windowMode === 'stroke' ? 'Stroke Window' : 'Full Window'}
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button className="v20-btn v20-btn-sm" onClick={() => exportPlotImage('png')}>PNG</button>
          <button className="v20-btn v20-btn-sm" onClick={() => exportPlotImage('svg')}>SVG</button>
          <button className="v20-btn v20-btn-sm" onClick={exportCsv}>CSV</button>
          <button className="v20-btn v20-btn-sm v20-btn-ice" onClick={() => setFullscreen(true)}>Expand</button>
        </div>
      </div>

      <div ref={plotRef} style={{ width: '100%', height: heightPx, flex: 1, minHeight: 175 }} />

      {fullscreen && (
        <div className="v20-modal-backdrop" role="dialog" aria-modal="true" aria-label="Fullscreen Telemetry Graph">
          <div className="v20-modal" style={{ width: '94vw', height: '86vh' }}>
            <div className="v20-panel-hdr">
              <span>Telemetry Inspector — {SUBPLOTS[group].find((s) => s.id === subPlot)?.label}</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="v20-btn v20-btn-sm" onClick={() => exportPlotImage('png')}>PNG</button>
                <button className="v20-btn v20-btn-sm" onClick={() => exportPlotImage('svg')}>SVG</button>
                <button className="v20-btn v20-btn-sm v20-btn-bowl" style={{ padding: '4px 12px' }} onClick={() => setFullscreen(false)}>Close</button>
              </div>
            </div>
            <div ref={fsPlotRef} style={{ flex: 1, width: '100%', minHeight: 420 }} />
          </div>
        </div>
      )}
    </div>
  );
};
