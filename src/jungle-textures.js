// The jungle's surfaces close up, made at load: four small pictures that repeat (one array texture: moss, soil, rock, bark), for the ground,
// the stones and the Heartroots of the jungle and the bog (jungle-shader.js LAND); and the salt shore's and the coast's, from photo scans (GRIT). Each holds the slope of its surface (r, g), how light it is (b) and how high (a).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { rng, smooth } from './jungle-land.js';

const n = 320, wrap = (v) => ((v % n) + n) % n;

// soft random hills 0..1, kx by ky of them across the picture, joining up at its edges
function hills(random, kx, ky) {
  const g = new Float32Array(kx * ky), out = new Float32Array(n * n), row = new Float32Array(n * ky), ease = (t) => t * t * (3 - 2 * t);
  for (let i = 0; i < g.length; i++) g[i] = random();
  for (let i = 0; i < n; i++) { const x = i * kx / n, a = x | 0, b = (a + 1) % kx, t = ease(x - a); for (let j = 0; j < ky; j++) row[j * n + i] = g[j * kx + a] + (g[j * kx + b] - g[j * kx + a]) * t; }
  for (let j = 0; j < n; j++) { const y = j * ky / n, a = (y | 0) * n, b = (((y | 0) + 1) % ky) * n, t = ease(y % 1); for (let i = 0; i < n; i++) out[j * n + i] = row[a + i] + (row[b + i] - row[a + i]) * t; }
  return out;
}
// every pixel within r of (x, y): f(where it is in the picture, dx, dy)
function dab(x, y, r, f) {
  for (let j = Math.ceil(y - r); j <= y + r; j++) {
    const b = j - y, row = wrap(j) * n, w = Math.sqrt(Math.max(0, r * r - b * b));
    for (let i = Math.ceil(x - w); i <= x + w; i++) f(row + (i < 0 ? i + n : i >= n ? i - n : i), i - x, b);
  }
}

// moss from above: little stars of pointed leaves, and feathery shoots lying over them, on soft cushions
function moss(random, H, T, { soft, fine }) {
  for (let k = 0; k < H.length; k++) { H[k] = 0.25 * soft[k]; T[k] = 0.08 + 0.1 * fine[k]; }
  const lay = (k, h, t) => { if (h > H[k]) { H[k] = h; T[k] = t; } };
  for (let q = 0; q < 430; q++) {
    const x = (q * 0.7549 + 0.12 * random()) % 1 * n, y = (q * 0.5698 + 0.12 * random()) % 1 * n, R = 8 + 8 * random(), many = 6 + (random() * 4 | 0), turn = random() * 6.3, low = 0.3 * soft[wrap(y | 0) * n + wrap(x | 0)] + 0.32 * q / 430, own = 0.7 + 0.45 * random();
    dab(x, y, R, (k, a, b) => {
      const d = Math.sqrt(a * a + b * b) / R, w = (Math.atan2(b, a) + turn) * many / 6.2832 + 9, in2 = d < 0.45, off = Math.abs(((w + (in2 ? 0.5 : 0)) % 1) - 0.5) * 2, u = in2 ? d / 0.45 : d, wide = 0.95 * (1 - u * u) + 0.02;
      if (off < wide) lay(k, low + 0.3 * (1 - d * d * 0.7) - 0.12 * off / wide, own * (0.3 + 0.42 * u + (in2 ? 0.2 : 0)) * (1 - 0.3 * (off / wide)) * (off < 0.1 ? 0.85 : 1));
    });
  }
  for (let q = 0; q < 42; q++) {
    let x = random() * n, y = random() * n, a = random() * 6.3; const long = 9 + random() * 11 | 0, bend = (random() - 0.5) * 0.2, own = 0.6 + 0.35 * random(), low = 0.42 + 0.3 * random();
    for (let i = 0; i < long; i++) {
      const u = i / long, L = 9 * Math.min(1, 2.2 * (1 - u)) * (0.6 + 0.4 * Math.min(1, u * 4)), lean = 0.85 + 0.2 * random();
      for (const s of [-1, 1]) { const c = Math.cos(a + s * lean), d = Math.sin(a + s * lean); dab(x + c * L / 2, y + d * L / 2, L / 2, (k, p, r) => { const v = (p * c + r * d) / L * 2, w = Math.abs(-p * d + r * c) / (1.15 * (1 - v * v) + 0.01); if (w < 1) lay(k, low + 0.1 * (1 - w * 0.6) - 0.07 * v, own * (0.55 + 0.25 * v) * (1 - 0.25 * w)); }); }
      dab(x, y, 1.1, (k) => lay(k, low + 0.14, own * 0.45));
      x = (x + Math.cos(a) * 3.7 + n) % n; y += Math.sin(a) * 3.7; a += bend;
    }
  }
  for (let k = 0; k < H.length; k++) T[k] *= 0.42 + 0.75 * smooth(0.15, 0.75, H[k]);
}

// soil: crumbs of every size, grit, a few small stones half sunk in it, bits of root and old needles
function soil(random, H, T, { soft, mid, fine }) {
  for (let k = 0; k < H.length; k++) { H[k] = 0.22 * soft[k] + 0.16 * mid[k] + 0.1 * fine[k]; T[k] = 0.24 + 0.2 * mid[k] + 0.16 * fine[k]; }
  for (let q = 0; q < 1000; q++) {
    const r = 1.6 + 7 * random() ** 4, x = random() * n, y = random() * n, a = random() * 3.1, c = Math.cos(a), s = Math.sin(a), low = 0.3 * soft[(y | 0) * n + (x | 0)] + 0.1 * random(), own = 0.34 + 0.3 * random(), knob = 0.7 + random() * 0.5;
    dab(x, y, r * 1.35, (k, p, o) => { const u = (p * c + o * s) / 1.25, v = (o * c - p * s) * 1.1, d = Math.sqrt(u * u + v * v) / r + 0.55 * (fine[k] - 0.5) + 0.5 * (mid[k] - 0.5); if (d < 1) { const h = low + 0.05 * r * knob * Math.sqrt(1 - d * Math.abs(d)) * 0.8; if (h > H[k]) { H[k] = h; T[k] = own * (0.75 + 0.5 * fine[k]) * (1.05 - 0.35 * d * d); } } });
  }
  for (let q = 0; q < 18; q++) {   // stones: smoother and paler, with flat worn tops
    const r = 5 + 11 * random() ** 2, x = random() * n, y = random() * n, a = random() * 6.3, own = 0.45 + 0.35 * random(), f = [random() * 6.3, random() * 6.3];
    dab(x, y, r * 1.3, (k, p, o) => { const w = Math.atan2(o, p) + a, d = Math.hypot(p, o) / r / (1 + 0.14 * Math.sin(2 * w + f[0]) + 0.08 * Math.sin(5 * w + f[1])); if (d < 1) { const h = 0.32 + 0.4 * Math.min(0.55, 1 - d ** 3) + 0.03 * mid[k]; if (h > H[k]) { H[k] = h; T[k] = own * (0.8 + 0.25 * mid[k] + 0.2 * fine[k]); } } else if (d < 1.25) T[k] *= 0.55 + 0.45 * (d - 1) * 4; });
  }
  for (let q = 0; q < 16; q++) {   // needles and hair roots
    let x = random() * n, y = random() * n, a = random() * 6.3; const long = 12 + random() * 34, bend = (random() - 0.5) * 0.03, own = 0.34 + 0.24 * random();
    for (let i = 0; i < long; i++) { dab(x, y, 1.2, (k, p, o) => { const h = 0.46 - 0.05 * (p * p + o * o); if (h > H[k]) { H[k] = h; T[k] = own; } }); x = (x + Math.cos(a) + n) % n; y += Math.sin(a); a += bend; }
  }
  for (let k = 0; k < H.length; k++) T[k] *= 0.45 + 0.75 * smooth(0.12, 0.5, H[k]);
}

// rock: blocks along its layers with cracks between, their faces chipped into flat facets, gritty, with patches of lichen
function rock(random, H, T, { soft, mid, fine }) {
  const bend = hills(random, 4, 6), spot = hills(random, 9, 9);
  // the nearest of some points strewn over the picture, and how far it is to the next one (its crack)
  const strew = (many, tilt) => {
    const c = new Float32Array((many + 2) * (many + 2) * 6);   // (where, which way its face tilts, how high, how light; the edge ones repeated on the far side)
    const own = Array.from({ length: many * many }, () => [random(), random(), (random() - 0.5) * tilt, (random() - 0.5) * tilt, random(), random()]);
    for (let j = 0; j < many + 2; j++) for (let i = 0; i < many + 2; i++) { const q = own[((j + many - 1) % many) * many + (i + many - 1) % many], o = (j * (many + 2) + i) * 6; c.set(q, o); c[o] += i - 1; c[o + 1] += j - 1; }
    return c;
  };
  const crackAt = new Float32Array(1), near = (c, many, x, y) => {
    x -= Math.floor(x / many) * many; y -= Math.floor(y / many) * many;
    const X = x | 0, Y = y | 0; let d1 = 9, d2 = 9, who = 0;
    for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) { const o = ((Y + b) * (many + 2) + X + a) * 6, u = c[o] - x, v = (c[o + 1] - y) * 1.5, d = u * u + v * v; if (d < d1) { d2 = d1; d1 = d; who = o; } else if (d < d2) d2 = d; }
    crackAt[0] = Math.sqrt(d2) - Math.sqrt(d1);
    return c[who + 4] + (c[who] - x) * c[who + 2] + (c[who + 1] - y) * c[who + 3];
  };
  const B = 5, C = 16, block = strew(B, 0.9), chip = strew(C, 1.6);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, u = i / n + 0.09 * (soft[k] - 0.5) + 0.02 * (mid[k] - 0.5) + 0.006 * fine[k], v = j / n + 0.13 * (bend[k] - 0.5) + 0.016 * (mid[k] - 0.5) + 0.006 * fine[k];
    const face = near(block, B, u * B, v * B), edge = crackAt[0], flake = near(chip, C, (u + 0.05 * bend[k]) * C, v * C), broken = smooth(0.35, 0.65, soft[k] * 0.5 + spot[k] * 0.5);
    const crack = smooth(0.09, 0, edge) * smooth(0.38, 0.62, soft[k] * 0.4 + spot[k] * 0.6), layer = v * B * 3.3 % 1, step = smooth(0, 0.2, layer < 0 ? layer + 1 : layer) * (1 - broken * 0.6);
    H[k] = 0.3 + 0.22 * face + (0.08 + 0.16 * broken) * flake + 0.09 * step + 0.1 * mid[k] + 0.08 * fine[k] - 0.4 * crack - 0.12 * smooth(0.25, 0, edge);
    T[k] = (0.3 + 0.1 * face + 0.16 * flake * (0.4 + broken) + 0.16 * mid[k] + 0.2 * fine[k]) * (0.75 + 0.25 * step) * (1 - 0.75 * crack) * (1 - 0.25 * smooth(0.12, 0, crackAt[0]) * broken);
    const lichen = smooth(0.62, 0.7, spot[k] * 0.75 + mid[k] * 0.3) * smooth(0.3, 0.6, fine[k]);
    T[k] += (0.68 - T[k]) * lichen * 0.5; H[k] += 0.04 * lichen;
  }
}

// bark: long stringy strips lying over each other, dark splits between them (x along the root, y round it)
function bark(random, H, T, { fine }) {
  const soft = hills(random, 4, 7), bend = hills(random, 3, 5), fibre = hills(random, 12, 128);
  for (let k = 0; k < H.length; k++) { H[k] = 0.12 * soft[k] + 0.1 * fibre[k]; T[k] = 0.16 + 0.2 * fibre[k]; }
  for (let q = 0; q < 300; q++) {
    const L = 26 + 70 * random() ** 1.5, w = 3 + 6 * random() ** 1.6, x = random() * n, y = random() * n, low = 0.12 + 0.3 * soft[(y | 0) * n + (x | 0)] + 0.25 * q / 300, own = 0.42 + 0.3 * random(), bow = (random() - 0.5) * 10, slant = (random() - 0.5) * 0.12, rag = random() * 9;
    for (let i = Math.ceil(x - L); i <= x + L; i++) {
      const u = (i - x) / L, W = w * (1 - Math.abs(u) ** 3) * (0.85 + 0.15 * Math.sin(u * 7 + rag)), c = wrap(i), mid = y + bow * u * u + slant * (i - x) + 26 * (bend[wrap(y | 0) * n + c] - 0.5);
      for (let j = Math.ceil(mid - W); j <= mid + W; j++) {
        const v = (j - mid) / W, k = wrap(j) * n + c, f = fibre[wrap(j * 2 + q * 31) * n + c], h = low + 0.034 * w * Math.sqrt(1 - v * v) + 0.12 * f + 0.05 * fine[k];
        if (h > H[k]) { H[k] = h; T[k] = own * (0.5 + 0.62 * f + 0.25 * fine[k]) * (1 - 0.45 * v * v); }
      }
    }
  }
  for (let k = 0; k < H.length; k++) T[k] *= 0.4 + 0.75 * smooth(0.1, 0.6, H[k]);
}

// one picture into the texture: its slopes, its light evened out so that every picture is as light as the next (from afar they are gone), its height
function pack(d, from, H, T, deep) {
  let sum = 0;
  for (let k = 0; k < H.length; k++) { T[k] /= 0.5 + 0.5 * T[k]; sum += T[k]; }   // (highlights held back)
  const light = 127.5 * H.length / sum, k1 = 127.5 * deep, byte = (v) => (v < 0 ? 0 : v > 255 ? 255 : v | 0);
  for (let j = 0, o = from; j < n; j++) {
    const row = j * n, up = (j ? j - 1 : n - 1) * n, down = (j < n - 1 ? j + 1 : 0) * n;
    for (let i = 0; i < n; i++, o += 4) {
      d[o] = byte(128 + k1 * (H[row + (i ? i - 1 : n - 1)] - H[row + (i < n - 1 ? i + 1 : 0)]));
      d[o + 1] = byte(128 + k1 * (H[up + i] - H[down + i]));
      d[o + 2] = byte(T[row + i] * light); d[o + 3] = byte(255 * H[row + i]);
    }
  }
}

// Photo scans of real ground (assets/textures/*-scans.webp, made by tools/land-scans.py: a row each, how light on the left, how high on the right),
// read before a land is grown: [how steep each is (land-scans.py prints it)]
const SCANS = { land: [1.4, 4.91, 2.79], shore: [3.25], coast: [1.26, 7.53, 4.95], jungle: [1.69, 1.23] };      // (land: the soil, the rock and the bark of the jungle and the bog; jungle: how its moss lies, and a leaf)
const read = {};
export async function loadScans(...lands) {
  await Promise.all(lands.map(async (land) => {
    try {
      const deep = SCANS[land], { image } = await Promise.race([new THREE.TextureLoader().loadAsync(new URL(`../assets/textures/${land}-scans.webp`, import.meta.url).href), new Promise((_, no) => setTimeout(no, loadScans.wait, new Error('it took too long')))]), c = document.createElement('canvas');
      c.width = 2 * n; c.height = deep.length * n;
      const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      read[land] = deep.map((much, q) => [(_, H, T) => { for (let k = 0; k < H.length; k++) { const o = ((q * n + (k / n | 0)) * 2 * n + k % n) * 4; T[k] = d[o] / 255; H[k] = d[o + 4 * n] / 255; } }, much]);
    } catch (e) { console.warn(`The ${land}'s scanned ground could not be read; it goes without.`, e); }
  }));
}

// The same scans as the skin of a plant and an animal close up (skinPicture in jungle-shader.js, in the order of SKINS from `stipe` on; and `leaf`, the leaf's): each gives how high, how light and how veined
// it is at x, y (0..1). A scan is read as a crop of itself; the shape of what it lies on (a shell's plates, a cap's cracks) is drawn. Null without the scans
export function scannedSkins() {
  if (!read.land) return null;
  const [soil, rock, bark] = read.land.map(([make]) => { const H = new Float32Array(n * n), T = new Float32Array(n * n); make(0, H, T); for (let k = 0; k < T.length; k++) T[k] = 2 * T[k] / (1 + T[k]); return { H, T }; });
  // (px between: read soft, or a crop shows its pixels)
  const at = (P, x, y) => { x = x * n + 960; y = y * n + 960; const i = x | 0, j = y | 0, u = x - i, v = y - j, a = j % n * n, b = (j + 1) % n * n, c = i % n, d = (i + 1) % n; return (P[a + c] * (1 - u) + P[a + d] * u) * (1 - v) + (P[b + c] * (1 - u) + P[b + d] * u) * v; };
  const fold = (y) => 1 - Math.abs(1 - 2 * y);   // (there and back, so it joins up with itself)
  let leaf = null;
  if (read.jungle) {   // half a leaf, from its midrib out and from its stalk to its tip: its veins stand up, pale, and the skin between them is blistered
    const H = new Float32Array(n * n), T = new Float32Array(n * n); read.jungle[1][0](0, H, T); for (let k = 0; k < T.length; k++) T[k] = 2 * T[k] / (1 + T[k]);
    const px = (P, x, y) => { x = Math.max(0, Math.min(n - 1.001, x * n - 0.5)); y = Math.max(0, Math.min(n - 1.001, y * n - 0.5)); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * n + i; return (P[o] * (1 - u) + P[o + 1] * u) * (1 - v) + (P[o + n] * (1 - u) + P[o + n + 1] * u) * v; };
    leaf = (x, y) => { const h = px(H, x, y), t = px(T, x, y); return [0.6 * h + 0.8 * t, 0.44 + 2.0 * (t - 0.5) + 0.2 * h, 0.75 * h]; };
  }
  return { leaf, skins: [
    // a mushroom's stalk: the bark's fibres, run up it
    (x, y) => { const u = 0.1 + y * 0.9, v = 0.05 + x * 0.42, h = at(bark.H, u, v); return [0.55 * h, 0.2 + 0.36 * h + 0.5 * (at(bark.T, u, v) - 0.5), 0]; },
    // a tortoise's hide: the gravel's round stones, as scales, with the bark's folds across them
    (x, y) => { const u = 0.04 + x * 0.4, v = 0.42 + y * 0.4, h = at(soil.H, u, v), f = at(bark.H, 0.3 + x * 0.35, y * 0.8); return [0.5 * h + 0.3 * f, 0.08 + 0.5 * h + 0.2 * f + 0.35 * (at(soil.T, u, v) - 0.5), 0]; },
    // its shell from above, half of it (the other is its mirror; x 0 the keel, y 0 the tail): five plates down the middle, four beside them, a rim of
    // small ones, each grown ring by ring, in weathered stone
    (x, y) => {
      const bent = 0.05 * (at(rock.H, x * 0.5, y * 0.5) - 0.5), X = x + bent, Y = (y * 2 - 1) / 0.97 + bent, r = Math.hypot(X, Y), split = (t) => Math.abs(t - Math.round(t));
      let d;
      if (r > 0.8) d = Math.min(r - 0.8, split(Math.atan2(X, Y) / Math.PI * 11) * Math.PI / 11 * r);
      else {
        const t = (Y / 0.8 + 1) * 2.5, wide = 0.25 + 0.16 * split(t), beside = X - wide;
        d = Math.min(0.8 - r, Math.abs(beside), beside < 0 ? split(t) * 0.32 : split((Y / 0.8 + 1) * 2) * 0.4);
      }
      const k = r > 0.8 ? 2 : 1, seam = smooth(0.028, 0.006, d), rise = smooth(0, 0.13, d * k), ring = 0.5 + 0.5 * Math.cos(d * k * 150 + 6 * bent), old = smooth(0.13, 0.17, d * k);
      const grit = at(rock.T, x * 0.8, y * 0.8) - 0.5, h = at(rock.H, x * 0.8, y * 0.8);
      return [0.5 * rise + 0.3 * smooth(0, 0.02, d) + 0.07 * ring * (1 - old) + 0.22 * h, Math.max(0.06, (0.5 + 0.12 * ring * (1 - old) + 0.24 * smooth(0.02, 0.07, d * k) * (1 - old) - 0.1 * old + 1.1 * grit) * (1 - 0.8 * seam)), 0];
    },
    // a mushroom's cap: dry skin split into plates as it swelled, the pale flesh showing in the cracks, fine pores between
    (x, y) => {
      const u = 0.03 + x * 0.66, v = 0.42 + fold(y) * 0.34, h = at(bark.H, u, v), g = at(soil.H, x * 0.6, fold(y) * 0.6), t = at(bark.T, u, v), crack = smooth(0.6, 0.26, h) * smooth(0.2, 0.5, 0.3 + 0.5 * at(rock.H, x * 0.3, fold(y) * 0.3));
      return [1.3 * (1 - crack) + 0.6 * h + 0.35 * g, Math.max(0.05, 0.2 + 1.3 * (t - 0.45) + 0.3 * (g - 0.35)) * (1 - crack) + 0.76 * crack, 0.4 * crack];
    },
  ] };
}

loadScans.wait = 5000;                                // ms: a stalled network must not hold the loading screen
loadScans.has = (land) => !!read[land];      // (for stories)

// moss, soil, rock, bark, and in the jungle how its moss lies (LIES in jungle-shader.js): the moss's sprigs are drawn, the rest scanned. The ones drawn above stand in if the scans aren't there (?scans=0, or the file can't be had)
export const landDetail = (scans = read.land) => layers([[moss, 3.2], ...(scans || [[soil, 3], [rock, 3], [bark, 3.2]]), ...(scans && read.jungle ? [read.jungle[0]] : [])]);
// the scans of the salt shore (salt) or the coast (sand, black rock, sandstone), for GRIT; without them, nothing: as light as it was, and flat
const plain = [(_, H, T) => { H.fill(0.5); T.fill(1 / 3); }, 1];
const grits = new Map();
export const grit = (land) => grits.get(land) || grits.set(land, layers(read[land] || SCANS[land].map(() => plain))).get(land);      // (made once: the ground's, and a Blight's, blight-looks.js)
export const gritUniforms = (land, scans) => ({ uGrit: { value: scans ? layers(scans) : grit(land) }, uGritLook: { value: new THREE.Vector4(...LOOK.nums(`${land}-grit`, [6, 0.9, 1, 1.3])) } });

// Real ground close up, laid on a colour and a slope the shader has already worked out. gritFrom first, once, outside any branch: where the point lies in what it is
// cut from (m), and how far off it is. Then gritOn: `w` shares it out over three walls to be looked at from, `much` how much of it there is. Needs SHARED
export const GRIT = /* glsl */`
uniform highp sampler2DArray uGrit; uniform vec4 uGritLook;      // its pictures: how many to a metre, how strong their light and dark and their slopes are, and how far off they are gone (m)
vec3 gritX, gritY; float gritNear = 0.0;
void gritFrom(vec3 p, float far) { gritX = dFdx(p) * uGritLook.x; gritY = dFdy(p) * uGritLook.x; gritNear = 1.0 - smoothstep(uGritLook.w * 0.6, uGritLook.w, far); }
void gritOn(float layer, vec3 p, vec3 w, float much, inout vec3 col, inout vec3 n) {
  much *= gritNear; if (much < 0.01) return;
  vec3 at = (p + (texture2D(uNoise, p.xz * 0.7 + p.y * 0.3).rga - 0.5) * 0.07) * uGritLook.x, lean = vec3(0.0); w = max(w - 0.2, 0.0); w /= w.x + w.y + w.z; float light = 0.0; vec4 k;      // (pushed about a little, so the repeats don't line up)
  if (w.y > 0.0) { k = textureGrad(uGrit, vec3(at.xz, layer), gritX.xz, gritY.xz); light += k.b * w.y; lean += w.y * vec3(k.x - 0.5, 0.0, k.y - 0.5); }
  if (w.x > 0.0) { k = textureGrad(uGrit, vec3(at.zy, layer), gritX.zy, gritY.zy); light += k.b * w.x; lean += w.x * vec3(0.0, k.y - 0.5, k.x - 0.5); }
  if (w.z > 0.0) { k = textureGrad(uGrit, vec3(at.xy + 0.37, layer), gritX.xy, gritY.xy); light += k.b * w.z; lean += w.z * vec3(k.x - 0.5, k.y - 0.5, 0.0); }
  col *= max(0.0, 1.0 + (light * 2.0 - 1.0) * uGritLook.y * much); n = normalize(n + lean * 2.0 * uGritLook.z * much);
}
`;

function layers(list) {
  const d = new Uint8Array(n * n * 4 * list.length), H = new Float32Array(n * n), T = new Float32Array(n * n), random = rng(39);
  const share = { soft: hills(random, 5, 5), mid: hills(random, 24, 24), fine: hills(random, 128, 128) };
  list.forEach(([make, deep], q) => { make(rng(40 + q), H, T, share); pack(d, q * n * n * 4, H, T, deep); });
  const t = new THREE.DataArrayTexture(d, n, n, list.length);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}
