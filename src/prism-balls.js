// The butterfly's prism ball (the prism word): a Shot of hot rainbow light lobbed in a slow arc at the
// floor under the jelly; while it flies, a Warning (floor circle + dome) fills where it will land. It
// spins as it goes (a faceted shell of the hot rainbow turning round its core), and on every beat of
// the song it fires a burst of bolts out every way: rows of bolts from straight down to straight up,
// `count` round its middle and fewer toward the top and bottom, each burst turned half a gap from the
// last so the gaps spiral. Bolts fly straight and stop at the floor, walls and furniture. It lands as
// a Blast with a last burst. Bolts are one instanced draw (batch.js perInstance), lit by bloom alone (no
// lights), at most `prism-bolts-max` alive (the oldest goes). Nothing allocates per frame.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { batcher } from './batch.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, TeleMaterial, blastHits, SHOT_HEIGHT } from './vfx.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color();
const Z = new THREE.Vector3(0, 0, 1);

// the ball's shell (and the one the butterfly holds): a 20-faced ball, each face one colour of the hot
// rainbow, so it reads as spinning (drawn unlit with vertex colours; batch.js perInstance tints it)
export function prismFacets(colors) {
  const g = new THREE.IcosahedronGeometry(1, 0), n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors[((i / 3) | 0) % colors.length].toArray(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// a splinter of dune glass, flying along +z: a snapped, crooked blade, thick near its front, clear hot edges and dark faces
function splinter() {
  const rings = [[-1.5, 0.06, 0.2], [-0.5, 0.34, 0.9], [0.35, 0.5, 0], [0.95, 0.26, 0.5]], at = (j, i) => { const [z, r, t] = rings[j], a = t + i / 5 * Math.PI * 2, q = r * [1, 0.62, 0.9, 0.5, 0.78][(i + j) % 5]; return [Math.cos(a) * q, Math.sin(a) * q * 0.55, z + 0.16 * Math.sin(i * 2.3 + j)]; };
  const tris = []; for (let i = 0; i < 5; i++) { const n = (i + 1) % 5; for (let j = 0; j < 3; j++) tris.push([at(j, i), at(j, n), at(j + 1, i)], [at(j, n), at(j + 1, n), at(j + 1, i)]); tris.push([at(3, i), at(3, n), [0.05, 0.03, 1.6]], [at(0, n), at(0, i), [0, 0, -1.9]]); }
  const g = new THREE.BufferGeometry(), shade = (k, z) => [k * (1 + 0.25 * z), k * (0.8 + 0.2 * k + 0.12 * z), k * k];
  g.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(2), 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tris.flatMap((T, f) => T.flatMap((p) => shade([1, 0.3, 0.62, 0.2, 0.85, 0.42, 0.16][(f * 3) % 7], Math.max(-1, Math.min(1, p[2]))))), 3));
  g.computeVertexNormals();   // (as the ball's shell has, so they share its shader)
  return g;
}

// the directions of one burst: `rows` rows between straight down and straight up (not counting the two
// poles), `count` bolts round the middle and fewer toward the poles, the same spacing all over
const SPREADS = new Map();
function spread(count, rows) {
  const key = count * 100 + rows;
  if (SPREADS.has(key)) return SPREADS.get(key);
  const out = [{ lat: -Math.PI / 2, n: 1, row: -1 }, { lat: Math.PI / 2, n: 1, row: -1 }];
  for (let i = 0; i < rows; i++) {
    const lat = -Math.PI / 2 + Math.PI * (i + 1) / (rows + 1);
    out.push({ lat, n: Math.max(1, Math.round(count * Math.cos(lat))), row: i - (rows - 1) / 2 });
  }
  SPREADS.set(key, out);
  return out;
}

export class PrismBalls {
  constructor(scene, fx, world) {
    this.scene = scene;
    this.fx = fx;
    this.world = world;
    this.lobs = [];     // in flight: { m (fx.orb), from, to, b0 (the beat it left on), beats, peak, r, ring, mark, … }
    this.bolts = [];    // flying out: { m, v, y (the height it settles to), t, dmg, id, source }
    this.spare = [];    // bolts not in use (kept whole: a ring allocates nothing once the pool has grown)
    this.marks = [];    // pooled Warnings: { floor, vol, busy }
    this.geo = new THREE.SphereGeometry(1, 6, 4);   // millimetre-scale bolts, same radius and trajectories
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    this.mat.userData.perInstance = true;
    this.circle = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    this.colors = LOOK.list('prism-colors', ['#ff2a2a', '#ff7a1a', '#ffcc1a', '#ff4fa0', '#ff2ad4']).map((c) => new THREE.Color(c));
    this.facets = prismFacets(this.colors);
    this.shellMat = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false });
    this.shellMat.userData.perInstance = true;
    // a sand devil's grit (sand-devils.js): chips of glass, each side of one catching the light its own way
    this.chip = splinter();
    this.chips = LOOK.list('grit-colors', ['#ffb300', '#ff8a1a', '#ff6a10']).map((c) => new THREE.Color(c));
    this.spareChips = [];
    this.shells = [];   // pooled shells, one per ball in flight
  }

  // the hot rainbow at `k` (any number: it wraps round the colours)
  rainbow(k, out) {
    const n = this.colors.length, q = ((k % n) + n) % n, i = q | 0;
    return out.copy(this.colors[i]).lerp(this.colors[(i + 1) % n], q - i);
  }
  flying() { return this.lobs.length; }

  mark() {
    let M = this.marks.find((x) => !x.busy);
    if (!M) {
      const floor = new THREE.Mesh(this.circle, new TeleMaterial(hostile('butterfly'), 'circle'));
      floor.renderOrder = 3;
      M = { floor, vol: this.fx.volume(hostile('butterfly'), 'dome', _v.set(0, 0, 0), 1) };
      // All domes here use the same colour. Progress and fade travel per instance.
      M.vol.batchMaterial = this.domeMaterial ||= M.vol.material;
      Object.assign(this.domeMaterial.userData, { perInstance: true, extra: true, renderOrder: 4 });
      this.marks.push(M);
    }
    M.busy = true;
    this.scene.add(M.floor, M.vol);
    batcher.track(M.vol);
    return M;
  }
  unmark(M) { M.busy = false; this.scene.remove(M.floor, M.vol); }

  // the ball leaves the butterfly at `from` on beat `beat`, for the floor at `to` (p: the prism word's props)
  throw(from, to, p, id, source, beat) {
    const mark = this.mark();
    mark.floor.position.copy(to).setY(to.y + 0.003); mark.floor.scale.setScalar(p.radius);
    mark.vol.position.copy(to); mark.vol.scale.setScalar(p.radius);
    mark.floor.material.progress = mark.vol.material.progress = 0;
    const m = this.fx.orb(hostile(source), LOOK.num('prism-ball-size', 0.015));
    m.position.copy(from);
    const shell = this.shells.pop() || new THREE.Mesh(this.facets, this.shellMat);
    shell.userData.color ||= new THREE.Color();
    shell.userData.color.setScalar(LOOK.num('prism-glow', 1));
    shell.userData.opacity = 1;
    shell.scale.setScalar(LOOK.num('prism-ball-size', 0.015) * 1.35);
    shell.position.copy(from);
    this.scene.add(shell); batcher.track(shell);
    this.lobs.push({ m, shell, from: from.clone(), to: to.clone(), b0: beat, last: Math.floor(beat), beats: p.beats, peak: p.peak, r: p.radius, p, ring: 0, mark, id, source });
    this.fx.impact(from, this.rainbow(Math.random() * 5, _c), 0.014, 8);    // the release: a flash between its forelegs
    sfx.prismThrow();
  }

  // a burst of bolts out every way from `at`, turned `turn` radians; returns how many it fired
  ring(L, at, turn) {
    const { count, rows = 5, speed, life, dmg } = L.p, max = LOOK.num('prism-bolts-max', 240), size = LOOK.num('prism-bolt-size', 0.007);
    const floor = L.to.y, glow = LOOK.num('prism-glow', 1);
    let fired = 0;
    for (const R of spread(count, rows)) {
      const cl = Math.cos(R.lat), sl = Math.sin(R.lat);
      for (let i = 0; i < R.n; i++) {
        if (this.bolts.length >= max) this.retire(this.bolts.shift());           // the oldest goes
        const a = turn + (i + (R.row % 2 ? 0.5 : 0)) / R.n * Math.PI * 2;       // neighbouring rows staggered
        const B = this.spare.pop() || { m: new THREE.Mesh(this.geo, this.mat), v: new THREE.Vector3() }, m = B.m;
        m.userData.color ||= new THREE.Color();
        this.rainbow(L.ring + (i / R.n + R.lat) * 5, m.userData.color).multiplyScalar(glow);   // each row runs round the rainbow
        m.userData.opacity = 1;
        m.position.copy(at);
        m.scale.set(size, size, size * 2.6);                                   // stretched along its flight: it reads as moving
        B.v.set(Math.sin(a) * cl, sl, Math.cos(a) * cl).multiplyScalar(speed);
        m.quaternion.setFromUnitVectors(Z, _d.copy(B.v).normalize());
        this.scene.add(m);
        batcher.track(m);
        Object.assign(B, { floor, row: R.row, t: life, dmg, id: L.id, source: L.source, done: false });
        this.bolts.push(B);
        fired++;
      }
    }
    L.ring++;
    sfx.prismRing();
    return fired;
  }
  // a turn of grit off a sand devil standing at `at`: `rows` rows of `count` chips up its height, nearly level, each row turned on from the one below
  grit(L, at, turn) {
    const { count, rows, speed, life, dmg } = L.p, max = LOOK.num('prism-bolts-max', 240), size = LOOK.num('grit-size', 0.0075);
    for (let r = 0; r < rows; r++) for (let i = 0; i < count; i++) {
      if (this.bolts.length >= max) this.retire(this.bolts.shift());
      const a = turn + (i + r * 0.38) / count * Math.PI * 2, up = 0.03 + r * 0.055, B = this.spareChips.pop() || { m: new THREE.Mesh(this.chip, this.shellMat), v: new THREE.Vector3(), chip: true }, m = B.m;
      (m.userData.color ||= new THREE.Color()).copy(this.chips[(i + r) % this.chips.length]).multiplyScalar(LOOK.num('grit-glow', 1.5)); m.userData.opacity = 1;
      B.v.set(Math.sin(a), 0.16 * r, Math.cos(a)).multiplyScalar(speed);
      m.position.set(at.x + Math.sin(a) * 0.04, at.y + up, at.z + Math.cos(a) * 0.04); m.scale.setScalar(size * (0.75 + 0.5 * ((i * 0.618 + r * 0.37 + L.ring * 0.29) % 1)) * 1.5);
      m.quaternion.setFromUnitVectors(Z, _d.copy(B.v).normalize());
      this.scene.add(m); batcher.track(m);
      Object.assign(B, { floor: at.y - 0.3, row: r, t: life, dmg, id: L.id, source: L.source, done: false });   // (on a slope it can go on down: the ground itself stops it)
      this.bolts.push(B);
    }
    L.ring++;
    return rows * count;
  }
  retire(B) { this.scene.remove(B.m); (B.chip ? this.spareChips : this.spare).push(B); }

  update(dt, player, beat) {
    if (!this.lobs.length && !this.bolts.length) return;
    // in flight: across steadily, up and down in an arc `peak` over the line, on the song's beats; a ring on each new beat
    for (const L of this.lobs) {
      const f = Math.min(1, Math.max(0, (beat - L.b0) / L.beats));
      L.m.position.lerpVectors(L.from, L.to, f);
      L.m.position.y += 4 * L.peak * f * (1 - f);
      const O = L.m.userData.orb;
      this.rainbow(beat * 2.5, O.c); L.m.userData.color.copy(O.c).lerp(_c.setRGB(1, 1, 1), 0.35);   // its glow's colour turns as it spins
      this.fx.orbTick(L.m, dt, 1.2);
      L.shell.position.copy(L.m.position);
      L.shell.rotation.set(beat * 1.3, beat * LOOK.num('prism-spin', 4.7), 0);   // spins (turns a beat) and tumbles a little
      L.mark.floor.material.progress = L.mark.vol.material.progress = f;
      const k = 0.85 + 0.15 * Math.abs(Math.sin(beat * Math.PI * (f > 0.7 ? 4 : 2)));
      L.mark.floor.material.opacity = k * LOOK.num('prism-warning-opacity', 0.32);
      L.mark.vol.material.opacity = k * LOOK.num('prism-dome-opacity', 0.26);
      const n = Math.floor(beat);
      if (n > L.last && f < 1) { L.last = n; this.ring(L, L.m.position, L.ring * Math.PI / L.p.count); }
      if (f >= 1) this.land(L, player);
    }
    if (this.lobs.some((L) => L.done)) this.lobs = this.lobs.filter((L) => !L.done);

    // the bolts: straight out; stopped by the floor, a wall or furniture; a hit on the jelly's body
    for (const B of this.bolts) {
      const P = B.m.position, step = B.v.length() * dt;
      B.t -= dt;
      const wall = this.world.cast(P, _d.copy(B.v).normalize(), step + 0.003);
      P.addScaledVector(B.v, dt); if (B.chip) B.m.rotateZ(dt * 14);
      if (blastHits(P, B.m.scale.x, player.position, player)) {
        B.done = true;
        this.fx.impact(P, B.m.userData.color, 0.016, 6);
        bus.emit('damage_taken', { targetId: PLAYER, amount: B.dmg, source: B.source, from: B.id, at: P.clone() });
      } else if (wall || P.y < B.floor) {
        if (P.y < B.floor) P.y = B.floor + 0.002; B.done = true; this.fx.impact(P, B.m.userData.color, 0.008, 3); }
      else if (B.t <= 0) B.done = true;
      else B.m.userData.opacity = Math.min(1, B.t / 0.15);                      // fades in its last moment
      if (B.done) this.retire(B);
    }
    if (this.bolts.some((B) => B.done)) this.bolts = this.bolts.filter((B) => !B.done);
  }

  // it lands: a Blast where it comes down, and a last ring
  land(L, player) {
    L.done = true;
    this.fx.free(L.m);
    this.unshell(L);
    this.unmark(L.mark);
    const at = L.to, R = L.r, col = hostile(L.source), hurt = blastHits(at, R, player.position, player);
    this.ring(L, _p.copy(at).setY(at.y + SHOT_HEIGHT.floor), L.ring * Math.PI / L.p.count);
    this.fx.impact(_p.copy(at).setY(at.y + 0.012), col, R * 0.3, 14);
    this.fx.ring(_p.copy(at).setY(at.y + 0.003), col, R, 0.35);              // the Blast's real reach
    this.fx.splat(_p.copy(at), this.rainbow(Math.random() * 5, _c), R * 0.45, 'scorch');   // a scorch where it burst (fades)
    for (let k = 0; k < 10; k++) {                                           // sparks of every colour thrown up
      const a = k * 0.63 + Math.random() * 0.4;
      this.fx.glow.emit(_p.copy(at).setY(at.y + 0.006), this.rainbow(k / 2, _c), 0.012, 0.003, 0.5 + Math.random() * 0.3, 1, _v.set(Math.cos(a) * 0.25, 0.3 + Math.random() * 0.2, Math.sin(a) * 0.25), 1.6);
    }
    sfx.prismBurst(hurt);
    juice.feel(hurt ? 'impact' : 'hit');
    if (hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: L.p.burst, source: L.source, from: L.id, at: at.clone() });
  }

  unshell(L) { this.scene.remove(L.shell); this.shells.push(L.shell); }

  // shown once while the game builds its shaders (main.js warmUp), so the first throw doesn't stall a phone
  warm(on, at) {
    if (!on) { this.clear(); return; }
    const M = this.mark();
    M.floor.position.copy(at); M.vol.position.copy(at); M.vol.scale.setScalar(0.05);
    const m = new THREE.Mesh(this.geo, this.mat);
    m.userData.color = new THREE.Color(1, 1, 1); m.userData.opacity = 1;
    m.position.copy(at); m.scale.setScalar(0.005);
    this.scene.add(m); batcher.track(m);
    const shell = new THREE.Mesh(this.facets, this.shellMat);
    shell.userData.color = new THREE.Color(1, 1, 1); shell.userData.opacity = 1;
    shell.position.copy(at); shell.scale.setScalar(0.005);
    this.scene.add(shell); batcher.track(shell); this.shells.push(shell);   // (left in the scene until clear)
    this.bolts.push({ m, v: new THREE.Vector3(), floor: -1e9, t: 0, dmg: 0, id: -1, source: 'butterfly' });
  }

  clear() {
    for (const L of this.lobs) { this.fx.free(L.m); this.unshell(L); this.unmark(L.mark); }
    for (const S of this.shells) this.scene.remove(S);
    for (const M of this.marks) if (M.busy) this.unmark(M);
    for (const B of this.bolts) this.retire(B);
    this.lobs = []; this.bolts = [];
  }
}
