// Adornments: the extra pieces an evolution adds to the jelly (the adorn word, content/evolutions.kdl).
// The body, colours and face the player made stay exactly as they are. The pieces are a few
// procedural meshes, built the first time they're needed and hidden when the run doesn't have it.
//
//   sail        Man o' War: a translucent crest on the bell, and the orbiting polyps (polyps word)
//   halo        Immortal Jelly: a gold ring over the bell, dim once its rebirth is spent
//   moon-ring   Moon Jelly: a pale ring round the bell that flares on every pulse
//   mane        Lion's Mane: a fringe of fine glowing hair round the rim
//   fronds      Upside-down Jelly: fronds that grow out on the floor while you're rooted
//   ember       the Fire jelly type: tentacle tips glowing like coals, sparks drifting up off them
//   barbs       the Tentacle jelly type: its tentacles longer and thicker, with barbs along them
//   sparkle     the Glitter jelly type: a glinting rainbow bead on every tentacle tip, and little star
//               twinkles winking on and off over the bell
//   frost       the Ice jelly type: frost crystals on the tentacle tips, cold mist sinking off them to the floor
//   toxin       the Poison jelly type: a drop swelling on every tentacle tip and falling, green drips
//               running off the rim
//   gale        the Wind jelly type: thin air streaks circling the bell, its tentacles streaming back
//               as if in a breeze
//   facets      the Prism jelly type: six small crystals floating round over the bell, drawn in as a Light Beam
//               gathers
//   corsair     the Plunder jelly type: three teal coins in gold rims circling over the bell round a small gold
//               compass star, flipping faster as a Doubloon gathers
//   beacon      the Summoner jelly type: a thin ring of light floating over the bell, pinging out now and
//               then like its Signal, and three motes circling it
//   fangs       Bloody Fangs (a Treasure): two fangs hanging under the front of the bell's rim
//   storm       the Lightning jelly type: tentacle tips glowing faintly, a small arc jumping between two
//               tips every few seconds, static flecks
// (no type puts anything inside the bell: a core there pokes out of a flat species' bell, and Chan
// asked for them gone, Nov 11 2026)
// (a jelly type's look is its adorn= in content/jellies.kdl: run.typeAdorn)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { batcher } from './batch.js';
import { juice } from './juice.js';

const _gale = new THREE.Vector3();
const glowMat = (name, fallback, opts = {}) => {
  const c = new THREE.Color(LOOK.color(name, fallback));
  return new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 1.4, roughness: 0.4, ...opts });
};

export class Adornments {
  // batch: where batched pieces register (the game's batcher; the pick screen's portraits draw in a scene of their own and pass a stand-in)
  constructor(scene, player, cfg, { batch = batcher } = {}) {
    this.batch = batch;
    this.scene = scene;
    this.player = player;
    this.h = cfg.height;              // the jelly's height: pieces are placed in shares of it
    this.body = new THREE.Group();    // pieces that move with the jelly
    this.body.name = 'Adornments';
    player.mesh.add(this.body);
    this.free = new THREE.Group();    // pieces in the room (the polyps)
    scene.add(this.free);
    this.pieces = {};
    this.t = 0;
    this._v = new THREE.Vector3();
  }

  piece(kind) {
    if (this.pieces[kind]) return this.pieces[kind];
    const P = this[`make_${kind.replace(/-/g, '_')}`]();
    this.pieces[kind] = P;
    (P.free ? this.free : this.body).add(P.group);
    return P;
  }

  // run: the Run (its mods, timers and bubbles)
  update(dt, run) {
    this.t += dt;
    const want = new Set(run.mods.adorn);
    for (const k of run.typeAdorn || []) want.add(k);
    const rig = this.player.avatar?.tentacles;
    if (rig) { rig.barbed = want.has('barbs'); rig.breeze = want.has('gale'); }
    for (const k of want) this.piece(k).group.visible = true;
    for (const [k, P] of Object.entries(this.pieces)) {
      P.group.visible = want.has(k);
      if (P.group.visible) P.tick(dt, run);
    }
    // the polyps go with the sail, wherever the polyps word puts them
    const Pl = run.mods.polyps, polyps = this.piece('polyps');
    polyps.group.visible = !!Pl;
    if (Pl) polyps.tick(dt, run);
  }

  make_flaming_feet() {
    const group = new THREE.Group(), feet = [], geo = new THREE.ConeGeometry(1, 1, 7).translate(0, 0.5, 0);
    const points = geo.attributes.position;
    for (let i = 0; i < points.count; i++) points.setX(i, points.getX(i) + 0.32 * points.getY(i) ** 2);
    const flame = new THREE.MeshBasicMaterial({ color: LOOK.color('cinder-flame', '#55caff'), transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false });
    const core = new THREE.MeshBasicMaterial({ color: LOOK.color('cinder-core', '#e6fcff'), depthWrite: false, toneMapped: false });
    for (let i = 0; i < 8; i++) {
      const foot = new THREE.Group(), outer = new THREE.Mesh(geo, flame), inner = new THREE.Mesh(geo, core), lick = new THREE.Mesh(geo, flame);
      lick.scale.set(0.6, 0.7, 0.6); lick.position.x = -0.5; lick.rotation.y = Math.PI;
      inner.scale.set(0.5, 0.65, 0.5); foot.add(outer, inner, lick); group.add(foot); feet.push(foot);
    }
    batcher.track(group);
    return { group, free: true, tick: (dt, run) => {
      const rig = this.player.avatar?.tentacles;
      feet.forEach((foot, i) => {
        foot.visible = !!rig?.list[i] && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
        if (!foot.visible) return;
        rig.list[i].tip.getWorldPosition(foot.position);
        foot.position.y = Math.max(foot.position.y, this.player.position.y + 0.002);
        const flicker = 0.85 + Math.sin(this.t * 19 + i * 2.7) * 0.15;
        foot.scale.set(LOOK.num('cinder-foot-width', 0.0045), LOOK.num('cinder-foot-height', 0.018) * flicker, LOOK.num('cinder-foot-width', 0.0045));
        foot.rotation.z = Math.sin(this.t * 11 + i) * 0.16;
      });
    } };
  }

  // Fire jelly: a coal on every tentacle tip, and sparks drifting up off them and fading
  make_ember() {
    const group = new THREE.Group();
    const coalMat = glowMat('ember-coal', '#ff5a14', { emissiveIntensity: 2.4 });
    const sparkMat = new THREE.MeshBasicMaterial({ color: LOOK.color('ember-spark', '#ffc26a'), toneMapped: false });
    const ball = new THREE.SphereGeometry(1, 10, 8);
    const coals = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(ball, coalMat); group.add(m); return m; });
    const sparks = Array.from({ length: LOOK.num('ember-sparks', 10) }, () => { const m = new THREE.Mesh(ball, sparkMat); m.visible = false; m.userData.t = 0; group.add(m); return m; });
    this.batch.track(group);
    let next = 0;
    const coalCol = coalMat.color.clone(), sparkCol = sparkMat.color.clone();
    return { group, free: true, tick: (dt, run) => {
      const G = run.fx?.glow;   // a soft glow (vfx.js, one batched draw) so the coals read on Low
      const rig = this.player.avatar?.tentacles, unit = rig?.unit || 1, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      coals.forEach((m, i) => {
        m.visible = on && !!rig.list[i];
        if (!m.visible) return;
        rig.list[i].tip.getWorldPosition(m.position);
        m.scale.setScalar(rig.thick * unit * LOOK.num('ember-coal-size', 1) * (0.9 + Math.sin(this.t * 17 + i * 2.1) * 0.1));
        G?.hold(m.position, coalCol, m.scale.x * 5, 0.6);
      });
      // a spark leaves a tip now and then, drifts up and dies out
      if (on && (next -= dt) <= 0) {
        next = LOOK.num('ember-spark-every', 0.09);
        const m = sparks.find((x) => !x.visible), T = rig.list[Math.floor(Math.random() * rig.list.length)];
        if (m && T) { T.tip.getWorldPosition(m.position); Object.assign(m.userData, { t: 0, dx: (Math.random() - 0.5) * 0.02, dz: (Math.random() - 0.5) * 0.02 }); m.visible = true; }
      }
      const life = LOOK.num('ember-spark-life', 0.8), rise = LOOK.num('ember-spark-rise', 0.05), size = LOOK.num('ember-spark-size', 0.0022);
      for (const m of sparks) {
        if (!m.visible) continue;
        const u = (m.userData.t += dt) / life;
        if (u >= 1 || !on) { m.visible = false; continue; }
        m.position.x += m.userData.dx * dt; m.position.z += m.userData.dz * dt; m.position.y += rise / life * dt;
        m.scale.setScalar(size * (1 - u));
        G?.hold(m.position, sparkCol, size * 4 * (1 - u), 0.7 * (1 - u));
      }
    } };
  }

  // Tentacle jelly: the rig itself is drawn longer and thicker (rig.barbed, set in update), and
  // backward-hooked barbs sit along every tentacle so the type reads from far away
  make_barbs() {
    const group = new THREE.Group(), per = 3;
    // (glossy with a venom glow inside, so each barb picks up the rim light instead of glowing flat white)
    const mat = glowMat('barb', '#f4e9ff', { emissive: new THREE.Color(LOOK.color('barb-glow', '#a468ff')), emissiveIntensity: 0.7, roughness: 0.12, metalness: 0.3 });
    const glintCol = new THREE.Color(LOOK.color('barb-glint-colour', '#e9d4ff')), at = new THREE.Vector3();
    const geo = new THREE.ConeGeometry(1, 1, 5).translate(0, 0.5, 0);
    const barbs = Array.from({ length: 8 * per }, () => { const m = new THREE.Mesh(geo, mat); group.add(m); return m; });
    this.batch.track(group);
    const d = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
    return { group, free: true, tick: (dt, run) => {
      const rig = this.player.avatar?.tentacles, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      if (on) rig.parent.getWorldQuaternion(q);
      const unit = rig?.unit || 1, size = LOOK.num('barb-size', 3);
      barbs.forEach((m, k) => {
        const T = on && rig.list[Math.floor(k / per)];
        m.visible = !!T;
        if (!T) return;
        const n = T.pts.length - 1, j = Math.round((0.35 + 0.22 * (k % per)) * n);
        rig.parent.localToWorld(m.position.copy(T.pts[j]));
        // hooked back up the tentacle, out from it
        d.copy(T.pts[j - 1]).sub(T.pts[j + 1]).normalize().multiplyScalar(0.7).addScaledVector(T.out, 1).normalize().applyQuaternion(q);
        m.quaternion.setFromUnitVectors(Y, d);
        const r = rig.thick * rig.barbThick * (1 - 0.72 * j / n) * unit;
        m.scale.set(r, r * size, r);
      });
      // a venom glint runs down each tentacle, one after another, passing its barbs
      const glintSize = LOOK.num('barb-glint', 1.1);
      if (on && glintSize > 0 && run.fx?.glow) rig.list.forEach((T, i) => {
        const p = (this.t * LOOK.num('barb-glint-speed', 0.7) + i * 0.37) % 1, n = T.pts.length - 1;
        rig.parent.localToWorld(at.copy(T.pts[Math.min(n, Math.round(p * n))]));
        run.fx.glow.hold(at, glintCol, rig.thick * unit * glintSize, 0.8 * Math.sin(p * Math.PI));
      });
    } };
  }

  // Ice jelly: a frost crystal on every tentacle tip, and cold mist drifting off the tips and sinking to the floor
  make_frost() {
    const group = new THREE.Group();
    // (a cold inner glow under a clear, glossy body, so each facet catches the light rather than glowing flat white)
    const tipMat = glowMat('frost-tip', '#e4f8ff', { emissive: new THREE.Color(LOOK.color('frost-tip-glow', '#3aa8ff')), emissiveIntensity: LOOK.num('frost-tip-glow-strength', 0.9), roughness: 0.08, metalness: 0.3, flatShading: true });
    const mistMat = new THREE.MeshBasicMaterial({ color: LOOK.color('frost-mist', '#cfeeff'), toneMapped: false });
    const crystal = new THREE.OctahedronGeometry(1, 0).scale(0.55, 1.5, 0.55), ball = new THREE.SphereGeometry(1, 8, 6);
    const tips = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(crystal, tipMat); group.add(m); return m; });
    const mists = Array.from({ length: LOOK.num('frost-mists', 12) }, () => { const m = new THREE.Mesh(ball, mistMat); m.visible = false; m.userData.t = 0; group.add(m); return m; });
    this.batch.track(group);
    let next = 0;
    const tipCol = tipMat.color.clone(), mistCol = mistMat.color.clone();
    return { group, free: true, tick: (dt, run) => {
      const G = run.fx?.glow;
      const rig = this.player.avatar?.tentacles, unit = rig?.unit || 1, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      tips.forEach((m, i) => {
        m.visible = on && !!rig.list[i];
        if (!m.visible) return;
        rig.list[i].tip.getWorldPosition(m.position);
        m.scale.setScalar(rig.thick * unit * LOOK.num('frost-tip-size', 1.9));
        m.rotation.y = this.t * 1.5 + i;
        G?.hold(m.position, tipCol, m.scale.x * 5, 0.5);
      });
      // mist leaves a tip now and then, sinks and spreads, and fades out before it reaches the floor
      if (on && (next -= dt) <= 0) {
        next = LOOK.num('frost-mist-every', 0.08);
        const m = mists.find((x) => !x.visible), T = rig.list[Math.floor(Math.random() * rig.list.length)];
        if (m && T) { T.tip.getWorldPosition(m.position); Object.assign(m.userData, { t: 0, dx: (Math.random() - 0.5) * 0.015, dz: (Math.random() - 0.5) * 0.015 }); m.visible = true; }
      }
      const life = LOOK.num('frost-mist-life', 1), sink = LOOK.num('frost-mist-sink', 0.05), size = LOOK.num('frost-mist-size', 0.0038), core = size * LOOK.num('frost-mist-core', 0.4), floor = this.player.position.y + 0.002;
      for (const m of mists) {
        if (!m.visible) continue;
        const u = (m.userData.t += dt) / life;
        if (u >= 1 || !on) { m.visible = false; continue; }
        m.position.x += m.userData.dx * dt; m.position.z += m.userData.dz * dt;
        m.position.y = Math.max(floor, m.position.y - sink / life * dt);
        m.scale.setScalar(core * (0.6 + u * 0.8));   // a small core: the soft glow round it is the mist
        G?.hold(m.position, mistCol, size * 4 * (0.6 + u * 0.8), 0.55 * (1 - u));
      }
    } };
  }

  // Wind jelly: thin air streaks circling the bell at two speeds, and the tentacles streaming back (rig.breeze, set in update)
  make_gale() {
    const group = new THREE.Group(), h = this.h, L = (k, f) => LOOK.num('gale-' + k, f);
    const airMat = new THREE.MeshBasicMaterial({ color: LOOK.color('gale-streak', '#e6f8ff'), vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false });
    // air ribbons: soft bands of air that climb a little as they curl round the bell, bright in the middle and fading to
    // nothing at both ends and along both edges (vertex colour), their face tilted up like a cone so they read from above and the side
    const ribbon = (radius, y, rise, a0, arc, width) => {
      const N = 14, pos = [], col = [], idx = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N, a = a0 + arc * u, fade = Math.sin(u * Math.PI) ** 0.8, r = radius * (1 + 0.1 * u);
        for (let k = -1; k <= 1; k++) {
          pos.push(Math.cos(a) * (r + k * width * 0.7), y + rise * u + k * width * 0.7, Math.sin(a) * (r + k * width * 0.7));
          const f = k ? 0 : fade; col.push(f, f, f);
        }
        if (i) for (let k = 0; k < 2; k++) { const q = (i - 1) * 3 + k; idx.push(q, q + 3, q + 1, q + 1, q + 3, q + 4); }
      }
      return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(col, 3)).setIndex(idx);
    };
    const ring = (n, radius, y0, dy, len, seed) => {
      const parts = [];
      for (let i = 0; i < n; i++) {
        const spread = (0.9 + 0.2 * ((i * 7 + seed) % 5) / 4) * h * radius, up = h * (y0 + dy * ((i * 5 + seed) % 4) / 3);
        parts.push(ribbon(spread, up, h * 0.05 * ((i + seed) % 3 - 1), i / n * Math.PI * 2 + seed, len * (1.6 + 0.9 * ((i * 3 + seed) % 4) / 3), h * 0.02));
      }
      const m = new THREE.Mesh(mergeGeometries(parts), airMat);
      group.add(m);
      return m;
    };
    const rings = [ring(5, L('streak-radius', 0.42), 0.12, 0.34, 0.9, 1), ring(4, L('streak-radius', 0.42) * 1.15, 0.2, 0.3, 0.7, 3)];
    this.batch.track(group);
    return { group, free: true, tick: (dt, run) => {
      const rig = this.player.avatar?.tentacles, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      rings[0].visible = rings[1].visible = on;
      if (!on) return;
      // the streaks circle the bell's middle, wherever the jelly goes
      rig.parent.localToWorld(_gale.set(0, 0.42, 0));
      const base = this.player.position.y;
      rings.forEach((m, i) => {
        m.position.set(_gale.x, base, _gale.z);
        m.rotation.y += dt * L('streak-spin', 3.2) * (i ? -0.7 : 1);
      });
    } };
  }

  // Summoner jelly: a thin ring of light floating over the bell that pings (swells and fades back) every few seconds,
  // and three motes circling it. All glow, no light; one batched group
  make_beacon() {
    const group = new THREE.Group(), h = this.h, L = (k, f) => LOOK.num('beacon-' + k, f);
    const mat = new THREE.MeshBasicMaterial({ color: LOOK.color('beacon-ring', '#9fe8ff'), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
    const moteMat = new THREE.MeshBasicMaterial({ color: LOOK.color('beacon-mote', '#c9b6ff'), toneMapped: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 40).rotateX(Math.PI / 2), mat);
    const ball = new THREE.SphereGeometry(1, 8, 6);
    const motes = [0, 1, 2].map(() => { const m = new THREE.Mesh(ball, moteMat); m.scale.setScalar(h * L('mote-size', 0.035)); group.add(m); return m; });
    group.add(ring);
    this.batch.track(group);
    const R = h * L('radius', 0.24), up = L('height', 0.95);
    return { group, free: true, tick: (dt, run) => {
      const rig = this.player.avatar?.tentacles, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      ring.visible = on; for (const m of motes) m.visible = on;
      if (!on) return;
      rig.parent.localToWorld(_gale.set(0, up, 0));
      const calm = juice.calm, every = L('ping-every', 2.4), k = calm ? 0 : (this.t % every) / every, ping = k < 0.25 ? Math.sin(k / 0.25 * Math.PI) : 0;
      ring.position.copy(_gale).y += Math.sin(this.t * 2) * h * 0.02;
      ring.scale.setScalar(R * (1 + ping * 0.35));
      mat.opacity = 0.85 - ping * 0.4;
      motes.forEach((m, i) => {
        const a = this.t * L('spin', 1.8) + i * Math.PI * 2 / 3;
        m.position.set(ring.position.x + Math.cos(a) * R * 1.35, ring.position.y + Math.sin(this.t * 3 + i) * h * 0.04, ring.position.z + Math.sin(a) * R * 1.35);
      });
    } };
  }

  // Prism jelly: six small crystals floating round over the bell, white and violet in turn, turning slowly. They draw
  // in toward the middle as a Light Beam gathers (its timer's last fifth) and spring back out when it fires. Still in Reduce effects
  make_facets() {
    const group = new THREE.Group(), h = this.h, L = (k, f) => LOOK.num('facets-' + k, f);
    const mats = [LOOK.color('facets-color', '#e8ffff'), LOOK.color('facets-edge', '#b69cff')].map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    const gem = new THREE.OctahedronGeometry(1, 0);
    const gems = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(gem, mats[i % 2]); group.add(m); return m; });
    this.batch.track(group);
    const R = h * L('radius', 0.3), up = L('height', 0.95), size = h * L('size', 0.05);
    let prevT = 0, flare = 0, spinPos = 0;
    return { group, free: true, tick: (dt, run) => {
      const rig = this.player.avatar?.tentacles, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      for (const m of gems) m.visible = on;
      if (!on) return;
      rig.parent.localToWorld(_gale.set(0, up, 0));
      const t = run.bubbles?.elTimers?.prism ?? 0, gather = t > 0.8 ? (t - 0.8) / 0.2 : 0;
      if (prevT > 0.7 && t < 0.3) flare = 1;   // just fired: blast the crystal crown outward and spin it up
      prevT = t;
      flare = Math.max(0, flare - dt * 3.8);
      if (!juice.calm) spinPos += dt * L('spin', 0.9) * (1 + gather * 1.4 + flare * 3.6);
      const spin = juice.calm ? 0 : spinPos;
      gems.forEach((m, i) => {
        const a = spin + i * Math.PI / 3, r = R * (1 - gather * 0.4 + flare * 0.65);
        m.position.set(_gale.x + Math.cos(a) * r, _gale.y + (i % 2 ? 1 : -1) * h * 0.02 + (juice.calm ? 0 : Math.sin(this.t * 2 + i) * h * 0.015), _gale.z + Math.sin(a) * r);
        m.scale.set(size * (0.6 + flare * 0.3), size * (1 + gather * 0.35 + flare * 0.55), size * (0.6 + flare * 0.3));
        m.rotation.set(flare * 0.5, a + this.t * (juice.calm ? 0 : 1.5), 0);
      });
    } };
  }

  // Plunder jelly: three coins (a teal face in a gold rim) circling over the bell round a small gold compass star. They
  // flip faster as a Doubloon gathers (its timer's last fifth) and kick outward when it fires. Still in Reduce effects
  make_corsair() {
    const group = new THREE.Group(), h = this.h, L = (k, f) => LOOK.num('corsair-' + k, f);
    const face = new THREE.MeshBasicMaterial({ color: LOOK.color('corsair-face', '#4de0c8'), toneMapped: false });
    const gold = new THREE.MeshBasicMaterial({ color: LOOK.color('corsair-rim', '#ffe680'), toneMapped: false });
    const disc = new THREE.CylinderGeometry(1, 1, 0.2, 16).rotateX(Math.PI / 2), ring = new THREE.TorusGeometry(1, 0.16, 5, 16);
    const coins = Array.from({ length: 3 }, () => { const c = new THREE.Group(); c.add(new THREE.Mesh(disc, face), new THREE.Mesh(ring, gold)); group.add(c); return c; });
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), gold);
    group.add(star);
    this.batch.track(group);
    const R = h * L('radius', 0.32), up = L('height', 0.95), size = h * L('size', 0.06);
    let prevT = 0, flare = 0, spinPos = 0;
    return { group, free: true, tick: (dt, run) => {
      const rig = this.player.avatar?.tentacles, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      for (const c of group.children) c.visible = on;
      if (!on) return;
      rig.parent.localToWorld(_gale.set(0, up, 0));
      const t = run.bubbles?.elTimers?.plunder ?? 0, gather = t > 0.8 ? (t - 0.8) / 0.2 : 0;
      if (prevT > 0.7 && t < 0.3) flare = 1;   // just fired: the coins kick outward
      prevT = t;
      flare = Math.max(0, flare - dt * 3.5);
      if (!juice.calm) spinPos += dt * L('spin', 0.8) * (1 + flare * 3);
      const spin = juice.calm ? 0 : spinPos;
      coins.forEach((c, i) => {
        const a = spin + i * Math.PI * 2 / 3, r = R * (1 + flare * 0.5);
        c.position.set(_gale.x + Math.cos(a) * r, _gale.y + (juice.calm ? 0 : Math.sin(this.t * 2 + i * 2) * h * 0.02), _gale.z + Math.sin(a) * r);
        c.scale.setScalar(size);
        c.rotation.set(juice.calm ? 0.6 : this.t * (2 + gather * 10) + i, -a, 0);
      });
      star.position.copy(_gale);
      star.scale.set(size * 0.45, size * (0.8 + flare * 0.4), size * 0.45);
      star.rotation.y = juice.calm ? 0 : this.t * 1.2;
    } };
  }

  // Poison jelly: a drop swelling on each tentacle tip until it falls, and drips running off the rim (the tentacles'
  // roots). Everything moves with the jelly but the falling drops, which keep falling where they let go
  make_toxin() {
    const group = new THREE.Group(), L = (k, f) => LOOK.num('toxin-' + k, f);
    const dropMat = glowMat('toxin-drop', '#3ee68c', { emissiveIntensity: L('drop-glow', 0.9), roughness: 0.08 });   // glossy: the lights catch a highlight on it
    const ball = new THREE.SphereGeometry(1, 10, 8);
    const make = (mat, n) => Array.from({ length: n }, () => { const m = new THREE.Mesh(ball, mat); m.visible = false; m.userData.t = 0; group.add(m); return m; });
    const tips = make(dropMat, 8), drips = make(dropMat, L('drips', 6));
    this.batch.track(group);
    const dropCol = dropMat.color.clone();
    let nextDrip = 0;
    // a falling drop: down at gravity (slowed by the water), gone at the floor
    const fall = (m, dt, floor, G) => {
      m.userData.vy -= L('drop-gravity', 1.2) * dt;
      m.position.y += m.userData.vy * dt;
      if (m.position.y <= floor) { m.visible = false; return false; }
      const r = m.userData.r ??= m.scale.x;
      m.scale.set(r * 0.85, r * (1.2 + Math.min(1, -m.userData.vy * 6)), r * 0.85);   // stretched long as it speeds up
      G?.hold(m.position, dropCol, r * 4, 0.5);
      if (G && Math.random() < 0.25) G.emit(m.position, dropCol, r * 0.9, 0, 0.3, 0.35);   // a thin trail behind it
      return true;
    };
    return { group, free: true, tick: (dt, run) => {
      const G = run.fx?.glow;
      const rig = this.player.avatar?.tentacles, unit = rig?.unit || 1, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      const floor = this.player.position.y;
      // a drop on every tip: it swells for a while, then lets go and falls
      tips.forEach((m, i) => {
        const T = on && rig.list[i], U = m.userData;
        if (U.falling) { if (!fall(m, dt, floor, G)) U.falling = false; return; }
        m.visible = !!T;
        if (!T) return;
        U.hang ??= L('drop-hang', 0.9) * (0.6 + Math.random() * 0.8);
        const u = Math.min(1, (U.t += dt) / U.hang), r = rig.thick * unit * L('drop-size', 1.3) * (0.3 + 0.7 * u);
        T.tip.getWorldPosition(m.position); m.position.y -= r * 0.8;
        m.scale.set(r, r * (1 + 0.4 * u), r);
        if (u >= 1) { U.falling = true; U.vy = 0; U.t = 0; U.hang = null; U.r = r; }
      });
      // now and then a drip runs off the rim and falls
      if (on && (nextDrip -= dt) <= 0) {
        nextDrip = L('drip-every', 0.35);
        const m = drips.find((x) => !x.visible), T = rig.list[Math.floor(Math.random() * rig.list.length)];
        if (m && T?.pts?.length) { rig.parent.localToWorld(m.position.copy(T.pts[0])); m.scale.setScalar(m.userData.r = rig.thick * unit * L('drop-size', 1.3) * 0.7); m.userData.vy = 0; m.visible = true; }
      }
      for (const m of drips) if (m.visible) fall(m, dt, floor, G);
    } };
  }

  // Glitter jelly: a bead on every tentacle tip in its own colour of the glitter, glinting, and star twinkles that
  // wink on and off over the bell. Colours from --glitter-flakes, the bomb's own
  make_sparkle() {
    const group = new THREE.Group(), h = this.h, L = (k, f) => LOOK.num('sparkle-' + k, f);
    const cols = LOOK.list('glitter-flakes', ['#ff2ab0', '#ffc81a', '#2ae0ff', '#b04aff', '#6aff6a', '#ffffff']).slice(0, 5).map((c) => new THREE.Color(c));
    const beadMats = cols.map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const star = new THREE.OctahedronGeometry(1, 0);
    const beads = Array.from({ length: 8 }, (_, i) => { const m = new THREE.Mesh(star, beadMats[i % beadMats.length]); group.add(m); return m; });
    const stars = Array.from({ length: L('twinkles', 7) }, () => { const m = new THREE.Mesh(star, starMat); m.visible = false; m.userData.t = 1; group.add(m); return m; });
    this.batch.track(group);
    let next = 0;
    return { group, free: true, tick: (dt, run) => {
      const G = run.fx?.glow;
      const rig = this.player.avatar?.tentacles, unit = rig?.unit || 1, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      // a bead on every tip, turning, glinting now and then
      beads.forEach((m, i) => {
        m.visible = on && !!rig.list[i];
        if (!m.visible) return;
        rig.list[i].tip.getWorldPosition(m.position);
        const glint = Math.max(0, Math.sin(this.t * 5 + i * 1.7)) ** 8;
        m.scale.setScalar(rig.thick * unit * L('bead-size', 1.5) * (1 + glint * 0.6));
        m.rotation.set(this.t * 3 + i, this.t * 2, 0);
        G?.hold(m.position, beadMats[i % beadMats.length].color, m.scale.x * (4 + glint * 6), 0.5 + glint * 0.5);
      });
      // a star twinkle winks on somewhere over the bell, swells and is gone
      if (on && (next -= dt) <= 0) {
        next = L('twinkle-every', 0.16);
        const m = stars.find((x) => !x.visible);
        if (m) {
          const a = Math.random() * Math.PI * 2, up = 0.6 + Math.random() * 0.4;   // over the dome, from the rim (0.56) to the crown
          Object.assign(m.userData, { t: 0, x: Math.cos(a) * 0.5 * Math.sqrt(1 - (up - 0.6) / 0.45), y: up, z: Math.sin(a) * 0.5 * Math.sqrt(1 - (up - 0.6) / 0.45) });
          m.visible = true;
        }
      }
      const life = L('twinkle-life', 0.45);
      for (const m of stars) {
        if (!m.visible) continue;
        const u = (m.userData.t += dt) / life;
        if (u >= 1 || !on) { m.visible = false; continue; }
        rig.parent.localToWorld(m.position.set(m.userData.x, m.userData.y, m.userData.z));
        const k = Math.sin(u * Math.PI);
        m.scale.set(h * L('twinkle-size', 0.03) * k * 0.35, h * L('twinkle-size', 0.03) * k, h * L('twinkle-size', 0.03) * k * 0.35);
        m.rotation.y = u * 3;
        G?.hold(m.position, starMat.color, h * L('twinkle-size', 0.03) * k * 2.5, 0.8 * k);
      }
    } };
  }

  // Lightning jelly: a faint glow on every tentacle tip, now and then a small arc jumping between two tips, and static flecks
  // blinking about the bell
  make_storm() {
    const group = new THREE.Group(), h = this.h;
    const tipMat = glowMat('storm-tip', '#7fd0ff', { emissiveIntensity: 1.8 });
    const arcMat = new THREE.MeshBasicMaterial({ color: LOOK.color('storm-arc', '#f4fbff'), toneMapped: false });
    const fleckMat = new THREE.MeshBasicMaterial({ color: LOOK.color('storm-fleck', '#cfeaff'), toneMapped: false });
    const ball = new THREE.SphereGeometry(1, 10, 8), bar = new THREE.CylinderGeometry(0.5, 0.5, 1, 4);
    const tips = Array.from({ length: 8 }, () => { const m = new THREE.Mesh(ball, tipMat); group.add(m); return m; });
    const SEG = 6, FORK = 2, segs = Array.from({ length: SEG + FORK }, () => { const m = new THREE.Mesh(bar, arcMat); m.visible = false; group.add(m); return m; });
    const flecks = Array.from({ length: LOOK.num('storm-flecks', 8) }, () => { const m = new THREE.Mesh(ball, fleckMat); m.visible = false; m.userData.t = 0; group.add(m); return m; });
    this.batch.track(group);
    const tipCol = tipMat.color.clone();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), fork = new THREE.Vector3(), prev = new THREE.Vector3(), next = new THREE.Vector3(), d = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    let arcIn = LOOK.num('storm-arc-every', 2.5), arcT = 0, arcA = 0, arcB = 1;
    return { group, free: true, tick: (dt, run) => {
      const G = run.fx?.glow;
      const rig = this.player.avatar?.tentacles, unit = rig?.unit || 1, on = !!rig && !['dead', 'won'].includes(run.phase) && !(run.polypT > 0);
      tips.forEach((m, i) => {
        m.visible = on && !!rig.list[i];
        if (!m.visible) return;
        rig.list[i].tip.getWorldPosition(m.position);
        m.scale.setScalar(rig.thick * unit * LOOK.num('storm-tip-size', 0.8));
        G?.hold(m.position, tipCol, m.scale.x * 4, 0.35);
      });
      // an arc between two tips: a jagged bar of segments, re-shaped every frame for its short life
      if (on && arcT <= 0 && (arcIn -= dt) <= 0 && rig.list.length > 1) {
        arcIn = LOOK.num('storm-arc-every', 2.5) * (0.6 + Math.random() * 0.8);
        arcT = LOOK.num('storm-arc-life', 0.16);
        arcA = Math.floor(Math.random() * rig.list.length);
        arcB = (arcA + 1 + Math.floor(Math.random() * (rig.list.length - 1))) % rig.list.length;
      }
      const arcOn = on && arcT > 0 && rig.list[arcA] && rig.list[arcB];
      if (arcOn) {
        arcT -= dt;
        rig.list[arcA].tip.getWorldPosition(a); rig.list[arcB].tip.getWorldPosition(b);
        const w = rig.thick * unit * LOOK.num('storm-arc-width', 0.35), kink = a.distanceTo(b) * 0.18;
        // a bar from prev to next, `k` wide
        const lay = (m, k) => {
          m.visible = true;
          m.position.copy(prev).add(next).multiplyScalar(0.5);
          d.copy(next).sub(prev);
          m.scale.set(w * k, d.length(), w * k);
          m.quaternion.setFromUnitVectors(Y, d.normalize());
          prev.copy(next);
        };
        // the arc, thickest in the middle and thin where it leaves and reaches each tip
        prev.copy(a);
        for (let k = 0; k < SEG; k++) {
          if (k < SEG - 1) next.copy(a).lerp(b, (k + 1) / SEG).add(d.randomDirection().multiplyScalar(kink)); else next.copy(b);
          if (k === 2) fork.copy(next);
          lay(segs[k], 0.45 + 0.75 * Math.sin(Math.PI * (k + 0.5) / SEG));
        }
        // a fork off its middle kink, thinning to nothing
        prev.copy(fork);
        next.copy(fork).add(d.randomDirection().multiplyScalar(a.distanceTo(b) * 0.22));
        lay(segs[SEG], 0.55);
        next.add(d.randomDirection().multiplyScalar(a.distanceTo(b) * 0.12));
        lay(segs[SEG + 1], 0.3);
        // the two tips it joins light up
        G?.hold(a, tipCol, w * 16, 1); G?.hold(b, tipCol, w * 16, 1);
      } else for (const m of segs) m.visible = false;
      // static flecks: tiny points blinking on and off round the bell
      const P = this.player.position, life = LOOK.num('storm-fleck-life', 0.18), size = LOOK.num('storm-fleck-size', 0.0018);
      for (const m of flecks) {
        if (!on) { m.visible = false; continue; }
        if ((m.userData.t -= dt) > 0) continue;
        if (m.visible) { m.visible = false; m.userData.t = 0.1 + Math.random() * 0.6; continue; }
        const ang = Math.random() * 6.283, r = h * (0.25 + Math.random() * 0.25);
        m.position.set(P.x + Math.cos(ang) * r, P.y + h * (0.2 + Math.random() * 0.7), P.z + Math.sin(ang) * r);
        m.scale.setScalar(size * (0.6 + Math.random() * 0.8));
        m.visible = true; m.userData.t = life * (0.5 + Math.random());
      }
    } };
  }

  make_rebound_bands() {
    const group = new THREE.Group(), h = this.h;
    const mat = glowMat('rebound', '#9bfff2');
    for (let i = 0; i < 2; i++) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(h * (0.25 + i * 0.08), h * LOOK.num('rebound-band-width', 0.013), 5, 36, Math.PI * 1.5), mat);
      band.rotation.x = Math.PI / 2; band.rotation.z = i * Math.PI;
      band.position.y = h * (0.8 - i * 0.15); group.add(band);
    }
    let reveal = null;
    return { group, reveal: u => { reveal = u; }, tick: (dt, run) => {
      const returning = reveal === null ? run.bubbles.list.some(b => b.returning) : reveal > 0.65;
      group.rotation.y += dt * (returning ? -2 : 2);
      group.scale.setScalar(1 + Math.sin(this.t * 5) * 0.04);
    } };
  }

  make_mirage_rim() {
    const group = new THREE.Group(), h = this.h;
    const mat = glowMat('mirage', '#bcecff');
    const accent = new THREE.Color(LOOK.color('mirage-accent', '#cebfff'));
    const ring = new THREE.Mesh(new THREE.TorusGeometry(h * 0.29, h * 0.012, 5, 48), mat);
    ring.rotation.x = Math.PI / 2; ring.position.y = h * 0.6; group.add(ring);
    const base = mat.color.clone();
    return { group, tick: (dt, run) => {
      mat.color.copy(base).lerp(accent, 0.5 + Math.sin(this.t * 2) * 0.5);
      mat.emissive.copy(mat.color);
      ring.scale.setScalar(1 + (run.mirage.left > 0 ? 0.08 : 0));
    } };
  }

  // Man o' War: a translucent sculpted sail-crest standing on the bell
  make_sail() {
    const group = new THREE.Group(), h = this.h;
    const mat = glowMat('sail', '#9fb6ff', { transparent: true, opacity: 0.62, emissiveIntensity: 1.6, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
    const s = new THREE.Shape();
    s.moveTo(-1, 0); s.bezierCurveTo(-0.9, 0.9, -0.2, 1.2, 0.3, 0.9); s.bezierCurveTo(0.7, 0.7, 0.9, 0.5, 1, 0); s.lineTo(-1, 0);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2, curveSegments: 12 });
    geo.translate(0, 0, -0.04);
    const sail = new THREE.Mesh(geo, mat);
    sail.scale.set(h * 0.2, h * 0.22, h * 0.12);   // across the bell, so the camera behind you sees it
    sail.position.y = h * 0.93;         // standing on top of the bell
    group.add(sail);
    return { group, tick: () => { sail.rotation.z = Math.sin(this.t * 2) * 0.08; sail.rotation.x = -0.25; } };
  }

  // the polyps word's helpers: little glowing buds circling where bubbles.js shoots from
  make_polyps() {
    const group = new THREE.Group(), mat = glowMat('sail', '#9fb6ff', { emissiveIntensity: 1.8 });
    const geo = mergeGeometries([new THREE.SphereGeometry(0.0055, 10, 8), new THREE.ConeGeometry(0.0035, 0.009, 8).translate(0, -0.0075, 0)]);
    const buds = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(geo, mat); group.add(m); return m; });
    return {
      group, free: true,
      tick: (dt, run) => {
        const Pl = run.mods.polyps, B = run.bubbles;
        buds.forEach((m, i) => {
          m.visible = i < Pl.count && !!B.origin;
          if (m.visible) B.polypPos(i, Pl.count, B.origin, m.position);
        });
      },
    };
  }

  // Bloody Fangs: two curved fangs under the front of the rim, found from the tentacles' roots so they sit on every species'
  // rim (in the room, following the bell's flex); a jelly with no tentacles wears them at its usual rim height
  make_fangs() {
    const group = new THREE.Group(), h = this.h, mat = glowMat('treasure-bloodyFangs', '#ffb8c8', { emissiveIntensity: 0.5, roughness: 0.25 });
    const geo = new THREE.ConeGeometry(1, 1, 8, 5).rotateX(Math.PI).translate(0, -0.5, 0);   // tip down, hanging from its top
    const fp = geo.attributes.position;
    for (let i = 0; i < fp.count; i++) { const t = -fp.getY(i); fp.setZ(i, fp.getZ(i) - t * t * 0.45); }   // gentle backward curve toward mouth
    geo.computeVertexNormals();
    const fangs = [-1, 1].map(() => { const m = new THREE.Mesh(geo, mat); group.add(m); return m; });
    this.batch.track(group);
    const c = this._v, f = new THREE.Vector3(), s = new THREE.Vector3(), r = new THREE.Vector3();
    return { group, free: true, tick: () => {
      const P = this.player, rig = P.avatar?.tentacles, k = LOOK.num('fangs-size', 1);
      f.set(Math.sin(P.facing), 0, Math.cos(P.facing)); s.set(f.z, 0, -f.x);
      let R = h * 0.33;
      c.set(P.position.x, P.position.y + h * 0.5, P.position.z);
      if (rig?.list?.length && rig.parent) {
        c.set(0, 0, 0); R = 0;
        for (const T of rig.list) c.add(rig.parent.localToWorld(r.copy(T.pts[0])));
        c.multiplyScalar(1 / rig.list.length);
        for (const T of rig.list) R = Math.max(R, Math.hypot(rig.parent.localToWorld(r.copy(T.pts[0])).x - c.x, r.z - c.z));
      }
      R = Math.max(R * 1.1, h * 0.3);   // (the roots sit a little inside the rim)
      const len = h * 0.18 * k, w = h * 0.04 * k;
      fangs.forEach((m, i) => {
        m.position.copy(c).addScaledVector(f, R * 0.9).addScaledVector(s, (i ? 1 : -1) * R * 0.3);
        m.rotation.y = P.facing;
        m.scale.set(w, len, w);
      });
    } };
  }

  // Immortal Jelly: a gold ring over the bell; once the rebirth is spent this act it goes dim
  make_halo() {
    const group = new THREE.Group(), h = this.h, mat = glowMat('halo', '#ffd27a', { emissiveIntensity: 2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(h * 0.2, h * 0.018, 8, 40), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = h * 1.12;
    group.add(ring);
    return { group, tick: (dt, run) => {
      ring.position.y = h * (Math.max(1.12, (this.player.avatar?.hatTop || 0) + 0.07) + Math.sin(this.t * 2) * 0.03);   // over the hat, if it's a tall one
      mat.emissiveIntensity = run.rebornThisAct ? 0.25 : 2;
      mat.opacity = run.rebornThisAct ? 0.4 : 1;
      mat.transparent = run.rebornThisAct;
    } };
  }

  // Moon Jelly: a pale ring round the bell, flaring out on each pulse (the dash)
  make_moon_ring() {
    const group = new THREE.Group(), h = this.h;
    const mat = glowMat('moon-ring', '#dff4ff', { transparent: true, opacity: 0.7, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(h * 0.34, h * 0.014, 6, 48), mat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = h * 0.45;
    group.add(ring);
    return { group, tick: (dt, run) => {
      const k = run.dashT > 0 ? 1 : 0;
      ring.scale.setScalar(1 + k * 0.35 + Math.sin(this.t * 3) * 0.03);
      mat.emissiveIntensity = 1 + k * 2.5;
    } };
  }

  // Lion's Mane: a fringe of fine glowing hair round the rim, in one mesh
  make_mane() {
    const group = new THREE.Group(), h = this.h, mat = glowMat('mane', '#ffb46a', { emissiveIntensity: 2 });
    const parts = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2, len = h * (0.32 + (i % 3) * 0.08);
      const g = new THREE.CylinderGeometry(h * 0.012, h * 0.003, len, 4).translate(0, -len / 2, 0);
      g.rotateX(0.6 + (i % 2) * 0.25);                    // splayed out from the rim
      g.rotateY(-a + Math.PI / 2);
      g.translate(Math.cos(a) * h * 0.36, h * 0.5, Math.sin(a) * h * 0.36);
      parts.push(g);
    }
    const mane = new THREE.Mesh(mergeGeometries(parts), mat);
    group.add(mane);
    return { group, tick: () => { mane.rotation.y = Math.sin(this.t * 1.5) * 0.05; mane.scale.y = 1 + Math.sin(this.t * 4) * 0.04; } };
  }

  // Upside-down Jelly: fronds on the floor round you that grow out while you're rooted
  make_fronds() {
    const group = new THREE.Group(), h = this.h, mat = glowMat('fronds', '#6affc0', { transparent: true, opacity: 0.8, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, emissiveIntensity: 1 });
    const leaf = new THREE.Shape();
    leaf.moveTo(0, 0); leaf.quadraticCurveTo(0.5, 0.4, 0, 1); leaf.quadraticCurveTo(-0.5, 0.4, 0, 0);
    const parts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const g = new THREE.ShapeGeometry(leaf, 6).scale(h * 0.12, h * 0.3, 1).rotateX(-Math.PI / 2).rotateY(-a - Math.PI / 2);
      g.translate(Math.cos(a) * h * 0.3, 0.002, Math.sin(a) * h * 0.3);
      parts.push(g);
    }
    const fronds = new THREE.Mesh(mergeGeometries(parts), mat);
    group.add(fronds);
    let grow = 0;
    return { group, tick: (dt, run) => {
      grow += ((run.stillT >= 1 ? 1 : 0) - grow) * Math.min(1, dt * 6);
      fronds.visible = grow > 0.02;
      fronds.scale.setScalar(Math.max(0.01, grow));
      fronds.rotation.y += dt * 0.3;
    } };
  }
}
