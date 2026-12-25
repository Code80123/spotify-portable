# -*- coding: utf-8 -*-
"""Génère l'icône iOS (1024x1024, sans transparence) : même visuel que l'icône Android.
Usage : python iOS/make_icon.py   (nécessite Pillow)"""
import json
import os
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
XCASSETS = os.path.join(HERE, "Sources", "Assets.xcassets")
ICONSET = os.path.join(XCASSETS, "AppIcon.appiconset")
MASTER = 1024


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def make_master():
    size = MASTER
    img = Image.new("RGBA", (size, size), (6, 7, 11, 255))
    px = img.load()
    c1, c2 = (5, 6, 10), (13, 31, 23)
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2.0 * size)
            px[x, y] = lerp(c1, c2, t) + (255,)

    glow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((120, 120, size - 120, size - 120), fill=(30, 215, 96, 70))
    gd.ellipse((250, 230, size - 210, size - 150), fill=(76, 201, 240, 46))
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    img = Image.alpha_composite(img, glow)

    d = ImageDraw.Draw(img)
    cx, cy = size // 2, size // 2
    r, width, steps = 300, 64, 360
    for i in range(steps):
        a0 = -90 + i
        a1 = a0 + 1.6
        col = lerp((30, 215, 96), (76, 201, 240), i / float(steps))
        d.arc((cx - r, cy - r, cx + r, cy + r), a0, a1, fill=col + (255,), width=width)
    ring = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.arc((cx - r, cy - r, cx + r, cy + r), -120, -40, fill=(255, 255, 255, 70), width=width // 3)
    ring = ring.filter(ImageFilter.GaussianBlur(8))
    img = Image.alpha_composite(img, ring)
    d = ImageDraw.Draw(img)

    tri = [(cx - 92, cy - 150), (cx - 92, cy + 150), (cx + 158, cy)]
    shadow = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.polygon([(x + 10, y + 14) for x, y in tri], fill=(0, 0, 0, 120))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    img = Image.alpha_composite(img, shadow)
    d = ImageDraw.Draw(img)
    d.polygon(tri, fill=(245, 247, 250, 255))

    bar_col = (30, 215, 96, 235)
    heights = [36, 62, 92, 54, 30]
    bx, by = cx - 150, size - 150
    for h in heights:
        d.rounded_rectangle((bx, by - h, bx + 26, by), radius=13, fill=bar_col)
        bx += 54
    return img


def main():
    os.makedirs(ICONSET, exist_ok=True)
    img = make_master().convert("RGB")  # icône iOS : pas de canal alpha
    img.save(os.path.join(ICONSET, "icon-1024.png"), "PNG")
    with open(os.path.join(XCASSETS, "Contents.json"), "w", encoding="utf-8") as f:
        json.dump({"info": {"author": "xcode", "version": 1}}, f, indent=2)
    with open(os.path.join(ICONSET, "Contents.json"), "w", encoding="utf-8") as f:
        json.dump({"images": [{"filename": "icon-1024.png", "idiom": "universal", "platform": "ios", "size": "1024x1024"}],
                   "info": {"author": "xcode", "version": 1}}, f, indent=2)
    print("Icône iOS écrite dans", ICONSET)


if __name__ == "__main__":
    main()
