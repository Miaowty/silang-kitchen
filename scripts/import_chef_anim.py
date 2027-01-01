#!/usr/bin/env python3
"""
Extract the 4x3 (12-frame) Chef 4-direction walk-cycle sheet using automatic
row/column non-transparent projection (handles generous outer magenta margins)
and pack it into a perfectly baseline-aligned 192x144 spritesheet (48x48 per frame)
at public/assets/sprites/chef_sheet.png.
"""
from collections import deque
from pathlib import Path
import shutil
from PIL import Image, ImageDraw
from pixel_utils import crisp_resize_rgba

SRC = Path("/home/antigravity/upload/467790f0-d722-43a5-9995-d45e43673cdb/photo-1.jpg")
OUT_SHEET = Path("/home/antigravity/silang-kitchen/public/assets/sprites/chef_sheet.png")
PREVIEW_PATH = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16/scratch/chef_sheet_preview.png"
)


def is_magenta(r: int, g: int, b: int, tol: float = 140.0) -> bool:
    if g >= 115 and b < 200:
        return False
    dist = ((255 - r) ** 2 + g ** 2 + (255 - b) ** 2) ** 0.5
    if dist <= tol:
        return True
    return r >= 165 and b >= 165 and g <= 95 and abs(r - b) <= 85


def remove_magenta(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    assert px is not None
    bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        r, g, b, _ = px[x, y]
        if not bg[y][x] and is_magenta(r, g, b, tol=155.0):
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
                if is_magenta(r, g, b, tol=155.0):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    for y in range(h):
        for x in range(w):
            if bg[y][x] or (px[x, y][0] >= 190 and px[x, y][2] >= 190 and px[x, y][1] <= 70):
                px[x, y] = (0, 0, 0, 0)

    # Despill fringe
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            near_t = any(
                0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
            )
            if near_t:
                if r >= 140 and b >= 135 and g <= 110 and (r + b) > g * 3.1:
                    px[x, y] = (0, 0, 0, 0)
                elif r > g + 35 and b > g + 35:
                    nb = min(b, int(g * 1.1 + 16))
                    nr = min(r, int(max(g * 1.1 + 16, nb)))
                    px[x, y] = (nr, g, nb, a)
    return rgba


def find_spans(counts: list[int], min_px: int = 12) -> list[tuple[int, int]]:
    spans: list[tuple[int, int]] = []
    start: int | None = None
    for i, c in enumerate(counts):
        if c > 3 and start is None:
            start = i
        elif c <= 3 and start is not None:
            if i - start >= min_px:
                spans.append((start, i))
            start = None
    if start is not None and len(counts) - start >= min_px:
        spans.append((start, len(counts)))
    return spans


def main() -> None:
    cleaned = remove_magenta(Image.open(SRC))
    w, h = cleaned.size
    px = cleaned.load()
    assert px is not None

    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 20) for y in range(h)]
    row_spans = find_spans(row_counts, min_px=40)
    if len(row_spans) != 3:
        raise RuntimeError(f"Expected 3 rows, found {len(row_spans)}: {row_spans}")

    # Collect tight bounding box for each of the 12 sprites
    crops: list[Image.Image] = []
    max_w, max_h = 0, 0
    for r_idx, (y0, y1) in enumerate(row_spans):
        col_counts = [sum(1 for y in range(y0, y1) if px[x, y][3] > 20) for x in range(w)]
        col_spans = find_spans(col_counts, min_px=25)
        if len(col_spans) != 4:
            raise RuntimeError(f"Row {r_idx}: expected 4 cols, found {len(col_spans)}: {col_spans}")
        for x0, x1 in col_spans:
            sub = cleaned.crop((x0, y0, x1, y1))
            bbox = sub.getbbox()
            assert bbox is not None
            tight = sub.crop(bbox)
            crops.append(tight)
            max_w = max(max_w, tight.width)
            max_h = max(max_h, tight.height)

    # Normalize ALL 12 frames using ONE uniform scale factor so hat height never jumps!
    frame_size = 88
    pad = 2
    uniform_scale = min((frame_size - pad * 2) / max_w, (frame_size - pad * 2) / max_h)

    sheet = Image.new("RGBA", (frame_size * 4, frame_size * 3), (0, 0, 0, 0))
    for idx, tight in enumerate(crops):
        c = idx % 4
        r = idx // 4
        nw = max(1, int(round(tight.width * uniform_scale)))
        nh = max(1, int(round(tight.height * uniform_scale)))
        resized = crisp_resize_rgba(tight, nw, nh, hard_alpha=True, sharpness=1.35)
        ox = c * frame_size + (frame_size - nw) // 2
        oy = r * frame_size + (frame_size - pad - nh)  # uniform foot baseline!
        sheet.paste(resized, (ox, oy), resized)

    OUT_SHEET.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT_SHEET, "PNG")
    print(f"Saved {OUT_SHEET} ({sheet.width}x{sheet.height}, 12 frames @ {frame_size}x{frame_size})")

    # Preview on checkerboard at 3x scale
    pw, ph = sheet.width * 3, sheet.height * 3
    board = Image.new("RGBA", (pw, ph), (225, 225, 225, 255))
    d = ImageDraw.Draw(board)
    for y in range(0, ph, 16):
        for x in range(0, pw, 16):
            col = (240, 240, 240, 255) if ((x // 16) + (y // 16)) % 2 == 0 else (202, 202, 202, 255)
            d.rectangle([x, y, x + 15, y + 15], fill=col)
    board.alpha_composite(sheet.resize((pw, ph), Image.Resampling.NEAREST), (0, 0))
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    board.convert("RGB").save(PREVIEW_PATH, "PNG")
    artifact_preview = Path(
        "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16/screenshots/chef_sheet_preview.png"
    )
    artifact_preview.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(PREVIEW_PATH, artifact_preview)
    print(f"Saved preview to {PREVIEW_PATH} and {artifact_preview}")


if __name__ == "__main__":
    main()
