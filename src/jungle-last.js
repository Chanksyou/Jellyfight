// The jungle's last minute: it knows what is coming (the Tanglecrown, tanglecrown.js), and says so before anything is seen.
//
// What sings falls quiet one kind at a time and stays quiet (`still`: jungle.js `hears`, ambience.js). Roots come up through the moss round the jelly and
// draw in, a little tighter each time, and sink again (jungle-hollow.js Grab `creep`): the same roots that take it when the night ends. And twice
// something very long goes by through the undergrowth, a metre off, half in the moss, and across what the jelly is looking at, and the plants bow over as it
// passes (`Passing`). (Not out between the far trees: the view looks down at the jelly, so no one would see it there.)
//
// Reduce effects: only the quiet. All of it comes from how many seconds are left, so a pause holds it. None of it touches the jelly. Numbers: `--jungle-last-*` in content/look.css.
import * as THREE from 'three';
import { HALF, PLAY, smooth } from './jungle-land.js';
import { SHARED, calmOf } from './jungle-shader.js';
import { juice } from './juice.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';

const TAU = Math.PI * 2, { sin, cos, abs, max, min, hypot } = Math, AT = 64, ROUND = 7;   // how many points along it, and round it
const hue = (name, or) => ({ value: new THREE.Color(LOOK.color(name, or)).convertSRGBToLinear() });

// which of the times `list` it is now, for `long` s after each, by the seconds left; -1: none
const during = (list, long, left) => { for (let i = 0; i < list.length; i++) if (left <= list[i] && left > list[i] - long) return i; return -1; };
const BEGINS = 0.6, KINDS = ['far', 'peep', 'high', 'low'];      // (BEGINS: s into one that it may still begin: a run picked up in the middle of it goes without)

export class LastMinute {
  constructor(jungle) {
    this.jungle = jungle; this.base = new THREE.Vector3(); this.still = { far: 0, peep: 0, high: 0, low: 0 }; this.creeping = this.going = -1;
    this.quiets = LOOK.nums('jungle-last-quiet', [56, 45, 33, 20]); this.roots = LOOK.nums('jungle-last-roots', [48, 29, 12]); this.goes = LOOK.nums('jungle-last-passing', [39, 19]);
    this.long = LOOK.num('jungle-last-roots-secs', 6.5); this.secs = LOOK.num('jungle-last-passing-secs', 9); this.passing = new Passing(jungle);
    this.ground = (x, z) => jungle.land.at(x, z) + jungle.crawl.rise(x, z); this.idle = 9;
  }
  // the land's own clock: with the night stood still for good (the jelly has died, or a new one is opening) what was going by goes under
  rests(dt) { const M = this.passing.mesh; if (!M.visible || (this.idle += dt) < 0.2) return; M.position.y -= 0.16 * dt; if (M.position.y < -0.2) M.visible = false; }
  reset() { for (const k in this.still) this.still[k] = 0; this.creeping = this.going = -1; this.passing.mesh.visible = false; }
  tick(run) {
    this.idle = 0; this.passing.mesh.position.y = 0;
    if (run.phase !== 'explore') { this.passing.mesh.visible = false; return; }
    const left = run.duration - run.t, J = this.jungle; if (left > this.quiets[0]) { if (this.still.far) this.reset(); return; }
    for (let i = 0; i < 4; i++) this.still[KINDS[i]] = smooth(this.quiets[i], this.quiets[i] - 4, left);
    if (juice.calm) { this.passing.mesh.visible = false; return; }
    // the roots: where the jelly is as they begin
    const r = during(this.roots, this.long, left);
    if (r < 0) this.creeping = -1; else if (this.creeping === r || left > this.roots[r] - BEGINS) {
      const P = run.player.position, u = 1 - (left - (this.roots[r] - this.long)) / this.long;
      if (this.creeping !== r) { this.creeping = r; this.base.set(P.x, J.land.at(P.x, P.z), P.z); J.weave.pulse(P.x, P.z, 0.7); sfx.tangleSlither(1.6); }
      J.grab.creep(this.base, (0.35 + 0.3 * r) * smooth(0.1, 0.72, u), smooth(0, 0.22, u) * (1 - smooth(0.8, 1, u)), this.ground);
    }
    const g = during(this.goes, this.secs, left);
    if (g < 0 || (this.going !== g && left < this.goes[g] - BEGINS)) { this.going = -1; this.passing.mesh.visible = false; return; }
    if (this.going !== g) { this.going = g; const P = run.player.position; this.passing.across(P, -sin(J.yaw || 0), -cos(J.yaw || 0), g ? -1 : 1); sfx.tangleSlither(3); }
    this.passing.at(1 - (left - (this.goes[g] - this.secs)) / this.secs, run.player.position);
  }
}

// the long thing: a body with no end in sight, low among the leaves and as dark as they are. Whatever it comes to it goes over, and near the jelly it is down in the
// soil and gone. One mesh, drawn only while it goes by
class Passing {
  constructor(jungle) {
    const n = AT * (ROUND + 1), f = (k) => new THREE.BufferAttribute(new Float32Array(n * k), k).setUsage(THREE.DynamicDrawUsage), g = this.geo = new THREE.BufferGeometry(), skin = [], ix = [];
    [this.girth, this.length, this.off, this.hide] = LOOK.nums('jungle-last-body', [0.07, 5.5, 1.05, 0.6]); this.jungle = jungle; this.mid = new THREE.Vector3(); this.dir = new THREE.Vector3(); this.was = 0;
    for (let i = 0; i < AT; i++) for (let j = 0; j <= ROUND; j++) { const k = i * (ROUND + 1) + j; skin.push(i / (AT - 1), j / ROUND); if (i < AT - 1 && j < ROUND) ix.push(k, k + 1, k + ROUND + 1, k + 1, k + ROUND + 2, k + ROUND + 1); }
    g.setAttribute('position', f(3)); g.setAttribute('normal', f(3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(skin, 2)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'passing', side: THREE.DoubleSide,
      uniforms: { ...jungle.uniforms, ...calmOf('jungle'), uHide: hue('jungle-last-hide', '#2a382f'), uHideLit: hue('jungle-last-hide-lit', '#7a7748'), uLong: { value: this.length } },
      vertexShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec3 vAt, vN; varying vec2 vSkin;
        void main() { vAt = position; vN = normal; vSkin = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_fragment>
        ${SHARED}
        uniform vec3 uHide, uHideLit; uniform float uLong; varying vec3 vAt, vN; varying vec2 vSkin;
        void main() {
          #include <logdepthbuf_fragment>
          vec3 v = normalize(cameraPosition - vAt), n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
          vec2 q = vec2(vSkin.x * uLong * 20.0, vSkin.y * 18.0); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 c = fract(q) - 0.5; float worn = texture2D(uNoise, vAt.xz * 0.9 + vSkin * 3.0).g, scale = smoothstep(0.62, 0.15, length(c)) * (0.5 + worn), mark = smoothstep(0.44, 0.5, texture2D(uNoise, vec2(vSkin.x * 2.3, 0.37)).r);
          vec3 col = mix(uHide, uHideLit, mark * 0.8 * worn * 1.4) * (0.45 + 0.75 * scale) * uNight * (0.9 + 0.7 * n.y) + uMoon * 0.22 * pow(max(0.0, dot(reflect(-v, n), uMoonDir)), 8.0) * scale + uMoon * 0.12 * max(0.0, n.y) * pow(1.0 - max(0.0, dot(n, v)), 2.0);
          gl_FragColor = vec4(mix(col, forestAir(vAt - cameraPosition), 0.22), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.mesh.name = 'something long'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true; jungle.root.add(this.mesh);
  }
  // across what is looked at from P along (x, z), going `way`
  across(P, x, z, way) {
    const l = hypot(x, z) || 1, most = PLAY - 0.35, near = (k) => [max(-most, min(most, P.x + k * x / l * this.off)), max(-most, min(most, P.z + k * z / l * this.off))], far = ([a, b]) => hypot(a - P.x, b - P.z);
    const [a, b] = [near(1), near(-1)].sort((p, q) => far(q) - far(p))[far(near(1)) > this.hide + 0.3 ? (far(near(1)) >= far(near(-1)) ? 0 : 1) : 0];   // (looking at the land's wall from close by: behind it, then)
    this.mid.set(a, 0, b); this.dir.set(-z / l * way, 0, x / l * way);
  }
  // the point s m along its way, from the middle of it
  place(s, P, out) {
    const J = this.jungle, D = this.dir, w = 0.11 * sin(s * 2.1 + 1) + 0.05 * sin(s * 4.7), x = this.mid.x + D.x * s - D.z * w, z = this.mid.z + D.z * s + D.x * w, e = max(abs(x), abs(z)), q = e > HALF - 0.05 ? (HALF - 0.05) / e : 1;
    const gone = max(smooth(this.hide, this.hide * 0.6, hypot(x - P.x, z - P.z)), smooth(PLAY - 0.2, PLAY + 0.05, e));   // (under the soil: by the jelly, and at the foot of the wall)
    return out.set(x, J.land.at(x * q, z * q) + J.crawl.rise(x * q, z * q) + this.girth * (0.2 + 0.35 * sin(s * 3.1)) - gone * this.girth * 2.6, z);
  }
  at(u, P) {
    const pos = this.geo.attributes.position, nor = this.geo.attributes.normal, span = this.length + 5, head = (u - 0.5) * span + this.length / 2, W = this.jungle.weave, dt = max(0, min(0.1, this.jungle.t - this.was)); this.was = this.jungle.t;
    const L = this.line ||= Array.from({ length: AT + 1 }, () => new THREE.Vector3()), step = this.length / (AT - 1); for (let i = 0; i <= AT; i++) this.place(head + (1 - i) * step, P, L[i]);   // (L[i + 1]: point i)
    for (let q = 0; q < 6; q++) for (let i = 1, was = L[0].y; i < AT; i++) { const y = L[i].y; L[i].y = (was + 2 * y + L[i + 1].y) / 4; was = y; }   // it lies over a step in the ground, never bent sharp by it
    for (let i = 0; i < AT; i++) {
      const v = i / (AT - 1); _p.copy(L[i + 1]); _q.copy(L[i]);   // (its bends stay where they are on the land, and it flows through them)
      if (i % 4 === 0 && max(abs(_p.x), abs(_p.z)) < PLAY) W.spot(W.press, _p.x, _p.z, 0.12, 6 * dt); _t.subVectors(_q, _p).normalize(); _s.set(-_t.z, 0, _t.x).normalize(); _b.crossVectors(_s, _t);
      const g = this.girth * Math.sqrt(max(0, 1 - (1 - min(1, v * 7)) ** 2)) * (1 - 0.85 * smooth(0.62, 1, v));
      for (let j = 0; j <= ROUND; j++) { const w = j / ROUND * TAU, k = i * (ROUND + 1) + j, c = cos(w), e = sin(w); _n.copy(_s).multiplyScalar(c).addScaledVector(_b, e); nor.setXYZ(k, _n.x, _n.y, _n.z); pos.setXYZ(k, _p.x + _n.x * g, _p.y + _n.y * g, _p.z + _n.z * g); }
    }
    pos.needsUpdate = nor.needsUpdate = true; this.mesh.visible = true;
  }
}
const _p = new THREE.Vector3(), _q = new THREE.Vector3(), _t = new THREE.Vector3(), _s = new THREE.Vector3(), _b = new THREE.Vector3(), _n = new THREE.Vector3();
