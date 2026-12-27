# BowlingLab V21 — Implementation Plan

- **Phase 0**: Isolated `V21/` workspace (zero symlinks), isolated `npm install` & `V21/.venv`, baseline audit docs, V20 screenshots archived.
- **Phase 1**: Art direction & cohesive Professional Edition design system (`#080B0F` / `#10151B` / `#C5F82A` / `#54C8FF`).
- **Phase 2**: Fix all 4 critical V20 engineering bugs:
  - True SHA-256 content-addressed load-history & structural analysis identity (`src/validation/structuralIdentity.ts`).
  - Diagnose & resolve `F_grip_wear` Python vs TS release discrepancy with timestep refinement + sub-step event interpolation + strict 17-point verifier (`python/verify_v21_full_3dof.py`).
  - Immutable `RecordedDelivery` objects & true zero-recompute replay (`src/experiments/recordedDelivery.ts`, `OverRunnerDrawer.tsx`, `StadiumWorkbench.tsx`).
  - Exact delivery counter (`0 → Ball #1 → Ball #2`) & explicit 9-state `DeliveryLifecycleState`.
- **Phase 3–5**: Offline `assets/build_v21_assets.py` generating reusable GLB assets (pavilion complex, lattice floodlight pylon, 3-tier seating & canopy structural bays, dugout, sight screen, 3 seated human spectator poses — zero capsules!) + high-res seamless PBR textures (multi-scale weathered clay pitches, distinct adjacent strips, natural mowed outfield grass, stitched red leather ball, grooved ash wood stumps) + PMREM IBL & dramatic Night Match floodlight cones/glow.
- **Phase 6–7**: Presentation CAD upgrade (`v21_servo_presentation.glb`) preserving OpenCASCADE verified hollow tube (`0.457705 kg`, `0.00000%` err) with SHA-256 hash stored in `step_verification_report.json`. Remove wireframe markers from default/Machine presentation.
- **Phase 8–9**: Authoritative `CameraController.ts` state machine, hero broadcast opening camera, polished Professional Edition UI with responsive overflow menu across `1280×720`–`2560×1440`.
- **Phase 10–13**: 12-scenario paired controller study (`D` vs `E` vs `F`), timestep refinement (`0.20–0.025 ms`), C++17 cross-check, and 110+ automated Vitest tests.
- **Phase 14–17**: Live browser QA on `http://127.0.0.1:4210/`, **two mandatory visual refinement passes**, full documentation suite, PDFs, clean ZIP.
