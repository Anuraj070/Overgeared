# BowlingLab V22 — Paired CRN Controller Robustness Study

**Source Artifact:** `reports/v22_controller_study.json`  
**Tuning Seed:** `11001` | **Independent Validation Seed:** `22002` | **10k Nominal Seed:** `33003`  
**Sample Count:** `n = 1,000` paired Common Random Numbers (CRN) trials per controller per scenario; `n = 10,000` independent nominal trials.

## 1. Controllers Evaluated (Strictly Causal — Zero Future-State Access)

- **D (`v16_delayed`):** Open-timing V16 baseline (no independent local gate clock).
- **E (`local_pd`):** Independent 0.30 ms local optical encoder PD loop (0.15 ms lag).
- **F (`local_predictive`):** V21 4-point (1–4 ms) scalar least-squares receding-horizon correction (±0.55 N·m clamped).
- **F+Obs (`local_adaptive`):** V22 past-only filtered derivative + residual-free latency-compensated gate observer (±0.42 N·m clamped).

*Acceptance Criterion:* `|v − 125| ≤ 3.75 km/h` (±3%), `|θ − (−3°)| ≤ 1.0°`, `Gate clear`, zero pre-release torque clipping. Statistically claiming `>95%` reliability requires the **lower bound** of the Wilson 95% confidence interval to exceed `95.0%`.

## 2. 12-Scenario Paired CRN Results (`n = 1,000`, `seed = 22002`)

| Scenario | D (Open Timing) | E (Local PD) | F (Scalar Pred) | F+Obs (V22 Causal) |
|---|---|---|---|---|
| Nominal (±2 ms jitter) | 19.8% [17.4, 22.4] | **100.0%** [99.6, 100.0] | **100.0%** [99.6, 100.0] | 94.7% [93.1, 95.9] |
| High Jitter (±4 ms) | 10.8% [9.0, 12.9] | **99.9%** [99.4, 100.0] | 97.5% [96.3, 98.3] | 81.6% [79.1, 83.9] |
| Low Jitter (±0.5 ms) | 78.0% [75.3, 80.5] | **100.0%** [99.6, 100.0] | **100.0%** [99.6, 100.0] | 96.4% [95.1, 97.4] |
| Shared Timing Delay | N/A (incompatible) | 19.9% [17.5, 22.5] | 19.3% [17.0, 21.9] | **21.4%** [19.0, 24.1] |
| Unpredictable Sep Shift | 19.1% [16.8, 21.6] | 19.2% [16.9, 21.8] | 18.7% [16.4, 21.2] | **21.9%** [19.4, 24.6] |
| Extra Sensor Lag (+1.0 ms) | N/A (incompatible) | 0.0% [0.0, 0.4] | 4.1% [3.0, 5.5] | **16.8%** [14.6, 19.2] |
| Extra Sensor Lag (+2.5 ms) | N/A (incompatible) | 0.0% [0.0, 0.4] | 0.0% [0.0, 0.4] | 0.0% [0.0, 0.4] |
| High Encoder Noise (3×) | 19.8% [17.4, 22.4] | **100.0%** [99.6, 100.0] | **100.0%** [99.6, 100.0] | 94.7% [93.1, 95.9] |
| Worn TPU Grip | 9.0% [7.4, 10.9] | **45.9%** [42.8, 49.0] | **45.9%** [42.8, 49.0] | 44.0% [41.0, 47.1] |
| Thermal Derate (82%) | 0.2% [0.1, 0.7] | **2.1%** [1.4, 3.2] | **2.1%** [1.4, 3.2] | 1.9% [1.2, 3.0] |
| Heavy Arm (+20%) | 20.0% [17.6, 22.6] | **100.0%** [99.6, 100.0] | **100.0%** [99.6, 100.0] | 92.4% [90.6, 93.9] |
| High Speed (135 km/h) | 4.1% [3.0, 5.5] | **23.1%** [20.6, 25.8] | **23.1%** [20.6, 25.8] | 20.1% [17.7, 22.7] |

**Honest Summary:** V21 Config F beat E in `1/12` scenarios (`+1.0 ms` extra sensor lag). V22 `local_adaptive` beat E in `3/12` and beat F in `3/12` (`+16.8 pp` at `+1.0 ms` lag, `+1.5..+2.7 pp` on shared delay and separation shift), but incurs backward-difference phase lag nominally (`94.7%` vs `100.0%`). **No causal controller can overcome unobservable shared clock delay, physical separation slip, or thermal torque starvation** — keeping reliability honestly ~20% under those faults.

## 3. Independent 10,000-Trial Nominal Validation (`seed = 33003`)

| Controller | Pass Rate | Wilson 95% CI | CI Lower > 95%? | Mean Speed | Angle SD |
|---|---:|---:|---|---:|---:|
| D (`v16_delayed`) | 20.15% | [19.375%, 20.948%] | NO | 125.139 km/h | 2.884° |
| **E (`local_pd`)** | **100.00%** | **[99.962%, 100.000%]** | **YES** | 125.206 km/h | 0.253° |
| **F (`local_predictive`)** | **100.00%** | **[99.962%, 100.000%]** | **YES** | 125.222 km/h | 0.155° |
| F+Obs (`local_adaptive`) | 93.87% | [93.383%, 94.324%] | NO | 125.195 km/h | 0.197° |

## 4. Gear Backlash Sensitivity (`gearBacklashDeg`, Config F Nominal)

| Backlash Deadband | Speed | Elevation | Reason | Energy Residual | Pass |
|---:|---:|---:|---|---:|---|
| `0.00°` | 125.234 km/h | −3.106° | Gate clear | 0.00009% | YES |
| `0.10°` | 125.282 km/h | −3.058° | Gate clear | 0.00010% | YES |
| `0.25°` | 125.283 km/h | −2.982° | Gate clear | 0.00010% | YES |
| `0.50°` | 125.276 km/h | −3.108° | Gate clear | 0.00009% | YES |
