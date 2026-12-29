// Behind the death screen. In the new world the jelly's light goes out: it sinks to ash in still black water, under the night of the
// land it died in (that land's `--place-*` colours) with the Elderbell's light far off (`--death-wild-*`). In the apartment:
// the player's own jelly (a copy of it and what it wears, like the win
// screen's) lying dried out on cracked dry land under a dusty sun, the title screen's look gone dry.
// It slumps into a flat puddle with its tentacles splayed out across the mud, and fades to a dull
// husk over its first moment (`death-dry-time`; the end screen's numbers wait for it), then holds still until a new run starts.
import * as THREE from 'three';
import { UnderwaterBackdrop } from './main-menu.js';
import { LastPulse } from './last-pulse.js';
import { LOOK } from './look.js';
import { pageWorld } from './stages.js';
import { drawScale } from './character.js';
import { juice } from './juice.js';
import { freezeBell, tintSkin } from './bell-flex.js';
import { freezeArm } from './arms.js';

// it sags and settles: fast at first, then ever slower, no overshoot (the shape of --ui-ease-settle)
const ease = (u) => 1 - (1 - u) ** 4;

export class DriedOut {
  constructor(run) {
    this.run = run;
    this.camera = run.tpc.camera;
    this.world = pageWorld();
    this.land = new UnderwaterBackdrop(run.scene, this.camera, this.world ? 'death-wild' : 'death-land');
    if (this.world) for (const [k, of] of [['deep', 'high'], ['shallow', 'low'], ['glow', 'glow'], ['ground', 'near'], ['far', 'far']]) this.land.material.uniforms[k].value.set(LOOK.color(`place-${this.world}-${of}`, '#0a2023'));
    this.active = false;
    this.husk = new THREE.Color();
  }

  // the jelly (and what it wears) copied onto the land, alone, with materials of its own to dry out
  copy(source) {
    const clone = source.clone(true);
    // the tentacles move by rewriting geometry shared with the real ones: hide them, the splat draws its own
    const live = [], copied = [], hide = new Set((this.run.player.avatar?.tentacles?.list || []).flatMap((T) => [T.mesh, T.tip]));
    source.traverse((o) => live.push(o)); clone.traverse((o) => copied.push(o));
    live.forEach((o, i) => { if (hide.has(o)) copied[i].visible = false; });
    clone.traverse((o) => {
      o.layers.set(30);
      if (o.isSprite) o.visible = false;   // its halo: the glow is gone
      if (!o.isMesh || !o.material) return;
      const dry = (m) => {
        const c = m.clone();
        c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey;   // clone() drops them: the bell's (bell-flex.js) keeps its built shaders, at rest (unless frozen below); the oral arms' bend (arms.js)
        freezeBell(m, c); freezeArm(m, c);   // the bell and arms keep the bend they died in, like the riders
        c.userData.from = { color: m.color?.clone(), emissive: m.emissive?.clone(), opacity: m.opacity };
        this.mats.push(c);
        return c;
      };
      o.material = Array.isArray(o.material) ? o.material.map(dry) : dry(o.material);
    });
    return clone;
  }

  begin() {
    this.cancel();
    const R = this.run;
    this.active = true; this.t = 0; this.runId = R.runId; this.mats = [];
    this.reduced = juice.calm || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.world) this.pulse = new LastPulse(R, this.reduced);
    this.saved = { position: this.camera.position.clone(), quaternion: this.camera.quaternion.clone(), focus: R.gfx.focus, hud: R.hud.el.hidden };
    R.hud.el.hidden = true;   // just the jelly and the land
    this.at = R.player.position.clone(); this.h = R.cfg.height * drawScale();
    this.husk.set(this.world ? LOOK.color('death-wild-husk', '#7f9296') : LOOK.color('death-husk', '#d8b98c'));
    this.jelly = new THREE.Group();
    this.body = this.copy(R.player.mesh);
    if (this.pulse) this.body.traverse((part) => {
      if (part.userData.eyelid || part.userData.lip) this.pulse.expression.push([part, part.scale.y]);
    });
    this.body.position.set(0, 0, 0); this.body.rotation.set(0, 0, 0);   // (the real one stands where the jelly is)
    this.jelly.add(this.body);
    this.jelly.add(this.splat = this.splayed());
    R.scene.add(this.jelly);
    document.body.classList.toggle('light-out', !!this.world);
    document.body.classList.add('dried-out');   // a lighter veil over the land (look.css)
    this.frame(0);
  }

  // the hunting tentacles laid out flat on the mud from under the rim, each in its own lazy wave
  splayed() {
    const A = this.run.player.avatar, rig = A?.tentacles, group = new THREE.Group();
    if (!rig) return group;
    const unit = this.h * (A.look?.size || 1), spread = 1 + LOOK.num('death-jelly-spread', 0.35);
    rig.list.forEach((T, i) => {
      const mat = T.mat.clone(); mat.emissiveIntensity = T.baseGlow;   // (as it rests, not mid-strike)
      mat.userData.from = { color: T.mat.color.clone(), emissive: T.baseEmissive.clone(), opacity: T.mat.opacity };
      this.mats.push(mat);
      const a = T.angle, r0 = Math.hypot(T.anchor.x, T.anchor.z) * unit * spread * 0.9, L = rig.length * unit * 0.8, w = rig.thick * unit * 1.2;
      const pts = Array.from({ length: 9 }, (_, k) => {
        const s = k / 8, b = a + Math.sin(s * 5 + i * 2.3) * 0.28 * s + (i % 2 ? 0.2 : -0.2) * s * s;   // curling as it goes
        const r = this.world ? r0 * .65 + s * L * .19 : r0 + s * L;
        return new THREE.Vector3(Math.sin(b) * r, this.world ? unit * .5 - s * L * .61 : w, Math.cos(b) * r);
      });
      const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, w, 5), mat);
      tube.layers.set(30);
      group.add(tube);
    });
    return group;
  }

  update(dt) {
    if (!this.active) return;
    if (this.run.runId !== this.runId) { this.cancel(); return; }
    this.t += dt;
    this.frame(dt);
  }

  frame(dt) {
    if (this.pulse) {
      const { gone, flash, pulse } = this.pulse.frame(this);
      if (gone < 1) this.mats.forEach((m, i) => {
        const f = m.userData.from, fade = Math.min(1, gone * (1 + (i % 7) * .13));
        const dim = (1 - fade) * (1 + 3 * pulse);
        if (f.color) m.color.copy(f.color).lerp(this.husk, fade);
        if (f.emissive) m.emissive.copy(f.emissive).multiplyScalar(dim).addScalar(flash);
        m.transparent = true;
        m.opacity = f.opacity * (1 - fade);
        tintSkin(m, this.husk, fade, dim);
      });
      this.land.update(dt, this.jelly, this.reduced);
      return;
    }
    const h = this.h, P = this.at, J = this.jelly;
    const u = this.reduced ? 1 : ease(Math.min(1, this.t / LOOK.num('death-dry-time', 1.6)));
    // it slumps into a flat puddle, and its tentacles spread out across the mud around it
    const flat = LOOK.num('death-jelly-flat', 0.35), spread = LOOK.num('death-jelly-spread', 0.35);
    this.body.scale.set(1 + spread * u, 1 - (1 - flat) * u, 1 + spread * u);
    this.splat.scale.set(0.3 + 0.7 * u, 1, 0.3 + 0.7 * u);
    J.rotation.y = LOOK.num('death-jelly-yaw', 0.3);
    J.position.copy(P);
    // and dries: its colours fade to a dull husk, its glow goes out
    const fade = LOOK.num('death-husk-mix', 0.75) * u, dim = 1 - 0.9 * u;
    for (const m of this.mats) {
      const f = m.userData.from;
      if (f.color) m.color.copy(f.color).lerp(this.husk, fade);
      if (f.emissive) m.emissive.copy(f.emissive).multiplyScalar(dim);
      m.opacity = f.opacity * (1 - 0.15 * u);
      tintSkin(m, this.husk, fade, dim);
    }
    // the camera looks down on it from above, a step away; it lies low on the screen, off to the side on a wide one
    const w = innerWidth, ht = innerHeight, wide = w > ht, short = ht < 500 ? '-short' : '', d = h * LOOK.num(`death-camera-distance${short}`, 2.6);
    this.camera.position.set(P.x, P.y + d * 0.7, P.z + d);
    this.camera.lookAt(P.x, P.y, P.z);
    // (a phone on its side: the end screen fills its height, so it lies in the margin past the words)
    const x = wide ? LOOK.num(`death-jelly-x${short}`, 0.8) : 0.5, y = LOOK.num(`death-jelly-y${short}`, 0.9);
    this.camera.setViewOffset(w, ht, (0.5 - x) * w, (0.5 - y) * ht, w, ht);
    this.run.gfx.focus = d;
    this.land.update(dt, J, this.reduced);
  }

  cancel() {
    if (this.active) {
      this.land.hide();
      this.camera.clearViewOffset();
      this.camera.position.copy(this.saved.position); this.camera.quaternion.copy(this.saved.quaternion);
      this.run.gfx.focus = this.saved.focus;
      this.run.hud.el.hidden = this.saved.hud;
      document.body.classList.remove('dried-out', 'light-out');
    }
    this.pulse?.remove(); this.pulse = null;
    if (this.jelly) this.run.scene.remove(this.jelly);
    this.splat?.children.forEach((m) => m.geometry.dispose());
    for (const m of this.mats || []) m.dispose();
    this.jelly = this.body = this.splat = null; this.mats = null;
    this.active = false;
  }
}
