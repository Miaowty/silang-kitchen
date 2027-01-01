#!/usr/bin/env python3
"""
Silang Kitchen v15 — True Flat 16-Bit Pixel-Art Terrain Tileset & Unified Sprite Harmonizer.

Replaces blurry AI full-map paintings with a crisp, seamless 16x16 logical-pixel
(32x32 @ 2x camera zoom) flat tilemap so EVERY house, tree, bush, flower, grass tuft,
stone, fence, lamppost, bench, and scarecrow is a crisp depth-sorted pixel sprite
sharing one unified pixel grid and warm umber (#3b2113) outline palette.
"""

from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path("/home/antigravity/silang-kitchen")
PUB = ROOT / "public" / "assets"
TILES = PUB / "tiles"
ART = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16"
)
SHOTS = ART / "screenshots"
SHOTS.mkdir(parents=True, exist_ok=True)

WARM_UMBER = (59, 33, 19)  # #3b2113 unified warm RPG outline


def h2(x: int, y: int, seed: int = 0) -> int:
    """Deterministic pixel hash."""
    n = (x * 374761393 + y * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return (n ^ (n >> 16)) & 0xFF


def up2(im: Image.Image) -> Image.Image:
    """Scale crisp 1x logical pixel art to exact 2x camera-zoom texture."""
    return im.resize((im.width * 2, im.height * 2), Image.Resampling.NEAREST)


def make_flat_grass(
    base: tuple[int, int, int],
    light: tuple[int, int, int],
    mid_dark: tuple[int, int, int],
    blade: tuple[int, int, int],
    seed: int,
) -> Image.Image:
    """64x64 logical (4x4 tiles of 16x16) crisp, calm sunlit Stardew-style flat grass."""
    im = Image.new("RGBA", (64, 64), base + (255,))
    px = im.load()

    # Soft, low-contrast broad sunlit grass variation (zero noisy pixel static!)
    for y in range(64):
        for x in range(64):
            v = h2(x // 4, y // 4, seed)
            v2 = h2(x // 2, y // 2, seed + 17)
            if v < 48 and v2 < 120:
                px[x, y] = light + (255,)
            elif v > 210 and v2 < 110:
                px[x, y] = mid_dark + (255,)

    # Quiet sparse 2px micro grass blades (only 2 per 16x16 tile so sprite grass tufts pop!)
    for ty in range(4):
        for tx in range(4):
            for k in range(2):
                rx = tx * 16 + 3 + (h2(tx * 7 + k, ty * 11, seed + 99) % 10)
                ry = ty * 16 + 4 + (h2(tx * 13, ty * 5 + k, seed + 131) % 9)
                px[rx % 64, ry % 64] = blade + (255,)
                px[(rx + 1) % 64, (ry - 1) % 64] = light + (255,)

    return up2(im)


def make_flat_dirt() -> Image.Image:
    """64x64 logical calm sunlit golden-ochre packed earth road."""
    base = (220, 166, 90)      # #dca65a
    light = (229, 178, 106)    # #e5b26a
    dark = (206, 152, 78)      # #ce984e
    pebble = (188, 134, 66)    # #bc8642
    im = Image.new("RGBA", (64, 64), base + (255,))
    px = im.load()

    for y in range(64):
        for x in range(64):
            v2 = h2(x // 2, y // 2, 409)
            if v2 < 34:
                px[x, y] = light + (255,)
            elif v2 > 224:
                px[x, y] = dark + (255,)

    for ty in range(4):
        for tx in range(4):
            rx = tx * 16 + 3 + (h2(tx, ty, 455) % 10)
            ry = ty * 16 + 3 + (h2(tx + 9, ty + 3, 461) % 10)
            px[rx, ry] = pebble + (255,)
            px[(rx + 1) % 64, ry] = light + (255,)

    return up2(im)


def make_flat_soil_bed() -> Image.Image:
    """64x64 logical rich warm farm soil bed (clean canvas for tilled/watered crop plots)."""
    base = (166, 112, 60)      # #a6703c
    light = (176, 122, 68)     # #b07a44
    dark = (154, 102, 52)      # #9a6634
    im = Image.new("RGBA", (64, 64), base + (255,))
    px = im.load()
    for y in range(64):
        for x in range(64):
            v = h2(x // 2, y // 2, 503)
            if v < 36:
                px[x, y] = light + (255,)
            elif v > 220:
                px[x, y] = dark + (255,)
    return up2(im)


def make_flat_cobble() -> Image.Image:
    """64x64 logical 100% SEAMLESS warm sunlit sandstone cobblestone plaza tiles."""
    mortar = (164, 140, 110)   # #a48c6e — soft warm mortar (never harsh grid!)
    stones = [
        (212, 190, 156),       # #d4be9c
        (220, 199, 166),       # #dcc7a6
        (202, 178, 144),       # #cab290
        (216, 194, 160),       # #d8c2a0
    ]
    hi = (232, 214, 184)       # #e8d6b8
    sh = (184, 160, 128)       # #b8a080

    im = Image.new("RGBA", (64, 64), mortar + (255,))
    px = im.load()

    row_h = 8
    for row in range(8):
        y0 = row * row_h
        offset = 4 if (row % 2 == 1) else 0
        for col in range(8):
            x0 = (col * 8 + offset) % 64
            base_c = stones[h2(col, row, 613) % len(stones)]
            for dy in range(1, row_h):
                for dx in range(1, 8):
                    if (dx in (1, 7) and dy in (1, row_h - 1)):
                        continue
                    xx = (x0 + dx) % 64
                    yy = (y0 + dy) % 64
                    if dy == 1:
                        c = hi
                    elif dy == row_h - 1:
                        c = sh
                    else:
                        n = h2(xx, yy, 631)
                        c = hi if n < 12 else (sh if n > 246 else base_c)
                    px[xx, yy] = c + (255,)

    return up2(im)


def make_flat_sand() -> Image.Image:
    """64x64 logical warm golden riverbank sand."""
    base = (232, 200, 132)     # #e8c884
    light = (242, 214, 152)    # #f2d698
    dark = (214, 178, 110)     # #d6b26e
    im = Image.new("RGBA", (64, 64), base + (255,))
    px = im.load()
    for y in range(64):
        for x in range(64):
            v = h2(x, y, 701)
            if v < 28 or (y % 8 == 2 and (x + y) % 11 < 3):
                px[x, y] = light + (255,)
            elif v > 228:
                px[x, y] = dark + (255,)
    return up2(im)


def make_flat_water(frame_idx: int) -> Image.Image:
    """64x64 logical sparkling tropical cerulean water (2 smooth animation frames)."""
    base = (66, 158, 188)      # #429ebc
    deep = (54, 142, 174)      # #368eae
    mid = (84, 176, 204)       # #54b0cc
    glint = (176, 232, 246)    # #b0e8f6
    white = (224, 248, 255)    # #e0f8ff
    im = Image.new("RGBA", (64, 64), base + (255,))
    px = im.load()

    shift = frame_idx * 4
    for y in range(64):
        for x in range(64):
            if ((y // 4) + ((x + shift) // 8)) % 2 == 0:
                px[x, y] = deep + (255,)
            if h2((x + shift) % 64, y, 809) < 22:
                px[x, y] = mid + (255,)

    # Crisp horizontal pixel wave highlights
    for wy in range(3, 64, 8):
        for wx in range(0, 64, 16):
            ox = (wx + shift + ((wy // 8) % 2) * 7) % 64
            for dx in range(4):
                px[(ox + dx) % 64, wy] = glint + (255,)
            px[(ox + 1) % 64, wy] = white + (255,)

    return up2(im)


def make_grass_edges() -> dict[str, Image.Image]:
    """Crisp 16x16 logical scalloped grass overhang borders for dirt/sand/cobble edges."""
    g_mid = (118, 179, 60)     # #76b33c (exact flat grass base)
    g_hi = (136, 196, 72)      # #88c448
    g_dark = (82, 134, 42)     # #52862a
    rim = (64, 102, 34)        # #406622 (crisp warm grass-edge shadow)

    # North edge (grass sits above, overhangs downward into top 4px of path tile)
    n = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    npx = n.load()
    profile = [3, 4, 3, 2, 3, 4, 4, 3, 2, 3, 4, 3, 2, 3, 4, 3]
    for x in range(16):
        depth = profile[x]
        for y in range(depth):
            if y == depth - 1:
                npx[x, y] = rim + (255,)
            elif y == depth - 2:
                npx[x, y] = g_dark + (255,)
            else:
                npx[x, y] = (g_hi if (x + y) % 3 == 0 else g_mid) + (255,)

    s = n.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    w = n.transpose(Image.Transpose.TRANSPOSE)
    e = w.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return {
        "edge_grass_n.png": up2(n),
        "edge_grass_s.png": up2(s),
        "edge_grass_w.png": up2(w),
        "edge_grass_e.png": up2(e),
    }


def make_stone_curb_edges() -> dict[str, Image.Image]:
    """Crisp 16x16 logical raised warm sandstone curb trim for cobblestone plazas."""
    curb_hi = (232, 212, 176)
    curb_mid = (194, 164, 126)
    curb_dark = (128, 100, 74)
    n = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    npx = n.load()
    for x in range(16):
        npx[x, 0] = curb_dark + (255,)
        npx[x, 1] = curb_hi + (255,)
        npx[x, 2] = (curb_dark if x % 8 == 0 else curb_mid) + (255,)
    s = n.transpose(Image.Transpose.FLIP_TOP_BOTTOM)
    w = n.transpose(Image.Transpose.TRANSPOSE)
    e = w.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    return {
        "edge_stone_n.png": up2(n),
        "edge_stone_s.png": up2(s),
        "edge_stone_w.png": up2(w),
        "edge_stone_e.png": up2(e),
    }


def make_foam_edge() -> Image.Image:
    """Crisp 16x16 shoreline foam edge where riverbank sand meets river water."""
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    px = im.load()
    sand_wet = (182, 146, 88)
    foam = (224, 248, 255)
    aqua = (132, 212, 232)
    prof = [3, 4, 4, 3, 2, 3, 4, 3, 3, 4, 4, 3, 2, 3, 4, 3]
    for x in range(16):
        d = prof[x]
        px[x, 0] = sand_wet + (255,)
        for y in range(1, d):
            px[x, y] = (foam if y == d - 1 else aqua) + (255,)
    return up2(im)


def make_bamboo_fences() -> tuple[Image.Image, Image.Image]:
    """Crisp 16x16 logical golden-bamboo Stardew-style horizontal & vertical fence tiles."""
    out_c = WARM_UMBER + (255,)
    hi = (226, 178, 96, 255)
    mid = (192, 138, 62, 255)
    dark = (146, 98, 40, 255)
    sh = (42, 62, 20, 110)

    # Horizontal fence
    fh = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(fh)
    # Ground shadow
    d.rectangle([0, 13, 15, 15], fill=sh)
    # 2 horizontal rails
    for ry in (5, 10):
        d.rectangle([0, ry, 15, ry + 2], fill=out_c)
        d.line([0, ry + 1, 15, ry + 1], fill=mid)
        for x in range(0, 16, 4):
            d.point((x, ry + 1), fill=hi)
    # 2 vertical posts at x=2..4 and x=11..13
    for px0 in (2, 11):
        d.rectangle([px0, 2, px0 + 3, 14], fill=out_c)
        d.rectangle([px0 + 1, 3, px0 + 2, 13], fill=mid)
        d.line([px0 + 1, 3, px0 + 1, 12], fill=hi)
        d.point((px0 + 2, 13), fill=dark)
        d.line([px0 + 1, 7, px0 + 2, 7], fill=dark)  # bamboo node

    # Vertical fence
    fv = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    dv = ImageDraw.Draw(fv)
    dv.rectangle([5, 0, 11, 15], fill=sh)
    # Vertical side rails
    dv.rectangle([6, 0, 9, 15], fill=out_c)
    dv.rectangle([7, 0, 8, 15], fill=mid)
    dv.line([7, 0, 7, 15], fill=hi)
    # Center post cap
    dv.rectangle([5, 4, 10, 13], fill=out_c)
    dv.rectangle([6, 5, 9, 12], fill=mid)
    dv.line([6, 5, 6, 11], fill=hi)
    dv.line([6, 8, 9, 8], fill=dark)
    return up2(fh), up2(fv)


def make_soil_plots() -> tuple[Image.Image, Image.Image]:
    """Crisp 16x16 logical tilled & watered soil tiles harmonized with soil_bed_patch.png."""
    def build(watered: bool) -> Image.Image:
        im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
        px = im.load()
        base = (92, 58, 32) if watered else (138, 86, 44)
        hi = (114, 74, 44) if watered else (158, 102, 54)
        furrow = (66, 40, 22) if watered else (104, 62, 30)
        rim = (76, 46, 26) if watered else (112, 68, 34)
        for y in range(1, 15):
            for x in range(1, 15):
                if (x in (1, 14) and y in (1, 14)):
                    continue
                if x in (1, 14) or y in (1, 14):
                    px[x, y] = rim + (225,)
                elif y % 3 == 0:
                    px[x, y] = furrow + (245,)
                elif y % 3 == 1:
                    px[x, y] = hi + (240,)
                else:
                    px[x, y] = base + (240,)
        return up2(im)
    return build(False), build(True)


def clean_purple_outlines(path: Path) -> None:
    """Shift any residual dark-magenta/purple outline tint on legacy sprites to clean warm umber #3b2113."""
    if not path.exists():
        return
    im = Image.open(path).convert("RGBA")
    px = im.load()
    w, h = im.size
    changed = 0
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 128:
                if a > 0:
                    px[x, y] = (0, 0, 0, 0)
                    changed += 1
                continue
            # Detect purple/magenta fringe or dark purple outline pixels
            is_purple_outline = (r > g + 16 and b > g + 14 and r < 145 and b < 145)
            is_bright_magenta = (r > 180 and b > 170 and g < 105)
            if is_bright_magenta:
                # If on edge, remove; if interior dark outline, replace with warm umber
                px[x, y] = WARM_UMBER + (255,)
                changed += 1
            elif is_purple_outline:
                px[x, y] = (
                    int(r * 0.35 + WARM_UMBER[0] * 0.65),
                    int(g * 0.35 + WARM_UMBER[1] * 0.65),
                    int(b * 0.35 + WARM_UMBER[2] * 0.65),
                    255,
                )
                changed += 1
            elif a < 255:
                px[x, y] = (r, g, b, 255)
    if changed:
        im.save(path)
        print(f"Cleaned {changed:4d} outline/halo pixels in {path.relative_to(PUB)}")


def main() -> None:
    TILES.mkdir(parents=True, exist_ok=True)

    # 1. Generate Crisp Flat 16-bit Pixel-Art Terrain Tileset
    grass = make_flat_grass(
        base=(118, 179, 60),      # #76b33c sunlit Stardew meadow
        light=(134, 194, 70),     # #86c246
        mid_dark=(104, 164, 52),  # #68a434
        blade=(90, 146, 44),      # #5a922c
        seed=101,
    )
    grass.save(TILES / "grass_patch.png")

    forest_grass = make_flat_grass(
        base=(82, 140, 52),       # #528c34 lush tropical woodland
        light=(96, 156, 62),      # #609c3e
        mid_dark=(70, 124, 44),   # #467c2c
        blade=(58, 108, 36),      # #3a6c24
        seed=207,
    )
    forest_grass.save(TILES / "grass_forest_patch.png")

    make_flat_dirt().save(TILES / "dirt_patch.png")
    make_flat_soil_bed().save(TILES / "soil_bed_patch.png")
    make_flat_cobble().save(TILES / "stone_patch.png")
    make_flat_sand().save(TILES / "sand_patch.png")
    make_flat_water(0).save(TILES / "water_patch_0.png")
    make_flat_water(1).save(TILES / "water_patch_1.png")

    for name, img in make_grass_edges().items():
        img.save(TILES / name)
    for name, img in make_stone_curb_edges().items():
        img.save(TILES / name)
    make_foam_edge().save(TILES / "edge_foam_n.png")

    fh, fv = make_bamboo_fences()
    fh.save(TILES / "fence_h.png")
    fv.save(TILES / "fence_v.png")

    tilled, watered = make_soil_plots()
    tilled.save(TILES / "tilled.png")
    watered.save(TILES / "watered.png")
    print("Generated crisp 16-bit flat tileset in public/assets/tiles/")

    # 2. Clean purple/magenta fringes on ALL standalone building & decor sprites
    sprite_targets = [
        PUB / "buildings" / "eatery.png",
        PUB / "buildings" / "market.png",
        PUB / "buildings" / "blacksmith.png",
        PUB / "buildings" / "coop.png",
        PUB / "buildings" / "barn.png",
        PUB / "buildings" / "prep_shed.png",
        PUB / "decor" / "plaza_fountain.png",
        PUB / "decor" / "scarecrow.png",
        PUB / "decor" / "fiesta_arch.png",
        PUB / "decor" / "lamp_post.png",
        PUB / "decor" / "plaza_bench.png",
        PUB / "decor" / "trail_sign.png",
        PUB / "decor" / "river_dock.png",
        PUB / "decor" / "market_barrels.png",
        PUB / "decor" / "marigold_pot.png",
        PUB / "decor" / "banga_jar.png",
        PUB / "decor" / "fern_rock.png",
        PUB / "decor" / "reeds_lilies.png",
        PUB / "nature" / "farm_well.png",
        PUB / "nature" / "notice_board.png",
        PUB / "nature" / "bamboo_clump.png",
        PUB / "nature" / "iron_ore.png",
        PUB / "nature" / "river_ore_node.png",
    ]
    for sp in sprite_targets:
        clean_purple_outlines(sp)

    # 3. Compose a crisp visual verification board (Farmyard + Town Plaza mockup on the new flat tileset!)
    W, H = 640, 448  # 20x14 tiles @ 32px (exact 2x screen scale!)
    g_im = Image.open(TILES / "grass_patch.png").convert("RGBA")
    d_im = Image.open(TILES / "dirt_patch.png").convert("RGBA")
    s_im = Image.open(TILES / "stone_patch.png").convert("RGBA")
    sb_im = Image.open(TILES / "soil_bed_patch.png").convert("RGBA")
    en = Image.open(TILES / "edge_grass_n.png").convert("RGBA")
    es = Image.open(TILES / "edge_grass_s.png").convert("RGBA")
    ew = Image.open(TILES / "edge_grass_w.png").convert("RGBA")
    ee = Image.open(TILES / "edge_grass_e.png").convert("RGBA")

    def tile_crop(sheet: Image.Image, tx: int, ty: int) -> Image.Image:
        fx, fy = (tx % 4) * 32, (ty % 4) * 32
        return sheet.crop((fx, fy, fx + 32, fy + 32))

    # Left half: Farmyard sample
    farm_c = Image.new("RGBA", (W, H))
    for ty in range(14):
        for tx in range(20):
            is_dirt = (tx in (10, 11, 12)) or (ty in (7, 8) and tx >= 3)
            is_soil = (2 <= tx <= 8 and 9 <= ty <= 12)
            base = d_im if is_dirt else (sb_im if is_soil else g_im)
            farm_c.paste(tile_crop(base, tx, ty), (tx * 32, ty * 32))
            if is_dirt:
                if ty > 0 and not ((tx in (10, 11, 12)) or (ty - 1 in (7, 8) and tx >= 3)):
                    farm_c.alpha_composite(en, (tx * 32, ty * 32))
                if ty < 13 and not ((tx in (10, 11, 12)) or (ty + 1 in (7, 8) and tx >= 3)) and not (2 <= tx <= 8 and 9 <= ty + 1 <= 12):
                    farm_c.alpha_composite(es, (tx * 32, ty * 32))
                if tx > 0 and not ((tx - 1 in (10, 11, 12)) or (ty in (7, 8) and tx - 1 >= 3)):
                    farm_c.alpha_composite(ew, (tx * 32, ty * 32))
                if tx < 19 and not ((tx + 1 in (10, 11, 12)) or (ty in (7, 8) and tx + 1 >= 3)):
                    farm_c.alpha_composite(ee, (tx * 32, ty * 32))

    def put(canvas: Image.Image, p: Path, cx: int, by: int, shadow_w: int = 0) -> None:
        sp = Image.open(p).convert("RGBA")
        if shadow_w > 0:
            sh = Image.new("RGBA", (shadow_w, 12), (0, 0, 0, 0))
            ImageDraw.Draw(sh).ellipse((0, 0, shadow_w - 1, 11), fill=(36, 46, 18, 95))
            canvas.alpha_composite(sh, (cx - shadow_w // 2, by - 8))
        canvas.alpha_composite(sp, (cx - sp.width // 2, by - sp.height))

    put(farm_c, PUB / "buildings" / "eatery.png", 176, 206, 210)
    put(farm_c, PUB / "decor" / "plaza_bench.png", 120, 232, 60)
    put(farm_c, PUB / "decor" / "banga_jar.png", 268, 224, 34)
    put(farm_c, PUB / "decor" / "scarecrow.png", 300, 355, 36)
    put(farm_c, PUB / "nature" / "tree_banana_fruiting.png", 496, 196, 56)
    put(farm_c, PUB / "nature" / "flora_mango_tree.png", 560, 360, 74)
    put(farm_c, PUB / "nature" / "flora_hibiscus.png", 435, 348, 44)
    put(farm_c, PUB / "nature" / "flora_mossy_boulder.png", 490, 392, 42)
    put(farm_c, PUB / "nature" / "flora_grass_emerald.png", 412, 398, 0)
    put(farm_c, PUB / "sprites" / "chef_down_0.png", 220, 260, 40)

    # Right half: Town Plaza sample
    plaza_c = Image.new("RGBA", (W, H))
    for ty in range(14):
        for tx in range(20):
            is_stone = (4 <= tx <= 15 and 4 <= ty <= 12) or (tx in (9, 10)) or (ty in (7, 8))
            base = s_im if is_stone else g_im
            plaza_c.paste(tile_crop(base, tx, ty), (tx * 32, ty * 32))
    put(plaza_c, PUB / "buildings" / "market.png", 120, 178, 180)
    put(plaza_c, PUB / "buildings" / "blacksmith.png", 520, 180, 196)
    put(plaza_c, PUB / "decor" / "plaza_fountain.png", 320, 286, 92)
    put(plaza_c, PUB / "decor" / "lamp_post.png", 176, 200, 28)
    put(plaza_c, PUB / "decor" / "lamp_post.png", 464, 200, 28)
    put(plaza_c, PUB / "decor" / "plaza_bench.png", 224, 386, 60)
    put(plaza_c, PUB / "nature" / "notice_board.png", 320, 390, 74)
    put(plaza_c, PUB / "nature" / "flora_bougainvillea.png", 64, 355, 44)
    put(plaza_c, PUB / "nature" / "flora_mango_tree.png", 576, 378, 74)

    board = Image.new("RGBA", (W * 2, H + 40), (34, 24, 18, 255))
    board.paste(farm_c, (0, 40))
    board.paste(plaza_c, (W, 40))
    draw = ImageDraw.Draw(board)
    draw.text((16, 12), "v15 FLAT 16-BIT TILEMAP + 100% SPRITES — FARMYARD TEST", fill=(255, 240, 200, 255))
    draw.text((W + 16, 12), "v15 FLAT 16-BIT TILEMAP + 100% SPRITES — TOWN PLAZA TEST", fill=(255, 240, 200, 255))
    out_p = SHOTS / "v15_tileset_preview.png"
    board.save(out_p)
    print(f"Saved preview: {out_p}")


if __name__ == "__main__":
    main()
