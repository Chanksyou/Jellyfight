// The new world's Elites' shadows: each one's real outline, as it stands this frame. Its own body, bent by its own vertex shader, is drawn once more
// in plain ink from the land's light (its moon, or the coast's dawn) into a small picture, and the picture is laid back on the ground along the same light:
// wings, legs and tail and all. The further a part is from the ground it darkens, the softer. One Elite's picture is drawn every second frame, in turn
// (a phone pays for one however many are awake), it moves with the Elite every frame, and only the ground that has ink on it is drawn at all.
import * as THREE from 'three';
import { LOOK } from './look.js';

const PX = 256, ACROSS = 20;   // the picture, and how many pieces of ground across it
// Ink: that light is stopped, and how far along the light (the last part before the ground: MAX). What is under the ground (a buried arm, a ray in the sand) throws nothing
const INK = (z) => /* glsl */`uniform vec3 xEye, xAcross, xUp, xWay; uniform vec2 xFloor, xMap; uniform sampler2D xHills;
void main() {
  float z = ${z}; vec2 q = gl_FragCoord.xy / ${PX.toFixed(1)} * 2.0 - 1.0; vec3 p = xEye + xAcross * q.x + xUp * q.y + xWay * z;
  if (p.y < (xFloor.y > 0.5 ? texture2D(xHills, p.xz * xMap.x + xMap.y).r : xFloor.x) - 0.01) discard;
  gl_FragColor = vec4(1.0, z, 0.0, 1.0);
}`;

const VERT = /* glsl */`
attribute vec2 aCell; uniform sampler2D map; uniform mat4 toLight; uniform vec4 lie; uniform vec3 mid; uniform vec2 size; uniform float onHills;
uniform sampler2D uHills; uniform vec2 uHillsMap; varying vec3 vAt;
#include <common>
#include <fog_pars_vertex>
vec3 ground(vec2 q) { vec2 p = mid.xz + vec2(lie.y, -lie.x) * q.x * size.x + lie.xy * q.y * size.y; return vec3(p.x, onHills > 0.5 ? texture2D(uHills, p * uHillsMap.x + uHillsMap.y).r + 0.002 : mid.y + 0.0015, p.y); }
void main() {
  vec3 c = (toLight * vec4(ground(aCell), 1.0)).xyz, g = ground(position.xz); vAt = (toLight * vec4(g, 1.0)).xyz;
  if (textureLod(map, c.xy, 5.0).r < 0.004) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }   // no ink near this piece of ground
  vec4 mvPosition = viewMatrix * vec4(g, 1.0); mvPosition.xyz *= 0.988; gl_Position = projectionMatrix * mvPosition;   // (nearer the eye than the ground it lies on, whose real bumps are finer than these pieces)
  #include <fog_vertex>
}`;
const FRAG = /* glsl */`
uniform sampler2D map; uniform float dark, soft, sharp; uniform vec3 tint; varying vec3 vAt;
#include <common>
#include <fog_pars_fragment>
void main() {
  vec4 near = textureLod(map, vAt.xy, 3.0); float far = near.r > 0.004 ? max(0.0, vAt.z - near.g / near.r) : 0.5, r = max(sharp, far * soft), lod = log2(max(1.0, r)); vec2 q = vec2(r * 0.5 / ${PX.toFixed(1)}, 0.0);
  float a = (textureLod(map, vAt.xy + q.xy, lod).r + textureLod(map, vAt.xy - q.xy, lod).r + textureLod(map, vAt.xy + q.yx, lod).r + textureLod(map, vAt.xy - q.yx, lod).r) * 0.25 * dark;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  if (a < 0.004) discard;
  gl_FragColor = vec4(tint * (1.0 - 0.8 * a), a);
  #include <colorspace_fragment>
}`;

export class EliteCasts {
  // `cast`: the bugs' (shadow-casts.js): which way shadows fall, and how long. `hills`: the land's height picture (vfx.js). `tint`: a shadow's colour
  constructor(scene, cast, hills, tint, most = 3) {
    const n = (k, v) => LOOK.num('shadow-elite-' + k, v), L = Math.hypot(1, cast.long);
    this.dark = n('dark', 0.88); this.every = Math.max(1, Math.round(n('every', 2))); this.reach = n('reach', 0.62); this.way = new THREE.Vector3(cast.x * cast.long, -1, cast.z * cast.long).divideScalar(L); this.fall = L;   // fall: how far along the light for each metre down
    this.cam = new THREE.OrthographicCamera(-this.reach, this.reach, this.reach, -this.reach, 0, this.reach * 3); this.cam.up.set(0, 1, 0);
    this.room = new THREE.Scene(); this.room.matrixWorldAutoUpdate = false; this.inks = new Map(); this.turn = 0; this.want = []; this.renders = 0;
    this.own = { xEye: { value: this.cam.position }, xAcross: { value: new THREE.Vector3() }, xUp: { value: new THREE.Vector3() }, xWay: { value: this.way.clone().multiplyScalar(this.cam.far) }, xFloor: { value: new THREE.Vector2() }, xMap: { value: new THREE.Vector2(hills.scale, hills.offset) }, xHills: { value: hills.map } };
    const down = Math.ceil(ACROSS * L * 0.8), at = [], cell = [], ix = [];
    for (let j = 0; j < down; j++) for (let i = 0; i < ACROSS; i++) { const k = at.length / 3; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { at.push((i + u) / ACROSS * 2 - 1, 0, (j + v) / down * 2 - 1); cell.push((i + 0.5) / ACROSS * 2 - 1, (j + 0.5) / down * 2 - 1); } ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aCell', new THREE.Float32BufferAttribute(cell, 2)); g.setIndex(ix);
    this.slots = Array.from({ length: most }, () => {
      const rt = new THREE.WebGLRenderTarget(PX, PX, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), map: { value: rt.texture }, toLight: { value: new THREE.Matrix4() }, lie: { value: new THREE.Vector4(cast.x, cast.z, 0, 0) }, mid: { value: new THREE.Vector3() }, size: { value: new THREE.Vector2(this.reach, this.reach * L) }, onHills: { value: 0 }, uHills: { value: hills.map }, uHillsMap: { value: new THREE.Vector2(hills.scale, hills.offset) }, dark: { value: 0 }, soft: { value: n('soft', 55) }, sharp: { value: n('sharp', 1.5) }, tint } }));
      m.frustumCulled = false; m.renderOrder = -1; m.visible = false; m.name = 'elite shadow'; m.userData.noCollide = m.userData.noCameraFade = true; scene.add(m);
      return { rt, m, who: null, seen: false, drawn: false };
    });
  }

  // the parts of `model` that stop light, each in ink: made once, sharing its shape and what its shader is told
  parts(model, renderer) {
    let P = this.inks.get(model); if (P) return P; P = []; const ink = INK(renderer.capabilities.reversedDepthBuffer ? '1.0 - gl_FragCoord.z' : 'gl_FragCoord.z');   // (some graphics chips keep depth the other way round)
    model.holder.traverse((o) => {
      const s = o.material; if (!o.isMesh || !s.isShaderMaterial || s.transparent || !s.depthWrite || o.userData.noShadow) return;
      const m = new THREE.ShaderMaterial({ uniforms: { ...s.uniforms, ...this.own }, defines: s.defines, vertexShader: s.vertexShader, fragmentShader: ink, side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
      const q = o.isInstancedMesh ? new THREE.InstancedMesh(o.geometry, m, 1) : new THREE.Mesh(o.geometry, m); if (o.isInstancedMesh) { q.instanceMatrix = o.instanceMatrix; q.instanceColor = o.instanceColor; }
      q.frustumCulled = false; q.matrixAutoUpdate = q.matrixWorldAutoUpdate = false; P.push({ o, q });
    });
    this.inks.set(model, P); return P;
  }

  begin() { this.want.length = 0; for (const s of this.slots) s.seen = false; }
  // this frame's: an Elite's `model`, its middle at (x, y, z), over the ground at `floor` (open: the hills themselves), `dark`. False: no picture to spare
  add(model, x, y, z, floor, open, dark) {
    const s = this.slots.find((q) => q.who === model) || this.slots.find((q) => !q.who) || this.slots.find((q) => !q.seen); if (!s) return false;
    if (s.who !== model) { s.who = model; s.drawn = false; }
    s.seen = true; const U = s.m.material.uniforms, t = (y - floor); U.mid.value.set(x + this.way.x / -this.way.y * t, floor, z + this.way.z / -this.way.y * t); U.onHills.value = open ? 1 : 0; U.dark.value = dark;
    this.look(x, y, z); const M = U.toLight.value.copy(BIAS).multiply(this.cam.projectionMatrix).multiply(this.cam.matrixWorldInverse), m = M.elements, w = this.way, c = this.cam.position, k = 1 / this.cam.far; m[2] = w.x * k; m[6] = w.y * k; m[10] = w.z * k; m[14] = -(w.x * c.x + w.y * c.y + w.z * c.z) * k;   // (its third row: how far along the light)
    (s.at ||= new THREE.Vector3()).set(x, y, z); this.want.push(s); return true;
  }
  // at load: its ink is built and drawn once, so nothing is when it wakes
  warm(renderer, model) { const s = this.slots[0]; s.who = model; (s.at ||= new THREE.Vector3()).set(0, 0, 0); this.draw(renderer, s, true); s.who = null; s.drawn = false; }
  look(x, y, z) { const c = this.cam, w = this.way, d = this.reach * 1.5; c.position.set(x - w.x * d, y - w.y * d, z - w.z * d); c.lookAt(x, y, z); c.updateMatrixWorld(); }
  end(renderer) {
    for (const s of this.slots) { s.m.visible = s.seen; if (!s.seen) s.who = null; }
    if (!this.want.length || !renderer) return;
    const first = this.want.find((s) => !s.drawn), t = this.turn++; if (first) this.draw(renderer, first); else if (t % this.every === 0) this.draw(renderer, this.want[t / this.every % this.want.length]);
    for (const s of this.want) s.m.visible = s.drawn;
  }
  draw(renderer, s, all = false) {   // all: what is hidden just now too
    const room = this.room, target = renderer.getRenderTarget(), alpha = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.getClearColor(CLEAR);
    for (const { o, q } of this.parts(s.who, renderer)) { let up = o, on = true; while (up && on) { on = up.visible; if (up === s.who.holder) break; up = up.parent; } if (!all && (!on || o.isInstancedMesh && !o.count)) continue; if (o.isInstancedMesh) q.count = o.count || 1; q.matrixWorld.copy(o.matrixWorld); room.children.push(q); }
    this.look(s.at.x, s.at.y, s.at.z); const e = this.cam.matrixWorld.elements, O = this.own, U = s.m.material.uniforms; O.xAcross.value.set(e[0], e[1], e[2]).multiplyScalar(this.reach); O.xUp.value.set(e[4], e[5], e[6]).multiplyScalar(this.reach); O.xFloor.value.set(U.mid.value.y, U.onHills.value);
    try { renderer.setRenderTarget(s.rt); renderer.setClearColor(0, 0); renderer.autoClear = true; renderer.render(room, this.cam); s.drawn = true; this.renders++; }
    finally { room.children.length = 0; renderer.autoClear = auto; renderer.setRenderTarget(target); renderer.setClearColor(CLEAR, alpha); }
  }
}
const CLEAR = new THREE.Color(), BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
