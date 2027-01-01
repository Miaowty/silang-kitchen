#!/usr/bin/env python3
"""Extract the 6 Karinderya interior sprites from Prompt 9 upload."""
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw
from pixel_utils import crisp_resize_rgb, crisp_resize_rgba

SHEET = Path("/home/antigravity/upload/8b6b29a9-c65c-4f64-9539-49f5759cae5e/photo-1.jpg")
OUT_DIR = Path("/home/antigravity/silang-kitchen/public/assets/decor")
PREVIEW_PATH = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16/scratch/interior_preview.png"
)


def is_magenta_like(r: int, g: int, b: int, tol: float = 135.0) -> bool:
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

    # Despill fringe carefully (keep chalkboard doodles & warm rug colors intact!)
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
                if r >= 145 and b >= 140 and g <= 110 and (r + b) > g * 3.1:
                    px[x, y] = (0, 0, 0, 0)
                elif b > g + 35 and r > g + 35:
                    nb = min(b, int(g * 1.1 + 16))
                    nr = min(r, int(max(g * 1.1 + 16, nb)))
                    px[x, y] = (nr, g, nb, a)
    return rgba


def split_cell(img: Image.Image, cols: int, rows: int, c: int, r: int) -> Image.Image:
    sw, sh = img.size
    cw, ch = sw / cols, sh / rows
    return img.crop((int(round(c * cw)), int(round(r * ch)), int(round((c + 1) * cw)), int(round((r + 1) * ch))))


def trim_fit(cell: Image.Image, tw: int, th: int, pad: int = 2, align: str = "bottom") -> Image.Image:
    cleaned = remove_magenta_bg(cell)
    bbox = cleaned.getbbox()
    if bbox is None:
        raise ValueError("Empty cell!")
    cropped = cleaned.crop(bbox)
    cw, ch = cropped.size
    scale = min(max(1, tw - pad * 2) / cw, max(1, th - pad * 2) / ch)
    nw, nh = max(1, int(round(cw * scale))), max(1, int(round(ch * scale)))
    resized = crisp_resize_rgba(cropped, nw, nh, hard_alpha=True, sharpness=1.35)
    out = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    ox = (tw - nw) // 2
    oy = (th - nh) // 2 if align == "center" else th - pad - nh
    out.paste(resized, (ox, oy), resized)
    return out


def extract_wall_panel(cell: Image.Image, tw: int = 128, th: int = 128) -> Image.Image:
    rgb = cell.convert("RGB")
    w, h = rgb.size
    px = rgb.load()
    assert px is not None
    min_x, min_y, max_x, max_y = w, h, -1, -1
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if not is_magenta_like(r, g, b, tol=145.0):
                min_x, max_x = min(min_x, x), max(max_x, x)
                min_y, max_y = min(min_y, y), max(max_y, y)
    # Inset 2px to strip any magenta anti-aliasing
    cropped = rgb.crop((min_x + 2, min_y + 2, max_x - 1, max_y - 1))
    return crisp_resize_rgb(cropped, tw, th, sharpness=1.25).convert("RGBA")


def clean_glass_tint(img: Image.Image) -> Image.Image:
    """Replace translucent pinkish/magenta tint behind the glass cabinet panes with soft neutral glass."""
    px = img.load()
    assert px is not None
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            # Detect pinkish/lilac glass reflection caused by #FF00FF bleeding through glass
            if r > g + 22 and b > g + 22 and r >= 145 and b >= 140:
                lum = int(0.35 * r + 0.50 * g + 0.15 * b)
                px[x, y] = (min(242, lum + 24), min(244, lum + 26), min(240, lum + 20), 215)
    return img


def clean_plant_gaps(img: Image.Image) -> Image.Image:
    """Remove tiny trapped magenta pixels nestled between upper palm leaflets."""
    px = img.load()
    assert px is not None
    w, h = img.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if r >= 135 and b >= 135 and g <= 115 and abs(r - b) <= 80 and (r + b) > g * 2.7:
                px[x, y] = (0, 0, 0, 0)
            elif r > g + 28 and b > g + 28 and y < int(h * 0.7):
                # Despill purplish edge on green leaves
                px[x, y] = (min(r, g + 10), g, min(b, g + 10), a)
    return img


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    sheet = Image.open(SHEET)
    items: list[tuple[str, Image.Image]] = []

    wall = extract_wall_panel(split_cell(sheet, 3, 2, 0, 0), 128, 128)
    wall.save(OUT_DIR / "wall_panel.png", "PNG")
    items.append(("wall_panel", wall))
    print("Saved decor/wall_panel.png (128x128)")

    for (c, r), (fname, tw, th, align) in {
        (1, 0): ("turo_display.png", 132, 100, "bottom"),
        (2, 0): ("spice_rack.png", 108, 88, "center"),
        (0, 1): ("chalkboard.png", 108, 88, "center"),
        (1, 1): ("banig_rug.png", 112, 72, "center"),
        (2, 1): ("indoor_plant.png", 68, 92, "bottom"),
    }.items():
        im = trim_fit(split_cell(sheet, 3, 2, c, r), tw, th, pad=2, align=align)
        if fname == "turo_display.png":
            im = clean_glass_tint(im)
        elif fname == "indoor_plant.png":
            im = clean_plant_gaps(im)
        im.save(OUT_DIR / fname, "PNG")
        items.append((fname.replace(".png", ""), im))
        print(f"Saved decor/{fname} ({tw}x{th})")

    board = Image.new("RGBA", (900, 160), (225, 225, 225, 255))
    d = ImageDraw.Draw(board)
    for y in range(0, 160, 16):
        for x in range(0, 900, 16):
            d.rectangle([x, y, x + 15, y + 15], fill=(238, 238, 238, 255) if ((x // 16) + (y // 16)) % 2 == 0 else (200, 200, 200, 255))
    for i, (lbl, im) in enumerate(items):
        bx = 16 + i * 145
        th = im.copy()
        th.thumbnail((126, 112), Image.Resampling.LANCZOS)
        board.alpha_composite(th, (bx + (130 - th.width) // 2, 10 + (112 - th.height) // 2))
        d.rectangle([bx, 128, bx + 130, 148], fill=(44, 27, 18, 225))
        d.text((bx + 6, 132), lbl[:18], fill=(251, 243, 226, 255))
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    board.convert("RGB").save(PREVIEW_PATH, "PNG")
    print(f"Saved preview to {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
