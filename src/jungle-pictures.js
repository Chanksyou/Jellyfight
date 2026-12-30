// The jungle's plants a way off, as flat pictures (the Living Jungle, on a phone or on Medium). A plant a few dozen pixels tall doesn't need its
// hundreds of triangles: each kind is drawn once at load, four of it side by side, by its own shaders, and past `--jungle-picture-from` a plant is a
// square turned to the eye with one of those four on it. All of them, of every kind, are one mesh and one draw. The light on it (moon, mist, the jelly,
// what glows below, a pulse going by, a bug's corruption) is worked out where it stands, as for the plant itself. Meadow.fill (jungle-plants.js) says
// which plants are pictures and which are shapes; near the line one is both, the picture coming in over the shape, so nothing changes at once.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { SHARED, SOFT_EDGE, FOREST_AIR } from './jungle-shader.js';

const CELL = 96, ALIKE = 4, WIDE = 8;             // a picture's size (texels), how many of each kind, how many stand in a row
const UP = 0.44, ROOM = 1.4, BRIGHT = 3, GLOW = 0.5;   // how steeply they are looked down on (radians, as from the play camera); room for the biggest leaves; how bright they are drawn, and their own light
const FAR_UP = 50;                                // m over the land, where they stand to be drawn: nothing of it touches them
export const FROM = LOOK.num('jungle-picture-from', 1.3), BAND = 0.25;   // m from the eye: where the first are pictures, and over how far each comes in
const early = (seed) => 0.9 + 0.2 * ((seed * 11) % 1);   // (each at a distance of its own)

const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 0]), 1, 1); t.needsUpdate = true; return t; };

export class Pictures {
  // kinds: the Meadow's (name, kind, mesh, data) that may be pictures; most: how many plants there are of them all
  constructor(root, shared, kinds, most) {
    this.kinds = kinds; this.shared = shared; this.ready = false; this.n = 0;
    this.table = kinds.flatMap((K, i) => {
      // its own size at rest, from its shape: how far out and how high it goes
      const { position: P, aOpen: O } = K.mesh.geometry.attributes, k = Math.min(1, K.kind.open[0]); let out = 0, high = 0;
      for (let q = 0; q < P.count; q++) { const at = (j) => P.array[q * 3 + j] * (1 - k) + O.array[q * 3 + j] * k; out = Math.max(out, Math.hypot(at(0), at(2))); high = Math.max(high, at(1)); }
      K.picture = { i, half: out * ROOM, low: -out * ROOM * Math.sin(UP), top: high * 1.2 * Math.cos(UP) + out * Math.sin(UP), from: FROM };
      return [new THREE.Vector4(K.picture.half, K.picture.low, K.picture.top, K.kind.bend ?? 1), new THREE.Vector4(FROM, 1, 1, (i % (WIDE / ALIKE)) * ALIKE / WIDE)];
    });
    this.rows = Math.ceil(kinds.length * ALIKE / WIDE);
    const picture = () => { const t = new THREE.FramebufferTexture(WIDE * CELL, this.rows * CELL); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return t; };
    this.data = new THREE.InstancedInterleavedBuffer(new Float32Array(most * 8), 8).setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
    g.setAttribute('aRoot', new THREE.InterleavedBufferAttribute(this.data, 4, 0)); g.setAttribute('aTurn', new THREE.InterleavedBufferAttribute(this.data, 4, 4)); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'jungle plants far off', side: THREE.DoubleSide, ...SOFT_EDGE, defines: { KINDS: kinds.length * 2, ROWS: this.rows.toFixed(1) },
      uniforms: { ...shared, uKinds: { value: this.table }, uLook: { value: picture() }, uShine: { value: picture() } }, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    }));
    this.mesh.name = 'plants far off'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true;
    root.add(this.mesh);
  }

  // tall: the picture's height on the screen (pixels) over the view's: a big plant stays a shape until its picture would be as sharp
  reckon(tall) { for (const K of this.kinds) K.picture.from = this.table[K.picture.i * 2 + 1].x = Math.max(FROM, K.picture.half * K.kind.size[1] * tall / CELL * 0.8); }
  // how far off this one is a picture (from) and no longer a shape (from + BAND)
  from(K, seed) { return K.picture.from * early(seed); }

  // Draws them, at load: every kind in white light, then in none but its own. Its shaders are the ones it is drawn by in play, so nothing is built for it
  draw(renderer) {
    if (!this.watched) { this.watched = true; renderer.domElement.addEventListener('webglcontextrestored', () => { this.ready = false; }); }   // (a picture drawn here is lost with the graphics: gpu-recovery.js)
    this.ready = true;
    const U = this.shared, was = new Map(), set = (more) => { for (const [k, v] of Object.entries(more)) { if (!was.has(k)) was.set(k, U[k].value); U[k].value = v; } };
    const dark = new THREE.Color(0, 0, 0), none = flat(0, 0, 0), even = flat(128, 128, 128), row = new THREE.WebGLRenderTarget(ALIKE * CELL, CELL, { samples: 4, colorSpace: THREE.SRGBColorSpace });
    const { target, auto, alpha, color } = { target: renderer.getRenderTarget(), auto: renderer.autoClear, alpha: renderer.getClearAlpha(), color: renderer.getClearColor(new THREE.Color()) };
    const eye = new THREE.OrthographicCamera(), only = new THREE.Scene(), one = new THREE.Mesh(), to = new THREE.Vector2(); only.add(one); one.frustumCulled = false;
    set({ uWeave: none, uGlowMap: none, uPaint: none, uCast: even, uMoon: dark, uHazeK: 0, uMistK: 0, uJellyLight: 0, uJ: new THREE.Vector3(40, FAR_UP, 0), uWind: new THREE.Vector4(1, 0, 0, 1), uSigh: new THREE.Vector2(), uRain: new THREE.Vector4(1, 0, -1000, -1000) });
    renderer.autoClear = true; renderer.setClearColor(0, 0);
    try {
      for (const K of this.kinds) {
        const { i, half, low, top } = K.picture, a = K.data.array, held = a.slice(0, ALIKE * 8), n = K.mesh.geometry.instanceCount, far = K.far.clone();
        for (let q = 0; q < ALIKE; q++) a.set([(q - (ALIKE - 1) / 2) * 2 * half, FAR_UP, 0, 1, q * 2.4, 0, 0, (q + 0.5) / ALIKE], q * 8);
        K.data.clearUpdateRanges(); K.data.needsUpdate = true; K.far.set(1e4, 1e4); K.mesh.geometry.instanceCount = ALIKE;
        one.geometry = K.mesh.geometry; one.material = K.mesh.material;
        Object.assign(eye, { left: -ALIKE * half, right: ALIKE * half, bottom: low, top, near: 0.01, far: 6 }); eye.position.set(0, FAR_UP + 3 * Math.sin(UP), 3 * Math.cos(UP)); eye.lookAt(0, FAR_UP, 0); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
        to.set((i % (WIDE / ALIKE)) * ALIKE * CELL, Math.floor(i / (WIDE / ALIKE)) * CELL);
        for (const [light, own, into] of [[BRIGHT, 0, 'uLook'], [0, GLOW, 'uShine']]) {
          set({ uNight: light, uEmit: own }); renderer.setRenderTarget(row); renderer.render(only, eye); renderer.copyTextureToTexture(row.texture, this.mesh.material.uniforms[into].value, null, to);
        }
        a.set(held); K.data.needsUpdate = true; K.mesh.geometry.instanceCount = n; K.far.copy(far);
      }
    } finally {
      for (const [k, v] of was) U[k].value = v;
      renderer.setRenderTarget(target); renderer.autoClear = auto; renderer.setClearColor(color, alpha); row.dispose(); none.dispose(); even.dispose();
    }
  }
}

const VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aRoot;     // as a plant's own (LIVING_VERTEX): where it stands, how big
attribute vec4 aTurn;     // which kind, and (w) its own number
uniform vec4 uKinds[KINDS];   // two a kind: half its width, its foot and its top in the picture, how it bends; how far off it is a picture, where the last are gone (2), where in the picture its row starts
uniform sampler2D uPaint;
varying vec2 vOn;
varying vec3 vLight, vGlow, vV, vBelow;
varying vec4 vAir;        // haze, mist, how much of it has come in, how far gone in corruption
void main() {
  int k = int(aTurn.x + 0.5) * 2; vec4 K = uKinds[k], F = uKinds[k + 1]; float seed = aTurn.w, one = floor(seed * ${ALIKE}.0);
  vec3 to = cameraPosition - aRoot.xyz; float d = length(to), gone = mix(F.z, F.y, seed), size = aRoot.w * smoothstep(gone, gone * 0.82, d); to /= d;
  vec3 right = normalize(vec3(to.z, 0.0, -to.x)), up = cross(to, right), p = (right * position.x * K.x * (fract(seed * 53.0) < 0.5 ? -1.0 : 1.0) + up * mix(K.y, K.z, position.y)) * size;
  // the wind bows it from the foot
  float gust = wind(aRoot.xz); p.xz += position.y * position.y * K.w * uWind.xy * (0.003 * uWind.z + 0.022 * gust + 0.005 * gust * sin(uT * 1.6 + seed * 40.0));
  vec3 at = aRoot.xyz + p;
  at += (cameraPosition - at) * min(0.5, K.x * size * (1.0 - 0.8 * position.y) / d);   // (nearer along the line from the eye, so it is seen where it was: the leaves on this side of its foot stand before the ground)
  // the light on it: as LIVING_VERTEX and LIVING_FRAGMENT, for the whole plant at once, over the light it was drawn in
  vec4 w = texture2D(uWeave, onMap(aRoot.xz)), ground = texture2D(uGlowMap, onMap(aRoot.xz));
  float shade = smoothstep(0.22, 0.78, texture2D(uPaint, onMap(aRoot.xz)).g), char = 1.0 - 0.45 * w.b; vec3 sky = mix(uUnder, uSky, 0.75), j = uJ + vec3(0.0, 0.07, 0.0) - aRoot.xyz;
  vBelow = (ground.rgb * 1.6 + uPulse * w.r * 1.7 + uNectar * w.g * 0.35) * 0.75 * uEmit * char + uCorrupt * uBlight * w.b * w.b * 0.5;
  vec3 lit = sky * uNight * char * (1.0 - 0.42 * shade) + uMoon * canopy(aRoot.xz) * char * (1.0 - 0.9 * shade) * 0.75 + uJellyColor * uJellyLight / (dot(j, j) + uJellySoft.x) * 0.65 + vBelow;
  float bright = (0.78 + 0.44 * fract(seed * 7.3)) / (0.78 + 0.44 * fract((one + 0.5) / ${ALIKE}.0 * 7.3));
  vLight = lit / (sky * ${BRIGHT.toFixed(1)}) * bright * (1.0 - 0.22 * wetAt(aRoot.xz)) * texture2D(uCast, onMap(aRoot.xz)).rgb * 2.0;
  vGlow = vec3(uEmit / ${GLOW.toFixed(1)} * (1.0 + 4.0 * w.r * (1.0 - w.b) + 2.0 * w.g) * (1.0 - 0.8 * w.b));
  vOn = vec2(F.w + (one + position.x * 0.5 + 0.5) / ${WIDE}.0, (floor(aTurn.x * ${(ALIKE / WIDE).toFixed(2)} + 0.01) + position.y) / ROWS);
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  float from = F.x * (0.9 + 0.2 * fract(seed * 11.0)); vV = cameraPosition - at;
  vAir = vec4(hazeAt(d), mistAt(aRoot.xyz, max(0.0, p.y), ground.a), smoothstep(from, from + ${(BAND * 0.7).toFixed(3)}, d), 0.8 * w.b);
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${FOREST_AIR}
uniform sampler2D uLook, uShine;
uniform vec3 uMist; uniform vec2 uMistLit;
varying vec2 vOn;
varying vec3 vLight, vGlow, vV, vBelow;
varying vec4 vAir;
void main() {
  #include <logdepthbuf_fragment>
  vec4 look = texture2D(uLook, vOn); float solid = clamp((look.a - 0.36) / max(fwidth(look.a), 0.12) + 0.5, 0.0, 1.0);
  if (solid < 0.4 || vAir.z <= fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))))) discard;   // (it comes in a pixel here and a pixel there)
  vec3 tint = look.rgb / look.a; tint = mix(tint, vec3(dot(tint, vec3(0.33))) * vec3(0.7, 0.5, 0.5), vAir.w);
  vec3 col = tint * vLight + texture2D(uShine, vOn).rgb / look.a * vGlow;
  col = mix(col, uMist * uMistLit.x + vBelow * 1.4 * uMistLit.y, vAir.y);
  gl_FragColor = vec4(mix(col, forestAir(-vV), vAir.x), solid);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
