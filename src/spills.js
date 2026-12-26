// What the apartment's Elites spill: the Mug's scalding coffee and the Soap Dispenser's slick (both lie on the floor: ground-look.js), and the
// Cream Whipper's piped cream. Coffee and cream hurt, so each has a hot edge in its Elite's colour; soap only takes your grip, so it just shines.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { hostile } from './vfx.js';
import { groundMaterial } from './ground-look.js';

const linear = (c) => ({ value: new THREE.Color(c).convertSRGBToLinear() }), look = (name, or) => linear(LOOK.color(name, or));

// Coffee: near black where it's deep, brown where it thins, a torn film of crema turning on it, bubbles, and what shines in it slides as you move.
// Its last few millimetres are scalding: that is where it starts to hurt. extra: 1 as it lands, 0 once it lies still
export const coffee = () => groundMaterial({
  blisters: true, ragged: 0.16,
  uniforms: { uDeep: look('coffee-deep', '#1a0a04'), uThin: look('coffee-thin', '#7a3a12'), uCrema: look('coffee-crema', '#d79a56'), uHot: linear(hostile('mug')) },
  look: /* glsl */`
    uniform vec3 uDeep, uThin, uCrema, uHot;
    vec4 look(vec2 p, vec2 q, float into, float heat, float t) {
      vec2 fold = vec2(noise(q * 2.2 + t * 0.16), noise(q * 2.2 + 7.0 - t * 0.13));
      float swirl = noise(q * 2.4 + fold * 3.2 - t * 0.05), fine = noise(q * 13.0 + fold * 5.0), deep = smoothstep(0.0, 0.3, into);
      float film = smoothstep(0.6, 0.8, swirl + 0.35 * (fine - 0.5)) * smoothstep(0.1, 0.3, into);
      vec3 b = blister(p), col = mix(uThin, uDeep, deep);
      col = mix(col, uCrema * (0.2 + 0.5 * fine), film * 0.6);
      col = mix(col, uCrema, b.x * 0.8);                                                 // the bubbles' skins
      vec2 sky = q * 1.3 + 0.37 + (fold - 0.5) * 0.7 + cameraPosition.xz * 3.0;
      float shine = smoothstep(0.66, 0.9, noise(sky * vec2(1.3, 2.1))) * (1.0 - 0.7 * film), brim = smoothstep(0.02, 0.06, into) * (1.0 - smoothstep(0.06, 0.13, into));
      col += vec3(0.2, 0.14, 0.1) * shine * deep + vec3(0.9, 0.75, 0.55) * brim * max(0.0, dot(normalize(p + 1e-4), vec2(-0.5, -0.86))) * 0.7 + vec3(0.6) * b.z;
      float rim = 1.0 - smoothstep(0.03, 0.12, into), boil = 0.65 + 0.35 * noise(q * 6.0 - t * 0.9);
      col += uHot * (rim * 1.5 * boil + (1.0 - smoothstep(0.0, 0.45, into)) * 0.22 + heat * (0.35 + 0.6 * fine));   // scalding
      return vec4(col, smoothstep(0.0, 0.025, into) * 0.97);
    }`,
});

// Soap: a wet film as thin as light, its colours sliding over each other, with clusters of suds along the edge
export const soap = () => groundMaterial({
  ragged: 0.12,
  uniforms: { uSoap: look('soap-film', '#ff9cc6'), uSuds: look('soap-suds', '#f6e4ee') },
  look: /* glsl */`
    uniform vec3 uSoap, uSuds;
    vec4 look(vec2 p, vec2 q, float into, float heat, float t) {
      vec2 fold = vec2(noise(q * 1.9 + t * 0.2), noise(q * 1.9 + 5.0 - t * 0.17));
      float thick = noise(q * 1.7 + fold * 2.6) * 2.3 + length(p) * 0.8 + dot(cameraPosition.xz, vec2(1.3, 2.1)) + t * 0.05;
      vec3 rainbow = 0.5 + 0.5 * cos(6.2832 * (thick + vec3(0.0, 0.33, 0.67)));
      vec2 sky = q * 1.3 + 0.37 + (fold - 0.5) * 0.9 + cameraPosition.xz * 3.0;
      float shine = smoothstep(0.6, 0.82, noise(sky * vec2(1.6, 3.2))), brim = smoothstep(0.0, 0.03, into) * (1.0 - smoothstep(0.05, 0.13, into));
      vec3 col = mix(uSoap * 0.55, rainbow * rainbow, 0.5) + vec3(0.75) * shine + uSoap * brim * 0.9;
      float suds = 0.0, glint = 0.0;                                                     // two sizes of them, crowded where it ends
      for (int i = 0; i < 2; i++) {
        float n = i == 0 ? 5.0 : 9.0; vec2 g = q * n, c = floor(g); float own = hash(c + 3.0), r = 0.26 + 0.2 * own;
        vec2 d = fract(g) - 0.5 - (vec2(hash(c), hash(c + 9.0)) - 0.5) * (0.96 - 2.0 * r); float l = length(d) / r, on = step(own, 0.85 - 2.0 * into) * step(0.06, into) * step(l, 1.0);
        suds = max(suds, on * (0.25 + 0.75 * smoothstep(0.45, 0.95, l))); glint = max(glint, on * (1.0 - smoothstep(0.1, 0.28, length(d / r - vec2(-0.35, -0.4)))));
      }
      col = mix(col, uSuds, suds) + vec3(0.6) * glint;
      float al = 0.3 + 0.3 * shine + 0.3 * brim + 0.12 * rainbow.g;
      return vec4(col, clamp(max(al, max(suds * 0.85, glint)), 0.0, 0.95) * smoothstep(0.0, 0.02, into));
    }`,
});

// One shell of piped cream, as a star nozzle leaves it: ridged, fat where it was pushed out, thinner to its tail, which is closed; the next one lies over that.
// It stands on y = 0, 2 tall and 2 wide, from z = 0 to 1; its scale is (half its width, half its height, its length)
export function shellGeometry(ridges = 9, rows = 12) {
  const P = [], ix = [], cols = ridges * 4;
  for (let j = 0; j <= rows; j++) {
    const z = j / rows, fat = j === rows ? 0 : Math.sqrt(Math.max(0, 1 - ((z - 0.42) / (z < 0.42 ? 0.42 : 0.86)) ** 2)), peak = Math.exp(-(((z - 0.34) / 0.2) ** 2));
    for (let i = 0; i <= cols; i++) {
      const a = (i / cols) * 2 * Math.PI, groove = 0.5 + 0.5 * Math.cos(ridges * a + z * 5), r = fat * (0.68 + 0.32 * groove);
      P.push(Math.sin(a) * r, Math.max(0, 0.8 - Math.cos(a) * r * (0.82 + 0.3 * peak * (Math.cos(a) < 0 ? 1 : 0))) , z);
      if (i < cols && j < rows) { const k = j * (cols + 1) + i, n = k + cols + 1; ix.push(k, n, k + 1, k + 1, n, n + 1); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(ix); g.computeVertexNormals();
  return g;
}

// Cream: soft light sunk into it, dusk in its grooves, and the Whipper's violet burning where it meets the floor. Its fade and tint come per piece
export function cream() {
  const m = new THREE.ShaderMaterial({
    name: 'piped cream', side: THREE.DoubleSide, forceSinglePass: true, transparent: true, toneMapped: false,
    uniforms: { uShade: look('cream-shade', '#8a78b4'), uHot: linear(hostile('whipper')) },
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      #ifdef USE_INSTANCING
      attribute float instanceOpacity;
      #endif
      varying vec3 vN, vAt, vTint; varying float vUp, vOp;
      void main() {
        mat4 world = modelMatrix; vOp = 1.0; vTint = vec3(1.0);
        #ifdef USE_INSTANCING
        world *= instanceMatrix; vOp = instanceOpacity;
        #endif
        #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
        #endif
        vec3 size = vec3(length(world[0].xyz), length(world[1].xyz), length(world[2].xyz));
        vec4 at = world * vec4(position, 1.0); vAt = at.xyz; vUp = position.y; vN = mat3(world) * (normal / max(size * size, vec3(1e-9)));
        gl_Position = projectionMatrix * viewMatrix * at;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uShade, uHot;
      varying vec3 vN, vAt, vTint; varying float vUp, vOp;
      void main() {
        #include <logdepthbuf_fragment>
        vec3 n = normalize(vN), v = normalize(cameraPosition - vAt); if (dot(n, v) < 0.0) n = -n;
        float sun = 0.5 + 0.5 * dot(n, normalize(vec3(-0.55, 0.62, -0.4))), foot = 1.0 - smoothstep(0.0, 0.75, vUp);
        vec3 col = mix(uShade, vTint, smoothstep(0.35, 0.95, sun)) * (0.6 + 0.4 * smoothstep(0.1, 1.5, vUp));
        col += vec3(0.16) * pow(max(0.0, dot(reflect(-v, n), normalize(vec3(-0.55, 0.62, -0.4)))), 14.0) + uHot * foot * 1.7;
        gl_FragColor = vec4(col, vOp);
        #include <colorspace_fragment>
      }`,
  });
  m.userData.perInstance = true;
  return m;
}
