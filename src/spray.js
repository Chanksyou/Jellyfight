// What a blow throws up in the bog and on the shore: mud, salt, dust and a wing's scales, each lit by the night it flies through. One draw for all of it, none
// while nothing flies. The card moves it: a piece is written once, where it starts and where it comes down, so it lands exactly where it was sent (never past
// the edge of the hit that threw it) and lies there on the ground till it fades. Hot from the blow (`hot`: its owner's --hostile- colour), it cools in the air.
//
//   CLOD    a wet lump of mud: ragged, and flat where it lands
//   CHIP    a broken piece of salt: straight sides, a face that catches the light
//   PUFF    dust and spray: soft, torn at its edges, spreading and thinning
//   FLAKE   a scale off a wing: it tumbles down, and flashes as it turns
import * as THREE from 'three';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { SHARED, standsOut } from './jungle-shader.js';

export const CLOD = 0, CHIP = 1, PUFF = 2, FLAKE = 3;
export const SPREAD = 1.25;           // how many times its size a PUFF is to the eye at its widest
const MOST = 640, TAU = Math.PI * 2, _c = new THREE.Color(), { random, min, max, sin, cos } = Math;

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec4 aFrom, aTo, aHow; attribute vec4 aTint; attribute vec3 aHot;      // from, and when; to, and how long it flies (s); its size (m), how high it is thrown (m), how long it lasts, its number; its colour and kind; its heat
varying vec2 vQ; varying vec3 vRight, vUp, vFace, vAt, vTint, vHot; varying vec4 vHow; varying float vAir;
void main() {
  float age = uT - aFrom.w, go = aTo.w < 0.01 ? 0.0 : age, life = aHow.z, kind = aTint.w, own = aHow.w, u = clamp(age / aTo.w, 0.0, 1.0);
  if (age < 0.0 || age >= life) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vQ = vec2(0.0); return; }
  bool soft = kind > 1.5 && kind < 2.5, flake = kind > 2.5;
  float way = soft ? 1.0 - (1.0 - u) * (1.0 - u) * (1.0 - u) : u, size = aHow.x, down = soft || flake ? 0.0 : smoothstep(0.94, 1.0, u);
  vec3 at = mix(aFrom.xyz, aTo.xyz, way), eye = cameraPosition - at; at.y += aHow.y * 4.0 * u * (1.0 - u);
  if (flake) at.xz += 0.014 * (1.0 - u) * vec2(sin(go * 5.0 + own * 40.0), cos(go * 4.0 + own * 70.0));
  if (soft) { size *= 0.45 + 0.75 * way + 0.25 * go / life; at.y += 0.03 * go; }
  else size *= 1.0 - 0.6 * smoothstep(0.75, 1.0, age / life);
  // it faces you in the air, turning; down, it lies on the ground, wider than it was
  vec3 e = normalize(eye), side = normalize(cross(vec3(0.0, 1.0, 0.0), e)), up = cross(e, side); float spin = own * 6.283 + (soft ? 0.3 : 9.0 * (own - 0.5)) * min(age, aTo.w), s = sin(spin), c = cos(spin);
  vec3 r = side * c + up * s, t = up * c - side * s; r = normalize(mix(r, vec3(c, 0.0, s), down)); t = normalize(mix(t, vec3(-s, 0.0, c), down));
  float turn = flake ? cos(go * (7.0 + 6.0 * own) + own * 50.0) : 1.0;
  vec3 p = at + (r * position.x * (flake ? 0.55 : 1.0) + t * position.y * (flake ? 0.2 + 0.8 * abs(turn) : 1.0)) * size * (1.0 + 0.35 * down);
  vQ = position.xy; vRight = r; vUp = t; vFace = normalize(cross(r, t)); if (dot(vFace, e) < 0.0) vFace = -vFace; vAt = p; vTint = aTint.rgb;
  vHow = vec4(kind, own, age / life, flake ? turn : down); vHot = aHot * exp(-age * 9.0);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); vAir = hazeAt(-mvPosition.z); mvPosition.xyz *= 1.0 - (soft ? 0.03 : 0.004) / max(0.2, -mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying vec3 vRight, vUp, vFace, vAt, vTint, vHot; varying vec4 vHow; varying float vAir;
uniform float uPuff;
${SHARED}
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vQ), own = vHow.y, a, wet = 0.0, glint = 0.0; vec2 q = vQ;
  vec4 n = texture2D(uNoise, vQ * 0.16 + own * vec2(7.3, 3.1)); vec3 face = vFace; vec3 tint = vTint;
  if (vHow.x < 0.5) {              // mud
    float e = r + (n.r - 0.5) * 0.9 + (n.b - 0.5) * 0.35; a = smoothstep(0.86, 0.74, e); q += (n.ga - 0.5) * 0.9; tint *= 0.9 + 1.1 * n.b; wet = 0.07;
  } else if (vHow.x < 1.5) {       // salt: six straight cuts, and the face each leaves
    float far = 0.0; vec2 by = vec2(0.0);
    for (int i = 0; i < 6; i++) { float w = (float(i) + 0.7 * fract(own * (7.0 + float(i) * 3.7))) * 1.0472; vec2 d = vec2(cos(w), sin(w)); float k = dot(vQ, d) / (0.45 + 0.4 * fract(own * (13.0 + float(i) * 5.3))); if (k > far) { far = k; by = d; } }
    a = smoothstep(1.0, 0.9, far); q = by * step(0.45, far) * 0.75; tint *= 0.75 + 0.5 * n.b; wet = 0.7;
  } else if (vHow.x < 2.5) {       // dust
    float thin = vHow.z, d = 1.0 - r * r; vec4 m = texture2D(uNoise, vQ * 0.21 + own * 5.0 + vec2(0.0, -0.04) * thin), o = texture2D(uNoise, vQ * 0.47 + own * 3.0); float soot = 0.5 + (m.r - 0.5) * 1.5 + (o.g - 0.5) * 1.1; a = smoothstep(0.25 + 0.35 * thin, 0.95 + 0.25 * thin, soot * 0.75 + d * 0.55) * smoothstep(0.0, 0.55, d) * uPuff * smoothstep(0.0, 0.05, thin); tint *= 0.65 + 0.7 * soot; q = q * 0.5 + (m.ga - 0.5) * 2.0;
    vec3 j = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, v = vAt - cameraPosition; a *= 1.0 - 0.7 * smoothstep(0.13, 0.05, distance(v, j * min(1.0, dot(v, j) / dot(j, j))));      // (never so thick before the jelly that you lose it)
  } else { a = smoothstep(1.0, 0.7, r + 0.25 * vQ.y * vQ.x); glint = pow(abs(vHow.w), 14.0); tint *= 1.2 + 0.8 * abs(vHow.w); }
  a *= smoothstep(1.0, vHow.x < 1.5 ? 0.8 : 0.45, vHow.z) * (1.0 - vAir); if (a < 0.01) discard;
  float z = sqrt(max(0.05, 1.0 - min(1.0, dot(q, q)))); vec3 N = normalize(vRight * q.x + vUp * q.y + vFace * z), eye = normalize(cameraPosition - vAt), to = uJ + vec3(0.0, 0.06, 0.0) - vAt; float d2 = dot(to, to);
  vec3 near = uJellyColor * uJellyLight / (d2 + 0.02), moon = uMoon * canopy(vAt.xz);
  vec3 c = tint * (uSky * (0.4 + 0.3 * N.y) + moon * max(0.0, 0.3 + 0.7 * dot(N, uMoonDir)) + near * max(0.0, 0.4 + 0.6 * dot(N, normalize(to))));
  if (vHow.x > 1.5 && vHow.x < 2.5) c = c * 1.3 + tint * (0.35 * uSky + 0.5 * uMoon);      // (light goes all through a cloud)
  c += (uMoon * smoothstep(0.86, 0.97, dot(N, normalize(eye + uMoonDir))) * 0.9 + near * smoothstep(0.9, 0.98, dot(N, normalize(eye + normalize(to))))) * wet + (vTint + vHot) * glint * uEmit * 0.8;
  c += vHot * uEmit * (vHow.x < 0.5 ? 0.05 + 0.3 * r * r : vHow.x < 1.5 ? 0.2 + 0.8 * r * r : vHow.x < 2.5 ? 0.12 : 0.55);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor *= a;
}`;

export class Spray {
  constructor(root, uniforms) {
    this.uT = uniforms.uT; this.at = 0; this.until = -1; this.thrown = 0;
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.instanceCount = MOST;
    const each = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MOST * size), size).setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.data = [this.from, this.to, this.how, this.tint, this.hot] = [each('aFrom', 4), each('aTo', 4), each('aHow', 4), each('aTint', 4), each('aHot', 3)]; this.from.array.fill(-1e6);
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'spray', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      uniforms: { ...uniforms, ...standsOut(), uPuff: { value: LOOK.num('spray-puff', 0.6) } }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    m.name = 'spray'; m.frustumCulled = false; m.renderOrder = 2; m.visible = false; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
    m.onBeforeRender = () => { if (this.uT.value > this.until) m.visible = false; };
  }
  // one piece from (x, y, z), down at (X, Y, Z) `secs` later, thrown `high` m over the line between; `size` m, gone after `life` s. color: a look.css colour; hot: a THREE.Color, or none
  throw(kind, x, y, z, X, Y, Z, secs, high, size, life, color, hot) {
    const t = this.uT.value, i = this.at;
    this.at = (i + 1) % MOST; this.thrown++; this.until = this.until < t || this.until > t + 60 ? t + life : max(this.until, t + life); this.mesh.visible = true;
    if (juice.calm) { secs = 1e-3; high = 0; x = X; y = Y; z = Z; }           // (Reduce effects: it is simply there, and fades. Under 0.01 s the shader holds it still)
    this.from.setXYZW(i, x, y, z, t); this.to.setXYZW(i, X, Y, Z, secs); this.how.setXYZW(i, size, high, life, random());
    _c.set(color).convertSRGBToLinear(); this.tint.setXYZW(i, _c.r, _c.g, _c.b, kind); if (hot) _c.copy(hot).convertSRGBToLinear(); else _c.setRGB(0, 0, 0); this.hot.setXYZ(i, _c.r, _c.g, _c.b);
    for (const a of this.data) { const n = a.itemSize, r = a.updateRanges[a.updateRanges.length - 1]; if (r && r.start + r.count === i * n) r.count += n; else a.addUpdateRange(i * n, n); a.needsUpdate = true; }
  }
  // n pieces out of a blow at (x, z), all round it: up from `from` m of its middle, and down on the ground between `near` and `far` m of it, never past `far` (a PUFF with all its spread)
  burst(kind, land, x, z, n, from, near, far, { secs = 0.35, high = 0.08, size = 0.008, life = 1.2, colors, hot }) {
    const a0 = random() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i + 0.7 * random()) / n * TAU * 5, k = random(), s = size * (0.45 + 1.1 * random() ** 2), r = min(near + (far - near) * k ** 0.6, kind === PUFF ? max(0, far - s * SPREAD) : far), X = x + sin(a) * r, Z = z + cos(a) * r, f = min(from, r) * (0.6 + 0.4 * random()), X0 = x + sin(a) * f, Z0 = z + cos(a) * f, lift = kind === PUFF ? s * 0.45 : 0.002;
      this.throw(kind, X0, land.at(X0, Z0) + lift, Z0, X, land.at(X, Z) + lift, Z, secs * (0.6 + 0.4 * k + 0.2 * random()), high * (0.35 + 0.9 * random()), s, life * (0.75 + 0.5 * random()), colors[i % colors.length], hot);
    }
  }
}
