import type { CameraPresetId, SimulationResult } from '../types/domain';

export interface WalkthroughStep {
  step: number;
  title: string;
  camera: CameraPresetId;
  highlightGroup: 'ALL' | 'FIX' | 'DRIVE' | 'ARM' | 'WRIST' | 'GATE' | 'BALL' | 'WICKET';
  equation: string;
  plainSummary: (res: SimulationResult) => string;
  engineeringDetail: (res: SimulationResult) => string;
  liveMetric: (res: SimulationResult) => { label: string; value: string };
  simTimeSelector: (res: SimulationResult) => number;
  exploded?: boolean;
  section?: boolean;
}

// Phase 13 — Complete 20-step "Explain the Mechanism" Guided Educational Walkthrough
// Every live value is computed directly from the active SimulationResult (never hardcoded).
export const WALKTHROUGH_STEPS: WalkthroughStep[] = [
  {
    step: 1,
    title: 'Project Objective',
    camera: 'stadium_aerial',
    highlightGroup: 'ALL',
    equation: 'v_target = 125 km/h ± 3%,  θ_rel = −3.0° ± 1.0°,  P(pass) > 95%',
    plainSummary: (res) =>
      `BowlingLab V26 simulates a robotic cricket bowling arm trying to bowl accurately at ${res.p.goal.toFixed(0)} km/h inside a 360° stadium. Right now Config ${res.configKey} reaches ${res.out ? res.out.speed.toFixed(2) + ' km/h' : 'no release'}.`,
    engineeringDetail: () =>
      `Evaluates whether a 3-DOF torque-driven anthropometric arm can meet ±3% velocity, ±1° elevation, zero pre-release clipping, and >95% Wilson lower-bound reliability under ±2 ms timing jitter.`,
    liveMetric: (res) => ({
      label: 'Achieved Speed',
      value: res.out ? `${res.out.speed.toFixed(2)} km/h` : 'Retained',
    }),
    simTimeSelector: () => 0.0,
  },
  {
    step: 2,
    title: 'Original Research Reference',
    camera: 'broadcast_bowling',
    highlightGroup: 'ALL',
    equation: 'HIJ 2021 (DOI: 10.28991/HIJ-2021-02-02-04): v_spring = 80 mph (128.75 km/h)',
    plainSummary: () =>
      'Inspired by Bickramdass, Persad & Loutan Jr. (2021), who built a spring-powered bowling arm reaching 80 mph. BowlingLab V26 replaces springs with closed-loop servo motors and keeps Config C clearly labelled as a published reference.',
    engineeringDetail: () =>
      'Because spring stiffness, pre-tension, and latch kinematics were not published in full in HIJ 2021, Config C is strictly treated as a launch-speed reference and is never awarded a simulated PASS.',
    liveMetric: (res) => ({
      label: 'Active Config',
      value: `Config ${res.configKey} (${res.isLiteratureReference ? 'Reference' : 'Solved'})`,
    }),
    simTimeSelector: () => 0.0,
  },
  {
    step: 3,
    title: 'Mechanical Assembly',
    camera: 'exploded_assembly',
    highlightGroup: 'ALL',
    equation: 'L = 0.710 m (servo) / 0.320 m (benchtop),  H = 0.090 m',
    plainSummary: (res) =>
      `The machine stands on a gusseted steel pedestal with levelling feet, bearing blocks, and a hollow aluminium arm (${(res.p.L * 1000).toFixed(0)} mm long) carrying a wrist cradle and articulated thumb gate.`,
    engineeringDetail: (res) =>
      `Moving mass is kept light (${(res.p.ma + res.p.mh + res.p.mt).toFixed(3)} kg) by mounting the wrist and gate servos remotely on the pedestal rather than out on the tip.`,
    liveMetric: (res) => ({
      label: 'Moving Mass',
      value: `${(res.p.ma + res.p.mh + res.p.mt + res.p.ball).toFixed(3)} kg`,
    }),
    simTimeSelector: () => 0.0,
    exploded: true,
  },
  {
    step: 4,
    title: 'Motor and Transmission',
    camera: 'shoulder_drivetrain',
    highlightGroup: 'DRIVE',
    equation: 'τ_joint = η · N · τ_motor,   J_ref = N² · J_rotor',
    plainSummary: (res) =>
      `The shoulder motor (${res.stats[0].model}) drives the main arm through a ${res.p.ratio}:1 reduction belt at ${(res.p.eta * 100).toFixed(0)}% efficiency.`,
    engineeringDetail: (res) =>
      `Reflected rotor inertia N²·J_rotor adds to the shoulder equation of motion inside M(q), while being excluded from the downstream hollow tube root bending load.`,
    liveMetric: (res) => ({
      label: 'Peak Shaft Torque',
      value: `${res.peakShaftTorqueNm.toFixed(1)} N·m`,
    }),
    simTimeSelector: () => 0.02,
  },
  {
    step: 5,
    title: 'Initial Ball Retention',
    camera: 'thumb_grip_closeup',
    highlightGroup: 'GATE',
    equation: 'F_ret = F_preload + k_gate·Δq₂,   |F_t| ≤ μ_grip·N',
    plainSummary: (res) =>
      `Before launch, the red leather ball (${(res.p.ball * 1000).toFixed(0)} g) sits snugly between two index/middle cradle fingers and a spring-preloaded TPU thumb pad.`,
    engineeringDetail: (res) =>
      `Retention capacity is ${res.p.retention.toFixed(0)} N with pad friction μ = ${res.p.grip.toFixed(2)} and preload ${res.p.pre.toFixed(0)} N. Exceeding grip capacity causes premature slip.`,
    liveMetric: (res) => ({
      label: 'Retention Cap',
      value: `${res.p.retention.toFixed(0)} N`,
    }),
    simTimeSelector: () => 0.005,
  },
  {
    step: 6,
    title: 'Shoulder Acceleration',
    camera: 'shoulder_drivetrain',
    highlightGroup: 'ARM',
    equation: 'M(q)q̈ + C(q,q̇)q̇ + G(q) + F(q̇) = Bτ + JᵀF_c',
    plainSummary: (res) =>
      `The shoulder servo accelerates the arm rapidly through its swing. Peak shoulder mechanical power reaches ${(res.stats[0].power / 1000).toFixed(2)} kW.`,
    engineeringDetail: (res) =>
      `Coupled 3-DOF forward dynamics integrate M(q)q̈ at dt = ${(res.dt * 1000).toFixed(2)} ms with Sylvester positive-definiteness and symmetry checks at every step.`,
    liveMetric: (res) => ({
      label: 'Shoulder Peak Power',
      value: `${(res.stats[0].power / 1000).toFixed(2)} kW`,
    }),
    simTimeSelector: (res) => (res.out ? res.out.time * 0.45 : 0.04),
  },
  {
    step: 7,
    title: 'Wrist Rotation',
    camera: 'wrist_mechanism',
    highlightGroup: 'WRIST',
    equation: 'v_ball = L·q̇₀ + H·(q̇₀ + q̇₁)',
    plainSummary: (res) =>
      `Near the top of the arc, the wrist clevis snaps forward to add extra speed and impart ${Math.abs(res.p.spin).toFixed(0)} rad/s of seam spin to the ball.`,
    engineeringDetail: (res) =>
      `Wrist actuator (${res.stats[1].model}) peaks at ${res.stats[1].peak.toFixed(2)} N·m motor torque (${res.stats[1].rpm.toFixed(0)} RPM).`,
    liveMetric: (res) => ({
      label: 'Wrist Peak Torque',
      value: `${res.stats[1].peak.toFixed(2)} N·m`,
    }),
    simTimeSelector: (res) => (res.out ? res.out.time * 0.78 : 0.06),
  },
  {
    step: 8,
    title: 'Thumb Gate Opening',
    camera: 'thumb_grip_closeup',
    highlightGroup: 'GATE',
    equation: 'u_gate = K_p(q₂_ref − q̂₂) − K_d q̇₂ + u_pred',
    plainSummary: (res) =>
      `Just milliseconds before top dead center, the thumb servo (${res.stats[2].model}) commands the gate open so the ball exits at exactly ${res.p.angle.toFixed(1)}°.`,
    engineeringDetail: (res) =>
      `Active controller "${res.controllerId}" applies gate gain ${res.p.gateGain.toFixed(0)} N·m/rad with ${res.p.delaySense.toFixed(2)} ms sensor delay.`,
    liveMetric: (res) => ({
      label: 'Gate Peak Torque',
      value: `${res.stats[2].peak.toFixed(2)} N·m`,
    }),
    simTimeSelector: (res) => (res.out ? Math.max(0, res.out.time - 0.004) : 0.08),
  },
  {
    step: 9,
    title: 'Physical Separation',
    camera: 'ball_separation',
    highlightGroup: 'BALL',
    equation: 'N_contact → 0  or  gap ≥ gap_clear  ⇒  Ball Free',
    plainSummary: (res) =>
      res.out
        ? `At t = ${(res.out.time * 1000).toFixed(2)} ms, the ball separates cleanly ("${res.reason}") at ${res.out.speed.toFixed(2)} km/h and ${res.out.angle.toFixed(2)}° elevation.`
        : `Ball remained retained ("${res.reason}") — insufficient velocity or gate clearance.`,
    engineeringDetail: (res) =>
      res.out
        ? `Timing error: ${res.out.timingErrorMs >= 0 ? '+' : ''}${res.out.timingErrorMs.toFixed(2)} ms; release position error: ${res.out.positionErrorMm.toFixed(1)} mm.`
        : 'No separation event occurred during the simulated stroke window.',
    liveMetric: (res) => ({
      label: 'Release Angle',
      value: res.out ? `${res.out.angle.toFixed(2)}°` : 'N/A',
    }),
    simTimeSelector: (res) => (res.out ? res.out.time : 0.09),
  },
  {
    step: 10,
    title: '3D Ball Flight',
    camera: 'ball_follow',
    highlightGroup: 'BALL',
    equation: 'm·v̇ = m·g − ½ρAC_d|v_r|v_r + F_Magnus + F_seam',
    plainSummary: (res) =>
      `Once free, the ball travels across the full 20.12 m cricket pitch under gravity, aerodynamic drag (Cd = ${res.p.cd.toFixed(2)}), and ambient wind (${res.p.windX.toFixed(1)}, ${res.p.windY.toFixed(1)}) m/s.`,
    engineeringDetail: () =>
      'Integrated in 3D Cartesian coordinates with RK2 sub-stepping. Wicket-to-wicket distance is 20.12 m; actual release-to-stumps flight starts near x ≈ 0.0 m above the bowling crease.',
    liveMetric: (res) => ({
      label: 'Flight Samples',
      value: `${res.flight.length} pts`,
    }),
    simTimeSelector: (res) => {
      if (!res.out) return 0.1;
      const tEnd = res.flight.length ? res.flight[res.flight.length - 1].t : res.out.time + 0.5;
      return res.out.time + (tEnd - res.out.time) * 0.35;
    },
  },
  {
    step: 11,
    title: 'Magnus Effect and Seam Movement',
    camera: 'bowler_perspective',
    highlightGroup: 'BALL',
    equation: 'F_M = ½ρAC_L (ω × v_rel)/|ω|,   F_seam ∝ C_seam·sin(2α)',
    plainSummary: (res) =>
      `Backspin (${res.p.spin.toFixed(0)} rad/s) and sidespin (${res.p.sidespin.toFixed(0)} rad/s) curve the ball via the Magnus effect, while an angled seam (${res.p.seamAngleDeg.toFixed(0)}°) models lateral swing.`,
    engineeringDetail: (res) =>
      `Ball orientation quaternion integrates actual ω(t) with exponential spin decay. Seam swing (C_seam = ${res.p.seamSwingCoeff.toFixed(2)}) is explicitly labelled as an empirical aerodynamic model.`,
    liveMetric: (res) => ({
      label: 'Spin Vector',
      value: `${res.p.spin.toFixed(0)} / ${res.p.sidespin.toFixed(0)} rad/s`,
    }),
    simTimeSelector: (res) => {
      if (!res.out) return 0.12;
      const tEnd = res.flight.length ? res.flight[res.flight.length - 1].t : res.out.time + 0.5;
      return res.out.time + (tEnd - res.out.time) * 0.52;
    },
  },
  {
    step: 12,
    title: 'Pitch Bounce',
    camera: 'full_pitch',
    highlightGroup: 'BALL',
    equation: 'v_z⁺ = −e·v_z⁻,   Δv_t = −μ(1+e)|v_z⁻|·t̂',
    plainSummary: (res) =>
      res.bouncePoint
        ? `The ball pitches at x = ${res.bouncePoint.x.toFixed(2)} m (y = ${(res.bouncePoint.y * 100).toFixed(1)} cm) at ${res.bouncePoint.speedKmh.toFixed(1)} km/h, rebounding with restitution e = ${res.p.cor.toFixed(2)}.`
        : 'Ball did not bounce before crossing the batter crease.',
    engineeringDetail: (res) =>
      `Oblique rigid-sphere Coulomb impulse (μ = ${res.p.mu.toFixed(2)}) couples tangential slip velocity to post-bounce spin (${res.bouncePoint ? res.bouncePoint.postSpin.toFixed(0) : '0'} rad/s).`,
    liveMetric: (res) => ({
      label: 'Bounce Length',
      value: res.bouncePoint ? `${res.bouncePoint.x.toFixed(2)} m` : 'Full toss',
    }),
    simTimeSelector: (res) => (res.bouncePoint ? res.bouncePoint.t : res.out ? res.out.time + 0.4 : 0.15),
  },
  {
    step: 13,
    title: 'Wicket Interaction',
    camera: 'wicket_impact',
    highlightGroup: 'WICKET',
    equation: 'J_imp = −(1+e_s)(v_rel·n̂) / (1/m_b + 1/m_s + r²/I_s)',
    plainSummary: (res) =>
      res.wicket.anyHit
        ? `Direct 5-body impact on ${res.wicket.stumpsHit.join(' & ')} stump(s), dislodging ${res.wicket.bailsDislodged.length} bail(s) with ${res.wicket.totalImpulseNs.toFixed(2)} N·s impulse!`
        : 'The delivery misses the wickets — all three stumps and both bails remain completely undisturbed.',
    engineeringDetail: (res) =>
      res.wicket.anyHit
        ? `Incoming ${res.wicket.incomingSpeedKmh.toFixed(1)} km/h → outgoing ${res.wicket.outgoingSpeedKmh.toFixed(1)} km/h; ΔE = ${res.wicket.energyTransferJ.toFixed(2)} J; deflection ${res.wicket.deflectionAngleDeg.toFixed(1)}°.`
        : 'Zero forced hits: stumps only move when exact ball-cylinder collision geometry overlaps.',
    liveMetric: (res) => ({
      label: 'Wicket Result',
      value: res.wicket.anyHit ? `HIT (${res.wicket.stumpsHit.join('+')})` : 'MISS',
    }),
    simTimeSelector: (res) =>
      res.wicket.strikeTime
        ? res.wicket.strikeTime + 0.04
        : res.stumpPlaneCrossing
          ? res.stumpPlaneCrossing.t
          : 0.65,
  },
  {
    step: 14,
    title: 'Follow-Through and Braking',
    camera: 'side_elevation',
    highlightGroup: 'ARM',
    equation: 'E_brake = ∫ max(0, −τ·q̇) dt',
    plainSummary: (res) =>
      `After releasing the ball, the shoulder servo smoothly brakes the arm to rest without striking the pedestal, recovering ${res.braking.toFixed(1)} J of regenerative braking energy.`,
    engineeringDetail: (res) =>
      `Peak arm angle reaches ${(res.peakQ * 180 / Math.PI).toFixed(1)}°. Braking torque reversal is exported directly to ANSYS transient CSVs as the secondary stress peak.`,
    liveMetric: (res) => ({
      label: 'Braking Energy',
      value: `${res.braking.toFixed(1)} J`,
    }),
    simTimeSelector: (res) => (res.out ? Math.min(res.T, res.out.time + 0.09) : 0.16),
  },
  {
    step: 15,
    title: 'Energy Audit',
    camera: 'cross_section',
    highlightGroup: 'ALL',
    equation: 'W_mech − ΔE_sys − E_diss = ε_residual (< 1%)',
    plainSummary: (res) =>
      `Total mechanical work put into the arm matches kinetic energy, gravity, and friction losses to within ${res.energyResidualPct.toFixed(4)}% (${res.err.toFixed(4)} J).`,
    engineeringDetail: (res) =>
      `Gross motor work: ${res.gross.toFixed(1)} J | Electrical draw: ${res.elec.toFixed(1)} J | Viscous/bearing losses: ${res.loss.toFixed(1)} J | Numerical balance residual: ${res.energyResidualPct.toFixed(4)}%.`,
    liveMetric: (res) => ({
      label: 'Energy Residual',
      value: `${res.energyResidualPct.toFixed(4)}%`,
    }),
    simTimeSelector: (res) => (res.out ? res.out.time : 0.1),
    section: true,
  },
  {
    step: 16,
    title: 'Motor Feasibility',
    camera: 'shoulder_drivetrain',
    highlightGroup: 'DRIVE',
    equation: 'τ_rms = √( (1/T_cycle) ∫ τ(t)² dt ) ≤ τ_rated',
    plainSummary: (res) =>
      `Over a ${res.p.cycle.toFixed(0)}-second delivery cycle, the shoulder servo averages ${res.stats[0].rms.toFixed(1)} N·m RMS vs its ${res.stats[0].rated.toFixed(1)} N·m continuous rating (${res.stats[0].feasibility}).`,
    engineeringDetail: (res) =>
      `Each actuator is independently classified against Mitsubishi MELSERVO-J4 / StepperOnline ratings: Shoulder=${res.stats[0].feasibility}, Wrist=${res.stats[1].feasibility}, Gate=${res.stats[2].feasibility}.`,
    liveMetric: (res) => ({
      label: 'Shoulder Status',
      value: res.stats[0].feasibility.replace(/_/g, ' '),
    }),
    simTimeSelector: () => 0.05,
  },
  {
    step: 17,
    title: 'Controller Comparison',
    camera: 'thumb_grip_closeup',
    highlightGroup: 'GATE',
    equation: 'D (Open ~20%)  vs  E (Local PD)  vs  F (4 ms Scalar Predictive)',
    plainSummary: () =>
      'Because the arm swings at ~44 rad/s, a 2 ms release timing error shifts elevation by ~5°, missing the ±1° target. Independent local encoder feedback (E/F) closes that loop.',
    engineeringDetail: () =>
      'Crucially, BowlingLab V26 keeps controllers and faults orthogonal: if upstream delay is shared with the local clock or physical separation shifts unpredictably, E and F drop honestly to ~20%.',
    liveMetric: (res) => ({
      label: 'Active Controller',
      value: res.controllerId,
    }),
    simTimeSelector: (res) => (res.out ? res.out.time : 0.09),
  },
  {
    step: 18,
    title: 'Statistical Reliability',
    camera: 'full_pitch',
    highlightGroup: 'ALL',
    equation: 'CI_95% = Wilson(k, n),   Claim >95% iff CI_lower > 95%',
    plainSummary: () =>
      'Open Research Mode to run 6 to 100,000 paired Monte Carlo deliveries with deterministic seeds, Wilson 95% confidence bounds, and 2D pitch landing heatmaps.',
    engineeringDetail: () =>
      'Retained balls are tracked separately from released balls so failed releases never contaminate mean velocity or elevation statistics.',
    liveMetric: (res) => ({
      label: 'Single-Run Verdict',
      value: res.acceptance.combinedSuccess ? 'PASS' : 'FAIL / REF',
    }),
    simTimeSelector: (res) => (res.bouncePoint ? res.bouncePoint.t : 0.5),
  },
  {
    step: 19,
    title: 'Engineering Limitations',
    camera: 'cross_section',
    highlightGroup: 'ARM',
    equation: 'ANSYS FEA = PENDING  |  Physical Hardware = NOT YET BUILT',
    plainSummary: () =>
      'This is a simulation-first engineering study. Structural stresses shown are closed-form analytical calculations; ANSYS FEA and physical rig testing remain external next steps.',
    engineeringDetail: (res) =>
      `Analytical Al 6061-T6 tube root bending stress is ${res.structural.tubeRootBendStressMPa.toFixed(1)} MPa (FoS ${res.structural.tubeFoS.toFixed(2)}×) under ${res.structural.peakTubeBendNm.toFixed(1)} N·m. Belt compliance & aerodynamic seam swing remain modelled assumptions.`,
    liveMetric: (res) => ({
      label: 'Tube Analytical FoS',
      value: `${res.structural.tubeFoS.toFixed(2)}× (ANALYTICAL)`,
    }),
    simTimeSelector: () => 0.05,
    section: true,
  },
  {
    step: 20,
    title: 'Final Conclusions',
    camera: 'bowler_perspective',
    highlightGroup: 'ALL',
    equation: '125 km/h & >95% Pass: CONDITIONAL on Isolated Local Timing',
    plainSummary: (res) =>
      `Config ${res.configKey} demonstrates how actuator sizing and independent release sensing govern fast bowling accuracy. Use Compare Mode (D vs F) or Research Mode to test every failure mode live.`,
    engineeringDetail: () =>
      'Verdict: 125 km/h with >95% reliability is supported in simulation ONLY under isolated local timing (Configs E/F) with intact TPU grip; shared clock delay or unpredictable separation drops reliability to ~20%.',
    liveMetric: (res) => ({
      label: 'Release Accuracy',
      value: res.acceptance.releaseAccurate ? 'PASS (±3%, ±1°)' : 'NOT MET',
    }),
    simTimeSelector: (res) => (res.out ? res.out.time : 0.09),
  },
];
