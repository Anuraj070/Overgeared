// BowlingLab V26 — Strict Engineering Domain Types
// Architecture Guarantee: Unified immutable delivery record, orthogonal controller/faults,
// explicit 8-state lifecycle, 7-gate acceptance, and 8-category scientific provenance.

export const SOFTWARE_VERSION = '26.0.0';
export const SOLVER_VERSION = 'rk2-3dof-v26.0';
export const CAD_REVISION = 'v26-cad-r1';
export const ACCEPTANCE_REVISION = 'v24-acc-r1';
export const LOAD_SCHEMA_VERSION = 'v22-loads-1';

export type ConfigKey = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';

// 5 Dedicated Workspaces (Presentation = simulation, Engineering = machine+engineering, Research = research+compare)
export type WorkspaceId = 'simulation' | 'machine' | 'engineering' | 'research' | 'compare';
export type OperatingMode = 'presentation' | 'engineering' | 'research';

export type ThemeMode = 'dark' | 'light';

// V22 — 4 Distinct Stadium Lighting Environments + Engineering Studio
export type EnvironmentTheme = 'day_match' | 'golden_hour' | 'overcast' | 'night_match' | 'engineering_studio';

// V22 — Graphics Quality Presets (Low / Medium / High / Ultra / Auto)
export type GraphicsPresetId = 'auto' | 'low' | 'medium' | 'high' | 'ultra';

// 4 Crowd Occupancy Options
export type CrowdDensityId = 'empty' | 'practice' | 'partial' | 'full';

// 6 Interactive Pitch Conditions
export type PitchConditionId = 'balanced' | 'green' | 'dry' | 'hard' | 'dusty' | 'damp';

// Strictly orthogonal controller algorithms (NEVER overloaded with physical faults)
export type ControllerId =
  | 'open_loop'          // Config A/B baseline feedforward + joint PD
  | 'v16_delayed'        // Config D open-timing release with upstream jitter
  | 'local_pd'           // Config E independent 0.30 ms local optical encoder PD
  | 'local_predictive'   // Config F 4 ms constrained scalar predictive gate correction (V21 baseline preserved)
  | 'phase_locked'       // V24 sampled shoulder-phase gate reference
  | 'local_adaptive'     // V22 causal past-only latency-compensated adaptive gate controller
  | 'slow_calibration'   // Batch-level slow angle-trim calibration over 100-ball blocks
  | 'published_reference'; // Config C published HIJ 2021 launch speed reference (NOT solved)

// Strictly orthogonal physical & timing fault model
export interface FaultModel {
  sharedTimingDelay: boolean;            // Upstream jitter corrupts BOTH command & local clock
  unpredictableSeparationShift: boolean; // Physical ball separation shifts unpredictably (±jitter)
  gripWear: boolean;                     // Worn TPU pads: retention 210 N, μ_grip 0.42
  motorThermalDerate: boolean;           // Hot winding current derate to 82%
  extraSensorLagMs: number;              // Additional encoder latency beyond nominal [ms]
  encoderNoiseMult: number;              // Multiplier on encoder angular noise (1.0 = nominal)
}

export const NOMINAL_FAULTS: FaultModel = {
  sharedTimingDelay: false,
  unpredictableSeparationShift: false,
  gripWear: false,
  motorThermalDerate: false,
  extraSensorLagMs: 0,
  encoderNoiseMult: 1.0,
};

// V22 Section 15 — 8 Exact Scientific Provenance Categories
export type ProvenanceCategory =
  | 'MEASURED'
  | 'MANUFACTURER'
  | 'CAD_DERIVED'
  | 'LITERATURE'
  | 'CALCULATED'
  | 'ASSUMED'
  | 'FEA_VERIFIED'
  | 'UNVERIFIED';

export type ActuatorFeasibilityClass =
  | 'WITHIN_MODELLED_LIMITS'
  | 'MARGINAL'
  | 'INFEASIBLE'
  | 'INSUFFICIENT_EVIDENCE';

export type CameraPresetId =
  | 'stadium_aerial'
  | 'broadcast_bowling'
  | 'isometric_overview'
  | 'full_machine'
  | 'shoulder_drivetrain'
  | 'wrist_mechanism'
  | 'thumb_grip_closeup'
  | 'ball_separation'
  | 'ball_follow'
  | 'full_pitch'
  | 'batter_perspective'
  | 'bowler_perspective'
  | 'side_elevation'
  | 'top_plan'
  | 'wicket_impact'
  | 'exploded_assembly'
  | 'cross_section';

export type DeliveryPresetId =
  | 'v17_nominal'
  | 'good_length'
  | 'full_length'
  | 'yorker'
  | 'short_pitched'
  | 'bouncer'
  | 'inswing'
  | 'outswing'
  | 'off_spin'
  | 'leg_spin';

export type BallSurfaceCondition = 'new_shine' | 'standard' | 'scuffed_old';

export interface OverlayFlags {
  velocityVectors: boolean;
  accelerationVectors: boolean;
  angularVelocity: boolean;
  appliedTorque: boolean;
  gravitationalForce: boolean;
  contactForces: boolean;
  jointReactionForces: boolean;
  centresOfGravity: boolean;
  jointAxes: boolean;
  angularDisplacement: boolean;
  ballTrajectory: boolean;
  predictedTrajectory: boolean;
  actualReleasePoint: boolean;
  intendedReleasePoint: boolean;
  positionError: boolean;
  mechanicalLoading: boolean;
}

export interface SimulationParams {
  L: number;              // Shoulder-to-wrist length [m]
  H: number;              // Wrist-to-ball-center length [m]
  ma: number;             // Main arm mass [kg]
  mh: number;             // Wrist/hand assembly mass [kg]
  mt: number;             // Thumb gate mass [kg]
  ratio: number;          // Shoulder gear/belt reduction ratio
  peak: number;           // Shoulder motor peak torque [N·m]
  wp: number;             // Wrist motor peak torque [N·m]
  tp: number;             // Thumb gate motor peak torque [N·m]
  V: number;              // Bus voltage [V]
  jitter: number;         // Release timing disturbance [ms]
  separationShiftMs?: number; // Independent physical separation fault offset when shared delay is also active
  gateGain: number;       // Gate proportional gain [N·m/rad]
  noise: number;          // Gate encoder noise [deg]
  delaySense: number;     // Sensor feedback lag [ms]
  lag: number;            // Current-loop lag [ms]
  lever: number;          // Gate contact reaction lever arm [mm]
  retention: number;      // Pocket retention capacity [N]
  goal: number;           // Target ball velocity [km/h]
  angle: number;          // Target release elevation [deg] (negative = downward)
  spin: number;           // Target pitch-plane backspin/topspin ω_y [rad/s]
  sidespin: number;       // 3D off/leg spin ω_z [rad/s]
  rifleSpin: number;      // 3D seam-roll / gyro spin ω_x [rad/s]
  seamAngleDeg: number;   // Seam orientation relative to flight [deg]
  aimYawDeg: number;      // Initial lateral aim angle [deg]
  windX: number;          // Ambient tailwind (+) / headwind (-) [m/s]
  windY: number;          // Ambient crosswind along +Y [m/s]
  surfaceCondition: BallSurfaceCondition;
  ball: number;           // Ball mass [kg]
  grip: number;           // Pad friction coefficient μ_grip
  pre: number;            // Pad preload normal force [N]
  lead: number;           // Gate opening lead time [ms]
  flick: number;          // Wrist flick timing offset [ms]
  spring: number;         // Gate return spring stiffness [N·m/rad]
  eta: number;            // Transmission efficiency
  cycle: number;          // Repetition cycle time [s]
  cor: number;            // Pitch restitution coefficient
  mu: number;             // Pitch Coulomb friction coefficient
  gain: number;           // Global PD gain multiplier
  mode: number;           // 0 = active wrist, 1 = passive wrist
  cd: number;             // Aerodynamic drag coefficient
  lift: number;           // Magnus lift coefficient multiplier
  seamSwingCoeff: number; // Empirical lateral seam swing coefficient (0 = neutral)
  damping: number;        // Joint viscous damping multiplier
  current: number;        // Current limit percentage [%]
  gravity: number;        // Gravitational acceleration [m/s²] (9.81 nominal; 0 for analytical test)
  gearBacklashDeg?: number; // Optional shoulder gear backlash deadband [deg] (0 = ideal nominal)
}

export interface MotorSample {
  rpm: number;
  cmd: number;
  applied: number;
  limit: number;
  current: number;
  power: number;
  elecPower: number;
}

export interface DynamicsRecord {
  time: number;
  q: [number, number, number];
  w: [number, number, number];
  a: [number, number, number];
  spin: number;
  phi: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  ax: number;
  az: number;
  force: number;
  normal: number;
  slip: number;
  gap: number;
  alpha: number;
  seen: number;
  phaseEst: number;
  adjust: number;
  reactionT: number;
  E: number;
  KE: number;
  PE: number;
  ballTransKE: number;
  ballRotKE: number;
  pin: number;
  diss: number;
  motors: [MotorSample, MotorSample, MotorSample];
  tau: [number, number, number];
  shoulderReaction: [number, number];
  wristReaction: [number, number];
  ballOnGrip: [number, number];
  held: boolean;
}

export interface MotorSummary {
  name: string;
  model: string;
  peak: number;
  peakJointTorque: number;
  rpm: number;
  maxRpmRating: number;
  over: number;            // Total clip time [s]
  preReleaseOver: number;  // Pre-release clip time [s]
  sq: number;
  work: number;
  brake: number;
  heat: number;
  power: number;
  peakElecPower: number;
  peakCurrentA: number;
  maxCurrentRatingA: number;
  need: number;
  rms: number;
  rated: number;
  peakRating: number;
  copper: number;
  temp: number;
  torqueMarginPct: number;
  rmsMarginPct: number;
  thermalMarginC?: number;
  sustainableBallsPerMin?: number;
  limitingFactor?: string;
  backEmfMarginPct?: number;
  feasibility: ActuatorFeasibilityClass;
  feasibilityReason: string;
}

export interface ReleaseEvent {
  time: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speed: number;    // km/h
  angle: number;    // deg
  spin: number;     // rad/s
  phi: number;
  gap: number;
  seen: number;
  force: number;
  normal: number;
  slip: number;
  adjust: number;
  intendedX: number;
  intendedZ: number;
  positionErrorMm: number;
  timingErrorMs: number;
}

export interface FlightSample3D {
  t: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  phi: number;
  speed: number;
  bounced: boolean;
}

export interface StumpState {
  id: 'off' | 'middle' | 'leg';
  y0: number;
  hit: boolean;
  hitTime: number | null;
  hitHeight: number | null;
  impulseNs: number;
  pos: [number, number, number];
  vel: [number, number, number];
  rot: [number, number, number];
  angVel: [number, number, number];
}

export interface BailState {
  id: 'off_bail' | 'leg_bail';
  y0: number;
  dislodged: boolean;
  dislodgeTime: number | null;
  pos: [number, number, number];
  vel: [number, number, number];
  rot: [number, number, number];
  angVel: [number, number, number];
}

export interface WicketFrame {
  t: number;
  stumps: StumpState[];
  bails: BailState[];
  ballPos: [number, number, number];
  ballVel: [number, number, number];
}

export interface WicketImpactMetrics {
  anyHit: boolean;
  stumpsHit: ('off' | 'middle' | 'leg')[];
  bailsDislodged: ('off_bail' | 'leg_bail')[];
  strikeTime: number | null;
  impactLocationM: [number, number, number] | null;
  incomingSpeedKmh: number;
  outgoingSpeedKmh: number;
  totalImpulseNs: number;
  impactAngleDeg: number;
  energyTransferJ: number;
  deflectionAngleDeg: number;
  deflectedVel: [number, number, number];
  frames: WicketFrame[];
}

export interface StructuralValidationSummary {
  status: 'ANALYTICAL' | 'IMPORTED' | 'PENDING';
  peakShaftTorqueNm: number;
  peakTubeBendNm: number;
  shaftShearStressMPa: number;
  shaftVonMisesMPa: number;
  shaftFoS: number;
  tubeRootBendStressMPa: number;
  tubeYieldMPa: number;
  tubeFoS: number;
  tubeTipDeflectionMm: number;
  peakBearingRadialLoadN: number;
  peakWristLoadN: number;
  peakGateLoadNm: number;
  baseOverturningMomentNm: number;
  firstNaturalFreqHz: number;
  fatigueEnduranceMPa: number;
  fatigueFoS: number;
  notes: string[];
}

// V22 Section 5 — 7 Distinct Acceptance Gates (never merged into one misleading green PASS)
export interface AcceptanceEvaluation {
  isLiteratureReference: boolean;
  ballReleased: boolean;
  targetVelocityAchieved: boolean;
  releaseAccuracyAchieved: boolean;
  actuatorFeasible: boolean;
  thermalFeasible: boolean;
  structurallyVerified: boolean;   // Strictly false until real ANSYS FEA is imported & verified
  overallCombinedAcceptance: boolean; // Release + actuator + thermal (FEA tracked explicitly separately)
  // Preserved legacy aliases for backward test compatibility
  passVelocity: boolean;
  passAngle: boolean;
  passClear: boolean;
  passNoPreReleaseClip: boolean;
  passNoFullCycleClip: boolean;
  releaseAccurate: boolean;      // Official V17/V21 release acceptance (all 4 release rules)
  motorFeasible: boolean;        // All 3 actuators within modelled limits or marginal
  fullCycleFeasible: boolean;    // Release accurate + no full-cycle clipping + RMS <= rated
  landingAccurate: boolean;      // Bounce within ±1.0 m of target (reported separately)
  wicketHit: boolean;            // Independent 5-body wicket contact
  combinedSuccess: boolean;      // releaseAccurate && motorFeasible && thermalFeasible (never true for Config C!)
  failureReasons: string[];
}

export interface SimulationResult {
  configKey: ConfigKey;
  controllerId: ControllerId;
  faultModel: FaultModel;
  isLiteratureReference: boolean;
  referenceNote?: string;
  p: SimulationParams;
  dt: number;
  T: number;
  records: DynamicsRecord[];
  out: ReleaseEvent | null;
  stats: [MotorSummary, MotorSummary, MotorSummary];
  reason: 'Gate clear' | 'Grip overload' | 'Pocket slip' | 'Retained' | 'Published reference';
  peakForce: number;
  peakSlip: number;
  peakBend: number;
  peakShaftTorqueNm: number;
  peakTubeBendNm: number;
  gross: number;
  braking: number;
  elec: number;
  loss: number;
  work: number;
  delta: number;
  err: number;
  energyResidualPct: number;
  peakQ: number;
  massMatrixSymmetric: boolean;
  massMatrixPD: boolean;
  flight: FlightSample3D[];
  predictedFlight: FlightSample3D[];
  bouncePoint: { t: number; x: number; y: number; z: number; speedKmh: number; postSpin: number } | null;
  stumpPlaneCrossing: { t: number; x: number; y: number; z: number; speedKmh: number } | null;
  wicket: WicketImpactMetrics;
  structural: StructuralValidationSummary;
  acceptance: AcceptanceEvaluation;
  warnings: { level: 'ok' | 'warn' | 'err'; text: string }[];
}

export interface PracticeRunPoint {
  i: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  timingErrMs: number;
  pass: boolean;
  retained: boolean;
  bounced?: boolean;
  reason: string;
  clipped: boolean;
  wicketHit: boolean;
  targetHit: boolean;
}

export interface UncertaintyConfig {
  jitterRangeMs: number;
  armMassPct: number;
  wristMassPct: number;
  thumbMassPct: number;
  ballMassRangeKg: number;
  lagRangeMs: number;
  flickRangeMs: number;
  retentionRangeN: number;
  leverRangeMm: number;
  etaRange: number;
  gripRange: number;
  aimYawDegRange: number;
  cdRange: number;
  corRange: number;
  muRange: number;
  windXRangeMs: number;
  windRangeMs: number;
  spinRangeRadS: number;
}

export const DEFAULT_UNCERTAINTY: UncertaintyConfig = {
  jitterRangeMs: 2.0,
  armMassPct: 10,
  wristMassPct: 15,
  thumbMassPct: 0.0,
  ballMassRangeKg: 0.0025,
  lagRangeMs: 0.5,
  flickRangeMs: 2.0,
  retentionRangeN: 70,
  leverRangeMm: 2.0,
  etaRange: 0.04,
  gripRange: 0.13,
  aimYawDegRange: 0.18,
  cdRange: 0.0,
  corRange: 0.0,
  muRange: 0.0,
  windXRangeMs: 0.0,
  windRangeMs: 0.0,
  spinRangeRadS: 0.0,
};

export const ZERO_UNCERTAINTY: UncertaintyConfig = {
  jitterRangeMs: 0,
  armMassPct: 0,
  wristMassPct: 0,
  thumbMassPct: 0,
  ballMassRangeKg: 0,
  lagRangeMs: 0,
  flickRangeMs: 0,
  retentionRangeN: 0,
  leverRangeMm: 0,
  etaRange: 0,
  gripRange: 0,
  aimYawDegRange: 0,
  cdRange: 0,
  corRange: 0,
  muRange: 0,
  windXRangeMs: 0,
  windRangeMs: 0,
  spinRangeRadS: 0,
};

export interface MonteCarloSummary {
  experimentId: string;
  inputFingerprint: string;
  configKey: ConfigKey;
  controllerId: ControllerId;
  faultModel: FaultModel;
  zeroUncertainty: boolean;
  seed: number;
  total: number;
  completed: number;
  releasedCount: number;
  retainedCount: number;
  /** Legacy release-only metric, retained for comparison. */
  passed: number;
  combined: { count: number; pct: number; lowerPct: number; upperPct: number };
  motor: { count: number; pct: number; lowerPct: number; upperPct: number };
  thermal: { count: number; pct: number; lowerPct: number; upperPct: number };
  fullCycle: { count: number; pct: number; lowerPct: number; upperPct: number };
  flightEvaluated: boolean;
  /** Mechanical + planned landing, no wicket requirement (null if flight omitted). */
  deliveryAcceptance?: { count: number; pct: number; lowerPct: number; upperPct: number } | null;
  passPct: number;
  wilsonLowerPct: number;
  wilsonUpperPct: number;
  exceeds95LowerBound: boolean;
  meanSpeedKmh: number;
  medianSpeedKmh: number;
  speedSdKmh: number;
  p05SpeedKmh: number;
  p95SpeedKmh: number;
  meanAngleDeg: number;
  medianAngleDeg: number;
  angleSdDeg: number;
  p05AngleDeg: number;
  p95AngleDeg: number;
  earlyCount: number;
  clipCount: number;
  angleMissCount: number;
  speedMissCount: number;
  wicketHitPct: number;
  targetHitPct: number;
  targetX: number;
  targetY: number;
  targetRadiusM: number;
  elapsedMs: number;
  etaMs: number;
  points: PracticeRunPoint[];
  angleHistBins: { x0: number; x1: number; count: number }[];
  speedHistBins: { x0: number; x1: number; count: number }[];
}

export type AnsysAnalysisType =
  | 'static_structural'
  | 'transient_structural'
  | 'modal'
  | 'fatigue';

export type AnsysValidationStatus =
  | 'VERIFIED_IMPORTED'
  | 'UNCONVERGED_INSPECTION'
  | 'REJECTED';

export interface AnsysImportedResults {
  fileName: string;
  importedAt: string;
  solverVersion: string;
  analysisType: AnsysAnalysisType;
  loadCase: string;
  configKey?: ConfigKey;
  cadRevision?: string;
  loadHistoryFingerprint?: string;
  loadHistorySha256?: string;
  structuralAnalysisSha256?: string;
  unitSystem?: string;
  materialAssignment?: string;
  boundaryConditionRevision?: string;
  meshElements?: number;
  meshConverged?: boolean;
  status: AnsysValidationStatus;
  compatible: boolean;
  compatibilityNote: string;
  validationErrors: string[];
  maxVonMisesMPa?: number;
  maxPrincipalStressMPa?: number;
  maxEquivalentStrain?: number;
  maxTotalDeformationMm?: number;
  minFactorOfSafety?: number;
  naturalFrequenciesHz?: number[];
  maxContactPressureMPa?: number;
  fatigueLifeCycles?: number;
  minFatigueFoS?: number;
  notes?: string;
}

export type ExperimentStatus =
  | 'DRAFT'
  | 'ACTIVE'
  | 'RUNNING'
  | 'COMPLETED'
  | 'ARCHIVED'
  | 'INVALIDATED';

// Immutable Experiment Record (Defect 2 Complete Architecture)
export interface ExperimentSnapshot {
  experimentId: string;
  parentExperimentId?: string | null;
  label?: string;
  softwareVersion: string;
  solverVersion: string;
  cadRevision: string;
  acceptanceRevision: string;
  configKey: ConfigKey;
  controllerId: ControllerId;
  params: SimulationParams;
  faultModel: FaultModel;
  pitchCondition: PitchConditionId;
  uncertainty?: UncertaintyConfig;
  zeroUncertainty?: boolean;
  seed?: number;
  sampleCount?: number;
  targetX?: number;
  targetY?: number;
  targetRadiusM?: number;
  dt: number;
  controllerSampleMs: number;
  inputFingerprint: string;
  loadHistoryFingerprint: string;
  structuralAnalysisSha256?: string;
  stepGeometrySha256?: string;
  timestampIso: string;
  status: 'CURRENT' | 'HISTORICAL' | 'SUPERSEDED' | 'INCOMPLETE' | 'COMPLETED' | 'ARCHIVED' | 'INVALIDATED';
  deliveryResult: SimulationResult;
  monteCarlo: MonteCarloSummary | null;
  ansys: AnsysImportedResults | null;
}

// V22 Bug 2 — Explicit 8-State Simulation Lifecycle (NEVER shows RUNNING/IN PLAY when paused at 0!)
export type DeliveryLifecycleState =
  | 'READY'
  | 'RUNNING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'REPLAYING'
  | 'REPLAY_PAUSED'
  | 'MODIFIED'
  | 'INVALID';

export type DeliveryFlightPhase =
  | 'PRE_SWING'
  | 'ACCELERATING'
  | 'RELEASED'
  | 'IN_FLIGHT'
  | 'BOUNCED'
  | 'WICKET_CONTACT'
  | 'MISS'
  | 'FINISHED';

export interface StructuralAnalysisIdentity {
  loadHistorySha256: string;
  structuralAnalysisSha256: string;
  stepGeometrySha256: string;
  cadRevision: string;
  loadSchemaVersion: string;
  materialAssignment: string;
  boundaryConditionRevision: string;
  contactDefinitionRevision: string;
  coordinateSystem: string;
  units: string;
  configKey: ConfigKey;
  analysisType: AnsysAnalysisType;
  solverVersion: string;
  controllerId: ControllerId;
  faultSummary: string;
}

export interface RecordedDeliverySampledInputs {
  jitterMs: number;
  aimYawDeg: number;
  seedUsed: number;
  drawIndex: number;
}

export interface RecordedDelivery {
  deliveryId: string;
  experimentId?: string;
  overId: string | null;
  ballNumber: number;
  presetId: DeliveryPresetId;
  configKey: ConfigKey;
  controllerId: ControllerId;
  controllerRevision?: string;
  solverVersion?: string;
  cadRevision?: string;
  acceptanceRevision?: string;
  pitchCondition: PitchConditionId;
  faultModel: FaultModel;
  inputParameters?: Partial<SimulationParams>;
  effectiveParams: SimulationParams;
  sampledInputs: RecordedDeliverySampledInputs;
  seed?: number;
  dt: number;
  recordedAtIso: string;
  loadHistorySha256?: string;
  structuralAnalysisSha256?: string;
  stepGeometrySha256?: string;
  isReplaySource?: boolean;
  result: SimulationResult;
}

export interface OverDeliveryRecord {
  ballNumber: number; // 1..6
  presetId: DeliveryPresetId;
  result: SimulationResult;
  seedUsed: number;
  recorded?: RecordedDelivery;
}

export interface RenderDiagnostics {
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  simComputeMs: number;
  workerMs: number;
  activeQuality: Exclude<GraphicsPresetId, 'auto'>;
}

export interface ParameterEntry {
  id: string;
  name: string;
  symbol: string;
  value: string | number;
  unit: string;
  category: ProvenanceCategory;
  source: string;
  sourceRef: string;
  uncertainty: string;
  configs: string;
  lastVerified: string;
  validationStatus: string;
  assumptions: string;
}

export interface CadComponentMass {
  id: string;
  name: string;
  assembly: 'v26_servo' | 'v26_benchtop';
  group: 'FIX' | 'ARM' | 'WRIST' | 'GATE' | 'BALL' | 'DRIVE' | 'ENCLOSURE' | 'SENSOR';
  loadBearing: boolean;
  material: string;
  densityKgM3: number;
  massKg: number;
  comLocalM: [number, number, number];
  inertiaTensorKgM2: [[number, number, number], [number, number, number], [number, number, number]];
  principalInertiaKgM2: [number, number, number];
  jointOriginM: [number, number, number];
  dimensionsMm: string;
  provenance: ProvenanceCategory;
  notes: string;
}

export interface CadMassPropertiesFile {
  generatedAt: string;
  cadRevision: string;
  unitSystem: 'SI (m, kg, kg*m^2)';
  assemblies: Record<string, {
    totalMassKg: number;
    movingMassKg: number;
    armEffectiveLengthM: number;
    wristEffectiveLengthM: number;
    shoulderAxisHeightM: number;
    components: CadComponentMass[];
    consistencyChecks: {
      name: string;
      cadValue: number;
      simValue: number;
      unit: string;
      diffPct: number;
      status: 'PASS' | 'WARN' | 'FLAG';
      note: string;
    }[];
    integrityChecks?: {
      check: string;
      passed: boolean;
      detail: string;
    }[];
    omittedComponents?: string[];
  }>;
}
