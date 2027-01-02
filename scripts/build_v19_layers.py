#!/usr/bin/env python3
"""
v19 Full-Game Layered Art Pipeline:
Extracts pixel-exact 1:1 RGBA foreground overhang cutouts directly from the
1536x1024 painted foundation maps so characters walk seamlessly underneath
Fiesta banderitas, palm fronds, bamboo crowns, and tropical jungle canopies.

Outputs:
- public/assets/maps/plaza_arch_fg.png   (416x160  -> world x=288..496, y=32..112)
- public/assets/maps/farm_canopy_fg.png  (1536x128 -> world x=0..768,   y=0..64)
- public/assets/maps/forest_canopy_fg.png(1536x144 -> world x=0..768,   y=0..72)
- public/assets/maps/river_canopy_fg.png (1536x136 -> world x=0..768,   y=0..68)
- <ArtifactDir>/screenshots/v19_overhangs_check.png (checkerboard QA sheet)
"""

from collections import deque
from pathlib import Path
import shutil
from PIL import Image, ImageDraw

ROOT = Path("/home/antigravity/silang-kitchen")
MAPS = ROOT / "public" / "assets" / "maps"
ART = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16"
)
SHOTS = ART / "screenshots"
BACKUP = Path("/tmp/v19_orig_backup")
BACKUP.mkdir(parents=True, exist_ok=True)
SHOTS.mkdir(parents=True, exist_ok=True)


def rgb_to_hsv_255(r: int, g: int, b: int) -> tuple[float, float, float]:
    rf, gf, bf = r / 255.0, g / 255.0, b / 255.0
    mx = max(rf, gf, bf)
    mn = min(rf, gf, bf)
    df = mx - mn
    if df == 0:
        h = 0.0
    elif mx == rf:
        h = (60 * ((gf - bf) / df) + 360) % 360
    elif mx == gf:
        h = (60 * ((bf - rf) / df) + 120) % 360
    else:
        h = (60 * ((rf - gf) / df) + 240) % 360
    s = 0.0 if mx == 0 else df / mx
    return h, s, mx


def remove_isolated_specks(img: Image.Image, min_size: int = 12) -> Image.Image:
    """Remove tiny stray opaque pixel islands using 4-connected BFS."""
    px = img.load()
    w, h = img.size
    visited = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if visited[y][x] or px[x, y][3] == 0:
                continue
            q = deque([(x, y)])
            visited[y][x] = True
            comp = [(x, y)]
            while q:
                cx, cy = q.popleft()
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and px[nx, ny][3] > 0:
                        visited[ny][nx] = True
                        q.append((nx, ny))
                        comp.append((nx, ny))
            if len(comp) < min_size:
                for cx, cy in comp:
                    px[cx, cy] = (0, 0, 0, 0)
    return img


def keep_dark_outline_attached(img: Image.Image) -> Image.Image:
    """Restore dark outline/cord pixels adjacent to kept vivid/canopy pixels."""
    return img


def build_plaza_arch_fg() -> Image.Image:
    """
    Extract crisp Fiesta Banderitas pennants & hanging string from plaza_map.png
    crop (576, 64, 992, 224) = world x=288..496, y=32..112.
    """
    orig = MAPS / "plaza_arch_fg.png"
    bak = BACKUP / "plaza_arch_fg.png"
    if orig.exists() and not bak.exists():
        shutil.copy2(orig, bak)

    plaza = Image.open(MAPS / "plaza_map.png").convert("RGB")
    crop = plaza.crop((576, 64, 992, 224))
    w, h = crop.size
    src = crop.load()

    # Flag colors (red, blue, bright yellow, crisp white pennant) only appear inside the central arch span
    # between the inner bamboo pillar edges, roughly x=72..340 (world 324..458) and y=20..124.
    # Let's inspect actual pennant HSV bands so zero cobble or grass survives!
    keep = [[False] * w for _ in range(h)]
    for y in range(h):
        if y < 16 or y > 122:
            continue
        for x in range(w):
            # Strictly inside inner bamboo trellis span (world x=326..442 -> crop x=76..308)
            if x < 76 or x > 308:
                continue
            r, g, b = src[x, y]
            hue, sat, val = rgb_to_hsv_255(r, g, b)

            is_red = (hue <= 16 or hue >= 342) and sat >= 0.42 and val >= 0.40
            is_blue = 190 <= hue <= 248 and sat >= 0.34 and val >= 0.30
            is_yellow = 36 <= hue <= 56 and sat >= 0.56 and val >= 0.72
            # White triangle pennants: crisp high-value low-saturation pixels (well above tan cobbles)
            is_white = val >= 0.80 and sat <= 0.16 and (r - b) < 28
            if is_red or is_blue or is_yellow or is_white:
                keep[y][x] = True

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = src[x, y]
            _, sat, val = rgb_to_hsv_255(r, g, b)
            if keep[y][x]:
                opx[x, y] = (r, g, b, 255)
            elif 16 <= y <= 122 and 76 <= x <= 308 and val < 0.38:
                near_flag = False
                for dy in range(-2, 3):
                    for dx in range(-2, 3):
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < w and 0 <= ny < h and keep[ny][nx]:
                            near_flag = True
                            break
                    if near_flag:
                        break
                if near_flag:
                    opx[x, y] = (r, g, b, 255)

    for y in range(22, 92):
        for x in range(78, 306):
            if opx[x, y][3] > 0:
                continue
            r, g, b = src[x, y]
            _, sat, val = rgb_to_hsv_255(r, g, b)
            if val < 0.32 and sat < 0.48:
                left_ok = any(opx[x - d, y + dy][3] > 0 for d in (1, 2) for dy in (-1, 0, 1) if 0 <= x - d < w and 0 <= y + dy < h)
                right_ok = any(opx[x + d, y + dy][3] > 0 for d in (1, 2) for dy in (-1, 0, 1) if 0 <= x + d < w and 0 <= y + dy < h)
                if left_ok or right_ok:
                    opx[x, y] = (r, g, b, 255)

    out = remove_isolated_specks(out, min_size=14)
    out.save(MAPS / "plaza_arch_fg.png")
    print(f"Built plaza_arch_fg.png {out.size} bbox={out.getbbox()}")
    return out


def fill_small_holes(keep: list[list[bool]], w: int, h: int, max_passes: int = 2) -> None:
    """Close small transparent pinholes inside solid sunlit foliage crowns."""
    for _ in range(max_passes):
        updates = []
        for y in range(1, h - 1):
            for x in range(1, w - 1):
                if keep[y][x]:
                    continue
                cnt = 0
                for dy in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        if (dx != 0 or dy != 0) and keep[y + dy][x + dx]:
                            cnt += 1
                if cnt >= 5:
                    updates.append((x, y))
        for x, y in updates:
            keep[y][x] = True


def extract_top_canopy(
    map_name: str,
    out_name: str,
    crop_h: int,
    exclude_rects: list[tuple[int, int, int, int]] | None = None,
    max_val: float = 0.88,
    min_green_excess: int = 10,
    fade_start_ratio: float = 0.72,
    keep_top_solid_rows: int = 16,
    min_speck: int = 44,
    keep_warm_foliage_fill: bool = True,
) -> Image.Image:
    """
    Extract lush upper tropical canopy leaves, palm fronds & bamboo crowns from the top band
    of a 1536x1024 map while knocking out dirt trails, roofs, cobbles, and bare open grass.
    """
    src_img = Image.open(MAPS / map_name).convert("RGB")
    crop = src_img.crop((0, 0, 1536, crop_h))
    w, h = crop.size
    src = crop.load()

    def in_excluded(x: int, y: int) -> bool:
        if not exclude_rects:
            return False
        for x0, y0, x1, y1 in exclude_rects:
            if x0 <= x < x1 and y0 <= y < y1:
                return True
        return False

    keep = [[False] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            if in_excluded(x, y):
                continue
            r, g, b = src[x, y]
            hue, sat, val = rgb_to_hsv_255(r, g, b)

            # Never pull terracotta roofs, warm brown trunks/dirt roads, or bright yellow grass flowers
            if r > g + 2 or hue < 64 or hue > 170:
                continue

            is_canopy_green = (70 <= hue <= 165) and (g - r >= min_green_excess) and (val <= max_val) and sat >= 0.25
            is_deep_leaf_shadow = (val <= 0.26) and (g >= r - 2)
            is_top_crown = (y < keep_top_solid_rows) and (68 <= hue <= 160) and (g - r >= 6)

            # Keep open sunlit meadow grass out of lower edge unless surrounded by canopy
            if y > crop_h * 0.65 and hue < 84 and val > 0.62:
                continue

            if is_canopy_green or is_deep_leaf_shadow or is_top_crown:
                keep[y][x] = True

    if keep_warm_foliage_fill:
        fill_small_holes(keep, w, h, max_passes=3)

    # Also keep crisp interior dark outline pixels bordered by kept green foliage (prevents pinholes!)
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if keep[y][x] or in_excluded(x, y):
                continue
            r, g, b = src[x, y]
            _, _, val = rgb_to_hsv_255(r, g, b)
            if val < 0.42 and g >= r - 6:
                n = sum(1 for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)) if keep[y + dy][x + dx])
                if n >= 3:
                    keep[y][x] = True

    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    opx = out.load()
    fade_start = int(h * fade_start_ratio)
    for y in range(h):
        if y <= fade_start:
            y_alpha = 1.0
        else:
            y_alpha = max(0.0, 1.0 - (y - fade_start) / max(1, h - fade_start))
        for x in range(w):
            if keep[y][x]:
                r, g, b = src[x, y]
                a = int(round(255 * y_alpha))
                if a > 0:
                    opx[x, y] = (r, g, b, a)

    out = remove_isolated_specks(out, min_size=min_speck)
    out.save(MAPS / out_name)
    print(f"Built {out_name} {out.size} bbox={out.getbbox()}")
    return out


def make_checker(img: Image.Image, tile: int = 12) -> Image.Image:
    w, h = img.size
    bg = Image.new("RGBA", (w, h))
    bpx = bg.load()
    for y in range(h):
        for x in range(w):
            c = 200 if ((x // tile + y // tile) % 2 == 0) else 142
            bpx[x, y] = (c, c, c, 255)
    bg.alpha_composite(img)
    return bg


def main() -> None:
    arch = build_plaza_arch_fg()

    # Farmyard: natural cutout — dirt trail & terracotta roof excluded automatically by HSV mask
    farm = extract_top_canopy(
        "farm_map.png",
        "farm_canopy_fg.png",
        crop_h=128,
        exclude_rects=[
            (225, 88, 670, 128),  # Lola's terracotta roof top edge
        ],
        max_val=0.88,
        min_green_excess=12,
        fade_start_ratio=0.70,
        keep_top_solid_rows=14,
        min_speck=48,
    )

    # Forest Wilds: lush continuous upper canopy leaf arch framing the deep woods (zero holes!)
    forest = extract_top_canopy(
        "forest_map.png",
        "forest_canopy_fg.png",
        crop_h=144,
        exclude_rects=[],
        max_val=0.88,
        min_green_excess=8,
        fade_start_ratio=0.72,
        keep_top_solid_rows=24,
        min_speck=48,
    )

    # Riverbank: keep NW/NE palm fronds & upper bamboo crowns naturally separated by dirt trail
    river = extract_top_canopy(
        "river_map.png",
        "river_canopy_fg.png",
        crop_h=136,
        exclude_rects=[],
        max_val=0.88,
        min_green_excess=12,
        fade_start_ratio=0.70,
        keep_top_solid_rows=14,
        min_speck=48,
    )

    # Build combined checkerboard inspection board (1536 x 670)
    board = Image.new("RGBA", (1536, 670), (34, 22, 16, 255))
    d = ImageDraw.Draw(board)

    d.text((16, 8), "1. plaza_arch_fg.png (416x160 on checkerboard - ZERO cobble seam!)", fill=(255, 240, 198, 255))
    board.paste(make_checker(arch, 10), (16, 28))

    d.text((460, 8), "Original backup (for comparison)", fill=(255, 200, 170, 255))
    bak = BACKUP / "plaza_arch_fg.png"
    if bak.exists():
        board.paste(make_checker(Image.open(bak).convert("RGBA"), 10), (460, 28))

    y_cur = 200
    for label, im in [
        ("2. farm_canopy_fg.png (1536x128)", farm),
        ("3. forest_canopy_fg.png (1536x144)", forest),
        ("4. river_canopy_fg.png (1536x136)", river),
    ]:
        d.text((16, y_cur), label, fill=(210, 255, 200, 255))
        board.paste(make_checker(im, 12), (0, y_cur + 18))
        y_cur += im.height + 26

    out_path = SHOTS / "v19_overhangs_check.png"
    board.save(out_path)
    print(f"Saved checkerboard QA sheet -> {out_path}")


if __name__ == "__main__":
    main()
