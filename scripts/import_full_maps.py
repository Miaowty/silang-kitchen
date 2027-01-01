#!/usr/bin/env python3
"""
Import the 5 unified painted Gemini maps, extract Town Plaza's fiesta arch
foreground overlay, extract the new Barn & Prep Shed buildings, and pack
the 4x3 animated Livestock & Wilds spritesheets (uniform per-row scale,
baseline-aligned feet, safe magenta removal preserving red combs/crabs).
"""
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw, ImageEnhance
from pixel_utils import crisp_resize_rgb, crisp_resize_rgba

ARTIFACT_DIR = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16"
)
UPLOAD_DIR = Path("/home/antigravity/upload/34347444-ee05-4ed9-9d31-a66f783f315a")
OUT_ROOT = Path("/home/antigravity/silang-kitchen/public/assets")
SCRATCH_DIR = ARTIFACT_DIR / "scratch" / "qa_round1"


def find_latest(prefix: str) -> Path:
    matches = sorted(ARTIFACT_DIR.glob(f"{prefix}_*.jpg")) + sorted(ARTIFACT_DIR.glob(f"{prefix}_*.png"))
    if not matches:
        raise FileNotFoundError(f"Missing generated asset for prefix '{prefix}'")
    return matches[-1]


def is_magenta_safe(r: int, g: int, b: int, tol: float = 140.0) -> bool:
    """Strictly detect #FF00FF magenta background while sparing reds, pinks, oranges, and whites."""
    # Red crab / chicken comb / chili: B is much lower than R
    if r - b > 65:
        return False
    # White/cream/light gray highlights: G is high
    if g >= 120 and b < 210:
        return False
    # Cute pink piglet body: R very high, G moderate-high (~145-190), B moderate (~145-185)
    if g >= 115 and (r - g) < 110:
        return False
    dist = ((255 - r) ** 2 + g ** 2 + (255 - b) ** 2) ** 0.5
    if dist <= tol:
        return True
    return r >= 165 and b >= 155 and g <= 95 and abs(r - b) <= 65


def remove_magenta_bg(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    assert px is not None

    bg = [[False] * w for _ in range(h)]
    q: deque[tuple[int, int]] = deque()

    def seed(x: int, y: int) -> None:
        r, g, b, _ = px[x, y]
        if not bg[y][x] and is_magenta_safe(r, g, b, tol=150.0):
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
                if is_magenta_safe(r, g, b, tol=150.0):
                    bg[ny][nx] = True
                    q.append((nx, ny))

    # Enclosed pure-magenta holes (legs, fences, gaps between limbs/tusk/rope)
    for y in range(h):
        for x in range(w):
            if not bg[y][x]:
                r, g, b, _ = px[x, y]
                if r >= 185 and b >= 175 and g <= 75 and abs(r - b) <= 65:
                    bg[y][x] = True

    for y in range(h):
        for x in range(w):
            if bg[y][x]:
                px[x, y] = (0, 0, 0, 0)

    # Edge despill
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
                if r >= 145 and b >= 135 and g <= 105 and (r + b) > g * 3.2 and (r - b) <= 65:
                    px[x, y] = (0, 0, 0, 0)
                elif b > g + 35 and r > g + 35 and (r - b) <= 55:
                    nb = min(b, int(g * 1.1 + 18))
                    nr = min(r, int(max(g * 1.1 + 18, nb)))
                    px[x, y] = (nr, g, nb, a)

    return rgba


def find_spans(counts: list[int], min_px: int = 12, thresh: int = 3) -> list[tuple[int, int]]:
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


def extract_building_pair(src: Path) -> None:
    bdir = OUT_ROOT / "buildings"
    bdir.mkdir(parents=True, exist_ok=True)
    cleaned = remove_magenta_bg(Image.open(src))
    w, h = cleaned.size
    left = cleaned.crop((0, 0, w // 2, h))
    right = cleaned.crop((w // 2, 0, w, h))

    for cell, fname, tw, th in (
        (left, "barn.png", 264, 208),
        (right, "prep_shed.png", 220, 188),
    ):
        bb = cell.getbbox()
        if bb is None:
            raise RuntimeError(f"Empty building crop for {fname}")
        tight = cell.crop(bb)
        avail_w, avail_h = tw - 4, th - 4
        scale = min(avail_w / tight.width, avail_h / tight.height)
        nw = max(1, int(round(tight.width * scale)))
        nh = max(1, int(round(tight.height * scale)))
        resized = crisp_resize_rgba(tight, nw, nh, hard_alpha=True, sharpness=1.35)
        canvas = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        ox = (tw - nw) // 2
        oy = th - 2 - nh
        canvas.paste(resized, (ox, oy), resized)
        if fname == "prep_shed.png":
            cpx = canvas.load()
            assert cpx is not None
            for yy in range(canvas.height):
                for xx in range(canvas.width):
                    r, g, b, a = cpx[xx, yy]
                    if a == 0:
                        continue
                    # Neutralize lilac/pink tint inside white chimney smoke (top-right quarter)
                    if yy < int(canvas.height * 0.35) and r > g + 14 and b > g + 14 and g >= 110:
                        lum = int(0.35 * r + 0.50 * g + 0.15 * b)
                        cpx[xx, yy] = (min(242, lum + 18), min(242, lum + 18), min(242, lum + 20), a)
                    # Clear tiny trapped magenta pixels inside lower wood side-fence slats
                    elif yy > int(canvas.height * 0.65) and (xx < 40 or xx > canvas.width - 40) and r > g + 35 and b > g + 25:
                        cpx[xx, yy] = (0, 0, 0, 0)
        canvas.save(bdir / fname, "PNG")
        print(f"Saved buildings/{fname} ({tw}x{th})")


def extract_anim_sheet_4x3(src: Path, out_path: Path, frame_size: int, preview_path: Path) -> bool:
    cleaned = remove_magenta_bg(Image.open(src))
    w, h = cleaned.size
    px = cleaned.load()
    assert px is not None

    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 20) for y in range(h)]
    row_spans = find_spans(row_counts, min_px=40, thresh=4)
    if len(row_spans) != 3:
        print(f"WARN: {src.name} expected 3 rows, got {len(row_spans)}: {row_spans}")
        return False

    rows_crops: list[list[Image.Image]] = []
    for r_idx, (y0, y1) in enumerate(row_spans):
        col_counts = [sum(1 for y in range(y0, y1) if px[x, y][3] > 20) for x in range(w)]
        col_spans = find_spans(col_counts, min_px=30, thresh=3)
        if len(col_spans) != 4:
            print(f"WARN: {src.name} row {r_idx} expected 4 cols, got {len(col_spans)}: {col_spans}")
            return False
        rc: list[Image.Image] = []
        for x0, x1 in col_spans:
            sub = cleaned.crop((x0, y0, x1, y1))
            bb = sub.getbbox()
            assert bb is not None
            rc.append(sub.crop(bb))
        rows_crops.append(rc)

    pad = 2
    sheet = Image.new("RGBA", (frame_size * 4, frame_size * 3), (0, 0, 0, 0))
    for r_idx, rc in enumerate(rows_crops):
        max_w = max(c.width for c in rc)
        max_h = max(c.height for c in rc)
        # Uniform scale per species row so silhouettes stay rock-steady across frames!
        scale = min((frame_size - pad * 2) / max_w, (frame_size - pad * 2) / max_h)
        for c_idx, tight in enumerate(rc):
            nw = max(1, int(round(tight.width * scale)))
            nh = max(1, int(round(tight.height * scale)))
            resized = crisp_resize_rgba(tight, nw, nh, hard_alpha=True, sharpness=1.35)
            ox = c_idx * frame_size + (frame_size - nw) // 2
            oy = r_idx * frame_size + (frame_size - pad - nh)
            sheet.paste(resized, (ox, oy), resized)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, "PNG")
    print(f"Saved {out_path} ({sheet.width}x{sheet.height}, 12 frames @ {frame_size}x{frame_size})")

    pw, ph = sheet.width * 3, sheet.height * 3
    board = make_checkerboard(pw, ph)
    board.alpha_composite(sheet.resize((pw, ph), Image.Resampling.NEAREST), (0, 0))
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    board.convert("RGB").save(preview_path, "PNG")
    return True


def make_checkerboard(w: int, h: int, sq: int = 16) -> Image.Image:
    board = Image.new("RGBA", (w, h), (225, 225, 225, 255))
    d = ImageDraw.Draw(board)
    for y in range(0, h, sq):
        for x in range(0, w, sq):
            col = (242, 242, 242, 255) if ((x // sq) + (y // sq)) % 2 == 0 else (200, 200, 200, 255)
            d.rectangle([x, y, x + sq - 1, y + sq - 1], fill=col)
    return board


def extract_plaza_arch_fg(plaza_map: Image.Image, out_path: Path, preview_path: Path) -> None:
    """
    Extract ONLY the colorful Fiesta Banderitas flags & cross-strings spanning
    the walkable central stone road (x:18..31, y:2..7 @ 32px/tile = 416x160).
    Zero grass blocks and zero warm-tan cobblestone specks.
    """
    x0, y0, x1, y1 = 18 * 32, 2 * 32, 31 * 32, 7 * 32
    crop = plaza_map.crop((x0, y0, x1, y1)).convert("RGBA")
    cw, ch = crop.size
    px = crop.load()
    assert px is not None

    for y in range(ch):
        for x in range(cw):
            if x < 76 or x > 316 or y < 30 or y > 118:
                px[x, y] = (0, 0, 0, 0)
                continue
            r, g, b, _ = px[x, y]
            sat = max(r, g, b) - min(r, g, b)
            lum = 0.299 * r + 0.587 * g + 0.114 * b

            # Drop warm-tan cobblestone tones explicitly
            if r > g > b and (r - b) < 75 and lum > 110:
                px[x, y] = (0, 0, 0, 0)
                continue

            is_vivid_red = r > 150 and r - g > 42 and r - b > 42
            is_vivid_blue = b > 118 and b - r > 28
            is_vivid_yellow = r > 185 and g > 145 and (r - b) > 85
            is_white_flag = lum > 218 and sat <= 20
            is_outline = lum < 92

            if is_vivid_red or is_vivid_blue or is_vivid_yellow or is_white_flag or is_outline:
                px[x, y] = (r, g, b, 255)
            else:
                px[x, y] = (0, 0, 0, 0)

    # Clean tiny stray mortar specks that lack nearby vivid flag pixels
    orig = crop.copy()
    opx = orig.load()
    assert opx is not None
    for y in range(1, ch - 1):
        for x in range(1, cw - 1):
            if opx[x, y][3] == 0:
                continue
            r, g, b, _ = opx[x, y]
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < 100:
                has_color_near = False
                for dy in range(-3, 4):
                    for dx in range(-3, 4):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < cw and 0 <= ny < ch and opx[nx, ny][3] > 0:
                            nr, ng, nb, _ = opx[nx, ny]
                            if (0.299 * nr + 0.587 * ng + 0.114 * nb) >= 100:
                                has_color_near = True
                                break
                    if has_color_near:
                        break
                if not has_color_near:
                    px[x, y] = (0, 0, 0, 0)

    crop.save(out_path, "PNG")
    print(f"Saved {out_path} ({cw}x{ch})")

    board = make_checkerboard(cw * 2, ch * 2)
    board.alpha_composite(crop.resize((cw * 2, ch * 2), Image.Resampling.NEAREST), (0, 0))
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    board.convert("RGB").save(preview_path, "PNG")


def extract_anim_sheet_5x2(src: Path, out_path: Path, frame_size: int = 52) -> Image.Image:
    """
    Extract a 5x2 (10-frame) livestock animation sheet using 2-row x 5-col projection
    (with safe equal-5-col fallback per row) and ONE uniform scale + foot baseline.
    """
    cleaned = remove_magenta_bg(Image.open(src))
    w, h = cleaned.size
    px = cleaned.load()
    assert px is not None

    row_counts = [sum(1 for x in range(w) if px[x, y][3] > 20) for y in range(h)]
    row_spans = find_spans(row_counts, min_px=40, thresh=4)
    if len(row_spans) != 2:
        row_spans = [(0, h // 2), (h // 2, h)]

    crops: list[Image.Image] = []
    for y0, y1 in row_spans:
        col_counts = [sum(1 for y in range(y0, y1) if px[x, y][3] > 20) for x in range(w)]
        col_spans = find_spans(col_counts, min_px=25, thresh=3)
        if len(col_spans) != 5:
            cw = w / 5.0
            col_spans = [(int(round(i * cw)), int(round((i + 1) * cw))) for i in range(5)]
        for x0, x1 in col_spans:
            sub = cleaned.crop((x0, y0, x1, y1))
            bb = sub.getbbox()
            if bb is None:
                raise RuntimeError(f"Empty frame in {src.name}")
            crops.append(sub.crop(bb))

    pad = 2
    max_w = max(c.width for c in crops)
    max_h = max(c.height for c in crops)
    scale = min((frame_size - pad * 2) / max_w, (frame_size - pad * 2) / max_h)

    sheet = Image.new("RGBA", (frame_size * 5, frame_size * 2), (0, 0, 0, 0))
    for idx, tight in enumerate(crops):
        c = idx % 5
        r = idx // 5
        nw = max(1, int(round(tight.width * scale)))
        nh = max(1, int(round(tight.height * scale)))
        resized = crisp_resize_rgba(tight, nw, nh, hard_alpha=True, sharpness=1.35)
        ox = c * frame_size + (frame_size - nw) // 2
        oy = r * frame_size + (frame_size - pad - nh)
        sheet.paste(resized, (ox, oy), resized)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, "PNG")
    print(f"Saved {out_path} ({sheet.width}x{sheet.height}, 10 frames @ {frame_size}x{frame_size})")
    return sheet


def extract_crop_fx_sheet(src: Path, out_dir: Path, preview_path: Path) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    cleaned = remove_magenta_bg(Image.open(src))
    w, h = cleaned.size
    specs = [
        ((0, 0, w // 2, h // 2), "crop_seed.png", 32, 32, "bottom"),
        ((w // 2, 0, w, h // 2), "crop_sprout.png", 32, 32, "bottom"),
        ((0, h // 2, w // 2, h), "fx_slash.png", 56, 56, "center"),
        ((w // 2, h // 2, w, h), "fx_drop.png", 12, 12, "center"),
    ]
    board = make_checkerboard(360, 110)
    ox_prev = 16
    for box, fname, tw, th, align in specs:
        sub = cleaned.crop(box)
        bb = sub.getbbox()
        if bb is None:
            raise RuntimeError(f"Empty FX crop for {fname}")
        tight = sub.crop(bb)
        pad = 1 if tw <= 16 else 2
        scale = min((tw - pad * 2) / tight.width, (th - pad * 2) / tight.height)
        nw = max(1, int(round(tight.width * scale)))
        nh = max(1, int(round(tight.height * scale)))
        resized = crisp_resize_rgba(tight, nw, nh, hard_alpha=True, sharpness=1.3)
        out = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
        ox = (tw - nw) // 2
        oy = (th - nh) // 2 if align == "center" else th - pad - nh
        out.paste(resized, (ox, oy), resized)
        out.save(out_dir / fname, "PNG")
        print(f"Saved fx/{fname} ({tw}x{th})")
        disp = out.resize((64, 64), Image.Resampling.NEAREST)
        board.alpha_composite(disp, (ox_prev, 22))
        ox_prev += 84
    preview_path.parent.mkdir(parents=True, exist_ok=True)
    board.convert("RGB").save(preview_path, "PNG")


def main() -> None:
    maps_dir = OUT_ROOT / "maps"
    maps_dir.mkdir(parents=True, exist_ok=True)
    SCRATCH_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Export all 5 unified painted maps
    farm_src = find_latest("farm_clean_map")
    plaza_src = find_latest("plaza_clean_map")
    forest_src = UPLOAD_DIR / "Gemini_Generated_Image_094460c119c5281a.jpeg"
    river_src = UPLOAD_DIR / "Gemini_Generated_Image_614674d65547f9b6.jpeg"
    interior_src = UPLOAD_DIR / "Gemini_Generated_Image_dc3dacecd6b53cbb.jpeg"

    for name, src in (("farm_map.png", farm_src), ("plaza_map.png", plaza_src)):
        im = Image.open(src).convert("RGB").resize((1536, 1024), Image.Resampling.LANCZOS)
        im = ImageEnhance.Sharpness(im).enhance(1.15)
        im.save(maps_dir / name, "PNG")
        print(f"Saved maps/{name} (1536x1024 from {Image.open(src).size})")

    for name, src, size in (
        ("forest_map.png", forest_src, (1536, 1024)),
        ("river_map.png", river_src, (1536, 1024)),
        ("interior_map.png", interior_src, (960, 540)),
    ):
        im = crisp_resize_rgb(Image.open(src), size[0], size[1], sharpness=1.18)
        im.save(maps_dir / name, "PNG")
        print(f"Saved maps/{name} ({size[0]}x{size[1]} from {Image.open(src).size})")

    # 2. Extract Fiesta Arch foreground depth overlay from plaza_map.png
    plaza_map = Image.open(maps_dir / "plaza_map.png")
    extract_plaza_arch_fg(
        plaza_map,
        maps_dir / "plaza_arch_fg.png",
        SCRATCH_DIR / "plaza_arch_fg_preview.png",
    )

    # 3. Extract Barn & Prep Shed buildings
    extra_src = find_latest("farm_buildings_extra")
    extract_building_pair(extra_src)

    barn = Image.open(OUT_ROOT / "buildings" / "barn.png")
    shed = Image.open(OUT_ROOT / "buildings" / "prep_shed.png")
    bp = make_checkerboard(500, 220)
    bp.alpha_composite(barn, (20, 22))
    bp.alpha_composite(shed, (280, 32))
    bp.convert("RGB").save(SCRATCH_DIR / "new_buildings_preview.png", "PNG")

    # 4. Extract dedicated 5x2 (10-frame) species-normalized Livestock sheets + 4x3 Wilds sheet
    stacked_sheets: list[tuple[str, int, Image.Image]] = []
    for prefix, fname, fsize in (
        ("chicken_10_sheet", "chicken_sheet.png", 44),
        ("pig_10_sheet", "pig_sheet.png", 76),
        ("goat_10_sheet", "goat_sheet.png", 68),
    ):
        sheet = extract_anim_sheet_5x2(
            find_latest(prefix),
            OUT_ROOT / "sprites" / fname,
            frame_size=fsize,
        )
        stacked_sheets.append((fname.replace("_sheet.png", "").upper(), fsize, sheet))

    # Build combined 30-frame checkerboard preview at 2x scale dynamically
    pw = max(sh.width for _, _, sh in stacked_sheets) * 2
    total_h = sum(sh.height * 2 + 24 for _, _, sh in stacked_sheets)
    combo = make_checkerboard(pw, total_h)
    draw = ImageDraw.Draw(combo)
    oy = 0
    for lbl, fsize, sh in stacked_sheets:
        draw.rectangle([0, oy, pw, oy + 22], fill=(44, 27, 18, 235))
        draw.text((8, oy + 5), f"{lbl} — 10 FRAMES (5x2 @ {fsize}x{fsize})", fill=(255, 232, 163, 255))
        combo.alpha_composite(sh.resize((sh.width * 2, sh.height * 2), Image.Resampling.NEAREST), (0, oy + 24))
        oy += sh.height * 2 + 24
    artifact_combo = ARTIFACT_DIR / "screenshots" / "livestock_10frame_preview.png"
    artifact_combo.parent.mkdir(parents=True, exist_ok=True)
    combo.convert("RGB").save(artifact_combo, "PNG")
    print(f"Saved combined 30-frame preview to {artifact_combo}")

    ws_src = find_latest("wilds_anim_sheet")
    ok_w = extract_anim_sheet_4x3(
        ws_src,
        OUT_ROOT / "sprites" / "wilds_sheet.png",
        92,
        SCRATCH_DIR / "wilds_preview.png",
    )

    # 5. Extract Nano Banana crop stages & combat/rain FX sprites
    extract_crop_fx_sheet(
        find_latest("crop_fx_sheet"),
        OUT_ROOT / "fx",
        SCRATCH_DIR / "crop_fx_preview.png",
    )
    print(f"Wilds sheet extracted -> {ok_w}")


if __name__ == "__main__":
    main()
