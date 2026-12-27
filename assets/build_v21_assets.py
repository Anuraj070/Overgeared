#!/usr/bin/env python3
"""
BowlingLab V21 — Offline 3D Asset & High-Resolution PBR Texture Pipeline
Uses Python + NumPy + Pillow + trimesh (Blender is NOT installed locally; never claim Blender ran).
Outputs genuine optimized glTF 2.0 (.glb) architectural & seated-human meshes and multi-scale PBR
textures into public/assets/v21/.
"""
from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import trimesh
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "assets" / "v21"
TEX_DIR = OUT / "textures"
STAD_DIR = OUT / "stadium"
SPEC_DIR = OUT / "spectators"

for d in (TEX_DIR, STAD_DIR, SPEC_DIR):
    d.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------------------
# Fast Tileable Multi-Octave Value Noise (NumPy) + Normal Map Generator
# ---------------------------------------------------------------------------
def value_noise_2d(h: int, w: int, gh: int, gw: int, rng: np.random.Generator) -> np.ndarray:
    grid = rng.random((gh, gw), dtype=np.float32)
    y = np.linspace(0, gh, h, endpoint=False, dtype=np.float32)
    x = np.linspace(0, gw, w, endpoint=False, dtype=np.float32)
    yi = np.floor(y).astype(np.int32)
    xi = np.floor(x).astype(np.int32)
    yf = y - yi
    xf = x - xi
    # Smoothstep
    yf = yf * yf * (3.0 - 2.0 * yf)
    xf = xf * xf * (3.0 - 2.0 * xf)
    yi1 = (yi + 1) % gh
    xi1 = (xi + 1) % gw
    g00 = grid[yi[:, None], xi[None, :]]
    g10 = grid[yi[:, None], xi1[None, :]]
    g01 = grid[yi1[:, None], xi[None, :]]
    g11 = grid[yi1[:, None], xi1[None, :]]
    top = g00 + (g10 - g00) * xf[None, :]
    bot = g01 + (g11 - g01) * xf[None, :]
    return top + (bot - top) * yf[:, None]


def fbm_2d(h: int, w: int, octaves: list[tuple[int, int, float]], seed: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((h, w), dtype=np.float32)
    norm = 0.0
    for gh, gw, amp in octaves:
        acc += amp * value_noise_2d(h, w, gh, gw, rng)
        norm += amp
    return acc / max(norm, 1e-6)


def height_to_normal(height: np.ndarray, strength: float = 2.5) -> np.ndarray:
    # Finite-difference normal map with wrapping
    dx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nx = -dx
    ny = dy
    nz = np.ones_like(height)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([(nx * inv * 0.5 + 0.5), (ny * inv * 0.5 + 0.5), (nz * inv * 0.5 + 0.5)], axis=-1)
    return np.clip(rgb * 255.0, 0, 255).astype(np.uint8)


def save_rgb(arr: np.ndarray, name: str):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGB").save(TEX_DIR / name)


def save_rgba(arr: np.ndarray, name: str):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGBA").save(TEX_DIR / name)


def save_gray(arr: np.ndarray, name: str):
    Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="L").save(TEX_DIR / name)


# ---------------------------------------------------------------------------
# 1. High-Resolution PBR Cricket Pitch Textures (6 Conditions + Organic Mask)
# ---------------------------------------------------------------------------
def build_pitch_textures():
    W, H = 2048, 512
    u = np.linspace(0, 1, W, dtype=np.float32)[None, :]  # along pitch (x: bowler -> batter)
    v = np.linspace(0, 1, H, dtype=np.float32)[:, None]  # across pitch (z)

    # Multi-scale soil grain & dry patches
    macro = fbm_2d(H, W, [(4, 16, 0.5), (8, 32, 0.3), (16, 64, 0.2)], seed=101)
    micro = fbm_2d(H, W, [(32, 128, 0.55), (64, 256, 0.3), (128, 512, 0.15)], seed=202)
    fine = fbm_2d(H, W, [(128, 512, 0.6), (256, 1024, 0.4)], seed=303)

    # Crease footmark wear zones (bowler end x~0.11..0.22, batter end x~0.76..0.90)
    bowler_rough = np.exp(-((u - 0.14) / 0.048) ** 2) * (
        np.exp(-((v - 0.33) / 0.14) ** 2) + np.exp(-((v - 0.67) / 0.14) ** 2)
    )
    batter_wear = np.exp(-((u - 0.87) / 0.055) ** 2) * np.exp(-((v - 0.5) / 0.24) ** 2)
    good_len_wear = np.exp(-((u - 0.64) / 0.10) ** 2) * np.exp(-((v - 0.5) / 0.18) ** 2)
    scuff = np.clip((bowler_rough * 0.72 + batter_wear * 0.58 + good_len_wear * 0.34) * (0.55 + 0.75 * micro), 0, 1)

    # Feathered organic grass-to-clay edge transition (replaces hard beige rectangle!)
    edge_dist = np.minimum(v, 1.0 - v)
    end_dist = np.minimum(u, 1.0 - u)
    edge_alpha = np.clip((edge_dist + (macro - 0.5) * 0.065) / 0.085, 0, 1)
    end_alpha = np.clip((end_dist + (macro - 0.5) * 0.025) / 0.035, 0, 1)
    clay_mask = edge_alpha * end_alpha

    # Hairline drying cracks via thresholded ridged noise
    ridge_src = fbm_2d(H, W, [(10, 40, 0.5), (24, 96, 0.35), (48, 192, 0.15)], seed=404)
    cracks = np.clip((0.028 - np.abs(ridge_src - 0.5)) / 0.028, 0, 1)

    # Shared height, normal, roughness & AO maps
    height = 0.5 + (macro - 0.5) * 0.18 + (micro - 0.5) * 0.20 + (fine - 0.5) * 0.16 - scuff * 0.28 - cracks * 0.22
    normal = height_to_normal(height, strength=4.2)
    save_rgb(normal, "pitch_normal.png")

    ao = np.clip(1.0 - scuff * 0.35 - cracks * 0.42 - (1.0 - micro) * 0.10, 0.35, 1.0)
    save_gray(ao * 255.0, "pitch_ao.png")

    # 6 distinct pitch condition profiles (albedo + roughness)
    profiles = {
        "balanced": dict(base=(194, 169, 128), grass=(86, 126, 62), wear=(142, 118, 86), g_amt=0.16, c_amt=0.04, rough=0.84),
        "green":    dict(base=(162, 162, 112), grass=(74, 122, 54), wear=(132, 118, 84), g_amt=0.52, c_amt=0.02, rough=0.82),
        "dry":      dict(base=(206, 179, 134), grass=(104, 124, 68), wear=(152, 125, 88), g_amt=0.05, c_amt=0.22, rough=0.90),
        "hard":     dict(base=(198, 174, 138), grass=(92, 120, 66), wear=(158, 136, 102), g_amt=0.10, c_amt=0.07, rough=0.72),
        "dusty":    dict(base=(196, 162, 116), grass=(108, 116, 70), wear=(136, 104, 72), g_amt=0.03, c_amt=0.32, rough=0.95),
        "damp":     dict(base=(136, 120, 90),  grass=(64, 104, 48),  wear=(96, 82, 60),   g_amt=0.24, c_amt=0.02, rough=0.60),
    }

    for name, cfg in profiles.items():
        base = np.array(cfg["base"], dtype=np.float32)[None, None, :]
        grass = np.array(cfg["grass"], dtype=np.float32)[None, None, :]
        wear = np.array(cfg["wear"], dtype=np.float32)[None, None, :]

        # Subtle natural variation across soil
        var = (macro[:, :, None] - 0.5) * 34.0 + (micro[:, :, None] - 0.5) * 20.0 + (fine[:, :, None] - 0.5) * 14.0
        col = base + var
        # Grass wisps inside clay surface
        g_mask = np.clip((micro - (1.0 - cfg["g_amt"])) * 2.4, 0, cfg["g_amt"] * 1.15) * (1.0 - scuff * 0.85)
        col = col * (1.0 - g_mask[:, :, None]) + grass * g_mask[:, :, None]
        # Wear & footmark darkening
        col = col * (1.0 - scuff[:, :, None] * 0.65) + wear * (scuff[:, :, None] * 0.65)
        # Drying cracks
        crack_w = cracks * cfg["c_amt"]
        col = col * (1.0 - crack_w[:, :, None] * 0.62)

        # Crisp slightly worn chalk creases baked subtly into the texture
        # (Bowler stumps at u ~ 0.06, batter stumps at u ~ 0.94)
        for u_stump, sign in [(0.058, 1.0), (0.942, -1.0)]:
            pop = u_stump + sign * 0.054
            crease_pop = (np.abs(u - pop) < 0.0020) & (np.abs(v - 0.5) < 0.48)
            crease_bowl = (np.abs(u - u_stump) < 0.0018) & (np.abs(v - 0.5) < 0.36)
            ret = (np.abs(u - (u_stump - sign * 0.025)) < 0.055) & ((np.abs(v - 0.14) < 0.006) | (np.abs(v - 0.86) < 0.006))
            chalk = (crease_pop | crease_bowl | ret).astype(np.float32) * (0.65 + 0.3 * fine) * (1.0 - scuff * 0.42)
            col = col * (1.0 - chalk[:, :, None]) + np.array([236, 238, 240], dtype=np.float32) * chalk[:, :, None]

        # Blend edges softly into surrounding lush turf color for seamless square transition
        edge_grass = np.array([62, 108, 46], dtype=np.float32)[None, None, :] + (fine[:, :, None] - 0.5) * 18.0
        col = edge_grass * (1.0 - clay_mask[:, :, None]) + col * clay_mask[:, :, None]
        rgba = np.concatenate([np.clip(col, 0, 255), np.clip(clay_mask[:, :, None] * 255.0 + 35.0, 0, 255)], axis=-1)
        save_rgba(rgba, f"pitch_{name}_albedo.png")

        if name == "balanced":
            rough = np.clip(cfg["rough"] + (micro - 0.5) * 0.16 + scuff * 0.12 - (1.0 - clay_mask) * 0.05, 0.38, 0.99)
            save_gray(rough * 255.0, "pitch_roughness.png")

    # 4 visually DISTINCT adjacent practice/used pitch strips
    adj_specs = [
        ("square_strip_0.png", (166, 154, 114), 0.38, 511),  # Semi-grassy reserve strip
        ("square_strip_1.png", (146, 148, 98),  0.62, 522),  # Heavily grassed unused turf strip
        ("square_strip_2.png", (178, 158, 122), 0.22, 533),  # Slightly older rolled dry strip
        ("square_strip_3.png", (158, 142, 106), 0.46, 544),  # Damp practice strip with turf patches
    ]
    for fname, rgb, g_cov, sd in adj_specs:
        m = fbm_2d(256, 1024, [(6, 24, 0.5), (16, 64, 0.35), (40, 160, 0.15)], seed=sd)
        f = fbm_2d(256, 1024, [(32, 128, 0.6), (64, 256, 0.4)], seed=sd + 7)
        uu = np.linspace(0, 1, 1024, dtype=np.float32)[None, :]
        vv = np.linspace(0, 1, 256, dtype=np.float32)[:, None]
        ea = np.clip((np.minimum(vv, 1.0 - vv) + (m - 0.5) * 0.09) / 0.14, 0, 1) * np.clip((np.minimum(uu, 1.0 - uu) + (m - 0.5) * 0.04) / 0.06, 0, 1)
        c = np.array(rgb, dtype=np.float32)[None, None, :] + (m[:, :, None] - 0.5) * 28.0 + (f[:, :, None] - 0.5) * 16.0
        g_col = np.array([72, 114, 52], dtype=np.float32)[None, None, :] + (f[:, :, None] - 0.5) * 20.0
        gm = np.clip((f - (0.85 - g_cov)) * 2.2, 0, 0.72)
        c = c * (1.0 - gm[:, :, None]) + g_col * gm[:, :, None]
        save_rgba(np.concatenate([np.clip(c, 0, 255), np.clip(ea[:, :, None] * 255.0, 0, 255)], axis=-1), fname)


# ---------------------------------------------------------------------------
# 2. Natural Multi-Scale Outfield Grass PBR Textures (Subtle Mowing Stripes)
# ---------------------------------------------------------------------------
def build_outfield_textures():
    S = 1024
    macro = fbm_2d(S, S, [(4, 4, 0.5), (10, 10, 0.3), (24, 24, 0.2)], seed=601)
    blades = fbm_2d(S, S, [(64, 64, 0.45), (128, 128, 0.35), (256, 256, 0.2)], seed=602)
    rng = np.random.default_rng(603)
    speck = rng.normal(0, 0.04, (S, S)).astype(np.float32)

    u = np.linspace(0, 1, S, dtype=np.float32)[None, :]
    # Subtle natural mower stripes (gentle luminance modulation, zero garish checkerboard!)
    stripe = 0.5 + 0.5 * np.sin(u * 2.0 * math.pi * 6.0)
    stripe_soft = 0.94 + 0.11 * stripe

    base = np.array([62, 108, 44], dtype=np.float32)[None, None, :]
    dry_tint = np.array([94, 122, 54], dtype=np.float32)[None, None, :]
    col = base * (1.0 - (macro[:, :, None] * 0.42)) + dry_tint * (macro[:, :, None] * 0.42)
    col = col * stripe_soft[:, :, None]
    col += (blades[:, :, None] - 0.5) * 26.0 + speck[:, :, None] * 60.0

    save_rgb(col, "outfield_albedo.png")
    save_rgb(height_to_normal(blades * 0.8 + macro * 0.2, strength=2.6), "outfield_normal.png")
    rough = np.clip(0.84 + (1.0 - blades) * 0.14 - stripe * 0.04, 0.65, 0.98)
    save_gray(rough * 255.0, "outfield_roughness.png")


# ---------------------------------------------------------------------------
# 3. High-Detail Stitched Red Leather Cricket Ball & Grooved Ash Wood Stumps
# ---------------------------------------------------------------------------
def build_ball_and_stump_textures():
    W, H = 1024, 512
    grain = fbm_2d(H, W, [(24, 48, 0.4), (64, 128, 0.35), (128, 256, 0.25)], seed=701)
    wear = fbm_2d(H, W, [(6, 12, 0.6), (16, 32, 0.4)], seed=702)

    img = np.zeros((H, W, 3), dtype=np.float32)
    # Rich dark crimson cherry leather
    base_dark = np.array([128, 18, 20], dtype=np.float32)
    base_mid = np.array([162, 26, 26], dtype=np.float32)
    t_w = np.clip((wear - 0.35) * 1.6, 0, 1)
    img[:] = base_dark * (1.0 - t_w[:, :, None]) + base_mid * t_w[:, :, None]
    img += (grain[:, :, None] - 0.5) * 22.0

    height = grain * 0.25
    rough = np.clip(0.32 + (1.0 - grain) * 0.18 + wear * 0.12, 0.20, 0.72)

    # Raised primary leather seam band across equator (v = H/2)
    pil_col = Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), "RGB")
    pil_h = Image.fromarray(np.clip(height * 255, 0, 255).astype(np.uint8), "L")
    pil_r = Image.fromarray(np.clip(rough * 255, 0, 255).astype(np.uint8), "L")
    dc, dh, dr = ImageDraw.Draw(pil_col), ImageDraw.Draw(pil_h), ImageDraw.Draw(pil_r)

    cy = H // 2
    dc.rectangle([0, cy - 18, W, cy + 18], fill=(96, 14, 15))
    dh.rectangle([0, cy - 18, W, cy + 18], fill=215)
    dr.rectangle([0, cy - 18, W, cy + 18], fill=165)

    # Six rows of fine individual linen stitches flanking central seam!
    for dy, off in [(-14, 0), (-7, 8), (7, 4), (14, 10)]:
        for x in range(off, W, 16):
            dc.rounded_rectangle([x, cy + dy - 2, x + 9, cy + dy + 2], radius=1, fill=(236, 232, 222))
            dh.rounded_rectangle([x, cy + dy - 2, x + 9, cy + dy + 2], radius=1, fill=255)
            dr.rounded_rectangle([x, cy + dy - 2, x + 9, cy + dy + 2], radius=1, fill=210)
    # Center cord highlight
    dc.line([(0, cy), (W, cy)], fill=(224, 214, 198), width=3)
    dh.line([(0, cy), (W, cy)], fill=255, width=4)

    pil_col.save(TEX_DIR / "ball_leather_albedo.png")
    pil_r.save(TEX_DIR / "ball_leather_roughness.png")
    h_arr = np.asarray(pil_h.filter(ImageFilter.GaussianBlur(radius=0.8)), dtype=np.float32) / 255.0
    save_rgb(height_to_normal(h_arr, strength=5.0), "ball_leather_normal.png")

    # Grooved Natural English Ash Stump Texture
    SW, SH = 512, 512
    yy = np.linspace(0, 1, SH, dtype=np.float32)[:, None]
    wood_n = fbm_2d(SH, SW, [(4, 32, 0.5), (12, 96, 0.35), (24, 192, 0.15)], seed=801)
    rings = 0.5 + 0.5 * np.sin((wood_n * 9.0 + yy * 1.4) * math.pi * 2.0)
    st_col = np.array([218, 192, 138], dtype=np.float32)[None, None, :] * (0.86 + 0.14 * rings[:, :, None])
    st_col += (wood_n[:, :, None] - 0.5) * 18.0
    # Dark brand markings near mid-height & subtle ground dirt at bottom
    dirt = np.clip((yy - 0.86) / 0.14, 0, 1)
    st_col = st_col * (1.0 - dirt[:, :, None] * 0.45)
    band = ((yy > 0.42) & (yy < 0.455)) | ((yy > 0.475) & (yy < 0.49))
    st_col = np.where(band[:, :, None], np.array([24, 30, 38], dtype=np.float32), st_col)
    save_rgb(st_col, "stump_wood_albedo.png")
    save_rgb(height_to_normal(rings * 0.4 + wood_n * 0.6, strength=1.8), "stump_wood_normal.png")


# ---------------------------------------------------------------------------
# 4. Helper for Colored Trimesh Parts -> Clean glTF 2.0 Binary (.glb)
# ---------------------------------------------------------------------------
def make_box(size, pos, rgba, rot_xyz=(0.0, 0.0, 0.0)) -> trimesh.Trimesh:
    m = trimesh.creation.box(extents=size)
    if any(abs(a) > 1e-6 for a in rot_xyz):
        T = trimesh.transformations.euler_matrix(*rot_xyz)
        m.apply_transform(T)
    m.apply_translation(pos)
    m.visual.face_colors = np.tile(np.array(rgba, dtype=np.uint8), (len(m.faces), 1))
    return m


def make_cyl(radius, height, pos, rgba, sections=10, rot_xyz=(0.0, 0.0, 0.0)) -> trimesh.Trimesh:
    m = trimesh.creation.cylinder(radius=radius, height=height, sections=sections)
    if any(abs(a) > 1e-6 for a in rot_xyz):
        m.apply_transform(trimesh.transformations.euler_matrix(*rot_xyz))
    m.apply_translation(pos)
    m.visual.face_colors = np.tile(np.array(rgba, dtype=np.uint8), (len(m.faces), 1))
    return m


def make_strut(p0, p1, radius, rgba, sections=6) -> trimesh.Trimesh:
    p0 = np.asarray(p0, dtype=np.float64)
    p1 = np.asarray(p1, dtype=np.float64)
    vec = p1 - p0
    length = float(np.linalg.norm(vec))
    m = trimesh.creation.cylinder(radius=radius, height=length, sections=sections)
    z_axis = np.array([0.0, 0.0, 1.0])
    dir_v = vec / max(length, 1e-8)
    cross = np.cross(z_axis, dir_v)
    dot = float(np.clip(np.dot(z_axis, dir_v), -1.0, 1.0))
    if np.linalg.norm(cross) > 1e-6:
        angle = math.acos(dot)
        R = trimesh.transformations.rotation_matrix(angle, cross / np.linalg.norm(cross))
        m.apply_transform(R)
    elif dot < 0:
        m.apply_transform(trimesh.transformations.rotation_matrix(math.pi, [1, 0, 0]))
    m.apply_translation((p0 + p1) * 0.5)
    m.visual.face_colors = np.tile(np.array(rgba, dtype=np.uint8), (len(m.faces), 1))
    return m


def export_glb(parts: list[trimesh.Trimesh], out_path: Path):
    combined = trimesh.util.concatenate(parts)
    # Convert vertex colors cleanly for universal PBR glTF rendering
    mat = trimesh.visual.material.PBRMaterial(roughnessFactor=0.68, metallicFactor=0.18)
    combined.visual = trimesh.visual.ColorVisuals(mesh=combined, vertex_colors=combined.visual.to_color().vertex_colors)
    combined.visual.material = mat
    data = combined.export(file_type="glb")
    out_path.write_bytes(data)


def export_scene_glb(parts_by_mat: list[tuple[trimesh.Trimesh, tuple[float, float, float, float], float, float]], out_path: Path):
    scene = trimesh.Scene()
    for idx, (mesh, rgba_f, rough, metal) in enumerate(parts_by_mat):
        mat = trimesh.visual.material.PBRMaterial(
            baseColorFactor=[int(c * 255) for c in rgba_f],
            roughnessFactor=rough,
            metallicFactor=metal,
            alphaMode="BLEND" if rgba_f[3] < 0.99 else "OPAQUE",
        )
        mesh.visual = trimesh.visual.TextureVisuals(material=mat)
        scene.add_geometry(mesh, node_name=f"part_{idx}")
    out_path.write_bytes(scene.export(file_type="glb"))


# ---------------------------------------------------------------------------
# 5. Architectural Stadium GLB Assets (Pavilion, Lattice Floodlight, Dugout, Sight Screen)
# ---------------------------------------------------------------------------
def build_pavilion_glb():
    concrete = (0.34, 0.38, 0.43, 1.0)
    dark_steel = (0.14, 0.18, 0.22, 1.0)
    glass = (0.18, 0.38, 0.56, 0.62)
    warm_deck = (0.52, 0.49, 0.44, 1.0)
    accent = (0.77, 0.97, 0.16, 1.0)

    c_parts, s_parts, g_parts, d_parts, a_parts = [], [], [], [], []

    # Main 3-tier structural floor slabs (width 46 m, depth 12 m)
    for y in [7.2, 11.4, 15.8, 20.0]:
        c_parts.append(make_box((46.0, 0.65, 11.5), (0, y, 0), (1, 1, 1, 255)))
    # Cantilevered roof fascia extending toward pitch (+Z)
    c_parts.append(make_box((48.0, 0.85, 14.5), (0, 23.6, 1.6), (1, 1, 1, 255)))
    a_parts.append(make_box((47.2, 0.28, 0.18), (0, 23.25, 8.88), (1, 1, 1, 255)))

    # Exterior structural columns & vertical architectural fins
    for x in np.linspace(-21.5, 21.5, 11):
        s_parts.append(make_box((0.55, 16.5, 0.75), (x, 15.3, 5.15), (1, 1, 1, 255)))
        s_parts.append(make_box((0.55, 16.5, 0.75), (x, 15.3, -5.15), (1, 1, 1, 255)))
        # Balcony handrail verticals
        for y_rail in [7.95, 12.15, 16.55]:
            s_parts.append(make_box((45.6, 0.12, 0.12), (0, y_rail + 0.45, 5.55), (1, 1, 1, 255)))

    # Recessed glass-fronted VIP boxes & media/commentary suite
    g_parts.append(make_box((44.0, 3.6, 0.25), (0, 9.3, 3.85), (1, 1, 1, 255)))
    g_parts.append(make_box((44.0, 3.8, 0.25), (0, 13.6, 3.85), (1, 1, 1, 255)))
    g_parts.append(make_box((26.0, 3.4, 0.25), (0, 17.9, 4.10), (1, 1, 1, 255)))
    # Solid rear & wing walls
    c_parts.append(make_box((45.6, 13.0, 1.2), (0, 13.7, -4.8), (1, 1, 1, 255)))
    for sx in [-22.6, 22.6]:
        c_parts.append(make_box((1.2, 13.0, 10.8), (sx, 13.7, 0), (1, 1, 1, 255)))
    # Balcony warm wood/terrace aprons
    for y in [7.55, 11.75, 16.15]:
        d_parts.append(make_box((45.2, 0.18, 2.2), (0, y, 4.7), (1, 1, 1, 255)))
    # Subtle exterior signage band on mid fascia
    s_parts.append(make_box((46.4, 1.0, 0.22), (0, 11.4, 5.82), (1, 1, 1, 255)))
    # Mullions inside glass suites
    for mx in np.linspace(-20, 20, 21):
        s_parts.append(make_box((0.12, 3.6, 0.3), (mx, 9.3, 3.9), (1, 1, 1, 255)))
        s_parts.append(make_box((0.12, 3.8, 0.3), (mx, 13.6, 3.9), (1, 1, 1, 255)))

    export_scene_glb([
        (trimesh.util.concatenate(c_parts), concrete, 0.85, 0.10),
        (trimesh.util.concatenate(s_parts), dark_steel, 0.42, 0.78),
        (trimesh.util.concatenate(g_parts), glass, 0.12, 0.85),
        (trimesh.util.concatenate(d_parts), warm_deck, 0.78, 0.05),
        (trimesh.util.concatenate(a_parts), accent, 0.38, 0.20),
    ], STAD_DIR / "pavilion_complex.glb")


def build_floodlight_pylon_glb():
    steel = (0.20, 0.24, 0.29, 1.0)
    light_frame = (0.11, 0.14, 0.18, 1.0)
    s_parts, f_parts = [], []

    H = 44.0
    tiers = 8
    # Concrete footing pedestal
    s_parts.append(make_box((4.4, 1.4, 4.4), (0, 0.7, 0), (1, 1, 1, 255)))

    def corners(y):
        t = y / H
        r = 1.85 * (1 - t) + 0.72 * t
        return [(-r, y, -r), (r, y, -r), (r, y, r), (-r, y, r)]

    for i in range(tiers):
        y0 = 1.4 + (H - 1.4) * (i / tiers)
        y1 = 1.4 + (H - 1.4) * ((i + 1) / tiers)
        c0 = corners(y0)
        c1 = corners(y1)
        for k in range(4):
            kn = (k + 1) % 4
            # Corner main chord
            s_parts.append(make_strut(c0[k], c1[k], 0.14 - i * 0.008, (1, 1, 1, 255), 6))
            # Horizontal brace
            s_parts.append(make_strut(c1[k], c1[kn], 0.075, (1, 1, 1, 255), 6))
            # Cross X-bracing
            s_parts.append(make_strut(c0[k], c1[kn], 0.055, (1, 1, 1, 255), 5))
            s_parts.append(make_strut(c0[kn], c1[k], 0.055, (1, 1, 1, 255), 5))

    # Headframe maintenance platform + multi-bank LED light carrier (oriented toward +Z)
    f_parts.append(make_box((11.6, 0.35, 3.2), (0, H + 0.15, 0.2), (1, 1, 1, 255)))
    # Top rail frame around platform
    for rx in [-5.6, 5.6]:
        f_parts.append(make_box((0.18, 1.3, 3.0), (rx, H + 0.9, 0.2), (1, 1, 1, 255)))
    # Tilted main light bank backing grid (4 rows x 1 frame)
    for row_y in [H + 1.4, H + 3.0, H + 4.6, H + 6.2]:
        f_parts.append(make_box((10.8, 0.42, 0.9), (0, row_y, 0.75), (1, 1, 1, 255)))
    for col_x in [-5.2, -1.75, 1.75, 5.2]:
        f_parts.append(make_box((0.4, 6.2, 0.95), (col_x, H + 3.8, 0.75), (1, 1, 1, 255)))

    export_scene_glb([
        (trimesh.util.concatenate(s_parts), steel, 0.46, 0.76),
        (trimesh.util.concatenate(f_parts), light_frame, 0.40, 0.80),
    ], STAD_DIR / "floodlight_pylon.glb")


def build_dugout_and_sight_screen():
    # Dugout Shelter
    frame = [make_box((7.8, 0.2, 2.5), (0, 0.1, 0), (1, 1, 1, 255)),
             make_box((7.8, 2.4, 0.18), (0, 1.25, -1.18), (1, 1, 1, 255))]
    for x in np.linspace(-3.7, 3.7, 5):
        frame.append(make_box((0.14, 2.4, 2.4), (x, 1.25, 0), (1, 1, 1, 255)))
    glass = [make_box((7.6, 0.12, 2.5), (0, 2.45, 0.05), (1, 1, 1, 255))]
    seats = [make_box((0.55, 0.48, 0.52), (x, 0.48, -0.5), (1, 1, 1, 255)) for x in np.linspace(-3.0, 3.0, 9)]
    export_scene_glb([
        (trimesh.util.concatenate(frame), (0.14, 0.18, 0.22, 1.0), 0.45, 0.75),
        (trimesh.util.concatenate(glass), (0.52, 0.78, 0.94, 0.34), 0.15, 0.20),
        (trimesh.util.concatenate(seats), (0.16, 0.32, 0.55, 1.0), 0.55, 0.10),
    ], STAD_DIR / "dugout_shelter.glb")

    # Mobile Sight Screen
    screen = []
    steel = []
    for y in np.linspace(0.7, 4.7, 10):
        screen.append(make_box((13.2, 0.36, 0.14), (0, y, 0.1), (1, 1, 1, 255)))
    for x in [-6.5, -2.2, 2.2, 6.5]:
        steel.append(make_box((0.22, 5.0, 0.24), (x, 2.5, -0.05), (1, 1, 1, 255)))
        steel.append(make_strut((x, 0.3, -1.6), (x, 4.6, -0.1), 0.09, (1, 1, 1, 255), 6))
        steel.append(make_box((0.35, 0.22, 2.1), (x, 0.22, -0.8), (1, 1, 1, 255)))
    export_scene_glb([
        (trimesh.util.concatenate(screen), (0.94, 0.96, 0.97, 1.0), 0.55, 0.08),
        (trimesh.util.concatenate(steel), (0.15, 0.19, 0.24, 1.0), 0.48, 0.75),
    ], STAD_DIR / "sight_screen.glb")


# ---------------------------------------------------------------------------
# 6. Genuine Low-Poly Seated Human Spectators (3 Natural Poses — NO Capsules!)
# ---------------------------------------------------------------------------
def build_seated_human_glb(pose_id: int, out_path: Path):
    parts = []
    # Base coordinate: feet on y=0, facing +Z
    # Hips/pelvis seated on seat cushion around y=0.40
    parts.append(make_box((0.32, 0.14, 0.24), (0, 0.40, 0.02), (1, 1, 1, 255)))  # pelvis
    # Torso slightly varied lean
    lean = -0.06 if pose_id == 0 else (-0.12 if pose_id == 1 else 0.08)
    parts.append(make_box((0.36, 0.46, 0.21), (0, 0.70, lean * 0.4), (1, 1, 1, 255), (lean, 0, 0)))  # torso
    # Neck & head (icosphere / low-poly faceted head)
    head = trimesh.creation.icosphere(subdivisions=1, radius=0.105)
    head.apply_scale([0.92, 1.08, 0.96])
    head.apply_translation((0, 1.07, lean * 0.9))
    parts.append(head)
    parts.append(make_cyl(0.052, 0.08, (0, 0.96, lean * 0.7), (1, 1, 1, 255), 6))

    # Seated thighs & shins
    for side in (-1, 1):
        parts.append(make_box((0.12, 0.12, 0.36), (side * 0.10, 0.41, 0.20), (1, 1, 1, 255)))  # thigh
        parts.append(make_box((0.10, 0.36, 0.11), (side * 0.10, 0.19, 0.36), (1, 1, 1, 255)))  # shin
        parts.append(make_box((0.10, 0.06, 0.19), (side * 0.10, 0.03, 0.42), (1, 1, 1, 255)))  # shoe

    # 3 distinct natural arm poses
    if pose_id == 0:
        # Hands resting calmly on knees
        for side in (-1, 1):
            parts.append(make_strut((side * 0.21, 0.87, 0.0), (side * 0.22, 0.62, 0.10), 0.048, (1, 1, 1, 255), 6))
            parts.append(make_strut((side * 0.22, 0.62, 0.10), (side * 0.12, 0.47, 0.31), 0.042, (1, 1, 1, 255), 6))
    elif pose_id == 1:
        # Arms folded across chest
        for side in (-1, 1):
            parts.append(make_strut((side * 0.21, 0.86, 0.0), (side * 0.22, 0.63, 0.12), 0.048, (1, 1, 1, 255), 6))
            parts.append(make_strut((side * 0.22, 0.63, 0.12), (-side * 0.08, 0.66, 0.16), 0.042, (1, 1, 1, 255), 6))
    else:
        # One arm raised cheering, one down
        parts.append(make_strut((-0.21, 0.87, 0.0), (-0.22, 0.62, 0.10), 0.048, (1, 1, 1, 255), 6))
        parts.append(make_strut((-0.22, 0.62, 0.10), (-0.14, 0.48, 0.30), 0.042, (1, 1, 1, 255), 6))
        parts.append(make_strut((0.21, 0.87, 0.0), (0.31, 1.12, 0.12), 0.048, (1, 1, 1, 255), 6))
        parts.append(make_strut((0.31, 1.12, 0.12), (0.28, 1.36, 0.18), 0.042, (1, 1, 1, 255), 6))

    mesh = trimesh.util.concatenate(parts)
    mat = trimesh.visual.material.PBRMaterial(
        baseColorFactor=[255, 255, 255, 255],
        roughnessFactor=0.86,
        metallicFactor=0.04,
    )
    mesh.visual = trimesh.visual.TextureVisuals(material=mat)
    out_path.write_bytes(mesh.export(file_type="glb"))


def main():
    print("=== BowlingLab V21 Offline Asset & PBR Texture Pipeline ===")
    build_pitch_textures()
    print("  [OK] 6 pitch condition PBR albedos, normal, roughness, AO + 4 distinct adjacent square strips")
    build_outfield_textures()
    print("  [OK] Natural multi-scale mowed outfield grass PBR suite")
    build_ball_and_stump_textures()
    print("  [OK] Stitched red leather cricket ball + grooved ash stump PBR suite")
    build_pavilion_glb()
    build_floodlight_pylon_glb()
    build_dugout_and_sight_screen()
    print("  [OK] Architectural GLBs: pavilion_complex, floodlight_pylon, dugout_shelter, sight_screen")
    for p in range(3):
        build_seated_human_glb(p, SPEC_DIR / f"seated_human_v{p + 1}.glb")
    print("  [OK] 3 genuine low-poly seated human spectator GLBs (no capsule spectators!)")

    # Emit compact manifest for verification
    files = sorted([str(f.relative_to(ROOT)) for f in OUT.rglob("*") if f.is_file()])
    total_kb = sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) / 1024
    print(f"Generated {len(files)} assets totaling {total_kb:.1f} KB under public/assets/v21/")


if __name__ == "__main__":
    main()
