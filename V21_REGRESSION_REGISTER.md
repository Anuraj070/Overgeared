# BowlingLab V21 — Regression Register (V20 → V21)

| ID | Defect | Severity | V20 Symptom | V21 Resolution & Test |
|---|---|---|---|---|
| REG-01 | Load Fingerprint Collision | P0 | Nominal F (`−3.11°`) & Shared Delay (`−8.09°`) both hashed `LH-d36c7bc5` | SHA-256 over normalized 21-col CSV + separate structural analysis SHA-256 (`tests/v21_comprehensive.test.ts` #1–#4) |
| REG-02 | Python Worn-Grip False PASS | P0 | Python `Gate clear` vs TS `Pocket slip` reported `passed: true` | Sub-step event interpolation + strict 17-point verifier failing on mechanism mismatch (`verify_v21_full_3dof.py`) |
| REG-03 | Replay Re-Simulates Delivery | P0 | Yorker replay changed `OFF + MIDDLE` → `MIDDLE` | Immutable `RecordedDelivery` zero-recompute replay (`tests/v21_comprehensive.test.ts` #9–#12) |
| REG-04 | Delivery Counter Off-By-One | P1 | First bowl jumped to `BALL #2` | Counter starts at `0`, increments only on real `BOWL` (`tests/v21_comprehensive.test.ts` #13–#15) |
| REG-05 | Capsule Crowd & Flat Pitch | P1 | Low-poly aesthetic, identical beige strips | Offline GLB seated human meshes + multi-scale fBm PBR pitch & distinct adjacent strips |
| REG-06 | Grip Camera Target Loss | P1 | Camera could lose target on rewind/config/workspace switch | Authoritative `CameraController` state machine (`src/rendering/CameraController.ts`) |
| REG-07 | Wireframe Sphere in Studio | P2 | Unexplained release marker appeared in Machine mode | Diagnostic markers default off & always hidden in `engineering_studio` |
| REG-08 | Washed-Out Night Match | P2 | Bright outfield lacking floodlight drama | Dark indigo sky, volumetric floodlight cones, glowing luminaire arrays, PMREM IBL |
