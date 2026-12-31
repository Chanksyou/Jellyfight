// The Stillclaw's pan (?shore=1): the round floor its fight is on, where the hill it slept as lay (stillclaw-rise.js opens it, stillclaw.js fights on it).
//
// It is the shore's own ground, moved: every square of the land within reach of the middle goes to a new height in what is drawn, what is stood on and the
// picture of heights that the water, the plants and the Warnings read (vfx.js `hills`). `at(t)` sets it, t seconds into the rise: the salt sinks level from the
// middle outward, and each of its plates tips as that goes by (`tips`), one after another, as those along the jelly's way in do (stillclaw-ride.js).
//
// What stood there makes way. One uniform, `uPan`, tells every shader of the shore how far out it has opened, and each that `dress` gives a few lines to
// draws what is inside it further and further down (`CLEAR`); the ground there is dry, pale and level; the rivers go under a lid of salt; the trees round it are pushed over
// and out. What stopped the jelly there stops nothing (`empty`). `shut` puts all of it back.
// What the fight does to it (stillclaw-dread.js) is in the ground's own shader too, by the uniforms in `f`: the plates that heave ride on the height picture, and what is stood on stays level.
//   uPan   x: how far out it is clear (m)   y: how far the trees round it have been pushed out (0..1)   z: how far out the salt has closed over the rivers (m)   w: how much water stands on it (0..1: the end)
import * as THREE from 'three';
import { CELL, HALF, N, smooth } from './jungle-land.js';
import { lit } from './jungle-shader.js';
import { hills } from './vfx.js';

export const PAN = 1.35;                    // m from the middle: how far out the floor is flat, and how far the jelly can go
const OUT = 1.85;                           // and where the shore is as it always was again
const RIM = 0.10;                           // how far the plates round it have been heaved up (m)
const TREES = 1.62;                         // where the trees that stood nearer than this are pushed to
export const OPENS = [0.7, 0.42, 0.55];     // the floor sinks level from this second on, this much later a metre further out, and takes this long
export const SCARS = 5;                     // how many broken places it can show at once
const mid = (i) => (i + 0.5) * CELL - HALF, { hypot, max, min } = Math;

// in a vertex shader of the shore, in place of its last line: whatever is inside the pan goes down into it
const PUT = 'gl_Position = projectionMatrix * mvPosition;', CLEAR = `{ vec3 inPan = cameraPosition + mvPosition.xyz * mat3(viewMatrix); mvPosition.xyz -= mat3(viewMatrix)[1] * clamp((uPan.x - length(inPan.xz)) * 2.0, 0.0, 1.0) * 3.0; } ${PUT}`;
const STAY = /^(jungle ground|shore edge|shore sky|dead trees.*|shore puffs|shore streamers|shore devil|shore drift|shore moths|shellkin.*)$/;      // (what is drawn there as ever: the ground has its own lines, dust and moths fly over it, and the Shellkin walk off it: stillclaw-end.js)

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
    // uStorm: how hard the salt storm blows, how hard it tears across just now, how far it has slid (m). uBeat: where the crab is (x, z), how hard its heart beats just now, whether the plates are heaving. A scar: where, how wide, how deep (0: none); which way it runs, how long, a number of its own
    this.f = { uStorm: { value: new THREE.Vector3() }, uBeat: { value: new THREE.Vector4() }, uScar: { value: Array.from({ length: SCARS }, () => new THREE.Vector4()) }, uScarWay: { value: Array.from({ length: SCARS }, () => new THREE.Vector4()) }, uPanA: { value: lit('stillclaw-pan-a', '#22262f') }, uPanB: { value: lit('stillclaw-pan-b', '#6d7480') }, uPanC: { value: lit('stillclaw-pan-stain', '#3a2f2a') }, uHeart: { value: lit('stillclaw-heart', '#e0288c') } };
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
    // the ground: level, wet, cracked and grey, darker toward its rim, its cracks as ever; at the end, under a skin of water
    const salt = this.shore.root.children.find((o) => o.name === 'jungle ground').material; own(salt); Object.assign(salt.uniforms, this.f); salt.defines = { ...salt.defines, HEAVES: 1 }; const pix = (a, b) => swap(salt, 'fragmentShader', a, b);
    // (a plate that heaves: as high as the height picture has it now, and how it leans)
    swap(salt, 'vertexShader', 'varying vec3 vAt, vN;', 'uniform highp sampler2D uLand; uniform vec4 uBeat;\nvarying vec3 vAt, vN, vHeave;'); swap(salt, 'vertexShader', 'vec4 mvPosition = viewMatrix * vec4(position, 1.0);', 'vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); if (uBeat.w > 0.0) mvPosition.xyz *= 1.007;');      // (a hair further from the eye, on the same pixel, so that no plate comes up through a Warning)
    swap(salt, 'vertexShader', 'vN = normal;', `vN = normal; vHeave = vec3(0.0);
  if (uBeat.w > 0.0 && dot(position.xz, position.xz) < 3.0) {
    vec2 m = position.xz * ${(0.5 / HALF).toFixed(6)} + 0.5; const vec2 e = vec2(${(1 / N).toFixed(7)}, 0.0); vAt.y = texture2D(uLand, m).r;
    vHeave = vec3(vAt.y - position.y, vec2(texture2D(uLand, m - e.xy).r - texture2D(uLand, m + e.xy).r, texture2D(uLand, m - e.yx).r - texture2D(uLand, m + e.yx).r) * ${(0.5 / CELL).toFixed(1)} - normal.xz / normal.y);
  }`);
    pix('varying vec3 vAt, vN;', `uniform vec4 uPan, uBeat, uScar[${SCARS}], uScarWay[${SCARS}]; uniform vec3 uPanA, uPanB, uPanC, uHeart, uStorm;\nvarying vec3 vAt, vN;\n#ifdef HEAVES\nvarying vec3 vHeave;\n#else\nconst vec3 vHeave = vec3(0.0);\n#endif`);      // (the Saltwright's slabs are drawn with this fragment shader too, and never heave: saltwright-plates.js)
    pix('float awake = awakeAt(p),', `float pan = uPan.x > 0.0 ? smoothstep(uPan.x + 0.02, uPan.x - 0.06, length(p) + 0.1 * (b.g - 0.5) + 0.05 * (c.g - 0.5)) : 0.0, panWet = 0.0; kind = mix(kind, vec4(0.0, 1.0, 0.0, 0.0), pan); paint.rgb *= 1.0 - pan; a.r = mix(a.r, 0.3 + 0.4 * a.r, pan);
  float awake = mix(awakeAt(p), uPan.w, pan),`);
    pix('// blown salt lies in ripples', `loose *= 1.0 - pan;
  if (pan > 0.0) {      // (the brine has come up through it here and there, and it is stained and trodden)
    panWet = pan * smoothstep(0.40, 0.64, a.g * 0.45 + b.r * 0.35 + c.g * 0.2); vec3 old = mix(uPanA, uPanB, clamp(0.36 + 0.45 * (s.b - 0.5) + 0.9 * (b.g - 0.5) + 0.7 * (a.g - 0.5) + 0.6 * (c.b - 0.5) + 0.55 * raised, 0.0, 1.0));
    old = mix(old, uPanC * (0.6 + 0.8 * c.g), 0.65 * smoothstep(0.48, 0.70, a.a * 0.6 + b.b * 0.4)) * (1.0 - 0.45 * panWet) * (1.0 - 0.5 * smoothstep(0.5, 1.05, length(p) / uPan.x + 0.3 * (a.r - 0.5)));
    col = mix(col, old * (1.0 + 0.7 * uPan.w), pan);
  }
  // blown salt lies in ripples`);
    pix('float tree = texture2D(uTrees, m, 1.6).r,', `float tear = 0.0;
  if (pan > 0.0) {
    // where a blow fell: a bowl or a trench of tilted shards, sunk and dark, its lips pushed up, cracks running off it
    float sunk = 0.0, lips = 0.0; vec2 dip = vec2(0.0);
    for (int i = 0; i < ${SCARS}; i++) {
      vec4 S = uScar[i], W = uScarWay[i]; if (S.w <= 0.0) continue; vec2 o = p - S.xy; o -= W.xy * clamp(dot(o, W.xy), 0.0, W.z); float l = length(o); if (l > S.z * 2.4) continue;
      vec2 way = o / (l + 1e-4); float ray = texture2D(uNoise, way * 0.42 + W.w).g, edge = l / S.z + 0.7 * (b.g - 0.5) + 0.5 * (c.g - 0.5), in_ = smoothstep(1.02, 0.78, edge) * S.w, lip = smoothstep(0.80, 1.0, edge) * smoothstep(1.42, 1.05, edge) * S.w;
      dip += way * (0.75 * lip * sign(edge - 1.08) - 0.85 * smoothstep(0.35, 0.8, edge) * in_); sunk = max(sunk, max(in_, smoothstep(0.030, 0.006, abs(ray - 0.5)) * smoothstep(2.3, 0.9, l / S.z) * S.w * 0.8)); lips = max(lips, lip);
    }
    if (sunk + lips > 0.0) {
      vec4 shard = texture2D(uSalt, onMap(q * 3.1 + 0.3)); vec2 tip = texture2D(uNoise, vec2(shard.b * 3.7, shard.b * 1.9 + 0.2)).ra - 0.5;
      n = normalize(n + vec3(dip.x, 0.0, dip.y) + vec3(tip.x, 0.0, tip.y) * 2.8 * max(sunk, 0.6 * lips)); float gap = smoothstep(0.16, 0.03, shard.r);
      col = mix(col, uPanA * (0.30 + 0.9 * shard.b * c.g), 0.88 * sunk); col = mix(col, uPanB * (0.55 + 0.9 * c.g), 0.75 * lips); col *= 1.0 - 0.85 * gap * max(sunk, 0.7 * lips); panWet = max(panWet * (1.0 - lips), 0.5 * sunk);
    }
    // a plate thrown up: dark down its broken side
    tear = smoothstep(0.22, 0.75, length(vHeave.yz)) * pan; n = normalize(n + vec3(vHeave.y, 0.0, vHeave.z) * 1.4); col *= 1.0 - 0.75 * tear;
  }
  float tree = texture2D(uTrees, m, 1.6).r * (1.0 - pan),`);
    pix('// crystals catch the moon', `if (uStorm.x > 0.0) {      // salt blown along the floor, in the storm's own way
    vec2 g = vec2(dot(p, uWind.xy) - uStorm.z * 1.2, dot(p, vec2(-uWind.y, uWind.x))); vec4 g1 = texture2D(uNoise, g * vec2(0.22, 0.31) + 0.7); g.y += 0.16 * (g1.r - 0.5);      // (it snakes, and goes by in sheets with bare floor between)
    float blown = smoothstep(0.46, 0.74, texture2D(uNoise, g * vec2(0.24, 0.9)).r * 0.5 + texture2D(uNoise, g * vec2(0.9, 3.1) + 0.4).g * 0.5 + 0.12 * uStorm.y) * smoothstep(0.42, 0.62, g1.a + 0.12 * uStorm.y) * (0.22 * uStorm.x + 0.55 * uStorm.y) * (0.4 + c.r);
    col = mix(col, uPanB * (uSky * uNight * 1.1 + uMoon * 0.9 + uJellyColor * min(glow, 1.0) * 0.5), min(0.7, blown));
  }
  if (panWet > 0.0) { vec3 nw = normalize(n + vec3(c.g - 0.5, 0.0, c.b - 0.5) * 0.5); col += panWet * (1.0 - max(line, seam)) * smoothstep(0.34, 0.60, c.g * 0.5 + b.b * 0.5) * (hazeOf(reflect(-v, nw)) * (0.04 + 0.34 * pow(1.0 - max(0.0, dot(nw, v)), 4.0)) + uMoon * pow(max(0.0, dot(nw, normalize(v + uMoonDir))), 30.0) * 0.26); }
  // crystals catch the moon`);
    pix('float calm = 1.0 -', 'float calm = 1.0 - 0.72 * pan -');      // (and what light there is in its cracks is not to be mistaken for a Warning, or hide one)
    pix('float sick = w.b * w.b;', `float beat = uBeat.z * exp(-2.4 * dot(p - uBeat.xy, p - uBeat.xy)) + 22.0 * max(0.0, vHeave.x); beat = pan * min(1.6, beat) * (thread * 0.9 + halo * 1.5 + 0.5 * tear) * held; col += uHeart * uEmit * beat; keeps = min(1.0, beat * 6.0);      // (its own light isn't softened with the floor's)
  float sick = w.b * w.b;`);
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
