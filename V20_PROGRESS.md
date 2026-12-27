# BowlingLab V20 — Stadium Edition Progress Tracker

- [x] Phase 0: Environment isolation (zero symlinks), isolated `npm install`, `V20/.venv` (`build123d 0.15.0`, `scipy`, `numpy`), baseline docs.
- [x] Phase 1 (Defects 1–5):
  - [x] Defect 1: `effectiveParams.ts` + `zeroUncertainty` + raw overrides forwarding (`ma = 2.79 kg` → `0.00%` pass)
  - [x] Defect 2: Dual FNV-1a canonical fingerprints, worker cancel/late-message rejection, zero fingerprint overwriting, single-record reports
  - [x] Defect 3: OpenCASCADE hollow circular tube STEP (`169,520.34 mm³`, `0.457705 kg`, `0.00000%` error, `10` closed solids)
  - [x] Defect 4: Strict analysis-specific ANSYS JSON validator + 21-col 0-NaN CSV exports with `loadHistoryFingerprint`
  - [x] Defect 5: Complete powered 3-DOF Python RK4 verification (`10/10` passed, `Δv ≤ 0.056%`, `Δang ≤ 0.210°`)
- [x] Phases 2–9: 360° 3D stadium, 4 lighting envs, 6 pitch conditions, 17 cameras, 14-phase cinematic sequence, 5 dedicated workspaces (`Simulation`, `Machine`, `Engineering`, `Research`, `Compare`), Broadcast HUD, 6-ball over runner, diagnostics modal, zero dev-jargon UI.
- [x] Phase 18: `74/74` Vitest tests, `4/4` C++17 cross-checks, `10/10` 1,000-delivery MC study scenarios.
- [x] Phase 19: Multi-resolution live browser QA (`1280×720`–`2560×1440`, `0` errors, `60 FPS`), visual polish pass applied & re-verified (`v20_polished_*.png`).
- [x] Phase 20: Documentation suite, screenshot archive, `ASSET_MANIFEST.json`, `V20_Engineering_Report.pdf`, `V20_Presentation_Deck.pdf`, clean release ZIP.
- [ ] External / Pending: ANSYS Mechanical FEA solve, Autodesk Fusion 360 desktop script execution, physical hardware prototype validation.
