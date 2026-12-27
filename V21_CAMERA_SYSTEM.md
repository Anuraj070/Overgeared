# BowlingLab V21 — Authoritative Camera System

- Single-owner state machine: `src/rendering/CameraController.ts` integrated directly inside `SceneViewport.ts`.
- **17 presets** + **14 cinematic phases**.
- Hero `broadcast_bowling` default (`pos: [-4.25, 2.25, 4.75]`, `target: [4.85, 1.02, 0.05]`, `fov: 42`) frames 100% of the bowling machine, extended `t=0` backswing arm, wrist, red ball, and bowler's stumps cleanly.
- Dynamic `Box3` focus tracking strictly excludes transparent polycarbonate `GUARD` & diagnostic overlays; `GUARD` auto-hides during `thumb_grip_closeup`, `wrist_mechanism`, and `ball_separation` when not exploded.
- Manual `OrbitControls` drag immediately cancels transitions.
