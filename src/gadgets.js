// The treasure effects that act on their own: timed effects (an `every N { … }` block of ring,
// zap, brick, marble, xp) and always-on ones (orbit-lights, beam, aura). Which ones run,
// and their numbers, come from the run's combined treasure effects (mods; see words.js and
// content/treasures.kdl): nothing here knows a treasure by name.
import * as THREE from 'three';
import { bus } from './events.js';
import { LOOK } from './look.js';
import { GadgetLooks, paint } from './gadget-looks.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { batcher } from './batch.js';
import { knockFor } from './stats.js';
import { HouseGadgets } from './house-gadgets.js';
import { glowPool } from './treasure-glow.js';
import { drape, follow, onPool } from './ground-look.js';
import { TreasureProps } from './treasure-props.js';
import { TreasureBursts } from './treasure-bursts.js';
import { TreasureCompanions } from './treasure-companions.js';
import { LuckLooks } from './luck-looks.js';
import { TreasureLegends } from './treasure-legends.js';
import { beetle, bodyMesh, burstPod, firefly, fuseBurr, geode, nettleHalo, seaSponge, seekerPod, wardGlow, wildBody } from './wild-bodies.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _white = new THREE.Color(1, 1, 1), _to = new THREE.Vector3(), _up = new THREE.Vector3(), _cone = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0), _o = new THREE.Vector3();
const _rbDir = new THREE.Vector3(), _rbTarget = new THREE.Vector3(), _rbPos = new THREE.Vector3(), _rbAxis = new THREE.Vector3(), _rbPrev = new THREE.Vector3();

// one colour painted on every vertex of a part, so a merged body can be two-tone on one material
function tint(g, c) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
// fixed pseudo-random 0..1 for a spot, and smooth -1..1 lumps (the same at the same spot, so a body is one fixed shape)
const hash = (x, y, z) => { const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453; return h - Math.floor(h); };
const wave = (x, y, z, f, o) => Math.sin(x * f + o) * Math.sin(y * f * 1.3 + o * 2) * Math.sin(z * f * 0.8 - o);
// colour each triangle by its centre: fn(x, y, z, out colour) (flat-shaded detail on one draw)
function paintTris(g, fn) {
  const p = g.attributes.position, a = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let t = 0; t < p.count; t += 3) {
    let x = 0, y = 0, z = 0;
    for (let j = 0; j < 3; j++) { x += p.getX(t + j) / 3; y += p.getY(t + j) / 3; z += p.getZ(t + j) / 3; }
    fn(x, y, z, c);
    for (let j = 0; j < 3; j++) c.toArray(a, (t + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// Damp Sponge: a yellow kitchen sponge with a green scrubber layer on top, its sides and top pitted with pores
function spongeGeo(body, scrub) {
  const W = 0.65, H = 0.275, D = 0.45, R = 0.1, g = new THREE.BoxGeometry(W * 2, H * 2, D * 2, 26, 11, 18).toNonIndexed(), p = g.attributes.position, dent = new Float32Array(p.count);
  g.deleteAttribute('uv');
  const top = 0.09, q = new THREE.Vector3(), o = new THREE.Vector3();   // the scrubber starts here (the top third)
  for (let i = 0; i < p.count; i++) {   // round the corners, then dent the pores in (the scrubber is rougher all over)
    q.set(p.getX(i), p.getY(i), p.getZ(i));
    o.set(Math.max(-W + R, Math.min(W - R, q.x)), Math.max(-H + R, Math.min(H - R, q.y)), Math.max(-D + R, Math.min(D - R, q.z)));
    q.sub(o).normalize();   // the outward normal of the rounded box here
    const h = hash(Math.round(o.x * 40 + q.x * 4), Math.round(o.y * 40 + q.y * 4), Math.round(o.z * 40 + q.z * 4));
    const d = o.y + q.y * R > top ? 0.012 + 0.014 * h : (h > 0.7 ? 0.03 + 0.03 * (h - 0.7) : 0);
    dent[i] = d;
    p.setXYZ(i, o.x + q.x * (R - d), o.y + q.y * (R - d), o.z + q.z * (R - d));
  }
  g.computeVertexNormals();   // flat per triangle: a porous, cut-foam look
  const B = new THREE.Color(body), pore = B.clone().multiplyScalar(0.45), S = new THREE.Color(scrub), seam = B.clone().multiplyScalar(0.7);
  const col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let t = 0; t < p.count; t += 3) {
    const y = (p.getY(t) + p.getY(t + 1) + p.getY(t + 2)) / 3, d = Math.max(dent[t], dent[t + 1], dent[t + 2]), h = hash(p.getX(t) * 70, y * 70, p.getZ(t) * 70);
    if (y > top + 0.03) c.copy(S).multiplyScalar(0.65 + 0.5 * h);   // the scrubber: a speckled green
    else if (y > top) c.copy(seam);                                    // the glued seam between them
    else c.copy(B).lerp(pore, d > 0.025 ? 0.4 + 6 * (d - 0.025) : 0).multiplyScalar(0.9 + 0.12 * h);   // yellow foam, darker pores
    for (let j = 0; j < 3; j++) c.toArray(col, (t + j) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
// Houseplant: a seedling: a clump of soil, a thin stem and four cupped, curved leaves with a lighter midrib
function leafGeo(len, wid, lift, yaw, rise, green, vein) {
  const U = 7, V = 9, pos = [], col = [], G = new THREE.Color(green).multiplyScalar(0.62), Vn = new THREE.Color(vein), under = G.clone().multiplyScalar(0.85), c = new THREE.Color();
  const pt = (u, v, side) => {   // u along the leaf, v across (-1..1); it arcs up then droops, cupped along its rib
    const w = wid * Math.pow(Math.sin(Math.PI * Math.min(1, u * 0.92 + 0.04)), 0.75), a = lift - u * 1.3;
    const r = len * u, x = r * Math.cos(a * 0.5) + 0.02, y = rise + r * Math.sin(a) * 0.55 + 0.35 * w * v * v + side * 0.01;
    return new THREE.Vector3(x, y, w * v).applyAxisAngle(UP, yaw);
  };
  for (const side of [1, -1]) for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
    const u0 = i / U, u1 = (i + 1) / U, v0 = j / V * 2 - 1, v1 = (j + 1) / V * 2 - 1, uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    for (const t of side > 0 ? [[0, 2, 1], [0, 3, 2]] : [[0, 1, 2], [0, 2, 3]]) {   // top faces up, underside faces down
      const vc = (uv[t[0]][1] + uv[t[1]][1] + uv[t[2]][1]) / 3, uc = (uv[t[0]][0] + uv[t[1]][0] + uv[t[2]][0]) / 3;
      if (side < 0) c.copy(under);
      else if (j === (V - 1) / 2) c.copy(Vn);                                      // the midrib: the middle strip
      else c.copy(G).multiplyScalar(0.78 + 0.3 * uc - 0.12 * Math.abs(vc));      // darker at the base and the edges
      for (const k of t) { const q = pt(uv[k][0], uv[k][1], side); pos.push(q.x, q.y, q.z); c.toArray(col, col.length); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
function sproutGeo(green, vein, stem, soil) {
  const dirt = new THREE.IcosahedronGeometry(0.16, 2).toNonIndexed(), p = dirt.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.2 * wave(x, y, z, 17, 3) + 0.1 * wave(x, y, z, 41, 5); p.setXYZ(i, x * k * 1.3, Math.max(-0.02, y * k * 0.6), z * k * 1.3); }
  dirt.deleteAttribute('uv'); dirt.computeVertexNormals();
  const S = new THREE.Color(soil);
  paintTris(dirt, (x, y, z, c) => c.copy(S).multiplyScalar(0.75 + 0.45 * hash(x * 60, y * 60, z * 60)));
  return mergeGeometries([
    dirt,
    paint(new THREE.CylinderGeometry(0.022, 0.034, 0.56, 5).translate(0, 0.28, 0), stem),
    leafGeo(0.55, 0.2, 0.9, 0.4, 0.5, green, vein), leafGeo(0.55, 0.2, 0.9, 0.4 + Math.PI, 0.5, green, vein),   // the two seed leaves
    leafGeo(0.36, 0.13, 1.3, 2.0, 0.55, green, vein), leafGeo(0.32, 0.12, 1.4, 2.0 + Math.PI, 0.56, green, vein),   // the first true pair, newer
  ]);
}
// Pop Rocks: a cluster of jagged candy shards with sugary facets, shaded per face in greys so the bomb's own
// colour (it heats toward white) tints them all: one mesh
function popRocksGeo() {
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pos = [], col = [];
  const shard = (cx, cy, cz, r, len, ax, ay) => {   // a lopsided five-sided crystal: a jittered ring between two points
    const n = 5, ring = [], q = new THREE.Quaternion().setFromEuler(new THREE.Euler(ax, ay, rnd() * 3));
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + rnd() * 0.5, k = r * (0.7 + 0.5 * rnd()); ring.push(new THREE.Vector3(Math.cos(a) * k, (rnd() - 0.5) * r * 0.5, Math.sin(a) * k)); }
    const top = new THREE.Vector3((rnd() - 0.5) * r * 0.5, len * (0.8 + 0.4 * rnd()), (rnd() - 0.5) * r * 0.5), bot = new THREE.Vector3(0, -len * (0.45 + 0.25 * rnd()), 0);
    const put = (v) => { const w = v.clone().applyQuaternion(q); pos.push(w.x + cx, w.y + cy, w.z + cz); };
    for (let i = 0; i < n; i++) {
      const A = ring[i], B = ring[(i + 1) % n];
      for (const [tri, lit] of [[[A, top, B], 1], [[B, bot, A], 0.8]]) {
        const h = rnd(), v = h > 0.8 ? 1.25 : (0.62 + 0.3 * h) * lit;   // a few sugary facets catch the light white
        for (const t of tri) { put(t); col.push(v, v, v); }
      }
    }
  };
  shard(0, 0, 0, 0.0052, 0.0085, 0.1, 0);
  shard(0.0062, 0.0015, 0.002, 0.0038, 0.0062, 0.2, 0.3 - 0.9);
  shard(-0.0058, -0.0005, -0.0022, 0.0036, 0.0058, -0.5, 0.4);
  shard(0.0018, -0.0012, 0.0062, 0.0032, 0.005, 0.9, 1.2);
  shard(-0.0022, 0.001, -0.006, 0.003, 0.0052, -0.9, -0.6);
  shard(0.0045, -0.003, -0.004, 0.0026, 0.0042, 0.6, -1.8);
  shard(-0.0046, -0.0028, 0.0042, 0.0026, 0.004, -0.7, 2.4);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.scale(1.2, 1.2, 1.2);   // about the old three-crystal cluster's size
  g.computeVertexNormals();   // non-indexed: flat facets
  return g;
}
// Toy Rocket: a rounded body with a deeper stripe band and a round porthole, a rounded nose, nozzle and three swept
// fins, nose along +z (lookAt points it where it flies); one mesh, coloured per vertex
function toyRocketGeo(body, trim, glass) {
  const shade = body.clone().multiplyScalar(0.7), lathe = (pts, c) => tint(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 16).rotateX(Math.PI / 2), c);
  const nose = [];
  for (let i = 0; i <= 6; i++) { const t = i / 6; nose.push([0.0034 * Math.cos(t * Math.PI / 2) ** 0.8 + 0.00001, 0.007 + 0.008 * Math.sin(t * Math.PI / 2) ** 1.2]); }
  nose[6][0] = 0;
  const parts = [
    lathe([[0, -0.007], [0.0038, -0.007], [0.00372, -0.0035]], shade),
    lathe([[0.00372, -0.0035], [0.00362, 0.0015]], body.clone().multiplyScalar(0.3)),   // the stripe band, a deeper shade of the body
    lathe([[0.00362, 0.0015], [0.0034, 0.007]], shade),
    lathe(nose, trim),                                              // rounded nose
    lathe([[0, -0.010], [0.0026, -0.010], [0.0034, -0.007]], trim), // nozzle
    tint(new THREE.CylinderGeometry(0.0016, 0.0016, 0.0006, 14).rotateZ(Math.PI / 2).translate(0.0035, 0, 0.0042), trim),     // porthole rim
    tint(new THREE.CylinderGeometry(0.0011, 0.0011, 0.0008, 14).rotateZ(Math.PI / 2).translate(0.0037, 0, 0.0042), glass),    // porthole glass
  ];
  const fin = new THREE.Shape([[-0.0015, 0.0033], [-0.0072, 0.0033], [-0.0098, 0.0074], [-0.0068, 0.0072]].map(([x, y]) => new THREE.Vector2(x, y)));
  const finGeo = new THREE.ExtrudeGeometry(fin, { depth: 0.0008, bevelEnabled: false }).translate(0, 0, -0.0004).rotateY(-Math.PI / 2);
  for (let i = 0; i < 3; i++) parts.push(tint(finGeo.clone().rotateZ((i / 3) * Math.PI * 2), trim));
  for (const g of parts) { g.deleteAttribute('uv'); }
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)));
}

export class Gadgets {
  constructor(scene, enemies, fx, world) {
    this.scene = scene;
    this.enemies = enemies;
    this.fx = fx;
    this.world = world;
    this.wild = wildBody();   // the new world: its own bodies in place of the apartment's (wild-bodies.js)
    this.group = new THREE.Group();
    this.group.name = 'Gadgets';
    scene.add(this.group);
    batcher.track(this.group);
    this.looks = new GadgetLooks(fx);
    this.props = new TreasureProps();   // the bodies Treasures show, built here and warmed up front
    this.bursts = new TreasureBursts(this);   // the duck, cactus needles, guitar pick and salt bursts (treasure-bursts.js)
    this.brickPool = []; this.marblePool = [];
    this.companions = new TreasureCompanions(this);   // Fairy Lights' wire, the Magnifying Glass's lens, the Disco Ball's dots (treasure-companions.js)

    const glow = (color, k = 1.6) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.3 });
    // Fairy Lights: teardrop glass bulbs with sculpted socket neck that circle you (1 child: inner core)
    const bulbPts = [[0, -0.0056], [0.0036, -0.0044], [0.0052, -0.0014], [0.0046, 0.0022], [0.0026, 0.0046], [0.0024, 0.0068], [0, 0.0068]].map(([r, y]) => new THREE.Vector2(r, y));
    const bulbGeo = new THREE.LatheGeometry(bulbPts, 12);
    const fly = this.wild && firefly(), wild = (geo, size) => bodyMesh(geo, this.looks, size);
    this.bulbs = [0xffd27a, 0xff9ad8, 0x9fe2ff, 0xffd27a, 0xff9ad8, 0x9fe2ff].map((c) => {
      if (fly) {   // Glimmer Swarm: fireflies, the twinkling core in the lantern
        const m = wild(fly.body), core = new THREE.Mesh(new THREE.SphereGeometry(0.0024, 8, 6), new THREE.MeshBasicMaterial({ color: fly.light }));
        core.position.z = -0.0042; m.add(core); m.userData.light = fly.light; m.visible = false; this.group.add(m); return m;
      }
      const m = new THREE.Mesh(bulbGeo, glow(c, 2.4));
      const core=new THREE.Mesh(new THREE.SphereGeometry(.0022,8,6),new THREE.MeshBasicMaterial({color:0xe8ffff}));m.add(core);
      m.visible = false;
      this.group.add(m);
      return m;
    });
    // Magnifying Glass: a beam of focused moonlight on its target
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.012, 0.5, 12, 1, true).translate(0, 0.25, 0),
      new THREE.MeshBasicMaterial({ color: 0xfff0a0, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending }),
    );
    this.beam.visible = false;
    this.group.add(this.beam);
    const focusColor=LOOK.color('gadget-focus','#c6f6ff');
    this.beam.material.color.set(focusColor);
    const focusMat=new THREE.MeshBasicMaterial({color:focusColor,transparent:true,opacity:.6,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true});
    this.focus=new THREE.Group();
    // (the new world's is a crescent: a whole ring on the end of the beam reads as a magnifying glass)
    this.focusRing=new THREE.Mesh((this.wild?new THREE.RingGeometry(.86,1,32,1,.8,3.4):new THREE.RingGeometry(.8,1,32)).rotateX(-Math.PI/2),focusMat);
    this.focusCore=new THREE.Mesh(new THREE.CircleGeometry(1,24).rotateX(-Math.PI/2),focusMat);
    this.focus.add(this.focusRing,this.focusCore);this.group.add(this.focus);this.focus.visible=false;
    this.chordReady=new THREE.Mesh(this.looks.geo.arc,focusMat);this.group.add(this.chordReady);this.chordReady.visible=false;
    this.bathReady=new THREE.Group();this.group.add(this.bathReady);
    const beadGeo=new THREE.SphereGeometry(LOOK.num('gadget-bath-bead',.003),10,6);
    for(let i=0;i<8;i++)this.bathReady.add(new THREE.Mesh(beadGeo,focusMat));
    this.mirrorReady=new THREE.Mesh(new THREE.TorusGeometry(LOOK.num('gadget-mirror-radius',.035),.0008,4,32,Math.PI*1.35),focusMat);
    this.mirrorSheen=new THREE.Mesh(this.mirrorReady.geometry,focusMat);
    this.group.add(this.mirrorReady,this.mirrorSheen);
    // Hand Mirror: shards of mirror circle you while it's ready; a faceted mirror shell holds while it's active
    const silver=LOOK.color('gadget-silver','#d3eaff');
    const shardMat=new THREE.MeshBasicMaterial({color:silver,transparent:true,opacity:.85,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false});
    const shardGeo=new THREE.OctahedronGeometry(LOOK.num('gadget-mirror-shard',.0045)).scale(1,1.6,.35);
    this.mirrorShards=new THREE.Group();
    for(let i=0;i<6;i++)this.mirrorShards.add(new THREE.Mesh(shardGeo,shardMat));
    this.mirrorShell=new THREE.Group();
    this.mirrorShell.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1,1),new THREE.MeshBasicMaterial({color:silver,transparent:true,opacity:.14,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false})),
      new THREE.Mesh(new THREE.IcosahedronGeometry(1.01,1),new THREE.MeshBasicMaterial({color:silver,wireframe:true,transparent:true,opacity:.55,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false})));
    this.group.add(this.mirrorShards,this.mirrorShell);this.mirrorPop=0;
    // Glow Stick: a living green glow on the floor around you (its rim the sting's real reach), and the
    // stick itself circling the bell, brighter the more it's charged
    this.stickColor = new THREE.Color(LOOK.color('treasure-glowStick', '#eafff0'));
    this.aura = glowPool('glow', this.stickColor, true);
    this.group.add(this.aura);
    this.auraPulse = 1;
    // the stick: a glowing tube (the kit's unlit glow, so it shines) with a brighter core, and lit dark plastic caps
    // and a hanging loop at its ends, so it reads as a real snapped glow stick
    this.stick = this.props.prop('glow-stick', () => {
      if (this.wild) { const m = wild(nettleHalo(), LOOK.num('wild-halo-size', 0.036)); this.group.add(m); return m; }   // Nettle Halo: a wreath round the bell
      const m = fx.piece(new THREE.CylinderGeometry(0.15, 0.15, 1, 14), this.looks.mat); m.userData.size = LOOK.num('treasure-stick-size', 0.024);
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.98, 8), this.looks.mat); core.userData.color = new THREE.Color('#f4fff6'); core.userData.opacity = 0.9; m.add(core);
      const cap = LOOK.color('treasure-stick-cap', '#2b3036');
      const caps = new THREE.Mesh(mergeGeometries([
        ...[-1, 1].map((k) => paint(new THREE.CylinderGeometry(0.165, 0.17, 0.12, 14).translate(0, k * 0.53, 0), cap)),
        ...[-1, 1].map((k) => paint(new THREE.SphereGeometry(0.165, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(k < 0 ? Math.PI : 0).translate(0, k * 0.59, 0), cap)),
        paint(new THREE.TorusGeometry(0.1, 0.025, 6, 16).translate(0, 0.78, 0), cap),
      ]), this.looks.solid);
      caps.userData.color = new THREE.Color('#ffffff'); caps.userData.opacity = 1; m.add(caps);
      return m;
    });
    // Lego bricks and marbles
    if (this.wild) { this.podGeo = burstPod(); this.geodeGeo = geode(); }
    this.brickGeo = new THREE.BoxGeometry(0.02, 0.012, 0.01).translate(0, 0.006, 0);
    this.studGeo = new THREE.CylinderGeometry(0.0028, 0.0028, 0.003, 10).translate(0, 0.0135, 0);
    this.brickMats = [0xd8342a, 0x2a6ad8, 0xf2c81a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35 }));
    const mc = LOOK.color('marble', '#6affd2');   // bright and glowing, so it reads against any floor
    this.marbleMat = new THREE.MeshPhysicalMaterial({ color: mc, roughness: 0.05, clearcoat: 1, emissive: mc, emissiveIntensity: 0.9 });
    this.marbleGeo = new THREE.SphereGeometry(0.007, 16, 12);
    this.swirlGeo = new THREE.TorusGeometry(.0067,.00065,5,24,Math.PI*1.6);
    this.swirlMat = new THREE.MeshBasicMaterial({color:LOOK.color('gadget-marble-swirl','#247e90')});
    // Cat Toy Mouse: a little grey wind-up mouse with pink ears, a tail and a brass key
    const grey = new THREE.MeshStandardMaterial({ color: 0x9a948c, roughness: 0.8 }), pink = new THREE.MeshStandardMaterial({ color: 0xf2a0b0, roughness: 0.6 });
    grey.emissive.set(LOOK.color('gadget-mouse-rim','#386d79'));grey.emissiveIntensity=.3;
    const brass = new THREE.MeshStandardMaterial({ color: 0xd8b04a, roughness: 0.3, metalness: 0.6 });
    const mouse = this.mouse = new THREE.Group();
    if (this.wild) {   // Hunting Beetle: its feelers move as the nose did, its hind legs as the tail; wings whir where the key turned
      const B = beetle();
      this.mouseBody = wild(B.back); this.mouseBody.position.y = 0.006;
      this.mouseNose = wild(B.feelers); this.mouseNose.position.set(0, 0.006, 0.0135);
      this.mouseTail = wild(B.legs); this.mouseTail.position.set(0, 0.004, -0.017);
      this.mouseKey = new THREE.Object3D();
      this.mouseReady = wild(B.wings);
      mouse.add(this.mouseBody, this.mouseNose, this.mouseTail);
    } else {
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.008, 14, 10), grey); body.scale.set(0.8, 0.7, 1.3); body.position.y = 0.006; mouse.add(body);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 8, 6), pink); nose.position.set(0, 0.006, 0.0105); mouse.add(nose);
    for (const x of [-0.0045, 0.0045]) { const ear = new THREE.Mesh(new THREE.CircleGeometry(0.003, 12), pink); ear.position.set(x, 0.0115, 0.004); mouse.add(ear); }
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.0006, 0.0004, 0.014, 6).rotateX(Math.PI / 2), pink); tail.position.set(0, 0.004, -0.017); mouse.add(tail);
    this.mouseBody=body;this.mouseNose=nose;this.mouseTail=tail;
    const key = new THREE.Mesh(new THREE.TorusGeometry(0.0025, 0.0007, 6, 12), brass); key.position.set(0, 0.0135, -0.003); mouse.add(key);
    this.mouseKey = key;
    this.mouseReady=key.clone();
    }
    this.mouseReady.visible=false;this.group.add(this.mouseReady);
    mouse.visible = false;
    this.group.add(mouse);

    // Night-Light: a little dome lamp on the floor, its glow (and the edge of it) showing where it helps.
    // Glowing meshes only: never a real light (a new light rebuilds every shader, CLAUDE.md rule 7)
    const lampC = this.lampColor = new THREE.Color(LOOK.color('treasure-nightLight', '#bfe2ff'));
    this.lampBase = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.5 });
    this.lampDome = new THREE.MeshBasicMaterial({ toneMapped: false });
    this.lampDome.userData.perInstance = true;   // each dome its own brightness: it flickers on as it's plugged in
    const lantern = this.wild && wardGlow();
    this.domeColor = lantern ? _white : lampC;   // (the lantern fruit keeps its own paint)
    this.lampPool = Array.from({ length: 5 }, () => {
      const g = new THREE.Group();
      if (lantern) { const husk = wild(lantern.husk); husk.userData.color = new THREE.Color(1, 1, 1); g.add(wild(lantern.foot), husk); g.userData.dome = husk; } else {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.006, 16).translate(0, 0.003, 0), this.lampBase));
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.012, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.006, 0), this.lampDome);
      dome.userData.color = lampC.clone(); g.add(dome); g.userData.dome = dome;
      }
      const pool = glowPool('lamp', lampC, true);
      pool.position.y = 0.002; pool.visible = true;   // a soft pool, its faint edge where bugs stop
      g.add(pool); g.userData.pool = pool;
      g.visible = false; this.group.add(g);
      return g;
    });
    // Damp Sponge: a soft mint-aqua healing pool on the floor under you while standing still
    this.healZone = glowPool('lamp', LOOK.color('treasure-dampSponge', '#6effc8'), true);
    this.group.add(this.healZone);
    this.healZoneAlpha = 0;
    // the sponge itself, beside your base while the zone heals (squishing as it lets go of water), and the Houseplant's sprout
    this.healColor = new THREE.Color(LOOK.color('treasure-dampSponge', '#6effc8'));
    this.sponge = this.props.prop('damp-sponge', () => { if (this.wild) { const m = wild(seaSponge(), LOOK.num('treasure-sponge-size', 0.02)); this.group.add(m); return m; } const m = fx.piece(spongeGeo(LOOK.color('treasure-sponge-body', '#d9ef7a'), LOOK.color('treasure-sponge-scrub', '#3f9a3c')), this.looks.solid); m.userData.size = LOOK.num('treasure-sponge-size', 0.02); m.userData.color.set(_white); return m; });
    this.healDrop = 0; this.healWas = false; this.spongeT = 0;
    this.leafColor = new THREE.Color(LOOK.color('treasure-houseplant', '#7eff9a'));
    this.goldColor = new THREE.Color(LOOK.color('treasure-houseplant-gold', '#ffe27a'));
    this.sprout = this.props.prop('houseplant-sprout', () => {
      const geo = sproutGeo(this.leafColor, LOOK.color('treasure-sprout-vein', '#d8ffc8'), LOOK.color('treasure-sprout-stem', '#8fd06a'), LOOK.color('treasure-sprout-soil', '#5a3d28'));
      const m = fx.piece(geo, this.looks.solid); m.userData.size = LOOK.num('treasure-sprout-size', 0.03); m.userData.color.set(_white); return m;
    });
    this.sproutT = -1;
    // Pop Rocks & Toy Rocket: pre-allocated pooled meshes in this.group (auto-instanced, zero lights)
    this.bombColorStr = LOOK.color('treasure-popRocks', '#ff9be2');
    this.bombColor = new THREE.Color(this.bombColorStr);
    this.bombTint = this.wild ? new THREE.Color(LOOK.color('wild-body-fuseBurr', '#c98a4a')) : this.bombColor;   // the body's own colour, before it heats
    this.rocketColorStr = LOOK.color('treasure-toyRocket', '#7ce8ff');
    this.rocketColor = new THREE.Color(this.rocketColorStr);
    const bombMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, emissive: this.bombTint.clone(), emissiveIntensity: 0.45, flatShading: true });
    bombMat.userData.perInstance = true;   // each bomb its own colour: it heats toward white as its fuse runs down
    const bombGeo = this.wild ? fuseBurr() : popRocksGeo();
    this.bombPool = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(bombGeo, bombMat); Object.assign(m.userData, { color: this.bombTint.clone(), opacity: 1 }); m.visible = false; this.group.add(m); return m; });
    this.bombHot = new THREE.Color(LOOK.color('treasure-popRocks-hot', '#fff4fb'));
    const rocketGeo = this.wild ? seekerPod() : toyRocketGeo(this.rocketColor, new THREE.Color(LOOK.color('treasure-toyRocket-trim', '#f2fcff')), new THREE.Color(LOOK.color('treasure-toyRocket-window', '#2a4f8a')));
    const rocketMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, emissive: this.rocketColorStr, emissiveIntensity: 0.4 });   // lit, but its own cyan carries it at night
    this.rocketPool = Array.from({ length: 12 }, () => { const m = this.wild ? wild(rocketGeo) : new THREE.Mesh(rocketGeo, rocketMat); m.visible = false; this.group.add(m); return m; });
    this.stickyBombs = [];
    this.rockets = [];
    // Chore List: a gold target over the marked bug
    const gold = LOOK.color('bounty', '#ffd23a');
    this.bountyMark = new THREE.Group();
    const goldMat = new THREE.MeshBasicMaterial({ color: gold, toneMapped: false });
    this.bountyMark.add(new THREE.Mesh(new THREE.OctahedronGeometry(LOOK.num('bounty-diamond', 0.016)).scale(1, 1.5, 1), goldMat));
    // a gold arrow under the diamond, pointing down at the bug (no floor ring: rings are for danger Warnings only)
    this.bountyMark.add(new THREE.Mesh(new THREE.ConeGeometry(LOOK.num('bounty-diamond', 0.016) * 0.6, LOOK.num('bounty-diamond', 0.016) * 1.4, 4).rotateX(Math.PI).translate(0, -LOOK.num('bounty-diamond', 0.016) * 2.4, 0), goldMat));
    this.bountyLift = LOOK.num('bounty-diamond', 0.016) * 2.2;   // the arrow's tip stays above the bug
    this.bountyMark.visible = false;
    this.group.add(this.bountyMark);
    // the Plunder Jelly's Wanted bug: a flat teal compass ring with four gold points turning over it (not the bounty's gold diamond)
    const wc = LOOK.color('wanted-color', '#4de0c8'), wr = LOOK.num('wanted-ring-radius', 0.012), wm = new THREE.MeshBasicMaterial({ color: LOOK.color('wanted-tick', '#ffe680'), toneMapped: false });
    this.wantedMark = new THREE.Group();
    this.wantedMark.add(new THREE.Mesh(new THREE.TorusGeometry(wr, wr * 0.12, 6, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: wc, toneMapped: false })));
    const tick = new THREE.ConeGeometry(wr * 0.22, wr * 0.55, 4).rotateZ(-Math.PI / 2).translate(wr * 1.3, 0, 0);
    for (let k = 0; k < 4; k++) this.wantedMark.add(new THREE.Mesh(tick.clone().rotateY(k * Math.PI / 2), wm));
    this.wantedMark.visible = false;
    this.group.add(this.wantedMark);
    this.ghostColor = LOOK.color('ghost', '#b4ffd6');   // glow-in-the-dark green: friendly and cool, never a hostile colour
    this.house = new HouseGadgets(this);   // the swatter, bath bombs, puddles and the disco ball
    this.legends = new TreasureLegends(this);   // the Snooze clock, the Cradle's steel ball, Bloody Fangs' heartbeat
    this.luck = new LuckLooks(this);   // the Luck Treasures: Red Envelope's flight, Pressed Clover's leaf (luck-looks.js)
    this.reset();
  }

  reset() {
    this.warming=false;
    this.bathReady.visible=this.mirrorReady.visible=this.mirrorSheen.visible=this.mirrorShards.visible=this.mirrorShell.visible=false;this.mirrorPop=0;this.steamOn=false;
    this.looks.reset();
    this.focus.visible=this.chordReady.visible=false;this.focusTarget=null;this.focusAge=this.focusKick=this.mouseAfter=0;
    this.t = {};
    this.clouds = []; this.globs = []; this.whirls = []; this.heals = new Map(); this.clock = 0;
    for (const b of this.bricks || []) this.group.remove(b.m);
    for (const m of this.marbles || []) { this.group.remove(m.m); m.hit.clear(); }
    for (const o of this.orbs || []) this.fx.free(o.m);
    this.bricks = [];
    this.marbles = [];
    this.orbs = [];                  // balls of lightning drifting about (the orb word)
    this.orbit = 0;
    this.mouseRun = null;
    this.mouse.visible = false;
    this.mouseReady.visible=false;
    this.bulbs.forEach((b) => { b.visible = false; });
    this.beam.visible = this.aura.visible = false;
    this.auraPulse = 1;
    this.healZone.visible = false;
    this.healZoneAlpha = 0; this.healWas = false; this.sproutT = -1;
    this.stickyBombs = [];
    this.rockets = [];
    this.bombPool.forEach((m) => { m.visible = false; m.scale.setScalar(1); });
    this.rocketPool.forEach((m) => { m.visible = false; });
    this.props.reset(); this.bursts.reset();
    this.companions.reset();
    this.lamps = []; this.lit = false; this.enemies.keepOut.length = 0;
    this.house?.reset();
    this.legends?.reset();
    this.luck?.reset();
    this.lampPool.forEach((g) => { g.visible = false; });
    this.bountyId = null; this.bountyBug = null; this.bountyMark.visible = false;
    this.wantedId = null; this.wantedBug = null; this.wantedMark.visible = false; this.enemies.wanted = null;
    for (const g of this.ghosts || []) this.fx.free(g.m);
    this.ghosts = [];
  }

  // night-light: plug one in on the floor under `at`; past `most`, the oldest goes out
  plugIn(at, N) {
    if (this.lamps.length >= Math.min(N.most, this.lampPool.length)) this.lamps.shift().g.visible = false;
    const g = this.lampPool.find((x) => !x.visible);
    g.position.set(at.x, this.enemies.floorBelow(at, at.y, 3, 0.01), at.z);   // plugged in on whatever is below, even from a jump
    drape(g.userData.pool, this.world, N.radius, this.enemies.crawl ? 5 : undefined); g.userData.pool.material.uniforms.uGrow.value = 0.001;   // it opens to N.radius (tickLights)
    g.visible = true;
    this.lamps.push({ g, r: N.radius, age: 0, mote: 0 });
    sfx.gadgetLamp();
  }
  // Damp Sponge: the sponge sits by your base while the zone heals, squishing (still when calm), and mint droplets rise from the pool
  tickSponge(dt, on, H, feet) {
    const s = this.sponge, quiet = this.looks.quiet;
    if (on && !this.healWas) sfx.spongeSoak();
    this.healWas = on;
    s.visible = this.healZoneAlpha > 0.01;
    if (!s.visible) return;
    this.spongeT += dt;
    const sq = quiet ? 0 : Math.sin(this.spongeT * LOOK.num('treasure-sponge-squish', 5));
    s.position.set(feet.x + 0.03, feet.y + 0.004 + (quiet ? 0 : 0.002 * (1 + sq)), feet.z + 0.01);
    s.scale.set(1 + 0.12 * sq, 1 - 0.22 * sq, 1 + 0.12 * sq).multiplyScalar(s.userData.size);
    s.userData.opacity = this.healZoneAlpha;
    if (on && !this.fx.low() && (this.healDrop -= dt) <= 0) {
      this.healDrop = LOOK.num('treasure-sponge-drop-gap', 0.18);
      const a = Math.random() * 6.283, d = Math.random() * H.radius * 0.8;
      this.fx.glow.emit(_to.set(feet.x + Math.cos(a) * d, feet.y + 0.004, feet.z + Math.sin(a) * d), this.healColor, LOOK.num('treasure-sponge-drop-size', 0.016), 0.004, 0.9, 0.8, _up.set(-Math.cos(a) * d * 0.5, 0.035, -Math.sin(a) * d * 0.5));
    }
  }
  // Houseplant: the sprout blooms open at your feet and fades over `treasure-sprout-time` s (no growth when calm)
  tickSprout(dt, feet) {
    const s = this.sprout;
    if (this.sproutT < 0) { s.visible = false; return; }
    const k = (this.sproutT += dt) / LOOK.num('treasure-sprout-time', 0.45);
    if (k >= 1) { this.sproutT = -1; s.visible = false; return; }
    s.visible = true;
    s.position.set(feet.x - LOOK.num('treasure-sprout-offset', 0.03), feet.y + 0.004, feet.z + 0.01);   // beside the bell, not under it
    const bloom = this.looks.quiet ? 1 : 0.25 + 0.75 * Math.sin(Math.min(1, k * 1.6) * Math.PI / 2);
    s.scale.set(bloom, bloom * (this.looks.quiet ? 1 : 0.6 + 0.4 * k), bloom).multiplyScalar(s.userData.size);
    s.userData.opacity = 1 - k * k;
  }
  tickLights(dt, M, feet) {
    const quiet = this.looks.quiet;
    if (!M.nightLight && this.lamps.length) { for (const L of this.lamps) L.g.visible = false; this.lamps = []; }
    this.lit = false;
    for (const L of this.lamps) {
      L.age += dt;
      const p = L.g.position, u = Math.min(1, L.age / 0.4);   // it fades up as it's plugged in, then breathes
      L.breathe = (0.06 + 0.015 * (quiet ? 1 : 1 + Math.sin(L.age * 2))) * u;
      L.reach = L.r * u;   // it opens from the lamp outward, pushing the bugs inside to its edge (at full size at once they'd jump there)
      L.g.userData.pool.material.uniforms.uGrow.value = quiet ? 1 : Math.max(0.001, u);
      if (Math.hypot(feet.x - p.x, feet.z - p.z) <= L.r && (Math.abs(feet.y - p.y) < 0.15 || onPool(L.g.userData.pool, feet, 0, 0.15))) this.lit = true;
      // the dome flickers on as it's plugged in (steady when quiet)
      const flick = quiet || L.age > 0.35 || (L.age * 20 | 0) % 3 !== 1;
      L.g.userData.dome.userData.color.copy(this.domeColor).multiplyScalar(flick ? 1 : 0.3);
      if (!quiet) L.g.userData.pool.material.uniforms.uTime.value += dt * 0.25;
      // motes drifting up out of the glow, a couple a second
      if (!quiet && !this.fx.low() && (L.mote -= dt) <= 0) {
        L.mote = LOOK.num('treasure-lamp-mote-gap', 0.4) * (0.7 + Math.random() * 0.6);
        const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * L.r * 0.7;
        this.fx.glow.emit(_to.set(p.x + Math.cos(a) * d, p.y + 0.004, p.z + Math.sin(a) * d), this.lampColor, 0.004, 0.001, 1.6, 0.55, _up.set(0, 0.02, 0));
      }
    }
    for (const L of this.lamps) L.g.userData.pool.material.uniforms.uOpacity.value = L.breathe * (this.lit ? 1.8 : 1) * LOOK.num('treasure-lamp-glow', 2);   // the pool brightens while you're inside
    // safe=#true: ordinary bugs stop at the glow's edge (enemies.js keepOut)
    const K = this.enemies.keepOut; K.length = 0;
    if (M.nightLight?.safe) for (const L of this.lamps) K.push({ x: L.g.position.x, y: L.g.position.y, z: L.g.position.z, r: L.reach, pool: L.g.userData.pool });
  }

  // bounty: now and then an ordinary bug far from you gets a gold target (run.js onKill pays it out)
  tickBounty(dt, M, feet, grown = {}) {
    const B = M.bounty, e = this.bountyBug, cd = M.cooldownScale ?? 1;
    if (e && (e.dead || !B)) { this.bountyBug = null; this.bountyId = null; }
    if (B && !this.bountyBug && this.every('bounty', dt, B.every * cd, B.every * cd * 0.5) && (grown.bounty || 0) < B.cap) {   // (full: nothing to pay, so no target)
      const bugs = this.enemies.list.filter((x) => !x.dead && !x.proxy).map((x) => [Math.hypot(x.pos.x - feet.x, x.pos.z - feet.z), x]);
      const far = bugs.filter(([d]) => d >= B.far);
      const pick = far.length ? far[(Math.random() * far.length) | 0][1] : bugs.sort((a, b) => b[0] - a[0])[0]?.[1];
      if (pick) { this.bountyBug = pick; this.bountyId = pick.id; sfx.gadgetBounty(); }
    }
    const b = this.bountyBug;
    this.bountyMark.visible = !!b;
    if (b) {
      this.bountyMark.position.copy(b.pos).y += (b.T.fly ? b.r * 1.6 : b.r * 3.4) + this.bountyLift + (this.looks.quiet ? 0 : Math.sin(this.clock * 4) * 0.004);
      this.bountyMark.rotation.y += dt * 3;
    }
  }
  // wanted (the Plunder Jelly): now and then a bug is Wanted (an awake Elite first, with wanted-up elites=#true); run.js wantedKill pays it.
  // Never the bounty's bug while another will do. enemies.wanted: the bug, for wanted-up vuln (enemies.js applyDamage)
  tickWanted(dt, M) {
    const W = M.wanted, U = M.wantedUp, e = this.wantedBug, cd = M.cooldownScale ?? 1;
    if (e && (e.dead || !W)) this.wantedPaid(null);
    if (W && !this.wantedBug && this.every('wanted', dt, W.every * U.every * cd, W.every * U.every * cd * 0.3)) {
      const live = this.enemies.list.filter((x) => !x.dead && !x.under && !x.boss && !x.proxy?.conf && (x.proxy ? U.elites && !x.proxy.immune : true));
      const elites = live.filter((x) => x.proxy), bugs = live.filter((x) => !x.proxy && x !== this.bountyBug);
      const from = elites.length ? elites : bugs.length ? bugs : live.filter((x) => !x.proxy);
      const pick = from[(Math.random() * from.length) | 0];
      if (pick) { this.wantedBug = this.enemies.wanted = pick; this.wantedId = pick.id; sfx.wantedMark?.(); }
    }
    const b = this.wantedBug;
    this.wantedMark.visible = !!b;
    if (b) {
      this.wantedMark.position.copy(b.pos).y += (b.proxy ? b.r * 1.3 : b.T.fly ? b.r * 1.6 : b.r * 3.4) + (this.looks.quiet ? 0 : Math.sin(this.clock * 3 + 1) * 0.003);
      this.wantedMark.scale.setScalar(b.proxy ? Math.max(1, b.r / 0.02) : 1);
      if (!this.looks.quiet) this.wantedMark.rotation.y += dt * 2.2;
    }
  }
  // the Wanted bug is gone: c, where it was killed (a burst of coin glints), or null when it just went
  wantedPaid(c) {
    this.wantedBug = this.wantedId = this.enemies.wanted = null; this.wantedMark.visible = false;
    if (!c) return;
    this.fx.burst(c, ['#4de0c8', '#ffe680', '#ffffff'], 14, 0.004, 0.45);
    this.fx.ring(c.clone(), 0x4de0c8, 0.05, 0.3, 'light');
    sfx.wantedClear?.();
  }
  bountyPaid(c) {
    this.bountyBug = null; this.bountyId = null; this.bountyMark.visible = false;
    this.fx.burst(c, ['#ffd23a', '#fff4b0', '#ffffff'], 12, 0.004, 0.4);
    sfx.gadgetBounty(true);
  }

  // ghosts: a cleared bug rises again as a glow that hunts the bugs round it (run.js onKill)
  ghost(at, G) {
    if (this.ghosts.length >= G.most) return;
    const m = this.fx.orb(this.ghostColor, 0.008);
    m.position.copy(at);
    this.ghosts.push({ m, t: 0, rise: 0.4, rest: 0, prey: null, v: new THREE.Vector3(), home: at.y });
    this.fx.puff(at, this.ghostColor, 0.012, 0.4, 0.4);
  }
  tickGhosts(dt, M, power) {
    const G = M.ghosts, E = this.enemies, fx = this.fx;
    for (const g of this.ghosts) {
      g.t += dt;
      const m = g.m, end = !G || g.t >= G.time;
      if (end) {                                   // it fades out where it is, with a soft puff
        fx.puff(m.position, this.ghostColor, 0.014, 0.5, 0.35); fx.free(m); g.done = true; continue;
      }
      const fade = Math.min(1, (G.time - g.t) / 0.6);
      if (g.rise > 0) {                            // anticipation: it lifts off the body, glowing brighter
        g.rise -= dt;
        m.position.y += dt * 0.05;
        fx.orbTick(m, dt, 0.5 + (0.4 - Math.max(0, g.rise)) * 1.5);
        if (g.rise <= 0) { fx.impact(m.position, this.ghostColor, 0.012, 5); sfx.gadgetGhost(); }   // release
        continue;
      }
      fx.orbTick(m, dt, 1.4 * fade);
      if (g.rest > 0) {                            // bounced off: it drifts back and bobs before the next one
        g.rest -= dt;
        m.position.addScaledVector(g.v, dt); g.v.multiplyScalar(1 - Math.min(1, dt * 4));
        continue;
      }
      if (!g.prey || g.prey.dead) g.prey = this.near(m.position, 0.8, { proxies: false })[0] || null;
      if (!g.prey) { m.position.y += Math.sin(g.t * 3) * dt * 0.01; continue; }
      const c = E.center(g.prey, _cone), d = c.distanceTo(m.position);
      if (d <= g.prey.r + 0.008) {                 // the slam
        const e = g.prey;
        bus.emit('damage_taken', { targetId: e.id, amount: power * G.dmg, color: '#b4ffd6', source: 'ghost' });
        bus.emit('knockback', { targetId: e.id, dir: _to.copy(e.pos).sub(m.position).setY(0).normalize(), force: 0.03 });
        fx.impact(c, this.ghostColor, Math.max(0.012, e.r * 0.6), 6);
        this.looks.contact(c, this.looks.color, Math.max(0.01, e.r * 0.6));
        sfx.gadgetGhost(true);
        g.v.copy(m.position).sub(c).setY(0).normalize().multiplyScalar(G.speed * 0.6).setY(G.speed * 0.4);   // it bounces back off
        g.rest = G.rest; g.prey = null;
        continue;
      }
      m.position.addScaledVector(_to.copy(c).sub(m.position).normalize(), Math.min(d, G.speed * dt));
    }
    if (this.ghosts.some((g) => g.done)) this.ghosts = this.ghosts.filter((g) => !g.done);
  }

  // Show everything for a frame so its shaders get compiled up front (main.js warmUp)
  warm(on, at) {
    this.warming=on;
    this.looks.warm(on,at);
    this.focus.visible=this.chordReady.visible=on;
    this.mouseReady.visible=on;
    for(const m of [this.bathReady,this.mirrorReady,this.mirrorSheen,this.mirrorShards,this.mirrorShell]){m.visible=on;if(on)m.position.copy(at);}
    this.bulbs.forEach((b) => { b.visible = on; });
    this.beam.visible = this.aura.visible = this.mouse.visible = on;
    this.lampPool[0].visible = this.bountyMark.visible = this.wantedMark.visible = this.bombPool[0].visible = this.rocketPool[0].visible = on;   // night-light, bounty, bomb and rocket shaders, compiled up front too
    this.house.warm(on, at);
    this.props.warm(on, at);
    this.companions.warm(on);
    if (!on) {
      this.lamps?.forEach((L) => { L.g.visible = true; });
      this.stickyBombs?.forEach((b) => { b.mesh.visible = true; });
      this.rockets?.forEach((r) => { r.mesh.visible = true; });
    }
    if (on) {
      this.lampPool[0].position.copy(at); this.bountyMark.position.copy(at); this.wantedMark.position.copy(at);
      this.bombPool[0].position.copy(at); this.rocketPool[0].position.copy(at);
      this.mouse.position.copy(at);
      this.bulbs.forEach((b) => b.position.copy(at));
      this.beam.position.copy(at);
      this.aura.position.copy(at);
      this.focus.position.copy(at);this.chordReady.position.copy(at);
      this.mouseReady.position.copy(at);
      const brick=this.brickMesh(),marble=this.marbleMesh();
      brick.position.copy(at);marble.position.copy(at);this.group.add(brick,marble);
      this._warm = [this.wild ? [] : [...this.brickMats.map((m) => new THREE.Mesh(this.brickGeo, m)), new THREE.Mesh(this.marbleGeo, this.marbleMat)],
        brick,marble].flat();
      this._warm.forEach((m) => { m.position.copy(at); this.group.add(m); });
    } else {
      (this._warm || []).forEach((m) => this.group.remove(m));
    }
  }

  // safe: seconds left of a level-up's safe moment: the shell alone, fading as it ends
  mirrorState(at,ready,active,dt=1/60,safe=0){
    this.mirrorReady.visible=!!ready&&!active;this.mirrorSheen.visible=!!active;
    this.mirrorReady.position.copy(at);this.mirrorSheen.position.copy(at);
    this.mirrorReady.rotation.set(.35,this.looks.quiet?0:this.orbit||0,.4);
    this.mirrorSheen.rotation.set(-.35,-(this.looks.quiet?0:this.orbit||0),-.4);
    // ready: six shards circle you, a glint running round them; active: the shell, popping in, the shards spinning on it
    const o=this.looks.quiet?0:this.orbit||0,R=LOOK.num('gadget-mirror-orbit',.05),shell=LOOK.num('gadget-mirror-shell',.055);
    this.mirrorShards.visible=!!ready||!!active;this.mirrorShell.visible=!!active||safe>0;
    this.mirrorShards.position.copy(at);this.mirrorShell.position.copy(at);
    this.mirrorShards.children.forEach((m,i)=>{
      const a=(active?o*2.5:o*.6)+i/6*Math.PI*2,r=active?shell:R,glint=Math.max(0,Math.cos(o*1.4-i/6*Math.PI*2));
      m.position.set(Math.cos(a)*r,(active?0:.006)*Math.sin(o*2+i),Math.sin(a)*r);m.rotation.set(0,-a,0);
      m.scale.setScalar(active?1.2:1+glint**8*.8);
    });
    if(this.mirrorShell.visible){
      const k=active?1:Math.min(1,safe/LOOK.num('level-safe-fade',.3));
      this.mirrorPop=Math.max(0,this.mirrorPop-dt);const u=this.mirrorPop/.15;   // 0.15 s pop: in big, settles
      this.mirrorShell.scale.setScalar(shell*(1+.35*u*u));this.mirrorShell.rotation.y=o*.8;
      this.mirrorShell.children[0].material.opacity=(.14+.25*u)*k;this.mirrorShell.children[1].material.opacity=.55*k;
    }
  }

  // Hand Mirror going off: a flash and mirror splinters thrown out
  mirrorBurst(at){
    this.mirrorPop=.15;
    this.looks.contact(at,this.looks.silver,.04);this.fx.impact(at,this.looks.silver.getHex(),.03,12);
    this.looks.salt(at,.05);this.looks.salt(at,.03);
    if(!this.looks.quiet)juice.feel('impact');
  }

  brickMesh() {
    let g=this.brickPool.find(g=>!g.parent);
    if(g)return g;
    g=new THREE.Group();const body=new THREE.Group();g.add(body);g.userData.body=body;
    if(this.wild){body.add(bodyMesh(this.podGeo,this.looks));this.brickPool.push(g);return g;}
    const mat=this.brickMats[this.brickPool.length%this.brickMats.length];
    body.add(new THREE.Mesh(this.brickGeo,mat));
    for(const x of [-.005,.005]){const stud=new THREE.Mesh(this.studGeo,mat);stud.position.x=x;body.add(stud);}
    this.brickPool.push(g);return g;
  }

  // A brick falls until something solid is under it (the floor, a table top, the jelly's own perch), then stays put.
  fallBrick(b, dt) {
    b.vy -= LOOK.num('gadget-brick-gravity', 6) * dt;
    const p = b.m.position, up = 0.01, step = -b.vy * dt;
    const hit = this.world.cast(_o.copy(p).setY(p.y + up), DOWN, up + step);
    if (hit && hit.normal.y > 0.3) { p.y = hit.point.y; b.landed = true; b.vy = 0; }
    else { p.y -= step; if ((b.fell = (b.fell || 0) + step) > 3) b.landed = true; }   // nothing under it for 3 m (out of the world): it rests until it times out
  }

  // A marble rolls on whatever is under it and falls (gravity) when nothing is: launched in a jump, or rolled off a table's edge
  fallMarble(mb, R, dt) {
    const p = mb.m.position;
    mb.vy -= LOOK.num('gadget-marble-gravity', 6) * dt;
    const drop = Math.max(0, -mb.vy * dt), hit = this.world.cast(_o.copy(p).setY(p.y + 0.01), DOWN, 0.01 + R + drop + 0.002);
    if (hit && hit.normal.y > 0.3 && hit.point.y + R >= p.y - drop - 0.002) { p.y = hit.point.y + R; mb.vy = 0; }
    else p.y -= drop;
  }

  marbleMesh() {
    let g=this.marblePool.find(g=>!g.parent);
    if(g)return g;
    g=new THREE.Group();
    if(this.wild){g.add(bodyMesh(this.geodeGeo,this.looks));this.marblePool.push(g);return g;}
    g.add(new THREE.Mesh(this.marbleGeo,this.marbleMat));
    for(const a of [0,Math.PI/2]){const s=new THREE.Mesh(this.swirlGeo,this.swirlMat);s.rotation.set(a,.4,a);g.add(s);}
    this.marblePool.push(g);return g;
  }

  every(id, dt, period, first = period * 0.6) {
    this.t[id] = (this.t[id] ?? first) - dt;
    if (this.t[id] > 0) return false;
    this.t[id] += period;
    return true;
  }

  near(center, radius, { proxies = true } = {}) {
    const E = this.enemies, out = [], c = new THREE.Vector3();
    for (const e of E.list) {
      if (e.dead || e.under || (!proxies && e.proxy) || e.proxy?.immune) continue;
      const d = E.center(e, c).distanceTo(center) - e.r;
      if (d <= radius) out.push([d, e]);
    }
    return out.sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  }

  // Uses the ordinary Fx clock, including when combat stops for menus or a boss ceremony.
  animate(dt, active = true) {
    if(this.warming)return;   // loader animations must not expire the meshes before compilation finishes
    this.looks.update(dt);
    this.legends.update(dt);
    this.luck.update(dt);
    this.mouseAfter=Math.max(0,this.mouseAfter-dt);
    if(!active){this.stick.visible=this.sponge.visible=this.sprout.visible=false;this.sproutT=-1;this.bathReady.visible=this.mirrorReady.visible=this.mirrorSheen.visible=this.mirrorShards.visible=this.mirrorShell.visible=false;this.focus.visible=this.chordReady.visible=this.mouseReady.visible=this.mouse.visible=this.beam.visible=false;this.companions.hide();return;}
    if(!this.mouseRun&&this.mouseAfter>0){
      const k=this.mouseAfter/LOOK.num('gadget-mouse-after',.24),z=this.mouseSize||1;
      this.mouse.scale.set(z*(1+.2*k),z*(1-.35*k),z*(1-.2*k));this.mouseNose.scale.set(1,1,.5);this.mouse.visible=true;
      if(!this.looks.quiet)this.mouse.position.addScaledVector(_to.set(Math.sin(this.mouse.rotation.y),0,Math.cos(this.mouse.rotation.y)),dt*.025);
    }else if(!this.mouseRun)this.mouse.visible=false;
  }

  // ctx: { mods, feet: Vector3, center: Vector3, facing, power (your bubbles' power), dropXp(xp) }
  update(dt, ctx) {
    const { mods: M, feet, center, power } = ctx;
    const E = this.enemies, fx = this.fx;
    this.clock = (this.clock || 0) + dt;
    this.bursts.update(dt, center, feet);
    this.tickClouds(dt);
    this.tickWhirls(dt);
    this.tickLights(dt, M, feet);
    this.tickBounty(dt, M, feet, ctx.growTotal);
    this.tickWanted(dt, M);
    this.tickGhosts(dt, M, power);
    this.tickBombs(dt);
    this.tickRockets(dt);
    this.house.update(dt, ctx);
    this.chordReady.visible=this.bathReady.visible=false;
    this.mirrorState(center,!!M.reflect&&ctx.mirrorReady,!!M.reflect&&ctx.mirrorActive,dt,ctx.levelSafeT);

    // a low-health boost (while "low-health"): steam pours off you while it holds, a burst of it as it starts
    if(ctx.steaming&&!this.steamOn){this.looks.steam(center,true);sfx.gadgetFizz();ctx.pulse?.(.35);}
    this.steamOn=!!ctx.steaming;
    if(this.steamOn&&(this.steamT=(this.steamT??0)-dt)<=0){this.steamT=LOOK.num('gadget-steam-gap',.12);this.looks.steam(center);}

    // timed effects: every N s, do what's in the block
    const cd = M.cooldownScale ?? 1;
    for (const T of M.timed) {
      const k = T.effects.some((ef) => ef.kind === 'turret') ? cd * M.turretUp.rate : cd;   // turret-up rate= (Budding): little jellies come sooner
      if (this.every(T.key, dt, T.every * k, T.first * k)) { if (cd < 1) bus.emit('tempo_fire', { pos: center }); for (const ef of T.effects) this.fire(ef, ctx); }
      else for(const ef of T.effects) {
        if(ef.kind==='bubble-ring'&&this.t[T.key]<LOOK.num('gadget-bath-prepare',.3)){
          this.bathReady.visible=true;this.bathReady.position.copy(center);
          const r=.026+.018*this.t[T.key]/LOOK.num('gadget-bath-prepare',.3);
          this.bathReady.children.forEach((m,i)=>{const a=i/8*Math.PI*2;m.position.set(Math.cos(a)*r,0,Math.sin(a)*r);});
        }
        if(ef.kind==='orb'&&this.t[T.key]<LOOK.num('gadget-orb-prepare',.4))this.bubbles?.looks.gather('lightning',center,1-this.t[T.key]/LOOK.num('gadget-orb-prepare',.4),1);   // static gathering at the bell
        if(ef.kind==='cone'&&this.t[T.key]<LOOK.num('gadget-cone-prepare',.35))this.bubbles?.looks.gather('fire',center,1-this.t[T.key]/LOOK.num('gadget-cone-prepare',.35),1);   // flame gathering at the bell
        if(ef.look==='chord'&&this.t[T.key]<LOOK.num('gadget-chord-prepare',.25)) {
          this.chordReady.visible=true;this.chordReady.position.copy(feet).y+=.004;
          this.chordReady.scale.setScalar(ef.radius*(.25+.35*(1-this.t[T.key]/LOOK.num('gadget-chord-prepare',.25))));
          this.bursts.pickPrepare(center,1-this.t[T.key]/LOOK.num('gadget-chord-prepare',.25));
        }
      }
    }

    // orbit-lights: bulbs circle you and sting whatever they brush
    const O = M.orbit, n = O ? Math.min(O.count, this.bulbs.length) : 0;
    this.orbit += dt * 3.2;
    this.bulbs.forEach((b, i) => {
      b.visible = i < n;
      if (i >= n) return;
      const a = this.orbit + (i / n) * Math.PI * 2;
      b.rotation.y = -a;   // it flies the way it circles
      b.position.set(center.x + Math.cos(a) * O.radius, center.y + Math.sin(this.orbit * 2 + i) * 0.006, center.z + Math.sin(a) * O.radius);
      for (const e of this.near(b.position, 0.008)) {
        if ((e.fairyT || 0) > 0) continue;
        e.fairyT = 0.4;this.companions.pop(b);
        this.looks.contact(E.center(e),this.looks.color,.007);sfx.gadgetFairy();ctx.pulse?.(.06);
        bus.emit('damage_taken', { targetId: e.id, amount: power * O.dmg, color: '#ffe7a8', source: 'orbit-lights', feedback: { soft: true } });
      }
    });
    if (n) for (const e of E.list) if (e.fairyT > 0) e.fairyT -= dt;
    this.companions.fairy(n, center, dt);

    // beam: focused moonlight burns the nearest enemy
    this.beam.visible = false;
    this.focus.visible=false;this.focusKick=Math.max(0,this.focusKick-dt*8);
    const Bm = M.beam;
    let ticked = false;
    if (Bm) {
      const e = this.near(center, Bm.range)[0];
      if (e) {
        const c = E.center(e);
        if(this.focusTarget!==e){this.focusTarget=e;this.focusAge=0;sfx.gadgetFocus(true);}
        this.focusAge+=dt;
        this.focus.visible=true;this.focus.position.copy(c).y+=e.r*.55;
        const r=Math.max(.006,e.r*.7),settle=Math.exp(-this.focusAge*12);
        this.focusRing.scale.setScalar(r*(1+settle*.7-this.focusKick*.2));
        this.focusCore.scale.setScalar(r*(.24+this.focusKick*.14));
        this.beam.visible = true;
        this.beam.position.copy(c).setY(c.y - e.r * 0.5);
        this.beam.scale.y=LOOK.num('gadget-focus-height',.22)/.5;
        this.beam.material.opacity = LOOK.num('gadget-focus-opacity',.12) + .02*Math.sin(this.orbit*3);
        if (this.every('beam', dt, Bm.tick)) {
          fx.wild?.moonbeam(_to.copy(c).setY(c.y-e.r),e.r,this.beam.material.color);
          ticked=true;this.focusKick=1;sfx.gadgetFocus();ctx.pulse?.(.08);
          bus.emit('damage_taken', { targetId: e.id, amount: power * Bm.dmg, color: '#ffd27a', source: 'beam', feedback:{soft:true} });   // a hit, as the bulbs' and the glow's (hits-only bonuses, overkill); soft: steady, so no white strobe (a glow in its colour)
          fx.impact(c, 0xfff0a0, Math.max(0.006, e.r * 0.7), 4);   // every burn shows where it lands
          if (Math.random() < 0.4) fx.puff(c, 0x8a8078, 0.006, 0.4);
        }
        this.companions.magnify(center, c, e, this.focusAge, dt, ticked);
      }
    }
    if(!this.focus.visible){this.focusTarget=null;this.focusAge=0;this.companions.magnify(center,null);}

    // aura: a soft glow around you that stings anything inside it
    const A = M.aura;
    this.aura.visible = !!A;
    if (A) {
      const r = A.radius;
      const floor = E.groundUnder(feet) ?? feet.y;
      follow(this.aura, this.world, feet, r, floor);   // on the ground under you, in a jump too: fainter the higher you are, for it reaches no further than r
      const u = this.aura.material.uniforms, quiet = this.looks.quiet;
      u.uCharge.value = 1; u.uOpacity.value = LOOK.num('treasure-aura-glow', 0.55) * Math.max(0.3, 1 - Math.max(0, feet.y - floor) / r);
      if (!quiet) u.uTime.value += dt * 0.6;   // its bands drift
      this.auraPulse += dt;
      if (this.every('aura', dt, A.tick)) {
        const stung = this.near(center, r);
        if (stung.length && !quiet) this.auraPulse = 0;   // the sting: the whole glow flashes at once (it hits everything inside together); never a strobe when quiet
        for (const e of stung) {this.looks.contact(E.center(e),this.stickColor,.005);sfx.gadgetAura(1);bus.emit('damage_taken', { targetId: e.id, amount: power * A.dmg, color: '#8aff9f', source: 'aura', feedback: { soft: true } });}
      }
      u.uPulse.value = this.auraPulse < 0.25 ? this.auraPulse / 0.25 : -1;
      // sparks fizz off its rim
      if (!quiet && !fx.low() && (this.auraSpark = (this.auraSpark ?? 0) - dt) <= 0) {
        this.auraSpark = LOOK.num('treasure-aura-spark-gap', 0.12);
        const a = Math.random() * Math.PI * 2;
        fx.glow.emit(_to.set(feet.x + Math.cos(a) * r, feet.y + 0.004, feet.z + Math.sin(a) * r), this.stickColor, 0.005, 0.001, 0.4, 0.8, _up.set(Math.cos(a) * 0.01, 0.04, Math.sin(a) * 0.01), 0.08);
      }
      // the stick circles the bell, tilted
      const s = this.stick, a = this.orbit * 0.7;
      s.visible = true;
      s.position.set(center.x + Math.cos(a) * 0.045, center.y + 0.006 + (quiet ? 0 : Math.sin(this.orbit * 1.3) * 0.004), center.z + Math.sin(a) * 0.045);
      s.rotation.set(0.5, -a, quiet ? 0.6 : 0.6 + Math.sin(this.orbit) * 0.3);
      if (this.wild) { s.position.set(center.x, center.y + 0.004, center.z); s.rotation.set(quiet ? 0 : 0.12 * Math.sin(this.orbit * 0.6), quiet ? 0 : -a * 0.5, 0); }   // the wreath sits round the bell, turning
      s.scale.setScalar(s.userData.size);
      s.userData.color.copy(this.wild ? _white : this.stickColor).lerp(_white, 0.35 + (this.auraPulse < 0.15 ? 0.2 : 0));
      s.userData.opacity = 1;
    } else this.stick.visible = false;

    // still-heal (Damp Sponge): standing still on the ground opens a healing floor zone under you
    const H = M.stillHeal;
    const healActive = !!(H && (ctx.stillT || 0) >= H.wait);
    if (healActive) {
      const Z = this.healZone;
      if (!Z.visible || Z.scale.x !== H.radius || Math.hypot(feet.x - Z.position.x, feet.z - Z.position.z) > 0.005) { Z.position.copy(feet); drape(Z, this.world, H.radius, E.crawl ? 5 : undefined); }   // (you stand still in it: laid once)
      this.healZoneAlpha = Math.min(1, this.healZoneAlpha + dt * 5);
      ctx.heal?.(H.health * dt);
      if (!this.looks.quiet) this.healZone.material.uniforms.uTime.value += dt * 0.4;
    } else {
      this.healZoneAlpha = Math.max(0, this.healZoneAlpha - dt * 6);
    }
    this.healZone.visible = this.healZoneAlpha > 0.01;
    this.healZone.material.uniforms.uOpacity.value = this.healZoneAlpha * LOOK.num('treasure-sponge-glow', 0.65);
    this.tickSponge(dt, healActive, H, feet);
    this.tickSprout(dt, feet);

    // touch-sting (Lion's Mane): whatever touches you gets stung
    const Tc = M.touch;
    if (Tc && this.every('touch', dt, Tc.every)) for (const e of this.near(center, (ctx.radius || 0.03) + Tc.reach)) {
      bus.emit('damage_taken', { targetId: e.id, amount: power * Tc.dmg, color: '#ffc8e6', source: 'touch' });
      fx.puff(E.center(e), 0xffc2e6, 0.006, 0.2);
    }

    // touch-zap (Static Skin): a bug touching you is zapped and Stunned, once every `each` s per bug
    const Tz = M.touchZap;
    if (Tz && this.every('touchZap', dt, 0.1)) for (const e of this.near(center, (ctx.radius || 0.03) + Tz.reach)) {
      if (this.clock < (e.zappedAt ?? -1e9) + Tz.each) continue;
      e.zappedAt = this.clock;
      this.bubbles?.zap(center, E.center(e), 0);
      bus.emit('damage_taken', { targetId: e.id, amount: power * Tz.dmg, color: '#fff27a', source: 'touch' });
      bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: Tz.stun });
      ctx.pulse?.(0.2);
    }

    // orb (Ball Lightning): each ball drifts on, zapping every bug it passes once
    for (const o of this.orbs) {
      o.t -= dt;
      const step = o.speed * dt;
      if (this.world.cast(o.m.position, o.dir, step + 0.004)) o.t = 0;
      o.m.position.addScaledVector(o.dir, step);
      this.fx.orbTick(o.m, dt);
      if (fx.wild && (o.crackle = (o.crackle ?? 0) - dt) <= 0) { o.crackle = 0.07; fx.wild.ball(o.m.position, o.dir, o.speed, o.radius); }
      for (const e of this.near(o.m.position, o.radius)) {
        if (o.hit.has(e)) continue;
        o.hit.add(e);
        this.bubbles?.zap(o.m.position, E.center(e), o.hit.size - 1);
        fx.splat(_to.set(e.pos.x, E.floorBelow(e.pos, e.pos.y), e.pos.z), LOOK.color('lightning-scorch', '#2a2620'), 0.008, 'scorch');   // a scorch under it (harmless, fades)
        bus.emit('damage_taken', { targetId: e.id, amount: power * o.dmg, color: '#fff27a', source: 'lightning' });
      }
      if (o.t <= 0) { fx.impact(o.m.position, o.m.userData.orb.c, 0.012, 6); sfx.elementHit('lightning'); fx.free(o.m); o.hit.clear(); }
    }
    this.orbs = this.orbs.filter((o) => o.t > 0);

    // toy-mouse: now and then it scurries to the nearest enemy and slams into it
    const Mo = M.mouse;
    this.mouseReady.visible=false;
    if(Mo&&!this.mouseRun&&(this.t.mouse??Mo.every*cd*.6)>0&&(this.t.mouse??Mo.every*cd*.6)<LOOK.num('gadget-mouse-prepare',.25)){
      this.mouseReady.visible=true;this.mouseReady.position.copy(center).y+=.035;
      if(!this.looks.quiet)this.mouseReady.rotation.z+=dt*18;
      ctx.pulse?.(.08);
    }
    if (!Mo) { this.mouse.visible = false; this.mouseRun = null; }
    else {
      if (this.mouseRun) this.t.mouse = Math.max(0, this.t.mouse - dt);   // the timer runs on through the chase; one due by then waits for this mouse to finish
      else if (this.every('mouse', dt, Mo.every * cd)) {
        const prey = this.near(center, 1.2, { proxies: false })[0];
        if (prey) {
          this.mouseRun = { prey, t: 0 };
          const a = Math.random() * Math.PI * 2;
          this.mouse.position.set(feet.x + Math.cos(a) * 0.06, feet.y, feet.z + Math.sin(a) * 0.06);   // it winds up beside you
          this.mouse.visible = true;
          this.mouseSize = Mo.size; this.mouse.scale.setScalar(Mo.size);this.mouseNose.scale.setScalar(1);this.mouse.rotation.set(0,0,0);
          this.mouseAfter=0;sfx.gadgetMouse('wind');ctx.pulse?.(.2);
        }
      }
      const run = this.mouseRun;
      if (run) {
        this.mouse.visible=true;
        run.t += dt;
        if (run.prey?.dead) run.prey = this.near(this.mouse.position, 0.6, { proxies: false })[0] || null;
        const to = run.prey ? _to.copy(run.prey.pos) : null;
        if (!to || run.t > 4) { this.mouseRun = null; this.mouse.visible = false; }
        else {
          const m = this.mouse.position, d = Math.hypot(to.x - m.x, to.z - m.z), step = Math.min(d, Mo.speed * dt);
          if (d > 1e-6) { m.x += (to.x - m.x) / d * step; m.z += (to.z - m.z) / d * step; this.mouse.rotation.y = Math.atan2(to.x - m.x, to.z - m.z); }
          m.y += (to.y - m.y) * Math.min(1, dt * 10);
          this.mouseKey.rotation.z += dt * 18;                    // the key winds down as it runs
          const scurry=this.looks.quiet?0:Math.sin(run.t*LOOK.num('gadget-mouse-scurry',50));
          this.mouse.rotation.z=scurry*.09;this.mouseBody.position.y=.006+Math.abs(scurry)*.0015;
          if(Mo.splash&&!this.looks.quiet&&(this.mouseDust=(this.mouseDust??0)-dt)<=0){this.mouseDust=.09;fx.puff(m.clone().setY(m.y+.003),0xd8d0c8,.004*Mo.size,.4);}   // a big mouse kicks up dust
          this.mouseTail.rotation.y=scurry*.28;
          if(Math.floor(run.t*5)!==Math.floor((run.t-dt)*5))sfx.gadgetMouse('run');
          if (d < 0.012 * Mo.size + run.prey.r) {
            fx.puff(m.clone().setY(m.y + 0.008), 0xd8d0c8, 0.02 * Mo.size, 0.3);
            // the slam: the prey, and with splash everything close to the mouse
            const hit = Mo.splash ? this.near(m, Mo.splash, { proxies: false }) : [run.prey];
            if (!hit.includes(run.prey)) hit.push(run.prey);
            for (const e of hit) {
              bus.emit('damage_taken', { targetId: e.id, amount: power * Mo.dmg, color: '#ffe7a8', source: 'toy-mouse' });
              if (Mo.push) bus.emit('knockback', { targetId: e.id, dir: e.pos.clone().sub(m).setY(0).normalize(), force: Mo.push });
              this.looks.contact(E.center(e),this.looks.color,Math.max(.012,e.r*.7));
            }
            this.looks.spring(m);
            if (Mo.splash && fx.wild) fx.wild.slam(m, Mo.splash, this.looks.color);
            else if (Mo.splash) { fx.ring(m.clone().setY(m.y + 0.004), this.looks.color.getHex(), Mo.splash, 0.45); this.looks.studs(m.clone().setY(m.y + 0.01), this.looks.color, 8); }
            this.looks.arc(m,.025*Mo.size,this.looks.color,.22);sfx.gadgetMouse(Mo.splash?'slam':'hit');if(!this.looks.quiet)juice.feel(Mo.splash?'impact':'hit-big');ctx.pulse?.(.35);
            this.mouse.scale.set(1.2*Mo.size,.65*Mo.size,.8*Mo.size);this.mouseNose.scale.set(1,1,.5);
            this.mouseRun = null; this.mouseAfter=LOOK.num('gadget-mouse-after',.24);
          }
        }
      }
    }

    // bricks on the floor: the first enemy on the ground to step on one takes the hit
    for (const b of this.bricks) {
      b.t -= dt;
      b.age+=dt;const body=b.m.userData.body;
      if (!b.landed) this.fallBrick(b, dt);   // dropped in mid-jump or up a wall: it falls to whatever is under it
      const drop=LOOK.num('gadget-brick-drop',.16),u=Math.min(1,b.age/drop);
      body.position.y=this.looks.quiet?0:LOOK.num('gadget-brick-lift',.02)*(1-u)*(1-u)+Math.sin(Math.max(0,u-.65)/.35*Math.PI)*.002;
      body.rotation.z=this.looks.quiet?0:(1-u)*.1;
      body.scale.set(1,this.looks.quiet?1:1+.035*Math.sin(b.age*3),1);
      const stepped = (e) => (e.proxy ? !E.inAir(e) : !e.T.fly);
      const hit = b.landed && this.near(b.m.position, 0.012 * b.size).find(stepped);
      if (hit) {
        const hurt = b.burst ? this.near(b.m.position, b.burst) : [hit];
        for (const e of hurt) bus.emit('damage_taken', { targetId: e.id, amount: power * b.dmg, color: '#ff8a6a', source: 'brick' });
        fx.puff(b.m.position, this.looks.color.getHex(), 0.02 * b.size, 0.3);
        if (b.burst) this.looks.arc(b.m.position.clone().setY(b.m.position.y + 0.003), b.burst, this.looks.color, .35);
        this.looks.studs(b.m.position,this.looks.color);sfx.gadgetBrick(true);ctx.pulse?.(.2);
        for(const e of hurt)this.looks.contact(E.center(e),this.looks.color,.009);
        b.t = 0;
      }
      if (b.t <= 0) this.group.remove(b.m);
    }
    this.bricks = this.bricks.filter((b) => b.t > 0);

    // marbles rolling: bounce off walls, bowl through enemies
    for (const mb of this.marbles) {
      mb.t -= dt;
      const step = mb.speed * dt;
      const R = 0.007 * mb.size, wall = this.world.cast(mb.m.position, mb.dir, step + R);
      if (wall) {
        const nrm = wall.normal.clone().setY(0).normalize(); mb.dir.addScaledVector(nrm, -2 * mb.dir.dot(nrm)).normalize();
        // pinball: each of the first `bounces` wall hits makes it hit harder, and it can bowl the same bugs again
        const pin = mb.bounced < mb.bounces; if (pin) { mb.bounced++; mb.dmg = mb.first * (1 + mb.grow * mb.bounced); mb.hit.clear(); }
        const loud = Math.min(6, mb.bounced);   // the look and sound of a bounce stop growing here
        this.looks.contact(wall.point||mb.m.position,this.looks.color,R*(pin?.5+.15*loud:.5));sfx.gadgetMarble('wall',pin?loud:0);
      }
      const previous=_to.copy(mb.m.position);
      mb.m.position.addScaledVector(mb.dir, step);
      this.fallMarble(mb, R, dt);
      mb.m.rotateOnAxis(new THREE.Vector3(mb.dir.z, 0, -mb.dir.x), step / R);
      mb.trailT-=dt;
      if(mb.trailT<=0){mb.trailT=LOOK.num('gadget-marble-trail-gap',.045);
        if(!this.looks.quiet)this.looks.streak(mb.trailAt,mb.m.position,this.looks.color,LOOK.num('gadget-marble-trail-width',.0014),.2);
        mb.trailAt.copy(mb.m.position);sfx.gadgetMarble('roll');}
      for (const e of this.near(mb.m.position, R + 0.001)) {
        if (mb.hit.has(e)) continue;
        mb.hit.add(e);
        bus.emit('damage_taken', { targetId: e.id, amount: power * mb.dmg, color: '#9fd8ff', source: 'marble' });
        const at=E.center(e);this.looks.contact(at,this.looks.color,R*.6);
        this.looks.streak(previous,at,this.looks.color,.002,.15);sfx.gadgetMarble('hit');ctx.pulse?.(.15);
      }
      if (mb.t <= 0) { this.group.remove(mb.m); mb.hit.clear(); }
    }
    this.marbles = this.marbles.filter((mb) => mb.t > 0);
  }

  // one timed effect going off (TIMED_WORDS in words.js)
  fire(ef, ctx) {
    const { feet, center, power } = ctx;
    const E = this.enemies, fx = this.fx;
    if (ef.kind === 'ring') {
      const blue = ef.look === 'fire' && this.bubbles?.looks.isBlue(ctx.mods?.element?.fire), col = new THREE.Color(blue ? this.bubbles.looks.fireBlue.flame : ef.color);
      if (ef.look === 'fire') this.infernoRing(ef, ctx, col, blue);
      else if(ef.look==='chord'){
        this.bursts.chord(feet,ef.radius,col,ef.show);
        sfx.gadgetChord();ctx.pulse?.(.3);
      }else if(ef.look==='needles'){
        this.looks.arc(feet.clone().setY(feet.y+.004),.025,col,.18);sfx.gadgetNeedles();ctx.pulse?.(.25);
      }
      else { fx.ring(feet.clone().setY(feet.y + 0.004), col.getHex(), ef.radius, fx.wild ? Math.max(ef.show, 0.4) : ef.show, ef.chill || ef.freeze ? 'frost' : ef.push ? 'wind' : 'water'); sfx.ringPulse(ef.chill || ef.freeze ? 'cold' : ef.push ? 'gust' : 'plain'); }   // once per ring, not per bug
      const stung = [];
      for (const e of this.near(center, ef.radius, { proxies: ef.elites })) {
        if (ef.look === 'fire' && !e.dead) this.bubbles?.looks.fireLaunch(E.center(e, _to), e.r * 0.7, blue);   // a lick of flame on each bug it stings
        if(ef.look==='chord'||ef.look==='needles'){
          const at=E.center(e);
          this.looks.contact(at,col,Math.max(.006,e.r*.6));
          if(ef.look==='needles')stung.push({at,e});
          else{this.looks.streak(at.clone().add(new THREE.Vector3(-.009,.004,0)),at.clone().add(new THREE.Vector3(.009,.004,0)),col,.001,.18);if(stung.length<6){stung.push(at);this.bursts.note(at,col);}}
        }
        if (ef.dmg) bus.emit('damage_taken', { targetId: e.id, amount: power * ef.dmg, color: ef.color, source: 'ring' });
        if (ef.push) bus.emit('knockback', { targetId: e.id, dir: e.pos.clone().sub(feet).setY(0).normalize(), force: ef.push });
        if (ef.freeze) bus.emit('status_applied', { targetId: e.id, status: 'freeze', duration: ef.freeze });
        if (ef.slow) bus.emit('status_applied', { targetId: e.id, status: 'slow', duration: ef.slow });
        if (ef.chill) bus.emit('status_applied', { targetId: e.id, status: 'chill', duration: ef.chill });
        if (ef.stun) bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: ef.stun });
      }
      if (ef.look === 'needles' && stung.length) this.bursts.needles(center, feet, ef.radius, stung, col);   // after every hit has landed
    } else if (ef.kind === 'zap') {
      const hp = (e) => (e.proxy ? 1e9 : e.hp), found = this.near(center, ef.range);
      if (ef.target === 'toughest') found.sort((a, b) => hp(b) - hp(a));   // (the sort is stable: the nearest of equals first)
      for (const e of found.slice(0, ef.count)) {
        const to = E.center(e);
        if (ef.look === 'bolt') { this.bubbles?.zap(center, to, 0); fx.wild?.skyBolt(to, E.floorBelow(to, e.pos.y)); ctx.pulse?.(.2); }
        else { if (fx.wild) { fx.wild.spark(center, to, fx.wild.cols.storm, 0.02); fx.ring(to, fx.wild.cols.storm, Math.max(0.02, e.r * 1.6), 0.3, 'bolt'); } else this.looks.signal(center,to); sfx.gadgetRemote();ctx.pulse?.(.12); }
        bus.emit('damage_taken', { targetId: e.id, amount: power * ef.dmg, color: ef.look === 'bolt' ? '#fff27a' : '#9fd8ff', source: ef.look === 'bolt' ? 'lightning' : 'zap' });
      }
    } else if (ef.kind === 'shards') {
      const shard = new THREE.Color(LOOK.color('ice-shard', '#cfefff'));
      for (const e of this.near(center, ef.range).slice(0, ef.count)) {
        const to = E.center(e);
        this.looks.streak(center, to, shard, LOOK.num('ice-shard-streak', 0.0016), 0.2, 'needle');
        fx.impact(to, shard.getHex(), e.r * 0.5, 6);
        fx.ice.shatter(to, 3, e.r * 0.25, 0.4, e.pos.y);
        bus.emit('damage_taken', { targetId: e.id, amount: power * ef.dmg, color: '#bff4ff', source: 'shards' });
        bus.emit('status_applied', { targetId: e.id, status: 'chill', duration: ef.chill });
      }
      sfx.iceShatter(false);
    } else if (ef.kind === 'orb') {
      const near = this.near(center, 0.45)[0], dir = (near ? E.center(near, _cone).sub(center) : _cone.set(Math.sin(ctx.facing), 0, Math.cos(ctx.facing))).setY(0);
      if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1);
      const m = fx.orb(LOOK.color('ball-lightning', '#ffe45c'), LOOK.num('ball-lightning-size', 0.0065));
      m.position.copy(center);
      this.orbs.push({ m, dir: dir.clone().normalize(), t: ef.life, speed: ef.speed, radius: ef.radius, dmg: ef.dmg, hit: new Set() });
      this.bubbles?.looks.launch('lightning', center, 1); sfx.elementLaunch('lightning'); ctx.pulse?.(0.3);
    } else if (ef.kind === 'brick') {
      const g = this.brickMesh();
      g.position.copy(feet);
      g.rotation.y = Math.random() * Math.PI;
      g.scale.setScalar(ef.size);
      g.userData.body.position.set(0,0,0);g.userData.body.rotation.set(0,0,0);g.userData.body.scale.setScalar(1);
      this.group.add(g);
      this.bricks.push(Object.assign(g.userData.state ||= {}, { m: g, t: ef.last, age:0, dmg: ef.dmg, size: ef.size, burst: ef.burst, landed: false, vy: 0, fell: 0 }));
      sfx.gadgetBrick();ctx.pulse?.(.15);
      while (this.bricks.length > ef.most) this.group.remove(this.bricks.shift().m);
    } else if (ef.kind === 'marble') {
      const m = this.marbleMesh();m.rotation.set(0,0,0);
      m.scale.setScalar(ef.size);
      m.position.copy(feet).setY(feet.y + 0.007 * ef.size);
      this.group.add(m);
      const state = m.userData.state ||= { dir: new THREE.Vector3(), hit: new Set(), trailAt: new THREE.Vector3() };
      state.vy = 0;
      state.dir.set(Math.sin(ctx.facing), 0, Math.cos(ctx.facing)); state.hit.clear(); state.trailAt.copy(m.position);
      this.marbles.push(Object.assign(state, { m, t: ef.life, speed: ef.speed, dmg: ef.dmg, first: ef.dmg, size: ef.size, trailT:0, bounces: ef.bounces, grow: ef.grow, bounced: 0 }));
      sfx.gadgetMarble('launch');ctx.pulse?.(.2);
    } else if (ef.kind === 'lash') {
      if (ef.all) ctx.lashAll?.(ef.dmg);
      else {
        const e = ctx.from != null && this.near(center, ef.range).find((x) => x.id === ctx.from);
        if (e) ctx.lash?.(e, ef.dmg);
      }
    } else if (ef.kind === 'grab') {
      if (ctx.grab?.(ef)) ctx.pulse?.(0.3);
    } else if (ef.kind === 'reach-flare') {
      // the tentacles flare out: a ring on the floor out to the new reach, the bell swelling
      const r = ctx.flare?.(ef.mult);
      if (r) { fx.ring(feet.clone().setY(feet.y + 0.004), new THREE.Color(LOOK.color('lash-trace', '#2ee9ff')).getHex(), r, 0.4, 'light'); sfx.lashDraw(); ctx.pulse?.(0.3); }
    } else if (ef.kind === 'ink') {
      ctx.ink?.(ef);
      this.inkSquirt(feet, center, ef.radius);
      sfx.inkSquirt();
      ctx.pulse?.(0.3);
    } else if (ef.kind === 'dash') {
      ctx.dash?.(ef.speed, ef.time, ef);
    } else if (ef.kind === 'bubble-ring') {
      ctx.bubbleRing?.(ef.count, ef.dmg);
    } else if (ef.kind === 'turret') {
      ctx.turret?.(ef);
    } else if (ef.kind === 'xp') {
      ctx.dropXp?.(ef.xp);
      this.sproutT = 0;   // Houseplant: a sprout blooms at your feet
      if (!fx.low()) for (let i = 0; i < 6; i++) {
        const a = Math.random() * 6.283, d = 0.006 + Math.random() * 0.016;
        fx.glow.emit(_to.set(feet.x + Math.cos(a) * d, feet.y + 0.004, feet.z + Math.sin(a) * d), i % 2 ? this.goldColor : this.leafColor, LOOK.num('treasure-sprout-mote', 0.014), 0.003, 0.7, 0.9, _up.set(Math.cos(a) * 0.015, 0.04 + Math.random() * 0.03, Math.sin(a) * 0.015), 0.02);
      }
      sfx.plantBloom(); ctx.pulse?.(0.15);
    } else if (ef.kind === 'cone') this.cone(ef, ctx);
    else if (ef.kind === 'cloud') this.cloud(ef, ctx);
    else if (ef.kind === 'pass-stacks') this.passStacks(ef, ctx);
    else if (ef.kind === 'heal') {
      // at most `most` a second: the times this one healed in the last second
      const times = (this.heals ||= new Map()).get(ef)?.filter((at) => this.clock - at < 1) || [];
      if (times.length < ef.most && ctx.heal) { times.push(this.clock); ctx.heal(ef.health); }
      this.heals.set(ef, times);
    } else if (ef.kind === 'blob') ctx.blob?.(ef);
    else if (ef.kind === 'splash') ctx.splash?.(ef.dmg);              // Confetti Pop
    else if (ef.kind === 'next-crits') { if (this.bubbles) { this.bubbles.sureCrits += ef.count; sfx.prismCrit(); ctx.pulse?.(0.25); } }   // Whiteout
    else if (ef.kind === 'next-attack') { if (ctx.nextAttack?.(ef)) { sfx.elementLaunch('glitter'); ctx.pulse?.(0.25); } }   // Disco Bomb
    else if (ef.kind === 'whirl') this.whirl(ef, ctx);
    else if (ef.kind === 'swatter' || ef.kind === 'geyser' || ef.kind === 'puddle') this.house.fire(ef, ctx);
  }

  // cloud (Toxic Cloud): gas hangs where it went off; every 0.5 s each bug inside gets a Poison stack
  // (pw: Attack damage x 4.5, from power = Attack damage x 1.8). It shows exactly as big and as long as it works
  cloud(ef, { center, power, mods }) {
    (this.clouds ||= []).push({ at: center.clone(), r: ef.radius, t: ef.time, life: ef.time, tick: 0, pw: this.bubbles?.poisonPw ?? power * 2.5, ep: this.bubbles?.mainParams('poison', mods) });
    this.bubbles?.looks.poisonBurst(center, ef.radius);
    const C = this.clouds.at(-1); C.floor = this.enemies.floorBelow(center, center.y - 0.03);
    this.bubbles?.looks.cloudPuddle(center, ef.radius, C.floor);
    sfx.elementHit('poison');
  }
  tickClouds(dt) {
    this.tickGlobs(dt);
    if (!this.clouds?.length) return;
    const B = this.bubbles, P = B?.looks.pz, c = _to;
    for (const C of this.clouds) {
      C.t -= dt;
      if (P && !this.fx.low() && Math.random() < dt * LOOK.num('poison-cloud-bubbles', 14)) B.looks.cloudBubble(C.at, C.r, C.floor);   // bubbles rising off the puddle
      if (P && Math.random() < dt * 10) {   // the gas churning inside its real edge, thinning as it ends
        _cone.randomDirection().multiplyScalar(C.r * 0.7 * Math.random()).add(C.at);
        this.fx.glow.emit(_cone, Math.random() < 0.5 ? P.gas : P.blob, C.r * 0.35, C.r * 0.6, 0.5, 0.3 * Math.min(1, C.t / 0.6));
      }
      if ((C.tick -= dt) > 0) continue;
      C.tick = 0.5; B?.looks.cloudPulse(C.at, C.r, C.floor);
      for (const e of this.near(C.at, C.r)) if (B && !e.dead) B.poison(e, C.pw, C.ep);
    }
    this.clouds = this.clouds.filter((C) => C.t > 0);
  }

  // whirl (Cyclone): a whirlwind rises at the nearest bug within range and holds for its time, pulling every bug in it to
  // its middle. Nothing in range, nothing rises
  // (Pocket Vacuum's, an on-attack one, also stings with dmg= and keeps to most= at once)
  whirl(ef, { center, pulse, power = 0 }) {
    if (ef.most && (this.whirls?.length || 0) >= ef.most) return;
    const E = this.enemies, e = this.near(center, ef.range, { proxies: ef.dmg > 0 })[0];
    if (!e) return;
    const at = E.center(e, _to).clone();
    at.y = e.proxy ? E.floorBelow(at, e.pos.y) : e.pos.y;
    (this.whirls ||= []).push({ at, r: ef.radius, t: ef.time, life: ef.time, pull: ef.pull, swirl: 0, streak: 0, turn: Math.random() * 6, dmg: (ef.dmg || 0) * power, sting: 0.5 });
    if (this.fx.wild) this.fx.wild.whirl(at, ef.radius, ef.time);
    else this.fx.ring(at.clone().setY(at.y + 0.003), 0xffffff, ef.radius, 0.35);
    this.fx.wind.swirl(at, ef.radius);
    sfx.windLaunch(); pulse?.(0.25);
  }
  tickWhirls(dt) {
    if (!this.whirls?.length) return;
    const W = this.fx.wind;
    for (const w of this.whirls) {
      w.t -= dt;
      w.turn += dt * 7;
      if ((w.swirl -= dt) <= 0) { w.swirl = 0.22; W.swirl(w.at, w.r); }
      if ((w.streak -= dt) <= 0) {   // air racing round its edge, a few streaks at a time
        w.streak = 0.06;
        for (let k = 0; k < 2; k++) {
          const a = w.turn + k * Math.PI;
          _to.set(w.at.x + Math.cos(a) * w.r * 0.9, w.at.y + w.r * (0.2 + 0.5 * Math.random()), w.at.z + Math.sin(a) * w.r * 0.9);
          _cone.set(-Math.sin(a), 0, Math.cos(a));
          W.streaks(_to, _cone, 1, 0.5, w.r * 0.8);
        }
        if (w.pull > 0.4) {   // a strong pull (Pocket Vacuum): air racing in from the rim to the middle
          const a = Math.random() * Math.PI * 2;
          _to.set(w.at.x + Math.cos(a) * w.r, w.at.y + w.r * 0.15 * Math.random(), w.at.z + Math.sin(a) * w.r);
          _cone.set(-Math.cos(a), 0, -Math.sin(a));
          W.streaks(_to, _cone, 2, 1.6, w.r * 0.7);
        }
      }
      const sting = w.dmg > 0 && (w.sting -= dt) <= 0;   // dmg=: every 0.5 s each bug in it is stung
      if (sting) w.sting += 0.5;
      for (const e of this.near(w.at, w.r, { proxies: w.dmg > 0 })) {
        if (sting && !e.dead) bus.emit('damage_taken', { targetId: e.id, amount: w.dmg, color: '#dff4ff', source: 'whirl' });
        if (e.proxy) continue;   // Elites and the Boss are hit, never pulled
        _cone.set(w.at.x - e.pos.x, 0, w.at.z - e.pos.z);
        const d = _cone.length();
        if (d > 0.006) bus.emit('knockback', { targetId: e.id, dir: _cone.divideScalar(d), force: Math.min(d - 0.004, w.pull * dt) });
      }
    }
    this.whirls = this.whirls.filter((w) => w.t > 0);
  }

  // pass-stacks (Burst Sac): the dead bug's stacks pass to every bug round it
  passStacks(ef, { center, power, mods, statuses }) {
    const n = statuses?.[ef.status] || 0, B = this.bubbles;
    if (!n || !B) return;
    B.looks.poisonBurst(center, ef.radius);
    sfx.elementHit('poison');
    for (const e of this.near(center, ef.radius)) if (!e.dead) {
      B.poison(e, B.poisonPw ?? power * 2.5, B.mainParams('poison', mods), n);
      if (this.globs.length < 24) this.globs.push({ from: center.clone(), e, t: 0, dur: LOOK.num('poison-glob-time', 0.3) });   // (the stacks are already on it: this is the look)
    }
  }
  // a Burst Sac glob flies its arc from the dead bug to the one it infected, a burst where it lands
  tickGlobs(dt) {
    if (!this.globs.length) return;
    const B = this.bubbles, E = this.enemies, to = _cone, p = _to;
    for (const g of this.globs) {
      g.t += dt;
      const k = Math.min(1, g.t / g.dur);
      E.center(g.e, to);
      p.lerpVectors(g.from, to, k); p.y += Math.sin(k * Math.PI) * 0.025;   // a little arc
      B.looks.globTrail(p, 0.007 * (1 - k * 0.4));
      if (k >= 1) { g.done = true; if (!g.e.dead) B.looks.poisonBurst(to, g.e.r * 1.4); }
    }
    this.globs = this.globs.filter((g) => !g.done);
  }

  // The Ink Cloud's squirt (Ink Cloud): a billow of near-black blue blobs bursting out round the bell and
  // hanging in the water, drops flung out, and stains on the floor under it. Opaque, not glowing: ink
  inkSquirt(feet, center, radius) {
    const fx = this.fx, ink = new THREE.Color(LOOK.color('ink-cloud', '#0b0a22')), edge = new THREE.Color(LOOK.color('ink-edge', '#26205a'));
    for (let i = 0; i < 22; i++) {   // overlapping blobs, so they run together into one cloud
      const a = Math.random() * Math.PI * 2, d = radius * 0.6 * Math.sqrt(Math.random());
      fx.puff(_to.set(center.x + Math.cos(a) * d, center.y + (Math.random() - 0.4) * 0.03, center.z + Math.sin(a) * d), (i % 7 ? ink : edge).getHex(), 0.026 + Math.random() * 0.02, 1 + Math.random() * 0.8, 0.92);
    }
    fx.burst(center, [ink.getHex(), edge.getHex()], 10, 0.004, 0.3, feet.y);
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2, d = radius * 0.8 * Math.random();
      fx.splat(_to.set(feet.x + Math.cos(a) * d, feet.y, feet.z + Math.sin(a) * d), ink.getHex(), 0.012 + Math.random() * 0.02, 'ink');
    }
  }

  // ring look="fire" (Inferno): the ring of flame out to its real reach, a flash and a burst of fire at the middle, embers thrown out
  // across it, a boom. Nothing here touches the sting: that follows in fire()
  infernoRing(ef, { feet, center, pulse }, col, blue) {
    const fx = this.fx, F = this.bubbles?.looks, k = LOOK.num('fire-inferno-flash', 0.25);
    if (fx.wild) fx.wild.blaze(feet, ef.radius, F ? F.firePalette(blue) : { flame: col, edge: col });
    else fx.ring(_to.copy(feet).setY(feet.y + 0.004), col.getHex(), ef.radius, ef.show);   // (kept in Reduce effects: it is the reach)
    fx.impact(center, col, ef.radius * k, 10);
    F?.fireDeath(center, ef.radius * LOOK.num('fire-inferno-burst', 0.45), blue);
    if (F && !fx.low() && !juice.calm) {
      const P = F.firePalette(blue), n = LOOK.num('fire-inferno-ember', 12), speed = ef.radius / ef.show;
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + 0.3;
        _cone.set(Math.cos(a) * speed, speed * 0.3, Math.sin(a) * speed);
        fx.glow.emit(_to.set(center.x + Math.cos(a) * ef.radius * 0.2, feet.y + 0.008, center.z + Math.sin(a) * ef.radius * 0.2), i % 2 ? P.ember : P.flame, LOOK.num('fire-inferno-ember-size', 0.007), 0.001, ef.show, 0.9, _cone, 0.2);
      }
    }
    sfx.fireDeath(); juice.feel('hit-big'); pulse?.(0.3);
  }

  // cone (Fire Breath): a flame cone toward the nearest bug in reach, or the way you face; everything
  // inside is hit and set alight with your Fire attack's Burn (bubbles.js ignite)
  cone(ef, { center, power, facing, mods, pulse }) {
    const E = this.enemies, B = this.bubbles, fx = this.fx, F = B?.looks, near = this.near(center, ef.range);
    const dir = (near[0] ? E.center(near[0], _cone).sub(center) : _cone.set(Math.sin(facing), 0, Math.cos(facing))).setY(0);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1);
    dir.normalize();
    const half = ef.angle * Math.PI / 360, cos = Math.cos(half);
    // release: a flash at the bell and the flame licking out along the cone (the whoosh, squeeze and shake only on a hit, below)
    const blue = !!F?.isBlue(mods?.element?.fire);   // Blue Flame: the whole breath in blue-white
    F?.fireLaunch(center, 0.012, blue);
    for (let i = 1; i <= 4; i++) for (let j = -1; j <= 1; j++) F?.fireBurn(_to.copy(dir).applyAxisAngle(UP, j * half * 0.75).multiplyScalar(ef.range * i / 4).add(center), 0.008 + 0.005 * i, { blue });
    if (F && fx.wild) fx.wild.breath(center, dir, ef.range, half, F.firePalette(blue));
    else if (F && !juice.calm) for (const side of [-1, 1]) {   // two crisp streaks along the cone's sides, so its angle and reach read even in a crowd
      _to.copy(dir).applyAxisAngle(UP, side * half).multiplyScalar(ef.range * LOOK.num('fire-edge-reach', 0.9)).add(center);
      this.looks.streak(center, _to, F.firePalette(blue).flame, LOOK.num('fire-edge-streak', 0.003), LOOK.num('fire-edge-life', 0.16));
    }
    let hit = 0;
    for (const e of near) {
      const at = E.center(e), to = at.clone().sub(center).setY(0), l = to.length();
      if (l > 1e-6 && to.dot(dir) / l < cos) continue;
      hit++;
      F?.fireHit(at, e.r, dir, undefined, blue);
      bus.emit('damage_taken', { targetId: e.id, amount: power * ef.dmg, color: '#ffa65a', source: 'cone', feedback: { element: 'fire', dir: dir.clone() } });
      if (!e.T?.fly && !e.dead) bus.emit('knockback', { targetId: e.id, dir: dir.clone(), force: knockFor(power * ef.dmg) });
      if (!e.dead) B?.ignite(e, power * 2.5, mods?.element?.fire);   // power is Attack damage x 1.8; Burn's is x 4.5
    }
    if (hit) { sfx.fireFlare(1.4); sfx.fire(1.2); pulse?.(0.3); juice.feel('hit'); }   // feedback follows a hit: an empty cone only flickers
  }

  // bomb-on-hit (Pop Rocks): stick a bomb to a bug; after `fuse` s (or on its death) it blasts nearby bugs
  attachBomb(enemy, dmg, fuse, radius) {
    if (!enemy || enemy.dead) return;
    const mesh = this.bombPool.find((m) => !m.visible);
    if (!mesh) return;
    const pos = new THREE.Vector3();
    this.enemies.center(enemy, pos);
    mesh.position.copy(pos);
    mesh.scale.setScalar(1);
    mesh.userData.color.copy(this.bombTint);
    mesh.visible = true;
    this.stickyBombs.push({ enemy, pos, t: fuse, fuse, dmg, radius, mesh, sparkT: 0 });
    sfx.popRocksFizz();
  }

  tickBombs(dt) {
    if (!this.stickyBombs.length) return;
    const E = this.enemies, fx = this.fx, hex = this.bombColor.getHex();
    for (let i = this.stickyBombs.length - 1; i >= 0; i--) {
      const b = this.stickyBombs[i];
      if (!b.enemy.dead) {
        E.center(b.enemy, b.pos);
        b.mesh.position.copy(b.pos).y += b.enemy.r * LOOK.num('treasure-popRocks-ride', 0.9);   // riding on its back, where you see it
        // the fuse: it fizzes faster, swells harder and heats toward white as it runs down
        const k = Math.min(1, Math.max(0, 1 - b.t / b.fuse)), quiet = this.looks.quiet;
        b.mesh.scale.setScalar(quiet ? 1 : 1 + (0.2 + 0.3 * k) * Math.sin((b.fuse - b.t) * (14 + 32 * k)));
        if (!quiet) b.mesh.rotation.y += dt * (2 + 8 * k);
        b.mesh.userData.color.copy(this.bombTint).lerp(this.bombHot, k * k);
        if (!fx.low() && (b.sparkT -= dt) <= 0) {
          b.sparkT = LOOK.num('treasure-popRocks-spark-gap', 0.12) * (1 - 0.65 * k);
          _rbDir.randomDirection().multiplyScalar(0.06); _rbDir.y = Math.abs(_rbDir.y) + 0.02;
          fx.glow.emit(b.mesh.position, k > 0.7 ? _white : this.bombColor, 0.005, 0.001, 0.16, 0.9, _rbDir, 0.25);
          sfx.popRocksFizz(k);
        }
      }
      b.t -= dt;
      if (b.t <= 0 || b.enemy.dead) {
        for (const e of this.near(b.pos, b.radius)) {
          bus.emit('damage_taken', { targetId: e.id, amount: b.dmg, color: this.bombColorStr, source: 'bomb-treasure' });
        }
        fx.ring(_rbPos.set(b.pos.x, E.floorBelow(b.pos, b.pos.y) + 0.004, b.pos.z), hex, b.radius, 0.35, 'light');
        fx.puff(b.pos, hex, Math.max(0.018, b.radius * 0.3), 0.35);
        fx.impact(b.pos, hex, Math.max(0.02, b.radius * 0.35), 10);
        // then two more little pops crackle round it, a candy fleck flying from each (the damage is all in the first)
        const pops = this.looks.quiet ? 1 : 3, gapS = LOOK.num('treasure-popRocks-pop-gap', 0.035);
        for (let p = 0; p < pops; p++) {
          const at = b.pos.clone(), a = p * 2.1 + Math.random(), off = p ? b.radius * 0.45 : 0;
          at.x += Math.cos(a) * off; at.z += Math.sin(a) * off;
          this.bursts.at(p * gapS, () => { this.looks.pop(at, p ? this.bombHot : this.bombColor); this.looks.flecks(at, this.bombColor, p ? 2 : 4); });
        }
        sfx.popRocksBurst();
        b.mesh.visible = false;
        b.mesh.scale.setScalar(1);
        this.stickyBombs.splice(i, 1);
      }
    }
  }

  // missile-on-hit (Toy Rocket): fire a homing rocket that steers toward the nearest living bug
  launchRocket(origin, facing, dmg, speed, turn, life) {
    const mesh = this.rocketPool.find((m) => !m.visible);
    if (!mesh) return false;
    const pos = origin.clone();
    const rise = LOOK.num('treasure-rocket-rise', 0.4);   // it lifts off straight up first, then the homing starts
    const vel = new THREE.Vector3(Math.sin(facing) * 0.15, 1, Math.cos(facing) * 0.15).normalize().multiplyScalar(speed * LOOK.num('treasure-rocket-rise-speed', 0.8));
    mesh.scale.setScalar(LOOK.num('treasure-rocket-scale', 3));
    mesh.position.copy(pos);
    mesh.lookAt(_rbTarget.copy(pos).add(vel));
    mesh.visible = true;
    this.rockets.push({ pos, vel, t: life + rise, life, rise, dmg, speed, turn, mesh, trailT: 0, bank: 0 });
    // the launch: a flare at the mouth and a whoosh (run.js squeezes the bell)
    const k = mesh.scale.x;
    this.fx.glow.emit(pos, _white, 0.016 * k, 0.003 * k, 0.1, 1);
    this.fx.glow.emit(pos, this.rocketColor, 0.026 * k, 0.006 * k, 0.16, 0.9);
    sfx.rocketLaunch();
    return true;
  }

  tickRockets(dt) {
    if (!this.rockets.length) return;
    const E = this.enemies, fx = this.fx, hex = this.rocketColor.getHex();
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i];
      r.t -= dt;
      const rising = (r.rise -= dt) > 0;   // lift-off: straight up, no homing, nothing to hit yet
      let best = null, bestD2 = Infinity;
      if (!rising) for (const e of E.list) {
        if (e.dead || e.under || e.proxy?.immune) continue;
        const d2 = E.center(e, _rbPos).distanceToSquared(r.pos);
        if (d2 < bestD2) { bestD2 = d2; best = e; _rbTarget.copy(_rbPos); }
      }
      _rbPrev.copy(r.vel);
      if (best) {
        _rbDir.copy(_rbTarget).sub(r.pos);
        if (_rbDir.lengthSq() > 1e-10) {
          _rbDir.normalize();
          _to.copy(r.vel).normalize();
          const dot = Math.max(-1, Math.min(1, _to.dot(_rbDir)));
          const step = Math.min(Math.acos(dot), r.turn * dt);
          if (step > 1e-6) {
            _rbAxis.crossVectors(_to, _rbDir);
            if (_rbAxis.lengthSq() > 1e-10) _to.applyAxisAngle(_rbAxis.normalize(), step);
            else if (dot < 0) _to.applyAxisAngle(UP, step);
            r.vel.copy(_to).normalize().multiplyScalar(r.speed);
          }
        }
      }
      r.pos.addScaledVector(r.vel, dt);
      r.mesh.position.copy(r.pos);
      r.mesh.lookAt(_rbTarget.copy(r.pos).add(r.vel));
      if (!this.looks.quiet) {   // it banks into its turns
        const yaw = (_rbPrev.x * r.vel.z - _rbPrev.z * r.vel.x) / (r.speed * r.speed * Math.max(dt, 1e-4));
        r.bank += (Math.max(-1, Math.min(1, -yaw * 0.25)) - r.bank) * Math.min(1, dt * 10);
        r.mesh.rotateZ(r.bank);
      }
      if (!fx.low() && (r.trailT -= dt) <= 0) {   // exhaust: a hot core at the nozzle and a puff of smoke left hanging
        r.trailT = LOOK.num('treasure-rocket-trail-gap', 0.025);
        const k = r.mesh.scale.x;   // the exhaust grows with the rocket
        _rbPos.copy(r.pos).addScaledVector(_to.copy(r.vel).normalize(), -0.012 * k);
        fx.glow.emit(_rbPos, this.rocketColor, 0.008 * k, 0.0015 * k, 0.14, 0.95);
        fx.glow.emit(_rbPos, this.looks.mist, 0.004 * k, 0.012 * k, rising ? 0.5 : 0.32, 0.3);
      }
      let hit = false;
      if (!rising) for (const e of E.list) {
        if (e.dead || e.under || e.proxy?.immune) continue;
        if (E.center(e, _rbPos).distanceTo(r.pos) <= e.r + 0.015) {
          bus.emit('damage_taken', { targetId: e.id, amount: r.dmg, color: this.rocketColorStr, source: 'missile-treasure', feedback: { dir: r.vel.clone().normalize() } });
          fx.impact(_rbPos, hex, Math.max(0.016, e.r * 0.7), 8);
          fx.puff(_rbPos, hex, 0.018, 0.3);
          if (!fx.low()) {   // sparks thrown on through the bug, the way it was flying
            _to.copy(r.vel).normalize();
            for (let k = 0; k < 6; k++) { _rbDir.randomDirection().multiplyScalar(0.12).addScaledVector(_to, 0.3); fx.glow.emit(_rbPos, k % 2 ? _white : this.rocketColor, 0.004, 0.001, 0.22, 1, _rbDir, 0.6); }
          }
          juice.feel('hit');
          sfx.rocketBoom();
          r.mesh.visible = false;
          this.rockets.splice(i, 1);
          hit = true;
          break;
        }
      }
      if (!hit && r.t <= 0) {
        r.mesh.visible = false;
        this.rockets.splice(i, 1);
      }
    }
  }
}
