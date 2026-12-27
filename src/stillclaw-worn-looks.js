// How the jellies the Stillclaw wears look, and all they throw (stillclaw-worn.js decides, this draws). Three draws in all, and no lamps:
//
//   the bells   three dead soldiers, as the player's jelly was once: pale torn bells with salt grown over them, holes where their eyes were, their long arms hanging over the rim of its shell. Slack, they swing
//               behind it (`sway`); lit, there is a point of light far down in each hole, their bells clench with its heart (`heart`), their mouths come open, and their arms reach for the jelly
//               one that was the player's own (`own`: its `skin` and `rim`) keeps its colours in its bell, its hem and its arms; the light in its eyes, all that lights it as it casts and all it throws is its attack's
//   floors      what they leave on the ground: `floor(kind, …)` FLAME, ICE, POISON, SCORCH
//   lines       what goes through the air: `line(kind, …)` BOLT, BEAM, GUST, and CLOUD (a puff standing from a to b)
import * as THREE from 'three';
import { LOOK } from './look.js';
import { jelly } from './underbell-kept.js';

export const FLAME = 0, ICE = 1, POISON = 2, SCORCH = 3, BOLT = 0, BEAM = 1, GUST = 2, CLOUD = 3;
const { max, min } = Math, ARMS = 5, FLOORS = 32, LINES = 48, V = () => new THREE.Vector3(), _m = new THREE.Matrix4(), _s = V();
const OVER = { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
const NOISE = /* glsl */`
float hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float noise3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(hash3(i), hash3(i + e.yxx), f.x), mix(hash3(i + e.xyx), hash3(i + e.yyx), f.x), f.y), mix(mix(hash3(i + e.xxy), hash3(i + e.yxy), f.x), mix(hash3(i + e.xyy), hash3(i + e.yyy), f.x), f.y), f.z); }`;
// broken plates: how far to the nearest one's middle, how much further to the next (0 on the crack between), and its own number
const PLATES = /* glsl */`
vec3 plates(vec2 p) { vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, own = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); float h = hash3(vec3(i + g, 3.0)); float d = length(g + 0.15 + 0.7 * vec2(h, fract(h * 57.3)) - f); if (d < a) { b = a; a = d; own = fract(h * 17.1); } else if (d < b) b = d; }
  return vec3(a, b - a, own); }`;
const END = `#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.a = a; }`;

// the Underbell's Kept's own shape, and ARMS long arms more (part 3: how far along; x: which side of it, y: which of them)
function bells() {
  const g = jelly(), at = [...g.attributes.position.array], nor = [...g.attributes.normal.array], part = [...g.attributes.aPart.array], ix = [...g.index.array];
  for (let k = 0; k < ARMS; k++) for (let i = 0; i <= 14; i++) for (const s of [-1, 1]) { at.push(s, (k + 0.5) / ARMS * 2 - 1, 0); nor.push(0, 1, 0); part.push(3, i / 14); if (i && s > 0) { const o = at.length / 3 - 1; ix.push(o - 3, o - 2, o, o - 3, o, o - 1); } }
  const b = new THREE.BufferGeometry(); g.dispose(); b.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 2)); b.setIndex(ix); return b;
}

export class WornLooks {
  constructor(scene, uJ) {
    this.t = 0; const uT = this.uT = { value: 0 }, each = (g, name, n, w) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    const g = bells(); this.tint = each(g, 'iTint', 3, 3); this.how = each(g, 'iHow', 3, 4); this.more = each(g, 'iMore', 3, 4); this.heart = { value: 0 }; this.end = each(g, 'iEnd', 3, 3); this.skin = each(g, 'iSkin', 3, 4); this.rim = each(g, 'iRim', 3, 3); this.own = LOOK.num('stillclaw-worn-own', 0.8);
    // iHow: shown, lit, straining, struck; iMore: broken, its own number, and how far its arms swing (m: x, z)
    this.bells = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      name: 'the jellies the Stillclaw wears', ...OVER, depthWrite: true, uniforms: { uT, uJ, uHeart: this.heart, uSalt: { value: new THREE.Color(LOOK.color('stillclaw-worn-salt', '#cfd8e2')) }, uPale: { value: new THREE.Color(LOOK.color('stillclaw-worn-pale', '#aebbd0')) }, uGlow: { value: LOOK.num('stillclaw-worn-glow', 1.1) } },
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec2 aPart; attribute vec3 iTint, iEnd, iRim; attribute vec4 iHow, iMore, iSkin; uniform float uT, uHeart; uniform vec3 uJ; varying vec3 vN, vEye, vOwn, vTint, vP; varying vec4 vHow, vSkin; varying vec2 vPart, vRib; varying float vBroken;
        void main() {
          float lit = iHow.y, strain = iHow.z, k = aPart.x, u = aPart.y, gone = iMore.x, own = iMore.y, sag = (1.0 - lit) * (1.0 - 0.6 * strain), clench = lit * uHeart * (0.20 + 0.12 * strain); vec3 p = position, at;
          if (k < 2.5) {
            float round_ = atan(p.z, p.x);
            if (k < 0.5) { p.y -= u * u * u * 0.007 * (sin(round_ * 5.0 + own * 3.0) + sin(round_ * 11.0 + own * 7.0)); p.xz *= 1.0 + 0.16 * sag * u * sin(round_ * 3.0 + own * 2.0); }      // (its edge is ragged; empty, it hangs in folds)
            else if (k > 1.5) { p.x += sign(p.x) * 0.002; p.y = 0.0285 + (p.y - 0.0225) * (1.75 + 0.35 * sin(own * 5.0 + sign(p.x))); p.xz *= 0.0425 * sqrt(max(0.05, 1.0 - pow((p.y - 0.012) / 0.044, 2.0))) / length(p.xz); }      // (the holes are longer than eyes are, and no two alike; laid on the bell)
            else { p.xz *= 1.0 + (0.75 - 0.9 * clench) * sin(u * 2.2); float w = position.z * 90.0 + position.x * 50.0, wild = mix(0.006, 0.013, lit) * u; p.x += wild * sin(uT * mix(1.0, 5.0, lit) + u * 3.5 + w); p.z += wild * cos(uT * mix(0.8, 4.3, lit) + u * 3.0 + w); }
            p.xz *= (1.0 - clench * (k < 0.5 ? u : 0.75)) * (1.0 + 0.10 * sag + 0.16 * gone); p.y *= 1.0 - 0.34 * sag - 0.5 * gone + 0.20 * strain + 0.7 * clench;
            at = (instanceMatrix * vec4(p, 1.0)).xyz; if (k > 0.5 && k < 1.5) at += vec3(iMore.z, 0.0, iMore.w) * u * 0.5; vN = normalize(mat3(instanceMatrix) * normal);
          } else {
            // over the shell, and down from its rim: slack, swinging behind it; lit, up again and out at the jelly, shaking
            vec3 a = (instanceMatrix * vec4(0.0, 0.004, 0.0, 1.0)).xyz, up = normalize(instanceMatrix[1].xyz), to = iEnd - a, across = normalize(cross(vec3(0.0, 1.0, 0.0), to)), out_ = normalize(vec3(to.x, 0.0, to.z)), at_ = normalize(uJ + vec3(0.0, 0.05, 0.0) - iEnd); float v = min(1.0, u / 0.55), hang = max(0.0, u - 0.55) / 0.45, len = 0.7 + 0.6 * fract(p.y * 7.3 + own), reach = lit * (0.30 + 0.70 * strain) * (1.0 - gone);
            vec3 c = a + to * 0.68 + vec3(0.0, 0.62 * -to.y + 0.06, 0.0), down = vec3(0.0, -0.26 * len * hang, 0.0) + out_ * (0.04 * hang) + vec3(iMore.z, 0.0, iMore.w) * hang * (0.7 + 0.5 * hang), grab = at_ * (0.24 + 0.12 * strain) * len * hang + vec3(0.0, 0.10 * sin(hang * 2.6), 0.0); at = mix(mix(a, c, v), mix(c, iEnd, v), v) + mix(down, grab, reach);
            // (it strikes: they let go of the rim, and come up over the crab's head at the jelly)
            vec3 aim = normalize(uJ + vec3(0.0, 0.05, 0.0) - a); at = mix(at, a + aim * (0.62 * (0.75 + 0.25 * len) * u) + vec3(0.0, 0.15 * sin(u * 2.7) + 0.03 * sin(p.y * 9.0) * u, 0.0), smoothstep(0.25, 0.9, strain) * lit * (1.0 - gone));
            at += across * (p.y * (0.016 + 0.11 * v + 0.05 * hang * reach) + (0.012 + 0.022 * reach * hang) * u * sin(uT * mix(0.9, 7.0, reach) + u * 5.0 + p.y * 8.0) * (1.0 - gone)) + vec3(0.0, 0.012 * reach * hang * sin(uT * 17.0 + p.y * 21.0), 0.0);
            at += across * p.x * 0.0095 * (1.0 + 0.9 * strain * lit) * (1.0 - 0.8 * u); vN = normalize(up + across * p.x * 0.7);
          }
          vPart = aPart; vSkin = vec4(mix(iSkin.rgb, iRim, k < 0.5 ? smoothstep(0.6, 0.95, u) : 1.0), iSkin.a); vRib = position.xz; vP = position; vHow = iHow; vTint = iTint; vBroken = gone; vOwn = position * 40.0 + own * 7.0; if (k > 2.5) vOwn = vec3(p.y * 6.0, u * 14.0, own); vEye = cameraPosition - at;
          vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = iHow.x > 0.01 ? projectionMatrix * mvPosition : vec4(2.0, 2.0, 2.0, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\n${NOISE}\nuniform vec3 uSalt, uPale, uJ; uniform float uGlow, uT, uHeart; varying vec3 vN, vEye, vOwn, vTint, vP; varying vec4 vHow, vSkin; varying vec2 vPart, vRib; varying float vBroken;
        void main() {
          #include <logdepthbuf_fragment>
          float its = mix(1.0, 0.25 + 0.75 * vHow.z, vSkin.a); vec3 pale = mix(uPale, vSkin.rgb, vSkin.a), e = normalize(vEye), n = normalize(vN); if (dot(n, e) < 0.0) n = -n; float rim = 1.0 - dot(n, e), lit = vHow.y, day = 0.24 + 0.5 * max(0.0, dot(n, normalize(vec3(-0.5, 0.8, -0.35)))), a; vec3 c;
          float g = noise3(vOwn * 2.3) * 0.6 + noise3(vOwn * 6.1) * 0.4;
          if (vPart.x < 0.5) {      // (rotted through toward its edge; a mouth in it that comes open when it strains, and with every beat)
            if (vPart.y > 0.55 && noise3(vOwn * 1.25 + 5.0) > 0.80 - 0.22 * vPart.y) discard;
            float beats = lit * (0.30 + 1.1 * uHeart), inner = (0.05 + 0.55 * beats + 0.8 * vHow.z) * (1.0 - vBroken), ribs = smoothstep(0.62, 1.0, abs(sin(atan(vRib.y, vRib.x) * 8.0 + 1.5 * (g - 0.5)))) * smoothstep(0.1, 0.6, vPart.y), wide = 0.0022 + (0.0075 * vHow.z + 0.0035 * uHeart) * lit;
            a = 0.42 + 0.25 * day + 0.40 * rim * rim; c = mix(pale, vTint, (0.25 + 0.35 * lit) * (1.0 - vSkin.a)) * day * (0.30 + 0.35 * g) * (1.0 + 0.8 * vSkin.a) + mix(pale, vTint, (0.55 + 0.35 * lit) * its) * inner * (0.18 + 1.1 * rim * rim + 0.9 * ribs + 0.7 * smoothstep(0.86, 1.0, vPart.y) + 1.2 * smoothstep(0.5, 0.0, vPart.y) * g);
            if (vP.z > 0.0) { float m = smoothstep(1.25, 0.85, length(vec2(vP.x + 0.0012 * sin(vP.y * 900.0), vP.y - 0.0125 + 0.4 * wide) / vec2(0.0072 + 0.15 * wide, wide))); c = mix(c, vTint * 0.9 * vHow.z * lit * m * step(m, 0.6), m); a = max(a, m * 0.97); }
          } else if (vPart.x < 1.5 || vPart.x > 2.5) { a = vPart.x > 2.5 ? 0.95 - 0.45 * vPart.y : 0.85 * (1.0 - 0.6 * vPart.y); c = mix(pale, vTint, (0.25 + 0.4 * lit) * (1.0 - vSkin.a)) * day * 0.6 + mix(pale, vTint, (0.6 + 0.3 * lit) * (0.5 + 0.5 * its)) * (0.04 + lit * (0.16 + 0.7 * uHeart + 0.6 * vHow.z)) * (1.0 - vBroken) * (0.55 + 0.45 * sin(vPart.y * 16.0 - uT * 9.0)); }
          else { a = 0.98; float open = smoothstep(0.1, 0.7, lit) * (1.0 - vBroken); c = vec3(0.004, 0.006, 0.010) + (vTint + 0.15) * open * (smoothstep(0.34, 0.08, vPart.y) * (1.6 + 1.2 * uHeart + 1.5 * vHow.z) + 0.10 * smoothstep(1.0, 0.3, vPart.y)); }
          // the salt: a cap of it at the crown, patches down the sides, beads along the arms; most of it flies off as it wakes
          float crown = vPart.x < 0.5 ? smoothstep(0.75, 0.0, vPart.y) * 0.22 : vPart.x > 2.5 ? 0.1 : -0.3, salt = smoothstep(0.60, 0.68, g + crown + 0.10 * (1.0 - lit) + 0.1 * vBroken - 0.09 * vSkin.a) * step(vPart.x, 1.6) + step(2.5, vPart.x) * smoothstep(0.62, 0.7, g + 0.12 * (1.0 - lit)); salt = min(1.0, salt);
          c = mix(c, uSalt * day * 1.7 * (0.75 + 0.5 * noise3(vOwn * 13.0)), salt); a = max(a, salt * 0.97);
          // broken: dark lines right through it
          float crack = smoothstep(0.045, 0.012, abs(noise3(vOwn * 1.7 + 3.0) - 0.5)) * vBroken * step(vPart.x, 0.5); c = mix(c * (1.0 - 0.45 * vBroken), vec3(0.01, 0.015, 0.025), crack); a = max(a, crack);
          c += vec3(1.0) * vHow.w * 0.7; a *= vHow.x;
          { vec3 to = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition; float t = clamp(dot(-vEye, to) / dot(to, to), 0.0, 1.0); ivec2 q = ivec2(gl_FragCoord.xy) & 1; if (0.8 * smoothstep(0.15, 0.07, distance(-vEye, to * t)) * step(t, 0.95) > (float(q.x ^ q.y) * 2.0 + float(q.y) + 0.5) * 0.25) discard; }      // (what stands before the jelly thins out, as the shell does)
          gl_FragColor = vec4(c * uGlow * a, a);
          ${END}` }), 3);
    // on the ground. iAt: x, y, z, yaw; iBig: half as wide, half as long, how far it has run out (0..1), how much of it is left (0..1); iKind: which (ice: 0.4 more as it cools), its own number
    const quad = () => { const q = new THREE.PlaneGeometry(2, 2, 1, 14).rotateX(-Math.PI / 2); return q; }, f = quad(); this.fAt = each(f, 'iAt', FLOORS, 4); this.fBig = each(f, 'iBig', FLOORS, 4); this.fKind = each(f, 'iKind', FLOORS, 2); this.fTint = each(f, 'iTint', FLOORS, 3);
    this.floors = new THREE.InstancedMesh(f, new THREE.ShaderMaterial({
      name: 'what the worn jellies leave on the ground', ...OVER, polygonOffset: true, polygonOffsetFactor: -1, uniforms: { uT, uJ, uIce: { value: new THREE.Color(LOOK.color('stillclaw-worn-ice-white', '#cfe2ea')) }, uHot: { value: new THREE.Color(LOOK.color('hostile-stillclaw', '#ff7a00')) } },
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec4 iAt, iBig; attribute vec2 iKind; attribute vec3 iTint; varying vec2 vQ, vM, vLean; varying vec4 vBig; varying vec3 vTint, vFrom; flat varying vec2 vKind;
        void main() { vQ = position.xz; vM = position.xz * iBig.xy; vBig = iBig; vKind = iKind; vTint = iTint; float c = cos(iAt.w), s = sin(iAt.w); vec4 mvPosition = viewMatrix * vec4(iAt.x + c * vM.x + s * vM.y, iAt.y, iAt.z - s * vM.x + c * vM.y, 1.0); vec3 e = cameraPosition - iAt.xyz - vec3(c * vM.x + s * vM.y, 0.0, c * vM.y - s * vM.x); vLean = vec2(c * e.x - s * e.z, s * e.x + c * e.z) / max(0.05, e.y); vFrom = -e;   // (how slantwise it is seen, across and along: what lies deeper shifts)
          mvPosition.xyz *= 0.997; gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>
          if (iKind.x > 0.5 && iKind.x < 1.5 && iKind.x < 1.4) {      // (ice running out: the blow heaves the pan's plates up over it, stillclaw-dread.js, so it is judged by where a plate would hide it)
            vec4 near_ = projectionMatrix * viewMatrix * vec4(cameraPosition - e * (1.0 - min(0.5, 0.125 * (1.4 - iKind.x) / max(0.05, e.y))), 1.0); gl_Position.z = near_.z / near_.w * gl_Position.w;
            #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
              vFragDepth = 1.0 + near_.w;
            #endif
          }
        }`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\n${NOISE}${PLATES}\nuniform float uT; uniform vec3 uIce, uHot, uJ; varying vec2 vQ, vM, vLean; varying vec4 vBig; varying vec3 vTint, vFrom; flat varying vec2 vKind;
        void main() {
          #include <logdepthbuf_fragment>
          float a = 0.0, r = length(vQ), left = vBig.w, n = noise3(vec3(vM * 34.0, vKind.y * 9.0)), m = noise3(vec3(vM * 90.0, vKind.y * 5.0 + 2.0)); vec3 c = vec3(0.0);
          if (vKind.x < 0.5) {           // embers: a black crust with fire in its cracks, licking inward from the rim
            float rag = r + (n - 0.5) * 0.22, in_ = smoothstep(1.0, 0.86, rag), lick = noise3(vec3(vM * 26.0, uT * 1.7 + vKind.y)), hot = smoothstep(0.38, 0.72, lick) * (0.55 + 0.45 * m) + smoothstep(0.62, 0.95, rag) * 0.7;
            a = in_ * mix(0.0, 0.86, smoothstep(0.0, 0.25, left)); c = mix(vec3(0.03, 0.012, 0.01), mix(vTint, vec3(1.0, 0.82, 0.45), smoothstep(0.6, 1.3, hot)) * 1.5, min(1.0, hot) * smoothstep(0.0, 0.45, left)) * a;
          } else if (vKind.x < 1.5) {    // ice: clear and dark, broken into plates; white where it is cracked and along its broken rim. It cuts only while it runs out, and its rim and cracks burn then; after that it is only cold, and slippery
            float ran = vBig.z, cold = (vKind.x - 1.0) / 0.4, run = vQ.y * 0.5 + 0.5; vec2 at = vM + vKind.y * 3.1; vec3 top = plates(at * 17.0), low = plates((at - vLean * 0.022) * 27.0 + 40.0), chip = plates(at * 52.0 + 9.0);
            float edge = abs(vQ.x) + (top.z - 0.5) * 0.24 + (chip.z - 0.5) * 0.14, in_ = smoothstep(1.0, 0.985, edge) * step(run, ran - 0.04 * top.z * step(ran, 0.999)) * smoothstep(0.0, 0.015, run - 0.02 * chip.z), front = smoothstep(ran - 0.16, ran, run) * step(ran, 0.999);
            float crack = smoothstep(0.075, 0.015, top.y + (n - 0.5) * 0.05), hair = smoothstep(0.045, 0.0, chip.y) * smoothstep(0.55, 0.8, n), deep = smoothstep(0.12, 0.0, low.y), frost = smoothstep(0.60, 0.97, edge) * (0.45 + 0.9 * m), air = smoothstep(0.30, 0.22, chip.x) * step(0.86, chip.z) * step(edge, 0.8);
            vec2 tip = (vec2(top.z, fract(top.z * 7.7)) - 0.5) * 0.55; float shine = pow(max(0.0, 1.0 - length(vLean * 0.8 + vec2(0.25, -0.5) + tip)), 6.0);
            float hot = (1.0 - cold) * (0.55 + 0.45 * front), white = min(1.0, crack * 0.75 + hair * 0.4 + frost * 0.75 + air * 0.35 + front * 0.6);
            a = in_ * max(0.58, white) * smoothstep(0.0, 0.3, left);
            { vec3 to = uJ + vec3(0.0, 0.035, 0.0) - cameraPosition; a *= 1.0 - (1.0 - cold) * smoothstep(0.085, 0.05, distance(vFrom, to * min(1.0, dot(vFrom, to) / dot(to, to)))); }      // (drawn over the plates while it burns, but never over the jelly)
            c = mix(vTint * vec3(0.10, 0.15, 0.19) * (0.6 + 0.8 * top.z) + vec3(0.12, 0.20, 0.25) * deep * 0.7, uIce * (0.50 + 0.35 * m), white) + uIce * shine * 0.9;
            c = (c + uHot * hot * (1.3 * smoothstep(0.80, 0.97, edge) + 1.1 * crack + 0.9 * front * m)) * a;
          } else if (vKind.x < 2.5) {    // poison: a thick skin, bubbles rising and bursting in it
            float rag = r + (noise3(vec3(vQ * 3.0, vKind.y + uT * 0.25)) - 0.5) * 0.26, in_ = smoothstep(1.0, 0.92, rag); vec2 cell = floor(vM * 26.0), f = fract(vM * 26.0) - 0.5; float own = hash3(vec3(cell, vKind.y + 1.0)), life = fract(uT * (0.5 + own) + own * 7.0), b = length(f - (own - 0.5) * 0.4) / (0.10 + 0.32 * life), bub = own > 0.45 ? smoothstep(1.0, 0.85, b) * (0.35 + 0.9 * smoothstep(0.55, 0.95, b)) * (1.0 - smoothstep(0.9, 1.0, life)) : 0.0;
            a = in_ * 0.72 * smoothstep(0.0, 0.2, left); c = (vTint * (0.16 + 0.34 * noise3(vec3(vM * 15.0, uT * 0.5)) + 0.6 * smoothstep(0.80, 0.94, rag)) + (vTint + 0.25) * bub) * a;
          } else {                       // where lightning or the beam ran: glowing, then a thin dark glass line
            float line = abs(vQ.x + (n - 0.5) * 0.7), core = smoothstep(0.32, 0.06, line), wide = smoothstep(1.0, 0.1, line), ends = smoothstep(1.0, 0.97, abs(vQ.y)), hot = smoothstep(0.45, 1.0, left);
            a = ends * max(core * 0.6 * smoothstep(0.0, 0.3, left), wide * hot * 0.5); c = ends * (vTint * (wide * hot * 0.55 + core * hot * 1.6) + vec3(0.02, 0.022, 0.035) * core * 0.5 * smoothstep(0.0, 0.3, left));
          }
          if (a < 0.004) discard; gl_FragColor = vec4(c, a);
          ${END}` }), FLOORS);
    // through the air. iA, iB: from, to; iIs: half as wide, which, how much of it is left (1..0), its own number
    const l = new THREE.PlaneGeometry(2, 1, 1, 18).translate(0, 0.5, 0); this.lA = each(l, 'iA', LINES, 3); this.lB = each(l, 'iB', LINES, 3); this.lIs = each(l, 'iIs', LINES, 4); this.lTint = each(l, 'iTint', LINES, 3);
    this.lines = new THREE.InstancedMesh(l, new THREE.ShaderMaterial({
      name: 'what the worn jellies throw', ...OVER, uniforms: { uT },
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec3 iA, iB, iTint; attribute vec4 iIs; uniform float uT; varying vec2 vQ; varying vec4 vIs; varying vec3 vTint; varying float vLong;
        float h1(float a) { return fract(sin(a * 91.17) * 4375.5) - 0.5; }
        void main() { vec3 d = iB - iA, p = mix(iA, iB, position.y), side = normalize(cross(d, cameraPosition - p) + vec3(1e-6)), up = normalize(cross(side, d)); vLong = length(d);
          if (iIs.y < 0.5) { float j = floor(position.y * 18.0 + 0.5) + floor(uT * 24.0) * 31.0 + iIs.w * 17.0, k = sin(position.y * 3.14159); k = min(1.0, k * 4.0) * min(0.06, vLong * 0.10); p += side * h1(j) * k * 1.6 + up * h1(j + 7.7) * k; }
          else if (iIs.y > 1.5 && iIs.y < 2.5) p.y += 0.02 * sin(position.y * 5.0 + iIs.w * 20.0 + uT * 6.0);
          p += side * position.x * iIs.x; vQ = vec2(position.x, position.y); vIs = iIs; vTint = iTint; vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\n${NOISE}\nuniform float uT; varying vec2 vQ; varying vec4 vIs; varying vec3 vTint; varying float vLong;
        void main() {
          #include <logdepthbuf_fragment>
          float x = abs(vQ.x), left = vIs.z, a, ends = smoothstep(0.0, 0.05, vQ.y) * smoothstep(1.0, 0.95, vQ.y); vec3 c;
          if (vIs.y < 0.5) { float core = smoothstep(0.34, 0.10, x), halo = pow(max(0.0, 1.0 - x), 2.5); c = (vec3(1.0) * core * 1.6 + vTint * halo * 0.9) * left; a = min(1.0, core + halo * 0.35) * left; }
          else if (vIs.y < 1.5) { float core = smoothstep(0.24, 0.08, x), halo = pow(max(0.0, 1.0 - x), 1.2); vec3 split = 0.5 + 0.5 * cos(6.28318 * (vQ.x * 0.5 + vec3(0.0, 0.33, 0.67)) + 0.6); c = (vec3(1.0, 0.97, 1.0) * core * 1.7 + mix(vTint, split, 0.75) * halo * 1.1 * (0.8 + 0.2 * sin(vQ.y * vLong * 60.0 - uT * 40.0))) * left; a = min(1.0, core + halo * 0.3) * left; }
          else if (vIs.y < 2.5) { float s = smoothstep(1.0, 0.0, x) * sin(vQ.y * 3.14159) * left; c = (vTint + 0.25) * s; a = s * 0.45; }
          else { vec2 q = vec2(vQ.x, (vQ.y * 2.0 - 1.0)); float n = noise3(vec3(q * 2.2 + vec2(0.0, -uT * 0.35), uT * 0.4)) * 0.65 + noise3(vec3(q * 5.5 + vec2(0.0, -uT * 0.6), uT * 0.6 + 4.0)) * 0.35, d = length(q) + (n - 0.5) * 0.75, in_ = smoothstep(0.92, 0.45, d); a = in_ * (0.55 + 0.4 * n) * min(1.0, left * 3.0); c = vTint * (0.30 + 0.85 * n * n + 0.45 * smoothstep(0.45, 0.8, d)) * a; }
          if (a < 0.004) discard; gl_FragColor = vec4(c, a);
          ${END}` }), LINES);
    for (const [m, o, n] of [[this.bells, 2, 'the jellies the Stillclaw wears'], [this.floors, 2, 'what the worn jellies leave'], [this.lines, 5, 'what the worn jellies throw']]) { m.name = n; m.renderOrder = o; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; scene.add(m); }
    this.bells.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.floors.count = this.lines.count = 0;
    this.lying = []; this.flying = []; this.spare = { floor: [], line: [] };
  }
  // on the ground at (x, y, z): `wide` and `long` are half its size (m); it lasts `life` s. run: how far out it is (0..1), set by whoever laid it
  floor(kind, x, y, z, yaw, wide, long, life, color) { const o = this.lying.length < FLOORS ? this.spare.floor.pop() || {} : this.lying.shift(); Object.assign(o, { kind, x, y, z, yaw, wide, long, life, color, t: 0, run: 1, cold: 0, was: -1, own: Math.random() * 9 }); this.lying.push(o); return o; }
  line(kind, a, b, wide, life, color) { const o = this.flying.length < LINES ? this.spare.line.pop() || { a: V(), b: V(), v: V() } : this.flying.shift(); o.a.copy(a); o.b.copy(b); o.v.set(0, 0, 0); Object.assign(o, { kind, wide, life, color, t: 0, own: Math.random() * 9 }); this.flying.push(o); return o; }
  bell(i, at, q, size, end, color, own, shown, lit, strain, struck, broken, sx = 0, sz = 0) {
    if (own) { this.skin.setXYZW(i, own.skin.r, own.skin.g, own.skin.b, this.own); own.rim.toArray(this.rim.array, i * 3); }
    _m.compose(at, q, _s.setScalar(size)); this.bells.setMatrixAt(i, _m); color.toArray(this.tint.array, i * 3); end.toArray(this.end.array, i * 3); this.how.setXYZW(i, shown, lit, strain, struck); this.more.setXYZW(i, broken, i, sx, sz);
  }
  update(dt) {
    this.uT.value = this.t += dt; let n = 0; const keep = (l, spare) => { let k = 0; for (const o of l) { o.t += dt; if (o.t < o.life) l[k++] = o; else spare.push(o); } l.length = k; };
    keep(this.lying, this.spare.floor); keep(this.flying, this.spare.line);
    for (const o of this.lying) { this.fAt.setXYZW(n, o.x, o.y, o.z, o.yaw); if (o.kind === ICE) { if (o.run >= 1 || o.run === o.was) o.cold = min(1, o.cold + dt / 0.5); o.was = o.run; } this.fBig.setXYZW(n, o.wide, o.long, o.run, min(1, (o.life - o.t) / (o.kind === SCORCH ? o.life : 0.6))); this.fKind.setXY(n, o.kind + 0.4 * o.cold, o.own); o.color.toArray(this.fTint.array, n++ * 3); } this.floors.count = n; n = 0;
    for (const o of this.flying) { o.a.addScaledVector(o.v, dt); o.b.addScaledVector(o.v, dt); o.a.toArray(this.lA.array, n * 3); o.b.toArray(this.lB.array, n * 3); this.lIs.setXYZW(n, o.wide, o.kind, max(0, 1 - o.t / o.life) ** 0.5, o.own); o.color.toArray(this.lTint.array, n++ * 3); } this.lines.count = n;
    for (const a of [this.tint, this.skin, this.rim, this.how, this.more, this.end, this.bells.instanceMatrix, this.fAt, this.fBig, this.fKind, this.fTint, this.lA, this.lB, this.lIs, this.lTint]) a.needsUpdate = true;
  }
  dispose() { for (const m of [this.bells, this.floors, this.lines]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); m.dispose(); } }
}
