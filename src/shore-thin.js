// The Paleshore's clear salt, which its tide comes up through. Here and there on the pan a skin of clear salt lies over a pocket of old brine (`land.thins`:
// shore-land.js digs them). It carries whoever swims on to it or stands there, for as long as they like. Come down on it from a jump and it breaks: old brine that
// stings and slows until you are out. A heavy bug falls through by itself and wades. And the tide held under the salt breaks it, from below (shore-tide.js). It
// grows back while the shore sleeps, and it melts for good, with no burst, where the river has come
//
// What it does to a run is `tick`, how it looks is `update` (shore.js PARTS). Costs: one draw for all the skins.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';
import { HALF, rng } from './jungle-land.js';
import { SHARED, standsOut } from './jungle-shader.js';
import { SALT } from './shore-salt.js';
import { corruption } from './vfx.js';
import { SKY } from './shore-horizon.js';
import { Tide } from './shore-tide.js';

// Every number of it: guesses, to be judged by playing
export const THIN = {
  on: true,         // the switch: false, and no pocket is dug and no skin grows
  lands: 0.07,      // m: coming down on it from higher than this breaks it (a full jump is 0.2); swimming on and standing never do
  hurt: 2,          // Health, before the stage's `power`, that the old brine under it takes when it does
  slow: 0.35,       // the share of its speed the jelly loses in a broken one, until it is out
  heavy: 0.044,     // m: a bug bigger than this falls through (a Praying mantis, a Stag beetle; not a House spider)
  stuck: 0.7,       // the share of its speed any bug loses down there
  back: 20,         // s it takes to grow back
};

const TAU = Math.PI * 2, STILL = 3, MOST = 9;       // STILL: s a broken skin lies open before it starts back; MOST: the most skins there are
const f = (x) => x.toFixed(5), flat = (a, b, c, d) => Math.hypot(a - c, b - d);
const _p = new THREE.Vector3();
const say = (what, pos, hard) => bus.emit('shore_sound', { what, pos, hard });

// --- shapes. Everything here is made of flat faces, each with its own normal: `out(points, more)` adds a triangle, `more` what its corners share (`round`: the way its light leans, so a plate is no cut stone)
function shell(names) {
  const at = { position: [], normal: [] }, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (const [n] of names) at[n] = [];
  return {
    face(p, q, r, more) {
      a.fromArray(p); b.fromArray(q).sub(a); c.fromArray(r).sub(a); b.cross(c).normalize(); if (more.round) b.add(c.fromArray(more.round)).normalize();
      for (const [i, v] of [p, q, r].entries()) { at.position.push(...v.slice(0, 3)); at.normal.push(b.x, b.y, b.z); for (const [n] of names) { const m = more[n]; at[n].push(...(Array.isArray(m[0]) ? m[i] : m)); } }
    },
    done(into) { into.setAttribute('position', new THREE.Float32BufferAttribute(at.position, 3)); into.setAttribute('normal', new THREE.Float32BufferAttribute(at.normal, 3)); for (const [n, k] of names) into.setAttribute(n, new THREE.Float32BufferAttribute(at[n], k)); return into; },
  };
}
// --- the skins. aAt: which one, a number of the piece's own, m from the skin's rim, m from the piece's edge; aMid: the piece's middle (x, z), how far that is from the rim
function skins(thins, random) {
  const G = shell([['aAt', 4], ['aMid', 3]]);
  thins.forEach((s, i) => {
    const from = (x, z) => s.edge(Math.atan2(z - s.z, x - s.x)) - flat(x, z, s.x, s.z), rim = Array.from({ length: 30 }, (_, k) => { const a = k / 30 * TAU, r = s.edge(a) * 1.06; return [s.x + Math.cos(a) * r, s.z + Math.sin(a) * r]; }), mids = [];
    for (let t = 0; t < 1400; t++) { const x = s.x + (random() * 2 - 1) * s.r * 1.3, z = s.z + (random() * 2 - 1) * s.r * 1.3; const big = 0.011 + 0.034 * random() ** 1.4; if (from(x, z) > 0.004 && mids.every((m) => flat(m[0], m[1], x, z) > big + m[2])) mids.push([x, z, big]); }
    for (const [x, z, big] of mids) {
      let cell = rim;      // cut down to what lies nearer to this middle than to any other
      for (const [a, b, wide] of mids) if (a !== x || b !== z) { const u = a - x, v = b - z, c = (a * a + b * b - x * x - z * z + big * big - wide * wide) / 2, side = (p) => c - p[0] * u - p[1] * v, next = []; cell.forEach((p, k) => { const q = cell[(k + 1) % cell.length], d = side(p), e = side(q); if (d >= 0) next.push(p); if (d * e < 0) next.push([p[0] + (q[0] - p[0]) * d / (d - e), p[1] + (q[1] - p[1]) * d / (d - e)]); }); cell = next; }
      if (cell.length < 3) continue;
      const own = random(), at = (p, edge) => [i, own, from(p[0], p[1]), edge], mid = [x, z, from(x, z)], near = Math.min(...cell.map((p, k) => { const q = cell[(k + 1) % cell.length], l = flat(...p, ...q) || 1; return Math.abs((q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0])) / l; }));
      // no edge is straight: each breaks to one side and the other, and the piece beyond breaks with it
      cell = cell.flatMap((p, k) => { const q = cell[(k + 1) % cell.length], l = flat(...p, ...q), way = p[0] < q[0] ? 1 : -1, bent = (t, turn) => { const o = 0.13 * way * Math.sin((p[0] + q[0]) * 2300 + (p[1] + q[1]) * 1700 + (way > 0 ? t : 1 - t) * turn); return [p[0] + (q[0] - p[0]) * t - (q[1] - p[1]) * o, p[1] + (q[1] - p[1]) * t + (q[0] - p[0]) * o]; }; return l < 0.012 ? [p] : l < 0.03 ? [p, bent(0.5, 5)] : [p, bent(0.3, 9), bent(0.7, 9)]; });
      cell.forEach((p, k) => { const q = cell[(k + 1) % cell.length]; G.face([x, s.top, z], [q[0], s.top, q[1]], [p[0], s.top, p[1]], { aAt: [at([x, z], near), at(q, 0), at(p, 0)], aMid: mid }); });
    }
  });
  return G.done(new THREE.BufferGeometry());
}
const THIN_VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aAt; attribute vec3 aMid;
uniform vec4 uThin[${MOST}], uFrom[${MOST}];   // each skin: how far it has given (0..1), how much has grown back (1 whole), s since it broke, its size; where it first gave (x, z) and its middle
varying vec3 vW, vN; varying vec4 vAt; flat varying vec4 vThin, vFrom; varying float vShow, vAir;
void main() {
  int i = int(aAt.x + 0.5); vThin = uThin[i]; vFrom = uFrom[i]; vAt = aAt; vW = position; vN = vec3(0.0, 1.0, 0.0); vShow = 1.0;
  float own = aAt.y, t = vThin.z; vec3 off = position - vec3(aMid.x, position.y, aMid.y);
  vW.y += 0.012 * vThin.x * smoothstep(0.0, 0.6 * vThin.w, vAt.z) * step(1.0, vThin.y);        // the swell under it: it bulges
  if (vThin.y < 1.0) {
    // broken. What was under it goes first, the pieces tip and slide under; round the rim some are left leaning, till it grows back over them
    float stays = step(aMid.z, 0.3 * vThin.w) * step(own, 0.6), go = smoothstep(0.0, 0.3, t - distance(aMid.xy, vFrom.xy) * 1.1), a = own * 40.0, back = smoothstep(0.0, 0.12, vThin.y);
    vec2 way = normalize(mix(vec2(cos(a), sin(a)), (vFrom.zw - aMid.xy) / (distance(vFrom.zw, aMid.xy) + 1e-4), 0.6 * stays + 0.2)); float tip = go * mix(0.35 + 0.5 * own, 0.3, stays) * (1.0 - back);
    if (stays < 0.5 && t > 1.9) { go = 0.0; tip = 0.0; }           // (what grows back is drawn on the same pieces, lying flat again)
    off.y -= dot(off.xz, way) * tan(tip); vN = normalize(vec3(way.x * tip, 1.0, way.y * tip));
    vW = vec3(aMid.x, position.y, aMid.y) + off; vW.y -= stays > 0.5 ? 0.004 * tip : go * (0.006 + 0.03 * smoothstep(0.15, 1.6, t));
    vShow = stays > 0.5 ? smoothstep(-1.0, -0.1, vThin.y) : t > 1.9 ? 0.0 : 1.0 - smoothstep(0.5 + 0.6 * own, 1.1 + 0.7 * own, t);
  }
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const THIN_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
${SALT}
uniform sampler2D uLand; uniform vec3 uSaltA, uSaltB, uBrine, uSwellLit; uniform vec4 uGlass;   // uGlass: look.css --shore-thin
varying vec3 vW, vN; varying vec4 vAt; flat varying vec4 vThin, vFrom; varying float vShow, vAir;
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// hairlines out from a point: each bends its own way and ends where it likes
float star(vec2 q, float many, float reach, float seed, float wide, float px) {
  float r = length(q), a = atan(q.y, q.x) / 6.2831853 * many + seed + 0.9 * (texture2D(uNoise, vec2(r * 4.0 + seed, seed * 3.1)).g - 0.5) + 0.12 * (texture2D(uNoise, q * 7.0 + seed).g - 0.5), ray = floor(a + 0.5), l = reach * (0.45 + 0.55 * dice(vec2(mod(ray, many), seed)));
  return smoothstep(wide + px, wide * 0.4, abs(a - ray) * 6.2831853 / many * r) * smoothstep(l, l * 0.7, r) * min(1.0, (wide + 0.25 * px) / (0.5 * px + 1e-5));
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz; vec3 eye = cameraPosition - vW, v = normalize(eye); float far = length(eye), px = max(length(dFdx(vW)), length(dFdy(vW)));
  vec4 a = texture2D(uNoise, p * 1.7 + vAt.x * 0.31), b = texture2D(uNoise, p * 7.1), c = texture2D(uNoise, p * 21.0); float size = vThin.w, load = vThin.x, in_ = vAt.z;
  const float e = ${f(0.5 / 176)}; vec2 m = p * ${f(1 / (2 * HALF))} + 0.5; float bed = (texture2D(uLand, m + vec2(e, e)).r + texture2D(uLand, m + vec2(-e, e)).r + texture2D(uLand, m + vec2(e, -e)).r + texture2D(uLand, m - vec2(e, e)).r) * 0.25, deep = vW.y - bed;
  // where it lies on the rim it is thick and white, further in clear and dark
  float there = smoothstep(0.0, 0.004, deep + 0.004 * (b.g - 0.5) + 0.003 * (c.g - 0.5)) * smoothstep(-0.006, 0.002, in_ + 0.02 * (b.a - 0.5)), white = smoothstep(0.02, 0.0, deep + 0.012 * (b.g - 0.5) + 0.01 * (a.g - 0.5)), alpha = uGlass.x, thin = 0.0;
  alpha = mix(alpha, uGlass.w, awakeAt(p));       // (what lives in the brine shows through it)
  if (vThin.y < 1.0 && vShow < 0.5) {
    // growing back, from the rim in: feathers of it, clear, with a white edge that is still wet
    float to = vThin.y * size * 1.15, ragged = 0.32 * size * (b.g - 0.5) + 0.3 * size * (a.g - 0.5), on = to - in_ + ragged * smoothstep(0.0, 0.1, vThin.y); if (on < 0.0 || vThin.y <= 0.0) discard;
    thin = 1.0 - vThin.y; there *= smoothstep(0.0, 0.006, on); white = max(white, 0.75 * smoothstep(0.016, 0.0, on)); alpha *= 0.55 + 0.45 * vThin.y;
  } else alpha *= vShow;
  vec3 n = normalize(vN + vec3(b.g - 0.5, 0.0, b.a - 0.5) * 0.09 + vec3(c.g - 0.5, 0.0, c.b - 0.5) * 0.05), r = reflect(-v, n); r.y = abs(r.y);
  vec3 j = uJ + vec3(0.0, 0.05, 0.0) - vW; float near = dot(j, j); vec3 light = uSky * 0.6 + uMoon * max(0.0, dot(n, uMoonDir)) * 0.9 + uJellyColor * uJellyLight * 1.2 / (near + 0.008);
  vec3 col = mix(uBrine * (0.55 + 0.5 * a.r), uSaltA * 0.55, 0.35 * smoothstep(0.4, 0.75, a.g * 0.6 + b.r * 0.4)) * light;
  // old air is frozen under it: strings of small flat bubbles, a little way down
  vec2 under = p - v.xz / max(0.35, v.y) * 0.007;
  for (int i = 0; i < 2; i++) { float cell = i == 0 ? 0.0135 : 0.0075; vec2 g = floor(under / cell), q = fract(under / cell) - 0.5; float own = dice(g + vAt.x * 7.0), w = 0.12 + 0.24 * dice(g + 3.0), d = length(q - 0.4 * (vec2(dice(g + 11.0), dice(g + 23.0)) - 0.5)), s = px / cell, on = step(0.66, own) * smoothstep(0.5, 0.64, texture2D(uNoise, under * 2.6 + 0.37).g); col += uSaltB * light * on * uGlass.z * (smoothstep(w + s, w, d) * 0.35 + smoothstep(0.08 + s, 0.02, abs(d - w)) * 0.65) * (1.0 - white) * min(1.0, 1.3 * w / s); }
  // the tide coming up under it: cold light from below, and bubbles in a rush, growing as they rise
  if (load > 0.0 && vThin.y >= 1.0) {
    float rush = 0.0; for (int i = 0; i < 3; i++) { float cell = 0.03 - 0.007 * float(i); vec2 g = floor(under / cell + float(i) * 3.7), q = fract(under / cell + float(i) * 3.7) - 0.5; float own = dice(g + 5.0 * float(i)), u = fract(uT * (1.6 + own) + own * 9.0), d = length(q - 0.4 * (vec2(dice(g + 11.0), dice(g + 23.0)) - 0.5)), w = 0.06 + 0.26 * u; rush += (smoothstep(w, w * 0.7, d) * 0.4 + smoothstep(0.09, 0.02, abs(d - w))) * smoothstep(0.0, 0.2, u) * smoothstep(1.0, 0.8, u) * step(1.0 - load, dice(g + 41.0)); }
    col += uSwellLit * uEmit * load * (0.05 + 0.1 * load + 0.24 * rush) * (1.0 - 0.6 * white);
  }
  // a few old hairlines in it, and the new ones: from under the feet first, then along the edges it will break by
  vec2 w1 = vFrom.zw + size * 0.5 * vec2(sin(vAt.x * 2.4), cos(vAt.x * 2.4)), w2 = vFrom.zw - size * 0.42 * vec2(sin(vAt.x * 2.4 + 0.9), cos(vAt.x * 2.4 + 0.9));
  float old = max(star(p - w1, 7.0, size * 0.55, vAt.x + 0.2, 0.0004, px), star(p - w2, 5.0, size * 0.4, vAt.x + 3.7, 0.0004, px)), reach = size * 2.2 * load, fresh_ = 0.0;
  if (load > 0.02) { float d = distance(p, vFrom.xy); fresh_ = max(star(p - vFrom.xy, 9.0, reach * 1.2, vAt.x + 9.1, 0.0007, px), smoothstep(0.0006 + px * 0.6, 0.0001, vAt.w) * smoothstep(reach, reach * 0.6, d + 0.05 * (b.g - 0.5)) * smoothstep(0.12, 0.4, load) * (0.2 + 0.8 * smoothstep(0.4, 0.6, b.r + 0.6 * load - 0.3))); }
  col = mix(col, uSaltB * light * 1.25, max(old * 0.5, fresh_ * 0.95) * (1.0 - thin));
  col = mix(col, uSaltB * light * (0.6 + 0.5 * c.g), white * 0.85);
  // glassier than any plate, and duller than brine
  float glance = 0.12 + 0.88 * pow(1.0 - max(0.0, dot(n, v)), 3.0); col += skyAt(r) * glance * uGlass.y * (1.0 - 0.7 * white) + uSaltB * uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 90.0) * 0.5;
  float miss = length(j - r * max(0.0, dot(j, r))); col += uJellyColor * exp(-miss * 26.0) * 0.16 * (0.4 + glance);
  col = mix(col, mistLit(vec3(0.0)), mistAt(vW, 0.0, texture2D(uGlowMap, m).a));
  float a_ = there * mix(alpha, 1.0, white * 0.6); if (a_ < 0.01) discard;
  gl_FragColor = vec4(mix(col, hazeOf(-v), vAir), a_);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

class Thins {
  constructor({ root, land, uniforms, seed, awakeAt }) {
    this.dust = [LOOK.color('shore-salt-b', '#a2a9b6'), LOOK.color('shore-rim', '#aab6c6'), LOOK.color('shore-salt-a', '#4a515f')]; this.land = land; this.awakeAt = awakeAt;
    const alive = (p) => (land.springs || []).some((q) => flat(p.x, p.z, q.x, q.z) < q.r + p.r * 1.4);      // (nothing grows over a living spring)
    this.list = land.thins.filter((p) => !alive(p)).map((p) => ({ ...p, top: p.y - 0.002, whole: true, laid: false, load: 0, seen: 0, told: 0, back: 1, since: 0, from: new THREE.Vector3(p.x, p.y, p.z) }));
    this.solids = []; if (!this.list.length) return;
    const V = (v) => Array.from({ length: MOST }, v), U = this.U = { uThin: { value: V(() => new THREE.Vector4(0, 1, 0, 1)) }, uFrom: { value: V(() => new THREE.Vector4()) }, uGlass: { value: new THREE.Vector4(...LOOK.nums('shore-thin', [0.88, 0.8, 0.45, 0.6])) } };
    const m = this.mesh = new THREE.Mesh(skins(this.list, rng(seed + 97)), new THREE.ShaderMaterial({ name: 'shore thin salt', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...uniforms, ...standsOut(), ...U }, vertexShader: THIN_VERTEX, fragmentShader: THIN_FRAGMENT }));
    m.name = 'thin salt'; m.frustumCulled = false; m.renderOrder = -1; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);   // (after the brine, before any Warning: it hides none)
    // what the jelly stands on: a flat sheet no one sees
    const none = new THREE.MeshBasicMaterial({ visible: false });
    for (const s of this.list) {
      const at = [0, 0, 0], ix = []; for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, r = s.edge(a) * 1.02; at.push(Math.cos(a) * r, 0, Math.sin(a) * r); ix.push(0, 1 + (k + 1) % 24, 1 + k); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals();
      const o = s.solid = new THREE.Mesh(g, none); o.name = 'thin salt'; o.position.set(s.x, s.top, s.z); o.userData.noCollide = o.userData.noCameraFade = true; root.add(o); this.solids.push(o);
    }
    this.beat = 0; this.heavy = THIN.heavy * (corruption.on ? LOOK.num('jungle-corrupt-size', 1) : 1);
    // (`thrown`: the tide has just thrown the jelly, and where that comes down is not its doing: shore-tide.js)
    bus.on('land', ({ pos, drop }) => { if (!this.thrown && drop > THIN.lands) this.fell = this.list.find((s) => s.whole && !s.load && this.holds(s, pos)); this.thrown = false; });
  }
  holds(s, p) { const d = flat(p.x, p.z, s.x, s.z); return d < s.r * 1.4 && d < s.edge(Math.atan2(p.z - s.z, p.x - s.x)); }
  // whole, it carries whoever comes: the jelly on its sheet, the bugs because the ground they crawl on (bug-crawl.js `over`) is that much higher there
  lay(s, crawl, on) {
    s.laid = on; s.solid.visible = on; if (!crawl) return;
    const step = 2 * crawl.half / (crawl.n - 1), q = Math.ceil(s.r * 1.4 / step), i0 = Math.round((s.x + crawl.half) / step), j0 = Math.round((s.z + crawl.half) / step);
    for (let j = j0 - q; j <= j0 + q; j++) for (let i = i0 - q; i <= i0 + q; i++) { _p.set(i * step - crawl.half, 0, j * step - crawl.half); if (this.holds(s, _p)) crawl.over[j * crawl.n + i] = on ? Math.max(0, s.top - this.land.at(_p.x, _p.z)) : 0; }
  }

  tick(run, dt) {
    const { crawl, list } = run.enemies, P = run.player.position, { fell } = this, beat = (this.beat -= dt) <= 0; this.fell = null; if (beat) this.beat = 0.1;
    const bugs = beat ? list.filter((e) => !e.dead && !e.proxy && !e.under && !e.T.fly) : [];
    for (const s of this.list) {
      const wet = (p) => p.y < s.top - 0.008 && this.holds(s, p);
      if (!s.whole) {
        this.mend(s, run, dt); if (!beat) continue;
        if (wet(P)) bus.emit('status_applied', { targetId: PLAYER, status: 'slow', strength: THIN.slow, duration: 0.25 });
        for (const e of bugs) if (wet(e.pos)) bus.emit('status_applied', { targetId: e.id, status: 'wade', more: THIN.stuck, duration: 0.25 });
        continue;
      }
      if (!s.laid) this.lay(s, crawl, true);       // (from the first moment of play on, so the bugs' map of the floor, made before, leads them over it: bug-nav.js)
      if (this.awakeAt(s.x, s.z) > 0.5) { this.break(s, run, s.from.set(s.x, s.top, s.z)); continue; }      // the river has come, and it melts from under
      if (run.phase !== 'explore') continue;      // (in a Boss fight it carries anyone)
      // swimming on to it, it creaks: it holds, but only just
      const on = Math.abs(P.y - s.top) < 0.02 && this.holds(s, P); if (on && !s.on) say('thin-crack', P.clone(), 0.3); s.on = on;
      if (s === fell) {
        this.break(s, run, P); juice.feel('impact');
        bus.emit('damage_taken', { targetId: PLAYER, amount: THIN.hurt, source: 'thin-salt', at: new THREE.Vector3(s.x, s.top - 0.03, s.z) });
      } else if (!s.load) { const e = bugs.find((e) => e.r > this.heavy && e.grounded && Math.abs(e.pos.y - s.top) < 0.03 && flat(e.pos.x, e.pos.z, s.x, s.z) < s.r * 0.6); if (e) this.break(s, run, e.pos); }
    }
  }
  break(s, run, at) {
    const { fx, enemies } = run;
    s.whole = false; s.load = 1; s.back = s.since = 0; s.from.copy(at); this.lay(s, enemies.crawl, false);
    for (const e of enemies.list) if (!e.dead && !e.under && e.grounded && this.holds(s, e.pos)) if (!e.proxy) e.grounded = false;   // (it falls in, as anything does)
    _p.set(at.x, s.top + 0.005, at.z); fx.burst(_p, this.dust, 14, 0.0055, 0.42, s.top - 0.02);
    this.shore?.ripples.push(at.x, at.z, 0.07, 1.6); say('thin-break', s.from.clone(), Math.min(1, 0.5 + s.r * 2));
  }
  mend(s, run, dt) {
    s.since += dt; s.load = Math.max(0, s.load - dt);
    if (this.awakeAt(s.x, s.z) > 0.5) { s.back = Math.max(-1, s.back - dt / 5); return; }       // the river has come: what little had grown goes again, and then (below 0) what was left leaning in it, for good
    if (s.since < STILL || this.holds(s, run.player.position) || run.enemies.list.some((e) => !e.dead && !e.proxy && !e.T.fly && this.holds(s, e.pos))) return;   // (it never closes over anyone)
    if ((s.back += dt / (THIN.back - STILL)) >= 1) this.heal(s);
  }
  heal(s) { s.whole = true; s.back = 1; s.load = s.seen = s.told = s.since = 0; }
  // (each lays itself again on the first tick: the fallen trees put back a map of the crawl kept from some night, when a sheet may have been broken)
  sleep() { this.list.forEach((s) => { this.heal(s); s.laid = false; }); this.thrown = false; this.fell = null; }

  update(dt, { shore }) {
    this.shore = shore;
    this.list.forEach((s, i) => { s.seen += (s.load - s.seen) * Math.min(1, dt * 16); this.U.uThin.value[i].set(s.seen, s.back, s.since, s.r); this.U.uFrom.value[i].set(s.from.x, s.from.z, s.x, s.z); });
  }
}

export function buildThins(ctx) {
  const thins = new Thins(ctx), tide = new Tide(ctx, thins);
  return {
    thins, tide, solids: thins.solids,
    tick(run, dt) { thins.tick(run, dt); tide.tick(run, dt); }, update(dt, view) { thins.update(dt, view); tide.update(); }, sleep() { thins.sleep(); tide.clear(); },
  };
}
