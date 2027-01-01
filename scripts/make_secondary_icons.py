#!/usr/bin/env python3
"""Generate crisp 16-bit style pixel-art icons for secondary pantry/material items."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path("/home/antigravity/silang-kitchen/public/assets/items")
OUT.mkdir(parents=True, exist_ok=True)


def make_icon(filename: str, drawer) -> None:
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    drawer(d)
    im.resize((64, 64), Image.Resampling.NEAREST).save(OUT / filename, "PNG")


def draw_bottle(d: ImageDraw.ImageDraw, body: str, shade: str, cap: str, label: str) -> None:
    d.rectangle([6, 1, 9, 3], fill=cap, outline="#2c1b12")
    d.rectangle([6, 4, 9, 5], fill=body, outline="#2c1b12")
    d.rectangle([4, 6, 11, 14], fill=body, outline="#2c1b12")
    d.rectangle([9, 7, 10, 13], fill=shade)
    d.rectangle([5, 7, 5, 11], fill="#fff6e0")
    d.rectangle([5, 9, 10, 12], fill=label)


make_icon("soy_sauce.png", lambda d: draw_bottle(d, "#4a2216", "#2a120b", "#c98b49", "#f4e1bc"))
make_icon("vinegar.png", lambda d: draw_bottle(d, "#e6f0e4", "#bdd1ba", "#c23b2b", "#ffe39f"))
make_icon("cooking_oil.png", lambda d: draw_bottle(d, "#f2c138", "#c99214", "#2e7d47", "#fff5cc"))


def draw_wrapper(d: ImageDraw.ImageDraw) -> None:
    for y in (10, 8, 6):
        d.ellipse([2, y - 3, 13, y + 3], fill="#f7e7c1", outline="#7a542e")
        d.ellipse([4, y - 2, 11, y + 1], fill="#fff6df")


make_icon("lumpia_wrapper.png", draw_wrapper)


def draw_shaved_ice(d: ImageDraw.ImageDraw) -> None:
    d.polygon([(3, 9), (8, 2), (13, 9)], fill="#dff6ff", outline="#3e7894")
    d.polygon([(8, 2), (13, 9), (9, 9)], fill="#b6e4fa")
    d.ellipse([4, 6, 7, 7], fill="#ffffff")
    d.chord([2, 8, 13, 15], 0, 180, fill="#8f542d", outline="#2c1b12")
    d.rectangle([3, 9, 12, 10], fill="#b87648")


make_icon("shaved_ice.png", draw_shaved_ice)


def draw_bamboo(d: ImageDraw.ImageDraw) -> None:
    for x, top in ((3, 3), (7, 1), (11, 4)):
        d.rectangle([x, top, x + 2, 14], fill="#53a642", outline="#1e4019")
        d.line([x, top + 4, x + 2, top + 4], fill="#d4ed8c")
        d.line([x, top + 9, x + 2, top + 9], fill="#d4ed8c")


make_icon("bamboo.png", draw_bamboo)


def draw_hardwood(d: ImageDraw.ImageDraw) -> None:
    d.rectangle([2, 7, 12, 13], fill="#7a4626", outline="#2c1b12")
    d.rectangle([3, 8, 11, 10], fill="#9c5c36")
    d.ellipse([10, 7, 14, 13], fill="#d4a36a", outline="#2c1b12")
    d.ellipse([11, 9, 13, 11], fill="#9c5c36")
    d.rectangle([4, 4, 11, 8], fill="#6b3b1e", outline="#2c1b12")


make_icon("hardwood.png", draw_hardwood)


def draw_iron_scrap(d: ImageDraw.ImageDraw) -> None:
    d.polygon([(2, 12), (5, 7), (10, 7), (12, 12)], fill="#8f9aa3", outline="#2a3136")
    d.polygon([(5, 7), (10, 7), (9, 9), (4, 9)], fill="#c8d3db")
    d.polygon([(6, 13), (9, 8), (13, 8), (14, 13)], fill="#6e7982", outline="#2a3136")
    d.polygon([(9, 8), (13, 8), (12, 10), (8, 10)], fill="#aab6bf")


make_icon("iron_scrap.png", draw_iron_scrap)


def draw_river_ore(d: ImageDraw.ImageDraw) -> None:
    d.polygon([(2, 12), (4, 5), (9, 3), (13, 6), (14, 12), (9, 14)], fill="#6a737d", outline="#23282d")
    d.polygon([(5, 6), (8, 5), (9, 8), (6, 9)], fill="#3ec8e0")
    d.polygon([(9, 9), (12, 8), (12, 11), (10, 12)], fill="#7ce8fa")
    d.point((6, 6), fill="#ffffff")
    d.point((10, 9), fill="#ffffff")


make_icon("river_ore.png", draw_river_ore)


def draw_crab_meat(d: ImageDraw.ImageDraw) -> None:
    d.ellipse([2, 6, 13, 13], fill="#ffe9d6", outline="#5c2d1f")
    d.arc([3, 7, 12, 12], 180, 360, fill="#e86f51", width=2)
    d.point((6, 9), fill="#d94e36")
    d.point((10, 9), fill="#d94e36")


make_icon("crab_meat.png", draw_crab_meat)


def draw_crab_shell(d: ImageDraw.ImageDraw) -> None:
    d.ellipse([2, 5, 13, 13], fill="#d44d35", outline="#3d140c")
    d.ellipse([4, 6, 11, 10], fill="#f0714f")
    d.rectangle([5, 11, 10, 13], fill="#9e2f1e")


make_icon("crab_shell.png", draw_crab_shell)


def draw_river_clam(d: ImageDraw.ImageDraw) -> None:
    d.chord([2, 5, 14, 14], 180, 360, fill="#b8b1a3", outline="#3b352c")
    d.chord([2, 7, 14, 15], 0, 180, fill="#dbd4c6", outline="#3b352c")
    d.line([5, 6, 6, 11], fill="#8c8475")
    d.line([8, 5, 8, 12], fill="#8c8475")
    d.line([11, 6, 10, 11], fill="#8c8475")


make_icon("river_clam.png", draw_river_clam)


def draw_animal_feed(d: ImageDraw.ImageDraw) -> None:
    d.polygon([(3, 14), (4, 5), (12, 5), (13, 14)], fill="#d9b273", outline="#4a3118")
    d.rectangle([4, 3, 12, 5], fill="#b88d4f", outline="#4a3118")
    d.rectangle([5, 8, 11, 12], fill="#fff0c4")
    d.point((7, 10), fill="#a6722d")
    d.point((9, 10), fill="#a6722d")
    d.point((8, 9), fill="#c79040")


make_icon("animal_feed.png", draw_animal_feed)
print("Generated 13 crisp secondary item icons.")
