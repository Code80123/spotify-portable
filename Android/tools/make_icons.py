# -*- coding: utf-8 -*-
"""Génère les icônes PNG de l'application Android (mipmaps) sans dépendance au projet."""
import os
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RES = os.path.join(ROOT, 'app', 'src', 'main', 'res')
SIZES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
MASTER = 1024


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def make_master():
    size = MASTER
    img = Image.new('RGBA', (size, size), (6, 7, 11, 255))
    px = img.load()
    # Fond diagonal sombre + halo vert
    c1, c2 = (5, 6, 10), (13, 31, 23)
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2.0 * size)
            px[x, y] = lerp(c1, c2, t) + (255,)

    glow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((120, 120, size - 120, size - 120), fill=(30, 215, 96, 70))
    gd.ellipse((250, 230, size - 210, size - 150), fill=(76, 201, 240, 46))
    glow = glow.filter(ImageFilter.GaussianBlur(120))
    img = Image.alpha_composite(img, glow)

    d = ImageDraw.Draw(img)
    cx, cy = size // 2, size // 2
    # Anneau dégradé (segments)
    r = 300
    width = 64
    steps = 360
    for i in range(steps):
        a0 = -90 + i
        a1 = a0 + 1.6
        t = i / float(steps)
        col = lerp((30, 215, 96), (76, 201, 240), t)
        d.arc((cx - r, cy - r, cx + r, cy + r), a0, a1, fill=col + (255,), width=width)
    # Petit reflet sur l'anneau
    ring = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    rd = ImageDraw.Draw(ring)
    rd.arc((cx - r, cy - r, cx + r, cy + r), -120, -40, fill=(255, 255, 255, 70), width=width // 3)
    ring = ring.filter(ImageFilter.GaussianBlur(8))
    img = Image.alpha_composite(img, ring)
    d = ImageDraw.Draw(img)

    # Triangle play blanc
    tri = [(cx - 92, cy - 150), (cx - 92, cy + 150), (cx + 158, cy)]
    shadow = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.polygon([(x + 10, y + 14) for x, y in tri], fill=(0, 0, 0, 120))
    shadow = shadow.filter(ImageFilter.GaussianBlur(18))
    img = Image.alpha_composite(img, shadow)
    d = ImageDraw.Draw(img)
    d.polygon(tri, fill=(245, 247, 250, 255))

    # Ondes discrètes en bas
    bar_col = (30, 215, 96, 235)
    heights = [36, 62, 92, 54, 30]
    bx = cx - 150
    by = size - 150
    for h in heights:
        d.rounded_rectangle((bx, by - h, bx + 26, by), radius=13, fill=bar_col)
        bx += 54
    return img


def main():
    master = make_master()
    for dpi, px in SIZES.items():
        out_dir = os.path.join(RES, 'mipmap-' + dpi)
        os.makedirs(out_dir, exist_ok=True)
        out = master.resize((px, px), Image.LANCZOS)
        out.save(os.path.join(out_dir, 'ic_launcher.png'), 'PNG')
        print('ic_launcher', dpi, px)
    preview = os.path.join(ROOT, 'tools', 'icon-preview.png')
    master.resize((256, 256), Image.LANCZOS).save(preview, 'PNG')


if __name__ == '__main__':
    main()
