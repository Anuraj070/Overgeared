# BowlingLab V26 — Known Limitations & Pending Validation

Transparency is mandatory. The following items are **NOT** claimed as completed or validated:

1. **ANSYS Structural FEA — PENDING**
   - All stresses, bending moments, and Factors of Safety shown in the app (`tubeRootBendStressMPa`, `shaftVonMisesMPa`, `FoS`) are closed-form analytical calculations. No external ANSYS Mechanical `.rst` / verified JSON FEA result has been imported. Gate 6 (`Structurally Verified`) stays `PENDING` / `false`.

2. **Autodesk Fusion 360 Desktop Execution — VERIFIED (Servo Assembly Configs B–F); Benchtop Config A on OpenCASCADE**
   - The full V26 servo assembly (`cad/V26_BowlingMachine_Fusion360.f3d`, `cad/V26_BowlingMachine.step`, `cad/V26_Structural.step`, `cad/V26_arm_hollow_tube.step`, and `public/models/v26_servo.glb`) was built and executed natively inside live Autodesk Fusion 360 on macOS via local Fusion MCP (`205` parametric B-Rep bodies across 7 sub-components, `20` named user parameters, `723` timeline features with `0` errors, `3` native As-Built Revolute Joints `JOINT_Shoulder` / `JOINT_Wrist` / `JOINT_ThumbGate`, and exact `0.0000%` hollow-arm mass accuracy at `169,520.34 mm³` / `0.457705 kg`). Config A (`public/models/v26_benchtop.glb`) remains authored and verified via OpenCASCADE (`build123d 0.15.0`).

3. **Physical Prototype & Experimental Validation — NOT PERFORMED**
   - No physical rig has been manufactured or instrumented. Aerodynamic seam swing (`C_seam`), pad friction (`μ_grip`), retention capacity (`F_ret`), and motor thermal time constants remain modelled assumptions with provenance tagged in `parameterDatabase.ts`.

4. **Combined-Adverse Reliability Objective (>95% at 125 km/h with ±2 ms jitter)**
   - Under simultaneous `sharedTimingDelay + unpredictableSeparationShift + gripWear + motorThermalDerate + extraSensorLagMs: 1.0`, baseline Config F hardware **cannot physically achieve >95%** because thermal derating starves motor torque, worn TPU pads cause premature slip, and unpredictable physical separation shifts occur independently of the controller clock. Full paired ablation & hardware trade studies are reported honestly in `docs/V26_VALIDATION_REPORT.md` and `reports/v26_robustness_ablation.json`.

5. **Drivetrain Belt Stripes & Witness Marks (Class B/C Visualization)**
   - Pulley/gear/idler angular ratios and belt travel are derived kinematically from solved shoulder angle `q0`. Belt compliance, tooth meshing deflection, belt slip, tensioner dynamics, and contact friction between belt and pulley are **not** solved in the ODE.

6. **Live Browser QA & Minor Remaining Visual Polish**
   - Live Chrome QA re-verified the native Fusion 360 `v26_servo.glb` inside `http://127.0.0.1:4260/` at `1440×900` (`60 FPS`, `0` console/page/WebGL errors; 7 fresh screenshots archived in `docs/screenshots/v26_fusion_live/`).
   - Two minor polish items remain honestly noted: (a) the backside belt tensioner idler is mounted at the straight-tangent belt plane with a slight visual clearance gap rather than deflecting the belt path inward; (b) on mid-stroke (`86 ms`), the arm tip rises slightly above the top border of the default `Full assembly` camera frame and wider telemetry strings slightly clip the far-right `Light`/`Full` header buttons at `1440px`.

7. **Research Tab Preloaded Historical Cards**
   - The `V26 Validation` tab currently renders preloaded V24 baseline JSON datasets (`v24_paired.json`, `v24_robustness.json`, `v24_combined_1000.json`, `v24_thermal_envelope.json`) pending reload once `tests/run_v26_robustness.ts` completes and is wired in. Fresh V26 ablation data lives in `reports/v26_robustness_ablation.json`.

8. **Stadium Asset Realism Ceiling**
   - Outfield, pitch strips, grandstands, pavilion, sight screens, dugouts, floodlights, and 3-pose spectators run smoothly at `43–60 FPS` in software-rendered WebGL without Blender asset replacement; architectural detail and crowd diversity are clean engineering-grade visualization, not AAA ray-traced stadium cinematography.
