# BowlingLab V21 — Baseline Audit of V20

## Environment & Tooling Audit
- Host: macOS Apple Silicon, Node `v24.19.0`, `clang++`, `uv`, isolated Python 3.12 with `build123d 0.15.0` (OpenCASCADE), `trimesh 5.2.6`, `pygltflib 1.16.5`, `scipy 1.18.1`, `numpy 2.5.5`, `Pillow 13.0.0`.
- **Blender**: Not installed locally (`NO_BLENDER`). V21 uses offline Python + `trimesh` + OpenCASCADE (`build123d`) + NumPy/Pillow GLB & PBR texture generation (`assets/build_v21_assets.py`). Blender is never claimed to have been executed.
- **ANSYS Mechanical & Fusion 360 Desktop**: External dependencies remain `PENDING` / `UNEXECUTED`.

## Reproduced V20 Engineering Defects
1. **BUG 1 — Identical ANSYS Load Fingerprints**: `computeLoadHistoryFingerprint()` in V20 hashed only a subset of base params and omitted `jitter`, `controllerId`, `sharedTimingDelay`, and the actual exported load rows. Config F nominal (`−3.11°`) and Config F `+2 ms` shared delay (`−8.09°`) both returned `LH-d36c7bc5` despite distinct CSV load histories.
2. **BUG 2 — False PASS on Python vs TS Worn-Grip Release Discrepancy**: Verified directly in `V20/python/v20_independent_verification.json` (`F_grip_wear`): Python RK4 reported `Gate clear` (`125.178 km/h`, `−2.899°`) while TypeScript RK2 reported `Pocket slip` (`125.237 km/h`, `−2.856°`), yet `passed: true` because V20 only compared speed & angle.
3. **BUG 3 — Reconstructed Replay**: `StadiumWorkbench.handleOverReplay()` changed `presetId` and re-simulated rather than restoring the immutable recorded delivery (`OverDeliveryRecord`), dropping sampled jitter/aim and changing outcomes (e.g., `OFF + MIDDLE` → `MIDDLE`).
4. **BUG 4 — Delivery Counter & Lifecycle**: Initialized `deliveryNumber = 1` and incremented immediately on first `BOWL` click (skipping Ball #1 → displaying Ball #2).

## Visual Baseline Issues Observed in V20 Screenshots (`documentation/v20_baseline/`)
- Stadium seating tiers appear as flat stepped color bands; spectators are capsule primitives.
- Pitch strips look like uniform flat beige rectangles with identical adjacent strips.
- Night Match lighting lacks true floodlit stadium contrast, volumetric light pools, and luminous rim hierarchy.
- Machine assembly still reads blocky on close-up inspection; stray wireframe release markers appear in default presentation views.
- Hero opening camera places the machine too small in the lower-left corner.
- Grip camera needs deterministic authoritative state-machine tracking across rewind, config change, replay, and workspace switches.
