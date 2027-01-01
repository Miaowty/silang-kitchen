#!/usr/bin/env python3
"""
Shared crisp pixel-art resampling helpers for Silang Kitchen.
Uses block area-averaging (BOX) when downscaling (zero LANCZOS ringing/halos),
NEAREST when upscaling, mild RGB sharpening, and optional binary alpha thresholding
to keep sprite silhouettes crisp at exact 1:1 target dimensions.
"""
from PIL import Image, ImageEnhance


def crisp_resize_rgba(
    img: Image.Image,
    nw: int,
    nh: int,
    hard_alpha: bool = True,
    sharpness: float = 1.35,
) -> Image.Image:
    rgba = img.convert("RGBA")
    if nw == rgba.width and nh == rgba.height:
        if hard_alpha:
            r, g, b, a = rgba.split()
            a = a.point(lambda v: 255 if v >= 120 else 0)
            return Image.merge("RGBA", (r, g, b, a))
        return rgba

    resampling = (
        Image.Resampling.NEAREST
        if (nw > rgba.width or nh > rgba.height)
        else Image.Resampling.BOX
    )
    resized = rgba.resize((nw, nh), resampling)
    r, g, b, a = resized.split()
    rgb = Image.merge("RGB", (r, g, b))
    if sharpness != 1.0:
        rgb = ImageEnhance.Sharpness(rgb).enhance(sharpness)
    r2, g2, b2 = rgb.split()
    if hard_alpha:
        a = a.point(lambda v: 255 if v >= 120 else 0)
    return Image.merge("RGBA", (r2, g2, b2, a))


def crisp_resize_rgb(
    img: Image.Image,
    nw: int,
    nh: int,
    sharpness: float = 1.25,
) -> Image.Image:
    rgb = img.convert("RGB")
    if nw == rgb.width and nh == rgb.height:
        return rgb
    resampling = (
        Image.Resampling.NEAREST
        if (nw > rgb.width or nh > rgb.height)
        else Image.Resampling.BOX
    )
    resized = rgb.resize((nw, nh), resampling)
    if sharpness != 1.0:
        resized = ImageEnhance.Sharpness(resized).enhance(sharpness)
    return resized
