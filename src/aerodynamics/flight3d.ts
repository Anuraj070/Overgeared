// BowlingLab V19 — Three-Dimensional Cricket Ball Aerodynamics & Pitch Contact
// Features:
//   - Relative airspeed v_rel = v_ball - v_wind (ambient headwind/tailwind & crosswind)
//   - Quadratic aerodynamic drag with documented ball surface condition factor
//   - 3D Magnus force F_M = 0.5 * rho * A * C_L_factor * R * (ω × v_rel)
//   - Documented empirical lateral seam swing (explicitly 0 when neutral)
//   - Configurable gravity (9.81 m/s² nominal; 0 for zero-gravity analytical tests)
//   - 3D rigid-sphere pitch restitution + Coulomb slip-spin impulse coupling
//   - Full 20.12 m MCC pitch (near stumps -0.974 m, release plane 0 m, batter stumps +19.146 m)

import { FlightSample3D, ReleaseEvent, SimulationParams } from '../types/domain';
import { clip } from '../dynamics/forwardDynamics';

export const STUMP_PLANE_X = 19.146; // Release-to-batter-stumps travel distance [m]
export const PITCH_LENGTH_M = 20.12; // Official MCC Law 6.1 wicket-to-wicket distance [m]
export const BALL_RADIUS_M = 0.036;  // Regulation 72 mm cricket ball radius [m]
const RHO_AIR = 1.2;                 // Standard air density [kg/m³]

export interface Flight3DOutput {
  samples: FlightSample3D[];
  predictedSamples: FlightSample3D[];
  bouncePoint: {
    t: number;
    x: number;
    y: number;
    z: number;
    speedKmh: number;
    postSpin: number;
  } | null;
  stumpPlaneCrossing: {
    t: number;
    x: number;
    y: number;
    z: number;
    speedKmh: number;
  } | null;
  endState: FlightSample3D | null;
}

function surfaceDragMultiplier(cond: SimulationParams['surfaceCondition']): { cdMult: number; swingMult: number } {
  switch (cond) {
    case 'new_shine':
      return { cdMult: 0.96, swingMult: 1.15 };
    case 'scuffed_old':
      return { cdMult: 1.08, swingMult: 0.65 };
    default:
      return { cdMult: 1.0, swingMult: 1.0 };
  }
}

export function integrateTrajectory3D(
  out: ReleaseEvent,
  p: SimulationParams,
  idealNoSpinDragOnly = false
): {
  samples: FlightSample3D[];
  bouncePoint: Flight3DOutput['bouncePoint'];
  stumpPlaneCrossing: Flight3DOutput['stumpPlaneCrossing'];
} {
  let x = out.x;
  let y = out.y;
  let z = out.z;
  let vx = out.vx;
  let vy = out.vy;
  let vz = out.vz;
  let t = out.time;
  let phi = out.phi;

  let wx = idealNoSpinDragOnly ? 0 : p.rifleSpin;
  let wy = idealNoSpinDragOnly ? 0 : out.spin;
  let wz = idealNoSpinDragOnly ? 0 : p.sidespin;

  const K = (0.5 * RHO_AIR * Math.PI * BALL_RADIUS_M * BALL_RADIUS_M) / p.ball;
  const surf = idealNoSpinDragOnly ? { cdMult: 1, swingMult: 0 } : surfaceDragMultiplier(p.surfaceCondition);
  const effCd = p.cd * surf.cdMult;
  const seamRad = (p.seamAngleDeg * Math.PI) / 180;
  const seamFactor = idealNoSpinDragOnly ? 0 : p.seamSwingCoeff * surf.swingMult * Math.sin(2 * seamRad);
  const wxAir = idealNoSpinDragOnly ? 0 : p.windX;
  const wyAir = idealNoSpinDragOnly ? 0 : p.windY;

  const samples: FlightSample3D[] = [
    { t, x, y, z, vx, vy, vz, wx, wy, wz, phi, speed: Math.hypot(vx, vy, vz), bounced: false },
  ];

  let bouncePoint: Flight3DOutput['bouncePoint'] = null;
  let stumpPlaneCrossing: Flight3DOutput['stumpPlaneCrossing'] = null;
  let hasBounced = false;

  for (let i = 0; i < 6500; i++) {
    let dt = 0.001;
    if (vx > 0 && x < STUMP_PLANE_X) {
      dt = Math.min(dt, (STUMP_PLANE_X - x) / vx);
    }

    // Relative velocity with respect to ambient air mass
    const vrx = vx - wxAir;
    const vry = vy - wyAir;
    const vrz = vz;
    const Vrel = Math.hypot(vrx, vry, vrz);

    // 1. Quadratic drag + gravity
    let ax = -K * effCd * Vrel * vrx;
    let ay = -K * effCd * Vrel * vry;
    let az = -p.gravity - K * effCd * Vrel * vrz;

    // 2. 3D Magnus force: K * lift * R * (ω × v_rel)
    if (!idealNoSpinDragOnly) {
      const mScale = K * p.lift * BALL_RADIUS_M;
      ax += mScale * (wy * vrz - wz * vry);
      ay += mScale * (wz * vrx - wx * vrz);
      az += mScale * (wx * vry - wy * vrx);

      // 3. Documented empirical lateral seam swing (strictly 0 when seamSwingCoeff = 0)
      if (!hasBounced && Math.abs(seamFactor) > 1e-6 && Vrel > 12) {
        const speedWindow = Math.exp(-(((Vrel - 33.5) / 14.0) ** 2));
        ay += K * seamFactor * speedWindow * Vrel * Vrel;
      }
    }

    // Locate ground contact within the step rather than moving below the surface,
    // and compute the impulse at that physical event time.
    const zTrial = z + vz * dt + 0.5 * az * dt * dt;
    if (z > BALL_RADIUS_M && zTrial < BALL_RADIUS_M && vz + az * dt < 0) {
      let lo = 0, hi = dt;
      for (let n = 0; n < 18; n++) {
        const mid = (lo + hi) / 2;
        if (z + vz * mid + 0.5 * az * mid * mid > BALL_RADIUS_M) lo = mid;
        else hi = mid;
      }
      dt = hi;
    }
    x += vx * dt + 0.5 * ax * dt * dt;
    y += vy * dt + 0.5 * ay * dt * dt;
    z += vz * dt + 0.5 * az * dt * dt;
    vx += ax * dt;
    vy += ay * dt;
    vz += az * dt;
    t += dt;

    const decay = Math.exp(-0.035 * dt);
    wx *= decay;
    wy *= decay;
    wz *= decay;
    phi += wy * dt;

    // 3D Pitch Contact & Frictional Slip-Spin Impulse
    const hit = z <= BALL_RADIUS_M + 1e-9 && vz < 0;
    if (hit) {
      const dvN = -(1 + p.cor) * vz;
      const effectiveWx = wx + 0.45 * wz;
      const vSlipX = vx - BALL_RADIUS_M * wy;
      const vSlipY = vy + BALL_RADIUS_M * effectiveWx;
      const vSlipMag = Math.hypot(vSlipX, vSlipY);

      if (vSlipMag > 1e-9) {
        const jMax = p.mu * dvN;
        const jReq = vSlipMag / 3.5;
        const jMag = clip(jReq, 0, jMax);
        const jx = (-vSlipX / vSlipMag) * jMag;
        const jy = (-vSlipY / vSlipMag) * jMag;

        vx += jx;
        vy += jy;
        wy -= jx / 0.0144;
        wx += jy / 0.0144;
        wz *= 0.82;
      }

      z = BALL_RADIUS_M;
      vz = vz < -0.2 ? -p.cor * vz : 0;
      if (vz === 0) {
        vx *= 0.998;
        vy *= 0.998;
        wy *= 0.998;
      }

      if (!hasBounced) {
        hasBounced = true;
        bouncePoint = {
          t, x, y, z,
          speedKmh: Math.hypot(vx, vy, vz) * 3.6,
          postSpin: wy,
        };
      }
    }

    const reachedStumps = x >= STUMP_PLANE_X - 1e-7;
    const stopped = x < -1.0 || (p.gravity > 0 && z <= BALL_RADIUS_M + 1e-5 && Math.hypot(vx, vy, vz) < 0.12);

    if (reachedStumps && !stumpPlaneCrossing) {
      stumpPlaneCrossing = { t, x, y, z, speedKmh: Math.hypot(vx, vy, vz) * 3.6 };
    }

    if (i % 2 === 0 || hit || reachedStumps || stopped) {
      samples.push({ t, x, y, z, vx, vy, vz, wx, wy, wz, phi, speed: Math.hypot(vx, vy, vz), bounced: hasBounced });
    }

    if (reachedStumps || stopped) break;
  }

  return { samples, bouncePoint, stumpPlaneCrossing };
}

export function simulateFlight3D(out: ReleaseEvent | null, p: SimulationParams): Flight3DOutput {
  if (!out) {
    return { samples: [], predictedSamples: [], bouncePoint: null, stumpPlaneCrossing: null, endState: null };
  }

  const actual = integrateTrajectory3D(out, p, false);

  const vNom = p.goal / 3.6;
  const angRad = (p.angle * Math.PI) / 180;
  const yawRad = (p.aimYawDeg * Math.PI) / 180;
  const idealRelease: ReleaseEvent = {
    ...out,
    x: out.intendedX,
    y: 0,
    z: out.intendedZ,
    vx: vNom * Math.cos(angRad) * Math.cos(yawRad),
    vy: vNom * Math.cos(angRad) * Math.sin(yawRad),
    vz: vNom * Math.sin(angRad),
    spin: p.spin,
  };
  const predicted = integrateTrajectory3D(
    idealRelease,
    { ...p, seamSwingCoeff: 0, sidespin: 0, rifleSpin: 0, windX: 0, windY: 0 },
    true
  );

  return {
    samples: actual.samples,
    predictedSamples: predicted.samples,
    bouncePoint: actual.bouncePoint,
    stumpPlaneCrossing: actual.stumpPlaneCrossing,
    endState: actual.samples.length ? actual.samples[actual.samples.length - 1] : null,
  };
}
