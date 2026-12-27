# BowlingLab V22 — Browser Visual & E2E QA Review

**Tested URL:** `http://127.0.0.1:4220/` (isolated Vite production build `dist/`)  
**Console / Page / Network Errors:** `0` console errors, `0` page/WebGL errors, `0` failed network requests (`28/28` HTTP 200)  
**Measured Renderer Performance (`medium` preset, `1440×900`):** `60 fps`, `0.9 ms` frame time, `97` draw calls, `840,768` triangles, `144` geometries / `23` textures, `18.80 ms` single-delivery solve.

## Visual & Functional Fixes Verified Directly in Screenshots

| Check | Screenshot | Status | Notes |
|---|---|---|---|
| Day Match Opening Hero (`READY · NEXT #1`) | `documentation/screenshots/01_hero_day_match.png` | PASS | Crisp mowed turf, architectural stands, V22 cabinet & E-stop, **100% of scoreboard framed below top bar**, `READY` (never `IN PLAY`) |
| Golden Hour & Overcast Lighting | `02_hero_golden_hour.png`, `03_hero_overcast.png` | PASS | Unmistakably distinct amber sunset horizon & warm pitch (Golden Hour) vs cool slate diffuse sky (Overcast) |
| Night Match Broadcast & Aerial (post-fix) | `04_hero_night_match.png`, `05_aerial_night_match.png` | PASS | Deep navy sky, rich green turf, glowing amber VIP glass, full crisp scoreboard, **ZERO artificial cones, ZERO washout** |
| Ball #6 Yorker Replay Sync (Sim → Eng → Motors → Report → Machine) | `08_sim_ball6_replay.png`, `09_engineering_ball6_sync.png`, `11_report_modal_ball6.png` | PASS | ALL views & Engineering's 3D scoreboard display `128.26 km/h`, `-2.58°`, `18.72 m`, `HIT · off+middle`; banner clears scoreboard |
| Motor Health & 7-Gate Acceptance | `10_engineering_motor_health.png` | PASS | Utilization bars, thermal margins, `b/min`, `Back-EMF Mgn`, `R_wind ASSUMED` badges, Gate 6 `PENDING` |
| Machine Studio CAD Views | `12_machine_studio_iso.png`..`16_machine_section.png` | PASS | `v22_servo` badge, `20 struct / 48 full closed` unclipped, tight shoulder & thumb/TPU macro, full base in Section view |
| Research Provenance (24 entries) | `17_research_provenance.png` | PASS | Canonical 8 categories, `local_adaptive` listed, zero duplicate `± ±`, exact `V22_mass_properties.json` (`0.457705 kg`) |
| Side-by-Side Compare (`D vs F` & `F vs V22 Causal`) | `18_compare_D_vs_F.png`, `21_compare_F_vs_V22_causal.png` | PASS | Single-row toolbar (`0` clipped buttons), `L Ctrl`/`R Ctrl` overrides working live |
| Responsive Sweep (`1280×720` – `2560×1440` + `768×1024`) | `19_desktop_1280x720.png`, `20_tablet_768x1024.png` | PASS | Zero desktop clipping; portrait tablet HUD clears 2-row header cleanly (minor note: camera `<select>` slightly truncates `Vie` inside 185 px) |

## Honest External Boundaries
- Spectator meshes remain stylized instanced crowds (Blender is not installed locally).
- No photorealistic baked HDRI reflections or external crowd/stadium glTF pack were imported.
- Minor polish item noted at `768×1024` portrait tablet only (Broadcast HUD top border tuck).
