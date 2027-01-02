// The jelly's Shield (GLOSSARY): a pool on top of Health, as big as the Shield stat. Damage takes
// it first; once the jelly has taken no damage for SHIELD_WAIT s it refills, empty to full in
// SHIELD_FILL s (stats.js; shield-recharge treasures shorten both). An energy shell round the jelly
// (shield-shell.js) shows it: a thin outline at rest, the whole dome only for a hit, a break, a refill or new Shield.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { SHATTER, ShellMaterial, shellGeometry } from './shield-shell.js';
import { bus } from './events.js';
import { juice } from './juice.js';
import { SHIELD_FILL, SHIELD_WAIT, knockFor } from './stats.js';

const _c = new THREE.Vector3();

export class Shield {
  constructor(run) {
    this.run = run;
    this.color = LOOK.color('shield', '#b8e6ff');
    this.group = new THREE.Group();
    this.group.name = 'Shield';
    this.shell = new THREE.Mesh(shellGeometry(LOOK.num('shield-panels', 3)), new ShellMaterial(this.color));
    this.shell.renderOrder = 1;   // after the jelly's own see-through bell and halo, whichever way it is looked at
    this.group.add(this.shell);
    run.player.mesh.add(this.group);
    this.reset();
  }

  reset() {
    this.hp = this.max = this.calm = this.flash = 0;
    this.show = 0;   // how much of the dome is up (0: only its outline)
    const U = this.shell.material.uniforms; U.uHitT.value = U.uFullT.value = 9;
    this.whole();
    this.charging = false;
    this.state = null;   // what just happened, for the HUD bar: 'broken', 'charging', 'full' (cleared once read)
    this.group.visible = false;
  }

  // The thrown panels stay where the Shield broke, not on the jelly as it swims off; whole() puts the shell back on it
  shatter() {
    this.shell.material.uniforms.uBreakT.value = 0;
    this.run.scene.attach(this.group);
  }
  whole() {
    this.shell.material.uniforms.uBreakT.value = -1;
    if (this.group.parent === this.run.player.mesh) return;
    this.run.player.mesh.add(this.group);
    this.group.position.set(0, 0, 0); this.group.rotation.set(0, 0, 0);
  }

  get full() { return this.max > 0 && this.hp >= this.max - 1e-6; }
  get wait() { return Math.max(0, SHIELD_WAIT - this.run.mods.shield.sooner); }
  // refills faster while a Chilled bug is close (Glacier Shell: shield-recharge near=)
  get fill() {
    const run = this.run, S = run.mods.shield;
    let faster = S.faster;
    for (const N of S.near) if (run.enemies.list.some((e) => e.chillT > 0 && !e.dead && run.enemies.center(e, _c).distanceTo(run.player.position) - e.r <= N.radius)) faster += N.faster;
    return SHIELD_FILL / (1 + faster) / (run.mods.regenMult || 1);
  }

  update(dt) {
    const run = this.run, max = run.S.shield;
    if (max > this.max) { this.hp += max - this.max; if (this.hp >= max) this.filled(); }   // new Shield (a card, a treasure) arrives charged
    this.max = max; this.hp = Math.min(this.hp, max);
    this.flash = Math.max(0, this.flash - dt);
    this.calm += dt;
    if (max > 0 && this.hp < max && this.calm >= this.wait) {
      if (!this.charging) { this.charging = true; this.state = 'charging'; sfx.shieldCharge(); }
      const was = this.hp;
      this.hp = Math.min(max, this.hp + max / this.fill * dt);
      run.shieldRefilled += this.hp - was;   // the run log's shieldRefilled
      if (this.hp >= max) { this.charging = false; this.state = 'full'; this.filled(); sfx.shieldReady(); }
    }
    const m = this.shell.material, U = m.uniforms, on = !['dead', 'won'].includes(run.phase);
    U.uHitT.value += dt; U.uFullT.value += dt; U.uCalm.value = juice.calm ? 1 : 0;   // Reduce effects: it lights and fades, nothing flies or is pressed in
    if (U.uBreakT.value >= 0) { U.uBreakT.value += dt; if (this.hp > 0 || !on || U.uBreakT.value > SHATTER) this.whole(); }
    const broken = U.uBreakT.value >= 0;
    if (!broken) {
      const h = run.cfg.height * (run.player.avatar?.root.scale.x || 1);
      this.group.position.y = h * 0.6 + 0.002;
      this.group.scale.set(h * 0.54, h * 0.64, h * 0.54);   // room for the tentacles inside it
    }
    this.group.visible = on && (this.hp > 0 || broken);
    m.progress = max > 0 ? this.hp / max : 0;
    this.show = this.charging ? Math.min(1, this.show + dt / 0.15) : U.uFullT.value < LOOK.num('shield-hold', 0.5) ? 1 : Math.max(0, this.show - dt / LOOK.num('shield-fade', 0.7));
    U.uShow.value = this.show * this.show * (3 - 2 * this.show);
    this.rim = max > 0 && this.full && run.mods.shield.fullDamage > 0;   // shield-full-damage holds: the shell burns brighter (buff-looks.js's sign)
    m.opacity = LOOK.num('shield-opacity', 1) + this.flash * LOOK.num('shield-flash', 1) 
      + ((this.rim ? LOOK.num('shield-full-glow', 0.9) : 0) + (max > 0 && run.mods.shield.fromHealth ? LOOK.num('shield-lid-glow', 0.5) : 0)) * (1 - 0.7 * U.uShow.value);   // mostly on the outline: the dome is bright already
  }

  // full again, or new Shield: the dome flashes once with a band of light up it, holds a moment and fades to its outline
  filled() { this.flash = 0.35; this.shell.material.uniforms.uFullT.value = 0; }

  // Damage through the Shield first; what's left goes to Health. Any damage restarts the wait.
  // from: where the hit came from (a point), when the attack knows: the shell lights up on that side
  absorb(amount, silent = false, from = null) {
    if (amount <= 0) return amount;
    this.calm = 0;
    if (this.charging) this.charging = false;
    if (this.hp <= 0) return amount;
    const blocked = Math.min(amount, this.hp), run = this.run, mitt = this.full && run.mods.shield.fullDamage > 0;
    this.hp -= blocked;
    const at = run.player.position.clone().setY(run.player.position.y + run.cfg.height * 0.6);
    if (!silent) { this.shell.material.hit(from && this.group.worldToLocal(_c.copy(from))); run.fx.impact(at, this.color, 0.01, 4); if (this.hp > 1e-8) sfx.shieldHit(true); if (run.mods.shield.fromHealth) run.buffLooks.clang(at); }
    if (mitt && this.hp > 1e-8 && !run.gadgets.looks.quiet) run.fx.puff(at, this.color, 0.02, 0.3);   // shield-full-damage: its bonus just ended, a puff snuffs it
    if (this.hp <= 1e-8) {
      this.hp = 0;
      this.state = 'broken';
      if (silent) this.shell.material.hit(null, 0);   // (a drain comes from no side: the panels fly out evenly)
      this.shatter();
      run.fx.burst(at, [this.color, '#ffffff'], 10, 0.0025, 0.22, run.player.position.y);   // glints among the thrown panels
      const bursts = run.mods.shield.bursts, sleep = run.mods.shield.invuln;
      for (const B of bursts) this.burst(at, B.radius, B.flat ? B.dmg : B.dmg * run.S.bubbleDamage, B.look);
      if (!bursts.length) sfx.shieldBreak(true);
      if (sleep > 0) {   // shield-burst invuln (Cryo Sleep): the jelly freezes over and can't be hurt for a moment
        run.cantBeHurt(sleep, run.iFrames + sleep);   // hits: on top of the grace the breaking hit already gave
        run.fx.ring(run.player.position.clone().setY(run.player.position.y + 0.004), 0xdff8ff, 0.04, 0.5, 'frost');
        run.fx.ice.shatter(at, 10, 0.004, 0.3, run.player.position.y);
        run.fx.number(at.clone().setY(at.y + run.cfg.height * 0.5), 'CRYO SLEEP', '#bff4ff', 16);
      }
    }
    return amount - blocked;
  }

  // shield-burst: the breaking shell blasts outward; the ring and puff show the real `radius`,
  // every enemy inside takes `dmg` and is shoved
  // look="pops" (Bubble Wrap): no blast, a ring of little pops goes off one after another round you
  burst(at, radius, dmg, look = 'blast') {
    const run = this.run, color = this.color, feet = run.player.position;
    if (look === 'pops') {
      const n = 10, c = new THREE.Color(color);
      for (let i = 0; i < n; i++) run.later(() => {
        const a = i / n * Math.PI * 2, r = radius * (0.55 + 0.4 * (i % 2));
        run.gadgets.looks.pop(new THREE.Vector3(feet.x + Math.cos(a) * r, feet.y + 0.006, feet.z + Math.sin(a) * r), c);
      }, i * 35);
      sfx.wrapPops(n);
    } else {
      run.fx.ring(feet.clone().setY(feet.y + 0.004), color, radius, 0.4, 'light');
      run.fx.puff(at, color, radius / 1.6, 0.3);   // puff expands to 1.6×: stop at the actual blast radius
      run.fx.burst(at, [color, '#ffffff'], 12, 0.003, 0.25, feet.y);
      sfx.shieldBreak(true);
    }
    run.player.avatar?.pulse(1);
    juice.feel('impact');
    for (const e of run.gadgets.near(at, radius)) {
      const hit = run.enemies.center(e);
      run.fx.impact(hit, color, 0.02, 8);
      bus.emit('damage_taken', { targetId: e.id, amount: dmg, color, source: 'shield-burst' });
      bus.emit('knockback', { targetId: e.id, dir: hit.clone().sub(at).setY(0).normalize(), force: knockFor(dmg) });
    }
  }
}
