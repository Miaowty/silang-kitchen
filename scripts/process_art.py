#!/usr/bin/env python3
"""
Process Nano Banana generated sprite sheets into crisp, transparent PNG assets
for Silang Kitchen, plus build a checkerboard contact sheet for inspection.
"""
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw
from pixel_utils import crisp_resize_rgb, crisp_resize_rgba

ARTIFACT_DIR = Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16")
OUT_ROOT = Path("/home/antigravity/silang-kitchen/public/assets")
PREVIEW_PATH = ARTIFACT_DIR / "scratch" / "asset_preview.png"


def find_latest(prefix: str) -> Path:
    matches = sorted(ARTIFACT_DIR.glob(f"{prefix}_*.jpg")) + sorted(ARTIFACT_DIR.glob(f"{prefix}_*.png"))
    if not matches:
        raise FileNotFoundError(f"No generated image found for prefix '{prefix}'")
    return matches[-1]


def is_magenta_like(r: int, g: int, b: int, tol: float = 115.0) -> bool:
    """Detect pure/JPEG-compressed #FF00FF magenta background pixels safely."""
    # Never remove warm reds/oranges/browns/skins where b is lower than r or g is moderate
    # Pure magenta has high R, very low G, high B.
    dist_ff00ff = ((255 - r) ** 2 + g ** 2 + (255 - b) ** 2) ** 0.5
    if dist_ff00ff <= tol:
        return True
    if r >= 165 and b >= 165 and g <= 95 and abs(r - b) <= 85:
        return True
    return False


def remove_magenta_bg(img: Image.Image) -> Image.Image:
    """Remove outer + enclosed pure-magenta background and despill fringe edges."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    assert px is not None

    # Pass 1: border-seeded flood fill for soft magenta tolerance
    bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        r, g, b, _ = px[x, y]
        if not bg[y][x] and is_magenta_like(r, g, b, tol=145.0):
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
                if is_magenta_like(r, g, b, tol=145.0):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Pass 2: remove enclosed pure-magenta holes (e.g., watering can handle, notice board, crab claws)
    for y in range(h):
        for x in range(w):
            if not bg[y][x]:
                r, g, b, _ = px[x, y]
                if r >= 190 and b >= 190 and g <= 65:
                    bg[y][x] = True

    # Apply transparency
    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                r, g, b, _ = px[x, y]
                px[x, y] = (0, 0, 0, 0)

    # Pass 3: despill and remove tiny pinkish fringe halo next to transparent pixels
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            near_transparent = False
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0:
                    near_transparent = True
                    break
            if near_transparent:
                # Clear bright pink/magenta JPEG fringe
                if r >= 135 and b >= 125 and g <= 115 and (r + b) > g * 3.1:
                    px[x, y] = (0, 0, 0, 0)
                elif r > g + 30 and b > g + 30:
                    # Despill toward neutral/dark outline
                    new_b = min(b, int(g * 1.15 + 18))
                    new_r = min(r, int(max(g * 1.15 + 18, new_b)))
                    px[x, y] = (new_r, g, new_b, a)

    return rgba


def trim_and_fit(cell: Image.Image, target_w: int, target_h: int, pad: int = 2, resample=Image.Resampling.NEAREST) -> Image.Image:
    cleaned = remove_magenta_bg(cell)
    w, h = cleaned.size
    px = cleaned.load()
    assert px is not None

    # Ignore isolated 1-2px specks by requiring row/col >= 2 opaque pixels
    min_x, min_y, max_x, max_y = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 20:
                if x < min_x:
                    min_x = x
                if x > max_x:
                    max_x = x
                if y < min_y:
                    min_y = y
                if y > max_y:
                    max_y = y

    if max_x < min_x or max_y < min_y:
        raise ValueError("Cell is completely empty after background removal!")

    cropped = cleaned.crop((min_x, min_y, max_x + 1, max_y + 1))
    cw, ch = cropped.size
    avail_w = max(1, target_w - pad * 2)
    avail_h = max(1, target_h - pad * 2)
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))

    resized = crisp_resize_rgba(cropped, nw, nh, hard_alpha=True, sharpness=1.35)

    # Clean tiny faint semi-transparent edges if any
    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    ox = (target_w - nw) // 2
    oy = target_h - pad - nh  # bottom-align for ground sprites
    out.paste(resized, (ox, oy), resized)
    return out


def trim_center_fit(cell: Image.Image, target_w: int, target_h: int, pad: int = 2, resample=Image.Resampling.LANCZOS) -> Image.Image:
    cleaned = remove_magenta_bg(cell)
    bbox = cleaned.getbbox()
    if bbox is None:
        raise ValueError("Cell is completely empty after background removal!")
    cropped = cleaned.crop(bbox)
    cw, ch = cropped.size
    avail_w = max(1, target_w - pad * 2)
    avail_h = max(1, target_h - pad * 2)
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crisp_resize_rgba(cropped, nw, nh, hard_alpha=True, sharpness=1.35)
    out = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    ox = (target_w - nw) // 2
    oy = (target_h - nh) // 2
    out.paste(resized, (ox, oy), resized)
    return out


def extract_sheet(
    sheet_prefix: str,
    cols: int,
    rows: int,
    outputs: list[tuple[int, int, str, int, int, bool]],
    preview_items: list[tuple[str, Path]],
) -> None:
    """outputs entries: (col, row, relative_out_path, width, height, center_align)"""
    src_path = find_latest(sheet_prefix)
    sheet = Image.open(src_path).convert("RGBA")
    sw, sh = sheet.size
    cell_w = sw / cols
    cell_h = sh / rows

    for c, r, rel_path, tw, th, center_align in outputs:
        x0 = int(round(c * cell_w))
        y0 = int(round(r * cell_h))
        x1 = int(round((c + 1) * cell_w))
        y1 = int(round((r + 1) * cell_h))
        cell = sheet.crop((x0, y0, x1, y1))

        out_path = OUT_ROOT / rel_path
        out_path.parent.mkdir(parents=True, exist_ok=True)
        if center_align:
            result = trim_center_fit(cell, tw, th, pad=4)
        else:
            result = trim_and_fit(cell, tw, th, pad=2)
        result.save(out_path, "PNG")
        preview_items.append((rel_path, out_path))
        print(f"Saved {rel_path} ({tw}x{th})")


def main() -> None:
    OUT_ROOT.mkdir(parents=True, exist_ok=True)
    preview_items: list[tuple[str, Path]] = []

    # 1. Title Background & PWA Icons
    title_src = find_latest("title_bg")
    title_img = Image.open(title_src).convert("RGB")
    title_resized = crisp_resize_rgb(title_img, 960, 540, sharpness=1.15)
    title_resized.save(OUT_ROOT / "title_bg.png", "PNG")
    print("Saved title_bg.png (960x540)")

    # Square center crop for PWA icons focusing on the eatery
    tw, th = title_img.size
    sq = min(tw, th)
    sx = int((tw - sq) * 0.25)
    icon_crop = title_img.crop((sx, 0, sx + sq, sq))
    icon_crop.resize((512, 512), Image.Resampling.LANCZOS).save(OUT_ROOT / "icon-512.png", "PNG")
    icon_crop.resize((192, 192), Image.Resampling.LANCZOS).save(OUT_ROOT / "icon-192.png", "PNG")
    print("Saved icon-192.png & icon-512.png")

    # 2. Dishes (3x2) -> 96x96 crisp icons
    extract_sheet("dishes_sheet", 3, 2, [
        (0, 0, "dishes/chicken_adobo.png", 96, 96, True),
        (1, 0, "dishes/pork_sinigang.png", 96, 96, True),
        (2, 0, "dishes/lumpiang_shanghai.png", 96, 96, True),
        (0, 1, "dishes/sizzling_sisig.png", 96, 96, True),
        (1, 1, "dishes/halo_halo.png", 96, 96, True),
        (2, 1, "dishes/lechon_kawali.png", 96, 96, True),
    ], preview_items)

    # 3. Portraits (3x2) -> 128x128 bust portraits
    extract_sheet("portraits_sheet", 3, 2, [
        (0, 0, "portraits/chef.png", 128, 128, False),
        (1, 0, "portraits/vendor.png", 128, 128, False),
        (2, 0, "portraits/blacksmith.png", 128, 128, False),
        (0, 1, "portraits/mayor.png", 128, 128, False),
        (1, 1, "portraits/critic.png", 128, 128, False),
        (2, 1, "portraits/grandma.png", 128, 128, False),
    ], preview_items)

    # 4. Chef Sprites (2x2) -> 56x56 bottom-aligned (exact 2x world display)
    extract_sheet("chef_sprites", 2, 2, [
        (0, 0, "sprites/chef_down_0.png", 56, 56, False),
        (1, 0, "sprites/chef_down_1.png", 56, 56, False),
        (0, 1, "sprites/chef_up.png", 56, 56, False),
        (1, 1, "sprites/chef_right.png", 56, 56, False),
    ], preview_items)

    # 5. Animals (3x2) -> exact 2x world display bottom-aligned
    extract_sheet("animals_sheet", 3, 2, [
        (0, 0, "sprites/chicken.png", 44, 44, False),
        (1, 0, "sprites/pig.png", 52, 52, False),
        (2, 0, "sprites/goat.png", 52, 52, False),
        (0, 1, "sprites/wild_boar.png", 60, 60, False),
        (1, 1, "sprites/jungle_fowl.png", 50, 50, False),
        (2, 1, "sprites/river_crab.png", 50, 50, False),
    ], preview_items)

    # 6. Buildings (2x2) — owned by import_gemini_uploads.py (front-facing orthographic sheets)

    # 7. Nature & Props (3x2) -> exact 2x world display
    extract_sheet("nature_sheet", 3, 2, [
        (0, 0, "nature/palm_tree.png", 100, 120, False),
        (1, 0, "nature/tamarind_tree.png", 112, 120, False),
        (2, 0, "nature/bamboo_clump.png", 88, 108, False),
        (0, 1, "nature/iron_ore.png", 56, 52, False),
        (1, 1, "nature/farm_well.png", 104, 112, False),
        (2, 1, "nature/notice_board.png", 88, 88, False),
    ], preview_items)

    # 8. NPCs (3x2) -> 88x88 bottom-aligned (exact 2x world display for 44x44)
    extract_sheet("npcs_sheet", 3, 2, [
        (0, 0, "sprites/npc_vendor.png", 88, 88, False),
        (1, 0, "sprites/npc_blacksmith.png", 88, 88, False),
        (2, 0, "sprites/npc_mayor.png", 88, 88, False),
        (0, 1, "sprites/npc_critic.png", 88, 88, False),
        (1, 1, "sprites/npc_woman.png", 88, 88, False),
        (2, 1, "sprites/npc_man.png", 88, 88, False),
    ], preview_items)

    # 9. Ingredients A (3x2) -> 64x64 icons
    extract_sheet("ingredients_a", 3, 2, [
        (0, 0, "items/garlic.png", 64, 64, True),
        (1, 0, "items/water_spinach.png", 64, 64, True),
        (2, 0, "items/onion.png", 64, 64, True),
        (0, 1, "items/chili_pepper.png", 64, 64, True),
        (1, 1, "items/sweet_yam.png", 64, 64, True),
        (2, 1, "items/calamansi.png", 64, 64, True),
    ], preview_items)

    # 10. Ingredients B (3x2) -> 64x64 icons
    extract_sheet("ingredients_b", 3, 2, [
        (0, 0, "items/egg.png", 64, 64, True),
        (1, 0, "items/pork.png", 64, 64, True),
        (2, 0, "items/chicken_meat.png", 64, 64, True),
        (0, 1, "items/milk.png", 64, 64, True),
        (1, 1, "items/tamarind.png", 64, 64, True),
        (2, 1, "items/coconut.png", 64, 64, True),
    ], preview_items)

    # 11. Tools & Stove (3x2) -> 64x64 icons, stove 80x80 (exact 2x world display)
    extract_sheet("tools_props_sheet", 3, 2, [
        (0, 0, "items/tool_hoe.png", 64, 64, True),
        (1, 0, "items/tool_water.png", 64, 64, True),
        (2, 0, "items/weapon_spear.png", 64, 64, True),
        (0, 1, "items/weapon_machete.png", 64, 64, True),
        (1, 1, "items/weapon_cleaver.png", 64, 64, True),
        (2, 1, "nature/stove_clay.png", 80, 80, False),
    ], preview_items)

    # Build visual checkerboard contact sheet
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    cols = 8
    tile_w, tile_h = 128, 128
    rows = (len(preview_items) + cols - 1) // cols
    board = Image.new("RGBA", (cols * tile_w, rows * tile_h), (210, 210, 210, 255))
    draw = ImageDraw.Draw(board)

    # Draw subtle gray checkerboard
    sq_size = 16
    for y in range(0, rows * tile_h, sq_size):
        for x in range(0, cols * tile_w, sq_size):
            if ((x // sq_size) + (y // sq_size)) % 2 == 0:
                draw.rectangle([x, y, x + sq_size - 1, y + sq_size - 1], fill=(235, 235, 235, 255))
            else:
                draw.rectangle([x, y, x + sq_size - 1, y + sq_size - 1], fill=(195, 195, 195, 255))

    for i, (label, path) in enumerate(preview_items):
        c = i % cols
        r = i // cols
        bx = c * tile_w
        by = r * tile_h
        im = Image.open(path).convert("RGBA")
        im.thumbnail((104, 96), Image.Resampling.LANCZOS)
        ox = bx + (tile_w - im.width) // 2
        oy = by + 6 + (96 - im.height) // 2
        board.alpha_composite(im, (ox, oy))
        short_lbl = label.split("/")[-1].replace(".png", "")[:16]
        draw.rectangle([bx, by + tile_h - 20, bx + tile_w, by + tile_h], fill=(44, 27, 18, 220))
        draw.text((bx + 6, by + tile_h - 16), short_lbl, fill=(251, 243, 226, 255))

    board.convert("RGB").save(PREVIEW_PATH, "PNG")
    print(f"Saved preview contact sheet to {PREVIEW_PATH} ({len(preview_items)} sprites)")


if __name__ == "__main__":
    main()
