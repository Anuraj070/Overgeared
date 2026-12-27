# BowlingLab V20 — Release Controller Architecture & Limitations

## 1. Orthogonal Controller Separation (`src/controllers/controllerModels.ts`)
Controller policy is strictly independent from physical/timing fault models:
- `open_loop` (Configs A & B): Feedforward profile + joint PD tracking.
- `v16_delayed` (Config D): Open-timing release susceptible to upstream `±2 ms` command jitter.
- `local_pd` (Config E): Independent `0.30 ms` local optical encoder PD feedback around the thumb gate.
- `local_predictive` (Config F): Constrained **`4 ms` scalar predictive gate correction** (accurately labelled — **not** claimed to be a full industrial nonlinear MPC solver).
- `slow_calibration`: Block-level trim calibration over 100-ball sequences.
- `published_reference` (Config C): Locked HIJ 2021 spring-machine launch-speed reference.

## 2. Why Independent Timing Dominates Reliability
At `125 km/h` (`34.7 m/s`), the main arm sweeps at `~44 rad/s` (`~2.5°/ms`). An uncompensated `±2 ms` release timing error shifts elevation by `±5°`, violating the `±1°` acceptance gate (`~18.7%` pass rate for Config D).

When the local encoder loop is isolated from upstream jitter and TPU pads remain intact, Configs E and F achieve **`100.00%`** (`CI_low = 99.62%`). However, under **shared clock delay** (`19.30%`), **unpredictable separation shift** (`18.80%`), or **worn grip pads** (`48.50%`), local control cannot observe or eliminate the error.
