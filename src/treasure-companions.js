// Treasure juice J3: the three Treasures that stay with you, drawn: Fairy Lights (a sagging wire through
// the bulbs, a short trail each, twinkling, a pop when one stings), the Magnifying Glass (a lens that
// tilts at its target while the beam narrows to a point and leaves scorches) and the Disco Ball (light
// dots sweeping the floor, the light stepping through four pastels on the song's beat, the ball dipping
// as it picks). Looks only: bulb places, the beam's range and tick and the spotlight's pick are
// untouched (gadgets.js, house-gadgets.js call in). Reduce effects keeps where and how far and drops the
// motion; Low graphics drops the wire, trails, dots and wisps.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { paint } from './gadget-looks.js';
import { bodyMesh, moonPearl } from './wild-bodies.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _c = new THREE.Color();
const Z = new THREE.Vector3(0, 0, 1), UP = new THREE.Vector3(0, 1, 0);
const WIRE_MAX = 12, NARROW = 0.4, TAU = Math.PI * 2;

export class TreasureCompanions {
  constructor(g) {
    this.g = g; this.fx = g.fx; this.looks = g.looks; this.t = 0;
    // Fairy Lights: one line loop through the bulbs and a sagging point between each pair (+1 draw)
    this.fairyColor = new THREE.Color(LOOK.color('treasure-fairyLights', '#ffe7a8'));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(WIRE_MAX * 3), 3));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.wire = new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: this.fairyColor, transparent: true, opacity: LOOK.num('treasure-wire-opacity', 0.5), depthWrite: false, toneMapped: false }));
    this.wire.frustumCulled = false; this.wire.visible = false; g.group.add(this.wire);
    this.lag = new THREE.Vector3();   // where the wire's sag trails to as you swim
    // Magnifying Glass: a chrome rim and ferrule (lit metal), a turned dark-wood handle under it (lit, painted),
    // and the thin see-through glass pane (the kit's glass)
    const size = LOOK.num('treasure-lens-size', 0.011), mk = (name, geo2, mat, color, opacity) => g.props.prop(name, () => {
      const m = g.fx.piece(geo2, mat); m.userData.size = size; m.userData.color.copy(color); m.userData.opacity = opacity; return m;
    });
    const glass = new THREE.Color(LOOK.color('treasure-magnifier', '#c6f6ff')), chrome = LOOK.color('treasure-magnifier-rim', '#dbe9f0'), wood = LOOK.color('treasure-magnifier-handle', '#3a2418');
    const rimGeo = mergeGeometries([
      paint(new THREE.TorusGeometry(1, 0.1, 8, 32), chrome),
      paint(new THREE.TorusGeometry(0.93, 0.035, 5, 32).translate(0, 0, 0.06), chrome),   // the bezel lip that holds the glass
      paint(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 10).translate(0, -1.07, 0), chrome),   // the neck
      paint(new THREE.CylinderGeometry(0.15, 0.17, 0.26, 12).translate(0, -1.24, 0), chrome),   // the ferrule
      paint(new THREE.TorusGeometry(0.165, 0.03, 5, 12).rotateX(Math.PI / 2).translate(0, -1.37, 0), chrome),
    ]);
    const handle = new THREE.LatheGeometry([[0, 0], [0.16, 0], [0.18, -0.2], [0.17, -0.7], [0.19, -1.05], [0.21, -1.2], [0.15, -1.3], [0, -1.32]].map(([x, y]) => new THREE.Vector2(x, y)), 12).translate(0, -1.38, 0);
    const H = paint(handle, wood), hp = H.attributes.position, hc = H.attributes.color;
    for (let i = 0; i < hc.count; i += 3) {   // wood grain: lighter and darker bands along it
      const k = 0.8 + 0.35 * (0.5 + 0.5 * Math.sin((hp.getY(i) * 23 + Math.atan2(hp.getZ(i), hp.getX(i)) * 2)));
      for (let j = 0; j < 3; j++) hc.setXYZ(i + j, hc.getX(i + j) * k, hc.getY(i + j) * k, hc.getZ(i + j) * k);
    }
    H.computeVertexNormals();
    const pearl = g.wild && moonPearl();   // Moonbeam Pearl: an open clam, the glass a soft light round its pearl
    if (pearl) this.rim = g.props.prop('lens-rim', () => { const m = bodyMesh(pearl.shell, g.looks, size); g.group.add(m); return m; });
    else {
    this.rim = mk('lens-rim', rimGeo, g.looks.metal, new THREE.Color(1, 1, 1), 1);
    this.handle = new THREE.Mesh(H, g.looks.solid); this.handle.userData.color = new THREE.Color(1, 1, 1); this.handle.userData.opacity = 1;
    this.rim.add(this.handle);   // rides the rim (one transform), drawn with the other lit bodies
    }
    this.pane = pearl ? mk('lens-pane', new THREE.SphereGeometry(0.72, 18, 12).translate(0, -0.15, 0.05), g.looks.mat, pearl.pearl, 0.12) : mk('lens-pane', new THREE.CircleGeometry(0.92, 24), g.looks.mat, glass, 0.16);
    this.tilt = new THREE.Quaternion(); this.aimed = false; this.scorchT = 0;
    this.scorch = LOOK.color('beetle-scorch', '#2a1a12');
    this.wisp = new THREE.Color(0xe8e0d8);
    // Disco Ball: four pastels stepped on the beat
    this.palette = [0, 1, 2, 3].map((i) => new THREE.Color(g.wild ? LOOK.list('wild-gaze-light', ['#c9a8ff', '#d8beff', '#b89aff', '#dcc8ff'])[i] : LOOK.color('treasure-disco-' + i, ['#d8beff', '#ffc2e8', '#b8f0ff', '#c8ffd2'][i])));   // (Elder's Gaze: violets)
    this.tint = new THREE.Color(this.palette[0]); this.kick = 0;
  }

  reset() { this.hide(); this.t = 0; this.kick = 0; this.tint.copy(this.palette[0]); }
  hide() {
    this.wire.visible = this.rim.visible = this.pane.visible = false; this.aimed = false;
    this.g.bulbs.forEach((b) => { b.scale.setScalar(1); b.userData.pop = 0; });
    this.g.beam.scale.x = this.g.beam.scale.z = 1;
  }
  // shown for a frame at load so the wire's program is built up front (Gadgets.warm; the lens is a prop)
  warm(on) {
    this.wire.visible = on && !this.g.wild;
    if (on) this.wire.geometry.setDrawRange(0, 3);
  }

  // ---- Fairy Lights: after the bulbs are placed this frame (n of them, circling `center`)
  pop(bulb) { bulb.userData.pop = 1; }
  fairy(n, center, dt) {
    const g = this.g, q = this.looks.quiet, low = g.fx.low(), t = (this.t += dt);
    this.lag.lerp(center, q || !this.wire.visible ? 1 : 1 - Math.exp(-dt * 6));
    const P = this.wire.geometry.attributes.position.array;
    this.wire.visible = !low && n >= 2 && !g.wild;   // (fireflies need no wire)
    if (this.wire.visible) {
      for (let i = 0; i < n; i++) {
        const b = g.bulbs[i].position, c = g.bulbs[(i + 1) % n].position;
        _a.copy(b).add(c).multiplyScalar(0.5).addScaledVector(_b.copy(this.lag).sub(center), 0.7);   // the sag trails behind a swim
        const k = i * 6;   // written in place: nothing allocated a frame
        P[k] = b.x; P[k + 1] = b.y; P[k + 2] = b.z; P[k + 3] = _a.x; P[k + 4] = _a.y - 0.004; P[k + 5] = _a.z;
      }
      this.wire.geometry.setDrawRange(0, n * 2); this.wire.geometry.attributes.position.needsUpdate = true;
    }
    for (let i = 0; i < n; i++) {
      const b = g.bulbs[i], u = b.userData, core = b.children[0];
      u.pop = Math.max(0, (u.pop || 0) - dt / 0.15);
      b.scale.setScalar(q ? 1 : 1 + 0.6 * u.pop);   // a stinging bulb pops to 1.6x for 0.15 s
      core.scale.setScalar(q ? 1 : 1 + 0.3 * Math.sin(t * 7 + i * 2.1));   // each twinkles in turn
      if (q || low) continue;
      for (let j = 1; j <= 2; j++) {   // a short trail: the bulb a moment ago, a glow held where it was
        const a = -0.2 * j, cs = Math.cos(a), sn = Math.sin(a), dx = b.position.x - center.x, dz = b.position.z - center.z;
        g.fx.glow.hold(_a.set(center.x + dx * cs - dz * sn, b.position.y, center.z + dx * sn + dz * cs), u.light || b.material.color, 0.011 / j, 0.4 / j);
      }
    }
  }

  // ---- Magnifying Glass: c is its target's centre (null: none), age how long it has held it
  magnify(center, c, e, age, dt, ticked) {
    const g = this.g, q = this.looks.quiet, beam = g.beam;
    if (!c) { this.rim.visible = this.pane.visible = false; this.aimed = false; beam.scale.x = beam.scale.z = 1; this.scorchT = 0; return; }
    const dir = _a.copy(c).sub(center); if (dir.lengthSq() < 1e-10) dir.copy(UP); dir.normalize();
    _q.setFromUnitVectors(Z, _b.copy(dir).addScaledVector(UP, 0.9).normalize());   // tipped up a little so the camera sees its face
    if (!this.aimed || q) this.tilt.copy(_q); else this.tilt.slerp(_q, 1 - Math.exp(-dt * 10));   // it swivels when the target changes
    this.aimed = true;
    for (const o of [this.rim, this.pane]) {
      o.visible = true; o.quaternion.copy(this.tilt); o.scale.setScalar(o.userData.size);
      o.position.set(center.x + dir.x * 0.016, center.y + 0.04 + (q ? 0 : Math.sin(this.t * 2.4) * 0.002) + dir.y * 0.016, center.z + dir.z * 0.016);
    }
    this.t += dt;
    const k = Math.min(1, age / NARROW);
    beam.scale.x = beam.scale.z = 1.5 - 1.15 * (1 - (1 - k) * (1 - k));   // wide at lock, a point by 0.4 s: a look, the damage stays flat
    if (age <= dt || (this.scorchT -= dt) <= 0) {   // a scorch under it on lock and each second
      this.scorchT = 1;
      g.fx.splat(_b.set(c.x, e.proxy ? c.y - (e.r || 0.05) : e.pos.y, c.z), this.scorch, Math.max(0.01, e.r * 0.9), 'scorch');
    }
    if (ticked && !q && !g.fx.low()) for (const s of [-1, 1])   // a curl of smoke off each burn
      g.fx.glow.emit(_b.copy(c).setY(c.y + e.r * 0.4), this.wisp, e.r * 0.4, e.r * 1.1, 0.7, 0.3, _a.set(s * 0.01, 0.03, -s * 0.006));
  }

  // ---- Disco Ball: tints the cone, pool and ball, sweeps the dots, dips the ball
  picked() { if (!this.looks.quiet) this.kick = 1; }
  disco(feet, spotted, dt, beat) {
    const g = this.g.house, q = this.looks.quiet, low = this.fx.low();
    this.t += dt; this.kick = Math.max(0, this.kick - dt * 2.5);
    const i = q ? 0 : Math.floor(beat || 0) & 3;
    this.tint.lerp(_c.copy(this.palette[i]), q ? 1 : 1 - Math.exp(-dt * 14));
    g.cone.material.color.copy(this.tint); g.spotPool.material.uniforms.uColor.value.copy(this.tint); g.ball.material.emissive.copy(this.tint);
    g.ball.position.y -= 0.012 * this.kick;   // it dips as it picks and spins up (house-gadgets.js reads `kick`)
    if (!q && !low && !this.g.wild) for (let d = 0; d < 8; d++) {   // eight dots of light swing round the floor
      const a = this.t * 0.9 + (d / 8) * TAU, r = 0.055 + 0.025 * Math.sin(this.t * 0.7 + d * 1.3);
      this.fx.glow.hold(_a.set(feet.x + Math.cos(a) * r, feet.y + 0.004, feet.z + Math.sin(a) * r), this.palette[(i + d) & 3], 0.012, 0.8);
    }
    if (spotted) this.fx.glow.hold(this.g.enemies.center(spotted, _a), this.tint, (spotted.r || 0.03) * 2.6, 0.35);   // the picked bug wears the light's colour
  }
}
