#!/usr/bin/env python3
"""
Fix the faint 6px dark horizontal seam across the cobblestone road beneath
Town Plaza's Fiesta Arch in public/assets/maps/plaza_map.png.
Preserves public/assets/maps/.orig_plaza_map.png before patching.
"""
from pathlib import Path
import shutil
from PIL import Image

ROOT = Path("/home/antigravity/silang-kitchen")
PLAZA = ROOT / "public" / "assets" / "maps" / "plaza_map.png"
ORIG = ROOT / "public" / "assets" / "maps" / ".orig_plaza_map.png"
PREVIEW = Path("/tmp/v20_plaza_seam_fix.png")

if not ORIG.exists():
    shutil.copy2(PLAZA, ORIG)

base = Image.open(ORIG).convert("RGB")
before = base.crop((620, 260, 910, 390))

out = base.copy()
src_px = base.load()
dst_px = out.load()

# Clone clean sunlit cobblestone texture rows (y=298..318) seamlessly over dark horizontal band (y=321..334)
# Only across road span x=660..872 with soft horizontal & vertical feathering so bamboo pillars stay crisp.
x0, x1 = 660, 872
y_start, y_end = 321, 334
src_y0 = 296

for y in range(y_start, y_end + 1):
    # Vertical alpha: 1.0 in middle of seam, tapering over 2px at top/bottom
    dy_top = y - y_start
    dy_bot = y_end - y
    vy = min(1.0, (dy_top + 1) / 3.0, (dy_bot + 1) / 3.0)
    sy = src_y0 + ((y - y_start) % 20)
    for x in range(x0, x1):
        hx = min(1.0, (x - x0 + 1) / 8.0, (x1 - x) / 8.0)
        a = vy * hx
        sr, sg, sb = src_px[x, sy]
        dr, dg, db = src_px[x, y]
        # Only lift darker seam pixels (leave brighter cobble highlights untouched)
        if dr + dg + db < 490:
            nr = int(dr * (1 - a) + sr * a)
            ng = int(dg * (1 - a) + sg * a)
            nb = int(db * (1 - a) + sb * a)
            dst_px[x, y] = (nr, ng, nb)

out.save(PLAZA)
after = out.crop((620, 260, 910, 390))

# Side-by-side preview
sheet = Image.new("RGB", (before.width * 2 + 12, before.height), (34, 18, 10))
sheet.paste(before, (0, 0))
sheet.paste(after, (before.width + 12, 0))
sheet.save(PREVIEW)
print(f"Saved cleaned {PLAZA} and preview {PREVIEW}")

for y in range(318, 338, 2):
    b_avg = [sum(before.getpixel((x - 620, y - 260))[c] for x in range(680, 850, 4)) // 43 for c in range(3)]
    a_avg = [sum(after.getpixel((x - 620, y - 260))[c] for x in range(680, 850, 4)) // 43 for c in range(3)]
    print(f"y={y}: before={b_avg} -> after={a_avg}")
