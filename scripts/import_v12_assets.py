#!/usr/bin/env python3
"""
Slice, chroma-key, despilled-harmonize, and pack all 10 uploaded v12 Nano Banana
pixel art assets (5 cooking stations, 4 4x4 minigame sheets, 1 4x2 nature/food sheet).
Pure Python + Pillow (no numpy/scipy dependency).
"""
import json
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw
from pixel_utils import crisp_resize_rgba

UPLOAD_DIR = Path("/home/antigravity/upload/855bc36a-7637-4232-91ff-c9d086bb9b5d")
ROOT = Path("/home/antigravity/silang-kitchen")
MG_OUT = ROOT / "public/assets/minigame"
NATURE_OUT = ROOT / "public/assets/nature"
ITEMS_OUT = ROOT / "public/assets/items"
DISHES_OUT = ROOT / "public/assets/dishes"
ART_DIR = Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16")
PREVIEW_OUT = ART_DIR / "screenshots" / "v12_assets_preview.png"
METRICS_OUT = ROOT / "src/minigames/stationMetrics.json"

STATIONS = {
    "station_palayok": ("Gemini_Generated_Image_9faff4de0441300c.jpeg", 340, 340, False),
    "station_counter": ("Gemini_Generated_Image_f3d52257b45bf19a.jpeg", 430, 340, False),
    "station_kawali": ("Gemini_Generated_Image_a988a70a61777a64.jpeg", 340, 340, False),
    "station_kaskasan": ("Gemini_Generated_Image_259fc39173a085e7.jpeg", 340, 340, True),
    "station_kaldero": ("Gemini_Generated_Image_a69d44a227673ae2.jpeg", 340, 340, False),
}

SHEETS_4X4 = [
    (
        "Gemini_Generated_Image_002e4b002c6b41c7.jpeg",
        [
            [("flame_1", 96, 96, False), ("flame_2", 96, 96, False), ("flame_3", 96, 96, False), ("fx_oil_splash", 96, 96, False)],
            [("tool_cleaver", 96, 96, False), ("tool_ladle", 96, 96, False), ("tool_skimmer", 96, 96, True), ("tool_lever_hand", 96, 96, False)],
            [("food_adobo_piece", 96, 96, False), ("food_lumpia_raw", 96, 96, False), ("food_lumpia_fried", 96, 96, False), ("food_pork_raw", 96, 96, False)],
            [("food_pork_searing", 96, 96, False), ("food_lechon_crispy", 96, 96, False), ("food_sisig_pile", 96, 96, False), ("food_ube_flan", 96, 96, False)],
        ],
    ),
    (
        "Gemini_Generated_Image_b13657eef56c96e8.jpeg",
        [
            [("ing_sisig_whole", 96, 96, False), ("ing_sisig_sliced", 96, 96, False), ("ing_sisig_skillet", 96, 96, False), ("ing_calamansi_egg", 96, 96, False)],
            [("ing_pork_cubes", 96, 96, False), ("ing_tamarind", 96, 96, False), ("ing_kangkong", 96, 96, False), ("ing_chili_tomato", 96, 96, False)],
            [("ing_lumpia_flat", 96, 96, False), ("ing_lumpia_folded", 96, 96, False), ("ing_turon_flat", 96, 96, False), ("ing_oil_froth", 96, 96, False)],
            [("ing_adobo_raw", 96, 96, False), ("ing_adobo_cooked", 96, 96, False), ("ing_crispy_garlic", 96, 96, False), ("ing_suka_dip", 96, 96, False)],
        ],
    ),
    (
        "Gemini_Generated_Image_b5cd7f2a56ca0ae1.jpeg",
        [
            [("hh_stream_ice", 96, 140, False), ("hh_stream_milk", 96, 140, False), ("hh_stream_ube", 96, 140, False), ("hh_stream_arnibal", 96, 140, False)],
            [("hh_layer_beans", 96, 96, False), ("hh_layer_coco", 96, 96, False), ("hh_layer_ube", 96, 96, False), ("hh_layer_ice", 96, 96, False)],
            [("hh_peak_milk", 96, 96, False), ("hh_leche_flan", 96, 96, False), ("hh_ube_scoop", 96, 96, False), ("hh_pinipig_cherry", 96, 96, False)],
            [("hh_bowl_ube", 96, 96, False), ("hh_bowl_coco", 96, 96, False), ("hh_pitcher_milk", 96, 96, False), ("hh_scoop_ice", 96, 96, False)],
        ],
    ),
    (
        "Gemini_Generated_Image_9e1be6ab4d5dc583.jpeg",
        [
            [("arrow_left", 96, 96, False), ("arrow_up", 96, 96, False), ("arrow_right", 96, 96, False), ("arrow_down", 96, 96, False)],
            [("fx_steam", 96, 96, False), ("fx_slash_arc", 96, 96, False), ("fx_broth_splash", 96, 96, False), ("fx_sizzle_sparks", 96, 96, False)],
            [("stamp_perfect", 156, 64, False), ("stamp_great", 156, 64, False), ("stamp_good", 156, 64, False), ("stamp_miss", 156, 64, False)],
            [("ui_star_gold", 80, 80, False), ("ui_star_empty", 80, 80, False), ("ui_bell", 80, 80, False), ("ui_corner_bracket", 56, 56, False)],
        ],
    ),
]

NATURE_4X2 = (
    "Gemini_Generated_Image_2ec991202238a579.jpeg",
    [
        [
            (NATURE_OUT / "tree_narra.png", 96, 112),
            (NATURE_OUT / "tree_stump.png", 60, 52),
            (NATURE_OUT / "tree_banana_fruiting.png", 96, 112),
            (NATURE_OUT / "tree_banana_empty.png", 96, 112),
        ],
        [
            (NATURE_OUT / "forage_kabute.png", 56, 48),
            (ITEMS_OUT / "saba_banana.png", 48, 48),
            (ITEMS_OUT / "kabute.png", 48, 48),
            (DISHES_OUT / "turon.png", 56, 56),
        ],
    ],
)


def is_magenta(r: int, g: int, b: int) -> bool:
    if g >= 115 and b < 200:
        return False
    dr = 255 - r
    db = 255 - b
    if dr * dr + g * g + db * db <= 22500:  # 150^2
        return True
    return r >= 165 and b >= 165 and g <= 95 and abs(r - b) <= 85


def chroma_clean(img: Image.Image, loose_interior: bool = False, clear_glass_box: bool = False) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    buf = bytearray(rgba.tobytes())
    n = w * h
    bg = bytearray(n)
    q: deque[int] = deque()

    def try_seed(idx: int) -> None:
        if not bg[idx]:
            o = idx * 4
            if is_magenta(buf[o], buf[o + 1], buf[o + 2]):
                bg[idx] = 1
                q.append(idx)

    for x in range(w):
        try_seed(x)
        try_seed((h - 1) * w + x)
    for y in range(1, h - 1):
        try_seed(y * w)
        try_seed(y * w + (w - 1))

    while q:
        idx = q.popleft()
        x = idx % w
        y = idx // w
        if x > 0:
            ni = idx - 1
            if not bg[ni]:
                o = ni * 4
                if is_magenta(buf[o], buf[o + 1], buf[o + 2]):
                    bg[ni] = 1
                    q.append(ni)
        if x + 1 < w:
            ni = idx + 1
            if not bg[ni]:
                o = ni * 4
                if is_magenta(buf[o], buf[o + 1], buf[o + 2]):
                    bg[ni] = 1
                    q.append(ni)
        if y > 0:
            ni = idx - w
            if not bg[ni]:
                o = ni * 4
                if is_magenta(buf[o], buf[o + 1], buf[o + 2]):
                    bg[ni] = 1
                    q.append(ni)
        if y + 1 < h:
            ni = idx + w
            if not bg[ni]:
                o = ni * 4
                if is_magenta(buf[o], buf[o + 1], buf[o + 2]):
                    bg[ni] = 1
                    q.append(ni)

    gx0 = int(w * 0.422)
    gx1 = int(w * 0.578)
    gy0 = int(h * 0.468)
    gy1 = int(h * 0.722)

    # Clear background, interior neon magenta holes, and pink glass panes
    for y in range(h):
        in_gy = clear_glass_box and gy0 <= y < gy1
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            o = idx * 4
            if bg[idx]:
                buf[o] = 0
                buf[o + 1] = 0
                buf[o + 2] = 0
                buf[o + 3] = 0
                continue
            r = buf[o]
            g = buf[o + 1]
            b = buf[o + 2]
            if loose_interior:
                if r >= 175 and b >= 165 and g <= 90 and abs(r - b) <= 95:
                    buf[o] = 0; buf[o + 1] = 0; buf[o + 2] = 0; buf[o + 3] = 0
                    continue
            else:
                if r >= 205 and b >= 195 and g <= 70:
                    buf[o] = 0; buf[o + 1] = 0; buf[o + 2] = 0; buf[o + 3] = 0
                    continue

            if in_gy and gx0 <= x < gx1:
                if r > g + 26 and b > g + 26 and r >= 125 and b >= 135:
                    buf[o] = 0; buf[o + 1] = 0; buf[o + 2] = 0; buf[o + 3] = 0
                    continue
                if r > g + 16 and b > g + 32 and r >= 140 and g <= 185 and b >= 185:
                    buf[o] = 215; buf[o + 1] = 238; buf[o + 2] = 250; buf[o + 3] = 55
                    continue

    # Despill 1px edge touching alpha==0 and harmonize near-black outlines to warm umber (#2B1810)
    orig_alpha = bytes(buf[3::4])
    for y in range(h):
        row_off = y * w
        for x in range(w):
            idx = row_off + x
            a = orig_alpha[idx]
            if a == 0:
                continue
            o = idx * 4
            r = buf[o]
            g = buf[o + 1]
            b = buf[o + 2]
            near_t = (
                (x > 0 and orig_alpha[idx - 1] == 0)
                or (x + 1 < w and orig_alpha[idx + 1] == 0)
                or (y > 0 and orig_alpha[idx - w] == 0)
                or (y + 1 < h and orig_alpha[idx + w] == 0)
            )
            if near_t:
                if r >= 135 and b >= 125 and g <= 125 and (r + b) > g * 2.85:
                    buf[o] = 0; buf[o + 1] = 0; buf[o + 2] = 0; buf[o + 3] = 0
                    continue
                if r > g + 22 and b > g + 22:
                    cap = int(g * 1.1 + 14)
                    b = min(b, cap)
                    r = min(r, max(cap, b))
            if clear_glass_box and (gy0 - 15 <= y < gy1 + 25) and (gx0 - 20 <= x < gx1 + 20):
                if r > g + 14 and b > g + 18 and b > 140 and a == 255:
                    r = min(r, g + 6)
                    b = min(b, g + 20)
            if a == 255 and r < 46 and g < 46 and b < 46:
                r = int(r * 0.55 + 43 * 0.45)
                g = int(g * 0.55 + 24 * 0.45)
                b = int(b * 0.55 + 16 * 0.45)
            buf[o] = r
            buf[o + 1] = g
            buf[o + 2] = b

    return Image.frombytes("RGBA", (w, h), bytes(buf))


def crop_and_fit(img: Image.Image, max_w: int, max_h: int, pad: int = 2, hard_alpha: bool = True) -> tuple[Image.Image, tuple[int, int, int, int]]:
    bbox = img.getbbox()
    if not bbox:
        return img.resize((max_w, max_h), Image.Resampling.NEAREST), (0, 0, img.width, img.height)
    x0, y0, x1, y1 = bbox
    cropped = img.crop((x0, y0, x1, y1))
    cw, ch = cropped.size
    avail_w = max(1, max_w - pad * 2)
    avail_h = max(1, max_h - pad * 2)
    scale = min(avail_w / cw, avail_h / ch)
    nw = max(1, int(round(cw * scale)))
    nh = max(1, int(round(ch * scale)))
    resized = crisp_resize_rgba(cropped, nw, nh, hard_alpha=hard_alpha, sharpness=1.28)
    canvas = Image.new("RGBA", (nw + pad * 2, nh + pad * 2), (0, 0, 0, 0))
    canvas.paste(resized, (pad, pad), resized)
    return canvas, (x0, y0, x1, y1)


def main() -> None:
    MG_OUT.mkdir(parents=True, exist_ok=True)
    NATURE_OUT.mkdir(parents=True, exist_ok=True)
    ITEMS_OUT.mkdir(parents=True, exist_ok=True)
    DISHES_OUT.mkdir(parents=True, exist_ok=True)
    PREVIEW_OUT.parent.mkdir(parents=True, exist_ok=True)

    metrics: dict[str, dict] = {}
    station_previews: list[tuple[str, Image.Image]] = []
    sprite_previews: list[tuple[str, Image.Image]] = []
    nature_previews: list[tuple[str, Image.Image]] = []

    print("=== Processing 5 Stations ===")
    for name, (fname, mw, mh, is_glass) in STATIONS.items():
        raw = Image.open(UPLOAD_DIR / fname)
        # Pre-downscale stations cleanly via BOX first to 1000px? NO: keep 2000px for crisp keying!
        cleaned = chroma_clean(raw, loose_interior=True, clear_glass_box=is_glass)
        out_img, bbox = crop_and_fit(cleaned, mw, mh, pad=4, hard_alpha=not is_glass)
        out_path = MG_OUT / f"{name}.png"
        out_img.save(out_path)
        station_previews.append((name, out_img))
        x0, y0, x1, y1 = bbox
        src_w, src_h = raw.size
        metrics[name] = {
            "w": out_img.width,
            "h": out_img.height,
            "srcCrop": [x0, y0, x1, y1],
            "srcSize": [src_w, src_h],
        }
        print(f"  {name}: {out_img.size} crop=({x0},{y0})-({x1},{y1})", flush=True)

    def norm_box(station_key: str, sx0: float, sy0: float, sx1: float, sy1: float):
        m = metrics[station_key]
        cx0, cy0, cx1, cy1 = m["srcCrop"]
        cw, ch = cx1 - cx0, cy1 - cy0
        sw, sh = m["srcSize"]
        return [
            round((sx0 * sw - cx0) / cw, 3),
            round((sy0 * sh - cy0) / ch, 3),
            round((sx1 * sw - cx0) / cw, 3),
            round((sy1 * sh - cy0) / ch, 3),
        ]

    metrics["station_palayok"]["broth"] = norm_box("station_palayok", 0.31, 0.27, 0.69, 0.39)
    metrics["station_palayok"]["firebox"] = norm_box("station_palayok", 0.39, 0.72, 0.61, 0.85)
    metrics["station_kaldero"]["broth"] = norm_box("station_kaldero", 0.29, 0.31, 0.71, 0.45)
    metrics["station_kaldero"]["firebox"] = norm_box("station_kaldero", 0.40, 0.65, 0.60, 0.81)
    metrics["station_kawali"]["oil"] = norm_box("station_kawali", 0.26, 0.31, 0.73, 0.49)
    metrics["station_kawali"]["firebox"] = norm_box("station_kawali", 0.29, 0.59, 0.49, 0.70)
    metrics["station_counter"]["board"] = norm_box("station_counter", 0.32, 0.35, 0.68, 0.53)
    metrics["station_counter"]["drawer"] = norm_box("station_counter", 0.36, 0.58, 0.64, 0.64)
    metrics["station_kaskasan"]["glass"] = norm_box("station_kaskasan", 0.43, 0.48, 0.57, 0.70)
    metrics["station_kaskasan"]["spout"] = norm_box("station_kaskasan", 0.46, 0.38, 0.54, 0.45)
    metrics["station_kaskasan"]["hinge"] = norm_box("station_kaskasan", 0.54, 0.31, 0.59, 0.37)

    METRICS_OUT.parent.mkdir(parents=True, exist_ok=True)
    METRICS_OUT.write_text(json.dumps(metrics, indent=2) + "\n")
    print(f"Saved station metrics -> {METRICS_OUT}", flush=True)

    print("=== Processing 4x4 Minigame Sprite Sheets ===", flush=True)
    for fname, grid in SHEETS_4X4:
        raw = Image.open(UPLOAD_DIR / fname)
        rw, rh = raw.size
        cw, ch = rw / 4.0, rh / 4.0
        for r_idx in range(4):
            for c_idx in range(4):
                name, mw, mh, loose = grid[r_idx][c_idx]
                cell = raw.crop((int(c_idx * cw), int(r_idx * ch), int((c_idx + 1) * cw), int((r_idx + 1) * ch)))
                cleaned = chroma_clean(cell, loose_interior=loose, clear_glass_box=False)
                out_img, _ = crop_and_fit(cleaned, mw, mh, pad=2, hard_alpha=True)
                out_img.save(MG_OUT / f"{name}.png")
                sprite_previews.append((name, out_img))
        print(f"  Sliced 16 sprites from {fname}", flush=True)

    print("=== Processing 4x2 Nature / Forage / Dish Sheet ===", flush=True)
    n_fname, n_grid = NATURE_4X2
    raw = Image.open(UPLOAD_DIR / n_fname)
    rw, rh = raw.size
    cw, ch = rw / 4.0, rh / 2.0
    for r_idx in range(2):
        for c_idx in range(4):
            out_path, mw, mh = n_grid[r_idx][c_idx]
            cell = raw.crop((int(c_idx * cw), int(r_idx * ch), int((c_idx + 1) * cw), int((r_idx + 1) * ch)))
            cleaned = chroma_clean(cell, loose_interior=False, clear_glass_box=False)
            out_img, _ = crop_and_fit(cleaned, mw, mh, pad=2, hard_alpha=True)
            out_img.save(out_path)
            nature_previews.append((out_path.stem, out_img))
            print(f"  {out_path.relative_to(ROOT)}: {out_img.size}", flush=True)

    # Composite visual preview sheet
    pw, ph = 1600, 1460
    sheet = Image.new("RGB", (pw, ph), (46, 30, 20))
    draw = ImageDraw.Draw(sheet)

    def draw_checker(x0: int, y0: int, w: int, h: int, tile: int = 12):
        for yy in range(y0, y0 + h, tile):
            for xx in range(x0, x0 + w, tile):
                even = ((xx - x0) // tile + (yy - y0) // tile) % 2 == 0
                col = (74, 52, 36) if even else (58, 40, 28)
                draw.rectangle((xx, yy, min(x0 + w, xx + tile) - 1, min(y0 + h, yy + tile) - 1), fill=col)

    draw.text((20, 12), "v12 Stations (5) + Minigame Sprites (64) + Nature/Food (8)", fill=(255, 232, 166))
    sx = 20
    for name, im in station_previews:
        box_w, box_h = 296, 260
        draw_checker(sx, 40, box_w, box_h, 16)
        fit = im.copy()
        fit.thumbnail((box_w - 16, box_h - 32), Image.Resampling.NEAREST)
        sheet.paste(fit, (sx + (box_w - fit.width) // 2, 46 + (box_h - 28 - fit.height) // 2), fit)
        draw.text((sx + 6, 40 + box_h - 18), name, fill=(246, 230, 194))
        sx += box_w + 16

    y_base = 324
    cell_w, cell_h = 192, 118
    for idx, (name, im) in enumerate(sprite_previews):
        col = idx % 8
        row = idx // 8
        bx = 20 + col * (cell_w + 4)
        by = y_base + row * (cell_h + 4)
        draw_checker(bx, by, cell_w, cell_h, 12)
        fit = im.copy()
        fit.thumbnail((cell_w - 12, cell_h - 26), Image.Resampling.NEAREST)
        sheet.paste(fit, (bx + (cell_w - fit.width) // 2, by + 4 + (cell_h - 26 - fit.height) // 2), fit)
        draw.text((bx + 6, by + cell_h - 16), name, fill=(245, 224, 178))

    ny = y_base + 8 * (cell_h + 4) + 18
    for idx, (name, im) in enumerate(nature_previews):
        bx = 20 + idx * 196
        draw_checker(bx, ny, 188, 124, 12)
        fit = im.copy()
        fit.thumbnail((172, 98), Image.Resampling.NEAREST)
        sheet.paste(fit, (bx + (188 - fit.width) // 2, ny + 6 + (98 - fit.height) // 2), fit)
        draw.text((bx + 6, ny + 106), name, fill=(255, 240, 194))

    sheet.save(PREVIEW_OUT)
    print(f"Saved preview sheet -> {PREVIEW_OUT}", flush=True)


if __name__ == "__main__":
    main()
