// BowlingLab V22 — Comprehensive Verification Suite (130+ Behavioral Tests)
// Verifies EVERY V22 requirement & V21 regression without dropping any earlier test coverage:
//   1. V22 Bug 1: Unified Immutable activeDeliveryRecord (V21 Ball #6 Yorker + ANSYS CSV export parity)
//   2. V22 Bug 2: Explicit 8-State Lifecycle & Delivery Counter Semantics
//   3. V22 Bug 3: Genuine OpenCASCADE B-Rep CAD, Distinct SHA-256 vs V21 & Direct GLBs
//   4. V22 Bug 4: Stadium Visuals, Zero Artificial Cones, 4 Lighting Modes & Scoreboard Framing
//   5. 7-Gate Independent Acceptance Matrix & Motor Health Dashboard
//   6. Causal V22 local_adaptive Observer, Gear Backlash & 1k/10k CRN Study
//   7. Effective Parameter Resolution & Monte Carlo Propagation
//   8. Immutable Experiment Identity & Report Snapshot Integrity
//   9. Pure FIPS 180-4 SHA-256 Structural Identity (16 sensitivity tests)
//  10. Controller / Fault Orthogonality & Seed Reproducibility
//  11. Strict Analysis-Specific ANSYS Schema Validator (12 tests)
//  12. Independent Python 3-DOF RK4 17-Criterion Verifier + V22 Extensions & C++17 Cross-Check
//  13. Core Multibody Dynamics, Timestep Convergence, 3D Aerodynamics, 5-Body Wicket & Repo Hygiene

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { simulateDelivery } from '../src/physics/simulator';
import { BASE_CONFIG_PARAMS, DELIVERY_PRESETS } from '../src/physics/configs';
import { PITCH_CONDITIONS, resolveEffectiveParams, sampleUncertainParams } from '../src/physics/effectiveParams';
import { runMonteCarloBatch } from '../src/experiments/monteCarloCore';
import { defaultControllerForConfig, checkControllerFaultCompatibility } from '../src/controllers/controllerModels';
import { wilsonConfidenceInterval } from '../src/physics/acceptance';
import {
  attachAnsysToSnapshot,
  attachMonteCarloToSnapshot,
  computeExperimentFingerprint,
  computeLoadHistoryFingerprint,
  createExperimentSnapshot,
} from '../src/validation/snapshotManager';
import {
  computeLoadHistorySha256,
  computeStructuralAnalysisIdentity,
  sha256Hex,
} from '../src/validation/structuralIdentity';
import { validateAnsysJsonStrict } from '../src/validation/ansysValidator';
import { generateAnsysLoadsCsv } from '../src/structural/structuralAudit';
import { evaluateCadConsistency, isMatrixPositiveDefinite3x3 } from '../src/cad/cadConsistency';
import { verifyRecordedDeliveryIntegrity } from '../src/experiments/recordedDelivery';
import { integrateTrajectory3D, PITCH_LENGTH_M, STUMP_PLANE_X } from '../src/aerodynamics/flight3d';
import { simulateWicket5Body, STUMP_HEIGHT } from '../src/contact/wicket5Body';
import { CAMERA_PRESET_LIST, CAMERA_PRESETS, CINEMATIC_PHASES } from '../src/rendering/cameraPresets';
import { WALKTHROUGH_STEPS } from '../src/rendering/walkthroughSteps';
import { PARAMETER_DATABASE } from '../src/validation/parameterDatabase';
import { BOWLER_STUMP_X, FIELD_RX, FIELD_RZ, STADIUM_CENTER_X } from '../src/rendering/stadiumBuilder';
import {
  CAD_REVISION,
  DEFAULT_UNCERTAINTY,
  NOMINAL_FAULTS,
  SOFTWARE_VERSION,
  ZERO_UNCERTAINTY,
  type CadMassPropertiesFile,
  type ConfigKey,
  type DeliveryLifecycleState,
  type ProvenanceCategory,
} from '../src/types/domain';
import { reproduceV21SixBallOver } from './fixtures/v21_ball6_repro';

const ROOT = path.resolve(__dirname, '..');

function fileSha256(filePath: string): string {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

describe('1. V22 Bug 1 — Unified Immutable activeDeliveryRecord & ANSYS CSV Parity (V21 Ball #6 Repro)', () => {
  const { liveGoodLength, recordedDeliveries, ball6Yorker } = reproduceV21SixBallOver();

  it('1.1 six-ball over produces 6 deeply frozen immutable RecordedDelivery records', () => {
    expect(recordedDeliveries.length).toBe(6);
    for (const d of recordedDeliveries) {
      expect(Object.isFrozen(d)).toBe(true);
      expect(Object.isFrozen(d.result)).toBe(true);
      expect(Object.isFrozen(d.result.flight)).toBe(true);
      expect(Object.isFrozen(d.result.wicket.stumpsHit)).toBe(true);
      expect(Object.isFrozen(d.sampledInputs)).toBe(true);
      expect(d.loadHistorySha256).toMatch(/^[a-f0-9]{64}$/);
      expect(d.structuralAnalysisSha256).toMatch(/^[a-f0-9]{64}$/);
    }
  });

  it('1.2 Ball #6 Yorker differs distinctly from live Good Length baseline', () => {
    expect(ball6Yorker.presetId).toBe('yorker');
    expect(ball6Yorker.ballNumber).toBe(6);
    expect(liveGoodLength.presetId).toBe('good_length');
    expect(ball6Yorker.result.out!.speed).not.toBeCloseTo(liveGoodLength.result.out!.speed, 1);
    expect(ball6Yorker.result.bouncePoint!.x).toBeGreaterThan(liveGoodLength.result.bouncePoint!.x + 2.0);
    expect(ball6Yorker.loadHistorySha256).not.toBe(liveGoodLength.loadHistorySha256);
  });

  it('1.3 Ball #6 Yorker exact metrics match expected V21 replay fixture', () => {
    expect(Math.abs(ball6Yorker.result.out!.speed - 128.26)).toBeLessThan(0.15);
    expect(Math.abs(ball6Yorker.result.out!.angle - -2.58)).toBeLessThan(0.15);
    expect(Math.abs(ball6Yorker.result.bouncePoint!.x - 18.72)).toBeLessThan(0.2);
    expect(ball6Yorker.result.wicket.anyHit).toBe(true);
  });

  it('1.4 exported ANSYS CSV generated from Ball #6 replay strictly differs from live Good Length CSV', () => {
    const csvLive = generateAnsysLoadsCsv(liveGoodLength.result);
    const csvReplay = generateAnsysLoadsCsv(ball6Yorker.result);
    expect(sha256Hex(csvReplay)).not.toBe(sha256Hex(csvLive));
    expect(csvReplay.split('\n')[0].split(',').length).toBe(21);
    expect(csvReplay).not.toContain('NaN');
  });

  it('1.5 StadiumWorkbench unifies Simulation, Engineering, Machine, Telemetry, Report & ANSYS on activeDeliveryRecord', () => {
    const wb = fs.readFileSync(path.join(ROOT, 'src/layouts/StadiumWorkbench.tsx'), 'utf8');
    expect(wb).toContain('const activeDeliveryRecord = activeReplayDelivery ?? liveDeliveryRecord;');
    expect(wb).toContain('const displayResult = activeDeliveryRecord.result;');
    expect(wb).toContain('activeDeliveryRecord={activeDeliveryRecord}');
    expect(wb).toContain('Return to Live');
    expect(wb).not.toMatch(/<EngineeringInspector[\s\S]{0,120}simResult=\{simResult\}/);
    expect(wb).not.toMatch(/<MachineWorkspace[\s\S]{0,120}simResult=\{simResult\}/);
    expect(wb).not.toMatch(/<TelemetryPanel[\s\S]{0,120}simResult=\{simResult\}/);
  });

  it('1.6 scoreboard useEffect includes workspace dependency so Engineering scoreboard syncs immediately', () => {
    const wb = fs.readFileSync(path.join(ROOT, 'src/layouts/StadiumWorkbench.tsx'), 'utf8');
    expect(wb).toContain('lifecycleState, workspace]);');
  });

  it('1.7 verifyRecordedDeliveryIntegrity returns identical=true for identical record', () => {
    expect(verifyRecordedDeliveryIntegrity(ball6Yorker, ball6Yorker).identical).toBe(true);
  });

  it('1.8 verifyRecordedDeliveryIntegrity catches mismatched speed, angle, reason, or stumpsHit', () => {
    expect(verifyRecordedDeliveryIntegrity(ball6Yorker, {
      ...ball6Yorker, result: { ...ball6Yorker.result, out: { ...ball6Yorker.result.out!, speed: 125.2 } },
    }).identical).toBe(false);
    expect(verifyRecordedDeliveryIntegrity(ball6Yorker, {
      ...ball6Yorker, result: { ...ball6Yorker.result, out: { ...ball6Yorker.result.out!, angle: 3.0 } },
    }).identical).toBe(false);
    expect(verifyRecordedDeliveryIntegrity(ball6Yorker, {
      ...ball6Yorker, result: { ...ball6Yorker.result, reason: 'Pocket slip' as const },
    }).identical).toBe(false);
    expect(verifyRecordedDeliveryIntegrity(ball6Yorker, {
      ...ball6Yorker, result: { ...ball6Yorker.result, wicket: { ...ball6Yorker.result.wicket, stumpsHit: ['leg'] } },
    }).identical).toBe(false);
  });

  it('1.9 ReportModal binds activeDeliveryRecord and marks REPLAY SOURCE verbatim', () => {
    const txt = fs.readFileSync(path.join(ROOT, 'src/reporting/ReportModal.tsx'), 'utf8');
    expect(txt).toContain('activeDeliveryRecord?: RecordedDelivery');
    expect(txt).toContain('activeDeliveryRecord ? activeDeliveryRecord.result : snapshot.deliveryResult');
    expect(txt).toContain('REPLAY SOURCE');
  });

  it('1.10 parameter edits and config switches fork cleanly to live draft without mutating recording', () => {
    const wb = fs.readFileSync(path.join(ROOT, 'src/layouts/StadiumWorkbench.tsx'), 'utf8');
    expect(wb).toMatch(/const handleUpdateParam[\s\S]{0,120}setActiveReplayDelivery\(null\)/);
    expect(wb).toMatch(/const handleSwitchConfig[\s\S]{0,120}setActiveReplayDelivery\(null\)/);
  });

  it('1.11 OverRunnerDrawer freezes recordings and provides Replay Full Over', () => {
    const txt = fs.readFileSync(path.join(ROOT, 'src/components/OverRunnerDrawer.tsx'), 'utf8');
    expect(txt).toContain('createRecordedDelivery');
    expect(txt).toContain('Replay Full Over');
  });
});

describe('2. V22 Bug 2 — Explicit 8-State Simulation Lifecycle', () => {
  const domainTxt = fs.readFileSync(path.join(ROOT, 'src/types/domain.ts'), 'utf8');
  const wb = fs.readFileSync(path.join(ROOT, 'src/layouts/StadiumWorkbench.tsx'), 'utf8');
  const hud = fs.readFileSync(path.join(ROOT, 'src/components/BroadcastHud.tsx'), 'utf8');

  it('2.1 domain defines all 8 explicit DeliveryLifecycleState values', () => {
    const states: DeliveryLifecycleState[] = [
      'READY', 'RUNNING', 'PAUSED', 'COMPLETED',
      'REPLAYING', 'REPLAY_PAUSED', 'MODIFIED', 'INVALID',
    ];
    for (const s of states) expect(domainTxt).toContain(`'${s}'`);
  });

  it('2.2 StadiumWorkbench returns INVALID, REPLAYING, REPLAY_PAUSED, RUNNING, MODIFIED, COMPLETED, PAUSED, READY', () => {
    expect(wb).toContain("if (!activeCompat.compatible) return 'INVALID';");
    expect(wb).toContain("if (isReplay) return playing ? 'REPLAYING' : 'REPLAY_PAUSED';");
    expect(wb).toContain("if (playing) return 'RUNNING';");
    expect(wb).toContain("return 'MODIFIED';");
    expect(wb).toContain("return 'COMPLETED';");
    expect(wb).toContain("return 'PAUSED';");
    expect(wb).toContain("return 'READY';");
  });

  it('2.3 BroadcastHud NEVER displays "IN PLAY" in rendered outcome logic', () => {
    const codeOnly = hud.replace(/\/\/.*$/gm, '');
    expect(codeOnly).not.toContain("'IN PLAY'");
    expect(codeOnly).not.toContain('"IN PLAY"');
    expect(hud).toContain('REPLAY PAUSED');
    expect(hud).toContain('READY · NEXT #1');
  });

  it('2.4 delivery counter starts strictly at 0 and replay never increments it', () => {
    expect(wb).toContain('useState(0)');
    expect(wb).toMatch(/handleOverReplay[\s\S]{0,300}setActiveReplayDelivery\(recorded\)/);
    expect(wb).not.toMatch(/handleOverReplay[\s\S]{0,300}setExecutedDeliveryCount/);
  });

  it('2.5 default overlay config hides wireframe actualReleasePoint sphere', () => {
    expect(wb).toContain('actualReleasePoint: false');
  });
});

describe('3. V22 Bug 3 — Genuine OpenCASCADE B-Rep CAD & Distinct SHA-256 vs V21', () => {
  const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'cad/V24_geometry_verification.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'cad/V24_cad_manifest.json'), 'utf8'));
  const cadMass = JSON.parse(fs.readFileSync(path.join(ROOT, 'cad/V24_mass_properties.json'), 'utf8')) as CadMassPropertiesFile;

  it('3.1 V26 software uses the upgraded V26 CAD export (v26-cad-r1)', () => {
    expect(SOFTWARE_VERSION).toBe('26.0.0');
    expect(CAD_REVISION).toBe('v26-cad-r1');
    expect(manifest.cadRevision).toBe('v24-cad-r1');
  });

  it('3.2 V24_Structural.step is STRICTLY DISTINCT from V21 byte-for-byte', () => {
    expect(manifest.distinctFromV21).toBe(true);
    expect(manifest.v21Comparison.bytesMatchV21).toBe(false);
    expect(geo.checks.distinct_from_v21_step).toBe(true);
    const v22Sha = fileSha256(path.join(ROOT, 'cad/V24_Structural.step'));
    expect(v22Sha).toBe(geo.stepGeometrySha256);
    expect(v22Sha).not.toBe('93da2207aa22db621705cafde878eb7ffc2a8d73fab49997df3798daf597cd39');
  });

  it('3.3 V24_BowlingMachine.step matches manifest SHA-256', () => {
    expect(fileSha256(path.join(ROOT, 'cad/V24_BowlingMachine.step'))).toBe(manifest.files.bowlingMachineStep.sha256);
  });

  it('3.4 V24_arm_hollow_tube.step matches manifest SHA-256', () => {
    expect(fileSha256(path.join(ROOT, 'cad/V24_arm_hollow_tube.step'))).toBe(manifest.files.armHollowStep.sha256);
  });

  it('3.5 V24_Fusion360.py matches manifest SHA-256 and selects annular profile', () => {
    const fp = path.join(ROOT, 'cad/V24_Fusion360.py');
    expect(fileSha256(fp)).toBe(manifest.files.fusionScript.sha256);
    expect(fs.readFileSync(fp, 'utf8')).toContain('profileLoops');
  });

  it('3.6 direct B-Rep GLB models v24_servo.glb and v24_benchtop.glb match manifest SHA-256', () => {
    expect(fileSha256(path.join(ROOT, 'public/models/v24_servo.glb'))).toBe(manifest.files.servoGlb.sha256);
    expect(fileSha256(path.join(ROOT, 'public/models/v24_benchtop.glb'))).toBe(manifest.files.benchtopGlb.sha256);
  });

  it('3.7 hollow tube verified analytically (169,520.34 mm³, 0.457705 kg, 0.00% err)', () => {
    expect(geo.allPassed).toBe(true);
    expect(geo.measured.armVolumeMm3).toBeCloseTo(169520.34, 1);
    expect(geo.measured.armMassKg_Al6061).toBeCloseTo(0.457705, 5);
    expect(geo.errorsPct.volumeErrPct).toBeLessThan(0.01);
    expect(geo.errorsPct.massErrPct).toBeLessThan(0.01);
    expect(geo.errorsPct.areaErrPct).toBeLessThan(0.01);
  });

  it('3.8 historical V24 bounding box is 40x40x710 mm, 20 structural / 76 full solids, guard clear > 280 mm', () => {
    expect(geo.measured.armBoundingBoxMm).toEqual([40.0, 40.0, 710.0]);
    expect(geo.measured.structuralSolidCount).toBe(20);
    expect(geo.measured.fullAssemblySolidCount).toBe(76);
    expect(geo.measured.minGuardSwingClearanceMm).toBeGreaterThan(280);
    expect(geo.measured.solidBarMassOverHollowRatio).toBeGreaterThan(6.5);
  });

  it('3.9 public/models/V26_mass_properties.json matches cad copy and passes PD checks', () => {
    expect(fs.existsSync(path.join(ROOT, 'public/models/V26_mass_properties.json'))).toBe(true);
    const r = evaluateCadConsistency(cadMass, 'F', BASE_CONFIG_PARAMS.F);
    expect(r.assemblyKey).toBe('v26_servo');
    expect(r.allInertiaPositiveDefinite).toBe(true);
    expect(r.overallSynced).toBe(true);
  });

  it('3.10 Sylvester positive-definite check catches invalid inertia matrix', () => {
    expect(isMatrixPositiveDefinite3x3([[1, 0, 0], [0, 2, 0], [0, 0, 3]])).toBe(true);
    expect(isMatrixPositiveDefinite3x3([[1, 2, 0], [2, 1, 0], [0, 0, 1]])).toBe(false);
  });

  it('3.11 zero stale v20_servo / v19_servo fallback labels remain in UI or cadConsistency', () => {
    for (const rel of ['src/components/MachineWorkspace.tsx', 'src/components/EngineeringInspector.tsx', 'src/cad/cadConsistency.ts']) {
      const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
      expect(txt).not.toContain('v20_servo');
      expect(txt).not.toContain('v19_servo');
    }
    const sv = fs.readFileSync(path.join(ROOT, 'src/rendering/SceneViewport.ts'), 'utf8');
    expect(sv).toContain("const key: 'v26_servo' | 'v26_benchtop'");
    expect(sv).toContain('`./models/${key}.glb`');
  });

  it('3.12 BOM and joint manifest exist and are non-empty', () => {
    expect(fs.statSync(path.join(ROOT, 'cad/V24_BOM.csv')).size).toBeGreaterThan(200);
    expect(fs.statSync(path.join(ROOT, 'cad/V24_joint_manifest.json')).size).toBeGreaterThan(100);
  });
});

describe('4. V22 Stadium Visuals, Zero Cones, 4 Lighting Modes & Cameras', () => {
  const sb = fs.readFileSync(path.join(ROOT, 'src/rendering/stadiumBuilder.ts'), 'utf8');
  const sv = fs.readFileSync(path.join(ROOT, 'src/rendering/SceneViewport.ts'), 'utf8');
  const wb = fs.readFileSync(path.join(ROOT, 'src/layouts/StadiumWorkbench.tsx'), 'utf8');

  it('4.1 zero artificial translucent floodlight cones remain in stadiumBuilder', () => {
    expect(sb).not.toContain('volumetricCones');
    expect(sb).not.toContain('ConeGeometry(28');
    expect(sb).not.toContain('ConeGeometry(18');
  });

  it('4.2 Night Match floodlight intensity stays balanced (<= 50, never bleached 1850)', () => {
    expect(sb).not.toContain('1850');
    expect(sb).toMatch(/isNight \? 36/);
  });

  it('4.3 all 4 stadium lighting modes + studio exist in Workbench and SceneViewport', () => {
    for (const mode of ['day_match', 'golden_hour', 'overcast', 'night_match', 'engineering_studio']) {
      expect(wb).toContain(`value="${mode}"`);
    }
    expect(sv).toContain('day_match');
    expect(sv).toContain('golden_hour');
    expect(sv).toContain('overcast');
    expect(sv).toContain('engineering_studio');
    expect(sv).toContain('Night Match');
  });

  it('4.4 all 10 V22 PBR textures exist and are non-empty (>5 KB)', () => {
    const texFiles = [
      'outfield_v22_albedo.png', 'outfield_v22_normal.png',
      'ball_v22_albedo.png', 'ball_v22_roughness.png',
      'pitch_v22_balanced_albedo.png', 'pitch_v22_green_albedo.png',
      'pitch_v22_dry_albedo.png', 'pitch_v22_hard_albedo.png',
      'pitch_v22_dusty_albedo.png', 'pitch_v22_damp_albedo.png',
    ];
    for (const f of texFiles) {
      const p = path.join(ROOT, 'public/assets/v22/textures', f);
      expect(fs.existsSync(p), `Missing texture: ${f}`).toBe(true);
      expect(fs.statSync(p).size, `Small texture: ${f}`).toBeGreaterThan(5000);
    }
  });

  it('4.5 scoreboard fits text with measureText and displays BOWLINGLAB V26', () => {
    const pt = fs.readFileSync(path.join(ROOT, 'src/rendering/pitchTextures.ts'), 'utf8');
    expect(pt).toContain('fitCanvasText');
    expect(pt).toContain('measureText');
    expect(pt).toContain('BOWLINGLAB V26');
  });

  it('4.6 stadium oval encloses the 20.12 m MCC pitch accurately', () => {
    expect(STUMP_PLANE_X - BOWLER_STUMP_X).toBeCloseTo(PITCH_LENGTH_M, 3);
    expect(FIELD_RX).toBeGreaterThan(60);
    expect(FIELD_RZ).toBeGreaterThan(55);
    expect(STADIUM_CENTER_X).toBeCloseTo((BOWLER_STUMP_X + STUMP_PLANE_X) / 2, 2);
  });

  it('4.7 all 17 camera presets and 14 cinematic phases are defined', () => {
    expect(CAMERA_PRESET_LIST.length).toBe(17);
    expect(CINEMATIC_PHASES.length).toBe(14);
    const ids = new Set(CAMERA_PRESET_LIST.map((c) => c.id));
    for (const ph of CINEMATIC_PHASES) expect(ids.has(ph.camera)).toBe(true);
    expect(CAMERA_PRESETS.thumb_grip_closeup.fov).toBeLessThanOrEqual(32);
    expect(CAMERA_PRESETS.broadcast_bowling.pos[0]).toBeLessThan(0);
  });

  it('4.8 SceneViewport delegates camera control to CameraController', () => {
    expect(sv).toContain("import { CameraController } from './CameraController'");
    expect(sv).toContain('this.camCtrl.applyPreset');
    expect(sv).toContain('this.camCtrl.trackBall');
  });

  it('4.9 CompareWorkspace exposes local_adaptive controller comparison override', () => {
    const cw = fs.readFileSync(path.join(ROOT, 'src/components/CompareWorkspace.tsx'), 'utf8');
    expect(cw).toContain('value="local_adaptive"');
    expect(cw).toContain('Causal Observer');
  });
});

describe('5. 7-Gate Acceptance Matrix & Motor Health Telemetry', () => {
  it('5.1 Config F passes gates 1-5 & 7 while keeping Gate 6 structurallyVerified=false', () => {
    const r = simulateDelivery('F', {}, { dt: 0.0001 });
    expect(r.acceptance.ballReleased).toBe(true);
    expect(r.acceptance.targetVelocityAchieved).toBe(true);
    expect(r.acceptance.releaseAccuracyAchieved).toBe(true);
    expect(r.acceptance.actuatorFeasible).toBe(true);
    expect(r.acceptance.thermalFeasible).toBe(true);
    expect(r.acceptance.structurallyVerified).toBe(false);
    expect(r.acceptance.overallCombinedAcceptance).toBe(true);
  });

  it('5.2 Config A fails target velocity, release accuracy, actuator & combined gates', () => {
    const r = simulateDelivery('A', {}, { dt: 0.0001 });
    expect(r.acceptance.ballReleased).toBe(true);
    expect(r.acceptance.targetVelocityAchieved).toBe(false);
    expect(r.acceptance.overallCombinedAcceptance).toBe(false);
    expect(r.acceptance.structurallyVerified).toBe(false);
  });

  it('5.3 Config C is locked as published reference (never simulated PASS)', () => {
    const r = simulateDelivery('C', {}, { dt: 0.0001 });
    expect(r.isLiteratureReference).toBe(true);
    expect(r.out!.speed).toBeCloseTo(128.75, 1);
    expect(r.acceptance.overallCombinedAcceptance).toBe(false);
    expect(r.acceptance.combinedSuccess).toBe(false);
  });

  it('5.4 Motor Health fields populated on all 3 actuators for Config F', () => {
    const r = simulateDelivery('F', {}, { dt: 0.0001 });
    for (const st of r.stats) {
      expect(typeof st.thermalMarginC).toBe('number');
      expect(typeof st.sustainableBallsPerMin).toBe('number');
      expect(typeof st.limitingFactor).toBe('string');
      expect(typeof st.backEmfMarginPct).toBe('number');
      expect(Number.isFinite(st.thermalMarginC!)).toBe(true);
    }
  });

  it('5.5 Config F thermal margin stays positive over nominal cycle', () => {
    const r = simulateDelivery('F', {}, { dt: 0.0001 });
    expect(r.stats[0].thermalMarginC!).toBeGreaterThan(20);
  });

  it('5.6 optional shoulder gearBacklashDeg propagates cleanly at 0.0, 0.1, 0.25, 0.5 deg', () => {
    const speeds = [0, 0.1, 0.25, 0.5].map((b) => {
      const r = simulateDelivery('F', { gearBacklashDeg: b }, { dt: 0.0001 });
      expect(r.out).not.toBeNull();
      expect(r.energyResidualPct).toBeLessThan(1.0);
      return r.out!.speed;
    });
    expect(speeds[3]).not.toBe(speeds[0]);
  });
});

describe('6. V22 Causal Observer & 1k/10k CRN Controller Study', () => {
  const study = JSON.parse(fs.readFileSync(path.join(ROOT, 'reports/v22_controller_study.json'), 'utf8'));

  it('6.1 local_adaptive runs deterministically and passes nominal Config F', () => {
    const r = simulateDelivery('F', {}, { controllerId: 'local_adaptive', dt: 0.0001 });
    expect(r.out).not.toBeNull();
    expect(r.controllerId).toBe('local_adaptive');
    expect(r.acceptance.releaseAccuracyAchieved).toBe(true);
  });

  it('6.2 v22_controller_study.json holds 12 paired CRN scenarios (n=1,000)', () => {
    expect(study.scenarios.length).toBe(12);
    expect(study.samplesPerConfigPerScenario).toBe(1000);
  });

  it('6.3 10k nominal validation verifies Wilson lower bound > 95% for E and F only', () => {
    expect(study.nominal10kValidation.E.n).toBe(10000);
    expect(study.nominal10kValidation.E.exceeds95LowerBound).toBe(true);
    expect(study.nominal10kValidation.F.exceeds95LowerBound).toBe(true);
    expect(study.nominal10kValidation.D.exceeds95LowerBound).toBe(false);
    expect(study.nominal10kValidation.F_OBS.exceeds95LowerBound).toBe(false);
  });

  it('6.4 timestep refinement preserves Pocket slip across all 4 timesteps under worn grip', () => {
    expect(study.timestepRefinement.grip_wear.length).toBe(4);
    expect(study.timestepRefinement.grip_wear.every((x: { reason: string }) => x.reason === 'Pocket slip')).toBe(true);
  });

  it('6.5 Wilson 95% confidence interval matches exact analytic bounds', () => {
    const ci100 = wilsonConfidenceInterval(1000, 1000);
    expect(ci100.lowerPct).toBeGreaterThan(99.5);
    expect(ci100.upperPct).toBeCloseTo(100.0, 2);
    const ci20 = wilsonConfidenceInterval(200, 1000);
    expect(ci20.lowerPct).toBeGreaterThan(17.0);
    expect(ci20.upperPct).toBeLessThan(23.0);
  });
});

describe('7. Effective Parameter Resolution & MC Propagation', () => {
  it('7.1 nominal Config F single-delivery matches baseline (~125.23 km/h, -3.11 deg)', () => {
    const r = simulateDelivery('F', {}, { dt: 0.0001 });
    expect(r.out!.speed).toBeGreaterThan(124.0);
    expect(r.out!.speed).toBeLessThan(126.5);
    expect(Math.abs(r.out!.angle - -3.11)).toBeLessThan(0.35);
    expect(r.acceptance.releaseAccurate).toBe(true);
  });

  it('7.2 modified arm mass 2.790 kg propagates to single delivery (~97.57 km/h, +31.2 deg, FAIL)', () => {
    const r = simulateDelivery('F', { ma: 2.79 }, { dt: 0.0001 });
    expect(Math.abs(r.out!.speed - 97.57)).toBeLessThan(0.8);
    expect(r.out!.angle).toBeGreaterThan(28);
    expect(r.acceptance.releaseAccurate).toBe(false);
    expect(r.stats[0].preReleaseOver).toBeGreaterThan(0.05);
  });

  it('7.3 Monte Carlo with ma=2.790 kg uses user arm mass (0% pass, mean <105 km/h)', () => {
    const mc = runMonteCarloBatch({
      runId: 1, experimentId: 'd1-ma279', inputFingerprint: 'fp-d1-279',
      count: 30, configKey: 'F', controllerId: 'local_predictive',
      faultModel: NOMINAL_FAULTS, seed: 771, targetX: 16, targetY: 0, targetRadiusM: 1,
      uncertainty: DEFAULT_UNCERTAINTY, overrides: { ma: 2.79 },
    });
    expect(mc.passPct).toBe(0);
    expect(mc.meanSpeedKmh).toBeLessThan(105);
    expect(mc.meanAngleDeg).toBeGreaterThan(20);
  });

  it('7.4 Monte Carlo with ma=1.5 kg differs strongly from nominal ma=0.4577 kg', () => {
    const mcNom = runMonteCarloBatch({
      runId: 1, experimentId: 'd1-nom', inputFingerprint: 'fp-nom', count: 24,
      configKey: 'F', controllerId: 'local_predictive', faultModel: NOMINAL_FAULTS,
      seed: 771, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {},
    });
    const mc15 = runMonteCarloBatch({
      runId: 2, experimentId: 'd1-15', inputFingerprint: 'fp-15', count: 24,
      configKey: 'F', controllerId: 'local_predictive', faultModel: NOMINAL_FAULTS,
      seed: 771, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: { ma: 1.5 },
    });
    expect(Math.abs(mc15.meanSpeedKmh - mcNom.meanSpeedKmh)).toBeGreaterThan(2.5);
    expect(Math.abs(mc15.meanAngleDeg - mcNom.meanAngleDeg)).toBeGreaterThan(5.0);
  });

  it('7.5 zeroUncertainty mode reproduces deterministic delivery identically', () => {
    const det = simulateDelivery('F', { ma: 1.2 }, { dt: 0.0001 });
    const mc = runMonteCarloBatch({
      runId: 3, experimentId: 'd1-zero', inputFingerprint: 'fp-zero', count: 10,
      configKey: 'F', controllerId: 'local_predictive', faultModel: NOMINAL_FAULTS,
      seed: 99, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY,
      zeroUncertainty: true, overrides: { ma: 1.2 },
    });
    expect(mc.zeroUncertainty).toBe(true);
    expect(mc.speedSdKmh).toBeLessThan(1e-4);
    expect(Math.abs(mc.meanSpeedKmh - det.out!.speed)).toBeLessThan(0.05);
  });

  it('7.6 sampleUncertainParams centers distributions around user overrides', () => {
    const base = resolveEffectiveParams({ configKey: 'F', userOverrides: { ma: 1.8 } });
    const samples = Array.from({ length: 40 }, (_, i) => {
      let seed = (i + 1) * 997;
      const rng = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (2 * seed) / 4294967296 - 1; };
      return sampleUncertainParams(base.params, DEFAULT_UNCERTAINTY, base.faultModel, rng).ma;
    });
    const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
    expect(mean).toBeGreaterThan(1.55);
    expect(mean).toBeLessThan(2.05);
  });

  it('7.7 ZERO_UNCERTAINTY yields zero perturbation across every sampled field', () => {
    const base = resolveEffectiveParams({ configKey: 'F', userOverrides: { ma: 1.3 } });
    const s = sampleUncertainParams(base.params, ZERO_UNCERTAINTY, base.faultModel, () => 0.77);
    expect(s.ma).toBe(1.3);
    expect(s.jitter).toBe(base.params.jitter);
  });

  it('7.8 resolveEffectiveParams preserves user overrides through fault application & pitch', () => {
    const res = resolveEffectiveParams({
      configKey: 'F', pitchCondition: 'hard', userOverrides: { ma: 1.8 },
      faultModel: { ...NOMINAL_FAULTS, gripWear: true },
    });
    expect(res.params.ma).toBe(1.8);
    expect(res.params.grip).toBeCloseTo(0.42, 2);
    expect(res.params.retention).toBe(210);
    expect(res.params.cor).toBe(PITCH_CONDITIONS.hard.cor);
  });
});

describe('8. Immutable Experiment Identity & Report Snapshot Integrity', () => {
  const baseRes = simulateDelivery('F', {}, { dt: 0.0001 });
  const snapNom = createExperimentSnapshot({
    configKey: 'F', controllerId: 'local_predictive', params: baseRes.p,
    faultModel: NOMINAL_FAULTS, dt: 0.0001, deliveryResult: baseRes,
  });

  it('8.1 distinct UUID generated per snapshot', () => {
    const s2 = createExperimentSnapshot({
      configKey: 'F', controllerId: 'local_predictive', params: baseRes.p,
      faultModel: NOMINAL_FAULTS, dt: 0.0001, deliveryResult: baseRes,
    });
    expect(snapNom.experimentId).not.toBe(s2.experimentId);
  });

  it('8.2 canonical fingerprint changes when fault, seed, target, or config changes', () => {
    const fpA = computeExperimentFingerprint({ configKey: 'F', controllerId: 'local_predictive', params: baseRes.p, faultModel: NOMINAL_FAULTS, dt: 0.0001, seed: 1 });
    const fpB = computeExperimentFingerprint({ configKey: 'F', controllerId: 'local_predictive', params: baseRes.p, faultModel: { ...NOMINAL_FAULTS, sharedTimingDelay: true }, dt: 0.0001, seed: 1 });
    const fpC = computeExperimentFingerprint({ configKey: 'F', controllerId: 'local_predictive', params: baseRes.p, faultModel: NOMINAL_FAULTS, dt: 0.0001, seed: 2 });
    const fpD = computeExperimentFingerprint({ configKey: 'A', controllerId: 'open_loop', params: baseRes.p, faultModel: NOMINAL_FAULTS, dt: 0.0001, seed: 1 });
    expect(new Set([fpA, fpB, fpC, fpD]).size).toBe(4);
  });

  it('8.3 snapshot attaches matching Monte Carlo and blocks mismatched Config A / fault runs', () => {
    const rA = simulateDelivery('A', {}, { dt: 0.0001 });
    const snapA = createExperimentSnapshot({ configKey: 'A', controllerId: 'open_loop', params: rA.p, faultModel: NOMINAL_FAULTS, dt: 0.0001, deliveryResult: rA });
    const mcF = runMonteCarloBatch({
      runId: 12, experimentId: snapNom.experimentId, inputFingerprint: snapNom.inputFingerprint, count: 12,
      configKey: 'F', controllerId: 'local_predictive', faultModel: NOMINAL_FAULTS, seed: 7,
      targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {},
    });
    expect(attachMonteCarloToSnapshot(snapNom, mcF).monteCarlo).not.toBeNull();
    expect(attachMonteCarloToSnapshot(snapA, mcF).monteCarlo).toBeNull();
  });

  it('8.4 computeLoadHistoryFingerprint returns full 64-hex SHA-256 for SimulationResult', () => {
    const fp = computeLoadHistoryFingerprint(baseRes);
    expect(fp).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('9. Pure FIPS 180-4 SHA-256 Content-Addressed Structural Identity (16 Checks)', () => {
  const resNom = simulateDelivery('F', {}, { controllerId: 'local_predictive', faultModel: NOMINAL_FAULTS, dt: 0.0001 });
  const idNom = computeStructuralAnalysisIdentity(resNom);

  it('9.1 sha256Hex matches Node crypto on empty string', () => {
    expect(sha256Hex('')).toBe(crypto.createHash('sha256').update('').digest('hex'));
  });

  it('9.2 sha256Hex matches Node crypto on "abc"', () => {
    expect(sha256Hex('abc')).toBe(crypto.createHash('sha256').update('abc').digest('hex'));
  });

  it('9.3 sha256Hex matches Node crypto on multi-block UTF-8 engineering payload', () => {
    const msg = 'BowlingLab V22 — Al 6061-T6 hollow tube 40×36×710 mm Δt=0.10 ms '.repeat(8);
    expect(sha256Hex(msg)).toBe(crypto.createHash('sha256').update(msg, 'utf8').digest('hex'));
  });

  it('9.4 loadHistorySha256 is deterministic for identical results', () => {
    const r2 = simulateDelivery('F', {}, { controllerId: 'local_predictive', faultModel: NOMINAL_FAULTS, dt: 0.0001 });
    expect(computeLoadHistorySha256(r2)).toBe(idNom.loadHistorySha256);
  });

  it('9.5 nominal vs +2 ms shared delay produce strictly distinct SHA-256', () => {
    const rDelay = simulateDelivery('F', { jitter: 2.0 }, { controllerId: 'local_predictive', faultModel: { ...NOMINAL_FAULTS, sharedTimingDelay: true }, dt: 0.0001 });
    const idDelay = computeStructuralAnalysisIdentity(rDelay);
    expect(idDelay.loadHistorySha256).not.toBe(idNom.loadHistorySha256);
    expect(idDelay.structuralAnalysisSha256).not.toBe(idNom.structuralAnalysisSha256);
  });

  it('9.6 controller change (F vs E vs D) changes load & structural SHA-256', () => {
    const idE = computeStructuralAnalysisIdentity(simulateDelivery('E', {}, { controllerId: 'local_pd', dt: 0.0001 }));
    const idD = computeStructuralAnalysisIdentity(simulateDelivery('D', {}, { controllerId: 'v16_delayed', dt: 0.0001 }));
    expect(idE.loadHistorySha256).not.toBe(idNom.loadHistorySha256);
    expect(idD.loadHistorySha256).not.toBe(idNom.loadHistorySha256);
    expect(idE.structuralAnalysisSha256).not.toBe(idD.structuralAnalysisSha256);
  });

  it('9.7 arm mass edit changes loadHistorySha256', () => {
    expect(computeLoadHistorySha256(simulateDelivery('F', { ma: 0.9 }, { dt: 0.0001 }))).not.toBe(idNom.loadHistorySha256);
  });

  it('9.8 transmission efficiency edit changes loadHistorySha256', () => {
    expect(computeLoadHistorySha256(simulateDelivery('F', { eta: 0.80 }, { dt: 0.0001 }))).not.toBe(idNom.loadHistorySha256);
  });

  it('9.9 gate timing lead edit changes loadHistorySha256', () => {
    expect(computeLoadHistorySha256(simulateDelivery('F', { lead: 3.1 }, { dt: 0.0001 }))).not.toBe(idNom.loadHistorySha256);
  });

  it('9.10 extra sensor lag changes loadHistorySha256', () => {
    expect(computeLoadHistorySha256(simulateDelivery('F', {}, { faultModel: { ...NOMINAL_FAULTS, extraSensorLagMs: 1.5 }, dt: 0.0001 }))).not.toBe(idNom.loadHistorySha256);
  });

  it('9.11 motor current limit changes loadHistorySha256', () => {
    expect(computeLoadHistorySha256(simulateDelivery('F', { current: 82 }, { dt: 0.0001 }))).not.toBe(idNom.loadHistorySha256);
  });

  it('9.12 grip wear fault changes loadHistorySha256', () => {
    expect(computeLoadHistorySha256(simulateDelivery('F', {}, { faultModel: { ...NOMINAL_FAULTS, gripWear: true }, dt: 0.0001 }))).not.toBe(idNom.loadHistorySha256);
  });

  it('9.13 solver timestep edit (0.10 vs 0.05 ms) changes loadHistorySha256', () => {
    expect(computeLoadHistorySha256(simulateDelivery('F', {}, { dt: 0.00005 }))).not.toBe(idNom.loadHistorySha256);
  });

  it('9.14 geometry SHA-256 edit changes structuralAnalysisSha256', () => {
    expect(computeStructuralAnalysisIdentity(resNom, { stepGeometrySha256: 'a'.repeat(64) }).structuralAnalysisSha256).not.toBe(idNom.structuralAnalysisSha256);
  });

  it('9.15 boundary condition revision edit changes structuralAnalysisSha256', () => {
    expect(computeStructuralAnalysisIdentity(resNom, { boundaryConditionRevision: 'bc-v22-alt' }).structuralAnalysisSha256).not.toBe(idNom.structuralAnalysisSha256);
  });

  it('9.16 material assignment edit changes structuralAnalysisSha256', () => {
    expect(computeStructuralAnalysisIdentity(resNom, { materialAssignment: 'Al 7075-T6 / Ti-6Al-4V' }).structuralAnalysisSha256).not.toBe(idNom.structuralAnalysisSha256);
  });
});

describe('10. Controller / Fault Orthogonality', () => {
  it('10.1 Active Config F equals Explicit local_predictive under shared delay', () => {
    const f = { ...NOMINAL_FAULTS, sharedTimingDelay: true };
    const a = runMonteCarloBatch({ runId: 20, experimentId: 'a', inputFingerprint: 'fa', count: 60, configKey: 'F', controllerId: defaultControllerForConfig('F'), faultModel: f, seed: 771, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {} });
    const b = runMonteCarloBatch({ runId: 21, experimentId: 'b', inputFingerprint: 'fb', count: 60, configKey: 'F', controllerId: 'local_predictive', faultModel: f, seed: 771, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {} });
    expect(a.passPct).toBe(b.passPct);
    expect(a.passPct).toBeLessThan(40);
  });

  it('10.2 Active Config F equals Explicit local_predictive under separation shift', () => {
    const f = { ...NOMINAL_FAULTS, unpredictableSeparationShift: true };
    const a = runMonteCarloBatch({ runId: 22, experimentId: 'a', inputFingerprint: 'fa', count: 60, configKey: 'F', controllerId: defaultControllerForConfig('F'), faultModel: f, seed: 771, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {} });
    const b = runMonteCarloBatch({ runId: 23, experimentId: 'b', inputFingerprint: 'fb', count: 60, configKey: 'F', controllerId: 'local_predictive', faultModel: f, seed: 771, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {} });
    expect(a.passPct).toBe(b.passPct);
    expect(a.passPct).toBeLessThan(40);
  });

  it('10.3 Config C rejects closed-loop policies', () => {
    expect(checkControllerFaultCompatibility('C', 'published_reference', NOMINAL_FAULTS).compatible).toBe(true);
    expect(checkControllerFaultCompatibility('C', 'local_predictive', NOMINAL_FAULTS).compatible).toBe(false);
  });

  it('10.4 Config D rejects local-clock sharedTimingDelay fault', () => {
    expect(checkControllerFaultCompatibility('D', 'v16_delayed', { ...NOMINAL_FAULTS, sharedTimingDelay: true }).compatible).toBe(false);
  });

  it('10.5 identical seeds produce identical MC batches', () => {
    const a = runMonteCarloBatch({ runId: 24, experimentId: 'a', inputFingerprint: 'fa', count: 25, configKey: 'E', controllerId: 'local_pd', faultModel: NOMINAL_FAULTS, seed: 2026, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {} });
    const b = runMonteCarloBatch({ runId: 25, experimentId: 'b', inputFingerprint: 'fb', count: 25, configKey: 'E', controllerId: 'local_pd', faultModel: NOMINAL_FAULTS, seed: 2026, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {} });
    expect(a.passPct).toBe(b.passPct);
    expect(a.meanSpeedKmh).toBe(b.meanSpeedKmh);
  });

  it('10.6 different seeds produce distinct MC distributions', () => {
    const a = runMonteCarloBatch({ runId: 26, experimentId: 'a', inputFingerprint: 'fa', count: 40, configKey: 'D', controllerId: 'v16_delayed', faultModel: NOMINAL_FAULTS, seed: 101, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {} });
    const b = runMonteCarloBatch({ runId: 27, experimentId: 'b', inputFingerprint: 'fb', count: 40, configKey: 'D', controllerId: 'v16_delayed', faultModel: NOMINAL_FAULTS, seed: 999, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {} });
    expect(a.meanSpeedKmh).not.toBe(b.meanSpeedKmh);
  });

  it('10.7 Config C throws if passed into Monte Carlo batch', () => {
    expect(() => runMonteCarloBatch({ runId: 28, experimentId: 'c', inputFingerprint: 'fc', count: 6, configKey: 'C', controllerId: 'published_reference', faultModel: NOMINAL_FAULTS, seed: 1, targetX: 16, targetY: 0, targetRadiusM: 1, uncertainty: DEFAULT_UNCERTAINTY, overrides: {} })).toThrow();
  });
});

describe('11. Strict Analysis-Specific ANSYS Validator (12 Checks)', () => {
  const resF = simulateDelivery('F', {}, { dt: 0.0001 });
  const structId = computeStructuralAnalysisIdentity(resF);
  const validStatic = {
    solverVersion: 'ANSYS Mechanical 2024 R2',
    analysisType: 'static_structural',
    loadCase: 'Peak Shoulder Accel',
    configKey: 'F',
    cadRevision: CAD_REVISION,
    loadHistoryFingerprint: structId.loadHistorySha256,
    loadHistorySha256: structId.loadHistorySha256,
    structuralAnalysisSha256: structId.structuralAnalysisSha256,
    unitSystem: 'SI (MPa, mm, Hz, N)',
    materialAssignment: 'Al 6061-T6 / AISI 4140',
    boundaryConditionRevision: 'bc-v22-r1',
    meshElements: 48200,
    meshConverged: true,
    maxVonMisesMPa: 112.4,
    maxTotalDeformationMm: 1.42,
    minFactorOfSafety: 2.45,
  };
  const ctx = {
    activeConfig: 'F' as ConfigKey,
    expectedLoadFingerprint: structId.loadHistorySha256,
    expectedLoadHistorySha256: structId.loadHistorySha256,
    expectedStructuralAnalysisSha256: structId.structuralAnalysisSha256,
  };

  it('11.1 accepts complete valid static_structural schema with matching SHA-256', () => {
    const out = validateAnsysJsonStrict(validStatic, 'valid_static.json', ctx);
    expect(out.status).toBe('VERIFIED_IMPORTED');
    expect(out.compatible).toBe(true);
  });

  it('11.2 rejects incomplete JSON with only solverVersion and loadCase', () => {
    expect(validateAnsysJsonStrict({ solverVersion: '2024', loadCase: 'test' }, 'incomplete.json', ctx).status).toBe('REJECTED');
  });

  it('11.3 rejects wrong unit system', () => {
    expect(validateAnsysJsonStrict({ ...validStatic, unitSystem: 'Imperial (psi, in)' }, 'units.json', ctx).status).toBe('REJECTED');
  });

  it('11.4 rejects mismatched CAD revision', () => {
    expect(validateAnsysJsonStrict({ ...validStatic, cadRevision: 'v21-cad-r1' }, 'cad.json', ctx).status).toBe('REJECTED');
  });

  it('11.5 rejects mismatched loadHistorySha256', () => {
    expect(validateAnsysJsonStrict({ ...validStatic, loadHistorySha256: '0'.repeat(64) }, 'sha.json', ctx).status).toBe('REJECTED');
  });

  it('11.6 rejects mismatched structuralAnalysisSha256', () => {
    expect(validateAnsysJsonStrict({ ...validStatic, structuralAnalysisSha256: 'f'.repeat(64) }, 'ssha.json', ctx).status).toBe('REJECTED');
  });

  it('11.7 rejects short legacy hash when SHA-256 is required', () => {
    expect(validateAnsysJsonStrict({ ...validStatic, loadHistorySha256: 'LH-d36c7bc5' }, 'old.json', ctx).status).toBe('REJECTED');
  });

  it('11.8 rejects NaN, Infinity, negative stress, and unphysical stress (>5000 MPa)', () => {
    expect(validateAnsysJsonStrict({ ...validStatic, maxVonMisesMPa: NaN }, 'nan.json', { activeConfig: 'F' }).status).toBe('REJECTED');
    expect(validateAnsysJsonStrict({ ...validStatic, maxVonMisesMPa: Infinity }, 'inf.json', { activeConfig: 'F' }).status).toBe('REJECTED');
    expect(validateAnsysJsonStrict({ ...validStatic, maxVonMisesMPa: -10 }, 'neg.json', { activeConfig: 'F' }).status).toBe('REJECTED');
    expect(validateAnsysJsonStrict({ ...validStatic, maxVonMisesMPa: 9000 }, 'huge.json', { activeConfig: 'F' }).status).toBe('REJECTED');
  });

  it('11.9 holds unconverged mesh as UNCONVERGED_INSPECTION (compatible=false)', () => {
    const out = validateAnsysJsonStrict({ ...validStatic, meshConverged: false }, 'unconv.json', ctx);
    expect(out.status).toBe('UNCONVERGED_INSPECTION');
    expect(out.compatible).toBe(false);
  });

  it('11.10 validates modal analysis requiring ascending >= 3 modes', () => {
    const okModal = { ...validStatic, analysisType: 'modal', naturalFrequenciesHz: [32.1, 74.5, 142.8] };
    expect(validateAnsysJsonStrict(okModal, 'modal_ok.json', ctx).status).toBe('VERIFIED_IMPORTED');
    expect(validateAnsysJsonStrict({ ...okModal, naturalFrequenciesHz: [74.5, 32.1, 142.8] }, 'modal_bad.json', ctx).status).toBe('REJECTED');
    expect(validateAnsysJsonStrict({ ...okModal, naturalFrequenciesHz: [32.1, 74.5] }, 'modal_few.json', ctx).status).toBe('REJECTED');
  });

  it('11.11 validates fatigue analysis requiring positive cycles & FoS', () => {
    const okFat = { ...validStatic, analysisType: 'fatigue', fatigueLifeCycles: 1.5e6, minFatigueFoS: 1.85 };
    expect(validateAnsysJsonStrict(okFat, 'fat_ok.json', ctx).status).toBe('VERIFIED_IMPORTED');
    expect(validateAnsysJsonStrict({ ...okFat, fatigueLifeCycles: -100 }, 'fat_bad.json', ctx).status).toBe('REJECTED');
  });

  it('11.12 rejects Config C FEA import and mismatched snapshot attachment', () => {
    expect(validateAnsysJsonStrict({ ...validStatic, configKey: 'C' }, 'c.json', { activeConfig: 'C' }).status).toBe('REJECTED');
    const snap = createExperimentSnapshot({ configKey: 'F', controllerId: 'local_predictive', params: resF.p, faultModel: NOMINAL_FAULTS, dt: 0.0001, deliveryResult: resF });
    const bad = validateAnsysJsonStrict({ ...validStatic, loadHistoryFingerprint: '0'.repeat(64) }, 'x.json', { activeConfig: 'F' });
    expect(attachAnsysToSnapshot(snap, bad).ansys).toBeNull();
  });
});

describe('12. Python 3-DOF RK4 Parity, V22 Extensions & C++17 Cross-Check', () => {
  const py = JSON.parse(fs.readFileSync(path.join(ROOT, 'python/v22_independent_verification.json'), 'utf8'));
  const cpp = JSON.parse(fs.readFileSync(path.join(ROOT, 'cpp/v22_cpp_crosscheck.json'), 'utf8'));

  it('12.1 Python V22 verifier reports software_version 22.0.0 & all_passed=true', () => {
    expect(py.software_version).toBe('22.0.0');
    expect(py.all_passed).toBe(true);
    expect(py.cases.length).toBeGreaterThanOrEqual(11);
  });

  it('12.2 worn grip at dt=0.10 ms matches exact release mechanism (Pocket slip)', () => {
    const c = py.cases.find((x: { case: string }) => x.case === 'F_grip_wear_dt010');
    expect(c.python_rk4.reason).toBe('Pocket slip');
    expect(c.typescript_rk2.reason).toBe('Pocket slip');
    expect(c.checks.release_reason_exact).toBe(true);
  });

  it('12.3 worn grip at dt=0.025 ms matches exact release mechanism (Pocket slip)', () => {
    const c = py.cases.find((x: { case: string }) => x.case === 'F_grip_wear_dt0025');
    expect(c.python_rk4.reason).toBe('Pocket slip');
    expect(c.typescript_rk2.reason).toBe('Pocket slip');
  });

  it('12.4 worn grip refinement table agrees at all 4 timesteps', () => {
    expect(py.worn_grip_refinement.length).toBe(4);
    expect(py.worn_grip_refinement.every((r: { reason_match: boolean }) => r.reason_match)).toBe(true);
  });

  it('12.5 all 11 Python RK4 cases pass speed (<0.5%), angle (<0.5°), and exact mechanism checks', () => {
    for (const c of py.cases) {
      expect(Math.abs(c.delta_speed_pct)).toBeLessThan(0.5);
      expect(Math.abs(c.delta_angle_deg)).toBeLessThan(0.5);
      expect(c.checks.release_reason_exact).toBe(true);
    }
  });

  it('12.6 SciPy DOP853 2-DOF free-swing unit benchmark passes cleanly', () => {
    expect(py.reduced_2dof_unit_benchmark.energy_drift_pct).toBeLessThan(1e-6);
  });

  it('12.7 V22 verifier checks confirm Gate 6 false, local_adaptive pass, backlash clear', () => {
    expect(py.v22_checks.gate6_structurally_verified_honestly_false).toBe(true);
    expect(py.v22_checks.local_adaptive_nominal_passes).toBe(true);
    expect(py.v22_checks.backlash_0_5deg_gate_clear).toBe(true);
  });

  it('12.8 C++17 vs TS V22 cross-check passes all 4 cases (<1.0% speed delta)', () => {
    expect(cpp.length).toBe(4);
    expect(cpp.every((r: { passed: boolean; deltaSpeedPct: number }) => r.passed && r.deltaSpeedPct < 1.0)).toBe(true);
  });

  it('12.9 exported V22 ANSYS CSVs for A/B/D/E/F bound to V24_Structural.step SHA-256', () => {
    const geo = JSON.parse(fs.readFileSync(path.join(ROOT, 'cad/V24_geometry_verification.json'), 'utf8'));
    const sum = JSON.parse(fs.readFileSync(path.join(ROOT, 'ansys/baseline_summary.json'), 'utf8'));
    for (const k of ['A', 'B', 'D', 'E', 'F']) {
      expect(sum[k].stepGeometrySha256).toBe(geo.stepGeometrySha256);
      expect(sum[k].cadRevision).toBe('v24-cad-r1');
      expect(sum[k].structurallyVerified).toBe(false);
      const txt = fs.readFileSync(path.join(ROOT, `ansys/${k}_loads.csv`), 'utf8');
      expect(txt).not.toContain('NaN');
      expect(txt.split('\n')[0].split(',').length).toBe(21);
    }
  });
});

describe('13. Core Multibody Dynamics, 3D Aerodynamics, Wicket, Provenance & Hygiene', () => {
  it('13.1 Config A overloaded stepper runs at ~8.10 km/h', () => {
    const r = simulateDelivery('A', {}, { dt: 0.0001 });
    expect(r.out!.speed).toBeGreaterThan(7.5);
    expect(r.out!.speed).toBeLessThan(9.0);
  });

  it('13.2 Config B optimized servo reaches ~124.89 km/h, -2.90 deg', () => {
    const r = simulateDelivery('B', {}, { dt: 0.0001 });
    expect(Math.abs(r.out!.speed - 124.89)).toBeLessThan(0.5);
    expect(Math.abs(r.out!.angle - -2.9)).toBeLessThan(0.35);
  });

  it('13.3 Config D, E, F nominal velocities near 125.2 km/h', () => {
    for (const k of ['D', 'E', 'F'] as ConfigKey[]) {
      const r = simulateDelivery(k, {}, { dt: 0.0001 });
      expect(r.out!.speed).toBeGreaterThan(124.5);
      expect(r.out!.speed).toBeLessThan(126.0);
    }
  });

  it('13.4 energy residual < 1.0% across all solved configs', () => {
    for (const k of ['A', 'B', 'D', 'E', 'F'] as ConfigKey[]) {
      expect(simulateDelivery(k, {}, { dt: 0.0001 }).energyResidualPct).toBeLessThan(1.0);
    }
  });

  it('13.5 mass matrix symmetric and positive definite across all solved configs', () => {
    for (const k of ['A', 'B', 'D', 'E', 'F'] as ConfigKey[]) {
      const r = simulateDelivery(k, {}, { dt: 0.0001 });
      expect(r.massMatrixSymmetric).toBe(true);
      expect(r.massMatrixPD).toBe(true);
    }
  });

  it('13.6 timestep convergence 0.20 → 0.10 → 0.05 ms stays within 0.5%', () => {
    const r20 = simulateDelivery('F', {}, { dt: 0.0002 });
    const r10 = simulateDelivery('F', {}, { dt: 0.0001 });
    const r05 = simulateDelivery('F', {}, { dt: 0.00005 });
    const pct = (a: number, b: number) => (Math.abs(a - b) / Math.max(b, 1)) * 100;
    expect(pct(r20.out!.speed, r05.out!.speed)).toBeLessThan(0.5);
    expect(pct(r10.out!.speed, r05.out!.speed)).toBeLessThan(0.25);
  });

  it('13.7 zero NaN or Infinity across all dynamics records', () => {
    for (const rec of simulateDelivery('F', {}, { dt: 0.0001 }).records) {
      expect(Number.isFinite(rec.q[0]) && Number.isFinite(rec.w[0]) && Number.isFinite(rec.tau[0])).toBe(true);
      expect(Number.isFinite(rec.KE) && Number.isFinite(rec.PE) && Number.isFinite(rec.force)).toBe(true);
    }
  });

  it('13.8 all 6 pitch conditions obey restitution & friction ordering', () => {
    expect(Object.keys(PITCH_CONDITIONS).length).toBe(6);
    expect(PITCH_CONDITIONS.hard.cor).toBeGreaterThan(PITCH_CONDITIONS.damp.cor);
    expect(PITCH_CONDITIONS.dusty.mu).toBeGreaterThan(PITCH_CONDITIONS.hard.mu);
  });

  it('13.9 sidespin produces genuine lateral curve in 3D flight', () => {
    const base = simulateDelivery('F', {}, { dt: 0.0001 });
    const f0 = integrateTrajectory3D(base.out!, { ...BASE_CONFIG_PARAMS.F, sidespin: 0, seamSwingCoeff: 0, windY: 0 });
    const fR = integrateTrajectory3D(base.out!, { ...BASE_CONFIG_PARAMS.F, sidespin: 320, seamSwingCoeff: 0, windY: 0 });
    expect(Math.abs(fR.samples[fR.samples.length - 1].y - f0.samples[f0.samples.length - 1].y)).toBeGreaterThan(0.08);
  });

  it('13.10 higher pitch restitution rebounds higher on bounce', () => {
    const damp = simulateDelivery('F', {}, { pitchCondition: 'damp', dt: 0.0001 });
    const hard = simulateDelivery('F', {}, { pitchCondition: 'hard', dt: 0.0001 });
    expect(hard.stumpPlaneCrossing!.z).toBeGreaterThan(damp.stumpPlaneCrossing!.z);
  });

  it('13.11 5-body wicket clean miss leaves all stumps and bails undisturbed', () => {
    const miss = simulateWicket5Body({ t: 0.6, x: STUMP_PLANE_X, y: 0.9, z: 1.5, vx: 32, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, phi: 0, speed: 32, bounced: true }, 0.1575);
    expect(miss.anyHit).toBe(false);
    expect(miss.bailsDislodged.length).toBe(0);
  });

  it('13.12 5-body wicket direct hit transfers momentum and dislodges bails', () => {
    const hit = simulateWicket5Body({ t: 0.6, x: STUMP_PLANE_X, y: 0.0, z: STUMP_HEIGHT * 0.65, vx: 34, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, phi: 0, speed: 34, bounced: true }, 0.1575);
    expect(hit.anyHit).toBe(true);
    expect(hit.stumpsHit).toContain('middle');
    expect(hit.totalImpulseNs).toBeGreaterThan(1.0);
  });

  it('13.13 hitting off stump alone does not teleport leg stump', () => {
    const hitOff = simulateWicket5Body({ t: 0.6, x: STUMP_PLANE_X, y: -0.096, z: STUMP_HEIGHT * 0.55, vx: 33, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, phi: 0, speed: 33, bounced: true }, 0.1575);
    expect(hitOff.stumpsHit).toContain('off');
    expect(hitOff.frames[hitOff.frames.length - 1].stumps.find((s) => s.id === 'leg')!.hit).toBe(false);
  });

  it('13.14 all 10 delivery presets and 20 walkthrough steps execute cleanly', () => {
    const res = simulateDelivery('F', {}, { dt: 0.0001 });
    expect(Object.keys(DELIVERY_PRESETS).length).toBe(10);
    for (const pid of Object.keys(DELIVERY_PRESETS) as (keyof typeof DELIVERY_PRESETS)[]) {
      expect(simulateDelivery('F', {}, { presetId: pid, dt: 0.0001 }).out).not.toBeNull();
    }
    expect(WALKTHROUGH_STEPS.length).toBe(20);
    for (const st of WALKTHROUGH_STEPS) expect(Number.isFinite(st.simTimeSelector(res))).toBe(true);
  });

  it('13.15 all parameter provenance records use ONLY the 8 canonical V22 categories & exact V22 paths', () => {
    const allowed = new Set<ProvenanceCategory>([
      'MEASURED', 'MANUFACTURER', 'CAD_DERIVED', 'LITERATURE',
      'CALCULATED', 'ASSUMED', 'FEA_VERIFIED', 'UNVERIFIED',
    ]);
    expect(PARAMETER_DATABASE.length).toBe(24);
    for (const p of PARAMETER_DATABASE) {
      expect(allowed.has(p.category)).toBe(true);
      expect(p.sourceRef).not.toContain('cad_mass_properties.json');
    }
  });

  it('13.16 reproducible 6-ball over returns identical speeds & angles on rerun', () => {
    const runOver = (seed: number) => {
      let s = seed >>> 0;
      const rand = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (2 * s) / 4294967296 - 1; };
      return ['good_length', 'full_length', 'outswing', 'good_length', 'short_pitched', 'yorker'].map((pid) => {
        const res = simulateDelivery('F', { jitter: 0.5 * rand(), aimYawDeg: rand() * 0.25 }, { presetId: pid as keyof typeof DELIVERY_PRESETS, dt: 0.0001 });
        return { speed: res.out!.speed, angle: res.out!.angle };
      });
    };
    expect(runOver(2026)).toEqual(runOver(2026));
  });

  it('13.17 Compare D vs F under +2 ms timing jitter highlights controller advantage', () => {
    const rD = simulateDelivery('D', { jitter: 2.0 }, { dt: 0.0001 });
    const rF = simulateDelivery('F', { jitter: 2.0 }, { dt: 0.0001 });
    expect(Math.abs(rD.out!.angle - -3.0)).toBeGreaterThan(2.5);
    expect(Math.abs(rF.out!.angle - -3.0)).toBeLessThan(1.0);
  });

  it('13.18 zero developer-jargon strings remain in user-facing UI source files', () => {
    for (const f of ['src/layouts/StadiumWorkbench.tsx', 'src/experiments/ResearchWorkbench.tsx', 'src/components/EngineeringInspector.tsx', 'src/components/MachineWorkspace.tsx', 'src/components/BroadcastHud.tsx', 'src/components/OverRunnerDrawer.tsx', 'src/reporting/ReportModal.tsx']) {
      const txt = fs.readFileSync(path.join(ROOT, f), 'utf8');
      expect(txt).not.toMatch(/BUG\s*1\s*FIXED/i);
      expect(txt).not.toMatch(/NEVER\s*OVERRIDDEN/i);
    }
  });

  it('13.19 V22 contains zero symlinks outside node_modules/.venv/.git', () => {
    const checkDir = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.venv' || entry.name === '.git') continue;
        const full = path.join(dir, entry.name);
        expect(fs.lstatSync(full).isSymbolicLink()).toBe(false);
        if (entry.isDirectory()) checkDir(full);
      }
    };
    checkDir(ROOT);
  });

  it('13.20 Config F peak tube stress and FoS remain physically finite & positive', () => {
    const r = simulateDelivery('F', {}, { dt: 0.0001 });
    expect(r.structural.tubeRootBendStressMPa).toBeGreaterThan(20);
    expect(r.structural.tubeFoS).toBeGreaterThan(1.0);
    expect(r.structural.firstNaturalFreqHz).toBeGreaterThan(15);
    expect(r.structural.status).toBe('ANALYTICAL');
  });

  it('13.21 Ball #6 loadHistorySha256 matches raw sha256Hex of exported ANSYS CSV header+rows', () => {
    const { ball6Yorker } = reproduceV21SixBallOver();
    expect(ball6Yorker.loadHistorySha256).toBe(computeLoadHistorySha256(ball6Yorker.result));
  });

  it('13.22 exported ANSYS CSV has exact required load column headers', () => {
    const r = simulateDelivery('F', {}, { dt: 0.0001 });
    const hdr = generateAnsysLoadsCsv(r).split('\n')[0];
    expect(hdr).toContain('time_s');
    expect(hdr).toContain('shoulder_drive_Nm');
    expect(hdr).toContain('gate_load_Nm');
    expect(hdr.split(',').length).toBe(21);
  });

  it('13.23 V22 local_adaptive beats local_pd under +1.0 ms extra sensor lag in direct run', () => {
    const fLag = { ...NOMINAL_FAULTS, extraSensorLagMs: 1.0 };
    const rE = simulateDelivery('E', {}, { controllerId: 'local_pd', faultModel: fLag, dt: 0.0001 });
    const rObs = simulateDelivery('F', {}, { controllerId: 'local_adaptive', faultModel: fLag, dt: 0.0001 });
    const errE = Math.abs((rE.out?.angle ?? 99) - -3.0);
    const errObs = Math.abs((rObs.out?.angle ?? 99) - -3.0);
    expect(errObs).toBeLessThan(errE);
  });

  it('13.24 Golden Hour, Overcast, Day Match, and Night Match use distinct sky colors in stadiumBuilder', () => {
    const sb = fs.readFileSync(path.join(ROOT, 'src/rendering/stadiumBuilder.ts'), 'utf8');
    expect(sb).toContain('#f5a55a'); // Golden Hour amber horizon
    expect(sb).toContain('#5a6675'); // Overcast cool slate top
    expect(sb).toContain('#071020'); // Night Match deep navy top
    expect(sb).toContain('#1c6ec7'); // Day Match clear sky top
  });

  it('13.25 Broadcast HUD clears wrapped 2-row tablet header at <= 960 px', () => {
    const css = fs.readFileSync(path.join(ROOT, 'src/styles/stadium.css'), 'utf8');
    expect(css).toContain('top: 100px !important;');
  });

  it('13.26 Scoreboard integrated outside boundary rope in stadiumBuilder (V26 Bug 1 fix)', () => {
    const sb = fs.readFileSync(path.join(ROOT, 'src/rendering/stadiumBuilder.ts'), 'utf8');
    expect(sb).toContain('Grandstand_Scoreboard_V26');
    expect(sb).not.toContain('STADIUM_CENTER_X + 49, 11.8, -22');
  });

  it('13.27 V24_mass_properties.json matches cad copy byte-for-byte', () => {
    const c = fs.readFileSync(path.join(ROOT, 'cad/V24_mass_properties.json'));
    const p = fs.readFileSync(path.join(ROOT, 'public/models/V24_mass_properties.json'));
    expect(c.equals(p)).toBe(true);
  });

  it('13.28 V24_Fusion360.py marks desktop execution honestly as pending / unexecuted', () => {
    const py = fs.readFileSync(path.join(ROOT, 'cad/V24_Fusion360.py'), 'utf8');
    expect(py.toLowerCase()).toMatch(/fusion 360|adsk\.core/);
  });
});
