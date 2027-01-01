#!/usr/bin/env python3
"""
Slice, chroma-key, despilled-harmonize, surgically clean, and pack all 13 generated
v13 Nano Banana pixel art sheets (pure Python + Pillow, zero numpy).
- Removes painted wooden bench/stool from v13_chef_curly Row 4.
- Adds crisp pixel-level sideways scuttle motion across crab_sheet.png Row 0 (frames 0..4).
- Derives compact leafy mid-growth crop sprites (plant_mid_*.png) from the 6 ripe plants.
- Generates visual verification previews in <ArtifactDir>/screenshots/.
"""
from collections import deque
from pathlib import Path
from PIL import Image, ImageDraw
from pixel_utils import crisp_resize_rgba

ART = Path("/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16")
ROOT = Path("/home/antigravity/silang-kitchen")
SPRITES = ROOT / "public/assets/sprites"
PORTRAITS = ROOT / "public/assets/portraits"
ITEMS = ROOT / "public/assets/items"
CROPS = ROOT / "public/assets/crops"
NATURE = ROOT / "public/assets/nature"
DISHES = ROOT / "public/assets/dishes"
SHOTS = ART / "screenshots"

WARM_UMBER = (43, 24, 16)
FRAME_CHAR = 88

for d in (SPRITES, PORTRAITS, ITEMS, CROPS, NATURE, DISHES, SHOTS):
    d.mkdir(parents=True, exist_ok=True)


def is_magenta(r: int, g: int, b: int, tol: float = 155.0) -> bool:
    if g >= 115 and b < 200:
        return False
    dr = 255 - r
    db = 255 - b
    if dr * dr + g * g + db * db <= tol * tol:
        return True
    return r >= 165 and b >= 165 and g <= 95 and abs(r - b) <= 85


def chroma_clean(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    w, h = rgba.size
    buf = bytearray(rgba.tobytes())
    n = w * h
    bg = bytearray(n)
    q: deque[int] = deque()

    def seed(idx: int) -> None:
        if not bg[idx]:
            o = idx * 4
            if is_magenta(buf[o], buf[o + 1], buf[o + 2]):
                bg[idx] = 1
                q.append(idx)

    for x in range(w):
        seed(x)
        seed((h - 1) * w + x)
    for y in range(1, h - 1):
        seed(y * w)
        seed(y * w + (w - 1))

    while q:
        idx = q.popleft()
        x = idx % w
        y = idx // w
        if x > 0:
            seed(idx - 1)
        if x + 1 < w:
            seed(idx + 1)
        if y > 0:
            seed(idx - w)
        if y + 1 < h:
            seed(idx + w)

    for i in range(n):
        o = i * 4
        r, g, b = buf[o], buf[o + 1], buf[o + 2]
        if bg[i] or (r >= 195 and b >= 195 and g <= 68):
            buf[o + 3] = 0
        else:
            buf[o + 3] = 255

    # Despill outer edges + warm near-black outlines toward warm umber #2b1810
    for y in range(h):
        row = y * w
        for x in range(w):
            i = row + x
            o = i * 4
            if buf[o + 3] == 0:
                continue
            r, g, b = buf[o], buf[o + 1], buf[o + 2]
            near_t = (
                (x > 0 and buf[(i - 1) * 4 + 3] == 0)
                or (x + 1 < w and buf[(i + 1) * 4 + 3] == 0)
                or (y > 0 and buf[(i - w) * 4 + 3] == 0)
                or (y + 1 < h and buf[(i + w) * 4 + 3] == 0)
            )
            if near_t:
                if r >= 135 and b >= 130 and g <= 115 and (r + b) > g * 3.0:
                    buf[o + 3] = 0
                    continue
                if r > g + 26 and b > g + 26:
                    nb = min(b, int(g * 1.1 + 14))
                    nr = min(r, int(max(g * 1.1 + 14, nb)))
                    r, b = nr, nb
            if r < 48 and g < 48 and b < 48:
                r = int(r * 0.55 + WARM_UMBER[0] * 0.45)
                g = int(g * 0.55 + WARM_UMBER[1] * 0.45)
                b = int(b * 0.55 + WARM_UMBER[2] * 0.45)
            buf[o], buf[o + 1], buf[o + 2] = r, g, b

    return Image.frombytes("RGBA", (w, h), bytes(buf))


def find_spans(counts: list[int], expected: int, min_gap: int = 3) -> list[tuple[int, int]]:
    n = len(counts)
    spans: list[tuple[int, int]] = []
    start = None
    for i, c in enumerate(counts):
        if c > 0 and start is None:
            start = i
        elif c == 0 and start is not None:
            spans.append((start, i))
            start = None
    if start is not None:
        spans.append((start, n))
    # Merge tiny isolated noise specks (<4px)
    merged: list[tuple[int, int]] = []
    for s in spans:
        if s[1] - s[0] < 4:
            continue
        if merged and (s[0] - merged[-1][1]) < min_gap and len(spans) > expected:
            merged[-1] = (merged[-1][0], s[1])
        else:
            merged.append(s)
    if len(merged) == expected:
        return merged
    # Fallback even splits if a cell has no empty gap
    step = n / expected
    return [(int(round(i * step)), int(round((i + 1) * step))) for i in range(expected)]


def slice_grid_boxes(img: Image.Image, cols: int, rows: int) -> list[list[tuple[int, int, int, int]]]:
    w, h = img.size
    a = img.getchannel("A")
    ap = a.load()
    assert ap is not None
    # Detect row spans from horizontal alpha density
    row_counts = [sum(1 for x in range(w) if ap[x, y] > 0) for y in range(h)]
    r_spans = find_spans(row_counts, rows)
    grid: list[list[tuple[int, int, int, int]]] = []
    for ry0, ry1 in r_spans:
        col_counts = [sum(1 for y in range(ry0, ry1) if ap[x, y] > 0) for x in range(w)]
        c_spans = find_spans(col_counts, cols)
        # Ensure we use even split if row has merged silhouettes
        if len(c_spans) != cols:
            step = w / cols
            c_spans = [(int(round(i * step)), int(round((i + 1) * step))) for i in range(cols)]
        grid.append([(cx0, ry0, cx1, ry1) for cx0, cx1 in c_spans])
    return grid


def tighten_bbox(cell: Image.Image) -> Image.Image:
    bbox = cell.getbbox()
    if not bbox:
        return cell
    return cell.crop(bbox)


def fit_on_canvas(sprite: Image.Image, cw: int, ch: int, anchor: str = "bottom", pad: int = 2) -> Image.Image:
    sp = tighten_bbox(sprite)
    sw, sh = sp.size
    if sw == 0 or sh == 0:
        return Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    scale = min((cw - pad * 2) / sw, (ch - pad * 2) / sh)
    nw = max(1, int(round(sw * scale)))
    nh = max(1, int(round(sh * scale)))
    resized = crisp_resize_rgba(sp, nw, nh, hard_alpha=True, sharpness=1.2)
    out = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    ox = (cw - nw) // 2
    if anchor == "bottom":
        oy = ch - pad - nh
    else:
        oy = (ch - nh) // 2
    out.paste(resized, (ox, oy), resized)
    return out


def strip_curly_bench(cell: Image.Image, col: int) -> Image.Image:
    """
    Surgically strip the painted wooden bench (cols 0-1) and stool (cols 2-3)
    from v13_chef_curly Row 4 using exact tightened-cell coordinates while keeping
    her cream apron, olive trousers, and dark brown shoes intact.
    """
    sp = tighten_bbox(cell).convert("RGBA")
    w, h = sp.size
    px = sp.load()
    assert px is not None

    def is_olive_or_cream(r: int, g: int, b: int) -> bool:
        if r >= 175 and g >= 160 and b >= 115:
            return True  # cream apron
        if abs(r - g) <= 24 and r < 150 and g >= 60 and b < 105:
            return True  # olive trousers
        if g >= r - 8 and g >= 60 and b < 110:
            return True
        return False

    def is_wood(r: int, g: int, b: int) -> bool:
        if is_olive_or_cream(r, g, b):
            return False
        return r >= 92 and (r - g) >= 24 and (g - b) >= 8

    def is_dark(r: int, g: int, b: int) -> bool:
        return r < 82 and g < 60 and b < 48

    # Fix tiny pink interior pixel inside col 3 open mouth (y=75..125)
    if col == 3:
        for y in range(70, min(h, 130)):
            for x in range(w // 2, w):
                r, g, b, a = px[x, y]
                if a > 0 and r > 175 and b > 105 and g < 110 and (r + b) > g * 2.7:
                    px[x, y] = (196, 92, 82, 255)

    if col in (0, 1):
        # Front seated: body/legs strictly inside x=[34..110]; bench wings protrude outside!
        for y in range(int(h * 0.67), h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if x < 34 or x > 110:
                    px[x, y] = (0, 0, 0, 0)
                elif y >= int(h * 0.85) and 60 <= x <= 84:
                    # Underside bench gap between her two ankles/boots
                    px[x, y] = (0, 0, 0, 0)
                elif y >= int(h * 0.72) and y < int(h * 0.88) and is_wood(r, g, b):
                    px[x, y] = (0, 0, 0, 0)
                elif y >= int(h * 0.88) and (34 <= x <= 40 or 104 <= x <= 110) and is_wood(r, g, b):
                    px[x, y] = (0, 0, 0, 0)
        # Clean stray outline fringe floating on outer edges of legs below seat
        for y in range(int(h * 0.74), int(h * 0.96)):
            for x in (34, 35, 109, 110):
                if 0 <= x < w and px[x, y][3] > 0:
                    r, g, b, _ = px[x, y]
                    if is_wood(r, g, b):
                        px[x, y] = (0, 0, 0, 0)
        # Draw crisp 1px warm-umber border along inner cut edges so boots/legs read razor-clean
        for y in range(int(h * 0.69), h):
            for x in range(34, 111):
                if px[x, y][3] > 0:
                    r, g, b, _ = px[x, y]
                    if not is_dark(r, g, b) and any(
                        0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0
                        for nx, ny in ((x - 1, y), (x + 1, y))
                    ):
                        px[x, y] = (WARM_UMBER[0], WARM_UMBER[1], WARM_UMBER[2], 255)
    else:
        # Side profile seated facing right (cols 2 & 3).
        # Upper olive rear thigh ends around y = h * 0.785; stool plank & legs lie below y = 0.775, x < 72
        # (her dangling front calf/knee/shoe are forward at x >= 72).
        for y in range(int(h * 0.74), h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if x < 71:
                    if y >= int(h * 0.80):
                        px[x, y] = (0, 0, 0, 0)
                    elif y >= int(h * 0.75) and not is_olive_or_cream(r, g, b):
                        # Keep dark bottom outline directly touching olive thigh above
                        if is_dark(r, g, b) and y <= int(h * 0.79) and any(
                            y >= dy and is_olive_or_cream(*px[x, y - dy][:3]) for dy in (1, 2, 3)
                        ):
                            continue
                        px[x, y] = (0, 0, 0, 0)
                elif y >= int(h * 0.78) and x <= 84 and is_wood(r, g, b):
                    # Front lip of stool plank behind knee
                    px[x, y] = (0, 0, 0, 0)
                elif y >= int(h * 0.90) and x <= 78 and is_wood(r, g, b):
                    px[x, y] = (0, 0, 0, 0)

    # Remove detached tiny floating fragments (< 120 px)
    seen = [[False] * w for _ in range(h)]
    comps = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3] > 0 and not seen[y][x]:
                comp = []
                q: deque[tuple[int, int]] = deque([(x, y)])
                seen[y][x] = True
                while q:
                    cx, cy = q.popleft()
                    comp.append((cx, cy))
                    for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                        if 0 <= nx < w and 0 <= ny < h and not seen[ny][nx] and px[nx, ny][3] > 0:
                            seen[ny][nx] = True
                            q.append((nx, ny))
                comps.append(comp)
    if comps:
        comps.sort(key=len, reverse=True)
        for comp in comps[1:]:
            if len(comp) < 250:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)
    return sp


def build_char_sheet(src_path: Path, out_name: str, clean_curly_bench: bool = False, save_portrait_icon: str | None = None) -> Image.Image:
    raw = Image.open(src_path)
    clean = chroma_clean(raw)
    grid = slice_grid_boxes(clean, 4, 4)

    # Uniform target standing character height (measured from Row 0..2 so Row 3 seated stays proportional!)
    heights = []
    for r in range(3):
        for c in range(4):
            cell = clean.crop(grid[r][c])
            bb = cell.getbbox()
            if bb:
                heights.append(bb[3] - bb[1])
    ref_h = sorted(heights)[len(heights) // 2] if heights else 200
    target_h = 78  # matches existing 88x88 chef_sheet standing proportions (~78px inside 88x88!)
    uniform_scale = target_h / max(1, ref_h)

    sheet = Image.new("RGBA", (FRAME_CHAR * 4, FRAME_CHAR * 4), (0, 0, 0, 0))
    for r in range(4):
        for c in range(4):
            cell = clean.crop(grid[r][c])
            if clean_curly_bench and r == 3:
                cell = strip_curly_bench(cell, c)
            sp = tighten_bbox(cell)
            sw, sh = sp.size
            if sw == 0 or sh == 0:
                continue
            scale = min(uniform_scale, (FRAME_CHAR - 6) / sw, (FRAME_CHAR - 6) / sh)
            nw = max(1, int(round(sw * scale)))
            nh = max(1, int(round(sh * scale)))
            resized = crisp_resize_rgba(sp, nw, nh, hard_alpha=True, sharpness=1.2)
            ox = c * FRAME_CHAR + (FRAME_CHAR - nw) // 2
            # Align feet to consistent baseline y = FRAME_CHAR - 4
            oy = r * FRAME_CHAR + (FRAME_CHAR - 4 - nh)
            sheet.paste(resized, (ox, oy), resized)

    sheet.save(SPRITES / f"{out_name}_sheet.png")
    if save_portrait_icon:
        f0 = sheet.crop((0, 0, FRAME_CHAR, FRAME_CHAR))
        f0.save(SPRITES / f"{save_portrait_icon}.png")
    return sheet


def animate_crab_scuttle_frame(base_cell: Image.Image, frame_idx: int) -> Image.Image:
    """
    Create crisp pixel-level sideways scuttle animation across frames 0..4:
    shifts alternating left/right leg groups & gently bobs shell/pincers while
    keeping exact silhouette integrity.
    """
    sp = tighten_bbox(base_cell)
    w, h = sp.size
    seam_y = int(h * 0.56)
    canvas = Image.new("RGBA", (w + 16, h + 12), (0, 0, 0, 0))
    ox, oy = 8, 6

    # Body bob & leg phase table for 5 smooth scuttling frames
    bobs = [0, -2, -1, -2, 1]
    left_dy = [0, -3, 1, 2, -2]
    left_dx = [0, -2, 1, 2, -1]
    right_dy = [0, 2, -2, -3, 1]
    right_dx = [0, 2, -1, -2, 1]
    claw_rot = [0, 2.5, -2.0, 2.0, -1.5]

    px_in = sp.load()
    assert px_in is not None

    # Upper shell + stalk eyes + claws (subtle bob + tiny rocking tilt)
    upper = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    lower_l = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    lower_r = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    pu, pl, pr = upper.load(), lower_l.load(), lower_r.load()
    assert pu is not None and pl is not None and pr is not None

    mid_x = w // 2
    for y in range(h):
        for x in range(w):
            pix = px_in[x, y]
            if pix[3] == 0:
                continue
            if y < seam_y:
                pu[x, y] = pix
            else:
                # Overlap slightly along upper seam so legs stay firmly connected to shell
                if x < mid_x:
                    pl[x, y] = pix
                else:
                    pr[x, y] = pix

    canvas.paste(lower_l, (ox + left_dx[frame_idx], oy + left_dy[frame_idx]), lower_l)
    canvas.paste(lower_r, (ox + right_dx[frame_idx], oy + right_dy[frame_idx]), lower_r)
    if claw_rot[frame_idx] != 0:
        upper_r = upper.rotate(claw_rot[frame_idx], resample=Image.Resampling.NEAREST, center=(w // 2, seam_y))
        canvas.paste(upper_r, (ox, oy + bobs[frame_idx]), upper_r)
    else:
        canvas.paste(upper, (ox, oy + bobs[frame_idx]), upper)

    return canvas


def build_enemy_sheet(src_path: Path, out_name: str, fw: int, fh: int, animate_crab_row0: bool = False) -> Image.Image:
    raw = Image.open(src_path)
    clean = chroma_clean(raw)
    grid = slice_grid_boxes(clean, 5, 2)

    # Consistent scale across all 10 frames based on Row 0 median height
    hs = []
    for c in range(5):
        bb = clean.crop(grid[0][c]).getbbox()
        if bb:
            hs.append(bb[3] - bb[1])
    ref_h = sorted(hs)[len(hs) // 2] if hs else 120
    ws = []
    for c in range(5):
        bb = clean.crop(grid[0][c]).getbbox()
        if bb:
            ws.append(bb[2] - bb[0])
    ref_w = sorted(ws)[len(ws) // 2] if ws else 160
    uniform_scale = min((fw - 8) / max(1, ref_w), (fh - 10) / max(1, ref_h))

    sheet = Image.new("RGBA", (fw * 5, fh * 2), (0, 0, 0, 0))
    for r in range(2):
        for c in range(5):
            cell = clean.crop(grid[r][c])
            if animate_crab_row0 and r == 0:
                cell = animate_crab_scuttle_frame(cell, c)
            sp = tighten_bbox(cell)
            sw, sh = sp.size
            if sw == 0 or sh == 0:
                continue
            scale = min(uniform_scale, (fw - 4) / sw, (fh - 4) / sh)
            nw = max(1, int(round(sw * scale)))
            nh = max(1, int(round(sh * scale)))
            resized = crisp_resize_rgba(sp, nw, nh, hard_alpha=True, sharpness=1.25)
            ox = c * fw + (fw - nw) // 2
            oy = r * fh + (fh - 4 - nh)
            sheet.paste(resized, (ox, oy), resized)

    sheet.save(SPRITES / f"{out_name}_sheet.png")
    return sheet


def make_mid_growth_crop(ripe: Image.Image, crop_id: str) -> Image.Image:
    """
    Build a compact leafy Stage-2 growing plant from the ripe Nano Banana ground plant:
    keeps soil mound base, shrinks foliage to ~68% height, and turns bright ripe fruits
    (red chilies, golden-lime calamansi, exposed purple yam) into fresh young leaf green!
    """
    rgba = ripe.convert("RGBA").copy()
    px = rgba.load()
    assert px is not None
    w, h = rgba.size

    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            if crop_id == "chili_pepper":
                # Red chilies -> bright leafy green
                if r > 140 and r > g * 1.45 and r > b * 1.45:
                    px[x, y] = (74, 152, 56, 255)
            elif crop_id == "calamansi":
                # Yellow-lime globes -> darker foliage green
                if r > 145 and g > 155 and b < 95:
                    px[x, y] = (62, 134, 48, 255)
            elif crop_id == "sweet_yam":
                # Exposed purple tubers -> rich soil brown
                if r > 90 and b > 90 and g < r - 12:
                    px[x, y] = (118, 76, 44, 255)
            elif crop_id == "garlic":
                # Exposed white garlic bulb -> soil-tucked green shoot base
                if y >= int(h * 0.62) and r > 185 and g > 175 and b > 150:
                    px[x, y] = (112, 74, 42, 255)
            elif crop_id == "onion":
                # Exposed burgundy onion bulb -> soil mound
                if y >= int(h * 0.62) and r > 110 and r > g * 1.4:
                    px[x, y] = (114, 74, 42, 255)

    sp = tighten_bbox(rgba)
    sw, sh = sp.size
    nw = max(1, int(round(sw * 0.78)))
    nh = max(1, int(round(sh * 0.68)))
    small = crisp_resize_rgba(sp, nw, nh, hard_alpha=True, sharpness=1.2)
    out = Image.new("RGBA", (48, 48), (0, 0, 0, 0))
    out.paste(small, ((48 - nw) // 2, 46 - nh), small)
    return out


def make_checker(w: int, h: int, bg1=(62, 44, 32), bg2=(76, 56, 42)) -> Image.Image:
    im = Image.new("RGBA", (w, h), bg1)
    d = ImageDraw.Draw(im)
    for y in range(0, h, 16):
        for x in range(0, w, 16):
            if ((x // 16) + (y // 16)) % 2 == 1:
                d.rectangle([x, y, x + 15, y + 15], fill=bg2)
    return im


def main() -> None:
    print("1/6 Slicing 6 new 4x4 character sheets...")
    chef_female = build_char_sheet(ART / "v13_chef_female_1798773855636.jpg", "chef_female")
    chef_bandana = build_char_sheet(ART / "v13_chef_bandana_clean_1798773984912.jpg", "chef_bandana")
    chef_curly = build_char_sheet(ART / "v13_chef_curly_1798773858951.jpg", "chef_curly", clean_curly_bench=True)
    npc_grandma = build_char_sheet(ART / "v13_npc_grandma_1798773916489.jpg", "npc_grandma", save_portrait_icon="npc_grandma")
    npc_driver = build_char_sheet(ART / "v13_npc_driver_1798773917420.jpg", "npc_driver", save_portrait_icon="npc_driver")
    npc_fisherman = build_char_sheet(ART / "v13_npc_fisherman_1798773918617.jpg", "npc_fisherman", save_portrait_icon="npc_fisherman")

    # Zoomed 4x Row-4 bench-removal verification sheet for Curly Chef
    row4 = chef_curly.crop((0, FRAME_CHAR * 3, FRAME_CHAR * 4, FRAME_CHAR * 4))
    z_bg = make_checker(row4.width * 2, row4.height * 2 + 24, (92, 128, 72), (82, 116, 64))
    row4_up = row4.resize((row4.width * 2, row4.height * 2), Image.Resampling.NEAREST)
    z_bg.paste(row4_up, (0, 24), row4_up)
    ImageDraw.Draw(z_bg).text((8, 6), "chef_curly Row 3 (Seated — bench/stool removed!)", fill=(255, 245, 210))
    z_bg.save(SHOTS / "v13_curly_row4_check.png")

    print("2/6 Slicing 10-frame Wild Boar, Jungle Fowl & animated River Crab...")
    boar = build_enemy_sheet(ART / "v13_boar_anim_1798773981224.jpg", "boar", 92, 92)
    fowl = build_enemy_sheet(ART / "v13_fowl_anim_1798773977961.jpg", "fowl", 64, 64)
    crab = build_enemy_sheet(ART / "v13_crab_anim_1798773976935.jpg", "crab", 68, 68, animate_crab_row0=True)

    print("3/6 Slicing 6 new portraits (3x2)...")
    p_clean = chroma_clean(Image.open(ART / "v13_portraits_pack_1798773919048.jpg"))
    p_grid = slice_grid_boxes(p_clean, 3, 2)
    p_names = [
        ["chef_female", "chef_bandana", "chef_curly"],
        ["driver", "fisherman", "student"],
    ]
    portraits_out = []
    for r in range(2):
        for c in range(3):
            cell = fit_on_canvas(p_clean.crop(p_grid[r][c]), 96, 96, anchor="bottom", pad=2)
            cell.save(PORTRAITS / f"{p_names[r][c]}.png")
            portraits_out.append((p_names[r][c], cell))

    print("4/6 Slicing 6 seed packets + 6 ripe plants + generating 6 mid-growth plants (4x3)...")
    c_clean = chroma_clean(Image.open(ART / "v13_crops_seeds_1798773858279.jpg"))
    c_grid = slice_grid_boxes(c_clean, 4, 3)
    crop_specs = [
        [(ITEMS / "seed_garlic.png", 48, 48), (ITEMS / "seed_water_spinach.png", 48, 48), (ITEMS / "seed_onion.png", 48, 48), (ITEMS / "seed_chili.png", 48, 48)],
        [(ITEMS / "seed_sweet_yam.png", 48, 48), (ITEMS / "seed_calamansi.png", 48, 48), (CROPS / "plant_garlic.png", 48, 48), (CROPS / "plant_water_spinach.png", 48, 48)],
        [(CROPS / "plant_onion.png", 48, 48), (CROPS / "plant_chili_pepper.png", 48, 48), (CROPS / "plant_sweet_yam.png", 48, 48), (CROPS / "plant_calamansi.png", 48, 48)],
    ]
    props_preview_items = []
    for r in range(3):
        for c in range(4):
            path, tw, th = crop_specs[r][c]
            sp = fit_on_canvas(c_clean.crop(c_grid[r][c]), tw, th, anchor="bottom", pad=2)
            sp.save(path)
            props_preview_items.append((path.stem, sp))
            if path.stem.startswith("plant_"):
                crop_id = path.stem.replace("plant_", "")
                mid = make_mid_growth_crop(sp, crop_id)
                mid.save(CROPS / f"plant_mid_{crop_id}.png")
                props_preview_items.append((f"mid_{crop_id}", mid))

    print("5/6 Slicing upgrades, stoves, trophy, river ore, pork belly & new dishes (4x3)...")
    u_clean = chroma_clean(Image.open(ART / "v13_upgrades_items_1798773868806.jpg"))
    u_grid = slice_grid_boxes(u_clean, 4, 3)
    up_specs = [
        [(ITEMS / "tool_hoe_iron.png", 48, 48), (ITEMS / "tool_hoe_steel.png", 48, 48), (ITEMS / "tool_water_copper.png", 48, 48), (ITEMS / "tool_water_steel.png", 48, 48)],
        [(NATURE / "stove_brick.png", 64, 64), (NATURE / "stove_fiesta.png", 64, 64), (ITEMS / "golden_skillet.png", 48, 48), (NATURE / "river_ore_node.png", 56, 56)],
        [(ITEMS / "pork_belly.png", 48, 48), (DISHES / "inihaw_liempo.png", 56, 56), (DISHES / "ginataang_kabute.png", 56, 56), (ITEMS / "pork_skewer.png", 48, 48)],
    ]
    for r in range(3):
        for c in range(4):
            path, tw, th = up_specs[r][c]
            sp = fit_on_canvas(u_clean.crop(u_grid[r][c]), tw, th, anchor="center", pad=2)
            sp.save(path)
            props_preview_items.append((path.stem, sp))

    print("6/6 Slicing Sampalok & Niyog wilds trees (2x2)...")
    t_clean = chroma_clean(Image.open(ART / "v13_wilds_trees_1798773917869.jpg"))
    t_grid = slice_grid_boxes(t_clean, 2, 2)
    t_specs = [
        [(NATURE / "tree_tamarind_fruiting.png", 104, 112), (NATURE / "tree_tamarind_empty.png", 104, 112)],
        [(NATURE / "tree_coconut_fruiting.png", 96, 112), (NATURE / "tree_coconut_empty.png", 96, 112)],
    ]
    for r in range(2):
        for c in range(2):
            path, tw, th = t_specs[r][c]
            sp = fit_on_canvas(t_clean.crop(t_grid[r][c]), tw, th, anchor="bottom", pad=2)
            sp.save(path)
            props_preview_items.append((path.stem, sp))

    # Build v13_chars_preview.png (6 char sheets + 3 enemy sheets + 6 portraits)
    pw, ph = 1140, 1080
    cp = make_checker(pw, ph, (46, 30, 20), (58, 38, 26))
    dc = ImageDraw.Draw(cp)
    char_entries = [
        ("chef_female (4x4)", chef_female),
        ("chef_bandana (4x4)", chef_bandana),
        ("chef_curly (4x4, cleaned)", chef_curly),
        ("npc_grandma (4x4)", npc_grandma),
        ("npc_driver (4x4)", npc_driver),
        ("npc_fisherman (4x4)", npc_fisherman),
    ]
    for i, (lbl, im) in enumerate(char_entries):
        gx = 20 + (i % 3) * 370
        gy = 24 + (i // 3) * 305
        thumb = im.resize((264, 264), Image.Resampling.NEAREST)
        cp.paste(thumb, (gx, gy + 16), thumb)
        dc.text((gx, gy), lbl, fill=(255, 240, 195))

    # Wild enemy 10-frame sheets row
    ey = 640
    for lbl, im, tw in [("boar_sheet (10f)", boar, 360), ("fowl_sheet (10f)", fowl, 320), ("crab_sheet (10f scuttle)", crab, 340)]:
        ex = 20 if "boar" in lbl else (400 if "fowl" in lbl else 740)
        th = int(im.height * (tw / im.width))
        thumb = im.resize((tw, th), Image.Resampling.NEAREST)
        cp.paste(thumb, (ex, ey + 18), thumb)
        dc.text((ex, ey), lbl, fill=(255, 240, 195))

    # Portraits strip at bottom
    py = 835
    dc.text((20, py), "6 New Dialogue Portraits (96x96)", fill=(255, 240, 195))
    for i, (lbl, im) in enumerate(portraits_out):
        px_x = 20 + i * 180
        cp.paste(im, (px_x, py + 20), im)
        dc.text((px_x, py + 122), lbl, fill=(240, 224, 185))
    cp.save(SHOTS / "v13_chars_preview.png")

    # Build v13_props_preview.png
    cols_p = 8
    rows_p = (len(props_preview_items) + cols_p - 1) // cols_p
    pp = make_checker(cols_p * 124 + 24, rows_p * 128 + 32, (62, 42, 30), (74, 52, 38))
    dp = ImageDraw.Draw(pp)
    for i, (lbl, im) in enumerate(props_preview_items):
        px_x = 16 + (i % cols_p) * 124
        py_y = 18 + (i // cols_p) * 128
        pp.paste(im, (px_x + (108 - im.width) // 2, py_y + 10 + (96 - im.height) // 2), im)
        dp.text((px_x + 4, py_y + 106), lbl[:15], fill=(255, 240, 195))
    pp.save(SHOTS / "v13_props_preview.png")

    print("DONE! Saved all v13 sprites, portraits, crops, tools, trees, dishes & previews.")


if __name__ == "__main__":
    main()
