// The shapes of the harmless marks left on the floor (fx.splat): painted once at startup on a
// 384 x 256 canvas, 128 px cells, white with alpha so each mark's own colour tints it.
//   splash  a lobed wet pool with a paler middle and flung droplets (bubbles, goo, steam, cream, gunk)
//   scorch  a soot stain with a ragged edge and burnt streaks out from it
//   ink     a dense blot with tendrils and spatter (the Ink Cloud)
//   dust    grainy speckle, thicker in the middle (scuffs, Vacuum dust, grit)
//   slime   a thin skin drying from its edge in: a crusted rim, holes, cracks, pulled strings (the worm's)
// Each shape reaches the edge of its cell at most, so a mark's radius is the reach of its spatter.
import * as THREE from 'three';
import { hitSpot } from './collision.js';

export const MARKS = ['splash', 'scorch', 'ink', 'dust', 'slime'];
export const CELLS = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 0]], SHEET = [3, 2];   // each one's column and row, of so many

export function paintFloorMarks() {
  const H = 128, C = H / 2, c = document.createElement('canvas');
  c.width = SHEET[0] * H; c.height = SHEET[1] * H;
  const g = c.getContext('2d');
  let seed = 7;   // the same marks every load
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const blob = (x, y, rad, wob, n) => {
    g.beginPath();
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, k = rad * (1 - wob / 2 + wob * r()); g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
    g.closePath(); g.fill();
  };
  const soft = (rad, a0, a1) => { const s = g.createRadialGradient(C, C, 0, C, C, rad); s.addColorStop(0, `rgba(255,255,255,${a0})`); s.addColorStop(1, `rgba(255,255,255,${a1})`); return s; };
  const cell = (i, paint) => { g.save(); g.translate(CELLS[i][0] * H, CELLS[i][1] * H); paint(); g.restore(); };
  cell(0, () => {
    g.fillStyle = soft(56, 1, 0.8); blob(C, C, 50, 0.3, 18);
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,0.25)'; blob(C - 2, C - 2, 28, 0.3, 14);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 14; i++) { const a = r() * 6.28, d = 54 + r() * 7; blob(C + Math.cos(a) * d, C + Math.sin(a) * d, 2 + r() * 2.5, 0.3, 8); }
  });
  cell(1, () => {
    g.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      const a = r() * 6.28, d = 50 + r() * 12;
      g.strokeStyle = `rgba(255,255,255,${0.35 + r() * 0.4})`; g.lineWidth = 1 + r() * 3;
      g.beginPath(); g.moveTo(C + Math.cos(a) * 14, C + Math.sin(a) * 14); g.lineTo(C + Math.cos(a) * d, C + Math.sin(a) * d); g.stroke();
    }
    g.fillStyle = soft(54, 1, 0.55); blob(C, C, 48, 0.25, 30);
  });
  cell(2, () => {
    g.fillStyle = g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineCap = 'round';
    blob(C, C, 40, 0.35, 20);
    for (let i = 0; i < 7; i++) {
      const a = r() * 6.28, d = 50 + r() * 10;
      g.lineWidth = 3 + r() * 4;
      g.beginPath(); g.moveTo(C, C); g.quadraticCurveTo(C + Math.cos(a + 0.4) * 34, C + Math.sin(a + 0.4) * 34, C + Math.cos(a) * d, C + Math.sin(a) * d); g.stroke();
    }
    for (let i = 0; i < 30; i++) { const a = r() * 6.28, d = 44 + r() * 16; blob(C + Math.cos(a) * d, C + Math.sin(a) * d, 1 + r() * 3.5, 0.3, 8); }
  });
  cell(4, () => {
    const at = (a, d) => [C + Math.cos(a) * d, C + Math.sin(a) * d], rim = Array.from({ length: 26 }, (_, i) => at(i / 26 * 6.283, 30 + r() * 18));
    const skin = () => { g.beginPath(); rim.forEach((p, i) => { const q = rim[(i + 1) % 26]; g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }); g.closePath(); };
    g.lineCap = 'round';
    for (let i = 0; i < 16; i++) {   // strings of it, pulled out thin with a bead at the end
      const a = r() * 6.28, d = 48 + r() * 13, p = at(a, d);
      g.strokeStyle = g.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.35})`; g.lineWidth = 0.7 + r() * 2;
      g.beginPath(); g.moveTo(...at(a, 26)); g.quadraticCurveTo(...at(a + 0.25, 40), ...p); g.stroke(); blob(p[0], p[1], 0.8 + r() * 1.6, 0.4, 7);
    }
    g.globalCompositeOperation = 'destination-out'; skin(); g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.fill();
    g.save(); g.clip();
    for (const [w, a] of [[16, 0.12], [9, 0.18], [3.5, 0.5]]) { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w; skin(); g.stroke(); }   // thicker where it has dried
    for (let i = 0; i < 26; i++) { const p = at(r() * 6.28, r() * 40); g.fillStyle = `rgba(255,255,255,${0.1 + r() * 0.25})`; blob(p[0], p[1], 2 + r() * 7, 0.6, 9); }
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 7; i++) { const p = at(r() * 6.28, 8 + r() * 30); g.fillStyle = 'rgba(0,0,0,0.8)'; blob(p[0], p[1], 1.5 + r() * 4, 0.6, 9); }
    g.strokeStyle = 'rgba(0,0,0,0.7)';
    for (let i = 0; i < 11; i++) {   // cracks running in from the rim
      let a = i / 11 * 6.28 + r() * 0.4, d = 48; g.lineWidth = 0.6 + r() * 0.8; g.beginPath(); g.moveTo(...at(a, d));
      while (d > 14 + r() * 18) { d -= 5 + r() * 5; a += (r() - 0.5) * 0.45; g.lineTo(...at(a, d)); } g.stroke();
    }
    g.restore();
  });
  const img = g.createImageData(H, H), d = img.data;   // dust: one pass over the cell's pixels, never read back (a read-back stalls a GPU canvas)
  for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) {
    const q = Math.hypot(x - C, y - C) / (C - 2), a = Math.max(0, 1 - q * q) * (r() < 0.6 ? 0.6 + r() * 0.4 : 0.25), i = (y * H + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a * 255;
  }
  g.putImageData(img, H, H);
  return c;
}

// A mark must not hang in the air past the edge of what it lands on (a table top, a shelf): probe the floor
// round it, and shrink it so its reach (up to 1.25 x its radius) ends where the surface does. It can shrink to nothing.
// a mark on open floor, or a step down of under `drop` m, comes back unchanged.
const _o = new THREE.Vector3(), _down = new THREE.Vector3(0, -1, 0), _hit = hitSpot();
const SPOTS = [0.45, 0.8, 1.25], SIDES = 12;
export function fitMark(world, pos, radius, drop = 0.03) {
  let reach = Infinity;
  for (let i = 0; i < SIDES; i++) {
    const a = (i / SIDES) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
    let good = 0;
    for (const k of SPOTS) {
      _o.set(pos.x + dx * radius * k, pos.y + 0.04, pos.z + dz * radius * k);
      const h = world.cast(_o, _down, 0.1, null, false, _hit);
      if (!h || h.point.y < pos.y - drop) break;
      good = k;
    }
    if (good < SPOTS[SPOTS.length - 1]) reach = Math.min(reach, good);
  }
  return reach === Infinity ? radius : radius * reach / SPOTS[SPOTS.length - 1];
}
