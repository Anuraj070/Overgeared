# BowlingLab V20 — Stadium Architecture Documentation

## 1. Coordinate Alignment & Official Pitch Dimensions
BowlingLab V20 places the mechanical bowling arm inside a full 360° three-dimensional international cricket stadium (`src/rendering/stadiumBuilder.ts`), using metres consistently (`Y`-up in Three.js, mapped cleanly from CAD `Z`-up).

| Landmark | World X (m) | Basis |
|---|---:|---|
| Bowler's Stumps (`BOWLER_STUMP_X`) | `−0.974` | Aligned behind the legal bowling crease |
| Machine Release Plane | `0.000` | Anthropometric arm origin (`X=0, Z=0`) |
| Batter's Stumps (`STUMP_PLANE_X`) | `+19.146` | Exact `20.12 m` wicket-to-wicket (MCC Law 6.1) |
| Stadium Oval Center (`STADIUM_CENTER_X`) | `+9.086` | Midpoint between bowler and batter stumps |
| Playing Field Semi-Axes (`FIELD_RX × FIELD_RZ`) | `68 m × 62 m` | International-scale oval outfield |

## 2. Structural & Broadcast Elements
- **Multi-tier concrete bowl**: 360° elliptical lower and upper seating decks with color-coded bays, aisles, and vomitory tunnels.
- **Cantilevered roof canopy**: 32 structural radial steel trusses supporting an overhead curved roof ring.
- **Glass-fronted Pavilion / VIP / Media boxes**: Multi-level sightline structure behind the bowler's end with dark tinted architectural glass and mullion framing.
- **Sight screens & LED perimeter boards**: Behind both wickets plus continuous curved original-brand LED ribbon boards (`BOWLINGLAB`, `DYNAMICS V20`, `STADIUM EDITION`) with zero trademarked sponsor copying.
- **Boundary rope & cushions**: Elliptical segmented boundary ring surrounding the outfield.
- **Four floodlight pylons**: Tapered lattice steel towers with multi-bank LED light heads actively illuminating the turf in `night_match` mode.
- **Dynamic electronic scoreboard**: Live HTML5 `<canvas>` texture updating config, target/actual speed, elevation, spin RPM, bounce distance, delivery preset, and wicket outcome strictly on simulation events.
- **InstancedMesh spectator crowd**: Supports `empty`, `practice`, `partial`, and `full` density presets with deterministic seating variation and zero per-spectator draw-call explosion.
- **Atmospheric sky dome & distant skyline**: Procedural gradient sky synced to all 4 lighting environments (`golden_hour`, `afternoon`, `night_match`, `engineering_studio`) plus silhouetted surrounding horizon buildings.

## 3. Interactive Pitch Conditions (Explicit Assumptions)
All 6 pitch surfaces in `src/physics/effectiveParams.ts` map both physical restitution/friction (`cor`, `mu`) and procedural PBR clay texture appearance (`src/rendering/pitchTextures.ts`):

| Condition | Restitution `e` | Friction `μ` | Notes |
|---|---:|---:|---|
| Balanced | `0.55` | `0.32` | Matches V17–V19 baseline |
| Green Seamer | `0.58` | `0.38` | Fresh live grass tint |
| Dry Pitch | `0.52` | `0.36` | Sun-baked clay hairline cracks |
| Hard & Bouncy | `0.64` | `0.27` | Fast compacted strip |
| Dusty Turner | `0.47` | `0.46` | Abrasive turner, high bounce dust |
| Damp / Slow | `0.43` | `0.34` | Moisture-heavy sluggish surface |

*Provenance:* All six `cor`/`mu` presets are classified as `SIMULATION_ASSUMPTION` (not field-measured).
