"""Makes the apartment's photo textures (assets/textures/*.webp, assigned by src/surfaces.js).

Each entry takes a CC0 colour map, sizes it, and scales its colour (in linear light, per channel) so its
average matches the drawn texture it replaces: the baked light's bounce was worked out with that colour, so
the bake still fits and nothing needs baking again. Credit each source in README's Credits.

    pip install pillow numpy
    python3 tools/textures.py                 # every entry
    python3 tools/textures.py floor-laminate  # one

The sources come from a CC0 mirror of Poly Haven on GitHub (polyhaven.com itself is blocked from the cloud
sandbox). `mean` is the drawn texture's average in linear light; read it in the game from the material's
map (draw its image to a canvas and average the sRGB-decoded pixels).
"""
import io
import sys
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

MIRROR = 'https://raw.githubusercontent.com/zuujis-cc0'


def corduroy(size=512, wales=16, seed=5):
    """Corduroy drawn in code (no CC0 fabric set is reachable from the sandbox): round ridges with a
    shadowed groove between them, a little brightness drift from ridge to ridge, and fibre noise that
    runs along the ridges. The same 16 ridges per tile as the drawn sofa, so its repeat is unchanged."""
    rng = np.random.default_rng(seed)
    x = np.arange(size) / size * wales
    ridge = (1 - np.cos(2 * np.pi * x)) / 2                      # 0 in the groove, 1 on the crest
    shade = 0.42 + 0.58 * ridge ** 0.6
    shade = shade * (1 + 0.05 * rng.standard_normal(wales)[x.astype(int) % wales])
    fibre = rng.standard_normal((size, size))
    for _ in range(2):   # smear the noise along the ridges (down the picture), wrapping so the tile repeats
        fibre = (fibre + np.roll(fibre, 1, 0) + np.roll(fibre, -1, 0) + np.roll(fibre, 2, 0) + np.roll(fibre, -2, 0)) / 5
    fibre = fibre / fibre.std()
    img = shade[None, :] * (1 + 0.09 * fibre) * (1 + 0.03 * rng.standard_normal((size, size)))
    g = np.clip(img / 1.15 * 255, 0, 255).astype(np.uint8)
    return Image.fromarray(g, 'L').convert('RGB')


def mosaic(size=512, cols=16, rows=4, seam=8, seed=11):
    """The bathroom floor, as photographed: charcoal matt 2 by 8 cm tiles in straight stacked columns,
    light grey grout, and a wider grout line where each mosaic sheet meets the next (every 8 columns).
    16 columns by 4 rows per picture: 2.2 by 8.8 cm cells at the repeat in src/surfaces.js."""
    from PIL import ImageDraw
    rng = np.random.default_rng(seed)
    k = 4                                         # drawn 4x bigger, then shrunk, for soft edges
    S = size * k
    img = Image.new('RGB', (S, S), (150, 146, 140))
    d = ImageDraw.Draw(img)
    cw, ch = S // cols, S // rows
    for c in range(cols):
        for r in range(rows):
            base = 58 + int(rng.integers(-3, 4))
            x0 = c * cw + int(1.5 * k) + (4 * k if c % seam == 0 else 0)
            x1 = (c + 1) * cw - int(1.5 * k)
            y0, y1 = r * ch + int(1.5 * k), (r + 1) * ch - int(1.5 * k)
            d.rectangle([x0, y0, x1, y1], fill=(base, base + 2, base + 5))
            d.rectangle([x0 + k, y0 + k, x1 - k, y1 - k], fill=(base - 2, base, base + 3))   # glaze sits a little lower at the edge
    im = img.resize((size, size), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    a *= 1 + 0.04 * rng.standard_normal((size, size, 1))   # fine speckle
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))


def _weave(h, w, pitch, rng):
    """A plain weave's light: warp and weft threads, the one on top alternating cell to cell, dark where they cross under."""
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    u, v = x / pitch, y / pitch
    warp = np.sin(np.pi * (u % 1)) ** 0.7                # bright down the middle of each vertical thread
    weft = np.sin(np.pi * (v % 1)) ** 0.7
    over = ((np.floor(u) + np.floor(v)) % 2) == 0
    top = np.where(over, warp * (0.55 + 0.45 * weft), weft * (0.55 + 0.45 * warp))
    hole = (1 - warp) * (1 - weft)                       # the open gap between four crossings
    slub = 1 + 0.025 * rng.standard_normal(w)[np.floor(u).astype(int) % w] + 0.025 * rng.standard_normal(h)[np.floor(v).astype(int) % h]   # thicker and thinner threads
    return top, hole, slub


def smiley_throw(w=1024, h=1280, seed=3):
    """Chan's woven smiley throw (the lounge chair's, acts 1 and 4), after the photos: a cotton jacquard in a 4 by 5
    checker, cream squares an open basket weave with coloured weft flecks in its gaps and a black smile above two
    black dots, black squares fuzzy and nubby with a cream frown above two cream eyes; the jacquard's edges step on
    the weave; down each side the stitched edge band of thin coloured threads the fringe is knotted into."""
    from PIL import ImageDraw, ImageFilter
    rng = np.random.default_rng(seed)
    cols, rows, k = 4, 5, 4
    S = w // cols
    big = Image.new('L', (w * k, h * k), 0)              # 255 where the yarn on top is black
    d = ImageDraw.Draw(big)
    for r in range(rows):
        for c in range(cols):
            dark = (r + c) % 2 == 0
            x0, y0, s = c * S * k, r * S * k, S * k
            if dark: d.rectangle([x0, y0, x0 + s, y0 + s], fill=255)
            ink = 0 if dark else 255
            j = lambda a=0.025: rng.uniform(-a, a)
            cx, lw = 0.5 + j(), int(0.062 * s)
            if dark:   # a frown (an arch) high in the square, two round eyes under it
                cy, rad = 0.43 + j(), 0.21 + j(0.015)
                box = [x0 + (cx - rad) * s, y0 + (cy - rad) * s, x0 + (cx + rad) * s, y0 + (cy + rad) * s]
                d.arc(box, 200 + j(8), 340 + j(8), fill=ink, width=lw)
                for ex, ey in ((0.37, 0.69), (0.62, 0.71)):
                    ex, ey, rx, ry = ex + j(), ey + j(), 0.058, 0.074
                    d.ellipse([x0 + (ex - rx) * s, y0 + (ey - ry) * s, x0 + (ex + rx) * s, y0 + (ey + ry) * s], fill=ink)
            else:      # a smile (a bowl) high in the square, two dots under it, the left one higher
                cy, rad = 0.2 + j(), 0.21 + j(0.015)
                box = [x0 + (cx - rad) * s, y0 + (cy - rad) * s, x0 + (cx + rad) * s, y0 + (cy + rad) * s]
                d.arc(box, 20 + j(8), 160 + j(8), fill=ink, width=lw)
                for ex, ey in ((0.36, 0.66), (0.6, 0.74)):
                    ex, ey, rr = ex + j(), ey + j(), 0.06
                    d.ellipse([x0 + (ex - rr) * s, y0 + (ey - rr) * s, x0 + (ex + rr) * s, y0 + (ey + rr) * s], fill=ink)
    pitch = 3.2
    m = np.asarray(big.resize((w, h), Image.BOX)).astype(np.float32) / 255
    # jacquard steps: the pattern changes only from one weave cell to the next, then a little fuzz over the step
    cy_, cx_ = (np.floor(np.arange(h) / pitch) * pitch + pitch / 2).astype(int).clip(0, h - 1), (np.floor(np.arange(w) / pitch) * pitch + pitch / 2).astype(int).clip(0, w - 1)
    m = m[cy_][:, cx_]
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32) / 255
    m = np.clip((m - 0.5) * 1.6 + 0.5 + 0.18 * rng.standard_normal((h, w)) * (m * (1 - m) * 4), 0, 1)

    top, hole, slub = _weave(h, w, pitch, rng)
    # cream: bright cotton threads, the gaps between them dusky with a speck of the coloured weft behind
    cream = np.array([236, 229, 213], np.float32)
    lit = (0.74 + 0.30 * top)[..., None] * slub[..., None] * cream
    flecks = np.array([[178, 52, 48], [52, 128, 70], [58, 104, 168], [196, 160, 60], [70, 70, 66]], np.float32)
    pick = flecks[rng.integers(0, len(flecks), (h, w))]
    gap = np.clip(hole * 1.6, 0, 1)[..., None]
    fleck = (rng.random((h, w)) < 0.22)[..., None]
    lit = lit * (1 - 0.45 * gap) + np.where(fleck, pick * 0.55, 0) * gap * 0.6
    # black: a soft nubby pile, the weave only faintly under it, stray lighter fibres
    fuzz = rng.standard_normal((h, w)).astype(np.float32)
    fuzz = np.asarray(Image.fromarray(np.clip(fuzz * 40 + 128, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.1))).astype(np.float32) / 128 - 1
    nub = np.asarray(Image.fromarray(np.clip(rng.standard_normal((h // 6, w // 6)) * 40 + 128, 0, 255).astype(np.uint8)).resize((w, h), Image.BICUBIC)).astype(np.float32) / 128 - 1
    black = np.array([50, 52, 52], np.float32) * (1 + 0.28 * fuzz + 0.16 * nub + 0.10 * (top - 0.5))[..., None]
    fib = Image.new('L', (w, h), 0); fd = ImageDraw.Draw(fib)
    for _ in range(1400):
        x, y, a, L = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(0, np.pi), rng.uniform(4, 14)
        pts = [(x + np.cos(a + t * 0.3) * L * t, y + np.sin(a + t * 0.3) * L * t) for t in np.linspace(0, 1, 5)]
        fd.line(pts, fill=int(rng.uniform(30, 80)), width=1)
    black += (np.asarray(fib).astype(np.float32) / 255)[..., None] * 90 * m[..., None]
    img = lit * (1 - m[..., None]) + black * m[..., None]
    # the stitched edge band down each side: thin lengthwise threads in the fringe's colours, cross-stitched
    band = int(w * 0.018)
    stripes = np.array([[226, 220, 204], [70, 140, 150], [190, 52, 50], [226, 220, 204], [62, 108, 176], [214, 178, 64], [56, 140, 80], [226, 220, 204]], np.float32)
    ys = np.arange(h)
    for side in (0, 1):
        for i in range(band):
            x = i if side == 0 else w - 1 - i
            col = stripes[(i * len(stripes)) // band]
            stitch = 0.78 + 0.22 * np.sin(np.pi * ((ys / 2.4 + i * 0.5) % 1)) ** 0.6
            img[:, x] = col[None, :] * stitch[:, None] * (0.9 + 0.1 * rng.random(h))[:, None]
        # a darker seam where the band meets the body
        x = band if side == 0 else w - 1 - band
        img[:, x] *= 0.72
    # the hem along the bottom: the cloth folded under once, a soft line where it turns
    hem = int(h * 0.012)
    img[h - hem:] *= 0.92
    img[h - hem - 2:h - hem] *= 0.7
    # stored upside down: the model's texture coordinates run bottom-up (glTF), so it hangs the way the photo shows
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8), 'RGB').transpose(Image.FLIP_TOP_BOTTOM)


def fringe(w=256, h=256, seed=8):
    """The throw's fringe: a tile of loose cotton strands (red, green, blue, yellow, cream, black), knotted at the top
    row (the edge band) and hanging to the bottom, ends uneven, a few clumped and twisted; transparent between them.
    It repeats along the edge (left to right)."""
    from PIL import ImageDraw
    rng = np.random.default_rng(seed)
    k = 3
    W, H = w * k, h * k
    rgba = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(rgba)
    palette = [(214, 36, 44), (214, 36, 44), (36, 156, 70), (40, 120, 214), (120, 190, 240), (246, 204, 52), (246, 204, 52), (244, 238, 222), (28, 28, 30), (52, 160, 160)]
    n = 95
    for i in range(n):
        x0 = rng.uniform(0, W)
        L = H * rng.uniform(0.72, 1.0)
        c = np.array(palette[rng.integers(0, len(palette))], np.float32) * rng.uniform(0.8, 1.05)
        amp, freq, ph, drift = rng.uniform(4, 14) * k, rng.uniform(1.2, 3.2), rng.uniform(0, 6.3), rng.uniform(-14, 14) * k
        ts = np.linspace(0, 1, 28)
        pts = [(x0 + drift * t * t + amp * t * np.sin(freq * 6.28 * t + ph), t * L) for t in ts]
        wid = int(rng.uniform(4.5, 7.5) * k)
        for dx in (-W, 0, W):   # wrap, so the tile repeats
            P = [(x + dx, y) for x, y in pts]
            d.line(P, fill=tuple(int(v * 0.7) for v in c) + (255,), width=wid + 2)
            d.line(P, fill=tuple(int(min(255, v)) for v in c) + (255,), width=max(1, wid - 2 * k // 2))
    a = rgba.resize((w, h), Image.LANCZOS)
    arr = np.asarray(a).astype(np.float32)
    # sharpen the alpha so alpha-test edges stay crisp, and darken toward the knotted top (shade under the band)
    arr[..., 3] = np.clip((arr[..., 3] - 60) * 1.6, 0, 255)
    y = np.linspace(0, 1, h)[:, None]
    arr[..., :3] *= (0.7 + 0.3 * np.clip(y * 6, 0, 1))[..., None]
    return Image.fromarray(arr.astype(np.uint8), 'RGBA')


TEXTURES = [
    # the floor in every room (drawn: tools/apartment-source.html floorTex)
    dict(out='floor-laminate', src=f'{MIRROR}/polyhaven-textures-wood-2/main/laminate_floor_02/1k/laminate_floor_02_diff_1k.jpg',
         size=1024, mean=(0.492, 0.4257, 0.36), quality=82),
    # the sofa (drawn: apartment-source.html cordTex, 7 by 7 repeats of 16 ridges)
    dict(out='sofa-corduroy', src=corduroy, size=512, mean=(0.2585, 0.061, 0.0222), quality=80),
    # wood furniture (drawn: woodTex kitT, oakT, walnutT)
    dict(out='veneer-kitchen', src=f'{MIRROR}/polyhaven-textures-wood-2/main/oak_veneer_03/1k/oak_veneer_03_diff_1k.jpg',
         size=512, mean=(0.3787, 0.2613, 0.1768), quality=80),
    dict(out='veneer-oak', src=f'{MIRROR}/polyhaven-textures-wood-2/main/oak_veneer_01/1k/oak_veneer_01_diff_1k.jpg',
         size=512, mean=(0.499, 0.2893, 0.1216), quality=80, turn=True),
    dict(out='veneer-walnut', src=f'{MIRROR}/polyhaven-textures-wood-2/main/natural_walnut_veneer/1k/natural_walnut_veneer_diff_1k.jpg',
         size=512, mean=(0.1305, 0.0477, 0.0168), quality=80),
    # tile: the bathroom wall (white), the dark floor tile, the kitchen backsplash; and the counter
    dict(out='tile-white', src=f'{MIRROR}/polyhaven-textures-ceramic/main/long_white_tiles/1k/long_white_tiles_diff_1k.jpg',
         size=512, mean=(0.874, 0.8712, 0.8528), quality=80),
    dict(out='tile-dark', src=mosaic, size=512, mean=None, quality=82),
    # the lounge chair's woven smiley throw (drawn: apartment-source.html smileTex) and its fringe (src/set-dressing.js)
    dict(out='smiley-throw', src=smiley_throw, size=(1024, 1280), mean=None, quality=84),
    dict(out='throw-fringe', src=fringe, size=(256, 256), mean=None, quality=88),
    dict(out='backsplash', src=f'{MIRROR}/polyhaven-textures-ceramic/main/rounded_square_tiled_wall/1k/rounded_square_tiled_wall_diff_1k.jpg',
         size=512, mean=(0.0372, 0.0372, 0.0358), quality=80),
    dict(out='counter-stone', src=f'{MIRROR}/polyhaven-textures-stone-2/main/granite_tile_03/1k/granite_tile_03_diff_1k.jpg',
         size=512, mean=(0.0285, 0.0285, 0.0299), quality=80, crop=(40, 40, 470, 470)),
]

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'textures'


def to_linear(v):
    v = v / 255
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def to_srgb(v):
    v = min(max(v, 0.0), 1.0)
    return round(255 * (v * 12.92 if v <= 0.0031308 else 1.055 * v ** (1 / 2.4) - 0.055))


def make(t):
    OUT.mkdir(parents=True, exist_ok=True)
    size = t['size'] if isinstance(t['size'], tuple) else (t['size'], t['size'])
    if callable(t['src']):
        im = t['src']()
    else:
        with urllib.request.urlopen(t['src'], timeout=60) as r:
            im = Image.open(io.BytesIO(r.read())).convert('RGB')
    if t.get('crop'):   # the part to keep, mirrored 2 by 2 so it tiles without a seam
        im = im.crop(t['crop'])
        w, h = im.size
        big = Image.new('RGB', (w * 2, h * 2))
        for i, flip in enumerate([None, Image.FLIP_LEFT_RIGHT, Image.FLIP_TOP_BOTTOM, Image.ROTATE_180]):
            big.paste(im.transpose(flip) if flip is not None else im, ((i % 2) * w, (i // 2) * h))
        im = big
    if t.get('turn'):   # grain along the other way, to match the drawn texture's
        im = im.transpose(Image.ROTATE_90)
    im = im.resize(size, Image.LANCZOS)
    if t['mean'] is None:   # drawn straight to its colours
        im.save(OUT / f"{t['out']}.webp", 'WEBP', quality=t['quality'], method=6)
        return print(t['out'])
    lin = [[to_linear(i)] for i in range(256)]
    hist = im.histogram()
    bands = []
    for c in range(3):
        counts = hist[c * 256:(c + 1) * 256]
        mean = sum(n * lin[i][0] for i, n in enumerate(counts)) / sum(counts)
        k = t['mean'][c] / mean
        bands.append(im.getchannel(c).point([to_srgb(lin[i][0] * k) for i in range(256)]))
    path = OUT / f"{t['out']}.webp"
    Image.merge('RGB', bands).save(path, 'WEBP', quality=t['quality'], method=6)
    print(f"{path.relative_to(OUT.parent.parent)}  {path.stat().st_size // 1024} KB")


if __name__ == '__main__':
    only = sys.argv[1:]
    for t in TEXTURES:
        if not only or t['out'] in only:
            make(t)
