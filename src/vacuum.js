// The Vacuum: stage 1's boss, a robot vacuum that powers on in front of the kitchen.
// It chases you and bumps you back, and between chases it cycles through attacks:
//   charge    the ring light flashes red and a strip on the floor shows its line, under a lane as
//             tall as the Vacuum (8 cm: jump it), then it rams
//   suction   it pulls you in toward itself; caught close, it hurts
//   brushes   the side brushes whirr up, then two sweeps: low walls (2 cm: jump them) spreading out round it
//   dump      it stops and drops cockroaches out of its dust bin
//   spin      (below 45% health) it spins in place, spraying dust clumps all around: Shots
//             alternating floor level and jump height
//   flies     its light flashes purple, then it launches 4 lanternflies out of the bin in high
//             arcs (a ring marks each landing) and raises a shield: it can't be hurt until all
//             are dead (a purple dome, with a tether to each fly; it gives up after 30 s).
//             Once a fight (max=); its Bad Night (the Deep End) sends 6 and raises it twice.
// Below 50% health it enrages: it stops and shudders, its light strobing red, sparks and dust
// flying, a siren and ENRAGED!, then does everything twice as fast (orange light), with the spin
// and an extra cockroach in each dump.
// Same interface as the Clog (clog.js): position, r, center(), damage(), dead, update() -> {push, hurt, hit}.
import * as THREE from 'three';
import { angryEyes, standOut } from './enemies.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { hostile, TeleMaterial, laneHits, ringHits, shotTarget, SHOT_HEIGHT } from './vfx.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { CONTENT } from './content.js';

const UP = new THREE.Vector3(0, 1, 0);
const _rel = new THREE.Vector3();
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, ...o });

// its attacks in the order it takes them, calm and angry (pick); the stories check each one's Warning
export const ATTACKS = { calm: ['charge', 'suction', 'flies', 'brushes', 'dump'], angry: ['charge', 'spin', 'flies', 'suction', 'brushes', 'charge', 'dump'] };

// top-surface detail for the Vacuum: brushed gunmetal, power/home buttons, rear vent slots and bin seam
function vacuumTopTex() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#363a42';
  g.fillRect(0, 0, 256, 256);
  // subtle concentric brushed sheen
  for (let r = 8; r < 126; r += 3) {
    g.strokeStyle = r % 6 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.05)';
    g.lineWidth = 1.5;
    g.beginPath(); g.arc(128, 128, r, 0, Math.PI * 2); g.stroke();
  }
  // dust-bin release seam across the rear (+y on top disc is -z in world)
  g.strokeStyle = '#181a1f'; g.lineWidth = 3;
  g.beginPath(); g.arc(128, 128, 108, 0.35, Math.PI - 0.35); g.stroke();
  // rear exhaust vents
  g.fillStyle = '#14161a';
  for (let i = -3; i <= 3; i++) g.fillRect(128 + i * 11 - 3, 212, 6, 14);
  // tactile power & home buttons near the front
  for (const [x, r] of [[128, 10], [104, 6], [152, 6]]) {
    g.fillStyle = '#202329'; g.beginPath(); g.arc(x, 76, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#6c7382'; g.lineWidth = 1.8; g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const TETHERS = 8;   // the shield's tether lines: one to each fly, up to 8 (a Bad Night's 6 fit)

export class Vacuum {
  static bugs = ['roach', 'lanternfly'];   // what it calls in (run.js stageBugs warms them at load)
  constructor(scene, enemies, fx, arena, world) {
    Object.assign(this, { scene, enemies, fx, arena, world });
    this.r = 0.17;
    this.h = 0.08;
    this.def = CONTENT.bosses.vacuum;   // its numbers (content/bosses.kdl), read fresh each attack so the Tuner's edits land mid-fight
    this.maxHp = this.hp = this.def.hp;
    this.dead = false;
    this.dying = false;   // doomed at 0 hp: held for Dendi's finishing smack (die())
    this.t = 0;
    this.rise = 0;
    this.state = 'chase';
    this.stateT = 3;
    this.next = 0;
    this.heading = 0;
    this.knock = 0;
    this.knockDir = new THREE.Vector3();
    this.shots = [];
    this.guards = [];         // the lanternflies holding up its shield
    this.shieldT = 0;
    this.shields = 0;         // fly shields raised so far: flies max= at most
    this.enrageT = 0;         // the enrage animation, when it drops below half health
    this.kick = 0;            // its body answering its own attack: rears up and squashes, decaying

    const root = new THREE.Group();
    const R = this.r;
    const shell = std(0x2a2c31, { roughness: 0.25, metalness: 0.25 });
    const dark = std(0x16171a, { roughness: 0.45, metalness: 0.2 });
    // beveled chassis profile: tucked underside, recessed bumper waist, chamfered top shoulder
    const bodyPts = [[0, 0.005], [R * 0.9, 0.005], [R * 0.98, 0.014], [R, 0.056], [R * 0.97, 0.072], [R * 0.9, 0.08], [0, 0.082]].map(([x, y]) => new THREE.Vector2(x, y));
    root.add(new THREE.Mesh(new THREE.LatheGeometry(bodyPts, 56), shell));
    // brushed gunmetal top plate with buttons and exhaust vents
    this.topTex = vacuumTopTex();
    const topPlate = new THREE.Mesh(new THREE.CircleGeometry(R * 0.89, 56).rotateX(-Math.PI / 2), std(0xffffff, { map: this.topTex, roughness: 0.18, metalness: 0.45 }));
    topPlate.position.y = 0.083;
    root.add(topPlate);
    // front rubber bumper with subtle recessed trim line
    const bumper = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.025, R * 1.015, 0.048, 48, 1, true, -Math.PI * 0.46, Math.PI * 0.92), std(0x111114, { roughness: 0.72, side: THREE.DoubleSide }));
    bumper.position.y = 0.036;
    root.add(bumper);
    const bumperStrip = new THREE.Mesh(new THREE.TorusGeometry(R * 1.024, 0.0025, 6, 40, Math.PI * 0.88).rotateX(Math.PI / 2).rotateY(Math.PI * 0.06), std(0x3a3e46, { roughness: 0.35, metalness: 0.5 }));
    bumperStrip.position.y = 0.036;
    root.add(bumperStrip);
    // ring light: blue while it drives, red when it's about to charge, orange when angry
    this.ringMat = new THREE.MeshStandardMaterial({ color: 0x4ab8ff, emissive: 0x4ab8ff, emissiveIntensity: 2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R * 0.62, 0.004, 8, 64), this.ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.085;
    root.add(ring);
    // slotted lidar turret: base collar, spinning scanner inside, 4 pillars and domed cap
    const turret = new THREE.Group();
    turret.position.set(0, 0.084, -0.068);
    turret.add(new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.034, 0.008, 24).translate(0, 0.004, 0), dark));
    turret.add(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.007, 24).translate(0, 0.024, 0), shell));
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * Math.PI / 2;
      turret.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0022, 0.0022, 0.018, 8).translate(Math.cos(a) * 0.028, 0.015, Math.sin(a) * 0.028), dark));
    }
    root.add(turret);
    this.lidar = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.007, 0.011), std(0x4a505c, { metalness: 0.6, roughness: 0.2 }));
    this.lidar.position.set(0, 0.098, -0.068);
    root.add(this.lidar);
    // curved translucent dust bin flush with the rear arc
    const bin = new THREE.Mesh(new THREE.CylinderGeometry(R * 1.015, R * 1.005, 0.046, 24, 1, false, Math.PI * 0.78, Math.PI * 0.44), std(0x4a4d55, { roughness: 0.16, metalness: 0.1, transparent: true, opacity: 0.78 }));
    bin.position.y = 0.039;
    root.add(bin);
    // side brushes: tapered hub + 3 curved bristle tufts
    const bristleGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0.007), new THREE.Vector3(0.006, 0.002, 0.032), new THREE.Vector3(0.014, -0.001, 0.068),
    ]), 8, 0.0022, 5, false);
    const bristleMat = std(0x6e737d, { roughness: 0.75 });
    this.brushes = [-1, 1].map((s) => {
      const g = new THREE.Group();
      g.position.set(s * R * 0.7, 0.006, R * 0.62);
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.011, 0.007, 14), dark));
      for (let k = 0; k < 3; k++) {
        const arm = new THREE.Mesh(bristleGeo, bristleMat);
        arm.rotation.y = (k / 3) * Math.PI * 2;
        arm.scale.x = s;
        g.add(arm);
      }
      root.add(g);
      return g;
    });
    this.ownGeos = new Set();   // the shapes made here, for dispose() (not the eyes': enemies.js shares those)
    root.traverse((o) => { if (o.geometry) this.ownGeos.add(o.geometry); });
    // angry glowing eyes, like status LEDs gone wrong, on the front of the lid
    const face = angryEyes({ y: 0, z: 0, size: 0.34, gap: 0.42, glow: true });
    face.scale.setScalar(0.07);
    face.position.set(0, 0.092, this.r * 0.55);
    face.rotation.x = -1.0;
    root.add(face);
    standOut(root, { base: LOOK.num('boss-glow', 0.15), rim: LOOK.num('boss-rim', 0.6) });     // readable in the dark room

    this.body = root;
    root.rotation.order = 'YXZ';   // heading first, so a rear (rotation.x) tips it about its own side
    this.holder = new THREE.Group();
    this.holder.add(root);
    this.holder.position.set(...arena.drain);
    root.scale.setScalar(0.001);
    scene.add(this.holder);

    // floor telegraphs: the charge line, the suction swirl, the sweep reach
    // (vfx.js warnings in the boss's hostile colour: the charge is a strip, the suction a disc with
    // stripes pouring into the middle)
    this.line = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new TeleMaterial(hostile('vacuum'), 'strip'));
    this.line.material.opacity = 0;
    this.line.renderOrder = 3;
    this.line.visible = false;
    scene.add(this.line);
    this.swirl = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new TeleMaterial(hostile('vacuum'), 'circle'));
    this.swirl.material.opacity = 0;
    this.swirl.renderOrder = 3;
    this.swirl.visible = false;
    scene.add(this.swirl);
    // over them, the space each attack fills (vfx.js volumes): the charge's lane, as tall as the
    // Vacuum, over its strip; the brushes' sweep, a low wall spreading out from it
    this.chargeLen = 0.9;
    // (hidden, not faded out, when not in use: a hidden mesh is no draw call)
    this.lane = fx.volume(hostile('vacuum'), 'lane', this.holder.position, new THREE.Vector3(this.r * 1.6, this.h, this.chargeLen));
    this.lane.visible = false;
    this.sweepH = 0.02;
    this.sweepLife = LOOK.num('vacuum-sweep-life', 0.25);
    this.sweep = fx.volume(hostile('vacuum'), 'ring', this.holder.position, new THREE.Vector3(this.r, this.sweepH, this.r));
    this.sweep.visible = false;
    this.sweepT = this.sweepLife;
    this.laneAt = new THREE.Vector3();
    this.laneDir = new THREE.Vector3();
    // the shield: a glowing dome, and a tether from it to each lanternfly keeping it up
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({
      color: hostile('vacuum'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false,
    }));
    this.dome.renderOrder = 4;
    this.dome.visible = false;
    scene.add(this.dome);
    this.tethers = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(TETHERS * 2 * 3), 3)),
      new THREE.LineBasicMaterial({ color: hostile('vacuum'), transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    this.tethers.frustumCulled = false;
    this.tethers.visible = false;
    scene.add(this.tethers);
    this.shotGeo = new THREE.IcosahedronGeometry(0.008, 1);
    this.shotMat = std(0x8a8278, { roughness: 1 });
    for (const o of [this.line, this.swirl, this.dome, this.tethers]) this.ownGeos.add(o.geometry);
    this.ownGeos.add(this.shotGeo);
  }

  get position() { return this.holder.position; }
  center(out = new THREE.Vector3()) { return out.copy(this.holder.position).setY(this.holder.position.y + 0.045); }

  // up while any of the lanternflies it launched is alive
  get shielded() { return this.guards.length > 0; }
  get stompTop() { return this.holder.position.y + this.h; }   // its lid: a plain jump (20 cm) drops through it (stomp, Pogo Stick)
  get immune() { return this.dying || this.rise < 1 || this.shielded; }   // damage() does nothing now: attacks shouldn't pick it

  damage(amount, color = '#fff', feedback = {}) {
    if (this.dead || this.dying || this.rise < 1) return;
    if (this.shielded) {             // bounces off: a flash on the dome
      this.domeFlash = 1;
      sfx.shieldHit();
      return;
    }
    this.hp -= amount;
    this.hitPop = 1;
    this.fx.number(this.center().setY(this.holder.position.y + 0.12), amount, color, 16, feedback);
    if (this.hp <= 0) { this.hp = 0; this.dying = true; }   // doomed, not dead: the cat finishes it (main.js)
  }

  // Dendi's paw lands: now it dies (the death animation in tick() takes over)
  die(impulseDir = null) {
    if (!this.dying) return;
    this.dying = false;
    this.dead = true;
    const dir = impulseDir ? impulseDir.clone().setY(0) : new THREE.Vector3(1, 0, 0);
    this.deathDir = dir.lengthSq() > 1e-6 ? dir.normalize() : dir.set(1, 0, 0);
    this.deathT = 0;
    this.deathVel = 1.1;
    this.deathPuffT = 0;
    this.deathPopped = false;
  }

  get angry() { return this.hp < this.maxHp * this.def.skills.enrage.at; }
  // how fast it does everything: twice as fast once it's enraged (not during the enrage itself)
  get pace() { return this.angry && this.enrageT <= 0 ? this.def.skills.enrage.pace : 1; }

  // drive forward along the heading, turning toward `target` at most `turn` rad/s
  drive(dt, target, speed, turn) {
    const p = this.holder.position;
    if (target) {
      const want = Math.atan2(target.x - p.x, target.z - p.z);
      let d = want - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += THREE.MathUtils.clamp(d, -turn * dt, turn * dt);
    }
    p.x += Math.sin(this.heading) * speed * dt;
    p.z += Math.cos(this.heading) * speed * dt;
    const a = this.arena, x0 = a.arenaMin[0] + this.r, x1 = a.arenaMax[0] - this.r, z0 = a.arenaMin[2] + this.r, z1 = a.arenaMax[2] - this.r;
    const hitWall = p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1;
    p.x = THREE.MathUtils.clamp(p.x, x0, x1);
    p.z = THREE.MathUtils.clamp(p.z, z0, z1);
    this.body.rotation.y = this.heading;
    return hitWall;
  }

  setLight(hex, k = 2) { this.ringMat.color.setHex(hex); this.ringMat.emissive.setHex(hex); this.ringMat.emissiveIntensity = k; }

  // What it does to you goes out as events; the pull on the player comes back as `push`
  update(dt, player) {
    const k = this.dead ? 1 : this.pace;
    const out = this.tick(dt * k, player);
    out.hurt /= k;                     // damage over time stays per real second
    if (out.hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: out.hurt, source: 'boss', drain: true });
    if (out.bump) bus.emit('damage_taken', { targetId: PLAYER, amount: out.bump, source: 'boss', knock: this.knock > 0, body: true });   // a touch: once a second (run.js hit)
    if (out.hit) bus.emit('damage_taken', { targetId: PLAYER, amount: out.hit, source: 'boss', knock: this.knock > 0 });
    bus.emit('boss_health', { name: this.arena.name, hp: this.hp, maxHp: this.maxHp, shielded: this.shielded });
    return { push: out.push };
  }

  tick(dt, player) {
    this.t += dt;
    const SK = this.def.skills;
    const out = { push: null, hurt: 0, hit: 0, bump: 0 };
    const p = this.holder.position, P = player.position;
    if (this.dead) {
      if (!this.deathSound) { this.deathSound = true; sfx.vacDeath(); }
      this.line.material.opacity = this.swirl.material.opacity = 0;
      this.line.visible = this.swirl.visible = false;
      this.lane.visible = this.sweep.visible = false;
      this.dome.visible = this.tethers.visible = false;
      this.deathT = (this.deathT || 0) + dt;
      if (juice.calm) {
        this.holder.scale.multiplyScalar(Math.max(0, 1 - dt * 2));
        if (this.holder.scale.x < 0.01) this.holder.visible = false;
        return out;
      }
      if (!this.deathDir) this.deathDir = new THREE.Vector3(1, 0, 0);
      if (this.deathVel == null) this.deathVel = 1.1;
      if (this.deathT < 0.10) {
        this.body.scale.set(1.38, 0.42, 1.38);
        if (this.ringMat) this.setLight(0xfff4b8, 5);
      } else {
        const u = Math.min(1, (this.deathT - 0.10) / 0.75);
        const rec = Math.min(1, (this.deathT - 0.10) / 0.18);
        this.body.scale.set(1.38 - 0.38 * rec, 0.42 + 0.58 * rec, 1.38 - 0.38 * rec);
        if (this.ringMat) this.setLight(0xffb84a, Math.max(0, 3 * (1 - u)));
        this.deathVel *= Math.exp(-dt * 3.5);
        p.x += this.deathDir.x * this.deathVel * dt;
        p.z += this.deathDir.z * this.deathVel * dt;
        if (this.arena?.arenaMin && this.arena?.arenaMax) {
          const a = this.arena;
          p.x = THREE.MathUtils.clamp(p.x, a.arenaMin[0] + this.r, a.arenaMax[0] - this.r);
          p.z = THREE.MathUtils.clamp(p.z, a.arenaMin[2] + this.r, a.arenaMax[2] - this.r);
        }
        this.heading += dt * 14;
        this.body.rotation.y = this.heading;
        this.body.rotation.z = Math.sin(this.deathT * 18) * 0.45 * (1 - u * 0.3) + 0.35 * Math.min(1, (this.deathT - 0.10) * 4);
        this.body.rotation.x = Math.cos(this.deathT * 15) * 0.32 * (1 - u * 0.3);
        this.deathPuffT = (this.deathPuffT || 0) - dt;
        if (this.deathPuffT <= 0 && u < 0.95) {
          this.deathPuffT = 0.12;
          const a = this.deathT * 19;
          _rel.set(p.x + Math.cos(a) * 0.08, p.y + 0.05, p.z + Math.sin(a) * 0.08);
          this.fx.puff(_rel, 0x6a6d75, 0.04, 0.5);
          this.fx.impact(_rel, 0xffd27a, 0.018, 6);
        }
        if (this.deathT > 0.55) {
          const s = Math.max(0, 1 - (this.deathT - 0.55) / 0.30);
          this.holder.scale.setScalar(s);
          if (s === 0 && !this.deathPopped) {
            this.deathPopped = true;
            this.holder.visible = false;
            this.fx.puff(_rel.set(p.x, p.y + 0.045, p.z), 0x8a8e96, 0.06, 0.45);
          }
        }
      }
      return out;
    }
    // doomed: it stops where it was hit, waiting for the cat
    if (this.dying) return out;
    // power on: grow in with a puff
    if (this.rise < 1) {
      if (this.rise === 0) sfx.vacPowerOn();
      this.rise = Math.min(1, this.rise + dt * 0.8);
      this.body.scale.setScalar(this.rise);
      this.heading = Math.atan2(P.x - p.x, P.z - p.z);
      this.body.rotation.y = this.heading;
      this.setLight(0x4ab8ff, 0.5 + this.rise * 1.5);
      return out;
    }
    this.hitPop = Math.max(0, (this.hitPop || 0) - dt * 6);
    this.kick = Math.max(0, this.kick - dt * 5);
    const pop = 1 + this.hitPop * 0.03, sq = this.kick * LOOK.num('vacuum-recoil-squash', 0.1);
    this.body.scale.set(pop * (1 + sq * 0.5), pop * (1 - sq), pop * (1 + sq * 0.5));
    this.body.rotation.x = -this.kick * LOOK.num('vacuum-recoil', 0.18);
    // it shudders while it sucks, and while its bin rattles before a dump (none with Reduce effects)
    const shudder = juice.calm || (this.state !== 'suction' && !(this.state === 'dump' && this.stateT > 0.6)) ? 0 : LOOK.num('vacuum-shudder', 0.0015);
    this.body.position.x = Math.sin(this.t * 97) * shudder; this.body.position.z = Math.cos(this.t * 83) * shudder;
    this.lidar.rotation.y += dt * 8;
    // dropping below half health: it enrages (once), then does everything twice as fast
    if (this.angry && !this.wasAngry) {
      this.wasAngry = true;
      this.enrageT = 1.8;
      this.state = 'chase'; this.locked = false; this.chargeWind = null;
      this.line.material.opacity = this.swirl.material.opacity = 0;
      this.line.visible = this.swirl.visible = false;
      this.lane.visible = this.sweep.visible = false;
      this.sweepT = this.sweepLife;
      sfx.vacAngry();
      this.fx.number(this.center().setY(p.y + 0.22), 'ENRAGED!', '#ff5a2a', 26);
    }
    if (this.enrageT > 0) return this.enrage(dt, out);
    const angry = this.angry, toP = P.clone().sub(p).setY(0), dist = toP.length();
    let brushSpin = 6;
    this.stateT -= dt;

    if (this.state === 'chase') {
      this.setLight(angry ? 0xff8a2a : 0x4ab8ff, 2);
      this.drive(dt, P, SK.chase.speed, 1.6);
      if (this.stateT <= 0) this.pick();
    } else if (this.state === 'charge') {
      // wind up (flashing red, a strip on the floor shows the line), then ram along it
      if (!this.locked) {
        this.drive(dt, P, 0, 3);
        this.setLight(0xff2a2a, Math.sin(this.t * 30) > 0 ? 3 : 0.6);
        this.line.position.copy(p).setY(p.y + 0.002);
        this.line.rotation.y = this.heading;
        this.line.scale.set(this.r * 1.6, 1, this.chargeLen);
        this.lane.position.copy(p);
        this.lane.rotation.y = this.heading;
        this.chargeWind ??= Math.max(0.01, this.stateT);
        this.line.material.opacity = 0.8 + Math.sin(this.t * 30) * 0.2;
        this.line.visible = true;
        this.lane.visible = true;
        this.line.material.progress = this.lane.material.progress = 1 - this.stateT / this.chargeWind;   // fills as the ram gets closer
        if (this.stateT <= 0) {
          this.locked = true; this.stateT = SK.charge.time; this.line.material.opacity = 0; this.line.visible = false; this.lane.visible = false; this.chargeWind = null; sfx.vacRam();
          this.laneAt.copy(p); this.laneDir.set(Math.sin(this.heading), 0, Math.cos(this.heading)); this.laneHit = false;
          // the release: it rears as its wheels bite, a flash at its bumper, dust kicked out behind
          this.kick = 0.8;
          this.fx.impact(_rel.copy(p).addScaledVector(this.laneDir, this.r).setY(p.y + 0.03), hostile('vacuum'), 0.02, 8);
          this.fx.burst(_rel.copy(p).addScaledVector(this.laneDir, -this.r).setY(p.y + 0.01), [LOOK.color('vacuum-dust', '#8a8278')], 6, 0.003, 0.3, p.y);
        }
      } else {
        this.setLight(0xff2a2a, 3);
        // the lane it rams down, as far as its front has got: standing in it is a hit (once a
        // charge), jumping over it isn't
        const reached = Math.min(this.chargeLen, _rel.copy(p).sub(this.laneAt).dot(this.laneDir) + this.r);
        if (!this.laneHit && this.knock <= 0 && laneHits(this.laneAt, this.laneDir, reached, this.r * 1.6, this.h, P, player.cfg)) {
          this.laneHit = true; out.hit = SK.charge.dmg; this.knockBack(toP, 1.0); this.smack(P, player.cfg);
        }
        const wall = this.drive(dt, null, SK.charge.speed, 0);
        if (Math.random() < dt * 25) this.fx.puff(p.clone().setY(0.01), 0xb8b0a4, 0.03, 0.35);
        if (wall || this.stateT <= 0) {
          sfx.vacImpact(wall); this.locked = false; this.fx.impact(p.clone().setY(0.02), hostile('vacuum'), this.r * 0.6, 18);
          // it crunches to a stop: rears back, shakes the room if it hit a wall, and scuffs the floor
          const front = _rel.copy(p).addScaledVector(this.laneDir, this.r).setY(p.y);
          this.fx.splat(front, LOOK.color('vacuum-dust', '#8a8278'), LOOK.num('vacuum-scuff-size', 0.05), 'dust');
          this.fx.burst(front.setY(p.y + 0.02), [LOOK.color('vacuum-dust', '#8a8278'), '#3b3f47'], wall ? 10 : 5, 0.004, 0.35, p.y);
          this.kick = wall ? 1 : 0.5;
          if (wall) juice.feel('impact-big');
          this.toChase();
        }
      }
    } else if (this.state === 'suction') {
      // pull you in toward it; too close and it hurts
      this.setLight(0x9fd8ff, 3);
      this.swirl.position.copy(p).setY(0.003);
      this.swirl.scale.setScalar(0.45 + this.r);
      this.swirl.material.opacity = 0.75;              // its stripes pour into the middle: you're being pulled in
      this.swirl.visible = true;
      const pull = toP.clone().normalize().multiplyScalar(-SK.suction.pull * THREE.MathUtils.clamp(1.4 - dist * 1.5, 0.3, 1.2));
      out.push = pull;
      if (!this.sucking) {   // the release: its motor kicks in, a flash at its intake and a puff out of the bin
        this.sucking = true; this.kick = 0.6;
        this.fx.impact(_rel.set(Math.sin(this.heading), 0, Math.cos(this.heading)).multiplyScalar(this.r).add(p).setY(p.y + 0.02), hostile('vacuum'), 0.02, 8);
        this.fx.puff(_rel.set(-Math.sin(this.heading), 0, -Math.cos(this.heading)).multiplyScalar(this.r + 0.02).add(p).setY(p.y + 0.04), 0x9c958b, 0.04, 0.5);
      }
      if (dist < this.r + 0.04 && P.y < 0.1) {
        out.hurt = SK.suction.dmg * dt;
        // caught in its mouth: a grinding spark burst on the jelly, a few times a second
        this.grindT = (this.grindT || 0) - dt;
        if (this.grindT <= 0) { this.grindT = 0.2; this.kick = Math.max(this.kick, 0.3); this.fx.impact(_rel.copy(P).setY(P.y + 0.02), hostile('vacuum'), 0.015, 6); juice.feel('hit'); sfx.vacGrind(); }
      }
      if (Math.random() < dt * 30) {
        const a = Math.random() * Math.PI * 2, rr = this.r + 0.05 + Math.random() * 0.3;
        this.fx.puff(p.clone().add(new THREE.Vector3(Math.cos(a) * rr, 0.01, Math.sin(a) * rr)), 0xcfc6b8, 0.008, 0.25);
      }
      if (this.stateT <= 0) {
        this.swirl.material.opacity = 0; this.swirl.visible = false; this.sucking = false;
        this.fx.splat(p, LOOK.color('vacuum-dust', '#8a8278'), this.r + 0.12, 'dust');   // the swept floor round it: a fading ring of dust
        this.fx.puff(_rel.set(-Math.sin(this.heading), 0, -Math.cos(this.heading)).multiplyScalar(this.r + 0.02).add(p).setY(p.y + 0.04), 0x9c958b, 0.05, 0.6);
        this.toChase();
      }
    } else if (this.state === 'brushes') {
      // brushes whirr up (the warning), then two sweeps: each a low wall spreading out to its reach,
      // hitting everything close on the floor (jumping it clears it)
      this.drive(dt, P, 0.045, 1);
      this.setLight(0xffe24a, 2.5);
      brushSpin = 60;
      const sweeps = [0.9, 0.35];
      for (const at of sweeps) {
        if (this.prevT > at && this.stateT <= at) {
          const reach = this.r + SK.brushes.reach;
          this.fx.ring(p.clone().setY(0.004), hostile('vacuum'), reach, 0.4);
          this.sweepT = 0;
          sfx.vacSweep();
          this.kick = Math.max(this.kick, 0.4);
          // grit flicked out to its reach, left as dust round it
          for (let k = 0; k < 4; k++) {
            const a = this.heading + (k + 0.5) * Math.PI / 2 + at * 2;
            this.fx.splat(_rel.set(p.x + Math.sin(a) * reach * 0.85, p.y, p.z + Math.cos(a) * reach * 0.85), LOOK.color('vacuum-dust', '#8a8278'), 0.018, 'dust');
            this.fx.burst(_rel.setY(p.y + 0.01), [LOOK.color('vacuum-dust', '#8a8278')], 2, 0.002, 0.15, p.y);
          }
          if (ringHits(p, 0, reach, this.sweepH, P, player.cfg)) {
            out.hit = SK.brushes.dmg; this.knockBack(toP, 0.5);
            this.fx.impact(_rel.copy(P).setY(P.y + 0.01), hostile('vacuum'), 0.025, 10); juice.feel('impact');
          }
        }
      }
      if (this.stateT <= 0) this.toChase();
    } else if (this.state === 'dump') {
      // stop and drop cockroaches out of the bin
      this.setLight(0xa8ff6a, 2);
      if (this.prevT > 0.6 && this.stateT <= 0.6) {
        const back = new THREE.Vector3(-Math.sin(this.heading), 0, -Math.cos(this.heading));
        const n = SK.dump.roaches + (angry ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const q = p.clone().addScaledVector(back, this.r + 0.04).add(new THREE.Vector3((k - (n - 1) / 2) * 0.05, 0, 0));
          this.enemies.spawn('roach', q, 1.3);
        }
        this.fx.puff(p.clone().addScaledVector(back, this.r + 0.02).setY(0.03), 0x9c958b, 0.06, 0.5);
        sfx.vacDump();
        this.kick = 0.7; juice.feel('hit');
        this.fx.splat(_rel.copy(p).addScaledVector(back, this.r + 0.05), LOOK.color('vacuum-dust', '#8a8278'), 0.05, 'dust');   // a dust pile where the bin emptied
        this.fx.burst(_rel.setY(p.y + 0.02), [LOOK.color('vacuum-dust', '#8a8278')], 6, 0.003, 0.3, p.y);
      }
      if (this.stateT <= 0) this.toChase();
    } else if (this.state === 'flies') {
      // the light flashes purple while it winds up, then 4 lanternflies spring out of the bin
      this.drive(dt, P, 0, 2);
      this.setLight(0xb04aff, Math.sin(this.t * 24) > 0 ? 3 : 0.8);
      if (this.prevT > 0.4 && this.stateT <= 0.4) this.launch();
      if (this.stateT <= 0) this.toChase();
    } else if (this.state === 'spin') {
      // spin in place, spraying dust clumps all around: Shots (fx.shot) alternating floor level
      // (jump them) and jump height (stay down), straight out at the height they're aimed at
      this.heading += dt * 9;
      this.body.rotation.y = this.heading;
      this.setLight(0xff8a2a, 3);
      brushSpin = 40;
      this.sprayT = (this.sprayT ?? 0) - dt;
      if (this.sprayT <= 0) {
        this.sprayT = SK.spin.every;
        const dir = new THREE.Vector3(Math.sin(this.heading), 0, Math.cos(this.heading));
        this.volley = ((this.volley || 0) + 1) % 2;
        const y = shotTarget(P, player.cfg, this.volley ? SHOT_HEIGHT.jump : SHOT_HEIGHT.floor, p.y).y;   // the volley's height over its floor
        const from = p.clone().addScaledVector(dir, this.r).setY(Math.min(y, p.y + this.h));   // out of its bumper, or its lid for a high one
        const to = p.clone().addScaledVector(dir, Math.max(dist, this.r + 0.15)).setY(y);       // at that height by the jelly's distance
        this.shots.push(this.fx.shot(hostile('vacuum'), from, to, { speed: SK.spin.speed, size: 0.007, life: 1.33 }));   // dust clumps, glowing so you can read them
        sfx.vacSpray();
        this.fx.impact(from, hostile('vacuum'), 0.01, 3); this.kick = Math.max(this.kick, 0.25);   // spat out: a puff of light at its bumper, a jolt
      }
      if (this.stateT <= 0) this.toChase();
    }
    this.prevT = this.stateT;
    this.sweepTick(dt);
    this.shield(dt);
    for (const b of this.brushes) b.rotation.y += dt * brushSpin;

    // bumping into it knocks you back
    // (while it rams, the charge's lane is its hit: the bump reaches no higher than the lane)
    const ramming = this.state === 'charge' && this.locked;
    if (this.knock <= 0 && dist < this.r + 0.018 && P.y - p.y < (ramming ? this.h : 0.1)) {   // feet over its floor: a jump clears it
      if (ramming) out.hit = Math.max(out.hit, SK.charge.dmg); else out.bump = this.def.contact;   // the ram is its attack; a plain bump is a touch
      this.knockBack(toP, this.state === 'charge' && this.locked ? 1.0 : 0.6);
      if (ramming) this.smack(P, player.cfg);
    }
    if (this.knock > 0) {
      this.knock -= dt;
      out.push = (out.push || new THREE.Vector3()).clone().addScaledVector(this.knockDir, this.knockSpeed);
    }

    // dust clumps
    for (const s of this.shots) {
      const struck = this.fx.shotStep(s, dt, this.world, P, player.cfg);
      if (struck) { out.hit = Math.max(out.hit, SK.spin.dmg); juice.feel('impact'); }
      if (s.done) {   // it bursts (fx.shotStep's impact): grit falls and leaves a speck of dust on the floor
        sfx.vacClump(struck);
        this.fx.burst(s.m.position, [LOOK.color('vacuum-dust', '#8a8278')], 2, 0.002, 0.15, p.y);
        this.fx.splat(_rel.set(s.m.position.x, p.y, s.m.position.z), LOOK.color('vacuum-dust', '#8a8278'), 0.008, 'dust');
      }
    }
    this.shots = this.shots.filter((s) => !s.done);
    return out;
  }

  // the brush sweep's wall: spreads from its body out to its reach in a moment, fading
  sweepTick(dt) {
    const life = this.sweepLife, m = this.sweep;
    if (this.sweepT >= life) { m.visible = false; return; }
    this.sweepT += dt;
    const k = Math.min(1, this.sweepT / life), R = this.r + this.def.skills.brushes.reach * (1 - (1 - k) * (1 - k));
    m.visible = true;
    m.position.copy(this.holder.position);
    m.scale.set(R, this.sweepH, R);
    m.material.progress = 1;
    m.material.opacity = k < 1 ? 1 - k * k : 0;
  }

  // the lanternflies (flies count=) leap out of the bin in high arcs, landing around it (the leap word's own
  // landing rings warn where), and the shield goes up until they're all dead
  launch() {
    const p = this.holder.position, a = this.arena;
    this.guards = [];
    for (let k = 0, n = Math.min(TETHERS, this.def.skills.flies.count); k < n; k++) {
      const ang = this.heading + Math.PI / 4 + (k * Math.PI * 2) / n;   // spread evenly, however many
      const d = 0.32 + Math.random() * 0.06;
      const at = new THREE.Vector3(
        THREE.MathUtils.clamp(p.x + Math.sin(ang) * d, a.arenaMin[0] + 0.05, a.arenaMax[0] - 0.05), p.y,
        THREE.MathUtils.clamp(p.z + Math.cos(ang) * d, a.arenaMin[2] + 0.05, a.arenaMax[2] - 0.05));
      const e = this.enemies.spawn('lanternfly', p.clone().setY(p.y + 0.09));
      e.spawnT = 0.6;
      (e.leapFrom ||= new THREE.Vector3()).copy(e.pos);
      (e.leapAt ||= new THREE.Vector3()).copy(at);
      e.state = 'leap';
      e.stateT = 0.75;
      e.leapK = 0;
      e.airborne = true;
      this.guards.push(e);
    }
    this.shieldT = this.def.skills.flies.shield;
    this.shields++;
    sfx.vacFliesLaunch();
    sfx.shieldUp();
    this.kick = 1; juice.feel('impact');   // it heaves them out
    this.fx.impact(p.clone().setY(p.y + 0.1), hostile('vacuum'), 0.05, 14);
    this.fx.puff(p.clone().setY(p.y + 0.08), 0x9c958b, 0.06, 0.5);
  }

  // the shield: the dome breathes, flashes when hit, and a tether runs to each fly still alive
  shield(dt) {
    this.guards = this.guards.filter((e) => !e.dead);
    this.shieldT -= dt;
    if (this.shieldT <= 0 && this.guards.length) this.guards = [];       // never stuck forever
    const on = this.shielded, p = this.holder.position;
    if (this.wasShielded && !on) { this.fx.impact(p.clone().setY(p.y + 0.05), hostile('vacuum'), this.r, 24); sfx.shieldBreak(); }   // it breaks
    this.wasShielded = on;
    this.dome.visible = this.tethers.visible = on;
    if (!on) return;
    this.domeFlash = Math.max(0, (this.domeFlash || 0) - dt * 5);
    this.dome.position.copy(p);
    this.dome.scale.setScalar(this.r * 1.35);
    this.dome.material.opacity = 0.22 + 0.06 * Math.sin(this.t * 5) + this.domeFlash * 0.35;
    const A = this.tethers.geometry.attributes.position;
    for (let k = 0; k < TETHERS; k++) {
      const e = this.guards[k];
      const q = e ? e.pos : p;
      A.setXYZ(k * 2, p.x, p.y + 0.1, p.z);
      A.setXYZ(k * 2 + 1, q.x, q.y + (e ? e.r : 0.1), q.z);
    }
    A.needsUpdate = true;
  }

  // The enrage: it stops dead and shudders, rearing up, its light strobing red, sparks and dust
  // bursting off it and the lidar whirling, then settles into its orange angry light
  enrage(dt, out) {
    this.enrageT -= dt;
    const p = this.holder.position, k = 1 - this.enrageT / 1.8;
    const shake = Math.sin(this.t * 70) * 0.04 * (1 - k * 0.5);
    this.body.rotation.y = this.heading + shake;
    this.body.rotation.x = -0.12 * Math.sin(Math.min(1, k * 1.6) * Math.PI);   // rears up and slams down
    this.body.position.y = Math.abs(Math.sin(this.t * 40)) * 0.006;
    this.lidar.rotation.y += dt * 40;
    for (const b of this.brushes) b.rotation.y += dt * 50;
    this.setLight(Math.sin(this.t * 28) > 0 ? 0xff2a2a : 0xff8a2a, 3.5);
    if (Math.random() < dt * 30) this.fx.impact(this.center().add(new THREE.Vector3().randomDirection().multiplyScalar(this.r * 0.8)).setY(p.y + 0.06), hostile('vacuum'), 0.012, 4);
    if (Math.random() < dt * 14) this.fx.puff(p.clone().add(new THREE.Vector3((Math.random() - 0.5) * this.r * 2, 0.01, (Math.random() - 0.5) * this.r * 2)), 0x9c958b, 0.03, 0.4);
    if (this.enrageT <= 0) {
      this.body.rotation.x = 0; this.body.position.y = 0;
      this.fx.impact(p.clone().setY(p.y + 0.04), hostile('vacuum'), this.r * 1.2, 26);
      this.toChase();
    }
    this.shield(dt);
    return out;
  }

  // the ram landing on the jelly: a flash where it struck, the room shakes, it rears back
  smack(P, cfg) {
    this.fx.impact(_rel.copy(P).setY(P.y + cfg.height * 0.4), hostile('vacuum'), 0.035, 16);
    juice.feel('impact-big'); sfx.vacSmack(); this.kick = 1;
  }

  knockBack(toP, speed) {
    this.knock = 0.3;
    this.knockSpeed = speed;
    this.knockDir.copy(toP).setY(0).normalize();
  }

  toChase() {
    this.state = 'chase';
    this.stateT = this.def.skills.chase.time;
    this.setLight(this.angry ? 0xff8a2a : 0x4ab8ff, 2);
  }

  // the next attack, in a loop (the spin joins once it's angry)
  pick() {
    const order = this.angry ? ATTACKS.angry : ATTACKS.calm;
    this.state = order[this.next++ % order.length];
    if (this.state === 'flies' && (this.shielded || this.shields >= this.def.skills.flies.max)) this.state = order[this.next++ % order.length];   // one shield at a time, max= a fight
    const SK = this.def.skills;
    this.stateT = { charge: SK.charge.windup, suction: SK.suction.time, brushes: SK.brushes.time, dump: SK.dump.time, spin: SK.spin.time, flies: SK.flies.windup }[this.state];
    // every attack announces itself
    ({ charge: () => sfx.vacChargeWind(this.stateT), suction: () => sfx.vacSuction(this.stateT), brushes: () => sfx.vacBrushes(this.stateT),
      spin: () => sfx.vacSpin(this.stateT), flies: () => sfx.vacFliesWind(), dump: () => sfx.vacDumpWind() })[this.state]?.();
    this.prevT = this.stateT;
    this.locked = false; this.sucking = false;
  }

  warm(on) {
    this.line.visible = this.swirl.visible = on;
  }

  dispose() {
    this.scene.remove(this.holder);
    this.scene.remove(this.line);
    this.scene.remove(this.swirl);
    this.scene.remove(this.lane);
    this.scene.remove(this.sweep);
    this.scene.remove(this.dome);
    this.scene.remove(this.tethers);
    this.shots.forEach((s) => this.fx.free(s.m));
    // its own shapes and top plate's picture leave the GPU; never a material, which would throw away the shaders
    // built at load (main.js), nor the volumes' shapes (vfx.js shares them). The load's shelf re-uploads any it draws.
    this.ownGeos.forEach((g) => g.dispose());
    this.topTex.dispose();
  }
}
