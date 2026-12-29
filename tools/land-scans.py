"""Makes the jungle's scanned close-up surfaces (assets/textures/land-scans.webp, read by loadScans in src/jungle-textures.js).

Three CC0 photo scans, each turned into what the ground's shader reads: how light it is and how high it stands. The
colour is left out, because the world's own (--jungle-soil-a and the rest) is laid on in the shader. One grey picture,
a row a surface (soil, rock, bark), light on the left and height on the right, each 320 px and repeating. The moss
stays drawn: scans of real moss are taken from too far off, and looked like noise this close (tried Dec 2026).

    pip install pillow numpy
    python3 tools/land-scans.py

The sources come from a CC0 mirror of ambientCG on GitHub. Credit each one in README's Credits.
"""
import io
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

MIRROR = 'https://raw.githubusercontent.com/zuujis-cc0/ambientcg-materials-'
N = 320
# crop: (x, y, side) of the 2K scan to keep; None is all of it. fine: how much of the photo's light goes into the height (a scan's
# height is too soft for its smallest crumbs). turn: bark's fibres run along x in the game. tone, slope: how strong (surface)
SCANS = [
    dict(name='soil', src='gravel/main/Gravel015', crop=(900, 900, 700), fine=0.5, tone=42, slope=14),
    dict(name='rock', src='rock/main/Rock023', crop=None, fine=0.35, tone=27, slope=32),
    dict(name='bark', src='bark/main/Bark001', crop=(20, 500, 860), fine=0.3, turn=True, tone=44, slope=42),
]


def fetch(src, kind):
    name = src.rsplit('/', 1)[1]
    url = f'{MIRROR}{src}/2K-JPG/{name}_2K-JPG_{kind}.jpg'
    with urllib.request.urlopen(url, timeout=60) as r:
        return np.asarray(Image.open(io.BytesIO(r.read())).convert('RGB' if kind == 'Color' else 'L'), float) / 255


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


def surface(t):
    rgb, high = fetch(t['src'], 'Color'), fetch(t['src'], 'Displacement')
    light = (np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4) @ (0.2126, 0.7152, 0.0722))
    if t['crop']:
        (x, y, side), lap = t['crop'], t['crop'][2] // 6
        light, high = (joined(a[y:y + side + lap, x:x + side + lap], side, lap) for a in (light, high))
    light, high = (np.asarray(Image.fromarray(a.astype('f')).resize((N, N), Image.LANCZOS), float) for a in (light, high))
    if t.get('turn'):
        light, high = light.T, high.T
    light = np.log(np.maximum(light, 0.004))
    light = spread(light - blur(light, N / 9), 0.5, 99.5)          # (no big patches: they would show as a repeat)
    high = spread(high - blur(high, N / 9), 0.5, 99.5)
    high = spread(high * (1 - t['fine']) + blur(light, 1.2) * t['fine'], 0.5, 99.5)
    # as strong as the drawn picture it takes the place of: how far its light swings (of 255), and how steep it is (DEEP in src/jungle-textures.js)
    light = np.clip(0.5 + (light - light.mean()) / light.std() * t['tone'] / 255, 0.02, 0.98)
    steep = np.hypot(np.roll(high, 1, 0) - np.roll(high, -1, 0), np.roll(high, 1, 1) - np.roll(high, -1, 1)).std() / 2 ** 0.5
    print(t['name'], 'DEEP', round(t['slope'] / 127.5 / steep, 2))
    return light / (2 - light), high   # (pack() holds highlights back: undone here)


sheet = np.concatenate([np.concatenate(surface(t), 1) for t in SCANS])
out = Path(__file__).resolve().parent.parent / 'assets' / 'textures' / 'land-scans.webp'
Image.fromarray((sheet * 255 + 0.5).astype('uint8')).convert('RGB').save(out, quality=72, method=6)
print(out.name, out.stat().st_size, 'bytes')
