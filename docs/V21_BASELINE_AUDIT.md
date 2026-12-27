# BowlingLab V21 — Independent Baseline Audit

**Date:** 2026-12-27  
**Baseline Source:** `/Users/anuraj/Documents/Codex/2026-12-14/new-chat/V21` (preserved untouched)

## 1. Reproduced Critical V21 Defects

| # | Defect | Reproduction Evidence in V21 | Root Cause in Source Code |
|---|---|---|---|
| **1** | **Replay ↔ Engineering Data Mismatch** | Config F, seed `2026`, jitter `±0.5 ms`, 6-ball over, Replay Exact on Ball #6 (`Yorker`, `128.26 km/h`, `-2.58°`, `18.72 m`, `OFF+MIDDLE`). Simulation showed Ball #6, while **Engineering tab showed Good Length (`125.20 km/h`, `-6.07°`, `13.77 m`, `MIDDLE`)**. | `StadiumWorkbench.tsx` line 210 passed `displayResult` to `BroadcastHud` and `ViewportCanvas`, while `EngineeringInspector`, `TelemetryPanel`, `MachineWorkspace`, and `activeSnapshot` (`ReportModal` / `ANSYS CSV`) read **`simResult`** / `resolved.params` instead of the active replay record! |
| **2** | **Simulation State Inconsistency** | Lifecycle had `READY`, `SIMULATING`, `RELEASED`, `IN_FLIGHT`, `BOUNCED`, `WICKET_CONTACT`, `MISS`, `COMPLETED`, `REPLAYING` — missing `PAUSED`, `REPLAY_PAUSED`, `MODIFIED`, `INVALID`, and showing `SIMULATING`/`IN PLAY` at `t=0` when paused. | `lifecycleState` checked `!hasPlayed || executedDeliveryCount === 0`, NOT `playing` vs paused vs dirty edits. |
| **3** | **CAD Version / Geometry Inconsistency** | `MachineWorkspace.tsx` displayed `v20_servo` next to `V21-CAD-R1`. `shasum -a 256` verified byte-for-byte identity between V20 & V21 structural STEP (`93da2207aa22db621705cafde878eb7ffc2a8d73fab49997df3798daf597cd39`) and Fusion scripts (`c515b94070146666a15c46de97d3f492d63e00c31346737c5ed1bdc20f8e5be3`). GLBs (`v20_servo.glb`, `v20_benchtop.glb`) were copied from V19! | V21 renamed files and bumped `CAD_REVISION` string without generating new B-Rep geometry or browser GLBs. |
| **4** | **Camera Framing & Stadium Night Visuals** | Broadcast return zoomed in slightly (`02_more_menu.png`), `01_hero_opening.png` pushed scoreboard partially off-screen behind HUD, night match (`05_night_match_aerial.png` & `06_night_match_broadcast.png`) showed **excessively dark outer turf** and **large artificial overlapping translucent floodlight cones**. | `volumetricCones` additive `ConeGeometry` created harsh sharp polygon triangles; `outfieldMat.color='#445a44'` + `environmentIntensity=0.14` crushed outer turf; `CameraController` wasn't consistently re-applying presets & fitting bounds across workspaces/rewind. |

## 2. Primary Research Paper vs Our Engineering Assumptions
- **Paper:** Bickramdass, Persad & Loutan Jr. (2021), *Evaluation of an Anthropometric Fast Bowling Machine*, *HighTech and Innovation Journal*, Vol. 2, No. 2, June 2021, DOI `10.28991/HIJ-2021-02-02-04`.
  - **Published findings (verified via abstract/metadata):** Evaluated a spring-powered anthropometric arm/hand machine built at UTT using *Pitch Vision* indoor tracking (plus qualitative survey of 10 batters & 5 coaches). Speed ranged roughly **50–83 mph (~80–134 km/h; nominal 80 mph ≈ 128.75 km/h)**. Release angle strongly governs pitch length. Pre-release arm/hand visual cues improve batting realism vs wheel machines.
  - **Our engineering extensions / assumptions:** Servo actuation (Mitsubishi MELSERVO-J4 HG-JR703 / HG-KR43 / HG-KR23 / HG-KR13 and StepperOnline baseline), coupled 3-DOF forward dynamics ODE, local optical encoder control loops (Configs E/F), empirical 3D seam swing, 5-body wicket rigid-body collision model, analytical Al 6061-T6 hollow-tube structural sizing, and outdoor stadium environment. Config C remains strictly locked as a **literature launch-speed reference**, never simulated as a PASS.

## 3. Local Tooling Availability Matrix (2026-12-27)

| Tool | Status | Impact / Plan |
|---|---|---|
| Node.js `v24.19.0`, npm, TypeScript, Vite, Vitest | **INSTALLED** | Full build, dev/preview server (`4220`), unit/regression tests |
| Python `3.12.16` (`V22/.venv` via `uv`) + `build123d 0.15.0` (OpenCASCADE 8), `scipy`, `numpy`, `pillow`, `trimesh`, `pygltflib` | **INSTALLED** | Genuine B-Rep STEP generation, direct B-Rep→GLB tessellation, 2K PBR textures, RK4 verification |
| Apple `clang++` (C++17) | **INSTALLED** | Independent C++17 numerical cross-check |
| Google Chrome (`/Applications/Google Chrome.app`) + Built-in Browser Subagent | **INSTALLED** | Live WebGL 2 QA, E2E Ball #6 repro, screenshots, headless PDF generation |
| Autodesk Fusion 360 Desktop | **NOT INSTALLED** | Parametric Fusion API script `cad/V22_Fusion360.py` authored & syntax-checked; desktop execution **PENDING** |
| ANSYS Mechanical / MAPDL | **NOT INSTALLED** | Complete traceable SHA-256 handoff package + strict schema validator; FEA solve **PENDING** |
| Blender | **NOT INSTALLED** | Stadium & crowd GLBs generated via `trimesh` + `pygltflib`; machine GLBs tessellated directly from OpenCASCADE B-Rep |

## 4. Historical V21 Baseline Numbers (Seed 21001, `n = 200` per scenario)
- Nominal ±2 ms jitter: D = `17.5%`, E = `100.0%`, F = `100.0%`
- High jitter ±4 ms: D = `8.0%`, E = `100.0%`, F = `97.0%`
- Shared timing delay: E = `18.0%`, F = `17.0%`
- Unpredictable separation shift: D = `16.0%`, E = `16.5%`, F = `15.5%`
- Extra sensor lag +1.0 ms: E = `0.0%`, F = `4.0%`
- Worn grip: D = `9.0%`, E = `47.0%`, F = `47.0%`
- Thermal derating (82%): D = `0.5%`, E = `1.5%`, F = `1.5%`
- High speed target (135 km/h): D = `3.0%`, E = `19.0%`, F = `19.0%`
- **V21 finding:** Config F outperformed Config E in **1 / 12** scenarios, tied **8 / 12**, trailed **3 / 12**.
