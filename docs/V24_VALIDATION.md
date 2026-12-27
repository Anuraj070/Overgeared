# V24 validation audit

All retained study rows were completed, with 125 km/h command, seed 24077, ±2 ms jitter and V23 mass/friction/actuator uncertainty ranges. Target 17.6 m, radius 1 m is predeclared. Full flight was integrated in every trial. The combined severe scenarios explicitly use a separate seeded random stream for physical separation.

| Scenario | Controller | n | Mechanical | 95% lower CI | Mechanical+landing | Mean km/h |
|---|---|---:|---:|---:|---:|---:|
| Nominal ±2 ms | local_predictive | 1,000 | 100.00% | 99.62% | 100.00% | 125.25 |
| Nominal ±2 ms | phase_locked | 1,000 | 100.00% | 99.62% | 100.00% | 125.23 |
| Shared timing delay | local_predictive | 1,000 | 18.30% | 16.03% | 12.10% | 125.19 |
| Shared timing delay | phase_locked | 1,000 | 100.00% | 99.62% | 100.00% | 125.23 |
| Additional 1 ms sensor latency | local_predictive | 1,000 | 0.00% | 0.00% | 0.00% | 125.22 |
| Additional 1 ms sensor latency | phase_locked | 1,000 | 25.10% | 22.51% | 6.70% | 125.25 |
| Unpredictable separation shift | local_predictive | 1,000 | 17.00% | 14.80% | 11.60% | 125.22 |
| Unpredictable separation shift | phase_locked | 1,000 | 16.60% | 14.42% | 11.10% | 125.20 |
| Worn grip | local_predictive | 1,000 | 47.90% | 44.82% | 47.90% | 125.19 |
| Worn grip | phase_locked | 1,000 | 47.90% | 44.82% | 47.90% | 125.17 |
| Thermal derate | local_predictive | 1,000 | 2.00% | 1.30% | 2.00% | 126.55 |
| Thermal derate | phase_locked | 1,000 | 2.30% | 1.54% | 2.30% | 126.53 |
| Prearmed, +0.25 ms sensor lag | local_predictive | 1,000 | 18.80% | 16.50% | 13.00% | 125.19 |
| Prearmed, +0.25 ms sensor lag | phase_locked | 1,000 | 100.00% | 99.62% | 100.00% | 125.23 |
| Nominal ±2 ms | phase_locked | 10,000 | 100.00% | 99.96% | 100.00% | 125.21 |
| Shared timing delay | phase_locked | 10,000 | 100.00% | 99.96% | 100.00% | 125.21 |
| Combined adverse (independent draws) | phase_locked | 1,000 | 0.00% | 0.00% | 0.00% | 126.35 |
| Combined adverse (independent draws) | local_predictive | 1,000 | 0.00% | 0.00% | 0.00% | 126.25 |

Mechanical acceptance means release accuracy, full-stroke actuator feasibility and thermal feasibility, with marginal modeled utilization allowed. It excludes structural verification and wicket success. Mechanical+landing is a stricter joint event.

**Physical verification pending:** no measured contact/encoder/thermal data, new motor bench tests, or full assembly FEA; no safety certification. The phase trigger is feasible only under its prearming and sensor assumptions. No universal ≥95% claim.

**CAD:** 76 full closed solids / 20 structural; V24 adds eight stationary concept components to sensing/wiring, retains V23 moving geometry. No revised grip geometry or motor hardware.

**Tests:** 141 automated tests passed; production build verified. Live UI requires the Mac preview server to run.
