// The Farbell's last shape (farbell.js): what was only its reflection stands up out of the Well. A bell of standing sea, 1.7 m high, on arms of falling water,
// with the drowned lights going round in it and the first soldier, still its own size, for a heart.
//
// It looks like clear water and is not see-through at all: each pixel works out where a look bent by that water would come out, and paints the sky that is there
// (coast-horizon.js has one sum for all of it). So the sky behind it is never drawn twice, and only small things are ever drawn over it: the lights, which are put on
// its near skin where a look at them would come through, and the drops. Where it stands between the camera and the jelly it parts, as water does.
//
//   bell     one skin, both sides: streams run down it, the hem is torn, and rents open in it as it loses (uPose.w)
//   its face  is in that skin: brows, two holes, and in each a whole wet eye (`eyeAt`), one dead and one burning; its head bends about its neck (`uPose`, `placed`), and its mouth opens at the hem
//   limbs    nine arms of falling water, each over a knee (`knees`) to its own foot (`feet`), and the column it climbed out by
//   jaws     the torn arms that hang in its mouth
//   lights   the drowned, up the column, out under the crown and down again; the first of them is the heart
//   drops    what rains off the hem
import * as THREE from 'three';
import { LOOK } from './look.js';
import { rng } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { WELL } from './coast-land.js';
import { hostile } from './vfx.js';

const { sin, cos, abs } = Math, TAU = Math.PI * 2, ARMS = 9, JAWS = 15, LIGHTS = 84, DROPS = 240, RAIN = 130, f = (x) => x.toFixed(4);
const HIGH = 1.55, HEM = 0.62, BROAD = 0.72, NECK = 0.72;      // m: its crown, its hem, half its width, and what its head turns about
const EYE = { round: 0.43, down: 0.5, size: 0.125 };             // where an eye is in its face (rad to each side; crown to hem, 0..1), and how big (m)

const SHAPE = /* glsl */`
uniform vec3 uAt; uniform vec4 uBell, uPose; uniform vec3 uDrop; uniform vec2 uLean, uLag, uEyes; uniform vec3 uHot; uniform float uFace; uniform vec4 uFeet[${ARMS}]; uniform vec3 uKnees[${ARMS}];
// uBell: how far it has stood up (0..1), its beat (-1..1), how much it swells, how far it is torn; uPose: how far its head is bent down to the front (rad), tipped to a side (rad), how wide its mouth is (0..1), its fury (0..1)
// uDrop: how low its hem has come down (0..1), how much wider it is, how low its heart hangs (0..1); uLag: which way the hem trails after the rest (m); uEyes: how the pearl and the burning eye glow; uFeet: where an arm stands, w: how hot it is; uKnees: and where it bends
float tall() { return ${f(HIGH)} * uBell.x; } float hemAt() { return ${f(HEM)} * uBell.x * uBell.x * (1.0 - uDrop.x); } float broad() { return ${f(BROAD)} * (0.45 + 0.55 * uBell.x) * (1.0 + 0.05 * uBell.z + uDrop.y); }
float heartAt() { return mix(hemAt(), tall(), 0.08); }
float fromFace(float a) { float d = a - uFace; return atan(sin(d), cos(d)); }
// its head bends about its neck: a point of it as it would be upright, from uAt, put where it is; a way in it, turned; and both back again (sea.js \`heart\` has the same sum)
vec3 tipped(vec3 d) { vec3 F = vec3(cos(uFace), 0.0, sin(uFace)), S = vec3(-F.z, 0.0, F.x); float g = dot(d, F), u = d.y, s = dot(d, S), cb = cos(uPose.x), sb = sin(uPose.x), cr = cos(uPose.y), sr = sin(uPose.y), s2 = s * cr + u * sr, u2 = u * cr - s * sr; return F * (g * cb + u2 * sb) + S * s2 + vec3(0.0, u2 * cb - g * sb, 0.0); }
vec3 untipped(vec3 d) { vec3 F = vec3(cos(uFace), 0.0, sin(uFace)), S = vec3(-F.z, 0.0, F.x); float g0 = dot(d, F), u0 = d.y, s2 = dot(d, S), cb = cos(uPose.x), sb = sin(uPose.x), cr = cos(uPose.y), sr = sin(uPose.y), g = g0 * cb - u0 * sb, u2 = u0 * cb + g0 * sb; return F * g + S * (s2 * cr - u2 * sr) + vec3(0.0, u2 * cr + s2 * sr, 0.0); }
vec3 neck() { return vec3(0.0, ${f(NECK)} * uBell.x * uBell.x * (1.0 - uDrop.x), 0.0); }
vec3 raised() { return vec3(uLean.x, 0.0, uLean.y) + vec3(0.0, 0.34 * abs(sin(uPose.x)) * uBell.x, 0.0); }      // (it reaches out over you, and lifts so as to look down)
vec3 placed(vec3 p) { return uAt + neck() + tipped(p - neck()) + raised(); }
vec3 unplaced(vec3 w) { return neck() + untipped(w - uAt - neck() - raised()); }
// its face: d, how far round from the middle of it; t, from the crown. How deep the two holes of its eyes go in, and how far its brow stands out over them
float socketAt(float d, float t) { vec2 e = vec2((abs(d) - ${f(EYE.round)}) * 0.66, (t - ${f(EYE.down)}) * 0.95); return smoothstep(0.21, 0.07, length(e * vec2(0.92, 1.0 + 0.25 * step(e.y, 0.0)))); }
float browAt(float d, float t) { float at = ${f(EYE.down)} - 0.105 - 0.17 * (abs(d) - ${f(EYE.round)}); return exp(-pow((t - at) / 0.055, 2.0)) * smoothstep(0.95, 0.55, abs(d)) * smoothstep(0.02, 0.2, abs(d)); }
// the arch of its mouth: how far up from the hem it is open
float mouthAt(float d) { float w = 0.62 + 0.25 * uPose.z; return (0.02 + 0.33 * uPose.z) * sqrt(max(0.0, 1.0 - d * d / (w * w))); }
// its skin, upright: a, round it; t, from the crown (0) to the hem (1)
vec3 hide(float a, float t) {
  vec2 c = vec2(cos(a), sin(a)); float d = fromFace(a), near = 1.0 - min(1.0, uDrop.y), s = sin(min(1.0, t * 1.02) * 1.5708), r = broad() * pow(max(s, 1e-4), 0.74), y = mix(tall(), hemAt(), 1.0 - pow(max(cos(t * 1.5708), 0.0), 0.86));
  float push = uBell.y * (0.25 + t * t), slosh = texture2D(uNoise, c * 0.16 + vec2(uT * 0.013, y * 0.22 - uT * 0.02)).r - 0.5, fine = texture2D(uNoise, c * 0.5 + vec2(y * 0.5 - uT * 0.05, 0.3)).g - 0.5, face = smoothstep(1.15, 0.6, abs(d)) * near;
  r *= 1.0 - 0.07 * push + 0.3 * slosh * (1.0 - 0.8 * face) + 0.07 * fine + (0.045 + 0.05 * (1.0 - face)) * smoothstep(0.45, 1.0, t) * cos(a * 16.0 + 5.0 * slosh);
  r += near * uBell.x * (0.085 * browAt(d, t) - 0.13 * socketAt(d, t) + 0.05 * exp(-d * d * 60.0) * smoothstep(0.35, 0.5, t) * smoothstep(0.72, 0.6, t) - 0.06 * face * smoothstep(0.62, 0.74, t) + 0.07 * face * smoothstep(0.8, 1.0, t));      // (brows, the holes, a ridge between them, its cheeks fallen in, its lip pushed out)
  y += 0.05 * push * uBell.x + 0.12 * slosh * s * (1.0 - face) + smoothstep(0.75, 1.0, t) * (0.05 * sin(a * 8.0 + 1.0 + uT * 0.4) + 0.24 * (texture2D(uNoise, c * 0.42 + uT * 0.01).b - 0.5)) * uBell.x;
  return vec3(c.x * r, y, c.y * r) + vec3(uLag.x, 0.0, uLag.y) * t * t;
}
vec3 skin(float a, float t) { return placed(hide(a, t)); }
`;
const HEAD = `#include <common>\n#include <logdepthbuf_pars_vertex>\n${SHARED}${SHAPE}`, TAIL = '\n#include <logdepthbuf_vertex>\n}';
const PIXEL = `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SHARED}${SKY}${SHAPE}`, OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';

const WATER = /* glsl */`
varying vec3 vW, vN; varying vec2 vAt; varying float vOwn;
uniform vec3 uTintA, uTintB, uFoam, uLoosed;
// what a look comes out at, through the water: the sky, or under that the dark flat with a little sky on it
vec3 beyond(vec3 d) { vec3 up = skyAt(vec3(d.x, abs(d.y), d.z)); return d.y > 0.0 ? up : mix(up, up * 0.22 + uAirHigh * 0.12, smoothstep(0.0, -0.25, d.y)); }
// it parts between the camera and the jelly, and just before the camera
float partedAt(vec3 at) { vec3 j = uJ + vec3(0.0, 0.06, 0.0), e = cameraPosition - j; float l = length(e), k = clamp(dot(at - j, e) / (l * l), 0.0, 1.0); return max(uDrop.x, max(smoothstep(0.16, 0.34, distance(at, j + e * k)), smoothstep(0.12, 0.05, k * l))) * smoothstep(0.12, 0.4, distance(at, cameraPosition)); }
// st: how thick the water is here; foam: how much of it is white
vec3 waterAt(vec3 n, vec3 v, float st, float foam) {
  float nv = abs(dot(n, v)), rim = pow(1.0 - nv, 2.6); vec3 through = beyond(normalize(refract(-v, n, 0.86) + 1e-5));
  vec3 col = through * mix(uTintA, uTintB, st) * (0.75 + 0.9 * st) + uTintA * (uSky * 0.5 + uLoosed * 0.1) * (0.25 + 0.75 * st) + mix(uAirLow * 1.1, uApricot * 0.8 + uRose * 0.3, pow2(towardSun(normalize(-v.xz + 1e-5)))) * rim + uFoam * foam * (uSky * 0.75 + uApricot * 0.3);
  float glint = pow(max(0.0, dot(reflect(-v, n), normalize(vec3(uSunWay.x, 0.16, uSunWay.y)))), 60.0); return col + uApricot * glint * 0.9;
}
`;

// its skin is cut finer in front, where its face is
const BELL_V = /* glsl */`${HEAD}
varying vec3 vW, vN; varying vec2 vAt; varying float vOwn; flat varying vec3 vEyeA, vEyeB, vUp;
void main() {
  float x = position.x - 3.14159, a = uFace + x - 0.6 * sin(x), t = position.y; vW = skin(a, t); vec3 u = skin(a + 0.03, t) - skin(a - 0.03, t), w = skin(a, min(1.0, t + 0.02)) - skin(a, max(0.012, t - 0.02)); vN = normalize(cross(u, w) + vec3(0.0, 1e-5, 0.0)); if (t < 0.02) vN = tipped(vec3(0.0, 1.0, 0.0));
  vUp = tipped(vec3(0.0, 1.0, 0.0)); vec3 inA = tipped(vec3(cos(uFace - ${f(EYE.round)}), 0.0, sin(uFace - ${f(EYE.round)}))), inB = tipped(vec3(cos(uFace + ${f(EYE.round)}), 0.0, sin(uFace + ${f(EYE.round)})));
  vEyeA = skin(uFace - ${f(EYE.round)}, ${f(EYE.down)}) - inA * ${f(EYE.size * 0.42)}; vEyeB = skin(uFace + ${f(EYE.round)}, ${f(EYE.down)}) - inB * ${f(EYE.size * 0.42)};
  vAt = vec2(a, t); vOwn = 0.0; vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const BELL_F = /* glsl */`${PIXEL}${WATER}
flat varying vec3 vEyeA, vEyeB, vUp; uniform vec3 uGaze; uniform vec4 uLids;      // uLids: how open the dead eye and the living one are, how wide its pupil is, how hard it has just been hit
// An eye, whole and round, set back in its hole: where the look meets it, its lids of water over it, and what is in it. a: how much of the look it takes
vec4 eyeAt(vec3 mid, float living, vec3 v, vec3 hide_, vec4 grain) {
  const float R = ${f(EYE.size)}; vec3 o = cameraPosition - mid; float b = dot(o, -v), c = dot(o, o) - R * R, D = b * b - c; if (D < 0.0) return vec4(0.0); vec3 n = (o - v * (-b - sqrt(D))) / R;
  vec3 front = tipped(vec3(cos(uFace), 0.0, sin(uFace))), way = normalize(mix(front, normalize(uGaze - mid), living > 0.5 ? 0.92 : 0.22) + (living > 0.5 ? vec3(0.0) : vec3(0.18 * sin(uT * 0.31), -0.1, 0.18 * cos(uT * 0.23)))), side = normalize(cross(vUp, front));
  vec3 q = n - way * dot(n, way), top = normalize(vUp - way * dot(vUp, way)), across = cross(way, top); vec2 e = vec2(dot(q, across), dot(q, top)); float r = dot(n, way) > 0.0 ? length(e) : 2.0, th = atan(e.y, e.x), nv = max(0.0, dot(n, v));
  vec4 f1 = texture2D(uNoise, vec2(th * 0.95493, r * 0.55 - uT * 0.03 * living)), f2 = texture2D(uNoise, vec2(th * 3.1831, r * 1.4 + 0.3)), sc = texture2D(uNoise, n.xy * 1.7 + n.z);
  vec3 mirror = reflect(-v, n), day = uSky * (0.35 + 0.35 * n.y) + uUnder * 0.2, col; float glow = living > 0.5 ? uEyes.y : uEyes.x;
  if (living > 0.5) {
    // the living one: black round a coal. Its iris is fibres of light that run in to a torn slit, wider the angrier it is
    float vein = smoothstep(0.05, 0.0, abs(sc.r + 0.4 * (f2.g - 0.5) - 0.5)); col = vec3(0.035, 0.010, 0.012) * (0.5 + day * 6.0) + uHot * vein * 0.10 * glow;
    float iris = smoothstep(0.80, 0.72, r), fibre = 0.25 + 1.5 * pow(clamp(f1.r * 0.6 + f2.g * 0.55, 0.0, 1.0), 2.4), open = mix(0.10, 0.34, uLids.z), slit = length(vec2(e.x / (open * (1.0 + 0.35 * (f2.b - 0.5))), e.y / 0.60)), pupil = smoothstep(1.18, 0.9, slit);
    vec3 coal = mix(uHot * vec3(0.55, 0.3, 0.3), uHot * 1.5 + vec3(0.55, 0.26, 0.05), smoothstep(0.75, 0.12, r)) * fibre * (0.35 + 1.15 * glow); coal *= 0.35 + 0.65 * smoothstep(0.8, 0.6, r); coal += (uHot * 1.6 + vec3(0.7, 0.35, 0.1)) * exp(-pow2((slit - 1.12) * 5.0)) * glow * 0.9; col = mix(col, coal * (1.0 - pupil), iris);
  } else {
    // the dead one: gone to pearl, a ghost of an iris under the cloud, and a crack across it
    float cloud = sc.g * 0.6 + f2.r * 0.4, ghost = smoothstep(0.09, 0.0, abs(r - 0.60 - 0.1 * (f1.r - 0.5))) + 0.6 * smoothstep(0.34, 0.16, r), crack = smoothstep(0.022, 0.0, abs(e.x * 0.6 + e.y * 0.8 + 0.25 * (sc.b - 0.5) + 0.06 * (f2.b - 0.5)));
    col = mix(vec3(0.62, 0.60, 0.62), vec3(0.88, 0.80, 0.84), cloud) * (day * 1.0 + 0.10) + mix(uAirLow, uRose, cloud) * (0.05 + 0.22 * glow * cloud); col *= 1.0 - 0.5 * ghost * (0.4 + 0.6 * cloud); col = mix(col, vec3(0.03, 0.015, 0.02), crack * 0.8); col += vec3(0.95, 0.9, 1.0) * glow * 0.10 * smoothstep(0.7, 0.0, r);
  }
  // wet: the sky lies on it, the low sun, and the jelly itself, small
  col *= 0.35 + 0.65 * smoothstep(0.0, 0.55, nv); col += skyAt(normalize(vec3(mirror.x, abs(mirror.y) + 0.02, mirror.z))) * (0.05 + 0.6 * pow(1.0 - nv, 4.0)); vec3 toJ = normalize(uJ + vec3(0.0, 0.05, 0.0) - mid); col += uJellyColor * (pow(max(0.0, dot(mirror, toJ)), 260.0) * 0.8 + pow(max(0.0, dot(n, toJ)), 3.0) * 0.05); col += (uMoon + uApricot) * pow(max(0.0, dot(mirror, normalize(vec3(uMoonDir.x, 0.75, uMoonDir.z)))), 160.0) * 1.6;
  // its lids: heavy, and low toward the middle of its face; the lower one sags off the dead eye. In their shadow it is dark
  float s = dot(n, side) * (living > 0.5 ? -1.0 : 1.0), u = dot(n, vUp), open_ = living > 0.5 ? uLids.y : uLids.x, upper = u - mix(-0.62, 0.70, open_) + 0.42 * s * open_ - 0.10 * (grain.g - 0.5), lower = -u - mix(0.60, 0.74, open_) - (living > 0.5 ? 0.0 : 0.06) + 0.14 * (grain.r - 0.5);
  col *= 1.0 - 0.75 * smoothstep(-0.34, 0.0, upper); float lid = max(smoothstep(-0.012, 0.012, upper), smoothstep(-0.012, 0.012, lower)), wet = smoothstep(0.05, 0.0, abs(upper)) + 0.6 * smoothstep(0.04, 0.0, abs(lower));
  col = mix(col, hide_ * (0.55 + 0.35 * u), lid) + (uFoam * uSky * 0.6 + (living > 0.5 ? uHot * 0.5 * glow : vec3(0.0))) * wet * 0.55; return vec4(col, smoothstep(0.0, 0.05, D / (R * R)));
}
void main() {
  #include <logdepthbuf_fragment>
  float a = vAt.x, t = vAt.y, h = (vW.y - uAt.y), d = fromFace(a), fury = uPose.w; vec2 c = vec2(cos(a), sin(a)); vec3 eye = cameraPosition - vW; float far = length(eye); vec3 v = eye / far;
  // streams run down it: long and thin, and finer ones over them
  vec4 s1 = texture2D(uNoise, vec2(a * 0.6366, t * -0.24 + uT * (0.05 + 0.03 * fury))), s2 = texture2D(uNoise, vec2(a * 1.9099 + s1.g * 0.1, t * -0.5 + uT * (0.12 + 0.1 * fury))); float st = clamp(0.5 + 1.5 * (s1.r - 0.5) + 0.8 * (s2.g - 0.5), 0.0, 1.0);
  // torn: the hem, the mouth, and long rents down it as it loses
  float torn = smoothstep(0.8, 1.0, t + 0.5 * (s2.b - 0.5)), lip = t - 1.0 + mouthAt(d) + 0.055 * (s2.b - 0.5) + 0.03 * (s2.r - 0.5), socket = socketAt(d, t) * step(uDrop.y, 0.5); vec4 tear = texture2D(uNoise, vec2(a * 1.2732 + 0.12 * (s1.b - 0.5), t * 0.42 + 0.013 * uT)); float rent = tear.b * 0.72 + s2.r * 0.28 + 0.36 * fury * smoothstep(0.12, 0.45, t) * (1.0 - 0.85 * max(socket, smoothstep(0.55, 0.2, abs(d)) * smoothstep(0.35, 0.5, t))) - 0.86; if (fury < 0.02) rent = -1.0;
  if (torn + uBell.w * 0.8 > 0.5 + s1.a * 0.8 || lip > 0.0 || rent > 0.0 || partedAt(vW) < 0.25 + 0.6 * s2.r) discard;
  vec3 n = normalize(vN), side = vec3(-c.y, 0.0, c.x); bool outside = dot(n, v) > 0.0; if (!outside) n = -n; n = normalize(n + side * ((s1.g - 0.5) * 1.1 + (s2.r - 0.5) * 0.7) * (1.0 - 0.5 * socket) + vec3(0.0, (s2.a - 0.5) * 0.35, 0.0));
  float k = abs(fract(a * 2.5465) - 0.5) * 2.0, rib = smoothstep(0.75, 0.98, k + 0.12 * (s2.g - 0.5)) * smoothstep(0.06, 0.3, t) * smoothstep(1.0, 0.8, t) * (1.0 - socket), white = smoothstep(0.42, 0.95, s2.b * 0.7 + s1.a * 0.3 + 0.3 * smoothstep(0.72, 1.0, t)) * (0.1 + 0.9 * smoothstep(0.62, 1.0, t));
  vec3 col = waterAt(n, v, st, white * 0.6 + rib * 0.16) * (1.0 - 0.38 * smoothstep(1.1, 0.3, abs(d)) * smoothstep(0.15, 0.4, t) - 0.12 * fury);
  // raw where it is torn, and round its mouth: the light of its heart comes through
  float raw = max(smoothstep(-0.085, 0.0, rent), smoothstep(-0.07, 0.0, lip) * (0.45 + 0.55 * uPose.z)); col = mix(col, uHot * (0.35 + 1.0 * s2.g) + vec3(0.5, 0.2, 0.08) * smoothstep(0.6, 1.0, raw), raw * 0.8 * (1.0 - 0.75 * smoothstep(0.4, 1.8, uDrop.y)) * (0.35 + 0.65 * max(uEyes.y, fury)) * smoothstep(0.6, 0.95, uBell.x));
  if (outside) {
    float ha = length(vec2((d + ${f(EYE.round)}) * 0.66, (t - ${f(EYE.down)}) * 0.95)), hb = length(vec2((d - ${f(EYE.round)}) * 0.66, (t - ${f(EYE.down)}) * 0.95)), near = min(ha, hb), brow = browAt(d, t);
    // the holes are dark, darkest under the brow; what burns in one of them lights the edge of it, and the other weeps
    col *= 1.0 - (0.93 * smoothstep(0.24, 0.13, near) + 0.35 * smoothstep(0.34, 0.2, near)) * step(uDrop.y, 0.5); col *= 1.0 - 0.45 * smoothstep(0.55, 0.2, abs(d)) * smoothstep(0.62, 0.8, t); col += waterAt(n, v, 0.9, 0.3) * 0.22 * brow;
    col += uHot * uEyes.y * step(uDrop.y, 0.5) * (0.30 * exp(-pow2((hb - 0.150) * 26.0)) * smoothstep(0.35, 0.75, s2.g) + 0.10 * exp(-hb * 7.0) * (0.4 + s1.g) + 0.55 * smoothstep(0.02, 0.0, abs(s1.r + 0.35 * (s2.b - 0.5) - 0.5)) * exp(-hb * 5.0) * smoothstep(0.10, 0.2, hb));
    float tears = smoothstep(0.075, 0.0, abs(d + ${f(EYE.round)} + 0.05 * (s2.g - 0.5) + 0.03 * sin(t * 20.0))) * smoothstep(${f(EYE.down + 0.1)}, ${f(EYE.down + 0.17)}, t) * (0.35 + 0.8 * smoothstep(0.4, 0.7, s2.b)); col += (uFoam * uSky * 0.8 + vec3(0.9, 0.86, 0.95) * 0.12) * tears * 0.7;
    if (near < 0.23 && uDrop.y < 0.5) { vec4 e = d < 0.0 ? eyeAt(vEyeA, 0.0, v, col * 0.5 + waterAt(n, v, 0.6, 0.2) * 0.35, s2) : eyeAt(vEyeB, 1.0, v, col * 0.5 + waterAt(n, v, 0.6, 0.2) * 0.35, s2); col = mix(col, e.rgb, e.a * smoothstep(0.225, 0.19, near)); }
  } else {
    // from beneath it is a throat: dark, pleated, red in the folds with every beat of its heart
    float up_ = smoothstep(1.0, 0.3, t), fold = 0.5 + 0.5 * sin(a * 21.0 + 7.0 * s1.r + 3.0 * t), gulp = 0.55 + 0.45 * sin(uT * (2.6 + 3.0 * fury) + t * 9.0); col = mix(col, col * 0.12 + uHot * (0.05 + 0.30 * pow2(1.0 - fold) * gulp) * (0.35 + 0.65 * max(uPose.z, fury)), (0.45 + 0.5 * up_) * step(uDrop.y, 0.6) * (0.4 + 0.6 * uPose.z)); float maw = smoothstep(0.4, 1.8, uDrop.y); col = mix(col, col * 0.22 + uHot * vec3(1.0, 0.5, 0.45) * pow(1.0 - fold, 3.0) * (0.06 + 0.30 * gulp) * smoothstep(0.02, 0.4, t) * smoothstep(1.0, 0.55, t) * (0.5 + s2.g), maw * 0.92);      // (and wide open over the whole flat it is nothing else)
  }
  col = mix(col, vec3(1.5, 1.35, 1.25), uLids.w * 0.5);
  gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(far) * 0.6), 1.0);${OUT}}`;

// an arm: from the hem (0) to its foot (1); own is which (ARMS: the column). Its ring is square to the way it falls
const LIMB_V = /* glsl */`${HEAD}
attribute vec3 aLimb; varying vec3 vW, vN; varying vec2 vAt; varying float vOwn, vRag;
// aLimb: round it (rad), along it (0..1), which
vec3 way(float t, int i) {
  vec3 foot = uAt + uFeet[i].xyz, knee = uAt + uKnees[i]; float a = (float(i) + 0.5) * ${f(TAU / ARMS)}; vec3 mid = placed(vec3(0.0, hemAt(), 0.0)), from = mix(mid, skin(a, 0.7), 0.88);
  // (one bend that goes through its knee half way along)
  vec3 sum = (8.0 * knee - from - foot) / 3.0, part = (from - foot) * 0.18 + vec3(0.0, 0.03, 0.0), p1 = 0.5 * (sum + part), p2 = 0.5 * (sum - part); float q = 1.0 - t; return from * q * q * q + p1 * 3.0 * q * q * t + p2 * 3.0 * q * t * t + foot * t * t * t;
}
void main() {
  float r = aLimb.x, t = aLimb.y; vOwn = aLimb.z; int i = int(aLimb.z + 0.5); vec3 at, along; float thick;
  if (i < ${ARMS}) { at = way(t, i); along = normalize(way(min(1.0, t + 0.04), i) - way(max(0.0, t - 0.04), i)); thick = 0.070 - 0.036 * smoothstep(0.0, 0.32, t) + 0.016 * exp(-pow((t - 0.47) / 0.06, 2.0)) - 0.024 * smoothstep(0.5, 0.92, t) + 0.016 * pow(smoothstep(0.955, 1.0, t), 2.0) * smoothstep(0.12, 0.0, uFeet[i].y); }
  else { float up = hemAt() + 0.42 * uBell.x + raised().y; at = uAt + vec3(uLean.x, 0.0, uLean.y) * t * t + vec3(0.03 * sin(t * 5.0 - uT * 0.9), up * t, 0.03 * cos(t * 4.0 - uT * 0.7)) * smoothstep(0.0, 0.4, t); at.y = uAt.y + up * t; along = vec3(0.0, 1.0, 0.0); thick = mix(${f(WELL * 0.92)}, 0.045, smoothstep(0.0, 0.36, t)) + 0.16 * pow(smoothstep(0.66, 1.0, t), 2.0); }
  vec3 x = normalize(cross(along, vec3(0.31, 0.0, 0.95))), z = cross(along, x), n = x * cos(r) + z * sin(r); if (i < ${ARMS}) thick *= 1.0 - smoothstep(0.25 + 0.5 * t, 0.45 + 0.5 * t, uDrop.x);   // (its hem coming down takes them in again, from the top)
  thick *= smoothstep(0.06, 0.4, uBell.x) * (0.4 + 0.6 * uBell.x) * (1.0 + 0.7 * (texture2D(uNoise, vec2(cos(r), sin(r)) * 0.12 + vec2(vOwn * 0.31, t * 0.4 - uT * 0.09)).r - 0.5));
  // rags of water hang from the upper half of it
  vRag = i < ${ARMS} ? pow(max(0.0, -n.y), 4.0) * smoothstep(0.03, 0.14, t) * smoothstep(0.62, 0.42, t) : 0.0; float rag = i < ${ARMS} ? pow(max(0.0, -n.y), 4.0) * smoothstep(0.03, 0.14, t) * smoothstep(0.62, 0.42, t) * max(0.0, texture2D(uNoise, vec2(t * 1.9 + vOwn * 0.37, uT * 0.03)).g * 0.6 + texture2D(uNoise, vec2(t * 6.0 + vOwn * 0.2, 0.4)).b * 0.5 - 0.40) * uBell.x * step(uDrop.y, 0.4) : 0.0;
  vW = at + n * thick - vec3(0.0, rag * 0.9, 0.0); vN = n; vAt = vec2(r, t); vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const LIMB_F = /* glsl */`${PIXEL}${WATER}
varying float vRag;
void main() {
  #include <logdepthbuf_fragment>
  float r = vAt.x, t = vAt.y, column = step(${f(ARMS - 0.5)}, vOwn), down = mix(1.0, -1.0, column); vec3 eye = cameraPosition - vW; float far = length(eye); vec3 v = eye / far;
  float round_ = r * 0.15915; vec4 s1 = texture2D(uNoise, vec2(round_ * (1.0 + column) + vOwn * 0.37, t * 0.5 - uT * 0.16 * down)), s2 = texture2D(uNoise, vec2(round_ * (2.0 + column * 2.0) + vOwn * 0.21, t * 1.3 - uT * 0.42 * down)); float st = clamp(0.45 + 1.4 * (s1.r - 0.5) + 1.2 * (s2.g - 0.5), 0.0, 1.0), feet = mix(smoothstep(0.78, 1.0, t), smoothstep(0.3, 0.0, t), column);
  if (uBell.w * 0.8 + 0.25 * smoothstep(0.1, 0.0, t) * (1.0 - column) > 0.35 + s1.a * 0.8 || partedAt(vW) < 0.25 + 0.6 * s2.r) discard;
  // (its rags are worn through from below, in threads)
  vec4 lace = texture2D(uNoise, vec2(t * 5.0 + vOwn * 0.37, 0.12 * vRag + 0.3)); if (vRag > 0.10 + 0.75 * lace.g * (0.5 + lace.b)) discard;
  vec3 n = normalize(vN); if (dot(n, v) < 0.0) n = -n; n = normalize(n + normalize(cross(n, vec3(0.0, 1.0, 0.0)) + 1e-4) * (s2.r - 0.5) * 1.3 + vec3(0.0, s2.a - 0.5, 0.0) * 0.4);
  vec3 col = waterAt(n, v, st, smoothstep(0.42, 1.0, s2.b * 0.6 + s1.b * 0.4 + 0.30 * feet) * (0.25 + 0.4 * feet)) * mix(0.42 + 0.4 * pow2(1.0 - abs(dot(n, v))), 0.55, column); int i = int(vOwn + 0.5); float hot = 0.0; for (int q = 0; q < ${ARMS}; q++) if (q == i) hot = uFeet[q].w;
  { float vein = smoothstep(0.055, 0.0, abs(s1.g + 0.5 * (s2.r - 0.5) - 0.5)), run_ = smoothstep(0.5, 0.85, s2.g); hot = min(hot, 1.3) * mix(1.0, 0.4, column); col = col * (1.0 - 0.55 * min(1.0, hot)) + uHot * vec3(1.0, 0.55, 0.45) * hot * (0.03 + 0.16 * run_ + 1.25 * vein * (0.35 + 0.65 * smoothstep(0.1, 0.8, t))) + vec3(0.45, 0.17, 0.04) * hot * vein * run_; }      // (coals in dark water, not paint)
  gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(far) * 0.6), 1.0);${OUT}}`;

// its mouth: torn arms that hang from inside its lip, all round but most in front, and meet over whatever is under it. Shut, they are drawn together; the wider it is, the more they stand out like a trap's teeth
const JAW_V = /* glsl */`${HEAD}
attribute vec3 aLimb; varying vec3 vW, vN; varying vec2 vAt; varying float vOwn;
vec3 hangs(float t, float i, vec3 root, vec3 in_, vec3 side) {
  float own = fract(i * 0.618 + 0.21), wide = uPose.z, fury = uPose.w, L = (0.30 + 0.34 * own) * uBell.x * (1.0 + 0.35 * wide); vec3 down = normalize(tipped(vec3(0.0, -1.0, 0.0)) + vec3(0.0, -0.6, 0.0));
  return root + down * L * (t - 0.22 * wide * t * t) + in_ * broad() * (mix(0.55, -0.16, wide) * t * t + 0.34 * wide * pow(t, 5.0)) + side * (0.07 * t * sin(uT * (1.1 + 1.6 * fury) + i * 2.4 - t * 4.2) + 0.02 * t * wide * sin(uT * 23.0 + i * 5.0) * fury) + in_ * 0.05 * t * sin(uT * (0.9 + fury) + i * 1.7 - t * 3.0);
}
void main() {
  float r = aLimb.x, t = aLimb.y, i = aLimb.z, x = ((i + 0.5) / ${f(JAWS)} * 2.0 - 1.0) * 3.14159, a = uFace + x - 0.62 * sin(x), own = fract(i * 0.618 + 0.21); vec3 out_ = tipped(vec3(cos(a), 0.0, sin(a))), side = tipped(vec3(-sin(a), 0.0, cos(a))), root = placed(hide(a, 0.80 - 0.10 * mouthAt(fromFace(a)) / 0.38) * vec3(0.86, 1.0, 0.86));
  vec3 at = hangs(t, i, root, -out_, side), way = normalize(hangs(min(1.0, t + 0.05), i, root, -out_, side) - hangs(max(0.0, t - 0.05), i, root, -out_, side)), n0 = normalize(cross(way, side)), n = side * cos(r) + n0 * sin(r);
  float thick = (0.030 + 0.022 * own) * pow(1.0 - t, 0.75) * (1.0 + 0.35 * (texture2D(uNoise, vec2(r * 0.16, t * 0.7 + own)).r - 0.5)) * uBell.x * step(uDrop.y, 0.5);
  vW = at + n * thick; vN = n; vAt = vec2(r, t); vOwn = i; vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const JAW_F = /* glsl */`${PIXEL}${WATER}
void main() {
  #include <logdepthbuf_fragment>
  float t = vAt.y, wide = uPose.z; vec3 eye = cameraPosition - vW; float far = length(eye); vec3 v = eye / far; vec4 s1 = texture2D(uNoise, vec2(vAt.x * 0.3183 + vOwn * 0.37, t * 0.8 - uT * 0.2)), s2 = texture2D(uNoise, vec2(vAt.x * 0.6366 + vOwn * 0.21, t * 2.1 - uT * 0.35));
  if (partedAt(vW) < 0.25 + 0.6 * s2.r || uBell.w > 0.4 + 0.5 * s1.a) discard; vec3 n = normalize(vN); if (dot(n, v) < 0.0) n = -n; n = normalize(n + vec3(s1.g - 0.5, s2.a - 0.5, s2.r - 0.5) * 0.6); float rim = pow2(1.0 - max(0.0, dot(n, v)));
  // dark from the root, lit red by what is behind it, its point wet and hot when it means to bite
  vec3 col = waterAt(n, v, 0.35 + 0.5 * s1.r, 0.25 * smoothstep(0.55, 0.8, s2.b)) * mix(0.22, 0.75, smoothstep(0.0, 0.5, t)); col += uHot * (smoothstep(0.55, 0.0, t) * (0.10 + 0.35 * rim) * (0.4 + 0.6 * uEyes.y) + smoothstep(0.55, 1.0, t) * (0.10 + 1.0 * wide) * (0.4 + 0.9 * s2.g) * max(wide, uPose.w * 0.6));
  gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(far) * 0.6), 1.0);${OUT}}`;

// a light: a small bell seen through the water, always turned to the camera. aOwn: its own number, how far out it goes, how big, how fast. The first is the heart
const LIGHT_V = /* glsl */`${HEAD}
attribute vec4 aOwn; varying vec2 vAt; varying float vOwn, vDim; uniform float uHeart, uFree; uniform vec2 uSunWay;
void main() {
  float heart = step(aOwn.x, 0.0), T = fract(uT * aOwn.w + aOwn.x * 7.31), up = smoothstep(0.0, 0.34, T), over = smoothstep(0.3, 1.0, T), a = aOwn.x * 41.0 + uT * (0.1 + 0.12 * aOwn.y) + up * 4.0; vec3 hold = hide(a, 0.18 + 0.7 * over);
  vec3 at = mix(vec3(cos(a) * 0.05, (hemAt() + 0.3 * uBell.x) * up, sin(a) * 0.05), vec3(hold.x * aOwn.y, hold.y - 0.07, hold.z * aOwn.y), smoothstep(0.22, 0.5, T)); at = mix(uAt + at + vec3(uLean.x, 0.0, uLean.y) * pow2(min(1.0, at.y)), placed(at), smoothstep(0.22, 0.5, T)); at = mix(at, mix(placed(vec3(0.0, heartAt() + 0.02 * sin(uT * 0.9), 0.0)), uAt + vec3(uLean.x, 0.0, uLean.y) * 0.4 + vec3(0.0, 0.3, 0.0), uDrop.z), heart);
  float beat = sin(uT * (2.0 + aOwn.y) + aOwn.x * 30.0), size = mix(aOwn.z, uHeart, heart); vAt = position.xy * vec2(2.6, 5.0) - vec2(0.0, 1.35); vOwn = aOwn.x; vDim = mix(smoothstep(0.02, 0.12, T) * smoothstep(1.0, 0.86, T) * (1.0 - 0.85 * smoothstep(1.0, 0.6, abs(fromFace(a))) * smoothstep(0.25, 0.4, T)), 1.0, heart) * smoothstep(0.4, 1.0, uBell.x);
  float least = 0.0; if (uFree > 0.0) {      // let go: one after another they come up out of the Well, hang there a moment, and go out over the sea
    float s = max(0.0, uFree - 5.5 * aOwn.x), o = aOwn.x * 41.0, out_ = 0.05 * s * s + 0.004 * s * s * s; vec2 side = vec2(-uSunWay.y, uSunWay.x); vec2 to = uSunWay * out_ + side * (sin(o) * (0.10 + 0.22 * out_) + 0.05 * sin(s * 0.8 + o)) + vec2(cos(o + s), sin(o + s)) * 0.10 * exp(-s * 0.5);
    at = uAt + vec3(to.x, (0.28 + 0.75 * aOwn.y) * (1.0 - exp(-0.55 * s)) - 0.08 + 0.03 * sin(s * 1.3 + o) + 0.05 * out_, to.y); vDim = (1.0 - heart) * smoothstep(0.0, 0.7, s) * smoothstep(26.0, 12.0, out_); size *= 1.25; least = 0.004;
  }
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); mvPosition.xy += position.xy * max(size, -mvPosition.z * least) * vec2(1.3 * (1.0 + 0.12 * beat), 2.5 * (1.0 - 0.06 * beat));
  // where a look at it comes in through the skin: there it is put, a hair before it (an egg of about the bell's shape)
  vec3 low = vec3(0.0, hemAt(), 0.0), egg = vec3(broad() * 1.2, (tall() - hemAt()) * 1.1, broad() * 1.2), from = unplaced(cameraPosition), to = unplaced(at), e = (from - low) / egg, d = (to - from) / egg; float A = dot(d, d), B = dot(e, d), C = dot(e, e) - 1.0, D = B * B - A * C, in_ = D > 0.0 && C > 0.0 && to.y > hemAt() * 0.92 ? clamp((-B - sqrt(D)) / A, 0.0, 1.0) : 1.0; if (uFree > 0.0) in_ = 1.0;
  gl_Position = projectionMatrix * mvPosition; vec4 nearer = projectionMatrix * vec4(mvPosition.xyz * in_, 1.0);
  #ifdef USE_LOGDEPTHBUF
    vFragDepth = 1.0 + nearer.w; vIsPerspective = 1.0;
  #else
    gl_Position.z = nearer.z / nearer.w * gl_Position.w;
  #endif
}`;
const LIGHT_F = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
varying vec2 vAt; varying float vOwn, vDim; uniform vec3 uLoosed, uHot; uniform float uFree;
void main() {
  #include <logdepthbuf_fragment>
  vec2 e = vAt; float l = length(e), th = atan(e.y, e.x), dome = smoothstep(1.0, 0.82, l + 0.018 * sin(th * 16.0)) * smoothstep(-0.42, -0.3, e.y + 0.05 * sin(e.x * 14.0));
  float body = dome * (0.16 + 0.5 * smoothstep(0.55, 1.0, l) + 0.35 * smoothstep(0.35, 1.0, abs(sin(atan(e.x, e.y + 1.2) * 9.0))) * smoothstep(0.2, 0.7, l)), tail = smoothstep(0.75, 0.0, abs(e.x + 0.14 * sin(e.y * 2.2 + uT * 1.1 + vOwn * 60.0))) * smoothstep(-3.7, -1.0, e.y) * smoothstep(-0.2, -0.6, e.y) * smoothstep(0.2, 1.0, 0.5 + 0.5 * sin(e.x * 15.0 + 1.6 * sin(e.y * 1.4 + uT * 0.8))) * 0.55;
  float k = (body + tail) * vDim; if (k < 0.01) discard; bool heart = vOwn <= 0.0; gl_FragColor = vec4((heart ? uHot * 1.7 + vec3(0.12, 0.05, 0.02) : uLoosed * uEmit * 0.62) * k, 0.0); if (uFree > 0.0) gl_FragColor = vec4((uLoosed * uEmit * 0.6 + vec3(0.30, 0.26, 0.20)) * k * 1.5, k * 0.45);${OUT}}`;

const DROP_V = /* glsl */`${HEAD}
attribute vec4 aOwn; varying vec2 vAt; varying float vDim;
void main() {
  float T = fract(uT * aOwn.w + aOwn.x * 9.7), a = aOwn.x * 53.0 + floor(uT * aOwn.w + aOwn.x * 9.7) * 2.4; vec3 at = skin(a, 1.0); at.xz = uAt.xz + (at.xz - uAt.xz) * aOwn.y; float h = at.y - uAt.y; at.y = uAt.y + h * (1.0 - T * T); vDim = smoothstep(0.0, 0.1, T) * smoothstep(0.5, 1.0, uBell.x) * step(aOwn.x, mix(${f(RAIN / DROPS)}, 1.0, uPose.w));
  vAt = position.xy * 2.0; vec4 mvPosition = viewMatrix * vec4(at, 1.0); mvPosition.xy += position.xy * vec2(max(aOwn.z, -mvPosition.z * 0.002), 0.02 + 0.07 * T); gl_Position = projectionMatrix * mvPosition;${TAIL}`;
const DROP_F = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
varying vec2 vAt; varying float vDim; uniform vec3 uFoam;
void main() {
  #include <logdepthbuf_fragment>
  float k = smoothstep(1.0, 0.2, abs(vAt.x)) * smoothstep(1.0, 0.3, abs(vAt.y)) * vDim * 0.4; if (k < 0.01) discard; gl_FragColor = vec4(uFoam * k, 0.0);${OUT}}`;

// What still water holds of all this, for the floor of the fight (farbell-tide.js): `held(at, d, col)`, where a look comes off that water at `at` along `d` and would else see `col`.
// Worked out, not drawn again: it either meets the egg of the bell, an arm's line or the column, or goes on. Needs SHARED and SKY before it, and standingUniforms
export const LIKENESS = /* glsl */`${SHAPE}
uniform vec3 uTintA, uTintB, uFoam;
// how near the look (from p, along d) passes to the line a-b, as a part of w; and how far along it that is
vec2 passes(vec3 p, vec3 d, vec3 a, vec3 b) { vec3 u = b - a, w = p - a; float B = dot(d, u), C = dot(u, u), D = dot(d, w), E = dot(u, w), q = max(1e-4, C - B * B), t = clamp((E - B * D) / q, 0.0, 1.0); vec3 at = a + u * t; float s = max(0.0, dot(at - p, d)); return vec2(distance(p + d * s, at), t); }
vec3 held(vec3 at, vec3 d, vec3 col) {
  if (uBell.x < 0.01) return col; { vec2 o = at.xz - uAt.xz; float l = max(1e-4, dot(d.xz, d.xz)), k = max(0.0, -dot(o, d.xz) / l); o += d.xz * k; if (dot(o, o) > 4.4 * (1.0 + 2.0 * uDrop.y)) return col; }      // (nowhere near it)
  vec3 low = vec3(0.0, hemAt(), 0.0), from = unplaced(at), way = untipped(d), egg = vec3(broad() * 1.05, tall() - hemAt(), broad() * 1.05), e = (from - low) / egg, q = way / egg; float A = dot(q, q), B = dot(e, q), C = dot(e, e) - 1.0, D = B * B - A * C, s = D > 0.0 ? (-B - sqrt(D)) / A : -1.0, hot = 0.0, near = 0.0;
  vec3 hit = from + way * s, own = (hit - low) / egg; if (s > 0.0 && hit.y < low.y) { s = (-B + sqrt(D)) / A; hit = from + way * s; own = (hit - low) / egg; }
  if (s > 0.0 && hit.y >= low.y) { float facing = abs(dot(normalize(own / egg), way)), a = atan(own.z, own.x), st = texture2D(uNoise, vec2(a * 0.6366, hit.y * 0.23 + uT * 0.05)).r; vec3 bell = skyAt(normalize(vec3(d.x, d.y * 0.4, d.z))) * mix(uTintA, uTintB, st) * (0.25 + 0.4 * st) + (uApricot * 0.22 + uRose * 0.12) * pow(1.0 - facing, 2.2); float turn = fromFace(a); vec2 q0 = vec2(turn + ${f(EYE.round)}, (own.y - 0.66) * 1.1), q1 = vec2(turn - ${f(EYE.round)}, q0.y); float gape = uPose.z * smoothstep(0.75, 0.25, abs(turn)) * smoothstep(0.42, 0.12, own.y);
    { float under = smoothstep(0.0, 0.25, way.y) * smoothstep(0.55, 0.2, own.y) * (1.0 - uDrop.x), fold = 0.5 + 0.5 * sin(a * 14.0 + 5.0 * st), rim = exp(-pow2((own.y - 0.10 - 0.16 * st) * 13.0)); bell = mix(bell, uAirHigh * 0.06 + uHot * 0.10 * pow2(1.0 - fold) * (0.3 + uPose.z), 0.85 * under) + (uFoam * uSky * 0.45 + uHot * 0.22 * uPose.z) * rim * (0.4 + st); }
    bell = mix(bell, uAirHigh * 0.05, 0.92 * max(max(smoothstep(0.30, 0.16, length(q0)), smoothstep(0.30, 0.16, length(q1))), gape)) + vec3(0.9, 0.86, 0.95) * uEyes.x * 0.35 * smoothstep(0.13, 0.05, length(q0)) + uHot * (uEyes.y * (1.4 * smoothstep(0.12, 0.04, length(q1)) + 0.2 * exp(-length(q1) * 9.0)) + 0.35 * gape); col = mix(col, bell, smoothstep(0.06, 0.42, facing + 0.35 * (st - 0.5))); }
  for (int i = 0; i < ${ARMS}; i++) { float a = (float(i) + 0.5) * ${f(TAU / ARMS)}; vec3 foot = uAt + uFeet[i].xyz, knee = uAt + uKnees[i]; vec2 m = passes(at, d, foot, knee), m2 = passes(at, d, knee, placed(vec3(cos(a) * broad() * 0.8, hemAt(), sin(a) * broad() * 0.8))); float k = max(smoothstep(1.0, 0.45, m.x / (0.022 + 0.022 * m.y)), smoothstep(1.0, 0.45, m2.x / 0.05)); near = max(near, k); hot = max(hot, k * uFeet[i].w); }
  vec2 m = passes(at, d, uAt, uAt + vec3(uLean.x * 0.3, hemAt() + 0.3, uLean.y * 0.3)); near = max(near, smoothstep(1.0, 0.5, m.x / mix(${f(WELL)}, 0.08, smoothstep(0.0, 0.42, m.y))));
  float run = texture2D(uNoise, vec2(atan(d.z, d.x) * 2.5, d.y * 0.9 + uT * 0.1)).g; col = mix(col, (skyAt(normalize(vec3(d.x, 0.7, d.z))) * mix(uTintA, uTintB, run) * (0.75 + 0.9 * run) + uTintA * uSky * 0.35 + uFoam * uSky * 0.35 * smoothstep(0.5, 0.75, run)) * 0.9, near * 0.85 * uBell.x) + uHot * hot * 0.14; return col;
}`;

const see = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const sheet = (across, down, at) => { const v = [], ix = []; for (let j = 0; j <= down; j++) for (let i = 0; i <= across; i++) { v.push(...at(i / across, j / down)); if (i && j) { const k = j * (across + 1) + i, o = k - across - 1; ix.push(o - 1, k - 1, o, o, k - 1, k); } } return { v, ix }; };

// its numbers for the shaders: one set for the coast, so that the floor holds what stands on it. uBell.x is 0 while it does not
export function standingUniforms(coast) {
  if (coast.standing) return coast.standing; const random = rng(41), c = (n, d) => ({ value: lit(n, d) }), hot = new THREE.Color(hostile('farbell')).convertSRGBToLinear(), look = LOOK.list('farbell-sea', ['0.34', '0.2']).map(Number);
  const feet = Array.from({ length: ARMS }, (_, i) => { const a = (i + 0.5) / ARMS * TAU + 0.2 * (random() - 0.5), r = BROAD * (1.15 + 0.3 * random()); return new THREE.Vector4(Math.cos(a) * r, 0, Math.sin(a) * r, 0); });
  return coast.standing = { ...coast.uniforms, uAt: { value: new THREE.Vector3(0, coast.land.at(0, 0), 0) }, uBell: { value: new THREE.Vector4(0, 0, 0, 0) }, uDrop: { value: new THREE.Vector3() }, uFree: { value: 0 }, uLean: { value: new THREE.Vector2() }, uLag: { value: new THREE.Vector2() }, uPose: { value: new THREE.Vector4() }, uGaze: { value: new THREE.Vector3() }, uLids: { value: new THREE.Vector4(0.6, 0.6, 0, 0) }, uKnees: { value: feet.map((f) => new THREE.Vector3(f.x * 0.9, 0.6, f.z * 0.9)) }, uEyes: { value: new THREE.Vector2(1, 1) }, uFace: { value: 0 }, uFeet: { value: feet }, uHot: { value: hot }, uHeart: { value: look[1] },
    uTintA: c('farbell-sea-deep', '#4b7a86'), uTintB: c('farbell-sea-light', '#a9d8d6'), uFoam: c('farbell-sea-foam', '#c9d6dc') };
}

export class Standing {
  constructor(coast) {
    const random = rng(42), U = this.uniforms = standingUniforms(coast); this.coast = coast; this.t = 0; this.feet = U.uFeet.value; this.knees = U.uKnees.value; this.steps = this.feet.map((f) => ({ x: f.x, z: f.z }));      // (steps: where its feet belong)
    this.holder = new THREE.Group(); this.holder.name = 'the Farbell, standing'; coast.root.add(this.holder);
    const put = (name, g, vertexShader, fragmentShader, more, order) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: U, vertexShader, fragmentShader, ...more })); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; this.holder.add(m); return m; };
    const geo = ({ v, ix }, name = 'position') => { const g = new THREE.BufferGeometry(); g.setAttribute(name, new THREE.Float32BufferAttribute(v, 3)); if (name !== 'position') g.setAttribute('position', g.getAttribute(name)); g.setIndex(ix); return g; };
    const limbs = { v: [], ix: [] }; const more = (into, across, down, i) => { const s = sheet(across, down, (u, t) => [u * TAU, t, i]), o = into.v.length / 3; into.v.push(...s.v); for (const k of s.ix) into.ix.push(k + o); }, jaws = { v: [], ix: [] }; for (let i = 0; i <= ARMS; i++) more(limbs, i < ARMS ? 7 : 16, i < ARMS ? 18 : 11, i); for (let i = 0; i < JAWS; i++) more(jaws, 5, 9, i);
    const many = (n, own) => { const g = new THREE.InstancedBufferGeometry().copy(new THREE.PlaneGeometry(1, 1)), o = new Float32Array(n * 4); for (let i = 0; i < n; i++) o.set(own(i), i * 4); g.setAttribute('aOwn', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = n; return g; };
    this.meshes = {
      bell: put('the Farbell\'s bell', geo(sheet(84, 30, (u, t) => [u * TAU, t, 0])), BELL_V, BELL_F, { side: THREE.DoubleSide }, 0),
      limbs: put('the Farbell\'s arms', geo(limbs, 'aLimb'), LIMB_V, LIMB_F, { side: THREE.DoubleSide }, 0),
      jaws: put('the Farbell\'s mouth', geo(jaws, 'aLimb'), JAW_V, JAW_F, { side: THREE.DoubleSide }, 0),
      lights: put('the Farbell\'s lights', many(LIGHTS, (i) => [i ? i / LIGHTS : 0, 0.25 + 0.65 * Math.sqrt(random()), 0.02 + 0.024 * random(), 0.022 + 0.016 * random()]), LIGHT_V, LIGHT_F, { ...see }, 2),
      drops: put('the Farbell\'s drops', many(DROPS, (i) => [(i + random()) / DROPS, 0.5 + 0.55 * random(), 0.0025 + 0.002 * random(), 0.9 + 0.7 * random()]), DROP_V, DROP_F, { ...see }, 2),
    };
  }
  update(dt) { this.t += dt; const U = this.uniforms, s = Math.sin(this.t * 1.15); U.uBell.value.y = s * Math.abs(s) ** 0.4; }
  show(on) { this.holder.visible = on; if (!on) this.uniforms.uBell.value.x = 0; if (this.uniforms.uFree.value) this.frees(0); }
  // it is gone, and only the lights it held are left, `s` s after the first of them came up (0: as before)
  frees(s) { this.uniforms.uFree.value = s; if (s) this.holder.visible = true; for (const m of Object.values(this.meshes)) m.visible = !s || m === this.meshes.lights; }
  // a point of its head as it would be upright (x, y, z from where it stands), put where it is: `placed` in the shader
  placed(x, y, z, out) {
    const U = this.uniforms, up = U.uBell.value.x, P = U.uPose.value, L = U.uLean.value, nk = NECK * up * up * (1 - U.uDrop.value.x), fx = cos(U.uFace.value), fz = sin(U.uFace.value), u = y - nk, g = x * fx + z * fz, s = z * fx - x * fz, cb = cos(P.x), sb = sin(P.x), cr = cos(P.y), sr = sin(P.y), s2 = s * cr + u * sr, u2 = u * cr - s * sr, g2 = g * cb + u2 * sb;
    return out.set(fx * g2 - fz * s2 + L.x, nk + u2 * cb - g * sb + 0.34 * abs(sb) * up, fz * g2 + fx * s2 + L.y).add(U.uAt.value);
  }
  // where its heart is: as the shader has it
  heart(out) { const U = this.uniforms, x = U.uBell.value.x, D = U.uDrop.value, L = U.uLean.value, A = U.uAt.value, hem = HEM * x * x * (1 - D.x); this.placed(0, hem + (HIGH * x - hem) * 0.08, 0, out); return out.set(out.x + (A.x + L.x * 0.4 - out.x) * D.z, out.y + (A.y + 0.3 - out.y) * D.z, out.z + (A.z + L.y * 0.4 - out.z) * D.z); }
  // where an arm leaves it
  hip(i, out) { const a = (i + 0.5) / ARMS * TAU, D = this.uniforms.uDrop.value, x = this.uniforms.uBell.value.x, r = BROAD * (0.45 + 0.55 * x) * (1 + D.y) * 0.8, hem = HEM * x * x * (1 - D.x); return this.placed(cos(a) * r, hem + 0.3 * (HIGH * x - hem), sin(a) * r, out); }
  dispose() { this.holder.removeFromParent(); for (const m of Object.values(this.meshes)) { m.geometry.dispose(); m.material.dispose(); } }
}
