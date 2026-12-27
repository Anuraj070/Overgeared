# BowlingLab V20 — Stadium Edition Design System

## 1. Visual Direction
Original synthesis of **international cricket broadcasting graphics**, **Formula 1 telemetry clarity**, and **Autodesk Fusion 360 mechanical precision**. Restrained, purposeful, high-contrast — zero developer jargon, zero neon clutter, zero decorative filler cards.

## 2. Colour Tokens (`src/styles/stadium.css`)
| Token | Dark (Default) | Light | Usage |
|---|---|---|---|
| `--bg-midnight` | `#080C10` | `#EBF0F5` | Root canvas & backdrop |
| `--bg-charcoal` | `#10161C` | `#F6F8FB` | Navigation & bottom dock |
| `--bg-graphite` | `#171E25` | `#FFFFFF` | Primary panels & drawers |
| `--bg-elevated` | `#202933` | `#EDF2F7` | Active controls & inputs |
| `--border` | `#2A343F` | `#CBD5E1` | Hairline structural borders |
| `--accent-lime` | `#C5F82A` | `#4D7C0F` | Primary `BOWL` action & active highlights (used sparingly) |
| `--accent-ice` | `#54C8FF` | `#0284C7` | Telemetry lines, camera pins, trajectories |
| `--text-primary` | `#F5F7FA` | `#0F172A` | Headlines & primary values |
| `--text-secondary` | `#A9B5C1` | `#475569` | Labels & units |
| `--status-ok` | `#42D392` | `#059669` | Pass / Verified / Within Limits |
| `--status-warn` | `#FFB547` | `#D97706` | Marginal / Pending / Reference |
| `--status-err` | `#FF5263` | `#DC2626` | Fail / Infeasible / Rejected |

## 3. Typography & Spacing Scale
- **UI Sans:** `Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif` (14–16 px normal controls, 12–13 px compact badges/tables; **no sub-11 px text**).
- **Engineering Mono:** `"JetBrains Mono", "SFMono-Regular", Menlo, monospace` (`font-variant-numeric: tabular-nums`) for all physical values and units.
- **Broadcast KPIs:** `24–36 px` bold condensed-feel tabular figures.
- **Spacing Grid:** Strict `4px / 8px` rhythm (`4, 8, 12, 16, 20, 24 px`).

## 4. Brand Mark
Minimal inline geometric SVG logo combining a curved **cricket-ball seam** and an **articulated rotating arm pivot** rendered in `--accent-lime` and `--accent-ice`.
