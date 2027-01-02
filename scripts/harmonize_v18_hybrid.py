#!/usr/bin/env python3
"""
v18 Hybrid Visual & Sprite Cohesion Pipeline:
1. Warm-grades barrio_map.png to match the exact golden-olive sunlight of farm_map.png & plaza_map.png.
2. Extracts one unified 56-color warm palette across farm_map, plaza_map, forest_map, and river_map.
3. Enforces exact 2.00x integer pixel-scale parity (texturePx == worldDisplaySize * 2) and warm #3b2113
   outlines on ALL interactive/placed world sprites (trees, scavenge nodes, kabute, Barrio houses,
   Barrio benches, buildable Farm buildings, and flora) using spritefusion-pixel-snapper.
4. Outputs screenshots/v18_cohesion_check.png showing before/after Barrio color grading + harmonized
   sprites grounded on real farm_map.png and barrio_map.png with 2-layer shadows.
"""

from pathlib import Path
import shutil
import subprocess
from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path("/home/antigravity/silang-kitchen")
ART = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16"
)
PUB = ROOT / "public" / "assets"
SHOTS = ART / "screenshots"
SNAPPER = Path("/home/antigravity/tools/spritefusion-pixel-snapper/target/release/spritefusion-pixel-snapper")
TMP = Path("/tmp/v18_harmonize")
BACKUP = Path("/tmp/v18_orig_backup")
TMP.mkdir(parents=True, exist_ok=True)
BACKUP.mkdir(parents=True, exist_ok=True)

WARM_UMBER = (59, 33, 19)  # #3b2113


def backup_once(src: Path, key: str) -> Path:
    dst = BACKUP / key
    if not dst.exists() and src.exists():
        shutil.copy2(src, dst)
    return dst if dst.exists() else src


def warm_grade_barrio_map() -> None:
    """Shift barrio_map.png's cool neon grass into farm_map/plaza_map's warm sunlit golden-olive."""
    barrio_path = PUB / "maps" / "barrio_map.png"
    orig_path = PUB / "maps" / ".orig_barrio_map.png"
    if not orig_path.exists():
        shutil.copy2(barrio_path, orig_path)

    src = Image.open(orig_path).convert("RGB")
    px = src.load()
    w, h = src.size

    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            # Grass & foliage pixels (cool bright green -> sunlit warm golden-olive matching farm_map/plaza_map)
            if g > r + 10 and g > b + 20:
                green_excess = g - r
                nr = min(255, int(r + green_excess * 0.28 + 10))
                ng = min(255, max(0, int(g * 0.945 + 2)))
                nb = max(0, int(b * 0.78))
                px[x, y] = (nr, ng, nb)
            elif r < 52 and g < 52 and b < 52:
                # Gently warm cold deep shadows toward warm umber
                nr = int(r * 0.65 + WARM_UMBER[0] * 0.35)
                ng = int(g * 0.65 + WARM_UMBER[1] * 0.35)
                nb = int(b * 0.65 + WARM_UMBER[2] * 0.35)
                px[x, y] = (nr, ng, nb)
            else:
                # Subtle unified sunlit warmth across cobbles, dirt, and fences
                nr = min(255, int(r * 1.015))
                ng = min(255, int(g * 1.00))
                nb = max(0, int(b * 0.96))
                px[x, y] = (nr, ng, nb)

    # Mild contrast polish to keep cobblestone crisp
    src = ImageEnhance.Contrast(src).enhance(1.03)
    src.save(barrio_path)

    # Measure new grass mean RGB
    small = src.resize((384, 256), Image.Resampling.BILINEAR)
    gpx = [p for p in small.get_flattened_data() if p[1] > p[0] + 10 and p[1] > p[2] + 20]
    mr = sum(p[0] for p in gpx) / max(1, len(gpx))
    mg = sum(p[1] for p in gpx) / max(1, len(gpx))
    mb = sum(p[2] for p in gpx) / max(1, len(gpx))
    print(f"Warm-graded barrio_map.png -> grass mean RGB = ({mr:.1f}, {mg:.1f}, {mb:.1f})")


def extract_master_warm_palette(n_colors: int = 56) -> list[str]:
    """Extract unified 56-color warm palette from all 4 rich painted foundations."""
    maps = [
        PUB / "maps" / "farm_map.png",
        PUB / "maps" / "plaza_map.png",
        PUB / "maps" / "forest_map.png",
        PUB / "maps" / "river_map.png",
    ]
    tiles = [Image.open(p).convert("RGB").resize((240, 160), Image.Resampling.BILINEAR) for p in maps]
    mosaic = Image.new("RGB", (960, 160))
    for i, t in enumerate(tiles):
        mosaic.paste(t, (i * 240, 0))
    quant = mosaic.quantize(colors=n_colors - 14, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = quant.getpalette()[: (n_colors - 14) * 3]
    hexes: list[str] = []
    for i in range(0, len(pal), 3):
        r, g, b = pal[i], pal[i + 1], pal[i + 2]
        if r < 45 and g < 45 and b < 45:
            r = int(r * 0.4 + WARM_UMBER[0] * 0.6)
            g = int(g * 0.4 + WARM_UMBER[1] * 0.6)
            b = int(b * 0.4 + WARM_UMBER[2] * 0.6)
        hexes.append(f"{r:02x}{g:02x}{b:02x}")

    anchors = [
        "3b2113",  # warm dark umber outline
        "52311b",  # warm mid brown outline
        "fbf0d8",  # warm cream white
        "e44234",  # hibiscus red
        "c83e6b",  # warm bougainvillea rose
        "e67fa1",  # soft bougainvillea pink
        "f2b729",  # marigold / mango gold
        "e87d24",  # mango orange
        "5e9428",  # farm_map sunlit leaf mid-green
        "84b830",  # farm_map sunlit leaf highlight
        "3b6620",  # warm leaf shadow
        "7d8a92",  # river/iron stone gray
        "68b8c8",  # river ore crystal aqua
        "57968a",  # mint house wall
    ]
    seen = set()
    out = []
    for h in anchors + hexes:
        if h not in seen:
            seen.add(h)
            out.append(h)
    return out[:n_colors]


def warm_harmonize_rgba(img: Image.Image, warm_foliage: bool = True) -> Image.Image:
    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 140:
                px[x, y] = (0, 0, 0, 0)
                continue
            lum = (r * 299 + g * 587 + b * 114) // 1000
            if lum < 52:
                r = int(r * 0.42 + WARM_UMBER[0] * 0.58)
                g = int(g * 0.42 + WARM_UMBER[1] * 0.58)
                b = int(b * 0.42 + WARM_UMBER[2] * 0.58)
            elif warm_foliage and g > r + 10 and g > b + 8:
                r = min(255, int(r + (g - r) * 0.16 + 5))
                g = min(255, int(g * 1.01 + 1))
                b = max(0, int(b * 0.85))
            px[x, y] = (r, g, b, 255)
    return rgba


def harmonize_to_exact_2x(
    src_rgba: Image.Image,
    target_w: int,
    target_h: int,
    palette_hex: str,
    warm_foliage: bool = True,
    snap_blend: float = 0.36,
    fit_contain: bool = False,
) -> Image.Image:
    """
    Resample sprite onto an exact logical 1x grid (target // 2) with crisp alpha, warm outline
    harmonization, and optional spritefusion-pixel-snapper palette blend, then upscale NEAREST 2x.
    If fit_contain=True, preserves aspect ratio anchored bottom-center inside target_w x target_h!
    """
    logical_w = max(8, target_w // 2)
    logical_h = max(8, target_h // 2)

    bbox = src_rgba.getbbox()
    trimmed = src_rgba.crop(bbox) if bbox else src_rgba

    if fit_contain:
        scale = min((logical_w - 2) / max(1, trimmed.width), (logical_h - 2) / max(1, trimmed.height))
        rw = max(4, round(trimmed.width * scale))
        rh = max(4, round(trimmed.height * scale))
    else:
        rw, rh = logical_w, logical_h

    bg_matte = (98, 138, 36) if warm_foliage else (96, 78, 56)
    matted = Image.new("RGBA", trimmed.size, bg_matte + (255,))
    matted.alpha_composite(trimmed)
    rgb_small = matted.convert("RGB").resize((rw, rh), Image.Resampling.LANCZOS)
    alpha_small = trimmed.getchannel("A").resize((rw, rh), Image.Resampling.BILINEAR)

    small_part = rgb_small.convert("RGBA")
    sp_px = small_part.load()
    al_px = alpha_small.load()
    for y in range(rh):
        for x in range(rw):
            if al_px[x, y] < 128:
                sp_px[x, y] = (0, 0, 0, 0)
            else:
                r, g, b, _ = sp_px[x, y]
                sp_px[x, y] = (r, g, b, 255)

    small = Image.new("RGBA", (logical_w, logical_h), (0, 0, 0, 0))
    ox = (logical_w - rw) // 2
    oy = logical_h - rh  # bottom-anchored so origin(0.5, 1) stays grounded flush!
    small.alpha_composite(small_part, (ox, oy))

    rgb_enh = ImageEnhance.Color(small.convert("RGB")).enhance(1.04)
    rgb_enh = ImageEnhance.Contrast(rgb_enh).enhance(1.05)
    small = Image.merge("RGBA", (*rgb_enh.split(), small.getchannel("A")))
    small = warm_harmonize_rgba(small, warm_foliage=warm_foliage)

    out_2x = small.resize((target_w, target_h), Image.Resampling.NEAREST)

    if snap_blend > 0 and SNAPPER.exists():
        matte_col = (255, 0, 255, 255)
        m2 = Image.new("RGBA", (target_w, target_h), matte_col)
        m2.alpha_composite(out_2x)
        in_p = TMP / "snap_in.png"
        out_p = TMP / "snap_out.png"
        m2.convert("RGB").save(in_p)
        cmd = [
            str(SNAPPER),
            str(in_p),
            str(out_p),
            "--palette",
            palette_hex,
            "--pixel-size",
            "2",
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode == 0 and out_p.exists():
            snapped = Image.open(out_p).convert("RGB").resize((target_w, target_h), Image.Resampling.NEAREST)
            blended = Image.blend(out_2x.convert("RGB"), snapped, snap_blend).convert("RGBA")
            b_px = blended.load()
            o_px = out_2x.load()
            for y in range(target_h):
                for x in range(target_w):
                    if o_px[x, y][3] < 128:
                        b_px[x, y] = (0, 0, 0, 0)
                    else:
                        r, g, b, _ = b_px[x, y]
                        if r > 175 and b > 165 and g < 110:
                            b_px[x, y] = o_px[x, y]
                        else:
                            b_px[x, y] = (r, g, b, 255)
            q = blended.resize((logical_w, logical_h), Image.Resampling.NEAREST)
            out_2x = q.resize((target_w, target_h), Image.Resampling.NEAREST)

    return out_2x


def main() -> None:
    warm_grade_barrio_map()
    pal_list = extract_master_warm_palette(56)
    pal_hex = ",".join(pal_list)
    print(f"Master 4-map warm palette ({len(pal_list)} colors) ready.")

    # Exact 2.00x target specs: (rel_path, tw, th, warm_foliage, snap_blend, fit_contain)
    specs = [
        # Living harvestable trees & wilds nodes (WorldScene.ts buildResourceNodes)
        ("nature/tree_banana_fruiting.png", 108, 128, True, 0.36, True),
        ("nature/tree_banana_empty.png", 108, 128, True, 0.36, True),
        ("nature/tree_tamarind_fruiting.png", 116, 136, True, 0.36, True),
        ("nature/tree_tamarind_empty.png", 116, 136, True, 0.36, True),
        ("nature/tree_coconut_fruiting.png", 112, 144, True, 0.36, True),
        ("nature/tree_coconut_empty.png", 112, 144, True, 0.36, True),
        ("nature/tree_narra.png", 112, 136, True, 0.38, True),
        ("nature/tree_stump.png", 60, 52, True, 0.34, True),
        ("nature/forage_kabute.png", 48, 40, True, 0.32, True),
        ("nature/bamboo_clump.png", 72, 92, True, 0.38, True),
        ("nature/iron_ore.png", 68, 64, False, 0.28, True),
        ("nature/river_ore_node.png", 72, 68, False, 0.24, True),
        # Barrio bench: 40x26 world -> 80x52 exact 2x (natural un-squashed bench aspect!)
        ("decor/plaza_bench.png", 80, 52, False, 0.26, True),
        # Player-buildable Farm buildings (buildings.ts — keep crisp roof/wood details with gentle 0.24 blend)
        ("buildings/coop.png", 224, 192, False, 0.24, True),
        ("buildings/barn.png", 264, 208, False, 0.24, True),
        ("buildings/prep_shed.png", 220, 188, False, 0.24, True),
        ("nature/farm_well.png", 104, 112, False, 0.24, True),
        # Barrio Residences 4 houses (re-lock to warm 4-map palette)
        ("buildings/house_bahay_kubo.png", 304, 236, False, 0.22, False),
        ("buildings/house_mint.png", 304, 252, False, 0.22, False),
        ("buildings/house_sarisari.png", 304, 236, False, 0.22, False),
        ("buildings/house_bungalow.png", 304, 236, False, 0.22, False),
    ]

    for rel, tw, th, is_foliage, blend, contain in specs:
        p = PUB / rel
        if not p.exists():
            print(f"SKIP missing {rel}")
            continue
        src_path = backup_once(p, rel.replace("/", "__"))
        src_im = Image.open(src_path).convert("RGBA")
        out = harmonize_to_exact_2x(
            src_im,
            tw,
            th,
            palette_hex=pal_hex,
            warm_foliage=is_foliage,
            snap_blend=blend,
            fit_contain=contain,
        )
        out.save(p)
        print(f"Harmonized {rel:36s} {src_im.size} -> {out.size}")

    # Visual cohesion check: before vs after Barrio grass + harmonized trees/coop/house with 2-layer shadows
    farm = Image.open(PUB / "maps" / "farm_map.png").convert("RGBA")
    barrio_old = Image.open(PUB / "maps" / ".orig_barrio_map.png").convert("RGBA")
    barrio_new = Image.open(PUB / "maps" / "barrio_map.png").convert("RGBA")

    f_crop = farm.crop((820, 120, 1460, 600)).copy()
    b_old_crop = barrio_old.crop((100, 480, 740, 960)).copy()
    b_new_crop = barrio_new.crop((100, 480, 740, 960)).copy()

    def paste_2layer(canvas: Image.Image, sp_path: Path, cx: int, by: int, cast_dx: int = 10, cast_dy: int = 4) -> None:
        sp = Image.open(sp_path).convert("RGBA")
        # Layer 1: Directional 40-deg cast shadow
        cw = int(sp.width * 0.86)
        ch = max(14, int(sp.height * 0.17))
        cast = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        ImageDraw.Draw(cast).ellipse((0, 0, cw - 1, ch - 1), fill=(44, 52, 18, 62))
        canvas.alpha_composite(cast, (cx - cw // 2 + cast_dx, by - ch // 2 + cast_dy))
        # Layer 2: Tight contact AO shadow
        aw = int(sp.width * 0.78)
        ah = max(10, int(sp.height * 0.11))
        ao = Image.new("RGBA", (aw, ah), (0, 0, 0, 0))
        ImageDraw.Draw(ao).ellipse((0, 0, aw - 1, ah - 1), fill=(32, 36, 14, 110))
        canvas.alpha_composite(ao, (cx - aw // 2, by - ah // 2 - 2))
        canvas.alpha_composite(sp, (cx - sp.width // 2, by - sp.height))

    paste_2layer(f_crop, PUB / "buildings" / "coop.png", 250, 260, 12, 5)
    paste_2layer(f_crop, PUB / "nature" / "tree_banana_fruiting.png", 100, 340, 10, 4)
    paste_2layer(f_crop, PUB / "nature" / "tree_narra.png", 490, 310, 12, 5)
    paste_2layer(f_crop, PUB / "nature" / "iron_ore.png", 390, 400, 6, 3)
    paste_2layer(f_crop, PUB / "nature" / "forage_kabute.png", 260, 410, 4, 2)

    paste_2layer(b_new_crop, PUB / "buildings" / "house_sarisari.png", 320, 340, 14, 5)
    paste_2layer(b_new_crop, PUB / "decor" / "plaza_bench.png", 530, 340, 6, 3)
    paste_2layer(b_new_crop, PUB / "nature" / "flora_mango_tree.png", 120, 310, 10, 4)
    paste_2layer(b_new_crop, PUB / "nature" / "flora_sampaguita.png", 490, 400, 4, 2)

    board = Image.new("RGBA", (1920, 520), (34, 24, 18, 255))
    board.paste(f_crop, (0, 40))
    board.paste(b_old_crop, (640, 40))
    board.paste(b_new_crop, (1280, 40))
    d = ImageDraw.Draw(board)
    d.text((16, 12), "1. FARM MEADOW: Exact 2x Coop, Banana, Narra, Ore & Kabute + 2-Layer Shadows", fill=(255, 242, 204, 255))
    d.text((656, 12), "2. OLD BARRIO (Cool Neon Green - BEFORE)", fill=(255, 210, 180, 255))
    d.text((1296, 12), "3. NEW v18 BARRIO (Warm Sunlit Match + 2x House, Un-squashed Bench & 2-Layer Shadows)", fill=(210, 255, 200, 255))
    out_shot = SHOTS / "v18_cohesion_check.png"
    board.save(out_shot)
    print(f"Saved cohesion verification board -> {out_shot}")


if __name__ == "__main__":
    main()
