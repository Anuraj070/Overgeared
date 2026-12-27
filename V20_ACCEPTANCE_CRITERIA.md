# BowlingLab V20 — Acceptance Criteria

| Category | Criterion | Quantitative Threshold |
|---|---|---|
| **Isolation** | Zero symlinks pointing outside `V20/`; V19 unmodified | `find V20 -type l` empty |
| **Defect 1 (Params)** | Modified `ma = 2.79 kg` propagates identically to single delivery & Monte Carlo | MC mean speed `~97.6 km/h`, `0%` pass (NOT `100%`) |
| **Defect 1 (Zero Unc)** | `zeroUncertainty = true` reproduces deterministic simulation identically | `|Δv| < 1e-9 km/h`, `|Δang| < 1e-9°` |
| **Defect 2 (Identity)** | Fault MC report matches fault run; never attaches stale nominal MC | Exact `experimentId` + full canonical `inputFingerprint` match |
| **Defect 3 (STEP)** | Independent OpenCASCADE re-import of hollow arm tube | Volume `169,520 mm³ ± 0.1%`, mass `0.457705 kg ± 0.1%`, `I_xx = 4.3216e-8 m^4 ± 0.1%` |
| **Defect 4 (ANSYS)** | Strict per-analysis schema validator | Rejects missing fields, NaN/Inf, wrong units, wrong config, wrong CAD rev, wrong load fingerprint |
| **Defect 5 (3-DOF)** | Independent powered 3-DOF Python verifier vs TS V20 | `Δv < 0.5%`, `Δang < 0.35°` across A, B, D, E, F, modified `ma`, and faults |
| **Release Gate** | Nominal 125 km/h ±3%, −3° ±1°, no early release, no pre-release clip | `>95%` claim strictly requires Wilson 95% lower bound `> 95.0%` |
| **Energy Balance** | Work-energy residual over full delivery | `< 1.0%` (nominal Servo `< 0.01%`) |
| **Stadium & UI** | Genuine 3D 360° oval stadium, 4 environments, 5 workspaces, 17 cameras | Grip camera frames real gate/ball `Box3`; zero overlapping labels across `1280×720`–`2560×1440` |
| **Verification** | Automated Vitest suite | `≥ 60` meaningful passing tests, `0` console/page/WebGL errors |
| **Performance** | Smooth interactive 3D playback | Target `~60 FPS` at Balanced preset; measured honestly |
