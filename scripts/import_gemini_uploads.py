#!/usr/bin/env python3
"""
Import all 5 user-uploaded Gemini pixel-art sheets into Silang Kitchen:
  1. photo-1.jpg (b2953b44...) -> 4 front-facing orthographic buildings
  2. photo-2.jpg (b2953b44...) -> 6 flat top-down ground textures (seamless 128x128 patches + edge overlays)
  3. photo-3.jpg (b2953b44...) -> Wood floor patch, horizontal/vertical fences, table, bed, hardwood logs
  4. photo-4.jpg (b2953b44...) -> 6 pantry & iron scrap icons
  5. photo-1.jpg (a6e3bd0e...) -> 6 ranch/forage/material icons
Also renders a comprehensive visual contact sheet with 2x2 repeated terrain swatches.
"""
from collections import deque
import math
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageEnhance
from pixel_utils import crisp_resize_rgb, crisp_resize_rgba

SHEET_BUILDINGS = Path("/home/antigravity/upload/b2953b44-db35-401d-a2e6-cebcae042a1c/photo-1.jpg")
SHEET_TILES = Path("/home/antigravity/upload/b2953b44-db35-401d-a2e6-cebcae042a1c/photo-2.jpg")
SHEET_PROPS = Path("/home/antigravity/upload/b2953b44-db35-401d-a2e6-cebcae042a1c/photo-3.jpg")
SHEET_PANTRY = Path("/home/antigravity/upload/b2953b44-db35-401d-a2e6-cebcae042a1c/photo-4.jpg")
SHEET_RANCH = Path("/home/antigravity/upload/a6e3bd0e-948b-4b18-b12b-7083a6fe1c4d/photo-1.jpg")

OUT_ROOT = Path("/home/antigravity/silang-kitchen/public/assets")
PREVIEW_PATH = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16/scratch/gemini_uploads_preview.png"
)


def is_magenta_like(r: int, g: int, b: int, tol: float = 125.0) -> bool:
    dist = ((255 - r) ** 2 + g ** 2 + (255 - b) ** 2) ** 0.5
    if dist <= tol:
        return True
    if r >= 165 and b >= 165 and g <= 95 and abs(r - b) <= 85:
        return True
    return False


def remove_magenta_bg(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    assert px is not None

    bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        r, g, b, _ = px[x, y]
        if not bg[y][x] and is_magenta_like(r, g, b, tol=150.0):
            bg[y][x] = True
            q.append((x, y))

    for x in range(w):
        seed(x, 0)
        seed(x, h - 1)
    for y in range(h):
        seed(0, y)
        seed(w - 1, y)

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not bg[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_magenta_like(r, g, b, tol=150.0):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Remove enclosed bright magenta holes (e.g. between fence rails or basket handles)
    for y in range(h):
        for x in range(w):
            if not bg[y][x]:
                r, g, b, _ = px[x, y]
                if r >= 190 and b >= 190 and g <= 70:
                    bg[y][x] = True

    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                px[x, y] = (0, 0, 0, 0)

    # Despill pinkish JPEG edge fringe adjacent to transparent background
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            near_t = False
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                    near_t = True
                    break
            if near_t:
                if r >= 135 and b >= 125 and g <= 115 and (r + b) > g * 3.1:
                    px[x, y] = (0, 0, 0, 0)
                elif r > g + 30 and b > g + 30:
                    nb = min(b, int(g * 1.15 + 18))
                    nr = min(r, int(max(g * 1.15 + 18, nb)))
                    px[x, y] = (nr, g, nb, a)

    return rgba


def trim_fit(cell: Image.Image, tw: int, th: int, pad: int = 2, align: str = "bottom") -> Image.Image:
    cleaned = remove_magenta_bg(cell)
    bbox = cleaned.getbbox()
    if bbox is None:
        raise ValueError("Cell is empty after magenta removal!")
    cropped = cleaned.crop(bbox)
    cw, ch = cropped.size
    if align == "stretch_w":
        # Fill full horizontal width so fences connect seamlessly across tiles
        nw = tw
        nh = max(1, min(th, int(round(ch * (tw / cw)))))
        resized = crisp_resize_rgba(cropped, nw, nh, hard_alpha=True, sharpness=1.35)
        out = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        oy = th - nh - 2
        out.paste(resized, (0, max(0, oy)), resized)
        return out
    if align == "stretch_h":
        # Fill full vertical height so vertical fences stack seamlessly
        nh = th
        nw = max(1, min(tw, int(round(cw * (th / ch)))))
        resized = crisp_resize_rgba(cropped, nw, nh, hard_alpha=True, sharpness=1.35)
        out = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        ox = (tw - nw) // 2
        out.paste(resized, (ox, 0), resized)
        return out

    avail_w = max(1, tw - pad * 2)
    avail_h = max(1, th - pad * 2)
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crisp_resize_rgba(cropped, nw, nh, hard_alpha=True, sharpness=1.35)
    out = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    ox = (tw - nw) // 2
    oy = (th - nh) // 2 if align == "center" else th - pad - nh
    out.paste(resized, (ox, oy), resized)
    return out


def extract_non_magenta_rect(cell: Image.Image, inset_frac: float = 0.09) -> Image.Image:
    """Locate the inner rectangular terrain swatch inside a magenta-framed cell and inset safely."""
    rgb = cell.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    assert px is not None
    min_x, min_y, max_x, max_y = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if not is_magenta_like(r, g, b, tol=140.0):
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y
    if max_x <= min_x or max_y <= min_y:
        raise ValueError("No terrain swatch found inside cell!")
    rw = max_x - min_x + 1
    rh = max_y - min_y + 1
    ix = int(rw * inset_frac)
    iy = int(rh * inset_frac)
    return rgb.crop((min_x + ix, min_y + iy, max_x + 1 - ix, max_y + 1 - iy))


def make_seamless_patch(tex: Image.Image, size: int = 128, blend_margin: int = 20) -> Image.Image:
    """
    Create a 100% seamlessly tileable square patch via toroidal offset + cosine crossfade.
    Zero visible seam horizontally or vertically when tiled across 30x20 maps.
    """
    src = crisp_resize_rgb(tex, size, size, sharpness=1.25)
    shifted = ImageChops.offset(src, size // 2, size // 2)
    sp = src.load()
    hp = shifted.load()
    assert sp is not None and hp is not None

    out = Image.new("RGB", (size, size))
    op = out.load()
    assert op is not None

    # Smooth weight: 0 at outer edge (uses shifted center!), 1 inside safe middle (uses src!)
    def edge_w(coord: int) -> float:
        d = min(coord, size - 1 - coord)
        if d >= blend_margin:
            return 1.0
        t = d / float(blend_margin)
        return 0.5 - 0.5 * math.cos(t * math.pi)

    for y in range(size):
        wy = edge_w(y)
        for x in range(size):
            wx = edge_w(x)
            w = wx * wy
            r1, g1, b1 = sp[x, y]
            r2, g2, b2 = hp[x, y]
            op[x, y] = (
                int(r1 * w + r2 * (1.0 - w)),
                int(g1 * w + g2 * (1.0 - w)),
                int(b1 * w + b2 * (1.0 - w)),
            )
    return out


def make_grass_edge(grass_patch: Image.Image, side: str) -> Image.Image:
    """Generate an organic 32x32 grass overhang edge strip for path transitions."""
    sample = grass_patch.crop((0, 0, 32, 32)).convert("RGBA")
    sp = sample.load()
    out = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    op = out.load()
    assert sp is not None and op is not None

    # Hand-tuned organic wave depths so edges feel rounded & tuft-y like Stardew
    wave = [
        4, 5, 6, 6, 5, 4, 3, 4, 5, 7, 7, 6, 5, 4, 3, 3,
        4, 6, 7, 6, 5, 5, 4, 3, 4, 5, 6, 5, 4, 3, 3, 4,
    ]
    shadow_col = (54, 92, 38, 120)
    outline_col = (44, 77, 30, 195)

    for i in range(32):
        depth = wave[i]
        for d in range(depth + 2):
            if side == "n":
                x, y = i, d
            elif side == "s":
                x, y = i, 31 - d
            elif side == "w":
                x, y = d, i
            else:
                x, y = 31 - d, i

            if d < depth - 1:
                op[x, y] = sp[x, y]
            elif d == depth - 1:
                op[x, y] = outline_col
            elif d == depth:
                op[x, y] = shadow_col
    return out


def make_shoreline_foam() -> Image.Image:
    """Soft animated horizontal foam edge where sand meets water."""
    out = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
    d = ImageDraw.Draw(out)
    wave = [4, 5, 6, 6, 5, 4, 3, 4, 5, 6, 7, 6, 5, 4, 3, 3, 4, 5, 6, 5, 4, 4, 3, 3, 4, 5, 6, 5, 4, 4, 3, 4]
    for x in range(32):
        wy = wave[x]
        d.line([(x, 0), (x, wy - 2)], fill=(237, 209, 150, 210))
        d.point((x, wy - 1), fill=(250, 252, 255, 225))
        d.point((x, wy), fill=(182, 240, 252, 185))
        if x % 3 == 0:
            d.point((x, wy + 1), fill=(255, 255, 255, 160))
    return out


def split_cell(img: Image.Image, cols: int, rows: int, c: int, r: int) -> Image.Image:
    sw, sh = img.size
    cw = sw / cols
    ch = sh / rows
    return img.crop((int(round(c * cw)), int(round(r * ch)), int(round((c + 1) * cw)), int(round((r + 1) * ch))))


def main() -> None:
    tiles_dir = OUT_ROOT / "tiles"
    buildings_dir = OUT_ROOT / "buildings"
    nature_dir = OUT_ROOT / "nature"
    items_dir = OUT_ROOT / "items"
    for d in (tiles_dir, buildings_dir, nature_dir, items_dir):
        d.mkdir(parents=True, exist_ok=True)

    preview_sprites: list[tuple[str, Image.Image]] = []
    preview_tiles: list[tuple[str, Image.Image]] = []

    # 1. Orthographic Buildings (2x2) -> exact 2x world display
    b_sheet = Image.open(SHEET_BUILDINGS)
    for (c, r), (fname, tw, th) in {
        (0, 0): ("eatery.png", 236, 184),
        (1, 0): ("coop.png", 224, 192),
        (0, 1): ("market.png", 204, 172),
        (1, 1): ("blacksmith.png", 216, 180),
    }.items():
        im = trim_fit(split_cell(b_sheet, 2, 2, c, r), tw, th, pad=2, align="bottom")
        im.save(buildings_dir / fname, "PNG")
        preview_sprites.append((fname, im))
        print(f"Saved buildings/{fname} ({tw}x{th})")

    # 2. Ground Textures (3x2) -> Seamless 128x128 patches (4x4 grid of 32x32 frames!)
    t_sheet = Image.open(SHEET_TILES)
    grass_raw = extract_non_magenta_rect(split_cell(t_sheet, 3, 2, 0, 0), inset_frac=0.06)
    dirt_raw = extract_non_magenta_rect(split_cell(t_sheet, 3, 2, 1, 0), inset_frac=0.11)
    stone_raw = extract_non_magenta_rect(split_cell(t_sheet, 3, 2, 2, 0), inset_frac=0.05)
    tilled_raw = extract_non_magenta_rect(split_cell(t_sheet, 3, 2, 0, 1), inset_frac=0.10)
    sand_raw = extract_non_magenta_rect(split_cell(t_sheet, 3, 2, 1, 1), inset_frac=0.06)
    water_raw = extract_non_magenta_rect(split_cell(t_sheet, 3, 2, 2, 1), inset_frac=0.08)

    grass_patch = make_seamless_patch(grass_raw, 128, 18)
    grass_patch.save(tiles_dir / "grass_patch.png", "PNG")
    preview_tiles.append(("grass", grass_patch))

    # Deeper lush forest grass variant
    forest_patch = ImageEnhance.Brightness(grass_patch).enhance(0.88)
    forest_patch = ImageEnhance.Color(forest_patch).enhance(1.12)
    forest_patch.save(tiles_dir / "grass_forest_patch.png", "PNG")
    preview_tiles.append(("forest", forest_patch))

    dirt_patch = make_seamless_patch(dirt_raw, 128, 22)
    dirt_patch.save(tiles_dir / "dirt_patch.png", "PNG")
    preview_tiles.append(("dirt", dirt_patch))

    stone_patch = make_seamless_patch(stone_raw, 128, 16)
    stone_patch.save(tiles_dir / "stone_patch.png", "PNG")
    preview_tiles.append(("stone", stone_patch))

    sand_patch = make_seamless_patch(sand_raw, 128, 18)
    sand_patch.save(tiles_dir / "sand_patch.png", "PNG")
    preview_tiles.append(("sand", sand_patch))

    water_0 = make_seamless_patch(water_raw, 128, 20)
    water_0.save(tiles_dir / "water_patch_0.png", "PNG")
    water_1 = ImageChops.offset(water_0, 12, 2)
    water_1.save(tiles_dir / "water_patch_1.png", "PNG")
    preview_tiles.append(("water", water_0))

    # Tilled & Watered Soil (32x32 crisp farmland tile with subtle furrow border)
    tw, th = tilled_raw.size
    tilled_crop = tilled_raw.crop((int(tw * 0.12), int(th * 0.12), int(tw * 0.88), int(th * 0.72)))
    tilled_32 = crisp_resize_rgb(tilled_crop, 32, 32, sharpness=1.25)
    ImageDraw.Draw(tilled_32).rectangle([0, 0, 31, 31], outline=(79, 48, 24))
    tilled_32.save(tiles_dir / "tilled.png", "PNG")

    watered_32 = ImageEnhance.Brightness(tilled_32).enhance(0.60)
    watered_32 = ImageEnhance.Color(watered_32).enhance(1.18)
    ImageDraw.Draw(watered_32).rectangle([0, 0, 31, 31], outline=(46, 26, 12))
    watered_32.save(tiles_dir / "watered.png", "PNG")
    preview_sprites.append(("tilled", tilled_32.convert("RGBA")))
    preview_sprites.append(("watered", watered_32.convert("RGBA")))

    # Organic Grass Overhang Edge Transitions & Shoreline Foam
    for side in ("n", "s", "e", "w"):
        edge = make_grass_edge(grass_patch, side)
        edge.save(tiles_dir / f"edge_grass_{side}.png", "PNG")
    foam = make_shoreline_foam()
    foam.save(tiles_dir / "edge_foam_n.png", "PNG")
    print("Saved all seamless terrain patches & edge overlays.")

    # 3. Wood Floor, Fences & Props (3x2) -> exact 2x world display
    p_sheet = Image.open(SHEET_PROPS)
    wood_raw = extract_non_magenta_rect(split_cell(p_sheet, 3, 2, 0, 0), inset_frac=0.06)
    wood_patch = make_seamless_patch(wood_raw, 128, 16)
    wood_patch.save(tiles_dir / "wood_patch.png", "PNG")
    preview_tiles.append(("wood", wood_patch))

    fence_h = trim_fit(split_cell(p_sheet, 3, 2, 1, 0), 32, 32, pad=0, align="stretch_w")
    fence_h.save(tiles_dir / "fence_h.png", "PNG")
    preview_sprites.append(("fence_h", fence_h))

    fence_v = trim_fit(split_cell(p_sheet, 3, 2, 2, 0), 32, 32, pad=0, align="stretch_h")
    fence_v.save(tiles_dir / "fence_v.png", "PNG")
    preview_sprites.append(("fence_v", fence_v))

    prop_table = trim_fit(split_cell(p_sheet, 3, 2, 0, 1), 92, 68, pad=2, align="bottom")
    prop_table.save(nature_dir / "prop_table.png", "PNG")
    preview_sprites.append(("prop_table", prop_table))

    prop_bed = trim_fit(split_cell(p_sheet, 3, 2, 1, 1), 52, 60, pad=2, align="bottom")
    prop_bed.save(nature_dir / "prop_bed.png", "PNG")
    preview_sprites.append(("prop_bed", prop_bed))

    hw_cell = split_cell(p_sheet, 3, 2, 2, 1)
    prop_hw = trim_fit(hw_cell, 56, 52, pad=2, align="bottom")
    prop_hw.save(nature_dir / "prop_hardwood.png", "PNG")
    item_hw = trim_fit(hw_cell, 64, 64, pad=4, align="center")
    item_hw.save(items_dir / "hardwood.png", "PNG")
    preview_sprites.append(("hardwood", item_hw))
    print("Saved wood_patch, fences, table, bed, and hardwood.")

    # 4. Pantry & Iron Scrap Icons (3x2)
    pan_sheet = Image.open(SHEET_PANTRY)
    for (c, r), fname in {
        (0, 0): "soy_sauce.png",
        (1, 0): "vinegar.png",
        (2, 0): "cooking_oil.png",
        (0, 1): "lumpia_wrapper.png",
        (1, 1): "shaved_ice.png",
        (2, 1): "iron_scrap.png",
    }.items():
        im = trim_fit(split_cell(pan_sheet, 3, 2, c, r), 64, 64, pad=4, align="center")
        im.save(items_dir / fname, "PNG")
        preview_sprites.append((fname, im))
        print(f"Saved items/{fname}")

    # 5. Ranch / Forage / River Icons (3x2)
    ranch_sheet = Image.open(SHEET_RANCH)
    for (c, r), fname in {
        (0, 0): "animal_feed.png",
        (1, 0): "bamboo.png",
        (2, 0): "river_clam.png",
        (0, 1): "crab_meat.png",
        (1, 1): "crab_shell.png",
        (2, 1): "river_ore.png",
    }.items():
        im = trim_fit(split_cell(ranch_sheet, 3, 2, c, r), 64, 64, pad=4, align="center")
        im.save(items_dir / fname, "PNG")
        preview_sprites.append((fname, im))
        print(f"Saved items/{fname}")

    # Build Visual Verification Sheet (Top: 2x2 repeated terrain swatches; Bottom: checkerboard sprites)
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    board = Image.new("RGBA", (1120, 660), (225, 225, 225, 255))
    draw = ImageDraw.Draw(board)

    # Row 1: 2x2 tiled terrain swatches (proving seamless wrap!)
    tx = 16
    for lbl, patch in preview_tiles:
        tiled = Image.new("RGB", (128, 128))
        p_half = patch.resize((64, 64), Image.Resampling.LANCZOS)
        for dy in (0, 64):
            for dx in (0, 64):
                tiled.paste(p_half, (dx, dy))
        board.paste(tiled, (tx, 16))
        draw.rectangle([tx, 144, tx + 128, 164], fill=(44, 27, 18, 230))
        draw.text((tx + 6, 148), f"{lbl.upper()} (2x2)", fill=(251, 243, 226, 255))
        tx += 148

    # Checkerboard area for extracted sprites
    cy0 = 180
    sq = 16
    for y in range(cy0, 660, sq):
        for x in range(0, 1120, sq):
            col = (238, 238, 238, 255) if ((x // sq) + (y // sq)) % 2 == 0 else (200, 200, 200, 255)
            draw.rectangle([x, y, x + sq - 1, y + sq - 1], fill=col)

    cols = 7
    cw, ch = 152, 152
    for i, (lbl, im) in enumerate(preview_sprites):
        c = i % cols
        r = i // cols
        bx = 24 + c * cw
        by = cy0 + 12 + r * ch
        thumb = im.copy()
        thumb.thumbnail((124, 112), Image.Resampling.LANCZOS)
        board.alpha_composite(thumb, (bx + (136 - thumb.width) // 2, by + (116 - thumb.height) // 2))
        draw.rectangle([bx, by + 118, bx + 136, by + 138], fill=(44, 27, 18, 225))
        draw.text((bx + 6, by + 122), lbl.replace(".png", "")[:16], fill=(251, 243, 226, 255))

    board.convert("RGB").save(PREVIEW_PATH, "PNG")
    print(f"Saved preview sheet to {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
