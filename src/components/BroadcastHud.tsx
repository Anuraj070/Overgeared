// BowlingLab V22 — Event-Gated Broadcast Graphics Card (Engineering Edition)
// Strict Bug 2 Compliance:
//   - Explicit 8-state lifecycle: READY | RUNNING | PAUSED | COMPLETED | REPLAYING | REPLAY_PAUSED | MODIFIED | INVALID.
//   - Never displays RUNNING or IN PLAY when paused at t=0.
//   - Reveals actual speed/angle ONLY after release, bounce ONLY after contact, wicket ONLY after crossing/impact.
import React from 'react';
import type { DeliveryLifecycleState, DeliveryPresetId, SimulationResult } from '../types/domain';
import { CONFIG_META, DELIVERY_PRESETS } from '../physics/configs';

import { CONTROLLER_SPECS } from '../controllers/controllerModels';

interface BroadcastHudProps {
  deliveryNumber: number;
  deliveryId?: string;
  lifecycleState: DeliveryLifecycleState;
  presetId: DeliveryPresetId;
  simResult: SimulationResult;
  simTime: number;
  hasPlayed: boolean;
  isReplay?: boolean;
  simple?: boolean;
  compact?: boolean;
  onExitReplay?: () => void;
}

export const BroadcastHud: React.FC<BroadcastHudProps> = ({
  deliveryNumber,
  deliveryId,
  lifecycleState,
  presetId,
  simResult,
  simTime,
  hasPlayed,
  isReplay = false,
  simple = false,
  compact = false,
  onExitReplay,
}) => {
  const relTime = simResult.out?.time ?? Infinity;
  const bounceTime = simResult.bouncePoint?.t ?? Infinity;
  const crossTime = simResult.wicket.strikeTime ?? simResult.stumpPlaneCrossing?.t ?? Infinity;

  const released = hasPlayed && simTime >= relTime && simResult.out !== null;
  const bounced = hasPlayed && simTime >= bounceTime && simResult.bouncePoint !== null;
  const finished = hasPlayed && simTime >= crossTime;

  const speedLabel = released ? simResult.out!.speed.toFixed(1) : `${simResult.p.goal.toFixed(0)}`;
  const speedSub = released ? (isReplay ? 'REPLAY' : 'ACTUAL') : 'TARGET';
  const angleText = released ? `${simResult.out!.angle.toFixed(2)}°` : `${simResult.p.angle.toFixed(1)}° (plan)`;
  const bounceText = bounced ? `${simResult.bouncePoint!.x.toFixed(2)} m` : '—';
  const spinRpm = Math.round((Math.abs(simResult.p.spin) * 60) / (2 * Math.PI));

  // Never show "IN PLAY" when paused or sitting at t=0!
  const outcomeText = finished
    ? simResult.wicket.anyHit
      ? `HIT · ${simResult.wicket.stumpsHit.join('+').toUpperCase()}`
      : 'MISS'
    : lifecycleState === 'RUNNING'
      ? 'IN FLIGHT'
      : lifecycleState === 'REPLAYING'
        ? 'REPLAYING'
        : lifecycleState === 'REPLAY_PAUSED'
          ? 'PAUSED'
          : lifecycleState;

  const hdrLabel = isReplay
    ? compact
      ? `RPL #${deliveryNumber} · ${simResult.configKey}`
      : `REPLAY · BALL #${deliveryNumber}`
    : deliveryNumber === 0
      ? compact
        ? `NEXT #1 · CFG ${simResult.configKey}`
        : `READY · NEXT #1`
      : compact
        ? `BALL #${deliveryNumber} · CFG ${simResult.configKey}`
        : `BALL #${deliveryNumber}`;

  const ctrlShort = CONTROLLER_SPECS[simResult.controllerId]?.shortLabel ?? simResult.controllerId;

  const topBadgeText = isReplay
    ? lifecycleState === 'REPLAYING'
      ? compact ? 'REPLAY' : 'REPLAYING'
      : compact ? 'RPL PAUSED' : 'REPLAY PAUSED'
    : simResult.isLiteratureReference
      ? 'REF'
      : !released
        ? lifecycleState
        : simResult.acceptance.overallCombinedAcceptance
          ? 'MECH PASS'
          : 'MECH FAIL';

  if (simple) return (
    <div className="quick-score">
      <span>{speedSub}</span>
      <strong>{speedLabel} <small>km/h</small></strong>
      <span>{finished ? outcomeText : topBadgeText}</span>
    </div>
  );

  return (
    <div className="v20-broadcast-hud">
      <div className="v26-bc-hdr">
        <span className="v26-bc-hdr-label">
          {compact ? hdrLabel : `${hdrLabel} · CONFIG ${simResult.configKey}`}
        </span>
        <span
          className={
            isReplay
              ? 'v20-badge v20-badge-ice'
              : simResult.isLiteratureReference
                ? 'v20-badge v20-badge-warn'
                : !released
                  ? lifecycleState === 'INVALID'
                    ? 'v20-badge v20-badge-err'
                    : lifecycleState === 'MODIFIED'
                      ? 'v20-badge v20-badge-warn'
                      : 'v20-badge v20-badge-ice'
                  : simResult.acceptance.overallCombinedAcceptance
                    ? 'v20-badge v20-badge-ok'
                    : 'v20-badge v20-badge-err'
          }
        >
          {topBadgeText}
        </span>
      </div>
      <div className="mono" style={{ fontSize: 9.5, color: 'var(--text-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {compact ? ctrlShort : `${ctrlShort} (${simResult.controllerId})`}
      </div>

      {isReplay && deliveryId && (
        <div className="mono" style={{ fontSize: 10, color: 'var(--accent-ice)', marginTop: 2 }}>
          ID: {deliveryId}
        </div>
      )}

      <div className="v20-bc-hero">
        <div>
          <span className="v20-bc-speed">{speedLabel}</span>
          <span style={{ fontSize: 13, color: 'var(--text-secondary)', marginLeft: 5, fontWeight: 600 }}>km/h</span>
        </div>
        <span className={`v20-badge ${released ? 'v20-badge-lime' : 'v20-badge-neutral'}`}>{speedSub}</span>
      </div>

      <div style={{ fontSize: 12, color: 'var(--accent-ice)', fontWeight: 600, marginBottom: 8 }}>
        {DELIVERY_PRESETS[presetId]?.label ?? CONFIG_META[simResult.configKey].shortName}
      </div>

      <div className="v20-bc-grid">
        <div>
          <div className="v20-bc-cell-l">Elevation</div>
          <div className="v20-bc-cell-v">{angleText}</div>
        </div>
        <div>
          <div className="v20-bc-cell-l">Spin Rate</div>
          <div className="v20-bc-cell-v">{spinRpm} rpm</div>
        </div>
        <div>
          <div className="v20-bc-cell-l">Bounce Dist</div>
          <div className="v20-bc-cell-v">{bounceText}</div>
        </div>
        <div>
          <div className="v20-bc-cell-l">Wicket</div>
          <div
            className="v20-bc-cell-v"
            style={{
              color: !finished ? 'var(--text-secondary)' : simResult.wicket.anyHit ? 'var(--status-ok)' : 'var(--status-warn)',
            }}
          >
            {outcomeText}
          </div>
        </div>
      </div>

      <div style={{display:'flex', justifyContent:'space-between', gap:8, paddingTop:9, borderTop:'1px solid var(--border)', marginTop:8, fontSize:11}}>
        <span>Landing: {bounced ? (simResult.acceptance.landingAccurate ? 'ON TARGET' : 'OFF TARGET') : '—'}</span>
        <span style={{color:'var(--text-muted)'}} title="Analytical beam estimates only; external ANSYS FEA and physical hardware validation are pending">FEA pending</span>
      </div>
      {isReplay && onExitReplay && (
        <button
          className="v20-btn v20-btn-sm v20-btn-danger"
          style={{ width: '100%', marginTop: 10 }}
          onClick={onExitReplay}
        >
          Return to Live
        </button>
      )}
    </div>
  );
};
