#!/usr/bin/env python3
"""
Slice and pack all 7 4x4 (16-frame) character spritesheets (88x88 per frame, 352x352 total):
- Appends Row 3 (seated front/nod/side/eating) to existing chef_sheet.png (preserving rows 0..2).
- Extracts 4x4 walk + seated sheets for vendor, blacksmith, mayor, critic, woman, and man.
- Applies magenta flood-fill removal, despill, warm-umber outline harmonization, and uniform
  head/height scaling matching the Chef's standing proportions.
"""
from collections import deque
from pathlib import Path
import shutil
from PIL import Image, ImageDraw
from pixel_utils import crisp_resize_rgba

ART = Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16")
OUT_DIR = Path("/home/antigravity/silang-kitchen/public/assets/sprites")
PREVIEW_TMP = Path("/tmp/all_npc_sheets_preview.png")
PREVIEW_ART = ART / "screenshots" / "npc_sheets_preview.png"

WARM_UMBER = (43, 24, 16)
FRAME_SIZE = 88
PAD = 2

CHEF_SEATED_SRC = ART / "chef_seated_row_1798727913265.jpg"
NPC_SOURCES = {
    "vendor": ART / "npc_vendor_anim_1798727918249.jpg",
    "blacksmith": ART / "npc_blacksmith_anim_1798727916874.jpg",
    "mayor": ART / "npc_mayor_anim_1798727919640.jpg",
    "critic": ART / "npc_critic_anim_1798728027690.jpg",
    "woman": ART / "npc_woman_anim_1798728108181.jpg",
    "man": ART / "npc_man_anim_1798728027660.jpg",
}


def is_magenta(r: int, g: int, b: int, tol: float = 155.0) -> bool:
    if g >= 115 and b < 200:
        return False
    dist = ((255 - r) ** 2 + g ** 2 + (255 - b) ** 2) ** 0.5
    if dist <= tol:
        return True
    return r >= 165 and b >= 165 and g <= 95 and abs(r - b) <= 85


def remove_magenta_and_harmonize(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    assert px is not None
    bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        r, g, b, _ = px[x, y]
        if not bg[y][x] and is_magenta(r, g, b):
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
                if is_magenta(r, g, b):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    for y in range(h):
        for x in range(w):
            r, g, b, _ = px[x, y]
            if bg[y][x] or (r >= 190 and b >= 190 and g <= 70):
                px[x, y] = (0, 0, 0, 0)

    # Despill edges & gently warm near-black outlines toward warm umber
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
                if r >= 135 and b >= 130 and g <= 115 and (r + b) > g * 3.0:
                    px[x, y] = (0, 0, 0, 0)
                    continue
                elif r > g + 30 and b > g + 30:
                    nb = min(b, int(g * 1.1 + 14))
                    nr = min(r, int(max(g * 1.1 + 14, nb)))
                    r, b = nr, nb
            if r < 48 and g < 48 and b < 48:
                r = int(r * 0.55 + WARM_UMBER[0] * 0.45)
                g = int(g * 0.55 + WARM_UMBER[1] * 0.45)
                b = int(b * 0.55 + WARM_UMBER[2] * 0.45)
            px[x, y] = (r, g, b, 255)
    return rgba


def harmonize_final_sheet(sheet: Image.Image) -> Image.Image:
    rgba = sheet.convert("RGBA")
    px = rgba.load()
    assert px is not None
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 150:
                px[x, y] = (0, 0, 0, 0)
            else:
                if r < 48 and g < 48 and b < 48:
                    r = int(r * 0.55 + WARM_UMBER[0] * 0.45)
                    g = int(g * 0.55 + WARM_UMBER[1] * 0.45)
                    b = int(b * 0.55 + WARM_UMBER[2] * 0.45)
                px[x, y] = (r, g, b, 255)
    return rgba


def find_spans(counts: list[int], min_px: int = 16, thresh: int = 3) -> list[tuple[int, int]]:
    spans: list[tuple[int, int]] = []
    start: int | None = None
    for i, c in enumerate(counts):
        if c > thresh and start is None:
            start = i
        elif c <= thresh and start is not None:
            if i - start >= min_px:
                spans.append((start, i))
            start = None
    if start is not None and len(counts) - start >= min_px:
        spans.append((start, len(counts)))
    return spans


def slice_grid(cleaned: Image.Image, expected_rows: int, expected_cols: int) -> list[list[Image.Image]]:
    w, h = cleaned.size
    px = cleaned.load()
    assert px is not None

    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 20) for y in range(h)]
    row_spans = find_spans(row_counts, min_px=40)
    if len(row_spans) != expected_rows:
        # Fallback: equal bands
        bh = h / expected_rows
        row_spans = [(int(r * bh), int((r + 1) * bh)) for r in range(expected_rows)]

    grid: list[list[Image.Image]] = []
    for r_idx, (y0, y1) in enumerate(row_spans):
        col_counts = [sum(1 for y in range(y0, y1) if px[x, y][3] > 20) for x in range(w)]
        col_spans = find_spans(col_counts, min_px=25)
        if len(col_spans) != expected_cols:
            bw = w / expected_cols
            col_spans = [(int(c * bw), int((c + 1) * bw)) for c in range(expected_cols)]
        row_imgs: list[Image.Image] = []
        for x0, x1 in col_spans:
            sub = cleaned.crop((x0, y0, x1, y1))
            bbox = sub.getbbox()
            if bbox is None:
                raise RuntimeError(f"Empty frame at row {r_idx}, span {x0}..{x1}")
            row_imgs.append(sub.crop(bbox))
        grid.append(row_imgs)
    return grid


def build_chef_sheet() -> Image.Image:
    chef_path = OUT_DIR / "chef_sheet.png"
    existing = Image.open(chef_path).convert("RGBA")
    # Crop strictly existing rows 0..2 (352x264) so re-running this script is idempotent!
    top_3 = existing.crop((0, 0, FRAME_SIZE * 4, FRAME_SIZE * 3))
    # Measure exact standing chef height from frame 0
    f0_bbox = top_3.crop((0, 0, FRAME_SIZE, FRAME_SIZE)).getbbox()
    assert f0_bbox is not None
    chef_stand_h = f0_bbox[3] - f0_bbox[1]

    # Slice the 1x4 seated row
    cleaned = remove_magenta_and_harmonize(Image.open(CHEF_SEATED_SRC))
    rows = slice_grid(cleaned, expected_rows=1, expected_cols=4)
    seated_imgs = rows[0]

    # Normalize seated height relative to Chef standing height (head/torso match ~86-88% of standing height)
    max_sh = max(im.height for im in seated_imgs)
    max_sw = max(im.width for im in seated_imgs)
    target_seated_h = int(round(chef_stand_h * 0.90))
    scale = min((FRAME_SIZE - PAD * 2) / max_sw, target_seated_h / max_sh)

    out = Image.new("RGBA", (FRAME_SIZE * 4, FRAME_SIZE * 4), (0, 0, 0, 0))
    out.paste(top_3, (0, 0))
    for c, tight in enumerate(seated_imgs):
        nw = max(1, int(round(tight.width * scale)))
        nh = max(1, int(round(tight.height * scale)))
        resized = crisp_resize_rgba(tight, nw, nh, hard_alpha=True, sharpness=1.3)
        ox = c * FRAME_SIZE + (FRAME_SIZE - nw) // 2
        oy = 3 * FRAME_SIZE + (FRAME_SIZE - 4 - nh)
        out.paste(resized, (ox, oy), resized)

    out = harmonize_final_sheet(out)
    out.save(chef_path, "PNG")
    print(f"Updated {chef_path} -> {out.size} (16 frames, chef_stand_h={chef_stand_h}, seated_h={target_seated_h})")
    return out


def build_npc_sheet(npc_id: str, src_path: Path) -> Image.Image:
    cleaned = remove_magenta_and_harmonize(Image.open(src_path))
    grid = slice_grid(cleaned, expected_rows=4, expected_cols=4)

    # Measure max walk bbox height across rows 0..2 and max width across ALL 16 frames
    walk_max_h = max(im.height for r in range(3) for im in grid[r])
    all_max_w = max(im.width for r in range(4) for im in grid[r])
    # Target standing height = ~82px inside 88x88 cell (exact match with chef_sheet!)
    scale = min((FRAME_SIZE - PAD * 2) / all_max_w, (FRAME_SIZE - PAD * 2 - 2) / walk_max_h)

    sheet = Image.new("RGBA", (FRAME_SIZE * 4, FRAME_SIZE * 4), (0, 0, 0, 0))
    for r in range(4):
        base_pad = 4 if r == 3 else PAD
        for c in range(4):
            tight = grid[r][c]
            nw = max(1, int(round(tight.width * scale)))
            nh = max(1, int(round(tight.height * scale)))
            resized = crisp_resize_rgba(tight, nw, nh, hard_alpha=True, sharpness=1.3)
            ox = c * FRAME_SIZE + (FRAME_SIZE - nw) // 2
            oy = r * FRAME_SIZE + (FRAME_SIZE - base_pad - nh)
            sheet.paste(resized, (ox, oy), resized)

    sheet = harmonize_final_sheet(sheet)
    out_path = OUT_DIR / f"npc_{npc_id}_sheet.png"
    sheet.save(out_path, "PNG")
    print(f"Saved {out_path} -> {sheet.size} (scale={scale:.3f})")
    return sheet


def make_contact_sheet(sheets: list[tuple[str, Image.Image]]) -> None:
    # 7 characters arranged horizontally in 2 rows (4 on top, 3 on bottom) at 0.75x preview scale
    cell = 264  # 352 * 0.75
    pad = 16
    cols = 4
    rows = 2
    cw = cols * (cell + pad) + pad
    ch = rows * (cell + 34 + pad) + pad
    canvas = Image.new("RGBA", (cw, ch), (56, 36, 22, 255))
    d = ImageDraw.Draw(canvas)

    for idx, (label, sh) in enumerate(sheets):
        gc = idx % cols
        gr = idx // cols
        x0 = pad + gc * (cell + pad)
        y0 = pad + gr * (cell + 34 + pad)
        # Alternate light grass & wood background behind each sheet to inspect alpha fringes
        d.rectangle([x0, y0 + 24, x0 + cell, y0 + 24 + cell], fill=(104, 134, 68, 255))
        d.rectangle([x0, y0 + 24 + (cell * 3) // 4, x0 + cell, y0 + 24 + cell], fill=(78, 52, 34, 255))
        # Subtle grid cell dividers
        step = cell // 4
        for i in range(1, 4):
            d.line([(x0 + i * step, y0 + 24), (x0 + i * step, y0 + 24 + cell)], fill=(255, 240, 200, 70))
            d.line([(x0, y0 + 24 + i * step), (x0 + cell, y0 + 24 + i * step)], fill=(255, 240, 200, 70))
        scaled = sh.resize((cell, cell), Image.Resampling.NEAREST)
        canvas.alpha_composite(scaled, (x0, y0 + 24))
        d.text((x0 + 4, y0 + 6), f"{label} (4x4 @ 88x88)", fill=(255, 236, 188, 255))

    canvas.convert("RGB").save(PREVIEW_TMP, "PNG")
    PREVIEW_ART.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(PREVIEW_TMP, PREVIEW_ART)
    print(f"Saved contact sheet: {PREVIEW_ART}")


def main() -> None:
    sheets: list[tuple[str, Image.Image]] = []
    sheets.append(("chef", build_chef_sheet()))
    for npc_id, src in NPC_SOURCES.items():
        sheets.append((f"npc_{npc_id}", build_npc_sheet(npc_id, src)))
    make_contact_sheet(sheets)


if __name__ == "__main__":
    main()
