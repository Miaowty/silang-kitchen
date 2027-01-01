#!/usr/bin/env python3
"""
Generate strictly front-facing orthographic Stardew Valley-style 16-bit pixel art
for all 4 Silang Kitchen buildings:
  - eatery.png     (native 88x74 -> 176x148)
  - coop.png       (native 74x64 -> 148x128)
  - market.png     (native 78x68 -> 156x136)
  - blacksmith.png (native 82x71 -> 164x142)

Strict rules: ZERO isometric/diagonal tilt. Horizontal rooflines, straight vertical
walls, doors/counters/ramps facing straight south. Upscaled 2x with NEAREST.
"""
from pathlib import Path
from PIL import Image, ImageDraw

OUT_DIR = Path("/home/antigravity/silang-kitchen/public/assets/buildings")
PREVIEW_PATH = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16/scratch/ortho_buildings_preview.png"
)

OUTLINE = (44, 27, 18, 255)  # #2c1b12 warm espresso


def hex_c(s: str, a: int = 255) -> tuple[int, int, int, int]:
    s = s.lstrip("#")
    return (int(s[0:2], 16), int(s[2:4], 16), int(s[4:6], 16), a)


def px_rect(d: ImageDraw.ImageDraw, x0: int, y0: int, x1: int, y1: int, fill: str, outline: str | None = None) -> None:
    d.rectangle([x0, y0, x1, y1], fill=hex_c(fill), outline=hex_c(outline) if outline else None)


def apply_pixel_outline(img: Image.Image) -> Image.Image:
    """Add crisp 1px dark espresso border around all opaque pixels."""
    w, h = img.size
    src = img.copy()
    sp = src.load()
    dp = img.load()
    assert sp is not None and dp is not None
    for y in range(h):
        for x in range(w):
            if sp[x, y][3] > 0:
                continue
            for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                if 0 <= nx < w and 0 <= ny < h and sp[nx, ny][3] > 0:
                    dp[x, y] = OUTLINE
                    break
    return img


def draw_eatery() -> Image.Image:
    """Front-facing Grandma's Filipino Eatery (88x74 -> 176x148)."""
    w, h = 88, 74
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Brick chimney on right side of roof
    px_rect(d, 64, 2, 72, 16, "#a64c34", "#2c1b12")
    px_rect(d, 63, 1, 73, 4, "#c96a4b", "#2c1b12")
    px_rect(d, 65, 2, 71, 2, "#e08e6e")
    for cy in (6, 9, 12):
        d.line([(65, cy), (71, cy)], fill=hex_c("#6e2b1b"))
    d.point((68, 7), fill=hex_c("#6e2b1b"))
    d.point((66, 10), fill=hex_c("#6e2b1b"))
    d.point((70, 13), fill=hex_c("#6e2b1b"))

    # Wall base behind roof eaves (strictly rectangular front facade)
    px_rect(d, 6, 35, 81, 67, "#9c6238", "#2c1b12")
    # Vertical plank siding
    for x in range(8, 80, 4):
        d.line([(x, 36), (x, 63)], fill=hex_c("#7a4623"))
        d.line([(x + 1, 36), (x + 1, 63)], fill=hex_c("#b57647"))
    # Horizontal trim beam & eaves shadow
    px_rect(d, 7, 36, 80, 39, "#542d17")
    px_rect(d, 7, 40, 80, 40, "#703f21")
    # Corner timber posts
    px_rect(d, 6, 35, 9, 64, "#6b3b1e", "#2c1b12")
    px_rect(d, 7, 36, 7, 63, "#8f532c")
    px_rect(d, 78, 35, 81, 64, "#6b3b1e", "#2c1b12")
    px_rect(d, 79, 36, 79, 63, "#8f532c")

    # Stone foundation base
    px_rect(d, 5, 64, 82, 69, "#968c7d", "#2c1b12")
    for sx in range(6, 81, 6):
        px_rect(d, sx, 65, sx + 4, 67, "#b8ae9e")
        d.point((sx + 1, 65), fill=hex_c("#cfc6b8"))
        d.line([(sx + 5, 65), (sx + 5, 68)], fill=hex_c("#696054"))

    # --- Strictly Horizontal Terracotta Tile Roof (y=6..36) ---
    # Gable trapezoid facing straight front
    for row in range(30):
        y = 6 + row
        inset = max(0, int((22 - row) * 0.45)) if row < 12 else 0
        x0 = 4 + inset
        x1 = 83 - inset
        # Row base shade alternates smoothly top (sunlit) to bottom (rich terracotta)
        if row < 4:
            col = "#db723d"
        elif row < 10:
            col = "#cc5d2d"
        elif row < 20:
            col = "#b84c23"
        else:
            col = "#9e3b18"
        d.line([(x0, y), (x1, y)], fill=hex_c(col))

    # Top ridge beam
    px_rect(d, 9, 5, 78, 8, "#e38c4e", "#2c1b12")
    d.line([(10, 6), (77, 6)], fill=hex_c("#f5b67a"))
    # Scalloped clay barrel tile columns (strictly symmetric inside slope)
    for row_idx, ry in enumerate((10, 15, 20, 25, 30)):
        inset = max(0, int((22 - (ry - 6)) * 0.45)) if ry - 6 < 12 else 0
        for tx in range(6 + inset, 80 - inset, 5):
            if tx + 4 > 83 - inset:
                continue
            # Barrel highlight
            d.line([(tx + 1, ry), (tx + 3, ry)], fill=hex_c("#e37e49" if row_idx < 3 else "#cf6436"))
            d.line([(tx + 1, ry + 1), (tx + 1, ry + 3)], fill=hex_c("#f09b63" if row_idx < 2 else "#d97543"))
            # Groove shadow between tiles
            d.line([(tx, ry), (tx, ry + 4)], fill=hex_c("#752710"))
            # Scalloped bottom lip
            d.line([(tx + 1, ry + 4), (tx + 3, ry + 4)], fill=hex_c("#5e1d0b"))
            d.point((tx + 4, ry + 3), fill=hex_c("#752710"))

    # Crisp horizontal wooden fascia / eaves border
    px_rect(d, 2, 34, 85, 36, "#5c3318", "#2c1b12")
    d.line([(3, 35), (84, 35)], fill=hex_c("#8c542b"))

    # --- Left Open Serving Counter Window with Slatted Awning ---
    px_rect(d, 13, 45, 38, 57, "#381f13", "#2c1b12")  # dark cozy interior
    # Subtle warm interior wall glow & shelf
    px_rect(d, 14, 46, 37, 52, "#63381f")
    px_rect(d, 15, 50, 36, 51, "#4a2713")
    # Tiny steaming food bowls on shelf / counter
    for bx, bcol in ((18, "#f5ead4"), (24, "#e39c3b"), (31, "#d95f36")):
        px_rect(d, bx, 53, bx + 4, 55, bcol, "#2c1b12")
        d.line([(bx + 1, 52), (bx + 3, 52)], fill=hex_c("#7a3e1d"))
    # Serving counter ledge
    px_rect(d, 11, 56, 40, 58, "#c98b4d", "#2c1b12")
    d.line([(12, 56), (39, 56)], fill=hex_c("#e8b878"))
    # Lower apron panel under counter
    px_rect(d, 13, 59, 38, 63, "#7d4a26")
    # Horizontal striped fabric awning directly over counter
    px_rect(d, 11, 41, 40, 45, "#c2442c", "#2c1b12")
    for ax in range(13, 39, 6):
        px_rect(d, ax, 42, ax + 2, 44, "#fbf0d4")
    # Scalloped awning shadow
    for ax in range(12, 40, 2):
        d.point((ax, 46), fill=hex_c("#381f13"))

    # Glowing string paper lanterns hanging under the awning
    for lx in (15, 25, 36):
        d.point((lx, 46), fill=hex_c("#2c1b12"))
        px_rect(d, lx - 1, 47, lx + 1, 49, "#ffd54f", "#8a4b14")
        d.point((lx, 48), fill=hex_c("#fff9d6"))

    # --- Center-Right Wooden Front Door Facing Straight South ---
    px_rect(d, 44, 46, 58, 65, "#4a2713", "#2c1b12")
    px_rect(d, 46, 48, 56, 64, "#8f5129", "#2c1b12")
    # Vertical planks & panels
    px_rect(d, 48, 50, 54, 55, "#753f1e", "#4a2713")
    px_rect(d, 48, 57, 54, 62, "#753f1e", "#4a2713")
    # Brass doorknob & small top sign plaque
    px_rect(d, 54, 56, 55, 57, "#ffd54f")
    px_rect(d, 45, 42, 57, 45, "#e8c484", "#2c1b12")
    d.line([(47, 43), (55, 43)], fill=hex_c("#7a441f"))
    # Flat stone doorstep
    px_rect(d, 43, 66, 59, 71, "#b8ae9e", "#2c1b12")
    d.line([(44, 67), (58, 67)], fill=hex_c("#dfd7c8"))
    d.line([(44, 70), (58, 70)], fill=hex_c("#756c5f"))

    # --- Right Shuttered Warm Window + Flower Box ---
    px_rect(d, 63, 47, 74, 56, "#4a2713", "#2c1b12")
    px_rect(d, 65, 49, 72, 54, "#ffe082")
    px_rect(d, 65, 49, 68, 51, "#fff5c2")
    d.line([(68, 49), (68, 54)], fill=hex_c("#5c3318"))
    d.line([(65, 51), (72, 51)], fill=hex_c("#5c3318"))
    # Shutters
    px_rect(d, 61, 47, 63, 56, "#2e7d47", "#2c1b12")
    px_rect(d, 74, 47, 76, 56, "#2e7d47", "#2c1b12")
    # Flower box
    px_rect(d, 62, 56, 75, 59, "#7d4927", "#2c1b12")
    for fx, fc in ((64, "#e04848"), (68, "#ffd54f"), (72, "#ff8a65")):
        d.point((fx, 55), fill=hex_c("#388e3c"))
        d.point((fx + 1, 55), fill=hex_c(fc))
        d.point((fx, 54), fill=hex_c(fc))

    # Hanging wooden wall lantern next to door
    px_rect(d, 41, 49, 43, 52, "#ffd54f", "#2c1b12")
    d.point((42, 50), fill=hex_c("#fff9d6"))

    # Slight soft shadow dots under counter/door
    apply_pixel_outline(im)
    return im.resize((w * 2, h * 2), Image.Resampling.NEAREST)


def draw_coop() -> Image.Image:
    """Front-facing Bamboo & Nipa-Thatch Chicken/Livestock Coop (74x64 -> 148x128)."""
    w, h = 74, 64
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Short timber stilts
    for sx in (11, 58):
        px_rect(d, sx, 54, sx + 4, 60, "#6b3e1f", "#2c1b12")
        d.line([(sx + 1, 55), (sx + 1, 59)], fill=hex_c("#8f562e"))
    # Dark underside shadow between stilts
    px_rect(d, 16, 54, 57, 57, "#3d2211")

    # Main vertical bamboo plank front wall
    px_rect(d, 9, 30, 64, 54, "#c4944e", "#2c1b12")
    for x in range(11, 63, 4):
        d.line([(x, 31), (x, 53)], fill=hex_c("#8a5d29"))
        d.line([(x + 1, 31), (x + 1, 53)], fill=hex_c("#deb46c"))
        # bamboo segment knots
        d.line([(x + 1, 38), (x + 2, 38)], fill=hex_c("#8a5d29"))
        d.line([(x + 1, 46), (x + 2, 46)], fill=hex_c("#8a5d29"))
    # Horizontal bamboo crossbeams
    px_rect(d, 9, 30, 64, 33, "#7a4d22", "#2c1b12")
    px_rect(d, 9, 51, 64, 54, "#8a5a2b", "#2c1b12")
    d.line([(10, 52), (63, 52)], fill=hex_c("#c9984f"))

    # --- Horizontal Layered Nipa Straw Thatch Roof (y=5..31) ---
    for row in range(26):
        y = 5 + row
        inset = max(0, int((11 - row) * 0.6)) if row < 11 else 0
        x0 = 3 + inset
        x1 = 70 - inset
        col = "#e0b75c" if row < 6 else "#cfa042" if row < 15 else "#b5832c"
        d.line([(x0, y), (x1, y)], fill=hex_c(col))

    # Top bamboo ridge beam
    px_rect(d, 10, 4, 63, 7, "#8c612c", "#2c1b12")
    d.line([(11, 5), (62, 5)], fill=hex_c("#c49752"))

    # Overlapping straw thatch tiers
    for ty, col_hi, col_lo in ((12, "#edd07e", "#8f611b"), (19, "#e3be64", "#825516"), (26, "#d4aa4c", "#6e4410")):
        for tx in range(5, 69, 3):
            d.line([(tx, ty), (tx, ty + 3)], fill=hex_c(col_hi))
            d.line([(tx + 1, ty + 1), (tx + 1, ty + 4)], fill=hex_c(col_lo))
            if tx % 6 == 0:
                d.point((tx, ty + 4), fill=hex_c(col_lo))
    # Jagged tufted bottom eaves
    for tx in range(4, 70, 2):
        drop = 31 + (tx % 3 == 0)
        d.line([(tx, 29), (tx, drop)], fill=hex_c("#9e6f22" if tx % 4 == 0 else "#c7973c"))

    # Square coop window (left)
    px_rect(d, 15, 38, 25, 46, "#4a2713", "#2c1b12")
    px_rect(d, 17, 40, 23, 44, "#26140b")
    d.line([(20, 40), (20, 44)], fill=hex_c("#9c6b36"))
    d.line([(17, 42), (23, 42)], fill=hex_c("#9c6b36"))

    # Chicken/animal entrance doorway (center-right)
    px_rect(d, 31, 41, 43, 53, "#542d17", "#2c1b12")
    px_rect(d, 33, 43, 41, 53, "#24130a")

    # Straight wooden ramp facing straight SOUTH
    px_rect(d, 32, 52, 42, 62, "#b57b42", "#2c1b12")
    for ry in (54, 57, 60):
        d.line([(33, ry), (41, ry)], fill=hex_c("#6e421d"))
        d.line([(33, ry - 1), (41, ry - 1)], fill=hex_c("#d9a462"))

    # Side grain sack & hay nest detail (right)
    px_rect(d, 51, 44, 59, 53, "#d9be82", "#2c1b12")
    px_rect(d, 52, 45, 58, 47, "#b59553")
    px_rect(d, 53, 42, 57, 44, "#d9be82", "#2c1b12")
    # Cute painted wooden sign with egg glyph
    px_rect(d, 48, 36, 56, 41, "#f2e2c2", "#2c1b12")
    px_rect(d, 51, 37, 53, 40, "#fffdf5", "#8a5d29")

    # Tiny side fence posts flanking base
    for fx in (4, 65):
        px_rect(d, fx, 49, fx + 4, 58, "#9c6b36", "#2c1b12")
        d.line([(fx + 1, 50), (fx + 1, 57)], fill=hex_c("#c9984f"))

    apply_pixel_outline(im)
    return im.resize((w * 2, h * 2), Image.Resampling.NEAREST)


def draw_market() -> Image.Image:
    """Front-facing Wet Market Produce Stall (78x68 -> 156x136)."""
    w, h = 78, 68
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Interior dark wooden backdrop behind stall counter
    px_rect(d, 9, 25, 68, 56, "#4d2c19", "#2c1b12")
    px_rect(d, 11, 27, 66, 41, "#6b3e24")
    # Hanging garlic / chili strings from interior beam
    for hx in (18, 26, 52, 60):
        d.line([(hx, 27), (hx, 34)], fill=hex_c("#c9a56b"))
        for hy in (30, 33, 36):
            col = "#f5ead4" if hx < 40 else "#d9412e"
            px_rect(d, hx - 1, hy, hx + 1, hy + 1, col, "#2c1b12")

    # Interior shelf
    px_rect(d, 11, 39, 66, 41, "#9c6238", "#2c1b12")

    # Sturdy vertical timber front support posts
    for px in (7, 67):
        px_rect(d, px, 23, px + 3, 58, "#7d4927", "#2c1b12")
        d.line([(px + 1, 24), (px + 1, 57)], fill=hex_c("#a86a3e"))

    # --- Horizontal Striped Canopy Roof (strictly straight across, y=6..26) ---
    # Back slant flat roof
    for x in range(4, 74):
        stripe = ((x - 4) // 7) % 2 == 0
        col_top = "#d94b38" if stripe else "#fbf0d4"
        col_mid = "#bd3726" if stripe else "#ebd9b0"
        col_bot = "#942416" if stripe else "#cbb383"
        d.line([(x, 7), (x, 12)], fill=hex_c(col_top))
        d.line([(x, 13), (x, 20)], fill=hex_c(col_mid))
        d.line([(x, 21), (x, 25)], fill=hex_c(col_bot))
    px_rect(d, 4, 6, 73, 7, "#822014", "#2c1b12")
    # Scalloped valance flaps hanging straight down
    for x in range(4, 74, 7):
        stripe = ((x - 4) // 7) % 2 == 0
        col = "#bd3726" if stripe else "#f5e6c4"
        px_rect(d, x, 24, min(73, x + 6), 27, col, "#2c1b12")
        d.line([(x + 1, 28), (min(72, x + 5), 28)], fill=hex_c(col))

    # --- Front Wooden Counter (straight horizontal, y=42..58) ---
    px_rect(d, 6, 42, 71, 46, "#c98b4d", "#2c1b12")
    d.line([(7, 43), (70, 43)], fill=hex_c("#e8b878"))
    px_rect(d, 7, 46, 70, 58, "#8f542a", "#2c1b12")
    for vx in range(11, 69, 6):
        d.line([(vx, 47), (vx, 57)], fill=hex_c("#693919"))
        d.line([(vx + 1, 47), (vx + 1, 57)], fill=hex_c("#b06e3c"))
    px_rect(d, 6, 57, 71, 59, "#5c3318", "#2c1b12")

    # Produce Crates lined squarely on counter
    crates = [
        (11, "#4caf50", "#81c784"),  # water spinach greens
        (25, "#e08e26", "#ffd54f"),  # calamansi / mango
        (39, "#d93b2b", "#ff7043"),  # chili peppers
        (53, "#7b4397", "#ba68c8"),  # sweet yam / ube
    ]
    for cx, c_dark, c_hi in crates:
        px_rect(d, cx, 38, cx + 11, 45, "#a66c38", "#2c1b12")
        # piled veggies inside
        for vx in range(cx + 1, cx + 10, 3):
            px_rect(d, vx, 36, vx + 2, 40, c_dark, "#2c1b12")
            d.point((vx + 1, 36), fill=hex_c(c_hi))
        d.line([(cx + 1, 41), (cx + 10, 41)], fill=hex_c("#75441d"))

    # Floor crates / burlap sacks straight across bottom front
    for bx, bcol, vcol in ((10, "#d4b077", "#66bb6a"), (24, "#b88246", "#ffa726"), (56, "#d4b077", "#ef5350")):
        px_rect(d, bx, 56, bx + 9, 64, bcol, "#2c1b12")
        d.line([(bx + 1, 57), (bx + 8, 57)], fill=hex_c(vcol))
        d.line([(bx + 2, 56), (bx + 7, 56)], fill=hex_c(vcol))
    # Wicker basket right front
    px_rect(d, 40, 56, 51, 64, "#c9974c", "#2c1b12")
    d.line([(41, 59), (50, 59)], fill=hex_c("#7a5020"))
    d.line([(41, 61), (50, 61)], fill=hex_c("#7a5020"))
    for vx in (42, 45, 48):
        px_rect(d, vx, 54, vx + 2, 56, "#fff5db", "#5c3318")

    apply_pixel_outline(im)
    return im.resize((w * 2, h * 2), Image.Resampling.NEAREST)


def draw_blacksmith() -> Image.Image:
    """Front-facing Stone Town Blacksmith Forge (82x71 -> 164x142)."""
    w, h = 82, 71
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)

    # Tall brick chimney on top-right
    px_rect(d, 58, 2, 69, 20, "#994a36", "#2c1b12")
    px_rect(d, 56, 1, 71, 5, "#b86248", "#2c1b12")
    for cy in (8, 12, 16):
        d.line([(59, cy), (68, cy)], fill=hex_c("#612819"))
    # Wispy pixel smoke puff
    px_rect(d, 61, 0, 66, 1, "#d9d4cc")

    # Main stone block facade (straight vertical walls)
    px_rect(d, 6, 33, 75, 65, "#87827d", "#2c1b12")
    # Staggered masonry courses
    for row_i, sy in enumerate(range(35, 64, 5)):
        d.line([(7, sy), (74, sy)], fill=hex_c("#595450"))
        offset = 0 if row_i % 2 == 0 else 5
        for sx in range(7 + offset, 74, 10):
            d.line([(sx, sy - 4), (sx, sy)], fill=hex_c("#595450"))
            d.line([(sx + 1, sy - 4), (sx + 7, sy - 4)], fill=hex_c("#a6a099"))

    # Thick dark stone corner quoins
    for qy in range(34, 62, 6):
        px_rect(d, 5, qy, 9, qy + 4, "#6b6661", "#2c1b12")
        px_rect(d, 72, qy, 76, qy + 4, "#6b6661", "#2c1b12")

    # --- Horizontal Slate-Stone Shingle Roof (y=9..34) ---
    for row in range(25):
        y = 9 + row
        inset = max(0, int((10 - row) * 0.5)) if row < 10 else 0
        col = "#696e75" if row < 8 else "#565b61" if row < 17 else "#44484d"
        d.line([(4 + inset, y), (77 - inset, y)], fill=hex_c(col))

    px_rect(d, 9, 8, 72, 11, "#7c838c", "#2c1b12")
    d.line([(10, 9), (71, 9)], fill=hex_c("#a4adb8"))

    # Shingle grid texture (clamped neatly inside roof slope)
    for ry in (14, 19, 24, 29):
        row_inset = max(0, int((10 - (ry - 9)) * 0.5)) if (ry - 9) < 10 else 0
        d.line([(4 + row_inset, ry), (77 - row_inset, ry)], fill=hex_c("#2d3033"))
        off = 3 if (ry // 5) % 2 == 0 else 0
        for rx in range(6 + row_inset + off, 75 - row_inset, 6):
            d.line([(rx, ry - 4), (rx, ry)], fill=hex_c("#363a3e"))
            hi_end = min(75 - row_inset, rx + 4)
            if hi_end >= rx + 1:
                d.line([(rx + 1, ry - 3), (hi_end, ry - 3)], fill=hex_c("#7f8690"))

    # Heavy horizontal roof beam
    px_rect(d, 2, 32, 79, 35, "#423e3a", "#2c1b12")
    d.line([(3, 33), (78, 33)], fill=hex_c("#78716b"))

    # --- Left Iron-Banded Wooden Door ---
    px_rect(d, 13, 44, 29, 64, "#3b2316", "#2c1b12")
    px_rect(d, 15, 46, 27, 63, "#7a4626", "#2c1b12")
    for dx in (19, 23):
        d.line([(dx, 47), (dx, 62)], fill=hex_c("#522c14"))
    # Iron straps & ring
    px_rect(d, 15, 50, 27, 51, "#3b4248")
    px_rect(d, 15, 58, 27, 59, "#3b4248")
    px_rect(d, 24, 54, 26, 56, "#cfd8dc", "#2c1b12")

    # Small hanging anvil sign over door
    px_rect(d, 15, 38, 27, 42, "#5c3318", "#2c1b12")
    px_rect(d, 18, 39, 24, 41, "#cfd8dc")

    # --- Right Glowing Arched Furnace Hearth ---
    px_rect(d, 40, 42, 66, 63, "#544e4a", "#2c1b12")
    # Brick arch surround
    for ax in range(42, 65, 4):
        px_rect(d, ax, 42, ax + 3, 44, "#9e4c36", "#2c1b12")
    # Dark arched firebox interior
    px_rect(d, 44, 46, 62, 62, "#241008", "#2c1b12")
    # Warm roaring fire embers inside
    px_rect(d, 46, 54, 60, 61, "#d9411e")
    px_rect(d, 48, 52, 58, 60, "#f57c00")
    px_rect(d, 50, 50, 56, 59, "#ffca28")
    px_rect(d, 52, 54, 55, 58, "#fff59d")
    # Coal logs across bottom
    px_rect(d, 45, 60, 61, 62, "#381c0f")

    # Stone step under door
    px_rect(d, 12, 64, 30, 67, "#b5aea3", "#2c1b12")

    # Iron Anvil on flat tree-stump block sitting straight in front (right)
    px_rect(d, 58, 60, 68, 68, "#7d4927", "#2c1b12")
    px_rect(d, 59, 60, 67, 62, "#c9985c")
    # Anvil silhouette
    px_rect(d, 56, 53, 70, 56, "#4f5861", "#2c1b12")
    px_rect(d, 59, 56, 67, 59, "#373e45", "#2c1b12")
    px_rect(d, 57, 59, 69, 61, "#4f5861", "#2c1b12")
    d.line([(57, 53), (69, 53)], fill=hex_c("#95a3b0"))
    px_rect(d, 53, 53, 56, 55, "#697580", "#2c1b12")  # left anvil horn

    # Quenching wooden water bucket next to hearth
    px_rect(d, 35, 57, 43, 66, "#7d4927", "#2c1b12")
    px_rect(d, 36, 58, 42, 60, "#4fc3f7")
    d.line([(36, 62), (42, 62)], fill=hex_c("#3b4248"))

    apply_pixel_outline(im)
    return im.resize((w * 2, h * 2), Image.Resampling.NEAREST)


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    builders = [
        ("eatery.png", draw_eatery),
        ("coop.png", draw_coop),
        ("market.png", draw_market),
        ("blacksmith.png", draw_blacksmith),
    ]
    imgs: list[tuple[str, Image.Image]] = []
    for fname, fn in builders:
        im = fn()
        im.save(OUT_DIR / fname, "PNG")
        imgs.append((fname, im))
        print(f"Saved {OUT_DIR / fname} ({im.size[0]}x{im.size[1]})")

    # Visual verification sheet on tropical grass (matching game floor!)
    PREVIEW_PATH.parent.mkdir(parents=True, exist_ok=True)
    board = Image.new("RGBA", (820, 220), hex_c("#6da649"))
    d = ImageDraw.Draw(board)
    # Subtle grass tiles
    for ty in range(0, 220, 16):
        for tx in range(0, 820, 16):
            d.rectangle([tx + 2, ty + 2, tx + 5, ty + 4], fill=hex_c("#7bb553"))
            d.rectangle([tx + 10, ty + 10, tx + 12, ty + 12], fill=hex_c("#5a8f3b"))

    x = 24
    for fname, im in imgs:
        # soft elliptical shadow under building base
        d.ellipse([x + 6, 172, x + im.width - 6, 188], fill=(28, 16, 8, 90))
        board.alpha_composite(im, (x, 180 - im.height))
        d.rectangle([x, 190, x + im.width, 210], fill=(44, 27, 18, 225))
        d.text((x + 8, 195), fname.replace(".png", "").upper(), fill=(251, 243, 226, 255))
        x += im.width + 32

    board.convert("RGB").save(PREVIEW_PATH, "PNG")
    print(f"Saved preview sheet to {PREVIEW_PATH}")


if __name__ == "__main__":
    main()
