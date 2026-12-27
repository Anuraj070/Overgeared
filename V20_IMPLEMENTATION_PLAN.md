# BowlingLab V20 — Stadium Edition Implementation Plan

1. **Phase 0:** Break `V20/node_modules` symlink, install isolated npm & `V20/.venv` (`numpy`, `scipy`, `matplotlib`, `pillow`, `build123d` / OpenCASCADE), author baseline audit, plan, acceptance criteria, design system, and persistent progress checklist.
2. **Phase 1 (5 Critical V19 Defects):**
   - Defect 1: Single authoritative `effectiveParams.ts` shared across all physics, Monte Carlo, sweeps, overs, compare, and reports, with `zeroUncertainty` mode and 6 pitch conditions.
   - Defect 2: Immutable `ExperimentRecord` architecture (`experimentManager.ts`) with full canonical FNV-1a fingerprint, zero fingerprint rewriting, worker cancellation, late message rejection, and snapshot-locked reports.
   - Defect 3: True hollow cylindrical OpenCASCADE STEP geometry (`V20_servo_arm_hollow_tube.step` & `V20_servo_structural.step`), independent B-Rep re-import verification (`verify_v20_step.py`), and fixed loop-count Fusion script (`V20_servo_fusion.py`, marked `UNEXECUTED`).
   - Defect 4: Strict analysis-specific ANSYS JSON validator (`ansysValidator.ts`) with load-history fingerprint matching.
   - Defect 5: Full powered 3-DOF independent Python NumPy/SciPy verification (`verify_v20_full_3dof.py`).
3. **Phases 4–9 & 16 (3D International Stadium, Realistic Pitch, PBR Lighting, CAD, 17 Cameras & Performance):**
   - Procedural multi-scale PBR pitch & outfield textures (`pitchTextures.ts`) for 6 pitch conditions + near-camera instanced grass blades.
   - Genuine 360° oval international cricket stadium (`stadiumBuilder.ts`) with multi-tier seating, roof canopy + trusses, pavilion, VIP/media boxes, dugouts, boundary rope/cushions, original LED boards, sight screens, 4 floodlight towers, instanced crowd (`empty`/`practice`/`partial`/`full`), dynamic `CanvasTexture` scoreboard, sky dome & skyline.
   - 4 lighting environments (`golden_hour` default, `afternoon`, `night_match`, `engineering_studio`) & 5 graphics presets (`auto`, `performance`, `balanced`, `high`, `ultra`) with live WebGL diagnostics.
   - Detailed mechanical CAD GLB (`v20_servo.glb` & `v20_benchtop.glb`), stitched cricket ball, grained 5-body wickets + impulse dust, dynamic `Box3`-framed 17 cameras (fixing grip close-up!), 14-phase cinematic sequence, and replay loop controls.
4. **Phases 2, 3, 10–15 (Stadium Edition Frontend — 5 Dedicated Workspaces):**
   - Original Broadcast × F1 Telemetry × Fusion 360 aesthetic (`#080C10`, `#C5F82A`, `#54C8FF`).
   - 5 Workspaces: **Simulation** (85–90% viewport, Broadcast HUD, Pitch Map 2D, Bowl an Over), **Machine** (CAD Studio Inspector), **Engineering** (Stroke-window vs Full-window Plotly, Motors, Strict ANSYS, OpenCASCADE STEP parity), **Research** (Clean terminology, MC `6–100,000`, sweeps, history, provenance), **Compare** (`D vs F`, Lock Common Inputs, overlay trajectories).
   - 20-step guided walkthrough + Presentation Mode.
5. **Phases 18–21 (60+ Automated Tests, Live Browser Review & Refinement, 24 Docs & PDFs):**
   - `60+` Vitest tests, independent Python powered 3-DOF verifier, C++17 cross-check, 1,000-delivery MC study.
   - Live browser QA at `1280×720`, `1366×768`, `1440×900`, `1512×982`, `1920×1080`, `2560×1440` + mandatory Creative Director visual refinement pass.
   - All 24 documentation files, `ASSET_MANIFEST.json`, `V20_Engineering_Report.pdf`, `V20_Presentation_Deck.pdf`, clean ZIP archive, live preview on **`http://127.0.0.1:4200/`**.
