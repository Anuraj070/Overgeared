# BowlingLab V20 — Stadium Edition: Baseline Audit of V19

**Date:** 2026-12-27  
**Baseline Preserved:** `/Users/anuraj/Documents/Codex/2026-12-14/new-chat/V19/` (untouched, read-only reference)  
**Target Workspace:** `/Users/anuraj/Documents/Codex/2026-12-14/new-chat/V20/` (isolated `node_modules` — symlink removed; isolated `V20/.venv` for OpenCASCADE `build123d` & SciPy)  
**Original Research Reference:** Bickramdass, A., Persad, P., & Loutan Jr., J. (2021). *Evaluation of an Anthropometric Fast Bowling Machine*. HighTech and Innovation Journal, 2(2), 116–128. DOI: `10.28991/HIJ-2021-02-02-04`.

## 1. V20 Isolation Verification
- Preliminary `V20/node_modules` was a symlink pointing to `../V19/node_modules`.
- **Action taken:** Removed the symlink, verified zero external symlinks in `V20/`, and ran an isolated `npm install` (119 packages).
- Copied unmodified reference files (`cpp/*.cpp`, `python/verify_all_v19.py`, `public/plotly.min.js`) into `V20/`.

## 2. Five Verified Critical V19 Engineering Defects Targeted in V20

| # | Defect | Exact V19 Evidence | Root Cause | V20 Architectural Fix |
|---|---|---|---|---|
| **1** | **Monte Carlo ignores manually changed mechanical parameters** | `V19/src/experiments/monteCarloCore.ts` L214–223 hardcodes `ma: (isServo ? 0.4577 : 2.187) * ...`, `mh: ... 0.17`, `ball: 0.1575`, `lag: 1`, `retention: 300`, `lever: 4`, `eta: 0.92`, `grip: 0.65`. Setting `ma = 2.790 kg` gave `97.57 km/h / +31.2° FAIL` single-run yet `125.29 km/h / 100% PASS` in Monte Carlo. | `sampleOverrides` overwrote user-defined `req.overrides` with fixed baseline constants. | Single authoritative `resolveEffectiveParams()` + `sampleUncertainParams()` in `src/physics/effectiveParams.ts` shared across every solver, MC run, comparison, sweep, over, and report, plus explicit `zeroUncertainty` mode. |
| **2** | **Reports can display results from a different experiment** | `V19/src/experiments/ResearchWorkbench.tsx` L182 overwrote `inputFingerprint: activeSnapshot.inputFingerprint` when attaching MC, causing a Shared-Delay run (`10%`) to leave an older nominal Config F result (`100%`) labelled `MATCHED` inside Engineering Report. | Fingerprint forgery on attachment + lack of strict separation between editable draft, completed record, and active fault experiment. | Immutable `ExperimentRecord` architecture (`src/validation/experimentManager.ts`) with UUID, full canonical FNV-1a fingerprint over ALL inputs/faults/uncertainties/seed/count/targets, zero fingerprint rewriting, and Research Report binding directly to the selected `ExperimentRecord`. |
| **3** | **ANSYS STEP geometry does not match dynamics model** | `V19/cad/generate_v19_cad.py` L676 exports `ARM_MainTube_710mm_Al6061` as a solid box `40 × 40 × 710 mm` (`3.067 kg`, 6.7× heavier than the `0.457705 kg` hollow Ø40×2 mm tube!). Also `V19/cad/V19_servo_fusion.py` L114 selects `max(area)` for concentric circles instead of checking loop count. | Hand-coded ASCII box B-Rep writer instead of OpenCASCADE kernel + unverified area heuristic in Fusion script. | True OpenCASCADE (`build123d` / `OCP`) hollow circular cylindrical tube STEP export (`OD 40, ID 36, L 710 mm`), independent STEP re-import & volume/mass/inertia/section verification (`cad/verify_v20_step.py`), and loop-count profile selection in `V20_servo_fusion.py` (marked `UNEXECUTED`). |
| **4** | **ANSYS import validation is incomplete** | `V19/src/validation/snapshotManager.ts` L138 only required `solverVersion` and `loadCase`, silently accepted missing units, missing numerical values, `NaN`, or mismatched load histories as `compatible: true`. | Missing strict per-analysis schema and load-history fingerprint validation. | Strict `src/validation/ansysValidator.ts` enforcing analysis-specific schemas (`static_structural`, `transient_structural`, `modal`, `fatigue`), load-history fingerprint match, CAD revision, units, mesh count/convergence, and finite physical bounds. |
| **5** | **Independent Python verification is incomplete** | `V19/python/verify_all_v19.py` only solves a reduced 2-DOF unpowered free-swing pendulum instead of the full powered 3-DOF motor+wrist+gate+contact system. | Missing powered 3-DOF Python reference solver. | Full powered 3-DOF NumPy + SciPy verification (`python/verify_v20_full_3dof.py`) solving shoulder+wrist+gate, all 3 current loops, motor saturation, contact, local `0.30 ms` encoder PD, and 4 ms scalar predictive control across Configs A/B/D/E/F, modified `ma`, and faults. |

## 3. V19 Numerical Regression Baselines (Seed `771`, `n = 1,000`, `dt = 0.10 ms`)
- **Single-delivery nominal:**
  - `A`: `8.1005 km/h`, `+43.0677°` (`FAIL`, stalled stepper)
  - `B`: `124.8913 km/h`, `−2.8981°`
  - `C`: `128.7475 km/h`, `−7.9700°` (`PUBLISHED REFERENCE`, never PASS)
  - `D`: `125.2093 km/h`, `−2.8577°`
  - `E`: `125.2159 km/h`, `−3.1079°`
  - `F`: `125.2342 km/h`, `−3.1060°`
- **Monte Carlo (`n = 1,000`, `±2 ms` jitter):**
  - `D` nominal: `20.80%` · `E` nominal: `100.00%` · `F` nominal: `100.00%`
  - Active `F` + shared delay: `20.70%` · Explicit `F` + shared delay: `20.70%`
  - `F` + separation shift: `20.40%` · `F` + worn grip: `27.30%` · `F` + thermal derate: `2.90%`

## 4. V19 Visual Baseline Assessment
Reference screenshots exist in `V19/documentation/screenshots/`:
- `01_demo_isometric.png` — Repeating flat striped green plane, dark empty horizon, simplified box-like pedestal/motor geometry, conventional dashboard sidebar.
- `03_full_pitch_trajectory.png` — Basic beige pitch strip with no stadium bowl, seating, floodlights, scoreboard, sight screens, or natural grass transition.
- `04_engineering_workbench.png` — Plotly chart compresses 100 ms motor stroke into narrow left slice of 1,334 ms window.
- Developer-facing labels (`"BUG 1 FIXED"`, `"BUG 2 PROTECTION"`) appeared in user-facing Research headers.
