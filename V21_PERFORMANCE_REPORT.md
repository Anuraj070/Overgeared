# BowlingLab V21 — Performance Report

Measured live via in-app Diagnostics panel on `http://127.0.0.1:4210/` (Apple Silicon MacBook, `1440×900`, `balanced` tier, Chromium WebGL 2):

| Metric | Initial QA | Pass 1 | Pass 2 Final |
|---|---:|---:|---:|
| Frame Rate | **60 fps** | **60 fps** | **60 fps** |
| Frame Compute Time | 0.7 ms | 0.6 ms | **0.9 ms** |
| Draw Calls | 70 | 61 | **70** |
| Triangles | 792,272 | 788,188 | **788,874** |
| Geometries / Textures | 93 / 22 | 96 / 19 | **109 / 24** |
| Single-Delivery 3-DOF Solve | 17.50 ms | 18.00 ms | **13.00 ms** |
| Console / Page / WebGL Errors | **0** | **0** | **0** |

## Optimization Notes
- All 2,550–4,800 seated-human spectators render through **3 instanced draw calls** (`InstancedMesh`, one per pose).
- Boundary ropes, LED boards, concrete tiers, staircase aisles, structural trusses, perimeter columns, grass tufts, and skyline buildings all use `InstancedMesh`.
- Zero per-frame physics solver calls during replay (`RecordedDelivery` zero-recompute architecture).
