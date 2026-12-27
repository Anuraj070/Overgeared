# BowlingLab V22 — Independent Numerical Verification Report

## 1. Automated Verification Summary

| Suite | Tool / Solver | Scope | Result |
|---|---|---|---|
| Unit, Integration & Regression | Vitest (`tests/v22_comprehensive.test.ts`) | Bug 1–4 fixes, ANSYS CSV replay parity, CAD SHA-256, 7-gate matrix, ANSYS schema (12 checks), SHA-256 sensitivity (16 checks), aerodynamics, wicket, provenance, hygiene | **132 / 132 PASSED** |
| TypeScript & Production Build | `tsc --noEmit && vite build` | Full strict TS check & Vite production bundle | **EXIT 0** (667 ms) |
| Independent 3-DOF RK4 Parity | Python + NumPy + SciPy (`python/verify_v22_full_3dof.py` → `python/v22_independent_verification.json`) | 11 powered 3-DOF cases + 17 criteria (`Pocket slip` exact match) + 6 V22 extension checks (`local_adaptive`, `gearBacklashDeg`, Gate 6 `false`) + SciPy DOP853 2-DOF benchmark | **11 / 11 + 6 / 6 PASSED** (`all_passed = true`) |
| Independent C++17 Cross-Check | `clang++ -O3 -std=c++17` (`cpp/bench.cpp` → `cpp/v22_cpp_crosscheck.json`) | 4 configs × 150 draws, `dt = 0.10 ms` | **4 / 4 PASSED** (`Δv ≤ 0.067%`) |
| OpenCASCADE B-Rep Re-Import | `build123d 0.15.0` (`cad/V22_geometry_verification.json`) | Hollow tube volume/mass/area, 20 struct / 48 full solids, distinct vs V21 SHA-256, 360 mm guard clearance | **11 / 11 PASSED** (`allPassed = true`) |
| Paired CRN Controller Study | Node + TSX (`reports/v22_controller_study.json`) | 12 scenarios × 1,000 CRN draws + 10,000 nominal draws + backlash & timestep refinement | **COMPLETED** |

## 2. Config A–F Deterministic Baseline (`dt = 0.10 ms`, `ansys/baseline_summary.json`)

| Config | Speed (km/h) | Angle (°) | Release Reason | Energy Residual | Tube Root M (N·m) | Analytical Tube FoS | Bounce X (m) | Combined (1–5) | FEA (6) |
|---|---:|---:|---|---:|---:|---:|---:|---|---|
| **A** (Stepper) | 8.1005 | +43.0677 | Gate clear | 0.04891% | 21.11 | 67.89× | 0.866 | **FAIL** | PENDING |
| **B** (Servo) | 124.8913 | −2.8981 | Gate clear | 0.00011% | 215.94 | 2.76× | 17.797 | PASS | PENDING |
| **C** (HIJ 2021 Ref) | 128.7475 | −7.9700 | Published reference | — | — | — | 12.649 | **PUBLISHED REF** | PENDING |
| **D** (Open Timing) | 125.2093 | −2.8577 | Gate clear | 0.00008% | 218.48 | 2.73× | 17.995 | PASS | PENDING |
| **E** (Local PD) | 125.2159 | −3.1079 | Gate clear | 0.00009% | 218.48 | 2.73× | 17.627 | PASS | PENDING |
| **F** (Scalar Pred) | 125.2342 | −3.1060 | Gate clear | 0.00009% | 218.48 | 2.73× | 17.629 | PASS | PENDING |

**SHA-256 Load Identity Proof (V21 Bug 1 Regression Check):**
- `F_nominal`: `50a6d090873e41075bd7038310aedd17f729a8da816248725e8b4423a7aaa7c3`
- `F_shared_delay_2ms`: `6a2de853d5e8c833…` (STRICTLY DISTINCT)
- `V22_Structural.step`: `2c7fe5fe6b9d8f7b5cc37e72bf8bab32c27736151609488598f6e31fa6b53b55`

## 3. C++17 vs TypeScript V22 Parity (`n = 150`, `dt = 0.10 ms`)

| Case | C++ Pass | TS V22 Pass | C++ Mean v | TS Mean v | `Δv` (%) | `Δang` (°) | Status |
|---|---:|---:|---:|---:|---:|---:|---|
| Config D (Open Timing) | 18.67% | 18.67% | 125.078 | 125.155 | 0.0619% | 0.3582° | PASS |
| Config E (Local PD) | 100.00% | 100.00% | 125.145 | 125.228 | 0.0666% | 0.0820° | PASS |
| Config F (Scalar Predictive) | 100.00% | 100.00% | 125.160 | 125.244 | 0.0669% | 0.0469° | PASS |
| Config F + Shared Timing Delay | 18.67% | 20.00% | 125.102 | 125.181 | 0.0630% | 0.3100° | PASS |

## 4. Analytical vs External Validation Distinction

- **Analytical / Numerical Verification:** COMPLETE (closed-form beam theory, energy balance `< 0.05%`, Python RK4 parity, C++17 parity, timestep refinement `0.20 → 0.025 ms`).
- **Physical / FEA Validation:** **PENDING** — ANSYS Mechanical volumetric meshing (`V22_Structural.step`), native Fusion 360 execution (`V22_Fusion360.py`), and physical bowling-rig instrumentation have not been executed.
