# BowlingLab V21 — Stadium Architecture

- Full oval playing field enclosing MCC Law 6.1 pitch (`20.12 m` bowler-to-batter stumps).
- 3 concrete seating tiers with **flush radial sloped concrete staircase aisles** (`lookAt` spanning exact tier radii; replaced V20/initial floating bars).
- Offline GLB architectural meshes (`public/assets/v21/stadium/`): `pavilion_complex.glb`, `floodlight_pylon.glb` (4 tapered cross-braced lattice towers), `dugout_shelter.glb`, `sight_screen.glb`.
- **3-pose seated-human spectator system** (`seated_human_v1..v3.glb`, `InstancedMesh` up to 4,800 seats, varied jersey palette — zero capsule crowd).
- Electronic scoreboard with `fitCanvasText()` (`ctx.measureText()`) overflow clamping.
- Note: Blender is NOT installed locally; assets were generated with `trimesh`/`pygltflib`/`NumPy`/`Pillow`.
