#!/usr/bin/env python3
"""
Slice and import v14 Nano Banana assets (Barrio Residences map, 4 orthographic house sprites,
12 vibrant flora/tree/flower/grass sprites, 3 new animated 4x4 NPCs incl. 2 children + student,
and 3 portraits) and subtly boost vibrancy on existing outdoor map backdrops so nothing looks faded.
"""

from pathlib import Path
from PIL import Image, ImageEnhance
from import_v13_assets import chroma_clean
from pixel_utils import crisp_resize_rgba

ART = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/433ff686-f9ef-4c32-b688-dd6b51b21a16"
)
PUB = Path("/home/antigravity/silang-kitchen/public/assets")
SHOTS = ART / "screenshots"
SHOTS.mkdir(parents=True, exist_ok=True)


def clean_magenta_cell(cell: Image.Image) -> Image.Image:
    return chroma_clean(cell)


def trim_alpha(img: Image.Image, pad: int = 2) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return img
    cropped = img.crop(bbox)
    w, h = cropped.size
    out = Image.new("RGBA", (w + pad * 2, h + pad * 2), (0, 0, 0, 0))
    out.paste(cropped, (pad, pad))
    return out


def trim_and_pad_square(img: Image.Image, size: int, pad_ratio: float = 0.06) -> Image.Image:
    bbox = img.getbbox()
    if not bbox:
        return Image.new("RGBA", (size, size), (0, 0, 0, 0))
    cropped = img.crop(bbox)
    pad = max(1, round(size * pad_ratio))
    avail = size - pad * 2
    scale = avail / max(cropped.width, cropped.height)
    nw = max(1, round(cropped.width * scale))
    nh = max(1, round(cropped.height * scale))
    resized = crisp_resize_rgba(cropped, nw, nh)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    ox = (size - nw) // 2
    oy = size - pad - nh
    out.paste(resized, (ox, oy))
    return out


def slice_4x4_character(src_path: Path, out_sheet: Path, out_static: Path, cell_size: int = 88) -> None:
    im = Image.open(src_path).convert("RGBA")
    W, H = im.size
    cw, ch = W // 4, H // 4
    sheet = Image.new("RGBA", (cell_size * 4, cell_size * 4), (0, 0, 0, 0))
    for r in range(4):
        for c in range(4):
            cell = im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            keyed = clean_magenta_cell(cell)
            fitted = trim_and_pad_square(keyed, cell_size, pad_ratio=0.06)
            sheet.paste(fitted, (c * cell_size, r * cell_size))
    out_sheet.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_sheet)
    # Also save frame 0 static preview
    sheet.crop((0, 0, cell_size, cell_size)).save(out_static)
    print(f"Saved {out_sheet.name} ({sheet.size})")


def slice_houses() -> None:
    src = ART / "v14_barrio_houses_1798801682824.jpg"
    im = Image.open(src).convert("RGBA")
    W, H = im.size
    hw, hh = W // 2, H // 2
    names = [
        (0, 0, "house_bahay_kubo.png"),
        (1, 0, "house_mint.png"),
        (0, 1, "house_sarisari.png"),
        (1, 1, "house_bungalow.png"),
    ]
    out_dir = PUB / "buildings"
    out_dir.mkdir(parents=True, exist_ok=True)
    for cx, cy, fname in names:
        cell = im.crop((cx * hw, cy * hh, (cx + 1) * hw, (cy + 1) * hh))
        cleaned = trim_alpha(clean_magenta_cell(cell), pad=2)
        # Fit crisply to max 220px width preserving aspect ratio
        tw = 220
        th = max(1, round(cleaned.height * (tw / cleaned.width)))
        resized = cleaned.resize((tw, th), Image.Resampling.NEAREST)
        resized.save(out_dir / fname)
        print(f"Saved buildings/{fname} ({resized.size})")


def slice_flora() -> None:
    src = ART / "v14_flora_sprites_1798801681907.jpg"
    im = Image.open(src).convert("RGBA")
    W, H = im.size
    cw, ch = W // 4, H // 3
    specs = [
        (0, 0, "flora_mango_tree.png", 128),
        (1, 0, "flora_bougainvillea.png", 72),
        (2, 0, "flora_hibiscus.png", 68),
        (3, 0, "flora_sampaguita.png", 68),
        (0, 1, "flora_fern.png", 56),
        (1, 1, "flora_grass_emerald.png", 52),
        (2, 1, "flora_grass_wildflower.png", 56),
        (3, 1, "flora_daisy_marigold.png", 64),
        (0, 2, "flora_mossy_boulder.png", 64),
        (1, 2, "flora_flower_bed.png", 76),
        (2, 2, "flora_vine_fence.png", 72),
        (3, 2, "flora_bamboo_lantern.png", 76),
    ]
    out_dir = PUB / "nature"
    out_dir.mkdir(parents=True, exist_ok=True)
    for cx, cy, fname, max_dim in specs:
        cell = im.crop((cx * cw, cy * ch, (cx + 1) * cw, (cy + 1) * ch))
        cleaned = trim_alpha(clean_magenta_cell(cell), pad=2)
        scale = max_dim / max(cleaned.width, cleaned.height)
        nw = max(1, round(cleaned.width * scale))
        nh = max(1, round(cleaned.height * scale))
        resized = cleaned.resize((nw, nh), Image.Resampling.NEAREST)
        resized.save(out_dir / fname)
        print(f"Saved nature/{fname} ({resized.size})")


def slice_portraits() -> None:
    src = ART / "v14_barrio_portraits_1798801728844.jpg"
    im = Image.open(src).convert("RGBA")
    W, H = im.size
    cw = W // 3
    names = ["child_boy.png", "child_girl.png", "barrio_auntie.png"]
    out_dir = PUB / "portraits"
    out_dir.mkdir(parents=True, exist_ok=True)
    for idx, fname in enumerate(names):
        cell = im.crop((idx * cw, 0, (idx + 1) * cw, H))
        cleaned = clean_magenta_cell(cell)
        fitted = trim_and_pad_square(cleaned, 96, pad_ratio=0.04)
        fitted.save(out_dir / fname)
        print(f"Saved portraits/{fname} ({fitted.size})")


def import_barrio_map_and_boost_maps() -> None:
    maps_dir = PUB / "maps"
    maps_dir.mkdir(parents=True, exist_ok=True)
    # 1. Import Barrio Residences ground map cleanly at 1536x1024 (matching 48x32 @ zoom 2)
    src = ART / "v14_barrio_ground_1798801734299.jpg"
    barrio = Image.open(src).convert("RGB").resize((1536, 1024), Image.Resampling.NEAREST)
    barrio = ImageEnhance.Color(barrio).enhance(1.08)
    barrio = ImageEnhance.Contrast(barrio).enhance(1.05)
    barrio.save(maps_dir / "barrio_map.png")
    print("Saved maps/barrio_map.png (1536x1024)")

    # 2. Subtly enrich existing outdoor maps so they look sunny & crisp rather than faded
    for mname in ("farm_map.png", "plaza_map.png", "forest_map.png", "river_map.png"):
        p = maps_dir / mname
        if not p.exists():
            continue
        bak = maps_dir / f".orig_{mname}"
        if not bak.exists():
            Image.open(p).save(bak)
        base = Image.open(bak).convert("RGB")
        vivid = ImageEnhance.Color(base).enhance(1.22)
        vivid = ImageEnhance.Contrast(vivid).enhance(1.08)
        vivid = ImageEnhance.Sharpness(vivid).enhance(1.12)
        vivid.save(p)
        print(f"Enhanced maps/{mname} vibrancy & crispness")


def build_contact_sheet() -> None:
    # Preview houses + flora + 3 new NPCs
    canvas = Image.new("RGBA", (960, 620), (36, 22, 14, 255))
    x = 12
    for hname in ("house_bahay_kubo.png", "house_mint.png", "house_sarisari.png", "house_bungalow.png"):
        im = Image.open(PUB / "buildings" / hname).convert("RGBA")
        im.thumbnail((220, 150), Image.Resampling.NEAREST)
        canvas.alpha_composite(im, (x, 12))
        x += 236

    fx, fy = 14, 180
    for idx, fname in enumerate([
        "flora_mango_tree.png", "flora_bougainvillea.png", "flora_hibiscus.png",
        "flora_sampaguita.png", "flora_fern.png", "flora_grass_emerald.png",
        "flora_grass_wildflower.png", "flora_daisy_marigold.png", "flora_mossy_boulder.png",
        "flora_flower_bed.png", "flora_vine_fence.png", "flora_bamboo_lantern.png",
    ]):
        im = Image.open(PUB / "nature" / fname).convert("RGBA")
        im.thumbnail((72, 72), Image.Resampling.NEAREST)
        canvas.alpha_composite(im, (fx + (idx % 12) * 78, fy))

    # 3 new NPC sheets (Row 0 & Row 3)
    ny = 276
    for idx, sname in enumerate(("npc_child_boy_sheet.png", "npc_child_girl_sheet.png", "npc_student_sheet.png")):
        im = Image.open(PUB / "sprites" / sname).convert("RGBA")
        scaled = im.resize((264, 264), Image.Resampling.NEAREST)
        canvas.alpha_composite(scaled, (24 + idx * 310, ny))

    out = SHOTS / "v14_barrio_preview.png"
    canvas.save(out)
    print(f"Saved preview {out}")


def main() -> None:
    slice_houses()
    slice_flora()
    slice_portraits()
    slice_4x4_character(
        ART / "v14_npc_child_boy_1798801684095.jpg",
        PUB / "sprites" / "npc_child_boy_sheet.png",
        PUB / "sprites" / "npc_child_boy.png",
    )
    slice_4x4_character(
        ART / "v14_npc_child_girl_1798801690220.jpg",
        PUB / "sprites" / "npc_child_girl_sheet.png",
        PUB / "sprites" / "npc_child_girl.png",
    )
    slice_4x4_character(
        ART / "v14_npc_student_1798801729830.jpg",
        PUB / "sprites" / "npc_student_sheet.png",
        PUB / "sprites" / "npc_student.png",
    )
    import_barrio_map_and_boost_maps()
    build_contact_sheet()


if __name__ == "__main__":
    main()
