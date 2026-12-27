#!/usr/bin/env python3
"""BowlingLab V22 — Enhanced Stadium Mowing-Stripe Outfield, Refined Pitch & Crimson Ball Textures."""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT_TEX = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public", "assets", "v22", "textures")
os.makedirs(OUT_TEX, exist_ok=True)
rng = np.random.default_rng(22026)


def make_outfield_mowed():
    W, H = 1024, 1024
    y, x = np.mgrid[0:H, 0:W]
    # Broadcast alternating parallel mowing stripes + fine turf micro-grain
    stripe = ((x // 64) % 2).astype(np.float32)
    fine = rng.normal(0.0, 0.032, (H, W)).astype(np.float32)
    macro = np.sin(x * 0.022) * 0.018 + np.cos(y * 0.019) * 0.018
    shade = np.clip(stripe * 0.085 + fine + macro, -0.06, 0.14)

    r = np.clip((58 + shade * 115), 25, 130).astype(np.uint8)
    g = np.clip((112 + shade * 145), 62, 185).astype(np.uint8)
    b = np.clip((48 + shade * 82), 24, 105).astype(np.uint8)
    rgb = np.stack([r, g, b], axis=-1)
    img = Image.fromarray(rgb, mode="RGB").filter(ImageFilter.GaussianBlur(radius=0.55))
    img.save(os.path.join(OUT_TEX, "outfield_v22_albedo.png"))

    # Subtle grass micro-normal
    nx = np.clip(128 + rng.normal(0, 12, (H, W)), 80, 176).astype(np.uint8)
    ny = np.clip(128 + rng.normal(0, 12, (H, W)), 80, 176).astype(np.uint8)
    nz = np.full((H, W), 245, dtype=np.uint8)
    Image.fromarray(np.stack([nx, ny, nz], axis=-1), mode="RGB").save(os.path.join(OUT_TEX, "outfield_v22_normal.png"))


def make_ball_leather_v22():
    W, H = 1024, 512
    # Two-hemisphere crimson match leather with slight shine/wear difference + crisp 6-row white seam
    arr = np.zeros((H, W, 3), dtype=np.uint8)
    y_idx, x_idx = np.mgrid[0:H, 0:W]
    grain = rng.normal(0, 5.5, (H, W))
    upper = (y_idx < H // 2).astype(np.float32)
    r = np.clip(138 + upper * 14 + grain, 70, 195)
    g = np.clip(22 + upper * 4 + grain * 0.4, 8, 52)
    b = np.clip(24 + upper * 4 + grain * 0.4, 8, 56)
    arr[:, :, 0], arr[:, :, 1], arr[:, :, 2] = r.astype(np.uint8), g.astype(np.uint8), b.astype(np.uint8)
    img = Image.fromarray(arr, mode="RGB")
    draw = ImageDraw.Draw(img)

    # Raised dark central equator groove + 6 rows of white linen stitches
    mid = H // 2
    draw.rectangle([0, mid - 26, W, mid + 26], fill=(102, 16, 18))
    draw.line([0, mid, W, mid], fill=(64, 10, 12), width=3)
    for row_dy in (-19, -12, -5, 5, 12, 19):
        for sx in range(4, W, 18):
            draw.line([sx, mid + row_dy - 1, sx + 9, mid + row_dy + 1], fill=(244, 240, 228), width=3)
    img.save(os.path.join(OUT_TEX, "ball_v22_albedo.png"))

    # Roughness: shiny lacquered upper hemisphere, slightly worn lower hemisphere, matte linen seam
    rough = np.clip(88 + (1 - upper) * 38 + rng.normal(0, 6, (H, W)), 55, 175).astype(np.uint8)
    rough[mid - 26:mid + 26, :] = 198
    Image.fromarray(rough, mode="L").save(os.path.join(OUT_TEX, "ball_v22_roughness.png"))


def make_refined_pitch_albedo(name: str, base_rgb, wear_strength: float, grass_mix: float):
    W, H = 2048, 512
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    xn = x / W
    yn = y / H

    # Organic feathered border mask (smoothly blends into green square turf)
    ex = np.clip(np.minimum(xn / 0.045, (1.0 - xn) / 0.045), 0.0, 1.0)
    ey = np.clip(np.minimum(yn / 0.14, (1.0 - yn) / 0.14), 0.0, 1.0)
    edge_noise = rng.normal(0, 0.06, (H, W))
    alpha = np.clip((ex * ey) ** 0.72 + edge_noise * (1.0 - ex * ey), 0.0, 1.0)

    soil = rng.normal(0, 9.0, (H, W))
    # Subtle natural bowler footmarks near ends (x ~ 0.12 and 0.88) & good-length patch (x ~ 0.68)
    patch1 = np.exp(-(((xn - 0.13) / 0.045) ** 2 + ((yn - 0.34) / 0.12) ** 2))
    patch2 = np.exp(-(((xn - 0.87) / 0.045) ** 2 + ((yn - 0.66) / 0.12) ** 2))
    length_patch = np.exp(-(((xn - 0.69) / 0.09) ** 2 + ((yn - 0.50) / 0.16) ** 2))
    wear = wear_strength * (patch1 * 0.85 + patch2 * 0.85 + length_patch * 0.55)

    grass_r, grass_g, grass_b = 76.0, 122.0, 58.0
    t_g = np.clip(grass_mix * (0.45 + 0.55 * rng.random((H, W))), 0.0, 0.65)
    r = base_rgb[0] * (1 - t_g) + grass_r * t_g + soil - wear * 34
    g = base_rgb[1] * (1 - t_g) + grass_g * t_g + soil * 0.9 - wear * 36
    b = base_rgb[2] * (1 - t_g) + grass_b * t_g + soil * 0.7 - wear * 32

    rgba = np.stack([
        np.clip(r, 40, 235).astype(np.uint8),
        np.clip(g, 40, 228).astype(np.uint8),
        np.clip(b, 35, 205).astype(np.uint8),
        (alpha * 255).astype(np.uint8),
    ], axis=-1)
    img = Image.fromarray(rgba, mode="RGBA").filter(ImageFilter.GaussianBlur(radius=0.6))
    img.save(os.path.join(OUT_TEX, f"pitch_v22_{name}_albedo.png"))


if __name__ == "__main__":
    make_outfield_mowed()
    make_ball_leather_v22()
    make_refined_pitch_albedo("balanced", (196, 174, 134), 0.55, 0.12)
    make_refined_pitch_albedo("green", (166, 172, 118), 0.25, 0.48)
    make_refined_pitch_albedo("dry", (206, 184, 142), 0.85, 0.04)
    make_refined_pitch_albedo("hard", (198, 178, 140), 0.45, 0.08)
    make_refined_pitch_albedo("dusty", (198, 169, 122), 1.0, 0.02)
    make_refined_pitch_albedo("damp", (148, 132, 98), 0.35, 0.18)
    print(f"[V22 Assets] Generated 8 refined PBR textures inside {OUT_TEX}")
