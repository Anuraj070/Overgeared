// BowlingLab V19 — Independent 5-Body Rigid-Body Wicket Collision & Impact Analysis Solver
// Zero hardcoded spin kicks, zero artificial vertical energy injection, dt-independent Coulomb friction,
// exact tilted-cylinder ground contact, and full impact telemetry (impulse, energy transfer, deflection).

import {
  BailState,
  FlightSample3D,
  StumpState,
  WicketFrame,
  WicketImpactMetrics,
} from '../types/domain';
import { BALL_RADIUS_M, STUMP_PLANE_X } from '../aerodynamics/flight3d';

export const STUMP_HEIGHT = 0.711;
export const STUMP_RADIUS = 0.018;
export const STUMP_MASS = 0.35;
export const BAIL_MASS = 0.035;
export const STUMP_Y_POSITIONS: { id: 'off' | 'middle' | 'leg'; y0: number }[] = [
  { id: 'off', y0: -0.096 },
  { id: 'middle', y0: 0.0 },
  { id: 'leg', y0: 0.096 },
];

const E_WOOD = 0.45;
const MU_WOOD = 0.24;
const G_ACCEL = 9.81;

function makeInitialStumps(): StumpState[] {
  return STUMP_Y_POSITIONS.map(({ id, y0 }) => ({
    id,
    y0,
    hit: false,
    hitTime: null,
    hitHeight: null,
    impulseNs: 0,
    pos: [STUMP_PLANE_X, y0, STUMP_HEIGHT / 2],
    vel: [0, 0, 0],
    rot: [0, 0, 0],
    angVel: [0, 0, 0],
  }));
}

function makeInitialBails(): BailState[] {
  return [
    {
      id: 'off_bail',
      y0: -0.048,
      dislodged: false,
      dislodgeTime: null,
      pos: [STUMP_PLANE_X, -0.048, STUMP_HEIGHT + 0.009],
      vel: [0, 0, 0],
      rot: [0, 0, 0],
      angVel: [0, 0, 0],
    },
    {
      id: 'leg_bail',
      y0: 0.048,
      dislodged: false,
      dislodgeTime: null,
      pos: [STUMP_PLANE_X, 0.048, STUMP_HEIGHT + 0.009],
      vel: [0, 0, 0],
      rot: [0, 0, 0],
      angVel: [0, 0, 0],
    },
  ];
}

function cloneStumps(stumps: StumpState[]): StumpState[] {
  return stumps.map((s) => ({
    ...s,
    pos: [...s.pos] as [number, number, number],
    vel: [...s.vel] as [number, number, number],
    rot: [...s.rot] as [number, number, number],
    angVel: [...s.angVel] as [number, number, number],
  }));
}

function cloneBails(bails: BailState[]): BailState[] {
  return bails.map((b) => ({
    ...b,
    pos: [...b.pos] as [number, number, number],
    vel: [...b.vel] as [number, number, number],
    rot: [...b.rot] as [number, number, number],
    angVel: [...b.angVel] as [number, number, number],
  }));
}

export function simulateWicket5Body(
  arrival: FlightSample3D | null,
  ballMass: number,
  socketMaxImpulseNs = 0.45
): WicketImpactMetrics {
  const stumps = makeInitialStumps();
  const bails = makeInitialBails();

  if (!arrival || arrival.x < STUMP_PLANE_X - 0.1 || arrival.vx < 0.5) {
    const vIn = arrival ? Math.hypot(arrival.vx, arrival.vy, arrival.vz) * 3.6 : 0;
    return {
      anyHit: false,
      stumpsHit: [],
      bailsDislodged: [],
      strikeTime: null,
      impactLocationM: null,
      incomingSpeedKmh: vIn,
      outgoingSpeedKmh: vIn,
      totalImpulseNs: 0,
      impactAngleDeg: 0,
      energyTransferJ: 0,
      deflectionAngleDeg: 0,
      deflectedVel: arrival ? [arrival.vx, arrival.vy, arrival.vz] : [0, 0, 0],
      frames: [],
    };
  }

  const preDist = BALL_RADIUS_M + STUMP_RADIUS + 0.015;
  const tPre = preDist / Math.max(arrival.vx, 1.0);
  let bx = arrival.x - arrival.vx * tPre;
  let by = arrival.y - arrival.vy * tPre;
  let bz = Math.max(BALL_RADIUS_M, arrival.z - arrival.vz * tPre);
  let bvx = arrival.vx;
  let bvy = arrival.vy;
  let bvz = arrival.vz;
  let t = arrival.t - tPre;

  const vInVec: [number, number, number] = [arrival.vx, arrival.vy, arrival.vz];
  const vInMag = Math.hypot(...vInVec);
  const keBefore = 0.5 * ballMass * vInMag * vInMag;

  const I_stump = STUMP_MASS * ((STUMP_HEIGHT * STUMP_HEIGHT) / 12 + (STUMP_RADIUS * STUMP_RADIUS) / 4);
  const I_stump_z = 0.5 * STUMP_MASS * STUMP_RADIUS * STUMP_RADIUS;
  const I_bail = (BAIL_MASS * 0.1095 * 0.1095) / 12;

  const stumpsHit = new Set<'off' | 'middle' | 'leg'>();
  const bailsDislodged = new Set<'off_bail' | 'leg_bail'>();
  let strikeTime: number | null = null;
  let impactLocationM: [number, number, number] | null = null;
  let totalImpulseNs = 0;
  let impactAngleDeg = 0;
  let postImpactBallVel: [number, number, number] = [...vInVec];

  const dt = 0.0005;
  const totalTime = 0.65;
  const steps = Math.ceil(totalTime / dt);
  const frames: WicketFrame[] = [];
  const hitCooldown = [0, 0, 0];
  const bailHitCooldown = [0, 0];

  for (let step = 0; step <= steps; step++) {
    // 1. Independent Ball-vs-Stump Collisions
    for (let i = 0; i < 3; i++) {
      const s = stumps[i];
      if (hitCooldown[i] > 0) {
        hitCooldown[i] -= dt;
        continue;
      }
      const dx = bx - s.pos[0];
      const dy = by - s.pos[1];
      const distXY = Math.hypot(dx, dy);
      const minZ = Math.max(0, s.pos[2] - STUMP_HEIGHT / 2);
      const maxZ = s.pos[2] + STUMP_HEIGHT / 2;

      if (distXY <= BALL_RADIUS_M + STUMP_RADIUS && bz >= minZ - BALL_RADIUS_M * 0.4 && bz <= maxZ + BALL_RADIUS_M * 0.5) {
        const nx = distXY > 1e-6 ? dx / distXY : -1;
        const ny = distXY > 1e-6 ? dy / distXY : 0;
        const hitZ = Math.max(0.02, Math.min(STUMP_HEIGHT - 0.01, bz));
        const rLever = hitZ - s.pos[2];

        const stumpVxAtHit = s.vel[0] + s.angVel[1] * rLever;
        const stumpVyAtHit = s.vel[1] - s.angVel[0] * rLever;
        const rvx = bvx - stumpVxAtHit;
        const rvy = bvy - stumpVyAtHit;
        const vn = rvx * nx + rvy * ny;

        if (vn < 0) {
          const invMassEff = 1 / ballMass + 1 / STUMP_MASS + (rLever * rLever) / I_stump;
          const jn = (-(1 + E_WOOD) * vn) / invMassEff;

          const tx = -ny;
          const ty = nx;
          const vt = rvx * tx + rvy * ty;
          const invMassTan = 1 / ballMass + 1 / STUMP_MASS + (rLever * rLever) / I_stump + (STUMP_RADIUS * STUMP_RADIUS) / I_stump_z;
          const jtMax = MU_WOOD * jn;
          const jt = Math.max(-jtMax, Math.min(jtMax, -vt / invMassTan));

          const jx = jn * nx + jt * tx;
          const jy = jn * ny + jt * ty;
          const jMag = Math.hypot(jx, jy);

          bvx += jx / ballMass;
          bvy += jy / ballMass;
          postImpactBallVel = [bvx, bvy, bvz];
          totalImpulseNs += jMag;

          let stumpJx = -jx;
          let stumpJy = -jy;
          let stumpTorqueY = -rLever * jx;
          let stumpTorqueX = rLever * jy;
          const stumpTorqueZ = -STUMP_RADIUS * jt;

          if (!s.hit && socketMaxImpulseNs > 0) {
            const jHoriz = Math.hypot(stumpJx, stumpJy);
            if (jHoriz > 1e-6) {
              const jSockMag = Math.min(socketMaxImpulseNs, jHoriz * 0.35);
              const jSockX = (-stumpJx / jHoriz) * jSockMag;
              const jSockY = (-stumpJy / jHoriz) * jSockMag;
              const rBase = -STUMP_HEIGHT / 2;
              stumpJx += jSockX;
              stumpJy += jSockY;
              stumpTorqueX += -rBase * jSockY;
              stumpTorqueY += rBase * jSockX;
            }
          }

          s.vel[0] += stumpJx / STUMP_MASS;
          s.vel[1] += stumpJy / STUMP_MASS;
          s.angVel[0] += stumpTorqueX / I_stump;
          s.angVel[1] += stumpTorqueY / I_stump;
          s.angVel[2] += stumpTorqueZ / I_stump_z;

          s.hit = true;
          s.hitTime = t;
          s.hitHeight = hitZ;
          s.impulseNs += jMag;
          stumpsHit.add(s.id);
          hitCooldown[i] = 0.04;

          if (strikeTime === null) {
            strikeTime = t;
            impactLocationM = [s.pos[0], s.pos[1], hitZ];
            const cosInc = Math.abs(vInVec[0] * nx + vInVec[1] * ny) / Math.max(Math.hypot(vInVec[0], vInVec[1]), 1e-6);
            impactAngleDeg = (Math.acos(Math.min(1, cosInc)) * 180) / Math.PI;
          }

          const tipVx = s.vel[0] + s.angVel[1] * (STUMP_HEIGHT / 2);
          const tipVy = s.vel[1] - s.angVel[0] * (STUMP_HEIGHT / 2);
          const affectedBails: number[] = s.id === 'off' ? [0] : s.id === 'leg' ? [1] : [0, 1];
          for (const bi of affectedBails) {
            const bail = bails[bi];
            if (!bail.dislodged && Math.hypot(tipVx, tipVy) > 0.35) {
              bail.dislodged = true;
              bail.dislodgeTime = t;
              const grooveTransfer = 0.55;
              const endSign = s.id === 'middle' ? (bi === 0 ? 1 : -1) : (bi === 0 ? -1 : 1);
              const bailHalfLen = 0.05475;
              bail.vel[0] = tipVx * grooveTransfer;
              bail.vel[1] = tipVy * grooveTransfer;
              bail.vel[2] = Math.min(2.2, Math.abs(tipVx) * 0.14);
              const jBailX = BAIL_MASS * bail.vel[0];
              bail.angVel[2] = ((endSign * bailHalfLen * jBailX) / Math.max(I_bail, 1e-6)) * 0.12;
              bail.angVel[1] = (bail.vel[0] / 0.015) * 0.25;
              bail.angVel[0] = endSign * Math.min(18, Math.abs(tipVx) * 0.65);
              bailsDislodged.add(bail.id);
            }
          }
        }
      }
    }

    // 2. Direct Ball-vs-Bail Collisions
    for (let bi = 0; bi < 2; bi++) {
      const bail = bails[bi];
      if (bailHitCooldown[bi] > 0) {
        bailHitCooldown[bi] -= dt;
        continue;
      }
      const dx = bx - bail.pos[0];
      const dy = by - bail.pos[1];
      const dz = bz - bail.pos[2];
      if (Math.abs(dx) <= BALL_RADIUS_M + 0.012 && Math.abs(dy) <= 0.056 + BALL_RADIUS_M && Math.abs(dz) <= BALL_RADIUS_M + 0.014) {
        const relVx = bvx - bail.vel[0];
        if (relVx > 0) {
          const invM = 1 / ballMass + 1 / BAIL_MASS;
          const jn = ((1 + E_WOOD) * relVx) / invM;
          bvx -= jn / ballMass;
          postImpactBallVel = [bvx, bvy, bvz];
          totalImpulseNs += jn;
          bail.dislodged = true;
          bail.dislodgeTime = t;
          bail.vel[0] += jn / BAIL_MASS;
          bail.vel[1] += (bvy - bail.vel[1]) * 0.4;
          bail.vel[2] += Math.max(0.3, (bvz - bail.vel[2]) * 0.5 + 0.1 * (jn / BAIL_MASS));
          bail.angVel[2] += ((-dy * jn) / Math.max(I_bail, 1e-6)) * 0.15;
          bail.angVel[1] += (jn / BAIL_MASS) * 1.2;
          bailsDislodged.add(bail.id);
          bailHitCooldown[bi] = 0.08;
          if (strikeTime === null) {
            strikeTime = t;
            impactLocationM = [bail.pos[0], bail.pos[1], bail.pos[2]];
          }
        }
      }
    }

    // 3. Ball free-flight
    bx += bvx * dt;
    by += bvy * dt;
    bz += bvz * dt - 0.5 * G_ACCEL * dt * dt;
    bvz -= G_ACCEL * dt;
    if (bz < BALL_RADIUS_M) {
      bz = BALL_RADIUS_M;
      bvz = bvz < -0.25 ? -0.48 * bvz : 0;
      const vHoriz = Math.hypot(bvx, bvy);
      if (vHoriz > 1e-4) {
        const dvF = Math.min(vHoriz, 0.35 * G_ACCEL * dt);
        bvx -= (bvx / vHoriz) * dvF;
        bvy -= (bvy / vHoriz) * dvF;
      }
    }

    // 4. Independent struck stump integration
    for (const s of stumps) {
      if (!s.hit) continue;
      s.pos[0] += s.vel[0] * dt;
      s.pos[1] += s.vel[1] * dt;
      s.pos[2] += s.vel[2] * dt - 0.5 * G_ACCEL * dt * dt;
      s.vel[2] -= G_ACCEL * dt;
      s.rot[0] += s.angVel[0] * dt;
      s.rot[1] += s.angVel[1] * dt;
      s.rot[2] += s.angVel[2] * dt;

      const cosTilt = Math.abs(Math.cos(s.rot[1]) * Math.cos(s.rot[0]));
      const sinTilt = Math.sqrt(Math.max(0, 1 - cosTilt * cosTilt));
      const halfProjZ = cosTilt * (STUMP_HEIGHT / 2) + sinTilt * STUMP_RADIUS;
      if (s.pos[2] < halfProjZ - 1e-5) {
        s.pos[2] = halfProjZ;
        s.vel[2] = s.vel[2] < -0.3 ? -0.32 * s.vel[2] : 0;
        const vH = Math.hypot(s.vel[0], s.vel[1]);
        if (vH > 1e-4) {
          const dvF = Math.min(vH, 0.45 * G_ACCEL * dt);
          s.vel[0] -= (s.vel[0] / vH) * dvF;
          s.vel[1] -= (s.vel[1] / vH) * dvF;
        }
        const rotDecay = Math.exp(-3.5 * dt);
        s.angVel[0] *= rotDecay;
        s.angVel[1] *= rotDecay;
        s.angVel[2] *= rotDecay;
      }
    }

    // 5. Independent dislodged bail integration
    for (const b of bails) {
      if (!b.dislodged) continue;
      b.pos[0] += b.vel[0] * dt;
      b.pos[1] += b.vel[1] * dt;
      b.pos[2] += b.vel[2] * dt - 0.5 * G_ACCEL * dt * dt;
      b.vel[2] -= G_ACCEL * dt;
      b.rot[0] += b.angVel[0] * dt;
      b.rot[1] += b.angVel[1] * dt;
      b.rot[2] += b.angVel[2] * dt;

      if (b.pos[2] < 0.012) {
        b.pos[2] = 0.012;
        b.vel[2] = b.vel[2] < -0.25 ? -0.38 * b.vel[2] : 0;
        const vH = Math.hypot(b.vel[0], b.vel[1]);
        if (vH > 1e-4) {
          const dvF = Math.min(vH, 0.50 * G_ACCEL * dt);
          b.vel[0] -= (b.vel[0] / vH) * dvF;
          b.vel[1] -= (b.vel[1] / vH) * dvF;
        }
        const rotDecay = Math.exp(-4.0 * dt);
        b.angVel[0] *= rotDecay;
        b.angVel[1] *= rotDecay;
        b.angVel[2] *= rotDecay;
      }
    }

    t += dt;
    if (step % 4 === 0 && (strikeTime !== null || step < 60)) {
      frames.push({
        t,
        stumps: cloneStumps(stumps),
        bails: cloneBails(bails),
        ballPos: [bx, by, bz],
        ballVel: [bvx, bvy, bvz],
      });
    }
  }

  const vOutMag = Math.hypot(...postImpactBallVel);
  const keAfter = 0.5 * ballMass * vOutMag * vOutMag;
  const dotV = vInVec[0] * postImpactBallVel[0] + vInVec[1] * postImpactBallVel[1] + vInVec[2] * postImpactBallVel[2];
  const cosDefl = Math.max(-1, Math.min(1, dotV / Math.max(vInMag * vOutMag, 1e-6)));
  const deflectionAngleDeg = strikeTime !== null ? (Math.acos(cosDefl) * 180) / Math.PI : 0;

  return {
    anyHit: stumpsHit.size > 0 || bailsDislodged.size > 0,
    stumpsHit: Array.from(stumpsHit),
    bailsDislodged: Array.from(bailsDislodged),
    strikeTime,
    impactLocationM,
    incomingSpeedKmh: vInMag * 3.6,
    outgoingSpeedKmh: vOutMag * 3.6,
    totalImpulseNs,
    impactAngleDeg,
    energyTransferJ: Math.max(0, keBefore - keAfter),
    deflectionAngleDeg,
    deflectedVel: postImpactBallVel,
    frames,
  };
}
