// Wave entrances. Room coordinates are in metres and point to the visible side of
// each prop. Snap to walkable floor once, check the live flood and camera per arrival.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { CELL } from './bug-nav.js';

// x, z, tangent of the seam in the x/z plane, habitats. A shared living room at night and dawn.
const living = [
  [1.78, 2.14, 0, 'sofa shade'], [0.82, 2.16, 0, 'sofa shade'],
  [2.98, 1.12, 1.57, 'sofa window'], [3.37, 0.56, 0, 'window light'],
  [0.77, 3.84, 0, 'desk shade'], [2.16, 4.25, 0, 'console shade'],
  [4.25, 1.65, 1.57, 'kitchen cabinet'], [4.23, 3.47, 1.57, 'kitchen cabinet'],
  [3.5, 1.75, 0, 'chair window'], [2.85, 2.48, 1.57, 'table shade'],
  [1.16, 2.84, 1.57, 'table shade'], [3.14, 4.27, 0, 'door light'],
  [3.22, 3.59, 0, 'floor'], [3.85, 3.08, 1.57, 'kitchen floor'], [2.60, 3.05, 0, 'floor table'], [1.31, 3.19, 0, 'floor table'], [1.72, 3.68, 0, 'floor desk'], [2.12, 3.39, 0, 'floor'],
];
const places = { 1: living, 4: living, 2: [
  [1.34, 5.72, 0, 'sink damp'], [0.72, 5.86, 1.57, 'toilet damp'],
  [0.55, 7.04, 0, 'tub damp'], [1.36, 7.04, 0, 'tub damp'],
  [1.82, 6.39, 1.57, 'door'], [3.13, 5.89, 1.57, 'bin cabinet'],
  [3.16, 6.81, 1.57, 'cabinet shade'], [2.29, 7.45, 1.57, 'bench shade'],
  [2.64, 5.58, 1.57, 'door'], [2.64, 8.32, 0, 'door'],
], 3: [
  [0.85, 9.42, 1.57, 'bed shade'], [0.84, 10.42, 1.57, 'bed mirror'],
  [-1.05, 9.48, 1.57, 'bed shade'], [0.31, 8.99, 0, 'bed'],
  [-0.61, 8.75, 0, 'dresser shade'], [-1.32, 8.86, 1.57, 'vanity shade'],
  [1.42, 9.77, 1.57, 'closet'], [1.24, 10.76, 0, 'mirror light'],
  [1.32, 8.55, 0, 'door light'], [0.67,8.49,0,'floor dresser'], [-0.92,8.8,0,'dresser bed'],
] };
const down = new THREE.Vector3(0,-1,0);

// One static mesh per room. Tapered, forked splits with a pale broken edge.
// The shadows are only a drawing on existing floor, never a hole in collision.
function seams(points) {
  const v = [], rgb = [], width = LOOK.num('entry-seam-width', 0.0045);
  function strip(p, a, length, width, side) {
    const dx = Math.cos(a), dz = Math.sin(a);
    for (let j = 0; j < 10; j++) {
      const t = j / 9, along = length * (t - 0.5);
      const offset = width * (Math.sin(j * 4.7 + p.x) + 0.4 * Math.sin(j * 2 + p.z)) + side;
      const w = width * (0.08 + 0.92 * Math.sin(t * Math.PI));
      for (const k of [-1, 0, 1]) {
        const u = offset + k*w;
        v.push(p.x + along*dx - u*dz, p.y + 0.00025, p.z + along*dz + u*dx);
        if (k === 1) rgb.push(0.49,0.37,0.24,0.32);
        else if (!k) rgb.push(0.014,0.008,0.005,0.9);
        else rgb.push(0.08,0.05,0.03,0.16);
      }
    }
  }
  for (const p of points) {
    // The walk map includes rugs, the play gym and other low props. Keep those
    // exits for movement, but only draw on bare flooring.
    if (!p.bareFloor) continue;
    strip(p,p.a,0.137,width,0);
    strip(p,p.a + 0.41,0.059,width * 0.44,width * 0.44);
  }
  const indices = [];
  for (let i=0; i<v.length/3; i+=30) for (let j=i; j<i+27; j+=3) {
    for (const k of [j,j+1]) indices.push(k,k+1,k+3,k+3,k+1,k+4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(v,3));
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,4));
  geo.setIndex(indices);
  const mat = new THREE.MeshBasicMaterial({ vertexColors:true, transparent:true, depthWrite:false, side:THREE.DoubleSide, forceSinglePass:true });
  const m = new THREE.Mesh(geo,mat);
  m.name = 'Floor seams';
  return m;
}

export function roomExits(run) {
  const nav = run.enemies.nav;
  if (!nav?.ready || !nav.levels?.length || !places[run.stage.id] || run.stage.scene > 1) return null;
  const old = run.exits;
  if (old?.nav === nav && old.moves === nav.moves && old.seen === nav.seen && old.act === run.stage.id) return old;
  if (old) { old.mesh.removeFromParent(); old.mesh.geometry.dispose(); old.mesh.material.dispose(); }
  const points = [];
  for (const [x,z,a,tags] of places[run.stage.id]) {
    const L = nav.levels[nav.levelAt(x,0,z)];
    if (!L) continue;
    const k = nav.cellOf(L,x,z);
    if (k < 0) continue;
    let best = 99, spot;
    for (let b=-3; b<=3; b++) for (let c=-3; c<=3; c++) {
      const i = k%L.nx + c, j = Math.floor(k/L.nx) + b, q = j*L.nx+i;
      if (i<0 || i>=L.nx || j<0 || j>=L.nz || !L.steps[0][q] || Math.abs(L.floor[q])>0.045) continue;
      const cost = b*b + c*c + (L.steps[0][q] === 255 ? 3 : 0);
      if (cost >= best) continue;
      best = cost;
      spot = { x:L.x0+(i+0.5)*CELL, z:L.z0+(j+0.5)*CELL, y:L.floor[q], a, tags:tags.split(' ') };
    }
    if (!spot) continue;
    const hit = run.world.cast(new THREE.Vector3(spot.x,spot.y+0.036,spot.z),down,0.055);
    if (hit && Math.abs(hit.point.y-spot.y)<0.012) {
      spot.y = hit.point.y;
      // The base plane is at zero. Other rooms have structural floor finishes
      // a few mm above it. Props at the same height are separate colliders.
      spot.bareFloor = hit.normal.y > 0.99 && (Math.abs(spot.y) < 0.0001 ||
        (hit.mesh.userData.structural && Math.abs(spot.y) < 0.005));
      points.push(spot);
    }
  }
  const mesh = seams(points);
  run.scene.add(mesh);
  return run.exits = { nav, seen:nav.seen, moves:nav.moves, act:run.stage.id, mesh, points, trails:new Map() };
}

// A real turn or blocked step, including furniture legs, in the correct body-size map.
export function byEdge(nav, x,y,z,r) {
  const L = nav.levels[nav.levelAt(x,y,z)];
  if (!L) return false;
  const k = nav.cellOf(L,x,z), steps = L.steps[nav.sizeOf(r)];
  return !!steps[k] && steps[k] !== 255;
}

export function preferred(exits, rule, P, near, far, valid) {
  if (!exits || !rule?.habitat) return null;
  const last = exits.trails.get(rule.id);
  let pick = null, high = -Infinity;
  for (const p of exits.points) {
    const d = Math.hypot(p.x-P.x,p.z-P.z);
    if (d<near || d>far) continue;
    const match = p.tags.some(tag=>rule.habitat.includes(tag));
    const score = (match ? 2 : 0) + (p === last ? (rule.trail ? 4 : -0.8) : 0) + Math.random() + 0.35 * (d-near);
    if (score>high && valid(p)) { pick=p; high=score; }
  }
  return pick;
}
