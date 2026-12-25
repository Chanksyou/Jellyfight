// The Stillclaw's pan (?shore=1): the round floor its fight is on, where the hill it slept as lay (stillclaw-rise.js opens it, stillclaw.js fights on it).
//
// It is the shore's own ground, moved: every square of the land within reach of the middle goes to a new height in what is drawn, what is stood on and the
// picture of heights that the water, the plants and the Warnings read (vfx.js `hills`). `at(t)` sets it, t seconds into the rise: the salt sinks level from the
// middle outward, and each of its plates tips as that goes by (`tips`), one after another, as those along the jelly's way in do (stillclaw-ride.js).
//
// What stood there makes way. One uniform, `uPan`, tells every shader of the shore how far out it has opened, and each that `dress` gives a few lines to
// draws what is inside it further and further down (`CLEAR`); the ground there is dry, pale and level; the rivers go under a lid of salt; the trees round it are pushed over
// and out. What stopped the jelly there stops nothing (`empty`). `shut` puts all of it back.
//   uPan   x: how far out it is clear (m)   y: how far the trees round it have been pushed out (0..1)   z: how far out the salt has closed over the rivers (m)   w: how much water stands on it (0..1: the end)
import * as THREE from 'three';
import { CELL, HALF, N, smooth } from './jungle-land.js';
import { hills } from './vfx.js';

export const PAN = 1.35;                    // m from the middle: how far out the floor is flat, and how far the jelly can go
const OUT = 1.85;                           // and where the shore is as it always was again
const RIM = 0.10;                           // how far the plates round it have been heaved up (m)
const TREES = 1.62;                         // where the trees that stood nearer than this are pushed to
export const OPENS = [0.7, 0.42, 0.55];     // the floor sinks level from this second on, this much later a metre further out, and takes this long
const mid = (i) => (i + 0.5) * CELL - HALF, { hypot, max, min } = Math;

// in a vertex shader of the shore, in place of its last line: whatever is inside the pan goes down into it
const PUT = 'gl_Position = projectionMatrix * mvPosition;', CLEAR = `{ vec3 inPan = cameraPosition + mvPosition.xyz * mat3(viewMatrix); mvPosition.xyz -= mat3(viewMatrix)[1] * clamp((uPan.x - length(inPan.xz)) * 2.0, 0.0, 1.0) * 3.0; } ${PUT}`;
const STAY = /^(jungle ground|shore edge|shore sky|dead trees.*|shore puffs|shore streamers|shore devil|shore drift|shore moths|shellkin.*|the crust on the jelly)$/;      // (what is drawn there as ever: the ground has its own lines, dust and moths fly over it, and the Shellkin walk off it: stillclaw-end.js)

export class Pan {
  constructor(shore) {
    const { land, root } = shore; this.shore = shore; this.land = land; this.y = 0.062; this.k = 0; this.was = Float32Array.from(land.H); this.squares = []; this.tips = []; this.u = { value: new THREE.Vector4(0, 0, 0, 0) };
    const near = Math.ceil(OUT / CELL) + 1, c = N / 2, plates = new Map();
    for (let j = c - near; j < c + near; j++) for (let i = c - near; i < c + near; i++) {
      const d = hypot(mid(i), mid(j)); if (d >= OUT) continue;
      const k = j * N + i, up = smooth(PAN - 0.03, PAN + 0.10, d), back = smooth(PAN + 0.12, OUT, d), p = land.plate(mid(i), mid(j)), s = { k, x: mid(i), z: mid(j), d, by: ((this.y + RIM * up) - this.was[k]) * (1 - back) };
      this.squares.push(s); if (!plates.has(p)) plates.set(p, []); plates.get(p).push(s);
    }
    // every plate of it tips in toward the middle as the wave goes by
    this.own = [...plates.values()].map((squares) => { const x = squares.reduce((a, s) => a + s.x, 0) / squares.length, z = squares.reduce((a, s) => a + s.z, 0) / squares.length, l = hypot(x, z) || 1; return { x, z, dx: -x / l, dz: -z / l, t: OPENS[0] - 0.15 + OPENS[1] * l, much: 0.42 * smooth(OUT, PAN + 0.2, l), squares }; });
    this.tiles = root.children.filter((m) => m.name === 'jungle ground').map((m) => { const p = m.geometry.attributes.position, sq = (v) => Math.round((v + HALF) / CELL - 0.5), i = sq(p.getX(0)), j = sq(p.getZ(0)); return { g: m.geometry, i, j, w: sq(p.getX(p.count - 1)) - i + 1, h: sq(p.getZ(p.count - 1)) - j + 1 }; });
    this.with([]); this.dress();
  }
  // the plates that tip besides its own, for this ride: [{ x, z (its middle), dx, dz (which way it tips: down that way), t (when), much (how far, as a slope), squares: [{ k, x, z }] }]
  with(more) {
    for (const s of this.moved || []) this.land.H[s.k] = this.was[s.k];
    this.tips = [...this.own, ...more]; const all = new Map(this.squares.map((s) => [s.k, s])); for (const T of more) for (const s of T.squares) if (!all.has(s.k)) all.set(s.k, { ...s, d: 9, by: 0 }); this.moved = [...all.values()];
    // the corners that are drawn anew: of every square moved, and of those beside it (how they face)
    const near = new Set(); for (const { k } of this.moved) for (const o of [0, 1, -1, N, -N]) if (k + o >= 0 && k + o < N * N) near.add(k + o);
    for (const T of this.tiles) { T.at = []; for (const k of near) { const i = k % N - T.i, j = (k / N | 0) - T.j; if (i >= 0 && j >= 0 && i < T.w && j < T.h) T.at.push(j * T.w + i, k); } }
  }
  // t seconds into the rise
  at(t) {
    const { H } = this.land, { was } = this; let done = 0;
    for (const s of this.moved) { const k = s.by ? smooth(0, OPENS[2], t - OPENS[0] - OPENS[1] * s.d) : 0; H[s.k] = was[s.k] + s.by * k; if (k > done) done = k; }
    for (const T of this.tips) { const a = t - T.t; if (a <= 0 || a > 0.95) continue; const lean = T.much * smooth(0, 0.17, a) * (1 - smooth(0.3, 0.95, a)); for (const s of T.squares) H[s.k] += lean * (0.06 - (s.x - T.x) * T.dx - (s.z - T.z) * T.dz); }
    this.k = done; this.draw();
  }
  draw(solid = false) {
    const { H } = this.land, pic = hills.map.image.data; for (const { k } of this.moved) pic[k * 2] = THREE.DataUtils.toHalfFloat(H[k]); hills.map.needsUpdate = true;      // (two numbers a square, shore.js: the brine's height, beside it, is only asked for by the likenesses, and there are none in here)
    for (const { g, at } of this.tiles) {
      if (!at.length) continue; const { position: p, normal: n } = g.attributes;
      for (let v = 0; v < at.length; v += 2) { const q = at[v + 1], i = q % N, x = H[q - (i > 0)] - H[q + (i < N - 1)], z = H[max(i, q - N)] - H[min(N * N - N + i, q + N)], l = hypot(x, 2 * CELL, z); p.setY(at[v], H[q]); n.setXYZ(at[v], x / l, 2 * CELL / l, z / l); }
      p.needsUpdate = n.needsUpdate = true; if (solid) g.boundsTree?.refit();
    }
  }
  // it lies still, and is stood on
  settle() { this.draw(true); }
  // is (x, z) on it, as far as it has opened?
  has(x, z) { return this.k > 0 && hypot(x, z) < PAN; }

  // what stopped the jelly and carried the bugs there: gone, or back
  empty(on) {
    const { shore } = this, C = shore.crawl, trees = shore.parts.find((p) => p.trees); if (!!this.bare === on) return;
    if (!on) { for (const [g, y] of this.solid) { g.attributes.position.array.set(y); g.boundsTree?.refit(); } C?.over.set(this.bare); this.bare = null; return; }
    this.solid = [];
    for (const m of shore.solids) {
      if (m.name === 'shore edge' || m.name === 'a dead tree') continue; const g = m.geometry, { x: X, z: Z } = m.position, p = g.attributes.position; let some = false;
      for (let v = 0; v < p.count && !some; v++) some = hypot(p.getX(v) + X, p.getZ(v) + Z) < PAN + 0.07; if (!some) continue;
      const own = p.clone(), was = Float32Array.from(own.array), all = m === this.shore.parts.find((q) => q.sleeper).solids[0];      // (`own`: what is drawn may share its corners. All of the sleeper goes, however far out)
      for (let v = 0; v < own.count; v++) if (all || hypot(own.getX(v) + X, own.getZ(v) + Z) < PAN + 0.07) own.setY(v, -60 - 0.001 * (v % 7));
      g.setAttribute('position', own); g.boundsTree?.refit(); this.solid.push([g, was]);
    }
    if (!C) { this.bare = new Float32Array(0); return; }
    this.bare = C.over.slice(); if (trees) trees.bare ||= this.bare.slice();      // (a tree that falls now keeps what lay there before, to put back)
    const step = 2 * C.half / (C.n - 1); for (let j = 0; j < C.n; j++) for (let i = 0; i < C.n; i++) if (hypot(i * step - C.half, j * step - C.half) < PAN + 0.12) C.over[j * C.n + i] = 0;
  }
  // as it was
  shut() { this.empty(false); this.u.value.set(0, 0, 0, 0); for (const { k } of this.moved) this.land.H[k] = this.was[k]; this.k = 0; this.draw(true); this.with([]); }

  // --- a few lines more in the shore's shaders
  dress() {
    const { shore } = this, done = new Set(), first = /void main\(\)\s*\{/;
    const own = (m) => { m.uniforms.uPan = this.u; if (!m.vertexShader.includes('uniform vec4 uPan;')) m.vertexShader = `uniform vec4 uPan;\n${m.vertexShader}`; };      // (said once: twice, and the shader does not build)
    const swap = (m, key, a, b) => { if (!m[key].includes(a)) throw new Error(`stillclaw-pan: ${m.name} has no ${a}`); m[key] = m[key].replace(a, () => b); };
    this.dressed = [];
    shore.root.traverse((o) => {
      const m = o.material; if (!m?.vertexShader || done.has(m) || STAY.test(o.name) || !m.vertexShader.includes(PUT)) return; done.add(m); own(m); this.dressed.push(o.name);
      m.vertexShader = m.vertexShader.replace(PUT, () => CLEAR);
    });
    // (what stood there has no likeness in its brine either: shore-mirror.js)
    this.likenesses = 0; const mirror = 'float mirrored() {';
    shore.root.traverse((o) => { const m = o.material; if (!m?.fragmentShader?.includes(mirror) || done.has(mirror + m.uuid)) return; done.add(mirror + m.uuid); this.likenesses++; own(m); swap(m, 'fragmentShader', 'if (vUnder.y > y ||', 'if (length(vGlass.xz) < uPan.x || vUnder.y > y ||'); swap(m, 'fragmentShader', mirror, `uniform vec4 uPan;\n${mirror}`); });
    if (!this.likenesses) throw new Error('stillclaw-pan: nothing on the shore has a likeness (shore-mirror.js)');
    // (and what the wind draws out over the ground lies down: it holds its breath)
    for (const name of ['shore streamers', 'shore devil']) { const m = shore.root.children.find((o) => o.name === name).material; own(m); swap(m, 'vertexShader', PUT, `vOn.w *= smoothstep(0.9, 0.2, uPan.x); ${PUT}`); }
    // the trees: those near it are out of it by the time they are down
    const wood = shore.root.children.find((o) => o.name === 'dead trees')?.material; if (wood) { own(wood); swap(wood, 'vertexShader', PUT, `{ vec2 foot = uFoot[i].xz; float r = length(foot); mvPosition.xyz += mat3(viewMatrix) * vec3(foot.x, 0.0, foot.y) / r * max(0.0, ${TREES.toFixed(2)} - r) * uPan.y; } ${PUT}`); }
    // the ground: dry, pale and level, its cracks as ever; at the end, under a skin of water
    const salt = this.shore.root.children.find((o) => o.name === 'jungle ground').material; own(salt); swap(salt, 'fragmentShader', 'varying vec3 vAt, vN;', 'uniform vec4 uPan;\nvarying vec3 vAt, vN;');
    swap(salt, 'fragmentShader', 'float awake = awakeAt(p),', `float pan = uPan.x > 0.0 ? smoothstep(uPan.x + 0.02, uPan.x - 0.06, length(p) + 0.1 * (b.g - 0.5) + 0.05 * (c.g - 0.5)) : 0.0; kind = mix(kind, vec4(0.0, 1.0, 0.0, 0.0), pan); paint.rgb *= 1.0 - pan; a.r = mix(a.r, 0.3 + 0.4 * a.r, pan);
  float awake = mix(awakeAt(p), uPan.w, pan),`);
    swap(salt, 'fragmentShader', '// blown salt lies in ripples', `loose *= 1.0 - pan;
  col = mix(col, mix(uSaltA, uSaltB, clamp(0.76 + 0.24 * (s.b - 0.5) + 0.3 * (b.g - 0.5) + 0.2 * (c.b - 0.5) + 0.25 * raised, 0.0, 1.0)), 0.9 * pan) * (1.0 + 0.45 * pan);
  // blown salt lies in ripples`);
    swap(salt, 'fragmentShader', 'float tree = texture2D(uTrees, m).r,', 'float tree = texture2D(uTrees, m).r * (1.0 - pan),');
    swap(salt, 'fragmentShader', 'float calm = 1.0 -', 'float calm = 1.0 - 0.72 * pan -');      // (and what light there is in its cracks is not to be mistaken for a Warning, or hide one)
    // the rivers: salt runs out from the middle and closes over them, and they run on under it
    for (const { root } of shore.channels) root.traverse((o) => {
      const m = o.material; if (!m?.fragmentShader || done.has(m.fragmentShader + m.uuid)) return; done.add(m.fragmentShader + m.uuid); const s = m.fragmentShader, end = s.lastIndexOf('}');
      m.fragmentShader = `${s.slice(0, end).replace(first, 'uniform vec4 uPan; uniform vec3 uSaltB;\n$&')}
        if (uPan.z > 0.0) { vec4 lie = texture2D(uSalt, onMap(vW.xz)), g1 = texture2D(uNoise, vW.xz * 3.1), g2 = texture2D(uNoise, vW.xz * 11.0); float lid = smoothstep(uPan.z, uPan.z - 0.1, length(vW.xz) + 0.4 * (g1.g - 0.5) + 0.12 * (g2.g - 0.5));
          vec3 toJ = uJ - vW, crust = uSaltB * (0.6 + 0.8 * g2.b) * (1.0 - 0.75 * smoothstep(0.0036, 0.0008, min(lie.g * 0.024, lie.r * 0.03))) * (uSky * uNight + uMoon * uMoonDir.y + uJellyColor * uJellyLight * 1.2 / (dot(toJ, toJ) + 0.02)); crust = mix(crust, uHaze, hazeAt(length(cameraPosition - vW)));
          #ifdef TONE_MAPPING
          crust = toneMapping(crust);
          #endif
          gl_FragColor = mix(gl_FragColor, linearToOutputTexel(vec4(crust, 1.0)), lid * step(0.01, gl_FragColor.a)); }
        }`;
    });
  }
}
