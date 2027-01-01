#!/usr/bin/env python3
"""
Extract the 18 user-uploaded Gemini map decor props (3 sheets, 3x2 each) into
public/assets/decor/ with clean magenta flood-fill removal, edge despill (while
preserving warm yellow lamp glow and soft green/blue reed edges), and a contact sheet.
"""
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw
from pixel_utils import crisp_resize_rgba

SHEET_1 = Path("/home/antigravity/upload/ed41f3d4-ec38-4a42-87f6-e917e2d510a1/photo-1.jpg")
SHEET_2 = Path("/home/antigravity/upload/ed41f3d4-ec38-4a42-87f6-e917e2d510a1/photo-2.jpg")
SHEET_3 = Path("/home/antigravity/upload/ed41f3d4-ec38-4a42-87f6-e917e2d510a1/photo-3.jpg")

OUT_DIR = Path("/home/antigravity/silang-kitchen/public/assets/decor")
PREVIEW_PATH = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16/scratch/decor_preview.png"
)


def is_magenta_like(r: int, g: int, b: int, tol: float = 135.0) -> bool:
    # Never treat warm yellow/orange glow, red flowers, green foliage, or cyan water as magenta
    if g >= 115 and b < 200:
        return False
    if r >= 180 and g >= 120 and b < 140:
        return False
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
        if not bg[y][x] and is_magenta_like(r, g, b, tol=155.0):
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
                if is_magenta_like(r, g, b, tol=155.0):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Enclosed pure magenta holes (e.g., bench armrests, lamp scrollwork, fiesta poles, stool legs)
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

    # Gentle despill along edges without harming warm gold/yellow lamp glow or crimson petals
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
                # Clear pinkish JPEG compression fringe only when B is notably high relative to G
                if r >= 140 and b >= 135 and g <= 110 and (r + b) > g * 3.1:
                    px[x, y] = (0, 0, 0, 0)
                elif b > g + 35 and r > g + 35:
                    nb = min(b, int(g * 1.1 + 16))
                    nr = min(r, int(max(g * 1.1 + 16, nb)))
                    px[x, y] = (nr, g, nb, a)

    return rgba


def split_cell(img: Image.Image, cols: int, rows: int, c: int, r: int) -> Image.Image:
    sw, sh = img.size
    cw = sw / cols
    ch = sh / rows
    return img.crop((int(round(c * cw)), int(round(r * ch)), int(round((c + 1) * cw)), int(round((r + 1) * ch))))


def trim_bottom_fit(cell: Image.Image, tw: int, th: int, pad: int = 2) -> Image.Image:
    cleaned = remove_magenta_bg(cell)
    bbox = cleaned.getbbox()
    if bbox is None:
        raise ValueError("Empty decor cell after background removal!")
    cropped = cleaned.crop(bbox)
    cw, ch = cropped.size
    avail_w = max(1, tw - pad * 2)
    avail_h = max(1, th - pad * 2)
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crisp_resize_rgba(cropped, nw, nh, hard_alpha=True, sharpness=1.35)
    out = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    ox = (tw - nw) // 2
    oy = th - pad - nh
    out.paste(resized, (ox, oy), resized)
    return out


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    items: list[tuple[str, Image.Image]] = []

    specs = [
        (SHEET_1, (0, 0), "banana_plant.png", 72, 92),
        (SHEET_1, (1, 0), "hibiscus_bush.png", 56, 52),
        (SHEET_1, (2, 0), "garden_hedge.png", 68, 56),
        (SHEET_1, (0, 1), "scarecrow.png", 60, 68),
        (SHEET_1, (1, 1), "banga_jar.png", 52, 60),
        (SHEET_1, (2, 1), "trail_sign.png", 52, 60),
        (SHEET_2, (0, 0), "lamp_post.png", 44, 80),
        (SHEET_2, (1, 0), "plaza_bench.png", 72, 52),
        (SHEET_2, (2, 0), "fiesta_arch.png", 176, 136),
        (SHEET_2, (0, 1), "plaza_fountain.png", 100, 88),
        (SHEET_2, (1, 1), "market_barrels.png", 64, 56),
        (SHEET_2, (2, 1), "marigold_pot.png", 48, 44),
        (SHEET_3, (0, 0), "fern_rock.png", 68, 56),
        (SHEET_3, (1, 0), "tree_stump.png", 60, 56),
        (SHEET_3, (2, 0), "river_dock.png", 88, 104),
        (SHEET_3, (0, 1), "reeds_lilies.png", 68, 64),
        (SHEET_3, (1, 1), "serving_counter.png", 152, 84),
        (SHEET_3, (2, 1), "dining_stool.png", 36, 40),
    ]

    cache: dict[Path, Image.Image] = {}
    for sheet_path, (c, r), fname, tw, th in specs:
        if sheet_path not in cache:
            cache[sheet_path] = Image.open(sheet_path)
        im = trim_bottom_fit(split_cell(cache[sheet_path], 3, 2, c, r), tw, th, pad=2)
        im.save(OUT_DIR / fname, "PNG")
        items.append((fname, im))
        print(f"Saved decor/{fname} ({tw}x{th})")

    # Build checkerboard preview sheet
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    cols = 6
    rows = 3
    cw, ch = 152, 148
    board = Image.new("RGBA", (cols * cw, rows * ch), (225, 225, 225, 255))
    draw = ImageDraw.Draw(board)
    sq = 16
    for y in range(0, rows * ch, sq):
        for x in range(0, cols * cw, sq):
            col = (238, 238, 238, 255) if ((x // sq) + (y // sq)) % 2 == 0 else (200, 200, 200, 255)
            draw.rectangle([x, y, x + sq - 1, y + sq - 1], fill=col)

    for i, (fname, im) in enumerate(items):
        c = i % cols
        r = i // cols
        bx = c * cw
        by = r * ch
        thumb = im.copy()
        thumb.thumbnail((128, 112), Image.Resampling.LANCZOS)
        board.alpha_composite(thumb, (bx + (cw - thumb.width) // 2, by + 6 + (112 - thumb.height) // 2))
        draw.rectangle([bx + 4, by + ch - 24, bx + cw - 4, by + ch - 4], fill=(44, 27, 18, 225))
        draw.text((bx + 10, by + ch - 20), fname.replace(".png", "")[:18], fill=(251, 243, 226, 255))

    board.convert("RGB").save(PREVIEW_PATH, "PNG")
    print(f"Saved preview to {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
