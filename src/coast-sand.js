// The Morrowstrand's ground: sand. Its pictures (worked out once, from the land) and its shader, which draws the sand and the three rocks that stand in it.
//
//   rockPicture   what a spot is made of besides sand: black rock, sandstone, salt, and how loose its sand lies
//   shadePicture  what lies in the shade of the low light. It never moves here, so a dune's long shadow costs nothing (shore-salt.js has the same)
//
// Sand is what the water and the wind did last. Blown sand lies in ripples across the wind; under the tide it lies in ripples across the waves, which is the
// swell's own clock drawn on the ground (coast-swell.js `T`). Where the sea has just been it is dark and full and holds the sky; that sinks away in a few seconds, and leaves a
// thread of foam and of blue light at the highest place each wave got to. The jelly's weight presses the water out of it: wet sand goes pale round it.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { N } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { HEX } from './coast-land.js';
import { PERIOD, SWELL } from './coast-swell.js';
import { SKY } from './coast-horizon.js';

const f = (x) => x.toFixed(5);

export function rockPicture(land) {
  const d = new Uint8Array(N * N * 4); for (let k = 0; k < d.length; k++) d[k] = 255 * Math.max(0, Math.min(1, land.rock[k]));
  return Object.assign(new THREE.DataTexture(d, N, N, THREE.RGBAFormat), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
}

// what every shader of the coast shares besides the jungle's own: put in the same object, before any material is made of it
export function sandUniforms(land) {
  const c = (n, d) => ({ value: lit(n, d) }), stair = land.tops.find((t) => t.make === 'columns');
  return {
    uRock: { value: rockPicture(land) }, uSandA: c('coast-sand-low', '#6d6762'), uSandB: c('coast-sand', '#a89d8e'), uSandC: c('coast-sand-dune', '#b5a792'), uBlack: c('coast-basalt', '#23262d'), uStone: c('coast-stone', '#8d6a55'), uStoneB: c('coast-stone-pale', '#b8977c'), uSaltA: c('coast-salt', '#9aa3b4'), uTrail: c('coast-trail', '#63cdb9'), uFireLow: c('coast-sea-fire', '#3f8fe8'), uFoamLow: c('coast-sea-foam', '#d6dde6'),
    uWindWay: { value: new THREE.Vector2(land.wind.x, land.wind.z) }, uStair: { value: new THREE.Vector2(stair.x, stair.z) }, uSandLook: { value: new THREE.Vector4(...LOOK.nums('coast-sand-look', [1, 1, 0.5, 0.8])) },   // how deep its ripples are, how dark it goes wet, how much it glints, how much of the sky it holds
  };
}

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vAt, vN;
void main() {
  vAt = position; vN = normal;
  vec4 mvPosition = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${SKY}
${SWELL}
${RIPPLE}
uniform sampler2D uPaint, uRock;     // uPaint r: the trails' light, g: shade, b: where the sand gives way (coast-sinks.js)
uniform vec3 uSandA, uSandB, uSandC, uBlack, uStone, uStoneB, uSaltA, uTrail, uFireLow, uFoamLow;
uniform vec4 uSandLook; uniform vec2 uWindWay, uStair;
varying vec3 vAt, vN;
//FLOW
float dice(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// a ripple of sand, 0..1 over one: a long back and a short steep front
float ridge(float u, float sharp) { float x = fract(u); return smoothstep(0.0, sharp, x) * smoothstep(1.0, sharp, x); }
// the black columns seen from above: how far to the nearest edge (in columns), and the column's own number
vec2 hexAt(vec2 p) { p = (p - uStair) / vec2(${f(HEX * Math.sqrt(3))}, ${f(HEX * 1.5)}); float j = floor(p.y + 0.5), best = 9.0, next = 9.0; vec2 own = vec2(0.0); for (int k = -1; k <= 1; k++) { float r = j + float(k), o = mod(r, 2.0) * 0.5, i = floor(p.x - o + 0.5); vec2 q = vec2(p.x - o - i, (p.y - r) * 0.866); float d = dot(q, q); if (d < best) { next = best; best = d; own = vec2(i, r); } else if (d < next) next = d; vec2 q2 = q - vec2(sign(q.x), 0.0); next = min(next, dot(q2, q2)); } return vec2((next - best) * 0.5, dice(own * 0.37 + 3.1)); }
void main() {
  #include <logdepthbuf_fragment>
  vec2 p = vAt.xz, m = onMap(p); vec3 eye = cameraPosition - vAt, n0 = normalize(vN); float far = length(eye), px = max(length(dFdx(vAt)), length(dFdy(vAt)));
  vec4 w = texture2D(uWeave, m), ground = texture2D(uGlowMap, m), paint = texture2D(uPaint, m), rock = texture2D(uRock, m), tide = swellAt(p);
  vec4 a = texture2D(uNoise, p * 0.43 + 0.3), b = texture2D(uNoise, p * 1.9), c = texture2D(uNoise, p * 8.3), g = texture2D(uNoise, p * 27.0);
  float ragged = 0.7 * (b.g - 0.5) + 0.35 * (c.g - 0.5), black = smoothstep(0.42, 0.58, rock.r + 0.5 * ragged), stone = smoothstep(0.42, 0.58, rock.g + 0.5 * ragged) * (1.0 - black), salt = smoothstep(0.4, 0.6, rock.b + 0.6 * ragged) * (1.0 - black) * (1.0 - stone), sand = 1.0 - max(black, max(stone, salt)), loose = rock.a * sand, cover = 1.0;
  #ifdef RUN      // (sand that has run down a dune, laid over the ground: coast-slip.js. Dry, smooth but for its runs, torn at the edges, and worn away again until the ripples under it are back)
    black = stone = salt = 0.0; sand = loose = 1.0; float up = vRun.y + 0.05 * (c.g - 0.5), wide = abs(vRun.x) + 0.35 * (b.g - 0.5) + 0.12 * (c.r - 0.5), back = smoothstep(BACK.x, BACK.y, vRun.w);
    cover = smoothstep(0.0, 0.016, vHow.w - vRun.y + 0.09 * (c.g - 0.5) + 0.05 * (b.r - 0.5) - 0.006) * smoothstep(-0.03, 0.02, up) * smoothstep(1.0, 0.86, wide) * smoothstep(1.35 * back - 0.35, 1.35 * back, 0.5 + 0.9 * (b.g - 0.5) + 0.7 * (c.b - 0.5)); if (cover < 0.01) discard;
  #endif
  float level = smoothstep(0.72, 0.94, n0.y), sheer = 1.0 - smoothstep(0.45, 0.75, n0.y), fine = smoothstep(0.016, 0.003, px), h = vAt.y;
  // --- how wet it is. The sea has just been here (s ago), or the water under the sand is near
  float ago = h < 0.16 && tide.a < 1.5 ? sinceAt(tide, h + 0.003 * (c.g - 0.5) + 0.006 * (b.g - 0.5)) : 99.0, under = smoothstep(0.05, 0.004, h + 0.012 * (b.r - 0.5)) * smoothstep(1.4, 0.2, tide.a);
  float wet = max(max(exp(-max(0.0, ago) * 0.11), under * 0.8), smoothstep(0.02, -0.02, tide.a)), full = max(smoothstep(4.5, 0.4, ago), 0.55 * under);
  float pressed = smoothstep(0.1, 0.7, w.a) * sand; full *= 1.0 - 0.8 * pressed;
  float gives = paint.b > 0.004 ? smoothstep(0.22, 0.95, paint.b + 1.3 * ragged + 0.7 * (a.r - 0.5)) * sand : 0.0; wet = max(wet, 0.62 * gives); full = max(full, gives * (0.25 + 0.75 * smoothstep(0.4, 0.56, b.r * 0.6 + c.r * 0.4 + 0.12 * gives)));      // (sand that gives way holds its water: no ripples, dark, and it shines)
  #ifdef RUN
    wet *= 0.25; full = 0.0;
  #endif
  // --- its shape close up
  vec2 bump = vec2(0.0); float tone = 0.0, crest = 0.0;
  if (sand > 0.01) {
    // blown: ripples across the wind, forking as they wander; long low ones between the dunes, close ones up their backs. A face sand has run down has none
    vec2 along = uWindWay; float u = dot(p, along) + 0.09 * (a.r - 0.5) + 0.034 * (b.g - 0.5) + 0.004 * (c.g - 0.5), blown = smoothstep(0.05, 0.11, h) * (0.35 + 0.65 * loose) * (1.0 - 0.9 * wet) * (1.0 - gives) * smoothstep(0.62, 0.9, n0.y) * smoothstep(0.3, 0.6, a.g * 0.6 + b.a * 0.4 + 0.25 * loose);
    float r1 = ridge(u * 25.0, 0.7), up1 = (r1 - 0.5) * blown * fine, face = (fract(u * 25.0) - 0.84) / 0.11; bump += along * (exp(-face * face) * 2.1 - 0.42) * 0.17 * blown * fine * uSandLook.x; crest += up1;
    // and under the tide: across the waves, even on both sides, broken up into short tongues
    float t = tide.r * 5.2 + 0.7 * (b.r - 0.5) * 2.0 + 0.25 * (c.r - 0.5) * 2.0, washed = smoothstep(0.55, 0.05, abs(tide.a + 0.25)) * smoothstep(0.07, 0.03, h) * smoothstep(0.35, 0.6, a.a * 0.5 + b.g * 0.5 + 0.1) * smoothstep(0.012, 0.003, px);
    vec2 to = vec2(texture2D(uSwell, onMap(p + vec2(0.05, 0.0))).r, texture2D(uSwell, onMap(p + vec2(0.0, 0.05))).r) - tide.r; to /= length(to) + 1e-4; float s1 = sin(t * 6.2832); bump += to * cos(t * 6.2832) * 0.26 * washed * uSandLook.x; crest += s1 * 0.4 * washed;
    // where it has slid: runs of it, straight down
    float slid = smoothstep(0.88, 0.8, n0.y) * loose; if (slid > 0.0) { vec2 down = normalize(n0.xz + 1e-5); vec4 q = texture2D(uNoise, vec2(dot(p, vec2(-down.y, down.x)) * 5.2, dot(p, down) * 0.9)); bump += vec2(-down.y, down.x) * (q.g - 0.5) * 0.7 * slid * fine; tone += (q.b - 0.5) * 0.3 * slid; }
    #ifdef RUN
      { vec2 over = vec2(-vHow.y, vHow.x); float go = vRun.y - 0.75 * vRun.z * goneAt(vRun.w); vec4 q = texture2D(uNoise, vec2(vRun.x * 0.9 + vHow.z, go * 0.7)), q2 = texture2D(uNoise, vec2(vRun.x * 2.7 - vHow.z, go * 2.1)); bump = over * ((q.g - 0.5) * 0.75 + (q2.g - 0.5) * 0.5) * fine; float on = 1.0 - goneAt(vRun.w); tone = (q.b - 0.5) * (0.5 + 0.7 * on) + (q2.b - 0.5) * (0.35 + 0.9 * on); crest = 0.0; }
    #endif
    bump += ((g.gb - 0.5) * 0.3 + (texture2D(uNoise, p * 61.0).gb - 0.5) * 0.34 * smoothstep(0.003, 0.0009, px)) * (1.0 - 0.6 * full) * sand * fine;
  }
  // the three rocks. Black: columns end-on, their tops a little domed, and cinder where it is broken. Sandstone: beds of it one on another, and the holes the wind has eaten. Salt: plates
  vec3 col = mix(uSandA, uSandB, clamp(0.55 + 0.7 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.45 * crest + tone + 0.3 * (g.b - 0.5), 0.0, 1.0));
  col = mix(col, uSandC * (0.86 + 0.3 * b.g + 0.24 * crest), 0.75 * loose * (1.0 - wet)); float gloss = 0.0;
  // (dark grains gather in the troughs, and shell dust lies in drifts)
  col *= 1.0 - 0.3 * smoothstep(0.55, 0.75, c.a * 0.5 + g.g * 0.5) * smoothstep(0.1, -0.4, crest) * fine; col = mix(col, uFoamLow * 0.42, 0.35 * smoothstep(0.66, 0.78, g.b * 0.55 + b.a * 0.45) * smoothstep(0.02, 0.09, h) * (1.0 - loose) * fine * sand);
  #ifdef RUN      // (its rolling lip, fresh and pale, and the dark under that)
    { float d = vHow.w - vRun.y + 0.09 * (c.g - 0.5) + 0.05 * (b.r - 0.5); col *= (1.0 + 0.3 * exp(-(d - 0.05) * (d - 0.05) * 900.0)) * (1.0 - 0.5 * smoothstep(0.026, 0.006, d)); }
  #endif
  if (black > 0.01) {
    vec2 hex = hexAt(p + (c.rg - 0.5) * 0.008); float paved = smoothstep(0.75, 0.95, rock.r) * smoothstep(0.25, 0.4, h) * level, joint = smoothstep(0.035 + px * 4.0, 0.004, hex.x) * paved, pits = smoothstep(0.62, 0.5, c.b * 0.6 + g.g * 0.4);
    vec3 dark = uBlack * (0.7 + 0.9 * b.g + 0.5 * (hex.y - 0.5) * paved) * (1.0 - 0.45 * (1.0 - pits)); dark = mix(dark, uSaltA * 0.4, 0.4 * smoothstep(0.55, 0.72, b.a * 0.6 + g.b * 0.4) * smoothstep(0.02, 0.3, h) * level);
    dark = mix(dark, vec3(0.022, 0.03, 0.014) * (0.6 + 1.2 * c.r), 0.75 * smoothstep(0.075, 0.02, h + 0.05 * (b.r - 0.5)));      // (weed, as high as the tide keeps it wet)
    col = mix(col, dark * (1.0 - 0.7 * joint), black); bump = mix(bump, (c.gb - 0.5) * 0.9 + (g.gb - 0.5) * 0.7 * fine + (hex.y - 0.5) * vec2(0.12, -0.09) * paved, black); gloss = max(gloss, black * (0.25 + 0.75 * wet));
  }
  if (stone > 0.01) {
    float y = h * 21.0 + 2.2 * (a.r - 0.5) + 0.9 * (b.r - 0.5), bed = fract(y), own = dice(vec2(floor(y), 3.0)), line = smoothstep(0.0, 0.16, bed) * smoothstep(1.0, 0.86, bed); float turned = smoothstep(0.35, 0.65, abs(n0.x) / (abs(n0.x) + abs(n0.z) + 1e-5));
    vec4 face = mix(texture2D(uNoise, vec2(p.x * 3.1, h * 4.6)), texture2D(uNoise, vec2(p.y * 3.1, h * 4.6)), turned), cells = mix(texture2D(uNoise, vec2(p.x * 7.7, h * 9.4)), texture2D(uNoise, vec2(p.y * 7.7, h * 9.4)), turned); float eaten = smoothstep(0.52, 0.62, cells.g * 0.75 + face.r * 0.35) * sheer;
    vec3 warm = mix(uStone, uStoneB, clamp(own * 0.8 + 0.7 * (b.g - 0.5) + 0.2, 0.0, 1.0)) * (0.62 + 0.42 * line); warm *= 1.0 - 0.62 * eaten; warm = mix(warm, uSandB, 0.45 * level * smoothstep(0.4, 0.65, b.a));
    col = mix(col, warm, stone); bump = mix(bump, (c.gb - 0.5) * 0.45 + n0.xz * (0.5 - line) * 0.9 * sheer + (cells.gb - 0.5) * 1.6 * sheer, stone);
  }
  if (salt > 0.01) { vec2 q = p * 5.2 + (b.rg - 0.5) * 0.6, i = floor(q), u = fract(q); float d1 = 9.0, d2 = 9.0, own = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), r = o + 0.15 + 0.7 * vec2(dice(i + o), dice(i + o + 17.0)) - u; float d = dot(r, r); if (d < d1) { d2 = d1; d1 = d; own = dice(i + o + 5.0); } else if (d < d2) d2 = d; } float crack = smoothstep(0.07, 0.0, sqrt(d2) - sqrt(d1)) * fine;
    col = mix(col, uSaltA * (0.62 + 0.25 * own + 0.4 * (c.g - 0.5)) * (1.0 - 0.72 * crack), salt * (0.55 + 0.45 * level)); bump = mix(bump, (c.gb - 0.5) * 0.4 + (vec2(own, fract(own * 7.0)) - 0.5) * 0.12, salt); gloss = max(gloss, salt * 0.3); }
  vec3 n = normalize(n0 - vec3(bump.x, 0.0, bump.y) * (1.0 - 0.75 * full * sand));
  // --- the light: the sky's, and what comes low from the side of the dawn
  float dark = paint.g; vec3 v = eye / far; col *= mix(1.0, mix(1.0, 0.46, wet), uSandLook.y * (1.0 - 0.4 * black)); col = mix(col, col * 1.55, pressed * wet * 0.8);
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.38 * dark) + uMoon * max(0.0, dot(n, uMoonDir) * 0.86 + 0.06) * (1.0 - 0.88 * dark) * (1.0 + 0.35 * uDawn);
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x); L += uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(dj + 1e-6), n))); L += ground.rgb * 2.2 * uEmit;
  col *= L;
  // --- what the wet of it holds of the sky, and the jelly in that
  float film = full * smoothstep(0.9, 0.985, n0.y) * uSandLook.w, sheen = max(film, max(0.22 * wet * sand, gloss * 0.35));
  if (sheen > 0.01) {
    vec3 wave = rippleAt(p) * (1.0 + 2.0 * gives), nw = normalize(mix(n, vec3((b.g - 0.5) * 0.03 - wave.x * 0.3, 1.0, (b.a - 0.5) * 0.03 - wave.y * 0.3), film * 0.94)), r = reflect(-v, nw); r.y = abs(r.y); float glance = 0.045 + 0.34 * gives * film + 0.955 * pow(1.0 - clamp(dot(nw, v), 0.0, 1.0), 4.2 - 1.8 * gives);
    vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vAt; float miss = length(to - r * max(0.0, dot(to, r))); col = mix(col, col * 0.55, film * 0.6) + skyAt(r) * glance * sheen * (1.0 - 0.5 * dark) + uJellyColor * (smoothstep(0.05, 0.012, miss) * 0.16 + exp(-miss * 24.0) * 0.1) * film;
  }
  // grains that catch the light, each only from where it faces
  if (far < 1.3 && uSandLook.z > 0.0) { vec2 at = floor(p * 520.0), in_ = fract(p * 520.0) - 0.5; float own = dice(at); vec3 face = normalize(n + 1.1 * (vec3(own, dice(at + 7.0), dice(at + 19.0)) - 0.5)); col += step(0.86, dice(at + 3.0)) * smoothstep(0.4, 0.1, length(in_)) * smoothstep(0.0013, 0.0005, px) * smoothstep(1.3, 0.7, far) * uSandLook.z * (sand + 0.5 * salt) * (1.0 - film) * (uMoon * (1.0 - dark) * pow(max(0.0, dot(face, normalize(v + uMoonDir))), 60.0) + uJellyColor * min(glow, 0.8) * pow(max(0.0, dot(face, normalize(v + normalize(j)))), 50.0)); }
  // --- what each wave leaves at the top of its reach: a thread of foam that sinks in, and of the sea's own light. A bug's tread puts that out
  float sick = w.b * w.b, sparks = smoothstep(0.52, 0.72, g.g * 0.6 + c.b * 0.4), hem = 0.0, blue = 0.0;
  if (h < 0.09 && h > -0.004 && tide.a < 1.3 && tide.g > 0.004) {
    float t = (uSea - tide.r) / ${f(PERIOD)}, k = floor(t), x = t - k, y = h + 0.0045 * (b.g - 0.5) + 0.0022 * (c.g - 0.5), reached = -1.0;
    for (int i = 0; i < 4; i++) { float age = x + float(i) - 0.4, up = tide.g * ownWave(k - float(i)); if (age < 0.0) continue; if (up < reached) continue; reached = up; float d = (y - up) / (0.0016 + 0.02 * (1.0 - n0.y) + 0.4 * px * 0.07), at = exp(-d * d) , low = smoothstep(up, up - 0.014, y); hem = max(hem, at * exp(-age * 1.3)); blue = max(blue, (at + 0.22 * low * step(y, up)) * exp(-age * 0.62)); }
  }
  { float quiet = 1.0 - 0.85 * hushAt(); hem *= quiet; blue *= quiet; }      // (none while the long wave draws the sea off)
  hem *= sand * smoothstep(0.35, 0.6, c.r * 0.5 + g.b * 0.5); col = mix(col, uFoamLow * L * 0.8, hem * 0.6);
  col += uFireLow * uEmit * (1.0 - 0.9 * smoothstep(0.05, 0.5, w.b)) * (blue * (0.05 + 0.75 * sparks) * 0.5 + wet * (w.r * 0.55 + w.a * 0.18) * (0.06 + 0.8 * sparks)) * (sand + 0.5 * black);
  // --- the trails: a soft light down in the sand, as if something had lately gone that way
  float way = paint.r * (0.72 + 0.4 * sin(a.g * 30.0 - uT * 0.7)); col += uTrail * uEmit * way * (0.05 + 0.5 * sparks * fine + 0.16 * smoothstep(0.1, -0.35, crest)) * (0.55 + 1.2 * w.r) * (1.0 - 0.85 * smoothstep(0.05, 0.4, w.b)); col += uPulse * uEmit * w.r * 0.03 * (1.0 - wet);
  // a nacred bug's tread: the sand goes dull, and a skin of pearl lies on it
  col = mix(col, col * 0.7, min(0.8, w.b)); float skin = 0.5 + 0.5 * sin(b.r * 22.0 + c.r * 6.0 + dot(v.xz, vec2(3.0, 2.0))); col += mix(uCorrupt, uCorrupt * mix(vec3(1.1, 0.8, 0.95), vec3(0.75, 1.05, 0.95), skin), 0.8) * uBlight * sick * smoothstep(0.45, 0.7, c.g * 0.6 + g.g * 0.4 + 0.15 * skin) * 0.5;
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), mistAt(vAt, 0.3 * smoothstep(0.92, 0.6, n0.y), ground.a));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// (own: what is different about sand that is not the ground itself, and `flow`, what its shader needs besides: coast-slip.js)
export const sandMaterial = (shared, { flow = '', ...own } = {}) => new THREE.ShaderMaterial({ name: 'coast sand', vertexShader: VERTEX, fragmentShader: FRAGMENT.replace('//FLOW', () => flow), uniforms: shared, ...own });
