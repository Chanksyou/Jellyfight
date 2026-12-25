// Stories: the Paleshore's garden (src/shore-plants.js), played on shore number 7 (`shore: true`). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, step, story, tp } from './kit.js';
import { bus } from '../events.js';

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

story('shore/something-grows-in-every-view', {
  about: 'From the four places, the roads and the high grounds, the camera always has at least 400 plants of eight kinds or more in it; and each of those seven grounds has a mix of plants of its own.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const M = shore(), L = M.land, seen = views(L).map((v) => { facing(...v); step(20); return [M.meadow.drawn, M.meadow.kinds.filter((K) => K.mesh.visible).length]; });
    const grounds = [...L.places.map((p) => [p.kind, p.x, p.z, p.r]), ...L.tops.map((t) => [t.make, t.x, t.z, 1.35])], mix = Object.fromEntries(grounds.map(([n]) => [n, {}]));
    plants(M, (K, x, z) => { for (const [n, a, b, r] of grounds) if (Math.hypot(x - a, z - b) < r) mix[n][K.name] = (mix[n][K.name] || 0) + 1; });
    const share = Object.values(mix).map((m) => { const all = Object.values(m).reduce((a, b) => a + b, 0); return Object.fromEntries(Object.entries(m).map(([k, n]) => [k, n / all])); });
    let alike = 0; share.forEach((a, i) => share.slice(i + 1).forEach((b) => { let s = 0; for (const k in a) s += Math.min(a[k], b[k] || 0); alike = Math.max(alike, s); }));   // (1: the same plants, in the same parts)
    return ok(seen.every(([n, kinds]) => n > 400 && kinds >= 8) && alike < 0.8, { seen, alike: r3(alike), mix });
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
    return ok(n > 8000 && Object.values(bad).every((v) => v === 0), { n, ...bad });
  },
});

story('shore/plants-wake-with-the-land', {
  about: 'By the first spring the plants are open and bright from the start. Out on the pan they stand shut and dusky, and when the river has come by they are open, brighter and stirring. A landing shakes those near it, and seed flies out of them.',
  shore: true, readback: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const M = shore(), L = M.land, far = L.places.find((p) => p.kind === 'bones'), k = 1 - 1.2 / Math.hypot(far.x, far.z), shaken = M.meadow.kinds[0].mesh.material.uniforms.uShaken.value;
    // what the plants add to a picture: with them, less without
    const added = () => { const all = picture(), up = M.meadow.kinds.filter((K) => K.mesh.visible); for (const K of up) K.mesh.visible = false; const none = picture(); for (const K of up) K.mesh.visible = true; return between(none, all); };
    M.sleep(); facing(far.x * k, far.z * k, far.x, far.z); step(30); const asleep = added(); for (let i = 0; i < 3; i++) M.wake(i, 1); step(30); const awake = added(); M.sleep();
    // round the spring, from four sides: which few plants stand before one of them is chance. (The river changes little there: they are open already)
    const p = L.springs[0], l = Math.hypot(p.x, p.z) || 1, sides = [0, 1, 2, 3].map((q) => { const a = q * Math.PI / 2, x = -p.x / l * 0.5, z = -p.z / l * 0.5; return [p.x + x * Math.cos(a) - z * Math.sin(a), p.z + x * Math.sin(a) + z * Math.cos(a)]; });
    const round = () => { const all = sides.map(([x, z]) => { facing(x, z, p.x, p.z); step(30); return added(); }); return [0, 1].map((i) => all.reduce((n, q) => n + q[i], 0) / 4); };
    const spring = round(); for (let i = 0; i < 3; i++) M.wake(i, 1); step(30); const woken = round(); M.sleep(); step(30); facing(...sides[0], p.x, p.z); step(30);      // (the river's coming changes little there: they are open already)
    bus.emit('land', { pos: G().player.position, drop: 0.2 }); step(24); const hard = shaken.map((q) => q.w), jolted = picture(); shaken.forEach((q) => { q.w = 0; }); const still = picture(), jolt = between(still, jolted), same = between(still, picture());
    return ok(asleep[0] > 4 && awake[0] > asleep[0] && awake[1] > asleep[1] + 4 && spring[1] / woken[1] > asleep[1] / awake[1] + 0.1 && Math.max(...hard) > 0.9 && jolt[0] > same[0] + 0.3, { asleep, awake, spring, then: woken, jolt, same });
  },
});

story('shore/a-phone-can-draw-its-plants', {
  about: 'All the plants together take 16 draws and 120,000 triangles at the most, wherever on the shore a phone looks, asleep or awake.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const M = shore(), seen = []; for (const wake of [false, true]) { if (wake) for (let i = 0; i < 3; i++) M.wake(i, 1); for (const v of views(M.land)) { facing(...v); step(40); seen.push([M.meadow.kinds.filter((K) => K.mesh.visible).length, M.meadow.triangles, r3(M.meadow.reach)]); } }
    M.sleep();
    return ok(seen.every(([d, t]) => d <= 16 && t <= 120000), { seen });
  },
});
