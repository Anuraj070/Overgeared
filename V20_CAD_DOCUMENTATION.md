# BowlingLab V20 — CAD Documentation & OpenCASCADE STEP Verification

## 1. Critical Defect 3 Resolution (Hollow Circular Tube vs Solid Box)
In V19, the structural STEP assembly represented the 710 mm main arm as a **solid rectangular bar** (`40 × 40 × 710 mm`, mass `3.0672 kg` at `2700 kg/m³`) — **6.701× heavier** than the coupled dynamics model (`0.457705 kg`).

In V20, `cad/v20_dimensions.json` acts as the single dimensional source of truth driving:
- `cad/generate_v20_cad.py` (Build123d `0.15.0` / OpenCASCADE `nanocct 8.0.2.2`)
- `cad/verify_v20_step.py` (independent STEP re-import via `build123d.import_step`)
- `cad/V20_servo_arm_hollow_tube.step` (isolated hollow circular arm solid)
- `cad/V20_servo_structural.step` (full 10-solid closed B-Rep assembly)
- `cad/V20_BOM.csv` and `cad/cad_mass_properties.json` (mirrored to `public/models/cad_mass_properties.json`)
- `public/models/v20_servo.glb` (`338.3 KB`) & `public/models/v20_benchtop.glb` (`2.57 MB`)
- `cad/V20_servo_fusion.py` (syntax-checked via `py_compile`; fixed concentric-circle annular profile selection using loop count instead of max area — **explicitly UNEXECUTED** because Autodesk Fusion desktop was offline during build).

## 2. Independent STEP Re-Import Measurement (`cad/step_verification_report.json`)

| Property | Analytic Hollow Tube | Re-Imported STEP (OpenCASCADE) | Error (%) | Status |
|---|---:|---:|---:|---|
| Solid Count (Arm) | 1 | `1` | 0.000% | PASS |
| Bounding Box (mm) | `40 × 40 × 710` | `40.0 × 40.0 × 710.0` | 0.000% | PASS |
| Cross-Section Area (mm²) | `238.761` | `238.761` | `0.00000%` | PASS |
| Volume (mm³) | `169,520.34` | `169,520.34` | `0.00000%` | PASS |
| Mass @ `2700 kg/m³` (kg) | `0.457705` | `0.457705` | `0.00000%` | PASS |
| Second Moment `I` (m⁴) | `4.3216 × 10⁻⁸` | analytical parity | — | PASS |
| Assembly Closed Solids | 10 | `10` | — | PASS |
| Solid-Bar / Hollow Ratio | — | `6.701×` lighter | — | PASS |

## 3. Dynamics & CAD Consistency
`src/cad/cadConsistency.ts` validates effective arm length `L`, wrist offset `H`, link masses (`ma`, `mh`, `mt`, `ball`), arm pitch inertia `Iyy`, and positive-definiteness of every component 3×3 inertia tensor using Sylvester's leading-principal-minor criterion. All checks pass against `BASE_CONFIG_PARAMS.F`.

## 4. Explicitly Disclosed Omissions & Status
- **Fusion 360 Native Execution:** `cad/V20_servo_fusion.py` has **not** been executed inside Fusion desktop; it is provided as a ready-to-run, syntax-verified script with fixed annular profile selection.
- **Cosmetic vs Load-Bearing:** Protective polycarbonate guarding and decorative enclosures are excluded from dynamics mass accounting and labelled `Cosmetic / Safety Guard`.
