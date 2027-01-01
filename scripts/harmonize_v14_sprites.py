#!/usr/bin/env python3
"""
Harmonize v14 flora/house sprites (and living fruit/narra trees) so they match
the exact pixel density (2x zoom = 1:1 logical world pixels), warm dark-umber
outlines (#3b2113), and warm sunlit foliage palette of farm_map.png & barrio_map.png.

Eliminates sub-pixel mixel confetti caused by raw NEAREST shrinking of JPEGs and
fractional WebGL scaling.
"""

from pathlib import Path
import subprocess
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter
from import_v13_assets import chroma_clean

ROOT = Path("/home/antigravity/silang-kitchen")
ART = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16"
)
PUB = ROOT / "public" / "assets"
SHOTS = ART / "screenshots"
SNAPPER = Path("/home/antigravity/tools/spritefusion-pixel-snapper/target/release/spritefusion-pixel-snapper")
TMP = Path("/tmp/v14_harmonize")
TMP.mkdir(parents=True, exist_ok=True)

WARM_UMBER = (59, 33, 19)  # #3b2113 — exact outline tone of farm_map.png


def trim_rgba(img: Image.Image, pad: int = 1) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img
    cropped = img.crop(bbox)
    out = Image.new("RGBA", (cropped.width + pad * 2, cropped.height + pad * 2), (0, 0, 0, 0))
    out.paste(cropped, (pad, pad))
    return out


def extract_warm_map_palette(n_colors: int = 56) -> list[str]:
    """Build master warm palette from farm_map, plaza_map, and barrio_map."""
    maps = [
        PUB / "maps" / "farm_map.png",
        PUB / "maps" / "plaza_map.png",
        PUB / "maps" / "barrio_map.png",
    ]
    tiles = [Image.open(p).convert("RGB").resize((240, 160), Image.Resampling.BILINEAR) for p in maps]
    mosaic = Image.new("RGB", (720, 160))
    for i, t in enumerate(tiles):
        mosaic.paste(t, (i * 240, 0))
    quant = mosaic.quantize(colors=n_colors - 10, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = quant.getpalette()[: (n_colors - 10) * 3]
    hexes: list[str] = []
    for i in range(0, len(pal), 3):
        r, g, b = pal[i], pal[i + 1], pal[i + 2]
        if r < 45 and g < 45 and b < 45:
            r = int(r * 0.4 + WARM_UMBER[0] * 0.6)
            g = int(g * 0.4 + WARM_UMBER[1] * 0.6)
            b = int(b * 0.4 + WARM_UMBER[2] * 0.6)
        hexes.append(f"{r:02x}{g:02x}{b:02x}")

    # Preserve rich flower, terracotta, teal roof, wood & warm-outline accents
    anchors = [
        "3b2113",  # warm dark umber outline (exact farm_map outline)
        "52311b",  # warm mid brown outline
        "fbf0d8",  # warm cream white (sampaguita / daisy petals)
        "e44234",  # warm hibiscus red
        "c83e6b",  # warm bougainvillea rose (warmer than neon magenta)
        "e67fa1",  # warm bougainvillea light pink
        "f2b729",  # warm marigold / mango gold
        "e87d24",  # warm mango orange
        "4f8628",  # warm sunlit leaf mid-green (farm_map grass match)
        "78b030",  # warm sunlit leaf highlight
        "345e20",  # warm sunlit leaf shadow
        "57968a",  # soft mint house wall
        "4c7ba8",  # soft bungalow blue trim
    ]
    seen = set()
    out = []
    for h in anchors + hexes:
        if h not in seen:
            seen.add(h)
            out.append(h)
    return out[:n_colors]


def warm_harmonize_rgba(img: Image.Image, warm_foliage: bool = True) -> Image.Image:
    """Shift harsh cold blacks & cool blue-greens gently into the sunlit farm_map color space."""
    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < 140:
                px[x, y] = (0, 0, 0, 0)
                continue
            # Warm dark outlines (#000000 -> warm umber #3b2113)
            lum = (r * 299 + g * 587 + b * 114) // 1000
            if lum < 54:
                r = int(r * 0.42 + WARM_UMBER[0] * 0.58)
                g = int(g * 0.42 + WARM_UMBER[1] * 0.58)
                b = int(b * 0.42 + WARM_UMBER[2] * 0.58)
            elif warm_foliage and g > r + 8 and g > b + 6:
                # Nudge cool emerald/teal greens slightly warmer/sunlit to match farm_map.png
                r = min(255, int(r + (g - r) * 0.16 + 6))
                g = min(255, int(g * 1.03 + 2))
                b = max(0, int(b * 0.86))
            elif warm_foliage and r > 175 and b > 145 and g < 110:
                # Soften harsh electric magenta flowers into warm bougainvillea rose
                r = min(255, int(r * 0.96 + 8))
                g = min(255, int(g + 26))
                b = max(0, int(b * 0.78))
            px[x, y] = (r, g, b, 255)
    return rgba


def clean_pixel_resize(
    src_rgba: Image.Image,
    target_w: int,
    target_h: int,
    palette_hex: str | None = None,
    warm_foliage: bool = True,
    pixel_block: int = 2,
    use_snapper: bool = True,
) -> Image.Image:
    """
    Downsample cleanly to logical pixel grid (target // pixel_block) using premultiplied-safe
    LANCZOS RGB + crisp alpha silhouette, apply warm outline/foliage harmonization and optional
    spritefusion-pixel-snapper, then upscale with NEAREST to exact target (2x world) size.
    Zero sub-pixel confetti, zero mixels!
    """
    logical_w = max(8, round(target_w / pixel_block))
    logical_h = max(8, round(target_h / pixel_block))

    # Build RGB matted on warm olive grass (so LANCZOS edge bleed never pulls black/magenta!)
    bg_matte = (96, 138, 44) if warm_foliage else (88, 72, 54)
    matted = Image.new("RGBA", src_rgba.size, bg_matte + (255,))
    matted.alpha_composite(src_rgba)
    rgb_small = matted.convert("RGB").resize((logical_w, logical_h), Image.Resampling.LANCZOS)
    # Crisp silhouette alpha via BOX/BILINEAR + hard threshold
    alpha_small = src_rgba.getchannel("A").resize((logical_w, logical_h), Image.Resampling.BILINEAR)

    small = rgb_small.convert("RGBA")
    s_px = small.load()
    a_px = alpha_small.load()
    for y in range(logical_h):
        for x in range(logical_w):
            a = a_px[x, y]
            if a < 128:
                s_px[x, y] = (0, 0, 0, 0)
            else:
                r, g, b, _ = s_px[x, y]
                s_px[x, y] = (r, g, b, 255)

    # Gentle warm contrast & outline harmonization
    rgb_enh = ImageEnhance.Color(small.convert("RGB")).enhance(1.08)
    rgb_enh = ImageEnhance.Contrast(rgb_enh).enhance(1.06)
    small = Image.merge("RGBA", (*rgb_enh.split(), small.getchannel("A")))
    small = warm_harmonize_rgba(small, warm_foliage=warm_foliage)

    # Strip any lingering 1px magenta/pink chroma fringe along outer opaque border pixels
    s_px = small.load()
    for y in range(logical_h):
        for x in range(logical_w):
            r, g, b, a = s_px[x, y]
            if a == 0:
                continue
            on_edge = False
            for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                nx, ny = x + dx, y + dy
                if nx < 0 or ny < 0 or nx >= logical_w or ny >= logical_h or s_px[nx, ny][3] == 0:
                    on_edge = True
                    break
            if on_edge and r > g + 28 and b > g + 18 and not (warm_foliage and r > 180 and b < 160):
                s_px[x, y] = WARM_UMBER + (255,)

    out_2x = small.resize((target_w, target_h), Image.Resampling.NEAREST)

    if use_snapper and SNAPPER.exists() and palette_hex:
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
            str(pixel_block),
        ]
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode == 0 and out_p.exists():
            snapped = Image.open(out_p).convert("RGB").resize((target_w, target_h), Image.Resampling.NEAREST)
            # Blend snapper palette softly (30% on houses to keep window/roof detail razor crisp, 48% on flora/trees)
            blend_w = 0.48 if warm_foliage else 0.28
            blended = Image.blend(out_2x.convert("RGB"), snapped, blend_w).convert("RGBA")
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
    pal_list = extract_warm_map_palette(56)
    pal_hex = ",".join(pal_list)
    print(f"Master warm map palette ({len(pal_list)} colors) ready.")

    # 1. Re-slice & harmonize 4 Barrio Houses to exact 2x world dimensions (304x236 / 304x252)
    houses_src = Image.open(ART / "v14_barrio_houses_1798801682824.jpg").convert("RGBA")
    hw, hh = houses_src.width // 2, houses_src.height // 2
    house_specs = [
        (0, 0, "house_bahay_kubo.png", 304, 236),
        (1, 0, "house_mint.png", 304, 252),
        (0, 1, "house_sarisari.png", 304, 236),
        (1, 1, "house_bungalow.png", 304, 236),
    ]
    for cx, cy, fname, tw, th in house_specs:
        cell = houses_src.crop((cx * hw, cy * hh, (cx + 1) * hw, (cy + 1) * hh))
        cleaned = trim_rgba(chroma_clean(cell), pad=2)
        out = clean_pixel_resize(
            cleaned, tw, th, palette_hex=pal_hex, warm_foliage=False, pixel_block=2, use_snapper=True
        )
        out.save(PUB / "buildings" / fname)
        print(f"Harmonized buildings/{fname} -> {out.size}")

    # 2. Re-slice & harmonize 12 Flora sprites to EXACT 2x display dimensions (zero fractional scaling!)
    flora_src = Image.open(ART / "v14_flora_sprites_1798801681907.jpg").convert("RGBA")
    fw, fh = flora_src.width // 4, flora_src.height // 3
    # Target sizes match exact 2x (displayW, displayH) in zones.ts!
    flora_specs = [
        (0, 0, "flora_mango_tree.png", 116, 136, True),
        (1, 0, "flora_bougainvillea.png", 60, 52, True),
        (2, 0, "flora_hibiscus.png", 56, 52, True),
        (3, 0, "flora_sampaguita.png", 56, 48, True),
        (0, 1, "flora_fern.png", 52, 42, True),
        (1, 1, "flora_grass_emerald.png", 48, 36, True),
        (2, 1, "flora_grass_wildflower.png", 48, 36, True),
        (3, 1, "flora_daisy_marigold.png", 60, 42, True),
        (0, 2, "flora_mossy_boulder.png", 56, 40, True),
        (1, 2, "flora_flower_bed.png", 68, 38, True),
        (2, 2, "flora_vine_fence.png", 64, 44, True),
        (3, 2, "flora_bamboo_lantern.png", 40, 72, False),
    ]
    for cx, cy, fname, tw, th, is_foliage in flora_specs:
        cell = flora_src.crop((cx * fw, cy * fh, (cx + 1) * fw, (cy + 1) * fh))
        cleaned = trim_rgba(chroma_clean(cell), pad=1)
        out = clean_pixel_resize(
            cleaned, tw, th, palette_hex=pal_hex, warm_foliage=is_foliage, pixel_block=2, use_snapper=True
        )
        out.save(PUB / "nature" / fname)
        print(f"Harmonized nature/{fname} -> {out.size}")

    # 3. Harmonize existing living trees (banana, narra, stump, coconut, tamarind, kabute) to exact 2x + warm palette
    tree_targets = [
        ("tree_banana_fruiting.png", 108, 128),
        ("tree_banana_empty.png", 108, 128),
        ("tree_narra.png", 112, 136),
        ("tree_stump.png", 60, 52),
        ("tree_coconut_fruiting.png", 112, 144),
        ("tree_coconut_empty.png", 112, 144),
        ("tree_tamarind_fruiting.png", 116, 136),
        ("tree_tamarind_empty.png", 116, 136),
        ("forage_kabute.png", 48, 40),
    ]
    for fname, tw, th in tree_targets:
        p = PUB / "nature" / fname
        if not p.exists():
            continue
        im = Image.open(p).convert("RGBA")
        out = clean_pixel_resize(
            im, tw, th, palette_hex=pal_hex, warm_foliage=True, pixel_block=2, use_snapper=True
        )
        out.save(p)
        print(f"Harmonized nature/{fname} -> {out.size}")

    # 4. Build a direct visual cohesion preview pasted ON TOP OF real farm_map & barrio_map crops with shadows!
    farm = Image.open(PUB / "maps" / "farm_map.png").convert("RGBA")
    barrio = Image.open(PUB / "maps" / "barrio_map.png").convert("RGBA")

    # Farm right-meadow crop (640x480)
    f_crop = farm.crop((760, 260, 1400, 740)).copy()
    # Barrio house-yard crop (640x480)
    b_crop = barrio.crop((80, 480, 720, 960)).copy()

    def paste_grounded(canvas: Image.Image, sprite_path: Path, cx: int, by: int, shadow_scale: float = 0.72) -> None:
        sp = Image.open(sprite_path).convert("RGBA")
        if shadow_scale > 0:
            sh_w = int(sp.width * shadow_scale)
            sh_h = max(10, int(sp.height * 0.16))
            sh = Image.new("RGBA", (sh_w, sh_h), (0, 0, 0, 0))
            d = ImageDraw.Draw(sh)
            d.ellipse((0, 0, sh_w - 1, sh_h - 1), fill=(36, 44, 16, 95))
            canvas.alpha_composite(sh, (cx - sh_w // 2, by - sh_h // 2 - 2))
        canvas.alpha_composite(sp, (cx - sp.width // 2, by - sp.height))

    # Paste harmonized trees & bushes onto Farm meadow
    paste_grounded(f_crop, PUB / "nature" / "tree_banana_fruiting.png", 170, 210, 0.52)
    paste_grounded(f_crop, PUB / "nature" / "flora_mango_tree.png", 470, 220, 0.64)
    paste_grounded(f_crop, PUB / "nature" / "flora_hibiscus.png", 120, 320, 0.78)
    paste_grounded(f_crop, PUB / "nature" / "flora_bougainvillea.png", 260, 320, 0.78)
    paste_grounded(f_crop, PUB / "nature" / "flora_sampaguita.png", 380, 320, 0.78)
    paste_grounded(f_crop, PUB / "nature" / "flora_daisy_marigold.png", 520, 320, 0.72)
    paste_grounded(f_crop, PUB / "nature" / "flora_fern.png", 160, 410, 0.65)
    paste_grounded(f_crop, PUB / "nature" / "flora_grass_wildflower.png", 280, 410, 0.0)
    paste_grounded(f_crop, PUB / "nature" / "flora_grass_emerald.png", 390, 410, 0.0)
    paste_grounded(f_crop, PUB / "nature" / "flora_bamboo_lantern.png", 500, 420, 0.6)

    # Paste harmonized house + bushes onto Barrio yard
    paste_grounded(b_crop, PUB / "buildings" / "house_sarisari.png", 330, 355, 0.88)
    paste_grounded(b_crop, PUB / "nature" / "flora_mango_tree.png", 130, 310, 0.64)
    paste_grounded(b_crop, PUB / "nature" / "flora_sampaguita.png", 525, 340, 0.78)
    paste_grounded(b_crop, PUB / "nature" / "flora_daisy_marigold.png", 200, 420, 0.72)

    board = Image.new("RGBA", (1280, 520), (36, 26, 20, 255))
    board.paste(f_crop, (0, 40))
    board.paste(b_crop, (640, 40))
    draw = ImageDraw.Draw(board)
    draw.text((16, 12), "FARM MEADOW COHESION TEST (2x exact, warm map palette + ground shadows)", fill=(255, 240, 200, 255))
    draw.text((656, 12), "BARRIO YARD COHESION TEST (house_sarisari + flora + ground shadows)", fill=(255, 240, 200, 255))
    out_shot = SHOTS / "v14_1_cohesion_check.png"
    board.save(out_shot)
    print(f"Saved cohesion preview: {out_shot}")


if __name__ == "__main__":
    main()
