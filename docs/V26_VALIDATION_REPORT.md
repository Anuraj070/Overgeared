# BowlingLab V26 — Validation & Robustness Ablation Report

**Dataset:** [reports/v26_robustness_ablation.json](../reports/v26_robustness_ablation.json)  
**Script:** [tests/run_v26_robustness.ts](../tests/run_v26_robustness.ts)  
**Protocol:** Paired Common Random Numbers (CRN), seed **`26001`**, **`n = 1,000`** deliveries per cell (**`48,000` total simulated deliveries**), Config `F`, target **`125 km/h ± 3%`**, original **`±2 ms`** timing jitter retained, fixed predeclared **`17.6 m ± 1.0 m`** landing zone, full 7-gate mechanical + landing acceptance (`FEA` remains `PENDING`). Zero relaxed tolerances, zero seed tuning, zero excluded trials.

---

## 1. Automated Verification Summary

- **`npx tsc --noEmit`:** `0` errors
- **`npm run build`:** succeeded in `948 ms` (`dist/assets/index-OeRGMw_S.js`, `monteCarlo.worker-CPHl6trT.js`)
- **`npm test`:** **`5` files, `157/157` passed** (`v22_comprehensive` [132], `v23_acceptance` [3], `v24_regression` [6], `v25_transmission` [3], `v26_regression` [13])
- **OpenCASCADE CAD (`generate_v26_cad.py`):** `allPassed = True` | `88` full solids | `21` structural solids | `360.0 mm` guard swing clearance | `distinctFromV21 = True` | `distinctFromV24 = True` | hollow arm mass `0.457705 kg` (`0.00%` error)
- **Live Server:** `http://127.0.0.1:4260/` (`HTTP 200`, `0` symlinks outside deps)

---

## 2. Phase 8 Paired Robustness Ablation (`n = 1,000` per cell, Seed `26001`)

### 2.1 Nominal & Single-Fault Decomposition

| Scenario | Controller | Mech % [Wilson 95% Low] | Mech + Landing % | Motor % | Landing % | Mean km/h | Retained |
|---|---|---:|---:|---:|---:|---:|---:|
| Nominal (`±2 ms` jitter) | `local_pd` | **100.0%** [99.6%] | 99.3% | 100.0% | 99.3% | 125.20 | 0 |
| Nominal (`±2 ms` jitter) | `local_predictive` | **99.9%** [99.4%] | 99.9% | 99.9% | 100.0% | 125.20 | 0 |
| Nominal (`±2 ms` jitter) | `local_adaptive` | **97.4%** [96.2%] | 87.6% | 97.7% | 89.9% | 125.18 | 0 |
| Nominal (`±2 ms` jitter) | `phase_locked` | **100.0%** [99.6%] | **100.0%** | 100.0% | 100.0% | 125.18 | 0 |
| `shared_delay` (`±2 ms`) | `local_pd` | 20.2% [17.8%] | 14.6% | 100.0% | 14.6% | 125.14 | 0 |
| `shared_delay` (`±2 ms`) | `local_predictive` | 21.3% [18.9%] | 13.6% | 100.0% | 13.6% | 125.14 | 0 |
| `shared_delay` (`±2 ms`) | `local_adaptive` | 19.9% [17.5%] | 14.2% | 100.0% | 14.2% | 125.11 | 0 |
| `shared_delay` (`±2 ms`) | `phase_locked` | **100.0%** [99.6%] | **100.0%** | 100.0% | 100.0% | 125.18 | 0 |
| `sep_shift` (`±2 ms`) | `local_pd` | 19.7% [17.4%] | 14.5% | 100.0% | 15.7% | 125.17 | 0 |
| `sep_shift` (`±2 ms`) | `local_predictive` | 19.5% [17.2%] | 12.6% | 100.0% | 22.4% | 125.17 | 0 |
| `sep_shift` (`±2 ms`) | `local_adaptive` | 19.9% [17.5%] | 14.3% | 100.0% | 14.5% | 125.16 | 0 |
| `sep_shift` (`±2 ms`) | `phase_locked` | 19.9% [17.5%] | 12.6% | 100.0% | 19.5% | 125.15 | 0 |
| `grip_wear` (210 N, μ=0.42) | `local_pd` | 46.2% [43.1%] | 46.0% | 100.0% | 65.6% | 125.14 | 0 |
| `grip_wear` (210 N, μ=0.42) | `local_predictive` | 46.2% [43.1%] | 46.2% | 99.9% | 55.9% | 125.14 | 0 |
| `grip_wear` (210 N, μ=0.42) | `local_adaptive` | 45.4% [42.3%] | 41.1% | 97.7% | 62.2% | 125.12 | 0 |
| `grip_wear` (210 N, μ=0.42) | `phase_locked` | 46.2% [43.1%] | 46.2% | 100.0% | 58.6% | 125.11 | 0 |
| `thermal_derate` (82%) | `local_pd` | 2.4% [1.6%] | 2.4% | 2.4% | 97.4% | 126.42 | 0 |
| `thermal_derate` (82%) | `local_predictive` | 2.3% [1.5%] | 2.3% | 2.3% | 92.8% | 126.43 | 0 |
| `thermal_derate` (82%) | `local_adaptive` | 2.0% [1.3%] | 1.9% | 2.0% | 92.4% | 126.40 | 0 |
| `thermal_derate` (82%) | `phase_locked` | 3.2% [2.3%] | 3.2% | 3.2% | 99.9% | 126.40 | 0 |
| `sensor_lag_1ms` (+1.0 ms) | `local_pd` | **0.0%** [0.0%] | 0.0% | 5.2% | 0.0% | 125.17 | 0 |
| `sensor_lag_1ms` (+1.0 ms) | `local_predictive` | **0.0%** [0.0%] | 0.0% | 0.0% | 0.0% | 125.18 | 0 |
| `sensor_lag_1ms` (+1.0 ms) | `local_adaptive` | **0.0%** [0.0%] | 0.0% | 0.0% | 94.7% | 125.20 | 0 |
| `sensor_lag_1ms` (+1.0 ms) | `phase_locked` | 21.7% [19.3%] | 6.2% | 23.2% | 47.9% | 125.20 | 0 |

### 2.2 Combined Adverse (All 5 Faults Simultaneously)

| Scenario | Controller | Mech % [Wilson 95% Low] | Mech + Landing % | Motor % | Landing % | Mean km/h |
|---|---|---:|---:|---:|---:|---:|
| **`combined_adverse_all`** | `local_pd` | **0.0%** [0.0%] | **0.0%** | 0.0% | 6.7% | 126.09 |
| **`combined_adverse_all`** | `local_predictive` | **0.0%** [0.0%] | **0.0%** | 0.0% | 7.1% | 126.09 |
| **`combined_adverse_all`** | `local_adaptive` | **0.0%** [0.0%] | **0.0%** | 0.0% | 12.1% | 126.15 |
| **`combined_adverse_all`** | `phase_locked` | **0.0%** [0.0%] | **0.0%** | 0.0% | 18.7% | 126.19 |

### 2.3 Explicit Engineering Trade Studies *(NOT baseline passes)*

| Trade Study | Controller | Mech % [Wilson 95% Low] | Mech + Landing % | Motor % | Landing % | Mean km/h |
|---|---|---:|---:|---:|---:|---:|
| Trade A: Active cooling (4 faults remain) | `phase_locked` | 0.9% [0.5%] | 0.4% | 23.2% | 19.7% | 125.06 |
| Trade B: Cooling + fresh grip (3 faults remain) | `phase_locked` | 3.5% [2.5%] | 2.2% | 24.5% | 30.2% | 125.15 |
| Trade C: Cooling + fresh grip + det. sep. (`shared+lag`) | `phase_locked` | 21.7% [19.3%] | 6.2% | 23.2% | 47.9% | 125.20 |
| Trade D: Thermal derate at **105 km/h** *(explicit derate)* | `phase_locked` | **100.0%** [99.6%] | 0.0%* | 100.0% | 0.0%* | 104.98 |
| Trade D: Thermal derate at **105 km/h** *(explicit derate)* | `local_pd` | 88.3% [86.2%] | 0.0%* | 88.3% | 0.0%* | 105.00 |
| Trade E: +30% shoulder peak torque (all 5 faults) | All 4 controllers | **0.0%** [0.0%] | **0.0%** | 0.0% | 6.7–18.7% | 126.09–126.19 |

*\*Trade D retained the fixed `17.6 m` target designed for `125 km/h` at `-3°`; a `105 km/h` release at `-3°` pitches shorter, giving `0.0%` landing against the unadjusted `17.6 m` zone even though mechanical release/actuator acceptance reaches `100.0%`.*

---

## 3. Honest Engineering Verdict on the >95% Combined-Adverse Target

**NOT achieved on the current hardware under all 5 simultaneous faults (`0.0%`).** Root-cause physics shows why no software-only controller can achieve `>95%` without hardware remediation:

1. **+1.0 ms extra encoder latency (`sensor_lag_1ms`)** is the single most severe actuator killer: even with active cooling and fresh TPU pads (Trade C), motor feasibility drops to `23.2%` (`phase_locked`) / `0.0%` (`local_predictive`/`local_adaptive`) due to phase-lag overshoot driving gate torque clipping.
2. **Motor thermal derating to 82% (`thermal_derate`)** drops `125 km/h` mechanical pass rate to `2.0–3.2%` even with nominal grip and zero extra lag. At `105 km/h` (Trade D), `phase_locked` recovers to `100.0%` mechanical acceptance.
3. **Worn TPU grip pads (`grip_wear`)** halve reliability to `45.4–46.2%` via premature pocket slip.
4. **Unpredictable separation shift (`sep_shift`)** collapses **every** controller (including `phase_locked`) to `19.5–19.9%` because physical ball slip occurs independently of shaft position and controller clocks.
5. **Shoulder peak torque alone (`+30%`, Trade E)** produces **zero** improvement (`0.0%`) under combined adverse conditions.

**Actionable Engineering Path to >95% Reliability in Future Hardware:**
- Prearmed hardware shoulder-phase trigger (`phase_locked`) **with deterministic low-latency sensing (`<0.3 ms` extra lag)** to defeat upstream `±2 ms` jitter and `shared_delay` (`100.0%` achieved).
- Active cooling / continuous thermal duty margin (or explicit speed derating to `~105 km/h` when hot).
- Periodic TPU grip-pad replacement schedule (`μ_grip ≥ 0.60`, retention `≥ 290 N`).
- Deterministic mechanical release-gate geometry to eliminate unobservable separation shifts.
