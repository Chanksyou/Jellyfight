// Stories for the Paleshore: the river that comes down a channel, where it begins and ends, and its falls (src/shore-river.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, fresh, ok, story } from './kit.js';
import { BRIM, makeShore, outOf } from '../shore-land.js';
import { ShoreRiver } from '../shore-river.js';
import { PLAY, rng } from '../jungle-land.js';

const r3 = (v) => +v.toFixed(3), setup = () => fresh({ elites: false, bubbles: false, lash: false }), SHORES = [3, 7, 12];
// every river of a few shores, as it is built for drawing (a name for it, its land, the river)
const rivers = () => SHORES.flatMap((n) => { const land = makeShore(n); return land.channels.map((c, k) => [`${n}.${k}`, land, new ShoreRiver(new THREE.Group(), {}, land, c.line, rng(n * 10 + k))]); });

story('shore/every-fall-lands-on-what-is-under-it', {
  about: 'On three shores every strand of every river fall leaves a wet lip and comes down on the ground or the water under it, right across its width: none starts out of the rock or ends in the air. The foam at its foot lies on the ground as it goes.',
  shore: true, setup,
  play() {
    const bad = [], count = { falls: 0, strands: 0 };
    for (const [name, land, R] of rivers()) {
      const { position: P, aFlow: F, aKind: K } = R.fall.geometry.attributes, floor = (i) => Math.max(land.at(P.getX(i), P.getZ(i)), R.levelAt(P.getX(i), P.getZ(i))); count.falls += R.falls.length;
      for (let i = 0; i < P.count; i++) {
        const kind = K.getX(i), off = P.getY(i) - floor(i), t = F.getZ(i);
        if (kind < 2.5 && t === 1) { count.strands++; if (off < -0.002 || off > 0.025) bad.push([name, 'a strand ends', r3(off)]); }
        if (kind < 2.5 && F.getY(i) < -0.05 && off > 0.06) bad.push([name, 'a fall starts off the river', r3(off)]);
        if (kind === 3 && F.getY(i) < 1 && off > 0.02) bad.push([name, 'foam hangs', r3(off)]);
      }
      if (R.falls.some((f) => !f.feet || f.wide < 0.04)) bad.push([name, 'a fall with nothing in it']);
    }
    return ok(!bad.length && count.falls >= 12, { ...count, bad: bad.length, some: bad.slice(0, 8) });
  },
});

story('shore/no-river-ends-in-a-cut', {
  about: 'On three shores a river rises in a cleft of the rim that rock closes behind it, and at its sides and its foot its water runs out against the ground or thins away to nothing: no edge of it is a straight cut. Nor does it go under its own bed on the way down.',
  shore: true, setup,
  play() {
    const bad = [], out = [];
    for (const [name, land, R] of rivers()) {
      const [a, b] = R.line, l = Math.hypot(a.x - b.x, a.z - b.z), back = [0.1, 0.15, 0.2].map((d) => land.at(a.x + (a.x - b.x) / l * d, a.z + (a.z - b.z) / l * d) - a.y); out.push(r3(Math.max(...back)));
      if (Math.max(Math.abs(a.x), Math.abs(a.z)) < PLAY + 0.3 || Math.max(...back) < 0.05) bad.push([name, 'open behind', r3(Math.max(...back))]);
      const { aFlow: F, aDeep: D } = R.mesh.geometry.attributes, wide = R.across + 1, rows = D.count / wide;      // (what the shader has there: how deep, less what it takes off at the sides and where little of the river is)
      for (let i = 0; i < D.count; i++) { const row = Math.floor(i / wide), end = row === 0 || row === rows - 1; if (!end && Math.abs(D.getY(i)) < 1 || F.getZ(i) > 0.05) continue; const deep = D.getX(i) - 0.045 * Math.abs(D.getY(i)) - 0.03 * (1 - D.getZ(i)); if (deep > 0.006 && D.getZ(i) > 0.02) bad.push([name, end ? 'an end' : 'a side', row, r3(deep)]); }
      const P = R.mesh.geometry.attributes.position, seen = (row) => { for (let i = row * wide; i < (row + 1) * wide; i++) if (land.level(P.getX(i), P.getZ(i)) > -1 || D.getX(i) - 0.045 * Math.max(0, Math.abs(D.getY(i)) - 0.7) / 0.3 > 0.004) return true; return false; }, mid = (row) => row * wide + wide / 2 - 0.5;
      for (let row = 8, from = 0, gone = 0; row < rows - 14; row++) { if (seen(row)) { from = 0; continue; } from ||= row; const a = mid(from), b = mid(row), was = from < row ? gone : 0; gone = Math.hypot(P.getX(a) - P.getX(b), P.getY(a) - P.getY(b), P.getZ(a) - P.getZ(b)); if (gone > 0.05 && was <= 0.05) bad.push([name, 'under its bed', row]); }      // (how long a stretch shows nothing of it; its last 14 rows are its mouth, where it runs ashore)
    }
    return ok(!bad.length, { behind: out, bad: bad.length, some: bad.slice(0, 8) });
  },
});

story('shore/no-pool-hangs-over-its-lip', {
  about: "What runs over the stacked pools' lips comes down on the ground or the basin under it, strand by strand; and no pool's water reaches out over its lip where the ground outside is lower.",
  shore: true, setup,
  play() {
    const M = G().APT.jungle, L = M.land, { basins } = L.places.find((p) => p.kind === 'pools'), feet = [], over = [], level = (x, z) => Math.max(L.at(x, z), ...basins.filter((b) => outOf(b, x, z) < 0.02).map((b) => b.y - BRIM)); let strands = 0;
    const { position: P, aFlow: F, aOf: O } = M.root.getObjectByName('the pools\' running water').geometry.attributes, B = M.brine.mesh.geometry.attributes.position;
    for (let i = 0; i < P.count; i++) if (F.getW(i) < 1.5 && O.getY(i) === 1) { strands++; const off = P.getY(i) - level(P.getX(i), P.getZ(i)); if (off > 0.02) feet.push(r3(off)); }
    for (let i = 0; i < B.count; i++) { const x = B.getX(i), z = B.getZ(i), off = B.getY(i) - L.at(x, z); if (off > 0.03 && L.level(x, z) < -1 && !basins.some((b) => Math.abs(b.y - BRIM - B.getY(i)) < 1e-4 && outOf(b, x, z) < 0.002)) over.push([r3(x), r3(z), r3(off)]); }
    return ok(strands > 60 && !feet.length && !over.length, { strands, feet: feet.slice(0, 8), over: over.slice(0, 8), many: [feet.length, over.length] });
  },
});
