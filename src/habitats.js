// Wave entrances. Room coordinates are in metres and point to the visible side of
// each prop. Snap to walkable floor once, check the live flood and camera per arrival.
import * as THREE from 'three';
import { CELL } from './bug-nav.js';

// x, z, habitats. A shared living room at night and dawn.
const living = [
  [1.78, 2.14, 'sofa shade'], [0.82, 2.16, 'sofa shade'],
  [2.98, 1.12, 'sofa window'], [3.37, 0.56, 'window light'],
  [0.77, 3.84, 'desk shade'], [2.16, 4.25, 'console shade'],
  [4.25, 1.65, 'kitchen cabinet'], [4.23, 3.47, 'kitchen cabinet'],
  [3.5, 1.75, 'chair window'], [2.85, 2.48, 'table shade'],
  [1.16, 2.84, 'table shade'], [3.14, 4.27, 'door light'],
  [3.22, 3.59, 'floor'], [3.85, 3.08, 'kitchen floor'], [2.60, 3.05, 'floor table'], [1.31, 3.19, 'floor table'], [1.72, 3.68, 'floor desk'], [2.12, 3.39, 'floor'],
];
const places = { 1: living, 4: living, 2: [
  [1.34, 5.72, 'sink damp'], [0.72, 5.86, 'toilet damp'],
  [0.55, 7.04, 'tub damp'], [1.36, 7.04, 'tub damp'],
  [1.82, 6.39, 'door'], [3.13, 5.89, 'bin cabinet'],
  [3.16, 6.81, 'cabinet shade'], [2.29, 7.45, 'bench shade'],
  [2.64, 5.58, 'door'], [2.64, 8.32, 'door'],
], 3: [
  [0.85, 9.42, 'bed shade'], [0.84, 10.42, 'bed mirror'],
  [-1.05, 9.48, 'bed shade'], [0.31, 8.99, 'bed'],
  [-0.61, 8.75, 'dresser shade'], [-1.32, 8.86, 'vanity shade'],
  [1.42, 9.77, 'closet'], [1.24, 10.76, 'mirror light'],
  [1.32, 8.55, 'door light'], [0.67,8.49, 'floor dresser'], [-0.92,8.8, 'dresser bed'],
] };
const down = new THREE.Vector3(0,-1,0);

export function roomExits(run) {
  const nav = run.enemies.nav;
  if (!nav?.ready || !nav.levels?.length || !(run.stage.exits || places[run.stage.id]) || run.stage.scene > 1) return null;
  const old = run.exits;
  if (old?.nav === nav && old.moves === nav.moves && old.seen === nav.seen && old.act === run.stage.id) return old;
  const points = [];
  for (const [x,z,tags] of run.stage.exits || places[run.stage.id]) {   // (a stage can bring its own: jungle.js)
    const y0 = run.stage.ground?.(x,z) ?? 0, L = nav.levels[nav.levelAt(x,y0,z)];
    if (!L) continue;
    const k = nav.cellOf(L,x,z);
    if (k < 0) continue;
    let best = 99, spot;
    for (let b=-3; b<=3; b++) for (let c=-3; c<=3; c++) {
      const i = k%L.nx + c, j = Math.floor(k/L.nx) + b, q = j*L.nx+i;
      if (i<0 || i>=L.nx || j<0 || j>=L.nz || !L.steps[0][q] || Math.abs(L.floor[q]-y0)>0.045) continue;
      const cost = b*b + c*c + (L.steps[0][q] === 255 ? 3 : 0);
      if (cost >= best) continue;
      best = cost;
      spot = { x:L.x0+(i+0.5)*CELL, z:L.z0+(j+0.5)*CELL, y:L.floor[q], tags:tags.split(' ') };
    }
    if (!spot) continue;
    const hit = run.world.cast(new THREE.Vector3(spot.x,spot.y+0.036,spot.z),down,0.055);
    if (hit && Math.abs(hit.point.y-spot.y)<0.012) {
      spot.y = hit.point.y;
      points.push(spot);
    }
  }
  return run.exits = { nav, seen:nav.seen, moves:nav.moves, act:run.stage.id, points, trails:new Map() };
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
