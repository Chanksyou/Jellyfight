// The per-frame systems main.js runs in order. Each one owns one job and decides for itself
// whether it has anything to do in the current mode, so the frame loop stays a flat list of
// update calls. Shared state they read:
//   state.mode   'play' | 'creator' | 'layout'
//   state.look   the jelly's current look (size scales the creator camera and the shadow)
//   state.layout the dev layout editor, once it's been opened
//   state.debug  F3 overlay on/off
//   menuOpen()   true while the pause menu, a pick, the creator or the layout editor is up
import * as THREE from 'three';
import { juice } from './juice.js';
import { batcher, updateShown, upload } from './batch.js';
import { hitSpot } from './collision.js';
import { LOOK } from './look.js';
import { DRAWN } from './pacing.js';
import { drawScale } from './character.js';
import { ShadowShapes } from './shadow-shapes.js';
import { DIRS, ShadowCasts } from './shadow-casts.js';
import { GRID_GLSL, BAKED_LIGHT } from './baked-light.js';
import { BAKED_AO } from './baked-ao.js';
import { corruption, hills } from './vfx.js';
import { EliteCasts } from './elite-casts.js';

const IDLE = { speed: 0, walkSpeed: 1, vy: 0 };

// Frame time: clamps long frames, and slows the world to a crawl during hit-stop (and to juice.slow's speed)
export class Clock {
  constructor({ maxDt = 0.05, hitStopScale = 0.05 } = {}) {
    this.maxDt = maxDt;
    this.hitStopScale = hitStopScale;
    this.last = performance.now();
  }
  tick(now) {
    const dt = Math.max(0, Math.min(this.maxDt, (now - this.last) / 1000));   // never backwards: a frame's own time can be a little before the page's
    this.last = now;
    const slow = juice.stop > 0 ? this.hitStopScale : juice.slowT > 0 ? juice.slowK : 1;
    juice.stop = Math.max(0, juice.stop - dt);
    juice.slowT = Math.max(0, juice.slowT - dt);
    juice.scale = slow;   // what this frame's time was scaled by (effects that keep real time read it)
    return dt * slow;
  }
}

// The run itself: movement, attacks, enemies, pickups. Frozen while any menu is up.
export class GameplaySystem {
  constructor({ state, run, menuOpen }) { Object.assign(this, { state, run, menuOpen }); }
  update(dt) {
    if (this.state.mode === 'play' && !this.menuOpen()) this.run.update(dt);
    else { this.run.bubbles?.silenceAttacks?.(); this.run.covered?.(); }   // covered: a Treasure's line under it comes back (run.treasureLineBack)
  }
}

// The dev layout editor's own drag and orbit controls
export class LayoutSystem {
  constructor({ state }) { this.state = state; }
  update(dt) {
    if (this.state.mode === 'layout') this.state.layout.update(dt);
  }
}

// On-screen controls: shown only while playing, with the context button for the moment
export class TouchSystem {
  constructor({ state, touch, run, menuOpen, opening, isTouch }) { Object.assign(this, { state, touch, run, menuOpen, opening, isTouch }); }
  update(dt) {
    if (this.state.mode !== 'play') return;
    this.touch.show(this.isTouch && !this.menuOpen());
    // an act's opening: out of sight, but a thumb put down meanwhile holds the stick
    this.touch.el.style.opacity = this.opening() ? 0 : '';
    if (!this.run.tpc.intro && !this.opening()) this.touch.update(dt);   // the turn demo waits for a first run's opening look (camera.js intro): it would count as the player's own input
  }
}

// The jelly keeps breathing while nothing drives it: in the creator and behind a menu.
// (While playing, the run animates it.)
export class AvatarSystem {
  constructor({ state, player, menuOpen }) { Object.assign(this, { state, player, menuOpen }); }
  update(dt) {
    const { mode } = this.state;
    if (mode === 'creator') this.player.avatar.update(dt, { ...IDLE, grounded: true });
    else if (mode === 'play' && this.menuOpen()) this.player.avatar.update(dt, { ...IDLE, grounded: this.player.grounded });
  }
}

// Drops button presses nobody used this frame, so a tap behind a menu doesn't fire later
export class InputSystem {
  constructor({ state, input, menuOpen }) { Object.assign(this, { state, input, menuOpen }); }
  update() {
    if (this.state.mode !== 'play') return;
    if (this.menuOpen()) { this.input.consumeJump(); }
    this.input.consumeReset();
  }
}

// Where the camera is and what's in focus: third person while playing, a slow orbit in the
// creator, the editor's own view in layout mode. Screen shake goes on last.
export class CameraSystem {
  constructor({ state, camera, tpc, input, player, gfx, playerHeight, dom }) {
    Object.assign(this, { state, camera, tpc, input, player, gfx, playerHeight });
    this.spin = 0.6;
    this.drag = null;
    this.shake = new THREE.Vector3();
    this.baseFov = camera.fov;
    dom.addEventListener('pointerdown', (e) => { if (this.state.mode === 'creator') this.drag = { x: e.clientX }; });
    addEventListener('pointermove', (e) => { if (!this.drag) return; this.spin -= (e.clientX - this.drag.x) * 0.01; this.drag.x = e.clientX; });
    addEventListener('pointerup', () => { this.drag = null; });
    addEventListener('resize', () => { if (this.state.mode === 'creator') this.setCreatorView(); });
  }

  // leave room for the creator's panel: beside the jelly on wide screens, under it on narrow ones
  focusLook(key) {
    this.detail = key;
    this.spin = key === 'run' ? Math.PI : 0;
  }
  setCreatorView() {
    const w = innerWidth, h = innerHeight, wide = w > 640 || w >= h;
    this.camera.setViewOffset(w, h, wide ? Math.min(410, w * (w <= 640 ? 0.53 : 0.47)) / 2 : 0, wide ? 0 : h * 0.30, w, h);
  }
  clearCreatorView() { this.drag = null; this.camera.clearViewOffset(); }

  update(dt) {
    const { mode } = this.state;
    if (mode === 'layout') this.gfx.focus = this.state.layout.dist;
    else if (mode === 'creator') this.orbit(dt);
    else {
      this.tpc.holdFades = !!this.player.flight;   // a vent ride (camera.js)
      this.tpc.update(dt, this.input.consumeMouse(), this.state.follow || this.player.position);   // (follow: an act's opening, act-opening.js)
      this.gfx.focus = this.camera.position.distanceTo(this.player.position) + 0.005;
    }
    this.camera.position.add(juice.offset(this.shake));
    const wantFov = mode === 'play' ? this.baseFov + this.tpc.wide + juice.fov : this.baseFov;
    if (Math.abs(this.camera.fov - wantFov) > 1e-3) { this.camera.fov = wantFov; this.camera.updateProjectionMatrix(); }
  }

  orbit(dt) {
    // Keep the selected detail facing the player until they drag.
    const p = this.player.position, size = this.state.look.size * (this.player.avatar?.root.scale.x || 1);
    const narrow = innerWidth <= 640 && innerWidth < innerHeight;
    const key = this.detail, face = ['eyes','mouth','eyeColor','pattern'].includes(key);
    const hat = key === 'top' || key === 'topColor', lower = key === 'tentacles' || key === 'arms';
    const distance = LOOK.num(narrow ? 'creator-camera-distance-narrow' : 'creator-camera-distance', narrow ? 0.42 : 0.22);
    const zoom = key === 'run' ? LOOK.num('creator-rear', 2.8) : face ? LOOK.num('creator-face', 0.55) : hat || lower ? LOOK.num('creator-detail', 0.78) : 1;
    const d = distance * zoom * size * LOOK.num('jelly-scale', 1), fy = this.playerHeight * (face ? 0.8 : hat ? 0.92 : lower ? 0.32 : 0.55) * size;
    const yaw = this.player.facing + this.spin;
    this.camera.position.set(p.x + Math.sin(yaw) * d, p.y + fy + 0.02, p.z + Math.cos(yaw) * d);
    this.camera.lookAt(p.x, p.y + fy, p.z);
    this.gfx.focus = d;
  }
}

// The shadows' one shader: each instance is a square on the surface below its caster, showing that caster's cell of
// the shapes picture (shadow-shapes.js), sharp on the ground and softer the higher it is, faded into the room's haze.
// It reads the baked light grid where its caster stands (GRID_GLSL, the same light the furniture takes): the shadow
// leans and stretches away from where the light comes from, further the higher the caster, and is darker where the
// room is bright and one-sided, fainter in a dark corner or between lamps. The jelly's glow pushes the bugs' shadows
// away from it; act 4's sun takes over on its side of the line as the day comes; the arena has one fixed key light.
// The far half stretches, the near half stays: the darkest part is always under the creature (the landing cue).
const SHADOW_VERT = /* glsl */`
attribute vec4 look;   // its cell's corner in the picture (xy), how dark (z), how soft (w)
attribute vec3 caster;   // how high its caster is above the surface (x, m), 1 for the jelly's own (y; 2: a bug's cast shadow, shadow-casts.js; 2.5: the jelly's own, cast), how much of its cell the circle covers (z: the shape's own reach; a cast one's: 1 on open hills)
uniform vec3 jellyPos, keyDir, sunDir;
uniform float jellyReach, jellyPush, keyK, leanBase, leanPerM, stretchMax, shift, minDark, lightLo, lightHi, oneSided, softBetween, sunLine, sunK, sunCrisp, flicker, time;
varying vec2 vUv;
varying vec3 vLook;
varying float vJelly;
#ifdef HILLS
varying float vRim, vCast; varying vec4 vSlip; varying vec2 vCell;
uniform sampler2D uHills; uniform vec2 uHillsMap; uniform float castRows;
float hill(vec2 p) { return texture2D(uHills, p * uHillsMap.x + uHillsMap.y).r; }
#endif
${GRID_GLSL}
#include <common>
#include <fog_pars_vertex>
float shLum(vec3 L) { return dot(L, vec3(0.3, 0.59, 0.11)); }
void main() {
  vec3 position = position;
  #ifdef HILLS
  vCast = step(1.5, caster.y); vRim = 0.0;
  if (vCast > 0.5) {   // laid out already (ShadowCasts.lay): it only has to lie on the ground, bump by bump
    vUv = look.xy + (position.xz * 0.5 + 0.5) * vec2(${(1 / DIRS).toFixed(6)}, 1.0 / castRows); vLook = vec3(look.z, look.w, 0.0); vJelly = 0.15 * step(2.25, caster.y);   // (light through a jelly keeps a little of its colour)
    vCell = look.xy; vSlip = vec4(instanceMatrix[1].xy, instanceMatrix[1].w + position.z * instanceMatrix[0].w, instanceMatrix[1].z);   // (kept in the matrix, where a flat thing leaves room)
    vec4 g = vec4((instanceMatrix * vec4(position, 1.0)).xyz, 1.0); if (caster.z > 0.5) g.y = hill(g.xz) + 0.002;
    vec4 mvPosition = viewMatrix * g; mvPosition.xyz *= 0.995; gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
    return;
  }
  position.xz *= max(abs(position.x), abs(position.z)) / max(1e-4, length(position.xz));   // (the grid the cast ones need, made round)
  #endif
  vUv = look.xy + (position.xz * caster.z * 0.5 + 0.5) * ${(1 / 8).toFixed(4)};
  vec3 c = instanceMatrix[3].xyz;
  float hw = length(instanceMatrix[0].xyz), dark = look.z, soft = look.w;
  vec2 away = vec2(0.0);   // where the shadow is pushed, 0..about 1
  float light = 1.0;       // how much of its darkness the room's light gives it
  if (lbGridGain > 0.0) {
    vec3 g = (c + vec3(0.0, 0.06, 0.0) - lbGridMin) / lbGridStep + 0.5;   // the air just over the surface
    if (all(greaterThanEqual(g, vec3(0.0))) && all(lessThanEqual(g, lbGridDims))) {
      float xp = shLum(lbGridDir(g, 0.0)), xn = shLum(lbGridDir(g, 1.0)), up = shLum(lbGridDir(g, 2.0)), zp = shLum(lbGridDir(g, 4.0)), zn = shLum(lbGridDir(g, 5.0));
      vec2 from = vec2(xp - xn, zp - zn);   // the side the light comes from
      float total = (xp + xn + zp + zn + up) * lbGridGain, side = length(from) / max(xp + xn + zp + zn + up, 1e-5);
      away = -from / max(length(from), 1e-5) * side;
      light = max(minDark, smoothstep(lightLo, lightHi, total) * mix(1.0 - oneSided, 1.0, min(1.0, side * 2.0)));
      soft = min(1.0, soft + (1.0 - min(1.0, side * 2.0)) * softBetween);   // light from all round: a softer shadow
    }
  } else if (keyK > 0.0) away = -normalize(keyDir.xz) * keyK;   // the arena's key light
  if (caster.y < 0.5) {   // a bug near the jelly: its glow pushes the bug's shadow away from it (3D reach so floor/furniture stay independent)
    vec3 d3 = c - jellyPos;
    float r = length(d3), h = length(d3.xz);
    away += d3.xz / max(h, 1e-4) * jellyPush * max(0.0, 1.0 - r / jellyReach);
  } else {
    #ifdef HILLS
      away *= 0.28;   // subtle directional tail in the new world while its center stays directly underneath as the landing cue
    #else
      away = vec2(0.0);   // the jelly's own stays straight below it (but for the sun's)
    #endif
  }
  if (sunK > 0.0 && c.z < sunLine) {   // in act 4's sun: from it, crisper and longer as the day comes
    vec2 s = -normalize(sunDir.xz) * length(sunDir.xz) / max(sunDir.y, 0.2);
    away = mix(away, s, sunK);
    soft *= 1.0 - sunCrisp * sunK;
    light = mix(light, 1.0, sunK);
  }
  dark *= light * (1.0 + flicker * sin(time * 23.0 + c.x * 7.0) * sin(time * 17.0));
  vec4 p = instanceMatrix * vec4(position, 1.0);
  float k = length(away);
  if (k > 1e-4) {
    vec2 u = away / k, q = p.xz - c.xz;
    float along = max(0.0, dot(q, u)), st = min(stretchMax - 1.0, k * (leanBase + leanPerM * caster.x));
    p.xz += u * (along * st + hw * shift * (1.0 - caster.y) * min(1.0, k));
  }
  vLook = vec3(dark, soft, length(position.xz) * caster.z);
  vJelly = caster.y;
  #ifdef HILLS
  if (abs(c.y - hill(c.xz)) < 0.05) p.y = hill(p.xz) + 0.002;   // on open hills it lies on the slope (as a floor Warning does: vfx.js)
  #endif
  vec4 mvPosition = viewMatrix * p;
  #ifdef HILLS
  mvPosition.xyz *= 0.995;
  vRim = length(position.xz);
  #endif
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const SHADOW_FRAG = /* glsl */`
uniform sampler2D atlas;
uniform float core;
uniform vec3 jellyTint, bugTint;
varying vec2 vUv;
varying vec3 vLook;
varying float vJelly;
#ifdef HILLS
varying float vRim, vCast; varying vec4 vSlip; varying vec2 vCell; uniform sampler2D casts; uniform float castRows; uniform vec2 castDark;
#endif
#include <common>
#include <fog_pars_fragment>
void main() {
  vec2 s = texture2D(atlas, vUv).rg;
  float a = mix(s.r, s.g, vLook.y) * vLook.x * (1.0 - core * min(1.0, vLook.z));   // a little darker toward its middle
  #ifdef HILLS
  if (vCast > 0.5) {   // the picture was thrown a little aside of this bug's light: each bit of it is moved by what that is at its height (alpha), the dark under the body as the ground it is
    vec2 cell = vec2(${(1 / DIRS).toFixed(6)}, 1.0 / castRows), slip = vSlip.xy * cell, lo = vCell, hi = vCell + cell;
    vec3 c = texture2D(casts, clamp(vUv + slip * (vSlip.z - vSlip.w * texture2D(casts, vUv).a), lo, hi)).rgb; c.b = texture2D(casts, clamp(vUv + slip * vSlip.z, lo, hi)).b;
    a = 1.0 - (1.0 - mix(c.r, c.g, vLook.y) * vLook.x * castDark.x) * (1.0 - c.b * vLook.x * castDark.y * (1.0 - vLook.y)); }
  else a *= mix(1.0 - smoothstep(0.6, 1.0, vRim), 1.0, vJelly);   // red shows where black would not: no cut edge (the jelly's own stays whole: its landing cue)
  #endif
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      a *= exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
    #endif
  #endif
  gl_FragColor = vec4(jellyTint * vJelly + bugTint * (1.0 - vJelly) * (1.0 - 0.8 * a), a);   // the jelly's own takes a little of its colour; a corrupted bug's burns red at its edge (an Elite's too, in the jungle)
  #ifdef HILLS
  #include <colorspace_fragment>
  #endif
}`;

// what an Elite's or a boss's shadow is drawn from: its model, not its holder (which carries its health bar)
const bodyOf = (o) => o.model?.group || o.body || (o.model?.isObject3D ? o.model : null);
const shapeKey = (o) => `proxy:${o.kind ?? o.constructor.name}`;

// Soft shadows under the player, the bugs, the Elites and the bosses. The game draws no real shadows (no shadow
// maps: too costly on phones with this many lamps), so these are what ground them on the baked floor. All of them
// are one instanced draw, each the shape of its own model seen from above (shadow-shapes.js, drawn at load), turned
// with it and as big as it really is, on the surface straight below it (--bug-shadow-*, --elite-shadow-*,
// --jelly-shadow*, --shadow-*); one in the air (a flyer, a thrown bug, the jelly in a jump) has a wider, fainter,
// softer one at the height of that surface, found by a few casts a frame in turn and remembered, so the cost stays
// the same however big the crowd.
export class ShadowSystem {
  constructor({ state, scene, world, player, cfg, enemies, arena = false, moon = null, ground = null }) {
    Object.assign(this, { state, world, player, cfg, enemies, ground });
    this.shapes = new ShadowShapes();
    this.jellyCell = this.shapes.put('jelly', (x, z) => {   // the bell, with a soft tail behind it where the tentacles trail
      const d = Math.hypot(x, z - 0.12), bell = d < 0.22 ? 1 - d * 0.6 : Math.max(0, 0.87 * (0.5 - d) / 0.28);
      const t = (-z + 0.1) / 0.85, w = 0.24 * (1 - t), tail = t > 0 && t < 1 ? 0.55 * (1 - t) * Math.max(0, 1 - Math.abs(x) / Math.max(0.01, w)) : 0;
      return Math.max(bell, tail);
    }, 1);
    this.jellyHalf = cfg.radius * 1.3 * LOOK.num('jelly-shadow-size', 1.7) * drawScale();
    this.blobOpacity = LOOK.num('jelly-shadow', 0.5);
    this.blobFloor = LOOK.num('jelly-shadow-floor', 0.22);   // the faintest it gets, high in a jump: it stays the landing cue
    this.jelly = { visible: false, opacity: 0, scale: 0 };   // what the jelly's shadow is this frame (stories read it)
    const MAX = 160;
    this.casts = moon && hills.map && LOOK.num('shadow-cast', 1) ? new ShadowCasts(moon, 9) : null;   // the new world's bugs throw their own outline along the land's light
    const geo = (this.casts ? new THREE.PlaneGeometry(2, 2, 5, 5) : new THREE.CircleGeometry(1, 8)).rotateX(-Math.PI / 2);   // round, sized to the shape's reach: no clear corners drawn
    this.look = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('look', this.look);
    this.cast = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('caster', this.cast);
    const L = BAKED_LIGHT.uniforms, A = BAKED_AO.uniforms, n = (k, d) => ({ value: LOOK.num(k, d) });
    const moonLean = moon ? LOOK.num('shadow-wild-lean', 0.45) * Math.min(1.6, Math.hypot(moon.x, moon.z) / Math.max(0.35, moon.y)) : 0;
    this.u = {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), atlas: { value: this.shapes.texture }, core: n('shadow-core', 0.3),
      // the baked light grid and act 4's sun, shared with the room (not copies: they follow the act and the dawn)
      lbGrid: L.lbGrid, lbGridDay: L.lbGridDay, lbGridMin: L.lbGridMin, lbGridDims: L.lbGridDims, lbGridStep: L.lbGridStep, lbGridGain: L.lbGridGain, lbDayK: L.lbDayK,
      sunLine: A.sunLine, sunDir: A.sunDir, sunK: { value: 0 }, sunCrisp: n('shadow-sun-crisp', 0.8),
      jellyPos: { value: new THREE.Vector3(0, -1e4, 0) }, jellyReach: n('jelly-light-reach', 0.4), jellyPush: n('shadow-jelly-push', 0.6),
      jellyTint: { value: new THREE.Color() }, bugTint: { value: corruption.on ? new THREE.Color(LOOK.color('jungle-corrupt', '#ff1a0c')).multiplyScalar(LOOK.num('jungle-corrupt-shadow', 0.14)) : new THREE.Color(0) },
      ...(hills.map && { uHills: { value: hills.map }, uHillsMap: { value: new THREE.Vector2(hills.scale, hills.offset) } }),
      ...(this.casts && { casts: { value: this.casts.texture }, castRows: { value: this.casts.rows }, castDark: { value: new THREE.Vector2(LOOK.num('shadow-cast-dark', 0.88), LOOK.num('shadow-cast-touch-dark', 0.9)) } }),
      keyDir: { value: moon ? moon.clone() : new THREE.Vector3(...LOOK.nums('shadow-arena-key', [-0.4, 1, 0.5])) }, keyK: { value: arena ? LOOK.num('shadow-arena-lean', 0.6) : moonLean },
      leanBase: n('shadow-lean', 0.9), leanPerM: n('shadow-lean-per-m', 8), stretchMax: n('shadow-stretch-max', 2.5), shift: n('shadow-shift', 0.15),
      minDark: n('shadow-min-dark', 0.35), lightLo: n('shadow-light-lo', 0.05), lightHi: n('shadow-light-hi', 0.6), oneSided: n('shadow-one-sided', 0.4), softBetween: n('shadow-soft-between', 0.4),
      flicker: n('shadow-candle-flicker', 0), time: { value: 0 },
    };
    this.sunGain = LOOK.num('shadow-sun', 1);   // the sun's share of the shadows: this x act 4's daylight (--dawn-daylight*)
    this.jellyTintK = LOOK.num('shadow-jelly-tint', 0.15);
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u, defines: hills.map ? { HILLS: 1 } : {},
      vertexShader: SHADOW_VERT, fragmentShader: SHADOW_FRAG, transparent: true, depthWrite: false, fog: true,
    });
    this.bugs = new THREE.InstancedMesh(geo, mat, MAX);
    this.bugs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.bugs.count = 0;
    this.bugs.frustumCulled = false;   // its instances are everywhere; it is one draw either way
    this.elites = this.casts && LOOK.num('shadow-elite', 1) ? new EliteCasts(scene, this.casts, hills, this.u.bugTint) : null;
    this.bugs.renderOrder = -1;        // before transparent world meshes (wings, bubbles, glass) so floor shadows never paint on top of them
    this.linkStep = Math.max(1, Math.round(LOOK.num('shadow-link-step', 2)));   // a chain (a millipede): a spot under every this many links
    this.linkSize = LOOK.num('shadow-link-size', 0.75);        // each spot's radius, in the bug's own radius
    this.linkDark = LOOK.num('shadow-link-dark', 0.8);         // and its darkness against a whole bug's (they overlap)
    this.softPerM = LOOK.num('shadow-soft-per-m', 6);          // softness (0 sharp, 1 the soft copy) per metre above its surface
    this.bugDark = LOOK.num('bug-shadow', 0.75);
    this.bugSize = LOOK.num('bug-shadow-size', 1) * (corruption.on ? LOOK.num('jungle-corrupt-shadow-size', 1.5) : 1);
    this.bugReach = LOOK.num('bug-shadow-reach', 1.6) ** 2;   // what the camera shows round the jelly: further out is layers for little
    this.eliteDark = LOOK.num('elite-shadow', 0.7);
    this.eliteSize = LOOK.num('elite-shadow-size', 1.05);
    this.eliteReach = LOOK.num('elite-shadow-reach', 1.1);   // an Elite's or boss's shadow is cut off this far out, in its radius (a cord, a handle: thin far bits cost layers for little)
    this.airWiden = LOOK.num('bug-shadow-air-widen', 2.5);     // per metre of height, as the jelly's
    this.airFade = LOOK.num('bug-shadow-air-fade', 9);         // darkness / (1 + this * height)
    this.airFloor = LOOK.num('bug-shadow-air-floor', 0.2);     // never fainter than this share of its grounded darkness
    this.airDrop = LOOK.num('bug-shadow-air-drop', 3);         // no surface within this far below: no shadow
    this.looks = LOOK.num('bug-shadow-casts', 6);              // casts a frame, for the ones in the air and the big ones
    this.castEvery = LOOK.num('bug-shadow-cast-every', 6);     // frames a found surface is trusted for
    this.under = new WeakMap();                                // enemy -> { y: the surface below it, x, z, at: the frame it was found, has }
    this.frame = 0;
    this.castCursor = 0;
    this._m = new THREE.Matrix4(); this.own = { r: 1, mesh: { scale: { x: 1 } }, baseScale: 1, up: null }; this.ownDark = LOOK.num('shadow-cast-jelly', 1.9);   // the jelly, as throw() reads a bug
    this._s = new THREE.Vector3(); this._to = {};
    this.dirty = { m: false, c: false, l: false };
    scene.add(this.bugs);
    this.down = new THREE.Vector3(0, -1, 0);
    this.hit = hitSpot();
    this.hit2 = hitSpot();
    this.from = new THREE.Vector3();
    // the jelly is fluorescent: a small light of its own tints the floor and anything close
    this.glow = new THREE.PointLight(0x2ff0c4, LOOK.num('jelly-light', 0.9), LOOK.num('jelly-light-reach', 0.4), 2);
    this.glowHex = null;
    scene.add(this.glow);
  }
  // At load (main.js warmUp): draw every bug model the game has (enemies.looks, by model name) and each Elite and
  // boss given (their own models) from above into the shapes picture. Nothing is drawn after this.
  buildShapes(renderer, { looks, models, proxies }) {
    const S = this.shapes; this.renderer = renderer;
    if (this.elites) for (const o of proxies) if (o?.brain?.model?.holder) this.elites.warm(renderer, o.brain.model);
    const A = this.casts && this.player.avatar?.root;
    if (A) {   // the jelly's, as it hangs at rest
      const home = A.parent, at = A.position.clone(), turn = A.quaternion.clone(); A.position.set(0, 0, 0); A.quaternion.identity(); const g = new THREE.Group().add(A);
      this.casts.draw(renderer, 'jelly', g, this.cfg.radius * this.state.look.size); home?.add(A); A.position.copy(at); A.quaternion.copy(turn);
    }
    for (const { name, r } of models) {
      if (S.has(`bug:${name}`) || !looks[name]) continue;
      const { body, face, anim, shadowPose, shadowLinks } = looks[name]();
      if (shadowLinks) continue;   // a chain's shadow is a spot under each link (bugShadows)
      body.scale.multiplyScalar(r); face.scale.multiplyScalar(r);   // at its real size, as its rig expects (a millipede's chain is in metres)
      const g = new THREE.Group().add(body, face);
      if (anim) {   // a few still frames, so its rig puts its legs where they stand (a fresh model's legs aren't placed yet) and what trails or hangs settles, which a cast shadow shows
        const e = { root: g, mesh: body, face, pos: g.position, vel: new THREE.Vector3(), phase: 0, atk: null, hold: false, state: 'approach', stateT: 0, firedT: 0, r, baseScale: body.scale.x, grounded: true, T: {} };
        try { for (let i = 0; i < 4; i++) anim(1 / 60, e); } catch { /* a rig that needs more of a real bug: its rest pose */ }
      }
      shadowPose?.();   // (critters.js: a flyer's wings spread, say)
      if (this.casts) this.casts.draw(renderer, `bug:${name}`, g, r);
      const cell = S.draw(renderer, `bug:${name}`, g);
      if (cell !== S.cell('disc')) cell.half /= r;   // in the bug's own radius, as e.r is
    }
    for (const o of proxies) { const b = o && bodyOf(o); if (b && !S.has(shapeKey(o))) S.draw(renderer, shapeKey(o), b); }
    S.finish(); this.casts?.finish();
  }
  update(dt = 0) {
    if (this.state.mode === 'layout') return;
    this.dirty.m = this.dirty.c = this.dirty.l = false;
    const P = this.player.position, J = this.jelly, u = this.u;
    u.time.value += dt;
    u.jellyPos.value.copy(P);
    u.sunK.value = Math.min(1, BAKED_LIGHT.uniforms.lbDayK.value * this.sunGain);
    if (this.tintHex !== this.state.look.color) { this.tintHex = this.state.look.color; u.jellyTint.value.set(this.tintHex).multiplyScalar(this.jellyTintK); }
    this.glow.position.set(P.x, P.y + this.cfg.height * 0.65, P.z);
    if (this.glowHex !== this.state.look.color) { this.glowHex = this.state.look.color; this.glow.color.set(this.glowHex); }
    const hit = this.world.cast(this.from.copy(P).setY(P.y + this.cfg.height * 0.5), this.down, 3, null, false, this.hit);
    J.visible = !!hit;
    let n = 0;
    if (hit) {
      const h = Math.max(0, P.y - hit.point.y);
      J.scale = this.state.look.size * (1 + h * 4);
      J.opacity = Math.max(this.blobFloor, this.blobOpacity / (1 + h * 20));
      const cast = this.casts?.get('jelly');
      if (cast) { this.own.r = this.cfg.radius * this.state.look.size; n = this.throw(0, cast, this.own, P.x, hit.point.y, P.z, this.player.facing, h, J.opacity * this.ownDark, true); }
      else n = this.place(0, this.jellyCell, P.x, hit.point.y + 0.0008, P.z, this.player.facing, this.jellyHalf * J.scale, J.opacity, h, 1);
    }
    this.bugShadows(n);
  }
  // instance i: `cell`'s shape at (x, y, z), turned to `yaw`, `half` wide each way, `dark` at its darkest, `h` above its surface
  // (turn: a quaternion in place of yaw, for a bug lying on a slope)
  place(i, cell, x, y, z, yaw, half, dark, h, jelly = 0, reach = Infinity, turn = null) {
    const cr = Math.min(cell.crop ?? 1, reach / half), m = (turn ? this._m.makeRotationFromQuaternion(turn) : this._m.makeRotationY(yaw)).scale(this._s.set(half * cr, 1, half * cr)).setPosition(x, y, z), e = m.elements, sf = Math.min(1, h * this.softPerM);
    return this.write(i, e, h, jelly, cr, cell.u, cell.v, dark, sf);
  }
  // instance i: the outline a bug throws along the land's light (shadow-casts.js), a little away from the jelly's own light too, and on the slope it stands on
  // (jelly: its own, which stays right under it in a jump, where it will land)
  throw(i, cell, e, x, floor, z, yaw, h, dark, jelly = false) {
    const T = this.casts, u = this.u, J = u.jellyPos.value, S = this._s, to = this._to, jx = x - J.x, jz = z - J.z, near = Math.hypot(jx, floor - J.y, jz), push = u.jellyPush.value * Math.max(0, 1 - near / u.jellyReach.value) / Math.max(1e-4, Math.hypot(jx, jz));
    let lx = 0, lz = 0;
    if (e.up) { S.set(0, 0, 1).applyQuaternion(e.root.quaternion); yaw = Math.atan2(S.x, S.z); if (!h && e.up.y > 0.3) { lx = -e.up.x / e.up.y; lz = -e.up.z / e.up.y; } }
    const low = jelly ? 1 / (1 + h * 30) : 1, tx = T.x * T.long * low + jx * push, tz = T.z * T.long * low + jz * push, grown = e.r * Math.min(1, e.mesh.scale.x / (e.baseScale || 1)) * (1 + h * (jelly ? 4 : this.airWiden)), out = jelly ? 0 : Math.min(h, T.away);
    T.lay(cell, yaw, grown, tx, tz, to);
    const m = this._m.elements; m[0] = to.ax; m[1] = to.ax * lx + to.az * lz; m[2] = to.az; m[8] = to.bx; m[9] = to.bx * lx + to.bz * lz; m[10] = to.bz; m[3] = to.half; m[4] = to.eu; m[5] = to.ev; m[6] = to.tall; m[7] = to.mid; m[11] = 0; m[15] = 1;
    m[12] = x + to.x + tx * out; m[13] = floor + 0.0015 + to.x * lx + to.z * lz; m[14] = z + to.z + tz * out;
    return this.write(i, m, h, jelly ? 2.5 : 2, this.ground && Math.abs(this.ground(x, z) - floor) < 0.05 ? 1 : 0, to.u, to.v, dark, Math.min(1, h * this.softPerM));
  }
  write(i, e, h, jelly, cr, u, v, dark, sf) {
    const L = this.look.array, C = this.cast.array, M = this.bugs.instanceMatrix.array, d = this.dirty, c0 = i * 3, l0 = i * 4;
    let was;   // each buffer is sent only if a value differs from what it holds (float32 in the array, so compare after the write; bugShadows sends)
    for (let k = i * 16, j = 0; j < 16; j++, k++) { was = M[k]; M[k] = e[j]; if (M[k] !== was) d.m = true; }
    was = C[c0]; C[c0] = h; if (C[c0] !== was) d.c = true;
    was = C[c0 + 1]; C[c0 + 1] = jelly; if (C[c0 + 1] !== was) d.c = true;
    was = C[c0 + 2]; C[c0 + 2] = cr; if (C[c0 + 2] !== was) d.c = true;
    was = L[l0]; L[l0] = u; if (L[l0] !== was) d.l = true;
    was = L[l0 + 1]; L[l0 + 1] = v; if (L[l0 + 1] !== was) d.l = true;
    was = L[l0 + 2]; L[l0 + 2] = dark; if (L[l0 + 2] !== was) d.l = true;
    was = L[l0 + 3]; L[l0 + 3] = sf; if (L[l0 + 3] !== was) d.l = true;
    return i + 1;
  }
  // the surface straight below `e` (its y; null: none in reach). On the ground it is where it stands; in the air it is cast for, at most
  // `looks` of them a frame, and trusted `castEvery` frames (or until it moves horizontally past 5 cm)
  below(e, x, y, z, grounded, st) {
    let c = this.under.get(e);
    if (!c) this.under.set(e, c = { y: 0, x, z, at: -1e9, has: false });
    if (grounded) { c.y = y; c.x = x; c.z = z; c.at = this.frame; c.has = true; return y; }
    const moved = (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z) > 0.0025;
    if (this.frame - c.at >= this.castEvery || moved || (c.has && y < c.y - 0.01)) {   // time for a fresh look, moved over a new edge, or dropped below what it was last over
      if (st.left <= 0) return c.has ? c.y : null;
      st.left--;
      const hit = this.world.cast(this.from.set(x, y + 0.02, z), this.down, this.airDrop + 0.02, null, false, this.hit2);
      c.at = this.frame; c.x = x; c.z = z; c.has = !!hit; if (hit) c.y = hit.point.y;
    }
    return c.has ? c.y : null;
  }
  bugShadows(n) {
    const list = this.enemies?.list || [], inst = this.bugs, max = inst.instanceMatrix.count, P = this.player.position, S = this.shapes;
    const st = this._cast || (this._cast = { left: 0 }); st.left = this.looks;   // (kept: it counts this frame's casts)
    this.frame++; this.elites?.begin();
    const len = list.length, start = len ? this.castCursor++ % len : 0;
    for (let idx = 0; idx < len; idx++) {
      const e = list[(start + idx) % len];
      if (n >= max) break;
      if (e.dead || e.under) continue;
      const o = e.proxy, { x, y, z } = e.pos;
      let half, dark, grounded, yaw, cell;
      if (o) {   // an Elite or a boss: awake, on show and standing in the room (not hung on its wall, not a floating trap bubble)
        const hold = o.holder;
        if (!hold || !hold.visible || o.decor || (o.awake === false && o.state === 'idle') || (o.hangY != null && hold.position.y > (o.fightY ?? 0) + 0.03)) continue;
        const b = bodyOf(o), mine = b && S.has(shapeKey(o));
        cell = mine ? S.cell(shapeKey(o)) : S.cell('disc');
        if (mine) {   // as big and as turned as its model is now (it may still be growing in)
          const w = b.matrixWorld.elements;
          half = cell.half * Math.hypot(w[0], w[1], w[2]) * this.eliteSize; yaw = Math.atan2(w[8], w[10]);
        } else { half = e.r * 1.1 * this.eliteSize; yaw = 0; }
        dark = this.eliteDark; grounded = false;
      } else {
        if (!e.root.visible) continue;
        const dx = x - P.x, dz = z - P.z;
        if (dx * dx + dz * dz > this.bugReach) continue;
        cell = S.cell(e.shadowKey ||= `bug:${e.T.model || e.type}`);   // (its key made once)
        half = cell.half * e.r * this.bugSize * Math.min(1, e.mesh.scale.x / (e.baseScale || 1));   // grows in with the bug
        yaw = e.root.rotation.y; dark = this.bugDark;
        grounded = e.grounded;
      }
      const floor = this.below(e, x, y, z, grounded, st);
      if (floor == null) continue;
      const h = Math.max(0, y - floor);   // how far above its surface: wider, fainter and softer, as the jelly's
      if (e.shadowLinks) {   // a body that bends (a millipede): a soft spot under every few links, as the chain lies now
        const L = e.shadowLinks, spot = e.r * this.linkSize * Math.min(1, e.mesh.scale.x / (e.baseScale || 1)), d = Math.max(dark * this.airFloor, dark / (1 + h * this.airFade)) * this.linkDark;
        const k0 = e.mesh.scale.x, c = Math.cos(yaw), sn = Math.sin(yaw);   // (from the links' own places this frame, not last frame's matrices)
        for (let k = 0; k < L.length && n < max; k += this.linkStep) {
          const l = L[k].position, lx = l.x * k0, lz = l.z * k0, X = x + lx * c + lz * sn, Z = z - lx * sn + lz * c, hill = e.crawl;   // (hill: each on the slope under it)
          n = this.place(n, S.cell('disc'), X, (hill ? hill.at(X, Z) : floor) + 0.0015, Z, 0, spot, d, h, 0, Infinity, hill ? hill.flat(X, Z, spot) : null);
        }
        continue;
      }
      const m = this.elites && o?.brain?.model;
      if (m?.holder && this.elites.add(m, x, Math.max(y, floor + 0.1), z, floor, this.ground && Math.abs(this.ground(x, z) - floor) < 0.25, this.elites.dark)) continue;
      const thrown = !o && this.casts?.get(e.shadowKey);
      if (thrown) { n = this.throw(n, thrown, e, x, floor, z, yaw, h, Math.max(dark * this.airFloor, dark / (1 + h * this.airFade))); continue; }
      n = this.place(n, cell, x, floor + 0.0015, z, yaw, half * (1 + h * this.airWiden), Math.max(dark * this.airFloor, dark / (1 + h * this.airFade)), h, 0, o ? e.r * this.eliteReach * (1 + h * this.airWiden) : Infinity, e.up && !h ? e.root.quaternion : null);
    }
    this.elites?.end(this.renderer);
    inst.count = n;
    inst.visible = n > 0;
    if (n) {
      const d = this.dirty;
      if (d.m) upload(inst.instanceMatrix, n * 16);
      if (d.l) upload(this.look, n * 4);
      if (d.c) upload(this.cast, n * 3);
    }
  }
}

// Health, clock, minimap and markers
export class HudSystem {
  constructor({ state, hud, player, tpc, run }) { Object.assign(this, { state, hud, player, tpc, run }); }
  update() {
    if (this.state.mode === 'play') this.hud.update(this.player.position, this.player.facing, this.tpc.yaw, this.run.markers());
  }
}

// FPS counter and the F3 readout
export class DebugSystem {
  constructor({ state, hud, player, run, enemies, xpDrops, gfx, extra = () => '' }) {
    Object.assign(this, { state, hud, player, run, enemies, xpDrops, gfx, extra });
    this.fps = 0; this.frames = 0; this.since = performance.now();
    this.playFps = 0;   // the last reading while actually playing, shown next to the build in the pause menu
  }
  update() {
    // real time, not dt: dt is capped (Clock.maxDt), so it would hide a slow phone
    this.frames++;
    const now = performance.now(), secs = (now - this.since) / 1000;
    if (secs > 0.5) {
      this.fps = Math.round(this.frames / secs); this.frames = 0; this.since = now;
      if (this.state.mode === 'play' && !this.run.paused && document.getElementById('g-over')?.hidden) this.playFps = this.fps;
      const tag = document.getElementById('g-fps');
      if (tag && this.playFps) tag.textContent = ` · ${this.playFps} fps`;
    }
    if (!this.state.debug || this.state.mode !== 'play') return;
    const p = this.player.position, run = this.run;
    const r = this.gfx.renderer, f = this.gfx.frameInfo, m = r.info.memory, c = r.domElement;
    this.hud.setDebug(`${this.fps} fps | x ${p.x.toFixed(2)} y ${(p.y * 100).toFixed(1)} cm z ${p.z.toFixed(2)} | ${run.phase} t=${run.t.toFixed(0)}s | ${this.enemies.alive} enemies | ${this.xpDrops.list.length} XP | ${this.gfx.quality}\n`
      + `${f.calls} draws | ${(f.triangles / 1000).toFixed(0)}k tris | ${r.info.programs.length} shaders | ${m.geometries} geo ${m.textures} tex | dpr ${(r.getPixelRatio() * DRAWN.part).toFixed(2)} ${c.width}x${c.height}\n${this.extra()}`);
  }
}

// Draws the frame: first gathers the small moving things into instanced batches (batch.js)
export class RenderSystem {
  constructor({ gfx, statics, phone }) { this.gfx = gfx; this.statics = statics; this.phone = phone; }
  update() {
    const scene = batcher.scene, cam = this.gfx.camera;
    if (!scene) { cam?.updateMatrixWorld(); batcher.sync(false, cam); this.statics?.sync(); this.draw(); return; }
    updateShown(scene);                       // the frame's matrices, once: the batches read them and the renderer doesn't walk the scene again
    cam?.updateMatrixWorld();                 // camera has no parent, so updateShown doesn't visit it; needed for matrixWorldInverse
    scene.matrixWorldAutoUpdate = false;
    try { batcher.sync(true, cam, this.phone ? this.gfx.quality : 'high'); this.statics?.sync(); this.draw(); } finally { scene.matrixWorldAutoUpdate = true; }
  }
  // the render, with what only the batches draw out of its scene walk (batch.js, static-batch.js park)
  draw() {
    batcher.park(); this.statics?.park();
    try { this.gfx.render(); } finally { this.statics?.unpark(); batcher.unpark(); }
  }
}
