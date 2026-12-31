// The Paleshore's stacked pools: what runs, drips and lives on them; and what all five living springs have in common. A part as shore.js `PARTS` has it.
//
// Where the basins lie is shore-land.js `basinsOf`. Here each gets its lip: a round one, scalloped as running water builds it, with curtains of stone, a fringe of
// stalactites and a few thin columns under it. Water stands brimful in every basin and goes over that lip in sheets and threads into whichever lies below.
//
//   Stone      the lips and all that hangs from them, wet and shining, banded in bone, gold, clay and copper green
//   Running    the water on its way down: sheets, threads, drips off the fringe, the rings where it lands, and rills out over the foot that lose themselves in the pan
//   Springs    at every living spring (land.springs), the same signs, so a player learns that this light means still alive: strings of bubbles, a light
//              under the water that swells and sinks, a warm mist over it
//   Life       limpets on the lips, fry of glass in the pools, skippers that sit on the edge. Half of the fry and skippers live out in the brine, by whatever pool the player is near (`roam`)
//
// Costs: 6 draws and up to 31,500 triangles beside it, half the stone from 2.5 m, the springs alone from 4.2 m; nothing allocated once made.
//
// The basins are joined up (`flow`): whatever stirs one is passed on. A jelly wading in one pushes water over its lip, that sets off the basins below, and so on to
// the foot; and where a corrupted bug has walked, the water runs dull for a while, and so does all that is below.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { upload } from './batch.js';
import { CELL, HALF, N, noise, rng, smooth } from './jungle-land.js';
import { livingMesh } from './jungle-plants.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './shore-horizon.js';
import { BRIM, outOf } from './shore-land.js';
import { CALM } from './shore-river.js';

const TAU = Math.PI * 2, MOST = 32;            // (MOST: basins, for the shaders)
const STEP = 0.022;                             // m from one point of a lip to the next
const GONE = 4.2, PLAIN = 2.5;                  // m from the camera to the mound's middle: further than this none of it is drawn, or only half as finely
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// --- the lips. For each basin, every point of its rim that shows: { x, z, ox, oz (the way out over it), s (how far along, m), y, drop (to whatever lies below), into (which basin that is, -1 the ground) }
function lipsOf(land, basins, random) {
  const n1 = noise(random), under = (x, z, i) => { for (let j = 0; j < basins.length; j++) if (j !== i && outOf(basins[j], x, z) < 0) return j; return -1; };
  return basins.map((b, i) => {
    let round = 0, was = null; for (let k = 0; k <= 60; k++) { const a = k / 60 * TAU, r = b.edge(a), p = [Math.cos(a) * r, Math.sin(a) * r]; if (was) round += Math.hypot(p[0] - was[0], p[1] - was[1]); was = p; }
    const many = Math.round(round / STEP), lobes = Math.round(round / 0.1), own = random() * 9, at = (k) => { const a = k / many * TAU, r = b.edge(a) + 0.022 * (Math.abs(Math.sin(a * lobes / 2 + own + 1.3 * Math.sin(a * 2 + own))) ** 0.7 - 0.62) + 0.006 * n1(k / 2.3, own + i * 7); return [b.x + Math.cos(a) * r, b.z + Math.sin(a) * r]; };
    return Array.from({ length: many }, (_, k) => {
      const [x, z] = at(k), [ax, az] = at(k - 1), [bx, bz] = at(k + 1), l = Math.hypot(bx - ax, bz - az) || 1, ox = (bz - az) / l, oz = -(bx - ax) / l, u = x + ox * 0.024, v = z + oz * 0.024, hid = under(u, v, i);
      const X = x + ox * 0.066, Z = z + oz * 0.066, into = under(X, Z, i), low = into >= 0 ? basins[into].y - BRIM : land.at(X, Z), drop = b.y - low;
      return { x, z, ox, oz, s: k * round / many, y: b.y + 0.004 * n1(k / 1.7 + 40, i * 3.3), drop: hid >= 0 && hid < i ? 0 : drop, into, k };
    });
  });
}
// a lip's points, taken in runs without a gap: [[p, p, ...], ...]; and each run's `whole`, which goes on at both ends into the stone or ground that hides the rest
function runsOf(lip) {
  const on = (p) => p.drop > 0.014, n = lip.length, start = lip.findIndex((p, k) => !on(p) && on(lip[(k + 1) % n])); if (start < 0) { const all = [...lip, { ...lip[0], s: lip[n - 1].s + STEP }]; all.whole = all; return on(lip[0]) ? [all] : []; }
  const out = []; let run = null; for (let q = 1; q <= n; q++) { const p = lip[(start + q) % n]; if (on(p)) (run ||= (out.push([]), out[out.length - 1])).push({ ...p, s: q * STEP, cave: 0, bulge: 0 }); else run = null; }
  for (const r of out) { const on = (end, by) => [1, 2, 3].map((m) => ({ ...lip[(end.k + by * m + n) % n], s: end.s + by * m * STEP, drop: Math.max(end.drop, 0.03), into: end.into, cave: 0, bulge: 0 })); r.whole = [...on(r[0], -1).reverse(), ...r, ...on(r[r.length - 1], 1)]; }
  return out.filter((r) => r.length > 3);
}
// where a run is, s m along it
const ALONG = ['x', 'z', 'ox', 'oz', 'y', 'drop', 'cave', 'bulge'];
const along = (run, s, to = {}) => { const f = clamp((s - run[0].s) / STEP, 0, run.length - 1.001), k = f | 0, u = f - k, a = run[k], b = run[k + 1]; for (const n of ALONG) to[n] = a[n] + (b[n] - a[n]) * u; return to; };

// --- the stone. aStone: how far down it is (0 at its nose, 1 at its foot, below 0 over the crest), how much water runs over it (below 0: it hangs free), which basin's
// and, as the fraction, how far out its fold stands, how far along its lip (m)
const CREST = [[-0.056, -0.0102], [-0.011, 0.0005], [0.002, 0.0045], [0.017, 0.0015], [0.033, -0.008], [0.027, -0.018]], LAST = CREST.length - 1;
function carveStone(land, runs, outlets, random) {
  const at = [], of = [], fine = [], plain = [], n1 = noise(random), n2 = noise(random), tips = [];
  const put = (x, y, z, ...a) => { at.push(x, y, z); of.push(...a); return at.length / 3 - 1; }, quad = (list, a, b, c, d) => list.push(a, b, c, c, b, d);
  // something hung from (x, y, z): rings [how far down (m), how thick (m)], leaning a little its own way
  const hang = (x, y, z, rings, sides, i, s, far) => {
    const lx = (random() - 0.5) * 0.12, lz = (random() - 0.5) * 0.12, from = at.length / 3, a0 = random() * TAU, long = rings[rings.length - 1][0];
    rings.forEach(([d, r]) => { for (let k = 0; k <= sides; k++) { const a = a0 + k / sides * TAU; put(x + lx * d + Math.cos(a) * r, y - d, z + lz * d + Math.sin(a) * r, 0.1 + 0.9 * d / long, -0.3, i + 0.95, s + k * 0.004); } });
    for (let q = 0; q < rings.length - 1; q++) for (let k = 0; k < sides; k++) { const a = from + q * (sides + 1) + k; for (const l of far ? [fine, plain] : [fine]) { if (rings[q + 1][1] > 1e-4) quad(l, a, a + 1, a + sides + 1, a + sides + 2); else l.push(a, a + 1, a + sides + 1); } }
    return [x + lx * long, y - long, z + lz * long];
  };
  for (const { i, run: seen } of runs) {
    const run = seen.whole, shut = run === seen, from = at.length / 3, many = run.length, rows = LAST + (run.some((p) => p.drop > 0.05) ? 3 : 2), wide = rows + 1;
    run.forEach((p, k) => {
      const end = shut ? 1 : Math.sqrt(1 - (1 - Math.min(1, Math.min(k, many - 1 - k) / 3)) ** 2);      // (its end is round, and shut)
      const soft = Math.min(1, p.drop / 0.05) * (shut ? 1 : smooth(-0.5, 2.5, Math.min(k, many - 1 - k))), wet = outlets.reduce((m, o) => (o.i === i ? Math.max(m, smooth(o.half + 0.035, o.half * 0.5, Math.abs(o.s - p.s))) : m), 0);
      const fold = 0.5 + 0.5 * Math.sin(p.s * 160 + 7 * n1(p.s / 0.08, i * 5.1)), cave = smooth(0.02, 0.3, n1(p.s / 0.12 + 9, i * 3.7)) * smooth(0.045, 0.08, p.drop), bulge = 0.012 * n2(p.s / 0.06, i * 2.9), foot = -(Math.max(p.drop, run.slice(Math.max(0, k - 3), k + 4).reduce((m, q) => m + q.drop, 0) / Math.min(7, k + 4, many - k + 3)) + 0.012), broad = 0.75 + 0.9 * n1(p.s / 0.13 + 5, i * 6.1), sink = shut ? 0 : 0.016 * smooth(4.5, 0, Math.min(k, many - 1 - k)); p.cave = cave; p.bulge = bulge;
      const falls = p.into < 0 ? Math.min(...[0.05, 0.075, 0.1].map((d) => land.at(p.x + p.ox * d, p.z + p.oz * d))) - p.y - 0.012 : 0, base = Math.min(foot, Math.max(falls, foot - 0.08));      // (its foot stands in the ground under it, however that slopes; where a lip ends it goes down into the stone)
      for (let r = 0; r <= rows; r++) {
        let e, y, t; if (r <= LAST) { [e, y] = CREST[r]; if (r === 1 || r === 2) e *= broad; e *= r > 2 ? 0.55 + 0.45 * soft : 1; y = y > 0 ? y * soft : y * (r ? soft : 1); t = r < 3 ? (r - 3) * 0.1 : (r - 2) * 0.05; }
        else { const u = (r - LAST) / (rows - LAST); t = 0.15 + 0.85 * u; y = -0.019 * soft + (base + 0.019 * soft) * u; e = 0.012 + (0.016 * (fold - 0.4) + bulge) * smooth(0, 0.35, u) - 0.03 * cave * Math.sin(Math.PI * Math.min(1, u * 1.1)) + 0.036 * u ** 2; }
        let x = p.x + p.ox * e, z = p.z + p.oz * e; if (r > 3) { const buried = () => land.at(x, z) > p.y + y - 0.002, X = x, Z = z; for (let q = 0; q < 12 && buried(); q++) { x += p.ox * 0.0035; z += p.oz * 0.0035; } if (buried()) { x = X; z = Z; } }      // (never behind the ground it covers; and where that only rises, it ends in it)
        if (end < 1) { const X = p.x + p.ox * 0.004, Z = p.z + p.oz * 0.004; x = X + (x - X) * end; z = Z + (z - Z) * end; y = -0.012 + (y + 0.012) * end; }
        put(x, p.y + y - sink, z, t, wet, i + 0.05 + 0.9 * (r > 3 ? fold : 1), p.s);
      }
      if (k) for (let r = 0; r < rows; r++) quad(fine, from + k * wide + r, from + (k - 1) * wide + r, from + k * wide + r + 1, from + (k - 1) * wide + r + 1);
      if (k % 2 === 0 && k) for (const [r, q] of [[0, 2], [2, 4], [4, LAST + 1], [LAST + 1, rows]]) quad(plain, from + k * wide + r, from + (k - 2) * wide + r, from + k * wide + q, from + (k - 2) * wide + q);
    });
    // its fringe, and here and there a column where one has come all the way down
    const long = seen[seen.length - 1].s - seen[0].s;
    for (let s = 0.02 * random(); s < long; s += 0.012 + 0.055 * random() ** 1.5 * (1.3 - smooth(-0.3, 0.3, n2(s / 0.09, i * 4.3)))) {
      const p = along(seen, seen[0].s + s), e = 0.024 + 0.007 * random(), x = p.x + p.ox * e, z = p.z + p.oz * e; if (p.drop < 0.035) continue;
      if (p.drop > 0.05 && s > 0.04 && s < long - 0.04 && random() < 0.07 + 0.1 * p.cave) { const r = 0.0055 + 0.006 * random(), d = p.drop - 0.008; hang(x - p.ox * 0.007, p.y - 0.003, z - p.oz * 0.007, [[0, r * 1.2], [d * 0.16, r * 1.1], [d * 0.48, r * (0.7 + 0.3 * random())], [d * 0.8, r * 1.2], [d + 0.008, r * 2.4]], 6, i, s, true); s += 0.02; continue; }
      const l = Math.min(p.drop - 0.012, (0.016 + 0.07 * random() ** 2) * (0.7 + 0.5 * p.cave)), r = 0.0034 + 0.05 * l * (0.6 + 0.8 * random()); if (l < 0.01) continue;
      const tip = hang(x, p.y - 0.011, z, [[0, r * 1.25], [l * 0.42, r * 0.62], [l, 0]], 4, i, s, l > 0.034); if (l > 0.026) tips.push({ x: tip[0], y: tip[1], z: tip[2], i, foot: p.y - p.drop });
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aStone', new THREE.Float32BufferAttribute(of, 4)); g.setIndex(fine); g.computeVertexNormals(); g.setIndex([...fine, ...plain]);
  return { g, fine: fine.length, plain: plain.length, tips };
}

// where water goes over a lip: { i (which basin's), s, half (of its width, m), into, run }. A broad sheet for each run of a lip that is long enough, and threads between
function outletsOf(runs, random) {
  const out = [];
  for (const { i, run } of runs) {
    const s0 = run[0].s + 0.03, s1 = run[run.length - 1].s - 0.03, best = run.filter((p) => p.s > s0 + 0.03 && p.s < s1 - 0.03 && p.drop > 0.03).sort((a, b) => b.drop + 0.04 * (b.into >= 0) - a.drop - 0.04 * (a.into >= 0))[0], own = [];
    if (best && s1 - s0 > 0.14) own.push({ i, run, s: best.s, half: 0.024 + 0.022 * random() });
    for (let s = s0 + 0.05 * random(); s < s1; s += 0.06 + 0.13 * random()) { const p = run[clamp(Math.round((s - run[0].s) / STEP), 0, run.length - 1)]; if (p.drop > 0.03 && own.every((o) => Math.abs(o.s - s) > o.half + 0.03)) own.push({ i, run, s, half: 0.0055 + 0.0065 * random() }); }
    const lands = (s) => run[clamp(Math.round((s - run[0].s) / STEP), 0, run.length - 1)].into; for (const o of own) o.into = lands(o.s);
    // (into every basin it hangs over, some: so whatever stirs one goes on down)
    for (const to of new Set(run.map((p) => p.into))) { const over = run.filter((p) => p.into === to && p.drop > 0.02); if (to >= 0 && over.length > 1 && !own.some((o) => o.into === to)) own.push({ i, run, s: over[over.length >> 1].s, half: 0.006 + 0.005 * random(), into: to }); }
    out.push(...own);
  }
  return out;
}

const POOL = /* glsl */`uniform vec2 uPool[${MOST}];      // each basin: how much more than usual runs over its lip, how dull a bug has left it`;
const STONE_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aStone; varying vec4 vStone; varying vec3 vAt, vN;
void main() {
  vAt = position; vN = normal; vStone = aStone;
  vec4 mvPosition = viewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const STONE_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
${POOL}
uniform sampler2D uPaint; uniform vec3 uSaltA, uSaltB, uBone, uGold, uClay, uCopper; uniform float uMineral, uShine, uThin;
varying vec4 vStone; varying vec3 vAt, vN;
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vAt.xz, m = onMap(p); vec3 eye = cameraPosition - vAt, n = normalize(vN), v = normalize(eye); if (dot(n, v) < -0.2) n = -n; float far = length(eye); if (far < 0.34 && smoothstep(0.14, 0.34, far) < fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.00584))))) discard;      // (right at the lens it thins out)
  float px = length(fwidth(vAt));
  float which = floor(vStone.z), fold = fract(vStone.z), hung = step(vStone.y, -0.01), t = max(0.0, vStone.x), over = max(0.0, -vStone.x), runs = abs(vStone.y), s = vStone.w + which * 1.7; vec2 pool = uPool[int(which)]; vec4 w = texture2D(uWeave, m), ground = texture2D(uGlowMap, m); float dark = texture2D(uPaint, m).g;
  // how it is built: thin layers one over another, streaked down it by what the water carried
  vec4 broad = texture2D(uNoise, vec2(s * 0.9, vAt.y * 0.8)), streak = texture2D(uNoise, vec2(s * 5.2, vAt.y * 0.55 + 0.3)), grain = texture2D(uNoise, vec2(s * 17.0, vAt.y * 13.0 + p.x * 9.0));
  streak = mix(streak, texture2D(uNoise, vec2(s * 0.8 + 0.37, over * 2.6 + which * 0.31)), smoothstep(0.08, 0.0, t));      // (over the crest its bands run along it, one for each time it has grown)
  float layer = fract((vAt.y - over * 0.33) * 92.0 + 2.6 * broad.g + 0.7 * grain.r), seam = smoothstep(0.0, 0.22, layer) * smoothstep(1.0, 0.7, layer) * smoothstep(0.008, 0.002, px), crest = smoothstep(0.12, 0.0, t);
  vec3 hue = mix(uBone, uGold, smoothstep(0.42, 0.66, streak.r + 0.3 * smoothstep(0.05, 0.4, t) - 0.05) * mix(1.0, 0.7, crest)); hue = mix(hue, uClay, smoothstep(0.5, 0.68, streak.g * 0.6 + broad.r * 0.4 + 0.16 * t) * smoothstep(0.03, 0.2, t));
  hue = mix(hue, uCopper, clamp((1.0 - hung) * max(runs * (0.25 + 0.9 * streak.b) * smoothstep(-0.02, 0.1, vStone.x), 0.9 * smoothstep(0.7, 1.0, t + 0.3 * (streak.a - 0.5))), 0.0, 1.0));
  float inside = smoothstep(0.1, 0.24, over); hue = mix(hue, uCopper, 0.75 * inside);      // (inside, where it goes down under the water)
  vec3 col = mix(uSaltA, uSaltB, clamp(0.5 + 0.7 * (grain.g - 0.5) + 0.3 * (streak.b - 0.5) + 0.5 * crest + 0.25 * hung + 0.13 * (seam - 0.5), 0.0, 1.0)) * pow(hue, vec3(uMineral * (1.0 + 0.35 * crest)));
  col = mix(col, col * vec3(0.6, 0.55, 0.57), 0.7 * pool.y);
  // the lip is crimped and pitted
  vec3 side = normalize(vec3(n.z, 0.0, -n.x) + 1e-4); vec4 pit = texture2D(uNoise, vec2(s * 7.0, vAt.y * 9.0 + over * 2.2)); float lip = smoothstep(0.42, 0.05, abs(vStone.x + 0.02)) * (1.0 - hung) * smoothstep(0.012, 0.003, px); col *= 1.0 - 0.4 * lip * smoothstep(0.52, 0.36, pit.g);
  // a film of water always runs down it, always as fast; it stands thicker while the basin is stirred
  vec2 film = texture2D(uNoise, vec2(s * 11.0, vAt.y * 3.6 + uT * 0.24)).gb - 0.5, film2 = texture2D(uNoise, vec2(s * 27.0, vAt.y * 9.0 + uT * 0.3)).gb - 0.5;
  vec3 wet = normalize(n + (side * (film.x + film2.x * 0.7) + vec3(0.0, film.y + film2.y * 0.5, 0.0)) * (0.5 + 0.25 * pool.x)); n = normalize(n + side * (2.2 * lip * (pit.r - 0.5) + (grain.b - 0.5) * 0.35) + vec3(0.0, (layer - 0.5) * 0.3 * smoothstep(0.008, 0.002, px), 0.0));
  // what light gets to it. It is dark up under the lip, behind the fringe
  float under = mix(mix(0.26, 0.62, hung), 1.0, max(smoothstep(0.1, 0.0, t), smoothstep(0.12, 0.7, t))) * mix(0.55, 1.0, max(fold, smoothstep(0.12, 0.05, t))); vec3 L = (mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.35 * dark) + uMoon * max(0.0, dot(n, uMoonDir) * 0.85 + 0.15) * (1.0 - 0.9 * dark)) * under + ground.rgb * 2.2 * uEmit;
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x); j /= sqrt(dj + 1e-6); L += uJellyColor * glow * (0.3 + 0.7 * max(0.0, dot(j, n)));
  col *= L * (1.0 + 0.55 * smoothstep(0.13, 0.03, t) * (1.0 - hung) + 0.35 * hung) * (1.0 - 0.68 * inside);      // (wet and pale, what stands out catches what light there is)
  // thin stone lets light through: the pool's own, behind the lip and down the fringe
  float swell = 0.65 + 0.35 * sin(uT * 0.55 + which * 1.9); col += pow(uCopper, vec3(1.6)) * mix(uSaltB, vec3(0.4), 0.3) * uThin * uEmit * swell * (1.0 - 0.8 * pool.y) * (1.0 - inside) * (0.12 * crest + exp(-t * 7.0) * 0.2 + 0.35 * hung * t + 0.35 * pool.x * exp(-t * 3.0));
  float facing = max(0.0, dot(wet, v)), glance = 0.05 + 0.95 * pow(1.0 - facing, 4.0), shine = uShine * (0.55 + 0.45 * runs + 0.4 * crest) * (1.0 - 0.7 * inside) * under * (1.0 - 0.6 * pool.y);
  vec3 r = reflect(-v, wet); r.y = abs(r.y); col += mix(uAirLow, uAirHigh, r.y) * glance * shine * 0.9;
  col += (uMoon * (1.0 - 0.85 * dark) * pow(max(0.0, dot(wet, normalize(v + uMoonDir))), 42.0) * 0.85 + uJellyColor * min(glow, 1.4) * pow(max(0.0, dot(wet, normalize(v + j))), 36.0) * 0.8) * shine;
  col += uPulse * uEmit * w.r * (0.05 + 0.3 * seam * runs);
  col = mix(col, col * vec3(0.62, 0.56, 0.55), 0.8 * w.b) + uCorrupt * uBlight * w.b * w.b * 0.5 * smoothstep(0.6, 0.72, grain.b * 0.6 + streak.g * 0.4); keeps = w.b * w.b * 1.6;
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, 0.1, ground.a));
  gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// --- the water on its way down. aFlow: how far across (m), how many seconds since it left (a drip: when in its round), side to side -1..1, and what it is:
// 0 a sheet, 1 a thread, 2 rings where one lands, 3 a rill over the salt, 4 a drip, 5 the ring it makes, 6 a pool's skin. aOf: which basin's, how far along (a rill) or down (a fall) 0..1, and a number of its own
function runWater(land, outlets, tips, place, random) {
  const { basins } = place;
  const at = [], flow = [], of = [], ix = [], falls = [], put = (x, y, z, f, o) => { at.push(x, y, z); flow.push(...f); of.push(...o); return at.length / 3 - 1; };
  const grid = (nu, nv, f) => { const from = at.length / 3; for (let u = 0; u <= nu; u++) for (let v = 0; v <= nv; v++) put(...f(u, v / nv * 2 - 1)); for (let u = 1; u <= nu; u++) for (let v = 1; v <= nv; v++) { const k = from + u * (nv + 1) + v; ix.push(k, k - 1, k - nv - 1, k - 1, k - nv - 2, k - nv - 1); } };
  const flat = (x, y, z, r, kind, i, own, time = 0) => { const k = at.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) put(x + a * r, own < 10 ? y : Math.min(y, land.at(x + a * r, z + b * r) + 0.006), z + b * r, [a, time, b, kind], [i, r, own]); ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); };
  // (on the pool, up over the lip and round its nose; then it lets go)
  const OVER = [[-0.07, -0.0025, -0.34], [-0.028, -0.0015, -0.17], [-0.01, 0.0035, -0.08], [0.002, 0.0075, -0.03], [0.018, 0.0048, 0], [0.0355, -0.006, 0.04]], DOWN = 6;
  outlets.forEach((o, q) => {
    const { run, i } = o, own = random() * 7, wide = o.half > 0.02, reach = o.half * (wide ? 1.35 : 1.7) + 0.003, mid = along(run, o.s), pool = basins[o.into], low = pool ? pool.y - BRIM : mid.y - mid.drop;      // (low: what it falls to. Not from `drop` where that is a basin: between two points of a lip over two basins that is neither's)
    grid(OVER.length - 1 + DOWN, wide ? 6 : 2, (u, v) => {
      const p = along(run, o.s + v * reach); let e, y, time, down = 0;
      if (u < OVER.length) { let d; [e, d, time] = OVER[u]; y = p.y + d; } else { down = (u - OVER.length + 1) / DOWN; const top = p.y - 0.008, stone = (d) => 0.026 + p.bulge * smooth(0, 0.35, d) + 0.036 * d * d, out = (d) => Math.max(0.0355 + (wide ? 0.022 : 0.028) * Math.sqrt(d) + (wide ? 0.004 * Math.sin(v * 5 + own) * d : 0), stone(d)), under = (d) => { const x = p.x + p.ox * d, z = p.z + p.oz * d; return pool && outOf(pool, x, z) < 0.012 ? low : land.at(x, z); }, foot = Math.min(under(out(1)), under(out(1) * 1.25)) + 0.002; e = out(down); y = top + (foot - top) * down;      // (every strand of it down to what is under that strand, and never into the stone it hangs before)
        time = 0.04 + Math.sqrt(Math.max(0, top - y) * 2 / 5.5); }
      return [p.x + p.ox * e, y, p.z + p.oz * e, [v * reach + own, time, v, wide ? 0 : 1], [i, down, own]];
    });
    const x = mid.x + mid.ox * 0.063, z = mid.z + mid.oz * 0.063, y = low, room = pool ? 0.012 - outOf(pool, x, z) : 9;      // (its rings stay inside the basin)
    falls.push({ i, into: o.into, x, z, half: o.half, y, lip: [mid.x, mid.y, mid.z], ox: mid.ox, oz: mid.oz });
    flat(x, y + (o.into < 0 ? 0.006 : 0.0015), z, Math.min(room, 0.045 + o.half * 1.6), 2, i, own + (o.into < 0 ? 10 : 0));
  });
  // drips: each hangs a while at its tip, lets go, and makes a ring
  for (const t of tips) { const own = random(), high = t.y - t.foot; for (const a of [-1, 1]) for (const b of [-1, 1]) put(t.x, t.y, t.z, [a, own, b, 4], [t.i, high, 1.6 + 4 * random() * own]); const k = at.length / 3 - 4, T = of[k * 3 + 2]; for (let q = 1; q < 4; q++) of[(k + q) * 3 + 2] = T; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); flat(t.x, t.foot + 0.002, t.z, 0.026, 5, t.i, T, own); of[(at.length / 3 - 1) * 3 + 1] = high; for (let q = 2; q < 5; q++) of[(at.length / 3 - q) * 3 + 1] = high; }
  // over each pool, a skin that shows only when it is stirred, or a bug has been in it
  basins.forEach((b, i) => { const own = random() * 7, mid = put(b.x, b.y - BRIM + 0.0012, b.z, [0, 0, 0, 6], [i, b.r, own]); for (let k = 0; k <= 22; k++) { const a = k / 22 * TAU, r = b.edge(a) - 0.012; put(b.x + Math.cos(a) * r, b.y - BRIM + 0.0012, b.z + Math.sin(a) * r, [0, 0, 1, 6], [i, b.r, own]); if (k) ix.push(mid, mid + k + 1, mid + k); } });
  // rills: from where the most of it comes down on the ground, on down the way it falls, thinner and thinner. The first faces the middle of the shore
  const way = (f) => Math.cos(Math.atan2(f.z - place.z, f.x - place.x) - place.a), from = falls.filter((f) => f.into < 0 && f.half > 0.008).sort((a, b) => b.half * 8 + way(b) - a.half * 8 - way(a)), rills = [];
  for (const f of from) {
    if (rills.length > 3 || rills.some((r) => Math.hypot(r[0].x - f.x, r[0].z - f.z) < 0.3)) continue;
    const line = [], long = 0.45 + 0.5 * random(); let { x, z } = f, dx = f.ox, dz = f.oz;
    for (let s = 0; s < long; s += 0.028) {
      line.push({ x, z, s, long }); const q = 0.05, gx = land.at(x - q, z) - land.at(x + q, z), gz = land.at(x, z - q) - land.at(x, z + q); dx = dx * 0.86 + gx * 2.2 + 0.05 * (random() - 0.5); dz = dz * 0.86 + gz * 2.2 + 0.05 * (random() - 0.5); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; x += dx * 0.028; z += dz * 0.028;
      if (Math.max(Math.abs(x), Math.abs(z)) > 3.5 || (s > 0.1 && land.level(x, z) > -1)) break;
    }
    if (line.length < 8) continue; rills.push(line); const own = random() * 7;
    grid(line.length - 1, 4, (u, v) => { const p = line[u], a = line[Math.max(0, u - 1)], b = line[Math.min(line.length - 1, u + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, h = (0.062 * (1 - 0.5 * u / line.length) + 0.012 * Math.sin(u * 0.7 + own)) * v, X = p.x - (b.z - a.z) / l * h, Z = p.z + (b.x - a.x) / l * h; return [X, land.at(X, Z) + 0.0045, Z, [h + own, u * 0.028 / 0.11, v, 3], [f.i, u / (line.length - 1), own]]; });
  }
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(at, 3)); g.setAttribute('aFlow', f(flow, 4)); g.setAttribute('aOf', f(of, 3)); g.setIndex(ix);
  return { g, falls, rills };
}
const WATER_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aFlow; attribute vec3 aOf; varying vec4 vFlow; varying vec3 vOf, vW; varying vec2 vPool; varying float vAir;
${SHARED}
${POOL}
void main() {
  vec3 p = position; vFlow = aFlow; vOf = aOf; vPool = uPool[int(aOf.x + 0.5)]; vec4 mvPosition;
  float round_ = fract(uT / aOf.z + aFlow.y), hangs = 0.72, falls = sqrt(aOf.y * 0.36) / max(aOf.z, 0.1);      // (a drip: how far through its round, how much of that it hangs, how long it falls)
  if (aFlow.w > 3.5 && aFlow.w < 4.5) {
    float u = clamp((round_ - hangs) / falls, 0.0, 1.0); p.y -= aOf.y * u * u; mvPosition = viewMatrix * vec4(p, 1.0);
    float big = 0.0032 * smoothstep(0.1, hangs, round_) * step(round_, hangs + falls); mvPosition.xy += vec2(aFlow.x * (1.0 - 0.3 * step(0.01, u)), aFlow.z * (1.0 + 1.6 * u)) * big;
  } else mvPosition = viewMatrix * vec4(p, 1.0);
  if (aFlow.w > 4.5 && aFlow.w < 5.5) vFlow.y = (round_ - hangs - falls) * aOf.z;      // (s since it fell in)
  if (aFlow.w > 5.5 && max(vPool.x, vPool.y) < 0.02) mvPosition.xyz = vec3(0.0);
  vW = p; vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const WATER_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vFlow; varying vec3 vOf, vW; varying vec2 vPool; varying float vAir;
uniform float uBent;
${SHARED}
${CALM}
${SKY}
uniform vec3 uShoal, uFoam, uAlive, uCopper;
float ropes(vec2 p) { return texture2D(uNoise, p * vec2(3.4, 0.9)).r * 0.55 + texture2D(uNoise, p * vec2(9.0, 1.7) + 0.3).g * 0.45; }
void main() {
  #include <logdepthbuf_fragment>
  float kind = vFlow.w, near = distance(vW, uJ), side = abs(vFlow.z), more = vPool.x, dull = vPool.y, calm = calmAt(vW), cover = 0.0; vec3 v = normalize(cameraPosition - vW), c = vec3(0.0);
  vec3 light = uSky * 0.5 + uMoon * 0.5 + uJellyColor * uJellyLight / (near * near + uJellySoft.x + 0.002); vec4 w = texture2D(uWeave, onMap(vW.xz)); vec3 alive = mix(uAlive, uAlive * uCopper * 1.2, 0.4) * uEmit * (1.0 - 0.8 * max(w.b, dull));
  vec3 body = mix(uShoal, uShoal * uCopper * 1.3, 0.55);
  if (kind < 1.5) {
    float down = vOf.y, thread = kind, fast = vFlow.y - uT * 0.85; vec2 q = vec2(vFlow.x, fast); float h = ropes(q), hx = ropes(q + vec2(0.004, 0.0)) - h, hy = ropes(q + vec2(0.0, 0.02)) - h;
    vec2 along = normalize(cross(vec3(0.0, 1.0, 0.0), v).xz + 1e-5); vec3 across = vec3(along.x, 0.0, along.y), n = normalize(v * 0.8 + vec3(0.0, 0.5 * (1.0 - down), 0.0) - across * (hx * 22.0 + vFlow.z * 0.6) + vec3(0.0, hy * 9.0, 0.0));
    // (at rest the middle of it runs; when its basin is stirred it runs out to its edges, and no faster: uT times a speed that changes would run it backward as that drops)
    float wide = mix(0.62, 1.0, min(1.0, more)), edge = smoothstep(wide, wide - 0.32, side + 0.55 * (h - 0.5) * (1.0 - 0.5 * thread)), rope = smoothstep(0.4 - 0.16 * min(1.0, more), 0.64 - 0.16 * min(1.0, more), h), glance = 0.04 + 0.96 * pow(1.0 - max(0.0, dot(n, v)), 3.0);
    float air = smoothstep(0.02, 0.8, down) * smoothstep(0.5 - 0.14 * down, 0.7 - 0.14 * down, h);
    c = body * light * (0.5 + 0.55 * rope) + mix(uAirLow, uAirHigh, 0.3) * glance * 0.45; c = mix(c, uFoam * light * 0.95, air * 0.75);
    c += uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 28.0) * calm + uJellyColor * min(1.5, uJellyLight / (near * near + 0.01)) * pow(max(0.0, dot(n, normalize(v + normalize(uJ + vec3(0.0, 0.07, 0.0) - vW)))), 24.0) * 0.3;
    c += alive * (0.02 + 0.07 * rope * rope + 0.4 * w.r + 0.2 * min(1.0, more) * rope) * (0.3 + 0.7 * down);
    cover = edge * (vFlow.y < 0.0 ? mix(0.12, 0.62, rope) * smoothstep(-0.34, -0.1, vFlow.y) : mix(mix(0.5, 0.75, thread), 1.0, rope)) * mix(1.0, smoothstep(0.34, 0.5, h + 0.12 * min(1.0, more)), down * (1.0 - thread) * 0.8) * smoothstep(1.04, 0.84, down + 0.24 * (h - 0.5));
  } else if (kind > 5.5) {
    // stirred, it shivers out to its lip; and where a bug has been it is a dull scum, that breaks up and clears
    float torn = texture2D(uNoise, vW.xz * 5.0 + uT * 0.013).r * 0.6 + texture2D(uNoise, vW.xz * 13.0 - uT * 0.02).g * 0.4, run = sin(side * vOf.y * 170.0 - uT * 11.0 + torn * 26.0), scum = smoothstep(0.62 - 0.22 * dull, 0.78 - 0.18 * dull, torn) * dull;
    c = (alive * 0.05 + mix(uAirLow, uMoon, 0.3) * 0.14) * max(0.0, run) * smoothstep(0.35, 0.65, torn) * smoothstep(1.0, 0.8, side) * min(1.0, more) + vec3(0.2, 0.18, 0.17) * (0.5 + torn) * light * scum; cover = 0.75 * scum + 0.35 * dull;
  } else if (kind < 2.5 || kind > 4.5) {
    // rings run out from where it lands; under a sheet they run into one another, and it boils in the middle
    float d = length(vFlow.xz), drip = step(4.5, kind), r = vOf.y, own = vOf.z, torn = texture2D(uNoise, vW.xz * 9.0 + uT * 0.06).g; if (d > 1.0) discard;
    if (drip > 0.5) { float s = vFlow.y; if (s < 0.0) discard; float ring = d * 0.026 - s * 0.045; c = (uFoam * light * 0.35 + alive * 0.2) * exp(-ring * ring * 5e5) * smoothstep(0.55, 0.05, s); cover = 0.0; }
    else {
      float m = d * r, ground = step(9.5, own), gap = texture2D(uNoise, vFlow.xz * 0.22 + vec2(own, uT * 0.05)).b, wave = sin(m * 330.0 - uT * 11.0 + own * 9.0 + (torn + gap) * 7.0) * smoothstep(1.0, 0.3, d) * smoothstep(0.0, 0.2, d) * smoothstep(0.38, 0.62, gap), boil = smoothstep(0.4, 0.1, d + 1.1 * (torn - 0.5) + 0.12 * ground - 0.12 * min(1.0, more)) * smoothstep(0.35, 0.6, texture2D(uNoise, vW.xz * 21.0 - uT * 0.23).b * 0.5 + torn * 0.5);
      c = (mix(uAirLow, uMoon, 0.3) * 0.2 * max(0.0, wave) + alive * (0.05 * max(0.0, wave) + (0.03 + 0.06 * min(1.0, more)) * smoothstep(1.0, 0.1, d + 0.7 * (torn - 0.5)))) * (1.0 - ground) * (0.75 + 0.35 * min(1.0, more)) + uFoam * light * boil * 0.7; cover = boil * 0.55 + 0.22 * max(0.0, -wave) * (1.0 - ground);
    }
  } else if (kind < 3.5) {
    // over the salt it is a skin of water: it darkens what it wets, runs in braids, and gives out
    float u = vOf.y, h = ropes(vec2(vFlow.x * 3.0, (vFlow.y - uT * 0.55) * 2.0)), braid = texture2D(uNoise, vec2(vFlow.x * 7.0, vFlow.y * 0.35)).g, ends = u + 0.5 * (texture2D(uNoise, vW.xz * 4.0).g - 0.5), torn = texture2D(uNoise, vW.xz * 7.0).r - 0.5, wet = smoothstep(0.95, 0.3, side + 0.9 * torn) * smoothstep(1.0, 0.45, ends) * smoothstep(0.0, 0.06, u), runs = wet * smoothstep(0.62, 0.15, side + 1.1 * (braid - 0.5) + 0.7 * torn + 0.4 * u - 0.3 * min(1.0, more));
    float glint = smoothstep(0.55, 0.7, h); vec3 r = reflect(-v, normalize(vec3((h - 0.5) * 0.6, 1.0, (braid - 0.5) * 0.6))); r.y = abs(r.y);
    c = (hazeOf(r) * 0.5 + body * light * 0.3) * runs * (0.35 + 0.65 * pow(1.0 - max(0.0, v.y), 2.0)) + (uFoam * light * 0.4 + alive * (0.03 + 0.3 * w.r + 0.3 * min(1.0, more))) * glint * runs; cover = 0.3 * wet + 0.16 * runs;
  } else {
    vec2 q = vFlow.xz; float d = length(q); if (d > 1.0) discard; vec3 n = normalize(vec3(q, sqrt(1.0 - d * d))); c = body * light * 0.6 + uFoam * (light * 0.5 + 0.1) * smoothstep(0.5, 0.9, dot(n, normalize(vec3(-0.4, 0.7, 0.6)))) + alive * 0.25; cover = 0.55 * smoothstep(1.0, 0.7, d);
  }
  c = mix(c, c * vec3(0.5, 0.46, 0.47), max(w.b, 0.85 * dull)) + uCorrupt * uBlight * w.b * w.b * 0.08;
  gl_FragColor = vec4(mix(c, hazeOf(-v) * max(cover, 0.001), vAir), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= vec4(vec3(kind < 1.5 || kind > 3.5 && kind < 4.5 ? cover : 1.0), cover); gl_FragColor.rgb *= 1.0 - vAir * 0.6;
}`;

// --- the springs. One draw for all five: every quad is one bubble, wisp, or patch of light. aAt: where (on its spring's bed or water); aHow: what it is, how big (m), when in its round 0..1, and how long that is (s)
// 0 the light under the water, 1 a bubble (aHigh: how deep the water is there), 2 a wisp of mist, 3 a mote that rises with it
function feedSprings(land, basins, random) {
  const at = [], how = [], high = [], put = (x, y, z, h, kind, big, when, T) => { at.push(x, y, z); how.push(kind, big, when, T); high.push(h); };
  for (const s of land.springs) {
    let X = s.x, Z = s.z, best = 0; for (let q = 0; q < 160; q++) { const a = q * 2.4, d = 0.022 * Math.sqrt(q), x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d, y = Math.min(land.water(x, z), land.water(x + 0.06, z), land.water(x - 0.06, z), land.water(x, z + 0.06), land.water(x, z - 0.06)) - d * 0.05; if (y > best) { best = y; X = x; Z = z; } }
    const level = land.level(X, Z); if (level < -1) continue; s.eye = { x: X, y: level, z: Z };
    const swell = random(), room = basins.find((b) => outOf(b, X, Z) < 0)?.r ?? 0.34; put(X, level + 0.0012, Z, 0, 0, room, swell, 7.5); put(X, level + 0.0016, Z, 0, 0, room * 0.6, swell + 0.12, 7.5);
    for (let v = 0, vents = 0; v < 60 && vents < 5; v++) { const a = random() * TAU, d = 0.13 * Math.sqrt(random()), x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d, deep = level - land.at(x, z); if (deep < 0.02 || land.level(x, z) !== level) continue; vents++; const T = 1.5 + 1.1 * random(), n = 5 + (random() * 4 | 0); for (let q = 0; q < n; q++) put(x, level, z, deep, 1, 0.0024 + 0.0032 * random() ** 2, (q + 0.35 * random()) / n, T); }
    for (let q = 0; q < 8; q++) { const a = random() * TAU, d = 0.13 * Math.sqrt(random()); put(X + Math.cos(a) * d, level, Z + Math.sin(a) * d, random(), 2, 0.09 + 0.1 * random(), (q + random() * 0.6) / 8, 8 + 4 * random()); }
    for (let q = 0; q < 9; q++) { const a = random() * TAU, d = 0.12 * Math.sqrt(random()); put(X + Math.cos(a) * d, level, Z + Math.sin(a) * d, random(), 3, 0.0035 + 0.003 * random(), random(), 5 + 5 * random()); }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
  g.setAttribute('aAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 3)); g.setAttribute('aHow', new THREE.InstancedBufferAttribute(new Float32Array(how), 4)); g.setAttribute('aHigh', new THREE.InstancedBufferAttribute(new Float32Array(high), 1)); g.instanceCount = high.length;
  return g;
}
const SPRING_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec3 aAt; attribute vec4 aHow; attribute float aHigh; varying vec2 vQ; varying vec4 vHow; varying float vOn, vAir; varying vec3 vW;
${SHARED}
void main() {
  float kind = aHow.x, u = fract(uT / aHow.w + aHow.z), big = aHow.y, stirred = exp(-4.0 * distance(aAt, uJ)); vec3 p = aAt; vec2 q = position.xy; vec4 mvPosition; vQ = q; vHow = vec4(kind, u, aHow.z, aHigh); vOn = 1.0;
  if (kind < 0.5) { p.xz += q * big; vOn = 0.55 + 0.45 * sin(u * 6.2832) + 0.5 * stirred; mvPosition = viewMatrix * vec4(p, 1.0); }
  else if (kind < 1.5) {
    // up from the bed on a string that sways; at the top it sits a moment, a dome on the water, and is gone
    float up = min(1.0, u / 0.66); p.xz += vec2(sin(up * 7.0 + uT * 1.1 + aHow.z * 4.0), cos(up * 6.0 + uT * 0.9)) * 0.0045 * up; p.y += -aHigh * (1.0 - up) + 0.001; big *= (0.55 + 0.45 * up) * (1.0 + 0.5 * stirred) * (1.0 + 0.35 * smoothstep(0.66, 0.9, u)); vOn = smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.93, u); vHow.y = up;
    mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xy += q * big;
  } else if (kind < 2.5) {
    p += vec3(sin(uT * 0.23 + aHow.z * 20.0) * 0.05 * u, 0.02 + (0.16 + 0.16 * aHigh) * u, cos(uT * 0.19 + aHow.z * 31.0) * 0.05 * u); big *= 0.6 + 0.9 * u; vOn = smoothstep(0.0, 0.25, u) * smoothstep(1.0, 0.45, u);
    // (what would hang between the camera and the jelly stays thin)
    vec3 eye = cameraPosition - uJ; float along = clamp(dot(p - uJ, eye) / dot(eye, eye), 0.0, 1.0); vOn *= mix(1.0, smoothstep(0.08, 0.3, distance(p, uJ + eye * along)), smoothstep(0.02, 0.12, along)) * smoothstep(0.15, 0.5, distance(p, cameraPosition));
    mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xy += q * big * vec2(1.0, 0.8);
  } else {
    p += vec3(sin(u * 9.0 + aHow.z * 40.0) * 0.02, 0.01 + (0.1 + 0.2 * aHigh) * u, cos(u * 7.0 + aHow.z * 23.0) * 0.02); vOn = smoothstep(0.0, 0.15, u) * smoothstep(1.0, 0.5, u); mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xy += q * big;
  }
  vW = p; vAir = hazeAt(-mvPosition.z); if (-mvPosition.z > 4.4) mvPosition.xyz = vec3(0.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const SPRING_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying vec4 vHow; varying float vOn, vAir; varying vec3 vW; uniform vec3 uSpring, uSpringWarm;
${SHARED}
void main() {
  #include <logdepthbuf_fragment>
  float kind = vHow.x, d = length(vQ), cover = 0.0; if (d > 1.0) discard; vec3 c; vec4 w = texture2D(uWeave, onMap(vW.xz)); float well = 1.0 - 0.85 * w.b;
  if (kind < 0.5) {      // clouds of it, moving slowly, thickest over the vent; no edge anywhere
    vec2 p = vW.xz; float a = texture2D(uNoise, p * 2.7 + uT * vec2(0.011, -0.008)).r, b = texture2D(uNoise, p * 6.1 - uT * vec2(0.013, 0.01)).g, k = smoothstep(1.0, 0.0, d + 0.7 * (a - 0.5)); k *= k * (0.5 + 1.1 * smoothstep(0.35, 0.7, b * 0.6 + a * 0.4));
    c = mix(uSpring, uSpringWarm, smoothstep(0.75, 0.1, d + 0.4 * (b - 0.5)) * 0.65) * k * 1.7 * vOn * uEmit * well;
  } else if (kind < 1.5) {
    vec3 n = vec3(vQ, sqrt(1.0 - d * d)); float rim = smoothstep(0.55, 0.95, d) * smoothstep(1.0, 0.92, d), spot = smoothstep(0.86, 0.97, dot(n, normalize(vec3(-0.45, 0.6, 0.66))));
    c = (mix(uSpring, vec3(0.8, 0.9, 0.95), 0.45) * (0.14 + rim * 0.9 + spot * 1.5)) * vOn * (0.35 + 0.5 * vHow.y) * (0.6 + 0.4 * uEmit) * well; cover = 0.12 * vOn;
  } else if (kind < 2.5) {
    float puff = texture2D(uNoise, vW.xz * 1.9 + vec2(vHow.z * 7.0, vW.y * 2.2 - uT * 0.035)).r * 0.6 + texture2D(uNoise, vec2(vQ.x * 0.33 + vHow.z * 5.0, vQ.y * 0.3 - uT * 0.06)).g * 0.4; cover = smoothstep(1.0, 0.15, d) * smoothstep(0.36, 0.68, puff) * vOn * 0.4;
    c = (uMist * 0.55 + mix(uSpring, uSpringWarm, 0.6) * 0.35 * smoothstep(0.7, 0.0, vHow.y) * uEmit * well) * cover;
  } else c = mix(uSpringWarm, uSpring, vHow.w) * exp(-d * d * 5.0) * smoothstep(1.0, 0.7, d) * vOn * uEmit * 0.8 * well;
  c *= 1.0 - vAir; cover *= 1.0 - vAir;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.a = cover;
}`;

// --- what lives here -------------------------------------------------------------------
// Each faces +z, in two poses the shader goes between (jungle-plants.js livingMesh, `posed`). mat: its part, whether it takes its kind's colour (else `pale`), light of its own
const ball = (S, r, at, nu, sides, light = 0) => S.sheet(nu, sides, (u, v, k) => { const [x, y, z] = at(k), a = v * TAU, R = r * Math.sin(Math.PI * u); return [x + Math.cos(a) * R, y - Math.cos(Math.PI * u) * r, z + Math.sin(a) * R]; }, () => [0.2, 0, light]);
const trunk = (S, rows, sides, f, light = () => 0) => S.sheet(rows, sides, (u, v, k) => { const a = -v * TAU, [x, w, h, y, z] = f(u, k); return [x + Math.cos(a) * w, y + Math.sin(a) * h, z]; }, (u, v) => [1, 1, light(u, v)], (u, v) => [Math.sin(v * TAU * 2), u]);
const LIFE = {
  // a limpet: a ribbed cone, pulled down on the stone or up on its foot with two feelers out
  rimling: { many: 14, tall: 0.012, skin: ['cap', 'cap'], sheen: 1.4, colours: ['shore-pools-rimling', ['#a8a08c', '#8fa39a', '#5d6a6c', '#9fd8c4']], shape(S) {
    S.sheet([0, 0.3, 0.62, 0.88, 1], 12, (u, v, k) => { const a = v * TAU, R = 0.0135 * u ** 0.8 * (1 + 0.09 * u * (Math.round(v * 12) % 2 ? 1 : -1)); return [Math.cos(a) * R * 0.86, 0.0105 * (1 - u ** 1.35) + (k ? 0.0042 : 0.0004), Math.sin(a) * R - 0.0025 * (1 - u)]; }, (u, v) => [1, 1, 0.12 * smooth(0.5, 0, u)], (u, v) => [v * 2 - 1, u]);
    S.sheet(2, 8, (u, v, k) => { const a = v * TAU; return [Math.cos(a) * u * (k ? 0.0095 : 0.006), (k ? 0.0052 : 0.001) * (1 - u * u), Math.sin(a) * u * (k ? 0.0145 : 0.006) + (k ? 0.003 : 0)]; }, () => [0.4, 0, 0]);
    for (const x of [-1, 1]) S.sheet(3, 1, (u, v, k) => k ? [x * (0.003 + 0.0042 * u) + (v - 0.5) * 0.0018 * (1 - 0.5 * u), 0.003 + 0.0045 * u, 0.014 + 0.0085 * u] : [x * 0.002, 0.001, 0.004], (u) => [0.4, 0, 0.5 * u * u]);
  } },
  // a fry of glass: a round head with its gut alight in it, and a long clear tail that beats from side to side
  glassfry: { many: 24, tall: 0.012, skin: ['cap', 'cap'], sheen: 2, colours: ['shore-pools-glassfry', ['#a9c9c4', '#c9c3a4', '#26323c', '#e6d79a']], shape(S) {
    const bend = (z, k) => (k ? 1 : -1) * 0.0085 * Math.max(0, (0.004 - z) / 0.03) ** 1.5;
    trunk(S, [0, 0.12, 0.32, 0.56, 0.8, 1], 6, (u, k) => { const z = 0.014 - 0.04 * u, w = 0.0062 * Math.sin(Math.PI * Math.min(1, 0.06 + u * 1.25) ** 0.7) + 0.0011 * (1 - u); return [bend(z, k), Math.max(w, 0.0004), Math.max(w * 0.85, 0.0005), 0, z]; }, (u) => 0.75 * Math.exp(-(((u - 0.32) / 0.13) ** 2)) + 0.12);
    S.sheet(5, 1, (u, v, k) => { const z = -0.006 - 0.03 * u; return [bend(z, k), (v - 0.5) * 0.0135 * Math.sin(Math.PI * (0.1 + 0.84 * u)), z]; }, (u, v) => [0.8, 1, 0.16], (u, v) => [v * 2 - 1, u]);
    for (const x of [-1, 1]) ball(S, 0.0019, () => [x * 0.0046, 0.0022, 0.0085], 2, 4);
  } },
  // a small skipper of the lips: high round eyes, two stout arms it sits up on, a sail it lifts when it looks at something, a tail it jumps with
  saltskip: { many: 8, tall: 0.03, skin: ['cap', 'cap'], sheen: 1.2, colours: ['shore-pools-saltskip', ['#b9b29a', '#93a8a0', '#1d262e', '#d9e6b8']], shape(S) {
    const mid = (u, k) => k ? 0.011 + 0.002 * Math.sin(u * 4) : 0.0145 - 0.0125 * u ** 0.8 + 0.001 * Math.sin(u * 6), side = (u, k) => k ? 0 : 0.012 * smooth(0.5, 1, u) ** 1.5, at = (u, k) => 0.02 - (k ? 0.062 : 0.054) * u;
    trunk(S, [0, 0.05, 0.14, 0.26, 0.4, 0.56, 0.72, 0.88, 1], 8, (u, k) => { const w = 0.0082 * Math.sin(Math.PI * (0.1 + 0.88 * u) ** 0.62) ** 0.8 + 0.0008; return [side(u, k), w, w * (1.06 - 0.2 * u), mid(u, k), at(u, k)]; }, (u, v) => 0.1 * smooth(0.6, 1, u));
    for (const x of [-1, 1]) {
      ball(S, 0.0036, (k) => [x * 0.0046, mid(0.12, k) + 0.0085, 0.0125], 4, 7, 0.07);
      S.sheet(3, 2, (u, v, k) => { const w = (v - 0.5) * (0.0035 + 0.0085 * u * u); return k ? [x * (0.006 + 0.012 * u), 0.011 - 0.002 * u, 0.008 - 0.01 * u + w] : [x * (0.006 + 0.0065 * u), 0.0105 * (1 - u) + 0.0006, 0.009 + 0.003 * u + w]; }, () => [0.6, 1, 0.05], (u, v) => [v * 2 - 1, u]);
    }
    S.sheet(5, 1, (u, v, k) => { const s = 0.26 + 0.36 * u; return [side(s, k), mid(s, k) + 0.005 + v * (k ? 0.0125 : 0.0045) * Math.sin(Math.PI * (0.12 + 0.8 * u)), at(s, k) - v * 0.004]; }, (u, v) => [0.8, 1, 0.45 * v], (u, v) => [v, u]);
    S.sheet(3, 2, (u, v, k) => { const s = 0.84 + 0.36 * u; return [side(s, k) + (k ? 0 : 0.002 * u), mid(Math.min(1, s), k) + (v - 0.5) * 0.017 * Math.sin(Math.PI * (0.12 + 0.66 * u)), at(s, k)]; }, (u, v) => [0.8, 1, 0.25 * u], (u, v) => [v * 2 - 1, u]);
  } },
};
const NOSE = (up) => TAU * Math.round(up * 50);          // (how livingMesh takes a nose lifted by so many radians: added to the roll)
const turnTo = (a, to, most) => { const d = Math.atan2(Math.sin(to - a), Math.cos(to - a)); return a + clamp(d, -most, most); };

// Limpets creep along the lips; fry swim in the pools; skippers sit on the edge. The jelly wading in sends the fry over the lip into the next basin down, and once it is quiet
// again they climb back up the wet stone, one at a time. From a jelly that keeps still they hold off on the far side. The skippers keep a few hops away from it, and come home one by one
// Half of the fry and half of the skippers live out in the brine instead, wherever the player is (`roam`): a shoal that goes about a pool as one and shoots off from the jelly wading in, and
// a few skippers along the water's edge, that go over it from bank to bank. Left behind out of sight, they are set down again on ahead
const ROVERS = 4, SHOAL = 9, WET = 0.018;            // skippers out there; fry there; and m of water a fry needs
class Life {
  constructor(root, uniforms, stack, random) {
    Object.assign(this, stack); this.think = 0; this.moved = 0; this.shoal = { x: 0, z: 0, gx: 0, gz: 0, a: 0, t: 0, dart: 0, on: false }; this.may = (x, z) => this.land.water(x, z) > WET; this.random = random; this.t = 0; this.still = 0; this.gap = 0; this.home = 0; this.climb = 0; this.last = { x: 0, z: 0 }; this.near = Array.from({ length: 6 }, () => ({ x: 0, z: 0 })); this.bugs = 0; this.p = {};
    const { runs, basins, falls } = this;
    this.M = Object.fromEntries(Object.entries(LIFE).map(([name, kind]) => { const [a, b, pale, glow] = LOOK.list(...kind.colours), M = livingMesh({ ...kind, tint: [a, b], pale, glow, posed: true, bend: 0, veins: [0, 0] }, uniforms, kind.many, random); M.mesh.name = name; root.add(M.mesh); return [name, M]; }));
    const long = runs.filter(({ run }) => run.length > 12);
    this.rimlings = Array.from({ length: LIFE.rimling.many }, (_, n) => { const { i, run } = long[n % long.length], s0 = run[0].s + 0.03, s1 = run[run.length - 1].s - 0.03; return { i, run, s0, s1, s: s0 + (s1 - s0) * random(), way: random() < 0.5 ? -1 : 1, shut: 0, k: 1, size: 0.75 + 0.55 * random() ** 1.5, seed: random(), x: 0, z: 0 }; });
    this.exits = basins.map((_, i) => falls.filter((f) => f.i === i && f.into >= 0));
    const rooms = basins.map((b, i) => i).filter((i) => i && basins[i].r > 0.12 && this.exits[i].length), shoals = rooms.filter((_, k) => k % Math.max(1, Math.floor(rooms.length / 5)) === 0).slice(0, 5);
    this.fry = Array.from({ length: shoals.length ? LIFE.glassfry.many : 0 }, (_, n) => ({ home: shoals[n % shoals.length], b: 0, x: 0, y: 0, z: 0, a: 0, mode: 0, t: 0, fall: null, via: [], wait: 0, nose: 0, beat: random() * 9, size: 0.6 + 0.38 * random(), seed: random() }));
    this.seats = runs.flatMap(({ i, run }) => run.filter((p, k) => k % 4 === 2 && p.drop > 0.02 && Math.max(Math.abs(p.x), Math.abs(p.z)) < 3.5).map((p) => ({ i, x: p.x, y: p.y + 0.004, z: p.z, a: Math.atan2(p.ox, p.oz), who: null })));
    this.shore(random);
    this.skips = Array.from({ length: Math.min(LIFE.saltskip.many, this.seats.length >> 2) }, (_, n) => ({ home: this.seats[Math.floor((n + 0.5 * random()) / 8 * this.seats.length)], seat: null, from: null, t: 1, T: 1, x: 0, y: 0, z: 0, a: 0, k: 0, look: 0, wait: 0, idle: 2 + 6 * random(), size: 0.5 + 0.17 * random(), seed: random() }));
    for (const [M, all] of this.all = [[this.M.rimling, this.rimlings], [this.M.glassfry, this.fry], [this.M.saltskip, this.skips]]) M.mesh.geometry.instanceCount = all.length;
    this.fry.forEach((f, n) => { f.out = n >= this.fry.length - SHOAL; }); this.skips.forEach((s, n) => { s.out = n >= this.skips.length - ROVERS; });
    this.settle();
    bus.on('land', ({ pos, drop }) => this.landed(pos, drop));
  }
  // seats all along the brine's edge, a hand apart (not where one would be in the stacked pools)
  shore(random) {
    const { land, place } = this, rim = []; this.lips = this.seats.length;
    for (let k = 0; k < N * N; k++) { const x = (k % N + 0.5) * CELL - HALF, z = (((k / N) | 0) + 0.5) * CELL - HALF, d = land.shore(x, z); if (d < 0.004 || d > 0.05 || Math.max(Math.abs(x), Math.abs(z)) > 3.35 || Math.hypot(x - place.x, z - place.z) < place.r + 0.15 || land.slope(x, z) > 0.5 || random() < 0.4 || rim.some((q) => Math.hypot(q.x - x, q.z - z) < 0.1)) continue; const e = 0.05, a = Math.atan2(land.shore(x - e, z) - land.shore(x + e, z), land.shore(x, z - e) - land.shore(x, z + e)); rim.push({ i: -1, x, y: land.at(x, z) + 0.002, z, a, who: null }); }
    this.seats.push(...rim);
  }
  // the ones out in the brine: near the player, set down where nobody sees it
  roam(dt, view, P) {
    const { eye: E, sees } = view; if (!E || (this.think -= dt) > 0) return; this.think = 0.5; const r = this.random, S = this.shoal, off = (q, m) => Math.hypot(q.x - E.x, q.z - E.z) > E.r + m;
    if ((!S.on || off(S, 0.6)) && this.fry.every((f) => !f.out || !S.on || !sees(f.x, f.y, f.z, 0.2))) for (let i = 0; i < 30; i++) {
      const a = r() * TAU, d = E.r * (0.35 + 1.05 * r()), x = E.x + Math.cos(a) * d, z = E.z + Math.sin(a) * d; if (this.land.shore(x, z) > -0.07 || !this.may(x, z) || Math.hypot(x - this.place.x, z - this.place.z) < this.place.r + 0.2 || sees(x, this.land.level(x, z), z, 0.3)) continue;
      Object.assign(S, { x, z, gx: x, gz: z, a: r() * TAU, t: 0, dart: 0, on: true }); this.moved++; for (const f of this.fry) if (f.out) { f.x = x + (r() - 0.5) * 0.06; f.z = z + (r() - 0.5) * 0.06; f.y = this.land.level(x, z) - 0.01; f.a = S.a; } break;
    }
    const out = this.skips.filter((s) => s.out); if (out.length && out.every((s) => s.t >= 1 && off(s, 0.6) && !sees(s.x, s.y, s.z, 0.2))) {
      let best = 9, seat = null; for (let i = this.lips; i < this.seats.length; i++) { const q = this.seats[i], d = Math.hypot(q.x - E.x, q.z - E.z); if (!q.who && d < E.r + 0.5 && d * (0.7 + 0.6 * r()) < best && !sees(q.x, q.y, q.z, 0.12)) { best = d; seat = q; } }
      if (seat) { this.moved++; const by = this.seats.filter((q, i) => i >= this.lips && !sees(q.x, q.y, q.z, 0.12)).sort((a, b) => Math.hypot(a.x - seat.x, a.z - seat.z) - Math.hypot(b.x - seat.x, b.z - seat.z)); out.forEach((s, n) => { const q = by[n]; if (!q || (q.who && !q.who.out)) return; if (s.seat.who === s) s.seat.who = null; s.home = s.seat = q; q.who = s; s.x = q.x; s.y = q.y; s.z = q.z; s.a = q.a; s.wait = 0; s.idle = 0.6 + 2.5 * r(); }); }
    }
  }
  // the shoal in the brine: where the middle of it goes. About its pool, now this way and now that; and away from the jelly or a bug, all at once
  swim(dt, P) {
    const S = this.shoal, r = this.random; if (!S.on) return; S.t -= dt; S.dart = Math.max(0, S.dart - dt);
    const from = this.scared(P, S.x, S.z, 0.26); if (from && S.dart < 0.4 && (from !== P || this.still < 1.2)) { S.dart = 1.1; S.t = 0; S.from = from; for (const s of [0, 1]) this.ripples?.push(S.x + s * 0.03, S.z, 0.02, 0.35); }
    if (S.t <= 0 || Math.hypot(S.gx - S.x, S.gz - S.z) < 0.04) { S.t = 2.5 + 3 * r(); let best = -9; for (let i = 0; i < 14; i++) { const a = r() * TAU, d = 0.1 + 0.3 * r(), x = S.x + Math.cos(a) * d, z = S.z + Math.sin(a) * d; if (this.land.shore(x, z) > -0.045 || !this.may(x, z) || !this.may((x + S.x) / 2, (z + S.z) / 2)) continue; const s = (S.dart ? 3 * Math.hypot(x - S.from.x, z - S.from.z) : Math.min(0.4, Math.hypot(x - P.x, z - P.z))) + 0.2 * r(); if (s > best) { best = s; S.gx = x; S.gz = z; } } }
    S.a = turnTo(S.a, Math.atan2(S.gx - S.x, S.gz - S.z), dt * (S.dart ? 12 : 2)); const l = Math.min(Math.hypot(S.gx - S.x, S.gz - S.z), dt * (S.dart ? 0.34 : 0.05)), x = S.x + Math.sin(S.a) * l, z = S.z + Math.cos(S.a) * l; if (this.may(x, z)) { S.x = x; S.z = z; } else S.t = 0;
  }
  // all of them where they belong
  settle() {
    for (const f of this.fry) { const b = this.basins[f.home], a = f.seed * TAU * 7; f.b = f.home; f.mode = 0; f.via.length = 0; f.x = b.x + Math.cos(a) * b.r * 0.4; f.z = b.z + Math.sin(a) * b.r * 0.4; f.a = a; }
    this.shoal.on = false; this.think = 0;
    for (const s of this.seats) s.who = null;
    for (const s of this.skips) { s.seat = s.home; s.seat.who = s; s.t = 1; s.x = s.seat.x; s.y = s.seat.y; s.z = s.seat.z; s.a = s.seat.a + s.seed * 4; s.wait = 0; }
    for (const r of this.rimlings) { r.shut = 0; r.k = 1; }
  }
  landed(pos, drop) {
    if (Math.hypot(pos.x - this.place.x, pos.z - this.place.z) > this.place.r + 0.9) return;
    const i = this.at(pos.x, pos.z); if (i >= 0) this.pour(i, Math.min(1.7, 0.8 + drop * 3));
    for (const r of this.rimlings) if (Math.hypot(r.x - pos.x, r.z - pos.z) < 0.9) r.shut = 3 + 4 * this.random();
    if (drop > 0.08) for (const s of this.skips) if (s.t >= 1 && Math.hypot(s.x - pos.x, s.z - pos.z) < 0.9) s.wait = 0.05 + 0.3 * this.random();
  }
  // off to another seat: a short hop, away from (x, z)
  hop(s, x, z, to = null) {
    let best = -9; if (!to) for (const q of this.seats) { if (q.who) continue; const d = Math.hypot(q.x - s.x, q.z - s.z), v = Math.min(0.7, Math.hypot(q.x - x, q.z - z)) - 1.3 * Math.abs(d - 0.24) - (d < 0.1 ? 1 : 0) + 0.12 * this.random(); if (v > best) { best = v; to = q; } }
    if (!to) return; const d = Math.hypot(to.x - s.x, to.z - s.z); s.fx = s.x; s.fy = s.y; s.fz = s.z; s.seat.who = null; s.seat = to; to.who = s; s.t = 0; s.T = 0.3 + 0.32 * Math.min(1, d); s.high = 0.05 + 0.12 * Math.min(1, d) + Math.max(0, to.y - s.y) * 0.4;
  }
  // what scares something at (x, z), from r m off: the jelly, or a bug
  scared(P, x, z, r) { if (Math.hypot(P.x - x, P.z - z) < r) return P; for (let n = 0; n < this.bugs; n++) if (Math.hypot(this.near[n].x - x, this.near[n].z - z) < r * 0.8) return this.near[n]; return null; }
  // (`close`: the stacked pools are near enough to be worth it; `sees`: view.sees, for only drawing what is in the picture)
  update(dt, P, bugs, ripples, close = true, sees = null) {
    const { basins, rimlings, fry, skips, M, random, p } = this; this.t += dt; const t = this.t;
    const v = dt > 0 ? Math.hypot(P.x - this.last.x, P.z - this.last.z) / dt : 0; this.last.x = P.x; this.last.z = P.z; this.still = v < 0.04 ? this.still + dt : 0;
    const K = skips[skips.length - 1]; this.bugs = 0; for (const e of bugs) if (!e.T?.fly && this.bugs < 6 && (Math.hypot(e.pos.x - this.place.x, e.pos.z - this.place.z) < this.place.r + 0.3 || Math.hypot(e.pos.x - this.shoal.x, e.pos.z - this.shoal.z) < 0.5 || (K && Math.hypot(e.pos.x - K.x, e.pos.z - K.z) < 0.8))) { const n = this.near[this.bugs++]; n.x = e.pos.x; n.z = e.pos.z; }
    const wades = this.at(P.x, P.z), inIt = wades >= 0 && P.y < basins[wades].y + 0.06 ? wades : -1;
    let A = M.rimling.data.array, o = 0;
    if (close) for (const r of rimlings) {
      if (this.scared(P, r.x, r.z, 0.15)) r.shut = Math.max(r.shut, 1.2 + 2 * r.seed); r.shut -= dt;
      r.k += ((r.shut > 0 ? 0 : 1) - r.k) * (1 - Math.exp(-dt * (r.shut > 0 ? 22 : 1.6))); r.s += r.way * dt * 0.0075 * (0.5 + r.seed) * (r.k > 0.9 ? 0.55 + 0.45 * Math.sin(t * 1.7 + r.seed * 40) : 0); if (r.s < r.s0 || r.s > r.s1) { r.s = clamp(r.s, r.s0, r.s1); r.way = -r.way; }
      along(r.run, r.s, p); const e = 0.006 + 0.014 * Math.sin(r.s * 21 + r.seed * 30); r.x = p.x + p.ox * e; r.z = p.z + p.oz * e; r.a = turnTo(r.a ?? 0, Math.atan2(p.oz * r.way, -p.ox * r.way), dt * 0.8);
      A[o++] = r.x; A[o++] = p.y + 0.0035; A[o++] = r.z; A[o++] = r.size; A[o++] = r.a; A[o++] = r.k; A[o++] = 0; A[o++] = r.seed;
    }
    A = M.glassfry.data.array; o = 0; this.climb -= dt; this.ripples = ripples; this.swim(dt, P);
    for (const f of fry) {
      if (f.out) {              // (each a little to its own side of the middle, and just under the water)
        const S = this.shoal; if (!S.on) continue; const w = 0.02 + 0.035 * f.seed, q = f.seed * 40 + t * (0.5 + 0.4 * f.seed), dx = S.x + Math.cos(q) * w + Math.sin(S.a) * 0.03 * Math.sin(f.seed * 90) - f.x, dz = S.z + Math.sin(q) * w + Math.cos(S.a) * 0.03 * Math.sin(f.seed * 90) - f.z, l = Math.hypot(dx, dz) + 1e-5, speed = Math.min(S.dart ? 0.5 : 0.09, l * 3.5);
        f.a = turnTo(f.a, Math.atan2(dx, dz), dt * (S.dart ? 16 : 5)); const x = f.x + dx / l * speed * dt, z = f.z + dz / l * speed * dt; if (this.may(x, z)) { f.x = x; f.z = z; } f.y += (this.land.level(f.x, f.z) - 0.0055 - f.y) * (1 - Math.exp(-dt * 12)); f.beat += dt * (5 + speed * 95); if (sees && !sees(f.x, f.y, f.z, 0.2)) continue;
        A[o++] = f.x; A[o++] = f.y; A[o++] = f.z; A[o++] = f.size; A[o++] = f.a; A[o++] = 0.5 + 0.5 * Math.sin(f.beat); A[o++] = 0.12 * Math.sin(f.beat * 0.5); A[o++] = f.seed; continue;
      }
      if (!close) continue; const b = basins[f.b]; let speed = 0.035, tx = b.x, tz = b.z, near = 0; f.wait -= dt;
      if (f.mode === 1) {       // over the lip with the water
        const q = f.fall, low = basins[q.into].y - BRIM - 0.005; f.t += dt / 0.46; const u = Math.min(1, f.t); f.x = q.lip[0] + (q.x - q.lip[0]) * u; f.z = q.lip[2] + (q.z - q.lip[2]) * u; f.y = q.lip[1] + 0.006 + (low - q.lip[1] - 0.006) * u * u; f.nose = -1.1 * u; f.a = turnTo(f.a, Math.atan2(q.ox, q.oz), dt * 14); speed = 0.3;
        if (u >= 1) { f.mode = 0; f.b = q.into; f.via.push(q); f.wait = 3.5 + 4 * random(); ripples.push(f.x, f.z, 0.02, 0.4); }
      } else if (f.mode === 2) {       // back up beside it, by its tail
        const q = f.fall, low = basins[q.into].y - BRIM - 0.005; f.t += dt / 1.3; const u = Math.min(1, f.t), out = 1 - u ** 4; f.x = q.lip[0] + (q.x - q.lip[0]) * out * 0.95; f.z = q.lip[2] + (q.z - q.lip[2]) * out * 0.95; f.y = low + (q.lip[1] + 0.008 - low) * Math.min(1, u * 1.12) ** 0.8; f.nose = 1.25 * smooth(0, 0.15, u) * smooth(1, 0.8, u); f.a = turnTo(f.a, Math.atan2(-q.ox, -q.oz), dt * 9); speed = 0.22;
        if (u >= 1) { f.mode = 0; f.b = q.i; f.via.pop(); f.wait = 0.6 + 1.5 * random(); f.x -= q.ox * 0.06; f.z -= q.oz * 0.06; }
      } else {
        const run = this.pool[f.b].y > 0.35 || (inIt === f.b && this.still < 2.2), exits = this.exits[f.b]; f.nose *= Math.exp(-dt * 6);
        if (run) {
          speed = 0.24; let far = 9; for (const q of exits) { const d = Math.hypot(q.lip[0] - f.x, q.lip[2] - f.z) - 0.5 * Math.min(0.2, Math.hypot(q.lip[0] - P.x, q.lip[2] - P.z)); if (d < far) { far = d; f.fall = q; } }
          if (far < 9) { tx = f.fall.lip[0]; tz = f.fall.lip[2]; near = 1; if (Math.hypot(tx - f.x, tz - f.z) < 0.075) { f.mode = 1; f.t = 0; } } else { tx = 2 * b.x - P.x; tz = 2 * b.z - P.z; }
        } else if (f.via.length && f.wait < 0 && this.pool[f.via[f.via.length - 1].i].y < 0.15 && !(inIt === f.via[f.via.length - 1].i && this.still < 2.2)) {
          f.fall = f.via[f.via.length - 1]; tx = f.fall.x; tz = f.fall.z; speed = 0.08; near = 1; if (Math.hypot(tx - f.x, tz - f.z) < 0.05 && this.climb < 0) { f.mode = 2; f.t = 0; this.climb = 0.55 + 0.5 * random(); }
        } else {      // round and round, a shoal; close together on the far side of the basin, if the jelly is in it
          const look = inIt === f.b, off = look ? Math.max(0, 0.8 * b.r - 0.05) / Math.max(0.03, Math.hypot(b.x - P.x, b.z - P.z)) : 0, cx = b.x + (b.x - P.x) * off, cz = b.z + (b.z - P.z) * off, R = look ? b.r * (0.1 + 0.08 * f.seed) : b.r * (0.34 + 0.22 * f.seed + 0.1 * Math.sin(t * 0.7 + f.seed * 9)), a = Math.atan2(f.z - cz, f.x - cx) + (f.home % 2 ? 0.7 : -0.7); tx = cx + Math.cos(a) * R; tz = cz + Math.sin(a) * R; speed = 0.03 + 0.02 * Math.sin(t * 1.3 + f.seed * 30) + (look ? 0.02 : 0);
        }
        f.a = turnTo(f.a, Math.atan2(tx - f.x, tz - f.z), dt * (speed > 0.1 ? 11 : 3.2)); const go = Math.min(speed * dt, Math.hypot(tx - f.x, tz - f.z)); f.x += Math.sin(f.a) * go; f.z += Math.cos(f.a) * go;
        const e = outOf(b, f.x, f.z) + (near ? 0.02 : 0.05); if (e > 0) { const l = Math.hypot(b.x - f.x, b.z - f.z) || 1, back = Math.min(e, 0.3 * dt) / l; f.x += (b.x - f.x) * back; f.z += (b.z - f.z) * back; }
        f.y += (b.y - BRIM - 0.0045 - f.y) * (1 - Math.exp(-dt * 12));
      }
      f.beat += dt * (5 + speed * 95);
      A[o++] = f.x; A[o++] = f.y; A[o++] = f.z; A[o++] = f.size; A[o++] = f.a; A[o++] = 0.5 + 0.5 * Math.sin(f.beat); A[o++] = NOSE(f.nose) + 0.12 * Math.sin(f.beat * 0.5); A[o++] = f.seed;
    }
    M.glassfry.mesh.geometry.instanceCount = o / 8; A = M.saltskip.data.array; o = 0; this.gap -= dt; this.home -= dt;
    for (const s of skips) {
      if (!s.out && !close) continue; let nose = 0, k = 0;
      if (s.t < 1) {
        s.t += dt / s.T; const u = Math.min(1, s.t), q = s.seat; s.x = s.fx + (q.x - s.fx) * u; s.z = s.fz + (q.z - s.fz) * u; s.y = s.fy + (q.y - s.fy) * u + s.high * 4 * u * (1 - u); s.a = turnTo(s.a, Math.atan2(q.x - s.fx, q.z - s.fz), dt * 16); nose = 0.7 * (1 - 2 * u); k = Math.sin(Math.PI * Math.min(1, u * 1.15)) ** 0.5;
        if (u >= 1) { s.idle = 1 + 5 * random(); s.look = 0.35; if (q.i >= 0) this.pour(q.i, 0.22); ripples.push(q.x, q.z, 0.022, 0.5); for (const r of rimlings) if (Math.hypot(r.x - q.x, r.z - q.z) < 0.07) r.shut = 1.5 + random(); }
      } else {
        const who = this.scared(P, s.x, s.z, 0.36); s.idle -= dt; s.look = Math.max(0, s.look - dt); k = 0.35 * smooth(0, 0.3, s.look);
        if (s.wait > 0 && (s.wait -= dt) <= 0) this.hop(s, P.x, P.z);
        else if (who && this.gap < 0 && (who !== P || this.still < 1.5 || Math.hypot(P.x - s.x, P.z - s.z) < 0.14)) { this.hop(s, who.x, who.z); this.gap = 0.07 + 0.12 * random(); }
        else if (s.seat !== s.home && !s.home.who && this.home < 0 && s.idle < 0 && !this.scared(P, s.home.x, s.home.z, 0.55)) { this.hop(s, 0, 0, Math.hypot(s.home.x - s.x, s.home.z - s.z) < 0.45 ? s.home : this.toward(s)); this.home = 0.8 + 1.2 * random(); }
        else if (s.out && s.idle < 0 && random() < 0.6) { this.hop(s, P.x, P.z); s.home = s.seat; for (const o of skips) if (o !== s && o.out && o.t >= 1 && random() < 0.6) o.wait = 0.12 + 0.5 * random(); }      // (one goes, and some of the others after it)
        else if (s.idle < 0) { s.idle = 2 + 5 * random(); s.look = 0.9; }      // (up on its arms, sail out: it has a look round, at the jelly if that is near)
        if (s.look > 0) s.a = turnTo(s.a, Math.hypot(P.x - s.x, P.z - s.z) < 1.3 ? Math.atan2(P.x - s.x, P.z - s.z) : s.seat.a + Math.sin(s.seed * 50 + t * 0.3) * 2, dt * 3.5);
      }
      s.k += (k - s.k) * (1 - Math.exp(-dt * 18)); if (sees && !sees(s.x, s.y, s.z, 0.2)) continue; A[o++] = s.x; A[o++] = s.y; A[o++] = s.z; A[o++] = s.size; A[o++] = s.a; A[o++] = s.k; A[o++] = NOSE(nose); A[o++] = s.seed;
    }
    M.saltskip.mesh.geometry.instanceCount = o / 8; M.rimling.mesh.visible = close; for (const [m, all] of this.all) upload(m.data, all.length * 8);
  }
  // the free seat a hop nearer home
  toward(s) { let best = 9, to = null; for (const q of this.seats) { const d = Math.hypot(q.x - s.x, q.z - s.z); if (q.who || d < 0.08 || d > 0.42) continue; const v = Math.hypot(q.x - s.home.x, q.z - s.home.z); if (v < best) { best = v; to = q; } } return to; }
  living(add) { for (const f of this.fry) if (!f.out || this.shoal.on) add('fry', f.x, f.y, f.z, true); for (const s of this.skips) add('skipper', s.x, s.y, s.z, s.t < 1 || s.look > 0); for (const r of this.rimlings) add('limpet', r.x, r.y ?? 0, r.z, false); }
}

const ADDED = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };      // what it throws back is added, what it hides is taken away
export function buildPools(ctx) {
  const { root, land, uniforms, seed } = ctx, place = land.places.find((p) => p.kind === 'pools'), { basins } = place, random = rng(seed + 401);
  const hue = (name, or) => { const c = new THREE.Color(LOOK.color('shore-mineral-' + name, or)), m = (c.r + c.g + c.b) / 3 || 1; return { value: new THREE.Color(c.r / m, c.g / m, c.b / m) }; };      // (as shore-salt.js tintPicture has them)
  const pool = Array.from({ length: MOST }, () => new THREE.Vector2()), own = { ...uniforms, uPool: { value: pool }, uBone: hue('bone', '#b8ad9a'), uGold: hue('gold', '#b59a62'), uClay: hue('clay', '#b9805e'), uCopper: hue('copper', '#5c9c90'), uBent: { value: LOOK.num('shore-river-caustics', 0.4) }, uShine: { value: LOOK.num('shore-pools-shine', 1) }, uThin: { value: LOOK.num('shore-pools-thin', 0.3) }, 
    uShoal: { value: lit('shore-river-shoal', '#4f86a0') }, uFoam: { value: lit('shore-river-foam', '#d3dee8') }, uAlive: { value: lit('shore-river-alive', '#62f0e0') }, uSpring: { value: lit('shore-pools-spring', '#4fc9ae') }, uSpringWarm: { value: lit('shore-pools-spring-warm', '#d8c98a') } };
  const lips = lipsOf(land, basins, random), runs = lips.flatMap((lip, i) => runsOf(lip).map((run) => ({ i, run }))), outlets = outletsOf(runs, random), S = carveStone(land, runs, outlets, random), R = runWater(land, outlets, S.tips.filter((_, k) => k % 3 === 0).slice(0, 40), place, random);
  const draw = (g, material, name, order) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: own, ...material })); m.name = name; m.renderOrder = order; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); return m; };
  const stone = draw(S.g, { vertexShader: STONE_VERTEX, fragmentShader: STONE_FRAGMENT, side: THREE.DoubleSide }, 'stacked pools', 0), water = draw(R.g, { vertexShader: WATER_VERTEX, fragmentShader: WATER_FRAGMENT, side: THREE.DoubleSide, ...ADDED }, 'the pools\' running water', -1), springs = draw(feedSprings(land, basins, random), { vertexShader: SPRING_VERTEX, fragmentShader: SPRING_FRAGMENT, ...ADDED }, 'living springs', 2);

  for (const m of [stone, water]) { m.geometry.computeBoundingSphere(); m.geometry.boundingSphere.radius += 0.15; m.frustumCulled = true; }      // (not drawn behind the camera; 0.15: how far a drip falls from where it hangs)

  // where each basin's water goes; and which basin a square of the land lies in
  const flow = basins.map((_, i) => [...new Set(R.falls.filter((f) => f.i === i && f.into >= 0).map((f) => f.into))]), whose = new Int8Array(N * N).fill(-1), at = (x, z) => { const i = Math.floor((x + HALF) / CELL), j = Math.floor((z + HALF) / CELL); return i < 0 || j < 0 || i >= N || j >= N ? -1 : whose[j * N + i]; };
  for (let k = 0; k < N * N; k++) { const x = (k % N + 0.5) * CELL - HALF, z = (((k / N) | 0) + 0.5) * CELL - HALF; if (Math.hypot(x - place.x, z - place.z) < place.r + 0.1) whose[k] = basins.findIndex((b) => outOf(b, x, z) < 0); }
  // stir(red): how much more runs over its lip for a moment; and what it hands on to those below, once that has fallen so far
  const stirred = new Float32Array(basins.length), due = new Float32Array(basins.length).fill(-1), more = new Float32Array(basins.length), pour = (i, much) => { stirred[i] = Math.max(stirred[i], much); if (much > 0.12) for (const c of flow[i]) { more[c] = Math.max(due[c] > 0 ? more[c] : 0, much * 0.84); if (due[c] <= 0) due[c] = 0.24 + 0.1 * random(); } };
  const life = new Life(root, uniforms, { land, place, basins, runs, falls: R.falls, at, pour, pool }, random);
  for (const { run } of runs.slice(0, 9)) { const p = run[run.length >> 1]; ctx.perches.push({ x: p.x, y: p.y + 0.004, z: p.z }); }      // (basins go from the top down: so do these)
  for (const b of basins) ctx.rooted.push({ x: b.x, z: b.z, r: b.r + 0.03 });
  let was = -1, wading = 0, drop = 0;
  return {
    basins, falls: R.falls, rills: R.rills, flow, life, stone, water, springs, pool, pour,
    // the stone shades its own feet
    shade(q, px, m) { for (const { run } of runs) for (const p of run) if (p.k % 3 === 0 && p.into < 0) { q.fillStyle = `rgba(0, 120, 0, ${0.3 * Math.min(1, p.drop / 0.08)})`; q.beginPath(); q.arc(px(p.x + p.ox * 0.06), px(p.z + p.oz * 0.06), m * 0.05, 0, TAU); q.fill(); } },
    update(dt, view) {
      const { player, foes: bugs, camera, shore } = view;
      const P = player.position, far = Math.hypot(camera.position.x - place.x, camera.position.z - place.z), plain = far > PLAIN, here = far < GONE;
      stone.visible = water.visible = here; S.g.setDrawRange(plain ? S.fine : 0, plain ? S.plain : S.fine);
      if (!(dt > 0)) return;
      // the springs' water is never quite still (the ripples are a sheet round the jelly: jungle-water.js)
      if ((drop -= dt) < 0) { drop = 0.07 + 0.1 * random(); for (const s of land.springs) if (s.eye && Math.hypot(s.eye.x - P.x, s.eye.z - P.z) < 1.2) { const a = random() * TAU, d = 0.12 * random(); shore.ripples.push(s.eye.x + Math.cos(a) * d, s.eye.z + Math.sin(a) * d, 0.014, 0.18); } const f = R.falls[Math.floor(random() * R.falls.length)]; if (here && f.into >= 0 && Math.hypot(f.x - P.x, f.z - P.z) < 1.1) shore.ripples.push(f.x, f.z, 0.012 + f.half * 0.4, 0.2); }
      // a jelly in a basin pushes water over its lip, and so on down
      const i = at(P.x, P.z), into = i >= 0 && P.y < basins[i].y + 0.03 ? i : -1; if (into >= 0 && ((wading -= dt) < 0 || into !== was) && (into !== was || life.still < 0.2)) { pour(into, into !== was ? 1.1 : 0.6); wading = 0.55; } was = into;
      for (let q = 0; q < life.bugs; q++) { const b = at(life.near[q].x, life.near[q].z); if (b >= 0) pool[b].y = Math.min(1, pool[b].y + dt * 3); }
      for (let q = 0; q < basins.length; q++) {
        if (due[q] > 0 && (due[q] -= dt) <= 0) { due[q] = -1; pour(q, more[q]); }
        const p = pool[q]; stirred[q] *= Math.exp(-dt / 0.85); p.x += (stirred[q] - p.x) * (1 - Math.exp(-dt * 9)); p.y = Math.max(0, p.y - dt / 14); for (const c of flow[q]) if (p.y * 0.7 > pool[c].y) pool[c].y += (p.y * 0.7 - pool[c].y) * dt * 1.2;
      }
      life.roam(dt, view, P); life.update(dt, P, bugs, shore.ripples, far < 3.4, view.sees);
    },
    living: (add) => life.living(add),
    reset() { life.settle(); for (const p of pool) p.set(0, 0); stirred.fill(0); due.fill(-1); was = -1; },
  };
}
