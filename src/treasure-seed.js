// The Elderbell's gift of light in the jungle: before a scheduled Treasure turns up, one swollen seed full of gold light leaves the Elderbell, heaves along
// one of its roots, breaks away under the moss past the jelly, and its pod opens where it stops.
//
// run.js (scheduleTreasures) asks how long the way is (`time`) and counts back from when the Treasure is due, so the pod is never late for it.
// It is apart from the teal pulses by its colour, by being one fat body that lurches along and pushes the leaves aside, and by a hush: they dim as it sets off.
//
// Two draws, only while it is about: its body, and the glow it leaves in the ground (a ribbon written once as it sets off). `--seed-*` in look.css
import * as THREE from 'three';
import { LOOK } from './look.js';
import { SHARED, lit } from './jungle-shader.js';
import { stepOut } from './jungle-elder.js';
import { smooth } from './jungle-land.js';

const MOST = 320, STEP = 0.04, HALF_WIDE = 0.09;   // points along it, how far apart (m), and half how wide its glow lies
const SICK = 1.9;                                   // m: the last of a root, which an Elite may have poisoned (jungle-elder.js)
const _p = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _side = new THREE.Vector3(), _up = new THREE.Vector3(), _m = new THREE.Matrix4();
const HEAVES = 1.7;                                 // how many times a second it heaves itself along

export class TreasureSeed {
  constructor(root, uniforms, elder, land, crawl) {
    this.land = land; this.crawl = crawl; this.dims = [uniforms.uPulse.value, elder.uniforms.uBell.value].map((now) => ({ now, own: now.clone() }));
    this.speed = LOOK.num('seed-speed', 0.9); this.stay = LOOK.num('seed-wake-stay', 4); this.quiet = LOOK.num('seed-hush', 0.65);
    this.color = new THREE.Color(LOOK.color('seed-light', '#ffd27a'));
    // each root from its foot out, as far as it is always sound, and how far along it each point is
    this.roads = land.roads.map((road) => {
      const line = [stepOut(road), ...road.slice(road.indexOf(stepOut(road)) + 1)], S = [0];
      for (let i = 1; i < line.length; i++) S.push(S[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
      return { line, S, end: Math.max(1, S.findIndex((s) => s > S[S.length - 1] - SICK)) };
    });
    this.by = [0, 0]; this.best = { road: this.roads[0], i: 0, long: 0 };
    const g = this.geo = new THREE.BufferGeometry(), ix = [];
    this.at = new THREE.BufferAttribute(new Float32Array(MOST * 9), 3).setUsage(THREE.DynamicDrawUsage);
    this.way = new THREE.BufferAttribute(new Float32Array(MOST * 6), 2).setUsage(THREE.DynamicDrawUsage);
    for (let i = 1; i < MOST; i++) for (let j = 1; j < 3; j++) { const k = i * 3 + j; ix.push(k, k - 3, k - 1, k - 1, k - 3, k - 4); }
    g.setAttribute('position', this.at); g.setAttribute('aWay', this.way); g.setIndex(ix);
    this.size = LOOK.nums('seed-size', [0.062, 0.034, 0.03]);
    this.uniforms = { ...uniforms, uSeed: { value: lit('seed-light', '#ffd27a') }, uHusk: { value: lit('pod-shell', '#875331') }, uRun: { value: new THREE.Vector3() }, uSeedLook: { value: new THREE.Vector2(LOOK.num('seed-bright', 1.5), LOOK.num('seed-wake', 0.3)) }, uSwell: { value: new THREE.Vector2() } };
    const put = (g, m, name) => { const M = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: this.uniforms, ...m })); M.name = name; M.frustumCulled = false; M.userData.noCollide = M.userData.noCameraFade = true; M.visible = false; root.add(M); return M; };
    // the glow it leaves in the ground: no line, only warmth soaked into the moss, most of it close behind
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
        varying vec2 vWay, vAt; varying float vAir; uniform vec3 uSeed, uRun; uniform vec2 uSeedLook;   // uRun: how far the seed has run (m), its speed, how long its glow stays (s)
        ${SHARED}
        void main() {
        #include <logdepthbuf_fragment>
        float behind = uRun.x - vWay.x, off = vWay.y * vWay.y, moss = 0.6 + 0.8 * texture2D(uNoise, vAt * 0.9).g;
        float wake = smoothstep(-0.03, 0.05, behind) * smoothstep(uRun.z, 0.0, behind / uRun.y) * exp(-off * 4.5) * (1.0 - off) * moss * (0.45 + 1.55 * exp(-behind * 5.0));
        gl_FragColor = vec4(uSeed * wake * uSeedLook.y * vAir, 0.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }, 'treasure seed glow');
    // the seed: a fat ribbed husk, pointed at both ends, half in the ground. A swelling goes through it from tail to nose as it heaves along,
    // and the light inside shows between its ribs and through its skin where it is stretched
    this.body = put(new THREE.SphereGeometry(1, 42, 26).rotateZ(-Math.PI / 2), {
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        uniform vec2 uSwell; varying vec3 vAt, vN, vOn; varying float vAir, vBig;   // uSwell: how far through its heave it is (turns), how grown it is
        ${SHARED}
        float bulge(float x) { float at = fract(uSwell.x) * 2.8 - 1.4, d = x - at; return exp(-d * d * 7.0); }
        vec3 shape(vec3 p) { float x = p.x, a = atan(p.z, p.y), big = bulge(x), r = pow(max(0.0, 1.0 - x * x), 0.18) * (1.0 - 0.16 * x) * (1.0 + 0.3 * big) * (0.93 + 0.09 * abs(cos(a * 3.5))); return vec3(x * (1.0 + 0.07 * cos(uSwell.x * 6.2832)), p.y * r, p.z * r); }
        void main() {
          vec3 p = normalize(position), t = normalize(cross(p, abs(p.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), b = cross(p, t);
          vec3 q = shape(p), n = cross(shape(normalize(p + t * 0.03)) - q, shape(normalize(p + b * 0.03)) - q); if (dot(n, q) < 0.0) n = -n;
          vOn = vec3(p.x, atan(p.z, p.y), 0.0); vBig = bulge(p.x);
          vec4 at = modelMatrix * vec4(q, 1.0); vAt = at.xyz; vN = normalize(mat3(modelMatrix) * (n / vec3(dot(modelMatrix[0], modelMatrix[0]), dot(modelMatrix[1], modelMatrix[1]), dot(modelMatrix[2], modelMatrix[2]))));
          vec4 mvPosition = viewMatrix * at; vAir = hazeAt(-mvPosition.z) * 0.5; gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vAt, vN, vOn; varying float vAir, vBig; uniform vec3 uSeed, uHusk; uniform vec2 uSeedLook;
        ${SHARED}
        void main() {
        #include <logdepthbuf_fragment>
        vec3 n = normalize(vN), eye = normalize(cameraPosition - vAt), j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d2 = dot(j, j), face = max(0.0, dot(n, eye));
        float grain = texture2D(uNoise, vec2(vOn.x * 0.55, vOn.y * 0.9)).g, seam = 1.0 - abs(cos(vOn.y * 3.5)), open = smoothstep(0.72 - 0.3 * vBig, 1.0, seam + 0.18 * (grain - 0.5));
        vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * canopy(vAt.xz) * max(0.0, dot(n, uMoonDir)) + uJellyColor * uJellyLight * 1.2 / (d2 + uJellySoft.x) * max(0.0, dot(j / sqrt(d2 + 1e-6), n));
        vec3 col = uHusk * (0.55 + 0.9 * grain) * (1.0 - 0.5 * open) * (L + 0.25);
        col += uSeed * uSeedLook.x * (open * (0.75 + 1.1 * vBig) + (0.1 + 0.55 * vBig) * face * face * (0.5 + grain)) + mix(uSeed, vec3(1.0), 0.4) * uSeedLook.x * open * vBig * 0.5;
        gl_FragColor = vec4(mix(col, uHaze, vAir), 1.0);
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
    for (const road of this.roads) for (let i = 0; i < road.end; i++) {
      const off = Math.hypot(road.line[i][0] - by[0], road.line[i][1] - by[1]), cost = road.S[i] * 0.7 + off;   // (rather along a root than off it)
      if (cost < least) { least = cost; this.best.road = road; this.best.i = i; this.best.long = road.S[i] + off; }
    }
    return this.best.long + Math.hypot(spot.at[0] - by[0], spot.at[2] - by[1]);
  }
  // how long it would take there from now (s), at its one speed
  time(P, spot) { return this.find(P, spot) / this.speed; }

  // off it goes, to be there in `secs`
  send(P, spot, secs) {
    this.find(P, spot);
    const { road, i } = this.best, corners = [...road.line.slice(0, i + 1), [...this.by], [spot.at[0], spot.at[2]]], S = [0];
    for (let k = 1; k < corners.length; k++) S.push(S[k - 1] + Math.hypot(corners[k][0] - corners[k - 1][0], corners[k][1] - corners[k - 1][1]));
    const all = S[S.length - 1], n = Math.max(3, Math.min(MOST, Math.ceil(all / STEP) + 1)), pts = [];
    for (let k = 0, c = 1; k < n; k++) { const s = all * k / (n - 1); while (c < S.length - 1 && S[c] < s) c++; const u = (s - S[c - 1]) / (S[c] - S[c - 1] || 1), a = corners[c - 1], b = corners[c]; pts.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); }
    // it rounds its corners, and off the root it feels its way like a rootlet, never dead straight
    for (let g = 0; g < 40; g++) for (let k = 1; k < n - 1; k++) for (const q of [0, 1]) pts[k][q] = (pts[k - 1][q] + 2 * pts[k][q] + pts[k + 1][q]) / 4;
    const from = road.S[i], line = pts.map(([x, z], k) => {
      const s = all * k / (n - 1), a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, w = (0.035 * Math.sin(s * 5.3 + all * 9) + 0.015 * Math.sin(s * 12.7)) * smooth(from, from + 0.4, s) * smooth(all, all - 0.4, s);
      return [x - (b[1] - a[1]) / d * w, z + (b[0] - a[0]) / d * w];
    });
    const { land, crawl } = this, y = (x, z) => land.at(x, z) + Math.max(0, land.water(x, z), crawl.rise(x, z)) + 0.006;   // (over the roots and stones, not through them)
    let s = 0;
    line.forEach(([x, z], k) => {
      const a = line[Math.max(0, k - 1)], b = line[Math.min(n - 1, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      if (k) s += Math.hypot(x - a[0], z - a[1]);
      for (let j = 0; j < 3; j++) { const v = j - 1, X = x - (b[1] - a[1]) / d * v * HALF_WIDE, Z = z + (b[0] - a[0]) / d * v * HALF_WIDE; this.at.setXYZ(k * 3 + j, X, y(X, Z), Z); this.way.setXY(k * 3 + j, s, v); }
    });
    for (let g = 0; g < 3; g++) for (let k = 1; k < n - 1; k++) { const c = k * 3 + 1, o = this.at.getY(c); this.at.setY(c, Math.max(o, (this.at.getY(c - 3) + 2 * o + this.at.getY(c + 3)) / 4)); }   // (a slope up to a root, not a step)
    this.at.needsUpdate = this.way.needsUpdate = true; this.geo.setDrawRange(0, (n - 1) * 12);
    this.n = n; this.long = s; this.t = 0; this.secs = secs; this.on = true; this.sent++; this.mesh.visible = this.body.visible = true; this.pose(0);
    this.uniforms.uRun.value.set(0, s / secs, this.stay);
  }

  // where along its way it is (m; where the seed is now, if not said)
  head(out, s = this.uniforms.uRun.value.x) {
    s = Math.min(this.long, Math.max(0, s)); const { way, at } = this; let k = Math.min(this.n - 1, Math.max(1, Math.ceil(s / this.long * (this.n - 1))));
    while (k > 1 && way.getX((k - 1) * 3) > s) k--; while (k < this.n - 1 && way.getX(k * 3) < s) k++;
    const a = way.getX((k - 1) * 3), u = Math.min(1, Math.max(0, (s - a) / (way.getX(k * 3) - a || 1)));
    return out.fromBufferAttribute(at, (k - 1) * 3 + 1).lerp(_p.fromBufferAttribute(at, k * 3 + 1), u);
  }

  // the seed lies along its way, leaning with the ground, half in it. `grown` 0..1
  pose(grown) {
    const x = this.uniforms.uRun.value.x, l = this.size[0]; this.head(_a, x - l * 0.7); this.head(_b, Math.max(x + l * 0.7, l * 0.1)); _p.subVectors(_b, _a); if (_p.lengthSq() < 1e-8) return;
    _p.normalize(); _side.set(-_p.z, 0, _p.x).normalize(); _up.crossVectors(_side, _p); this.head(_a, x);
    this.body.quaternion.setFromRotationMatrix(_m.makeBasis(_p, _up, _side)); this.body.position.copy(_a); this.body.position.y += this.size[1] * 0.55 * grown; this.body.scale.set(l, this.size[1], this.size[2]).multiplyScalar(Math.max(0.001, grown));
  }

  // weave: the leaves lie down as it goes by
  update(dt, glow, weave) {
    if (!this.on) return;
    this.t += dt; const run = this.uniforms.uRun.value; // it goes by heaves: a push and a slack, and comes to rest
    run.x = Math.max(0, Math.min(this.long, this.t * run.y - 0.055 * Math.sin(this.t * HEAVES * Math.PI * 2) * smooth(0, 0.3, this.t) * smooth(this.secs, this.secs - 0.4, this.t))) + Math.max(0, this.t - this.secs) * run.y;
    this.uniforms.uSwell.value.x = this.t * HEAVES;
    const hush = 1 - this.quiet * smooth(0, 0.4, this.t) * (1 - smooth(1.2, 2.2, this.t));
    for (const d of this.dims) d.now.copy(d.own).multiplyScalar(hush);
    const grown = smooth(0, 0.45, this.t) * (1 - smooth(this.secs, this.secs + 0.35, this.t)); this.body.visible = grown > 0;   // (it swells out of the root, and is the pod's in the end)
    if (grown > 0) { this.pose(grown); const at = this.head(HEAD); weave?.spot(weave.press, at.x, at.z, 0.11, 7 * dt); at.y += 0.02; glow?.hold(at, this.color, 0.17 * grown, 0.32); }   // (its light stands over the moss, so leaves never hide it whole)
    if (this.t > this.secs + this.stay) this.clear();
  }

  clear() { this.on = this.mesh.visible = this.body.visible = false; for (const d of this.dims) d.now.copy(d.own); }
}
const HEAD = new THREE.Vector3();
