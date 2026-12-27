# BowlingLab V21 — Visual Review & Refinement Log

## V20 Baseline vs V21 Final Comparison

| Visual Area | V20 Baseline (`documentation/v20_baseline/`) | V21 Final (`documentation/screenshots/`) |
|---|---|---|
| Stadium Bowl | Simple flat tiers, capsule crowd | 3 concrete tiers, flush radial sloped staircase aisles, lattice floodlights, glass pavilion, 3-pose seated-human crowd in varied jerseys |
| Pitch & Outfield | Repetitive beige rectangle, identical strips | 2048×512 organic feathered clay albedos (6 conditions) + normal/roughness/AO + 4 distinct adjacent square strips |
| Night Match | Washed-out daytime-bright grass | Deep sapphire sky, darkened emerald outer turf (`#445a44`), focused `SpotLight` pitch pools (`intensity 520`), volumetric floodlight beam cones |
| Machine & Grip Close-Up | Wireframe diagnostic spheres, guard bisecting close-up | Zero wireframe spheres in Studio/default; PBR finishes; auto-hidden `GUARD` on Grip/Wrist/Separation close-ups |
| Opening Framing | Machine clipped heavily on left | Full machine, pedestal, electrical cabinet, guard, backswing arm, wrist, red ball & bowler stumps clear at `1440×900` |
| Scoreboard & HUD | Text overflow risk, Replay dock wrapping | `fitCanvasText()` `measureText()` clamping; single-row dock with unclipped `More ▾` popover; `Exit Replay` inside `BroadcastHud` |
| Compare Toolbar | Wrapped to 2 rows, low-contrast red badge | Single crisp horizontal row at `1440×900`, high-contrast `L: FAIL` / `R: PASS` pills |

## Initial QA Audit Defects Identified (Pre-Pass 1)
1. **Floating diagonal grey stadium beams** inside the bowl (`stadiumBuilder.ts` Euler tilt error).
2. **Solid pitch-black seated-human crowd** (`trimesh` normals/vertex color attribute blocking instance tint).
3. **Night Match ambient too bright** (`environmentIntensity` remained near 1.0).
4. **Hero left-edge clip & Grip guard slice** (`broadcast_bowling` too tight; `GUARD` plane visible in macro shots).
5. **Replay dock wrap, low-contrast `Exit Replay` / `L: FAIL`, wrapped Compare header & Research `Balanced Pitch` select.**

## Refinement Pass 1 — Applied & Verified (`60 fps / 0.6 ms / 61 draw calls / 0 errors`)
- Replaced tilted beams with flush radial sloped concrete aisles (`lookAt` spanning exact tier coords).
- Recomputed seated-human normals, stripped stray `color` attributes, enabled `DoubleSide` and vibrant jersey palette.
- Set `scene.environmentIntensity = 0.14` in `night_match` and boosted `SpotLight` pools.
- Auto-hid `GUARD` in close-ups when not exploded; moved `Exit Replay` into `BroadcastHud`; added `BowlingLab V21` to `ReportModal` title; boosted `.v20-btn-danger` & `.v20-badge-err` contrast; aligned Research `Balanced Pitch` select.
- *New minor issue caught in Pass 1 review:* `overflow-x: auto` clipped the upward `More ▾` menu; extended `t=0` backswing tip touched `x=0`; Night Match turf still too bright from wide `1200`-intensity spotlights; Compare header still wrapped to 2 rows.

## Refinement Pass 2 — Applied & Verified (`60 fps / 0.9 ms / 70 draw calls / 0 errors`)
- Switched dock overflow to `visible` → `More ▾` menu verified 100% unclipped (`02_more_menu.png`).
- Pulled `broadcast_bowling` to `[-4.25, 2.25, 4.75]`, target `[4.85, 1.02, 0.05]`, `fov: 42` → entire machine + backswing arm + red ball verified clear (`01_hero_opening.png`).
- Focused Night Match floodlights (`intensity: 520`, `angle: π/5.4`, `decay: 1.65`) and tinted `outfieldMat.color` `#445a44` → rich dark night outfield with glowing pitch pools (`05_night_match_aerial.png`, `06_night_match_broadcast.png`).
- Tightened `CompareWorkspace.tsx` header to one single un-wrapped row at `1440×900` (`18_compare_workspace.png`).
- **Remaining Minor Observation:** After navigating menus/returning in `02_more_menu.png`, the camera sat slightly closer than initial `01_hero_opening.png`; the default load itself is completely clear.
