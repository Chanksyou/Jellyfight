// Treasure gadgets with a body of their own (gadgets.js owns one of these): the Fly Swatter that
// slaps down on a bug, Bath Bombs lobbed onto a crowd that erupt into a foam geyser, Ice Cube
// puddles bugs skid on, and the Disco Ball's spotlight. Timed ones are TIMED_WORDS (swatter, geyser,
// puddle) fired through Gadgets.fire; the spotlight is mods.spotlight. Systems talk through the bus.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { bus } from './events.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { glowPool } from './treasure-glow.js';
import { drape, follow, onPool } from './ground-look.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { bodyMesh, elderGaze, geyserPod, rimeBloom, snapjaw } from './wild-bodies.js';

// Disco Ball: rows of small square mirror tiles (flat quads with dark grout between them) and a little cap
// and loop on top, coloured per vertex: one mesh, one draw.
function mirrorBallGeo(R, tint) {
  const pos = [], col = [], c = new THREE.Color(), silver = new THREE.Color('#dfe6ef'), glint = new THREE.Color(tint), grout = new THREE.Color('#25232c'), metal = new THREE.Color('#9aa0aa');
  const at = (lat, lon, r) => [r * Math.cos(lat) * Math.cos(lon), r * Math.sin(lat), r * Math.cos(lat) * Math.sin(lon)];
  const quad = (a, b, d, e, rgb) => { for (const v of [a, b, d, a, d, e]) { pos.push(...v); col.push(rgb.r, rgb.g, rgb.b); } };
  const rows = 14, gap = 0.09;
  for (let i = 1; i < rows - 1; i++) {   // the pole rows are the cap (top) and grout (bottom)
    const la0 = -Math.PI / 2 + (i / rows) * Math.PI, la1 = la0 + Math.PI / rows, n = Math.max(6, Math.round(2 * rows * Math.cos((la0 + la1) / 2)));
    const g = (la1 - la0) * gap, off = i * 0.37;
    for (let j = 0; j < n; j++) {
      const lo0 = off + (j / n) * Math.PI * 2, lo1 = lo0 + Math.PI * 2 / n, gl = (lo1 - lo0) * gap;
      const h = Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1;
      c.copy(silver).multiplyScalar(0.75 + 0.35 * h);
      if (h > 0.88) c.lerp(glint, 0.6);   // a few tiles catch the coloured light
      quad(at(la0 + g, lo0 + gl, R), at(la1 - g, lo0 + gl, R), at(la1 - g, lo1 - gl, R), at(la0 + g, lo1 - gl, R), c);
    }
  }
  const parts = [new THREE.IcosahedronGeometry(R * 0.975, 2)];   // the dark grout under the tiles
  const tiles = new THREE.BufferGeometry();
  tiles.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  tiles.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const paint = (g, rgb) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const a = []; for (let i = 0; i < g.attributes.position.count; i++) a.push(rgb.r, rgb.g, rgb.b); g.setAttribute('color', new THREE.Float32BufferAttribute(a, 3)); return g; };
  parts[0].deleteAttribute('uv'); paint(parts[0], grout);
  parts.push(paint(new THREE.CylinderGeometry(R * 0.2, R * 0.26, R * 0.2, 10).translate(0, R * 0.98, 0), metal));
  parts.push(paint(new THREE.TorusGeometry(R * 0.13, R * 0.035, 4, 10).translate(0, R * 1.22, 0), metal));
  for (const p of parts) p.deleteAttribute('normal');
  const g = mergeGeometries([tiles, ...parts]);
  g.computeVertexNormals();   // non-indexed: every tile flat
  return g;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const SWING = 0.12, FLIGHT = 0.3, GRAVITY = 1.0;   // enemies.js moveGround: bugs fall at 1 m/s²

export class HouseGadgets {
  constructor(g) {
    this.g = g; this.enemies = g.enemies; this.fx = g.fx; this.looks = g.looks;
    const group = this.group = g.group;
    // Fly Swatter: a thickened grip, tapered shaft, neck collar and rounded mesh head; it swings down about the grip
    const sw = LOOK.color('gadget-swatter', '#4fb8ff');
    const head = new THREE.MeshStandardMaterial({ color: sw, emissive: sw, emissiveIntensity: 0.25, roughness: 0.6 });
    const handle = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.5 });
    const holes = new THREE.MeshBasicMaterial({ color: 0x1d4f7a, wireframe: true }), J = g.wild && snapjaw();
    this.addSwatter = () => {   // one, and another for each more swinging at once (two copies)
      const m = new THREE.Group(), arm = new THREE.Group(); m.add(arm);
      if (g.wild) {   // Snapjaw Leaf: a flytrap on its stalk; its two lobes shut on the bug as it lands
        m.jaws = J.lobes.map((geo) => { const l = bodyMesh(geo, g.looks); l.position.z = 0.092; return l; });
        arm.add(bodyMesh(J.stalk, g.looks), ...m.jaws);
      } else if (this.swatters.length) arm.add(...this.swatters[0].arm.clone().children);   // the first one's shapes again, nothing new to upload in a fight
      else {
        arm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0032, 0.022, 8).rotateX(Math.PI / 2).translate(0, 0, 0.011), head));
        arm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.0014, 0.0018, 0.052, 8).rotateX(Math.PI / 2).translate(0, 0, 0.045), handle));
        arm.add(new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0022, 0.008, 8).rotateX(Math.PI / 2).translate(0, 0, 0.071), head));
        const face = new THREE.Mesh(new RoundedBoxGeometry(0.044, 0.0022, 0.04, 2, 0.001).translate(0, 0, 0.092), head);
        face.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.0024, 0.036, 6, 1, 6).translate(0, 0, 0.092), holes));   // the mesh of holes
        arm.add(face);
      }
      m.arm = arm; m.visible = false; group.add(m); this.swatters.push(m);
      return m;
    };
    this.swatters = []; this.addSwatter();
    // Bath Bomb: a pressed fizzy sphere with an equatorial mold seam, and a soft floor disc showing where the foam will reach
    const pink = g.wild ? LOOK.color('wild-geyser', '#8fe6ff') : LOOK.color('bath-foam', '#ff9ad8');
    if (g.wild) g.looks.foamPink.set(pink);   // Geyser Pod: a column of water, not bath foam
    this.bombMat = new THREE.MeshStandardMaterial({ color: pink, emissive: pink, emissiveIntensity: 0.5, roughness: 0.9 });
    const bombPts = [];
    for (let i = 0; i <= 12; i++) {
      const a = -Math.PI / 2 + (i / 12) * Math.PI;
      const seam = i === 6 ? 1.12 : 1;   // raised mold seam around the equator
      bombPts.push(new THREE.Vector2(Math.cos(a) * 0.007 * seam, Math.sin(a) * 0.007));
    }
    this.bombGeo = g.wild ? geyserPod() : new THREE.LatheGeometry(bombPts, 16);
    this.bombPool = Array.from({ length: 3 }, () => {
      const m = g.wild ? bodyMesh(this.bombGeo, g.looks) : new THREE.Mesh(this.bombGeo, this.bombMat), disc = glowPool('fizz', pink, true);
      m.visible = disc.visible = false; group.add(m, disc);
      return { m, disc };
    });
    // Ice Cube: a beveled little cube that cracks apart as it melts into a wet puddle
    const wet = LOOK.color('treasure-iceCube', '#7cc8ff');
    this.cubeMat = new THREE.MeshStandardMaterial({ color: 0xeaf8ff, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.82 });
    const cubeGeo = g.wild ? rimeBloom() : new RoundedBoxGeometry(0.014, 0.014, 0.014, 2, 0.0022).translate(0, 0.007, 0);
    this.puddlePool = Array.from({ length: 4 }, () => {
      const disc = glowPool('wet', wet, true);
      const cube = g.wild ? bodyMesh(cubeGeo, g.looks) : new THREE.Mesh(cubeGeo, this.cubeMat);
      disc.visible = cube.visible = false; group.add(disc, cube);
      return { disc, cube };
    });
    // Disco Ball: a mirror ball over you and a cone of coloured light down onto its pick
    const disco = LOOK.color('treasure-discoBall', '#d8beff');
    this.ball = g.wild ? new THREE.Mesh(elderGaze(LOOK.num('wild-gaze-size', 0.012)), new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.4, emissive: disco, emissiveIntensity: 0.12 }))
      : new THREE.Mesh(mirrorBallGeo(0.009, disco), new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.9, roughness: 0.15, flatShading: true, emissive: disco, emissiveIntensity: 0.25 }));
    this.gaze = new THREE.Vector3();   // Elder's Gaze: where its eye is looking
    this.ball.visible = false; group.add(this.ball);
    this.cone = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 1, 1, 20, 1, true).translate(0, -0.5, 0),
      new THREE.MeshBasicMaterial({ color: disco, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending }));
    this.spotPool = glowPool('spot', disco, true);
    this.cone.visible = this.spotPool.visible = false; group.add(this.cone, this.spotPool);
    this.disco = new THREE.Color(disco); this.pink = new THREE.Color(pink); this.wet = new THREE.Color(wet); this.sw = new THREE.Color(sw);
    this.reset();
  }

  reset() {
    this.swings = []; for (const m of this.swatters) m.visible = false;
    this.bombs = []; for (const b of this.bombPool) b.m.visible = b.disc.visible = false;
    this.puddles = []; for (const p of this.puddlePool) p.disc.visible = p.cube.visible = false;
    this.wetNow = false;
    this.spot = null; this.ball.visible = this.cone.visible = this.spotPool.visible = false;
  }

  // shown for a frame at load so their shaders compile up front (Gadgets.warm); before any run starts
  warm(on, at) {
    const meshes = [this.swatters[0], this.bombPool[0].m, this.bombPool[0].disc, this.puddlePool[0].disc, this.puddlePool[0].cube, this.ball, this.cone, this.spotPool];
    for (const m of meshes) { m.visible = on; if (on) m.position.copy(at); }
  }

  // a timed effect going off (Gadgets.fire hands these over)
  fire(ef, ctx) {
    const { feet, center } = ctx, g = this.g, E = this.enemies;
    if (ef.kind === 'swatter') {
      let near = g.near(center, ef.range);
      const others = near.filter((e) => !this.swings.some((s) => s.e === e && !s.hit));   // one another copy's swatter is already coming down on: another bug, if there is one
      if (others.length) near = others;
      const fly = near.find((e) => e.T?.fly && !e.proxy), e = fly || near[0];
      if (!e) return;
      const at = E.center(e, _a), from = _b.copy(at).sub(center).setY(0);
      if (from.lengthSq() < 1e-8) from.set(0, 0, 1);
      from.normalize();
      // the grip sits back toward you, so the head lands flat on top of the bug
      const m = this.swatters.find((s) => !s.visible) || this.addSwatter();
      m.position.copy(at).addScaledVector(from, -0.09).setY(at.y + (e.T?.fly ? 0 : e.r));
      m.rotation.set(0, Math.atan2(from.x, from.z), 0);
      m.scale.setScalar(1); m.visible = true;
      this.swings.push({ m, e, t: 0, mult: fly ? ef.mult : ef.plain, stun: ef.stun, hit: false, power: ctx.power });
      ctx.pulse?.(0.15);
    } else if (ef.kind === 'geyser') {
      // the biggest crowd: the bug with the most others within `radius` of it
      const near = g.near(center, ef.range);
      if (!near.length) return;
      let best = near[0], most = -1;
      for (const e of near) { let n = 0; for (const o of near) if (E.center(o, _a).distanceTo(E.center(e, _b)) <= ef.radius) n++; if (n > most) { most = n; best = e; } }
      const slot = this.bombPool.find((b) => !b.m.visible);
      if (!slot) return;
      const to = new THREE.Vector3(best.pos.x, E.floorBelow(best.pos, best.pos.y + 0.05), best.pos.z);
      slot.m.position.copy(center); slot.m.visible = true;
      slot.disc.position.copy(to); slot.disc.visible = false;
      this.bombs.push({ ...slot, from: center.clone(), to, t: 0, ef, power: ctx.power, fizzing: false });
      sfx.bombLob(); ctx.pulse?.(0.2);
    } else if (ef.kind === 'puddle') {
      if (this.puddles.length >= Math.min(ef.most, this.puddlePool.length)) { const old = this.puddles.shift(); old.disc.visible = old.cube.visible = false; }
      const slot = this.puddlePool.find((p) => !p.disc.visible && !p.cube.visible);
      // the cube drops from where you are (a jump) to the floor or furniture top below, then melts there
      const land = E.floorBelow(feet, feet.y, 3, 0.01);
      slot.disc.position.copy(feet).setY(land); slot.disc.visible = false;
      slot.cube.position.copy(feet).setY(Math.max(feet.y, land)); slot.cube.scale.setScalar(1); slot.cube.rotation.y = Math.random() * Math.PI; slot.cube.visible = true;
      slot.disc.material.uniforms.uRipple.value.z = -1;
      this.puddles.push({ ...slot, r: ef.radius, t: 0, last: ef.last, skid: ef.skid, slow: ef.slow, dmg: ef.dmg * ctx.power, slipped: new Set(), land, vy: 0 });
      sfx.iceDrop(); ctx.pulse?.(0.12);
    }
  }

  update(dt, ctx) {
    const { mods: M, feet, center } = ctx, g = this.g, E = this.enemies, fx = this.fx, quiet = this.looks.quiet;
    // the swatters: up, then down flat on the bug; the hit lands as it does
    for (const S of this.swings) {
      S.t += dt;
      const u = Math.min(1, S.t / SWING);
      S.m.arm.rotation.x = -1.35 * (1 - u * u);
      S.m.jaws?.forEach((l, i) => { l.rotation.z = (i ? -1 : 1) * (1.25 * u * u - 0.45 * (1 - u)); });   // wide open, then shut under it
      if (!S.hit && u >= 1) {
        S.hit = true;
        if (!S.e.dead) {
          const at = E.center(S.e, _a);
          bus.emit('damage_taken', { targetId: S.e.id, amount: S.power * S.mult, color: '#bfe8ff', source: 'swatter' });
          bus.emit('status_applied', { targetId: S.e.id, status: 'stun', duration: S.stun });
          this.looks.contact(at, this.sw, Math.max(0.012, S.e.r));
          fx.puff(_b.set(at.x, S.e.pos.y + 0.003, at.z), 0xd8d0c8, 0.02, 0.3);
          fx.number(_b.set(at.x, at.y + S.e.r + 0.01, at.z), 'SWAT', '#bfe8ff', 12);
        }
        sfx.swat(); if (!quiet) juice.feel('hit-big'); ctx.pulse?.(0.3);
      }
      if (S.t > SWING + 0.25) { S.m.scale.setScalar(Math.max(0.001, 1 - (S.t - SWING - 0.25) / 0.12)); }
      if (S.t > SWING + 0.37) S.m.visible = false;
    }
    this.swings = this.swings.filter((s) => s.m.visible);

    // bath bombs: lobbed in an arc, fizz on the floor (the disc filling to the foam's reach), then erupt
    for (const b of this.bombs) {
      b.t += dt;
      if (b.t < FLIGHT) {
        const u = b.t / FLIGHT;
        b.m.position.lerpVectors(b.from, b.to, u).y += Math.sin(u * Math.PI) * 0.06 + (1 - u) * 0 + 0.007;
        continue;
      }
      if (!b.fizzing) { b.fizzing = true; b.m.position.copy(b.to).setY(b.to.y + 0.007); drape(b.disc, g.world, b.ef.radius); b.disc.visible = true; sfx.bombFizz(); }
      const k = Math.min(1, (b.t - FLIGHT) / b.ef.fuse), u = b.disc.material.uniforms;
      u.uCharge.value = k; u.uOpacity.value = 0.6 + 0.4 * k; if (!quiet) u.uTime.value += dt;
      b.m.scale.setScalar(quiet ? 1 : 1 - 0.4 * k + 0.08 * Math.sin(b.t * 40));
      if (!quiet && Math.random() < 0.5) this.looks.pop(_a.copy(b.m.position).add(_b.set((Math.random() - 0.5) * 0.01, 0.006, (Math.random() - 0.5) * 0.01)), this.pink);
      if (k < 1) continue;
      const ef = b.ef, air = 2 * ef.lift / GRAVITY;
      for (const e of g.near(b.to, ef.radius)) {
        bus.emit('damage_taken', { targetId: e.id, amount: b.power * ef.dmg, color: '#ff9ad8', source: 'geyser' });
        if (!e.proxy) {
          bus.emit('knockback', { targetId: e.id, dir: _a.copy(e.pos).sub(b.to).setY(0).normalize(), force: 0.01, lift: ef.lift });
          bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: air });
        }
        this.looks.contact(E.center(e, _a), this.pink, Math.max(0.008, e.r * 0.7));
      }
      if (this.fx.wild) this.fx.wild.geyser(b.to, ef.radius); else this.looks.geyser(b.to, ef.radius);
      sfx.geyser(); if (!quiet) juice.feel('impact'); ctx.pulse?.(0.25);
      b.m.visible = b.disc.visible = false; b.m.scale.setScalar(1); b.done = true;
    }
    this.bombs = this.bombs.filter((b) => !b.done);

    // puddles: the cube melts as the puddle spreads; a bug walking on skids and is Stunned (once a puddle)
    this.wetNow = false;
    for (const p of this.puddles) {
      if (p.cube.position.y > p.land + 1e-4) {   // still falling: no puddle yet
        p.vy -= LOOK.num('gadget-brick-gravity', 6) * dt; p.cube.position.y = Math.max(p.land, p.cube.position.y + p.vy * dt);
        if (p.cube.position.y > p.land) continue;
      }
      if (!p.disc.visible) { drape(p.disc, g.world, p.r); p.disc.visible = true; }
      p.t += dt;
      const grow = Math.min(1, p.t / 0.4), fade = Math.min(1, (p.last - p.t) / 0.6);
      const u = p.disc.material.uniforms, rip = u.uRipple.value;
      if (!quiet) u.uTime.value += dt;
      if (rip.z >= 0) rip.z = rip.z + dt > 0.6 ? -1 : rip.z + dt;
      if (p.cube.visible && grow >= 1 && !fx.low()) fx.ice.shatter(_a.copy(p.cube.position).setY(p.cube.position.y + 0.004), quiet ? 3 : 6, 0.003, 0.25, p.cube.position.y);   // the last of the cube cracks apart
      p.cube.visible = grow < 1; p.cube.scale.set(1 - grow * 0.8, 1 - grow, 1 - grow * 0.8);
      u.uGrow.value = (0.3 + 0.7 * grow) * Math.max(0.001, fade);
      const at = p.disc.position;
      if (onPool(p.disc, feet)) this.wetNow = true;
      for (const e of g.near(at, p.r * 1.8, { proxies: false })) {   // (that far off up a slope of its steepest)
        if (e.T?.fly || (!p.slow && p.slipped.has(e)) || !onPool(p.disc, e.pos, e.r)) continue;
        if (p.slow && !(e.wadeT > 0.1)) bus.emit('status_applied', { targetId: e.id, status: 'wade', duration: 0.25, more: p.slow });
        if (p.slipped.has(e)) continue;
        p.slipped.add(e);
        const dir = _a.set(e.vel?.x || 0, 0, e.vel?.z || 0);
        if (dir.lengthSq() < 1e-8) dir.copy(e.pos).sub(at).setY(0);
        dir.normalize();
        if (p.skid) bus.emit('knockback', { targetId: e.id, dir, force: 0.03 });
        if (p.dmg > 0) bus.emit('damage_taken', { targetId: e.id, amount: p.dmg, color: '#bfe8ff', source: 'puddle', feedback: { dot: true } });
        if (p.skid) bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: p.skid });
        this.looks.streak(_b.copy(e.pos).setY(e.pos.y + 0.002), _a.copy(e.pos).addScaledVector(dir, 0.03).setY(e.pos.y + 0.002), this.wet, 0.002, 0.3);
        rip.set((e.pos.x - at.x) / (p.r * u.uGrow.value), (e.pos.z - at.z) / (p.r * u.uGrow.value), 0);   // a ripple where it skids
        sfx.skid();
      }
      if (p.t >= p.last) { p.disc.visible = p.cube.visible = false; p.done = true; }
    }
    this.puddles = this.puddles.filter((p) => !p.done);

    // the spotlight: a mirror ball over you; every `every` s it picks the toughest bug in range for `time` s
    const L = M.spotlight;
    this.ball.visible = !!L;
    if (!L) { this.spot = null; this.cone.visible = this.spotPool.visible = false; return; }
    const C = g.companions;
    this.ball.position.copy(center).y += 0.07;
    if (g.wild) {   // the eye looks at you, and glances toward its pick
      _a.copy(fx.camera.position).sub(this.ball.position).setLength(1);
      if (this.spot && !this.spot.e.dead) _a.add(E.center(this.spot.e, _b).sub(this.ball.position).setLength(0.35));
      this.gaze.lerp(_a.normalize(), quiet || this.gaze.lengthSq() === 0 ? 1 : 1 - Math.exp(-dt * 9)); this.ball.lookAt(_a.copy(this.ball.position).add(this.gaze));
    } else if (!quiet) this.ball.rotation.y += dt * (1.5 + 9 * C.kick);   // spins up as it picks
    const cd = M.cooldownScale ?? 1;
    if (g.every('spotlight', dt, L.every * cd, 0.5)) {
      const hp = (e) => (e.proxy ? 1e9 + (e.proxy.hp || 0) : e.hp), found = g.near(center, L.range).sort((a, b) => hp(b) - hp(a));
      if (found[0]) {
        this.spot = { e: found[0], t: L.time };
        bus.emit('status_applied', { targetId: found[0].id, status: 'spot', duration: L.time, more: L.more });
        sfx.disco(); ctx.pulse?.(0.2); C.picked();
      }
    }
    const P = this.spot;
    C.disco(feet, P && !P.e.dead ? P.e : null, dt, ctx.beat);
    if (P) { P.t -= dt; if (P.t <= 0 || P.e.dead) this.spot = null; }
    this.cone.visible = this.spotPool.visible = !!this.spot;
    if (this.spot) {
      const e = this.spot.e, c = E.center(e, _a), low = e.proxy ? c.y - (e.r || 0.05) : e.pos.y, floor = E.floorBelow(c, low, 3, 0);   // (the light ends at the bug, its spot lies on the floor under it)
      const top = this.ball.position, h = Math.max(0.01, top.y - low), wide = Math.max(0.012, (e.r || 0.03) * 1.2);
      this.cone.position.copy(top);
      this.cone.quaternion.setFromUnitVectors(UP, _b.set(top.x - c.x, h, top.z - c.z).normalize());
      this.cone.scale.set(wide, _b.set(top.x - c.x, h, top.z - c.z).length(), wide);
      follow(this.spotPool, g.world, c, wide, floor);
      const u = this.spotPool.material.uniforms;
      u.uOpacity.value = 0.8 + (quiet ? 0 : 0.2 * Math.sin(this.g.clock * 9)); if (!quiet) u.uTime.value += dt;
      if (!quiet && Math.random() < dt * 8) this.looks.echo(_b.set(c.x, floor + 0.004, c.z), wide * 0.8);
    }
  }
}
