// The far grove: the forest that goes on past the edge of the land, where no one can go. From near to far: ferns along the top of the wall,
// giant trunks with their limbs, leafy sprays, brackets and lianas, a second belt of ferns, and trees upon trees sinking into
// the haze. The ferns and the farthest trees are one small picture (`forest`), drawn at load. The Elderbell's roots reach the trunks too:
// when it beats (jungle-elder.js), a light climbs every one of them, down between the ridges of its bark. One mesh, one draw: its triangles
// lie in order round the land, and each frame draws only the run of them that is in view (`inView`); so is the canopy, drawn only when a view looks up. Over it all the canopy closes, for whenever a
// view looks up (the run's opening does): the trunks' great boughs reach in over the land, forking, hung with leafy sprays (`leaves`) the moon
// comes through, and behind them a roof from the last trees to the middle: more crowns, higher and higher, each keeping clear of the next as
// real ones do, and in the winding gaps between them the night sky.
import * as THREE from 'three';
import { HALF, rng, smooth } from './jungle-land.js';
import { SHARED, SOFT_EDGE } from './jungle-shader.js';

const TAU = Math.PI * 2, TRUNKS = 17, TALL = 7, TOP = 9, FAR = 11, HIGH = 9, PARTS = 16;   // FAR: how far off the last trees stand; HIGH: how tall their picture is (m); TOP: where the near ones end, in the canopy
const W = 2048, H = 512, L = 1024;

// how far out the square of the land ends, looking this way (m)
const edge = (a) => HALF / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)));

// trunks as [x, z, how thick, how far off it is 0..1], none in front of another
export function trunks(random) {
  return Array.from({ length: TRUNKS }, (_, i) => {
    const a = (i + (random() - 0.5) * 0.5) / TRUNKS * TAU, off = [0, 0.6, 0.25, 1][i % 4], thick = 0.22 + 0.3 * random();
    const r = edge(a) + 0.35 + thick * 2.4 + off * 2.2;   // (outside the land, buttresses and all)
    return [Math.cos(a) * r, Math.sin(a) * r, thick, off];
  });
}

const grey = (v) => { const b = Math.round(255 * v); return `rgb(${b},${b},${b})`; };
// a limb from (x, y) towards a (up is PI / 2), tapering to nothing; `each` is what grows on it
const limb = (q, x, y, a, l, t, bend, each) => {
  const n = 10, left = [], right = [];
  for (let i = 0; i <= n; i++) { const u = i / n, w = t * (1 - 0.85 * u) / 2; left.push([x - Math.sin(a) * w, y - Math.cos(a) * w]); right.unshift([x + Math.sin(a) * w, y + Math.cos(a) * w]); each?.(x, y, a, u); a += bend / n; x += Math.cos(a) * l / n; y -= Math.sin(a) * l / n; }
  q.beginPath(); for (const p of [...left, ...right]) q.lineTo(...p); q.fill();
};
const leaf = (q, x, y, a, l, w) => { q.beginPath(); q.moveTo(x, y); const c = Math.cos(a), s = -Math.sin(a), X = x + c * l, Y = y + s * l, mx = x + c * l * 0.4, my = y + s * l * 0.4; q.quadraticCurveTo(mx + s * w, my - c * w, X, Y); q.quadraticCurveTo(mx - s * w, my + c * w, x, y); q.fill(); };

// Red: trees a way off, green: trees behind those, blue: ferns growing up its lower half, each leaf as light as it is near. It joins up at its sides, and goes on past top and bottom as in a mirror
function forest(random) {
  const R = (a, b) => a + (b - a) * random(), out = new Uint8Array(W * H * 4);
  const layer = (channel, draw) => {
    const c = document.createElement('canvas'), q = c.getContext('2d', { willReadFrequently: true }); c.width = W; c.height = H;
    q.fillStyle = '#000'; q.fillRect(0, 0, W, H);
    draw(q, (x, f) => { for (const o of [-W, 0, W]) if (x + o > -400 && x + o < W + 400) { q.save(); q.translate(x + o, 0); f(); q.restore(); } });
    const d = q.getImageData(0, 0, W, H).data; for (let i = 0; i < d.length; i += 4) out[i + channel] = d[i];
  };
  const crown = (q, x, y, r) => { for (let k = 0, n = 26 + r; k < n; k++) { const a = R(0, TAU), d = r * Math.sqrt(random()); leaf(q, x + Math.cos(a) * d * 1.5, y + Math.sin(a) * d * 0.6, R(-2.4, -0.7), R(6, 13), R(2, 4)); } };
  // a tall tree: a buttressed foot, a trunk that wanders, limbs that fork, heaped leaves where they end, lianas
  const tree = (q, x, t) => {
    const lean = R(-14, 14), own = R(0, 9), at = (u) => x + lean * u + t * 0.35 * Math.sin(u * 4 + own), wide = (u) => t * (0.36 + 0.75 * Math.exp(-u * 13) + 0.05 * Math.sin(u * 23 + own)) * (1 - 0.35 * u);
    q.beginPath(); for (let i = 0; i <= 48; i++) q.lineTo(at(i / 48) - wide(i / 48), H - i / 48 * H); for (let i = 48; i >= 0; i--) q.lineTo(at(i / 48) + wide(i / 48), H - i / 48 * H); q.fill();
    for (let i = 0, n = 2 + (random() * 3 | 0); i < n; i++) {
      const u = R(0.4, 0.85), s = random() < 0.5 ? 0 : Math.PI, a = s ? Math.PI - R(0.3, 0.9) : R(0.3, 0.9), l = R(50, 130);
      limb(q, at(u), H - u * H, a, l, t * R(0.3, 0.5), R(-0.6, 0.6), (X, Y, b, v) => { if (v > 0.35 && random() < 0.4) limb(q, X, Y, b + R(-0.9, 0.9), l * 0.4, t * 0.14, R(-0.5, 0.5)); if (v > 0.55 && random() < 0.5) crown(q, X, Y, R(9, 22)); });
    }
    for (let i = 0; i < 2; i++) if (random() < 0.6) limb(q, at(0.8) + R(-60, 60), R(20, 120), -Math.PI / 2, R(90, 300), R(1.5, 2.6), R(-0.25, 0.25));
  };
  const trees = (many, thin, thick) => (q) => {
    q.fillStyle = '#fff';
    for (let i = 0; i < many; i++) { const x = (i + R(-0.42, 0.42)) / many * W, t = R(thin, thick); const state = Math.floor(random() * 1e9), was = random; for (const o of [-W, 0, W]) { random = rng(state); if (x + o > -400 && x + o < W + 400) tree(q, x + o, t); } random = was; }
    for (let i = 0; i < 90; i++) { const x = R(0, W), y = R(-8, 34) + 24 * Math.sin(x / W * TAU * 3), r = R(18, 42), state = Math.floor(random() * 1e9), was = random; for (const o of [-W, 0, W]) { random = rng(state); if (x + o > -99 && x + o < W + 99) crown(q, x + o, y, r); } random = was; }
  };
  layer(0, trees(13, 15, 34)); layer(1, trees(30, 7, 17));
  layer(2, (q, wrap) => {
    // a frond: leaflets either side of a bowed stem
    const frond = (x, y, a, l, bend, tone) => { q.fillStyle = grey(tone); limb(q, x, y, a, l, 2.4, bend, (X, Y, b, u) => { if (u > 0.08) for (const s of [-1, 1]) for (const e of [0, 0.5]) q.fillStyle = grey(tone + (s > 0 ? 0.1 : -0.1) + 0.1 * e), leaf(q, X + Math.cos(b) * l * 0.1 * e, Y - Math.sin(b) * l * 0.1 * e, b + s * 1.1, l * 0.25 * (1 - (u + e * 0.1) * 0.86), l * 0.044); }); };
    const count = 70;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < count; i++) {   // (the back ones darker and taller)
      const x = R(0, W), n = 4 + (random() * 4 | 0), size = R(0.45, 1) * (0.55 + 0.45 * Math.sin(x / W * TAU * 5 + 1)) + 0.25, tone = pass ? 0.75 : 0.5, all = Array.from({ length: n }, (_, k) => [Math.PI / 2 + ((k + 0.5) / n - 0.5) * 2.5 + R(-0.15, 0.15), R(70, 150) * size, R(0.5, 1.2), tone + R(-0.08, 0.2)]);
      wrap(x, () => { for (const [a, l, b, t] of all) frond(0, H + 4, a, l, a < Math.PI / 2 ? -b : b, t); });
    }
  });
  const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat); t.flipY = true;
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.MirroredRepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// The canopy's leaves from below. Red: a cover of twigs, the same again on every side; green: four sprays, one to a quarter, each growing up
// from the middle of its foot. A leaf is lightest along its middle and darker to its edge, so a higher cut-off thins it; a twig is darkest of all
function leaves(random) {
  const R = (a, b) => a + (b - a) * random(), out = new Uint8Array(L * L * 2);
  const layer = (channel, draw) => {
    const c = document.createElement('canvas'), q = c.getContext('2d', { willReadFrequently: true }); c.width = c.height = L; q.fillStyle = '#000'; q.fillRect(0, 0, L, L); draw(q);
    const d = q.getImageData(0, 0, L, L).data; for (let i = 0, o = channel; i < d.length; i += 4, o += 2) out[o] = d[i];
  };
  const blade = (q, x, y, a, l, tone) => { for (const [k, v] of [[1, 0.46], [0.86, 0.46 + 0.34 * tone], [0.45, 0.46 + 0.54 * tone]]) { q.fillStyle = grey(v); leaf(q, x + Math.cos(a) * l * (1 - k) * 0.35, y - Math.sin(a) * l * (1 - k) * 0.35, a, l * k, l * 0.42 * k); } };
  // a twig with leaves in turn down either side and one at its end
  const twig = (q, x, y, a, long, size, bend, tone) => {
    const all = []; let side = random() < 0.5 ? 1 : -1; q.fillStyle = grey(0.34);
    limb(q, x, y, a, long, 2 + long * 0.012, bend, (X, Y, b, u) => { if (u > 0.08) for (const e of [0, 0.5]) all.push([X + Math.cos(b) * long * 0.1 * e, Y - Math.sin(b) * long * 0.1 * e, b + (side = -side) * R(0.6, 1.15), size * R(0.7, 1.15) * (1 - 0.35 * u)]); if (u === 1) all.push([X, Y, b, size]); });
    for (const [X, Y, b, l] of all) blade(q, X, Y, b, l, Math.min(1, Math.max(0, tone + R(-0.28, 0.22))));
  };
  layer(0, (q) => {
    for (let i = 0, n = 330; i < n; i++) {
      const x = R(0, L), y = R(0, L), a = R(0, TAU), long = R(60, 130), bend = R(-0.8, 0.8), size = R(20, 34), state = Math.floor(random() * 1e9), was = random;
      for (const o of [-L, 0, L]) for (const v of [-L, 0, L]) if (Math.abs(x + o - L / 2) < L / 2 + 180 && Math.abs(y + v - L / 2) < L / 2 + 180) { random = rng(state); twig(q, x + o, y + v, a, long, size, bend, 0.25 + 0.6 * i / n); }
      random = was;
    }
  });
  layer(1, (q) => {
    for (let k = 0; k < 4; k++) {
      const M = L / 2, ox = (k % 2) * M, oy = (k >> 1) * M, side = [], bow = R(-0.5, 0.5);
      q.save(); q.beginPath(); q.rect(ox + 5, oy + 5, M - 10, M - 10); q.clip(); q.fillStyle = grey(0.34);
      limb(q, ox + M / 2, oy + M - 4, Math.PI / 2 - bow / 2, M * 0.72, 9, bow, (X, Y, b, u) => { if (u > 0.1) for (const s of [-1, 1]) if (random() < 0.68) side.push([X + R(-8, 8), Y + R(-8, 8), b + s * R(0.5, 1.05), M * (0.42 - 0.24 * u) * R(0.75, 1.1), -s * R(0, 0.6)]); if (u === 1) side.push([X, Y, b, M * 0.2, 0]); });
      side.sort((a, b) => b[1] - a[1]);
      for (const [X, Y, b, l, w] of side) twig(q, X, Y, b, l, R(21, 31), w, R(0.35, 0.85));
      q.restore();
    }
  });
  const t = new THREE.DataTexture(out, L, L, THREE.RGFormat); t.flipY = true;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function buildGrove(root, uniforms, land, random) {
  const some = () => Array.from({ length: PARTS }, () => ({ at: [], nor: [], way: [], ix: [] })), grove = some(), canopy = some(), foot = land.low - 0.6;
  let parts = grove;
  // a sheet of nu by nv squares into the part of the ring that lies along `a`; f gives [where, aWay], and its normal is worked out from its neighbours
  const sheet = (a, nu, nv, f) => {
    const { at, nor, way, ix } = parts[Math.floor((((a / TAU) % 1) + 1) % 1 * PARTS) % PARTS], from = at.length / 3, e = 1e-3, p = new THREE.Vector3(), q = new THREE.Vector3(), o = new THREE.Vector3();
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, [P, w] = f(u, v), du = u > 0.5 ? -e : e, dv = v > 0.5 ? -e : e;
      o.set(...P); p.set(...f(u + du, v)[0]).sub(o).multiplyScalar(Math.sign(du)); q.set(...f(u, v + dv)[0]).sub(o).multiplyScalar(Math.sign(dv)); p.cross(q).normalize();
      at.push(...P); nor.push(p.x, p.y, p.z); way.push(...w);
      if (i && j) { const k = from + i * (nv + 1) + j; ix.push(k, k - 1, k - nv - 1, k - 1, k - nv - 2, k - nv - 1); }
    }
  };
  // a round limb along f(u) = [x, y, z], r(u) thick
  const limb = (a, f, r, nu, nv, off, own) => sheet(a, nu, nv, (u, v) => {
    const P = f(u), Q = f(u + 0.01), d = new THREE.Vector3(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]).normalize(), s = new THREE.Vector3(d.z + 1e-4, 0, -d.x).normalize(), t = d.clone().cross(s), w = -v * TAU, R = r(u);
    return [[0, 1, 2].map((k) => P[k] + (s.getComponent(k) * Math.cos(w) + t.getComponent(k) * Math.sin(w)) * R), [own + u * 1.4, own - w * r(0), 10 + off]];
  });
  // a leafy spray (8: where in its picture) from a point, out along b and drooping, tipped to one side
  const leafy = (home, [x, y, z], b, size, droop, tip, bends = 2) => {
    const q = random() * 4 | 0, flip = random() < 0.5 ? 1 : 0, c = Math.cos(b), s = Math.sin(b), w = size * (0.9 + 0.3 * random());
    sheet(home, bends, 1, (u, v) => { const o = (v - 0.5) * w; return [[x + c * u * size - s * o * Math.cos(tip), y - droop * u * u * size + o * Math.sin(tip), z + s * u * size + c * o * Math.cos(tip)], [((q % 2) + (flip ? 1 - v : v)) / 2, ((q >> 1) + u) / 2, 8]]; });
  };
  const all = trunks(random), sides = [];
  for (const [x, z, R, off] of all) {
    const near = off < 0.5, home = Math.atan2(z, x), twist = random() * TAU, lobes = 4 + (random() * 3 | 0), lean = (random() - 0.5) * 0.9, own = random() * 9, wander = random() * TAU;
    const mid = (y) => { const u = Math.min(1.1, y / TALL); return [x + lean * u * u * Math.sin(home) + 0.1 * Math.sin(y * 0.8 + wander), z - lean * u * u * Math.cos(home) + 0.1 * Math.cos(y * 0.7 + wander)]; };
    // its girth: buttresses, thin blades at the foot and each its own height, that melt into the flutes of the trunk; swellings where limbs broke off
    const girth = (y, a) => { const flare = Math.exp(-y / 0.8), blade = Math.abs(Math.cos((a * lobes + twist + y * 0.35) / 2)) ** 3, some = 0.7 + 0.5 * Math.sin(a * 2 + own); return R * (1 - 0.82 * smooth(3.5, TOP, y)) * (0.72 + 0.35 * flare + 1.9 * flare * blade * some + 0.13 * blade + 0.05 * Math.sin(a * 3 + y * 2.1 + own) - 0.022 * y); };
    sheet(home, near ? 9 : 7, near ? 18 : 12, (u, v) => {   // (only the side that faces the land)
      const y = u ** 1.7 * TOP, a = home + Math.PI + (0.5 - v) * 4, r = girth(y, a), [X, Z] = mid(y);
      return [[X + Math.cos(a) * r, foot + y, Z + Math.sin(a) * r], [y, a * R + own, off]];
    });
    const hang = (at, b) => leafy(home, at, home + Math.sign(Math.sin(b - home)) * (0.75 + 0.6 * random()), 0.45 + 0.3 * random(), 0.4 + 0.6 * random(), (random() - 0.5) * 1.4, 1);   // (to the side, never in over the land)
    // limbs, out to the sides so that they show against the haze, each with a fork or two and leaves hanging from it
    for (let q = near ? 3 : 2; q--;) {
      const y = 2.4 + 3 * random(), [X, Z] = mid(y), a = home + Math.PI + (random() < 0.5 ? -1 : 1) * (1 + 0.8 * random()), l = 1.1 + 1.2 * random(), up = 0.25 + 0.5 * random(), bow = (random() - 0.5) * 0.7, kink = random() * TAU, thick = R * (0.22 + 0.12 * random());
      const line = (u) => [X + Math.cos(a + bow * u) * (l * u + R * 0.3), foot + y + l * (up * u + 0.05 * Math.sin(u * 8 + kink) - 0.05 * Math.sin(kink)), Z + Math.sin(a + bow * u) * (l * u + R * 0.3)];
      limb(home, line, (u) => thick * (0.9 * (1 - u) ** 0.8 + 0.5 * Math.exp(-u * 12)) + 0.005, 6, 4, off, own);
      for (const v of near ? [0.45, 0.7] : [0.6]) {
        const [fx, fy, fz] = line(v), b = a + (v < 0.5 ? 0.8 : -0.9), k = l * 0.5 * (1.2 - v);
        limb(home, (u) => [fx + Math.cos(b) * k * u, fy + k * (0.7 * u + 0.1 * Math.sin(u * 6)), fz + Math.sin(b) * k * u], (u) => thick * 0.42 * (1 - u) * (1.4 - v) + 0.004, 3, 3, off, own);
        hang([fx + Math.cos(b) * k, fy + k * 0.75, fz + Math.sin(b) * k], b);
      }
      for (const v of [0.55, 0.8, 1]) hang(line(v), a + bow * v);
    }
    // brackets, a few in a cluster climbing one side: a domed cap over a pale, faintly lit underside
    if (near) for (let q = 0, y = 1.1 + random(), side = (random() - 0.5) * 1.8; q < 4; q++) {
      y += 0.09 + 0.16 * random(); side += (random() - 0.5) * 0.5;
      const a = home + Math.PI + side, w = R * (0.2 + 0.32 * random()), [X, Z] = mid(y), r = girth(y, a) * 0.94, bx = X + Math.cos(a) * r, bz = Z + Math.sin(a) * r, Y = y, rim = random() * TAU;
      sheet(home, 4, 6, (u, v) => { const t = a + (0.5 - v) * 3, d = Math.sin(Math.min(1, Math.max(0, u)) * Math.PI) ** 0.8 * w * (1 + 0.09 * Math.sin(v * 17 + rim)), h = u < 0.5 ? 0.2 * (1 - u * 2) ** 1.5 : -0.3 * (u * 2 - 1); return [[bx + Math.cos(t) * d, foot + Y + h * w, bz + Math.sin(t) * d], [y, u, -1 - off]]; });
    }
    sides.push({ home, mid, off, own });
  }
  // lianas slung from trunk to trunk, and some let down from them
  sides.forEach((A, i) => {
    const B = sides[(i + 1) % sides.length], y0 = 3 + 2.4 * random(), y1 = 3 + 2.4 * random(), sag = 0.5 + 1.1 * random(), [ax, az] = A.mid(y0), [bx, bz] = B.mid(y1), off = (A.off + B.off) / 2, r = 0.013 + 0.014 * random();
    const f = (u) => [ax + (bx - ax) * u, foot + y0 + (y1 - y0) * u - sag * 4 * u * (1 - u) + 0.04 * Math.sin(u * 19 + A.own), az + (bz - az) * u + 0.05 * Math.sin(u * 11 + A.own)];
    limb(A.home, f, () => r, 12, 3, off, A.own);
    for (let q = 0; q < 2; q++) { const [x, y, z] = f(0.2 + 0.6 * random()), l = 0.5 + 1.3 * random(), c = random() * TAU; limb(A.home, (u) => [x + 0.05 * Math.sin(u * 4 + c) * u, y - l * u, z + 0.05 * Math.cos(u * 5 + c) * u], (u) => r * 0.7 * (1 - 0.7 * u), 3, 3, off, A.own); }
  });
  // the belts of ferns (4, and how far off), and the last trees behind it all (3)
  const inside = HALF - 0.05, ridge = (a) => { const r = edge(a), h = (v) => Math.max(-inside, Math.min(inside, v)); return land.at(h(Math.cos(a) * r), h(Math.sin(a) * r)); };
  for (let k = 0; k < PARTS; k++) {
    const a0 = k / PARTS * TAU, span = TAU / PARTS, belt = (out, lo, hi, kind, times, slip) => sheet(a0 + 0.01, 1, 6, (u, v) => { const a = a0 + v * span, r = edge(a) + out; return [[Math.cos(a) * r, u < 0.5 ? lo(a) : hi(a), Math.sin(a) * r], [u, a / TAU * times + slip, kind]]; });
    belt(0.12, (a) => ridge(a) - 0.12, (a) => ridge(a) + 0.62, 4, 4, 0); belt(1.5, (a) => ridge(a) - 0.1, (a) => ridge(a) + 1.15, 4.5, 3, 0.37);
    sheet(a0 + 0.01, 1, 2, (u, v) => { const a = a0 + v * span; return [[Math.cos(a) * FAR, foot - 1 + u * (HIGH + 3), Math.sin(a) * FAR], [-1 + u * (HIGH + 3), a / TAU * 3, 3]]; });
  }
  parts = canopy;     // (from here on what is over the land: a mesh of its own, for it is only in view when a view looks up)
  // the great boughs, in from the trunks over the land at their own heights, each with forks to either side, and sprays all along them
  sides.forEach(({ home, mid, off, own }, i) => {
    const y = 4.95 + 0.85 * ((i * 0.618) % 1), [X, Z] = mid(y), l = (Math.hypot(X, Z) - 0.4) * (0.62 + 0.38 * random()), a = home + Math.PI + (random() - 0.5) * 0.7, bow = (random() - 0.5) * 0.8, kink = random() * TAU, thick = 0.085 + 0.05 * random();
    const line = (u) => [X + Math.cos(a + bow * u) * l * u + 0.09 * Math.sin(u * 9 + kink) * u, foot + y + 0.55 * Math.sin(u * 2.4) + 0.06 * Math.sin(u * 11 + kink) * u, Z + Math.sin(a + bow * u) * l * u + 0.09 * Math.cos(u * 8 + kink) * u];
    limb(home, line, (u) => thick * (1 - 0.86 * u), 8, 4, 0.35 * off, own);
    for (let k = 0; k < 5; k++) {
      const v = 0.3 + 0.15 * k, from = line(v), s = k % 2 ? 1 : -1, b = a + bow * v + s * (0.55 + 0.5 * random()), m = l * (0.42 - 0.24 * v) * (0.8 + 0.5 * random()), up = 0.1 + 0.25 * random();
      const fork = (u) => [from[0] + Math.cos(b - s * 0.4 * u) * m * u, from[1] + m * up * u, from[2] + Math.sin(b - s * 0.4 * u) * m * u];
      limb(home, fork, (u) => thick * 0.4 * (1.1 - v) * (1 - 0.8 * u) + 0.004, 3, 3, 0.35 * off, own);
      for (const u of [0.45, 0.8, 1]) leafy(home, fork(u), b + (random() - 0.5) * 1.5, 0.9 + 0.7 * random(), 0.1 + 0.4 * random(), (random() - 0.5) * 1.3);
    }
    // the top of the trunk parts into three, and its own crown grows round that
    for (let k = 0; k < 3; k++) {
      const h = 5 + 0.5 * k, [x, z] = mid(h), b = home + (k + 0.3 * random()) * TAU / 3 + own, out_ = 0.9 + 0.7 * random(), g = 0.5 * thick + 0.03, up = (u) => [x + Math.cos(b) * out_ * u ** 0.7, foot + h + (TOP - h - 0.4) * u, z + Math.sin(b) * out_ * u ** 0.7];
      limb(home, up, (u) => g * (1 - 0.8 * u) + 0.006, 4, 3, 0.35 * off, own); leafy(home, up(0.6), b + random() - 0.5, 1.1 + 0.5 * random(), 0.4 * random(), (random() - 0.5) * 1.4); leafy(home, up(0.95), b + random() * 2 - 1, 1.2 + 0.6 * random(), 0.5 * random(), (random() - 0.5) * 1.4);
    }
    for (const h of [7.6, 8.2]) { const [x, z] = mid(h); leafy(home, [x, foot + h, z], random() * TAU, 1.1 + 0.4 * random(), 0.3, (random() - 0.5) * 1.2); }
    for (let k = 0; k < 5; k++) { const h = 5 + 0.45 * k + 0.4 * random(), [x, z] = mid(h); leafy(home, [x, foot + h, z], home + Math.PI + (k % 2 ? 1 : -1) * (0.3 + 1.2 * random()), (1.5 - 0.07 * k) * (0.8 + 0.5 * random()), 0.5 * random(), (random() - 0.5) * 1.6); }
    for (const u of [0.5, 0.72, 0.9, 1]) leafy(home, line(u), a + (random() - 0.5) * 2, 1 + 0.7 * random(), 0.1 + 0.4 * random(), (random() - 0.5) * 1.3);
  });
  // the roof (7: how far from the middle): where the trunks end, over everything that is played on
  const ROOF = [[FAR, HIGH], [9.5, 8.9], [0, 8.7]];
  parts.forEach((p, k) => {
    sheet(k / PARTS * TAU + 0.01, ROOF.length - 1, 1, (u, v) => { const a = (k + v) / PARTS * TAU, i = Math.min(ROOF.length - 2, Math.floor(u * (ROOF.length - 1) + 1e-6)), f = u * (ROOF.length - 1) - i, [r, y] = ROOF[i].map((q, j) => q + (ROOF[i + 1][j] - q) * f); return [[Math.cos(a) * r, foot + y, Math.sin(a) * r], [r, 0, 7]]; });
  });
  const material = new THREE.ShaderMaterial({
    name: 'jungle grove', uniforms: { ...uniforms, uForest: { value: forest(random) }, uLeaves: { value: leaves(random) } }, side: THREE.DoubleSide, ...SOFT_EDGE,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec3 aWay;      // bark: how high up, how far round it (m), how far off (0..1); 10 more than that for limbs and lianas, which hold little light; below 0 a bracket (height, over its rim, -1 less that); 3 and up the picture's (up, along, which); 7 the roof (how far from the middle); 8 a spray under it (where in its picture)
      varying vec3 vAt, vN, vWay;
      void main() { vAt = position; vN = normal; vWay = aWay; vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_fragment>
      ${SHARED}
      uniform vec3 uBell, uBellHeart, uRootA, uRootB, uMossA, uMossB; uniform float uBeat, uBloom, uThrough; uniform sampler2D uForest, uLeaves; uniform highp sampler2DArray uDetail;
      varying vec3 vAt, vN, vWay;
      // the air between the trees, y over their feet: as pale as the land's haze where it meets the land, dark up under the leaves, a little moon in it on one side
      vec3 airAt(float y, vec3 haze) { float m = max(0.0, dot(normalize(vAt.xz), normalize(uMoonDir.xz))); return haze * mix(1.25, 0.4, smoothstep(1.4, 7.0, y)) + uMist * (0.03 + 0.1 * m * m) * smoothstep(0.6, 2.4, y) * smoothstep(8.0, 2.6, y); }
      // the night over the leaves, along e: thin cloud drifting, and the moon behind it
      vec3 nightAt(vec3 e, vec3 haze) {
        float m = max(0.0, dot(e, uMoonDir)), m2 = m * m, m8 = m2 * m2 * m2 * m2; vec2 q = e.xz / (e.y + 0.35);
        float cloud = 0.6 * texture2D(uNoise, q * 0.16 + uT * 0.0012).r + 0.4 * texture2D(uNoise, q * 0.47 - uT * 0.0016).g;
        return mix(0.12, 1.0, smoothstep(0.3, 0.85, e.y)) * mix(haze * 1.5 + uMist * 0.12, uMist * 0.62, smoothstep(0.32, 0.72, cloud)) + uMoon * ((0.05 + 0.16 * cloud) * m2 + (0.25 + 0.35 * cloud) * m8 + 1.1 * pow(m, 90.0));
      }
      void main() {
        #include <logdepthbuf_fragment>
        bool thin = vWay.z > 9.0; float y = vWay.x, off = vWay.z < 0.0 ? -1.0 - vWay.z : thin ? vWay.z - 10.0 : vWay.z, high = vAt.y - (${foot.toFixed(3)}), alpha = 1.0;
        vec3 haze = forestAir(vAt - cameraPosition), air = airAt(high, haze), c;
        if (off > 6.5 && !thin) {
          vec3 e = normalize(vAt - cameraPosition), leaf = vec3(0.8, 1.05, 1.1) * uNight; float to = max(0.0, dot(e, uMoonDir)), glow = to * to * to;   // (how nearly the moon is behind it)
          if (off > 7.5) {       // a spray: dark where it shades itself, and the moon through its leaves
            float t = texture2D(uLeaves, vWay.xy).g, w = max(fwidth(t), 0.05), tone = smoothstep(0.42, 0.95, t);
            alpha = clamp((t - 0.24) / w + 0.5, 0.0, 1.0);
            if (alpha < 0.05) discard;
            c = mix(uMossA, uMossB, tone) * (leaf * (0.7 + 0.8 * tone) + uMoon * (0.4 + 0.6 * canopy(vAt.xz)) * uThrough * (0.12 + 0.5 * glow) * (0.3 + tone)) * mix(0.35, 1.0, smoothstep(0.33, 0.45, t));
            c = mix(c, haze + uMist * 0.1, 0.15 + 0.4 * smoothstep(4.8, 6.4, high));   // (the higher, the more of the night's haze is before it)
          } else {               // the crowns above, two depths of them, winding gaps between, and the night
            c = nightAt(e, haze); vec2 on = e.xz / max(e.y, 0.22), p;
            for (int i = 0; i < 2; i++) {
              float far = 1.0 - float(i); p = vAt.xz + on * (0.3 + 1.9 * far); p = i == 0 ? vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6) : p;
              vec4 n = texture2D(uNoise, p * 0.052 + 0.31 * far); float crown = smoothstep(0.0, 0.13, abs(n.r - 0.5) + 0.05 * (n.g - 0.5)), t = texture2D(uLeaves, p / (2.3 + 0.5 * far), 1.2 * far).r, cut = mix(1.0, 0.3, crown), full = smoothstep(cut - 0.06 - 0.12 * far, cut + 0.12 + 0.12 * far, t);   // (the farther ones softer)
              vec3 own = mix(uMossA, uMossB, t) * (leaf * (0.2 + 0.45 * t) + uMoon * uThrough * glow * 0.3 * (1.2 - crown)) + air * 0.45;
              c = mix(c, mix(own, haze + uMist * 0.16, 0.3 + 0.45 * far), full);
            }
          }
        } else if (off > 3.9) {  // ferns
          float t = texture2D(uForest, vec2(vWay.y, y * 0.5)).b, w = max(fwidth(t), 0.05);
          alpha = clamp((t - 0.3) / w + 0.5, 0.0, 1.0);
          if (alpha < 0.05) discard;
          float tone = smoothstep(0.4, 0.95, t);
          c = mix(uMossA, uMossB, tone) * vec3(0.8, 1.05, 1.1) * uNight * (0.6 + 0.8 * tone) * (0.5 + 0.8 * y) + uBell * uEmit * 0.012 * tone * y;
          c = mix(c, air, 0.3 + 0.72 * (off - 4.0));
        } else if (off > 2.0) {  // the last trees, nothing but shapes, the farther the paler
          vec4 f = texture2D(uForest, vec2(vWay.y, clamp(y / ${HIGH.toFixed(1)}, 0.004, 0.996))), g = texture2D(uForest, vec2(vWay.y * 5.0 / 3.0 + 0.21, clamp(y / ${HIGH.toFixed(1)}, 0.004, 0.996)));
          float low = smoothstep(3.5, 0.4, y); air = mix(air, nightAt(normalize(vAt - cameraPosition), haze), smoothstep(3.0, 7.0, y));   // (over their heads, the night)
          c = mix(air, air * 0.82, g.g * (1.0 - 0.6 * low)); c = mix(c, air * 0.68, f.g * (1.0 - 0.5 * low)); c = mix(c, air * 0.45, f.r * (1.0 - 0.45 * low));
        } else {
          vec3 eye = cameraPosition - vAt; float far = length(eye);
          if (far < 1.1) discard;
          vec3 n = normalize(vN); if (dot(n, eye) < 0.0) n = -n;
          // the light that left the Elderbell on its last beat, climbing
          float up = high - (uBeat - 1.6) * 1.9, rise = smoothstep(0.35, 0.0, up) * smoothstep(-2.2, 0.0, up) * (0.4 + 0.6 * uBloom);
          // what reaches it: the sky through the leaves, the moon, and a breath of the Elderbell's own light from the middle of the land
          vec3 bell = vec3(0.0, 0.5, 0.0) - vAt; float b2 = dot(bell, bell);
          if (vWay.z < 0.0) {
            float under = smoothstep(0.5, 0.62, vWay.y), out_ = sin(vWay.y * PI);
            c = mix(uRootA, uRootB, 0.35 + 0.65 * smoothstep(0.75, 1.0, out_) + 0.09 * sin(out_ * 26.0)) * (mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * 0.5 * max(0.0, dot(n, uMoonDir)));
            c += mix(uBell, uBellHeart, 0.6) * uEmit * under * (0.02 + 0.075 * out_ * out_) * (1.0 + 2.0 * rise);
          } else {
            // bark: the same as the roots', in ridges that wander up it, over broad plates light and dark
            vec4 broad = texture2D(uNoise, vec2(vWay.y * 0.35, y * 0.16)); vec2 skin = vec2(y * 1.1, vWay.y * 1.7 + 0.3 * (broad.r - 0.5));
            vec4 k = texture(uDetail, vec3(skin, 3.0)), fine = texture(uDetail, vec3(skin * 2.7 + 0.3, 3.0)); vec2 slope = (k.xy - 0.5) * 2.0 + (fine.xy - 0.5) * 0.9;
            vec3 side = normalize(cross(n, vec3(0.0, 1.0, 0.001))), along = cross(side, n), m = normalize(n + (along * slope.x + side * slope.y) * 1.3);
            float ridge = k.a * 0.7 + fine.a * 0.3, deep = 1.0 - ridge, edge_ = 1.0 - max(0.0, dot(n, eye / far));
            c = mix(uRootA * 1.3, uRootB, clamp(broad.g * 1.2 + 0.5 * k.b - 0.35, 0.0, 1.0)) * (0.35 + 0.8 * k.b + 0.5 * ridge * ridge);
            float moss = smoothstep(0.62, 0.85, broad.b * 0.35 + broad.r * 0.55 + 0.2 * ridge + 0.22 * smoothstep(2.6, 0.6, high) + 0.35 * m.y);
            c = mix(c, mix(uMossA, uMossB, k.b) * (0.5 + 0.7 * ridge), moss * 0.65);
            c *= mix(uUnder, uSky, m.y * 0.5 + 0.5) * uNight * 1.5 + uMoon * 0.9 * canopy(vAt.xz + high * 0.4) * max(0.0, dot(m, uMoonDir) + 0.15) + uBell * uEmit * 0.7 * max(0.0, dot(m, bell / sqrt(b2))) / (1.0 + 0.12 * b2);
            // and the light inside it, far down between the ridges, where a sap vein comes near the skin and sinks away again
            float line = smoothstep(0.13, 0.0, abs(texture2D(uNoise, vec2(vWay.y * 0.22 + broad.a * 0.12, y * 0.07)).r - 0.5)), wells = smoothstep(0.45, 0.68, texture2D(uNoise, vec2(vWay.y * 0.13 + 0.4, y * 0.21)).g);
            float crack = smoothstep(0.5, 0.8, deep + 0.15 * line);
            c += uBell * uEmit * line * crack * (thin ? 0.15 : 1.0) * (1.0 - 0.7 * moss) * (0.16 * wells + 0.5 * rise * (0.35 + 0.65 * wells));
            c += air * 0.35 * edge_ * edge_ * edge_;   // (the haze behind it, creeping round its sides)
          }
          c = mix(mix(air, nightAt(-eye / far, haze) * 0.45, smoothstep(4.0, 7.5, high)), c, (1.0 - 0.6 * off) * smoothstep(${TALL.toFixed(1)}, 3.0, high) * 0.9);
          c = mix(c, haze, 0.5 * smoothstep(1.7, 0.3, high));
        }
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const build = (parts, name) => {
    const at = [], nor = [], way = [], ix = [], starts = [], boxes = [], g = new THREE.BufferGeometry();
    for (const p of parts) { const from = at.length / 3; starts.push(ix.length); boxes.push(new THREE.Box3().setFromArray(p.at)); for (const [to, some] of [[at, p.at], [nor, p.nor], [way, p.way]]) for (const v of some) to.push(v); for (const i of p.ix) ix.push(i + from); }
    const once = ix.length; for (let i = 0; i < once; i++) ix.push(ix[i]);   // (twice round, so a run may go on past the start)
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3)); g.setIndex(ix);
    const m = new THREE.Mesh(g, material), view = new THREE.Frustum(), both = new THREE.Matrix4(), seen = new Array(PARTS), start = (k) => (k < PARTS ? starts[k] : once + starts[k - PARTS]);
    // the shortest run of parts that holds every one in view: all but the longest gap
    const inView = (camera) => {
      view.setFromProjectionMatrix(both.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      let last = -1; for (let k = 0; k < PARTS; k++) if ((seen[k] = view.intersectsBox(boxes[k]))) last = k;
      if (last < 0) return g.setDrawRange(0, 0);
      let gap = -1, first = 0, end = 0; last -= PARTS;
      for (let k = 0; k < PARTS; k++) if (seen[k]) { if (k - last > gap) { gap = k - last; first = k; end = last + PARTS; } last = k; }
      g.setDrawRange(starts[first], start(end + 1) - starts[first]);
    };
    m.onBeforeRender = (renderer, scene, camera) => inView(camera);
    m.name = name; m.renderOrder = 9; m.frustumCulled = false;   // (after all that is solid: the land hides most of it)
    m.userData.noCollide = m.userData.noCameraFade = true; m.userData.inView = inView;
    root.add(m);
  };
  build(grove, 'the far grove'); build(canopy, 'the canopy');
}
