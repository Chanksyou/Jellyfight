// The Paleshore's water: the brine that has always stood here, and the river that comes when an Elite falls.
//
//   Brine      every pool on the map in one mesh, each at its own height (shore-land.js `W`), one draw. Brine is a mirror: it shows the sky, the moon and the
//              far towers (`skyAt`, asked again along the way the light comes off it), the lights near it, and the jelly. Asleep it is navy, with rafts of
//              thin salt adrift on it; awake, what has hatched in it blushes it rose
//   Channels   the river down each dry channel (shore-river.js), shown only as far as its coming has reached (shore-salt.js `awakeAt`), so it runs down
//              the bed with a front of foam. It never rises anywhere: it arrives
//
// Costs: one draw for all the brine, and two for each channel once it runs. No second look at the scene, nothing uploaded but Ripples' small picture.
import * as THREE from 'three';
import { CELL, HALF, N } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { CALM, ShoreRiver } from './shore-river.js';
import { WATER, waterUniforms } from './jungle-water.js';
import { SALT } from './shore-salt.js';
import { SKY } from './shore-horizon.js';
import { BRIM, outOf } from './shore-land.js';

const f = (x) => x.toFixed(5), mid = (i) => (i + 0.5) * CELL - HALF;

// The rafts of thin salt adrift on sleeping brine: how much of one lies on the water at p, 0..1 (plates of it, close together in the middle of a raft and
// smaller toward its edge). deep: m of water; moved: how stirred it is; c: the fine noise there. (What swims under them asks too: shore-under.js)
export const RAFT = /* glsl */`
float raftAt(vec2 p, float deep, float moved, vec4 c) {
  vec2 adrift = p + uT * vec2(0.0011, -0.0008) + (c.rg - 0.5) * 0.006; float pack = smoothstep(0.5, 0.68, texture2D(uNoise, adrift * 0.62 + 0.4).g), gap = texture2D(uSalt, onMap(adrift.yx * vec2(1.0, -1.0) * 0.9)).g * 0.024;
  return smoothstep(0.0, 0.0014, gap - mix(0.026, 0.0022, pack)) * smoothstep(0.35, 0.05, moved) * smoothstep(0.003, 0.01, deep);
}
`;

// the ground's height, evened out over its squares
export const BED = /* glsl */`
float bedAt(vec2 p) { vec2 m = onMap(p); const float e = ${f(0.55 / N)}; return (texture2D(uLand, m + vec2(e, e)).r + texture2D(uLand, m + vec2(-e, e)).r + texture2D(uLand, m + vec2(e, -e)).r + texture2D(uLand, m - vec2(e, e)).r) * 0.25; }
`;

const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vW; varying float vAir;
uniform highp sampler2D uLand; uniform vec3 uBrine, uRim; uniform float uTide;      // (1: this is the tide coming in, the sea's own water: shore-leaving.js)
${SHARED}
${WATER}
${CALM}
${SKY}
${SALT}
${RAFT}
${BED}
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vW.xz; float near = distance(vW, uJ); vec4 b = texture2D(uNoise, p * 2.6 + uT * vec2(0.004, -0.003)), c = texture2D(uNoise, p * 9.1);
  float deep = vW.y - bedAt(p) + 0.004 * (c.b - 0.5); if (deep < 0.0) discard;
  vec4 kind = texture2D(uKind, onMap(p)), w = texture2D(uWeave, onMap(p)); float bog = smoothstep(0.2, 0.6, kind.b), awake = awakeAt(p) * (1.0 - bog) * (1.0 - uTide);
  vec3 wave = rippleAt(p), n = normalize(vec3((b.g - 0.5) * 0.035 - wave.x * 0.42, 1.0, (b.a - 0.5) * 0.035 - wave.y * 0.42));
  vec3 v = normalize(cameraPosition - vW), r = reflect(-v, n), even = reflect(-v, normalize(vec3(-wave.x * 0.3, 1.0, -wave.y * 0.3))); r.y = abs(r.y); even.y = abs(even.y);      // (even: without the small unevenness, that would smear a star)
  float look = max(0.22, abs(v.y)), facing = max(0.0, dot(n, v)), glance = 0.18 + 0.6 * pow(1.0 - facing, 3.0);
  float take = 1.0 - exp(-deep / look * mix(mix(30.0, 15.0, awake), 75.0, max(bog, 0.5 * uTide)));      // (awake it has cleared: its bed shows, and the light that is bent on to it)
  vec3 light = uSky * 0.6 + uMoon * 0.45 + uJellyColor * uJellyLight / (near * near + 0.006);
  // what has hatched drifts in clouds: brighter where they are thick, deeper where the water is
  float swarm = smoothstep(0.25, 0.8, texture2D(uNoise, p * 1.3 + uT * vec2(0.006, 0.004)).r * 0.4 + b.r * 0.35 + c.r * 0.25);
  float shallow = exp(-deep * 34.0); vec3 own = texture2D(uTint, onMap(p)).rgb * 2.0, live = own * own * 0.42, blush = mix(live * live * 1.5, live * vec3(0.95, 1.25, 1.1), shallow) * (0.5 + 0.34 * swarm);      // (its colour is of what lies on its bed: shore-salt.js tintPicture)
  // (palest where it is thin. Never pink: that is the corruption's)
  vec3 body = mix(uBrine * (0.7 + 0.6 * b.r), blush, awake * 0.85) * light + live * uEmit * awake * (0.03 + 0.05 * swarm);
  body = mix(body, vec3(0.006, 0.007, 0.006), bog);
  // light bent on to its bed: a slow net of it, tighter where the water is thin
  vec2 low = p - v.xz / look * deep * 0.7; float net = smoothstep(0.075, 0.0, abs(texture2D(uNoise, low * 2.3 + uT * vec2(0.013, 0.008)).r - texture2D(uNoise, low * 2.3 - uT * vec2(0.009, -0.012) + 0.37).g)) * smoothstep(0.0, 0.012, deep);
  vec3 col = body * take + live * light * net * awake * (0.55 + 0.9 * shallow) * calmAt(vW);
  // the mirror: the sky along the way the light comes off it, the lights round about, and the jelly
  vec3 glass = skyAt(r) * glance + starsAt(even) * (1.0 - glance) * 0.8; vec2 off = r.xz / max(0.16, r.y);
  glass += (texture2D(uGlowMap, onMap(p + off * 0.05)).rgb * 0.8 + texture2D(uGlowMap, onMap(p + off * 0.14)).rgb * 0.6) * uEmit * (0.1 + glance);
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW; float miss = length(to - r * max(0.0, dot(to, r)));
  glass += uJellyColor * (smoothstep(0.05, 0.014, miss) * 0.2 + exp(-miss * 24.0) * 0.11) * (0.3 + glance);
  col = col * (1.0 - glance * 0.6) + glass;
  // glints on the waves, and the light that is stirred up in it
  float up = min(1.0, length(wave.xy) * 4.0), moved = min(1.0, length(wave.xy) * 1.3);
  col *= 1.0 - 0.35 * smoothstep(0.0, 0.5, dot(wave.xy, normalize(p - uJ.xz + 1e-4)));
  col += uJellyColor * pow(max(0.0, dot(n, normalize(v + normalize(to)))), 60.0) * up * exp(-near * 3.5) * 0.25;
  float specks = smoothstep(0.6, 0.76, c.b) + 0.3 * smoothstep(0.55, 0.65, b.b);
  col += mix(uAlive, live, awake * 0.5) * uEmit * (1.0 - 0.8 * w.b) * (1.0 - bog) * ((moved * 0.7 + w.r * 0.6 + w.a * 0.15) * (0.04 + 0.3 * specks));
  // rafts of thin salt lie on it asleep, and a crust along its edge
  float raft = raftAt(p, deep, moved, c) * (1.0 - awake) * (1.0 - bog) * (1.0 - uTide), rim = smoothstep(0.0052 + 0.004 * uTide, 0.0012, deep + 0.003 * (c.g - 0.5)) * (1.0 - 0.8 * bog);
  col = mix(col, uRim * (light * 0.8 + 0.02) * (0.6 + 0.7 * c.g), max(raft * (0.55 + 0.35 * c.r), rim * 0.8));
  col = mix(col, col * vec3(0.5, 0.4, 0.4), w.b) + uCorrupt * uBlight * w.b * w.b * 0.18 * specks; keeps = max(keeps, w.b * w.b * 1.6);
  float fog = clamp(mistAt(vW, 0.0, texture2D(uGlowMap, onMap(p)).a), 0.0, 1.0), cover = max(max(take, glance), max(max(raft, rim), fog)) * smoothstep(0.0, 0.0025, deep);
  col = mix(col, uMist * 0.8, fog * 0.6);
  gl_FragColor = vec4(mix(col, hazeOf(-v), vAir), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= mix(cover, 1.0, vAir);
}`;

export class Brine {
  // shared: the jungle's uniforms with saltUniforms' and the sky's in them, and uLand; ripples: jungle-water.js
  constructor(root, shared, land, ripples) {
    const at = [], ix = [], id = new Map(), { W, H } = land, basins = land.places.find((p) => p.kind === 'pools').basins;
    // (the ground may drop away outside the lip of a stacked pool: its sheet ends under the lip, and does not hang out over it)
    const lip = (k, y) => { const x = mid(k % N), z = mid((k / N) | 0), b = W[k] > -1 || H[k] > y ? null : basins.find((o) => Math.abs(o.y - BRIM - y) < 1e-5 && outOf(o, x, z) < 1); if (!b) return [x, z]; const u = Math.min(1, 1 - outOf(b, x, z) / Math.hypot(x - b.x, z - b.z)); return [b.x + (x - b.x) * u, b.z + (z - b.z) * u]; };
    const put = (k, y) => { const q = `${k} ${y}`; if (!id.has(q)) { id.set(q, at.length / 3); const [x, z] = lip(k, y); at.push(x, y, z); } return id.get(q); };
    // each square of it that has water at a corner. (What is not under water at a pool's edge stands higher than it, so the sheet always ends in the ground. A dry corner
    // between two pools is in both their sheets, at the height of each: `put` knows it by both)
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const k = j * N + i, four = [k, k + N, k + 1, k + N + 1], y = Math.max(...four.map((q) => W[q])); if (y < -1) continue; const [a, b, c, d] = four.map((q) => put(q, W[q] > -1 ? W[q] : y)); ix.push(a, b, c, c, b, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); this.triangles = ix.length / 3;
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'shore brine', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...waterUniforms(shared, ripples), uRim: { value: lit('shore-rim', '#aab6c6') }, uTide: { value: 0 } },
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vW; varying float vAir;
        ${SHARED}
        void main() { vW = position; vec4 mvPosition = viewMatrix * vec4(vW, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: FRAGMENT,
    }));
    m.name = 'shore brine'; m.frustumCulled = false; m.renderOrder = -2; m.userData.noCollide = m.userData.noCameraFade = true;
    root.add(m);
  }
}

// The river down one channel. It is not there until `on`
export class Channel {
  constructor(root, shared, land, ripples, channel, random) {
    const own = this.root = new THREE.Group(); own.name = 'a channel\'s river'; own.visible = false; root.add(own);
    this.river = new ShoreRiver(own, waterUniforms(shared, ripples), land, channel.line, random);
    own.traverse((m) => { if (!m.isMesh) return; m.geometry.computeBoundingSphere(); m.geometry.boundingSphere.radius += 0.15; m.frustumCulled = true; });   // (0.15: the falls' water swings that far)
  }
  set on(v) { this.root.visible = v; }
}
