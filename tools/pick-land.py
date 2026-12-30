"""The land behind the new world's picks, in one opaque picture: python3 tools/pick-land.py
Stacks each land's three layers (tools/place-plates.mjs) with the mist, the stars and the shade behind the choices, so a phone
fills the screen once a frame instead of seven times. Run it again when a land's pictures change. Writes assets/ui/pick/<land>-land.webp."""
import re
from pathlib import Path
from PIL import Image, ImageDraw
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
LOOK = (ROOT / 'content/look.css').read_text()
W, H = 1600, 900
Y, X = np.mgrid[0:H, 0:W].astype(np.float32)


def colour(land, key):
    h = re.search(rf'--place-{land}-{key}:\s*#(\w{{6}})', LOOK).group(1)
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def shade(im, rgb, at, r, stops):
    """a soft oval of colour: at and r in shares of the picture, stops (how far out, how strong)"""
    d = np.hypot((X / W - at[0]) / r[0], (Y / H - at[1]) / r[1])
    a = np.interp(d, *zip(*stops)) * 255
    im.paste(Image.new('RGB', im.size, rgb), mask=Image.fromarray(a.astype(np.uint8)))


def nearer(im, z):
    """grown by z about the middle of the land, as the loading card does (place-card.js .pc-layer)"""
    cx, cy = W * .5, H * .56
    return im.transform(im.size, Image.AFFINE, (1 / z, 0, cx - cx / z, 0, 1 / z, cy - cy / z), Image.BICUBIC)


for land, sky in (('jungle', 0), ('mire', 0), ('shore', .40), ('coast', .34)):
    far, mid, near = (Image.open(ROOT / f'assets/ui/places/{land}-{k}.webp') for k in ('far', 'mid', 'near'))
    im, low, deep = nearer(far.convert('RGB'), 1.02), colour(land, 'low'), colour(land, 'near')
    if sky:
        stars = Image.new('L', (W * 2, H * 2)); draw = ImageDraw.Draw(stars)
        for k in range(27):
            x, y, r = (k * 61.8 + 4) % 100 / 100 * W * 2, (k * k * 13.7 + 7) % 100 / 100 * H * 2 * sky, 3.4
            draw.ellipse((x - r, y - r, x + r, y + r), fill=150)
        im.paste((255, 255, 255), mask=stars.resize(im.size, Image.LANCZOS))
    if land == 'jungle':   # (the Elderbell would show between the choices like a second jelly: the dark of the wood closes over it)
        shade(im, (6, 17, 15), (.50, .435), (.16, .165), ((0, 1), (.62, 1), (1, 0)))
    shade(im, low, (.25, .63), (.8, .17), ((0, .48), (1, 0)))
    m = nearer(mid.convert('RGBA'), 1.03); im.paste(m, mask=m)
    shade(im, low, (.85, .87), (.64, .14), ((0, .3), (1, 0)))
    n = nearer(near.convert('RGBA'), 1.10); im.paste(n, mask=n)
    shade(im, deep, (.64, .52), (.75, .80), ((0, .74), (.6, .42), (1, 0)))
    shade(im, (0, 0, 0), (.5, .5), (.95, .90), ((0, 0), (.45, 0), (1, .73)))
    out = ROOT / f'assets/ui/pick/{land}-land.webp'
    im.save(out, quality=88, method=6)
    print(out.name, out.stat().st_size)
