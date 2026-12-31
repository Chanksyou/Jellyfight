// Stories for the Paleshore: what has grown in the crater (src/shore-crystals.js), played on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, V, fresh, ok, record, sim, spawn, step, story, tp } from './kit.js';
import { bus } from '../events.js';
import { GONE } from '../shore-crystals.js';

const shore = () => G().APT.jungle, crater = () => shore().parts.find((p) => p.crater).crater, r2 = (v) => +v.toFixed(2);
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
// in the crater `k` of the way out to its rim, on the side it is open to, and everything still again
const inside = (k = 0) => { const p = crater().place; stand(p.x + Math.cos(p.a) * p.r * k, p.z + Math.sin(p.a) * p.r * k); step(20); crater().reset(); step(2); };

story('shore/crystals-hand-the-light-on', {
  about: 'One crystal rung hands its light on to those beside it, each a little less and a little later the further it is, until it dies away by itself; far off in the crater nothing rings. The game hears which rang, how hard, and how long it is (the note).',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(0.3); const C = crater(), heard = record('shore_sound'), i = C.bells.reduce((b, q, k) => (q.near.length > C.bells[b].near.length ? k : b), 0), B = C.bells[i], t0 = C.t; C.meals.length = 0; for (const s of C.herd) s.meal = 1e3;
    C.ring(i, 1); step(60 * 5);
    const rung = C.bells.map((b) => ({ k: b.k, after: b.rung - t0, d: Math.hypot(b.x - B.x, b.z - B.z) })).filter((b) => b.after >= 0 && b.d > 0), near = B.near.map(([j]) => C.bells[j]), last = Math.max(...rung.map((b) => b.after)), loud = heard.filter((e) => e.what === 'crystal-ring');
    return ok(B.k === 1 && near.every((b) => b.k < 0.61 && b.k > 0.2 && b.rung > B.rung) && rung.length > near.length && rung.length < C.bells.length * 0.8 && Math.min(...rung.map((b) => b.k)) < 0.25 && last < 3 && C.due.length === 0 && loud.length > 2 && loud.every((e) => e.note >= 0 && e.note <= 1),
      { bells: C.bells.length, near: near.map((b) => r2(b.k)), rung: rung.length, weakest: r2(Math.min(...rung.map((b) => b.k))), last: r2(last), heard: loud.length });
  },
});

story('shore/crystals-ring-under-a-step-and-a-landing', {
  about: 'A step beside a crystal rings it, standing still rings none and after a moment they all breathe light together instead; a landing sets off every one of them, in a wave from where it was.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(); step(120); const C = crater(), P = G().player.position, all = (t) => C.bells.filter((b) => b.rung >= t); C.meals.length = 0; for (const s of C.herd) s.meal = 1e3; step(5); C.rang = 0; step(60 * 4); const still = C.rang, breath = C.u.uBreath.value;
    const b = C.bells.find((q) => q.long > 0.3), t1 = C.t; for (let k = 0; k < 8; k++) { const a = k * 0.3; tp(b.x + (0.1 + b.thick) * Math.cos(a), shore().land.at(b.x, b.z) + 0.01, b.z + (0.1 + b.thick) * Math.sin(a), 0); step(2); } const stepped = b.rung >= t1, less = C.u.uBreath.value;
    inside(0.8); const t0 = C.t; bus.emit('land', { pos: P, drop: 0.2 }); step(90); const d = C.bells.map((q) => [Math.hypot(q.x - P.x, q.z - P.z), q.rung - t0]).sort((x, y) => x[0] - y[0]), first = d.slice(0, 15).reduce((s, q) => s + q[1], 0) / 15, last = d.slice(-15).reduce((s, q) => s + q[1], 0) / 15;
    return ok(still === 0 && breath > 0.85 && stepped && less < breath && all(t0).length === C.bells.length && last > first + 0.2 && last < 1.2, { still, breath: r2(breath), stepped, less: r2(less), rung: all(t0).length, of: C.bells.length, first: r2(first), last: r2(last) });
  },
});

story('shore/crystals-glasswings-lift-and-settle', {
  about: 'The Glasswings rest on the crystals; one that rings throws its own off. They fly round, never through the ground, and within three quarters of a minute each sits on a crystal again, no two in one place.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(); const C = crater(); C.whim = 999; step(60 * 20, () => !C.flock.some((m) => m.up)); const F = C.flock, land = shore().land, at = F.map((m) => m.seat), before = F.filter((m) => m.up).length; let jump = 0, low = 1, away = 0; const was = F.map((m) => [m.x, m.y, m.z]);
    C.wave(C.place.x, C.place.z, 1); let up = 0; step(60 * 45, () => { up = Math.max(up, F.filter((m) => m.up).length); F.forEach((m, i) => { jump = Math.max(jump, Math.hypot(m.x - was[i][0], m.y - was[i][1], m.z - was[i][2])); was[i] = [m.x, m.y, m.z]; low = Math.min(low, m.y - land.at(m.x, m.z)); away = Math.max(away, Math.hypot(m.x - C.place.x, m.z - C.place.z)); }); });
    const down = F.filter((m) => !m.up), moved = F.filter((m, i) => m.seat !== at[i]).length;
    return ok(before === 0 && up >= F.length - 2 && down.length === F.length && new Set(F.map((m) => m.seat)).size === F.length && moved > F.length / 2 && jump < 0.03 && low > 0 && away < 1.5, { before, up, down: down.length, of: F.length, moved, jump: r2(jump), low: +low.toFixed(3), away: r2(away) });
  },
});

story('shore/glasswings-lift-by-themselves', {
  about: 'With nobody near and no crystal ringing, a few Glasswings go up off a crystal every few seconds, fly round and settle again: never none for long, and never all of them.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(1.35); const C = crater(); C.whim = 1; const F = C.flock; let up = 0, most = 0, none = 0, gap = 0; step(60 * 40, (i) => { const n = F.filter((m) => m.up).length; if (i > 420) { up += n > 0 ? 1 : 0; most = Math.max(most, n); none = n ? 0 : none + 1; gap = Math.max(gap, none); } });
    return ok(up > 200 && most >= 1 && most < F.length * 0.8 && gap < 60 * 9, { up: r2(up / 60), most, of: F.length, gap: r2(gap / 60) });
  },
});

story('shore/crystals-budget', {
  about: 'The crater costs at most 5 draws and 28,000 triangles where all of it is in view, and nothing at all from the other side of the map; its great crystals are solid.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const C = crater(), { gfx } = G(), mine = [C.crystals, C.likeness, C.stones, C.wings.mesh, C.slow.mesh], cost = () => { gfx.render(); gfx.render(); const a = { ...gfx.frameInfo }, was = mine.map((m) => m.visible); mine.forEach((m) => { m.visible = false; }); gfx.render(); const b = { ...gfx.frameInfo }; mine.forEach((m, i) => { m.visible = was[i]; }); return [a.calls - b.calls, a.triangles - b.triangles]; };
    const p = C.place, l = Math.hypot(p.x, p.z), at = (k) => { stand(p.x * k, p.z * k, Math.atan2(p.x, p.z) + Math.PI); step(10); return cost(); }, seen = [at(1 - 0.12 / l), at(1 - 0.6 / l), at(1 - 1.25 / l)]; const off = at(-(1 + (GONE - l) / l));
    // into a great one that stands nearly upright, from all round: it can't be walked through
    const k = C.list.find((c) => c.great && !c.kind && c.rx > 0.022 && c.d[1] > 0.9), P = G().player.position; let least = 9; for (let i = 0; i < 6; i++) { const a = i * 1.05, x = k.x + Math.cos(a) * 0.2, z = k.z + Math.sin(a) * 0.2; stand(x, z, Math.atan2(k.x - x, k.z - z) + Math.PI); for (let q = 0; q < 8; q++) { sim(0.1, ['KeyW']); least = Math.min(least, Math.hypot(P.x - k.x, P.z - k.z)); } }
    return ok(seen.every(([c, t]) => c <= 5 && t <= 28000) && seen.some(([c]) => c === 5) && off[0] === 0 && least > 0.03, { seen, off, crystals: C.list.length, great: C.great, least: r2(least) });
  },
});

// of each pixel drawn, how bright it is (0..1, as the eye takes it), and how busy: how far from those beside it
const seenIn = (px, n, h = n) => {
  const l = Float32Array.from({ length: n * h }, (_, i) => 0.3 * Math.sqrt(px[i * 4] / 255) + 0.59 * Math.sqrt(px[i * 4 + 1] / 255) + 0.11 * Math.sqrt(px[i * 4 + 2] / 255));
  return { l, busy: l.map((v, i) => (i % n < n - 1 && i < n * (h - 1) ? Math.abs(v - l[i + 1]) + Math.abs(v - l[i + n]) : 0)) };
};
const mean = (a) => a.reduce((p, q) => p + q, 0) / a.length, spread = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((q) => (q - m) ** 2))); };
const drawn = (what, cam, n, h = n) => {
  const R = G().APT.renderer, T = new THREE.WebGLRenderTarget(n, h), px = new Uint8Array(n * h * 4);
  try { R.setRenderTarget(T); R.setClearColor(0, 0); R.clear(); R.render(what, cam); R.readRenderTargetPixels(T, 0, 0, n, h, px); } finally { R.setRenderTarget(null); T.dispose(); }
  return px;
};

story('shore/crystals-stop-you-where-they-are-seen', {
  about: 'What stops the jelly at a great crystal is what is drawn of it: seen from four sides, nothing solid stands out past the crystals, also where a point has broken off. And each seat of a Glasswing is on a crystal, not beside one.',
  shore: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(0.3); const C = crater(), p = C.place, w = 1024, h = 512, wide = p.r * 1.3, cam = new THREE.OrthographicCamera(-wide, wide, wide / 2, -wide / 2, 0.01, 9), look = C.crystals.material, at = C.solids[0].geometry.attributes.position;
    const n = C.list.filter((k) => k.great && k.rx >= 0.012 && k.rz >= 0.01).reduce((a, k) => a + (k.kind ? 36 : 54), 0), g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(at.array.slice(0, n * 3), 3)), solid = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));      // (the crystals, without the nodules after them)
    const plain = new THREE.ShaderMaterial({ uniforms: look.uniforms, vertexShader: look.vertexShader, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide }), mid = V(p.x, shore().land.at(p.x, p.z) + wide * 0.3, p.z);
    const past = [0, 1, 2, 3].map((q) => {
      const a = p.a + q * Math.PI / 2; cam.position.set(mid.x + Math.cos(a) * wide * 1.5, mid.y, mid.z + Math.sin(a) * wide * 1.5); cam.lookAt(mid); cam.updateMatrixWorld();
      const S = drawn(solid, cam, w, h); C.crystals.material = plain; const D = drawn(C.crystals, cam, w, h); C.crystals.material = look;
      let all = 0, out = 0; for (let i = 3; i < S.length; i += 4) if (S[i]) { all++; if (!D[i]) out++; } return [out, all];
    }); g.dispose(); plain.dispose(); solid.material.dispose();
    const on = C.seats.filter((q) => C.list.some((k) => { if (!k.great || k.kind) return false; const v = V(q.x - k.x, q.y - k.y, q.z - k.z), up = v.dot(V(...k.d)); return up > 0 && up <= k.long * k.tip + 0.002 && Math.sqrt(v.lengthSq() - up * up) < Math.max(k.rx, k.rz) + 0.003; })).length;      // (below the shoulder of one, against its side)
    return ok(past.every(([out, all]) => all > 5000 && out < all * 0.001) && on > 8 && on === C.seats.length, { past, seats: C.seats.length, on });
  },
});

story('shore/crystals-are-none-alike', {
  about: 'Twenty-four of the great crystals, each stood in the same spot, the same size and seen from the same side: some are pale and some dark, some smooth and some full of markings, some shine and some are dull, and no two of them look the same.',
  shore: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    inside(0.3); const C = crater(), k = C.list[0], n = 96, g = C.crystals.geometry, one = new THREE.InstancedBufferGeometry(), first = {}; one.setIndex(g.index); one.instanceCount = 1;
    for (const [name, a] of Object.entries(g.attributes)) one.setAttribute(name, a.isInstancedBufferAttribute ? (first[name] = new THREE.InstancedBufferAttribute(a.array.slice(0, 4), 4)) : a);
    const mesh = new THREE.Mesh(one, C.crystals.material), cam = new THREE.PerspectiveCamera(30, 1, 0.05, 9), p = C.place, mid = V(k.x + k.d[0] * k.long / 2, k.y + k.d[1] * k.long / 2, k.z + k.d[2] * k.long / 2), l = Math.hypot(p.x - mid.x, p.z - mid.z); mesh.frustumCulled = false;
    cam.position.set(mid.x + (p.x - mid.x) / l * 0.9, mid.y + 0.25, mid.z + (p.z - mid.z) / l * 0.9); cam.lookAt(mid); cam.updateMatrixWorld();
    const all = C.list.map((c, i) => i).filter((i) => !C.list[i].kind && C.list[i].rz > 0.004).slice(0, 24).map((i) => {
      for (const name of Object.keys(first)) if (name !== 'aFoot' && name !== 'aQuat' && name !== 'aSize') { first[name].array.set(g.attributes[name].array.subarray(i * 4, i * 4 + 4)); first[name].needsUpdate = true; } first.aLook.array[0] = 0;
      const px = drawn(mesh, cam, n), s = seenIn(px, n), on = [...s.l.keys()].filter((q) => [q, q + 1, q - 1, q + n, q - n].every((w) => px[w * 4 + 3] > 200)), light = on.map((q) => s.l[q]).sort((a, b) => a - b);
      return { l: s.l, on, pale: mean(light), marks: mean(on.map((q) => s.busy[q])), shine: light[Math.floor(light.length * 0.98)] - light[light.length >> 1] };
    }); one.dispose();
    let alike = 9; all.forEach((a, i) => all.slice(0, i).forEach((b) => { alike = Math.min(alike, mean(a.on.map((q) => Math.abs(a.l[q] - b.l[q])))); }));
    const [pale, marks, shine] = ['pale', 'marks', 'shine'].map((w) => r2(spread(all.map((a) => a[w])) / mean(all.map((a) => a[w])))), pixels = all[0].on.length;
    return ok(pixels > 400 && alike > 0.004 && pale > 0.08 && marks > 0.18 && shine > 0.25, { pixels, alike: +alike.toFixed(4), pale, marks, shine });      // (before each had its own habit: 0.06, 0.05, 0.1)
  },
});

story('shore/crystals-stay-behind-the-bugs', {
  about: 'A beetle and a mantis standing in the crater stand out from it: the crystals are less than half as busy to look at (how far each spot is from those beside it), and nothing of them is as bright, while the land sleeps and once it is awake.',
  shore: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const C = crater(), p = C.place, S = shore(), { APT, GAME, player, tpc } = G(), n = 384, wake = S.uniforms.uAwake.value, was = wake.clone(), at = (a, d) => { const x = p.x + Math.cos(p.a + a) * d, z = p.z + Math.sin(p.a + a) * d; return V(x, S.land.at(x, z) + 0.02, z); };
    // on the rim, the crater to the right
    const here = at(0.62, 0.7), there = at(1.75, 0.95), yaw = Math.atan2(there.x - here.x, there.z - here.z); stand(here.x, here.z, yaw + Math.PI); player.facing = yaw; tpc.pitch = 0.72; const bugs = [spawn('beetle', at(0.5, 0.86), { still: true, hp: 99 }), spawn('mantis', at(0.85, 0.84), { still: true, hp: 99 })];
    const top = (list, s) => +list.map((q) => s.l[q]).sort((a, b) => a - b)[Math.floor(list.length * 0.99)].toFixed(3), seen = [0, 1].map((k) => {
      wake.setScalar(k); step(30); C.reset(); C.u.uBreath.value = 0; GAME.render(); const cam = tpc.camera, px = drawn(APT.scene, cam, n), mine = [C.crystals, C.likeness], s = seenIn(px, n), busy = (list) => +mean(list.map((q) => s.busy[q])).toFixed(4);
      mine.forEach((m) => { m.visible = false; }); const bare = drawn(APT.scene, cam, n); mine.forEach((m) => { m.visible = true; });
      const crystal = [...s.l.keys()].filter((q) => Math.abs(px[q * 4] - bare[q * 4]) + Math.abs(px[q * 4 + 1] - bare[q * 4 + 1]) + Math.abs(px[q * 4 + 2] - bare[q * 4 + 2]) > 6), v = V(0, 0, 0);
      const bug = bugs.flatMap((b) => { v.copy(b.pos).project(cam); const X = (v.x + 1) / 2 * n, Y = (v.y + 1) / 2 * n; return [...s.l.keys()].filter((q) => Math.hypot(q % n - X, Math.floor(q / n) - Y) < n * 0.03); });
      return { crystals: busy(crystal), bugs: busy(bug), brightest: [top(crystal, s), top(bug, s)], of: [crystal.length, bug.length] };
    }); wake.copy(was);
    return ok(seen.every((s) => s.of[0] > 500 && s.of[1] > 50 && s.crystals < s.bugs * 0.55 && s.brightest[0] < s.brightest[1] * 0.85), { asleep: seen[0], awake: seen[1] });      // (before they were calmed: as busy as the bugs)
  },
});

story('shore/crystals-differ-from-where-you-play', {
  about: 'In the game\'s own view, as big as on a phone, each great crystal is painted to differ from those beside it (before the scenery is softened, look.css --shore-soft): in how pale and what colour it is, and in its sheen, from dull to glassy. Yet they stay calm, and none shines as bright as a bug.',
  shore: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const C = crater(), p = C.place, S = shore(), { APT, GAME, player, tpc } = G(), w = 844, h = 390, cam = tpc.camera, aspect = cam.aspect, dial = C.crystals.material.uniforms, set = [dial.uCalm.value.w, dial.uGentle.value], at = (a, d) => { const x = p.x + Math.cos(p.a + a) * d, z = p.z + Math.sin(p.a + a) * d; return V(x, S.land.at(x, z) + 0.02, z); };
    // (a picture of which is which: each in its own number's colour)
    const look = C.crystals.material, who = new THREE.ShaderMaterial({ uniforms: look.uniforms, vertexShader: look.vertexShader, fragmentShader: 'varying vec4 vLook; void main() { gl_FragColor = vec4(floor(vLook.w * 256.0) / 255.0, fract(vLook.w * 256.0), 1.0, 1.0); }' }), mine = [C.crystals, C.likeness], tone = [], sheen = [], calm = []; let crystals = 0;
    dial.uCalm.value.w = dial.uGentle.value = 0;
    for (const [a, d, b, e, pitch] of [[0.62, 0.7, 1.75, 0.95, 0.72], [0.05, 0.55, 3.14, 0.5, 0.4]]) {
      const here = at(a, d), there = at(b, e), yaw = Math.atan2(there.x - here.x, there.z - here.z); stand(here.x, here.z, yaw + Math.PI); player.facing = yaw; tpc.pitch = pitch; step(30); C.reset(); C.u.uBreath.value = 0; GAME.render(); cam.aspect = w / h; cam.updateProjectionMatrix();
      const px = drawn(APT.scene, cam, w, h), s = seenIn(px, w, h); mine.forEach((m) => { m.visible = false; }); const bare = drawn(APT.scene, cam, w, h); mine.forEach((m) => { m.visible = true; }); C.crystals.material = who; const id = drawn(C.crystals, cam, w, h); C.crystals.material = look; cam.aspect = aspect; cam.updateProjectionMatrix();
      const of = {}, by = C.list.map((k, i) => [k.own, i]).sort((q, r) => q[0] - r[0]);
      for (let q = 0; q < w * h; q++) if (id[q * 4 + 2] > 200 && Math.abs(px[q * 4] - bare[q * 4]) + Math.abs(px[q * 4 + 1] - bare[q * 4 + 1]) + Math.abs(px[q * 4 + 2] - bare[q * 4 + 2]) > 6) {
        const own = (id[q * 4] + id[q * 4 + 1] / 255) / 256; let lo = 0, hi = by.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (by[m][0] < own) lo = m + 1; else hi = m; } const i = by[lo > 0 && own - by[lo - 1][0] < by[lo][0] - own ? lo - 1 : lo][1], k = C.list[i]; if (k.great) (of[k.bell] ??= []).push(q); calm.push(s.busy[q]);
      }
      // (what grew out of one root is one: a fan, a pile of cubes. Its tone: what it is all taken together; its sheen: how much brighter some of its faces are than others)
      const each = Object.values(of).filter((o) => o.length > 250).map((o) => { const l = o.map((q) => s.l[q]); return { x: mean(o.map((q) => q % w)), y: mean(o.map((q) => Math.floor(q / w))), rgb: [0, 1, 2].map((c) => mean(o.map((q) => Math.sqrt(px[q * 4 + c] / 255)))), sheen: spread(l) }; });
      crystals += each.length; each.forEach((o) => { each.filter((q) => q !== o).sort((q, r) => Math.hypot(q.x - o.x, q.y - o.y) - Math.hypot(r.x - o.x, r.y - o.y)).slice(0, 3).forEach((q) => { tone.push(Math.hypot(...o.rgb.map((v, c) => v - q.rgb[c]))); sheen.push(Math.abs(o.sheen - q.sheen)); }); });
    }
    [dial.uCalm.value.w, dial.uGentle.value] = set; who.dispose(); const r4 = (v) => +v.toFixed(4), t = r4(tone.sort((x, y) => x - y)[tone.length >> 1]), sh = r4(mean(sheen)), busy = r4(mean(calm));
    return ok(crystals > 40 && t > 0.075 && sh > 0.019 && busy < 0.055, { crystals, tone: t, sheen: sh, busy });      // (when each only had its own markings: 0.069, 0.016, 0.043; the scenery's dial, --shore-quiet, takes a tenth of the first two)
  },
});
