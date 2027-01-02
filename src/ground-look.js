// What an attack leaves lying on the ground (venom, coffee, blood, a crust of salt): the part they all share.
//
//   groundMaterial({ look, ... })   one shader for one kind of it. It lies on the open hills, has a ragged edge that never passes the
//                                   real reach, fades, and covers the floor, which a Warning (TeleMaterial) never does: the two can't be mistaken
//   ground(scene, name, make)       that kind's patches: lay(at, r, yaw) -> mesh, lift(mesh), tick(dt). One instanced draw a kind (batch.js), and one of
//                                   each kind for the page (`make` builds its material the first time): a new one for every fight would never be let go.
//                                   Forget a mesh once it's lifted, since it is laid again; tick a kind once a frame; lay one in the warm-up, or its shader stalls a phone
//   shell() + drape(mesh, world, r) a pool the jelly's own Treasures leave (ice, a glow, acid): the mesh's points are laid on whatever is under
//                                   them once, as it lands: the hills, a root, a stone, a rug. It ends at a table's edge or a cliff
//   follow(mesh, world, at, r, y)   the same for one that goes along with you or a bug (treasure-glow.js): laid a little wider than it is, and again as `at` nears the end of that
//
// Each patch: userData.color (its tint), .opacity (its fade), .extra (0..1, its heat, or whatever `look` makes of it).
import * as THREE from 'three';
import { batcher } from './batch.js';
import { juice } from './juice.js';
import { hills } from './vfx.js';
import { hitSpot } from './collision.js';

// look      GLSL: `vec4 look(vec2 p, vec2 q, float into, float heat, float t)`, the colour (linear) and how solid it is, at p. p: the patch, inside the unit circle;
//           q: p, moved so that no two patches are alike; into: how far inside its edge; heat: `extra`; t: seconds, still with Reduce effects.
//           It can call noise(vec2), hash(vec2), read vTint, and with `blisters` call blister(p): x their lit lip, y their dome, z their wet glint
// reach     GLSL: how far inside its shape p is, for one that isn't round (`p` as above): e.g. a wedge
// pars      GLSL before both of them: uniforms and helpers that `reach` needs too
// ragged    how far its edge is eaten in, as a part of its radius
// level     m above or below it that feet still touch it: on a slope it ends where they no longer do
export function groundMaterial({ look, reach, pars = '', uniforms = {}, ragged = 0.05, level = 0.02, blisters = false, order = -2 }) {
  const f = (x) => x.toFixed(4), defines = {}; if (hills.map) defines.HILLS = 1; if (blisters) defines.BLISTERS = 1;
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, ...uniforms, ...(hills.map && { uHills: { value: hills.map }, uHillsMap: { value: new THREE.Vector2(hills.scale, hills.offset) } }) },
    defines,
    vertexShader: /* glsl */`
      #include <common>
      #include <logdepthbuf_pars_vertex>
      #ifdef USE_INSTANCING
      attribute float instanceOpacity, instanceExtra;
      #endif
      uniform float uTime;
      varying vec2 vP; varying vec3 vTint; varying float vOp, vHeat, vSeed;
      #ifdef BLISTERS
      varying vec4 vBlister[4];
      float chance(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      #endif
      #ifdef HILLS
      varying float vLies; uniform sampler2D uHills; uniform vec2 uHillsMap; varying vec3 vOn;
      #endif
      void main() {
        vP = position.xz; vTint = vec3(1.0); vOp = 1.0; vHeat = 0.0;
        mat4 world = modelMatrix;
        #ifdef USE_INSTANCING
        world *= instanceMatrix; vOp = instanceOpacity; vHeat = instanceExtra;
        #endif
        #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
        #endif
        vSeed = floor(fract(world[3].x * 7.31 + world[3].z * 3.17) * 400.0) + 0.5;   // where it lies: no two alike
        #ifdef BLISTERS
        for (int i = 0; i < 4; i++) {   // where each is, how big, and how whole (0 once it has popped)
          float k = float(i), s = floor(vSeed), age = uTime * (0.32 + 0.05 * k) + k * 0.37, turn = floor(age); age -= turn;
          float an = 6.2832 * chance(vec2(k, turn + s)), far = 0.78 * sqrt(chance(vec2(turn, k + s)));
          vBlister[i] = vec4(far * cos(an), far * sin(an), max(0.01, (0.06 + 0.09 * chance(vec2(k, k + turn))) * sqrt(age)), 1.0 - smoothstep(0.86, 1.0, age));
        }
        #endif
        vec4 w = world * vec4(position, 1.0);
        #ifdef HILLS
        vOn = vec3(w.xz * uHillsMap.x + uHillsMap.y, world[3].y);
        vLies = step(abs(texture2D(uHills, world[3].xz * uHillsMap.x + uHillsMap.y).r - world[3].y), 0.01);   // on the land itself; on a trunk or a stone it stays flat and whole
        if (vLies > 0.5) w.y = max(w.y - ${f(level)}, texture2D(uHills, vOn.xy).r) + 0.003;
        #endif
        gl_Position = projectionMatrix * viewMatrix * w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: /* glsl */`
      #include <logdepthbuf_pars_fragment>
      uniform float uTime;
      varying vec2 vP; varying vec3 vTint; varying float vOp, vHeat, vSeed;
      #ifdef HILLS
      varying float vLies; uniform sampler2D uHills; varying vec3 vOn;
      #endif
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      #ifdef BLISTERS
      varying vec4 vBlister[4];
      vec3 blister(vec2 p) {
        vec3 o = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          vec4 b = vBlister[i]; vec2 c = (p - b.xy) / b.z; float d = length(c), shell = 1.0 - smoothstep(0.92, 1.06, d);
          o = max(o, b.w * vec3(shell * smoothstep(0.55, 0.97, d), shell, 1.0 - smoothstep(0.12, 0.26, length(c - vec2(-0.35, -0.4)))));
        }
        return o;
      }
      #endif
      ${pars}
      float reach(vec2 p) { return ${reach || '1.0 - length(p)'}; }
      ${look}
      void main() {
        #include <logdepthbuf_fragment>
        float seed = floor(vSeed);   // (whole: a hash of an uneven one would speckle)
        vec2 q = vP + seed;
        ${reach ? 'vec2 on = q * 2.0;' : 'vec2 on = vP / max(length(vP), 1e-5) + seed;'}   // where on its edge this is: round it, or for any other shape along it
        float into = reach(vP) - ${f(ragged)} * (0.6 * noise(on * 3.0 + uTime * 0.15) + 0.4 * noise(on * 11.0));   // only ever eaten in: never past the real reach
        #ifdef HILLS
        float dy = texture2D(uHills, vOn.xy).r - vOn.z, lean = length(vec2(dFdx(dy), dFdy(dy))), wide = length(fwidth(vP)), up = ${f(level)} * (1.0 - 0.3 * noise(q * 6.0)) - abs(dy);
        if (vLies > 0.5) into = min(into, up * wide / max(1e-6, lean));
        #endif
        if (into < 0.0) discard;
        gl_FragColor = look(vP, q, into, vHeat, uTime);
        gl_FragColor.a *= vOp;
        #include <colorspace_fragment>
        gl_FragColor.rgb *= gl_FragColor.a;
      }`,
    transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  m.userData.perInstance = m.userData.extra = true;
  m.userData.renderOrder = order;   // it covers what is under it, so it's drawn before everything see-through over it: a bug's shadow (-1), bubbles
  return m;
}

const SPOKES = 40, RINGS = 8;
// a round of points 1 m in radius, for `drape` (or for a shader that lays them on the hills)
export const shell = () => new THREE.RingGeometry(0, 1, SPOKES, RINGS).rotateX(-Math.PI / 2);

const LIFT = 0.0015, CLIMB = 0.025, STEP = 0.012, STEEP = 1.8;   // m: the most it runs up or down between two points, and in one place (a rug's edge, not a book's); more than STEP, and it lies on nothing steeper than `steep`
const DOWN = new THREE.Vector3(0, -1, 0), _o = new THREE.Vector3(), HIT = hitSpot(), D = new Float64Array(RINGS + 1), Y = new Float64Array(RINGS + 1);   // (a spoke's points: how far out, how high)
// Lay `mesh` (a `shell`, upright, its middle on the ground, in the scene or a group that isn't turned) on what is under it, `r` m out, and size it to r. Each spoke is
// followed out from the middle: over a slope, a bump, a low step; where the ground drops away or rises too steeply the rest of that spoke stays there, so nothing hangs in the air
// (steep: the most rise over run it lies on. A light falls on any slope; ice doesn't stand on a wall)
export function drape(mesh, world, r, steep = STEEP) {
  const g = mesh.geometry, attr = g.attributes.position, P = attr.array, row = SPOKES + 1, span = r / RINGS, most = Math.max(CLIMB, span * steep);
  const { x, y: top, z } = mesh.getWorldPosition(_o), up = most + 0.005;
  let dx = 0, dz = 0;
  const under = (d, y) => world.cast(_o.set(x + dx * d, y + up, z + dz * d), DOWN, 2 * up, null, false, HIT)?.point.y ?? null;   // the ground d m out, from where it was at y
  const mid = under(0, top) ?? top;
  D[0] = 0; Y[0] = mid;
  for (let i = 0; i < SPOKES; i++) {
    const a = i / SPOKES * Math.PI * 2; dx = Math.cos(a); dz = -Math.sin(a);
    let j = 1;
    for (; j <= RINGS; j++) {
      const from = D[j - 1], y = Y[j - 1], to = j * span, h = under(to, y);
      if (h === null || Math.abs(h - y) > STEP) {   // steep here: a slope, or a step? Close in on where it changes most
        let lo = from, yl = y, hi = to, yh = h;
        for (let k = 0; k < 4; k++) {
          const m = (lo + hi) / 2, ym = under(m, yl);
          if (ym !== null && (yh === null || Math.abs(ym - yl) <= Math.abs(yh - ym))) { lo = m; yl = ym; } else { hi = m; yh = ym; }
        }
        if (h === null || Math.abs(h - y) > most || yh === null || Math.abs(yh - yl) > steep * (hi - lo)) {   // it ends here, or a little before: where the ground starts to bend away (a table's rounded edge)
          const b = Math.max(0, j - 2), lean = b ? (Y[b] - Y[b - 1]) / (D[b] - D[b - 1]) : 0; let on = D[b], yo = Y[b], off = lo;
          for (let k = 0; k < 5; k++) {
            const m = k ? (on + off) / 2 : lo, ym = under(m, yo), far = m - D[b];
            if (ym !== null && Math.abs(ym - Y[b] - lean * far) < 0.002 + 0.05 * far) { on = m; yo = ym; if (!k) break; } else off = m;
          }
          for (let q = b + 1; q <= RINGS; q++) if (q >= j || D[q] > on) { D[q] = on; Y[q] = yo; }
          break;
        }
      }
      D[j] = to; Y[j] = h;
    }
    for (j = 0; j <= RINGS; j++) { const k = (j * row + i) * 3; P[k] = dx * D[j] / r; P[k + 1] = (Y[j] - mid) / r; P[k + 2] = dz * D[j] / r; }
  }
  for (let j = 0; j <= RINGS; j++) { const k = j * row * 3; P.copyWithin(k + SPOKES * 3, k, k + 3); }   // the last spoke is the first
  mesh.position.y += mid - top + LIFT; mesh.scale.setScalar(r);
  attr.needsUpdate = true; g.computeBoundingSphere();
}
// the height of a draped pool at (x, z), or null where it doesn't reach
export function poolAt(mesh, x, z) {
  const P = mesh.geometry.attributes.position.array, row = SPOKES + 1, r = mesh.scale.x, c = mesh.getWorldPosition(_o), dx = (x - c.x) / r, dz = (z - c.z) / r, d = Math.hypot(dx, dz);
  const i = (Math.round(Math.atan2(-dz, dx) / (Math.PI * 2) * SPOKES) + SPOKES) % SPOKES;
  for (let j = 1, was = 0; j <= RINGS; j++) {
    const k = (j * row + i) * 3, at = Math.hypot(P[k], P[k + 2]);
    if (d <= at + 1e-6) { const y = P[k - row * 3 + 1]; return c.y + r * (y + (P[k + 1] - y) * (at > was ? (d - was) / (at - was) : 0)); }
    was = at;
  }
  return null;
}

// does q (feet; `wide`: its radius) stand on a draped pool as it lies: up a slope with it, not over the edge it stops at? tall: how far above or below it still counts, m
export function onPool(mesh, q, wide = 0, tall = 0.05) {
  const c = mesh.getWorldPosition(_o), k = 1 - Math.min(1, wide / (Math.hypot(q.x - c.x, q.z - c.z) || 1)), y = poolAt(mesh, c.x + (q.x - c.x) * k, c.z + (q.z - c.z) * k);
  return y !== null && Math.abs(q.y - y) < tall;
}
const SPARE = 0.06;   // m wider than it is: how far it goes before it's laid again
// Keep a glow pool of radius r under `at`, on the ground there (y: its height). The laid mesh stays put and the round glow moves over it (uAt), so nearly every frame costs nothing
export function follow(mesh, world, at, r, y) {
  const c = mesh.position, u = mesh.material.uniforms, wide = mesh.scale.x, far = Math.hypot(at.x - c.x, at.z - c.z), on = poolAt(mesh, at.x, at.z);
  if (far + r > wide || wide > r + 3 * SPARE || ((far > 0.02 || Math.abs(y - mesh.userData.floor) > 0.01) && (on === null || Math.abs(on - y) > 0.01))) { c.set(at.x, mesh.userData.floor = y, at.z); drape(mesh, world, r + SPARE); }
  u.uGrow.value = r / mesh.scale.x; u.uAt.value.set(at.x - c.x, at.z - c.z).divideScalar(mesh.scale.x);
}

const KINDS = {};
export const ground = (scene, name, make) => (KINDS[name] ||= new Ground(scene, make()));

export class Ground {
  constructor(scene, mat) {
    Object.assign(this, { scene, mat, spare: [] });
    this.geo = (hills.map ? new THREE.RingGeometry(0, 1, 32, 6) : new THREE.CircleGeometry(1, 32)).rotateX(-Math.PI / 2);   // (ringed on open hills, so it lies on the bumps)
  }
  tick(dt) { if (!juice.calm) this.mat.uniforms.uTime.value += dt; }   // (Reduce effects: it lies still)
  lay(at, r, yaw = 0) {
    const m = this.spare.pop() || new THREE.Mesh(this.geo, this.mat), u = m.userData;
    m.position.copy(at).setY(at.y + 0.0012); m.rotation.y = yaw; m.scale.setScalar(r);
    (u.color ||= new THREE.Color()).set(1, 1, 1); u.opacity = u.extra = 0;
    this.scene.add(m); batcher.track(m);
    return m;
  }
  lift(m) { if (!m.parent) return; this.scene.remove(m); this.spare.push(m); }
}
