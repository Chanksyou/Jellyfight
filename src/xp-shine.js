// What makes waiting XP easy to find: every crystal's faces catch the light like cut glass as it turns, and a clean
// four-point glint flares on each in its own time over a steady glow. One draw for them all.
import * as THREE from 'three';
import { upload } from './batch.js';
import { LOOK } from './look.js';
import { LOGF_PARS, LOGV_PARS } from './vfx.js';

const CAP = 220;   // as many as the floor holds (pickups.js)
const _size = new THREE.Vector2();

// A lit material whose flat faces flash white as they turn to the eye. The rest of each face stays in its own colour: lit up whole it goes pale
// core: how white the middle of the crystal is, its colour kept as an outline (0 = its own colour all through). A uniform, so every crystal is one program
export function cutGlass(mat, core = 0) {
  mat.userData.core = core;
  const k = LOOK.num('xp-facet-glint', 2).toFixed(3);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uCore = { value: core };
    sh.vertexShader = 'varying vec3 vRound;\n' + sh.vertexShader.replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvRound = transformedNormal;');   // (its normal as if it were round: the outline keeps to the rim as the flat faces turn)
    sh.fragmentShader = 'uniform float uCore; varying vec3 vRound;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
      diffuseColor.rgb *= 0.45;   // (deep glass: the room's light on top of its own washed the colour out)
      { vec3 eye = normalize(vViewPosition); float face = max(0.0, dot(normal, eye));
        float flash = pow(max(0.0, dot(normal, normalize(eye + vec3(-0.5, 0.75, 0.3)))), 30.0) + 0.6 * pow(max(0.0, dot(normal, normalize(eye + vec3(0.8, 0.1, 0.2)))), 40.0);
        float white = uCore * smoothstep(0.45, 0.75, dot(normalize(vRound), eye));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6), white);
        totalEmissiveRadiance = mix(totalEmissiveRadiance * (0.25 + 1.0 * face * face * face), vec3(0.65 + 0.35 * face), white) + mix(emissive, vec3(1.0), 0.8) * flash * ${k}; }`);
  };
  mat.customProgramCacheKey = () => 'cutGlass' + k;
  return mat;
}

export class XpShine {
  constructor(scene) {
    const g = new THREE.BufferGeometry(), attr = (n) => new THREE.BufferAttribute(new Float32Array(CAP * n), n).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', attr(3)); g.setAttribute('color', attr(3)); g.setAttribute('how', attr(2));   // how: its size (m), its glint now (0 to 1)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    const mat = new THREE.ShaderMaterial({
      name: 'xp shine', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      uniforms: { uScale: { value: 500 }, uLeast: { value: 12 }, uGlow: { value: LOOK.num('xp-halo', 0.6) } },
      vertexShader: /* glsl */`
        ${LOGV_PARS}
        attribute vec3 color; attribute vec2 how; uniform float uScale, uLeast; varying vec3 vColor; varying float vGlint;
        void main() {
          vColor = color; vGlint = how.y;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          mv.xyz *= 1.0 - min(0.5, min(how.x * 0.5, 0.035) / length(mv.xyz));   // in front of its own crystal, not inside it
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(how.x * uScale / max(0.001, -mv.z), uLeast, 256.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        ${LOGF_PARS}
        uniform float uGlow; varying vec3 vColor; varying float vGlint;
        void main() {
          #include <logdepthbuf_fragment>
          vec2 q = abs(gl_PointCoord - 0.5) * 2.0; float d = length(q);
          if (d > 1.0) discard;
          float halo = exp(-d * d * 4.0) * (1.0 - d) * uGlow, reach = 0.3 + 0.7 * vGlint;
          vec2 arm = smoothstep(vec2(0.09), vec2(0.0), q.yx) * pow(max(vec2(0.0), 1.0 - q / reach), vec2(1.2));
          float star = max(arm.x, arm.y) + smoothstep(0.16, 0.0, d) * 0.7;
          vec3 c = vColor * halo + mix(vColor, vec3(1.0), 0.8) * star * vGlint * 1.3; float a = clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0);
          if (a < 0.004) discard;
          gl_FragColor = vec4(c / a, a);   // its strength in alpha: at 1 to the rim it cleared the corner shadows behind it
        }`,
    });
    this.points = new THREE.Points(g, mat);
    this.points.name = 'xp shine'; this.points.frustumCulled = false; this.points.renderOrder = 4;
    this.points.onBeforeRender = (renderer, _s, camera) => {   // pixels per meter at 1 m away, and the fewest a far one is drawn with
      const to = renderer.getRenderTarget(), h = to ? to.viewport.w : renderer.getDrawingBufferSize(_size).y;   // (the floor mirror's picture is smaller)
      mat.uniforms.uScale.value = h * camera.projectionMatrix.elements[5] / 2; mat.uniforms.uLeast.value = h * LOOK.num('xp-shine-least', 0.035);
    };
    scene.add(this.points);
  }

  // list: the drops (pickups.js). still: Reduce effects, a steady glint that never flares
  update(list, still) {
    const n = Math.min(CAP, list.length), g = this.points.geometry, { position, color, how } = g.attributes;
    this.points.visible = n > 0;
    if (!n) return;
    const size = LOOK.num('xp-shine-size', 0.07), every = LOOK.num('xp-glint-every', 1.8), rest = LOOK.num('xp-glint-rest', 0.35);
    for (let i = 0; i < n; i++) {
      const d = list[i], p = d.m.position, c = d.m.material.emissive;
      position.setXYZ(i, p.x, p.y, p.z); color.setXYZ(i, c.r, c.g, c.b);
      const flare = still ? 0 : Math.pow(0.5 + 0.5 * Math.sin(d.t * Math.PI * 2 / every + d.spin), 10);
      how.setXY(i, size * (d.big ? 1.5 : 1) * (d.k || 1), rest + (1 - rest) * flare);
    }
    g.setDrawRange(0, n);
    upload(position, n * 3); upload(color, n * 3); upload(how, n * 2);
  }
}
