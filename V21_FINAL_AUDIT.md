# BowlingLab V21 — Final Independent Verification Audit

**Date:** 2026-12-27  
**Version:** `21.0.0` · **Port:** `http://127.0.0.1:4210/` · **V19 (`4190`) & V20 (`4200`) Untouched**

## Verification Matrix

| Check | Result | Evidence |
|---|---|---|
| TypeScript & Production Build | **PASS** | `tsc --noEmit && vite build` EXIT 0 (`720 ms`) |
| Automated Vitest Suite | **PASS** | **116 / 116 passed** (`tests/v21_comprehensive.test.ts`, `1.57 s`) |
| Bug 1 — SHA-256 Load Identity | **PASS** | FIPS 180-4 matches `node:crypto`; live `+2.00 ms` shift changes both `Load SHA-256` & `Analysis SHA-256` |
| Bug 2 — Python RK4 vs TS Parity | **PASS** | **11 / 11** powered 3-DOF cases pass all 17 strict criteria; worn grip matches `Pocket slip` (`0.20 → 0.025 ms`) |
| Bug 3 — Immutable Zero-Recompute Replay | **PASS** | Deeply frozen `RecordedDelivery`; Delivery #6 replay exact (`128.3 km/h`, `-2.58°`, `18.72 m`, `OFF+MIDDLE`) |
| Bug 4 — Counter & 9-State Lifecycle | **PASS** | `READY · NEXT #1 → BALL #1 → BALL #2`; replay never increments counter |
| C++17 vs TS Cross-Check | **PASS** | **4 / 4** cases passed (`dt = 0.10 ms`, `Δv ≤ 0.067%`, `Δang ≤ 0.358°`) |
| OpenCASCADE Hollow-Tube STEP | **PASS** | `169,520.34 mm³`, `0.457705 kg`, `0.00%` error, SHA-256 verified |
| Live Browser QA & 2 Visual Passes | **PASS** | `60 fps`, `0.9 ms` frame time, `70` draw calls, `788,874` tris, `0` console/page/WebGL errors |
| Symlink & Preservation Check | **PASS** | Zero symlinks outside `node_modules`/`.venv`/`git`; zero external pushes/deploys |

## Disclosed External Dependencies & Unresolved Limitations
- **Blender:** NOT installed locally (`trimesh` + `pygltflib` + `build123d` + `NumPy` + `Pillow` used instead).
- **ANSYS Mechanical FEA:** PENDING (analytical closed-form formulas + strict JSON import validator + SHA-256 CSV handoff ready).
- **Autodesk Fusion 360:** Desktop script `cad/V21_servo_fusion.py` is UNEXECUTED.
- **Physical Hardware:** NOT built; aerodynamic seam swing and belt compliance remain modelled assumptions.
- **Config C:** Locked as `PUBLISHED REFERENCE` (`128.75 km/h`, HIJ 2021), never awarded a simulated `PASS`.
- **Minor Camera Note:** While initial hero `01_hero_opening.png` clears 100% of the machine, returning to Broadcast after menu interaction zoomed slightly closer in `02_more_menu.png`.
