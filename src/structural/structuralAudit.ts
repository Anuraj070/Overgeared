// BowlingLab V19 — Analytical Mechanical & Structural Validation + ANSYS Load Exporter
// Clearly separates ANALYTICAL first-order calculations from external ANSYS Mechanical FEA.
// Excludes motor rotor inertia J0*a0 from the aluminum arm tube bending load path!

import { ForwardDynamicsOutput } from '../dynamics/forwardDynamics';
import { SimulationResult, StructuralValidationSummary } from '../types/domain';

export function computeStructuralValidation(dyn: ForwardDynamicsOutput): StructuralValidationSummary {
  if (dyn.isLiteratureReference) {
    return {
      status: 'PENDING',
      peakShaftTorqueNm: 0,
      peakTubeBendNm: 0,
      shaftShearStressMPa: 0,
      shaftVonMisesMPa: 0,
      shaftFoS: 0,
      tubeRootBendStressMPa: 0,
      tubeYieldMPa: 276,
      tubeFoS: 0,
      tubeTipDeflectionMm: 0,
      peakBearingRadialLoadN: 0,
      peakWristLoadN: 0,
      peakGateLoadNm: 0,
      baseOverturningMomentNm: 0,
      firstNaturalFreqHz: 0,
      fatigueEnduranceMPa: 96.5,
      fatigueFoS: 0,
      notes: ['Config C is a published literature reference; structural loads are not computed.'],
    };
  }

  const isServo = dyn.configKey !== 'A';
  const L = dyn.p.L;
  const E_al = 68.9e9;    // Aluminum 6061-T6 Young's modulus [Pa]
  const Sy_al = 276;      // Al 6061-T6 yield strength [MPa]
  const Se_al = 96.5;     // Al 6061-T6 endurance limit at 5e8 cycles [MPa]
  const Sy_4140 = 655;    // AISI 4140 shoulder spindle yield strength [MPa]

  let peakBearingRadialLoadN = 0;
  let peakWristLoadN = 0;
  let peakGateLoadNm = 0;
  let maxHorizShN = 0;

  for (const r of dyn.records) {
    const shMag = Math.hypot(r.shoulderReaction[0], r.shoulderReaction[1]);
    const wrMag = Math.hypot(r.wristReaction[0], r.wristReaction[1]);
    peakBearingRadialLoadN = Math.max(peakBearingRadialLoadN, shMag);
    peakWristLoadN = Math.max(peakWristLoadN, wrMag);
    peakGateLoadNm = Math.max(peakGateLoadNm, Math.abs(r.reactionT));
    maxHorizShN = Math.max(maxHorizShN, Math.abs(r.shoulderReaction[0]));
  }

  // 1. Arm Tube Root Bending Stress & Tip Deflection (using true tube moment excluding motor rotor J0*a0)
  const ro = 0.020;
  const ri = 0.018;
  const I_tube = isServo ? (Math.PI / 4) * (ro ** 4 - ri ** 4) : 1.35e-7; // 4.3216e-8 m^4 for Ø40×2 mm tube
  const c_tube = isServo ? ro : 0.026;
  const tubeRootBendStressMPa = ((dyn.peakTubeBendNm * c_tube) / I_tube) / 1e6;
  const tubeFoS = Sy_al / Math.max(tubeRootBendStressMPa, 1e-6);

  // Equivalent tip force F_eq = M_root / L -> cantilevered tip deflection δ = F_eq * L^3 / (3 E I) = M_root * L^2 / (3 E I)
  const tubeTipDeflectionMm = ((dyn.peakTubeBendNm * L * L) / (3 * E_al * I_tube)) * 1000;

  // 2. Shoulder Drive Shaft Combined Bending + Torsion (AISI 4140, Ø35 mm on servo / Ø14 mm on benchtop)
  const dShaft = isServo ? 0.035 : 0.014;
  const rShaft = dShaft / 2;
  const J_polar = (Math.PI * dShaft ** 4) / 32;
  const I_shaft = J_polar / 2;
  const overhangM = isServo ? 0.075 : 0.045; // Arm plane to nearest pillow block bearing
  const M_shaft = peakBearingRadialLoadN * overhangM;
  const tauShaftMPa = ((dyn.peakShaftTorqueNm * rShaft) / J_polar) / 1e6;
  const sigShaftMPa = ((M_shaft * rShaft) / I_shaft) / 1e6;
  const shaftVonMisesMPa = Math.sqrt(sigShaftMPa * sigShaftMPa + 3 * tauShaftMPa * tauShaftMPa);
  const shaftFoS = Sy_4140 / Math.max(shaftVonMisesMPa, 1e-6);

  // 3. Base Overturning Moment about ground plane (Z_shoulder = 1.45 m)
  const baseOverturningMomentNm = maxHorizShN * 1.45 + dyn.peakShaftTorqueNm;

  // 4. First Cantilevered Natural Frequency (Rayleigh-Ritz with tip payload m_tip = mh + mt + ball)
  const mTip = dyn.p.mh + dyn.p.mt + dyn.p.ball;
  const mEff = mTip + 0.2357 * dyn.p.ma; // Standard cantilevered beam effective tip mass factor (33/140)
  const kCantilever = (3 * E_al * I_tube) / (L ** 3);
  const firstNaturalFreqHz = (1 / (2 * Math.PI)) * Math.sqrt(kCantilever / Math.max(mEff, 1e-6));

  // 5. Fatigue Sensitivity (pulsating 0 -> σ_max => σ_a = σ_m = σ_max/2, Goodman criterion vs S_u = 310 MPa)
  const sigA = tubeRootBendStressMPa / 2;
  const sigM = tubeRootBendStressMPa / 2;
  const Su_al = 310;
  const fatigueFoS = 1 / Math.max(sigA / Se_al + sigM / Su_al, 1e-6);

  return {
    status: 'ANALYTICAL',
    peakShaftTorqueNm: dyn.peakShaftTorqueNm,
    peakTubeBendNm: dyn.peakTubeBendNm,
    shaftShearStressMPa: tauShaftMPa,
    shaftVonMisesMPa,
    shaftFoS,
    tubeRootBendStressMPa,
    tubeYieldMPa: Sy_al,
    tubeFoS,
    tubeTipDeflectionMm,
    peakBearingRadialLoadN,
    peakWristLoadN,
    peakGateLoadNm,
    baseOverturningMomentNm,
    firstNaturalFreqHz,
    fatigueEnduranceMPa: Se_al,
    fatigueFoS,
    notes: [
      'All metrics above are ANALYTICAL first-order structural calculations (NOT ANSYS FEA).',
      'Arm-tube root moment excludes motor rotor inertia J₀α₀ (which acts inside the motor/pulley drive, not down the cantilevered tube).',
      'Local stress concentration factors (K_t at root clamp bolts/keyways) and modal coupling with pedestal frame require external ANSYS Mechanical verification.',
      'Not a physical safety certification or authorization to fabricate/operate high-speed machinery.',
    ],
  };
}

export function generateAnsysLoadsCsv(res: SimulationResult): string {
  const { ratio, eta } = res.p;
  const ratios: [number, number, number] = [ratio, 4, 3];
  const header =
    'time_s,held,shoulder_rad,wrist_rel_rad,thumb_rel_rad,shoulder_rad_s,wrist_rel_rad_s,thumb_rel_rad_s,shoulder_rad_s2,wrist_rel_rad_s2,thumb_rel_rad_s2,shoulder_drive_Nm,wrist_drive_Nm,thumb_drive_Nm,shoulder_support_X_N,shoulder_support_Z_N,wrist_support_X_N,wrist_support_Z_N,ball_on_grip_X_N,ball_on_grip_Z_N,gate_load_Nm';

  const lines = [header];
  for (const r of res.records) {
    const heldInt = r.held ? 1 : 0;
    const relQ = [r.q[0], r.q[1] - r.q[0], r.q[2] - r.q[1]];
    const relW = [r.w[0], r.w[1] - r.w[0], r.w[2] - r.w[1]];
    const relA = [r.a[0], r.a[1] - r.a[0], r.a[2] - r.a[1]];
    const drives = r.motors.map((m, i) => m.applied * ratios[i] * (m.power >= 0 ? eta : 1 / eta));

    const vals = [
      r.time,
      heldInt,
      ...relQ,
      ...relW,
      ...relA,
      ...drives,
      r.shoulderReaction[0],
      r.shoulderReaction[1],
      r.wristReaction[0],
      r.wristReaction[1],
      r.ballOnGrip[0],
      r.ballOnGrip[1],
      r.reactionT,
    ];
    lines.push(vals.map((v) => (Number.isFinite(v) ? v.toFixed(6) : '0.000000')).join(','));
  }
  return lines.join('\n') + '\n';
}
