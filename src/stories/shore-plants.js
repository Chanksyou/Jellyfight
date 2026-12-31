// Stories: the Paleshore's garden (src/shore-plants.js), played on shore number 7 (`shore: true`). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, step, story, stub, tp } from './kit.js';
import { bus } from '../events.js';
import * as THREE from 'three';
import { buildShore } from '../shore.js';
import { STEEP, stoneOver } from '../shore-plants.js';
import { corruption, hills } from '../vfx.js';

const shore = () => G().APT.jungle, r3 = (v) => +v.toFixed(3);
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
// the camera behind the jelly at [x, z], looking at [a, b]
const facing = (x, z, a, b) => stand(x, z, Math.atan2(x - a, z - b));
const plants = (M, f) => { for (const K of M.meadow.kinds) for (let i = 0; i < K.sorted.length; i += 8) f(K, K.sorted[i], K.sorted[i + 2], K.sorted[i + 3], K.sorted[i + 1]); };
// just outside each of the four places, looking at it; on the three roads; and up on the three high grounds
const views = (L) => [...L.places.map((p) => { const l = Math.hypot(p.x, p.z), k = 1 - 1.2 / l; return [p.x * k, p.z * k, p.x, p.z]; }), ...L.roads.slice(0, 3).map((r) => [...r[30], ...r[31]]), ...L.tops.map((t) => [t.x, t.z, 0, 0])];
const picture = () => { const { APT, GAME } = G(), gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); GAME.render(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
// how many pixels of a hundred differ between two pictures, and how much brighter (0..255) those are in the second
const between = (a, b) => { let n = 0, up = 0; for (let i = 0; i < a.length; i += 4) { const d = [0, 1, 2].map((c) => b[i + c] - a[i + c]); if (Math.max(...d.map(Math.abs)) > 14) { n++; up += (d[0] + d[1] + d[2]) / 3; } } return [r3(n / a.length * 400), r3(up / Math.max(1, n))]; };

// f(shore) on number 7, which is up, and on two more. (Those are built out of sight: they hear nothing, and what they take from this one is given back)
const onThree = (f) => { stub(bus, 'on', () => () => {}); const kept = [{ ...hills }, { ...corruption }], out = { 7: f(shore()) }; for (const seed of [3, 12]) out[seed] = f(buildShore(new THREE.Scene(), seed)); Object.assign(hills, kept[0]); Object.assign(corruption, kept[1]); return out; };
// all that is rooted: [x, z, size, kind], and who is within a hand's breadth of whom
const rootedOn = (M) => { const all = [], map = new Map(), key = (x, z) => Math.floor(x * 10) * 1000 + Math.floor(z * 10); plants(M, (K, x, z, size) => { if (K.kind.wades || K.kind.hang) return; const p = [x, z, size, K.name], k = key(x, z); all.push(p); if (!map.has(k)) map.set(k, []); map.get(k).push(p); });
  return { all, by: (p) => [-1, 0, 1].flatMap((a) => [-1, 0, 1].flatMap((b) => map.get(key(p[0], p[1]) + a * 1000 + b) || [])).filter((q) => q !== p && Math.hypot(q[0] - p[0], q[1] - p[1]) < 0.1) }; };

story('shore/every-place-has-its-own-garden', {
  about: 'Each of the four places, the three high grounds and the bog\'s end has a garden of its own, on three shores: one kind leads it, four at the most are nearly all of it, and no two of them have the same leader. (The moss lies under all of them, and what hangs or floats is not counted.)',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const seen = onThree((M) => { const L = M.land, { all } = rootedOn(M);
      return [...L.places.map((p) => [p.kind, p.x, p.z, p.r]), ...L.tops.map((t) => [t.make, t.x, t.z, 1.35]), ['bog', L.home.sx * 2.8, L.home.sz * 2.8, 1.2]].map(([place, x, z, r]) => {
        const n = {}; let sum = 0; for (const [a, b, , name] of all) if (name !== 'cushion' && Math.hypot(a - x, b - z) < r) { n[name] = (n[name] || 0) + 1; sum++; }
        const kinds = Object.entries(n).sort((a, b) => b[1] - a[1]); return { place, sum, leads: kinds[0]?.[0], share: r3((kinds[0]?.[1] || 0) / sum), four: r3(kinds.slice(0, 4).reduce((a, [, v]) => a + v, 0) / sum) };
      });
    });
    return ok(Object.values(seen).every((places) => places.every((p) => p.sum > 15 && p.share > 0.35 && p.four > 0.9) && new Set(places.map((p) => p.leads)).size === places.length), seen);
  },
});

story('shore/the-garden-draws-the-land', {
  about: 'What grows lies in drifts along the edges of the land, on three shores: the foot of a cliff or a rock, a pool\'s rim, a brink, a river\'s bank, a road\'s shoulder. They stand over three times as thick within 6 cm of one as they do a hand (18 cm) and more from it; none stands by itself; most have their own kind close by; and those that do are nearly of a size, so a drift swells and thins instead of being dotted. From the places, the roads and the high grounds there is always some in sight.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const seen = onThree((M) => {
      const L = M.land, { at } = L, stone = stoneOver(L, M.solids.filter((m) => m.name !== 'shore edge')), { all, by } = rootedOn(M), middle = (a) => r3(a.sort((p, q) => p - q)[a.length >> 1]), steep = (x, z) => Math.hypot(at(x + 0.06, z) - at(x - 0.06, z), at(x, z + 0.06) - at(x, z - 0.06)) > 0.1;
      const inPlay = (x, z) => Math.max(Math.abs(x), Math.abs(z)) < 3.4 && L.tops.every((t) => Math.hypot(t.x - x, t.z - z) > 1);   // (where an Elite fights there are no edges)
      const edge = (x, z) => { const S = M.here(x, z), d = Math.min(Math.abs(S.pool), Math.max(0, S.road - 0.2)); for (let q = 0; q < d; q += 0.03) for (let i = 0; i < 12; i++) { const X = x + Math.cos(i * Math.PI / 6) * q, Z = z + Math.sin(i * Math.PI / 6) * q; if (steep(X, Z) || M.here(X, Z).bed > 0.5 || stone.inside(X, Z)) return q; } return d; };
      const mine = all.filter((p, i) => i % 4 === 0 && inPlay(p[0], p[1])).map((p) => edge(p[0], p[1])), open = []; for (let i = 0; i < 60; i++) for (let j = 0; j < 60; j++) { const x = (i + 0.5) / 60 * 6.8 - 3.4, z = (j + 0.5) / 60 * 6.8 - 3.4, S = M.here(x, z); if (inPlay(x, z) && S.worn < 0.9 && S.pool > 0.015 && S.slope < 0.7 && !stone.inside(x, z)) open.push(edge(x, z)); }
      const thick = (near) => mine.filter(near).length / mine.length / (open.filter(near).length / open.length), atEdge = thick((d) => d < 0.06), off = thick((d) => d >= 0.18);   // (1: as on ground sown evenly)
      let alone = 0, kin = 0, leaves = 0; const uneven = []; for (const p of all) { const near = by(p); if (near.length < 4) alone++; if (p[3] === 'cushion') continue; leaves++; const own = near.filter((q) => q[3] === p[3]); if (own.length > 1) { kin++; const mean = own.reduce((s, q) => s + q[2], 0) / own.length; uneven.push(Math.abs(p[2] / mean - 1)); } }
      return { n: all.length, atEdge: r3(atEdge), off: r3(off), alone: r3(alone / all.length), kin: r3(kin / leaves), uneven: middle(uneven) };
    });
    const views_ = views(shore().land).map((v) => { facing(...v); step(20); return shore().meadow.drawn; });
    return ok(Object.values(seen).every((s) => s.atEdge > 3 * s.off && s.alone < 0.05 && s.kin > 0.7 && s.uneven < 0.15) && views_.every((n) => n > 200), { ...seen, views: views_ });
  },
});

story('shore/plants-keep-off-the-ways', {
  about: "Nothing grows on a road, in a river's bed or on the face of a drop; what stands where an Elite fights is lower than the jelly's knee; and what floats lies on the brine, not under it.",
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const M = shore(), L = M.land, road = L.roads.flat(), bad = { road: 0, bed: 0, face: 0, tall: 0, sunk: 0 }; let n = 0;
    plants(M, (K, x, z, size, y) => {
      n++; const big = K.kind.tall * size;
      if (road.some(([a, b]) => Math.abs(a - x) < 0.1 && Math.hypot(a - x, b - z) < 0.1)) bad.road++;
      if (M.here(x, z).bed > 0.9) bad.bed++;
      if (!K.kind.hang && L.slope(x, z) > 0.9) bad.face++;
      if (big > 0.075 && L.tops.some((t) => Math.hypot(t.x - x, t.z - z) < 0.7)) bad.tall++;
      if (K.kind.floats && Math.abs(L.level(x, z) - y) > 0.004) bad.sunk++;
    });
    return ok(n > 7000 && Object.values(bad).every((v) => v === 0), { n, ...bad });
  },
});

story('shore/plants-stand-on-the-ground', {
  about: 'On three shores no plant floats over the ground, lies deep in it, hangs on a face too steep for it or stands inside something solid: every leaf comes out of the ground that is under that leaf, as the shader lays it (`suitShore`).',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const clamp = THREE.MathUtils.clamp, soft = THREE.MathUtils.smoothstep, C = 0.05, key = (x, z) => Math.floor((x + 5) / C) * 256 + Math.floor((z + 5) / C);
    const stood = (M) => {
      const { at, slope, level } = M.land, bad = { floats: 0, buried: 0, steep: 0, inside: 0 }, over = new Map(); let n = 0;
      for (const m of M.solids) { if (/edge|thin salt/.test(m.name)) continue; m.updateMatrixWorld(true); const { index, attributes: { position: p } } = m.geometry; for (let i = 0, all = index ? index.count : p.count; i < all; i += 3) { const t = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld)), [x0, x1, z0, z1] = [Math.min(...t.map((v) => v.x)), Math.max(...t.map((v) => v.x)), Math.min(...t.map((v) => v.z)), Math.max(...t.map((v) => v.z))]; for (let x = Math.floor(x0 / C) * C; x <= x1; x += C) for (let z = Math.floor(z0 / C) * C; z <= z1; z += C) { const k = key(x + C / 2, z + C / 2); if (!over.has(k)) over.set(k, []); over.get(k).push(t); } } }
      // (an odd number of faces over it: it is inside)
      const inside = (x, y, z) => { let odd = false; for (const [a, b, c] of over.get(key(x, z)) || []) { const D = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z), g = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / D, h = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / D; if (g >= 0 && h >= 0 && g + h <= 1 && g * a.y + h * b.y + (1 - g - h) * c.y > y) odd = !odd; } return odd; };
      for (const K of M.meadow.kinds) {
        // the lowest corner of each of its leaves that comes from the ground
        const g = K.mesh.geometry.attributes, by = new Map(); for (let i = 0; i < g.aOpen.count; i++) { const y = g.aOpen.getY(i), l = g.aPart.getZ(i), was = by.get(l); if (g.aPart.getW(i) > -0.5 && (!was || y < was[1])) by.set(l, [g.aOpen.getX(i), y, g.aOpen.getZ(i)]); }
        const low = [...by.values()].sort((a, b) => a[1] - b[1]), feet = low.filter((f, i) => i < 2 || f[1] < 0.004);
        for (let i = 0; i < K.sorted.length; i += 8) {
          const [x, y, z, size, yaw, tx, tz] = K.sorted.subarray(i, i + 8), y0 = K.kind.floats ? level(x, z) : at(x, z), s = Math.sin(yaw), c = Math.cos(yaw); n++;
          if (inside(x, Math.max(y, y0) + 0.004, z)) bad.inside++;
          if (K.kind.hang) { if (Math.abs(y - y0) > 0.006 || y0 - at(x + c * 0.09, z - s * 0.09) < 0.04) bad.floats++; continue; }
          if (slope(x, z) > STEEP + 0.02) bad.steep++;
          if (y < y0 - 0.02) bad.buried++;
          if (K.kind.floats) { if (Math.abs(y - y0) > 0.004) bad.floats++; continue; }
          let up = 0; for (const [a, h, b] of feet) { const X = x + (a * c + b * s) * size, Z = z + (b * c - a * s) * size, off = at(X, Z) - y0, lean = -tx * (X - x) - tz * (Z - z); up = Math.max(up, y + h * size + lean + (K.mesh.material.uniforms.uFoot ? clamp(off - lean, -0.08, K.kind.gap >= 0.07 ? 0 : 0.06) * (1 - soft(h * size, 0.015, 0.05)) : 0) - at(X, Z)); }
          if (up > 0.006) bad.floats++;
        }
      }
      return { n, ...bad };
    };
    const seen = onThree(stood);
    return ok(Object.values(seen).every((v) => v.n > 4000 && v.steep === 0 && v.floats + v.buried + v.inside < v.n * 0.002), seen);
  },
});

story('shore/the-garden-grows-in-beds', {
  about: 'Plants gather in beds, with open salt between them for a fight to be seen against: over a third of the ground has nothing on it that a bug could be lost in (what is taller than 3 cm), and nearly all of it where an Elite fights. The ground they are rooted in is broken and dark round them, and nowhere else.',
  shore: true, readback: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const M = shore(), L = M.land, D = 0.14, W = 50, count = new Uint16Array(W * W), leaves = new Uint16Array(W * W), can = new Uint8Array(W * W), of = (x, z) => Math.floor((z + 3.5) / D) * W + Math.floor((x + 3.5) / D), { uPaint, uGrown } = M.uniforms, px = uPaint.value.image.getContext('2d').getImageData(0, 0, 1024, 1024).data, rooted = (x, z) => px[(Math.floor((z + 4.4) / 8.8 * 1024) * 1024 + Math.floor((x + 4.4) / 8.8 * 1024)) * 4 + 2];
    for (let i = 0; i < W * W; i++) { const x = (i % W + 0.5) * D - 3.5, z = (Math.floor(i / W) + 0.5) * D - 3.5, S = M.here(x, z); can[i] = S.worn < 0.5 && S.pool > 0.03 && S.slope < 0.6 && !M.taken(x, z, 0.05) ? (S.calm < 0.1 ? 2 : 1) : 0; }
    let foot = 0, marked = 0; plants(M, (K, x, z) => { if (Math.abs(x) < 3.5 && Math.abs(z) < 3.5 && !K.kind.wades) { count[of(x, z)]++; if (K.kind.tall >= 0.03) leaves[of(x, z)]++; } if (K.kind.foot) { foot++; if (rooted(x, z) > 40) marked++; } });
    let all = 0, open = 0, grounds = 0, fight = 0, bare = 0, clean = 0; for (let i = 0; i < W * W; i++) if (can[i]) { const free = leaves[i] ? 0 : 1; all++; open += free; if (can[i] === 2) { grounds++; fight += free; } if (count[i]) continue; bare++; if (rooted((i % W + 0.5) * D - 3.5, (Math.floor(i / W) + 0.5) * D - 3.5) < 40) clean++; }
    // what the ground's answer changes in a picture without the plants: in the thickest bed, and over a road
    let most = 0; for (let i = 0; i < W * W; i++) if (can[i] && count[i] > count[most]) most = i;
    const [bx, bz] = [(most % W + 0.5) * D - 3.5, (Math.floor(most / W) + 0.5) * D - 3.5], l = Math.hypot(bx, bz) || 1; facing(bx - bx / l * 0.5, bz - bz / l * 0.5, bx, bz); step(10); const up = M.meadow.kinds.map((K) => K.mesh).filter((m) => m.visible); for (const m of up) m.visible = false;
    const { x, y } = uGrown.value, one = picture(); uGrown.value.set(0, 0); const other = picture(); uGrown.value.set(x, y); const again = picture(); for (const m of up) m.visible = true;
    const answer = between(other, one), same = between(again, one), r = { open: r3(open / all), fight: r3(fight / grounds), marked: r3(marked / foot), clean: r3(clean / bare), answer, same };
    return ok(r.open > 0.35 && r.fight > 0.85 && r.marked > 0.95 && r.clean > 0.7 && answer[0] > same[0] + 1, r);
  },
});

story('shore/plants-wake-with-the-land', {
  about: 'By the first spring the plants are open and bright from the start. Out on the pan they stand shut and dusky, and when the river has come by they are open, brighter and stirring. A landing shakes those near it, and seed flies out of them.',
  shore: true, readback: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); G().tpc.pitch = G().tpc.cfg.pitch; },      // (looking down as in play, however the last story left the view: from low down, plants that stand shut show as much as open ones)
  play() {
    G().tpc.pitch = G().tpc.cfg.pitch;   // (not the tilt the last story left: from low down, a few near plants fill the picture)
    const M = shore(), L = M.land, far = L.places.find((p) => p.kind === 'bones'), k = 1 - 1.2 / Math.hypot(far.x, far.z), shaken = M.meadow.kinds[0].mesh.material.uniforms.uShaken.value;
    // what the plants add to a picture: with them, less without
    const added = () => { const all = picture(), up = M.meadow.kinds.filter((K) => K.mesh.visible); for (const K of up) K.mesh.visible = false; const none = picture(); for (const K of up) K.mesh.visible = true; return between(none, all); };
    M.sleep(); facing(far.x * k, far.z * k, far.x, far.z); step(30); const asleep = added(); for (let i = 0; i < 3; i++) M.wake(i, 1); step(30); const awake = added(); M.sleep();
    // round the spring, from four sides: which few plants stand before one of them is chance
    const p = L.springs[0], l = Math.hypot(p.x, p.z) || 1, sides = [0, 1, 2, 3].map((q) => { const a = q * Math.PI / 2, x = -p.x / l * 0.5, z = -p.z / l * 0.5; return [p.x + x * Math.cos(a) - z * Math.sin(a), p.z + x * Math.sin(a) + z * Math.cos(a)]; });
    const round = () => { const all = sides.map(([x, z]) => { facing(x, z, p.x, p.z); step(30); return added(); }); return [0, 1].map((i) => all.reduce((n, q) => n + q[i], 0) / 4); };
    const spring = round(); for (let i = 0; i < 3; i++) M.wake(i, 1); step(30); const woken = round(); M.sleep(); step(30); facing(...sides[0], p.x, p.z); step(30);      // (the river's coming changes little there: they are open already)
    bus.emit('land', { pos: G().player.position, drop: 0.2 }); step(24); const hard = shaken.map((q) => q.w), jolted = picture(); shaken.forEach((q) => { q.w = 0; }); const still = picture(), jolt = between(still, jolted), same = between(still, picture());
    return ok(asleep[0] > 3 && awake[0] > asleep[0] && awake[1] > asleep[1] + 4 && awake[1] - asleep[1] > 1.5 * (woken[1] - spring[1]) && Math.max(...hard) > 0.9 && jolt[0] > same[0] + 0.3, { asleep, awake, spring, then: woken, jolt, same });
  },
});

story('shore/a-phone-can-draw-its-plants', {
  about: 'All the plants together take 16 draws and 120,000 triangles at the most, wherever on the shore a phone looks, level or down on them, asleep or awake.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const M = shore(), { tpc } = G(), pitch = tpc.pitch, seen = []; for (const wake of [false, true]) for (const down of [pitch, 0.6]) { tpc.pitch = down; if (wake) for (let i = 0; i < 3; i++) M.wake(i, 1); for (const v of views(M.land)) { facing(...v); step(40); seen.push([M.meadow.kinds.filter((K) => K.mesh.visible).length, M.meadow.triangles, r3(M.meadow.reach)]); } }
    tpc.pitch = pitch; M.sleep();
    return ok(seen.every(([d, t]) => d <= 16 && t <= 120000), { seen });
  },
});
