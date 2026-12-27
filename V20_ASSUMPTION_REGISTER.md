# BowlingLab V20 — Assumption Register & Data Provenance

All major parameters and assumptions are classified using `MANUFACTURER_DATA`, `RESEARCH_PAPER`, `CAD_DERIVED`, `ANALYTICAL_ESTIMATE`, `SIMULATION_ASSUMPTION`, `EXPERIMENTALLY_MEASURED`, or `UNVERIFIED`.

| Subsystem | Key Assumption / Limitation | Classification | Impact & Mitigation |
|---|---|---|---|
| Config C (HIJ 2021) | `128.75 km/h` (`80 mph`) published reference; spring stiffness/pre-tension not published | `RESEARCH_PAPER` | Locked as non-solved reference; never awarded simulated PASS |
| Stepper `34HS59-6004D-E1000` | Official 60 V torque-speed table (`9.0 N·m → 1.25 N·m`) | `MANUFACTURER_DATA` | Exact table in `src/actuators/motorDatabase.ts` |
| Servo `HG-JR703`, `HG-KR43/13/23` | Rated/peak torque, speed, rotor inertia from MELSERVO-J4 docs | `MANUFACTURER_DATA` | Thermal duty uses simplified first-order winding model (`SIMULATION_ASSUMPTION`) |
| Main Arm Geometry | Hollow Al 6061-T6 tube, 40 OD × 36 ID × 710 mm, `ρ = 2700 kg/m³` | `CAD_DERIVED` | Verified via OpenCASCADE STEP re-import (`0.00000%` error) |
| Transmission Loss | Constant efficiency `η` (`0.92` nominal) without tooth backlash or belt creep | `SIMULATION_ASSUMPTION` | User-adjustable & included in MC uncertainty |
| Pocket Retention & Friction | Empirical retention curve (`cap = 290 N`, `μ_grip = 0.65`, worn `210 N / 0.42`) | `SIMULATION_ASSUMPTION` | Requires physical benchtop pull-test calibration |
| Timing Jitter | Uniform `±2.0 ms` upstream jitter; `0.30 ms` local optical encoder loop | `SIMULATION_ASSUMPTION` | Tested across nominal, shared-clock, and separation-shift faults |
| Pitch Conditions (6 presets) | `cor ∈ [0.43, 0.64]`, `mu ∈ [0.27, 0.46]` | `SIMULATION_ASSUMPTION` | Clearly labelled estimated presets in UI & docs |
| Seam Swing Force | Empirical `C_seam · sin(2α)` lateral force term | `SIMULATION_ASSUMPTION` | Zero when disabled; not wind-tunnel calibrated |
| Structural Stress & FoS | Closed-form Euler-Bernoulli / von Mises beam theory | `ANALYTICAL_ESTIMATE` | Marked `ANALYTICAL`; ANSYS FEA remains `PENDING` |
| Physical Hardware Rig | No physical prototype built or instrumented yet | `UNVERIFIED` | See `V20_EXPERIMENTAL_VALIDATION_PLAN.md` |
