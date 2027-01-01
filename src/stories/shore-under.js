// Stories for what lives under the Paleshore's salt (src/shore-under.js): the shoals in its pools and the lights in its cracks, played on shore number 7 (`shore: true`)
import { G, V, fresh, ok, record, spawn, spy, step, story, stub, tp } from './kit.js';
import { bus } from '../events.js';
import { walker } from './shore-alive.js';

const shore = () => G().APT.jungle, part = () => shore().parts.find((p) => p.motes), r2 = (v) => +v.toFixed(2), r3 = (v) => +v.toFixed(3);
const setup = () => { fresh({ elites: false, bubbles: false, lash: false }); shore().sleep(); };
const done = (result) => { G().enemies.clear(); G().input.keys = new Set(); shore().sleep(); return result; };
// the pools from the widest to the smallest; and the jelly on dry ground `off` m from the middle of one, looking at it, with its fish at home
const pools = (thin = false) => part().shoals.pools.filter((s) => !s.thin === !thin).sort((a, b) => b.room - a.room);
const middle = (s) => s.spots.reduce((b, p) => (p[3] > b[3] ? p : b));
const by = (s, off = 0.42) => {
  const M = shore(), L = M.land, c = middle(s); let best = null;
  for (let a = 0; a < 6.28; a += 0.1) { const x = c[0] + Math.sin(a) * off, z = c[1] + Math.cos(a) * off, v = Math.abs(L.at(x, z) - s.y) + (M.taken(x, z, 0.03) ? 1 : 0) + (L.water(x, z) > 0 ? 0.3 : 0) + (Math.max(Math.abs(x), Math.abs(z)) > 3.4 ? 9 : 0); if (!best || v < best[0]) best = [v, x, z]; }
  const [, x, z] = best; tp(x, L.at(x, z) + 0.01, z, Math.atan2(x - c[0], z - c[1])); G().tpc.pitch = 1.05; M.sleep(); step(60); return c;
};
const spread = (s) => { const n = s.fish.length, x = s.fish.reduce((t, f) => t + f.x, 0) / n, z = s.fish.reduce((t, f) => t + f.z, 0) / n; return Math.sqrt(s.fish.reduce((t, f) => t + (f.x - x) ** 2 + (f.z - z) ** 2, 0) / n); };
// a plain stretch of cracks, with a string of lights on it that has come up to the jelly
const cracks = () => { const { nodes } = part().motes.net, M = shore(); let best = null; for (const [x, , z] of [M.stage.start, ...M.land.roads.flat().filter((p, i) => i % 6 === 0).map((p) => [p[0], 0, p[1]])]) { const v = nodes.filter((n) => n.open > 0.6 && Math.hypot(n.x - x, n.z - z) < 0.5).length - (M.taken(x, z, 0.03) ? 9 : 0) - (M.land.water(x, z) > 0 ? 9 : 0); if (!best || v > best[0]) best = [v, x, z]; } return best; };
const string = () => { const [, x, z] = cracks(), M = part().motes; G().input.keys = new Set(); tp(x, shore().land.at(x, z) + 0.01, z, Math.atan2(x, z)); G().tpc.pitch = 1.05; shore().sleep(); step(1500, () => M.state === 'gather' && M.t > 1); return M; };
const lights = (M) => M.all.slice(0, M.many).filter((m) => m.show > 0.3), away = (l) => { const P = G().player.position; return l.reduce((t, m) => t + Math.hypot(m.x - P.x, m.z - P.z), 0) / (l.length || 1); };

story('shore/under-shoals-keep-to-their-water', {
  about: 'The standing pools and the pockets under clear salt have shoals of 5 to 30 small fish, the living springs none of these. For ten seconds at each of four pools every fish stays in its water, between the bed and the top, and they go about together, facing much the same way (0.6 and over, where 1 is all alike and headings at random come to about 0.3).',
  shore: true,
  setup,
  play() {
    const { land } = shore(), all = part().shoals.pools, wide = pools(), tried = [wide[0], wide[wide.length >> 1], wide.at(-1), pools(true)[0]], sprung = all.filter((s) => s.spots.some(([x, z]) => land.springs.some((q) => Math.hypot(x - q.x, z - q.z) < 0.08))).length; let out = 0, high = 0, n = 0, most = 0, fast = 0, sum = 0, k = 0; const many = [];
    for (const s of tried) {
      by(s); many.push(s.fish.length); 
      step(600, () => { let u = 0, w = 0; for (const f of s.fish) { u += Math.sin(f.a); w += Math.cos(f.a); if (f.air >= 0) continue; n++; if (land.at(f.x, f.z) > s.y - 0.004) out++; if (f.y > s.y || f.y < land.at(f.x, f.z)) high++; most = Math.max(most, f.size); fast = Math.max(fast, f.v); } if (s.pace > 0.02 && s.fish.length) { sum += Math.hypot(u, w) / s.fish.length; k++; } return false; });
    }
    return done(ok(all.length >= 12 && !sprung && many.every((v) => v >= 5 && v <= 30) && n > 5000 && out < n * 0.002 && high === 0 && most <= 0.045 && k > 200 && sum / k > 0.6, { pools: all.length, sprung, many, n, out, high, most: r3(most), fast: r2(fast), on: k, together: r2(sum / k) }));
  },
});

story('shore/under-a-shoal-bursts-and-closes-up', {
  about: 'A bug that wades into a pool sends its shoal apart, away from it (at most one, caught against the bank, is still within 5 cm of it after a second, most times). With the bug gone they find each other again within some seconds. And a jelly at the edge never has a fish within reach for long.',
  shore: true,
  setup,
  play() {
    const { land } = shore(), { player, enemies } = G(), s = pools().find((p) => p.room < 60 && p.room > 24), c = by(s); step(120); const calm = spread(s), goes = [];
    // (three bugs, one after another: where a fish is caught against the bank is luck, so the middle one of the three counts)
    for (let k = 0; k < 3; k++) { const x = s.x, z = s.z, e = spawn('roach', V(x, land.at(x, z) + 0.01, z), { still: true }), from = () => s.fish.reduce((t, f) => t + Math.hypot(f.x - x, f.z - z), 0) / s.fish.length, before = from(); let burst = 0, wide = 0; const hold = () => { e.pos.x = x; e.pos.z = z; };
    step(60, () => { hold(); burst = Math.max(burst, s.burst); wide = Math.max(wide, spread(s)); return false; }); const after = from(), left = s.fish.filter((f) => f.air < 0 && Math.hypot(f.x - x, f.z - z) < 0.05).length;
    step(90, () => { hold(); return false; }); enemies.clear(); let shown = 0; const back = step(900, () => { shown = s.fish.filter((f) => f.show > 0.8).length; return shown === s.fish.length && s.burst < 0 && spread(s) < calm * 1.35; }); goes.push({ burst, wide, more: after / before, left, back, shown }); }
    const mid = (k) => goes.map((g) => g[k]).sort((a, b) => a - b)[1], burst = mid('burst'), wide = mid('wide'), more = mid('more'), left = mid('left'), back = mid('back');
    // the jelly comes down to the water
    const P = player.position, X = P.x, Z = P.z; let close = 0; const to = [X + (c[0] - X) * 0.45, Z + (c[1] - Z) * 0.45]; step(90, (i) => { const u = Math.min(1, i / 60); P.x = X + (to[0] - X) * u; P.z = Z + (to[1] - Z) * u; P.y = Math.max(s.y, land.at(P.x, P.z)) + 0.01; player.velocity.set(0, 0, 0); return false; });
    step(120, () => { P.x = to[0]; P.z = to[1]; player.velocity.set(0, 0, 0); close += s.fish.some((f) => f.show > 0.3 && Math.hypot(f.x - P.x, f.z - P.z) < 0.07); return false; });
    return done(ok(burst > 0 && wide > calm * 1.1 && more > 1.25 && left <= 1 && back < 900 && close < 30, { calm: r3(calm), burst: r2(burst), wide: r3(wide), more: r2(more), left, back, close, goes: goes.map((g) => [g.left, g.back, g.shown]) }));
  },
});

story('shore/under-a-fish-jumps-at-what-flies-over', {
  about: 'Now and then a fish jumps clear of the water and falls back into it: a small ring where it leaves and one where it lands, and a sound. With something small flying over the pool it happens much sooner.',
  shore: true,
  setup,
  play() {
    const S = part().shoals, M = shore(), s = pools()[0]; let over = false; by(s); for (const p of M.parts) if (p !== part()) stub(p, 'living', (add) => { if (over && p === M.parts[0]) add('moth', s.x, s.y + 0.1, s.z, true); });      // (nothing else flies there just now)
    // (one whose time has come may find the shoal hiding, or no room to land: then it is asked again, not in the 4 to 11 s of play)
    const rings = spy(M.ripples, 'push'), sounds = record('shore_sound'); let top = 0, wet = 0, flew = null, down = 0;
    const jumps = (secs, due) => { const was = S.jumps; step(secs * 60, () => { if (due && S.jumps === was) s.jump = 0; const f = s.fish.find((q) => q.air >= 0); if (f) { flew = f; top = Math.max(top, f.y - s.y); } else if (flew) { down++; wet += S.depth(s, flew.x, flew.z) > 0.008; flew = null; } return false; }); return S.jumps - was; };
    const first = jumps(3, true), ring = rings.length, heard = sounds.filter((q) => q.what === 'fry-jump').length;
    const quiet = jumps(20); over = true; const busy = jumps(20);
    return done(ok(first > 0 && ring >= first * 2 - 1 && heard >= first && top > 0.02 && top < 0.12 && down > 0 && wet === down && busy > quiet, { first, ring, heard, top: r3(top), down, wet, quiet, busy }));
  },
});

story('shore/under-lights-in-the-cracks', {
  about: 'A string of small lights starts outside the picture and comes along the cracks to the jelly. It parts round the plate the jelly is on and draws together close by a jelly that keeps still. When the jelly lands hard they pour away along their cracks. Every light is on a crack all the time.',
  shore: true,
  setup,
  play() {
    const [, x, z] = cracks(), { net } = part().motes, M = part().motes, view = shore().view; tp(x, shore().land.at(x, z) + 0.01, z, Math.atan2(x, z)); G().tpc.pitch = 1.05; shore().sleep(); step(5);
    let seen = 0, states = '', off = 0, both = false, checked = 0; const P = G().player.position;
    const onCrack = (m) => { let d = 9; for (const e of net.edges) { const A = e.at; if (Math.abs(A[0] - m.x) > 0.5 || Math.abs(A[1] - m.z) > 0.5) continue; for (let i = 0; i < A.length; i += 3) d = Math.min(d, (A[i] - m.x) ** 2 + (A[i + 1] - m.z) ** 2); } return Math.sqrt(d); };
    const came = step(1500, (i) => {
      if (states.at(-1) !== M.state[0]) { if (M.state === 'come') { const n = net.nodes[M.leg(M.first).A.length ? (M.leg(M.first).A[1] ? net.edges[M.leg(M.first).A[0]].a : net.edges[M.leg(M.first).A[0]].b) : 0]; seen += view.sees(n.x, n.y, n.z); } states += M.state[0]; }
      if (i % 20 === 0) for (const m of lights(M).slice(0, 6)) { checked++; off = Math.max(off, onCrack(m)); }
      // (some go by the one way round the plate and some by the other, at once)
      const ways = [0, 0]; for (const m of lights(M)) { let k = M.last; while (k > M.first && M.leg(k).s > m.s) k--; const L = M.leg(k); if (L.B.length && Math.hypot(m.x - P.x, m.z - P.z) < 0.45) ways[m.side]++; } both ||= ways[0] > 1 && ways[1] > 1;
      return M.state === 'gather' && M.t > (both ? 4 : 8);
    });
    const l = lights(M), near = away(l), many = l.length; bus.emit('land', { pos: P.clone(), drop: 0.3 }); step(70); const far = away(lights(M));
    return done(ok(came < 1500 && !seen && states.includes('c') && states.includes('g') && both && checked > 40 && off < 0.016 && many >= 8 && near < 0.34 && far > near + 0.12, { came, seen, states, both, checked, off: r3(off), many, near: r2(near), far: r2(far) }));
  },
});

story('shore/under-nothing-pops', {
  about: 'Over forty seconds of play along the roads no shoal is put into or taken out of water that is in the picture, and no fish or light that shows moves more than 4 cm from one frame to the next or comes or goes in a single one.',
  shore: true,
  setup,
  play() {
    const { shoals: S, motes: M } = part(), view = shore().view, go = walker(), was = new Map(); let popped = 0, leaps = 0, blinks = 0, shown = 0, worst = 0; step(60);
    const fill = S.fill, empty = S.empty; stub(S, 'fill', function (s, v) { if (this.seen(s, v)) popped++; return fill.call(this, s, v); }); stub(S, 'empty', function (s) { if (s.fish.some((f) => f.show > 0.1 && view.sees(f.x, s.y, f.z))) popped++; return empty.call(this, s); });
    for (let i = 0; i < 2400; i++) {
      go(); const now = [...S.pools.filter((s) => s.on).flatMap((s) => s.fish), ...M.all.slice(0, M.many)];
      for (const f of now) { const o = was.get(f), sees = view.sees(f.x, f.y, f.z); if (o && o.i === i - 1 && sees && o.sees) { shown += f.show > 0.3; const d = Math.hypot(f.x - o.x, f.z - o.z); if (f.show > 0.1 && o.show > 0.1) { worst = Math.max(worst, d); leaps += d > 0.04; } blinks += Math.abs(f.show - o.show) > 0.2; } was.set(f, { x: f.x, z: f.z, show: f.show, i, sees }); }
    }
    return done(ok(!popped && !leaps && !blinks && shown > 2000, { popped, leaps, blinks, shown, worst: r3(worst) }));
  },
});

story('shore/under-lights-never-leap-while-you-hop', {
  about: 'The jelly hopping on the spot drives the string of lights on with each landing. A light left behind goes out where it is and shows again once it has caught up: none moves more than 4 cm in a frame.',
  shore: true,
  setup,
  play() {
    const { motes: M } = part(), { input } = G(), view = shore().view, go = walker(), was = new Map(); let leaps = 0, worst = 0, shown = 0; step(60);
    for (let i = 0; i < 3600; i++) {
      if (i % 1200 < 400) go(); else { input.keys = new Set(); if (i % 30 === 0) input.jumpQueued = true; step(1); }
      for (const f of M.all.slice(0, M.many)) { const o = was.get(f), sees = view.sees(f.x, f.y, f.z), d = o ? Math.hypot(f.x - o.x, f.z - o.z) : 0; if (o && o.i === i - 1 && sees && o.sees && f.show > 0.1 && o.show > 0.1) { shown++; worst = Math.max(worst, d); leaps += d > 0.04; } was.set(f, { x: f.x, z: f.z, show: f.show, i, sees }); }
    }
    return done(ok(!leaps && shown > 1000, { leaps, shown, worst: r3(worst) }));
  },
});

story('shore/under-costs-little-and-keeps-off-the-pan', {
  about: 'All of it is one draw of at most 400 triangles, half as many on a phone set to Low. The lights go dark before the tide in the cracks, and nothing of it is drawn on the Stillclaw\'s pan.',
  shore: true,
  setup,
  play() {
    const U = part(), M = shore(), go = walker(), pan = M.rise.pan; let most = 0, low = 0; const count = () => { let n = 0; for (let i = 0; i < 900; i++) { go(); n = Math.max(n, U.mesh.geometry.instanceCount * 2); } return n; };
    most = count(); const view = M.view; M.sleep(); const update = U.update; let set = true; stub(U, 'update', (dt, v) => { const w = v.low; v.low = set || w; update(dt, v); v.low = w; }); low = count(); set = false;
    const T = string(); step(480, () => lights(T).length >= 8); const lit = lights(T).length, swell = M.uniforms.uSwell.value, P = G().player.position, r = Math.hypot(P.x, P.z), keep = [swell.x, swell.y]; swell.x = r - 0.1; swell.y = 1; for (let i = 0; i < 40; i++) T.update(1 / 60, view, { n: 0, list: [] });      // (the tide itself sets it anew each frame)
    const dark = lights(T).filter((m) => Math.abs(Math.hypot(m.x, m.z) - r) < 0.4).length; [swell.x, swell.y] = keep;
    stub(pan, 'has', () => true); step(2); const drawn = U.drawn;
    return done(ok(most > 40 && most <= 400 && low > 10 && low <= most * 0.65 && lit >= 6 && dark === 0 && drawn === 0, { most, low, lit, dark, drawn }));
  },
});
