# BowlingLab V20 — Final Engineering & Visual Audit

## 1. Status of All 5 Critical V19 Defects
| Defect | Root Cause in V19 | Resolution & Proof in V20 | Verdict |
|---|---|---|---|
| **Defect 1** | MC overwrote user `ma`, `mh`, `ball`, `eta` with baseline constants | Unified `resolveEffectiveParams()` + `sampleUncertainParams()` + `zeroUncertainty` mode; live browser proof (`ma = 2.79 kg` → `0.00%` pass) & 1,000-ball MC (`97.76 km/h`, `0.00%`, `1000/1000` clipped) | **RESOLVED** |
| **Defect 2** | Report could display stale nominal MC on a fault experiment | Dual FNV-1a canonical fingerprint over full inputs/faults/seed/count/pitch/targets, raw `userOverrides`/`presetId` forwarding, worker cancel & late-message rejection, zero fingerprint forging; live proof (`16.67%` fault MC → `16.67%` report labelled `EXACT MATCH`) | **RESOLVED** |
| **Defect 3** | STEP exported solid `40×40×710 mm` box (`3.067 kg`, `6.70×` heavy) | OpenCASCADE (`build123d 0.15.0`) true hollow circular tube re-imported: `169,520.34 mm³`, `0.457705 kg`, `0.00000%` error, `10` closed solids | **RESOLVED** |
| **Defect 4** | ANSYS validator accepted incomplete JSON & unspecified units | Strict analysis-specific schemas (`static_structural`, `transient_structural`, `modal`, `fatigue`) rejecting missing fields, `NaN`, `Infinity`, wrong units/CAD/load-fp, Config C | **RESOLVED** |
| **Defect 5** | Python verification only covered reduced 2-DOF free swing | Complete powered 3-DOF RK4 + StepperOnline 60 V curve + MELSERVO-J4 + contact + controllers (`10/10` passed, `Δv ≤ 0.056%`, `Δang ≤ 0.210°`) + SciPy `DOP853` (`2.83e-12%` drift) | **RESOLVED** |

## 2. Multi-Solver, Test & Live Browser Verification
- **Vitest**: `74 / 74 PASSED` (`1.42 s`)
- **C++17 vs TS**: `4 / 4 PASSED` (`Δv ≤ 0.067%`, `Δang ≤ 0.358°`)
- **Browser Multi-Res Sweep**: `1280×720`, `1366×768`, `1512×982`, `1920×1080`, `2560×1440` — `0` overlapping or clipped controls, `0` console/page/WebGL errors, `60 FPS`.
- **Visual Polish Pass Confirmed**: Zero grass cones on clay strips, clean Engineering Studio (`Machine`) with zero bleed-through, live `Grip` close-up mechanism tracking at `84.0 ms`, all 5 right-inspector tabs visible without clipping, single-line `Camera View` selector, readable dark-mode sub-labels, solid dark `Report` pill.

## 3. Honest Remaining External Dependencies
- **ANSYS Mechanical FEA**: `PENDING` (load CSV + hollow-tube STEP ready; solver not installed locally).
- **Autodesk Fusion 360 Desktop**: `UNEXECUTED` (`cad/V20_servo_fusion.py` syntax-checked only).
- **Physical Hardware Prototype**: `NOT BUILT` (simulation-first project).
- **Night Match Contrast**: Readable and no longer overexposed, though outfield turf remains moderately bright under the `480` spotlight intensity rather than deep cinematic twilight.
