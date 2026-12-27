# BowlingLab V20 — Known Limitations & External Dependencies

1. **ANSYS Mechanical FEA Solve — `PENDING`**: The complete 21-column 0-NaN transient CSV load package and OpenCASCADE hollow-tube STEP assembly are exported, and the strict validator is implemented and tested, but ANSYS Mechanical itself is not installed on this macOS host. No fabricated FEA contours are displayed.
2. **Autodesk Fusion 360 Desktop Execution — `UNEXECUTED`**: `cad/V20_servo_fusion.py` is syntax-checked (`py_compile`) with corrected loop-count annular profile selection, but has not been executed inside a live Fusion desktop session.
3. **Physical Hardware Prototype — `NOT BUILT`**: All performance metrics, motor temperatures, TPU grip capacities, and 6 pitch presets are simulation results rather than instrumented rig measurements.
4. **Config C Spring Dynamics**: Published reference speed (`128.75 km/h` / `80 mph` from HIJ 2021) only; spring stiffness, preload, and latch kinematics were not published in full and are not simulated.
5. **Empirical Aerodynamics & Seam Swing**: Lateral seam swing uses a documented empirical model (`C_seam sin 2α`) rather than wind-tunnel CFD tables.
6. **Scalar Predictive Controller**: Config F implements a constrained `4 ms` scalar predictive gate correction, not a full multi-joint nonlinear MPC optimization.
7. **Transmission Compliance**: Belt elasticity, tooth backlash, and bearing raceway micro-slip are omitted from the rigid-body solver.
8. **Offline Fonts**: CSS stacks reference Inter & JetBrains Mono with native system fallbacks (`-apple-system`, `SFMono-Regular`, `Menlo`) for zero external network dependency.
