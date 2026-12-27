# BowlingLab V20 — University Viva & Technical Presentation Guide

## 60-Second Elevator Pitch
"BowlingLab V20 — Stadium Edition is a simulation-first engineering workbench modeling an anthropometric 3-DOF robotic cricket bowling arm inside a full 360° 3D stadium. Inspired by Bickramdass et al. (HIJ 2021), it asks whether closed-loop servos can reliably bowl `125 km/h` within `±3%` speed and `±1°` elevation under `±2 ms` timing jitter. We verify the exact same physics across three independent solvers (TypeScript RK2, Python RK4, C++17), export an OpenCASCADE-verified hollow aluminium arm STEP (`0.457705 kg`, `0.00000%` error), and honestly report both successes (`100%` isolated local timing) and failures (`19.3%` shared clock delay, `48.5%` worn grip, `0%` overloaded arm mass)."

## Top 8 Likely Viva Questions & Crisp Answers
1. **Why is Config A only `8.10 km/h`?** — It uses the official StepperOnline `34HS59-6004D-E1000` 60 V datasheet curve (`9.0 N·m → 1.25 N·m`), which saturates under the inertial torque demand of a `125 km/h` swing.
2. **Why is Config C not marked PASS?** — Because HIJ 2021 published the `80 mph` (`128.75 km/h`) speed but omitted full spring/latch parameters; marking an unsolved reference as PASS would violate scientific integrity.
3. **Why does a `±2 ms` jitter cause a `~5°` error?** — At `125 km/h`, the arm rotates at `~44 rad/s` (`~2.5°/ms`), so `2 ms × 2.5°/ms ≈ 5°`, failing the `±1°` window unless local encoder feedback closes the loop.
4. **Did you fake the hollow arm geometry in CAD?** — No. V19 had a `40×40 mm` solid box (`3.07 kg`). V20 regenerated it in OpenCASCADE (`build123d 0.15.0`) and independently re-imported the STEP: `169,520.34 mm³`, `0.457705 kg`, `0.00000%` error.
5. **What proves your physics engine isn't hardcoded?** — Independent Python RK4 (`10/10` cases, `Δv ≤ 0.056%`) and C++17 (`4/4` cases, `Δv ≤ 0.067%`), plus changing arm mass to `2.79 kg` drops speed to `97.57 km/h` and pass rate from `100%` to `0.00%` live in the browser.
6. **How do you prevent stale reports?** — Every experiment carries a dual FNV-1a canonical fingerprint across all parameters, faults, seed, count, pitch, and target. Reports bind to one exact snapshot record.
7. **Is the cricket wicket animation rigged?** — No. `src/contact/wicket5Body.ts` solves 3 independent stumps and 2 bails with rigid-body collision impulses; hitting off stump alone never moves leg stump.
8. **What remains to be validated physically?** — ANSYS transient FEA solve (package exported, solve pending), Fusion desktop execution, benchtop TPU pull-tests, and high-speed camera testing on a physical rig.
