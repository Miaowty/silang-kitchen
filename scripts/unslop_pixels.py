#!/usr/bin/env python3
"""
Silang Kitchen Pixel-Art Cohesion & Anti-Slop Post-Processor
Uses Hugo-Dz/spritefusion-pixel-snapper (MIT) for integer grid snapping & palette
locking on static assets, while preserving exact frame alignment on animation sheets.
"""
import argparse
import glob
import os
import subprocess
import sys
from pathlib import Path
from typing import List, Tuple

from PIL import Image, ImageDraw

ROOT = Path("/home/antigravity/silang-kitchen")
BACKUP = ROOT / ".asset_backup_v9"
OUT = ROOT / "public" / "assets"
SNAPPER = Path("/home/antigravity/tools/spritefusion-pixel-snapper/target/release/spritefusion-pixel-snapper")
TEST_DIR = Path("/tmp/snap_test")

WARM_UMBER = (43, 24, 16)       # #2b1810
WARM_PLUM = (59, 34, 26)        # #3b221a


def extract_master_palette(n_colors: int = 48) -> List[str]:
    """Extract a cohesive warm tropical palette from the painted maps."""
    map_files = [
        BACKUP / "maps" / "farm_map.png",
        BACKUP / "maps" / "plaza_map.png",
        BACKUP / "maps" / "interior_map.png",
        BACKUP / "maps" / "river_map.png",
    ]
    tiles = []
    for f in map_files:
        im = Image.open(f).convert("RGB").resize((192, 128), Image.Resampling.BILINEAR)
        tiles.append(im)
    mosaic = Image.new("RGB", (384, 256))
    mosaic.paste(tiles[0], (0, 0))
    mosaic.paste(tiles[1], (192, 0))
    mosaic.paste(tiles[2], (0, 128))
    mosaic.paste(tiles[3], (192, 128))

    quant = mosaic.quantize(colors=n_colors - 6, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    pal = quant.getpalette()[: (n_colors - 6) * 3]
    hexes = []
    for i in range(0, len(pal), 3):
        r, g, b = pal[i], pal[i + 1], pal[i + 2]
        # Nudge very dark near-black shades gently toward warm umber
        if r < 42 and g < 42 and b < 42:
            r = min(255, int(r * 0.65 + WARM_UMBER[0] * 0.35))
            g = min(255, int(g * 0.65 + WARM_UMBER[1] * 0.35))
            b = min(255, int(b * 0.65 + WARM_UMBER[2] * 0.35))
        hexes.append(f"{r:02x}{g:02x}{b:02x}")

    # Guarantee key Silang accents (warm outlines, ivory cream, bright comb red, golden yellow, aqua water)
    anchors = [
        "2b1810",  # warm dark umber outline
        "3b221a",  # warm plum shadow
        "fbf1dc",  # warm ivory
        "c25934",  # terracotta / comb red
        "e5a93c",  # warm mango gold
        "6aa9c2",  # river aqua highlight
    ]
    seen = set()
    final = []
    for h in anchors + hexes:
        if h not in seen:
            seen.add(h)
            final.append(h)
    return final[:n_colors]


def harmonize_outlines_and_alpha(im: Image.Image, alpha_thresh: int = 155) -> Image.Image:
    """Hard-threshold alpha edges (kills dark-frame halos) & warm near-black outlines."""
    rgba = im.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a < alpha_thresh:
                px[x, y] = (0, 0, 0, 0)
            else:
                # Warm up harsh cold grey / pure black outline pixels without crushing faces
                if r < 48 and g < 48 and b < 48:
                    r = int(r * 0.55 + WARM_UMBER[0] * 0.45)
                    g = int(g * 0.55 + WARM_UMBER[1] * 0.45)
                    b = int(b * 0.55 + WARM_UMBER[2] * 0.45)
                px[x, y] = (r, g, b, 255)
    return rgba


def run_snapper(
    src_path: Path,
    dst_path: Path,
    pixel_size: int = 2,
    colors: int = 36,
    palette_hex: str | None = None,
    alpha_thresh: int = 155,
) -> Image.Image:
    """
    Composite RGBA onto magenta matte, run spritefusion-pixel-snapper,
    restore crisp thresholded silhouette alpha from original, resize cleanly back
    to exact original canvas dimensions (NEAREST), and harmonize dark outlines.
    """
    orig = Image.open(src_path).convert("RGBA")
    orig_w, orig_h = orig.size
    orig_alpha = orig.getchannel("A")

    # Fill transparent area with bright magenta sentinel unlikely to collide with cozy RPG tones
    matte_color = (255, 0, 255, 255)
    matte = Image.new("RGBA", (orig_w, orig_h), matte_color)
    clean_orig = harmonize_outlines_and_alpha(orig, alpha_thresh)
    matte.alpha_composite(clean_orig)

    tmp_in = TEST_DIR / f"_in_{src_path.stem}.png"
    tmp_out = TEST_DIR / f"_out_{src_path.stem}.png"
    TEST_DIR.mkdir(parents=True, exist_ok=True)
    matte.convert("RGB").save(tmp_in)

    cmd = [str(SNAPPER), str(tmp_in), str(tmp_out)]
    if palette_hex:
        cmd.extend(["--palette", palette_hex])
    else:
        cmd.append(str(colors))
    cmd.extend(["--pixel-size", str(pixel_size)])

    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise RuntimeError(f"Pixel snapper failed on {src_path}: {res.stderr}\n{res.stdout}")

    snapped_rgb = Image.open(tmp_out).convert("RGB")
    # Remove magenta sentinel pixels (in case snapper shifted matte slightly) & restore original silhouette alpha
    snapped_up = snapped_rgb.resize((orig_w, orig_h), Image.Resampling.NEAREST).convert("RGBA")
    # Re-apply crisp snapped alpha: keep pixel opaque iff original alpha >= threshold AND pixel isn't magenta
    a_px = orig_alpha.load()
    s_px = snapped_up.load()
    for y in range(orig_h):
        for x in range(orig_w):
            r, g, b, _ = s_px[x, y]
            is_magenta = (r > 190 and b > 190 and g < 85)
            if a_px[x, y] < alpha_thresh or is_magenta:
                s_px[x, y] = (0, 0, 0, 0)
            else:
                if r < 48 and g < 48 and b < 48:
                    r = int(r * 0.55 + WARM_UMBER[0] * 0.45)
                    g = int(g * 0.55 + WARM_UMBER[1] * 0.45)
                    b = int(b * 0.55 + WARM_UMBER[2] * 0.45)
                s_px[x, y] = (r, g, b, 255)

    # Check if any hole was accidentally punched inside the silhouette (from magenta bleeding into edges)
    o_px = clean_orig.load()
    for y in range(orig_h):
        for x in range(orig_w):
            if a_px[x, y] >= alpha_thresh and s_px[x, y][3] == 0:
                s_px[x, y] = o_px[x, y]

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    snapped_up.save(dst_path)
    return snapped_up


def make_comparison(name: str, orig: Image.Image, variants: List[Tuple[str, Image.Image]], out_path: Path):
    scale = 2 if orig.width < 150 else 1
    cell_w = orig.width * scale + 24
    cell_h = orig.height * scale + 44
    cols = 1 + len(variants)
    canvas = Image.new("RGBA", (cell_w * cols, cell_h), (78, 120, 62, 255))
    draw = ImageDraw.Draw(canvas)

    all_items = [("ORIG", orig)] + variants
    for idx, (label, img) in enumerate(all_items):
        x0 = idx * cell_w + 12
        # Alternate dark/grass backdrop strip for fringe inspection
        draw.rectangle([idx * cell_w, 0, (idx + 1) * cell_w, cell_h // 2], fill=(96, 134, 62, 255))
        draw.rectangle([idx * cell_w, cell_h // 2, (idx + 1) * cell_w, cell_h], fill=(56, 33, 20, 255))
        up = img.resize((img.width * scale, img.height * scale), Image.Resampling.NEAREST)
        canvas.alpha_composite(up, (x0, 28))
        draw.text((x0, 8), label, fill=(255, 240, 200, 255))

    canvas.save(out_path)


def craft_feathered_soil_tiles():
    """Sample exact garden bed dirt tones from farm_map.png and craft organic feathered tilled/watered tiles."""
    farm = Image.open(BACKUP / "maps" / "farm_map.png").convert("RGB")
    # Garden bed interior around tx=10..16, ty=21..25 (each tile 32px in 1536x1024)
    sample = farm.crop((10 * 32, 22 * 32, 16 * 32, 25 * 32))
    avg_r = sum(p[0] for p in sample.getdata()) // (sample.width * sample.height)
    avg_g = sum(p[1] for p in sample.getdata()) // (sample.width * sample.height)
    avg_b = sum(p[2] for p in sample.getdata()) // (sample.width * sample.height)
    print(f"Sampled farm garden bed RGB: ({avg_r}, {avg_g}, {avg_b})")

    def clamp_c(v: float) -> int:
        return max(0, min(255, int(round(v))))

    def make_soil_tile(is_watered: bool) -> Image.Image:
        im = Image.new("RGBA", (32, 32), (0, 0, 0, 0))
        px = im.load()
        if is_watered:
            base = (clamp_c(avg_r * 0.56), clamp_c(avg_g * 0.53), clamp_c(avg_b * 0.50))
            dark = (clamp_c(avg_r * 0.39), clamp_c(avg_g * 0.36), clamp_c(avg_b * 0.34))
            hi = (clamp_c(avg_r * 0.72), clamp_c(avg_g * 0.68), clamp_c(avg_b * 0.64))
            sheen = (clamp_c(avg_r * 0.80), clamp_c(avg_g * 0.77), clamp_c(avg_b * 0.74))
        else:
            base = (clamp_c(avg_r * 0.86), clamp_c(avg_g * 0.83), clamp_c(avg_b * 0.80))
            dark = (clamp_c(avg_r * 0.62), clamp_c(avg_g * 0.59), clamp_c(avg_b * 0.54))
            hi = (clamp_c(avg_r * 1.04), clamp_c(avg_g * 1.01), clamp_c(avg_b * 0.96))
            sheen = hi

        # Organic notched mask (2px rounded corners + subtle scalloped pixel edges)
        for y in range(2, 30):
            for x in range(2, 30):
                # Knock out corners organically
                dist_corner = min(x - 2, 29 - x) + min(y - 2, 29 - y)
                if dist_corner < 2:
                    continue
                if (x in (2, 29) and (y % 5 == 0)) or (y in (2, 29) and (x % 6 == 0)):
                    continue

                # Subtle horizontal tilled furrows every 6px
                row_mod = (y - 3) % 6
                jitter = ((x * 17 + y * 31) % 7) - 3
                if row_mod == 0:
                    c = dark
                    alpha = 215
                elif row_mod == 1:
                    c = dark if abs(jitter) <= 1 else base
                    alpha = 230
                elif row_mod == 3:
                    c = hi if (x + y) % 5 != 0 else sheen
                    alpha = 235
                elif row_mod == 4 and is_watered and (x * 7 + y * 13) % 11 == 0:
                    c = sheen
                    alpha = 240
                else:
                    c = base
                    alpha = 225

                # Soft feather around outermost ring so plots nestle seamlessly into painted soil
                edge_dist = min(x - 2, 29 - x, y - 2, 29 - y)
                if edge_dist == 0:
                    alpha = 115
                elif edge_dist == 1:
                    alpha = 185
                    if (x + y) % 3 == 0:
                        c = dark
                px[x, y] = (*c, alpha)

        # Tiny soil pebble flecks (2x2 pixel clusters)
        flecks = [(8, 9), (21, 14), (13, 21), (24, 24)]
        for fx, fy in flecks:
            c = hi if (fx + fy) % 2 == 0 else dark
            px[fx, fy] = (*c, 225)
            px[fx + 1, fy] = (*c, 200)
        return im

    make_soil_tile(False).save(OUT / "tiles" / "tilled.png")
    make_soil_tile(True).save(OUT / "tiles" / "watered.png")
    print("Crafted feathered RGBA tilled.png and watered.png")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--test", action="store_true", help="Run test comparison only")
    parser.add_argument("--apply", action="store_true", help="Apply verified pass to public/assets")
    parser.add_argument("--snap", action="store_true", help="Force spritefusion-pixel-snapper resampling (for raw high-res AI generations)")
    args = parser.parse_args()

    palette = extract_master_palette(48)
    pal_csv = ",".join(palette)
    print(f"Extracted {len(palette)}-color Silang Warm Tropical palette:")
    print(pal_csv[:120] + "...")

    if args.test or not args.apply:
        TEST_DIR.mkdir(parents=True, exist_ok=True)
        for rel in ["buildings/coop.png", "sprites/npc_vendor.png"]:
            src = BACKUP / rel
            orig = Image.open(src).convert("RGBA")
            v_ps2_free = run_snapper(src, TEST_DIR / f"{src.stem}_ps2_c36.png", pixel_size=2, colors=36)
            v_ps2_pal = run_snapper(src, TEST_DIR / f"{src.stem}_ps2_pal48.png", pixel_size=2, palette_hex=pal_csv)
            v_harm = harmonize_outlines_and_alpha(orig)
            cmp_path = TEST_DIR / f"compare_{src.stem}.png"
            make_comparison(src.stem, orig, [("HARM", v_harm), ("PS2-36", v_ps2_free), ("PS2-PAL", v_ps2_pal)], cmp_path)
            print(f"Saved test comparison: {cmp_path}")
        return

    # Full verified application
    print("Applying pixel cohesion pass (use --snap only for raw un-rasterized AI sheets)...")
    # 1. Static buildings & world props
    snap_targets = [
        ("buildings/coop.png", 2, 40),
        ("buildings/barn.png", 2, 44),
        ("buildings/prep_shed.png", 2, 40),
        ("nature/farm_well.png", 2, 32),
        ("nature/iron_ore.png", 2, 28),
        ("nature/prop_hardwood.png", 2, 28),
        ("nature/bamboo_clump.png", 2, 32),
    ]
    for rel, ps, col in snap_targets:
        src = BACKUP / rel
        if src.exists():
            if args.snap:
                run_snapper(src, OUT / rel, pixel_size=ps, colors=col, palette_hex=None)
                print(f"  snapped {rel} (ps={ps}, colors={col})")
            else:
                im = harmonize_outlines_and_alpha(Image.open(src), alpha_thresh=155)
                im.save(OUT / rel)
                print(f"  harmonized {rel} (geometry preserved)")

    # 2. Items & dishes: crisp alpha edges + warm outline harmonization (no spatial warping)
    for folder, col in [("items", 32), ("dishes", 40)]:
        for src in sorted((BACKUP / folder).glob("*.png")):
            rel = f"{folder}/{src.name}"
            if args.snap:
                run_snapper(src, OUT / rel, pixel_size=2, colors=col, palette_hex=None)
            else:
                im = harmonize_outlines_and_alpha(Image.open(src), alpha_thresh=155)
                im.save(OUT / rel)
        print(f"  {'snapped' if args.snap else 'harmonized'} {folder}/*.png")

    # 3. NPCs: warm-outline harmonization + crisp hard alpha edges (preserves expressive eyes/faces cleanly!)
    for src in sorted((BACKUP / "sprites").glob("npc_*.png")):
        im = harmonize_outlines_and_alpha(Image.open(src), alpha_thresh=155)
        im.save(OUT / "sprites" / src.name)
    print("  harmonized sprites/npc_*.png (faces preserved)")

    # 4. Static portrait icons: warm-outline harmonization + crisp alpha edges
    for src in sorted((BACKUP / "portraits").glob("*.png")):
        im = harmonize_outlines_and_alpha(Image.open(src), alpha_thresh=155)
        im.save(OUT / "portraits" / src.name)
    print("  harmonized portraits/*.png")

    # 5. Multi-frame animation sheets: NEVER snap frames independently!
    # Apply ONLY warm-outline harmonization + hard alpha cleanup so frame alignment stays 100% locked.
    for name in ["chef_sheet.png", "chicken_sheet.png", "pig_sheet.png", "goat_sheet.png", "wilds_sheet.png",
                 "chicken.png", "pig.png", "goat.png", "wild_boar.png", "jungle_fowl.png", "river_crab.png"]:
        src = BACKUP / "sprites" / name
        if src.exists():
            orig_size = Image.open(src).size
            im = harmonize_outlines_and_alpha(Image.open(src), alpha_thresh=150)
            assert im.size == orig_size, f"Size changed for {name}!"
            im.save(OUT / "sprites" / name)
            print(f"  harmonized {name} {orig_size} (frame geometry locked)")

    # 6. Feathered organic farm soil overlays sampled directly from farm_map.png
    craft_feathered_soil_tiles()
    print("Done! All painted full-res maps preserved untouched.")


if __name__ == "__main__":
    main()
