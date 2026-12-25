// What the Stillclaw is drawn with (its body and how it moves: src/stillclaw-model.js): the pieces tools/stillclaw/bake.py sculpted, put together into one mesh, and its skin.
//
// A crab is hard pieces on joints. Each piece lies in the mesh as it was sculpted, its joint at (0, 0, 0) and lying out along z, and a small picture (`uBones`, a row a piece) says where that joint is now and which
// way it lies: so the whole of it is one draw. The same mesh, small, pale and soft, is what climbs out of its shell at the end (`uSoft`).
//
// Its skin is the sleeping hill's (STONE in shore-salts.js): salt laid down in rims, slate-blue shell where it has come off, and the light down in its seams. The shore's mark is shore-mark.js.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { SKY } from './shore-horizon.js';
import { MARK, markUniforms } from './shore-mark.js';

// its pieces, in the order of the rows of `uBones`: [which baked one, 1 for the left's, -1 for one turned over for the right]
const two = (name) => [[name, 1], [name, -1]];
export const PIECES = [['lid', 1], ['under', 1], ...two('door'), ...two('palp'), ...two('horn'), ...two('stalk'), ['eye', 1], ['eye', 1], ['brow', 1], ['brow', 1], ...['big', 'small'].flatMap((n) => [[n + 'Arm', 1], [n + 'Fore', 1], [n, 1], [n + 'Thumb', 1]]), ...[0, 1, 2, 3].flatMap(() => ['legHip', 'legShin', 'legFoot'].map((n) => [n, 1])), ...[0, 1, 2, 3].flatMap(() => ['backHip', 'backShin', 'backFoot'].map((n) => [n, 1])), ...two('horn'), ...two('horn')];      // (the last four: fangs in its mouth, of the same make as its feelers)
export const LID = 0, UNDER = 1, DOOR = 2, PALP = 4, HORN = 6, STALK = 8, EYEBALL = 10, BROW = 12, ARM = 14, LEG = 22, BACK = 34, FANG = 46;

let geometry = null, asked = null;
export function loadStillclaw() { return asked ||= fetchBody().then((g) => (geometry = g)); }
async function fetchBody() {
  const res = await fetch('assets/stillclaw.bin.gz'); if (!res.ok) throw new Error('assets/stillclaw.bin.gz: ' + res.status);
  let bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());   // (a host that didn't unpack it)
  const long = new DataView(bytes.buffer).getUint32(0, true), about = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + long))), kinds = { int16: Int16Array, uint16: Uint16Array, int8: Int8Array, uint8: Uint8Array }, B = {}; let o = 4 + long;
  for (const [name, type, n] of about.parts) { const K = kinds[type]; B[name] = new K(bytes.buffer, o, n); o += Math.ceil(n * K.BYTES_PER_ELEMENT / 4) * 4; }
  let n = 0, m = 0; for (const [name] of PIECES) { n += about.table[name][1]; m += about.table[name][3]; }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), skin = new Uint8Array(n * 4), own = new Uint8Array(n * 4), seam = new Float32Array(n), ix = new Uint16Array(m * 3); let v = 0, f = 0;
  PIECES.forEach(([name, side], row) => {
    const [v0, vn, f0, fn] = about.table[name];
    for (let i = 0; i < vn; i++) { const a = v0 + i, b = v + i; for (let c = 0; c < 3; c++) { const s = c ? 1 : side; pos[b * 3 + c] = B.pos[a * 3 + c] * about.scale * s; nor[b * 4 + c] = B.nor[a * 4 + c] * s; } seam[b] = Math.max(-1, B.nor[a * 4 + 3] / 127); for (let c = 0; c < 4; c++) skin[b * 4 + c] = B.skin[a * 4 + c]; own[b * 4] = row; own[b * 4 + 1] = B.own[a * 2]; own[b * 4 + 2] = B.own[a * 2 + 1]; }
    for (let i = 0; i < fn; i++, f++) { const a = (f0 + i) * 3; ix[f * 3] = v + B.index[a]; ix[f * 3 + 1] = v + B.index[a + (side < 0 ? 2 : 1)]; ix[f * 3 + 2] = v + B.index[a + (side < 0 ? 1 : 2)]; }
    v += vn;
  });
  const g = new THREE.BufferGeometry(), put = (name, a, k, norm) => g.setAttribute(name, new THREE.BufferAttribute(a, k, norm)); put('position', pos, 3); put('normal', nor, 4, true); put('aSkin', skin, 4, true); put('aOwn', own, 4, false); put('aSeam', seam, 1); g.setIndex(new THREE.BufferAttribute(ix, 1)); return g;
}

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aSkin, aOwn;      // how much shell shows, how soft it is (a joint, its mouth), how worn and dark (its tips), how open to the light; which piece it is of, what it is made of, how far along
attribute float aSeam;            // its light: over 0 a seam's, under 0 how deep in a hole it is
uniform highp sampler2D uBones; uniform vec4 uShell; uniform vec3 uShellX, uShellZ; uniform float uSoft;   // uShell: the middle of its shell, how much of a shadow it throws on what is under it; and which way it lies
varying vec3 vAt, vN, vOn; varying vec4 vSkin; varying vec4 vWhat; varying float vSeam;
void main() {
  int row = int(aOwn.x + 0.5); vec4 a = texelFetch(uBones, ivec2(0, row), 0), b = texelFetch(uBones, ivec2(1, row), 0), c = texelFetch(uBones, ivec2(2, row), 0), more = texelFetch(uBones, ivec2(3, row), 0);
  vec4 at = vec4(aOwn.y == 1.0 ? position * (1.0 - uSoft) : position, 1.0); vec3 p = vec3(dot(a, at), dot(b, at), dot(c, at)); vN = normalize(vec3(dot(a.xyz, normal.xyz), dot(b.xyz, normal.xyz), dot(c.xyz, normal.xyz)));
  vOn = aOwn.y > 1.5 ? position : position + vec3(0.37, 0.11, 0.73) * float(row < 2 ? 0 : row); vSkin = aSkin * vec4(1.25, 1.0, 1.0, 1.0); vSeam = aSeam;
  // what lies under its shell, on the side away from the moon, is in its shadow
  float down = uShell.y - 0.05 - p.y; vec2 to = p.xz + uMoonDir.xz / max(0.2, uMoonDir.y) * max(0.0, down) - uShell.xz; float in_ = length(vec2(dot(to, uShellX.xz) / 0.40, dot(to, uShellZ.xz) / 0.27));
  vWhat = vec4(aOwn.y, more.x, 1.0 - uShell.w * smoothstep(0.0, 0.05, down) * smoothstep(1.12, 0.78, in_), aOwn.z / 255.0);
  vAt = p; vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
${SKY}
uniform vec3 uSaltA, uSaltB, uSaltC, uShellA, uShellB, uDeep, uWarm, uMeat, uIris, uHot, uPale, uPaleB; uniform float uFlare, uDim, uCracks, uSplit, uSoft, uSick, uLight, uMaw; uniform vec3 uShellX, uShellZ;
varying vec3 vAt, vN, vOn; varying vec4 vSkin; varying vec4 vWhat; varying float vSeam;
${MARK}
vec4 grain(vec3 p, vec3 w) { return texture2D(uNoise, p.xz) * w.y + texture2D(uNoise, p.xy + 0.37) * w.z + texture2D(uNoise, p.zy + 0.71) * w.x; }
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vAt, v = normalize(eye), n0 = normalize(vN); float far = length(eye);
  // what of it stands between the eye and the jelly thins out, dot by dot (shore-salts.js does so too)
  { vec3 to = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition; float t = clamp(dot(-eye, to) / dot(to, to), 0.0, 1.0), thin = max(smoothstep(0.15, 0.07, distance(-eye, to * t)) * step(t, 0.95), smoothstep(0.34, 0.2, far)); ivec2 c = ivec2(gl_FragCoord.xy) & 1; if (thin * 0.8 > (float(c.x ^ c.y) * 2.0 + float(c.y) + 0.5) * 0.25) discard; }
  float made = floor(vWhat.x + 0.5), hot = vWhat.y, lit_ = vWhat.z, open_ = vSkin.w * mix(0.55, 1.0, lit_), rim = pow(1.0 - max(0.0, dot(n0, v)), 3.0), awake_ = 1.0 - uDim, px = max(length(dFdx(vOn)), length(dFdy(vOn)));
  vec3 j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float dj = dot(j, j), glow = uJellyLight * 1.25 / (dj + uJellySoft.x); vec3 toJ = j / sqrt(dj + 1e-6), n = n0, col, shine = vec3(0.0), own = vec3(0.0);
  if (made == 2.0) {
    // --- an eye: black glass, and across it a slit of amber that opens on something burning a long way in
    vec3 d = normalize(vOn); float r = length(d.xy), ahead = step(0.0, d.z), ray = atan(d.y, d.x), fib = 0.55 + 0.45 * sin(ray * 46.0 + 6.0 * texture2D(uNoise, d.xy * 0.8).g);
    float w = mix(0.40, 0.24, min(1.0, hot)) * sqrt(max(0.0, 1.0 - d.x * d.x / 0.70)), band = smoothstep(w + 0.05, w - 0.05, abs(d.y)) * ahead, pupil = smoothstep(0.11, 0.05, abs(d.x)) * smoothstep(0.8, 0.5, r);      // (hot: how it burns; the angrier, the narrower)
    col = vec3(0.012, 0.016, 0.022); own = uIris * band * (0.35 + 0.65 * fib) * (1.0 - 0.94 * pupil) * smoothstep(0.90, 0.3, r) * (1.1 + 2.1 * hot) * awake_ + mix(uIris, uHot, 0.6) * (0.06 + 0.26 * hot) * exp(-6.0 * max(0.0, abs(d.y) - w)) * ahead * awake_ + vec3(1.0, 0.75, 0.4) * hot * hot * 0.9 * band * smoothstep(0.42, 0.10, r) * (1.0 - pupil); own *= 1.0 - uSoft;
    shine = uSky * 0.6 * smoothstep(0.80, 0.93, dot(n0, normalize(v + vec3(0.0, 0.8, 0.0)))) + uMoon * pow(max(0.0, dot(n0, normalize(v + uMoonDir))), 140.0) * 1.6 + uJellyColor * pow(max(0.0, dot(n0, normalize(v + toJ))), 90.0) * 0.7;
  } else if (made == 1.0) {
    // --- a block of salt grown on it: dark and clear at its foot, clouded at its point
    vec3 c = texture2D(uNoise, vOn.xz * 9.0 + vOn.y * 7.0).rgb; n = normalize(n0 + (c - 0.5) * 0.12);
    col = mix(uSaltA * vec3(0.6, 0.72, 0.9), uSaltB * 1.08, clamp(vWhat.w * 0.8 + 0.5 * (c.g - 0.4), 0.0, 1.0)); shine = hazeOf(reflect(-v, n)) * (0.25 + rim) * 0.8 + uSaltB * uMoon * (0.10 + 0.16 * vWhat.w) + uMoon * lit_ * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 70.0) * 0.6;
  } else {
    vec3 w = pow(abs(n0), vec3(4.0)); w /= w.x + w.y + w.z; float up = n0.y, fine = smoothstep(0.004, 0.0012, px);
    vec4 a = grain(vOn * 1.1, w), b = grain(vOn * 4.0, w), c = grain(vOn * 13.0, w), d = grain(vOn * 34.0, w);
    float y = (vWhat.w + 0.4 * vOn.y) * 60.0 + 3.0 * b.r + 1.5 * a.g, k = fract(y), rims = (0.3 + 0.7 * smoothstep(0.45, 0.65, a.a)) * smoothstep(0.0, 0.25, k) * smoothstep(1.0, 0.55, k) * smoothstep(0.02, 0.005, px);
    float flake = vSkin.x - 0.24 - 0.40 * smoothstep(0.25, 0.95, up) + 1.05 * (b.g - 0.5) + 0.55 * (a.r - 0.5) + 0.35 * (c.g - 0.5), bare = smoothstep(0.42, 0.47 + px * 6.0, flake), lip = bare * smoothstep(0.58, 0.45, flake);
    n.y -= (smoothstep(0.75, 1.0, k) - 0.45 * smoothstep(0.0, 0.5, k)) * 0.35 * rims * (1.0 - 0.9 * bare);
    n = normalize(n + (c.rgb - 0.5) * 0.5 * (1.0 - 0.45 * bare) + (d.gbr - 0.5) * 0.6 * fine * (1.0 - 0.5 * bare));
    col = mix(uSaltA, uSaltB, clamp(0.62 + 0.75 * (b.g - 0.5) + 0.5 * (a.g - 0.5) + 0.3 * (c.b - 0.5) + 0.2 * rims + 0.16 * max(0.0, up), 0.0, 1.0));
    col *= 1.25; col = mix(col, uWarm * (0.65 + 0.7 * c.g), 0.75 * smoothstep(0.50, 0.66, a.b * 0.6 + a.a * 0.4 + 0.25 * (b.b - 0.5)));      // (what the water has left in it: patches of orange)
    vec3 shell = mix(uShellA, uShellB, clamp(0.26 + 1.1 * (b.b - 0.42) + 0.5 * (a.g - 0.5) + 0.10 * rims + 0.18 * up, 0.0, 1.0)) * (1.0 - 0.45 * smoothstep(0.62, 0.72, d.b) * fine);
    col = mix(col, shell, bare); col *= 1.0 - 0.5 * lip * (1.0 - smoothstep(0.0, 0.006, px));
    col = mix(col, uMeat * (0.5 + 0.9 * b.g), smoothstep(0.25, 0.75, vSkin.y + 0.35 * (c.g - 0.5))); col = mix(col, mix(vec3(0.020, 0.019, 0.024), uSaltB * 0.75, smoothstep(0.66, 0.74, c.g + 0.2 * (b.r - 0.5))), 0.9 * smoothstep(0.35, 0.75, vSkin.z + 0.3 * (b.g - 0.5)));
    float wet = max(bare, vSkin.y);
    if (uSoft > 0.0) { vec3 pale = mix(uPale, uPaleB, clamp(0.35 + 0.9 * (b.g - 0.5) + 0.5 * vSkin.y + 0.35 * vSkin.z, 0.0, 1.0)) * (0.9 + 0.25 * (c.g - 0.5)); col = mix(col, pale, uSoft); own += uSoft * pale * (uMoon * pow(max(0.0, dot(-v, uMoonDir)), 2.0) * 0.4 + 0.10 * uSky * rim); wet = mix(wet, 1.0, uSoft); }
    shine += wet * (hazeOf(reflect(-v, n)) * (0.08 + 0.55 * pow(1.0 - max(0.0, dot(n, v)), 4.0)) * open_ + uMoon * lit_ * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 24.0) * 0.16 + uJellyColor * min(glow, 0.8) * pow(max(0.0, dot(n, normalize(v + toJ))), 30.0) * 0.25);
    if (vSeam < -0.3) col *= mix(1.0, 0.5 + 0.6 * b.g, smoothstep(0.55, 0.7, vSkin.y));
    float seam = max(0.0, vSeam) * (1.0 - uSoft); col *= 1.0 + min(0.0, vSeam) * (1.0 - 0.6 * uSoft) - 0.55 * smoothstep(0.35, 0.9, seam);
    own += uDeep * uEmit * seam * seam * (0.35 + 0.25 * sin(uT * 1.7 + vOn.x * 9.0) + 2.2 * uCracks) * awake_;                       // the light down in its seams
    own += uDeep * uEmit * uSplit * smoothstep(-0.30, -0.36, vSeam) * (0.25 + 0.5 * b.r) * smoothstep(0.55, 0.7, vSkin.y) * (1.0 - uSoft);      // and the light inside it, at the end
  }
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * open_ + uMoon * max(0.0, dot(n, uMoonDir)) * lit_ * (0.35 + 0.65 * open_);
  L += uJellyColor * glow * mix(uJellySoft.y, 1.0, max(0.0, dot(toJ, n))) * (0.4 + 0.6 * open_);
  vec4 ground = texture2D(uGlowMap, onMap(vAt.xz)); L += ground.rgb * 2.2 * uEmit * mix(1.0, 0.6, n.y);
  col = col * L * uLight * (1.0 - 0.35 * uDim) + shine;
  float sick = uSick * (1.0 - uSoft);
  if (made < 1.5) { col = shoreMark(col, vOn * 0.9, 2.3, sick * awake_ * (1.0 - 0.5 * vSkin.y) * smoothstep(0.40, 0.62, texture2D(uNoise, vOn.xz * 1.9 + vOn.y * 1.3 + 0.2).a), rim * 0.35); }
  // down its open mouth: rows of black teeth against something that burns a long way down it, and heaves
  if (uMaw > 0.02 && made < 0.5 && abs(vOn.x) < 0.1 && vOn.z > 0.14 && vOn.y < -0.01 && vOn.y > -0.14) {
    vec2 in_ = vec2(dot(v, uShellX), v.y) / max(0.35, dot(v, uShellZ)), rough = texture2D(uNoise, vOn.xy * 4.0).rg - 0.5; float wide = min(1.0, uMaw), sag = 0.5 + 0.5 * sin(uT * 2.6); vec2 at = vOn.xy + vec2(0.0, 0.066) + rough * 0.012, size = vec2(0.010 + 0.056 * wide, 0.030 + 0.022 * wide), q = at / size, q2 = (at - in_ * 0.022) / size, q3 = (at - in_ * 0.07 + vec2(0.0, 0.006 * sag)) / size;
    #define TEETH(p, n, off) (length(p) + 0.42 * pow(1.0 - abs(fract(atan(p.y, p.x) * n / 6.28319 + off) * 2.0 - 1.0), 1.3))
    float gap = smoothstep(1.04, 0.92, length(q)), front = smoothstep(1.02, 0.95, TEETH(q, 11.0, 0.2)), back_ = smoothstep(0.98, 0.88, TEETH(q2, 9.0, 0.6)), d = length(q3);
    vec3 throat = uMeat * uLight * 0.05 + front * vec3(0.20, 0.008, 0.004) * awake_ + front * back_ * (vec3(0.85, 0.045, 0.01) * exp(-2.6 * d * d) + (uHot * 1.5 + vec3(0.5, 0.3, 0.05)) * exp(-15.0 * d * d)) * (0.7 + 0.3 * sag) * awake_; col = mix(col, throat, gap * wide); own *= 1.0 - gap * wide; hot = 0.0;
  }
  // about to strike: it is hot inside. The shell chars, and splits in cracks that go from red to white, the wider the nearer its tip; its worn edges glow
  if (hot > 0.0 && made < 1.5) {
    vec3 w = pow(abs(n0), vec3(4.0)); w /= w.x + w.y + w.z; float tip = smoothstep(0.05, 0.95, max(vSkin.z, vWhat.w * 1.6)), heat = hot * (0.45 + 0.55 * tip); vec4 a = grain(vOn * 0.62 + 0.2, w), b = grain(vOn * 1.7 + 0.4, w), c = grain(vOn * 5.0, w); float line = min(abs(a.g + 0.22 * (b.r - 0.5) + 0.06 * (c.g - 0.5) - 0.5), abs(b.b + 0.10 * (c.r - 0.5) - 0.5) * 0.8 + 0.035 - 0.030 * heat), crack = smoothstep(0.004 + 0.022 * heat, 0.002, line), near_ = exp(-line * (30.0 - 12.0 * heat)), throb = 0.84 + 0.16 * sin(uT * 11.0 + vOn.z * 14.0);
    col *= 1.0 - 0.80 * hot; own += (mix(vec3(0.75, 0.03, 0.0), uHot, smoothstep(0.3, 0.9, heat)) * (0.65 * near_ * near_ + 0.45 * tip * tip * hot + 0.45 * rim) * heat + (uHot * 1.7 + vec3(0.6, 0.42, 0.12) * heat) * crack * heat * 1.6) * throb;
  }
  // hurt, it stays black: what burns in its cracks and its eyes blazes up, and its edge catches the light
  col += own * (1.0 + 0.9 * uFlare); col = mix(col, vec3(1.0, 0.97, 0.9), uFlare * (0.015 + 0.16 * rim));
  col = mix(col, mistLit(ground.rgb * 3.0 * uEmit), 0.7 * mistAt(vAt, max(0.0, vAt.y - 0.09), ground.a));
  gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// one body of it: { mesh, uniforms, bones (a Float32Array, 16 numbers a piece: three rows of a matrix, and how hot it is), moved() }
export function stillclawMesh(world, name) {
  const bones = new Float32Array(PIECES.length * 16), picture = new THREE.DataTexture(bones, 4, PIECES.length, THREE.RGBAFormat, THREE.FloatType); picture.needsUpdate = true;
  const c = (n, d) => ({ value: lit(n, d) }), v = (x) => ({ value: x }), uniforms = { ...world.uniforms, ...markUniforms(world.uniforms), uBones: v(picture), uShell: v(new THREE.Vector4()), uShellX: v(new THREE.Vector3(1, 0, 0)), uShellZ: v(new THREE.Vector3(0, 0, 1)), uFlare: v(0), uDim: v(0), uCracks: v(0), uSplit: v(0), uSoft: v(0), uMaw: v(0), uSick: v(1), uLight: v(LOOK.num('stillclaw-light', 1.4)),
    uSaltA: c('shore-salt-a', '#4a515f'), uSaltB: c('shore-salt-b', '#a2a9b6'), uSaltC: c('shore-salt-dust', '#777273'), uShellA: c('shore-shell-a', '#17283a'), uShellB: c('stillclaw-shell', '#5b8aa6'), uDeep: c('shore-deep-light', '#3f86b8'), uWarm: c('stillclaw-salt-warm', '#c08a62'), uMeat: c('stillclaw-joint', '#7a3f2a'), uIris: c('stillclaw-eye', '#ffb02e'), uHot: c('hostile-stillclaw', '#ffb000'), uPale: c('stillclaw-soft', '#e8c4b8'), uPaleB: c('stillclaw-soft-dark', '#b8776c') };
  const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name: 'the Stillclaw', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms })); mesh.name = name; mesh.frustumCulled = false; mesh.userData.noCollide = mesh.userData.noCameraFade = true;
  return { mesh, uniforms, bones, moved: () => { picture.needsUpdate = true; } };
}

// the dark it stands over, laid on the ground: `spots` round ones, each { x, z, r, dark }, and `bars`, between two points
const SPOTS = 3, BARS = 8;
export class Shade {
  constructor(world, wide) {
    this.spots = Array.from({ length: SPOTS }, () => new THREE.Vector4(0, 0, 1, 0)); this.bars = Array.from({ length: BARS * 2 }, () => new THREE.Vector4());
    const g = new THREE.PlaneGeometry(wide, wide, 24, 24).rotateX(-Math.PI / 2), m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'the Stillclaw\'s shade', transparent: true, depthWrite: false, uniforms: { ...world.uniforms, uSpot: { value: this.spots }, uBar: { value: this.bars }, uX: this.x = { value: new THREE.Vector3(1, 0, 0) }, uDark: { value: LOOK.num('stillclaw-shade', 0.62) } },
      vertexShader: `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform highp sampler2D uLand; varying vec2 vXZ; varying float vHaze;
void main() { vec4 p = modelMatrix * vec4(position, 1.0); p.y = texture2D(uLand, onMap(p.xz)).r + 0.0025; vXZ = p.xz; vec4 mvPosition = viewMatrix * p; vHaze = hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`,
      fragmentShader: `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec4 uSpot[${SPOTS}], uBar[${BARS * 2}]; uniform vec3 uX; uniform float uDark; varying vec2 vXZ; varying float vHaze;      // a spot: x, z, how wide, how dark; a bar's two ends: x, z, how thick, how dark
void main() {
  #include <logdepthbuf_fragment>
  float clear_ = 1.0;
  for (int i = 0; i < ${SPOTS}; i++) { vec2 q = vXZ - uSpot[i].xy; q = vec2(dot(q, uX.xz), dot(q, vec2(-uX.z, uX.x)) * 1.5) / uSpot[i].z; float k = max(0.0, 1.0 - dot(q, q)); clear_ *= 1.0 - uSpot[i].w * k * k * (3.0 - 2.0 * k); }
  for (int i = 0; i < ${BARS}; i++) { vec4 a = uBar[i * 2], b = uBar[i * 2 + 1]; vec2 d = b.xy - a.xy, q = vXZ - a.xy; float t = clamp(dot(q, d) / (dot(d, d) + 1e-6), 0.0, 1.0), l = length(q - d * t) / mix(a.z, b.z, t), k = max(0.0, 1.0 - l * l); clear_ *= 1.0 - mix(a.w, b.w, t) * k * k; }
  gl_FragColor = vec4(vec3(0.004, 0.008, 0.016), (1.0 - clear_) * uDark * (1.0 - vHaze));
}` })); m.name = 'the Stillclaw\'s shade'; m.renderOrder = 1; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true;
  }
}
