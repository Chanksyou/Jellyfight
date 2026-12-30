// The edge of the jungle: a wall of rock all the way round, with giant roots grown over it. Its face stands where the way ends
// (jungle-land.js PLAY), so what looks shut is shut: there is no ground to see past it, only the thicket along its top and the far
// grove. The great roots come over its lip out of the thicket, wander down along it, fork, cross and go into the ground, with hair
// roots hanging off them; one lies along its foot, so the line is plain; where the river comes in and goes out they hang close as bars.
// A thread of the Weave runs in them: touch the wall and a light runs off both ways, down in the cracks of their bark (jungle.js).
// The bog's bank is held by the same roots (mire.js), drowned and bleached: a lower wall, with more of them let down off it in stilts to stand in the water (`stilts`).
// Drawing: a mesh a side. Near the jelly every ring of a root is drawn, further off one in three, and no hair roots (`near`); the stretches that are out of view aren't drawn at all.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { HALF, PLAY, smooth } from './jungle-land.js';
import { SHARED, closeUp, lit } from './jungle-shader.js';
import { WOOD, fused, repeats } from './jungle-wood.js';

const TAU = Math.PI * 2, STEP = 0.045, SPANS = 18;   // m between a great root's rings; how many stretches a side has, each drawn finely or not
const _view = new THREE.Frustum(), _vp = new THREE.Matrix4();
export const WALL = 0.5;                 // how tall it stands over the ground at its foot (m)

// The roots, a list for each side: points { x, y, z, r } from where it starts to where it ends, how many sides it has, and a number of its own.
// wall: how tall what they grow over stands (m); stilts: how many stand out from each side in arches; sunk: how deep a root starts in the ground behind the lip, where no thicket hides its end (in its own thickness), swelling as it comes out
export function rimRoots(land, random, noise, { wall = WALL, stilts = 0, sunk = 0 } = {}) {
  const R = (a, b) => a + (b - a) * random();
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([sx, sz]) => {
    // along the wall (l), out from its face (o)
    const put = (l, o) => (sx ? [sx * (PLAY + o), l] : [l, sz * (PLAY + o)]), high = (l, o) => land.at(...put(l, o));
    const foot = (l) => Math.max(stilts ? -0.03 : -9, high(Math.max(-PLAY + 0.03, Math.min(PLAY - 0.03, l)), -0.03));   // (the bog's never far down under its water)
    // the foot, evened out: a root spans a gap rather than dipping into it
    const base = (l) => { let y = -9; for (let d = -0.35; d <= 0.36; d += 0.07) y = Math.max(y, foot(l + d) - Math.abs(d) * 0.25); return y; };
    // out along the ground from the foot to where the face stands this high, so a root lies on the rock and not in it
    const face = (l, y) => { let o = -0.02; while (o < 0.16 && high(l, o) < y) o += 0.01; return o; };
    const out = [], reach = PLAY + 0.2;
    const add = (P, sides, free = false) => {   // (its bends evened out)
      for (let go = 0; go < 3; go++) P = P.map((p, i) => { const a = P[i - 1], b = P[i + 1]; return a && b ? { ...p, x: (a.x + 2 * p.x + b.x) / 4, y: (a.y + 2 * p.y + b.y) / 4, z: (a.z + 2 * p.z + b.z) / 4 } : p; });
      out.push({ P, sides, own: random() * 40, side: [sx, sz], free });
      return P;
    };
    // hair roots, let down off one of them
    const hairs = (P, many) => { for (let k = 0; k < many; k++) {
      const p = P[Math.floor(R(0.1, 0.9) * P.length)], long = Math.min(R(0.06, 0.26), p.y - land.at(p.x - sx * 0.05, p.z - sz * 0.05)), r = R(0.0012, 0.0028), sway = R(-0.09, 0.09), turn = R(0, 6);
      if (long > 0.04) add(Array.from({ length: 6 }, (_, i) => { const u = i / 5, a = sway * u * u + 0.02 * Math.sin(turn + u * 6) * u, b = p.r * 0.8 * Math.min(1, u * 5) + 0.014 * Math.sin(turn * 2 + u * 4) * u; return { x: p.x - sx * b + (sz ? a : 0), z: p.z - sz * b + (sx ? a : 0), y: p.y - p.r * 0.3 - long * u, r: r * (1.05 - 0.9 * u) }; }), 3);
    } };
    // one root, from (l, up over the foot) off along the wall (way: 1 or -1) for about `long`, then into the ground. from: it forks off another there, at that slope
    const grow = (l, up, way, thick, long, over, from) => {
      const own = R(0, 40), P = [];
      for (let s = 0, tilt; s < long + 1.5 && Math.abs(l) < reach; s += STEP) {
        tilt = -0.12 + 0.9 * noise(s / 0.42 + own, 3) - 1.25 * smooth(long * 0.7, long, s) + (from === undefined ? -1.1 : from) * Math.exp(-s / 0.16);
        if (up < 0.07 && s < long * 0.7) tilt = Math.max(tilt, 0.1);
        if (up > wall && s > 0.2) tilt = Math.min(tilt, -0.3);
        const r = thick * (1 - 0.55 * Math.min(1, s / long)) * (1 + 0.5 * noise(s / 0.3 + own, 7) + 0.25 * noise(s / 0.11 + own, 9)) * (from !== undefined ? 1 + 0.7 * Math.exp(-s / 0.05) : sunk ? 0.1 + 0.9 * smooth(0, 0.26, s) : 1), last = P[P.length - 1];
        // (never standing up over the wall's top; and where a cliff rises in its way it goes in under it rather than straight up)
        const lip = from === undefined ? Math.exp(-s / 0.09) : 0, y = Math.min(base(l) + up, high(l, 0.2) + r * 0.4, last ? last.y + 0.9 * STEP : 9), o = face(l, y) - r * 0.3 - over * smooth(0, 0.2, s) - 0.03 * smooth(0.07, 0, up) + 0.24 * lip, [x, z] = put(l, o);
        P.push({ x, z, y: (lip > 0.05 ? Math.max(y, land.at(x, z) + r * 0.2) : y) - sunk * r * lip, r, l, up, tilt });
        if (y < foot(l) - r - 0.015) break;
        l += way * Math.cos(tilt) * STEP; up += Math.sin(tilt) * STEP;
      }
      P.slice(-5).forEach((p, i) => { p.r *= 0.9 - 0.19 * i; });   // (to a tip, wherever it gives out)
      return P.length > 5 ? P : null;
    };
    const flat = Array.from({ length: Math.ceil(2 * reach / 0.06) + 1 }, (_, i) => { const l = -reach + i * 0.06, r = 0.036 * (1 + 0.7 * noise(l / 0.6, 5 + sx * 7 + sz * 13) + 0.3 * noise(l / 0.17, 8 + sx)), [x, z] = put(l + 0.02 * noise(l / 0.3, 2), -0.012 - r * 0.4 + 0.03 * noise(l / 0.4, 11 + sz)); return { x, z, y: base(l) - 0.002 + 0.05 * noise(l / 0.35, 4 + sx + sz * 3), r }; });
    add(flat, 8);
    for (let k = 0, n = 9; k < n; k++) {
      const way = k % 2 ? 1 : -1, l = (k + R(0.1, 0.9)) / n * 2 * PLAY - PLAY - way * 0.5, thick = R(0.026, 0.046) * (k % 3 ? 1 : 1.35);
      const P = grow(Math.max(-PLAY, Math.min(PLAY, l)), wall + R(0, 0.06), way, thick, R(1.3, 3), 0.008 * (k % 3));
      if (!P) continue;
      hairs(add(P, 10), 5);
      for (let f = 0, many = 2 + (random() * 2 | 0); f < many; f++) {   // it forks, each fork off its own way, and some of those again
        const at = P[Math.floor((f + R(0.3, 0.9)) / many * 0.8 * P.length)], C = at.up > 0.05 && grow(at.l, at.up, random() < 0.8 ? way : -way, at.r * R(0.45, 0.7), R(0.4, 1.3), 0.004, at.tilt + (random() < 0.5 ? -1 : 1) * R(0.5, 1));
        if (!C) continue;
        hairs(add(C, 6), 2);
        const p = C[C.length >> 1], D = p.up > 0.08 && grow(p.l, p.up, random() < 0.6 ? way : -way, p.r * 0.6, R(0.25, 0.6), 0, p.tilt + (random() < 0.5 ? -0.8 : 0.8));
        if (D) add(D, 4);
      }
    }
    // stilts: let go of a root on the wall and bow out and down, to stand in the water, most of them parting again on the way
    const stand = (q, thick, way, far) => {
      const turn = R(0, 6), end = [q.x - sx * far + (sz ? way : 0), q.z - sz * far + (sx ? way : 0)], y1 = land.at(...end) - 0.03, P = Array.from({ length: 13 }, (_, i) => {
        const u = i / 12, out_ = 1 - (1 - u) ** 1.7, w = way * u + 0.022 * Math.sin(u * 6 + turn) * u * (1 - 0.5 * u), o = far * out_ + 0.012 * Math.sin(u * 8 + turn * 2) * u;
        return { x: q.x - sx * o + (sz ? w : 0), z: q.z - sz * o + (sx ? w : 0), y: q.y + (y1 - q.y) * u ** 1.7 + 0.006 * Math.sin(u * 11 + turn), r: thick * (1 - 0.25 * u + 0.1 * Math.sin(u * 17 + turn) + 0.6 * smooth(0.12, 0, u) + 0.35 * smooth(0.8, 1, u)) };
      });
      add(P, thick > 0.004 ? 6 : 4, true); return P;
    };
    const held = stilts ? out.filter((r) => r.sides > 5).slice(1) : [];
    for (let k = 0, t = 0; held.length && k < stilts && t < stilts * 9; t++) {
      const { P } = held[Math.floor(random() * held.length)], q = P[Math.floor(random() * P.length)], l = sx ? q.z : q.x; if (Math.abs(l) > PLAY - 0.2 || q.y - foot(l) < 0.09) continue;
      const S = stand(q, Math.min(q.r * 0.6, R(0.0045, 0.0095)), R(-0.13, 0.13), R(0.1, 0.24)); k++;
      for (let f = 0; f < 2; f++) if (random() < 0.6) { const c = S[Math.floor(R(3, 9))]; stand(c, c.r * 0.65, (f ? 1 : -1) * R(0.03, 0.12), R(0.02, 0.09)); }
    }
    // or, with none, where the river runs through, close together, to its bed
    for (let l = -PLAY + 0.1; l < PLAY - 0.05; l += R(0.05, 0.075)) {   // (and thinning out up its banks)
      if (stilts || land.shore(...put(l, -0.02)) >= 0.04 + 0.2 * random()) continue;
      const lean = R(-0.04, 0.04), y0 = foot(l + lean) - 0.02, y1 = base(l) + wall + 0.05, r = R(0.011, 0.024), turn = R(0, 6);
      add(Array.from({ length: 13 }, (_, i) => { const u = i / 12, [x, z] = put(l + lean * u * u + 0.016 * Math.sin(u * 7 + turn), 0.01 - r + 0.012 * Math.sin(u * 5 + turn * 2)); return { x, z, y: y1 + (y0 - y1) * u, r: r * (1.15 - 0.45 * u + 0.2 * Math.sin(u * 13 + turn) + 0.9 * smooth(0.8, 1, u)) }; }), 6);
    }
    return out;
  });
}

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSkin;     // along the root (m), round it (0..1), how often its bark repeats round it, a number of its own
attribute vec2 aDeep;     // how open it lies to the light (0 behind it, or under another), how thick it is (m)
varying vec3 vAt, vN;
varying vec4 vSkin;
varying vec2 vDeep;
void main() {
  vAt = position; vN = normal; vSkin = aSkin; vDeep = aDeep;
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vAt, vN;
varying vec4 vSkin;
varying vec2 vDeep;
uniform vec3 uBarkA, uBarkB, uMossA, uMossB, uCrust;
uniform float uSap, uGrain;     // (uGrain: how short the plates of its bark are, along it)
#define HAS_ULAND
uniform highp sampler2D uLand;
uniform sampler2D uPaint;
${SHARED}${WOOD}
//head
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt; float far = length(eye), s = vSkin.x, own = vSkin.w, open = vDeep.x;
  Wood W = woodAt(vAt, normalize(vN), vSkin * vec4(uGrain, 1.0, 1.0, 1.0), vDeep.y, open, far, uBarkA, uBarkB, uMossA, uMossB, uCrust);
  vec3 n = W.n, col = W.col; vec4 tuft = W.tuft; float high = W.high, moss = W.moss;
  // the light on it, as on the ground (jungle-shader.js LAND)
  vec4 w = texture2D(uWeave, onMap(vAt.xz)), ground = texture2D(uGlowMap, onMap(vAt.xz));
  float foot = smoothstep(0.13, -0.005, vAt.y - texture2D(uLand, onMap(vAt.xz)).r), dark = texture2D(uPaint, onMap(vAt.xz)).g;
  float seam = foot * foot;
  col = mix(col, uMossA * 0.55, foot * 0.65 * (1.0 - moss));
  vec3 moon = uMoon * canopy(vAt.xz) * (1.0 - 0.92 * dark), j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d2 = dot(j, j), rained = wetAt(vAt.xz), damp = max(rained, 0.6 * (1.0 - moss) * smoothstep(0.75, 0.35, open));
  col *= (1.0 - 0.35 * damp) * (1.0 - 0.68 * seam);
  vec3 half_ = normalize(j * inversesqrt(d2 + 1e-6) + eye / far), light = uJellyColor * uJellyLight / (d2 + uJellySoft.x);
  vec3 skyShade = mix(vec3(1.0), vec3(0.78, 0.89, 1.06), dark * 0.5);
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.48 * dark) * skyShade + moon * max(0.0, dot(n, uMoonDir)) + light * 1.25 * mix(uJellySoft.y * 0.6, 1.0, max(0.0, dot(j / sqrt(d2 + 1e-6), n))) + ground.rgb * 2.2 * uEmit;
  col *= L * open * (0.7 + 0.7 * high);
  col += (light * 0.16 + moon * 0.1) * open * (0.25 + 0.75 * damp) * (1.0 - 0.8 * moss) * high * pow(max(0.0, dot(n, half_)), 22.0);
  col += wetSky(n, eye / far, damp * open * (1.0 - moss) * high);
  //last
  float sick = w.b * w.b;
  col = mix(col, col * vec3(0.34, 0.24, 0.24), min(1.0, w.b * 1.3));
  col += mix(uPulse, uCorrupt, min(1.0, 1.5 * w.b)) * uEmit * uSap * W.sap * (0.8 + 0.15 * sin(uT * 0.8 - s * 2.5 + own) + 2.6 * w.r * (1.0 - 0.8 * w.b) + uBlight * sick);
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, 0.3, ground.a) * 0.6);
  gl_FragColor = vec4(mix(col, uFarOff, hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// the material: also, a land's own lines for it (mire-water.js SOAK: `head` before main, `last` once it is lit, `far` what it fades into)
export function rootSkin(uniforms, name, also = {}) {
  const c = (n, d) => ({ value: lit(n, d) });
  return new THREE.ShaderMaterial({ name, vertexShader: VERTEX, fragmentShader: FRAGMENT.replace('//head', also.head || '').replace('//last', also.last || '').replace('uFarOff', also.far || (uniforms.uForestWay ? 'forestAir(-eye)' : 'uHaze')), uniforms: { ...uniforms, uDetail: { value: closeUp() }, uSap: { value: LOOK.num('jungle-rim-sap', 1) }, uGrain: { value: LOOK.num('jungle-rim-grain', 1) }, uCrust: c('jungle-rim-lichen', '#7c897c'), uBarkA: c('jungle-bark-a', '#2b211c'), uBarkB: c('jungle-bark-b', '#8a7058'), uMossA: c('jungle-moss-a', '#2b3a2c'), uMossB: c('jungle-moss-b', '#667654') } });
}

export class Rim {
  // shape: rimRoots' own. fall: how far what they lie on leans back from upright (0 a wall, 1 level ground), so what faces into it is dark and never drawn
  constructor(root, uniforms, land, random, noise, { name = 'the wall\'s roots', skin = rootSkin(uniforms, name), shape, fall = 0 } = {}) {
    this.meshes = rimRoots(land, random, noise, shape).map((side) => this.build(side, land, fall)).map(({ g, spans }) => {
      const m = new THREE.Mesh(g, skin); m.name = name; m.userData.structural = false; m.userData.noCollide = m.userData.noCameraFade = true; m.userData.spans = spans; root.add(m);
      return m;
    });
    this.near({ x: 0, z: 0 }, 1);
  }

  // a side's roots, as one mesh: corners, and for each stretch of the wall its triangles drawn finely and not
  build(side, land, fall) {
    const places = [], nor = [], skin = [], deep = [], spans = Array.from({ length: SPANS }, () => ({ fine: [], far: [], x: 0, z: 0 }));
    const [sx, sz] = side[0].side, level = Math.sqrt(1 - fall * fall), along = (p) => (sx ? p.z : p.x), out = new THREE.Vector3(sx, 0, sz), T = new THREE.Vector3(), N = new THREE.Vector3(), B = new THREE.Vector3(), q = new THREE.Vector3();
    // every root's points by where they lie along the wall, to find what lies over what
    const bin = (v) => Math.round((v + HALF) / 0.08), bins = Array.from({ length: bin(HALF) + 2 }, () => []);
    side.forEach((root, k) => { if (root.sides > 3) for (const p of root.P) bins[Math.max(0, Math.min(bins.length - 1, bin(along(p))))].push({ ...p, k }); });
    side.forEach(({ P, sides, own, free }, k) => {
      const n = P.length, ring = sides + 1, grid = [], dirs = [], frames = [], S = [0], thick = Math.max(...P.map((p) => p.r)), often = repeats(thick), lobes = sides > 6 ? 1 : 0.5;
      for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)]; dirs.push(new THREE.Vector3(b.x - a.x, b.y - a.y, b.z - a.z).normalize()); if (i) S.push(S[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y, P[i].z - P[i - 1].z)); }
      N.copy(out);   // carried back along it from its end, so it never spins
      for (let i = n - 1; i >= 0; i--) { N.addScaledVector(dirs[i], -N.dot(dirs[i])); if (N.lengthSq() < 1e-4) N.set(sz, 0, sx); N.normalize(); frames[i] = N.clone(); }
      for (let i = 0; i < n; i++) {
        B.crossVectors(dirs[i], frames[i]);
        for (let j = 0; j < sides; j++) {
          const A = j / sides * TAU, R = P[i].r * fused(A, S[i], own, lobes), c = Math.cos(A) * R, d = Math.sin(A) * R, F = frames[i];
          grid.push([P[i].x + F.x * c + B.x * d, P[i].y + F.y * c + B.y * d, P[i].z + F.z * c + B.z * d]);
        }
      }
      const from = places.length / 3, facing = [];
      for (let i = 0; i < n; i++) for (let j = 0; j <= sides; j++) {
        const J = j % sides, g = (a, b) => grid[Math.max(0, Math.min(n - 1, a)) * sides + (b + sides) % sides], at = g(i, J), a = g(i - 1, J), b = g(i + 1, J), l = g(i, J - 1), r = g(i, J + 1);
        T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); q.set(r[0] - l[0], r[1] - l[1], r[2] - l[2]); q.cross(T).normalize();
        if (q.x * (at[0] - P[i].x) + q.y * (at[1] - P[i].y) + q.z * (at[2] - P[i].z) < 0) q.negate();
        const back = (q.x * sx + q.z * sz) * level - q.y * fall; facing.push(free ? -1 : back);
        let open = (1 - 0.7 * smooth(-0.3, 0.7, back)) * (0.3 + 0.7 * smooth(-0.015, 0.09, at[1] - land.at(at[0] - sx * 0.04, at[2] - sz * 0.04)));
        const here = bin(sx ? at[2] : at[0]); let shut = 0;
        if (sides > 3) for (let e = here - 1; e <= here + 1; e++) for (const p of bins[e] || []) if (p.k !== k) { const x = p.x - at[0], y = p.y - at[1], z = p.z - at[2], d = Math.hypot(x, y, z); if (d < p.r + 0.05 && (x * q.x + y * q.y + z * q.z) > 0) shut = Math.max(shut, 1 - Math.max(0, d - p.r) / 0.05); }
        open *= 1 - 0.7 * shut;
        places.push(...at); nor.push(q.x, q.y, q.z); skin.push(S[i], j / sides, often, own); deep.push(open, P[i].r);
      }
      const quad = (list, i, j, e, f) => {   // (what faces the rock is never seen)
        const a = i * ring + j, b = i * ring + j + f, c = (i + e) * ring + j, d = c + f;
        if (Math.min(facing[a], facing[b], facing[c], facing[d]) > 0.35) return;
        list.push(from + a, from + b, from + c, from + c, from + b, from + d);
      };
      for (let i = 0; i < n - 1; i++) {   // (three rings together, as they are drawn from afar, or there'd be a gap where the two ways meet)
        const span = spans[Math.max(0, Math.min(SPANS - 1, Math.floor((along(P[i - i % 3]) / HALF + 1) / 2 * SPANS)))];
        for (let j = 0; j < sides; j++) quad(span.fine, i, j, 1, 1);
        if (sides > 3 && i % 3 === 0) for (let j = 0; j < sides; j += 2) quad(span.far, i, j, Math.min(3, n - 1 - i), 2);
      }
    });
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(places, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('aSkin', f(skin, 4)); g.setAttribute('aDeep', f(deep, 2));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(spans.reduce((s, p) => s + Math.max(p.fine.length, p.far.length), 0)), 1).setUsage(THREE.DynamicDrawUsage));
    spans.forEach((p, i) => { const l = ((i + 0.5) / SPANS * 2 - 1) * HALF; p.x = sx ? sx * PLAY : l; p.z = sz ? sz * PLAY : l; p.fine = Uint16Array.from(p.fine); p.far = Uint16Array.from(p.far);
      const box = new THREE.Box3(); for (const k of p.fine) box.expandByPoint(q.fromArray(places, k * 3)); for (const k of p.far) box.expandByPoint(q.fromArray(places, k * 3)); p.ball = box.getBoundingSphere(new THREE.Sphere()); p.ball.radius += 0.1; });   // (0.1: the view may go on a little before it is looked over again)
    g.computeBoundingSphere();
    return { g, spans };
  }

  // draws finely what lies within `reach` of the jelly (P), and only what is in the camera's view (all of it with none); its triangles are put together again only when that changes
  near(P, reach, camera = null) {
    if (camera) { camera.updateMatrixWorld(); _view.setFromProjectionMatrix(_vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth); }
    for (const m of this.meshes) {
      let key = 1; for (const p of m.userData.spans) key = key * 3 + (p.now = camera && !_view.intersectsSphere(p.ball) ? 0 : Math.hypot(p.x - P.x, p.z - P.z) < reach ? 2 : 1);   // (3 to the 18th: well within a whole number)
      if (key === m.userData.key) continue;
      m.userData.key = key; const ix = m.geometry.index; let k = 0;
      for (const p of m.userData.spans) if (p.now) { const list = p.now > 1 ? p.fine : p.far; ix.array.set(list, k); k += list.length; }
      ix.needsUpdate = true; m.geometry.setDrawRange(0, k);
    }
  }
}

// the thread that runs in it, as points [x, z] once round
export const rimLine = () => { const out = [], P = PLAY + 0.04, at = (a, b) => out.push([a, b]); for (let i = 0; i < 210; i++) { const l = -P + 2 * P * i / 210; at(l, -P); at(P, l); at(-l, P); at(-P, -l); } return out.filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < HALF); };
