# BowlingLab V26 — Implementation Report

**Version:** `26.0.0` (`rk2-3dof-v26.0`, CAD revision `v26-cad-r1`)  
**Workspace:** `/Users/anuraj/Documents/Codex/2026-12-14/new-chat/V26`  
**Local Preview:** `http://127.0.0.1:4260/` (HTTP `200` verified)  
**Baseline Preserved:** `V25` and all earlier versions (`V5`–`V24`) left 100% untouched.  
**Isolation:** Zero symlinks outside `node_modules`/`.venv`/`.git`; isolated `npm install` (`119` packages) and Python `.venv` (`build123d 0.15.0`, `scipy 1.18.1`, `numpy 2.5.5`, `trimesh 5.2.6`, `pygltflib 1.16.5`, `ezdxf 1.4.5`).

---

## 1. Confirmed V25 Critical Bugs Resolved

| # | V25 Confirmed Defect | Exact Root Cause | V26 Fix & Verification |
|---|---|---|---|
| **1** | **Scoreboard inside cricket ground** | `sbGroup` placed at `(STADIUM_CENTER_X + 49, 11.8, -22)` with `FIELD_RX=68, FIELD_RZ=62` → `r_norm = 0.803 < 1.0` (pillars on outfield grass). Sight screens at `FIELD_RX - 1.0` (`r_norm = 0.985 < 1.0`). | Exported `normalizedBoundaryRadius()` and `STADIUM_INFRA_LAYOUT` in [stadiumBuilder.ts](file:///Users/anuraj/Documents/Codex/2026-12-14/new-chat/V26/src/rendering/stadiumBuilder.ts). Integrated scoreboard onto NE grandstand concourse (`r_norm > 1.10` for all 8 rotated corners & all 3 stanchions). Sight screens moved to `FIELD_RX + 2.1`; floodlights moved to `[±66, ±62]`. Verified by unit geometry tests (`v26_regression.test.ts`) and browser screenshots. |
| **2** | **Hidden layout controls** | Floating `<header className="v20-topbar floating no-print">` (`position: absolute`) occluded `.v25-layoutbar` (`Dual view`, `Mechanism only`, `Pitch only`), triggering `ELEMENT_OCCLUDED` in V25 baseline audit. | Always docked `<header className="v20-topbar no-print">` in [StadiumWorkbench.tsx](file:///Users/anuraj/Documents/Codex/2026-12-14/new-chat/V26/src/layouts/StadiumWorkbench.tsx). Verified zero overlap at `1440×900` and `1280×720`. |
| **3** | **Floating ball in Configuration A** | `v24_benchtop.glb` places `JOINT_Shoulder` at `0.55 m`, while both `forwardDynamics.ts` and `SceneViewport.ts` hardcoded `shZ = 1.45 m` (`0.90 m` vertical mismatch!). | Added authoritative `shoulderHeightM(configKey)` (`0.55` for `A`, `1.45` for `B`–`F`) and `wristGripOffsetM(configKey)` in [configs.ts](file:///Users/anuraj/Documents/Codex/2026-12-14/new-chat/V26/src/physics/configs.ts). Replaced hardcoded `1.45 m` heights across `forwardDynamics.ts` (preserving the `retention * 1.45` multiplier!) and `SceneViewport.ts`. Verified `<1 mm` held-ball alignment across all 6 configs `A`–`F` and visually in `v26_after_configA_grip_aligned.png`. |
| **4** | **Unreliable close-up cameras & obscured baseplate** | `.v25-tools` floated over the lower 3D stage covering the baseplate; `CameraController` used spherical radius heuristics and rear `+Z` angles behind the bearing bridge; narrow dual-view `full_pitch` cropped bowling end. | Docked `.v26-mech-toolbar` outside `.v25-machine-stage`. Replaced `CameraController.ts` framing with exact camera-basis projected `Box3` fitting for `MACHINE`, `DRIVE`, `MOTOR`, `BEARINGS`, `WRIST`, `GATE`, `BALL`, and aspect-aware `full_pitch`. Oriented front/drivetrain/motor/bearings cameras to Three.js `-Z` (CAD `+Y`, open belt/pulley/spur-gear face). Auto-hides `GUARD` in `shoulder_drivetrain`. Added dual-face radial witness stripes on pulleys, spur gears, and tensioner idler. |
| **5** | **Inconsistent version & controller metadata** | Stale `BOWLINGLAB V25` / `V24` / `V22` strings across header, LED boards, scoreboard, walkthrough, reports, and tabs; `StadiumWorkbench` defaulted Config `F` to `'phase_locked'` while `defaultControllerForConfig('F')` returned `'local_predictive'`. | Unified version branding to `V26` (`26.0.0`, `v26-cad-r1`), unified `defaultControllerForConfig()` across `StadiumWorkbench` and `CompareWorkspace`, harmonized controller labels (`local_predictive` vs `phase_locked` clearly labelled experimental), and renamed `V24 Validation` → `V26 Validation`. |

---

## 2. Genuine OpenCASCADE B-Rep CAD Upgrades (`v26-cad-r1`)

Generated via [generate_v26_cad.py](file:///Users/anuraj/Documents/Codex/2026-12-14/new-chat/V26/cad/generate_v26_cad.py) using `build123d 0.15.0` (OpenCASCADE kernel) and re-imported via `import_step` to verify closure, dimensions, and SHA-256 distinctness from both `V21` and `V24`:

- **`V26_BowlingMachine.step`:** `1,234.8 KB`, **`88` closed solids** (up from `76` in V24)
- **`V26_Structural.step`:** `354.7 KB`, **`21` closed solids** (up from `20` in V24)
- **`v26_servo.glb`:** `852.7 KB` — added `Ø24 mm` motor output shaft + collar bridging `HG-JR703` flange to `Ø48` pulley, `4×` motor flange bolts, belt-retainer lips on `Ø48` drive pulley, `6×` hub bolts on `Ø288` spoked driven pulley, `4×` pillow-block anchor bolts, and rear flexible cabinet-to-motor power conduit. Preserved true hollow Al 6061-T6 arm (`OD40 × ID36 × L710 mm`, `169,520.34 mm³`, `0.457705 kg`, `0.00%` error).
- **`v26_benchtop.glb`:** `215.0 KB` — fixed `20 mm` spur-gear interpenetration! Pinion (`r = 24 mm`) placed at `z = 454 mm` to tangentially mesh with big gear (`r = 72 mm`) at `z = 550 mm` (`96.0 mm` exact center distance), coaxial NEMA-34 stepper aligned on pinion shaft with mounting flange + 4 bolts + shelf, both spoked spur gears placed cleanly in front of the bored bridge (`y = -28 mm` vs bridge front `-48 mm`).
- **Guard Swing Clearance:** `360.0 mm` verified (`>280 mm` target).
- **Distinctness:** `distinctFromV21 = True`, `distinctFromV24 = True` (verified by SHA-256).
- **Fusion 360 Status:** `cad/V26_Fusion360.py` generated & syntax-verified only; **desktop Fusion 360 execution remains PENDING**.

---

## 3. UI/UX, Inspection Workspace & Drivetrain Movement

- **Default Layout:** **`65%` mechanism / `35%` stadium** with keyboard-accessible draggable divider (`role="separator"`, `35%–80%`, `ArrowLeft`/`ArrowRight`).
- **Playback Speeds:** All 7 required options: `0.01×`, `0.025×`, `0.05×`, `0.1×`, `0.25×`, `0.5×`, `1×`.
- **Operating Mode Shortcuts:** `Stroke inspect`, `Dual view`, `Pitch only`, `Mechanism only`, `Guided demo`.
- **Mechanism Studio (`MechanismLab.tsx`):**
  - 9 inspection views: `Full assembly`, `Drivetrain`, `Motor & shaft`, `Bearings`, `Wrist`, `Thumb & grip`, `Ball release`, `Isometric`, `Side ortho`.
  - Docked tool strip: `Guard`, `X-ray`, `Isolate`, `Section` (+ adjustable cutting-plane slider `±500 mm`), adjustable `Explode` slider (`0–100%`), **`10-step guide`** (Ready → Motor torque → Transmission → Shoulder → Wrist → Thumb → Ball separation → Follow-through → Flight/bounce → Wicket impact).
  - Clear **`A`/`B`/`C` Motion Classification:** `A` = Solved 3-DOF forward dynamics, `B` = Derived kinematic shaft/pulley/gear/idler motion (`belt` same sign, `spur gear` opposite sign `-3`, backside `idler` opposite sign `-(144/28)`), `C` = Illustrative belt stripes & witness marks.
  - Synchronized joint-side vs motor-side telemetry (`q`, `ω`, `α`, motor RPM, motor torque `N·m`, joint torque `N·m`, shoulder reaction `N`, joint mechanical power `W`, motor electrical power `W`, system energy `J`, ratio).
- **Broadcast HUD (`BroadcastHud.tsx`):** Compact responsive header preventing badge overflow inside narrow dual-view pane.

---

## 4. Verification Summary

- **TypeScript:** `npx tsc --noEmit` → **`0` errors**
- **Production Build:** `npm run build` → succeeded in **`948 ms`**
- **Automated Tests:** `npm test` → **`5` files, `157/157` passed** (`132` V22 comprehensive + `3` V23 acceptance + `6` V24 regression + `3` V25 transmission + **`13` new V26 regression tests**)
- **Hygiene:** `0` symlinks outside deps; `http://127.0.0.1:4260/` HTTP `200`.
