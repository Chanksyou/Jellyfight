// Where the jelly comes down in the new world: a thin sheet of water thrown out from under it. It spreads with a raised rim, flings spatter
// past its edge, shines under the moon and the jelly's own light, sinks into the ground and leaves it damp, and dries from the edge in.
// It hurts nobody, never glows by itself, and lies under every Warning (ground-look.js). Into water it leaves no mark: the land's ripples tell that.
// One draw for the marks on the land, one for the drops and one for each of the two latest on a stone or a root, laid over its shape;
// none while nothing is wet. main.js makes it (fx.landing); the apartment keeps fx.splat.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { batcher } from './batch.js';
import { drape, ground, groundMaterial, shell } from './ground-look.js';
import { hills } from './vfx.js';

const MOST = 6, STONES = 2, DROPS = 36, LIES = 0.01;   // marks and drops at once; m off the land that is still on it (ground-look.js reads it the same way)
const UP = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3();

// extra (or uAge, for one that draws itself): its age, s. The light is the land's own (jungle-shader.js): the moon, the sky, and the jelly wherever it has got to
const water = (U, secs) => groundMaterial({
  ragged: 0, level: 0.06,
  uniforms: {
    uJ: U.uJ, uJellyColor: U.uJellyColor, uJellyLight: U.uJellyLight, uMoon: U.uMoon, uMoonDir: U.uMoonDir, uSky: U.uSky, uNight: U.uNight,
    uAge: { value: 0 }, uMap: { value: new THREE.Vector2(hills.scale, hills.offset) }, uDamp: { value: new THREE.Color(LOOK.color('landing-damp', '#070b0a')) },
    uHow: { value: new THREE.Vector3(secs, LOOK.num('landing-damp-opacity', 0.5), LOOK.num('landing-shine', 1)) },
  },
  look: /* glsl */`
    uniform vec3 uJ, uJellyColor, uMoon, uMoonDir, uSky, uDamp, uHow; uniform vec2 uMap; uniform float uAge, uJellyLight, uNight;
    // how deep the water stands at p: the sheet, its lobes never the same twice, and the spatter flung out past it (longest the way it flew)
    float deep(vec2 p, float age) {
      float s = floor(vSeed); p += 0.16 * (vec2(noise(p * 3.5 + s), noise(p * 3.5 + s + 40.0)) - 0.5); float d = length(p); vec2 way = p / max(d, 1e-4);
      float out_ = 1.0 - exp(-age * 16.0), lobe = noise(way * 1.5 + s), finger = noise(way * 3.1 + s * 1.3);
      float edge = (0.27 + 0.3 * lobe + 0.15 * finger + 0.05 * noise(p * 8.0 + s)) * (0.45 + 0.55 * out_);
      float x = clamp((edge - d) / 0.15, 0.0, 1.0), h = x * (2.0 - x) * (0.24 + 0.14 * noise(p * 6.0 + s));
      h += 0.3 * exp(-age * 8.0) * smoothstep(0.16, 0.05, abs(edge - 0.07 - d)) * step(d, edge);       // (the rim it pushes ahead of it)
      vec2 g = p * 5.5, c = floor(g); float own = hash(c + s), size = 0.08 + 0.2 * own * own, far = length(c + 0.5) / 5.5; vec2 to = normalize(c + 0.5);
      vec2 f = g - c - 0.5 - (vec2(hash(c + s + 7.0), hash(c + s + 19.0)) - 0.5) * (1.0 - 3.1 * size); f = vec2(dot(f, to) / 1.5, dot(f, vec2(-to.y, to.x))) / size;
      return max(h, sqrt(max(0.0, 1.0 - dot(f, f))) * size * step(0.3 + 0.55 * far, hash(c + s + 31.0)) * smoothstep(0.9, 0.8, far) * smoothstep(0.05, 0.09, age - 0.14 * far));
    }
    vec4 look(vec2 p, vec2 q, float into, float age, float t) {
      const float D = 0.018; age += uAge; float h = deep(p, age); if (h <= 0.001) discard;
      vec3 n = normalize(vec3(h - deep(p + vec2(D, 0.0), age), D * 3.2, h - deep(p + vec2(0.0, D), age)));
      float soil = noise(q * 7.0), sunk = smoothstep(0.15, uHow.x * 0.62, age), dry = smoothstep(uHow.x * 0.35, uHow.x, age);
      float film = smoothstep(0.0, 0.07, h - sunk * (0.2 + 0.4 * soil)), damp = smoothstep(0.0, 0.05, h) * smoothstep(0.0, 0.35, 0.35 + h + 0.3 * soil - dry);
      vec3 at = vec3((vOn.x - uMap.y) / uMap.x, vOn.z, (vOn.y - uMap.y) / uMap.x), eye = normalize(cameraPosition - at), j = uJ + vec3(0.0, 0.05, 0.0) - at; float jj = dot(j, j);
      vec3 shine = mix(uMoon, vec3(dot(uMoon, vec3(0.3, 0.6, 0.1))), 0.65) * 0.6 * pow(max(0.0, dot(n, normalize(eye + uMoonDir))), 70.0)
        + uJellyColor * min(1.2, uJellyLight / (jj + 0.03)) * 0.8 * pow(max(0.0, dot(n, normalize(eye + j * inversesqrt(jj)))), 45.0)
        + uSky * mix(uNight, 1.0, 0.25) * (0.03 + 0.3 * pow(1.0 - max(0.0, dot(n, eye)), 4.0));
      float a = uHow.y * damp * (0.75 + 0.25 * film) * (0.8 + 0.4 * soil);
      return vec4(uDamp + min(shine, vec3(0.9)) * uHow.z * film / max(a, 0.05), a);
    }`,
});

export class LandingMarks {
  // land: the stage's world (APT.jungle)
  constructor(fx, world, land) {
    Object.assign(this, { fx, world, crawl: land.crawl, off: (x, z) => !!land.hollow?.has(x, z), wet: (x, z) => land.ripples.wetAt(x, z), marks: [], stones: [], drops: [] });
    this.secs = LOOK.num('landing-secs', 3.2);
    this.kind = ground(fx.scene, 'landing', () => water(land.uniforms, this.secs));
    for (let i = 0; i < STONES; i++) {   // (each its own shape, so each its own draw)
      const m = new THREE.Mesh(shell(), water(land.uniforms, this.secs)); m.userData.ownDraw = true; m.renderOrder = -2; m.visible = false;
      fx.scene.add(m); this.stones.push({ m, t: 0 });
    }
    this.dropGeo = new THREE.IcosahedronGeometry(1, 1);
    this.dropMat = new THREE.MeshStandardMaterial({ roughness: 0.15, transparent: true }); this.dropMat.userData.perInstance = true;
    this.tint = new THREE.Color(LOOK.color('landing-drop', '#6f9a9e'));
  }
  // it came down at `at`; k: how hard, 0..1; r: the jelly's radius, m
  land(at, k, r) {
    const y = this.crawl.land(at.x, at.z), onLand = !this.off(at.x, at.z) && Math.abs(at.y - y) < LIES;   // (the Boss's Hollow is off the land's map: laid over its own floor)
    this.throw(at, k, r);
    if (onLand && this.wet(at.x, at.z)) return;
    const size = r * (1.7 + 1.1 * k);
    if (onLand) this.mark(_v.copy(at).setY(y), size); else this.stone(at, size);
  }
  mark(at, size) {
    if (this.marks.length >= MOST) this.kind.lift(this.marks.shift().m);
    const m = this.kind.lay(at, size); m.userData.opacity = 1;
    this.marks.push({ m, t: 0 });
  }
  // on something that stands on the land: laid over its shape, and ending where it does
  stone(at, size) {
    const p = this.stones.reduce((a, b) => (!b.m.visible || (a.m.visible && b.t > a.t) ? b : a));
    p.t = p.m.material.uniforms.uAge.value = 0; p.m.position.copy(at); p.m.visible = true; drape(p.m, this.world, size);
  }
  // the drops it knocks out of itself: low and outward, each drawn out along its way while it is fast
  throw(at, k, r) {
    for (let n = Math.round(6 + 8 * k); n > 0; n--) {
      let d = this.drops.find((x) => !x.m.visible);
      if (!d) {
        if (this.drops.length >= DROPS) return;
        const m = new THREE.Mesh(this.dropGeo, this.dropMat); m.userData.color = this.tint; m.userData.opacity = 0.55;
        this.fx.scene.add(batcher.track(m)); this.drops.push(d = { m, v: new THREE.Vector3() });
      }
      const a = Math.random() * Math.PI * 2, out = (0.16 + 0.2 * k) * (0.5 + Math.random());
      d.size = r * (0.02 + 0.045 * Math.random() ** 2); d.m.visible = true;
      d.v.set(Math.cos(a) * out, (0.16 + 0.2 * k) * (0.5 + Math.random()), Math.sin(a) * out);
      d.m.position.set(at.x + Math.cos(a) * r * 0.6, at.y + r * 0.1, at.z + Math.sin(a) * r * 0.6); this.turn(d);
    }
  }
  turn(d) { const v = d.v.length(); d.m.quaternion.setFromUnitVectors(UP, _v.copy(d.v).divideScalar(v || 1)); d.m.scale.set(d.size, d.size * (1 + Math.min(1.6, v * 4)), d.size); }
  update(dt) {
    for (const p of this.marks) p.m.userData.extra = p.t += dt;
    while (this.marks.length && this.marks[0].t >= this.secs) this.kind.lift(this.marks.shift().m);
    for (const p of this.stones) if (p.m.visible) { p.m.material.uniforms.uAge.value = p.t += dt; p.m.visible = p.t < this.secs; }
    for (const d of this.drops) {
      if (!d.m.visible) continue;
      d.v.y -= 1.9 * dt; d.m.position.addScaledVector(d.v, dt); this.turn(d);
      if (d.v.y < 0 && d.m.position.y < this.crawl.at(d.m.position.x, d.m.position.z)) d.m.visible = false;   // (the spatter in the mark is where they come down)
    }
  }
  clear() { for (const p of this.marks) this.kind.lift(p.m); this.marks.length = 0; for (const p of this.stones) p.m.visible = false; for (const d of this.drops) d.m.visible = false; }
}
