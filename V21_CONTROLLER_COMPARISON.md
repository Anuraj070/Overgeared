# BowlingLab V21 — 12-Scenario Paired CRN Controller Comparison

Source data: [`reports/v21_controller_study.json`](reports/v21_controller_study.json) (`n = 200` deliveries per config per scenario, `seed = 21001`, paired Common Random Numbers).

| Scenario | Config D (Open) | Config E (Local PD) | Config F (4 ms Predictive) | Δ (F − E) |
|---|---:|---:|---:|---:|
| Nominal (±2 ms jitter) | 17.5% | **100.0%** | **100.0%** | 0.0 pp |
| High Timing Jitter (±4 ms) | 8.0% | **100.0%** | 97.0% | −3.0 pp |
| Low Timing Jitter (±0.5 ms) | 77.5% | **100.0%** | **100.0%** | 0.0 pp |
| Shared Upstream + Local Delay | N/A (incompat.) | **18.0%** | 17.0% | −1.0 pp |
| Unpredictable Separation Shift | 16.0% | **16.5%** | 15.5% | −1.0 pp |
| Extra Sensor Lag (+1.0 ms) | N/A (incompat.) | 0.0% | **4.0%** | +4.0 pp |
| Extra Sensor Lag (+2.5 ms) | N/A (incompat.) | 0.0% | 0.0% | 0.0 pp |
| High Encoder Noise (3×) | 17.5% | **100.0%** | **100.0%** | 0.0 pp |
| Worn TPU Grip (210 N, μ=0.42) | 9.0% | **47.0%** | **47.0%** | 0.0 pp |
| Motor Thermal Derate (82%) | 0.5% | **1.5%** | **1.5%** | 0.0 pp |
| Heavy Arm (+20% ma) | 18.0% | **100.0%** | **100.0%** | 0.0 pp |
| High Speed Target (135 km/h) | 3.0% | **19.0%** | **19.0%** | 0.0 pp |

## Honest Engineering Conclusion

- **Local optical encoder feedback (E & F) overwhelmingly beats open-timing control (D):** `100.0%` vs `17.5%` under nominal ±2 ms jitter, confirming that closing the gate loop locally solves upstream command timing uncertainty.
- **Config F does NOT broadly outperform Config E:** Across 12 scenarios, F strictly beat E in **1/12** (`+1.0 ms` extra sensor lag: `4.0%` vs `0.0%`), tied in **8/12**, and trailed in **3/12** (`±4 ms` high jitter: `97.0%` vs `100.0%`; shared delay: `17.0%` vs `18.0%`; separation shift: `15.5%` vs `16.5%`).
- **Why?** Because a 4 ms scalar predictive feedforward term adds sensitivity when disturbances are large or unmodeled, while fast local PD (E) already achieves `100%` reliability within the actuator's nominal envelope.
- **Physical limits dominate all controllers:** Under motor thermal derate (`82%`) reliability collapses to `≤ 1.5%`, under `135 km/h` target to `19.0%`, under worn TPU grip to `47.0%`, and under shared clock delay or unpredictable separation to `15.5–18.0%`.

## Timestep Refinement (Config F)

| Mode | `dt` (ms) | Release Reason | Speed (km/h) | Angle (°) | `t_rel` (ms) | Energy Err (%) |
|---|---:|---|---:|---:|---:|---:|
| Nominal | 0.200 | Gate clear | 125.2312 | −3.3557 | 92.8088 | 0.00026 |
| Nominal | 0.100 | Gate clear | 125.2342 | −3.1060 | 92.8109 | 0.00009 |
| Nominal | 0.050 | Gate clear | 125.2361 | −2.9813 | 92.8112 | 0.00005 |
| Nominal | 0.025 | Gate clear | 125.2365 | −2.9190 | 92.8111 | 0.00002 |
| Grip Wear | 0.200 | **Pocket slip** | 125.2369 | −2.8562 | 92.7382 | 0.00027 |
| Grip Wear | 0.100 | **Pocket slip** | 125.2366 | −2.8562 | 92.7430 | 0.00008 |
| Grip Wear | 0.050 | **Pocket slip** | 125.2380 | −2.7316 | 92.7442 | 0.00005 |
| Grip Wear | 0.025 | **Pocket slip** | 125.2379 | −2.7317 | 92.7443 | 0.00002 |
