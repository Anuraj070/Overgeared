# BowlingLab V21 — Asset Production Plan

Because Blender is not installed on this macOS host, V21 uses a reproducible, 100% offline **Python (`trimesh` + `build123d`/OpenCASCADE + `NumPy` + `Pillow`)** asset production pipeline (`assets/build_v21_assets.py`) outputting optimized binary glTF 2.0 (`.glb`) meshes and high-resolution seamless PBR texture maps into `public/assets/v21/`:

- `stadium/pavilion_complex.glb`: Multi-story pavilion with glass VIP boxes, vertical mullions, cantilevered balcony overhangs, concrete columns, and elevated press/commentary tier.
- `stadium/floodlight_pylon.glb`: Tapered cross-braced steel lattice mast, diagonal X-bracing, maintenance platform, and angled multi-bank LED array.
- `stadium/seating_tier_bay.glb` & `stadium/canopy_bay.glb`: 3-tier concrete stadium structural module with vomitory tunnel opening, stepped risers, staircase aisle, safety handrails, and truss roof bay.
- `stadium/dugout_shelter.glb` & `stadium/sight_screen.glb`: Curved polycarbonate dugout shelter & steel-framed mobile sight screen.
- `spectators/seated_human_v1.glb`, `v2.glb`, `v3.glb`: Low-poly seated human meshes (head, neck, torso, thighs, shins, 3 natural arm poses — upright, lap/folded, raised/cheering). Zero capsule spectators.
- `textures/`: `1024×1024` / `2048×1024` procedural fBm PBR maps (albedo, normal, roughness, AO) for all 6 pitch conditions, 4 distinct adjacent square strips, mowed natural outfield grass, dark red stitched leather cricket ball, and grooved ash wood stumps.
- `machine/v21_servo_presentation.glb`: Detailed mechanical CAD presentation assembly paired with OpenCASCADE-verified hollow tube `cad/V21_servo_structural.step`.
