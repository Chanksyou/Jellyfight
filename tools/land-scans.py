"""Makes the new world's scanned close-up surfaces (assets/textures/*-scans.webp, read by src/jungle-textures.js).

CC0 photo scans, a picture a land: `land` for the jungle and the bog (soil, rock, bark), `shore` for the salt shore
(salt), `coast` for the coast (sand, black rock, sandstone), `jungle` for how the jungle's moss lies and for its leaves. Each scan is turned into what the ground's shader reads: how light it is and how high it stands. The
colour is left out, because the world's own (--jungle-soil-a and the rest) is laid on in the shader. Grey pictures,
a row a surface, light on the left and height on the right, each 320 px and repeating. A sprig of moss
stays drawn: scans of real moss are taken from too far off for that, and are used for how a carpet of it lies.

    pip install pillow numpy
    python3 tools/land-scans.py [land|shore|coast|jungle]

The sources come from ambientCG (`zip`), or from a CC0 mirror of it on GitHub (`src`). Credit each one in README's Credits.
"""
import io
import sys
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
from PIL import Image

MIRROR = 'https://raw.githubusercontent.com/zuujis-cc0/ambientcg-materials-'
N = 320
# crop: (x, y, side) of the 2K scan to keep; None is all of it. fine: how much of the photo's light goes into the height (a scan's
# height is too soft for its smallest crumbs). turn: bark's fibres run along x in the game. rib: where the leaf's midrib runs (y, x in the 1K scan). tone, slope: how strong (surface)
SCANS = {'land': [
    dict(name='soil', src='gravel/main/Gravel015', crop=(900, 900, 700), fine=0.5, tone=42, slope=14),
    dict(name='rock', src='rock/main/Rock023', crop=None, fine=0.35, tone=27, slope=32),
    dict(name='bark', src='bark/main/Bark001', crop=(20, 500, 860), fine=0.3, turn=True, tone=44, slope=42),
], 'shore': [
    dict(name='salt', src='rock-2/main/Rock045', crop=(200, 900, 800), fine=0.5, tone=26, slope=17),
], 'coast': [
    dict(name='sand', src='ground-2/main/Ground026', crop=(300, 300, 900), fine=0.75, tone=20, slope=11),
    dict(name='black rock', src='rock/main/Rock016', crop=(760, 760, 760), fine=0.55, tone=36, slope=30),
    dict(name='sandstone', src='rock/main/Rock004', crop=(500, 500, 700), fine=0.6, tone=34, slope=30),
], 'jungle': [
    dict(name='moss', make='carpet', zip='Moss001', tone=44, slope=16),
    dict(name='leaf', make='leaf', zip='Leaf001', rib=[(106, 268), (250, 246), (394, 246), (538, 262), (650, 268), (770, 258), (810, 254)], tone=34, slope=20),
]}


def fetch(src, kind):
    name = src.rsplit('/', 1)[1]
    url = f'{MIRROR}{src}/2K-JPG/{name}_2K-JPG_{kind}.jpg'
    with urllib.request.urlopen(url, timeout=60) as r:
        return np.asarray(Image.open(io.BytesIO(r.read())).convert('RGB' if kind == 'Color' else 'L'), float) / 255


def unpack(name):
    """A scan's pictures, by kind, out of its 1K zip."""
    ask = urllib.request.Request(f'https://ambientcg.com/get?file={name}_1K-JPG.zip', headers={'User-Agent': 'land-scans'})
    with urllib.request.urlopen(ask, timeout=60) as r:
        z = zipfile.ZipFile(io.BytesIO(r.read()))
    return lambda kind: np.asarray(Image.open(io.BytesIO(z.read(f'{name}_1K-JPG_{kind}.jpg'))).convert('RGB' if kind == 'Color' else 'L'), float) / 255


def blur(a, s):
    """A soft average that wraps round the edges, s px wide."""
    f = np.exp(-2 * (np.pi * s) ** 2 * (np.fft.fftfreq(a.shape[0])[:, None] ** 2 + np.fft.rfftfreq(a.shape[1])[None] ** 2))
    return np.fft.irfft2(np.fft.rfft2(a) * f, a.shape)


def joined(a, side, lap):
    """A square cut out of a scan, its last `lap` px faded into what lies before its first, so it repeats."""
    ease = np.linspace(0, 1, lap)
    ease = ease * ease * (3 - 2 * ease)
    for _ in range(2):
        keep, over = a[:side].copy(), a[side:side + lap]
        keep[:lap] = over * (1 - ease)[:, None] + keep[:lap] * ease[:, None]
        a = keep.T
    return a


def spread(a, low, high):
    lo, hi = np.percentile(a, (low, high))
    return np.clip((a - lo) / (hi - lo), 0, 1)


def lightness(rgb):
    return np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4) @ (0.2126, 0.7152, 0.0722)


def small(a):
    return np.asarray(Image.fromarray(a.astype('f')).resize((N, N), Image.LANCZOS), float)


def carpet(t):
    """Moss from above, some of it worn through: how light it is, and how high it stands, lowest where the earth and the litter show."""
    read = unpack(t['zip'])
    rgb, high = read('Color'), read('Displacement')
    green = small(rgb[..., 1] - 0.5 * (rgb[..., 0] + rgb[..., 2]))
    light, high = small(np.log(np.maximum(lightness(rgb), 0.004))), small(high)
    grown = spread(blur(green - blur(green, N / 5), 1.5), 4, 96)
    return finish(t, spread(light - blur(light, N / 9), 0.5, 99.5), spread(0.75 * grown + 0.35 * spread(high - blur(high, N / 9), 1, 99), 0.5, 99.5))


def leaf(t):
    """Half a leaf pulled out square: from its midrib to its edge along x, from its stalk to its tip down y; how light it is, and where its veins run."""
    read = unpack(t['zip'])
    light, solid = np.log(np.maximum(lightness(read('Color')), 0.004)), read('Opacity') > 0.5
    # (the midrib itself: the middle of what is brightest near `rib`)
    ribs = np.arange(130, 770)
    bright = np.array([np.argmax(np.convolve(light[y, int(x) - 18:int(x) + 19], np.ones(13), 'valid')) for y, x in zip(ribs, np.interp(ribs, *zip(*t['rib'])))], float)
    bright += np.interp(ribs, *zip(*t['rib'])).astype(int) - 12
    bright = np.convolve(np.pad(bright, 12, mode='edge'), np.ones(25) / 25, 'valid')
    out = np.zeros((N, N))
    for j, y in enumerate(np.linspace(752, 140, N)):      # (the one seen from below: its veins stand out)
        x = np.interp(y, ribs, bright)
        edge = np.flatnonzero(solid[int(y), 20:int(x)])[0] + 27
        out[j] = np.interp(x + (edge - x) * (np.arange(N) + 0.5) / N, np.arange(1024), light[int(y)])
    soft = lambda a, s: blur(np.pad(a, 48, mode='edge'), s)[48:-48, 48:-48]
    veins = spread(soft(out, 1.2) - soft(out, 9), 50, 99)
    return finish(t, spread(out - 0.6 * soft(out, N / 6), 0.5, 99.5), veins)


def surface(t):
    if 'make' in t:
        return globals()[t['make']](t)
    light, high = lightness(fetch(t['src'], 'Color')), fetch(t['src'], 'Displacement')
    if t['crop']:
        (x, y, side), lap = t['crop'], t['crop'][2] // 6
        light, high = (joined(a[y:y + side + lap, x:x + side + lap], side, lap) for a in (light, high))
    light, high = small(light), small(high)
    if t.get('turn'):
        light, high = light.T, high.T
    light = np.log(np.maximum(light, 0.004))
    light = spread(light - blur(light, N / 9), 0.5, 99.5)          # (no big patches: they would show as a repeat)
    high = spread(high - blur(high, N / 9), 0.5, 99.5)
    high = spread(high * (1 - t['fine']) + blur(light, 1.2) * t['fine'], 0.5, 99.5)
    return finish(t, light, high)


def finish(t, light, high):
    # as strong as the drawn picture it takes the place of: how far its light swings (of 255), and how steep it is (DEEP in src/jungle-textures.js)
    light = np.clip(0.5 + (light - light.mean()) / light.std() * t['tone'] / 255, 0.02, 0.98)
    steep = np.hypot(np.roll(high, 1, 0) - np.roll(high, -1, 0), np.roll(high, 1, 1) - np.roll(high, -1, 1)).std() / 2 ** 0.5
    print(t['name'], 'DEEP', round(t['slope'] / 127.5 / steep, 2))
    return light / (2 - light), high   # (pack() holds highlights back: undone here)


for land in sys.argv[1:] or SCANS:
    sheet = np.concatenate([np.concatenate(surface(t), 1) for t in SCANS[land]])
    out = Path(__file__).resolve().parent.parent / 'assets' / 'textures' / f'{land}-scans.webp'
    Image.fromarray((sheet * 255 + 0.5).astype('uint8')).convert('RGB').save(out, quality=72, method=6)
    print(out.name, out.stat().st_size, 'bytes')
