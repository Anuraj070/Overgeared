# BowlingLab V23 — verification and limitations

V23 is a separate copy of V22. V22 remains intact. V23 keeps configurations A–F, where C is a literature reference, not a solved electric actuator model.

## Implemented changes
- Monte Carlo retains the historical release-only metric and independently records combined (release + modelled motor + modelled thermal), motor, thermal, and full-cycle metrics with Wilson confidence intervals. Thin evaluation continues through braking and records identical actuator statistics to full-record evaluation. No failed trials are excluded. Wicket/target metrics are explicitly unevaluated in stroke-only runs.
- Encoder measurement now comes from a time-stamped history of completed integration steps; delayed angles are interpolated between historical frames, quantized and differentiated over a 0.30 ms window. The outer actuator/feedforward loop still assumes access to joint state, the plant and delays are modelling assumptions, and this is not physical sensor validation.
- A single centered ball/seam object uses simulation world coordinates before and after release. Inherited shoulder-relative CAD meshes are hidden. Rewinding uses recorded spin phase. Actual three-axis orientation is approximated by the dominant spin phase; visual comparison remains pending.
- Added regularly spaced stadium seat rows with aligned spectator slots and cleared aisles, a reduced/repositioned scoreboard, changed daytime exposure and night fill, and disabled trajectory overlay by default. Existing low-poly spectator assets are retained. Photorealistic asset creation and live visual verification remain pending.
- Fixed the CAD exporter reparenting defect: full assembly export now precedes construction of the structural subset, which uses independent shape copies. The CAD kernel confirms 68 full solids and 20 structural solids, all matched by volume and centroid in the full STEP. CAD, GLB, mass manifest, and ANSYS load identity are revised together. Component geometry is carried over from V22 and newly exported; mechanical fit and manufacturing are not certified.
- Added an isolated Euler–Bernoulli beam FE check with equivalent tip force for nominal peak tube moment, under assumed linear-elastic fixed-root conditions. It is not a full assembly FEA or an ANSYS solve.
- New V23 validation view in Research contains actual saved studies and the 10k nominal result.

## Evidence and rerun instructions
- `npm run build`: passed.
- `npm test -- --no-cache`: 135 tests passed (132 inherited checks with revision/asset expectations updated and 3 new functional regressions).
- `node --import tsx tests/run_v23_acceptance.mjs`: 1,000 paired tests per listed scenario plus 10,000 nominal F trials. Outputs reports/v23_acceptance.json.
- `node --import tsx ansys/export_ansys_package.mjs`: genuine regenerated load CSVs and geometry-linked identities.
- `python cad/generate_v23_cad.py`: requires build123d, numpy, trimesh and pygltflib. The existing V22 virtual environment was used to run this in V23 without altering V22 source.
- `python tests/v23_tube_beam.py`: report in reports/v23_tube_beam_check.json.
- reports/v23_timestep.json contains the four-timestep nominal and worn-grip checks. Nominal reports gate clear and worn grip reports pocket slip across all tested timesteps.
- Earlier Python/C++ verification JSONs in this directory are V22 historical evidence. Independent full Python/C++ implementation of the V23 sampled sensor model is pending.

## Results and interpretation
For F, 9,999/10,000 nominal trials passed release, motor and thermal criteria, including post-release braking. Mean released speed 125.222 km/h, 95% Wilson CI 99.943–99.998%. Seed 23003; default ±2 ms upstream jitter and independent local clock; other default uncertainties retained. Motor marginal utilization is classified as accepted under the original feasibility contract. This is simulated acceptance and does not demonstrate wicket-hit reliability or physical machine safety. Shared clock delay, separation shift, grip wear and motor derating still cause failures.

## Local execution
From this folder run `npm run build` and `npm run preview`, then open http://127.0.0.1:4230/. Alternatively open BowlingLab_V23.html in a desktop browser; it contains the production bundle and assets with no server required. The build and embedded script syntax were checked. The execution environment denied binding to port 4230 and the browser blocked file URLs, so live browser rendering and end-to-end controls could not be independently checked this turn.
