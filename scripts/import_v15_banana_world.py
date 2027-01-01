#!/usr/bin/env python3
"""
Slice v15 Nano Banana flat terrain tileset (v15_flat_tileset_banana) and
animated world FX / props (v15_animated_fx_banana: 4-frame forge fire,
4-frame animated stone fountain, 2-frame chimney smoke, woven bamboo fences).
"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance
from import_v13_assets import chroma_clean

ROOT = Path("/home/antigravity/silang-kitchen")
ART = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16"
)
PUB = ROOT / "public" / "assets"
TILES = PUB / "tiles"
DECOR = PUB / "decor"
FX = PUB / "fx"
SHOTS = ART / "screenshots"

TILES.mkdir(parents=True, exist_ok=True)
DECOR.mkdir(parents=True, exist_ok=True)
FX.mkdir(parents=True, exist_ok=True)

WARM_UMBER = (59, 33, 19)


def make_seamless_tile_patch(cell: Image.Image, target: int = 128, blend: int = 14) -> Image.Image:
    """
    Crop clean inner region (skipping outer border vignette), resize cleanly to target x target
    on a crisp 2x pixel grid (64x64 logical -> 128x128 NEAREST), and apply toroidal cross-fade
    along the wrap seam so tiling across 48x32 maps has ZERO visible grid seams!
    """
    w, h = cell.size
    m = max(8, int(min(w, h) * 0.11))
    inner = cell.crop((m, m, w - m, h - m)).convert("RGB")
    # Downsample to 64x64 logical pixels cleanly
    log = inner.resize((64, 64), Image.Resampling.LANCZOS)

    # Toroidal offset + soft crossfade across center seam so left/right and top/bottom wrap seamlessly
    half = 32
    b = min(blend // 2, 12)
    # Shift by half to put original edges in the middle, then blend original center over them
    shifted = Image.new("RGB", (64, 64))
    shifted.paste(log.crop((half, half, 64, 64)), (0, 0))
    shifted.paste(log.crop((0, half, half, 64)), (half, 0))
    shifted.paste(log.crop((half, 0, 64, half)), (0, half))
    shifted.paste(log.crop((0, 0, half, half)), (half, half))

    out = Image.new("RGB", (64, 64))
    o_px = out.load()
    a_px = shifted.load()
    b_px = log.load()
    for y in range(64):
        dy = abs(y - half)
        wy = max(0.0, min(1.0, (b - dy) / float(b))) if dy < b else 0.0
        for x in range(64):
            dx = abs(x - half)
            wx = max(0.0, min(1.0, (b - dx) / float(b))) if dx < b else 0.0
            t = max(wx, wy)
            ar, ag, ab = a_px[x, y]
            br, bg, bb = b_px[x, y]
            o_px[x, y] = (
                int(ar * (1 - t) + br * t),
                int(ag * (1 - t) + bg * t),
                int(ab * (1 - t) + bb * t),
            )

    return out.resize((target, target), Image.Resampling.NEAREST).convert("RGBA")


def warm_clean_sprite(im: Image.Image) -> Image.Image:
    rgba = chroma_clean(im).convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 130:
                px[x, y] = (0, 0, 0, 0)
            else:
                if r > g + 26 and b > g + 18 and r < 180:
                    px[x, y] = WARM_UMBER + (255,)
                elif r < 46 and g < 46 and b < 46:
                    px[x, y] = (
                        int(r * 0.4 + WARM_UMBER[0] * 0.6),
                        int(g * 0.4 + WARM_UMBER[1] * 0.6),
                        int(b * 0.4 + WARM_UMBER[2] * 0.6),
                        255,
                    )
                else:
                    px[x, y] = (r, g, b, 255)
    return rgba


def fit_sprite_2x(rgba: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Crop to non-empty bbox and fit crisply on 2x pixel grid (logical -> NEAREST 2x)."""
    bbox = rgba.getbbox()
    if not bbox:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    crop = rgba.crop(bbox)
    lw = max(8, target_w // 2)
    lh = max(8, target_h // 2)
    scale = min(lw / crop.width, lh / crop.height)
    nw = max(4, round(crop.width * scale))
    nh = max(4, round(crop.height * scale))

    # Premultiply-safe resize over warm brown matte
    matted = Image.new("RGBA", crop.size, WARM_UMBER + (255,))
    matted.alpha_composite(crop)
    rgb_s = matted.convert("RGB").resize((nw, nh), Image.Resampling.LANCZOS)
    a_s = crop.getchannel("A").resize((nw, nh), Image.Resampling.BILINEAR)
    small = rgb_s.convert("RGBA")
    s_px = small.load()
    apx = a_s.load()
    for y in range(nh):
        for x in range(nw):
            if apx[x, y] < 128:
                s_px[x, y] = (0, 0, 0, 0)
            else:
                r, g, b, _ = s_px[x, y]
                s_px[x, y] = (r, g, b, 255)

    canvas = Image.new("RGBA", (lw, lh), (0, 0, 0, 0))
    canvas.paste(small, ((lw - nw) // 2, lh - nh))
    return canvas.resize((target_w, target_h), Image.Resampling.NEAREST)


def slice_banana_tileset() -> tuple[tuple[int, int, int], tuple[int, int, int]]:
    src = Image.open(ART / "v15_flat_tileset_banana_1798814076646.jpg").convert("RGB")
    W, H = src.size
    cw, ch = W // 4, H // 2

    def cell(col: int, row: int) -> Image.Image:
        return src.crop((col * cw, row * ch, (col + 1) * cw, (row + 1) * ch))

    # Row 1: Meadow grass (nudge gently greener/lush), Forest grass, Dirt road, Garden soil bed
    meadow_raw = cell(0, 0)
    # Slightly freshen yellow-olive meadow grass into lush sunny tropical meadow green
    r_ch, g_ch, b_ch = meadow_raw.split()
    g_ch = g_ch.point(lambda v: min(255, int(v * 1.07 + 6)))
    r_ch = r_ch.point(lambda v: max(0, int(v * 0.84)))
    b_ch = b_ch.point(lambda v: max(0, int(v * 0.90)))
    meadow_fresh = ImageEnhance.Color(Image.merge("RGB", (r_ch, g_ch, b_ch))).enhance(1.12)

    grass = make_seamless_tile_patch(meadow_fresh, 128, blend=18)
    grass.save(TILES / "grass_patch.png")

    forest = make_seamless_tile_patch(cell(1, 0), 128, blend=18)
    forest.save(TILES / "grass_forest_patch.png")

    dirt = make_seamless_tile_patch(cell(2, 0), 128, blend=18)
    dirt.save(TILES / "dirt_patch.png")

    soil = make_seamless_tile_patch(cell(3, 0), 128, blend=14)
    soil.save(TILES / "soil_bed_patch.png")

    # Row 2: Cobblestone, Sand, Water 0, Water 1
    stone = make_seamless_tile_patch(cell(0, 1), 128, blend=12)
    stone.save(TILES / "stone_patch.png")

    sand = make_seamless_tile_patch(cell(1, 1), 128, blend=18)
    sand.save(TILES / "sand_patch.png")

    water0 = make_seamless_tile_patch(cell(2, 1), 128, blend=16)
    water0.save(TILES / "water_patch_0.png")

    water1 = make_seamless_tile_patch(cell(3, 1), 128, blend=16)
    water1.save(TILES / "water_patch_1.png")

    # Sample average meadow grass & cobblestone colors so auto-tile edges match Banana ground 100%!
    g_rgb = grass.convert("RGB").resize((1, 1), Image.Resampling.BOX).getpixel((0, 0))
    s_rgb = stone.convert("RGB").resize((1, 1), Image.Resampling.BOX).getpixel((0, 0))
    print(f"Sliced Banana 8-tile atlas -> meadow avg={g_rgb}, stone avg={s_rgb}")
    return g_rgb, s_rgb


def build_matched_edges(g_rgb: tuple[int, int, int], s_rgb: tuple[int, int, int]) -> None:
    """Create crisp pixel overhang & curb edges sampled directly from the Banana ground tiles."""
    def clamp(v: float) -> int:
        return max(0, min(255, int(round(v))))

    g_mid = g_rgb
    g_hi = (clamp(g_rgb[0] * 1.12), clamp(g_rgb[1] * 1.09), clamp(g_rgb[2] * 1.06))
    g_dark = (clamp(g_rgb[0] * 0.78), clamp(g_rgb[1] * 0.79), clamp(g_rgb[2] * 0.72))
    g_rim = (clamp(g_rgb[0] * 0.56), clamp(g_rgb[1] * 0.58), clamp(g_rgb[2] * 0.50))

    n = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    npx = n.load()
    profile = [3, 4, 3, 2, 3, 4, 4, 3, 2, 3, 4, 3, 2, 3, 4, 3]
    for x in range(16):
        depth = profile[x]
        for y in range(depth):
            if y == depth - 1:
                npx[x, y] = g_rim + (255,)
            elif y == depth - 2:
                npx[x, y] = g_dark + (255,)
            else:
                npx[x, y] = (g_hi if (x + y) % 3 == 0 else g_mid) + (255,)

    for name, im in [
        ("edge_grass_n.png", n),
        ("edge_grass_s.png", n.transpose(Image.Transpose.FLIP_TOP_BOTTOM)),
        ("edge_grass_w.png", n.transpose(Image.Transpose.TRANSPOSE)),
        ("edge_grass_e.png", n.transpose(Image.Transpose.TRANSPOSE).transpose(Image.Transpose.FLIP_LEFT_RIGHT)),
    ]:
        im.resize((32, 32), Image.Resampling.NEAREST).save(TILES / name)

    c_hi = (clamp(s_rgb[0] * 1.14), clamp(s_rgb[1] * 1.14), clamp(s_rgb[2] * 1.14))
    c_mid = s_rgb
    c_dark = (clamp(s_rgb[0] * 0.65), clamp(s_rgb[1] * 0.63), clamp(s_rgb[2] * 0.60))
    cn = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    cpx = cn.load()
    for x in range(16):
        cpx[x, 0] = c_dark + (255,)
        cpx[x, 1] = c_hi + (255,)
        cpx[x, 2] = (c_dark if x % 8 == 0 else c_mid) + (255,)
    for name, im in [
        ("edge_stone_n.png", cn),
        ("edge_stone_s.png", cn.transpose(Image.Transpose.FLIP_TOP_BOTTOM)),
        ("edge_stone_w.png", cn.transpose(Image.Transpose.TRANSPOSE)),
        ("edge_stone_e.png", cn.transpose(Image.Transpose.TRANSPOSE).transpose(Image.Transpose.FLIP_LEFT_RIGHT)),
    ]:
        im.resize((32, 32), Image.Resampling.NEAREST).save(TILES / name)


def slice_banana_animated_fx() -> None:
    src = Image.open(ART / "v15_animated_fx_banana_1798814066278.jpg").convert("RGBA")
    W, H = src.size
    cw, ch = W // 4, H // 3

    # Row 1: 4 frames of Blacksmith Forge Hearth Fire
    # Extract the bright glowing flame + glowing ember core cleanly so it sits inside blacksmith.png's stone arch!
    for f in range(4):
        cell = src.crop((f * cw, 0, (f + 1) * cw, ch))
        cleaned = warm_clean_sprite(cell)
        # Keep only the glowing flame / ember pixels (bright warm orange/yellow/red fire) inside inner hearth region
        bw, bh = cleaned.size
        flame_only = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
        src_px = cleaned.load()
        dst_px = flame_only.load()
        for y in range(int(bh * 0.14), int(bh * 0.72)):
            for x in range(int(bw * 0.30), int(bw * 0.70)):
                r, g, b, a = src_px[x, y]
                if a < 128:
                    continue
                is_fire = (r > 190 and g > 75 and (r - b) > 90) or (r > 230 and g > 205 and b > 100)
                if is_fire:
                    dst_px[x, y] = (r, g, b, 255)
        out = fit_sprite_2x(flame_only, 40, 40)
        out.save(FX / f"forge_fire_{f}.png")
        print(f"Saved fx/forge_fire_{f}.png ({out.size})")

    # Row 2: 4 frames of Animated Stone Plaza Fountain (aligned identically to 116x108!)
    fountain_cells = [warm_clean_sprite(src.crop((f * cw, ch, (f + 1) * cw, 2 * ch))) for f in range(4)]
    # Compute shared union bbox so stone basin NEVER jitters by even 1 pixel across frames!
    bboxes = [c.getbbox() for c in fountain_cells if c.getbbox()]
    u_x0 = min(b[0] for b in bboxes)
    u_y0 = min(b[1] for b in bboxes)
    u_x1 = max(b[2] for b in bboxes)
    u_y1 = max(b[3] for b in bboxes)
    for f, cell_im in enumerate(fountain_cells):
        cropped = cell_im.crop((u_x0, u_y0, u_x1, u_y1))
        out = fit_sprite_2x(cropped, 116, 108)
        out.save(DECOR / f"plaza_fountain_{f}.png")
        if f == 0:
            out.save(DECOR / "plaza_fountain.png")
        print(f"Saved decor/plaza_fountain_{f}.png ({out.size})")

    # Row 3 Col 1 & 2: 2 frames of Cozy Chimney Smoke Puffs
    for f in range(2):
        cell = warm_clean_sprite(src.crop((f * cw, 2 * ch, (f + 1) * cw, H)))
        out = fit_sprite_2x(cell, 32, 28)
        out.save(FX / f"smoke_{f}.png")
        print(f"Saved fx/smoke_{f}.png ({out.size})")

    # Row 3 Col 3 & 4: Woven Golden-Bamboo Horizontal & Vertical Fences
    fh_cell = warm_clean_sprite(src.crop((2 * cw, 2 * ch, 3 * cw, H)))
    fh_bbox = fh_cell.getbbox()
    if fh_bbox:
        fh_crop = fh_cell.crop(fh_bbox)
        # Stretch horizontally to fill full 32px width cleanly so adjacent fence tiles connect seamlessly!
        fh_m = Image.new("RGBA", fh_crop.size, WARM_UMBER + (255,))
        fh_m.alpha_composite(fh_crop)
        fh_rgb = fh_m.convert("RGB").resize((16, 12), Image.Resampling.LANCZOS)
        fh_a = fh_crop.getchannel("A").resize((16, 12), Image.Resampling.BILINEAR)
        fh_s = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        sp = fh_s.load()
        rp = fh_rgb.load()
        ap = fh_a.load()
        for y in range(12):
            for x in range(16):
                if ap[x, y] >= 120:
                    sp[x, y + 3] = rp[x, y] + (255,)
        fh_s.resize((32, 32), Image.Resampling.NEAREST).save(TILES / "fence_h.png")
        print("Saved tiles/fence_h.png (Banana woven bamboo)")

    fv_cell = warm_clean_sprite(src.crop((3 * cw, 2 * ch, W, H)))
    fv_bbox = fv_cell.getbbox()
    if fv_bbox:
        fv_crop = fv_cell.crop(fv_bbox)
        fv_m = Image.new("RGBA", fv_crop.size, WARM_UMBER + (255,))
        fv_m.alpha_composite(fv_crop)
        fv_rgb = fv_m.convert("RGB").resize((6, 16), Image.Resampling.LANCZOS)
        fv_a = fv_crop.getchannel("A").resize((6, 16), Image.Resampling.BILINEAR)
        fv_s = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        sp = fv_s.load()
        rp = fv_rgb.load()
        ap = fv_a.load()
        for y in range(16):
            for x in range(6):
                if ap[x, y] >= 120:
                    sp[x + 5, y] = rp[x, y] + (255,)
        fv_s.resize((32, 32), Image.Resampling.NEAREST).save(TILES / "fence_v.png")
        print("Saved tiles/fence_v.png (Banana vertical bamboo)")


def build_preview() -> None:
    """Compose a visual inspection board of the sliced Banana tiles, animated fountain, fire, smoke & fences."""
    board = Image.new("RGBA", (1024, 520), (34, 24, 18, 255))
    draw = ImageDraw.Draw(board)
    draw.text((16, 10), "v15 NANO BANANA FLAT TILESET (SEAMLESS 2x2 TILED CHECK)", fill=(255, 240, 200, 255))

    tile_names = [
        ("grass", "grass_patch.png"),
        ("forest", "grass_forest_patch.png"),
        ("dirt", "dirt_patch.png"),
        ("soil_bed", "soil_bed_patch.png"),
        ("cobble", "stone_patch.png"),
        ("sand", "sand_patch.png"),
        ("water_0", "water_patch_0.png"),
        ("water_1", "water_patch_1.png"),
    ]
    for i, (lbl, fname) in enumerate(tile_names):
        im = Image.open(TILES / fname).convert("RGBA")
        # Tile 2x2 shrunk to 112x112 so any seam would jump out immediately
        tiled = Image.new("RGBA", (256, 256))
        tiled.paste(im, (0, 0))
        tiled.paste(im, (128, 0))
        tiled.paste(im, (0, 128))
        tiled.paste(im, (128, 128))
        small = tiled.resize((112, 112), Image.Resampling.NEAREST)
        x0 = 16 + i * 124
        board.paste(small, (x0, 36))
        draw.text((x0 + 4, 152), lbl, fill=(240, 224, 190, 255))

    draw.text((16, 188), "v15 NANO BANANA ANIMATED FOUNTAIN (4f), FORGE FIRE (4f), SMOKE (2f) & BAMBOO FENCES", fill=(255, 240, 200, 255))
    # Backdrop grass/cobble strip
    g = Image.open(TILES / "grass_patch.png").convert("RGBA")
    s = Image.open(TILES / "stone_patch.png").convert("RGBA")
    for x in range(0, 1024, 128):
        board.paste(s if x < 512 else g, (x, 212))
        board.paste(s if x < 512 else g, (x, 340))

    # 4 fountain frames
    for f in range(4):
        im = Image.open(DECOR / f"plaza_fountain_{f}.png").convert("RGBA")
        board.alpha_composite(im, (12 + f * 124, 224))
    # 4 fire frames overlaid on Blacksmith hearth crop!
    bs = Image.open(PUB / "buildings" / "blacksmith.png").convert("RGBA")
    board.alpha_composite(bs, (528, 216))
    for f in range(4):
        fi = Image.open(FX / f"forge_fire_{f}.png").convert("RGBA")
        board.alpha_composite(fi, (760 + f * 58, 232))
    # Smoke + fences
    for f in range(2):
        sm = Image.open(FX / f"smoke_{f}.png").convert("RGBA")
        board.alpha_composite(sm, (764 + f * 56, 300))
    fh = Image.open(TILES / "fence_h.png").convert("RGBA")
    fv = Image.open(TILES / "fence_v.png").convert("RGBA")
    for k in range(4):
        board.alpha_composite(fh, (540 + k * 32, 412))
    for k in range(2):
        board.alpha_composite(fv, (700, 384 + k * 32))

    out_p = SHOTS / "v15_banana_slice_preview.png"
    board.save(out_p)
    print(f"Saved preview: {out_p}")


if __name__ == "__main__":
    g_rgb, s_rgb = slice_banana_tileset()
    build_matched_edges(g_rgb, s_rgb)
    slice_banana_animated_fx()
    build_preview()
