# BowlingLab V20 — Automated Test & Cross-Solver Report

## Summary
- **TypeScript & Production Build**: `npx tsc --noEmit && vite build` — **EXIT 0** (`616 ms`, `0` errors).
- **Vitest Suite (`tests/v20_comprehensive.test.ts`)**: **`74 / 74 PASSED`** (`1.36 s`).
- **OpenCASCADE STEP Verification (`cad/verify_v20_step.py`)**: **ALL 8 CHECKS PASSED** (`0.00000%` volume, area, and mass error).
- **Independent Powered 3-DOF Python Verification (`python/verify_v20_full_3dof.py`)**: **10 / 10 CASES PASSED** (`Δv ≤ 0.056%`, `Δang ≤ 0.210°`; SciPy `DOP853` drift `2.83 × 10⁻¹² %`).
- **Independent C++17 Cross-Check (`tests/cross_cpp_v20.mjs`)**: **4 / 4 CASES PASSED** (`Δv ≤ 0.067%`, `Δang ≤ 0.358°`).
- **1,000-Delivery MC Study (`tests/run_v20_mc_study.mjs`)**: **10 / 10 SCENARIOS COMPLETED** cleanly (`reports/v20_mc_1000_study.json`).
- **ANSYS Load Export (`ansys/export_ansys_package.mjs`)**: `A/B/D/E/F_loads.csv` (21 columns, `0` NaN/Infinity values) + `loadHistoryFingerprint` hashes.

## Defect Regression Coverage in `v20_comprehensive.test.ts`
- **Defect 1 (14 tests)**: `ma = 1.5/2.79 kg`, `zeroUncertainty`, `mh`, `mt`, `ball`, `eta`, `gripWear`, `motorThermalDerate`, `pitchCondition`, `windY`.
- **Defect 2 (7 tests)**: Full canonical fingerprint sensitivity, strict MC rejection/acceptance, Config `F→A` isolation, fault report isolation, `loadHistoryFingerprint`, unique UUIDs.
- **Defect 3 (7 tests)**: Hollow tube STEP volume/mass/bbox/ratio, 10 closed solids, GLB presence, CAD↔Physics parity, Sylvester PD check.
- **Defect 4 (10 tests)**: Strict `static_structural`, `transient_structural`, `modal`, `fatigue` validation, rejecting missing fields, `NaN`, `Infinity`, wrong units/CAD/load-fp, unconverged meshes, unsorted modal modes, and Config C import.
- **Defect 5 (3 tests)**: Powered 3-DOF Python 10-case parity + SciPy `DOP853` unit benchmark.
- **Core Physics, 3D Flight, 5-Body Wicket, Stadium & UI Integrity (33 tests)**: Energy residual `< 1%`, mass matrix symmetry & PD, timestep convergence `< 0.5%`, 6 pitch conditions, 10 delivery presets, 17 cameras, 14 cinematic phases, 20 walkthrough steps, Wilson 95% CI, reproducible 6-ball over, zero dev-jargon strings, zero symlinks.
