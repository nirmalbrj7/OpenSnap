"""Draw the OpenSnap icon at every size the manifest needs.

Run from the repository root: python3 scripts/make-icons.py
Needs Pillow. The PNGs are committed, so this only runs when the icon changes.
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

MAT = (47, 93, 80, 255)
GRID = (255, 255, 255, 26)
WHITE = (255, 255, 255, 255)
MARKER = (255, 204, 51, 255)
S = 1024


def draw():
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    pad = 40
    d.rounded_rectangle([pad, pad, S - pad, S - pad], radius=210, fill=MAT)
    # cutting-mat grid, blended on its own layer
    grid = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    g = ImageDraw.Draw(grid)
    for i in range(1, 6):
        p = pad + i * (S - 2 * pad) / 6
        g.line([(p, pad + 70), (p, S - pad - 70)], fill=GRID, width=8)
        g.line([(pad + 70, p), (S - pad - 70, p)], fill=GRID, width=8)
    img.alpha_composite(grid)
    d = ImageDraw.Draw(img)
    # viewfinder corners
    w = 64
    a, b, L = 230, S - 230, 170
    for (x, y, dx, dy) in [(a, a, 1, 1), (b, a, -1, 1), (a, b, 1, -1), (b, b, -1, -1)]:
        d.line([(x, y + dy * L), (x, y), (x + dx * L, y)], fill=WHITE, width=w, joint="curve")
        for (cx, cy) in [(x, y + dy * L), (x + dx * L, y)]:
            d.ellipse([cx - w / 2, cy - w / 2, cx + w / 2, cy + w / 2], fill=WHITE)
        d.ellipse([x - w / 2, y - w / 2, x + w / 2, y + w / 2], fill=WHITE)
    # highlighter arrow
    x1, y1, x2, y2 = 380, 650, 620, 410
    d.line([(x1, y1), (x2 - 10, y2 + 10)], fill=MARKER, width=78)
    d.ellipse([x1 - 39, y1 - 39, x1 + 39, y1 + 39], fill=MARKER)
    ang = math.atan2(y2 - y1, x2 - x1)
    tip = (x2 + 40 * math.cos(ang), y2 + 40 * math.sin(ang))
    size, spread = 190, math.pi / 5
    left = (tip[0] - size * math.cos(ang - spread), tip[1] - size * math.sin(ang - spread))
    right = (tip[0] - size * math.cos(ang + spread), tip[1] - size * math.sin(ang + spread))
    d.polygon([tip, left, right], fill=MARKER)
    return img


def main():
    out = Path("src/icons")
    out.mkdir(parents=True, exist_ok=True)
    big = draw()
    for size in (16, 32, 48, 128):
        big.resize((size, size), Image.LANCZOS).save(out / f"icon-{size}.png", optimize=True)
    big.resize((512, 512), Image.LANCZOS).save("docs/icon-512.png", optimize=True)


if __name__ == "__main__":
    main()
