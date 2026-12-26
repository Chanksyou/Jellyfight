// The low waves you jump: the Mug's stirred coffee, the Alligator's tail slam rolling through the bed, the Singing
// Bowl's rim ring and the Clog's last pinball slam. One mesh and one shader for them all (KINDS below picks the look).
// A crest stands on the floor from its outer edge `r` in to `r - band`, up to about `h`: where it's drawn is where it
// hits. Its spray is in the same draw, moved by the shader. Looks only: the owner moves it and decides the hit.
//
//   const w = new RollWave(); w.start('mug', { band, reach, speed, box }); each frame w.roll(r, h, fade, dt, back)
//   box: { min, max } of what it runs along: past its edge the wave spills over and is gone (sound goes on, faint)
import * as THREE from 'three';
import { LOOK } from './look.js';
import { hostile } from './vfx.js';
import { juice } from './juice.js';

// what each is made of. curl: how far its lip hangs forward; grain: how fine its detail is (a m); rough: how uneven its
// crest is (a part of its height); drop: its spray's size (m); toss: how fast that is thrown up (m/s); fall: its gravity (m/s2)
const KINDS = {
  mug: { wet: 1, curl: 1, grain: 70, rough: 0.15, drop: 0.0045, toss: 0.5, fall: 3.2 },                      // hot coffee, breaking
  croc: { soft: 1, curl: 0.25, grain: 26, rough: 0.15, drop: 0.034, toss: 0.12, fall: 0.18 },                  // the bedding humped up, dust and fluff off it
  bowl: { sound: 1, curl: 0, grain: 60, rough: 0.07, drop: 0.0035, toss: 0.16, fall: 0 },                     // the note itself, shivering the cushion
  clog: { wet: 1, foul: 1, curl: 0.8, grain: 55, rough: 0.15, drop: 0.0042, toss: 0.36, fall: 3.2 },           // foul tub water with scum and hair in it
};
const ROUND = 180, SPRAY = 150;
// its section, front foot to tail foot: how far behind its front (a part of the band) with a breaking lip, and as a plain hump; how high
const SECTION = [[0.1, 0.05, -0.25], [0.12, 0.08, 0.03], [0.24, 0.12, 0.25], [0.26, 0.18, 0.52], [0.17, 0.25, 0.78], [0.04, 0.32, 0.9], [0.1, 0.4, 1], [0.22, 0.5, 0.96], [0.38, 0.62, 0.78], [0.55, 0.74, 0.5], [0.74, 0.86, 0.24], [1, 1, 0.02], [1, 1, -0.25]];

let shape = null;
function geometry() {
  if (shape) return shape;
  const pos = [], part = [], slope = [], index = [], rows = SECTION.length;
  for (let i = 0; i <= ROUND; i++) {                      // its shadow on the floor, both sides of it
    const a = i / ROUND * Math.PI * 2;
    for (let k = 0; k < 5; k++) {
      pos.push(Math.cos(a), 0, Math.sin(a)); part.push(k / 4, 0, 0, -2); slope.push(0, 0, 0);
      if (i < ROUND && k < 4) { const n = i * 5 + k; index.push(n, n + 1, n + 5, n + 1, n + 6, n + 5); }
    }
  }
  const first = pos.length / 3;
  for (let i = 0; i <= ROUND; i++) {
    const a = i / ROUND * Math.PI * 2;
    SECTION.forEach(([curled, plain, y], k) => {
      const A = SECTION[Math.max(0, k - 1)], B = SECTION[Math.min(rows - 1, k + 1)];
      pos.push(Math.cos(a), y, Math.sin(a)); part.push(curled, plain, k / (rows - 1), -1); slope.push(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
      if (i < ROUND && k < rows - 1) { const n = first + i * rows + k; index.push(n, n + 1, n + rows, n + 1, n + rows + 1, n + rows); }
    });
  }
  for (let i = 0; i < SPRAY; i++) {
    const n = pos.length / 3, a = i * 2.39996;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(Math.cos(a), 0.5, Math.sin(a)); part.push(u, v, 0, (i * 0.7548777) % 1); slope.push(0, 0, 0); }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  shape = new THREE.BufferGeometry().setIndex(index);
  shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  shape.setAttribute('part', new THREE.Float32BufferAttribute(part, 4));
  shape.setAttribute('slope', new THREE.Float32BufferAttribute(slope, 3));
  return shape;
}

const NOISE = /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

const material = () => new THREE.ShaderMaterial({
  uniforms: {
    uTime: { value: 0 }, uFade: { value: 1 }, uBand: { value: 0.04 }, uReach: { value: 0.3 }, uSpeed: { value: 0.5 }, uBack: { value: 0 }, uR: { value: 0.1 }, uSeed: { value: 0 }, uSpray: { value: 1 },
    uIs: { value: new THREE.Vector4() },      // wet, soft, sound, foul
    uCrest: { value: new THREE.Vector3() },   // curl, grain, rough
    uDrop: { value: new THREE.Vector3() },    // size, toss, fall
    uBox: { value: new THREE.Vector4() },     // min x, min z, max x, max z
    uLip: { value: new THREE.Color() }, uDeep: { value: new THREE.Color() }, uThin: { value: new THREE.Color() }, uFoam: { value: new THREE.Color() },
  },
  vertexShader: /* glsl */`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    attribute vec4 part; attribute vec3 slope;
    uniform float uTime, uBand, uReach, uSpeed, uBack, uSeed; uniform vec3 uCrest, uDrop; uniform vec4 uBox, uIs;
    varying vec3 vN, vW; varying vec2 vDir, vBit; varying vec4 vAt;   // vAt: how far round its section (0 front foot, 1 tail), how high (0..1), past the edge (m), a bit of spray's age (-1: the wave, -2: its shadow)
    ${NOISE}
    void main() {
      float r = length(modelMatrix[0].xyz), h = length(modelMatrix[1].xyz), band = min(uBand, r);
      vec2 dir = position.xz, on = dir * uReach * uCrest.y;
      float swell = smoothstep(0.2, 0.8, noise(on * 0.16 + uSeed) * 0.6 + noise(on * 0.42 - uSeed + uTime * 0.7) * 0.4);   // some of it stands taller, and no two waves alike
      float tall = 1.0 - uCrest.z * swell, back, y;
      if (uIs.z > 0.5) tall = 1.0 - uCrest.z * (0.5 + 0.5 * sin(atan(dir.y, dir.x) * 18.0) * cos(uTime * 38.0));   // a note's edge stands and shakes like a string
      vDir = dir; vBit = part.xy; vN = vec3(0.0, 1.0, 0.0); vAt = vec4(part.z, max(0.0, position.y), 0.0, -1.0);
      float eaten = uBand * 0.3 * noise(on * (0.55 - 0.37 * uIs.y) - uSeed) * (1.0 - uIs.z);           // its front is broken: eaten in, never past where it hits
      if (part.w < -1.5) {
        back = mix(-h * 1.1 * (1.0 - 0.6 * uIs.z) - 0.004, band * (1.0 + 1.6 * uIs.x + 1.2 * uIs.z) + h * (1.1 - 0.9 * uIs.z), part.x); y = 0.0; vAt = vec4(back / band, 0.0, 0.0, -2.0);
      } else if (part.w < 0.0) {
        float lean = uCrest.x * (0.55 + 0.45 * swell);
        back = mix(part.y, part.x, lean) * band; back += eaten * (1.0 - back / band); y = position.y * tall;
        vec2 run = vec2(mix(slope.y, slope.x, lean) * band, slope.z * h);   // along its skin, so its normal is square to that
        float out_ = mix(1.0, -1.0, uBack);
        vN = normalize(vec3(dir.x * run.y * out_, run.x + 1e-5, dir.y * run.y * out_));
      } else {                                                                // spray: thrown off the crest, left behind as the wave runs on
        float life = mix(0.32, 1.1, uIs.y + uIs.z * 0.6), turn = uTime / life + part.w, age = fract(turn), k = floor(turn), s = age * life;
        float a = hash(vec2(part.w * 91.0, k)), b = hash(vec2(k, part.w * 57.0));
        dir = normalize(dir + (a - 0.5) * 0.12 * vec2(-dir.y, dir.x)); vDir = dir; vAt = vec4(b, a, 0.0, age);
        back = eaten + band * 0.25 + s * uSpeed * (0.25 + 0.75 * b) * (1.0 - 0.6 * uIs.y);
        y = tall * (uIs.y > 0.5 ? 0.35 : 0.8) + (uDrop.y * (0.35 + 0.65 * a) * s - 0.5 * uDrop.z * s * s) / h;
      }
      float edge = mix(r - back, r - band + back, uBack);
      vec4 w = modelMatrix * vec4(dir.x * edge / r, y, dir.y * edge / r, 1.0);
      vec2 past = max(max(uBox.xy - w.xz, w.xz - uBox.zw), 0.0); vAt.z = max(past.x, past.y);
      w.y -= vAt.z * (0.6 + 14.0 * vAt.z) * (1.0 - uIs.z);                    // it spills over the edge of what it runs along
      vec4 v = viewMatrix * w;
      if (part.w >= 0.0) {
        float size = uDrop.x * (0.45 + 0.9 * vAt.x * vAt.x) * (uIs.y > 0.5 ? 0.6 + 0.9 * vAt.w : 1.0 - 0.5 * vAt.w);
        v.xy += part.xy * size * vec2(1.0, 1.0 + 0.5 * uIs.x * (1.0 - vAt.w));
      }
      vW = w.xyz;
      gl_Position = projectionMatrix * v;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    #include <logdepthbuf_pars_fragment>
    uniform float uTime, uFade, uBand, uReach, uSeed, uSpray, uR; uniform vec3 uCrest, uLip, uDeep, uThin, uFoam; uniform vec4 uIs;
    varying vec3 vN, vW; varying vec2 vDir, vBit; varying vec4 vAt;
    ${NOISE}
    void main() {
      #include <logdepthbuf_fragment>
      float over = 1.0 - smoothstep(0.0, 0.04, vAt.z), a; vec3 col, V = normalize(cameraPosition - vW), sun = normalize(vec3(-0.6, 0.62, -0.5));
      if (vAt.w < -1.5) {                                                     // its shadow: longer away from the light
        float away = dot(vDir, normalize(vec2(0.6, 0.5))), across = vBit.x * 2.0 - 1.0;
        a = (1.0 - smoothstep(0.1, 1.0, abs(across))) * (0.42 + 0.3 * away * sign(-across)) * uFade * over;
        col = vec3(0.0);
        if (uIs.x > 0.5) {                                                    // liquid leaves the floor wet, and what foam it drops tears into lace as it thins
          vec2 q = vDir * (uReach + (vAt.x - 1.0) * uBand * uReach / uR) * uCrest.y * 0.8 + uSeed; float n = noise(q) * 0.6 + noise(q * 2.3 + 5.0) * 0.4;
          float wash = smoothstep(0.7, 1.0, vAt.x) * (1.0 - smoothstep(1.2, 2.6, vAt.x + n * 0.7)), lace = smoothstep(0.1, 0.02, abs(n - 0.5)) * wash;
          a = max(a, wash * (0.5 + 0.4 * lace) * uFade * over); col = mix(uDeep, uFoam, lace * 0.55) * wash;
        } else if (uIs.z > 0.5) {                                             // a note shakes what it crosses into fine ripples, dying away behind it
          float ripple = 0.5 + 0.5 * cos(vAt.x * 9.0 + uTime * 40.0); col = uDeep * ripple; a *= 0.8;
        }
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor.rgb *= a; return;
      }
      if (vAt.w >= 0.0) {                                                     // a bit of spray
        float d = length(vBit), gone = 1.0 - smoothstep(0.55, 1.0, vAt.w);
        if (uIs.y > 0.5) {                                                    // a puff of dust, or now and then a tuft of fluff
          float lump = noise(vBit * 2.2 + vAt.xy * 40.0) * 0.6 + noise(vBit * 5.0 - vAt.yx * 30.0) * 0.4, tuft = step(0.8, vAt.y);
          a = smoothstep(1.0, 0.1, d + lump * 0.7) * mix(0.5, 0.95, tuft) * gone * smoothstep(0.0, 0.15, vAt.w);
          a *= mix(1.0, smoothstep(0.62, 0.4, d + lump * 0.25), tuft);
          col = mix(uThin, uFoam, lump);
        } else {
          a = smoothstep(1.0, 0.7, d) * gone;
          col = mix(mix(uDeep, uThin, 0.35 + 0.65 * d * d), uLip, step(0.72, vAt.y) * 0.8 + uIs.z * 0.9) + vec3(0.4) * smoothstep(0.35, 0.1, length(vBit - vec2(-0.3, 0.35)));
          a *= mix(1.0, 0.7, uIs.z);
        }
        a *= uSpray;
      } else {
        float s = vAt.x, y = vAt.y, grain = uCrest.y;
        vec2 p = vDir * (uReach + s * uBand * 2.2 * uReach / uR) * grain + uSeed, flow = vDir * uTime * grain * 0.05;   // its skin runs up its face and over
        float big = noise(p * 0.33 + flow), mid = noise(p + flow * 1.6), fine = noise(p * 2.7 + flow * 2.4);
        float rag = big * 0.5 + mid * 0.33 + fine * 0.17, feet = smoothstep(0.0, 0.16, y + (rag - 0.5) * 0.14);
        vec3 N = normalize(normalize(vN) + vec3(mid - big, 0.0, fine - mid) * (1.3 - 0.95 * uIs.y));
        if (dot(vN, V) < -0.02) discard;                                       // its far side: unsorted, it would show through in teeth
        float rim = pow(max(0.0, 1.0 - abs(dot(N, V))), 2.0), lit = 0.5 + 0.5 * dot(N, sun);
        float top = smoothstep(0.7, 0.98, y), front = 1.0 - smoothstep(0.42, 0.56, s);
        if (uIs.x > 0.5) {                                                    // liquid: dark where it's deep, lit through where it's thin, foam torn along its back
          float glint = pow(max(0.0, dot(reflect(-V, N), normalize(vec3(0.3, 0.9, -0.25)))), 26.0) + 0.6 * pow(max(0.0, dot(reflect(-V, N), normalize(vec3(-0.5, 0.7, 0.4)))), 40.0);
          float foam = smoothstep(0.52, 0.72, rag + top * 0.2 - 0.12 * front) * (0.35 + 0.65 * smoothstep(0.15, 0.8, y));
          float thin = clamp(rim * 0.7 + top * 0.6 + front * y * 0.4, 0.0, 1.0);
          col = mix(uDeep, uThin, thin * (0.6 + 0.4 * mid)) * (0.55 + 0.6 * lit);
          col = mix(col, uFoam * (0.5 + 0.6 * lit), foam * 0.8);
          float hair = uIs.w * smoothstep(0.045, 0.0, abs(noise(vec2(p.x + p.y, p.x - p.y) * vec2(0.22, 0.5)) - 0.5)) * step(0.45, big);
          col = mix(col, uDeep * 0.25, hair * 0.9);
          col += vec3(1.0, 0.9, 0.75) * glint * 0.4;
          col = mix(col, uLip, 0.35 * front * y);
          a = (0.72 + 0.3 * thin + 0.3 * foam) * feet;
        } else if (uIs.y > 0.5) {                                             // the bedding itself, humped, its dust boiling off
          float weave = 0.9 + 0.1 * noise(vW.xz * vec2(900.0, 300.0));
          col = mix(uDeep, uThin, lit * lit) * weave;
          float dust = smoothstep(0.45, 0.95, big * 0.75 + mid * 0.25 + y * 0.22);
          col = mix(col, uFoam * (0.3 + 0.7 * lit), dust * 0.55); col = mix(col, uLip, 0.4 * front * y);
          a = (0.72 + 0.2 * dust) * feet;
        } else {                                                              // sound: air shivering like heat over a rippling cushion
          float string = 0.5 + 0.5 * cos(6.2832 * (y * 3.0 + big * 0.3 - uTime * 2.5)), low = 1.0 - smoothstep(0.0, 0.35, y);
          col = mix(uThin, uLip, 0.3 + 0.7 * low);
          a = (0.05 + 0.16 * string * string + 0.4 * low * low + 0.14 * rim + 0.12 * top) * smoothstep(-0.2, 0.05, y);
        }
        // its lip: the hot broken line you jump over
        float lip = smoothstep(0.1, 0.0, (abs(s - 0.46) - 0.02 * mid) * clamp(uBand / 0.045, 0.45, 1.0)) * max(uIs.z, smoothstep(0.25, 0.45, rag + 0.05));
        col = mix(col, uLip, clamp(lip * 0.95, 0.0, 1.0)); a = max(a, lip);
      }
      a = clamp(a, 0.0, 1.0) * uFade * mix(over, 1.0, 0.6 * uIs.z);             // (sound goes on through the air, faint: you see where the echo waits)
      if (a < 0.004) discard;
      gl_FragColor = vec4(col, a);
      #include <tonemapping_fragment>
        #include <colorspace_fragment>
      gl_FragColor.rgb *= a;
    }`,
  transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
});

let made = 0;
export class RollWave extends THREE.Mesh {
  constructor() { super(geometry(), material()); this.renderOrder = 3; this.frustumCulled = false; }

  start(kind, { band, reach, speed, box }) {
    const K = KINDS[kind], u = this.material.uniforms, c = (part, or) => LOOK.color(`wave-${kind}-${part}`, or);
    u.uTime.value = 0; u.uSeed.value = (++made % 32) * 7.3; u.uBand.value = band; u.uReach.value = reach; u.uSpeed.value = speed;
    u.uIs.value.set(K.wet || 0, K.soft || 0, K.sound || 0, K.foul || 0);
    u.uCrest.value.set(K.curl, K.grain, K.rough); u.uDrop.value.set(K.drop, K.toss, K.fall);
    u.uBox.value.set(box.min[0], box.min[2], box.max[0], box.max[2]);
    u.uDeep.value.set(c('deep', '#201008')); u.uThin.value.set(c('thin', '#7a4418')); u.uFoam.value.set(c('foam', '#c8a070')); u.uLip.value.copy(hostile(kind));
    for (const k of ['uLip', 'uDeep', 'uThin', 'uFoam']) u[k].value.convertSRGBToLinear();   // (the game takes colours as written: unconverted, a hot orange goes mustard)
    u.uLip.value.multiplyScalar(LOOK.num('wave-lip-glow', 1.6));
    return this;
  }

  // its outer edge at r (m), up to h; fade: 1 whole, 0 gone; back: it rolls inward, its inner edge the front
  roll(r, h, fade, dt, back = false) {
    const u = this.material.uniforms;
    this.scale.set(r, h, r);
    if (!juice.calm) u.uTime.value += dt;
    u.uSpray.value = juice.calm ? 0 : 1;   // (Reduce effects: no spray, its skin still; it only rolls)
    u.uFade.value = this.material.opacity = fade; u.uBack.value = back ? 1 : 0; u.uR.value = r;
  }
}
