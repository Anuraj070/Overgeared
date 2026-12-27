# BowlingLab V20 — Structural Validation & ANSYS Handoff Package

> **Status: ANALYTICAL ONLY · ANSYS FEA SOLVE `PENDING`**
> No synthetic or decorative FEA stress contours are displayed anywhere in BowlingLab V20.

## 1. Exported Load Histories (`ansys/`)
Generated via `npx tsx ansys/export_ansys_package.mjs` (`CAD_REVISION = v20-cad-r1`, `21` columns, `0` NaN/Infinity values):

| Config | `loadHistoryFingerprint` | Peak Shaft Torque (N·m) | Peak Tube Bend (N·m) | Arm Root Stress (MPa) | Arm FoS | Shaft vM (MPa) | Shaft FoS | 1st Nat Freq (Hz) | Fatigue FoS |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| A | `LH-247cd7f5` | `20.58` | `21.11` | `4.07` | `67.89×` | `86.42` | `7.58×` | `114.91` | `36.20×` |
| B | `LH-34c57335` | `320.57` | `215.94` | `99.94` | `2.76×` | `67.56` | `9.70×` | `36.65` | `1.47×` |
| C | `LH-919a9804` | — (Ref) | — | — | — | — | — | — | — |
| D | `LH-00792e9f` | `320.52` | `218.48` | `101.11` | `2.73×` | `67.57` | `9.69×` | `36.65` | `1.46×` |
| E | `LH-c6c6467a` | `320.52` | `218.48` | `101.11` | `2.73×` | `67.57` | `9.69×` | `36.65` | `1.46×` |
| F | `LH-d36c7bc5` | `320.52` | `218.48` | `101.11` | `2.73×` | `67.57` | `9.69×` | `36.65` | `1.46×` |

*Note:* Reflected motor rotor inertia ($N^2 J_{\text{rotor}}$) is properly excluded from downstream hollow-tube root bending.

## 2. Strict ANSYS Import Schema (Defect 4 Resolved)
`src/validation/ansysValidator.ts` and `ansys/ansys_results_schema.json` enforce analysis-specific validation for `static_structural`, `transient_structural`, `modal`, and `fatigue`:
- Required metadata: `solverVersion`, `analysisType`, `loadCase`, `configKey`, `cadRevision`, `loadHistoryFingerprint`, `unitSystem` (`SI (MPa, mm, Hz, N)`), `materialAssignment`, `boundaryConditionRevision`, `meshElements` (`≥ 100`), `meshConverged`.
- Rejects missing fields, `NaN`/`Infinity`, negative/unphysical stresses (`> 5000 MPa`), deformations (`> 500 mm`), unsorted modal frequencies (`< 3` modes), Config C imports, and mismatched CAD or load-history fingerprints.
- Unconverged valid schemas (`meshConverged: false`) are quarantined as `UNCONVERGED_INSPECTION` (`compatible: false`).
