// Where the Sourmere's hazards grow (mire-hazards.js is what they do): each far corner teaches mostly one of them, and none of them is
// near a causeway, the start, the Underbell or the corner the jungle ends in.
import { PLAY } from './jungle-land.js';

const TAU = Math.PI * 2;
export const CLEAR = 1.6, WAY = 0.2, HERS = 1.2;   // m: nothing this near the start; nothing reaching this near a causeway's middle; nothing this near the Underbell

// kind: which region is its own · groups: how many there, of how many each, how far apart (m) · strays: how many grow elsewhere · reach: how far it can touch (m)
const KINDS = {
  gulpers: { own: 'honey', reach: 0.09, size: [1, 1.5] },
  clasps: { own: 'rust', groups: 6, each: [3, 5], apart: 0.24, spread: 0.5, strays: 5, reach: 0.07, size: [1, 1.28], y: [0.056, 0.27], steep: 0.34 },
  dewhands: { own: 'honey', groups: 6, each: [2, 4], apart: 0.32, spread: 0.6, strays: 4, reach: 0.14, size: [0.85, 1.25], y: [0.012, 0.3], steep: 0.45 },
};
const SWELLS = 34;
export const BLAST = 0.28;   // how far a Swell's burst reaches (m): no causeway is that near one, whatever sets it off

// land: mire-land.js · here(x, z): what a spot is like (mire.js) · share(x, z): how much of each corner's region is in it · regions: MIRE_REGIONS as dealt
// Gives { clasps, swells, dewhands, gulpers }: lists of { x, y, z, r: the ground it needs, size, yaw }
export function placeHazards({ land, here, share, regions, start, random }) {
  const beds = { clasps: [], swells: [], dewhands: [], gulpers: [] }, all = [], { at, sours, tops } = land;
  const own = (name, x, z) => { const w = share(x, z); let sum = 0; for (let q = 0; q < 4; q++) if (regions[q].name === name) sum += w[q]; return sum; };
  const rim = (p, x, z) => Math.hypot(x - p.x, z - p.z) - p.edge(Math.atan2(z - p.z, x - p.x));     // m outside a Sourpool's edge
  const sour = (x, z) => { let d = 9; for (const p of sours) d = Math.min(d, rim(p, x, z)); return d; };
  const inside = (x, z, e) => Math.max(Math.abs(x), Math.abs(z)) < PLAY - e;
  const ok = (x, z, reach) => {
    if (!inside(x, z, 0.16 + reach) || Math.hypot(x - start.x, z - start.z) < CLEAR + reach || Math.hypot(x, z) < HERS + reach || own('drowned', x, z) > 0.42 || tops.some((t) => Math.hypot(x - t.x, z - t.z) < 0.95 + reach)) return null;
    const S = here(x, z);
    return S.way < WAY + reach ? null : S;
  };
  const put = (kind, x, z, y, r, size) => { const p = { x, y, z, r, size, yaw: random() * TAU }; beds[kind].push(p); all.push(p); return p; };
  const pick = () => [(random() * 2 - 1) * PLAY, (random() * 2 - 1) * PLAY], big = (k) => k.size[0] + (k.size[1] - k.size[0]) * random();

  // Gulpers: landmarks. One at the foot of each high ground that has room, the rest by Sourpools
  const G = KINDS.gulpers, gulper = (x, z, y) => { const size = big(G); if (!ok(x, z, 0.2) || beds.gulpers.some((p) => Math.hypot(p.x - x, p.z - z) < 1.2)) return; put('gulpers', x, z, y, 0.11 * size, size); };
  for (const t of tops) for (let i = 0, n = beds.gulpers.length; i < 400 && beds.gulpers.length === n; i++) { const a = random() * TAU, d = 1.1 + random() * 0.9, x = t.x + Math.cos(a) * d, z = t.z + Math.sin(a) * d, y = at(x, z), l = Math.hypot(t.x - x, t.z - z); if (y > 0.03 && y < 0.14 && at(x + (t.x - x) / l * 0.3, z + (t.z - z) / l * 0.3) > y + 0.1 && here(x, z).slope < 0.45) gulper(x, z, y); }
  for (let i = 0; i < 900 && beds.gulpers.length < 6; i++) { const [x, z] = pick(), d = sour(x, z), y = at(x, z); if (d > 0.1 && d < 0.32 && y > 0.026 && y < 0.14 && here(x, z).slope < 0.45) gulper(x, z, y); }

  // Clasps and Dewhands: groups where they belong, and a few strays to have met before
  for (const kind of ['clasps', 'dewhands']) {
    const K = KINDS[kind], fits = (x, z, r) => {
      const S = ok(x, z, r), y = at(x, z);
      return S && y > K.y[0] && y < K.y[1] && S.slope < K.steep && (kind === 'clasps' ? sour(x, z) > 0.12 : sour(x, z) > 0.3);   // (sticky and sour never together: caught in one, you would burn in the other)
    };
    const grow = (x, z) => { const size = big(K), r = K.reach * size; if (!fits(x, z, r) || all.some((p) => Math.hypot(p.x - x, p.z - z) < Math.max(p.r + r + 0.06, beds[kind].includes(p) ? K.apart : 0))) return false; put(kind, x, z, at(x, z), r, size); return true; };
    for (let g = 0, t = 0; g < K.groups && t < 900; t++) {
      const [cx, cz] = pick(); if (own(K.own, cx, cz) < 0.42 || !grow(cx, cz)) continue;
      const many = K.each[0] + Math.floor(random() * (K.each[1] - K.each[0] + 1)); g++;
      for (let i = 0, n = 1; i < 60 && n < many; i++) { const a = random() * TAU, d = K.apart + random() * (K.spread - K.apart); if (grow(cx + Math.cos(a) * d, cz + Math.sin(a) * d)) n++; }
    }
    for (let n = 0, t = 0; n < K.strays && t < 400; t++) { const [x, z] = pick(); if (own(K.own, x, z) < 0.35 && grow(x, z)) n++; }
  }

  // Swells: strings of them along the edges of the Sourpools, most of all in their own corner, and a few out in the shallows
  const ranked = sours.map((p) => ({ p, n: own('bone', p.x, p.z) > 0.45 ? 6 : 2 }));
  const swell = (x, z, size) => {
    const r = 0.045 * size;
    if (beds.swells.length >= SWELLS || !((ok(x, z, 0.14)?.way ?? 0) > WAY + BLAST) || at(x, z) > 0.03 || beds.dewhands.some((p) => Math.hypot(p.x - x, p.z - z) < 0.36) || all.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r + 0.012)) return false;
    put('swells', x, z, at(x, z), r, size); return true;
  };
  for (const { p, n } of ranked) for (let left = n, t = 0; left > 0 && t < 40; t++) {
    let a = random() * TAU;
    for (let k = 0, most = Math.min(left, 2 + Math.floor(random() * 2)); k < most; k++, a += (0.1 + 0.05 * random()) / p.r) { const e = p.edge(a) * 1.12 + (random() - 0.6) * 0.1; if (swell(p.x + Math.cos(a) * e, p.z + Math.sin(a) * e, 0.68 + 0.65 * random())) left--; }
  }
  for (let n = 0, t = 0; n < 5 && t < 500; t++) { const [x, z] = pick(); if (own('bone', x, z) > 0.4 && at(x, z) < -0.004 && at(x, z) > -0.04 && swell(x, z, 0.7 + 0.5 * random())) n++; }
  return beds;
}
