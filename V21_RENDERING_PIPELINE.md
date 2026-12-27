# BowlingLab V21 — Rendering Pipeline

- WebGL 2 / Three.js r160+, ACES Filmic tone mapping, `SRGBColorSpace`, `PCFSoftShadowMap`, `RoomEnvironment` PMREM reflections.
- **28 offline 2K PBR & GLB assets** (`14.5 MB` total): 6 pitch albedos + normal/roughness/AO, 4 distinct adjacent square strips, outfield PBR maps, stitched crimson leather ball (`MeshPhysicalMaterial` clearcoat), wood stump grain.
- **4 environments:** Golden Hour (default), Afternoon, **Night Match** (`environmentIntensity=0.14`, dark emerald outfield `#445a44`, focused `SpotLight` pitch pools `intensity=520`, volumetric additive beam cones), Engineering Studio (zero wireframe diagnostic spheres).
- **Live performance (Pass 2 Final):** `60 fps`, `0.9 ms` frame time, `70` draw calls, `788,874` triangles, `0` console/page/WebGL errors.
