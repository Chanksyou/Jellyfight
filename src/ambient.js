// Ambient life: what moves in the room by itself. Plants lean a few millimetres and their leaves
// flutter; glassware shivers when something big lands near it. All of it is a few lines in the
// apartment's one shared shader patch (baked-ao.js), so it adds no draw, no light, no shader
// program and uploads nothing but these uniforms each frame.
//
//  - One clock (ambientTime) and four gusts (ambientGust: xyz where, w how hard, 0..1), shared by
//    every piece. Gust 0 is the jelly's own wake (how fast it moves); 1-3 are the last big hits
//    landing (fx.impact's 'impact' event). A piece fades a gust by distance (--ambient-reach).
//  - Which pieces move is plain data below (SWAY, RATTLE), by piece name. Act 4 is act 1's room, so
//    it gets the same list. mark() gives their meshes an `ambient` attribute (x: how far up the
//    plant, 0 at the pot; y: a glass's own phase), and zeros to every other mesh that shares one of
//    their materials, so the furniture batches group exactly as before.
//  - Rest pose is today's: with the switch off (Reduce effects, ?ambient=0) every vertex is where
//    the model has it. Numbers are --ambient-* in content/look.css.
//  - Cloth (the shower curtain, the sheer curtains, the roller shades) is pinned where it hangs from and ripples more toward its
//    hem: a slow wave runs across it, and a gust billows it away from where it came from. Its attribute is y < 0: minus how far
//    down the cloth the vertex hangs (0 at the rail, 1 at the hem).
//  - The sheer curtains (SHEER) are looser cloth: travelling folds, a bigger drift and a billow whose hem lags and overshoots
//    (sprung on the CPU per panel, ambientSheerPanel, each panel on its own spring so they never sway as one sheet). Their attribute
//    is y <= -2: -(2 + 2 * panel + how far down). At load each panel is cut into rows (so it bends down its height, not as one
//    rigid sheet) and x packs the room each vertex has behind and in front of it (roomAround: the window, its frame, the desk):
//    the cloth never moves further than that, so it never passes through them.
//  - Joints (HANG: ornaments swinging from their top; HINGE: the door leaves shivering on their hinge; ROCK: light bottles tipping
//    about their base) turn whole: the angle is sprung on the CPU each frame (update) and each vertex only names its joint,
//    x = -(joint + 1), so the shader rotates it about the joint's pivot (ambientPivot, ambientTurn). Drawn only: no collider
//    or matrix moves. A hit stirring the wind chime or a door says so on the bus ('stir'): its notes, a door's rattle.
// Later ambient tasks (floor light, status lights, smoke) hang off this same clock and gusts.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { EXPERIMENTS } from './experiments.js';
import { MeshBVH } from 'three-mesh-bvh';

// pieces by name (a copy's _2 / .001 suffix is ignored), and the layout editor's props by id
export const SWAY = ['Aloe', 'Monstera', 'Pilea', 'Pothos', 'Pothos_planter', 'Banana_vase', 'Rubber_plant', 'Snake_plant', 'Tall_snake_plant',
  'aloe', 'monstera', 'pothos', 'rubberPlant', 'snakePlant', 'spiderPlant', 'marbleSnake', 'stripedSnake'];
// glassware only: the Mug and the Kettle are Elites, so nothing shaped like them moves on its own
export const RATTLE = ['Glass_cup', 'Juice_glass', 'Cut-crystal_glass', 'Short_tumbler', 'Shot_glasses', 'Tumblers', 'Mason_jar',
  'Glass_mug', 'Crystal_pitcher', 'Carafe', 'Water_filter_pitcher', 'Glass_teapot'];
// cloth (curtains, shades, the bathroom towel, the dish cloth, the drawstring bag): hung from the top, moving more toward the hem (the roller shade's meshes are a tube, a rail and the sheet: only the sheet and rail swing)
export const CLOTH = ['Shower_curtain', 'Sheer_curtain', 'Roller_shade', 'Gray_towel', 'Dish_cloth', 'Drawstring_bag'];
// of the cloth, the loose sheer panels (their own folds, drift and lagging hem: --ambient-sheer-*)
export const SHEER = ['Sheer_curtain'];
// joints: ornaments that hang from their top, the door leaves (their nodes, apartment.js findDoors), light bottles that rock on their base
// (none shaped like an Elite: not the Mug, the Kettle or the Soap dispenser; and nothing in the baby corner)
export const HANG = ['Wind_chime', 'Crystal_suncatcher', 'Jellyfish_ornament', 'UFO_ornament', 'Hot-air_balloon', 'Disco-ball_mobile'];
export const HINGE = ['door-bath', 'door-bedroom', 'door-coat', 'door-front', 'door-laundry'];
// soft mesh -> its geometry before subdivideSoft: the light bake charts that one (tools/bake-light-page.js), as the game maps
// a piece's light (piece-light.js mapPieces) before ambient.mark subdivides it
export const FIRM = new WeakMap();
// a soft vertex's room below (roomBelow): measured out to ROOM_MAX (m); the dent stops ROOM_GAP short of what's there
const ROOM_MAX = 0.12, ROOM_GAP = '0.002';
// a sheer panel vertex's room behind and in front (roomAround): ROOM_STEPS steps of ROOM_STEP m each way, packed in x as
// (behind * ROOM_STEPS + in front + 1) * ROOM_PACK / (ROOM_STEPS² + 1), so x stays in (0, 1.5) (under the soft things' 2+)
const ROOM_STEPS = 121, ROOM_STEP = '0.005', ROOM_PACK = '1.4', SHEER_GAP = 0.01, SHEER_SPREAD = 0.015;
export const ROCK = ['Paper_towels', 'Lint_roller', 'Spray_bottle', 'Small_bottle', 'Lotion_bottle', 'Mouthwash', 'Toilet_spray', 'Detergent'];
const base = (name) => name.replace(/(\.\d+|_\d+)+$/, '');
// soft things that give where the jelly lands (act 4's Mushroom_pillow is hidden while its Elite lives)
export const PILLOW = ['Blue_pillow', 'Mustard_pillow', 'Olive_pillow', 'Left_pillow', 'Right_pillow', 'Fluffy_white_pillow', 'Knit_bolster', 'Mushroom_pillow',
  'Black_cat_plush', 'Brown_plush', 'Crowned_cow_plush', 'Dinosaur_plush', 'Dragon_head_plush', 'Plush_and_crochet_friends'];
export const SOFT = ['Corduroy_sofa', 'Lounge_chair', 'Bed', ...PILLOW];
const LISTS = { sway: SWAY, rattle: RATTLE, cloth: CLOTH, hang: HANG, hinge: HINGE, rock: ROCK, soft: SOFT };
export const kindOf = (name) => Object.keys(LISTS).find((k) => LISTS[k].includes(base(name))) || null;
const JOINTS = 32, PANELS = 8;   // uniform slots: joints and sheer panels in one scene (more are left still)
const v4s = (n) => Array.from({ length: n }, () => new THREE.Vector4());

const uniforms = {
  ambientOn: { value: 0 },        // 0 holds everything still
  ambientTime: { value: 0 },
  ambientGust: { value: [0, 1, 2, 3].map(() => new THREE.Vector4()) },
  ambientReach: { value: 0.3 },
  ambientSway: { value: new THREE.Vector4() },     // idle lean, idle flutter, gust push, gust flutter (m at a plant's tip)
  ambientKeys: { value: new THREE.Vector4() },   // pressed key id and depth, releasing id and depth
  ambientFinish: { value: new THREE.Vector4() },   // cloth, velvet, leaf transmission, close brush (m)
  ambientRattle: { value: new THREE.Vector2() },   // m, rad/s
  ambientCloth: { value: new THREE.Vector3() },    // idle ripple (m at the hem), gust billow (m at the hem), ripple rate (rad/s)
  ambientSheer: { value: new THREE.Vector4() },    // idle drift (m at the hem), billow (m at the hem), rate (rad/s), folds (rad/m)
  ambientSheerPanel: { value: v4s(PANELS) },       // each sheer panel: its level normal (x, z), its sprung billow at mid-height and at the hem
  ambientDent: { value: new THREE.Vector4() },     // where the jelly presses something soft (xyz) and how deep now (m)
  ambientDentShape: { value: new THREE.Vector4(0.22, 1.55, 1.85, 0.75) },   // base reach (m), pillow reach mul, pillow depth mul, outward bulge
  ambientDentShade: { value: 0 },                  // current crease darkening inside the dent (0 at rest)
  ambientPivot: { value: v4s(JOINTS) },            // each joint: the world point it turns about
  ambientTurn: { value: v4s(JOINTS) },             // ... and its turn (axis * angle, rad)
};
export const AMBIENT = { uniforms };

// (the vertex half of baked-ao.js's patch: a world-space offset for this vertex)
export const AMBIENT_VERTEX = /* glsl */`
  attribute vec2 ambient;
  uniform float ambientOn, ambientTime, ambientReach, ambientDentShade;
  uniform vec4 ambientGust[4], ambientSway, ambientDent, ambientDentShape;
  uniform vec2 ambientRattle;
  uniform vec4 ambientKeys, ambientFinish;
  // Extra diffuse light, so the fibres and thin leaves go dark with the room.
  float ambientSheen(vec3 p, vec3 normalW, vec3 eye) {
    if (ambient.x > 1.5 || ambient.y < 0.0) {
      float rim = 1.0 - min(1.0, abs(dot(normalize(eye - p), normalize(normalW))));
      float pile = ambient.x > 1.5 ? ambient.y : 0.0;
      return mix(ambientFinish.x, ambientFinish.y, pile) * rim * rim * rim;
    }
    if (ambient.x > 0.0 && ambient.y == 0.0) {
      // Window walls: -x in the bedroom, -z in the living room.
      vec3 windowDir = p.z > 8.0 ? vec3(-0.8, 0.6, 0.0) : vec3(0.0, 0.6, -0.8);
      vec3 n = normalize(normalW);
      float back = max(0.0, -dot(n, normalize(eye - p)) * dot(n, windowDir));
      return ambientFinish.z * ambient.x * back;
    }
    return 0.0;
  }
  uniform vec3 ambientCloth;
  uniform vec4 ambientSheer, ambientSheerPanel[${PANELS}], ambientPivot[${JOINTS}], ambientTurn[${JOINTS}];
  float ambientDentCrease(vec3 p, vec3 n) {
    if (ambientOn <= 0.0 || ambient.x < 1.5 || ambientDentShade <= 1e-4) return 0.0;
    float reach = ambientDentShape.x * mix(1.0, ambientDentShape.y, ambient.y);
    float u = length(p - ambientDent.xyz) / max(reach, 1e-4);
    if (u >= 1.0) return 0.0;
    float w = 1.0 - u * u;
    return clamp(ambientDentShade * w * w * smoothstep(-0.1, 0.4, normalize(n).y) * mix(1.0, 1.2, ambient.y), 0.0, 0.58);
  }
  vec3 ambientDentNormal(vec3 p, vec3 n) {
    if (ambientOn <= 0.0 || ambient.x < 1.5 || abs(ambientDent.w) < 1e-5) return n;
    float pil = ambient.y, reach = ambientDentShape.x * mix(1.0, ambientDentShape.y, pil);
    vec3 d = p - ambientDent.xyz;
    float u = length(d) / max(reach, 1e-4);
    if (u >= 1.0) return n;
    vec3 nn = normalize(n);
    float topMask = smoothstep(-0.2, 0.35, nn.y);
    float hl = length(d.xz);
    if (hl < 1e-4 || topMask <= 0.0) return n;
    float depth = ambientDent.w * mix(1.0, ambientDentShape.z, pil);
    float slope = depth * 4.0 * u * (1.0 - u * u) / max(reach, 1e-4) * topMask * 1.5;
    return normalize(nn - vec3(d.x / hl, 0.0, d.z / hl) * slope);
  }
  vec3 ambientOffset(vec3 p, vec3 n) {
    if (ambientOn <= 0.0 || (ambient.x == 0.0 && ambient.y == 0.0)) return vec3(0.0);
    if (ambient.y >= 2.0) {   // a whole key moves together, never its collision triangles
      float down = ambient.y == ambientKeys.x ? ambientKeys.y : (ambient.y == ambientKeys.z ? ambientKeys.w : 0.0);
      return vec3(0.0, -down, 0.0);
    }
    if (ambient.x > 1.5) {   // something soft: sinks under the jelly and puffs outward around it (y = 1 for pillows and plush; position-only so hard-normal seams never tear)
      float pil = ambient.y;
      float reach = ambientDentShape.x * mix(1.0, ambientDentShape.y, pil);
      vec3 d = p - ambientDent.xyz;
      float u = length(d) / max(reach, 1e-4);
      if (u >= 1.0 || abs(ambientDent.w) < 1e-5) return vec3(0.0);
      float depth = ambientDent.w * mix(1.0, ambientDentShape.z, pil);
      float w = 1.0 - u * u, sink = w * w;
      float topMask = smoothstep(-reach * 0.45, -0.01, d.y);
      vec3 off = vec3(0.0, -min(depth * sink * topMask, max(ambient.x - 2.0 - ${ROOM_GAP}, 0.0)), 0.0);   // never through what lies under it (roomBelow)
      float bulge = u * (1.0 - u) * (1.0 - u) * 6.75;
      float hl = length(d.xz);
      vec3 outDir = hl > 1e-4 ? vec3(d.x / hl, 0.0, d.z / hl) : vec3(0.0);
      off += outDir * (depth * bulge * ambientDentShape.w * mix(0.45, 1.0, pil) * topMask);
      float rim = smoothstep(0.25, 0.6, u) * (1.0 - smoothstep(0.6, 1.0, u));
      off.y += depth * rim * 0.22 * topMask * mix(0.6, 1.0, pil);
      return off;
    }
    if (ambient.x < 0.0) {   // a joint: the whole piece turns about its pivot by the angle Ambient.update sprung (Rodrigues)
      int j = int(-ambient.x + 0.5) - 1;
      vec3 q = p - ambientPivot[j].xyz, r = ambientTurn[j].xyz;
      float a = length(r);
      if (a < 1e-6) return vec3(0.0);
      vec3 k = r / a;
      return q * (cos(a) - 1.0) + cross(k, q) * sin(a) + k * (dot(k, q) * (1.0 - cos(a)));
    }
    float t = ambientTime, g = 0.0;
    vec3 push = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      vec3 d = p - ambientGust[i].xyz;
      d.y = 0.0;
      float k = ambientGust[i].w * smoothstep(ambientReach, 0.0, length(d));
      push += d / (length(d) + 0.01) * k;
      g += k;
    }
    g = min(g, 1.0);
    vec3 off = vec3(0.0);
    if (ambient.y < -1.5) {   // a sheer panel: loose fabric, folds travelling across it, the hem drifting most and lagging its billow
      float u = -ambient.y - 2.0, i = floor(u * 0.5), h = u - 2.0 * i, w = h * h, r = ambientSheer.z;
      vec4 P = ambientSheerPanel[int(i + 0.5)];
      vec3 face = vec3(P.x, 0.0, P.y), along = vec3(-P.y, 0.0, P.x);
      float x = dot(p, along);
      float folds = sin(x * ambientSheer.w - t * r + h * 1.3) + 0.5 * sin(x * ambientSheer.w * 0.53 + t * r * 0.61 - h * 2.0);
      float drift = sin(t * r * 0.37 + x * 1.1 - h * 0.8);
      off += face * (w * ambientSheer.x * (0.6 * folds + drift));
      vec3 slide = along * (w * ambientSheer.x * 0.35 * sin(t * r * 0.5 + x * 0.8 - h * 1.5));
      float crest = 0.75 + 0.25 * sin(x * ambientSheer.w * 0.5 + i * 1.7 + h * 0.9);   // the folds across a panel billow unevenly
      off += face * (w * ambientSheer.y * mix(P.z, P.w, h) * crest);
      if (ambient.x > 0.0) {   // never further than the room it has: behind (the window and its frame) and in front (roomAround)
        float k = floor(ambient.x * ${ROOM_STEPS * ROOM_STEPS + 1}.0 / ${ROOM_PACK} + 0.5) - 1.0, b = floor((k + 0.5) / ${ROOM_STEPS}.0);
        float o = dot(off, face), back = b * ${ROOM_STEP}, front = (k - b * ${ROOM_STEPS}.0) * ${ROOM_STEP};
        off += face * (clamp(o, -back, front) - o);
        slide *= smoothstep(0.0, 0.02, min(back, front));   // (and hardly slides along itself where it touches something)
      }
      return off + slide;
    }
    if (ambient.y < 0.0) {   // cloth: out of its own plane (its normal, level), the hem most
      float w = ambient.y * ambient.y, side = dot(p.xz, vec2(0.7, 0.9));
      vec3 face = vec3(n.x, 0.0, n.z);
      face = length(face) > 0.2 ? normalize(face) : vec3(0.0, 0.0, 1.0);
      float ripple = sin(t * ambientCloth.z - p.y * 2.6 + side * 3.1) + 0.5 * sin(t * ambientCloth.z * 1.7 + p.y * 1.3 - side * 5.3);
      off += face * (w * ambientCloth.x * ripple);
      float away = 0.0;   // which side of the cloth the gust is on: it billows to the other
      for (int i = 0; i < 4; i++) {
        vec3 d = p - ambientGust[i].xyz;
        d.y = 0.0;
        float k = ambientGust[i].w * smoothstep(ambientReach, 0.0, length(d));
        away += k * (dot(d, face) >= 0.0 ? 1.0 : -1.0);
      }
      off += face * (w * ambientCloth.y * away * (0.8 + 0.2 * sin(t * ambientCloth.z * 3.0 + side * 4.0)));
      return off;
    }
    if (ambient.x > 0.0) {
      float w = ambient.x * ambient.x, ph = dot(p.xz, vec2(1.7, 2.3));   // the tips bend most; neighbours out of step
      // The existing wake ignores height. Only leaves within reach of the bell part on contact.
      vec3 delta = p - ambientGust[0].xyz - vec3(0.0, 0.02, 0.0);
      float brush = 1.0 - smoothstep(0.015, 0.082, length(delta));
      off.xz += delta.xz * (w * brush * ambientFinish.w / (length(delta.xz) + 0.012));
      off.xz += vec2(sin(t * 0.9 + ph) + 0.4 * sin(t * 2.3 + ph * 1.7), cos(t * 0.7 + ph * 1.3)) * (w * ambientSway.x);
      float fl = sin(t * 7.0 + dot(p, vec3(31.0, 17.0, 23.0)));   // each leaf edge on its own beat
      off += vec3(fl, 0.5 * fl, -fl) * (w * (ambientSway.y + ambientSway.w * g));
      off += push * (w * ambientSway.z * (0.75 + 0.25 * sin(t * 9.0 + ph)));
    }
    if (ambient.y > 0.0) off.xz += vec2(sin(t * ambientRattle.y + ambient.y * 37.0), cos(t * ambientRattle.y * 1.3 + ambient.y * 53.0)) * (g * ambientRattle.x);
    return off;
  }`;

export class Ambient {
  constructor(calm = () => false, ajar = [], here = null) {   // calm: Reduce effects (or the device's reduced motion) holds everything still; ajar: door nodes left ajar; here(x, z): in the act's rooms
    this.here = here;
    this.uniforms = uniforms;
    this.enabled = EXPERIMENTS.ambient !== 0;
    this.calm = calm;
    this.next = 1;                // the hit slot the next gust takes
    this.marked = new Set();      // materials of marked meshes (later rooms' meshes that share them get zeros)
    this.pieces = [];             // marked pieces (stories)
    this.softMeshes = [];         // soft meshes still waiting for their room below (mark: roomBelow)
    this.joints = [];             // { kind, piece, pivot, at, ... }: one per hanging, door leaf or bottle, its slot its index
    this.panels = [];             // the sheer panels: { at, n, mid, hem }
    this.sheerMeshes = [];        // sheer panel meshes still waiting for their room behind and in front (mark: roomAround)
    this.ajar = new Set(ajar);    // door nodes a stage leaves ajar (they drift in the jelly's wake): main.js from stage.doors
    this.read();
    bus.on('impact', ({ pos, size }) => this.gust(pos, size / LOOK.num('ambient-gust-size', 0.08)));
    bus.on('land', ({ pos, drop, mesh }) => this.dent(pos, drop, mesh));
    this.dentAt = { d: 0, v: 0, pos: new THREE.Vector3(), active: false };   // damped spring for soft surfaces: depth (m), velocity (m/s), world point
  }

  read() {
    uniforms.ambientReach.value = LOOK.num('ambient-reach', 0.3);
    uniforms.ambientSway.value.set(LOOK.num('ambient-lean', 0.004), LOOK.num('ambient-flutter', 0.0008), LOOK.num('ambient-push', 0.015), LOOK.num('ambient-gust-flutter', 0.003));
    uniforms.ambientFinish.value.set(LOOK.num('ambient-fibre', 0.36), LOOK.num('ambient-velvet', 0.68), LOOK.num('ambient-leaf-light', 0.72), LOOK.num('ambient-brush', 0.012));
    this.travel = LOOK.num('ambient-key-travel', 0.0028);
    uniforms.ambientRattle.value.set(LOOK.num('ambient-rattle', 0.0015), LOOK.num('ambient-rattle-rate', 60));
    uniforms.ambientCloth.value.set(LOOK.num('ambient-cloth', 0.006), LOOK.num('ambient-cloth-billow', 0.05), LOOK.num('ambient-cloth-rate', 0.9));
    const deg = Math.PI / 180;
    uniforms.ambientSheer.value.set(LOOK.num('ambient-sheer', 0.02), LOOK.num('ambient-sheer-billow', 0.12), LOOK.num('ambient-sheer-rate', 0.5), LOOK.num('ambient-sheer-folds', 14));
    this.tune = {};
    this.tune.sheer = { reach: LOOK.num('ambient-sheer-reach', 0.6), lag: LOOK.num('ambient-sheer-lag', 2.4) };
    this.tune.hang = { idle: LOOK.num('ambient-hang', 4) * deg, most: LOOK.num('ambient-hang-gust', 12) * deg, rate: LOOK.num('ambient-hang-rate', 0.5),
      swing: LOOK.num('ambient-hang-swing', 2.6), settle: LOOK.num('ambient-hang-settle', 3), reach: LOOK.num('ambient-hang-reach', 0.6) };
    this.tune.hinge = { most: LOOK.num('ambient-hinge', 0.01), rate: LOOK.num('ambient-hinge-rate', 60), settle: LOOK.num('ambient-hinge-settle', 0.35),
      drift: LOOK.num('ambient-hinge-drift', 0.004), reach: LOOK.num('ambient-hinge-reach', 1.2) };
    this.tune.rock = { most: LOOK.num('ambient-rock', 6) * deg, wobble: LOOK.num('ambient-rock-wobble', 14), settle: LOOK.num('ambient-rock-settle', 0.5), reach: LOOK.num('ambient-rock-reach', 0.35) };
    uniforms.ambientDentShape.value.set(LOOK.num('ambient-dent-reach', 0.22), LOOK.num('ambient-dent-pillow-reach', 1.55), LOOK.num('ambient-dent-pillow', 1.85), LOOK.num('ambient-dent-bulge', 0.75));
    const w = LOOK.num('ambient-dent-bounce', 8), settle = LOOK.num('ambient-dent-settle', 0.22);
    const z = Math.min(0.95, 1 / Math.max(1e-3, w * settle)), s = Math.sqrt(1 - z * z);
    this.dentTune = {
      depth: LOOK.num('ambient-dent', 0.032), from: LOOK.num('ambient-dent-from', 0.04), settle, bounce: w,
      impulse: w * Math.exp((z / s) * Math.atan2(s, z)),   // initial speed per metre of target peak depth
      rest: LOOK.num('ambient-dent-rest', 0.45), shade: LOOK.num('ambient-dent-shade', 0.42),
    };
    this.fade = LOOK.num('ambient-gust-fade', 0.8);
    this.wake = LOOK.num('ambient-wake-speed', 0.8);
  }

  // a gust at pos, strength 0..1 (more than 1 is held at 1), in the oldest hit slot
  gust(pos, strength) {
    const s = Math.min(1, strength);
    if (!this.enabled || s <= 0.05) return;
    uniforms.ambientGust.value[this.next].set(pos.x, pos.y, pos.z, s);
    this.next = this.next % 3 + 1;
    if (!uniforms.ambientOn.value) return;
    for (const j of this.joints) {   // a door leaf near a hit shivers on its hinge (and rattles), the stronger hit winning
      if (j.kind !== 'hinge') continue;
      const k = s * smooth(this.tune.hinge.reach, Math.hypot(pos.x - j.at.x, pos.z - j.at.z));
      if (k <= 0.05 || k * j.most <= j.amp * Math.exp(-j.age / this.tune.hinge.settle)) continue;
      const ex = j.edge.z, ez = -j.edge.x;   // which way the free edge turns for +angle
      j.amp = k * j.most; j.age = 0; j.sign = ex * (j.at.x - pos.x) + ez * (j.at.z - pos.z) >= 0 ? 1 : -1;
      if (k > 0.2) bus.emit('stir', { kind: 'hinge', name: j.piece.name, pos: j.at, k });
    }
  }

  // The jelly landed on `mesh` (a drop of `drop` m): if that is something soft, it gives under the landing, then springs back (drawn only: no collider moves)
  dent(pos, drop, mesh) {
    if (!this.enabled || !uniforms.ambientOn.value || drop < this.dentTune.from || !isSoftPiece(mesh)) return;
    const k = 0.45 + 0.55 * Math.min(1, drop / 0.3);
    this.dentAt.pos.copy(pos);
    this.dentAt.active = true;
    this.dentAt.v = Math.max(this.dentAt.v, this.dentTune.depth * k * this.dentTune.impulse);
  }

  // How hard the gusts blow at `at` (0..1, out to `reach`; up 1 counts height too, 0 plan view only, as the shader does) and which way (out: unit xz), gusts from..to-1 (0: the jelly's wake, 1-3 the hits)
  blow(at, reach, out, from = 0, to = 4, up = 0) {
    let k = 0, x = 0, z = 0;
    const G = uniforms.ambientGust.value;
    for (let i = from; i < to; i++) {
      const dx = at.x - G[i].x, dz = at.z - G[i].z, d = Math.hypot(dx, dz), w = G[i].w * smooth(reach, Math.hypot(d, (at.y - G[i].y) * up));
      if (w <= 0) continue;
      k += w; x += dx / (d + 0.01) * w; z += dz / (d + 0.01) * w;
    }
    const l = Math.hypot(x, z);
    out.set(l > 1e-6 ? x / l : 0, 0, l > 1e-6 ? z / l : 0);
    return Math.min(1, k);
  }

  // each joint's and sheer panel's spring, a frame on (dt held to 1/30 s so a long frame never kicks it)
  joint(j, dt, t) {
    const T = uniforms.ambientTurn.value[j.slot], P = uniforms.ambientPivot.value[j.slot], M = j.piece.matrixWorld;
    j.pivot.copy(j.local).applyMatrix4(M); j.at.copy(j.atLocal).applyMatrix4(M);   // (a boss fight may move a piece: markMoved keeps its matrix current)
    if (j.edgeLocal) j.edge.copy(j.edgeLocal).transformDirection(M).multiplyScalar(j.width);
    if (j.kind === 'hinge') {
      j.age += dt;
      const H = this.tune.hinge, shiver = j.amp * Math.exp(-j.age / H.settle) * Math.sin(j.age * H.rate) * j.sign;
      if (j.drift) {   // ajar: it leans a touch with the jelly's wake and drifts back
        const k = this.blow(j.at, H.reach, _d, 0, 1);
        spring(j, k * j.driftMost * (_d.x * j.edge.z - _d.z * j.edge.x >= 0 ? 1 : -1), 0, 3, 1.5, dt);
      }
      const a = THREE.MathUtils.clamp(shiver + j.s.x, -j.most, j.most);
      P.set(j.pivot.x, j.pivot.y, j.pivot.z, 0);
      if (j.axisLocal) {
        _e.copy(j.axisLocal).transformDirection(M).normalize();
        T.set(_e.x * a, _e.y * a, _e.z * a, 0);
      } else T.set(0, a, 0, 0);
      return;
    }
    const C = this.tune[j.kind], k = this.blow(j.at, C.reach, _d, 0, 4, 1);   // (a hanging up by the ceiling isn't stirred from the floor below)
    if (j.kind === 'hang') {
      if (k > 0.3 && !j.stirred) bus.emit('stir', { kind: 'hang', name: j.piece.name, pos: j.at, k });
      j.stirred = k > 0.2;
      spring(j, _d.x * k * (C.most - C.idle), _d.z * k * (C.most - C.idle), C.swing, C.settle, dt);
      _e.set(j.s.x + C.idle * Math.sin(t * C.rate + j.phase), 0, j.s.y + 0.6 * C.idle * Math.sin(t * C.rate * 0.73 + j.phase * 1.9));
      const l = _e.length();
      if (l > C.most) _e.multiplyScalar(C.most / l);
      P.set(j.pivot.x, j.pivot.y, j.pivot.z, 0); T.set(-_e.z, 0, _e.x, 0);   // the bottom swings along _e
      return;
    }
    spring(j, _d.x * k * C.most, _d.z * k * C.most, C.wobble, C.settle, dt);
    _e.set(j.s.x, 0, j.s.y);
    const l = _e.length();
    if (l > C.most) { _e.multiplyScalar(C.most / l); j.s.set(_e.x, _e.z); }
    const r = l > 1e-6 ? (j.half.x * Math.abs(_e.x) + j.half.y * Math.abs(_e.z)) / (l * l) : 0;   // it tips on the edge of its base on the side it leans to (the base's box): the base stays planted
    P.set(j.pivot.x + _e.x * r, j.pivot.y, j.pivot.z + _e.z * r, 0); T.set(_e.z, 0, -_e.x, 0);   // the top tips along _e
  }

  panel(p, dt) {
    const k = this.blow(p.at, this.tune.sheer.reach, _d, 0), side = _d.x * p.n.x + _d.z * p.n.z;
    const target = k * (side >= 0 ? 1 : -1), f = p.feel;   // each panel a touch heavier or lighter: neighbours fall out of step
    p.mid.v += ((target - p.mid.x) * 16 * f - p.mid.v * 6) * dt; p.mid.x += p.mid.v * dt;   // the middle follows the gust closely
    const w = this.tune.sheer.lag * f;   // the hem lags behind it and overshoots
    p.hem.v += ((p.mid.x - p.hem.x) * w * w - p.hem.v * w * 0.4) * dt; p.hem.x += p.hem.v * dt;
    p.mid.x = THREE.MathUtils.clamp(p.mid.x, -1.2, 1.2); p.hem.x = THREE.MathUtils.clamp(p.hem.x, -1.4, 1.4);
    uniforms.ambientSheerPanel.value[p.slot].set(p.n.x, p.n.z, p.mid.x, p.hem.x);
  }

  // once a frame: the clock, the jelly's wake (gust 0), the hits fading out, and soft-surface give
  pressKey(board, at, dt) {
    const keys = uniforms.ambientKeys.value;
    let id = 0;
    if (board && Math.abs(at.y - board.height) < 0.004) {
      for (let i = 0; i < board.caps.length; i++) {
        const cap = board.caps[i];
        if (Math.abs(cap.x - at.x) <= board.pitch / 2 && Math.abs(cap.z - at.z) <= cap.halfWidth) { id = i + 2; break; }
      }
    }
    if (id !== keys.x) {
      const resume = id && id === keys.z ? keys.w : 0;
      if (keys.x) { keys.z = keys.x; keys.w = keys.y; }
      keys.x = id; keys.y = resume;
      if (id && !resume) bus.emit('stir', { kind: 'key', name: 'Keyboard', pos: at, k: 1 });
    }
    if (id) keys.y += (this.travel - keys.y) * (1 - Math.exp(-65 * dt));
    keys.w *= Math.exp(-33 * dt);
    if (keys.w < 0.00004) keys.z = keys.w = 0;
  }

  update(dt, at, speed, groundMesh = null) {
    uniforms.ambientOn.value = this.enabled && !this.calm() ? 1 : 0;
    uniforms.ambientTime.value = (uniforms.ambientTime.value + dt) % 600;   // shortcut: wraps every 10 min (one tiny twitch) so the sines stay precise on a phone
    const [wake, ...hits] = uniforms.ambientGust.value;
    wake.set(at.x, at.y, at.z, Math.min(1, speed / this.wake));
    for (const h of hits) h.w = Math.max(0, h.w - dt / this.fade);
    const on = uniforms.ambientOn.value, step = Math.min(dt, 1 / 30), t = uniforms.ambientTime.value;
    const keys = uniforms.ambientKeys.value, board = groundMesh?.userData?.keyboard;
    if (!on) keys.set(0, 0, 0, 0);
    else if (board || keys.x || keys.z) this.pressKey(board, at, dt);
    const D = this.dentAt, T = this.dentTune;
    if (on) {
      const resting = isSoftPiece(groundMesh);
      const target = resting ? T.depth * T.rest : 0;
      if (resting) {
        if (!D.active) { D.pos.copy(at); D.active = true; }
        else D.pos.lerp(at, Math.min(1, step * 14));
      }
      D.v += ((target - D.d) * T.bounce * T.bounce - D.v * 2 / T.settle) * step;
      D.d += D.v * step;
      if (!resting && Math.abs(D.d) < 1e-5 && Math.abs(D.v) < 1e-4) { D.d = D.v = 0; D.active = false; }
      uniforms.ambientDent.value.set(D.pos.x, D.pos.y, D.pos.z, D.d);
      uniforms.ambientDentShade.value = T.shade * Math.min(1.5, Math.max(0, D.d) / Math.max(1e-4, T.depth));
    } else {
      D.d = D.v = 0; D.active = false;
      uniforms.ambientDent.value.w = 0;
      uniforms.ambientDentShade.value = 0;
    }
    for (const j of this.joints) if (on) this.joint(j, step, t); else rest(j);
    for (const p of this.panels) if (on) this.panel(p, step); else { p.mid.x = p.mid.v = p.hem.x = p.hem.v = 0; }
  }

  // Give the moving pieces under root their `ambient` attribute (before statics.add: a batch copies its
  // geometries' attributes once). Called again for rooms loaded later.
  mark(root) {
    if (!this.enabled) return 0;
    root.updateMatrixWorld(true);
    const users = new Map();   // geometry -> how many meshes draw it
    root.traverse((o) => { if (o.isMesh) users.set(o.geometry, (users.get(o.geometry) || 0) + 1); });
    this.users = users;
    let n = 0;
    const walk = (o) => {
      if (!o.isMesh && o.userData?.usdcraft && !o.userData.ambient) {
        const k = this.usdcraft(o);
        if (k) { o.userData.ambient = k; this.pieces.push(o); n++; }
        return;
      }
      const kind = !o.isMesh && kindOf(o.name);
      if (kind && !o.userData.ambient) { o.userData.ambient = kind; this[kind](o); this.pieces.push(o); n++; return; }
      if (!kind) o.children.forEach(walk);
    };
    walk(root);
    // A batch is one material and one set of attributes: every other mesh drawn with a material that a
    // marked mesh uses gets zeros, and so does every mesh sharing a geometry that now has them, until none is left out
    const meshes = [];
    root.traverse((o) => { if (o.isMesh && !Array.isArray(o.material)) meshes.push(o); });
    for (let more = true; more;) {
      more = false;
      for (const o of meshes) if (o.geometry.attributes.ambient) this.marked.add(o.material);
      for (const o of meshes) {
        if (o.geometry.attributes.ambient || !this.marked.has(o.material)) continue;
        o.geometry.setAttribute('ambient', new THREE.BufferAttribute(new Float32Array(o.geometry.attributes.position.count * 2), 2));
        more = true;
      }
    }
    if (this.softMeshes.length) { roomBelow(this.softMeshes, root, this.here); this.softMeshes = []; }
    if (this.sheerMeshes.length) { roomAround(this.sheerMeshes, root); this.sheerMeshes = []; }
    return n;
  }

  // a marked mesh's own geometry: a copy when another piece draws the same one (that piece mustn't move with it)
  own(m) {
    const g = m.geometry;
    if ((this.users.get(g) || 0) > 1 && !g.attributes.ambient) { m.geometry = g.clone(); m.geometry.boundsTree = g.boundsTree; }   // (same vertices: the collision world's tree still fits)
    return m.geometry;
  }

  meshes(piece) {
    const out = [];
    piece.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && (o.material.isMeshStandardMaterial || o.material.isMeshLambertMaterial || o.material.isMeshPhongMaterial)) out.push(o); });
    return out;
  }

  // The meshes of a piece grouped by where they stand (touching in plan view, 2 cm apart counts): root(i) names i's group
  clusters(list) {
    const boxes = list.map((m) => new THREE.Box3().setFromObject(m)), group = list.map((_, i) => i);
    const root = (i) => (group[i] === i ? i : (group[i] = root(group[i])));
    const touch = (a, b) => a.min.x <= b.max.x + 0.02 && b.min.x <= a.max.x + 0.02 && a.min.z <= b.max.z + 0.02 && b.min.z <= a.max.z + 0.02;
    for (let i = 0; i < list.length; i++) for (let j = 0; j < i; j++) if (touch(boxes[i], boxes[j])) group[root(i)] = root(j);
    return { boxes, root };
  }

  // A plant: a piece can hold several plants (pots side by side), so its meshes are grouped by where they
  // stand (touching in plan view). In each group the pot (a mesh standing on the group's bottom, under
  // 60% of its height) holds still, and above the pot's rim (or a quarter of the way up) each vertex
  // moves by how far up the plant it is.
  sway(piece) {
    const list = this.meshes(piece).filter((m) => { for (let o = m; o && o !== piece; o = o.parent) if (!o.visible) return false; return true; });
    const { boxes, root } = this.clusters(list);
    const v = new THREE.Vector3(), mat = new THREE.Matrix4();
    for (const r of new Set(list.map((_, i) => root(i)))) {
      const ids = list.map((_, i) => i).filter((i) => root(i) === r);
      const box = new THREE.Box3();
      ids.forEach((i) => box.union(boxes[i]));
      const h = box.max.y - box.min.y, pots = ids.filter((i) => boxes[i].min.y <= box.min.y + 0.01 && boxes[i].max.y - boxes[i].min.y < 0.6 * h);
      const rim = pots.length ? Math.max(...pots.map((i) => boxes[i].max.y)) : box.min.y + 0.25 * h;
      for (const i of ids) {
        const m = list[i], g = this.own(m), pos = g.attributes.position;
        if (g.attributes.ambient) continue;
        const a = new Float32Array(pos.count * 2);
        if (!pots.includes(i)) {
          if (m.isInstancedMesh) m.getMatrixAt(0, mat).premultiply(m.matrixWorld); else mat.copy(m.matrixWorld);
          for (let k = 0; k < pos.count; k++) a[2 * k] = THREE.MathUtils.clamp((v.fromBufferAttribute(pos, k).applyMatrix4(mat).y - rim) / Math.max(0.01, box.max.y - rim), 0, 1);
        }
        g.setAttribute('ambient', new THREE.BufferAttribute(a, 2));
      }
    }
  }

  // Glassware: the whole piece shivers together, on its own phase, only in a gust
  rattle(piece) {
    const phase = 0.1 + (this.pieces.length * 0.618) % 1;
    for (const m of this.meshes(piece)) {
      const g = this.own(m);
      if (g.attributes.ambient) continue;
      const a = new Float32Array(g.attributes.position.count * 2);
      for (let i = 1; i < a.length; i += 2) a[i] = phase;
      g.setAttribute('ambient', new THREE.BufferAttribute(a, 2));
    }
  }

  // Cloth: a piece can hold several hangings (the roller shades, one a window), so its meshes are grouped by where
  // they hang; in each group a vertex is marked by how far down it is between the highest point (the rail, which holds
  // still) and the lowest (the hem). A hanging nothing patched yet (the shower curtain, built apart from the apartment)
  // gets the ripple in its own shader.
  cloth(piece) {
    const list = this.meshes(piece).filter((m) => { for (let o = m; o && o !== piece; o = o.parent) if (!o.visible) return false; return true; });
    const { boxes, root } = this.clusters(list), v = new THREE.Vector3(), mat = new THREE.Matrix4();
    for (const r of new Set(list.map((_, i) => root(i)))) {
      const ids = list.map((_, i) => i).filter((i) => root(i) === r), box = new THREE.Box3();
      ids.forEach((i) => box.union(boxes[i]));
      // the cloth is the tall part (a rail, a roller tube or a cassette is under 10 cm): it hangs from its own top, and what
      // sits above that (the rod, the cassette) holds still
      const tall = ids.filter((i) => boxes[i].max.y - boxes[i].min.y >= 0.1);
      if (!tall.length) continue;
      const top = Math.max(...tall.map((i) => boxes[i].max.y));
      for (const i of ids) {
        const m = list[i];
        let g = this.own(m);
        if (g.attributes.ambient) continue;
        const panel = SHEER.includes(base(piece.name)) && tall.includes(i) ? this.sheerPanel(boxes[i]) : -1;
        if (panel >= 0) { g = cutRows(m, LOOK.num('ambient-sheer-row', 0.12)); this.sheerMeshes.push({ m, n: this.panels[panel].n }); }   // rows to bend down its height
        const pos = g.attributes.position, a = new Float32Array(pos.count * 2);
        if (m.isInstancedMesh) m.getMatrixAt(0, mat).premultiply(m.matrixWorld); else mat.copy(m.matrixWorld);
        for (let k = 0; k < pos.count; k++) {
          const h = THREE.MathUtils.clamp((top - v.fromBufferAttribute(pos, k).applyMatrix4(mat).y) / Math.max(0.01, top - box.min.y), 0, 1);
          a[2 * k + 1] = panel < 0 ? -h : h > 0 ? -(2 + 2 * panel + h) : 0;   // a sheer panel: -(2 + 2 * panel + how far down), 0 at the rail
        }
        g.setAttribute('ambient', new THREE.BufferAttribute(a, 2));
        if (m.material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) clothShader(m.material);
      }
    }
  }

  // a sheer panel's slot: it billows out of its own thin side (-1: no slot left, it ripples like the other cloth)
  sheerPanel(box) {
    if (this.panels.length >= PANELS) return -1;
    const size = box.getSize(new THREE.Vector3()), n = size.x < size.z ? V(1, 0, 0) : V(0, 0, 1);
    const slot = this.panels.length, feel = [1, 0.82, 1.12, 0.9, 1.06, 0.86, 1.16, 0.94][slot];
    this.panels.push({ slot, feel, at: box.getCenter(new THREE.Vector3()), n, mid: { x: 0, v: 0 }, hem: { x: 0, v: 0 } });
    return this.panels.length - 1;
  }

  // A joint: these meshes turn whole about `pivot` (world). Each vertex names the joint's slot (x = -(slot + 1)).
  fasten(kind, piece, meshes, pivot, box, more = {}) {
    if (this.joints.length >= JOINTS || !meshes.length) return null;
    const slot = this.joints.length, inv = piece.matrixWorld.clone().invert();
    for (const m of meshes) {
      const g = this.own(m);
      if (g.attributes.ambient) continue;
      g.setAttribute('ambient', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => (i % 2 ? 0 : -(slot + 1))), 2));
    }
    const j = { kind, piece, slot, local: pivot.clone().applyMatrix4(inv), atLocal: box.getCenter(new THREE.Vector3()).applyMatrix4(inv), pivot: pivot.clone(), at: box.getCenter(new THREE.Vector3()),
      box: box.clone(), s: new THREE.Vector2(), v: new THREE.Vector2(), amp: 0, age: 0, sign: 1, phase: (slot * 2.399) % (2 * Math.PI), ...more };
    this.joints.push(j);
    return j;
  }

  // Something soft: its cloth-like meshes (not a wooden frame) are subdivided where triangles are too wide to dent,
  // then marked x = 2 (y = 1 for pillows and plush, which give more than cushions). A draped cloth sheet on a soft
  // piece (the lounge chair's smiley blanket) gets curtain cloth physics instead.
  soft(piece) {
    const y = PILLOW.includes(base(piece.name)) ? 1 : 0, v = new THREE.Vector3(), mat = new THREE.Matrix4();
    for (const m of this.visible(piece)) {
      let g = this.own(m);
      if (g.attributes.ambient) continue;
      if (isDrapedCloth(m)) {
        g = subdivideSoft(m, 0.08);
        const pos = g.attributes.position, box = new THREE.Box3().setFromObject(m), h = Math.max(0.01, box.max.y - box.min.y);
        const a = new Float32Array(pos.count * 2);
        if (m.isInstancedMesh) m.getMatrixAt(0, mat).premultiply(m.matrixWorld); else mat.copy(m.matrixWorld);
        for (let k = 0; k < pos.count; k++) a[2 * k + 1] = -THREE.MathUtils.clamp((box.max.y - v.fromBufferAttribute(pos, k).applyMatrix4(mat).y) / h, 0, 1);
        g.setAttribute('ambient', new THREE.BufferAttribute(a, 2));
        if (m.material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) clothShader(m.material);
        continue;
      }
      if (!isSoft(m)) continue;
      g = subdivideSoft(m, y ? 0.08 : 0.14);
      g.setAttribute('ambient', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).map((_, i) => (i % 2 ? y : 2 + ROOM_MAX)), 2));   // x = 2 + its room below (roomBelow; unmeasured: all the room a dent needs)
      this.softMeshes.push(m);
    }
  }

  visible(piece) { return this.meshes(piece).filter((m) => { for (let o = m; o && o !== piece; o = o.parent) if (!o.visible) return false; return m.visible && piece.visible; }); }

  // An ornament: each hanging in the piece (grouped by where it hangs, like a plant's pots) swings from its top
  hang(piece) {
    const list = this.visible(piece), { boxes, root } = this.clusters(list);
    for (const r of new Set(list.map((_, i) => root(i)))) {
      const ids = list.map((_, i) => i).filter((i) => root(i) === r), box = new THREE.Box3();
      ids.forEach((i) => box.union(boxes[i]));
      const c = box.getCenter(new THREE.Vector3());
      this.fasten('hang', piece, ids.map((i) => list[i]), V(c.x, box.max.y, c.z), box);
    }
  }

  // A door leaf: it turns about its node's own up axis (where apartment.js swings it open), by at most --ambient-hinge at its free edge
  hinge(piece) {
    const list = this.visible(piece), box = new THREE.Box3(), pivot = new THREE.Vector3().setFromMatrixPosition(piece.matrixWorld), v = new THREE.Vector3(), far = new THREE.Vector3();
    let width = 0;
    for (const m of list) {
      box.expandByObject(m);
      const pos = m.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld).sub(pivot).setY(0);
        if (v.length() > width) { width = v.length(); far.copy(v); }
      }
    }
    if (width < 0.1) return;
    const H = this.tune.hinge, edge = far.clone().normalize();
    this.fasten('hinge', piece, list, pivot, box, { width, edge: far.clone(), edgeLocal: edge.clone().transformDirection(piece.matrixWorld.clone().invert()), most: H.most / width, driftMost: H.drift / width, drift: this.ajar.has(piece.name) });
  }

  // A light bottle: it tips about its base's rim; its flat shadow on the shelf (no height) holds still
  rock(piece) {
    const list = this.visible(piece).filter((m) => new THREE.Box3().setFromObject(m).getSize(V()).y > 0.002), box = new THREE.Box3();
    list.forEach((m) => box.expandByObject(m));
    if (!list.length) return;
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    this.fasten('rock', piece, list, V(c.x, box.min.y, c.z), box, { half: new THREE.Vector2(size.x / 2, size.z / 2) });
  }

  // A USDCraft prop: each child mesh carries its physics role in userData.usdcraft (soft, cloth, sway, hinge)
  usdcraft(piece) {
    let primary = null;
    const v = new THREE.Vector3(), mat = new THREE.Matrix4(), inv = piece.matrixWorld.clone().invert();
    for (const m of this.visible(piece)) {
      const meta = m.userData?.usdcraft;
      if (!meta || meta.kind === 'solid') continue;
      const g = this.own(m), pos = g.attributes.position;
      if (g.attributes.ambient) continue;
      if (meta.kind === 'soft') {
        if (!isSoft(m)) continue;
        g.setAttribute('ambient', new THREE.BufferAttribute(new Float32Array(pos.count * 2).map((_, i) => (i % 2 ? 0 : 2)), 2));
        primary ||= 'soft';
      } else if (meta.kind === 'cloth') {
        const box = new THREE.Box3().setFromObject(m), h = Math.max(0.01, box.max.y - box.min.y);
        const a = new Float32Array(pos.count * 2);
        mat.copy(m.matrixWorld);
        for (let k = 0; k < pos.count; k++) {
          a[2 * k + 1] = -THREE.MathUtils.clamp((box.max.y - v.fromBufferAttribute(pos, k).applyMatrix4(mat).y) / h, 0, 1);
        }
        g.setAttribute('ambient', new THREE.BufferAttribute(a, 2));
        if (m.material.onBeforeCompile === THREE.Material.prototype.onBeforeCompile) clothShader(m.material);
        primary ||= 'cloth';
      } else if (meta.kind === 'sway') {
        const box = new THREE.Box3().setFromObject(m), h = Math.max(0.01, box.max.y - box.min.y);
        const a = new Float32Array(pos.count * 2);
        mat.copy(m.matrixWorld);
        for (let k = 0; k < pos.count; k++) {
          a[2 * k] = THREE.MathUtils.clamp((v.fromBufferAttribute(pos, k).applyMatrix4(mat).y - box.min.y) / h, 0, 1);
        }
        g.setAttribute('ambient', new THREE.BufferAttribute(a, 2));
        primary ||= 'sway';
      } else if (meta.kind === 'hinge' && Array.isArray(meta.pivot) && Array.isArray(meta.axis)) {
        const pivot = V(...meta.pivot).applyMatrix4(piece.matrixWorld);
        const box = new THREE.Box3().setFromObject(m), far = new THREE.Vector3();
        let width = 0;
        for (let k = 0; k < pos.count; k++) {
          v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld).sub(pivot);
          if (v.length() > width) { width = v.length(); far.copy(v); }
        }
        if (width < 0.02) continue;
        const H = this.tune.hinge, edge = far.clone().normalize();
        const axisLocal = V(...meta.axis).normalize();
        this.fasten('hinge', piece, [m], pivot, box, {
          width, edge: far.clone(), edgeLocal: edge.clone().transformDirection(inv),
          axisLocal, most: Math.min(H.most / width, 0.18), driftMost: 0, drift: false,
        });
        primary = 'hinge';
      }
    }
    return primary;
  }
}

// draped cloth sheet on a soft piece (the lounge chair's smiley checkerboard blanket)
const isDrapedCloth = (m) => { const a = [].concat(m.material)[0]; return !!a && a.side === THREE.DoubleSide && !!a.map && a.roughness >= 0.5 && !a.transparent; };
// cloth-like (rough, not drawn wood): upholstery, bedding, plush
const isSoft = (m) => { const a = [].concat(m.material)[0]; return !!a && a.roughness >= 0.5 && !/bump:/.test(a.name) && !a.transparent && !isDrapedCloth(m); };
const isSoftPiece = (m) => {
  if (!m || !isSoft(m)) return false;
  for (let o = m; o; o = o.parent) if (o.userData?.usdcraft?.kind === 'soft' || kindOf(o.name) === 'soft') return true;
  return false;
};
// How far each soft vertex can sink before it meets something under it (the sheet under the throw, the mattress a
// pillow leans into): a ray straight down to the first surface facing up, kept in its attribute as x = 2 + that room
// (m, at most ROOM_MAX: past the deepest dent), so the dent stops short of it instead of showing what's hidden beneath. Drawn only, at load.
function roomBelow(soft, root, here) {
  let top = root;
  while (top.parent) top = top.parent;
  const solid = [], reach = new THREE.Box3(), trees = new Map(), c0 = new THREE.Vector3();
  top.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || !o.geometry?.attributes.position) return;
    for (let q = o; q; q = q.parent) if (!q.visible) return;
    const mat = [].concat(o.material)[0];
    if (mat && !mat.transparent && mat.visible !== false) solid.push({ o, box: new THREE.Box3().setFromObject(o) });
  });
  const ray = new THREE.Ray(), local = new THREE.Ray(), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), hitW = new THREE.Vector3();
  const DOWN = new THREE.Vector3(0, -1, 0), seen = new Map();
  for (const m of soft) {
    const g = m.geometry, pos = g.attributes.position, nrm = g.attributes.normal, amb = g.attributes.ambient;
    reach.setFromObject(m);
    if (here && !here(...reach.getCenter(c0).toArray().filter((_, i) => i !== 1))) continue;   // (out of the act's rooms: never landed on, never measured)
    reach.min.y -= ROOM_MAX;
    const near = solid.filter((c) => c.box.intersectsBox(reach)).map((c) => { const inv = c.o.matrixWorld.clone().invert(); return { ...c, inv, far: ROOM_MAX * inv.getMaxScaleOnAxis() }; });
    for (const c of near) if (!trees.has(c.o.geometry)) trees.set(c.o.geometry, c.o.geometry.boundsTree || new MeshBVH(c.o.geometry));
    nm.getNormalMatrix(m.matrixWorld);
    seen.clear();
    for (let k = 0; k < pos.count; k++) {
      if (amb.getX(k) < 1.5) continue;
      if (!nrm || n.fromBufferAttribute(nrm, k).applyMatrix3(nm).y < 0.2) continue;   // (a side or an underside: what it sinks past is itself)
      v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld);
      // a subdivided soft mesh repeats each corner: one ray per 2 cm spot (and 1 cm of height)
      const key = ((Math.round(v.x * 50) + 1024) * 4096 + Math.round(v.y * 100) + 2048) * 2048 + Math.round(v.z * 50) + 1024;
      let room = seen.get(key);
      if (room === undefined) {
        room = ROOM_MAX;
        ray.set(v.setY(v.y - 0.001), DOWN);
        for (const c of near) {
          const b = c.box;
          if (b.min.y > v.y || b.max.y < v.y - ROOM_MAX || b.max.x < v.x || b.min.x > v.x || b.max.z < v.z || b.min.z > v.z) continue;
          local.copy(ray).applyMatrix4(c.inv);
          const h = trees.get(c.o.geometry).raycastFirst(local, THREE.FrontSide, 0, c.far);   // the first surface facing up (its own underside faces away)
          if (!h) continue;
          const d = v.y - hitW.copy(h.point).applyMatrix4(c.o.matrixWorld).y;
          if (d >= 0 && d < room) room = d;
        }
        seen.set(key, room);
      }
      amb.setX(k, 2 + room);
    }
    amb.needsUpdate = true;
  }
}

// How far each sheer panel vertex can move out of its panel's plane before it meets something: one ray each way
// along the panel's level normal n per vertex, and two beside it across the panel (the window frame and wall behind, the vanity desk and chair in front;
// a vertex already inside something gets no room that way). Packed into the vertex's x (ROOM_*), less SHEER_GAP. At load only.
function roomAround(list, root) {
  let top = root;
  while (top.parent) top = top.parent;
  const reach = ROOM_STEPS * +ROOM_STEP, solid = [], trees = new Map(), box = new THREE.Box3();
  const skip = (o) => { for (let q = o; q; q = q.parent) if (!q.visible || q.name === 'Traversal' || SHEER.includes(base(q.name))) return true; return false; };
  top.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh || !o.geometry?.attributes.position || !o.layers.isEnabled(0) || skip(o)) return;
    const mat = [].concat(o.material)[0];
    if (mat && mat.visible !== false) solid.push({ o, box: new THREE.Box3().setFromObject(o) });   // (the window's glass too)
  });
  const ray = new THREE.Ray(), local = new THREE.Ray(), v = new THREE.Vector3(), hitW = new THREE.Vector3(), dir = new THREE.Vector3();
  const steps = (d) => THREE.MathUtils.clamp(Math.floor((d - SHEER_GAP) / +ROOM_STEP), 0, ROOM_STEPS - 1);
  for (const { m, n } of list) {
    box.setFromObject(m).expandByScalar(reach);
    const near = solid.filter((c) => c.box.intersectsBox(box)).map((c) => ({ ...c, inv: c.o.matrixWorld.clone().invert() }));
    for (const c of near) if (!trees.has(c.o.geometry)) trees.set(c.o.geometry, c.o.geometry.boundsTree || new MeshBVH(c.o.geometry));
    const pos = m.geometry.attributes.position, amb = m.geometry.attributes.ambient;
    const room = (sign) => {   // metres along sign * n to the first surface (either face), at most reach: the least of three rays
      let best = reach;   // 1.5 cm apart across the panel (the cloth also moves a little along itself, and an edge never slips between)
      dir.copy(n).multiplyScalar(sign);
      for (const s of [-SHEER_SPREAD, 0, SHEER_SPREAD]) best = Math.min(best, cast(s));
      return best;
    };
    const cast = (s) => {
      let best = reach;
      ray.set(v, dir);
      ray.origin.x -= n.z * s; ray.origin.z += n.x * s;
      for (const c of near) {
        if (!ray.intersectsBox(c.box) && !c.box.containsPoint(v)) continue;
        local.copy(ray).applyMatrix4(c.inv);
        const h = trees.get(c.o.geometry).raycastFirst(local, THREE.DoubleSide);
        if (!h) continue;
        const d = hitW.copy(h.point).applyMatrix4(c.o.matrixWorld).distanceTo(ray.origin);
        if (d < best) best = d;
      }
      return best;
    };
    for (let k = 0; k < pos.count; k++) {
      if (amb.getY(k) > -2 || amb.getY(k) === 0) continue;   // (the rail row holds still anyway)
      v.fromBufferAttribute(pos, k).applyMatrix4(m.matrixWorld);
      amb.setX(k, (steps(room(-1)) * ROOM_STEPS + steps(room(1)) + 1) * +ROOM_PACK / (ROOM_STEPS * ROOM_STEPS + 1));
    }
    amb.needsUpdate = true;
  }
}

// A hanging sheet modelled as one strip of columns (each a vertex at the rail and one at the hem, as act 3's sheer
// panels are) cut into rows no taller than `row` m, so it can bend down its height: every attribute is carried
// down each column in a straight line. Anything else is left as it is. Drawn only, at load.
function cutRows(m, row) {
  const g = m.geometry, pos = g.attributes.position;
  if (!pos || pos.count < 4) return g;
  let lo = Infinity, hi = -Infinity;
  for (let k = 0; k < pos.count; k++) { lo = Math.min(lo, pos.getY(k)); hi = Math.max(hi, pos.getY(k)); }
  const tops = new Map(), bots = new Map(), key = (k) => `${pos.getX(k).toFixed(4)},${pos.getZ(k).toFixed(4)}`, eps = (hi - lo) * 1e-3;
  for (let k = 0; k < pos.count; k++) {
    const y = pos.getY(k);
    if (Math.abs(y - hi) < eps) tops.set(key(k), k); else if (Math.abs(y - lo) < eps) bots.set(key(k), k); else return g;
  }
  if (tops.size !== bots.size || [...tops.keys()].some((c) => !bots.has(c))) return g;
  const e = m.matrixWorld.elements, scaleY = Math.hypot(e[4], e[5], e[6]);
  const rows = Math.max(1, Math.ceil(((hi - lo) * scaleY) / row));
  const box = new THREE.Box3().setFromBufferAttribute(pos), wide = box.max.x - box.min.x >= box.max.z - box.min.z ? 'getX' : 'getZ';
  const cols = [...tops.keys()].map((c) => [tops.get(c), bots.get(c)]).sort((a, b) => pos[wide](a[0]) - pos[wide](b[0]));
  const out = new THREE.BufferGeometry(), n = cols.length * (rows + 1);
  for (const [name, at] of Object.entries(g.attributes)) {
    const sz = at.itemSize, arr = new Float32Array(n * sz);
    cols.forEach(([t, b], c) => { for (let r = 0; r <= rows; r++) for (let j = 0; j < sz; j++) arr[(c * (rows + 1) + r) * sz + j] = at.getComponent(t, j) + (at.getComponent(b, j) - at.getComponent(t, j)) * (r / rows); });
    out.setAttribute(name, new THREE.BufferAttribute(arr, sz));
  }
  const idx = [];
  for (let c = 0; c + 1 < cols.length; c++) for (let r = 0; r < rows; r++) {
    const a = c * (rows + 1) + r, b = a + rows + 1;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  out.setIndex(idx);
  out.computeVertexNormals();
  out.computeBoundingBox(); out.computeBoundingSphere();
  if (g.boundsTree) out.boundsTree = new g.boundsTree.constructor(out);
  FIRM.set(m, g);
  m.geometry = out;
  return out;
}

// Longest-edge bisection on a soft mesh's visual geometry so flat cushion/pillow tops have interior vertices to dent (never touches boundsTree/colliders)
function subdivideSoft(m, maxEdge) {
  const g = m.geometry, pos = g.attributes.position;
  if (!pos) return g;
  const idx = g.index, triCount = (idx ? idx.count : pos.count) / 3, max2 = maxEdge * maxEdge, M = m.matrixWorld;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const vi = (i) => (idx ? idx.getX(i) : i);
  let need = false;
  for (let t = 0; t < triCount && !need; t++) {
    a.fromBufferAttribute(pos, vi(3 * t)).applyMatrix4(M);
    b.fromBufferAttribute(pos, vi(3 * t + 1)).applyMatrix4(M);
    c.fromBufferAttribute(pos, vi(3 * t + 2)).applyMatrix4(M);
    if (a.distanceToSquared(b) > max2 || b.distanceToSquared(c) > max2 || c.distanceToSquared(a) > max2) need = true;
  }
  if (!need) return g;
  const names = Object.keys(g.attributes), sizes = names.map((k) => g.attributes[k].itemSize);
  const stride = sizes.reduce((s, n) => s + n, 0), nOff = names.includes('normal') ? sizes.slice(0, names.indexOf('normal')).reduce((s, n) => s + n, 0) : -1;
  const pOff = sizes.slice(0, names.indexOf('position')).reduce((s, n) => s + n, 0);
  const readV = (k) => {
    const v = new Float32Array(stride);
    let o = 0;
    for (let i = 0; i < names.length; i++) {
      const at = g.attributes[names[i]], sz = sizes[i];
      v[o++] = at.getX(k);
      if (sz > 1) v[o++] = at.getY(k);
      if (sz > 2) v[o++] = at.getZ(k);
      if (sz > 3) v[o++] = at.getW(k);
    }
    return v;
  };
  const mid = (u, v) => {
    const r = new Float32Array(stride);
    for (let i = 0; i < stride; i++) r[i] = 0.5 * (u[i] + v[i]);
    if (nOff >= 0) {
      const l = Math.hypot(r[nOff], r[nOff + 1], r[nOff + 2]);
      if (l > 1e-6) { r[nOff] /= l; r[nOff + 1] /= l; r[nOff + 2] /= l; }
    }
    return r;
  };
  // Each pass marks every too-long edge and splits each triangle at all its marked edges: an edge split on one side only
  // leaves a crack the dent opens into a dark slash. Corners are welded by position once (v.id, so both triangles of a
  // seam agree on an edge) and keep their world position, so a pass compares numbers only
  const wx = [], wy = [], wz = [], weld = new Map(), mids = new Map();
  const corner = (k) => {
    const v = readV(k), key = `${v[pOff]},${v[pOff + 1]},${v[pOff + 2]}`;
    v.id = weld.get(key);
    if (v.id === undefined) { a.set(v[pOff], v[pOff + 1], v[pOff + 2]).applyMatrix4(M); v.id = wx.push(a.x) - 1; wy.push(a.y); wz.push(a.z); weld.set(key, v.id); }
    return v;
  };
  const len2 = (u, v) => (wx[u.id] - wx[v.id]) ** 2 + (wy[u.id] - wy[v.id]) ** 2 + (wz[u.id] - wz[v.id]) ** 2;
  const edge = (u, v) => (u.id < v.id ? u.id * 1e7 + v.id : v.id * 1e7 + u.id);
  let tris = [];
  for (let t = 0; t < triCount; t++) tris.push([corner(vi(3 * t)), corner(vi(3 * t + 1)), corner(vi(3 * t + 2))]);
  for (let pass = 0; pass < 10 && tris.length < triCount + 12000; pass++) {
    const long = new Set();
    for (const t of tris) for (let e = 0; e < 3; e++) if (len2(t[e], t[(e + 1) % 3]) > max2) long.add(edge(t[e], t[(e + 1) % 3]));
    if (!long.size) break;
    const next = [], split = (t) => {
      let best = -1, bestD = -1;
      for (let e = 0; e < 3; e++) {
        const d = long.has(edge(t[e], t[(e + 1) % 3])) ? len2(t[e], t[(e + 1) % 3]) : -1;
        if (d > bestD) { bestD = d; best = e; }
      }
      if (best < 0) { next.push(t); return; }
      const [v0, v1, v2] = [t[best], t[(best + 1) % 3], t[(best + 2) % 3]], q = mid(v0, v1), k = edge(v0, v1);   // the halves and the new middle edge are unmarked
      q.id = mids.get(k);
      if (q.id === undefined) { q.id = wx.push((wx[v0.id] + wx[v1.id]) / 2) - 1; wy.push((wy[v0.id] + wy[v1.id]) / 2); wz.push((wz[v0.id] + wz[v1.id]) / 2); mids.set(k, q.id); }
      split([v0, q, v2]); split([q, v1, v2]);
    };
    for (const t of tris) split(t);
    tris = next;
  }
  const out = new THREE.BufferGeometry(), nVerts = tris.length * 3;
  let off = 0;
  for (let i = 0; i < names.length; i++) {
    const sz = sizes[i], arr = new Float32Array(nVerts * sz);
    for (let t = 0; t < tris.length; t++) for (let c0 = 0; c0 < 3; c0++) {
      const v = tris[t][c0], baseI = (3 * t + c0) * sz;
      for (let j = 0; j < sz; j++) arr[baseI + j] = v[off + j];
    }
    out.setAttribute(names[i], new THREE.BufferAttribute(arr, sz));
    off += sz;
  }
  if (idx) {
    const arr = new (nVerts > 65535 ? Uint32Array : Uint16Array)(nVerts);
    for (let i = 0; i < nVerts; i++) arr[i] = i;
    out.setIndex(new THREE.BufferAttribute(arr, 1));
  }
  if (g.boundsTree) out.boundsTree = new g.boundsTree.constructor(out, { indirect: true });
  out.boundingBox = g.boundingBox ? g.boundingBox.clone() : (out.computeBoundingBox(), out.boundingBox);
  out.boundingSphere = g.boundingSphere ? g.boundingSphere.clone() : (out.computeBoundingSphere(), out.boundingSphere);
  if (!Array.isArray(m.material)) {
    const mat = m.material.clone();
    mat.onBeforeCompile = m.material.onBeforeCompile;
    if (m.material.defaultAttributeValues) mat.defaultAttributeValues = { ...m.material.defaultAttributeValues };
    m.material = mat;
  }
  FIRM.set(m, g);
  m.geometry = out;
  return out;
}
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _d = new THREE.Vector3(), _e = new THREE.Vector3();
const smooth = (reach, d) => { const x = THREE.MathUtils.clamp(1 - d / reach, 0, 1); return x * x * (3 - 2 * x); };   // GLSL's smoothstep(reach, 0, d)
// a damped spring on j.s toward (x, z): w its rate (rad/s), settle how long (s) its swing takes to die away
function spring(j, x, z, w, settle, dt) {
  j.v.x += ((x - j.s.x) * w * w - j.v.x * 2 / settle) * dt; j.v.y += ((z - j.s.y) * w * w - j.v.y * 2 / settle) * dt;
  j.s.x += j.v.x * dt; j.s.y += j.v.y * dt;
}
function rest(j) {
  j.s.set(0, 0); j.v.set(0, 0); j.amp = 0; j.stirred = false;
  uniforms.ambientTurn.value[j.slot].set(0, 0, 0, 0);
}

// A hanging built outside the apartment's shared patch: only the ripple, in its own shader (same uniforms)
function clothShader(m) {
  m.defaultAttributeValues = { ...m.defaultAttributeValues, ambient: [0, 0] };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>' + AMBIENT_VERTEX)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec3 ambOff = ambientOffset((modelMatrix * vec4(transformed, 1.0)).xyz, mat3(modelMatrix) * objectNormal);
        if (ambOff != vec3(0.0)) { mvPosition.xyz += mat3(viewMatrix) * ambOff; gl_Position = projectionMatrix * mvPosition; }`);
  };
  m.needsUpdate = true;
}
