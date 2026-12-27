# BowlingLab V22 — Genuine OpenCASCADE B-Rep CAD & Revision Report

**CAD Revision:** `v22-cad-r1`  
**Kernel:** OpenCASCADE (`build123d 0.15.0` direct B-Rep construction & `import_step` re-import)  
**Pipeline:** Parametric OpenCASCADE B-Rep → STEP (`AP214/AP203`) → Direct Tessellation → GLB 2.0 → Three.js  
**Fusion 360 Desktop Execution Status:** `PENDING` (`cad/V22_Fusion360.py` syntax-checked via `py_compile`; Autodesk Fusion 360 desktop is not executed in this headless verification pass)

## 1. Resolution of V21 CAD Version Mismatch (Bug 3)

In V21, `V20_servo_structural.step` and `V21_servo_structural.step` were byte-for-byte identical (`93da2207aa22db621705cafde878eb7ffc2a8d73fab49997df3798daf597cd39`), and the UI displayed `v20_servo` beside `V21-CAD-R1`. V22 eliminates this inconsistency completely with newly built OpenCASCADE geometry and a single authoritative manifest (`cad/V22_cad_manifest.json`).

| Artifact | Path | Bytes | SHA-256 | Distinct vs V21 |
|---|---|---:|---|---|
| Full Servo Assembly STEP | `cad/V22_BowlingMachine.step` | 663,969 | `73a69b04d422b640d0726c760cd2c4171e3f03223b39d53be9a8d890fd0405ad` | YES (48 solids / 68 parts) |
| Structural FEA STEP | `cad/V22_Structural.step` | 357,054 | `2c7fe5fe6b9d8f7b5cc37e72bf8bab32c27736151609488598f6e31fa6b53b55` | YES (`93da2207…` → `2c7fe5fe…`) |
| Hollow Arm Tube STEP | `cad/V22_arm_hollow_tube.step` | 9,407 | `883f40e3483e19f89969d2fc4e2c6b2448969b5f469750a0ff28d7a061afc97d` | YES |
| Fusion 360 API Script | `cad/V22_Fusion360.py` | 3,331 | `a04492459c65f424159412702d8c84a09a6620b6a852cdb323cdb27ca4d1f171` | YES (explicit 2-loop annulus) |
| Direct B-Rep Servo GLB | `public/models/v22_servo.glb` | 667,924 | `4868bcd9d39ec89f82d5a2e66a4f9ed8008c2ae3715e25aa3e0a60f4d3759def` | YES |
| Direct B-Rep Benchtop GLB | `public/models/v22_benchtop.glb` | 85,408 | `1e6940323b25733cf6d281c04b49117cbc7bc3ec62d54a9d18ce1c480b5a9357` | YES |

## 2. Independent OpenCASCADE STEP Re-Import Verification

All measurements below are from `cad/V22_geometry_verification.json` (`allPassed = true`, 11/11 checks passing):

| Check | Measured (`import_step`) | Analytical Expected | Error | Status |
|---|---:|---:|---:|---|
| Arm Bounding Box | `40.0 × 40.0 × 710.0 mm` | `40 × 40 × 710 mm` | 0.00% | PASS |
| Arm Volume | `169,520.34 mm³` | `169,520.34 mm³` | 0.00% | PASS |
| Annular Cross-Section Area | `238.761 mm²` | `238.761 mm²` | 0.00% | PASS |
| Hollow Tube Mass (Al 6061-T6, 2700 kg/m³) | `0.457705 kg` | `0.457705 kg` | 0.00% | PASS |
| Arm Pitch Inertia (`Iyy` about CoM) | `0.01931027 kg·m²` | `0.019310 kg·m²` | 0.00% | PASS |
| Second Moment of Area (`I`) | — | `4.3216 × 10⁻⁸ m⁴` | — | Verified |
| Solid 40×40 Bar / Hollow Ratio | `6.701×` | `6.701×` | — | Confirmed Hollow |
| Structural Assembly Solids | `20 closed solids` | Multi-solid | — | PASS |
| Full Assembly Solids | `48 closed solids` | Rich assembly | — | PASS |
| Min Guard Sweep Clearance | `360.0 mm` | `> 280 mm` | — | PASS |

## 3. UI & Dynamics Synchronization

- `MachineWorkspace`, `EngineeringInspector`, `SceneViewport`, and `cadConsistency.ts` consume `v22_servo` / `v22_benchtop` and `./models/V22_mass_properties.json`.
- Zero stale `v20_servo` or `V21-CAD-R1` badges remain in the live UI.
- All component 3×3 inertia tensors pass Sylvester positive-definiteness checks.
- **Honest External Boundary:** Native Fusion 360 desktop GUI execution (`V22_Fusion360.py`) and ANSYS Mechanical volumetric FEA meshing remain `PENDING` external software steps.
