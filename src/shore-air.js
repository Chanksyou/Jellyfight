// The Paleshore: its air, and what the wind carries over the salt. (What crosses the sky above it is shore-horizon.js `Heavens` and `Great`, which this keeps going.)
//
//   Gusts       every ten seconds or so one broad front goes over the land and through the whole picture, and stillness lies between them (`roll`). It is one thing that everything answers
//               in turn as it comes by (`gustAt`, here and in shore-salt.js; and `wind.at`, for whoever asks the one wind): the plants bow and spring back (shore-plants.js), pools ruffle, a breath of salt lifts
//   the Veil    that breath of salt, and the mist: banks of it that lie in whatever is lower than the ground round it, and over standing water, two soft sheets one over the other, so they have
//               depth. The mist thins before the jelly and the bugs, and closes behind them
//   Streamers   salt blown along the ground in thin ropes, wherever a gust of the one wind (jungle-wind.js) is passing and there is dry salt to lift. They snake down
//               the same few ways, thicken in the lee of what stands up, and pour over a ledge as water would. The jelly and running bugs cut them, and leave curls behind
//   Puffs       a landing throws salt up and out, more to one side than another; and every curl, and the dust about a devil's foot
//   the Devil   now and then a twist of dust gets up on the pan, wanders downwind round whatever stands in its way, and dies against high ground, or when
//               the jelly or a bug walks into it: then it comes apart round whoever did. It hurts no one
//   Drift       pale seeds and threads of gossamer that sail over in ones and twos, come down, and lie until a gust or a landing lifts them again
//   Glimmers    slow warm lights going up in loose columns, over the springs, the pools and where great cracks meet (`columnsOf`), with darkness between one and the next
//   Moths       dust-blue, a few together about a column. They keep to it, and drift off to the other side as the jelly or a bug comes up; left behind, they come to one nearer the jelly
//
// Dust has the colour of the salt it came from, and is lit by the moon, the jelly, and whatever light goes by in the cracks under it. All of it thins out before the
// jelly (`clearOf`), so none of it hides a fight. Costs: six draws and one upload each, and one more as the Great one goes over.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { HALF, PLAY, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { SALT, WANDERS } from './shore-salt.js';
import { Great, Heavens } from './shore-horizon.js';
import { upload } from './batch.js';

const TAU = Math.PI * 2, STIRS = 6, PUFFS = 64, SEEDS = 9, SQUADS = 4, MOTHS = SQUADS * 4, LONG = 26;   // (LONG: steps along a streamer)
const SIDE = 16, SQUARE = 0.14;                      // the veil: how many squares a side, and how big one is (m)
const WILD = LOOK.nums('shore-wild-pace', [0.5, 0.62, 0.6, 0.65])[3];      // how fast the moths' clock goes
const NEAR = 2.3;                                    // m from what the camera looks at: past this none of it is worth moving

const AIR = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
uniform highp sampler2D uLand; uniform sampler2D uPaint; uniform vec3 uDust, uMoonGlow;
uniform vec4 uStir[${STIRS}];      // what is running about on the ground: where (x, z), how wide it cuts, how hard. The first is the jelly
varying vec4 vOn; varying vec3 vLight; varying float vAir;
${SHARED}${SALT}
float land(vec2 p) { return texture2D(uLand, onMap(p)).r; }
// it thins out before the jelly, and between it and the camera
float clearOf(vec3 at) {
  vec3 mid = at - uJ - vec3(0.0, 0.05, 0.0), look = cameraPosition - uJ; float along = clamp(dot(mid, look) / dot(look, look), 0.0, 1.0);
  return (1.0 - 0.85 * smoothstep(0.02, 0.1, along) * smoothstep(0.2, 0.07, distance(mid, look * along))) * smoothstep(0.25, 0.85, distance(at, cameraPosition));
}
// the light on dust at a point: brightest looking toward the moon through it, and dull in the shade of what stands up
vec3 dustLit(vec3 at) {
  vec3 to = uJ + vec3(0.0, 0.07, 0.0) - at, v = normalize(at - cameraPosition); vec4 w = texture2D(uWeave, onMap(at.xz)); vec3 tint = texture2D(uTint, onMap(at.xz)).rgb * 2.0; float open_ = 1.0 - 0.8 * smoothstep(0.15, 0.8, texture2D(uPaint, onMap(at.xz)).g) * smoothstep(0.22, 0.02, at.y - land(at.xz));
  return uDust * mix(vec3(1.0), tint * tint, 0.35) * (uSky * 0.8 + uMoon * 1.2 * open_ + uMoonGlow * 0.6 * open_ * pow(max(0.0, dot(v, uMoonDir)), 5.0) + texture2D(uGlowMap, onMap(at.xz)).rgb * 1.6)
    + uJellyColor * min(1.2, uJellyLight * 0.8 / (dot(to, to) + 0.02)) * 0.4 + uPulse * w.r * 0.22 + uCorrupt * w.b * w.b * 0.1;
}
void put(vec3 at) { vec4 mvPosition = viewMatrix * vec4(at, 1.0); vAir = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}
`, DUST = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 vOn; varying vec3 vLight; varying float vAir;
${SHARED}
`, OUT = /* glsl */`
#include <tonemapping_fragment>
#include <colorspace_fragment>`;
const thin = (name, uniforms, vertexShader, body, more) => new THREE.ShaderMaterial({
  name, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: AIR + vertexShader,
  fragmentShader: `${DUST}${more || ''}void main() {
    #include <logdepthbuf_fragment>
    float solid = 1.0;      // (0: it only adds light)
    ${body}
    gl_FragColor = vec4(col, 1.0);${OUT}
    gl_FragColor = vec4(gl_FragColor.rgb * a, a * solid);
  }`,
});
const mesh = (root, name, g, m, order = -0.5) => { const o = new THREE.Mesh(g, m); o.name = name; o.frustumCulled = false; o.renderOrder = order; o.userData.noCollide = o.userData.noCameraFade = true; root.add(o); return o; };
const each = (g, name, n, size = 4) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
// a flat sheet of squares, `x` -1..1 and `y` 0..1
const sheet = (nx, ny, g = new THREE.InstancedBufferGeometry()) => { const p = [], ix = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { p.push(i / nx * 2 - 1, j / ny, 0); if (i && j) { const q = j * (nx + 1) + i; ix.push(q - nx - 2, q - nx - 1, q, q - nx - 2, q, q - 1); } } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };

export function buildAir(ctx) { return new Air(ctx); }

class Air {
  constructor(ctx) {
    const { root, land, uniforms, seed, stain, awakeAt, rooted } = ctx; Object.assign(this, { land, U: uniforms, stain, awakeAt, rooted, random: rng(seed + 901) }); this.sky = new Heavens(uniforms, rng(seed + 902)); this.t = 0; this.glass = uniforms.uMirror.value;
    this.great = new Great(root, uniforms, rng(seed + 903), ctx.great = { x: 0, z: 0, on: 0 }); this.columns = columnsOf(ctx, rng(seed + 904)); this.makeGusts();
    const own = this.own = { ...uniforms, uDust: { value: lit('shore-air-dust', '#b4bac6') }, uStir: { value: Array.from({ length: STIRS }, () => new THREE.Vector4(0, 0, 0.01, 0)) } };
    this.stirs = Array.from({ length: STIRS }, () => ({ who: null, x: 0, z: 0, run: 0, hand: 1 })); this.slow = 0; this.at = new THREE.Vector3();
    this.makeVeil(root, own); this.makeStreamers(root, own); this.makePuffs(root, own); this.makeDevil(root, own); this.makeDrift(root, own); this.makeMoths(root, own);
    bus.on('land', ({ pos, drop }) => { if (drop > 0.03) this.burst(pos.x, pos.y, pos.z, Math.min(1, 0.25 + drop * 3.2)); });
    this.sleep();
  }
  // how much loose salt there is to lift here, 0..1: none under water or where the bog lies, most in the dunes
  loose(x, z) {
    const { land, glass } = this; if (Math.abs(x) > PLAY + 0.3 || Math.abs(z) > PLAY + 0.3 || land.level(x, z) > -1 || Math.hypot(x - glass.x, z - glass.y) < glass.z) return 0;
    return (1 - smooth(0.2, 0.6, this.stain(x, z))) * (0.78 + 0.22 * land.soft(x, z)) * (1 - 0.4 * this.awakeAt(x, z));
  }

  // --- Gusts. A front goes over the land, a line as wide as the picture, down the wind: how it goes is one number (uGust.z), and everything works out from where it stands what it does
  makeGusts() { const [from, to, speed, still] = LOOK.nums('shore-gust', [8, 15, 0.45, 0.4]); this.gust = { from, to, speed, still, on: false, wait: 3, t: 0, hard: 0, over: false }; }
  // how hard one blows at (x, z), 0..1: the shader's gustAt
  gustAt(x, z) {
    const G = this.U.uGust.value; if (G.w <= 0) return 0; const { data, width: n } = this.U.uNoise.value.image, u = x * WANDERS[1] * n - 0.5, v = z * WANDERS[1] * n - 0.5, i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, at = (a, b) => data[(((b % n) + n) % n * n + ((a % n) + n) % n) * 4];
    const d = G.z - x * G.x - z * G.y + WANDERS[0] * (((at(i, j) * (1 - p) + at(i + 1, j) * p) * (1 - q) + (at(i, j + 1) * (1 - p) + at(i + 1, j + 1) * p) * q) / 255 - 0.5); return G.w * smooth(-0.1, 0.16, d) * smooth(0.95, 0.2, d);
  }
  roll(dt, eye, P, shore) {
    const g = this.gust, G = this.U.uGust.value, { wind, random } = this;
    if (!g.on) {
      if ((g.wait -= dt) <= 0) { Object.assign(g, { on: true, t: 0, hard: 0.78 + 0.22 * random(), over: false }); G.set(wind.x, wind.z, eye.x * wind.x + eye.z * wind.z - eye.r - 0.7, 0); this.come = Math.min(this.come, 0.3); }
    } else {
      g.t += dt; G.z += g.speed * (0.85 + 0.3 * g.hard) * dt; const past = G.z - eye.x * G.x - eye.z * G.y, gone = past > eye.r + 1.15 || g.t > 9; G.w += ((gone ? 0 : g.hard) - G.w) * Math.min(1, dt * (gone ? 1.8 : 5));
      if (!g.over && G.z > P.x * G.x + P.z * G.y) { g.over = true; bus.emit('shore_sound', { what: 'gust-over', pos: new THREE.Vector3(P.x, P.y, P.z), hard: g.hard }); }
      if (gone && G.w < 0.03) { g.on = false; G.w = 0; g.wait = Math.max(1.5, g.from + (g.to - g.from) * random() - g.t); }
      // cat's-paws: the water by the jelly shivers under it in small quick strokes
      if (G.w > 0.1) for (let i = 0; i < 4; i++) { const back = 0.02 + 0.4 * random() ** 1.6, side = (random() - 0.5) * 1.15, d = P.x * G.y - P.z * G.x + side, x = G.x * (G.z - back) + G.y * d, z = G.y * (G.z - back) - G.x * d; shore.ripples.push(x, z, 0.017, 0.13 * G.w); }
    }
    // (between gusts the ordinary wind hardly blows, so that one is an event: what hangs and flutters answers that wind)
    const over = g.on ? smooth(-eye.r, 0, G.z - eye.x * G.x - eye.z * G.y) * Math.min(1, G.w * 1.3) : 0; wind.lull = g.still + (1 - g.still) * over;
  }

  // --- the Veil: squares round what the camera looks at, laid over the land in two sheets, each standing only where there is mist or a gust goes by
  makeVeil(root, own) {
    const [mist, dust] = LOOK.nums('shore-veil', [1, 0.42]), g = sheet(1, 1); g.instanceCount = 0; this.veiled = [mist, dust];
    this.veil = mesh(root, 'shore veil', g, thin('shore veil', { ...own, uVeil: { value: this.V = new THREE.Vector4() } }, /* glsl */`
      uniform vec4 uVeil;      // where its corner is (x, z), how thick the mist is, how thick a gust's salt
      float stands(vec2 p) { vec2 q = texture2D(uLand, onMap(p)).rg; return max(q.r, q.g); }
      void main() {
        float id = float(gl_InstanceID), k = mod(id, ${(SIDE * SIDE).toFixed(1)}), high = floor(id / ${(SIDE * SIDE).toFixed(1)}), lies = 0.0; const float s = ${SQUARE}; vec2 c = uVeil.xy + vec2(mod(k, ${SIDE}.0), floor(k / ${SIDE}.0)) * s, p = c + vec2(position.x * 0.5 + 0.5, position.y) * s;
        for (int i = 0; i < 5; i++) lies = max(lies, texture2D(uGlowMap, onMap(c + (i == 4 ? vec2(0.5) : vec2(i & 1, i >> 1)) * s)).a);
        float past = uGust.w > 0.0 ? gustPast(c + 0.5 * s) : 9.0;
        float even = (stands(p + vec2(0.07, 0.0)) + stands(p - vec2(0.07, 0.0)) + stands(p + vec2(0.0, 0.07)) + stands(p - vec2(0.0, 0.07))) * 0.25;
        vP = vec3(p.x, max(stands(p), even) + mix(0.02, 0.05, high) * (0.65 + 0.7 * texture2D(uNoise, p * 0.7 - uWindAt * 0.1).g), p.y); vHigh = high;
        vOn = vec4(0.0, 0.0, 0.0, clearOf(vP)); vLight = dustLit(vP); vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vP; vMoist = uMist * uMistLit.x + uJellyColor * min(0.35, uJellyLight * 0.35 / (dot(to, to) + 0.02));
        if (lies < 0.02 && (past < -0.35 || past > 1.15)) vP.y = -20.0; put(vP);      // (nothing here: out of the way)
      }`.replace('void main', 'varying vec3 vP, vMoist; varying float vHigh;\nvoid main'), /* glsl */`
      vec2 p = vP.xz, q = texture2D(uLand, onMap(p)).rg; float over = vP.y - max(q.r, q.g), wet = step(q.r, q.g), lies = texture2D(uGlowMap, onMap(p)).a, soft_ = smoothstep(0.0, 0.024, over) * smoothstep(0.2, 0.1, over), g = gustAt(p), room = 1.0;
      for (int i = 0; i < ${STIRS}; i++) { vec4 s = uStir[i]; room *= 1.0 - s.w * smoothstep(2.6, 1.0, distance(p, s.xy) / s.z); }
      // the mist: billows rolling slowly over one another, pale where they turn to the moon
      float m = 0.0, turned = 0.0;
      if (lies > 0.01) { vec2 at = p * 0.8 - uWindAt * mix(0.1, 0.15, vHigh) + vHigh * 0.31; float n1 = texture2D(uNoise, at).r, n2 = texture2D(uNoise, at + uMoonDir.xz * 0.05).r, wisp = texture2D(uNoise, at * 2.1 + uT * vec2(0.004, -0.003)).a;
        m = 0.24 * (1.0 - exp(-6.0 * mistAt(vP, 0.0, lies) * uVeil.z * smoothstep(0.34, 0.72, n1 * 0.7 + wisp * 0.3))) * (1.0 - 0.75 * g); turned = clamp(0.45 + 2.6 * (n1 - n2), 0.0, 1.0); }
      // the salt a gust lifts: combed out along the way it goes, thickest just behind its front; and on water no salt, but the light on it broken up small
      float d = 0.0, paws = 0.0;
      if (g > 0.004) { vec2 l = vec2(dot(p, uGust.xy), dot(p, vec2(-uGust.y, uGust.x))); float s1 = texture2D(uNoise, vec2(l.x * 0.42 - uT * 0.23, l.y * 1.5 + vHigh * 0.4)).g, s2 = texture2D(uNoise, vec2(l.x * 0.8 - uT * 0.45, l.y * 3.7)).r;
        d = g * uVeil.w * (0.16 + 0.84 * smoothstep(0.36, 0.66, s1 * 0.6 + s2 * 0.4)) * (1.0 - wet) * (1.0 - 0.8 * smoothstep(0.2, 0.6, texture2D(uKind, onMap(p)).b)) * mix(1.0, 0.6, vHigh);
        float n3 = texture2D(uNoise, l * vec2(1.9, 1.3) - vec2(uT * 0.2, 0.0)).r, n4 = texture2D(uNoise, l * vec2(3.1, 5.3)).g;
        paws = wet * (1.0 - vHigh) * g * 0.24 * smoothstep(0.3, 1.0, 0.5 + 0.5 * sin(l.x * 330.0 - uT * 8.0 + 30.0 * n3 + 9.0 * n4)) * smoothstep(0.4, 0.62, n4 * 0.5 + s1 * 0.5); }
      m *= soft_ * room; d *= soft_ * room; paws *= room; float a = (1.0 - (1.0 - m) * (1.0 - d) * (1.0 - paws)) * vOn.w * (1.0 - vAir);
      vec3 col = (m * (vMoist * (0.62 + 0.2 * vHigh) + uMoon * turned * mix(0.16, 0.3, vHigh)) + d * vLight + paws * (uSky * 1.1 + uMoon * 0.3)) / max(1e-4, m + d + paws);`, `uniform highp sampler2D uLand; uniform vec4 uStir[${STIRS}], uVeil; varying vec3 vP, vMoist; varying float vHigh;\n${SALT}`), -0.6);
  }
  spread(eye, low) {
    const V = this.V, k = this.calm; V.x = (Math.floor(eye.x / SQUARE) - SIDE / 2) * SQUARE; V.y = (Math.floor(eye.z / SQUARE) - SIDE / 2) * SQUARE; V.z = this.veiled[0] * k; V.w = this.veiled[1] * k * Math.max(0, 1 - 2 * this.U.uHush.value) * 1.6;
    this.veil.geometry.instanceCount = SIDE * SIDE * (low ? 1 : 2);
  }
  // Where mist lies: in what is lower than the ground round it, and over standing water, thinning out up their sides (the glow map's fourth: every shader's \`mistAt\` reads it). And the warmth at the foot of a column
  light(map, n) {
    const { land, stain, columns } = this, step = 2 * HALF / n, tops = new Float32Array(n * n), far = Math.round(0.3 / step), part = Math.round(0.21 / step), top = (i, j) => tops[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + 0.5) * step - HALF, z = (j + 0.5) * step - HALF; tops[j * n + i] = Math.max(land.at(x, z), land.level(x, z)); }
    for (let j = 0, o = 3; j < n; j++) for (let i = 0; i < n; i++, o += 4) { const x = (i + 0.5) * step - HALF, z = (j + 0.5) * step - HALF, y = top(i, j); let round = 0; for (const [a, b] of [[far, 0], [part, part], [0, far], [-part, part], [-far, 0], [-part, -part], [0, -far], [part, -part]]) round += top(i + a, j + b) / 8; const m = Math.min(1, 0.9 * smooth(0.01, 0.075, round - y) + 0.75 * smooth(0.12, -0.03, land.shore(x, z))); if (m > 0) map[o] = Math.max(map[o], 255 * m * (1 - 0.5 * stain(x, z))); }
    const warm = LOOK.nums('shore-air-column-light', [26, 20, 9]); for (const c of columns) if (!c.spring) { const q = Math.ceil(0.2 / step), ci = Math.floor((c.x + HALF) / step), cj = Math.floor((c.z + HALF) / step); for (let j = cj - q; j <= cj + q; j++) for (let i = ci - q; i <= ci + q; i++) { if (i < 0 || j < 0 || i >= n || j >= n) continue; const k = smooth(0.2, 0.02, Math.hypot((i + 0.5) * step - HALF - c.x, (j + 0.5) * step - HALF - c.z)); for (let e = 0; e < 3; e++) map[(j * n + i) * 4 + e] = Math.min(255, map[(j * n + i) * 4 + e] + warm[e] * k); } }
  }

  // --- Streamers. Each is a strip with its head going downwind; its body lies where its head has been, for how far it swings to a side is the ground's to say
  makeStreamers(root, own) {
    const [n, thick] = LOOK.nums('shore-air-streamers', [44, 1.35]), g = sheet(2, LONG); this.calm = 1; this.most = thick; this.ropes = Array.from({ length: n }, () => ({ x: 0, z: 0, on: 0, go: 0, long: 1, wide: 0.03, seed: 0, wx: 1, wz: 0, live: false, run: 0 }));
    this.head = each(g, 'aHead', n); this.how = each(g, 'aHow', n); this.ran = each(g, 'aRun', n, 1); g.instanceCount = 0;
    this.streamers = mesh(root, 'shore streamers', g, thin('shore streamers', { ...own, uThick: this.thick = { value: thick } }, /* glsl */`
      attribute vec4 aHead, aHow; attribute float aRun;      // where its head is, how long it is, how thick; how wide, its number, which way it goes; how far it has come
      void main() {
        vec2 w = aHow.zw, n = vec2(-w.y, w.x); float t = position.y, back = (1.0 - t) * aHead.z; vec2 p = aHead.xy - w * back;
        p += n * (0.62 * (texture2D(uNoise, p * 0.17 + 0.37).r - 0.5) + 0.1 * (texture2D(uNoise, p * 0.4 - w * uT * 0.012).a - 0.5) + 0.02 * sin(dot(p, w) * 15.0 + aHow.y * 40.0 - uT * 1.4));
        float lee = smoothstep(0.012, 0.07, land(p - w * 0.1) - land(p)), cut = 1.0;
        p += n * position.x * aHow.x * (0.3 + 0.7 * sin(3.1416 * sqrt(t))) * (1.0 + 0.8 * lee);
        for (int i = 0; i < ${STIRS}; i++) { vec4 s = uStir[i]; vec2 o = p - s.xy; float r = length(o) + 1e-4, k = r / s.z; p += o / r * s.z * 0.8 * exp(-k * k); cut *= 1.0 - s.w * smoothstep(1.5, 0.7, k); }
        // it hugs the ground, rounding off what is sharp in it, and at a ledge goes on a little way before it falls
        float was = land(p - w * 0.045), y = max(max(land(p), max(was - 0.014, (land(p - w * 0.09) + land(p + w * 0.09)) * 0.5)), max(land(p - w * 0.1) - 0.06, land(p - w * 0.16) - 0.15));
        vec3 at = vec3(p.x, y + 0.007 + 0.012 * lee, p.y); float falls = smoothstep(0.35, 1.4, abs(land(p + w * 0.05) - land(p - w * 0.05)) * 10.0);      // (coming down a face it is a thin veil, and down a real drop nothing, or it would pass for water)
        vOn = vec4(position.x, t, aHow.y, aHead.w * cut * (0.8 + 0.4 * lee) * (1.0 - 0.82 * falls) * smoothstep(0.26, 0.1, land(p - w * 0.18) - y) * clearOf(at) * smoothstep(0.0, 0.35, t) * smoothstep(1.0, 0.5, t)); vLight = dustLit(at) * (1.0 - 0.3 * falls); vRun = aRun - back;
        put(at + normalize(cameraPosition - at) * 0.022);      // (drawn a little nearer than it lies, or every bump in the ground would show through it)
      }`.replace('void main', 'varying float vRun;\nvoid main'), /* glsl */`
      // strands of it, running faster than it goes itself, fraying to nothing at either side
      float x = vOn.x, u = vRun * 0.34 - uT * 0.1, s = vOn.z * 7.0, frays = 1.0 - x * x;
      float n1 = texture2D(uNoise, vec2(u, x * 0.11 + s)).g, n2 = texture2D(uNoise, vec2(u * 0.7 + 0.3, x * 0.13 + s * 1.7)).r, n3 = texture2D(uNoise, vec2(vRun * 0.55 - uT * 0.065, s * 0.6 + x * 0.05)).r;
      // (never one solid thing: strands of it, and whole lengths where there is next to none)
      float hairs = 0.1 + 0.9 * smoothstep(0.34, 0.62, n1 * 0.5 + n2 * 0.5 + 0.16 * (frays - 0.5)), a = min(0.55, hairs * (0.15 + 0.85 * smoothstep(0.32, 0.5, n3)) * frays * vOn.w * uThick) * (1.0 - vAir); vec3 col = vLight * (0.95 + 0.45 * n2);`, 'varying float vRun; uniform float uThick;\n'));
  }
  // eye: the middle of what the camera sees
  blow(dt, eye, low) {
    const { ropes, random, wind } = this, H = this.head.array, W = this.how.array, D = this.ran.array, many = low ? ropes.length >> 1 : ropes.length; let n = 0, tries = 3;
    // (they thin out by the same dial as the rest of the scenery, --shore-quiet; and to half of that while a bug is close, so that what moves is the bug)
    this.calm += ((this.fright ? 0.5 : 1) - this.calm) * Math.min(1, dt * 1.2); this.thick.value = this.most * Math.max(0, 1 - 2 * this.U.uHush.value) * this.calm;
    for (let i = 0; i < many; i++) {
      const s = ropes[i];
      if (!s.live) {
        if (tries-- <= 0) continue;
        const a = random() * TAU, r = NEAR * 0.95 * Math.sqrt(random()), x = eye.x + Math.cos(a) * r, z = eye.z + Math.sin(a) * r, k = wind.at(x, z); if (k < 0.42 + 0.2 * random() || this.loose(x, z) < 0.2) continue;
        const turn = (random() - 0.5) * 0.3, c = Math.cos(turn), q = Math.sin(turn); Object.assign(s, { live: true, x, z, on: 0, long: 0.55 + 0.75 * random(), wide: 0.03 + 0.055 * random() ** 1.5, seed: random(), wx: wind.x * c - wind.z * q, wz: wind.x * q + wind.z * c, go: 0.32 + 0.23 * random(), run: random() * 9 });
      }
      const k = wind.at(s.x, s.z), far = Math.hypot(s.x - eye.x, s.z - eye.z), want = smooth(0.15, 0.4, k) * this.loose(s.x, s.z) * smooth(NEAR + 0.5, NEAR - 0.3, far), step = s.go * (0.45 + 0.75 * k) * dt;
      s.x += s.wx * step; s.z += s.wz * step; s.run += step; s.on += (want - s.on) * Math.min(1, dt * (want > s.on ? 3 : 0.75));
      if (want < 0.01 && s.on < 0.015) { s.live = false; continue; }
      const o = n * 4; H[o] = s.x; H[o + 1] = s.z; H[o + 2] = s.long * (0.6 + 0.6 * k); H[o + 3] = s.on; W[o] = s.wide; W[o + 1] = s.seed; W[o + 2] = s.wx; W[o + 3] = s.wz; D[n] = s.run; n++;
    }
    this.blown = n; this.streamers.geometry.instanceCount = n; if (n) { upload(this.head, n * 4); upload(this.how, n * 4); upload(this.ran, n); }
  }
  // what cuts them: the jelly, and the bugs nearest it that are on the ground; and the curl each leaves behind when it runs, first to one side and then to the other
  stir(dt, P, bugs) {
    const S = this.stirs, V = this.own.uStir.value;
    if ((this.slow -= dt) <= 0) {
      this.slow = 0.15; S[0].who = P; let k = 1; this.fright = false;
      for (const e of bugs) { const d = Math.hypot(e.pos.x - P.x, e.pos.z - P.z); if (d < 1.1) this.fright = true; if (k < STIRS && d < 1.8 && !e.T.fly) S[k++].who = e; }
      for (; k < STIRS; k++) S[k].who = null;
    }
    for (let i = 0; i < STIRS; i++) {
      const s = S[i], v = V[i], at = i ? s.who?.pos : P; if (!at) { v.w = 0; s.last = null; continue; }
      if (s.last !== s.who) { s.last = s.who; s.x = at.x; s.z = at.z; s.run = 0; }
      const dx = at.x - s.x, dz = at.z - s.z, step = Math.hypot(dx, dz), over = at.y - this.land.at(at.x, at.z), low = smooth(0.12, 0.04, over); s.x = at.x; s.z = at.z;
      v.set(at.x, at.z, i ? 0.03 + s.who.r : 0.062, 0.9 * low); if (step > 0.3) { s.run = 0; continue; }
      if (step / dt > 0.12 && low > 0.5 && (s.run += step) > (i ? 0.13 : 0.1)) {
        s.run = 0; const k = this.loose(at.x, at.z) * (0.3 + 0.7 * this.wind.at(at.x, at.z)); if (k < 0.12) continue;
        s.hand = -s.hand; const l = step || 1, r = i ? 0.02 + s.who.r * 0.7 : 0.045, x = at.x - dz / l * r * s.hand - dx / l * 0.03, z = at.z + dx / l * r * s.hand - dz / l * 0.03;
        this.puff(1, x, 0, z, -dz / l * s.hand * 0.05 + this.wind.x * 0.05, 0, dx / l * s.hand * 0.05 + this.wind.z * 0.05, 0.02 + r * 0.3, 0.05 + r * 0.7, 0.75 + 0.4 * this.random(), 0.75 * Math.min(1, 0.35 + k), s.hand);
      }
    }
  }

  // --- Puffs: small soft clouds that stand up toward the eye (0), and curls that lie on the ground (1)
  makePuffs(root, own) {
    const g = sheet(1, 1); this.where = each(g, 'aAt', PUFFS); this.what = each(g, 'aHow', PUFFS); g.instanceCount = 0; this.live = 0;
    this.P = Array.from({ length: PUFFS }, () => ({ kind: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, from: 0, to: 0, t: 0, life: 1, thick: 0, seed: 0 }));
    this.puffs = mesh(root, 'shore puffs', g, thin('shore puffs', own, /* glsl */`
      attribute vec4 aAt, aHow;      // where, how big; which kind (and which way a curl turns: its sign), its number, how thick, how old (0..1)
      void main() {
        vec2 q = vec2(position.x, position.y * 2.0 - 1.0); vec3 at = aAt.xyz; float flat_ = step(0.5, abs(aHow.x));
        if (flat_ > 0.5) { at.xz += q * aAt.w; at.y = land(at.xz) + 0.006; } else at += (vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * q.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * q.y) * aAt.w;
        vOn = vec4(q, aHow.y, aHow.z * mix(clearOf(at), 1.0, 0.5)); vLight = dustLit(vec3(aAt.x, at.y, aAt.z)); vHow = vec3(aHow.x, aHow.w, smoothstep(0.0, 0.02, at.y - land(at.xz))); put(at);
      }`.replace('void main', 'varying vec3 vHow;\nvoid main'), /* glsl */`
      vec2 q = vOn.xy; float r = length(q), s = vOn.z * 9.0, age = vHow.y, a;
      if (abs(vHow.x) > 0.5) {      // two arms wound round a clear middle, unwinding
        float turn = atan(q.y, q.x) * sign(vHow.x) + 3.4 * log(r + 0.12) + age * 4.0, n = texture2D(uNoise, q * 0.21 + s).g; a = smoothstep(-0.1, 0.9, sin(turn * 2.0 + 2.6 * (n - 0.5))) * smoothstep(0.06, 0.3, r) * smoothstep(1.0, 0.45, r) * (0.4 + 0.9 * n);
      } else { vec2 roll = q * 0.17 + s + vec2(0.0, -age * 0.12); float n = smoothstep(0.34, 0.66, texture2D(uNoise, roll).g * 0.6 + texture2D(uNoise, roll * 2.7).r * 0.4), long_ = length(vec2(dot(q, vec2(cos(s), sin(s))), 1.6 * dot(q, vec2(-sin(s), cos(s))))); a = smoothstep(0.05 + 0.3 * age, 1.05, max(0.0, 1.0 - long_ * long_) * (0.25 + 1.25 * n)) * smoothstep(1.0, 0.75, r) * mix(0.35, 1.0, vHow.z); }      // (each a torn wisp, drawn out one way or another, never a ball)
      a *= vOn.w * (1.0 - vAir); vec3 col = vLight * (1.05 - 0.2 * q.y * step(abs(vHow.x), 0.5) * -1.0);`, 'varying vec3 vHow;\n'), -0.4);
  }
  puff(kind, x, y, z, vx, vy, vz, from, to, life, thick, hand = 1) { if (this.live >= PUFFS) return; const p = this.P[this.live++]; p.kind = kind * hand; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.from = from; p.to = to; p.t = 0; p.life = life; p.thick = thick; p.seed = this.random(); }
  // salt thrown up by a landing: two or three gouts of it, each its own way and its own size, and what the wind makes of them. hard: 0..1
  burst(x, y, z, hard) {
    const { random } = this, k = this.loose(x, z) * hard; if (k < 0.06 || y - this.land.at(x, z) > 0.05) return 0;
    const g = this.wind.at(x, z), gouts = 2 + (random() < 0.5 ? 1 : 0); let a = random() * TAU, n = 0;
    for (let i = 0; i < gouts; i++) {
      a += TAU / gouts * (0.6 + 0.8 * random()); const big = i ? 0.35 + 0.5 * random() : 1, many = 2 + Math.round(big * 4 * k);
      for (let j = 0; j < many; j++, n++) { const b = a + (random() - 0.5) * 1.1, u = (0.12 + 0.42 * random()) * (0.5 + 0.7 * k) * big, r = 0.02 + 0.02 * random(); this.puff(0, x + Math.cos(b) * r, y + 0.008, z + Math.sin(b) * r, Math.cos(b) * u + this.wind.x * g * 0.12, (0.05 + 0.3 * random() * big) * (0.4 + k), Math.sin(b) * u + this.wind.z * g * 0.12, 0.012 + 0.008 * random(), (0.035 + 0.05 * random()) * (0.6 + 0.6 * big * k), 0.55 + 0.6 * random(), 0.5 * (0.4 + k)); }
    }
    this.lift(x, z, 0.35, hard); return n;
  }
  drive(dt) {
    const A = this.where.array, B = this.what.array, { P, wind } = this, drag = Math.exp(-3.6 * dt);
    for (let i = 0; i < this.live; i++) {
      const p = P[i]; p.t += dt; if (p.t >= p.life) { this.live--; P[i] = P[this.live]; P[this.live] = p; i--; continue; }
      p.vx *= drag; p.vz *= drag; p.vy = p.vy * drag - 0.05 * dt; const g = 0.03 + 0.2 * wind.at(p.x, p.z), k = p.t / p.life, o = i * 4, size = p.from + (p.to - p.from) * (1 - (1 - k) ** 2.4);
      p.x += (p.vx + wind.x * g) * dt; p.z += (p.vz + wind.z * g) * dt; p.y += p.vy * dt; if (!p.kind) p.y = Math.max(p.y, this.land.at(p.x, p.z) + size * 0.3);
      A[o] = p.x; A[o + 1] = p.y; A[o + 2] = p.z; A[o + 3] = size; B[o] = p.kind; B[o + 1] = p.seed; B[o + 2] = p.thick * smooth(0, 0.1, k) * smooth(1, 0.35, k); B[o + 3] = k;
    }
    this.puffs.geometry.instanceCount = this.live; if (this.live) { upload(this.where, this.live * 4); upload(this.what, this.live * 4); }
  }

  // --- the Devil: two skins of dust, one in the other, going round a middle that leans after its foot
  makeDevil(root, own) {
    const g = new THREE.BufferGeometry(), at = [], ix = [], nu = 24, nv = 14; [this.every, this.tall] = LOOK.nums('shore-air-devil', [38, 0.34]);
    for (const skin of [0, 1]) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = at.length / 3; at.push(i / nu, j / nv, skin); if (i && j) ix.push(k - nu - 2, k - nu - 1, k, k - nu - 2, k, k - 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
    const u = this.D = { uFoot: { value: new THREE.Vector4() }, uTop: { value: new THREE.Vector4(0, 0, 0, 0) } };      // foot: x, y, z, how thick; top: x, z (from its foot), how tall, how far it has come apart
    this.twist = mesh(root, 'shore devil', g, thin('shore devil', { ...own, ...u }, /* glsl */`
      uniform vec4 uFoot, uTop;
      void main() {
        float h = position.y, a = position.x * 6.2832, apart = uTop.w, r = (0.014 + 0.04 * exp(-h * 18.0) + 0.072 * pow(h, 1.3)) * mix(1.0, 0.55, position.z) * (1.0 + 2.6 * apart * (0.4 + h));
        vec2 c = uFoot.xz + uTop.xy * pow(h, 1.4) + 0.016 * h * vec2(sin(h * 7.0 - uT * 4.0), cos(h * 6.0 - uT * 3.3)); vec3 n = vec3(cos(a), 0.0, sin(a)), at = vec3(c.x, uFoot.y + h * uTop.z, c.y) + n * r;
        r = dot(n, normalize(cameraPosition - at)); r = smoothstep(0.02, 0.6, abs(r)) * mix(0.22, 1.0, smoothstep(-0.1, 0.2, r));      // (its own edge never shows; and its far side hardly, or the strands before and behind would cross in a net)
        vOn = vec4(position.x, h, position.z, uFoot.w * (1.0 - apart) * r * mix(clearOf(at), 1.0, 0.3)); vLight = dustLit(at); if (uFoot.w <= 0.0) at = vec3(0.0, -9.0, 0.0); put(at);
      }`, /* glsl */`
      float h = vOn.y, z = vOn.z * 0.37, round_ = vOn.x + h * (1.5 - 0.5 * vOn.z) - uT * (0.95 - 0.3 * vOn.z), n = texture2D(uNoise, vec2(round_, h * 0.32 - uT * 0.05 + z)).g * 0.6 + texture2D(uNoise, vec2(round_ * 2.0 + 0.3, h * 0.7 - uT * 0.11 + z)).r * 0.4;
      float a = (0.2 + smoothstep(0.38 + 0.06 * h, 0.66, n)) * smoothstep(1.0, 0.45, h + 0.9 * (n - 0.5)) * (0.6 + 0.4 * exp(-h * 5.0)) * smoothstep(-0.02, 0.09, h) * vOn.w * (1.0 - vAir); vec3 col = vLight * (0.8 + 0.5 * n);`), -0.45);
    this.devil = { on: 0, state: 'gone', wait: 0, t: 0, x: 0, z: 0, tx: 0, tz: 0, way: 0, last: 0, stuck: 0, foot: 0, tall: 1 };
  }
  // how hard it is for it to go there: up, into water, or into what stands there
  against(x, z, y) {
    if (Math.max(Math.abs(x), Math.abs(z)) > PLAY - 0.15 || this.land.level(x, z) > -1) return 1; let k = smooth(0.03, 0.1, this.land.at(x, z) - y);
    for (const p of this.rooted) if (!(p.tall < 0.07)) { const a = p.x - x, b = p.z - z, r = p.r + 0.06; if (a * a + b * b < r * r) k += 0.7; }
    return Math.min(1, k);
  }
  // it gets up: somewhere flat and dry, off to a side in sight of the jelly but not on it; of such places, the one with the most room to go down the wind
  raise(eye, P) {
    const { random, land, wind } = this, d = this.devil; let best = null, most = 0;
    for (let i = 0; i < 40; i++) {
      const a = random() * TAU, r = 0.6 + 1.1 * random(), x = eye.x + Math.cos(a) * r, z = eye.z + Math.sin(a) * r; if (Math.hypot(x - P.x, z - P.z) < 0.55 || Math.hypot(x, z) < 0.8 || this.loose(x, z) < 0.4 || land.slope(x, z) > 0.3 || this.against(x, z, land.at(x, z))) continue;
      let room = 0; for (let k = 1; k < 8; k++) for (const s of [-0.5, 0, 0.5]) { const X = x + (wind.x - wind.z * s) * k * 0.11, Z = z + (wind.z + wind.x * s) * k * 0.11; room += 1 - this.against(X, Z, land.at(x, z)); }
      if (room > most) { most = room; best = [x, z]; }
    }
    if (most > 9) {
      const [x, z] = best; Object.assign(d, { state: 'up', t: 0, last: 14 + 10 * random(), x, z, tx: 0, tz: 0, way: Math.atan2(this.wind.z, this.wind.x), stuck: 0, on: 0, foot: 0, tall: 0.75 + 0.5 * random() }); return true;
    }
    return false;
  }
  whirl(dt, eye, P, bugs) {
    const d = this.devil, { land, wind, random } = this, F = this.D.uFoot.value, T = this.D.uTop.value;
    if (d.state === 'gone') { F.w = 0; if ((d.wait -= dt) <= 0) d.wait = this.raise(eye, P) ? this.every * (0.6 + 0.8 * random()) : 2; return; }
    d.t += dt; const y = land.at(d.x, d.z), dead = d.state !== 'up';
    if (!dead) {
      // it goes with the wind, wandering, and turns off before what it can't get past
      const want = Math.atan2(wind.z, wind.x) + 1.1 * Math.sin(d.t * 0.7 + d.last) + 0.5 * Math.sin(d.t * 1.9); let best = 0, least = 9;
      for (const o of [0, 0.5, -0.5, 1.1, -1.1, 1.9, -1.9]) { const a = d.way + o, k = 2 * this.against(d.x + Math.cos(a) * 0.12, d.z + Math.sin(a) * 0.12, y) + this.against(d.x + Math.cos(a) * 0.26, d.z + Math.sin(a) * 0.26, y) + 0.25 * (1 - Math.cos(a - want)); if (k < least) { least = k; best = o; } }
      d.way += Math.max(-2.6, Math.min(2.6, best * 4 + (best ? 0 : Math.sin(want - d.way)))) * dt; const ahead = this.against(d.x + Math.cos(d.way) * 0.1, d.z + Math.sin(d.way) * 0.1, y), go = (0.13 + 0.12 * wind.at(d.x, d.z)) * (1 - ahead);
      const x = d.x + Math.cos(d.way) * go * dt, z = d.z + Math.sin(d.way) * go * dt, wet = land.level(x, z) > -1; if (!wet) { d.x = x; d.z = z; } d.stuck = wet || ahead > 0.6 ? d.stuck + dt : 0;
      // (its top comes after its foot, so it leans back from the way it goes, and over as it turns)
      const hit = Math.hypot(P.x - d.x, P.z - d.z) < 0.075 && P.y - y < 0.3 ? P : bugs.find((e) => Math.hypot(e.pos.x - d.x, e.pos.z - d.z) < 0.03 + e.r)?.pos;
      if (hit) this.breakUp(hit); else if (d.t > d.last || d.stuck > 0.9) { d.state = 'spent'; d.t = 0; }
      if ((d.foot += dt) > 0.12) { d.foot = 0; const a = random() * TAU, r = 0.03; this.puff(random() < 0.3 ? 1 : 0, d.x + Math.cos(a) * r, y + 0.01, d.z + Math.sin(a) * r, -Math.sin(a) * 0.2, 0.05, Math.cos(a) * 0.2, 0.014, 0.04, 0.6, 0.34 * d.on); this.weave?.spot(this.weave.press, d.x, d.z, 0.08, 0.2); this.lift(d.x, d.z, 0.2, 0.5); }
    }
    const k = Math.min(1, dt * 1.7), lean = d.state === 'up' ? 1 : 0.4; d.tx += (-Math.cos(d.way) * 0.13 * lean + wind.x * 0.05 - d.tx) * k; d.tz += (-Math.sin(d.way) * 0.13 * lean + wind.z * 0.05 - d.tz) * k;
    d.on = d.state === 'up' ? smooth(0, 2.2, d.t) : d.state === 'spent' ? Math.min(d.on, smooth(2.4, 0, d.t)) : d.on; const apart = d.state === 'broken' ? smooth(0, 0.8, d.t) : 0;
    F.set(d.x, y, d.z, d.on * 0.85); T.set(d.tx * d.tall, d.tz * d.tall, this.tall * d.tall * (0.35 + 0.65 * d.on) * (1 - 0.45 * apart), apart);
    if (dead && (d.t > 2.4 || apart >= 1)) d.state = 'gone';
  }
  // it comes apart round whoever walked into it: its dust goes on round them for a moment, then the wind has it
  breakUp(p) {
    const d = this.devil, { random } = this; if (d.state !== 'up') return; d.state = 'broken'; d.t = 0;
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + random() * 0.8, r = 0.05 + 0.06 * random(), u = 0.3 + 0.35 * random(); this.puff(i % 4 ? 0 : 1, p.x + Math.cos(a) * r, p.y + 0.02 + 0.2 * random() ** 1.5, p.z + Math.sin(a) * r, -Math.sin(a) * u + Math.cos(a) * 0.12, 0.1 * random(), Math.cos(a) * u + Math.sin(a) * 0.12, 0.018, 0.05 + 0.05 * random(), 0.7 + 0.7 * random(), 0.42 * d.on); }
  }

  // --- Drift: the first SEEDS of its cards are seeds and threads, moved here; the next the moths' shadows; the rest are glimmers, which move by themselves: a column of them goes up with one slow
  // turn, and waxes and wanes
  makeDrift(root, own) {
    const { land, random } = this, glim = LOOK.list('shore-air-glimmer', ['#7fe6c6', '#f2dc9e']).map((v) => new THREE.Color(v).convertSRGBToLinear()), g = sheet(1, 1), { columns } = this, n = SEEDS + MOTHS + columns.reduce((a, c) => a + c.many, 0); this.card = each(g, 'aAt', n); this.sort = each(g, 'aHow', n); g.instanceCount = n;
    const A = this.card.array, B = this.sort.array; let k = SEEDS + MOTHS;
    for (const c of columns) { const own = random() * TAU, spread = c.spring ? c.r * 0.6 : 0.09; for (let i = 0; i < c.many; i++, k++) { const a = random() * TAU, r = spread * Math.sqrt(random()), x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; A.set([x, Math.max(land.at(x, z), land.level(x, z)), z, 0.009 + 0.012 * random() ** 2], k * 4); B.set([0, (i + 0.8 * random()) / c.many, c.warm + 0.3 * (random() - 0.5), own], k * 4); } }
    this.seeds = Array.from({ length: SEEDS }, (_, i) => ({ thread: i % 3 === 2, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, on: 0, lies: 0, out: true, turn: 0, seed: random() })); this.come = 1;
    this.drift = mesh(root, 'shore drift', g, thin('shore drift', { ...own, uSeed: { value: lit('shore-air-seed', '#d9d4c4') }, uGlim: { value: glim[0] }, uGlimB: { value: glim[1] } }, /* glsl */`
      uniform vec3 uSeed;
      attribute vec4 aAt, aHow;      // where, how big; what (0 a glimmer, 1 a seed, 2 a thread, 3 a shadow on the ground), its number, how much of it (a glimmer: how warm it is), how far it is turned (a glimmer: its column's own time)
      void main() {
        vec2 q = vec2(position.x, position.y * 2.0 - 1.0), size = vec2(aAt.w); vec3 at = aAt.xyz; float on = aHow.z, c = cos(aHow.w), s = sin(aHow.w);
        if (aHow.x < 0.5) {
          float laps = uT / 13.0 + aHow.y, up = fract(laps), lap = floor(laps) * 2.4, round_ = uT * 0.22 + up * 3.4 + aHow.w, wide = 0.012 + 0.03 * sin(up * 3.1416) * (0.6 + 0.4 * sin(lap + aHow.y * 40.0));
          at += vec3(wide * cos(round_ + aHow.y * 9.0), 0.012 + 0.34 * up * (0.65 + 0.5 * fract(aHow.y * 7.3)), wide * sin(round_ + aHow.y * 9.0)) + vec3(uWind.x, 0.0, uWind.y) * 0.07 * up * up + vec3(uGust.x, 0.0, uGust.y) * 0.22 * up * gustAt(aAt.xz);
          on = smoothstep(0.0, 0.16, up) * smoothstep(1.0, 0.45, up) * (0.4 + 0.6 * smoothstep(-0.6, 0.5, sin(uT * 0.19 + aHow.w))) * (0.7 + 0.3 * sin(uT * 1.1 + aHow.y * 50.0)) * smoothstep(3.2, 2.2, distance(aAt.xyz, cameraPosition));
        } else if (aHow.x > 1.5) size.y *= 0.3;
        q = mat2(c, s, -s, c) * q; vec2 p = q * size; if (aHow.x > 1.5) p = mat2(c, s, -s, c) * (vec2(position.x, position.y * 2.0 - 1.0) * size);
        at += vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]) * p.x + vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]) * p.y;
        vOn = vec4(position.x, position.y * 2.0 - 1.0, aHow.x, on * clearOf(at)); if (aHow.x > 2.5) { at = vec3(aAt.x + position.x * aAt.w, 0.0, aAt.z + (position.y * 2.0 - 1.0) * aAt.w); at.y = land(at.xz) + 0.005; vOn.w = on; }
        vLight = (uSky * 0.6 + uMoon * 0.7 + uJellyColor * min(1.0, uJellyLight * 0.7 / (dot(uJ - at, uJ - at) + 0.02))) * uSeed * 1.5; vSeed = aHow.x < 0.5 ? aHow.z : aHow.y; put(at);
      }`.replace('void main', 'varying float vSeed;\nvoid main'), /* glsl */`
      vec2 q = vOn.xy; float a, r = length(q), px = max(fwidth(q.x), fwidth(q.y)); vec3 col = vLight;
      if (vOn.z < 0.5) { a = smoothstep(1.0, 0.0, r); a = (0.35 * a * a + smoothstep(0.55, 1.0, a)) * vOn.w; col = mix(uGlim, uGlimB, smoothstep(0.3, 0.7, vSeed)) * uEmit * 0.5; solid = 0.3; }
      else if (vOn.z > 2.5) { a = smoothstep(1.0, 0.0, r) * vOn.w; col = vec3(0.0); }
      else if (vOn.z < 1.5) {      // a seed: hung low under a fan of hairs
        vec2 o = q - vec2(0.0, -0.45); float l = length(o), ang = atan(o.x, o.y), hair = abs(fract(ang * 3.7 + 0.5 + 0.1 * sin(vSeed * 40.0)) - 0.5) / 3.7 * l; a = smoothstep(0.024 + px, 0.0, hair) * smoothstep(1.35, 1.1, l + 0.25 * ang * ang) * smoothstep(1.25, 1.05, abs(ang)) * (0.5 + 0.4 * l);
        a = max(a, 0.34 * smoothstep(0.34, 0.0, abs(l + 0.25 * ang * ang - 1.0)) * smoothstep(1.25, 0.8, abs(ang))); a = max(a, smoothstep(0.045 + px, 0.02, length(o * vec2(1.6, 0.6) + vec2(0.0, 0.16)))); a *= vOn.w;
      } else {      // a thread, bellying in the air, with the moon running along it
        float y = 0.45 * sin(q.x * 2.2 + uT * 0.8 + vSeed * 30.0) * (0.6 + 0.4 * sin(uT * 0.37 + vSeed * 9.0)) + 0.2 * sin(q.x * 5.0 - uT * 1.1); float py = fwidth(q.y); a = smoothstep(0.05 + py * 1.3, 0.0, abs(q.y - y)) * smoothstep(1.0, 0.7, abs(q.x)) * (0.25 + 0.75 * pow(0.5 + 0.5 * sin(q.x * 3.0 - uT * 0.9 + vSeed * 7.0), 3.0)) * vOn.w; }
      a *= 1.0 - vAir;`, 'varying float vSeed; uniform vec3 uGlim, uGlimB;\n'), 0.4);
  }
  // whatever lies or hangs near a landing or a devil goes up from it
  lift(x, z, r, hard) { for (const s of this.seeds) if (!s.out) { const a = s.x - x, b = s.z - z, d = Math.hypot(a, b); if (d < r) { const k = hard * (1 - d / r); s.lies = 0; s.vx += a / (d + 0.02) * 0.3 * k; s.vz += b / (d + 0.02) * 0.3 * k; s.vy += 0.4 * k; } } }
  sail(dt, eye) {
    const { land, wind, random, seeds } = this, A = this.card.array, B = this.sort.array;
    if ((this.come -= dt) <= 0) {      // one, or two together, from up the wind
      this.come = 3.5 + 6 * random(); const side = (random() - 0.5) * 2.4, x = eye.x - wind.x * 1.5 - wind.z * side, z = eye.z - wind.z * 1.5 + wind.x * side; let two = random() < 0.4 ? 2 : 1;
      for (const s of seeds) if (s.out && two && random() < 0.7) { two--; Object.assign(s, { out: false, on: 0, lies: 0, x: x + (random() - 0.5) * 0.3, z: z + (random() - 0.5) * 0.3, vx: wind.x * 0.2, vz: wind.z * 0.2, vy: 0 }); s.y = land.at(s.x, s.z) + 0.28 + 0.3 * random(); }
    }
    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i], o = i * 4; B[o + 2] = 0; if (s.out) continue;
      const g = wind.at(s.x, s.z), y = land.at(s.x, s.z), far = Math.hypot(s.x - eye.x, s.z - eye.z), hang = s.thread ? 0.05 : 0.012;
      if (s.lies > 0) { s.lies -= dt * (1 + 6 * g); if (s.lies <= 0) { if (random() < 0.45) s.lies = -1; else { s.lies = 0; s.vy = 0.16 + 0.12 * random(); } } }
      else if (s.lies === 0) {
        const k = Math.min(1, dt * 1.5); s.vx += (wind.x * (0.07 + 0.19 * g) + 0.05 * Math.sin(this.t * 0.9 + s.seed * 30) - s.vx) * k; s.vz += (wind.z * (0.07 + 0.19 * g) + 0.05 * Math.cos(this.t * 0.7 + s.seed * 50) - s.vz) * k; s.vy += (-0.035 + 0.05 * g + 0.02 * Math.sin(this.t * 1.7 + s.seed * 20) - s.vy) * k;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; if (s.y < y + hang) { s.y = y + hang; if (g < 0.3) { s.lies = 4 + 7 * random(); s.vx = s.vz = s.vy = 0; } else s.vy = 0.1; }
      }
      s.on += ((s.lies < 0 || far > NEAR ? 0 : 1) - s.on) * Math.min(1, dt * 1.4); if (s.on < 0.02 && (s.lies < 0 || far > NEAR)) { s.out = true; continue; }
      s.turn += ((s.lies ? 0.9 : 0.35 * Math.sin(this.t * 1.1 + s.seed * 40)) - s.turn) * Math.min(1, dt * 2);
      A[o] = s.x; A[o + 1] = s.y + (s.thread ? 0 : 0.008); A[o + 2] = s.z; A[o + 3] = s.thread ? 0.085 + 0.05 * s.seed : 0.014 + 0.005 * s.seed; B[o] = s.thread ? 2 : 1; B[o + 1] = s.seed; B[o + 2] = s.on; B[o + 3] = s.turn;
    }
    upload(this.card, (SEEDS + MOTHS) * 4); upload(this.sort, (SEEDS + MOTHS) * 4);      // (the moths' shadows are put in by `flutter`)
  }

  // --- Moths: two pairs of wings and a body, beating in the shader
  makeMoths(root, own) {
    const g = new THREE.InstancedBufferGeometry(), at = [], ix = [], tri = (...p) => { for (const v of p) { ix.push(at.length / 3); at.push(...v); } };      // x: out from the body, y: a wing's edge (1) or its root, z: along
    for (const s of [-1, 1]) { const w = [[0, 0.1], [0.62, 0.62], [1, 0.42], [0.82, 0.04], [0.3, -0.08]], h = [[0, -0.05], [0.55, -0.12], [0.62, -0.5], [0.28, -0.72], [0.02, -0.4]]; for (const p of [w, h]) for (let i = 1; i < p.length - 1; i++) tri([0.04 * s + p[0][0] * s, 0, p[0][1]], [p[i][0] * s, p[i][0], p[i][1]], [p[i + 1][0] * s, p[i + 1][0], p[i + 1][1]]); }
    for (const [a, b] of [[-1, 0], [0, 1], [1, 0], [0, -1]]) tri([a * 0.07, 0, b * 0.07], [0, 0, 0.36], [0, 0, -0.42]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); this.mothAt = each(g, 'aAt', MOTHS); this.mothHow = each(g, 'aHow', MOTHS); g.instanceCount = MOTHS;
    const c = LOOK.list('shore-air-moth', ['#56749f', '#a3b6d2']).map((v) => new THREE.Color(v).convertSRGBToLinear());
    this.mothMesh = mesh(root, 'shore moths', g, thin('shore moths', { ...own, uWingA: { value: c[0] }, uWingB: { value: c[1] } }, /* glsl */`
      uniform vec3 uWingA, uWingB;
      attribute vec4 aAt, aHow;      // where, how big; which way it faces, how far its wings are up, its number, how far it is tipped
      void main() {
        vec3 p = position; float k = abs(p.x), up = aHow.y * (p.y > 0.0 ? 1.0 : 0.0), c = cos(aHow.x), s = sin(aHow.x); p = vec3(sign(p.x) * k * cos(up), k * sin(up), p.z); p.yz = mat2(cos(aHow.w), sin(aHow.w), -sin(aHow.w), cos(aHow.w)) * p.yz; p *= aAt.w;
        vec3 at = aAt.xyz + vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x), to = uJ + vec3(0.0, 0.07, 0.0) - at; vOn = vec4(position.xz, position.y, 0.96 - 0.6 * (1.0 - clearOf(at)));
        vLight = mix(uWingA, uWingB, clamp(position.y * 1.1 - 0.15 + 0.4 * fract(aHow.z * 7.0) - 0.2, 0.0, 1.0)) * (uSky * 0.7 + uMoon * 0.6 + uJellyColor * min(1.4, uJellyLight / (dot(to, to) + 0.012)) * 0.7); put(at);
      }`, /* glsl */`
      float a = vOn.w * (1.0 - vAir), spot = smoothstep(0.17, 0.1, distance(abs(vOn.xy), vec2(0.6, 0.3))); vec3 col = vLight * (1.0 - 0.5 * spot) * (0.8 + 0.4 * smoothstep(0.0, 0.5, vOn.z));`), 0.3);
    this.moths = Array.from({ length: MOTHS }, (_, i) => ({ home: this.columns[(i / 4 | 0) % this.columns.length], x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, seed: this.random(), sit: 0, beat: this.random() * 9, face: 0, up: 0 })); this.look = 0;
  }
  // four moths that are left behind come to a column nearer the jelly: in from outside the picture, all four together. now: at once, wherever they are (a new night, nothing seen yet)
  gather(eye, sees, P, now) {
    const { moths, columns, random } = this, off = (c) => Math.hypot(c.x - eye.x, c.z - eye.z);
    for (let s = 0; s < SQUADS; s++) {
      const four = moths.slice(s * 4, s * 4 + 4); if (!now && (off(four[0].home) < eye.r + 0.45 || four.some((m) => sees(m.x, m.y, m.z, 0.15)))) continue;
      let best = null, least = eye.r + 0.35; for (const c of columns) { const d = off(c) + 0.3 * random(); if (d < least && Math.hypot(c.x - P.x, c.z - P.z) > 0.22 && !moths.some((m, i) => (i / 4 | 0) !== s && m.home === c)) { least = d; best = c; } } if (!best) continue;
      const l = off(best) || 1, a = Math.atan2(best.z - eye.z, best.x - eye.x); let x = best.x, z = best.z; if (!now) { for (let d = l; d < l + 2 && sees(x, best.y + 0.1, z, 0.6); d += 0.1) { x = eye.x + Math.cos(a) * d; z = eye.z + Math.sin(a) * d; } if (sees(x, best.y + 0.1, z, 0.6)) continue; }
      for (const m of four) { const b = random() * TAU, r = 0.05 + 0.1 * random(); m.home = best; m.x = x + Math.cos(b) * r; m.z = z + Math.sin(b) * r; m.y = Math.max(this.land.at(m.x, m.z), best.y) + 0.06 + 0.1 * random(); m.vx = m.vy = m.vz = 0; m.sit = 0; }
    }
  }
  flutter(dt, P) {
    dt *= WILD; const { land, random, stirs } = this, t = this.t * WILD, A = this.mothAt.array, B = this.mothHow.array, C = this.card.array, D = this.sort.array;
    for (let i = 0; i < MOTHS; i++) {
      const m = this.moths[i], q = m.seed * 40; let near = P, dj = Math.hypot(P.x - m.x, P.z - m.z); for (let k = 1; k < STIRS; k++) { const b = stirs[k].who?.pos; if (b) { const d = Math.hypot(b.x - m.x, b.z - m.z); if (d < dj) { dj = d; near = b; } } }
      const off = 0.6 * smooth(0.55, 0.25, dj) / (dj + 0.05);      // (off: how far it keeps to the side away from the jelly, or from a bug)
      // about the light it wants: in loops of its own that never close, nearer and then further
      const c = m.home, r = c.r * (0.35 + 0.25 * Math.sin(t * 0.21 + q)), a = t * 0.35 * (i % 2 ? 1 : -1) + q + 0.8 * Math.sin(t * 1.3 + q), x = c.x + Math.cos(a) * r + (m.x - near.x) * off, z = c.z + Math.sin(a) * r + (m.z - near.z) * off;
      const y = land.at(m.x, m.z) + 0.1 + 0.07 * Math.sin(t * 0.8 + q), floor = Math.max(land.at(m.x, m.z), land.level(m.x, m.z)) + 0.006;
      if (m.sit > 0) { m.sit -= dt; if (dj < 0.35) m.sit = 0; m.vx = m.vy = m.vz = 0; m.y += (floor - m.y) * Math.min(1, dt * 8); m.up += (1.35 - m.up) * Math.min(1, dt * 5); }
      else {
        const k = Math.min(1, dt * 3), dx = x - m.x, dy = y - m.y, dz = z - m.z, d = Math.hypot(dx, dy, dz) + 1e-4, v = Math.min(0.42, 0.08 + d * 1.3); m.vx += (dx / d * v + 0.13 * Math.sin(t * 9 + q) - m.vx) * k; m.vy += (dy / d * v + 0.16 * Math.sin(t * 7.3 + q * 3) - m.vy) * k; m.vz += (dz / d * v + 0.13 * Math.cos(t * 8.1 + q) - m.vz) * k;
        // (it rises before what it flies towards, and never lets the jelly or a bug come right up to it)
        const ahead = land.at(m.x + m.vx * 0.18, m.z + m.vz * 0.18) + 0.025 - m.y, shy = Math.max(0, 0.32 - dj) * 2.6 / (dj + 0.01); if (ahead > 0) m.vy = Math.max(m.vy, Math.min(0.8, ahead * 9));
        m.x += (m.vx + (m.x - near.x) * shy) * dt; m.y += m.vy * dt; if (m.y < floor) m.y = Math.min(floor, m.y + (Math.max(0, -m.vy) + 1) * dt); m.z += (m.vz + (m.z - near.z) * shy) * dt; m.beat += dt * (17 + 5 * m.seed); m.up = 0.35 + 0.85 * Math.sin(m.beat);
        const f = Math.atan2(m.vx, m.vz) - m.face; m.face += Math.atan2(Math.sin(f), Math.cos(f)) * Math.min(1, dt * 6);
        if (m.y - floor < 0.03 && land.level(m.x, m.z) < -1 && random() < dt * 0.6) m.sit = 3 + 6 * random();
      }
      const o = i * 4; A[o] = m.x; A[o + 1] = m.y; A[o + 2] = m.z; A[o + 3] = 0.015 + 0.005 * m.seed; const w = (SEEDS + i) * 4, high = m.y - land.at(m.x, m.z); C[w] = m.x + 0.35 * high; C[w + 1] = 0; C[w + 2] = m.z; C[w + 3] = 0.02 + 0.09 * high; D[w] = 3; D[w + 1] = m.seed; D[w + 2] = land.level(m.x, m.z) > -1 ? 0 : 0.5 * smooth(0.26, 0.02, high); B[o] = m.face; B[o + 1] = m.up; B[o + 2] = m.seed; B[o + 3] = m.sit > 0 ? 0 : -0.35;
    }
    upload(this.mothAt, MOTHS * 4); upload(this.mothHow, MOTHS * 4);
  }

  // (nothing vast goes over while a Boss or an Elite is up)
  tick(run) { this.held = run.phase !== 'explore' || run.elites.alive.some((e) => e.awake); }
  living(add) { for (const m of this.moths) add('moth', m.x, m.y, m.z, m.sit <= 0); }
  update(dt, { shore, player, foes: bugs, camera, low, eye, sees }) {
    if (!(dt > 0)) return;
    // (the front of a gust is part of the one wind, for all who ask it: the animals, the seeds, the sound; not while a story holds the wind)
    if (!this.joined) { const w = this.wind = shore.wind, ordinary = w.at.bind(w); if ((this.joined = !Object.hasOwn(w, 'at'))) w.at = (x, z) => Math.max(ordinary(x, z), this.gustAt(x, z)); }
    this.t = shore.t; this.weave = shore.weave; const P = player.position, { at } = this, yaw = shore.yaw + Math.PI;      // (`yaw`: which way the camera looks)
    // what it looks at: a little past the jelly, further the flatter it looks
    const flat = 0.35 + 0.65 * smooth(-0.95, -0.5, -Math.abs(camera.matrixWorld.elements[9])); at.set(P.x + Math.sin(yaw) * 0.9 * flat, P.y, P.z + Math.cos(yaw) * 0.9 * flat);
    this.sky.update(dt, shore.t, yaw); this.great.update(dt, eye, yaw, camera, P, this.held); this.roll(dt, eye, P, shore); this.stir(dt, P, bugs); this.blow(dt, at, low); this.spread(eye, low); this.whirl(dt, at, P, bugs); this.drive(dt);
    if ((this.look -= dt) <= 0) { this.look = 0.4; this.gather(eye, sees, P, this.fresh); this.fresh = false; } this.flutter(dt, P); this.sail(dt, at);
  }
  reset() { for (const s of this.ropes) s.live = false; for (const s of this.seeds) s.out = true; for (const s of this.stirs) s.last = null; this.live = 0; this.come = 0.5; this.devil.state = 'gone'; this.devil.wait = 6 + 10 * this.random(); this.gust.on = false; this.gust.wait = 2 + 2 * this.random(); this.U.uGust.value.w = 0; this.fresh = true; this.look = 0; }
  sleep() { this.reset(); this.sky.still(); this.great.still(); }
}

// Where glimmers go up: over the springs, then over other water, and where great cracks meet: one every metre or so along the ways, off to a side of them, with darkness between.
// [{ x, y, z, r (how far moths go from it), many, warm (0 the springs' green .. 1), spring }]
function columnsOf({ land, uniforms, here, taken }, random) {
  const crack = uniforms.uSalt.value.near, out = land.springs.map((s) => ({ x: s.x, z: s.z, r: s.r, many: 10, warm: 0.4, spring: true })), spots = [], span = PLAY - 0.2;
  for (let z = -span; z < span; z += 0.07) for (let x = -span; x < span; x += 0.07) {
    const S = here(x, z), { road } = S; if (road < 0.12 || road > 0.75 || S.stain > 0.4 || S.bed > 0.2 || S.calm < 0.5) continue;
    if (land.level(x, z) > -1) { if (land.shore(x, z) < -0.05) spots.push([random(), x, z]); }
    else if (crack(x, z) < 0.004 && S.slope < 0.3 && !taken(x, z, 0.04)) { let meets = 0; for (let k = 0; k < 8; k++) meets += crack(x + 0.05 * Math.cos(k * TAU / 8), z + 0.05 * Math.sin(k * TAU / 8)) < 0.008; spots.push([(meets > 3 ? 1 : 2) + random(), x, z]); }
  }
  for (const [, x, z] of spots.sort((a, b) => a[0] - b[0])) { if (out.length >= 34) break; if (out.every((c) => Math.hypot(c.x - x, c.z - z) > (c.spring ? c.r + 0.45 : 0.8))) out.push({ x, z, r: 0.3, many: 6 + Math.floor(4 * random()), warm: random() < 0.75 ? 1 : 0.2 }); }
  for (const c of out) c.y = Math.max(land.at(c.x, c.z), land.level(c.x, c.z)); return out;
}
