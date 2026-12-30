# The Treasure pick's pod in parts that move (src/wild-pick.js): cut out of the painting assets/ui/pick/pod.webp.
#
#   python3 tools/pick-pod.py        (needs Pillow and numpy; writes assets/ui/pick/pod-*.webp and prints where each part sits)
#
# Parts, back to front: the branch (with the dark inside of the pod), two far petals, the orb (made whole, so a petal can swing
# off it), two near petals. Each is cropped to itself; its box in the painting is in PARTS in wild-pick.js.
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

D = os.path.join(os.path.dirname(__file__), '..', 'assets', 'ui', 'pick'); im = Image.open(os.path.join(D, 'pod.webp')).convert('RGBA'); W, H = im.size; px = np.asarray(im).astype(np.float32)
CX, CY, R = 195, 186, 42.5
LEFT = [(30, 176), (58, 154), (84, 158), (103, 177), (121, 191.5), (155, 195.5), (180, 208.5), (202, 222), (224, 238), (234, 252), (232, 264), (120, 264), (26, 196)]
RIGHT = [(200, 84), (217, 114), (208, 147), (222, 153.5), (230.5, 163), (237, 175), (233.5, 197), (227, 222), (223.5, 238), (226, 262), (238, 256), (272, 247), (277, 214), (285, 170), (284, 128), (240, 78)]
BACK = [(100, 170), (102, 118), (122, 84), (138, 84), (142, 104), (168, 122), (186, 146), (186, 205), (121, 193)]
SMALL = [(274, 252), (277, 214), (285, 170), (300, 146), (335, 130), (330, 178), (296, 226)]
BRANCH = [(96, 268), (170, 263), (226, 263), (240, 253), (268, 251), (350, 190), (420, 90), (504, 40), (504, 370), (96, 370)]

def mask(poly, grow=0):
    m = Image.new('L', (W * 4, H * 4)); ImageDraw.Draw(m).polygon([(x * 4, y * 4) for x, y in poly], fill=255)
    if grow: m = m.filter(ImageFilter.MinFilter(int(-grow * 8) | 1))
    return np.asarray(m.resize((W, H), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.5))).astype(np.float32) / 255

yy, xx = np.mgrid[0:H, 0:W]; disc = np.clip(R + 0.5 - np.hypot(xx - CX, yy - CY), 0, 1)
left, right = mask(LEFT), mask(RIGHT); near = np.maximum(left, right)
def part(m, a=None): o = (px if a is None else a).copy(); o[..., 3] *= m; return o
# the orb: what a petal hides of it is taken from its other side
orb = px.copy(); bare = (near < 0.02) & (disc > 0)
for y, x in zip(*np.where((disc > 0) & ~bare)):
    for X, Y in ((2 * CX - x, y), (x, 2 * CY - y), (2 * CX - x, 2 * CY - y), (int(CX + (y - CY) * 0.9), int(CY - abs(x - CX) * 0.6))):
        if 0 <= X < W and 0 <= Y < H and bare[Y, X]: orb[y, x] = px[Y, X]; break
    else: orb[y, x] = (255, 190, 90, 255)
orb[..., 3] = 255 * disc
# the dark inside of the pod, behind everything, so no gap opens at its foot
inside = mask([(150, 208), (225, 215), (256, 208), (254, 236), (234, 250), (226, 262), (160, 250), (140, 228)]); inside = np.asarray(Image.fromarray((inside * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3))).astype(np.float32) / 255
branch = part(mask(BRANCH)); a = branch[..., 3:] / 255; k = inside[..., None] * (1 - a); al = a + k
branch[..., :3] = (branch[..., :3] * a + np.array([22., 11, 5]) * k) / np.maximum(al, 1e-4); branch[..., 3] = 255 * al[..., 0]
branch[..., 3] *= np.clip((500 - xx) / 90, 0, 1)   # (the bough runs out of sight before the choices)
off = 1 - np.maximum(near, disc)
for name, p in {'branch': branch, 'back': part(mask(BACK) * off), 'small': part(mask(SMALL) * (1 - right)), 'orb': orb, 'left': part(left * (1 - np.where(yy < 236, right, 0))), 'right': part(right)}.items():
    o = Image.fromarray(np.clip(p, 0, 255).astype(np.uint8), 'RGBA'); box = o.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox()
    o.crop(box).save(os.path.join(D, f'pod-{name}.webp'), quality=90, method=6); print(name, box, os.path.getsize(os.path.join(D, f'pod-{name}.webp')))
