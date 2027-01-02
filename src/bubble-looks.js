// What an element bubble looks like in flight: each element treasure turns the bubble into its
// own projectile, so you can see what every shot will do before it lands.
//
//   fire       a white-hot fireball in a flickering orange flame, licking flames streaming back
//              and embers dropping off it
//   lightning  a ball of light with jagged arcs crackling around it (new ones every frame) and
//              sparks spitting off
//   ice        a spinning crystal shard pointed along its flight, a frosty trail and snow
//   acid       a wobbling green glob with a bubble rolling over it, dripping as it flies
//   wind       a crescent wind blade, flat and bowed forward, with a fainter one behind it and wisps
//              trailing off both tips (bubbles.js hits everything its arc passes through)
//   glitter    a hot pink orb shedding twinkling sparks in every colour
//   poison     the Poison jelly's blob: acid's wobbling glob in a cool green; it bursts in a sphere of gas
//              (poisonBurst) and Poisoned bugs bubble and drip green while it lasts (poisoned)
//
// Every mesh is drawn instanced (batch.js) and every glow is a GlowPoints particle (vfx.js);
// the lightning arcs share one line buffer. So a screen full of them is a handful of draw calls.
import * as THREE from 'three';
import * as fireLooks from './fire-looks.js';
import { batcher } from './batch.js';
import { juice } from './juice.js';
import { LOOK } from './look.js';

const Z = new THREE.Vector3(0, 0, 1);
const _t = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3();
const C = (hex) => new THREE.Color(hex);
const COL = {
  bolt: C(0xffe640), spark: C(0xfff8c0),
  frost: C(0x6ad0ff), snow: C(0xe8f8ff),
  acid: C(LOOK.color('acid-goo', '#28f08c')), drip: C(LOOK.color('acid-spot', '#1ce58a')), fume: C(LOOK.color('acid-fizz', '#a8ffd4')),
  wisp: [C(0xffffff), C(0xbfe6ff)],
  glitter: [C(0xff2ab0), C(0xffc81a), C(0x2ae0ff), C(0xb04aff), C(0x6aff6a)],
};
const STOKE = 6;     // fireBurn: steps from a flame's own colour to white-hot as Stoke ramps up
const SIZE = 1.3;    // element projectiles read a little bigger than a plain bubble
// The wind blade: an arc of radius R (in bubble radii) lying flat, bowed forward (+z), its middle at
// the projectile and its tips swept back. WIND_ARC is also how far to each side it hits (bubbles.js).
export const WIND_ARC = 2.6;
function crescent(R, tube) {
  const arc = Math.PI * 0.75;
  return new THREE.TorusGeometry(R, tube, 6, 28, arc).rotateZ(Math.PI / 2 - arc / 2).rotateX(Math.PI / 2).translate(0, 0, -R);
}

// The acid puddle's surface (bubbles.js puddles; one program, each puddle its own copy of the
// uniforms): a wobbly, irregular edge round a deep toxic middle and a bright rim, ripples and
// blisters moving over it; uFade fades it in and out, uDry shrinks and darkens it as it ends
export class AcidMaterial extends THREE.ShaderMaterial {
  constructor() {
    super({
      uniforms: {
        uTime: { value: 0 }, uSeed: { value: 0 }, uFade: { value: 1 }, uDry: { value: 0 },
        uDeep: { value: C(LOOK.color('acid-deep', '#067a4a')) }, uBright: { value: C(LOOK.color('acid-bright', '#5cff9e')) },
      },
      vertexShader: /* glsl */`
        #include <common>
        #include <logdepthbuf_pars_vertex>
        varying vec2 vP;
        void main() {
          vP = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        #include <logdepthbuf_pars_fragment>
        uniform float uTime, uSeed, uFade, uDry; uniform vec3 uDeep, uBright;
        varying vec2 vP;
        void main() {
          #include <logdepthbuf_fragment>
          float r = length(vP), a = atan(vP.y, vP.x), t = uTime;
          float edge = (0.84 + 0.07 * sin(a * 5.0 + uSeed) + 0.045 * sin(a * 9.0 - t * 1.3 + uSeed * 2.0) + 0.03 * sin(a * 14.0 + t * 2.1)) * (1.0 - uDry * 0.35);
          if (r > edge) discard;
          float k = r / edge;
          float ripple = 0.5 + 0.5 * sin(r * 26.0 - t * 4.0 + uSeed);
          float blister = 0.0;
          for (int i = 0; i < 5; i++) {
            float f = float(i);
            vec2 c = 0.55 * vec2(sin(uSeed * 3.1 + f * 2.3 + t * 0.35), cos(uSeed * 1.7 + f * 1.9 - t * 0.3));
            float grow = fract(t * 0.6 + f * 0.37);
            blister += smoothstep(0.035, 0.0, abs(length(vP - c) - grow * 0.2)) * (1.0 - grow);
          }
          vec3 col = mix(uDeep, uBright, clamp(smoothstep(0.55, 1.0, k) * 0.8 + ripple * 0.22 + blister * 1.2, 0.0, 1.0)) + uBright * blister * 0.35;
          col *= 1.0 - uDry * 0.45;
          float alpha = (0.5 + 0.4 * smoothstep(0.7, 1.0, k) + blister * 0.3) * uFade;
          gl_FragColor = vec4(col, alpha);
        }`,
      transparent: true, depthWrite: false, toneMapped: false,
    });
  }
}

// unlit (they're lights, not things); additive ones glow over whatever is behind
const lit = (hex, opacity = 1, add = false) => new THREE.MeshBasicMaterial({
  color: hex, transparent: opacity < 1 || add, opacity, depthWrite: !add && opacity >= 1, toneMapped: false,
  blending: add ? THREE.AdditiveBlending : THREE.NormalBlending,
});

export class BubbleLooks {
  constructor(scene, fx) {
    this.scene = scene;
    this.fx = fx;
    this.pools = {};
    this.windColor = C(LOOK.color('wind-core', '#d9f6ff'));
    this.fire = {
      core: C(LOOK.color('fire-core', '#fff6ce')), flame: C(LOOK.color('fire-flame', '#ffb632')),
      edge: C(LOOK.color('fire-edge', '#ff581f')), ember: C(LOOK.color('fire-ember', '#ffc566')),
      length: LOOK.num('fire-tail-length', 4.8), interval: LOOK.num('fire-trail-interval', 0.035),
      life: LOOK.num('fire-trail-life', 0.19), contactLife: LOOK.num('fire-contact-life', 0.11),
      contactScale: LOOK.num('fire-contact-scale', 3.2), emberLife: LOOK.num('fire-ember-life', 0.38),
      burnInterval: LOOK.num('fire-burn-interval', 0.12),
      sparks: LOOK.num('fire-contact-sparks', 12), sparkSpeed: LOOK.num('fire-spark-speed', 0.23),
      deathEmbers: LOOK.num('fire-death-embers', 18), deathLife: LOOK.num('fire-death-life', 0.75),
      ash: LOOK.color('fire-ash', '#382b28'),
      smoke: LOOK.color('fire-smoke', '#74655d'),
    };
    const F = this.fire;
    // Blue Flame: a Fire attack whose Burn is raised to fireBlueAt x or more (isBlue) has every flame in blue-white,
    // its own fireballs ('fireBlue', built and warmed with the rest: no shader to build mid-fight) and numbers too
    this.fireBlue = {
      ...F, core: C(LOOK.color('fire-blue-core', '#c4e8ff')), flame: C(LOOK.color('fire-blue-flame', '#4db8ff')),
      edge: C(LOOK.color('fire-blue-edge', '#1f6eff')), ember: C(LOOK.color('fire-blue-ember', '#8ce0ff')), text: LOOK.color('fire-blue-text', '#7fd4ff'),
    };
    this.fireBlueAt = LOOK.num('fire-blue-threshold', 1.8);
    this.burnGrow = { stack: LOOK.num('fire-stack-grow', 0.2), ramp: LOOK.num('fire-stoke-grow', 0.6) };   // fireBurn: how much bigger a flame is per Burn stack past the first, and at full Stoke
    // Stoke (burn-ramp): a burning bug's flame and embers in STOKE steps from their own colour to white-hot (glow
    // particles keep the colour they're given, so each step is its own colour, made once)
    const hot = C(LOOK.color('fire-stoke-hot', '#fff8d6'));
    for (const P of [F, this.fireBlue]) P.stoke = Array.from({ length: STOKE + 1 }, (_, k) => [P.flame.clone().lerp(hot, k / STOKE * 0.7), P.ember.clone().lerp(hot, k / STOKE)]);
    // Poison (content/look.css --poison-*): a cool friendly green, never the Clog's violet acid
    const PZ = this.pz = {
      blob: C(LOOK.color('poison-blob', '#4ff0a0')), bright: C(LOOK.color('poison-bright', '#c8ffe4')),
      deep: C(LOOK.color('poison-deep', '#12a866')), gas: C(LOOK.color('poison-gas', '#7dffc0')),
      every: LOOK.num('poison-drip-every', 0.2), burstLife: LOOK.num('poison-burst-life', 0.35),
    };
    // the Summoner Jelly's Signal Shot (content/look.css --signal-*): a slender light dart with a short ribbon behind it
    const SG = this.sig = {
      color: C(LOOK.color('signal-color', '#7fe0ff')), core: C(LOOK.color('signal-core', '#e6f8ff')), trail: C(LOOK.color('signal-trail', '#a98bff')),
      length: LOOK.num('signal-length', 2.8), trailLife: LOOK.num('signal-trail-life', 0.16),
    };
    // the Prism Jelly's Light Beam (content/look.css --prism-*; the beam itself is prism-beam.js): its gather, launch and contact
    this.prism = { color: C(LOOK.color('prism-color', '#a8f4ff')), core: C(LOOK.color('prism-core', '#ffffff')), violet: C(LOOK.color('prism-violet', '#b69cff')) };
    // the Plunder Jelly's Doubloon (content/look.css --plunder-*): a spinning coin, a sea-teal face in a pale gold rim
    const PL = this.plunder = {
      color: C(LOOK.color('plunder-color', '#4de0c8')), rim: C(LOOK.color('plunder-rim', '#ffe680')), core: C(LOOK.color('plunder-core', '#e8fff8')),
      trail: C(LOOK.color('plunder-trail', '#9ff0dc')), spin: LOOK.num('plunder-spin-speed', 26), trailLife: LOOK.num('plunder-trail-life', 0.14),
    };
    const coin = new THREE.CylinderGeometry(1, 1, 0.22, 18).rotateX(Math.PI / 2);   // its faces look along local z
    const ball = new THREE.IcosahedronGeometry(1, 2);
    const boil = (m, o) => (fx?.showcase ? fireLooks.churn(m, o) : m);
    const flake = new THREE.CircleGeometry(1, 6), crystal = new THREE.OctahedronGeometry(1, 0), iceMat = new THREE.MeshStandardMaterial({ color: 0xaee6ff, emissive: 0x1a8aff, emissiveIntensity: 1.3, roughness: 0.08, metalness: 0.3, flatShading: true });
    // Base at the hot core, tapered point trailing along local -z. No dynamic lights.
    const tongue = new THREE.ConeGeometry(1, 1, 7).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    const fireball = (P) => [
      [ball, boil(lit(P.core), 'core'), { name: 'core', s: [0.8, 0.8, 1.05] }],
      [ball, boil(lit(P.flame, 0.72, true), 'flame'), { name: 'flame', s: [1.05, 1.05, P.length * 0.45], at: [0, 0, -0.7] }],
      [tongue, boil(lit(P.edge, 0.4, true), 'edge'), { name: 'flame2', s: [1.45, 1.45, P.length * 1.4] }],
      [tongue, lit(P.core, 0.7, true), { name: 'tongue', s: [0.35, 0.35, P.length * 0.85], at: [0.45, 0.1, -0.2] }],
    ];
    // each element's parts: [geometry, material, { name, s: [x, y, z] scale, at: [x, y, z] }]
    // (local +z is the way it flies)
    this.parts = {
      // (on the pick screen's stage, fx.showcase, its surface boils and its flames tear: fire-looks.js)
      fire: fireball(F),
      fireBlue: fireball(this.fireBlue),
      lightning: [
        [ball, lit(0xfffbe0)],
        [ball, lit(0xffc800, 0.45), { name: 'halo', s: [1.6, 1.6, 1.6] }],
      ],
      ice: [
        [crystal, iceMat, { name: 'shard', s: [0.75, 0.75, 2.2] }],
        [crystal, lit(0xffffff), { name: 'core', s: [0.3, 0.3, 1.6] }],           // a white-hot heart inside it
        [crystal, iceMat, { name: 'chip1', s: [0.22, 0.22, 0.6] }],               // two chips of ice orbiting it
        [crystal, iceMat, { name: 'chip2', s: [0.18, 0.18, 0.5] }],
        [ball, lit(0x2a9aff, 0.12), { s: [1.1, 1.1, 2.0] }],   // a faint cold haze (the shard itself is what reads)
      ],
      acid: [
        [ball, lit(0x1ee07c), { name: 'blob' }],
        [ball, lit(0x00b468, 0.35), { s: [1.45, 1.45, 1.45] }],
        [ball, lit(0xa8ffd4), { name: 'bub', s: [0.36, 0.36, 0.36] }],
        [ball, lit(0x18c86c), { name: 'tail1', s: [0.62, 0.62, 0.8], at: [0, 0, -1.25] }],   // a sloshing tail
        [ball, lit(0x10a85a), { name: 'tail2', s: [0.38, 0.38, 0.55], at: [0, 0, -2.05] }],
      ],
      poison: [   // a darker core seen through a see-through wobbling body, a wet highlight on top
        [ball, lit(PZ.deep), { name: 'core', s: [0.66, 0.66, 0.66] }],
        [ball, lit(PZ.blob, 0.62), { name: 'blob' }],
        [ball, lit(PZ.bright), { name: 'bub', s: [0.24, 0.16, 0.24] }],
        [ball, lit(PZ.blob), { name: 'tail1', s: [0.62, 0.62, 0.8], at: [0, 0, -1.25] }],
        [ball, lit(PZ.deep), { name: 'tail2', s: [0.38, 0.38, 0.55], at: [0, 0, -2.05] }],
      ],
      wind: [
        [crescent(WIND_ARC, 0.32), lit(0xffffff, 0.85, true), { name: 'blade', s: [1, 0.35, 1] }],
        [crescent(WIND_ARC * 0.8, 0.22), lit(0xbfe8ff, 0.6, true), { name: 'blade2', s: [1, 0.3, 1], at: [0, 0, -1.1] }],
        [ball, lit(0xeef6ff, 0.6, true), { s: [0.6, 0.6, 0.6] }],
      ],
      signal: [
        [crystal, lit(SG.core), { name: 'dart', s: [0.42, 0.42, SG.length] }],
        [ball, lit(SG.color, 0.45, true), { name: 'halo', s: [1.1, 1.1, SG.length * 0.7] }],
        [tongue, lit(SG.trail, 0.5, true), { name: 'ribbon', s: [0.55, 0.55, SG.length * 1.4], at: [0, 0, -0.4] }],
      ],
      plunder: [   // a gold rim round a teal face, tumbling end over end as it flies (shape), a soft teal halo round it
        [coin, lit(PL.rim), { name: 'rim', s: [1.15, 1.15, 1] }],
        [coin, lit(PL.color), { name: 'face', s: [0.78, 0.78, 1.25] }],
        [ball, lit(PL.color, 0.35, true), { name: 'halo', s: [1.7, 1.7, 1.7] }],
      ],
      glitter: [
        // a clear bauble with a hot pink heart and glitter swirling round inside it
        [ball, lit(0xff2ab0), { name: 'heart', s: [0.55, 0.55, 0.55] }],
        [ball, lit(0xffd0f0, 0.22, true), { name: 'bauble', s: [1.25, 1.25, 1.25] }],
        [ball, lit(0xff4ac0, 0.35), { name: 'halo', s: [1.6, 1.6, 1.6] }],
        ...[0xffc81a, 0x2ae0ff, 0xb04aff, 0x6aff6a, 0xffffff, 0xff2ab0].map((c, k) => [flake, lit(c, 1, true), { name: 'f' + k, s: [0.24, 0.24, 0.24] }]),
      ],
    };
    // lightning arcs, all of them in one line buffer, rebuilt every frame
    const MAX = 96 * 5 * 2;
    this.arcPos = new Float32Array(MAX * 3);
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(this.arcPos, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.arcs = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xffe640, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.arcs.frustumCulled = false;
    this.arcs.renderOrder = 4;
    scene.add(this.arcs);
    this.arcN = 0;
    this.arcMax = MAX;
    // the lightning's chain bolts while they flicker (strike): pooled, at most BOLTS at once
    this.live = [];
    this.boltPool = [];
    this.path = Array.from({ length: 17 }, () => new THREE.Vector3());
    this.fork = Array.from({ length: 9 }, () => new THREE.Vector3());
    this.L = {
      core: C(LOOK.color('bolt-core', '#fffbe8')), halo: C(LOOK.color('bolt-halo', '#ffd21a')), flash: C(LOOK.color('bolt-flash', '#fff6c8')),
      life: LOOK.num('bolt-life', 0.2), hold: Math.max(0.01, LOOK.num('bolt-hold', 0.05)), width: LOOK.num('bolt-width', 0.005), jag: LOOK.num('bolt-jag', 0.22), most: LOOK.num('bolt-most', 12),
    };
  }

  // a projectile for element `el` (pooled)
  get(el) {
    const pool = (this.pools[el] ||= []);
    let m = pool.pop();
    if (!m) {
      m = new THREE.Group();
      m.userData.look = el;
      for (const [geo, mat, o = {}] of this.parts[el]) {
        const part = new THREE.Mesh(geo, mat);
        if (o.s) part.scale.set(...o.s);
        if (o.at) part.position.set(...o.at);
        part.userData.base = part.scale.clone();
        if (o.name) m.userData[o.name] = part;
        m.add(part);
      }
      batcher.track(m);
    }
    if (!m.parent) this.scene.add(m);
    m.visible = true;
    return m;
  }

  release(m) { m.visible = false; if (m.userData.tail) m.userData.tail.visible = false; this.pools[m.userData.look].push(m); }

  // one of each, for the shader warm-up (main.js)
  warm(at) { return Object.keys(this.parts).map((el) => { const m = this.get(el); m.position.copy(at); m.scale.setScalar(0.01); return m; }); }

  frame() { this.arcN = 0; }
  endFrame() {
    this.arcs.geometry.setDrawRange(0, this.arcN);
    this.arcs.visible = this.arcN > 0;
    if (this.arcN > 0) {
      const p = this.arcs.geometry.attributes.position;
      p.clearUpdateRanges(); p.addUpdateRange(0, this.arcN * 3); p.needsUpdate = true;
    }
  }

  windGather(pos, progress, size) {
    const radius = LOOK.num('wind-gather-radius', 0.022) * size * (1 - progress * 0.6);
    for (let k = 0; k < 6; k++) {
      const angle = k * Math.PI / 3 + progress * Math.PI * 3;
      _p.copy(pos).add(_v.set(Math.cos(angle) * radius, Math.sin(angle * 2) * radius * 0.2, Math.sin(angle) * radius));
      this.fx.glow.hold(_p, this.windColor, radius * 0.25, 0.35 + progress * 0.4);
    }
  }

  windRelease(pos, size, vel) {
    this.fx.glow.emit(pos, this.windColor, LOOK.num('wind-release-size', 0.018) * size, LOOK.num('wind-release-size', 0.018) * size * 2, LOOK.num('wind-release-life', 0.12), 0.65);
    // the gust bursting out of the bell: a rush of speed lines ahead, a ring of air round the bell
    if (vel) {
      _v.copy(vel).normalize();
      this.fx.wind.streaks(_p.copy(pos).addScaledVector(_v, 0.012 * size), _v, 8, 1.4, 0.05 * size);
    }
  }

  // each element's own colours for its gather, launch and contact: [main, bright accent]
  tones(el) {
    const F = this.fire;
    return { fire: [F.flame, F.core], lightning: [COL.bolt, COL.spark], ice: [COL.frost, COL.snow], acid: [COL.acid, COL.drip], poison: [this.pz.blob, this.pz.bright], glitter: [COL.glitter[0], COL.glitter[1]], signal: [this.sig.color, this.sig.core], prism: [this.prism.color, this.prism.core], plunder: [this.plunder.color, this.plunder.rim] }[el] || [COL.snow, COL.snow];
  }

  // anticipation: motes of the element drawn in to the bell, tighter and brighter as `k` nears 1
  gather(el, pos, k, size) {
    const [a, b] = this.tones(el), radius = LOOK.num('element-gather-radius', 0.02) * size * (1 - k * 0.7);
    for (let i = 0; i < 4; i++) {
      const ang = i * Math.PI / 2 + k * Math.PI * 2;
      _p.copy(pos).add(_v.set(Math.cos(ang) * radius, Math.sin(ang * 2) * radius * 0.3, Math.sin(ang) * radius));
      this.fx.glow.hold(_p, i % 2 ? b : a, radius * 0.45 + 0.003, 0.35 + k * 0.6);
    }
  }

  // release: a flash at the bell in the element's colours (lightning snaps a few short arcs out)
  launch(el, pos, size) {
    const [a, b] = this.tones(el), r = LOOK.num('element-launch-size', 0.014) * size, glow = this.fx.glow;
    glow.emit(pos, b, r, r * 0.3, 0.1, 1.2);
    glow.emit(pos, a, r * 1.8, r * 2.6, 0.16, 0.5);
    if (el === 'lightning') for (let k = 0; k < 3; k++) this.bolt([_a.copy(pos), _b.copy(pos).add(_v.randomDirection().multiplyScalar(r * 2.2))], r * 0.25);
  }

  // impact, only for a confirmed hit (bubbles.js pop on an enemy): each element lands its own way
  contact(el, pos, r, floor = pos.y - 0.03) {
    const glow = this.fx.glow, [a, b] = this.tones(el);
    glow.emit(pos, b, r * 3.2, r * 0.6, 0.09, 1.3);                                    // the sharp contact
    if (el === 'lightning') {
      glow.emit(pos, this.L.flash, r * 14, r * 4, 0.06, 1.2);                                // a white flash that lights up round it
      glow.emit(pos, a, r * 7, r * 2, 0.18, 0.7);
      for (let k = 0; k < 6; k++) this.strike(pos, _b.copy(pos).add(_v.randomDirection().multiplyScalar(r * (4 + Math.random() * 3))), r * 0.35);   // forks crackling off it
      for (let k = 0; k < 10; k++) glow.emit(pos, k % 2 ? COL.spark : COL.bolt, r * 0.45, 0, 0.25 + Math.random() * 0.25, 1, _v.randomDirection().multiplyScalar(0.25 + Math.random() * 0.3), 1.2);   // sparks spat out
    } else if (el === 'ice') {
      // it shatters: a cold white flash, real crystal shards tumbling out and skipping off the floor,
      // a frost flower spreading where it struck, frost settling
      glow.emit(pos, COL.snow, r * 9, r * 3, 0.07, 1.1);
      glow.emit(pos, COL.frost, r * 5, r * 2, 0.22, 0.6);
      this.fx.ice.shatter(pos, this.fx.showcase ? 16 : 9, r * 0.55, 0.5, floor);   // (the pick screen's stage: a fuller burst)
      this.fx.ice.bloom(_p.set(pos.x, floor, pos.z), r * LOOK.num('ice-bloom', 5), 1.6);
      for (let k = 0; k < 5; k++) glow.emit(_p.copy(pos).add(_v.randomDirection().multiplyScalar(r * 1.5)), COL.snow, r * 0.5, r * 0.3, 0.8 + Math.random() * 0.5, 0.9, _a.set((Math.random() - 0.5) * 0.03, 0.01, (Math.random() - 0.5) * 0.03), 0.06);   // frost settling
    } else if (el === 'acid') {
      glow.emit(pos, a, r * 4.5, r * 2, 0.2, 0.7);
      this.fx.acid.drops(pos, 14, 0.32, floor, r * 0.28);                                      // real drops of acid splashing out, each landing with a fizz and a spot
      for (let k = 0; k < 10; k++) {                                                            // a crown of drops thrown up and falling
        const ang = k * 0.63 + Math.random() * 0.3;
        glow.emit(pos, k % 3 ? COL.acid : COL.fume, r * 0.7, r * 0.35, 0.5 + Math.random() * 0.25, 1, _v.set(Math.cos(ang) * 0.12, 0.16 + Math.random() * 0.1, Math.sin(ang) * 0.12), 1.3);
      }
      this.fx.puff(_p.copy(pos).setY(pos.y + r), 0x8fb0a2, r * 2.4, 0.6);                      // the sizzle's smoke
    } else if (el === 'poison') {
      glow.emit(pos, a, r * 4.5, r * 2, 0.2, 0.7);
      for (let k = 0; k < 8; k++) {                                                             // a crown of green drops thrown up and falling
        const ang = k * 0.79 + Math.random() * 0.3;
        glow.emit(pos, k % 3 ? a : this.pz.deep, r * 0.6, r * 0.3, 0.45 + Math.random() * 0.2, 1, _v.set(Math.cos(ang) * 0.1, 0.14 + Math.random() * 0.08, Math.sin(ang) * 0.1), 1.3);
      }
    } else if (el === 'signal') {   // a crisp ping: a bright point, a cool ring of light opening round it
      glow.emit(pos, a, r * 6, r * 4, 0.14, 0.6);
      this.fx.ring(_p.copy(pos), this.sig.color.getHex(), r * 5, 0.25, 'light');
    } else if (el === 'plunder') {   // a clink: a gold flash, a teal ring opening, gold glints flung off it
      glow.emit(pos, b, r * 5, r * 2, 0.1, 0.9);
      this.fx.ring(_p.copy(pos), this.plunder.color.getHex(), r * 4.5, 0.22, 'light');
      for (let k = 0; k < 6; k++) glow.emit(pos, k % 2 ? this.plunder.rim : this.plunder.core, r * 0.45, 0, 0.3 + Math.random() * 0.2, 1, _v.randomDirection().multiplyScalar(0.12 + Math.random() * 0.1), 0.8);
    } else if (el === 'prism') {   // a crisp point of light (the 4-point star is the beam's: bubbles.js beam), cool cyan opening round it
      glow.emit(pos, a, r * 5, r * 3, 0.12, 0.7);
      glow.emit(pos, this.prism.violet, r * 3, r * 6, 0.18, 0.35);
    } else if (el === 'glitter') {
      glow.emit(pos, a, r * 5, r * 3, 0.16, 0.6);
      for (let k = 0; k < 8; k++) glow.emit(_p.copy(pos).add(_v.randomDirection().multiplyScalar(r * 2)), COL.glitter[k % 5], r * 0.5, 0, 0.9 + Math.random() * 0.6, 1, _a.set((Math.random() - 0.5) * 0.05, 0.03, (Math.random() - 0.5) * 0.05), 0.05);   // twinkles drifting down
    }
  }

  // the glitter bomb going off (bubbles.js splash; its flakes are fx.glitter's): a white-hot pop, a
  // flash of every colour, and a ring of sparkle racing out to the splash's real edge
  glitterPop(pos, radius) {
    const glow = this.fx.glow;
    glow.emit(pos, COL.snow, radius * 1.2, radius * 0.6, 0.07, 1.4);
    for (let k = 0; k < 5; k++) glow.emit(pos, COL.glitter[k], radius * 0.7, radius * 0.5, 0.2, 0.5);
    for (let k = 0; k < (this.fx.showcase ? 30 : 18); k++) {                  // sparkles flung to the edge (the pick screen's stage: more)
      const a = (k / (this.fx.showcase ? 30 : 18)) * Math.PI * 2;
      glow.emit(pos, COL.glitter[k % 5], radius * 0.09, 0, 0.3 + Math.random() * 0.15, 1.2, _v.set(Math.cos(a) * radius * 3, 0.03, Math.sin(a) * radius * 3), 0.15);
    }
  }
  // a bug the glitter splash hit: it sparkles all over for a moment
  glittered(pos, r) {
    for (let k = 0; k < (this.fx.showcase ? 12 : 5); k++) this.fx.glow.emit(_p.copy(pos).add(_v.randomDirection().multiplyScalar(r * 0.9)), COL.glitter[(Math.random() * 5) | 0], r * 0.45, 0, 0.35 + Math.random() * 0.4, 1.3, _a.set(0, 0.015, 0), 0.1);   // (the pick screen's stage: more of them)
  }

  // the Poison blob's burst: a sphere of green gas swelling out to its real edge (radius), a ring round
  // its middle, wisps thrown to the edge. Nothing stays on the floor: the Poison shows on the bugs it reached
  poisonBurst(pos, radius) {
    const glow = this.fx.glow, P = this.pz, life = P.burstLife, rich = this.fx.showcase;
    glow.emit(pos, P.bright, radius * 0.35, radius * 0.6, 0.06, 0.7);
    // a round cloud of gas (puffs, not glow, so it stays green): its middle thins first, its edge churns on after
    this.fx.puff(pos, P.blob, radius * 0.55, life * 0.6, 0.3);
    for (let k = 0, n = rich ? 14 : 7; k < n; k++) {   // (the pick screen's stage: a fuller cloud)
      _v.randomDirection();
      const out = 0.35 + Math.random() * 0.4;   // further out lasts longer
      this.fx.puff(_p.copy(pos).addScaledVector(_v, radius * out), k % 3 ? P.deep : P.blob, radius * (0.16 + Math.random() * 0.12), life * (0.8 + out * 1.4 + Math.random() * 0.3), rich ? 0.24 : 0.3);
    }
    if (rich) glow.emit(pos, P.deep, radius * 1.2, radius * 1.8, life * 2, 0.22);   // a soft haze round it, so its puffs blur into one cloud
    this.fx.ring(pos, P.blob.getHex(), radius, life * 0.8, 'goo');
    for (let k = 0; k < 6; k++) {
      _v.randomDirection();
      glow.emit(_p.copy(pos).addScaledVector(_v, radius * 0.3), P.gas, radius * 0.2, radius * 0.4, life, 0.35, _a.copy(_v).multiplyScalar(radius * 2.2 / life), 0);
    }
    // droplets left behind it, falling
    for (let k = 0, n = rich ? 12 : 6; k < n; k++) {
      _v.randomDirection(); _v.y = Math.abs(_v.y) * 0.6 + 0.2;
      glow.emit(_p.copy(pos).addScaledVector(_v, radius * 0.6), k % 3 ? P.deep : P.blob, radius * 0.07, radius * 0.03, 0.5 + Math.random() * 0.3, 1, _a.copy(_v).multiplyScalar(radius * 1.4 / life), 1.3);
    }
  }
  // a Poisoned bug, now and then while it lasts: a green bubble welling up off it and popping, a drop
  // running off it and falling to `floor`
  poisoned(pos, r, floor) {
    const glow = this.fx.glow, P = this.pz;
    glow.emit(_p.copy(pos).add(_v.set((Math.random() - 0.5) * r * 1.4, r * (0.3 + Math.random() * 0.6), (Math.random() - 0.5) * r * 1.4)), Math.random() < 0.7 ? P.blob : P.bright, r * 0.3, r * 0.5, 0.5, 0.9, _a.set(0, 0.03, 0));
    if (Math.random() < 0.6) {
      const t = Math.sqrt(Math.max(0.0005, pos.y - floor) * 2 / 1.4 / 9.8) + 0.05;   // about how long a drop takes to reach the floor
      glow.emit(_p.copy(pos).add(_v.set((Math.random() - 0.5) * r, -r * 0.4, (Math.random() - 0.5) * r)), P.deep, r * 0.28, r * 0.2, Math.min(0.9, t), 1, _a.set(0, -0.01, 0), 1.4);
    }
    if (this.fx.showcase) this.fx.puff(_p.copy(pos).add(_v.set((Math.random() - 0.5) * r, r * 0.7, (Math.random() - 0.5) * r)), Math.random() < 0.5 ? P.blob : P.deep, r * 0.22, 0.6, 0.3);   // (the pick screen's stage: green fumes off it too)
  }

  // Toxic Cloud (gadgets.js cloud): the puddle the gas settles into on the floor, one bubble rising off it, and the pulse each time it
  // re-Poisons the bugs inside (a bright flash, a ring on the floor out to its edge, bubbles welling up)
  cloudPuddle(pos, r, floor) { this.fx.splat(_p.set(pos.x, floor, pos.z), this.pz.deep.getHex(), r * 0.9, 'splash'); }
  cloudBubble(pos, r, floor) {
    const a = Math.random() * Math.PI * 2, d = r * Math.sqrt(Math.random()), P = this.pz, up = Math.max(0.01, pos.y + r * 0.4 - floor);
    this.fx.glow.emit(_p.set(pos.x + Math.cos(a) * d, floor + 0.004, pos.z + Math.sin(a) * d), Math.random() < 0.5 ? P.bright : P.gas, r * 0.09, r * 0.14, 0.7, 0.9, _a.set(0, up / 0.7, 0), 0);
  }
  cloudPulse(pos, r, floor) {
    const P = this.pz, glow = this.fx.glow;
    glow.emit(pos, P.bright, r * 0.5, r * 1.1, 0.25, 0.55);
    this.fx.ring(_p.set(pos.x, floor + 0.004, pos.z), P.gas.getHex(), r, 0.4, 'goo');
    if (this.fx.low()) return;
    for (let k = 0; k < LOOK.num('poison-cloud-pulse-bubbles', 7); k++) this.cloudBubble(pos, r, floor);
  }
  // Burst Sac (gadgets.js passStacks): a glob of Poison on its way from the dead bug to one it infects (one glow a frame along its arc),
  // and where it lands
  globTrail(p, r) {
    const P = this.pz;
    this.fx.glow.emit(p, P.blob, r, r * 0.3, 0.22, 1);
    this.fx.glow.emit(p, P.bright, r * 0.45, r * 0.15, 0.1, 1);
  }
  // Split Blob (bubbles.js split): the blob bursts at the hit as two, a flash and a ring, and a spray of green thrown out along each half's way
  splitBurst(pos, dirs, r) {
    const P = this.pz, glow = this.fx.glow;
    glow.emit(pos, P.bright, r * 1.2, r * 3.2, 0.2, 0.9);
    this.fx.ring(pos, P.blob.getHex(), r * 3.2, 0.3, 'goo');
    for (const d of dirs) for (let k = 0; k < (this.fx.low() ? 2 : 5); k++) {
      _v.copy(d).multiplyScalar(r * (7 + Math.random() * 7)); _v.x += (Math.random() - 0.5) * r * 3; _v.y += (Math.random() - 0.2) * r * 3; _v.z += (Math.random() - 0.5) * r * 3;
      glow.emit(pos, k % 2 ? P.blob : P.bright, r * 0.5, r * 0.15, 0.35 + Math.random() * 0.15, 1, _v, 0.6);
    }
  }

  // the acid puddle splashing down: a ring of drops thrown out to its edge and a bright splat
  puddleSplat(pos, r) {
    const glow = this.fx.glow;
    glow.emit(pos, COL.acid, r * 0.6, r * 2.2, 0.22, 0.6);
    for (let k = 0; k < 10; k++) { const a = k * 0.63; glow.emit(pos, k % 2 ? COL.acid : COL.drip, r * 0.12, r * 0.05, 0.4, 1, _v.set(Math.cos(a) * r * 4, 0.12, Math.sin(a) * r * 4), 1.2); }
  }
  // a live puddle, each frame: blisters swelling and popping, toxic fumes rising off it
  puddleLive(pos, r, dt, k = 1) {
    const glow = this.fx.glow;
    if (Math.random() < dt * 9 * k) {                                                          // a bubble swelling, then popping
      const a = Math.random() * 6.3, d = Math.sqrt(Math.random()) * r * 0.75;
      _p.set(pos.x + Math.cos(a) * d, pos.y + 0.002, pos.z + Math.sin(a) * d);
      glow.emit(_p, COL.acid, r * 0.05, r * 0.16, 0.35, 0.8);
      if (Math.random() < 0.5) for (let j = 0; j < 3; j++) glow.emit(_p, COL.fume, r * 0.04, 0, 0.3, 1, _v.set((Math.random() - 0.5) * 0.05, 0.06 + Math.random() * 0.04, (Math.random() - 0.5) * 0.05), 0.8);
    }
    if (Math.random() < dt * 6 * k) {                                                          // fumes drifting up
      const a = Math.random() * 6.3, d = Math.random() * r * 0.8;
      glow.emit(_p.set(pos.x + Math.cos(a) * d, pos.y + 0.004, pos.z + Math.sin(a) * d), COL.fume, r * 0.12, r * 0.4, 1.1, 0.16, _v.set((Math.random() - 0.5) * 0.01, 0.03, (Math.random() - 0.5) * 0.01));
    }
  }
  // the puddle eating at a bug standing in it: a sizzle of green and smoke at its feet
  acidBite(pos, r) {
    const glow = this.fx.glow;
    glow.emit(pos, COL.acid, r * 1.2, r * 0.4, 0.2, 0.8);
    for (let k = 0; k < 4; k++) glow.emit(pos, COL.fume, r * 0.25, 0, 0.35, 1, _v.set((Math.random() - 0.5) * 0.06, 0.08 + Math.random() * 0.05, (Math.random() - 0.5) * 0.06), 0.6);
    this.fx.puff(_p.copy(pos).setY(pos.y + r * 0.5), 0x8fb0a2, r * 1.1, 0.45);
    // froth: green bubbles welling up over the bug as the acid eats at it, a drop or two running off
    for (let k = 0; k < 6; k++) glow.emit(_p.copy(pos).add(_v.set((Math.random() - 0.5) * r * 1.6, Math.random() * r * 1.4, (Math.random() - 0.5) * r * 1.6)), k % 2 ? COL.acid : COL.drip, r * 0.18, r * 0.32, 0.3 + Math.random() * 0.2, 0.9, _a.set(0, 0.01, 0));
    if (Math.random() < 0.5) this.fx.acid.drops(_p.copy(pos).setY(pos.y + r), 2, 0.15, pos.y - r * 0.6, r * 0.12);
  }

  // a bolt along `pts`: a bright core inside a yellow halo, widest in the middle and tapering to
  // both ends, with one short fork; a brief afterimage (glow particles: nothing to allocate or free)
  bolt(pts, w = LOOK.num('bolt-width', 0.004)) {
    const glow = this.fx.glow, n = pts.length - 1;
    for (let i = 0; i < n; i++) for (let s = 0; s < 3; s++) {
      const f = (i + s / 3) / n, taper = 0.35 + 0.65 * Math.sin(Math.PI * f);
      _t.copy(pts[i]).lerp(pts[i + 1], s / 3);
      glow.emit(_t, COL.bolt, w * 2.6 * taper, w * taper, 0.14, 0.55);
      glow.emit(_t, COL.spark, w * taper, w * 0.3, 0.1, 1);
    }
    if (n >= 2) {                                                                          // a short fork off the middle
      const m = pts[n >> 1];
      _d.randomDirection().multiplyScalar(w * 4);
      for (let s = 1; s <= 3; s++) glow.emit(_t.copy(m).addScaledVector(_d, s), COL.bolt, w * (1.6 - s * 0.35), 0, 0.1, 0.8);
    }
  }

  // A jagged path from a to b into this.path (midpoint displacement: big bends, then smaller
  // kinks on them), `jag` its sideways reach as a share of its length. Returns the point count.
  // `seed`: the same seed gives the same shape (a bolt holds its channel for a few frames); none, a new one.
  // `P`, `n`: where to put it and how many steps (a power of two)
  jagged(a, b, jag, seed = Math.random() * 1e6, P = this.path, n = 16) {
    const len = a.distanceTo(b);
    let q = seed | 0;
    const rnd = () => ((q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    P[0].copy(a); P[n].copy(b);
    for (let step = n; step > 1; step >>= 1) {
      const off = len * jag * (step / n);
      for (let i = step >> 1; i < n; i += step) {
        const z = rnd() * 2 - 1, ang = rnd() * 6.2832, rr = Math.sqrt(1 - z * z);
        P[i].copy(P[i - (step >> 1)]).lerp(P[i + (step >> 1)], 0.5).add(_v.set(rr * Math.cos(ang), z, rr * Math.sin(ang)).multiplyScalar(off * (0.5 + rnd() * 0.5)));
      }
    }
    return n + 1;
  }

  // A chain bolt from a to b (bubbles.js zap: it only ever joins things the chain really hit).
  // For its short life it re-strikes in a new shape every frame and flickers, a crisp line inside
  // a bright core inside a yellow halo, thickest in the middle and tapering to both ends, a fork or
  // two off it; it flashes where it lands and fades to an afterimage.
  strike(a, b, w = this.L.width) {
    if (this.live.length >= this.L.most) return;
    const s = this.boltPool.pop() || { a: new THREE.Vector3(), b: new THREE.Vector3() };
    s.a.copy(a); s.b.copy(b); s.t = 0; s.w = w; s.seed = (Math.random() * 1e6) | 0;
    this.live.push(s);
    this.fx.glow.emit(b, this.L.flash, w * 9, w * 2, 0.12, 1.4);                           // where it lands
  }
  tickBolts(dt) {
    if (this.clouds?.length) this.tickClouds(dt);
    if (!this.live.length) return;
    const L = this.L, glow = this.fx.glow;
    for (const s of this.live) {
      s.t += dt;
      const k = s.t / L.life;
      if (k >= 1) continue;
      // it holds one channel for a few frames at a time (a return stroke), flashing hard on each new
      // one and stuttering out between them
      const stroke = Math.floor(s.t / L.hold), fresh = s.t - stroke * L.hold < 0.02;
      const flick = (fresh ? 1.4 : Math.random() < 0.3 ? 0.35 : 1) * (1 - k * 0.8);
      const n = this.jagged(s.a, s.b, L.jag, s.seed + stroke * 7919), P = this.path;
      this.channel(P, n, s.w, flick, 0.3);
      // forks: a thinner jagged branch off a kink, tapering to nothing (one more on the pick screen)
      for (let f = 0; f < (this.fx.showcase ? 2 : 1); f++) {
        const at = P[3 + ((s.seed >> (f * 3)) % (n - 7))], len = s.a.distanceTo(s.b) * (0.25 + 0.1 * f);
        _d.subVectors(s.b, s.a).normalize().add(_v.set(Math.sin(s.seed + f * 2.1), Math.cos(s.seed * 1.7 + f), Math.sin(s.seed * 0.7 + f * 4.3)).multiplyScalar(0.9)).normalize();
        const m = this.jagged(at, _a.copy(at).addScaledVector(_d, len), L.jag * 1.3, s.seed + stroke * 7919 + 101 * (f + 1), this.fork, this.fx.showcase ? 8 : 4);   // in play a 4-kink fork: fewer beads a frame
        this.channel(this.fork, m, s.w * 0.6, flick * 0.85, 0);
      }
    }
    for (let i = this.live.length - 1; i >= 0; i--) if (this.live[i].t >= L.life) this.boltPool.push(this.live.splice(i, 1)[0]);
  }
  // one bolt's light along the points P[0..n-1]: a white core inside a yellow halo, `w` thick in the
  // middle, tapering to `end` times that at its start and to nothing at its tip, plus the bright line
  channel(P, n, w0, flick, end) {
    const L = this.L, glow = this.fx.glow;
    let h = 0;
    for (let i = 1; i < n; i++) {
      // glow beads packed closely enough along each kink to read as one solid stroke
      const seg = P[i - 1].distanceTo(P[i]), beads = Math.min(6, Math.max(1, Math.ceil(seg / (w0 * 1.1))));
      for (let q = 0; q < beads; q++) {
        const f = (i - 1 + q / beads) / (n - 1), w = w0 * (f < 0.5 ? end + (1 - end) * Math.sin(Math.PI * f) : Math.sin(Math.PI * f));
        if (w < w0 * 0.05) continue;
        _t.copy(P[i - 1]).lerp(P[i], q / beads);
        glow.hold(_t, L.core, w * 1.3, flick);
        if (h++ % 2 === 0) glow.hold(_t, L.halo, w * 3.4, 0.4 * flick);
      }
      if (this.arcN + 2 <= this.arcMax) { this.arcPos.set([P[i - 1].x, P[i - 1].y, P[i - 1].z, P[i].x, P[i].y, P[i].z], this.arcN * 3); this.arcN += 2; }
    }
  }
  clearBolts() { this.boltPool.push(...this.live); this.live.length = 0; for (const c of this.clouds || []) c.visible = false; this.burnFlames?.clear(); }

  // The Glitter jelly's burst (types on, bubbles.js glitterBurst): its flakes fill the sphere of the
  // hit, `r` round `pos`, roughly (glitter-looks.js cloud), so a flying bug inside reads as hit, with
  // no shell drawn round it. `color`: a Rainbow roll's tint, or null for the glitter's own colours.
  // Each burst is noted in `clouds` for --glitter-cloud-life (stories count them)
  sparkleCloud(pos, r, floor, color = null, crit = false) {
    const n = Math.round(LOOK.num('glitter-cloud-flakes', 110) * Math.min(1.5, r / 0.1) * (crit ? 1.4 : 1) * (this.fx.showcase ? LOOK.num('glitter-showcase-more', 1.8) : 1));   // (the pick screen's stage: a fuller cloud)
    this.fx.glitter.cloud(pos, n, r, floor, color);
    const C = (this.clouds ||= []);
    let c = C.find((x) => !x.visible);
    if (!c) { if (C.length >= 8) C.shift(); C.push(c = {}); }
    Object.assign(c, { t: 0, r, color, visible: true, pos: pos.clone() });
  }
  tickClouds(dt) {
    for (const c of this.clouds) if (c.visible && (c.t += dt) >= LOOK.num('glitter-cloud-life', 0.5)) c.visible = false;
  }

  // a Fire attack's numbers (its ep) burn blue? and that palette
  isBlue(ep) { return (ep?.burn ?? 1) >= this.fireBlueAt; }
  firePalette(blue = false) { return blue ? this.fireBlue : this.fire; }

  fireLaunch(pos, r, blue = false) {
    const F = this.firePalette(blue);
    this.fx.glow.emit(pos, F.core, r * 2.2, r * 0.4, F.contactLife, 0.9);
    this.fx.glow.emit(pos, F.flame, r * 4, r, F.contactLife * 1.5, 0.35);
  }

  // A compact contact, not another damage area. Only confirmed enemy strikes call this.
  fireHit(pos, r, direction = Z, floorY, blue = false) {
    const F = this.firePalette(blue), glow = this.fx.glow;
    if (this.fx.showcase) fireLooks.hit(this.fx, F, pos, r, floorY);
    _d.copy(direction).normalize();
    glow.emit(pos, F.core, r * F.contactScale, r * 0.5, F.contactLife, 1.1);
    glow.emit(pos, F.edge, r * F.contactScale * 1.5, r, F.contactLife * 2, 0.5);
    for (let k = 0; k < F.sparks; k++) {
      _v.set(Math.cos(k * 2.4) * F.sparkSpeed * 0.65, 0.08 + (k % 3) * 0.07, Math.sin(k * 2.4) * F.sparkSpeed * 0.65).addScaledVector(_d, F.sparkSpeed * 0.45);
      glow.emit(pos, k % 2 ? F.ember : F.flame, r * 0.6, 0, F.emberLife, 0.9, _v, 0.35);
    }
    // An expanding flame lick turns upward as the sharp contact disappears.
    for (let k = 0; k < 3; k++) {
      _v.copy(_d).multiplyScalar(0.045).y += 0.04 + k * 0.025;
      glow.emit(pos, k === 1 ? F.edge : F.flame, r * (1.5 + k * 0.4), r * 0.2, 0.18 + k * 0.035, 0.4, _v);
    }
  }

  // a burning bug's flame lick. opts: blue (Blue Flame); stacks (its Burn stacks: more of them, a bigger flame);
  // ramp (0-1, how far up its burn-ramp it is, Stoke: bigger, rising faster and lerped toward white-hot)
  fireBurn(pos, r, opts = {}) {
    const F = this.firePalette(opts.blue), ramp = opts.ramp || 0;
    if (this.fx.showcase) fireLooks.burn(this.fx, F, pos, r);
    const k = 1 + this.burnGrow.stack * Math.min(2, (opts.stacks || 1) - 1) + this.burnGrow.ramp * ramp;
    const [flame, ember] = F.stoke[Math.round(Math.min(1, ramp) * STOKE)];
    this.fx.glow.emit(pos, flame, r * 0.9 * k, r * 0.15, F.life, 0.45 + 0.2 * ramp, _v.set(0, 0.055 * (1 + 0.5 * ramp), 0));
    this.fx.glow.emit(pos, ember, r * 0.18 * k, 0, F.emberLife, 0.8, _v.set(0.01, 0.07 * (1 + 0.5 * ramp), -0.01));
  }

  // The pick screen's stage only (fx.showcase): real flames on a burning bug, exactly while it burns
  burnShow(burning, E, t) { (this.burnFlames ||= new fireLooks.BurnFlames(this.scene, this.fire)).show(burning, E, t); }

  // Cosmetic breakup: damage, rewards and spread stay in their existing paths.
  fireDeath(pos, r, blue = false) {
    const F = this.firePalette(blue), glow = this.fx.glow;
    glow.emit(pos, F.flame, r * 2, r * 0.2, F.contactLife * 2, 0.75);
    this.fx.burst(pos, [F.ash, F.ash, `#${F.edge.getHexString()}`], 9, r * 0.2, 0.1, pos.y - r);
    this.fx.puff(_p.copy(pos).setY(pos.y + r * 0.6), F.smoke, r * 1.1, 0.5);
    for (let k = 0; k < F.deathEmbers; k++) {
      _p.copy(pos).add(_a.set(Math.cos(k * 2.4), ((k % 5) - 2) * 0.35, Math.sin(k * 2.4)).multiplyScalar(r * 0.7));
      _v.set(Math.cos(k * 2.4) * 0.05, 0.07 + (k % 4) * 0.035, Math.sin(k * 2.4) * 0.05);
      glow.emit(_p, k % 3 ? F.ember : F.edge, r * 0.17, 0, F.deathLife, 0.9, _v, -0.03);
    }
  }

  // b: a flying bubble (bubbles.js). Points it along its flight, sizes and animates it, and
  // throws off its particles.
  update(b, dt, t) {
    const m = b.m, U = m.userData, glow = this.fx.glow, r = b.r * SIZE * Math.min(1, b.t * 8);
    const dir = _d.copy(b.vel).normalize();
    m.quaternion.setFromUnitVectors(Z, dir);
    m.scale.setScalar(r);
    const tail = _p.copy(m.position).addScaledVector(dir, -b.r);
    // trails are laid along the whole way it moved this frame, so they read as a streak, not dots
    const last = (b.lastTail ||= tail.clone()), gap = last.distanceTo(tail), steps = Math.min(5, Math.max(1, Math.round(gap / (r * 0.35))));
    const along = (k) => _t.copy(last).lerp(tail, (k + 1) / steps);
    b.lookT = (b.lookT || 0) - dt;
    const tick = b.lookT <= 0;
    if (tick) b.lookT = U.look === 'fire' || U.look === 'fireBlue' ? this.fire.interval : 0.016;
    const w = b.wobble;
    switch (U.look) {
      case 'fire': case 'fireBlue': {
        const F = this.firePalette(U.look === 'fireBlue'), f = 1 + 0.22 * Math.sin(t * 31 + w);
        if (this.fx.showcase) { fireLooks.tick(t); fireLooks.fly(this.fx, F, m.position, tail, dir, r, tick); fireLooks.tail(this.scene, this.fx.camera, F, m, dir, r, t); }
        U.core.scale.set(0.8 / f, 0.8 * f, 1.15);
        U.flame.scale.set(1.05 * f, 1.05 / f, F.length * 0.45 / f);
        U.flame.rotation.z = Math.sin(t * 17 + w) * 0.25;
        U.flame2.scale.set(1.25 / f, 1.15 * f, F.length * 1.2 * f);
        U.flame2.rotation.z = -t * 5 + w;
        U.tongue.scale.z = F.length * (0.85 + Math.sin(t * 23 + w) * 0.15);
        U.tongue.position.x = Math.sin(t * 19 + w) * 0.45;
        glow.hold(m.position, F.flame, r * 3.2, 0.3);
        if (tick) {
          for (let k = 0; k < Math.min(3, steps); k++) {
            _v.copy(dir).multiplyScalar(-0.04).add(_a.set(0, 0.035, 0));
            glow.emit(along(k), k % 2 ? F.edge : F.flame, r * 1.7, 0, F.life, 0.45, _v, -0.15);
          }
          glow.emit(tail, F.ember, r * 0.3, 0, F.emberLife, 0.8, _a.set(Math.sin(t * 19 + w) * 0.025, 0.045, 0), 0.12);
        }
        break;
      }
      case 'lightning': {
        U.halo.scale.setScalar(1.4 + Math.random() * 0.6);              // it flickers
        glow.hold(m.position, COL.bolt, r * (3 + Math.random() * 1.5), 0.45);
        // ball lightning: small arcs crawling over its skin, each leaping from one spot on it to another
        // and arching off it on the way, new every frame, thin at both feet (more on the pick screen)
        for (let k = 0; k < (this.fx.showcase ? 6 : 4) && this.arcN + 10 <= this.arcMax; k++) {
          _a.randomDirection();
          _b.randomDirection().multiplyScalar(0.9).add(_a).normalize();   // where it lands, a little way round
          let x = m.position.x + _a.x * r, y = m.position.y + _a.y * r, z = m.position.z + _a.z * r;
          const lift = r * (0.5 + Math.random() * 0.9);
          for (let s = 1; s <= 5; s++) {
            const f = s / 5, out = r + lift * Math.sin(Math.PI * f) + (s < 5 ? (Math.random() - 0.5) * r * 0.5 : 0);
            _v.copy(_a).lerp(_b, f).normalize();
            const nx = m.position.x + _v.x * out, ny = m.position.y + _v.y * out, nz = m.position.z + _v.z * out;
            this.arcPos.set([x, y, z, nx, ny, nz], this.arcN * 3);
            this.arcN += 2;
            glow.hold(_t.set(nx, ny, nz), COL.bolt, r * (0.35 + 0.4 * Math.sin(Math.PI * f)), 0.9);
            x = nx; y = ny; z = nz;
          }
        }
        if (tick && Math.random() < 0.5) glow.emit(m.position, COL.spark, r * 0.7, r * 0.1, 0.18, 1, _v.randomDirection().multiplyScalar(0.25));
        if (tick) for (let k = 0; k < Math.min(3, steps); k++) glow.emit(along(k), COL.bolt, r * 1.6, r * 0.2, 0.12, 0.5);   // a crackling streak behind it
        if (Math.random() < dt * 8) this.strike(m.position, _b.copy(m.position).add(_v.randomDirection().multiplyScalar(r * 7)), r * 0.3);   // now and then it spits an arc out
        break;
      }
      case 'ice': {
        U.shard.rotation.z += dt * 9; U.core.rotation.z -= dt * 14;
        U.chip1.position.set(Math.cos(t * 11 + w) * 1.5, Math.sin(t * 11 + w) * 1.5, -0.4); U.chip1.rotation.set(t * 13, t * 7, 0);
        U.chip2.position.set(Math.cos(t * 11 + w + Math.PI) * 1.3, Math.sin(t * 11 + w + Math.PI) * 1.3, -0.9); U.chip2.rotation.set(t * 9, t * 15, 0);
        glow.hold(m.position, COL.frost, r * 3, 0.3);
        if (Math.random() < dt * (this.fx.showcase ? 40 : 14)) glow.emit(_a.copy(m.position).add(_v.randomDirection().multiplyScalar(r * 0.9)), COL.snow, r * 0.9, 0, 0.07, 1.4);   // a glint off a facet (the pick screen's stage: more)
        if (tick) {
          for (let k = 0; k < steps; k++) glow.emit(along(k), COL.frost, r * 1.8, r * 0.4, 0.45, 0.5);   // the frosty trail hangs in the air
          if (Math.random() < 0.4) glow.emit(tail, COL.snow, r * 0.45, r * 0.3, 0.7, 1, _v.set((Math.random() - 0.5) * 0.04, 0, (Math.random() - 0.5) * 0.04), 0.15);
        }
        break;
      }
      case 'acid': case 'poison': {
        const k = Math.sin(t * 15 + w), j = Math.cos(t * 11 + w), pz = U.look === 'poison';
        const body = pz ? this.pz.blob : COL.acid, drip = pz ? this.pz.deep : COL.drip, fume = pz ? this.pz.gas : COL.fume;
        U.blob.scale.set(1 + 0.22 * k, 1 - 0.2 * k, 1.1 + 0.15 * j);       // a wobbling glob
        if (pz) {
          U.core.position.set(0.12 * j, -0.08 * k, -0.1);                   // its darker heart sloshing inside it
          U.bub.position.set(-0.32, 0.62 - 0.16 * k, 0.3);                   // the wet highlight riding its top as it wobbles
          if (this.fx.showcase && U.blob.material !== this.wetPoison) U.blob.material = this.wetPoison ||= new THREE.MeshStandardMaterial({ color: this.pz.blob, emissive: this.pz.deep, emissiveIntensity: 0.6, roughness: 0.06, transparent: true, opacity: 0.55 });   // (the pick screen's stage: a glossy body that catches its lights)
        } else U.bub.position.set(Math.cos(t * 7 + w) * 0.75, 0.55 + 0.2 * k, Math.sin(t * 7 + w) * 0.75);
        U.tail1.position.set(Math.sin(t * 13 + w) * 0.25, Math.cos(t * 11 + w) * 0.2, -1.25 - 0.15 * j);   // its tail sloshing behind it
        U.tail1.scale.set(0.62 - 0.1 * k, 0.62 + 0.1 * k, 0.8 + 0.2 * j);
        U.tail2.position.set(Math.sin(t * 13 + w - 1) * 0.4, Math.cos(t * 11 + w - 1) * 0.3, -2.05 - 0.2 * k);
        glow.hold(m.position, body, r * 3.4, 0.35);
        if (tick) {
          for (let k = 0; k < steps; k++) glow.emit(along(k), body, r * 1.5, r * 0.3, 0.3, 0.5);   // a slimy streak
          if (Math.random() < 0.7) glow.emit(_v.copy(m.position).setY(m.position.y - r * 0.8), drip, r * 1.0, r * 0.6, 0.55, 0.95, _a.set((Math.random() - 0.5) * 0.02, -0.02, (Math.random() - 0.5) * 0.02), 1.4);   // drips fall
          if (Math.random() < 0.5) glow.emit(tail, fume, r * 1.2, r * 3, 0.7, 0.18, _a.set((Math.random() - 0.5) * 0.02, 0.035, (Math.random() - 0.5) * 0.02));   // toxic vapour coming off it
        }
        break;
      }
      case 'wind': {
        const p = 1 + 0.08 * Math.sin(t * 24 + w);                        // the blade breathes as it flies
        U.blade.scale.set(p, 0.35, p);
        U.blade2.scale.set(2 - p, 0.3, 2 - p);
        glow.hold(m.position, COL.wisp[1], r * 4, 0.4);
        if (tick) {
          // wisps peel off both tips, and a faint streak behind the middle
          _a.set(1, 0, 0).applyQuaternion(m.quaternion);
          for (let s = -1; s <= 1; s += 2) {
            _v.copy(m.position).addScaledVector(_a, s * r * WIND_ARC * 0.85).addScaledVector(dir, -r * WIND_ARC * 0.5);
            glow.emit(_v, COL.wisp[s > 0 ? 0 : 1], r * 1.1, r * 0.3, 0.3, 0.8);
          }
          glow.emit(tail, COL.wisp[1], r * 1.4, r * 0.4, 0.22, 0.6);
          if (Math.random() < 0.5) this.fx.wind.streaks(m.position, dir, 1, b.vel.length() * 0.6, r * WIND_ARC * 2.2);   // air rushing along with it
        }
        break;
      }
      case 'signal': {
        const SG = this.sig, f = 1 + 0.15 * Math.sin(t * 40 + w);   // it hums as it flies
        U.halo.scale.set(1.1 * f, 1.1 * f, SG.length * 0.7);
        U.ribbon.scale.z = SG.length * (1.3 + 0.2 * Math.sin(t * 27 + w));
        glow.hold(m.position, SG.color, r * 3, 0.35);
        if (tick) for (let k = 0; k < steps; k++) glow.emit(along(k), k % 2 ? SG.trail : SG.color, r * 1.2, r * 0.2, SG.trailLife, 0.55);   // a short cyan-violet ribbon
        break;
      }
      case 'plunder': {
        const PL = this.plunder, a = juice.calm ? 0.6 : t * PL.spin + w;   // the coin flips end over end (held at a tilt in Reduce effects)
        U.rim.rotation.x = U.face.rotation.x = a;
        U.halo.scale.setScalar(1.6 + 0.15 * Math.sin(t * 30 + w));
        glow.hold(m.position, PL.color, r * 3, 0.3);
        if (tick) for (let k = 0; k < steps; k++) glow.emit(along(k), k % 2 ? PL.rim : PL.trail, r * 1.1, r * 0.2, PL.trailLife, 0.5);   // a short teal and gold streak
        break;
      }
      case 'glitter': {
        U.halo.scale.setScalar(1.5 + 0.2 * Math.sin(t * 25 + w));
        for (let k = 0; k < 6; k++) {                                          // the glitter swirling inside the bauble, flashing as it turns
          const f = U['f' + k], a = t * (5 + k) + w + k * 1.05, h = Math.sin(t * 3.1 + k * 2.3) * 0.55;
          f.position.set(Math.cos(a) * 0.8, h, Math.sin(a) * 0.8); f.rotation.set(t * (11 + k), t * (7 + k * 2), 0);
        }
        glow.hold(m.position, COL.glitter[0], r * 3, 0.3);
        if (tick) for (let s = 0; s < (this.fx.showcase ? 7 : 3); s++) {   // (the pick screen's stage: a longer trail of glints)
          glow.emit(_v.copy(m.position).addScaledVector(_a.randomDirection(), r * 1.5), COL.glitter[(Math.random() * 5) | 0], r * 1.2, 0, 0.35 + Math.random() * 0.3, 1, _b.randomDirection().multiplyScalar(0.06), 0.2);
        }
        break;
      }
    }
    b.lastTail.copy(tail);
  }
}
