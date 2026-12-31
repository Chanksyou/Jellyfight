// The Shield's shell (shield.js): a clear energy dome of even hex panels round the jelly. One unlit shader and one draw.
// The panels are real cells of a geodesic sphere, so none is stretched: every vertex of a split icosahedron is a panel's
// middle, each triangle carries its three corners' weights, and a panel's edge is where the two largest weights are equal.
// It is read from its edge, not its middle: a bright rim, seams that fade out in front of the jelly, the far wall seen
// through it, one window highlight, and a slow band of light that climbs it. A hit lights the panels round where it landed.
// Numbers: --shield* in content/look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';

const SMOOTH = 4;   // each panel triangle is split this many times more, for a round outline

// The unit shell: `cells` panels along each edge of the icosahedron (10 x cells² + 2 panels in all)
export function shellGeometry(cells) {
  const tri = new THREE.IcosahedronGeometry(1, cells - 1).attributes.position, pos = [], weight = [], glint = [];
  const c = [0, 1, 2].map(() => new THREE.Vector3()), p = new THREE.Vector3();
  // the same number for a panel from each of its triangles: from where its middle is
  const own = (v) => { const s = Math.sin(Math.round(v.x * 1e3) * 12.9898 + Math.round(v.y * 1e3) * 78.233 + Math.round(v.z * 1e3) * 37.719) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < tri.count; i += 3) {
    c.forEach((v, k) => v.fromBufferAttribute(tri, i + k));
    const g = c.map(own);
    const put = (a, b) => {
      const w = [a / SMOOTH, b / SMOOTH, 1 - (a + b) / SMOOTH];
      p.set(0, 0, 0); c.forEach((v, k) => p.addScaledVector(v, w[k])); p.normalize();
      pos.push(p.x, p.y, p.z); weight.push(...w); glint.push(...g);
    };
    for (let a = 0; a < SMOOTH; a++) for (let b = 0; a + b < SMOOTH; b++) {
      put(a, b); put(a + 1, b); put(a, b + 1);
      if (a + b < SMOOTH - 1) { put(a + 1, b); put(a + 1, b + 1); put(a, b + 1); }
    }
  }
  const geo = new THREE.BufferGeometry();
  for (const [name, list] of [['position', pos], ['normal', pos], ['weight', weight], ['glint', glint]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  // IcosahedronGeometry's triangles face out; the split keeps or flips them all alike, so check one
  const [a, b, d] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(geo.attributes.position, k));
  if (b.sub(a).cross(d.sub(a)).dot(a) < 0) for (const at of new Set(Object.values(geo.attributes))) for (let i = 0; i < at.count; i += 3) for (let k = 0; k < 3; k++) { const x = at.array[i * 3 + 3 + k]; at.array[i * 3 + 3 + k] = at.array[i * 3 + 6 + k]; at.array[i * 3 + 6 + k] = x; }
  return geo;
}

export class ShellMaterial extends THREE.ShaderMaterial {
  constructor(color) {
    super({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uDeep: { value: new THREE.Color(LOOK.color('shield-deep', '#0a6cff')) },
        uProgress: { value: 1 }, uOpacity: { value: 1 }, uTime: { value: 0 },
        uHit: { value: new THREE.Vector3(0, 1, 0) }, uHitT: { value: 9 },   // where the last hit landed (on the unit shell), and how long ago
        uSeam: { value: LOOK.num('shield-seam', 0.5) },
        uRim: { value: LOOK.num('shield-rim', 0.8) },
        uFilm: { value: LOOK.num('shield-film', 0.05) },
        uBack: { value: LOOK.num('shield-back', 0.35) },
        uGloss: { value: LOOK.num('shield-gloss', 0.5) },
        uGlow: { value: LOOK.num('shield-glow', 1.35) },
        uSweep: { value: LOOK.num('shield-sweep', 0.5) },
      },
      // premultiplied, as the bubble's film: it tints a pale floor behind it and still glows over a dark one
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        #include <logdepthbuf_pars_vertex>
        attribute vec3 weight, glint;
        varying vec3 vWeight, vGlint, vAt, vN, vV;
        void main() {
          vWeight = weight; vGlint = glint; vAt = position;
          vec4 p = modelViewMatrix * vec4(position, 1.0);
          vN = normalMatrix * normal;
          vV = -p.xyz;
          gl_Position = projectionMatrix * p;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <logdepthbuf_pars_fragment>
        uniform vec3 uColor, uDeep, uHit;
        uniform float uProgress, uOpacity, uTime, uHitT, uSeam, uRim, uFilm, uBack, uGloss, uSweep, uGlow;
        varying vec3 vWeight, vGlint, vAt, vN, vV;
        void main() {
          #include <logdepthbuf_fragment>
          vec3 n = normalize(vN), at = normalize(vAt), w = vWeight;
          float facing = clamp(abs(dot(n, normalize(vV))), 0.0, 1.0), edge = 1.0 - facing;
          // the panel this is in: how far from its seam (0 on it), and its own number
          float most = max(w.x, max(w.y, w.z)), least = min(w.x, min(w.y, w.z)), seam = 2.0 * most + least - 1.0;
          float own = w.x >= most ? vGlint.x : w.y >= most ? vGlint.y : vGlint.z;
          float px = fwidth(seam);
          float line = (1.0 - smoothstep(0.0, max(0.05, px * 1.4), seam)) * min(1.0, 0.09 / max(px, 1e-4));   // sharp near, softer than a pixel far off
          float glow = exp(-seam * 7.0);                                                                       // the light that spills off a seam into its panel
          // how much of the shell is up: it fills from the floor, with a bright edge that isn't there once it is full
          float h = at.y * 0.5 + 0.5, up = 1.0 - smoothstep(uProgress - 0.02, uProgress + 0.02, h);
          float front = exp(-abs(h - uProgress) * 28.0) * (1.0 - smoothstep(0.94, 1.0, uProgress));
          float rest = min(1.0, uProgress * 2.5), lit = mix(0.22 * rest, 1.0, up);                               // (what isn't filled yet fades in with it, so a refill never pops up whole)
          // one slow band of light climbs it, and each panel breathes on its own
          float climb = (h - fract(uTime * 0.22) * 1.6 + 0.3) * 6.0, band = exp(-climb * climb) * uSweep;
          float breath = 0.5 + 0.5 * sin(uTime * 0.9 + own * 6.2832);
          // the hit: a ring of light runs out over the panels from where it landed, and dies
          float far = acos(clamp(dot(at, uHit), -1.0, 1.0)), fade = exp(-uHitT * 5.0), ring = (far - uHitT * 7.0) * 3.2;
          float hit = (exp(-ring * ring) * 1.2 + exp(-far * far * 5.0) * 0.9) * fade;
          float rim = pow(edge, 3.5) * 0.75 + pow(edge, 10.0) * 0.6, clear = mix(0.3, 1.0, smoothstep(0.1, 0.75, edge));                      // seams give way in front of the jelly
          float seams = (line * 0.8 + glow * 0.28) * uSeam * clear * (1.0 + band * 1.6);
          float panel = uFilm * (0.5 + breath) + own * band * 0.12 + edge * edge * 0.2;
          float a = (seams + panel) * lit + rim * uRim * mix(0.4 * rest, 1.0, up) + front * (0.35 + 0.5 * line) + hit * (0.07 + line * 0.5 + glow * 0.18) * mix(0.55, 1.0, edge);
          if (!gl_FrontFacing) a *= uBack * mix(0.4, 1.0, smoothstep(0.2, 0.7, edge));   // (the far wall stays off the jelly)
          a *= smoothstep(0.0, 0.14, facing);                  // the outline ends soft, not in steps (phones draw with no edge smoothing)
          // deep blue in the panels, pale where the light is strongest
          float pale = clamp(line * 0.5 + pow(edge, 12.0) * 0.8 + front * 0.6 + hit * line * 0.6, 0.0, 1.0);
          vec3 col = mix(uDeep, uColor, pale);
          float gloss = gl_FrontFacing ? (smoothstep(0.93, 0.99, dot(n, normalize(vec3(-0.5, 0.62, 0.6)))) + 0.4 * smoothstep(0.97, 0.995, dot(n, normalize(vec3(0.55, -0.5, 0.67))))) * uGloss * lit * min(uOpacity, 1.0) : 0.0;
          a = clamp(a * uOpacity, 0.0, 0.95);
          gl_FragColor = vec4(col * a * uGlow + uColor * gloss * 0.6, clamp(a * 0.8 + gloss * 0.25, 0.0, 0.9));
        }`,
    });
  }
  // light the panels round where a hit landed: `from`, in the shell's own space (its top when the hit doesn't say)
  hit(from) { const U = this.uniforms; if (from) U.uHit.value.copy(from).normalize(); else U.uHit.value.set(0, 1, 0); U.uHitT.value = 0; }
  get opacity() { return this.uniforms ? this.uniforms.uOpacity.value : 1; }
  set opacity(v) { if (this.uniforms) this.uniforms.uOpacity.value = v; }
  get progress() { return this.uniforms.uProgress.value; }
  set progress(v) { this.uniforms.uProgress.value = v; }
}
