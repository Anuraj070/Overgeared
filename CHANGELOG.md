# BowlingLab V21 — Changelog

## v21.0.0 — Professional Stadium & Engineering Edition (2026-12-27)

### Critical Engineering Fixes
- **SHA-256 Structural Identity (Bug 1):** Added pure synchronous FIPS 180-4 SHA-256 in `src/validation/structuralIdentity.ts`. Wired `ExperimentSnapshot.loadHistoryFingerprint`, `structuralAnalysisSha256`, and `stepGeometrySha256` directly from the real verified OpenCASCADE STEP hash (`cad/step_verification_report.json`) in `snapshotManager.ts` and `ansysValidator.ts`.
- **Exact Python vs TS Release Mechanism Parity (Bug 2):** Added sub-step linear event-location root comparison (`alphaClear < alphaFail`) in both `src/dynamics/forwardDynamics.ts` and `python/verify_v21_full_3dof.py`. Worn grip (`210 N`, `μ = 0.42`) now agrees as `Pocket slip` across `0.20, 0.10, 0.05, 0.025 ms` (11/11 strict cases passed).
- **Zero-Recompute Immutable Replay (Bug 3):** Added `RecordedDelivery` deep-freeze store (`src/experiments/recordedDelivery.ts`), `Replay Full Over`, and `Exit Replay` inside `BroadcastHud`.
- **Delivery Counter & 9-State Lifecycle (Bug 4):** Initialized `executedDeliveryCount` at `0` (`READY · NEXT #1`), preventing increment on replay, camera switches, or parameter edits.

### 3D Asset Production, Stadium & Camera System
- Produced 28 offline GLB & 2K PBR assets (`public/assets/v21/`, 14.5 MB): pavilion complex, cross-braced lattice floodlight pylons, dugout shelters, sight screens, 3 distinct seated-human spectator poses (zero capsule crowd), 6 pitch condition albedos + normal/roughness/AO, 4 distinct adjacent square strips, outfield PBR maps, stitched crimson leather cricket ball PBR maps, and wood stump grain textures.
- Wired single-owner `CameraController.ts` directly into `SceneViewport.ts` with clean `Box3` focus tracking (excluding transparent safety guards and diagnostic overlays), manual orbit cancellation, locking, and ball follow.
- Added `fitCanvasText()` (`ctx.measureText()`) scoreboard clamping to eliminate text overflow.

### Two Live Visual Refinement Passes (on `http://127.0.0.1:4210/`)
- **Pass 1:** Removed broken tilted diagonal raker/aisle bars and built flush radial sloped concrete staircase aisles across all 3 tiers; stripped stray vertex colors + recomputed normals + varied jersey palette on seated-human `InstancedMesh`; dropped `night_match` `environmentIntensity` to `0.14`; auto-hid `GUARD` on Grip/Wrist/Separation close-ups; improved `Exit Replay` & `L: FAIL` contrast; moved `Exit Replay` into `BroadcastHud`; added `BowlingLab V21` to `ReportModal` title; aligned `Balanced Pitch` select in Research.
- **Pass 2:** Changed bottom-dock overflow to `visible` so upward `More ▾` menu never clips; pulled `broadcast_bowling` back to `[-4.25, 2.25, 4.75]` (`fov: 42`) so the full `t=0` backswing arm and red ball clear the left edge; tightened Night Match floodlight spotlights (`intensity: 520`, `angle: π/5.4`) and darkened outer turf (`#445a44`) for dramatic broadcast contrast; tightened Compare toolbar to one crisp row at `1440×900`.

### Studies & Verification
- Added 12-scenario paired CRN controller study (`reports/v21_controller_study.json`) — honestly documenting that Config F outperformed E in 1/12 scenarios, tied 8/12, and trailed 3/12.
- Added C++17 vs TS cross-check (`cpp/v21_cpp_crosscheck.json`, 4/4 passed, `Δv ≤ 0.067%`).
- Replaced V20 legacy test suite with 116-test `tests/v21_comprehensive.test.ts` (**116 / 116 passed**).
