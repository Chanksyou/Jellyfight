// How the corruption takes a Treasure (blights.js): its light has come to rest in the ground, gold and beating; dark strands creep in along the ground from all
// round, feeling their way, and where they meet they close over it. The Blight grows out of that (`over`: 0 to 1 while they creep), and they stay at its foot,
// sunk to roots, till it goes. Far from the jelly, two slow beats of dim red light come through the ground from there as it closes: it is over that way.
// (Not up in the sky: the view looks down, and the place itself is past the top of a phone's screen.)
//
// One draw: the strands, laid over the ground once, as it begins. The light is a glow. `--blight-creep-*` in content/look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';

const STRANDS = 11, LONG = 22, TAU = Math.PI * 2, { sin, cos, max, min, hypot, random } = Math, BEAT = 1.3, _p = new THREE.Vector3(), smooth = (a, b, x) => { const k = max(0, min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const hue = (name, or) => ({ value: new THREE.Color(LOOK.color(name, or)).convertSRGBToLinear() });

export class Creep {
  // ground(x, z): how high the land is there, if it isn't flat
  constructor(scene, ground) {
    this.ground = ground; [this.rests, this.secs] = LOOK.nums('blight-creep-secs', [0.35, 1.9]); this.reach = LOOK.num('blight-creep-reach', 0.5); this.far = LOOK.num('blight-creep-far', 1.5);
    this.u = { uRun: { value: 0 }, uSunk: { value: 0 }, uT: { value: 0 }, uDark: hue('blight-creep', '#1a1012'), uVein: hue('blight-creep-vein', '#ff2a12') };
    this.red = new THREE.Color(LOOK.color('jungle-corrupt', '#ff1a0c'));
    const n = STRANDS * LONG * 3, g = this.geo = new THREE.BufferGeometry(), ix = [], way = [];
    for (let r = 0; r < STRANDS; r++) for (let i = 0; i < LONG; i++) for (let j = 0; j < 3; j++) { const k = (r * LONG + i) * 3 + j; way.push(i / (LONG - 1), j - 1, r * 0.618 % 1); if (i && j) ix.push(k, k - 1, k - 3, k - 1, k - 4, k - 3); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aWay', new THREE.Float32BufferAttribute(way, 3)); g.setIndex(ix);
    const put = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); Object.assign(m, { name, visible: false, frustumCulled: false }); Object.assign(m.userData, { noCollide: true, noCameraFade: true }); scene.add(m); return m; };
    this.mesh = put(g, new THREE.ShaderMaterial({ name: 'blight creep', uniforms: this.u, side: THREE.DoubleSide, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        attribute vec3 aWay; varying vec3 vWay; uniform float uSunk;
        void main() { vWay = aWay; vec4 mv = viewMatrix * vec4(position - vec3(0.0, 0.012 * uSunk, 0.0), 1.0); mv.xyz *= 1.0 - 0.006 / length(mv.xyz); gl_Position = projectionMatrix * mv;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        varying vec3 vWay; uniform float uRun, uSunk, uT; uniform vec3 uDark, uVein;
        void main() {
        #include <logdepthbuf_fragment>
        float head = uRun * (1.25 + 0.2 * vWay.z) - 0.25 * vWay.z, s = vWay.x, e = abs(vWay.y), behind = head - s, rag = 0.16 * sin(s * 61.0 + vWay.z * 40.0) + 0.1 * sin(s * 137.0 + vWay.z * 9.0);
        float solid = smoothstep(0.0, 0.05, behind) * smoothstep(1.0, 0.72, e + rag * 0.6 + 0.5 * smoothstep(0.12, 0.0, behind)) * smoothstep(0.0, 0.16, s) * (1.0 - uSunk);
        if (solid < 0.02) discard;
        float vein = smoothstep(0.34, 0.05, abs(vWay.y + 0.35 * sin(s * 17.0 + vWay.z * 20.0))) * (0.35 + 0.65 * sin(s * 9.0 - uT * 5.0 + vWay.z * 6.0) * 0.5 + 0.3), tip = smoothstep(0.16, 0.0, behind);
        gl_FragColor = vec4(uDark * (0.6 + 0.9 * (1.0 - e)) + uVein * (0.16 * vein + 0.55 * tip * (1.0 - e)), solid * 0.94);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` }), 'blight creep');
  }
  get time() { return this.rests + this.secs; }
  start(at) {
    this.t = 0; this.on = true; const p = this.geo.attributes.position, turn = random() * TAU;
    for (let r = 0; r < STRANDS; r++) {
      const a = turn + (r + 0.6 * (random() - 0.5)) / STRANDS * TAU, from = this.reach * (0.65 + 0.5 * random()), bow = (random() - 0.5) * 1.5, kink = random() * 9, wide = 0.011 + 0.011 * random();
      for (let i = 0; i < LONG; i++) {
        const s = i / (LONG - 1), d = from * (1 - s) + 0.012, w = a + bow * (1 - s) * s * 2 + 0.14 * sin(s * 13 + kink) * (1 - s), x = at.x + sin(w) * d, z = at.z + cos(w) * d, half = wide * (0.3 + 1.1 * s) * (0.8 + 0.3 * sin(s * 31 + kink));
        for (let j = -1; j <= 1; j++) { const u = x + cos(w) * half * j, v = z - sin(w) * half * j; p.setXYZ((r * LONG + i) * 3 + j + 1, u, (this.ground?.(u, v) ?? at.y) + (j ? 0.002 : 0.002 + half * 0.75), v); }
      }
    }
    p.needsUpdate = true; this.at = at.clone(); this.sunk = 0;
  }
  // how far it has closed over the light, 0 to 1
  get over() { return this.on ? smooth(this.rests, this.time, this.t) : 1; }
  // `stays`: what it holds still stands. P: the jelly. glow: fx.glow
  update(dt, stays, P, glow) {
    if (!this.on) return; this.t += dt; if (!stays) this.sunk = min(1, this.sunk + dt * 1.4);
    this.u.uRun.value = smooth(this.rests, this.time, this.t); this.u.uSunk.value = this.sunk; this.u.uT.value = this.t; this.mesh.visible = this.sunk < 1;
    const s = this.t - this.time + 0.3, dx = P.x - this.at.x, dz = P.z - this.at.z, d = hypot(dx, dz), far = smooth(this.far, this.far + 0.5, d);
    if (far > 0 && s > 0 && s < 2 * BEAT) {
      const u = (s / BEAT) % 1, q = 0.17 + (min(d, 1.6) - 0.17) * (1 - u) ** 2.6, x = P.x - dx / d * q, z = P.z - dz / d * q;      // (from out there in to the jelly's side, brightest there: a phone held upright sees no more than 0.2 m to each side of it)
      glow.hold(_p.set(x, (this.ground?.(x, z) ?? P.y) + 0.03, z), this.red, LOOK.num('blight-creep-light', 0.42), LOOK.num('blight-creep-glow', 0.85) * far * sin(Math.PI * u ** 1.7));
    }
    if (this.sunk >= 1) this.stop();
  }
  stop() { this.on = false; this.mesh.visible = false; }
}
