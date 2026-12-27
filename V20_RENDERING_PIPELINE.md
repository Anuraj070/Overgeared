# BowlingLab V20 — Real-Time Rendering Pipeline

## 1. Engine & Color Management
- **Renderer**: Three.js `0.171.0` WebGL2 (`SceneViewport.ts`) decoupled completely from numerical physics.
- **Procedural PBR Textures (`src/rendering/pitchTextures.ts`)**: Generated offline in-memory via HTML5 `<canvas>` with zero external CDN requests — mowed turf stripes, 6-condition clay pitches with crease markings, natural ash stump grain, stitched red leather cricket ball, LED ribbon advertising, and dynamic scoreboard readout.
- **Materials**: Physically based metallic/roughness materials (`MeshStandardMaterial`) for brushed Al 6061-T6, machined steel shafts, matte-black motor stators, compliant TPU pads, and transparent polycarbonate guarding.

## 2. Lighting Environments (4 Modes)
1. **`golden_hour` (Default)** — Low-angle warm directional sun casting elongated stadium shadows paired with cool sky hemisphere fill.
2. **`afternoon`** — High-elevation neutral daylight with crisp contrast and bright outfield albedo.
3. **`night_match`** — Deep twilight sky, active 4-pylon floodlight spotlights, glowing LED heads, and luminous ribbon boards/scoreboard.
4. **`engineering_studio`** — Clean neutral inspection lighting with subtle floor grid used automatically inside the **Machine** CAD workspace.

## 3. Adaptive Graphics Presets (5 Tiers)
`auto`, `performance`, `balanced` (default), `high`, and `ultra` control pixel-ratio clamping, shadow-map resolution, and rendering cost. Live `renderer.info` telemetry (`fps`, `frameTimeMs`, `drawCalls`, `triangles`, `geometries`, `textures`, `simComputeMs`) is surfaced in the **Performance & WebGL Diagnostics** modal.

## 4. Camera System & Cinematic Sequence
- **17 camera presets** (`src/rendering/cameraPresets.ts`): `stadium_aerial`, `broadcast_bowling`, `isometric_overview`, `full_machine`, `shoulder_drivetrain`, `wrist_mechanism`, `thumb_grip_closeup`, `ball_separation`, `ball_follow`, `full_pitch`, `batter_perspective`, `bowler_perspective`, `side_elevation`, `top_plan`, `wicket_impact`, `exploded_assembly`, and `cross_section`.
- **Dynamic live `Box3` framing**: Mechanism close-ups (`DRIVE`, `WRIST`, `GATE`, `BALL`) compute world-space bounding boxes of the actual moving rig parts at the current simulation timestamp so the articulated thumb gate and ball remain centered without clipping.
- **14-phase cinematic delivery sequence** driven exclusively by real release, bounce, and wicket timestamps (with a `Skip Intro` button at any time).
- **20-step educational walkthrough** (`src/rendering/walkthroughSteps.ts`) displaying live equations and real metrics computed from the active `SimulationResult`.
