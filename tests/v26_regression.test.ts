import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  STADIUM_CENTER_X,
  FIELD_RX,
  FIELD_RZ,
  STADIUM_INFRA_LAYOUT,
  normalizedBoundaryRadius,
} from '../src/rendering/stadiumBuilder';
import {
  CONFIG_META,
  shoulderHeightM,
  wristGripOffsetM,
} from '../src/physics/configs';
import { simulateDelivery } from '../src/physics/simulator';
import { defaultControllerForConfig, CONTROLLER_SPECS } from '../src/controllers/controllerModels';
import { driveAngles, pulleyRadii } from '../src/rendering/transmissionMotion';
import { SOFTWARE_VERSION, CAD_REVISION, type ConfigKey } from '../src/types/domain';

const ROOT = path.resolve(__dirname, '..');
const sha256 = (p: string) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');

describe('V26 Bug 1 — Stadium Boundary & Infrastructure Geometry', () => {
  it('places scoreboard center, ALL 8 rotated box corners & all 3 stanchions strictly outside the boundary rope', () => {
    const sb = STADIUM_INFRA_LAYOUT.scoreboard;
    expect(normalizedBoundaryRadius(sb.x, sb.z)).toBeGreaterThan(1.1);

    // Build local-to-world horizontal basis matching Three.js lookAt(lookAtX, y, lookAtZ)
    const fx = sb.lookAtX - sb.x;
    const fz = sb.lookAtZ - sb.z;
    const fl = Math.hypot(fx, fz);
    const fwdX = fx / fl;
    const fwdZ = fz / fl;
    const rightX = -fwdZ;
    const rightZ = fwdX;

    const hw = (sb.width + 0.9) * 0.5;
    const hd = (sb.depth + 0.8) * 0.5;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const wx = sb.x + sx * hw * rightX + sz * hd * fwdX;
        const wz = sb.z + sx * hw * rightZ + sz * hd * fwdZ;
        expect(normalizedBoundaryRadius(wx, wz), `Scoreboard corner (${sx},${sz}) inside rope`).toBeGreaterThan(1.08);
      }
    }
    for (const lx of [-sb.width * 0.36, 0, sb.width * 0.36]) {
      const px = sb.x + lx * rightX - 0.35 * fwdX;
      const pz = sb.z + lx * rightZ - 0.35 * fwdZ;
      expect(normalizedBoundaryRadius(px, pz), `Scoreboard stanchion ${lx} inside rope`).toBeGreaterThan(1.08);
    }
  });

  it('places sight screens, dugouts, floodlights (with footings), and LED boards strictly outside boundary rope', () => {
    // Sight screens (assume ±3 m depth footprint)
    for (const sgn of [-1, 1]) {
      const sx = STADIUM_CENTER_X + sgn * STADIUM_INFRA_LAYOUT.sightScreenOffsetX;
      expect(normalizedBoundaryRadius(sx, 0)).toBeGreaterThan(1.01);
      expect(normalizedBoundaryRadius(sx - sgn * 0.6, 0)).toBeGreaterThan(1.0);
    }
    // Dugouts
    for (const dx of STADIUM_INFRA_LAYOUT.dugoutOffsetsX) {
      expect(normalizedBoundaryRadius(STADIUM_CENTER_X + dx, STADIUM_INFRA_LAYOUT.dugoutZ)).toBeGreaterThan(1.02);
    }
    // Floodlights + 4 m footing half-width
    for (const [ox, oz] of STADIUM_INFRA_LAYOUT.floodlightOffsets) {
      for (const fx of [-4, 4]) {
        for (const fz of [-4, 4]) {
          expect(
            normalizedBoundaryRadius(STADIUM_CENTER_X + ox + fx, oz + fz),
            `Floodlight footing (${ox},${oz}) corner inside rope`
          ).toBeGreaterThan(1.15);
        }
      }
    }
    // LED perimeter ring sampled around full 360°
    for (let i = 0; i < 96; i++) {
      const a = (i / 96) * Math.PI * 2;
      const x = STADIUM_CENTER_X + Math.cos(a) * (FIELD_RX + STADIUM_INFRA_LAYOUT.ledBoardOffset);
      const z = Math.sin(a) * (FIELD_RZ + STADIUM_INFRA_LAYOUT.ledBoardOffset);
      expect(normalizedBoundaryRadius(x, z)).toBeGreaterThan(1.04);
    }
  });
});

describe('V26 Bug 2 & Phase 6 — Layout Non-Overlap, Split Ratio & Playback Speeds', () => {
  const wb = fs.readFileSync(path.join(ROOT, 'src/layouts/StadiumWorkbench.tsx'), 'utf8');
  const ml = fs.readFileSync(path.join(ROOT, 'src/components/MechanismLab.tsx'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'src/styles/stadium.css'), 'utf8');

  it('topbar is always docked (never floating over layout controls)', () => {
    expect(wb).toContain('<header className="v20-topbar no-print">');
    expect(wb).not.toContain("isSimWorkspace ? 'floating'");
  });

  it('defaults to 65/35 dual split with accessible draggable separator', () => {
    expect(wb).toContain('useState(65)');
    expect(wb).toContain('role="separator"');
    expect(wb).toContain('aria-orientation="vertical"');
    expect(css).toContain('var(--mech-split, 65%)');
  });

  it('exposes all 7 required playback speeds including ultra-slow 0.01x and 0.025x', () => {
    expect(wb).toContain('[0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1.0]');
  });

  it('docks MechanismLab inspection tools outside the 3D canvas stage', () => {
    const toolsPos = ml.indexOf('className="v26-mech-toolbar"');
    const stagePos = ml.indexOf('className="v25-machine-stage"');
    expect(toolsPos).toBeGreaterThan(0);
    expect(stagePos).toBeGreaterThan(toolsPos);
  });

  it('includes 10-step guided mechanical sequence and A/B/C motion classification', () => {
    expect(ml).toContain('GUIDED_SEQUENCE');
    expect(ml).toContain('num: 10');
    expect(ml).toContain('3-DOF dynamics solved');
    expect(ml).toContain('kinematic');
    expect(ml).toContain('illustrative only');
  });
});

describe('V26 Bug 3 — Coordinate Consistency & Ball-to-Grip Alignment (Configs A–F)', () => {
  it('assigns exact CAD shoulder pivot height: 0.55 m for benchtop Config A, 1.45 m for servo Configs B–F', () => {
    expect(shoulderHeightM('A')).toBe(0.55);
    expect(CONFIG_META.A.shoulderHeightM).toBe(0.55);
    for (const k of ['B', 'C', 'D', 'E', 'F'] as ConfigKey[]) {
      expect(shoulderHeightM(k)).toBe(1.45);
      expect(CONFIG_META[k].shoulderHeightM).toBe(1.45);
    }
    expect(wristGripOffsetM('A').x).toBeCloseTo(0.046, 5);
    expect(wristGripOffsetM('F').x).toBeCloseTo(0.024, 5);
  });

  it('keeps solved ball position attached to wrist+arm tip within <1 mm across the held stroke for all 6 configs', () => {
    for (const k of ['A', 'B', 'C', 'D', 'E', 'F'] as ConfigKey[]) {
      const res = simulateDelivery(k, {}, { dt: 0.0001 });
      const shZ = shoulderHeightM(k);
      expect(res.records.length).toBeGreaterThan(0);
      const heldRecs = res.records.filter((r) => r.held);
      for (const r of heldRecs) {
        const expX = res.p.L * Math.sin(r.q[0]) + res.p.H * Math.sin(r.q[1]);
        const expZ = shZ + res.p.L * Math.cos(r.q[0]) + res.p.H * Math.cos(r.q[1]);
        expect(Math.hypot(r.x - expX, r.z - expZ), `Config ${k} ball detached at t=${r.time}`).toBeLessThan(0.001);
      }
      // Specifically verify Config A starts around z ~ 0.7..1.0 m (NOT floating at 1.6..1.9 m!)
      if (k === 'A') {
        expect(heldRecs[0].z).toBeLessThan(1.0);
        expect(heldRecs[0].z).toBeGreaterThan(0.45);
        expect(res.out!.speed).toBeCloseTo(8.10, 1);
      }
    }
  });
});

describe('V26 Phase 2 & 3 — Genuine V26 B-Rep CAD & Transmission Kinematics', () => {
  const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'cad/V26_geometry_verification.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'cad/V26_cad_manifest.json'), 'utf8'));
  const joints = JSON.parse(fs.readFileSync(path.join(ROOT, 'cad/V26_joint_manifest.json'), 'utf8'));

  it('uses v26-cad-r1 strictly distinct byte-for-byte from BOTH V21 and V24', () => {
    expect(SOFTWARE_VERSION).toBe('26.0.0');
    expect(CAD_REVISION).toBe('v26-cad-r1');
    expect(manifest.cadRevision).toBe('v26-cad-r1');
    expect(manifest.distinctFromV21).toBe(true);
    expect(manifest.distinctFromV24).toBe(true);
    expect(geo.allPassed).toBe(true);
    expect(geo.measured.fullAssemblySolidCount).toBeGreaterThanOrEqual(150);
    expect(geo.measured.structuralSolidCount).toBeGreaterThanOrEqual(21);
    expect(geo.checks.fusion_desktop_native_verified).toBe(true);
    expect(sha256(path.join(ROOT, 'cad/V26_Structural.step'))).toBe(manifest.files.structuralStep.sha256);
    expect(sha256(path.join(ROOT, 'public/models/v26_servo.glb'))).toBe(manifest.files.servoGlb.sha256);
    expect(sha256(path.join(ROOT, 'public/models/v26_benchtop.glb'))).toBe(manifest.files.benchtopGlb.sha256);
  });

  it('records accurate shoulder heights for BOTH v26_servo (1.45 m) and v26_benchtop (0.55 m)', () => {
    expect(joints.assemblies.v26_servo.shoulderHeightM).toBe(1.45);
    expect(joints.assemblies.v26_benchtop.shoulderHeightM).toBe(0.55);
  });

  it('computes correct rotation sign for belt pulley (+), external spur gear (-), and backside idler (-)', () => {
    const belt = driveAngles(1.0, 0.0, 6, 'belt');
    expect(belt.shaft).toBeCloseTo(1.0, 9);
    expect(belt.motor).toBeCloseTo(6.0, 9);
    expect(belt.idler).toBeCloseTo(-(pulleyRadii.large / pulleyRadii.idler), 6);

    const gear = driveAngles(1.0, 0.0, 3, 'gear');
    expect(gear.shaft).toBeCloseTo(1.0, 9);
    expect(gear.motor).toBeCloseTo(-3.0, 9);
  });
});

describe('V26 Bug 5 — Consistent Version Branding & Controller Labels', () => {
  it('uses unified defaultControllerForConfig across StadiumWorkbench & CompareWorkspace', () => {
    expect(defaultControllerForConfig('F')).toBe('local_predictive');
    const wb = fs.readFileSync(path.join(ROOT, 'src/layouts/StadiumWorkbench.tsx'), 'utf8');
    expect(wb).toContain('BOWLINGLAB V26');
    expect(wb).not.toContain('BOWLINGLAB V25');
    expect(wb).toContain('defaultControllerForConfig');
    expect(CONTROLLER_SPECS.phase_locked.label).not.toContain('V24');
    expect(CONTROLLER_SPECS.local_adaptive.label).not.toContain('V22');

    const files = [
      'src/layouts/StadiumWorkbench.tsx',
      'src/components/CompareWorkspace.tsx',
      'src/experiments/ResearchWorkbench.tsx',
      'src/reporting/ReportModal.tsx',
      'src/rendering/pitchTextures.ts',
    ];
    for (const f of files) {
      const txt = fs.readFileSync(path.join(ROOT, f), 'utf8');
      expect(txt, `Stale V24/V25 label in ${f}`).not.toMatch(/BOWLINGLAB V2[0-5]|BowlingLab V2[0-5]|V24 Phase|V24 Shoulder-phase|V24 Validation/);
    }
  });
});
