# BowlingLab V22 — University Viva & Technical Examination Guide

## Quick Elevator Pitch
BowlingLab V22 is a coupled 3-DOF forward-dynamics simulator, OpenCASCADE parametric CAD model, and broadcast-grade 3D cricket stadium workbench built to investigate whether an anthropometric robotic bowling arm inspired by **Bickramdass, Persad & Loutan Jr. (2021)** (*HighTech and Innovation Journal*, DOI `10.28991/HIJ-2021-02-02-04`) can reliably bowl **125 km/h** deliveries within **±3% speed** and **±1° release elevation**.

## Frequently Asked Viva Questions & Exact Answers

1. **Is the ball speed forced or animated?**
   No. The arm integrates `M(q)q̈ + C(q,q̇)q̇ + G(q) + F(q̇) = Bτ + JᵀF_c` at `dt = 0.10 ms` (verified against an independent Python RK4 solver and C++17 solver). The ball separates naturally when contact normal force drops or gate clearance reaches `0.72 rad`, inheriting exact position, velocity, and spin.
2. **Why does Config A only reach 8.10 km/h?**
   Config A uses a StepperOnline `34HS59-6004D-E1000` (6.3 N·m dynamic limit) driving a heavy `2.187 kg` bar through a 3:1 reduction. Torque collapses rapidly above ~150 RPM, starving the arm of acceleration energy.
3. **Why is Config C not marked PASS?**
   Config C displays the published **80 mph (128.75 km/h)** launch speed from HIJ 2021. Because spring stiffness, cam geometry, and latch kinematics were omitted from the paper, marking it `PASS` would fabricate an uncomputed result. It is locked as `PUBLISHED REFERENCE`.
4. **Why does a ±2 ms jitter cause Config D to drop to ~20% reliability?**
   At 125 km/h on a `0.80 m` radius, the arm rotates at roughly `~44 rad/s` (`~2.52°/ms`). A ±2 ms timing shift shifts release elevation by roughly `±5°`, far outside the `±1.0°` acceptance window.
5. **Does Config F always beat Config E?**
   No — our honest 1,000-trial CRN study (`seed = 22002`) shows Config F beat E in only **1 of 12** scenarios (`+1.0 ms` extra sensor lag), while actually trailing E under large `±4 ms` jitter (`97.5%` vs `99.9%`). V22's causal observer (`local_adaptive`) improves `+1.0 ms` lag by `+16.8 pp` and faulted timing by `+1.5..+2.7 pp` without looking into the future, at the expense of nominal phase lag (`94.7%`).
6. **What is physically verified vs pending?**
   OpenCASCADE hollow-tube CAD (`169,520.34 mm³`, `0.457705 kg`, `0.00%` error), energy conservation (`<0.05%`), Python RK4 17-criterion parity (`11/11`), and C++17 cross-check (`Δv ≤ 0.067%`) are verified. **ANSYS FEA (`structurallyVerified`), native Fusion 360 GUI execution, and physical prototype testing remain `PENDING`.**
7. **How did V22 fix the V21 Ball #6 Replay bug?**
   By introducing a single immutable `activeDeliveryRecord` (containing SHA-256 hashes, dynamics, flight, bounce, and 5-body wicket frames) read identically by Simulation, Engineering, Machine, Telemetry, Report Modal, and ANSYS CSV exports.
