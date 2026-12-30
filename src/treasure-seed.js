// The Elderbell's gift of light in the new world: before a scheduled Treasure turns up, one ball of gold light sets off along one of its roots, then goes
// through the ground past the jelly, beating like a heart, and its pod opens where it stops. In the jungle it leaves the Elderbell itself; in the lands after,
// it comes in over the edge along the one root that reaches that far (elder-root.js). It is the same light in all four: gold in the ground means a Treasure.
//
// run.js (scheduleTreasures) asks how long the way is (`time`) and counts back from when the Treasure is due, so the pod is never late for it.
// It is apart from the teal pulses by its colour, by being one round thing with a beat of its own, and by a hush: they dim as it sets off.
//
// Two draws, only while it is about: the ball, and the trail it leaves in the ground (a ribbon written once as it sets off). `--seed-*` in look.css
import * as THREE from 'three';
import { LOOK } from './look.js';
import { SHARED, lit } from './jungle-shader.js';
import { smooth } from './jungle-land.js';

const MOST = 320, STEP = 0.04, HALF_WIDE = 0.11;   // points along it, how far apart (m), and half how wide its trail's light lies
export const LIGHT_WAY = 7;                            // m: the longest way it comes in the lands after the jungle, whose one root may be far from the jelly
const _p = new THREE.Vector3();
// its beat: a quick swell and a slow sinking back (0..1), `x` in beats
const beat = (x) => { const f = x - Math.floor(x); return smooth(0, 0.18, f) * (1 - smooth(0.18, 0.95, f)); };

export class TreasureSeed {
  // ways: its roots, each [x, z] points from where the light sets out. dims: the colours that go quiet for it. crawl: how high what lies on the ground is (bug-crawl.js). level(x, z): where the
  // water stands now. ripples: the land's. most: the longest way it is seen to come (m): from further off it wells up out of the ground on its way
  constructor(root, uniforms, { ways, dims, land, crawl, level, ripples, most = Infinity }) {
    Object.assign(this, { land, crawl, level, ripples, most }); this.dims = dims.map((now) => ({ now, own: now.clone() }));
    this.speed = LOOK.num('seed-speed', 0.55); this.stay = LOOK.num('seed-wake-stay', 6); this.quiet = LOOK.num('seed-hush', 0.65);
    this.color = new THREE.Color(LOOK.color('seed-light', '#ffd27a'));
    this.roads = ways.map((line) => {   // (and how far along each point is)
      const S = [0];
      for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
      return { line, S };
    });
    this.by = [0, 0]; this.best = { road: this.roads[0], i: 0, long: 0 };
    const g = this.geo = new THREE.BufferGeometry(), ix = [];
    this.at = new THREE.BufferAttribute(new Float32Array(MOST * 9), 3).setUsage(THREE.DynamicDrawUsage);
    this.way = new THREE.BufferAttribute(new Float32Array(MOST * 6), 2).setUsage(THREE.DynamicDrawUsage);
    for (let i = 1; i < MOST; i++) for (let j = 1; j < 3; j++) { const k = i * 3 + j; ix.push(k, k - 3, k - 1, k - 1, k - 3, k - 4); }
    g.setAttribute('position', this.at); g.setAttribute('aWay', this.way); g.setIndex(ix);
    this.size = LOOK.num('seed-size', 0.05); this.rate = LOOK.num('seed-beat', 1.1);
    this.uniforms = { ...uniforms, uSeed: { value: lit('seed-light', '#ffd27a') }, uRun: { value: new THREE.Vector3() }, uGrown: { value: 0 }, uSeedLook: { value: new THREE.Vector2(LOOK.num('seed-bright', 1.5), LOOK.num('seed-wake', 0.5)) }, uBeat: { value: new THREE.Vector2(0, this.rate) } };
    const put = (g, m, name) => { const M = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: this.uniforms, ...m })); M.name = name; M.frustumCulled = false; M.userData.noCollide = M.userData.noCameraFade = true; M.visible = false; root.add(M); return M; };
    // its trail: warmth soaked into the ground, a brighter pool where each beat fell, all of it sinking away
    this.mesh = put(g, {
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, side: THREE.DoubleSide,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec2 aWay; varying vec2 vWay, vAt; varying float vAir;
        ${SHARED}
        void main() { vWay = aWay; vAt = position.xz; vec4 mvPosition = viewMatrix * vec4(position, 1.0); vAir = 1.0 - hazeAt(-mvPosition.z) * 0.5; mvPosition.xyz *= 1.0 - 0.012 / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec2 vWay, vAt; varying float vAir; uniform vec3 uSeed, uRun; uniform float uGrown; uniform vec2 uSeedLook, uBeat;   // uBeat: the beat now (0..1), beats a second; uRun: how far the seed has run (m), its speed, how long its glow stays (s)
        ${SHARED}
        void main() {
        #include <logdepthbuf_fragment>
        float behind = uRun.x - vWay.x, off = vWay.y * vWay.y, moss = 0.6 + 0.8 * texture2D(uNoise, vAt * 0.9).g;
        float pool = 0.5 + 0.5 * cos(6.2832 * (vWay.x / uRun.y * uBeat.y - 0.18)), core = exp(-off * mix(26.0, 7.0, pool));
        float wake = smoothstep(-0.02, 0.05, behind) * smoothstep(uRun.z, 0.0, behind / uRun.y) * (1.0 - off) * core * moss * (0.35 + 0.65 * pool);
        float halo = exp(-(behind * behind / (${(HALF_WIDE * HALF_WIDE).toFixed(4)}) + off) * 3.2) * (1.0 - off) * (0.7 + 1.3 * uBeat.x) * uGrown;   // (the ground lit round the ball, on its beat)
        wake = (wake + halo) * smoothstep(0.0, 0.22, vWay.x);   // (it comes out of the root's shade, with no end to see)
        gl_FragColor = vec4(uSeed * wake * uSeedLook.y * vAir, 0.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }, 'treasure seed glow');
    // the ball: a hot heart in a soft glow with no edge, half in the ground, so what it goes under still shows its light
    this.body = put(new THREE.SphereGeometry(1, 28, 18), {
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vN, vEye; varying float vAir;
        ${SHARED}
        void main() { vec4 at = modelMatrix * vec4(position, 1.0); vN = position; vEye = cameraPosition - at.xyz; vec4 mvPosition = viewMatrix * at; vAir = 1.0 - hazeAt(-mvPosition.z) * 0.5; mvPosition.xyz *= 1.0 - 0.02 / length(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vN, vEye; varying float vAir; uniform vec3 uSeed; uniform vec2 uSeedLook, uBeat;
        ${SHARED}
        void main() {
        #include <logdepthbuf_fragment>
        float face = max(0.0, dot(normalize(vN), normalize(vEye))), soft = face * face, heart = smoothstep(0.62 - 0.12 * uBeat.x, 1.0, face);
        float drift = 0.75 + 0.5 * texture2D(uNoise, vN.xz * 0.35 + vN.y * 0.2 + uT * 0.05).g;
        gl_FragColor = vec4((uSeed * soft * drift * (0.55 + 0.6 * uBeat.x) + mix(uSeed, vec3(1.0), 0.45) * heart * (0.7 + 0.9 * uBeat.x)) * uSeedLook.x * vAir, 0.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }, 'treasure seed');
    this.on = false; this.t = 0; this.long = 0; this.sent = 0;
  }

  // The way to a spot: out along the root it can go furthest by, past the jelly (just ahead of it, the way it will lead), and on. Fills `by` and `best`
  find(P, spot) {
    const dx = spot.at[0] - P.x, dz = spot.at[2] - P.z, d = Math.hypot(dx, dz) || 1, by = this.by;
    by[0] = P.x + (dx * 0.25 - dz * 0.12) / d; by[1] = P.z + (dz * 0.25 + dx * 0.12) / d;
    let least = Infinity;
    for (const road of this.roads) for (let i = 0; i < road.line.length; i++) {
      const off = Math.hypot(road.line[i][0] - by[0], road.line[i][1] - by[1]), cost = road.S[i] * 0.7 + off;   // (rather along a root than off it)
      if (cost < least) { least = cost; this.best.road = road; this.best.i = i; this.best.long = road.S[i] + off; }
    }
    return Math.min(this.most, this.best.long + Math.hypot(spot.at[0] - by[0], spot.at[2] - by[1]));
  }
  // how long it would take there from now (s), at its one speed
  time(P, spot) { return this.find(P, spot) / this.speed; }

  // off it goes, to be there in `secs`
  send(P, spot, secs) {
    this.find(P, spot);
    const { road, i } = this.best, corners = [...road.line.slice(0, i + 1), [...this.by], [spot.at[0], spot.at[2]]], S = [0];
    for (let k = 1; k < corners.length; k++) S.push(S[k - 1] + Math.hypot(corners[k][0] - corners[k - 1][0], corners[k][1] - corners[k - 1][1]));
    const skip = Math.max(0, S[S.length - 1] - this.most), all = S[S.length - 1] - skip, n = Math.max(3, Math.min(MOST, Math.ceil(all / STEP) + 1)), pts = [];
    for (let k = 0, c = 1; k < n; k++) { const s = skip + all * k / (n - 1); while (c < S.length - 1 && S[c] < s) c++; const u = (s - S[c - 1]) / (S[c] - S[c - 1] || 1), a = corners[c - 1], b = corners[c]; pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
    // it rounds its corners, and off the root it feels its way like a rootlet, never dead straight
    for (let g = 0; g < 40; g++) for (let k = 1; k < n - 1; k++) for (const q of [0, 1]) pts[k][q] = (pts[k - 1][q] + 2 * pts[k][q] + pts[k + 1][q]) / 4;
    const from = Math.max(0, road.S[i] - skip), line = pts.map(([x, z], k) => {
      const s = all * k / (n - 1), a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (0.035 * Math.sin(s * 5.3 + all * 9) + 0.015 * Math.sin(s * 12.7)) * smooth(from, from + 0.4, s) * smooth(all, all - 0.4, s);
      return [x - (b[1] - a[1]) / d * w, z + (b[0] - a[0]) / d * w];
    });
    const { land, crawl } = this, over = (x, z) => { const r = crawl.rise(x, z); return r * smooth(0.17, 0.09, r); }, y = (x, z) => Math.max(land.at(x, z) + over(x, z), this.level(x, z)) + 0.006;   // (over roots and small stones, under what stands taller)
    let s = 0;
    line.forEach(([x, z], k) => {
      const a = line[Math.max(0, k - 1)], b = line[Math.min(n - 1, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      if (k) s += Math.hypot(x - a[0], z - a[1]);
      for (let j = 0; j < 3; j++) { const v = j - 1, X = x - (b[1] - a[1]) / d * v * HALF_WIDE, Z = z + (b[0] - a[0]) / d * v * HALF_WIDE; this.at.setXYZ(k * 3 + j, X, y(X, Z), Z); this.way.setXY(k * 3 + j, s, v); }
    });
    for (let g = 0; g < 3; g++) for (let k = 1; k < n - 1; k++) { const c = k * 3 + 1, o = this.at.getY(c); this.at.setY(c, Math.max(o, (this.at.getY(c - 3) + 2 * o + this.at.getY(c + 3)) / 4)); }   // (a slope up to a root, not a step)
    this.at.needsUpdate = this.way.needsUpdate = true; this.geo.setDrawRange(0, (n - 1) * 12);
    this.n = n; this.long = s; this.t = 0; this.secs = secs; this.on = true; this.beats = -1; this.sent++; this.mesh.visible = this.body.visible = true;
    this.uniforms.uRun.value.set(0, s / secs, this.stay);
  }

  // where along its way it is (m; where the seed is now, if not said)
  head(out, s = this.uniforms.uRun.value.x) {
    s = Math.min(this.long, Math.max(0, s)); const { way, at } = this; let k = Math.min(this.n - 1, Math.max(1, Math.ceil(s / this.long * (this.n - 1))));
    while (k > 1 && way.getX((k - 1) * 3) > s) k--; while (k < this.n - 1 && way.getX(k * 3) < s) k++;
    const a = way.getX((k - 1) * 3), u = Math.min(1, Math.max(0, (s - a) / (way.getX(k * 3) - a || 1)));
    return out.fromBufferAttribute(at, (k - 1) * 3 + 1).lerp(_p.fromBufferAttribute(at, k * 3 + 1), u);
  }

  // weave: the leaves lie down as it goes by
  update(dt, glow, weave) {
    if (!this.on) return;
    this.t += dt; const run = this.uniforms.uRun.value, b = beat(this.t * this.rate); run.x = this.t * run.y; this.uniforms.uBeat.value.x = b;
    const hush = 1 - this.quiet * smooth(0, 0.4, this.t) * (1 - smooth(1.2, 2.2, this.t));
    for (const d of this.dims) d.now.copy(d.own).multiplyScalar(hush);
    const grown = this.uniforms.uGrown.value = smooth(0, 0.6, this.t) * (1 - smooth(this.secs, this.secs + 0.35, this.t)); this.body.visible = grown > 0;   // (it wells up out of the root, and is the pod's in the end)
    if (grown > 0) {
      const n = Math.floor(this.t * this.rate);
      const at = this.head(HEAD), size = this.size * grown * (0.8 + 0.45 * b); at.y = Math.max(at.y, this.level(at.x, at.z) + 0.006); this.body.position.copy(at); this.body.scale.setScalar(size); weave?.spot(weave.press, at.x, at.z, 0.11, 5 * dt);
      if (n !== this.beats) { this.beats = n; this.ripples.push(at.x, at.z, 0.035, 0.6); }   // (each beat sends a ring out over water)
      at.y += 0.02; glow?.hold(at, this.color, (0.13 + 0.09 * b) * grown, 0.3 + 0.35 * b);   // (its light stands over the moss, so leaves never hide it whole)
    }
    if (this.t > this.secs + this.stay) this.clear();
  }

  clear() { this.on = this.mesh.visible = this.body.visible = false; for (const d of this.dims) d.now.copy(d.own); }
}
const HEAD = new THREE.Vector3();
