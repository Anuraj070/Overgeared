# BowlingLab V20 — Measured Performance & Build Report

All metrics below were measured live in the browser (`http://127.0.0.1:4200/`, `1440×900`, `balanced` preset) via the Three.js `renderer.info` Diagnostics Modal and Vite production build output.

## Live Rendering Telemetry (Post-Polish Build)
| Metric | Initial Audit | Post-Polish (`4,400` crowd pool) |
|---|---:|---:|
| Measured FPS | `60 fps` | **`60 fps`** |
| Frame Time | `0.8 ms` | **`0.9 ms`** |
| Draw Calls | `31` | **`73`** |
| Triangles | `320,930` | **`523,272`** |
| Geometries / Textures | `105 / 15` | **`97 / 13`** |
| Single Delivery Solve | `18.70 ms` | **`14.40 ms`** |
| Console / Page / WebGL Errors | `0` | **`0`** |

## Production Bundle Sizes (`vite build` — `695 ms`)
- `dist/index.html`: `0.48 kB` (`gzip: 0.31 kB`)
- `dist/assets/index-*.css`: `11.58 kB` (`gzip: 2.93 kB`)
- `dist/assets/monteCarlo.worker-*.js`: `45.66 kB`
- `dist/assets/index-*.js`: `1,038.45 kB` (`gzip: 289.30 kB`)
- Offline Plotly bundle: `public/plotly.min.js` (`4.56 MB`, zero CDN requests)

## Monte Carlo Throughput (Single Core, Seed `771`)
- `1,000` full 3-DOF + 3D flight + 5-body wicket deliveries: **`~2.64–2.81 s`** (`~370 deliveries/s`) inside Node/Worker off the UI thread.
