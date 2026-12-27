# BowlingLab V21 — Known Limitations & External Boundaries

- **Blender:** Not installed locally; offline GLB assets built procedurally via `trimesh`/`pygltflib`.
- **ANSYS Mechanical FEA:** Not executed locally (`PENDING`). Analytical hollow-cylinder beam checks only; no fabricated stress contours.
- **Autodesk Fusion 360:** Desktop script `cad/V21_servo_fusion.py` is unexecuted; OpenCASCADE STEP re-import verifies `169,520.34 mm³` / `0.457705 kg`.
- **Physical Rig:** Not manufactured or sensor-tested.
- **Config C (HIJ 2021):** Locked as `PUBLISHED REFERENCE` (`128.75 km/h` / `80 mph`).
- **Aerodynamic Seam Swing:** Empirical coefficient model (`seamSwingCoeff`), not CFD-resolved.
