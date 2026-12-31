// The Shield's shell (shield.js): an energy dome of even hex panels round the jelly. One unlit shader and one draw.
// At rest it is only a thin outline, so nothing lies over the jelly and what it wears. The panels show when the Shield does something:
//   a hit      lights them one after another out from where it landed, pressed in for a moment, then they fade (hit)
//   a break    throws them apart, each spinning and falling on its own (shatter)
//   a refill   locks them in from the floor up, each with a flash; full, one band of light climbs it and the dome fades (progress, show, fullT)
// The panels are the cells of a geodesic sphere, so none is stretched. Every vertex knows the panel it is in (its middle, and a number
// of its own) and how far it is from the panel's seam, so a whole panel lights or moves together, worked out once a vertex.
// Numbers: --shield* in content/look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';

const SMOOTH = 2;   // each piece of a panel is split this many times along its sides, for a round outline
export const SHATTER = 0.75;   // s the thrown panels last

// The unit shell: `cells` panels along each edge of the icosahedron (10 x cells² + 2 panels in all). A panel is the
// part of the triangles round one corner that lies nearer to it than to any other: six pieces of each triangle, two a corner
export function shellGeometry(cells) {
  const tri = new THREE.IcosahedronGeometry(1, cells - 1).attributes.position, pos = [], panel = [], seam = [];
  const c = [0, 1, 2].map(() => new THREE.Vector3()), V = () => new THREE.Vector3(), mid = V(), p = V(), q = V(), r = V(), out = V();
  // the same number for a panel from each of its triangles: from where its middle is
  const own = (v) => { const s = Math.sin(Math.round(v.x * 1e3) * 12.9898 + Math.round(v.y * 1e3) * 78.233 + Math.round(v.z * 1e3) * 37.719) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < tri.count; i += 3) {
    c.forEach((v, k) => v.fromBufferAttribute(tri, i + k));
    mid.copy(c[0]).add(c[1]).add(c[2]).divideScalar(3);
    for (let k = 0; k < 3; k++) for (const next of [1, 2]) {
      const from = c[k], number = own(from), side = V().copy(from).add(c[(k + next) % 3]).divideScalar(2);
      // from the panel's middle (a = 0, seam 1) out to its seam (a = SMOOTH, seam 0)
      const at = (a, b, to) => to.copy(from).multiplyScalar(1 - a / SMOOTH).addScaledVector(side, (a - b) / SMOOTH).addScaledVector(mid, b / SMOOTH).normalize();
      const put = (...at3) => {
        const v = at3.map(([a, b], j) => at(a, b, [p, q, r][j]));
        const flip = out.subVectors(q, p).cross(V().subVectors(r, p)).dot(p) < 0;   // every triangle faces out
        for (const j of flip ? [0, 2, 1] : [0, 1, 2]) { pos.push(v[j].x, v[j].y, v[j].z); panel.push(from.x, from.y, from.z, number); seam.push(1 - at3[j][0] / SMOOTH); }
      };
      for (let a = 0; a < SMOOTH; a++) for (let b = 0; b <= a; b++) { put([a, b], [a + 1, b], [a + 1, b + 1]); if (b < a) put([a, b], [a + 1, b + 1], [a, b + 1]); }
    }
  }
  const geo = new THREE.BufferGeometry();
  for (const [name, list, n] of [['position', pos, 3], ['panel', panel, 4], ['seam', seam, 1]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, n));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3);   // (room for the thrown panels)
  return geo;
}

const num = (name, d) => ({ value: LOOK.num(name, d) });
export class ShellMaterial extends THREE.ShaderMaterial {
  constructor(color) {
    super({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uDeep: { value: new THREE.Color(LOOK.color('shield-deep', '#0a6cff')) },
        uProgress: { value: 1 }, uOpacity: { value: 1 }, uShow: { value: 0 },
        uHit: { value: new THREE.Vector3(0, 1, 0) }, uHitT: { value: 9 },   // where the last hit landed (on the unit shell), and how long ago
        uFullT: { value: 9 }, uBreakT: { value: -1 }, uCalm: { value: 0 },    // since it was full again; since it broke (under 0: whole)
        uRest: num('shield-rest', 0.55), uSeam: num('shield-seam', 0.5), uRim: num('shield-rim', 0.8), uFilm: num('shield-film', 0.05),
        uBack: num('shield-back', 0.35), uGloss: num('shield-gloss', 0.5), uGlow: num('shield-glow', 1.35), uHitLight: num('shield-hit', 1.4),
      },
      // premultiplied, as the bubble's film: it tints a pale floor behind it and still glows over a dark one
      transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: /* glsl */`
        #include <logdepthbuf_pars_vertex>
        attribute vec4 panel;
        attribute float seam;
        uniform vec3 uHit;
        uniform float uProgress, uHitT, uBreakT, uCalm;
        varying vec3 vAt, vN, vV;
        varying float vSeam, vOwn, vUp, vLock, vLit;
        vec3 turn(vec3 v, vec3 axis, float a) { return v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1.0 - cos(a)); }
        void main() {
          vec3 mid = panel.xyz, p = position, n = position;
          vSeam = seam; vOwn = panel.w; vAt = position;
          // the refill reaches this panel (a little early or late, on its own), and it flashes as it locks in
          float late = uProgress * 1.12 - (mid.y * 0.5 + 0.5 + (panel.w - 0.5) * 0.1) - 0.05;
          vUp = smoothstep(0.0, 0.05, late);
          vLock = vUp * exp(-max(late, 0.0) * 9.0);
          // the hit reaches this panel: at once where it landed, later and weaker further off
          float far = acos(clamp(dot(mid, uHit), -1.0, 1.0)), since = uHitT - far * 0.13;
          vLit = smoothstep(0.0, 0.035, since) * exp(-max(since, 0.0) * 4.2) * exp(-far * far * 0.65);
          p -= mid * vLit * 0.07 * (1.0 - uCalm);                                    // pressed in for a moment
          if (uBreakT >= 0.0 && uCalm < 0.5) {
            float t = uBreakT, a = panel.w * 6.2832;
            vec3 axis = normalize(vec3(cos(a), sin(a * 3.0), sin(a)) + 0.01);
            float spin = t * (4.0 + 7.0 * panel.w), small = 1.0 - (0.25 + 0.5 * fract(panel.w * 7.0)) * smoothstep(0.0, 0.5, t);
            p = mid + turn(p - mid, axis, spin) * small;
            n = turn(n, axis, spin);
            float away = 1.0 - exp(-t * 5.0);                                         // thrown hard, then slowed by the air
            p += (mid * (0.75 + 0.7 * panel.w) - uHit * (0.35 + 0.4 * vOwn)) * away + vec3(0.0, 0.35 * away - 2.2 * t * t, 0.0);
          }
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalMatrix * n;
          vV = -mv.xyz;
          gl_Position = projectionMatrix * mv;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <logdepthbuf_pars_fragment>
        uniform vec3 uColor, uDeep, uHit;
        uniform float uProgress, uOpacity, uShow, uHitT, uFullT, uBreakT, uRest, uSeam, uRim, uFilm, uBack, uGloss, uGlow, uHitLight;
        varying vec3 vAt, vN, vV;
        varying float vSeam, vOwn, vUp, vLock, vLit;
        void main() {
          #include <logdepthbuf_fragment>
          vec3 n = normalize(vN);
          float facing = clamp(abs(dot(n, normalize(vV))), 0.0, 1.0), edge = 1.0 - facing, px = fwidth(vSeam);
          float line = (1.0 - smoothstep(0.0, max(0.06, px * 1.4), vSeam)) * min(1.0, 0.1 / max(px, 1e-4));   // sharp near, softer than a pixel far off
          float glow = exp(-vSeam * 5.0);                                                                     // the light that spills off a seam into its panel
          float clear = mix(0.3, 1.0, smoothstep(0.1, 0.75, edge));                                           // it gives way in front of the jelly
          float soft = smoothstep(0.0, 0.14, facing);                                                         // the outline ends soft, not in steps
          float a, pale, gloss = 0.0;
          if (uBreakT >= 0.0) {
            // the thrown panels: bright glass, its seam brightest, each going out in its own time
            float left = 1.0 - smoothstep(0.12 + 0.2 * vOwn, 0.5 + 0.25 * vOwn, uBreakT), hot = exp(-uBreakT * 9.0);
            a = (line * 0.75 + glow * 0.3 + 0.1 + 0.16 * hot) * left;
            pale = clamp(line * 0.6 + hot * 0.7, 0.0, 1.0);
          } else {
            // at rest: a thin outline, fainter the less Shield is left
            float thin = pow(edge, 9.0);
            a = thin * uRest * mix(0.45, 1.0, uProgress);
            a += (thin * 0.9 + pow(edge, 3.5) * 0.25) * exp(-uHitT * 6.0) * uHitLight;                        // a hit runs round the whole outline
            // the dome, while it shows
            float h = normalize(vAt).y * 0.5 + 0.5, climb = (h - uFullT * 2.6 + 0.15) * 5.0, band = exp(-climb * climb);
            float rim = pow(edge, 3.5) * 0.75 + pow(edge, 10.0) * 0.6;
            float dome = (line * 0.8 + glow * 0.28) * uSeam * clear * (1.0 + band * 2.0) + uFilm + edge * edge * 0.2 + rim * uRim + band * (0.05 + 0.12 * vOwn);
            float ghost = (line * 0.12 * clear + rim * 0.12) * (1.0 - vUp);                                   // where a panel is still to come
            a = max(a, (dome * vUp + ghost) * uShow);
            float lock = vLock * uShow * (1.0 - smoothstep(0.975, 1.0, uProgress));
            a += lock * (0.14 + line * 0.55 + glow * 0.25) * mix(0.6, 1.0, edge);
            // a hit: each panel it reaches fills with light and its seams burn; a white heart where it landed
            float heart = exp(-uHitT * 9.0) * exp(-6.0 * (1.0 - dot(normalize(vAt), uHit)));
            float lit = vLit * uHitLight;
            a += lit * (0.16 + line * 0.85 + glow * 0.42 + edge * 0.2) * mix(0.55, 1.0, edge) + heart * 0.35 * uHitLight;
            pale = clamp(line * 0.5 + pow(edge, 12.0) * 0.8 + lock * 0.5 + lit * line * 0.7 + heart + band * uShow * 0.3, 0.0, 1.0);
            if (gl_FrontFacing) gloss = (smoothstep(0.93, 0.99, dot(n, normalize(vec3(-0.5, 0.62, 0.6)))) + 0.4 * smoothstep(0.97, 0.995, dot(n, normalize(vec3(0.55, -0.5, 0.67))))) * uGloss * uShow * vUp * min(uOpacity, 1.0);
            else a *= uBack * mix(0.4, 1.0, smoothstep(0.2, 0.7, edge));                                      // (the far wall stays off the jelly)
            a *= soft;
          }
          a = clamp(a * uOpacity, 0.0, 0.95);
          gl_FragColor = vec4(mix(uDeep, uColor, pale) * a * uGlow * (1.0 + 0.7 * vLit) + uColor * gloss * 0.6, clamp(a * 0.8 + gloss * 0.25, 0.0, 0.9));
        }`,
    });
  }
  // a hit landed: `from`, in the shell's own space (its top when the hit doesn't say)
  // a bug bites from the ground, where the play camera sees least of the dome: its light is kept on the shoulder
  hit(from, up = 1) { const U = this.uniforms; if (from) { const v = U.uHit.value.copy(from).normalize(); v.y = Math.max(v.y, 0.25); v.normalize(); } else U.uHit.value.set(0, up, 0); U.uHitT.value = 0; }
  get opacity() { return this.uniforms ? this.uniforms.uOpacity.value : 1; }
  set opacity(v) { if (this.uniforms) this.uniforms.uOpacity.value = v; }
  get progress() { return this.uniforms.uProgress.value; }
  set progress(v) { this.uniforms.uProgress.value = v; }
}
