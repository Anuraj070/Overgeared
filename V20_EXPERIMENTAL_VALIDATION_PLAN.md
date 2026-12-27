# BowlingLab V20 — Experimental Validation Plan (Next Hardware Phase)

Because BowlingLab V20 is a **simulation-first** engineering platform, numerical agreement across TypeScript, Python RK4, and C++17 does **not** prove physical validity. The following benchtop validation plan bridges simulation to hardware:

1. **Mass & Inertia Measurement**: Weigh fabricated arm, wrist clevis, thumb gate, and fasteners on a `0.1 g` scale; measure pitch moment of inertia via bifilar pendulum tests (`target ≤ 2%` error vs `cad/cad_mass_properties.json`).
2. **TPU Grip Pull-Test Calibration**: Instrument ball-cradle separation force with a load cell across dry, worn, and dusty leather balls to replace empirical `retention = 290 N` / `μ_grip = 0.65` assumptions.
3. **High-Speed Release Timing & Kinematics**: Film release with a `≥ 2,000 fps` high-speed camera and optical trigger gate to measure true release jitter, physical separation delay, and launch speed/elevation.
4. **Actuator & Thermal Telemetry**: Log drive bus voltage, phase current, encoder velocity, and winding temperature across repeated 60-ball spells at `10 s` cycle time.
5. **ANSYS Transient FEA Execution**: Import `cad/V20_servo_structural.step` and `ansys/<CFG>_loads.csv` into ANSYS Mechanical, run mesh-convergence verification (`≥ 3` refinements), and import the strict JSON output back into V20.
6. **Aerodynamic & Pitch Bounce Calibration**: Measure ball trajectories via twin-camera tracking and radar to calibrate `Cd`, Magnus lift, seam swing, and pitch `cor`/`mu` presets against real turf conditions.
