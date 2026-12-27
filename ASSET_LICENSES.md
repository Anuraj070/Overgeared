# Asset Licenses — BowlingLab V21

All visual assets, procedural textures, 3D architectural meshes, seated-human spectator meshes, and CAD exports under `public/assets/v21/`, `public/models/`, and `cad/` are **100% originally generated locally** for BowlingLab V21 with zero scraped, proprietary, or copyrighted third-party stadium/team branding assets.

| Asset Group | Location | Generation Tool | License |
|---|---|---|---|
| Stadium architectural GLBs (pavilion, floodlight pylon, dugout, sight screen) | `public/assets/v21/stadium/*.glb` | `trimesh` + `pygltflib` (`assets/build_v21_assets.py`) | Original project work (MIT-compatible) |
| Seated-human spectator GLBs (3 poses) | `public/assets/v21/spectators/*.glb` | `trimesh` + `pygltflib` (`assets/build_v21_assets.py`) | Original project work (MIT-compatible) |
| 2K PBR pitch, outfield, ball leather & wood stump textures | `public/assets/v21/textures/*.png` | `NumPy` + `Pillow` (`assets/build_v21_assets.py`) | Original project work (MIT-compatible) |
| CAD STEP & GLB assemblies | `cad/*.step`, `public/models/*.glb` | OpenCASCADE (`build123d`) | Original project work |
| Plotly.js bundle | `public/plotly.min.js` | Plotly (MIT) | MIT License |
