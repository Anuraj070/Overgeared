# BowlingLab V22 — Implementation Plan

**Release:** `22.0.0` (`rk2-3dof-v22.0`, `v22-cad-r1`, `v22-acc-r1`, `v22-loads-1`)  
**Workspace:** `/Users/anuraj/Documents/Codex/2026-12-14/new-chat/V22`  
**Local Port:** `http://127.0.0.1:4220/` (V21 preserved untouched at `V21/`)

## Sequential Phases

| Phase | Scope | Verification Gate |
|---|---|---|
| **V22.1** | V21 audit, protected V22 workspace, unified immutable `activeDeliveryRecord`, explicit 8-state lifecycle (`READY`, `RUNNING`, `PAUSED`, `COMPLETED`, `REPLAYING`, `REPLAY_PAUSED`, `MODIFIED`, `INVALID`), persistent `REPLAY` banner across all tabs | Bug 1 (Ball #6 Yorker Replay ↔ Engineering ↔ Report ↔ ANSYS) & Bug 2 regression tests pass |
| **V22.2** | Physics audit (optional gear backlash, voltage/back-EMF tracking, thermal accumulation & sustainable rate), 7-gate acceptance split, manufacturer-grounded Motor Health dashboard, causal adaptive controller study (tuning vs validation seeds, `n=1,000` paired CRN + `n=10,000` nominal) | Energy residual < 1%, timestep refinement `0.20 → 0.025 ms`, Python 3-DOF RK4 exact release-reason match |
| **V22.3** | Genuine V22 OpenCASCADE B-Rep CAD redesign (`cad/generate_v22_cad.py` → `V22_BowlingMachine.step`, `V22_Structural.step`, `V22_arm_hollow_tube.step`, `V22_Fusion360.py`, `V22_BOM.csv`, `V22_mass_properties.json`, `V22_joint_manifest.json`, `V22_geometry_verification.json`, `V22_cad_manifest.json`) | Distinct SHA-256 vs V21 STEP & Fusion script; exact hollow tube `0.457705 kg`; swing interference & guard clearance pass |
| **V22.4** | Real CAD-to-browser GLB pipeline (`public/models/v22_servo.glb` & `v22_benchtop.glb` tessellated from V22 B-Rep solids!) + ANSYS SHA-256 handoff package & strict validator | Zero `v20_servo` labels; mass/joint origin parity verified |
| **V22.5** | Complete stadium redesign: **zero artificial light cones**, 4 lighting modes (**Day Match, Golden Hour, Overcast, Night Match**), VIP/commentary boxes, tunnels, seat-aligned crowd, mowing-striped outfield, refined clay pitch, high-detail stitched cricket ball | Real browser screenshot review vs V21 baseline |
| **V22.6** | UI/UX refinement (Presentation/Engineering/Research modes), dynamic `CameraController` framing fixes (Bug 4), synchronized graphs & extrema-preserving downsampling, scientific provenance (8 categories) | All 6+ desktop & tablet/mobile viewport sweep checks pass |
| **V22.7** | Statistical validation studies, C++17 cross-check (`dt=0.0001`), Python 17-criterion parity, PDF reports & viva guide | Zero fabricated results; Wilson 95% CI > 95% rule enforced |
| **V22.8** | Automated Vitest suite (130+ behavioral tests), real browser E2E regression (exact V21 Ball #6 repro), visual self-review pass + fixes, performance profiling, clean portable ZIP | Live `http://127.0.0.1:4220/` HTTP 200, 0 console/WebGL errors |
