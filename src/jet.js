// A stream out of a mouth: the Wickmother's fire. One draw, a strip that turns to face the camera, so it has body from the
// play camera and from the side alike. Its far end lags behind while the mouth swings round (`bend`), it leaves the
// mouth at `back` and gets as far as `front` (0 her mouth .. 1 its end), and tongues of it curl off along the way.
// `shared`: the land's uniforms (jungle-shader.js). Not drawn while `on` is 0; nothing is allocated per frame.
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';

const ROWS = 28, SKINS = 2;                                             // pieces along it; strips one over the other, each with its own tongues
export class Jet {
  constructor(root, shared, { name, deep, hot, tip }) {
    const at = [], ix = [];
    for (let k = 0; k < SKINS; k++) for (let i = 0; i <= ROWS; i++) for (const x of [-1, 1]) { at.push(i / ROWS, x, k); if (i && x > 0) { const q = at.length / 3 - 4; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
    const g = new THREE.BufferGeometry(), v = (n) => ({ value: n }); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix);
    const U = this.uniforms = { ...shared, uFrom: v(new THREE.Vector3()), uTo: v(new THREE.Vector4()), uEnds: v(new THREE.Vector4(0, 0, 0, 0)), uDeep: v(deep), uHot: v(hot), uTip: v(tip) };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending,
      // uTo: which way (rad), how long (m), how far its end lags (rad), how far it falls (m). uEnds: back, front, how wide at its end (m), how bright
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        ${SHARED}
        uniform vec3 uFrom; uniform vec4 uTo, uEnds; varying vec3 vOn; varying float vClear;
        vec3 along(float s) { float a = uTo.x - uTo.z * s * s; return uFrom + vec3(sin(a) * s * uTo.y, -uTo.w * s * s, cos(a) * s * uTo.y); }
        void main() {
          float s = position.x; vec3 at = along(s), way = normalize(along(s + 0.03) - along(s - 0.03)), eye = normalize(cameraPosition - at), side = cross(way, eye); side /= max(0.25, length(side));
          float wide = mix(0.011, uEnds.z, pow(max(s, 0.0), 0.8)); at += side * position.y * wide * 1.5 + eye * 0.012 * position.z;
          vOn = vec3(s, position.y * 1.5, position.z); vec4 mvPosition = viewMatrix * vec4(at, 1.0); vClear = 1.0 - hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        ${SHARED}
        uniform vec4 uTo, uEnds; uniform vec3 uDeep, uHot, uTip; varying vec3 vOn; varying float vClear;
        void main() {
        #include <logdepthbuf_fragment>
          float s = vOn.x, x = vOn.y, k = vOn.z, run = s * uTo.y;
          float a = texture2D(uNoise, vec2(x * 0.10 + k * 0.37, run * 0.9 - uT * 2.3)).g, b = texture2D(uNoise, vec2(x * 0.22 - k * 0.21 + a * 0.12, run * 2.4 - uT * 4.1)).b, curl = (a - 0.5) * 1.5 + (b - 0.5) * 0.7;
          float edge = abs(x + (a - 0.5) * 0.9 * s) - curl * (0.12 + 0.75 * s), body = smoothstep(1.0, 0.25, edge);
          float cut = s + curl * 0.16, there = smoothstep(uEnds.y, uEnds.y - 0.16, cut) * smoothstep(uEnds.x - 0.02, uEnds.x + 0.1, cut) * smoothstep(1.0, 0.72, s + curl * 0.2);
          float heat = body * (0.55 + 0.75 * smoothstep(0.3, 0.7, b)) * (1.15 - 0.55 * s);
          vec3 c = mix(uDeep, uHot, smoothstep(0.1, 0.62, heat)); c = mix(c, uTip, smoothstep(0.75, 1.3, heat)); c = mix(c, vec3(1.0, 0.95, 0.8), smoothstep(0.5, 0.0, abs(x) + s * 2.4) * 0.8);
          gl_FragColor = vec4(c * smoothstep(0.02, 0.45, heat) * there * uEnds.w * vClear * uEmit, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    const m = this.mesh; m.name = name; m.frustumCulled = false; m.renderOrder = 4; m.userData.noCollide = m.userData.noCameraFade = true; m.visible = false; root.add(m);
  }
  // from: its mouth (world). yaw, long, fall: which way, how far (m) and how far down. wide: its half width at its end. back, front: 0..1
  draw(from, { yaw, long, fall, bend = 0, wide, back = 0, front = 1, on = 1 }) {
    const U = this.uniforms; this.mesh.visible = on > 0.01; if (!this.mesh.visible) return;
    U.uFrom.value.copy(from); U.uTo.value.set(yaw, long, bend, fall); U.uEnds.value.set(back, front, wide, on);
  }
  hide() { this.mesh.visible = false; }
}
