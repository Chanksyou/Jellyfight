// How a river's water moves: worked out once, when the map is made, and read by the river's shader (jungle-river.js).
//
// The water keeps to its bed, so it runs fastest where that is narrow and slow in the pools. Round a bend the fast water swings to the outside.
// Where the banks open out it can't turn that sharply: the stream goes on as a tongue, and the water beside it curls back along the bank (an eddy).
// It parts round stones. All of that is one stream function: water runs along its contours, so none ever runs into a bank or a stone.
// Foam is made where the water is broken (under a fall, against a bank, round a stone, down a rapid), and is wherever the current has carried it since.
import * as THREE from 'three';
import { smooth } from './jungle-land.js';

const ACROSS = 48, FINE = 3;                 // the picture: spots across the river, and rows to each step of it
const DRIFT = 0.2, REACH = 0.15, MOST = 0.6;  // m/s in the middle of a stretch this wide to a side (m), and at most anywhere
const OPENS = 0.24;                          // how fast the stream itself widens, m a metre
const LASTS = 1.5, BACK = 24, TICK = 0.125;    // s a fleck of foam lasts; how far back it is followed, in steps of so many seconds

// line: jungle-land.js `carve` · wide: how far the picture reaches to either side at each step, half: how far the water does (m) · falls: jungle-falls.js `fallsOf` · stones: [{ s, off, r }] in it (off: m to its left)
// Gives the picture (x, z: m/s · how much foam there is · how hard the water is being thrown about there), and `at(step, off)`, the same by name
export function currentOf(line, { wide, half, falls, stones = [] }) {
  const rows = (line.length - 1) * FINE + 1, W = ACROSS + 1, last = line.length - 1, step = line[last].s / last / FINE;
  const row = Array.from({ length: rows }, (_, r) => {
    const i = Math.min(last - 1, (r / FINE) | 0), u = r / FINE - i, a = line[i], b = line[i + 1], m = (p, q) => p + (q - p) * u, p = line[Math.max(0, i - 6)], q = line[Math.min(last, i + 7)], o = line[i], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { s: a.s + (b.s - a.s) * u, wide: m(wide[i], wide[i + 1]), h: m(half[i], half[i + 1]), fall: m(a.fall, b.fall), deep: m(a.deep, b.deep) || 0.05, dx: (b.x - a.x) / l, dz: (b.z - a.z) / l,
      turn: Math.atan2((o.x - p.x) * (q.z - o.z) - (o.z - p.z) * (q.x - o.x), (o.x - p.x) * (q.x - o.x) + (o.z - p.z) * (q.z - o.z)), foot: falls.reduce((k, f) => Math.max(k, i >= f.e ? smooth(0.17, 0.03, a.s + (b.s - a.s) * u - line[f.e].s) : 0), 0), over: falls.find((f) => i > f.i && i < f.e) };
  });
  // the stream: its middle, how wide it is, and how strongly the water beside it curls back
  let w = row[0].h, c = 0, eddy = [0, 0];
  row.forEach((q, r) => {
    w = q.over ? q.over.half : Math.min(q.h, w + OPENS * step);
    c += (Math.max(-0.4, Math.min(0.4, -q.turn * 0.45)) * q.h - c) * Math.min(1, step / 0.14);
    q.from = Math.max(-q.h, c - w); q.to = Math.min(q.h, c + w);
    eddy = [q.from + q.h, q.h - q.to].map((gap, k) => eddy[k] + (Math.min(0.55, 0.9 * gap / q.h) - eddy[k]) * Math.min(1, step / 0.07));
    q.eddy = eddy; q.squeeze = Math.max(0, (row[Math.max(0, r - 6)].h - q.h) / (6 * step)); q.speed = DRIFT * REACH * Math.max(0.6, Math.min(1.3, Math.sqrt(0.05 / q.deep))) * (1 + 2 * smooth(0.25, 1.2, q.fall)); q.stones = [];
  });
  for (const k of stones) { const n = Math.ceil((k.r * 9) / step), mid = Math.round(k.s / step); for (let r = Math.max(0, mid - n); r <= Math.min(rows - 1, mid + n); r++) row[r].stones.push(k); }
  const open = (q, off) => {
    if (off <= -q.h) return -1; if (off >= q.h) return 1;
    const ease = (x) => x * x * (3 - 2 * x);
    if (off < q.from) return -1 - q.eddy[0] * ease((off + q.h) / (q.from + q.h));
    if (off > q.to) return 1 + q.eddy[1] * ease((q.h - off) / (q.h - q.to));
    return -1 - q.eddy[0] + (2 + q.eddy[0] + q.eddy[1]) * ease((off - q.from) / (q.to - q.from));
  };
  const stream = (q, off) => { let v = open(q, off); for (const k of q.stones) v += (open(q, k.off) - v) * Math.min(1, (k.r * k.r) / ((q.s - k.s) ** 2 + (off - k.off) ** 2 + 1e-9)); return v; };
  const go = new Float32Array(rows * W * 2), made = new Float32Array(rows * W), E = 0.004;
  row.forEach((q, r) => {
    const before = row[Math.max(0, r - 1)], after = row[Math.min(rows - 1, r + 1)];
    for (let j = 0; j < W; j++) {
      const k = r * W + j, off = (j / ACROSS * 2 - 1) * q.wide, side = Math.abs(off), on = smooth(q.h + 0.03, q.h, side);
      let along = (stream(q, off + E) - stream(q, off - E)) / (2 * E) * q.speed * on, aside = -(stream(after, off) - stream(before, off)) / (after.s - before.s || 1) * q.speed * on, hit = 0;
      for (const n of q.stones) { const ds = q.s - n.s, d = Math.hypot(ds, off - n.off), lee = smooth(0, n.r, ds) * smooth(9, 2, ds / n.r) * Math.exp(-(((off - n.off) / n.r) ** 2)); along *= 1 - 0.75 * lee; aside *= 1 - 0.75 * lee; hit = Math.max(hit, smooth(2, 1.1, d / n.r), lee * 0.6); }
      const fast = Math.hypot(along, aside), least = fast > MOST ? MOST / fast : 1; go[k * 2] = along * least; go[k * 2 + 1] = aside * least;
      const bank = smooth(0.05, 0, q.h - side), outer = off * q.turn < 0 ? smooth(0.12, 0.7, Math.abs(q.turn)) : 0, shear = Math.max(...[[q.from, q.eddy[0]], [q.to, q.eddy[1]]].map(([at, e]) => smooth(0.03, 0, Math.abs(off - at)) * smooth(0.12, 0.45, e)));
      hit = Math.max(hit, bank * Math.min(0.75, 0.1 + 0.6 * outer + q.squeeze), 0.4 * shear, 0.8 * smooth(0.25, 0.8, q.fall) * on);
      made[k] = Math.max(hit, 3 * q.foot * smooth(1.5, 0.9, side / Math.max(0.05, q.to)));
    }
  });
  // foam: each spot asks where its water has been, and what was made there
  const data = new Uint16Array(rows * W * 4), half16 = THREE.DataUtils.toHalfFloat, foam = new Float32Array(rows * W);
  for (let r = 0; r < rows; r++) for (let j = 0; j < W; j++) {
    const k = r * W + j, q = row[r]; let s = r, off = (j / ACROSS * 2 - 1) * q.wide, sum = 0, at = k;
    for (let n = 0; n < BACK; n++) {
      sum += made[at] * Math.exp(-n * TICK / LASTS) * TICK; s -= go[at * 2] * TICK / step; off -= go[at * 2 + 1] * TICK;
      if (s < 0 || s > rows - 1) break;
      const R = Math.round(s); at = R * W + Math.max(0, Math.min(ACROSS, Math.round((off / row[R].wide + 1) / 2 * ACROSS)));
    }
    foam[k] = 1 - Math.exp(-1.7 * sum);
    const [al, as] = [go[k * 2], go[k * 2 + 1]]; [al * q.dx - as * q.dz, al * q.dz + as * q.dx, foam[k], Math.min(1, made[k])].forEach((v, n) => { data[k * 4 + n] = half16(v); });
  }
  const texture = new THREE.DataTexture(data, W, rows, THREE.RGBAFormat, THREE.HalfFloatType); texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
  return { texture, at: (i, off) => { const r = Math.max(0, Math.min(rows - 1, Math.round(i * FINE))), k = r * W + Math.max(0, Math.min(ACROSS, Math.round((off / row[r].wide + 1) / 2 * ACROSS))); return { along: go[k * 2], aside: go[k * 2 + 1], foam: foam[k], hit: made[k] }; }, row: (i) => row[Math.round(i * FINE)] };
}

// the same noise carried along by the current, for a shader: two copies of it, each drifting for a moment and then starting over while the other shows.
// go: m/s; big: how fine (repeats a metre); fast: how much of the current's pace it keeps
export const CARRIED = /* glsl */`
vec4 carried(vec2 p, vec2 go, float big, float fast, float first) {
  const float T = 1.3;
  float u = fract(uT / T + first + 0.5 * sin(p.x * 3.1 + 1.7 * sin(p.y * 2.3))), w = fract(u + 0.5), k = abs(1.0 - 2.0 * u);
  vec4 c = mix(texture2D(uNoise, (p - go * (u - 0.5) * T * fast) * big + first), texture2D(uNoise, (p - go * (w - 0.5) * T * fast) * big + first + 0.37), k);
  return 0.5 + (c - 0.5) * inversesqrt(k * k + (1.0 - k) * (1.0 - k));   // (two laid over each other would be flatter than one)
}
`;
