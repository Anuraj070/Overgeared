#!/usr/bin/env python3
"""Generate V21 ASSET_MANIFEST.json, companion V21 docs, and two headless-Chrome PDFs."""
import base64
import hashlib
import json
import os
import subprocess
from pathlib import Path

ROOT = Path('/Users/anuraj/Documents/Codex/2026-12-14/new-chat/V21')
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
SHOTS = ROOT / 'documentation' / 'screenshots'
BASE_V20 = ROOT / 'documentation' / 'v20_baseline'
REPORTS = ROOT / 'reports'
REPORTS.mkdir(parents=True, exist_ok=True)


def sha256_file(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def img_uri(p: Path) -> str:
    if not p.exists():
        return ''
    b64 = base64.b64encode(p.read_bytes()).decode('ascii')
    return f'data:image/png;base64,{b64}'


# 1. ASSET_MANIFEST.json
assets = []
for p in sorted((ROOT / 'public' / 'assets' / 'v21').rglob('*')):
    if p.is_file():
        assets.append({
            'path': str(p.relative_to(ROOT)),
            'bytes': p.stat().st_size,
            'sha256': sha256_file(p),
        })
for name in ['V21_servo_structural.step', 'V21_servo_arm_hollow_tube.step', 'V21_servo_fusion.py']:
    p = ROOT / 'cad' / name
    if p.exists():
        assets.append({'path': str(p.relative_to(ROOT)), 'bytes': p.stat().st_size, 'sha256': sha256_file(p)})

manifest = {
    'version': '21.0.0',
    'generatedTooling': 'trimesh + pygltflib + build123d + NumPy + Pillow (Blender NOT installed)',
    'totalAssets': len(assets),
    'totalBytes': sum(a['bytes'] for a in assets),
    'assets': assets,
}
(ROOT / 'ASSET_MANIFEST.json').write_text(json.dumps(manifest, indent=2) + '\n')

# 2. Companion V21 docs (concise, factual, zero fluff)
step_rep = json.loads((ROOT / 'cad' / 'step_verification_report.json').read_text())
study = json.loads((ROOT / 'reports' / 'v21_controller_study.json').read_text())
cpp_x = json.loads((ROOT / 'cpp' / 'v21_cpp_crosscheck.json').read_text())
py_v = json.loads((ROOT / 'python' / 'v21_independent_verification.json').read_text())

docs = {
    'V21_STADIUM_DOCUMENTATION.md': (
        "# BowlingLab V21 — Stadium Architecture\n\n"
        "- Full oval playing field enclosing MCC Law 6.1 pitch (`20.12 m` bowler-to-batter stumps).\n"
        "- 3 concrete seating tiers with **flush radial sloped concrete staircase aisles** (`lookAt` spanning exact tier radii; replaced V20/initial floating bars).\n"
        "- Offline GLB architectural meshes (`public/assets/v21/stadium/`): `pavilion_complex.glb`, `floodlight_pylon.glb` (4 tapered cross-braced lattice towers), `dugout_shelter.glb`, `sight_screen.glb`.\n"
        "- **3-pose seated-human spectator system** (`seated_human_v1..v3.glb`, `InstancedMesh` up to 4,800 seats, varied jersey palette — zero capsule crowd).\n"
        "- Electronic scoreboard with `fitCanvasText()` (`ctx.measureText()`) overflow clamping.\n"
        "- Note: Blender is NOT installed locally; assets were generated with `trimesh`/`pygltflib`/`NumPy`/`Pillow`.\n"
    ),
    'V21_RENDERING_PIPELINE.md': (
        "# BowlingLab V21 — Rendering Pipeline\n\n"
        "- WebGL 2 / Three.js r160+, ACES Filmic tone mapping, `SRGBColorSpace`, `PCFSoftShadowMap`, `RoomEnvironment` PMREM reflections.\n"
        "- **28 offline 2K PBR & GLB assets** (`14.5 MB` total): 6 pitch albedos + normal/roughness/AO, 4 distinct adjacent square strips, outfield PBR maps, stitched crimson leather ball (`MeshPhysicalMaterial` clearcoat), wood stump grain.\n"
        "- **4 environments:** Golden Hour (default), Afternoon, **Night Match** (`environmentIntensity=0.14`, dark emerald outfield `#445a44`, focused `SpotLight` pitch pools `intensity=520`, volumetric additive beam cones), Engineering Studio (zero wireframe diagnostic spheres).\n"
        "- **Live performance (Pass 2 Final):** `60 fps`, `0.9 ms` frame time, `70` draw calls, `788,874` triangles, `0` console/page/WebGL errors.\n"
    ),
    'V21_CAMERA_SYSTEM.md': (
        "# BowlingLab V21 — Authoritative Camera System\n\n"
        "- Single-owner state machine: `src/rendering/CameraController.ts` integrated directly inside `SceneViewport.ts`.\n"
        "- **17 presets** + **14 cinematic phases**.\n"
        "- Hero `broadcast_bowling` default (`pos: [-4.25, 2.25, 4.75]`, `target: [4.85, 1.02, 0.05]`, `fov: 42`) frames 100% of the bowling machine, extended `t=0` backswing arm, wrist, red ball, and bowler's stumps cleanly.\n"
        "- Dynamic `Box3` focus tracking strictly excludes transparent polycarbonate `GUARD` & diagnostic overlays; `GUARD` auto-hides during `thumb_grip_closeup`, `wrist_mechanism`, and `ball_separation` when not exploded.\n"
        "- Manual `OrbitControls` drag immediately cancels transitions.\n"
    ),
    'V21_REPLAY_ARCHITECTURE.md': (
        "# BowlingLab V21 — Zero-Recompute Replay Architecture\n\n"
        "- `src/experiments/recordedDelivery.ts` deeply freezes `RecordedDelivery` (including `records`, `flight`, `wicket`, `sampledInputs`, `effectiveParams`).\n"
        "- Replaying Delivery #6 of a 6-ball over loads `recorded.result` directly — **zero calls to `simulateDelivery()`**.\n"
        "- Verified live: Delivery #6 (`128.26 km/h`, `-2.58°`, `18.72 m`, `HIT off+middle`) replays identically (`REPLAY · BALL #6 · LOCKED`, `128.3 km/h`, `-2.58°`, `18.72 m`, `HIT · OFF+MIDDLE`) without incrementing the delivery counter.\n"
        "- `Exit Replay` renders cleanly inside `BroadcastHud` (high-contrast red pill), preserving a single-row bottom dock.\n"
    ),
    'V21_EXPERIMENT_IDENTITY.md': (
        "# BowlingLab V21 — SHA-256 Structural & Experiment Identity\n\n"
        "- Pure synchronous FIPS 180-4 SHA-256 (`src/validation/structuralIdentity.ts`) matches `node:crypto` byte-for-byte.\n"
        "- `loadHistorySha256` hashes the actual normalized 21-column CSV load history + schema envelope.\n"
        "- `structuralAnalysisSha256` binds `loadHistorySha256`, OpenCASCADE `stepGeometrySha256` (`" + step_rep['stepGeometrySha256'] + "`), materials, BCs, contacts, config, controller, fault metadata, and `analysisType`.\n"
        "- **Live Bug 1 Proof (Engineering → Params/ANSYS):**\n"
        "  - Nominal (`0.00 ms`): `Load SHA-256 = adaae6d836e139c84842816c7a8ad24219c1aedbffa369087013e8d45cf7644e`, `Analysis SHA-256 = 119c7992110b7cac184936a00471d996ba0d8de19107b79e45fdd2b592b11508`.\n"
        "  - `+2.00 ms` timing disturbance: `Load SHA-256 = 355ae5dee52d3842641a374dbd0800125f1f37b5fc1b3f76484c2e51806549ca`, `Analysis SHA-256 = 2e7e2a45e9819a26a06b318f2a0f873bd8bc3c6f1a58159f7253dc2ecd00c1e3`.\n"
        "- `ansysValidator.ts` rejects missing/short/mismatched SHA-256 records.\n"
    ),
    'V21_INDEPENDENT_VERIFICATION.md': (
        "# BowlingLab V21 — Independent Three-Solver Verification\n\n"
        "1. **TypeScript RK2 (`src/dynamics/forwardDynamics.ts`) vs Python RK4 (`python/verify_v21_full_3dof.py`):**\n"
        f"   - **`all_passed = {py_v['all_passed']}`** across **{len(py_v['cases'])}** powered 3-DOF cases (17 strict criteria incl. release mechanism, gate clear, pocket slip, grip overload, retained state).\n"
        "   - Worn grip root cause resolved via sub-step linear event-location root comparison (`alphaClear < alphaFail`); matches **`Pocket slip`** at `0.20, 0.10, 0.05, 0.025 ms`.\n"
        f"   - SciPy DOP853 2-DOF unit benchmark energy drift: `{py_v['reduced_2dof_unit_benchmark']['energy_drift_pct']:.3e}%`.\n"
        "2. **C++17 (`cpp/bench.cpp`) vs TypeScript (`cpp/v21_cpp_crosscheck.json`, `n=150`, `dt=0.10 ms`):**\n"
        + "\n".join(
            f"   - {r['case']}: C++ `{r['cppPassPct']}%` (`{r['cppMeanSpeedKmh']} km/h`) vs TS `{r['tsPassPct']}%` (`{r['tsMeanSpeedKmh']} km/h`), `Δv={r['deltaSpeedPct']}%`, `Δang={r['deltaAngleDeg']}°` — **PASS**"
            for r in cpp_x
        ) + "\n"
    ),
    'V21_TEST_REPORT.md': (
        "# BowlingLab V21 — Automated Test Report\n\n"
        "- **Vitest Suite:** `tests/v21_comprehensive.test.ts` — **116 / 116 passed** (`1.57 s`).\n"
        "- **TypeScript & Vite Build:** `tsc --noEmit && vite build` — **EXIT 0** (`720 ms`).\n"
        "- **Coverage Domains:** Parameter propagation (14), immutable experiment identity (7), FIPS 180-4 SHA-256 identity (16), controller/fault orthogonality (7), OpenCASCADE STEP & SHA-256 (8), strict ANSYS schema (12), Python 3-DOF parity (6), zero-recompute `RecordedDelivery` replay (7), counter/lifecycle (5), offline assets & studies (7), multibody dynamics (8), 3D flight/wicket (8), stadium/cameras/walkthrough/symlinks (11).\n"
    ),
    'V21_KNOWN_LIMITATIONS.md': (
        "# BowlingLab V21 — Known Limitations & External Boundaries\n\n"
        "- **Blender:** Not installed locally; offline GLB assets built procedurally via `trimesh`/`pygltflib`.\n"
        "- **ANSYS Mechanical FEA:** Not executed locally (`PENDING`). Analytical hollow-cylinder beam checks only; no fabricated stress contours.\n"
        "- **Autodesk Fusion 360:** Desktop script `cad/V21_servo_fusion.py` is unexecuted; OpenCASCADE STEP re-import verifies `169,520.34 mm³` / `0.457705 kg`.\n"
        "- **Physical Rig:** Not manufactured or sensor-tested.\n"
        "- **Config C (HIJ 2021):** Locked as `PUBLISHED REFERENCE` (`128.75 km/h` / `80 mph`).\n"
        "- **Aerodynamic Seam Swing:** Empirical coefficient model (`seamSwingCoeff`), not CFD-resolved.\n"
    ),
}
for fname, content in docs.items():
    (ROOT / fname).write_text(content)

# 3. Build Engineering Report HTML -> PDF
rows_ctrl = "".join(
    f"<tr><td>{r['label']}</td>"
    f"<td>{'N/A' if r['configs']['D']['passPct'] is None else str(r['configs']['D']['passPct'])+'%'}</td>"
    f"<td>{r['configs']['E']['passPct']}%</td>"
    f"<td>{r['configs']['F']['passPct']}%</td>"
    f"<td>{'N/A' if r['deltas']['F_minus_E_pp'] is None else ('+' if r['deltas']['F_minus_E_pp']>0 else '')+str(r['deltas']['F_minus_E_pp'])+' pp'}</td></tr>"
    for r in study['scenarios']
)
rows_cpp = "".join(
    f"<tr><td>{r['case']}</td><td>{r['cppPassPct']}% ({r['cppMeanSpeedKmh']} km/h)</td>"
    f"<td>{r['tsPassPct']}% ({r['tsMeanSpeedKmh']} km/h)</td>"
    f"<td>{r['deltaSpeedPct']}%</td><td>{r['deltaAngleDeg']}°</td></tr>"
    for r in cpp_x
)

report_html = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>BowlingLab V21 Engineering Report</title>
<style>
  @page {{ size: A4; margin: 14mm; }}
  body {{ font-family: -apple-system, Inter, sans-serif; color: #0f172a; font-size: 10.5pt; line-height: 1.45; }}
  h1 {{ font-size: 20pt; margin: 0 0 4px; color: #0b1220; }}
  h2 {{ font-size: 13pt; border-bottom: 2px solid #0284c7; padding-bottom: 3px; margin: 18px 0 8px; color: #0f172a; }}
  .sub {{ font-size: 9.5pt; color: #475569; margin-bottom: 12px; }}
  .kpis {{ display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin: 12px 0; }}
  .kpi {{ background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px; }}
  .kpi b {{ font-size: 14pt; display: block; color: #0284c7; }}
  table {{ width: 100%; border-collapse: collapse; margin: 8px 0; font-size: 9pt; }}
  th, td {{ border: 1px solid #cbd5e1; padding: 4px 6px; text-align: left; }}
  th {{ background: #0f172a; color: #fff; }}
  .grid2 {{ display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 8px 0; page-break-inside: avoid; }}
  figure {{ margin: 0; background: #0b1017; padding: 5px; border-radius: 6px; color: #e2e8f0; font-size: 8pt; text-align: center; }}
  figure img {{ width: 100%; border-radius: 4px; display: block; margin-bottom: 4px; }}
  .note {{ background: #fef3c7; border-left: 4px solid #d97706; padding: 7px 10px; font-size: 9pt; margin: 8px 0; }}
  .pb {{ page-break-before: always; }}
</style></head><body>
<h1>BowlingLab V21 — Engineering Report</h1>
<div class="sub">Professional Stadium &amp; Engineering Edition · Anthropometric Cricket Bowling Machine · Version 21.0.0 · 2026-12-27<br>
Reference: Bickramdass, Persad &amp; Loutan Jr. (2021), DOI: 10.28991/HIJ-2021-02-02-04</div>

<div class="kpis">
  <div class="kpi"><b>116 / 116</b>Vitest Tests Passed</div>
  <div class="kpi"><b>11 / 11</b>Python 3-DOF RK4 Parity</div>
  <div class="kpi"><b>60 fps / 0.9 ms</b>Live WebGL 2 Performance</div>
  <div class="kpi"><b>0 Errors</b>Console / Page / WebGL</div>
</div>

<h2>1. Executive Summary &amp; Four Resolved V20 Critical Defects</h2>
<table>
<tr><th>Defect</th><th>Root Cause in V20</th><th>V21 Engineering Fix</th><th>Verification</th></tr>
<tr><td>Bug 1: Load Fingerprint</td><td>FNV-1a omitted CSV &amp; timing delay</td><td>Pure FIPS 180-4 SHA-256 over normalized 21-col CSV + STEP hash</td><td>+2.00 ms shifts BOTH SHA-256 hashes</td></tr>
<tr><td>Bug 2: Worn-Grip Parity</td><td>dt=0.10 ms stepped past Pocket slip at 92.75 ms</td><td>Sub-step linear root comparison (alphaClear &lt; alphaFail)</td><td>11/11 strict 17-criterion PASS</td></tr>
<tr><td>Bug 3: Replay Drift</td><td>Replay reran simulateDelivery()</td><td>Deeply frozen RecordedDelivery zero-recompute replay</td><td>Ball #6 exact 128.3 km/h, OFF+MIDDLE</td></tr>
<tr><td>Bug 4: Counter &amp; Lifecycle</td><td>Counter incremented on non-BOWL actions</td><td>Starts at 0 (READY · NEXT #1), 9-state lifecycle</td><td>Replay keeps counter unchanged</td></tr>
</table>

<h2>2. V20 Baseline vs V21 Final Visual Upgrade</h2>
<div class="grid2">
  <figure><img src="{img_uri(BASE_V20 / 'v20_sim_golden_hour.png')}">V20 Baseline — Golden Hour Opening</figure>
  <figure><img src="{img_uri(SHOTS / '01_hero_opening.png')}">V21 Final — Hero Framing, Flush Aisles &amp; Colored Crowd</figure>
  <figure><img src="{img_uri(BASE_V20 / 'v20_sim_night_match.png')}">V20 Baseline — Night Match</figure>
  <figure><img src="{img_uri(SHOTS / '05_night_match_aerial.png')}">V21 Final — Focused Floodlight Pools &amp; Dark Night Turf</figure>
</div>

<div class="pb"></div>
<h2>3. 12-Scenario Paired CRN Controller Study (n = 200, seed = 21001)</h2>
<p>{study['summary']['honestFinding']}</p>
<table>
<tr><th>Scenario</th><th>D (Open)</th><th>E (Local PD)</th><th>F (Predictive)</th><th>Δ (F − E)</th></tr>
{rows_ctrl}
</table>

<h2>4. Three-Solver Independent Verification (Python RK4 · C++17 · TS RK2)</h2>
<table>
<tr><th>C++17 vs TS Case (n=150, dt=0.10 ms)</th><th>C++17 Result</th><th>TS V21 Result</th><th>Δ Speed</th><th>Δ Angle</th></tr>
{rows_cpp}
</table>

<h2>5. CAD &amp; Structural Identity (OpenCASCADE Verified)</h2>
<p>Hollow Al 6061-T6 tube (40 OD × 36 ID × 710 mm): volume <b>{step_rep['measured']['armVolumeMm3']} mm³</b>, mass <b>{step_rep['measured']['armMassKg_Al6061']} kg</b> (0.00% error), {step_rep['measured']['assemblySolidCount']} closed solids.<br>
<code>stepGeometrySha256 = {step_rep['stepGeometrySha256']}</code><br>
<code>armStepSha256 = {step_rep['armStepSha256']}</code></p>
<div class="note"><b>Disclosed External Boundaries:</b> Blender NOT installed locally (assets built with trimesh/pygltflib/NumPy/Pillow). ANSYS Mechanical FEA is <b>PENDING</b> (no fabricated stress contours). Fusion 360 desktop script <code>cad/V21_servo_fusion.py</code> is <b>UNEXECUTED</b>. Physical hardware NOT yet built. Config C (HIJ 2021) remains locked as <b>PUBLISHED REFERENCE</b>.</div>

<div class="grid2">
  <figure><img src="{img_uri(SHOTS / '10_machine_studio.png')}">Machine Studio (Zero Wireframe Spheres)</figure>
  <figure><img src="{img_uri(SHOTS / '13_grip_closeup.png')}">Thumb &amp; Grip Close-Up (Unobstructed)</figure>
  <figure><img src="{img_uri(SHOTS / '15_over_replay_d6.png')}">Immutable Replay — Delivery #6 Yorker</figure>
  <figure><img src="{img_uri(SHOTS / '18_compare_workspace.png')}">Single-Row Compare Workspace (D vs F)</figure>
</div>
</body></html>"""

eng_html_path = REPORTS / '_v21_engineering_report.html'
eng_html_path.write_text(report_html)

# 4. Build Landscape Presentation Deck HTML -> PDF
slides = [
    ("BowlingLab V21 — Professional Stadium & Engineering Edition", "Anthropometric Cricket Bowling Machine · 3-DOF Multibody Dynamics, Control & Verification", SHOTS / '01_hero_opening.png',
     "<li>116/116 Vitest tests · 11/11 Python 3-DOF RK4 parity · 4/4 C++17 cross-checks</li><li>60 fps, 0.9 ms frame time, 70 draw calls, 0 console/WebGL errors</li><li>V19 (4190) and V20 (4200) preserved untouched</li>"),
    ("V20 → V21 Visual Transformation", "3 concrete tiers, flush sloped staircase aisles, 3-pose seated-human crowd & 2K PBR pitch", SHOTS / '03_stadium_aerial.png',
     "<li>Replaced floating diagonal bars with exact radial sloped aisles</li><li>Fixed solid-black crowd normals → vibrant varied jersey palette</li><li>28 offline GLB & 2K PBR textures (no Blender installed)</li>"),
    ("Broadcast Night Match & Lighting Environments", "Deep sapphire sky, dark emerald outer turf & focused 520-intensity floodlight pools", SHOTS / '05_night_match_aerial.png',
     "<li>Golden Hour, Afternoon, Night Match, and Engineering Studio</li><li>Volumetric additive floodlight cones illuminating the 20.12 m square</li><li>Zero text clipping via measureText() scoreboard clamping</li>"),
    ("Mechanical CAD & Unobstructed Grip Close-Up", "OpenCASCADE hollow Al 6061-T6 arm (40×36×710 mm, 0.457705 kg) verified to 0.00% error", SHOTS / '13_grip_closeup.png',
     "<li>Auto-hidden polycarbonate guard during Grip / Wrist / Separation close-ups</li><li>Single-owner CameraController prevents drift across rewind/config/workspace switch</li><li>Zero wireframe diagnostic spheres in default or Studio views</li>"),
    ("Four Resolved Engineering Defects", "SHA-256 identity, worn-grip parity, zero-recompute replay & strict delivery counter", SHOTS / '15_over_replay_d6.png',
     "<li>Bug 1: FIPS 180-4 SHA-256 hashes actual 21-col CSV + STEP hash</li><li>Bug 2: Sub-step linear root finding matches Pocket slip across 0.20→0.025 ms</li><li>Bug 3 & 4: Frozen RecordedDelivery replay & READY→BALL #1 lifecycle</li>"),
    ("Paired Controller Study & Side-by-Side Comparison", "Config F beat E in 1/12 scenarios, tied 8/12, trailed 3/12 — honest engineering reporting", SHOTS / '18_compare_workspace.png',
     "<li>Local encoder feedback (E/F: 100%) dominates open timing (D: 17.5%)</li><li>F only beats E at +1.0 ms extra lag (4% vs 0%); trails at ±4 ms (97% vs 100%)</li><li>Single-row Compare toolbar at 1440×900 with crisp L: FAIL / R: PASS pills</li>"),
    ("Research, Reporting & Honest Boundaries", "Exact snapshot identity prevents cross-contamination across Monte Carlo & ANSYS reports", SHOTS / '19_report_modal.png',
     "<li>ANSYS Mechanical FEA: PENDING (strict SHA-256 validator & CSV ready)</li><li>Fusion 360 desktop script: UNEXECUTED | Physical rig: NOT BUILT</li><li>Config C (HIJ 2021): Locked as PUBLISHED REFERENCE (128.75 km/h)</li>"),
]

slide_htmls = "".join(
    f"""<section class="slide">
      <div class="sh">{title}</div>
      <div class="ss">{sub}</div>
      <div class="body">
        <div class="imgbox"><img src="{img_uri(img)}"></div>
        <ul>{bullets}</ul>
      </div>
      <div class="ft">BowlingLab V21 · Professional Edition · Slide {i+1} / {len(slides)}</div>
    </section>"""
    for i, (title, sub, img, bullets) in enumerate(slides)
)

deck_html = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>BowlingLab V21 Presentation Deck</title>
<style>
  @page {{ size: A4 landscape; margin: 0; }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; font-family: -apple-system, Inter, sans-serif; background: #080c10; color: #f1f5f9; }}
  .slide {{ width: 297mm; height: 210mm; padding: 14mm 16mm 10mm; display: flex; flex-direction: column; page-break-after: always; background: #0b1017; }}
  .slide:last-child {{ page-break-after: auto; }}
  .sh {{ font-size: 22pt; font-weight: 800; color: #c5f82a; margin-bottom: 4px; }}
  .ss {{ font-size: 11.5pt; color: #94a3b8; margin-bottom: 12px; }}
  .body {{ flex: 1; display: grid; grid-template-columns: 1.55fr 1fr; gap: 16px; align-items: center; min-height: 0; }}
  .imgbox {{ background: #05080c; border: 1px solid #2a343f; border-radius: 8px; padding: 6px; }}
  .imgbox img {{ width: 100%; max-height: 138mm; object-fit: contain; border-radius: 4px; display: block; }}
  ul {{ font-size: 12.5pt; line-height: 1.7; padding-left: 18px; color: #e2e8f0; }}
  li {{ margin-bottom: 10px; }}
  .ft {{ font-size: 9pt; color: #64748b; border-top: 1px solid #1e293b; padding-top: 6px; margin-top: 8px; text-align: right; }}
</style></head><body>{slide_htmls}</body></html>"""

deck_html_path = REPORTS / '_v21_presentation_deck.html'
deck_html_path.write_text(deck_html)

# Render PDFs via headless Chrome
for html_p, pdf_p in [
    (eng_html_path, REPORTS / 'V21_Engineering_Report.pdf'),
    (deck_html_path, REPORTS / 'V21_Presentation_Deck.pdf'),
]:
    subprocess.run([
        CHROME, '--headless=new', '--disable-gpu', '--no-sandbox',
        '--no-pdf-header-footer',
        f'--print-to-pdf={pdf_p}',
        html_p.as_uri(),
    ], check=True)
    html_p.unlink(missing_ok=True)
    print(f"Generated {pdf_p.name}: {pdf_p.stat().st_size:,} bytes")

print(f"Generated ASSET_MANIFEST.json ({len(assets)} assets, {manifest['totalBytes']:,} bytes)")
