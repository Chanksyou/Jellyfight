// The trails worn through the jungle, new every map: jungle.js finds where they run (jungle-land.js trailTo), and here is
// what walked them. Each maker leaves its own marks along the bare soil. A new maker is one entry in PRINTS and one shape in the shader.
import * as THREE from 'three';

// wide: half the bare strip it wears (m) · step: how far between marks (m) · size: a mark's (m) · astride: how far off the middle, left and right in turn
export const PRINTS = [
  { name: 'a big three-toed walker', wide: 0.075, step: 0.052, size: 0.034, astride: 0.021 },
  { name: 'a column of ants', wide: 0.045, step: 0.02, size: 0.022, astride: 0.006 },
  { name: 'something with many legs', wide: 0.06, step: 0.022, size: 0.046, astride: 0 },
];

// f(x, z, which way x, which way z, number) every `step` metres along a line of points
export function along(line, step, f) {
  let left = 0, n = 0;
  for (let i = 1; i < line.length; i++) {
    const [ax, az] = line[i - 1], [bx, bz] = line[i], d = Math.hypot(bx - ax, bz - az) || 1e-6;
    for (; left < d; left += step) f(ax + (bx - ax) * left / d, az + (bz - az) * left / d, (bx - ax) / d, (bz - az) / d, n++);
    left -= d;
  }
}

// every mark in one draw, pressed into the light already on the ground: darker inside, a raised lip round it
export function prints(trails, { at }, shared) {
  const marks = [], walked = new Map(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
  for (const trail of trails) {
    const { line, maker } = trail, M = PRINTS[maker];
    along(line, M.step, (x, z, dx, dz, n) => {
      const here = Math.round(x / 0.09) * 1000 + Math.round(z / 0.09);   // (where two trails share the way, the first one's marks show)
      if ((walked.get(here) || trail) !== trail) return;
      walked.set(here, trail);
      const side = n % 2 ? 1 : -1, r = M.size / 2;
      x -= dz * side * M.astride; z += dx * side * M.astride;
      Y.set(at(x - r, z) - at(x + r, z), 2 * r, at(x, z - r) - at(x, z + r)).normalize(); Z.set(dx, 0, dz).projectOnPlane(Y).normalize(); X.crossVectors(Y, Z);
      const m = new THREE.Matrix4().makeBasis(X.multiplyScalar(r * side), Y, Z.multiplyScalar(r));
      marks.push([m.setPosition(x, at(x, z) + 0.0018, z), maker, (n * 0.618) % 1]);
    });
  }
  const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  g.setAttribute('aMark', new THREE.InstancedBufferAttribute(new Float32Array(marks.flatMap(([, maker, seed]) => [maker, seed])), 2));
  const mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
    name: 'jungle trail marks', transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uNoise: shared.uNoise },
    blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.SrcColorFactor,   // twice what is there times this: 0.5 leaves it alone
    vertexShader: `#include <common>
      #include <logdepthbuf_pars_vertex>
      attribute vec2 aMark; varying vec2 vC, vMark; varying float vFar;
      void main() { vC = position.xz; vMark = aMark; vec4 mvPosition = viewMatrix * instanceMatrix * vec4(position, 1.0); vFar = smoothstep(2.2, 1.1, -mvPosition.z); gl_Position = projectionMatrix * mvPosition;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>
      #include <logdepthbuf_pars_fragment>
      uniform sampler2D uNoise; varying vec2 vC, vMark; varying float vFar;
      float line(vec2 p, vec2 a, vec2 b, float r) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)) - r; }
      void main() {
      #include <logdepthbuf_fragment>
      vec2 p = vC + 0.16 * (texture2D(uNoise, vC * 0.13 + vMark.y * 7.0).rg - 0.5);
      float d;                                         // how far outside the mark
      if (vMark.x < 0.5) d = min(line(p, vec2(0.0, -0.45), vec2(0.0, 0.75), 0.13), min(line(p, vec2(0.0, -0.3), vec2(0.55, 0.45), 0.12), line(p, vec2(0.0, -0.3), vec2(-0.5, 0.4), 0.12)));
      else if (vMark.x < 1.5) d = min(length(p - vec2(0.35, 0.3)), min(length(p - vec2(-0.4, 0.05)), length(p - vec2(0.1, -0.5)))) - 0.17;
      else d = min(abs(p.x) - 0.16 + 0.35 * texture2D(uNoise, vC * 0.2 + vMark.y * 3.0).a, line(vec2(abs(p.x), p.y), vec2(0.5, 0.15), vec2(0.8, -0.2), 0.09));
      float hole = smoothstep(0.05, -0.07, d), lip = smoothstep(0.2, 0.06, d) * (1.0 - hole) * smoothstep(1.0, 0.8, max(abs(p.x), abs(p.y)));
      gl_FragColor = vec4(vec3(0.5 + (0.13 * lip - 0.25 * hole) * (0.55 + 0.45 * vMark.y) * vFar), 1.0);
      }`,
  }), Math.max(1, marks.length));
  marks.forEach(([m], i) => mesh.setMatrixAt(i, m));
  mesh.count = marks.length; mesh.name = 'jungle trail marks'; mesh.frustumCulled = false; mesh.renderOrder = -3; mesh.userData.noCameraFade = true;
  return mesh;
}
