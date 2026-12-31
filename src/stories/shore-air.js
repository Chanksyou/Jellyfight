// Stories for the Paleshore: its air and what the wind carries, and what crosses the sky (src/shore-air.js, src/shore-horizon.js `Heavens`, `Great`)
import { G, V, fresh, ok, spawn, step, story, stub, tp } from './kit.js';
import { bus } from '../events.js';
import { GRADE } from '../graphics.js';

const shore = () => G().APT.jungle, air = () => shore().parts.find((p) => p.ropes), r3 = (v) => +v.toFixed(3);
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
// the wind held as it is, blowing this hard everywhere
const blow = (hard) => stub(shore().wind, 'at', () => hard);
// the picture as it is now (r g b a, 0..255, from its lower left)
const look = () => { const { APT, GAME } = G(), gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); GAME.render(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
// a spot on a road, about this far along it
const road = (q, k) => { const all = shore().land.roads, r = all[q % all.length]; return r[Math.floor(k * (r.length - 1))]; };
// a dry spot out on the pan, with nothing standing near it
const pan = () => { const { land: L } = shore(), A = air(); for (const q of [0.4, 0.3, 0.2, 0.12]) for (let r = 1; r < 3; r += 0.1) for (let a = 0; a < 6.28; a += 0.2) { const x = Math.cos(a) * r, z = Math.sin(a) * r; if ([[0, 0], [q, 0], [-q, 0], [0, q], [0, -q]].every(([u, v]) => A.loose(x + u, z + v) > 0.4 && L.slope(x + u, z + v) < 0.3 && !A.against(x + u, z + v, L.at(x, z)))) return [x, z]; } return null; };

story('shore/a-gust-brings-streamers', {
  about: 'In still air no salt blows; in a gust ropes of it run along the ground downwind, and none where water stands or the bog lies. The jelly running through them leaves curls behind it; and while a bug is close they thin to half.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const M = shore(), A = air(), L = M.land, at = pan(), { player, enemies } = G(); blow(0); stand(...at); step(60 * 5); const still = A.blown;
    blow(1); step(60 * 2); const many = A.blown, s = A.ropes.find((q) => q.live && q.on > 0.3), was = s && [s.x, s.z]; step(10); const went = s ? (s.x - was[0]) * M.wind.x + (s.z - was[1]) * M.wind.z : 0;
    const wet = M.land.springs[0], stain = A.loose(M.stage.start[0], M.stage.start[2]), water = M.level(wet.x, wet.z) > -1 ? A.loose(wet.x, wet.z) : 0;
    A.live = 0; for (let i = 0; i < 40; i++) { player.velocity.x = 0.5; step(1); } let curls = 0; for (let i = 0; i < A.live; i++) curls += Math.abs(A.P[i].kind);
    const P = player.position, thick = A.thick.value; spawn('roach', V(P.x + 0.3, L.at(P.x + 0.3, P.z) + 0.01, P.z), { still: true, hp: 9999 }); step(60 * 4); const fight = A.thick.value / thick; enemies.clear(); step(60 * 5); const after = A.thick.value / thick;
    return ok(fight < 0.55 && after > 0.95 && still === 0 && many > 20 && went > 0.03 && stain < 0.2 && water === 0 && curls >= 1, { still, many, fight: r3(fight), after: r3(after), went: r3(went), stain: r3(stain), water, curls });
  },
});

story('shore/a-gust-goes-over-as-one', {
  about: 'Every 8 to 15 seconds one gust goes over, a front from one side of the picture to the other: near things answer first and far ones after, everyone who asks the wind hears it, and the air is still in between.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); },
  play() {
    const A = air(), M = shore(), w = M.wind, u = A.U.uGust.value, starts = [], took = [], heard = []; let t = 0, was = false, calm = 0, least = 99, order = true, asked = true, seen = null; stand(...road(0, 0.5)); const off = bus.on('shore_sound', (e) => { if (e.what === 'gust-over') heard.push(t); });
    step(60 * 62, () => {
      t += 1 / 60; const on = A.gust.on, e = M.view.eye;
      if (on && !was) { starts.push(t); if (starts.length > 1) least = Math.min(least, calm); calm = 0; seen = [null, null, null]; }
      if (on) { const at = [-0.6, 0, 0.6].map((d) => [e.x + u.x * d, e.z + u.y * d]); at.forEach(([x, z], i) => { const g = A.gustAt(x, z); if (g > 0.35) seen[i] ??= t; if (w.at(x, z) < g) asked = false; }); }
      else calm += 1 / 60;
      if (!on && was) { order &&= seen.every(Boolean) && seen[0] < seen[1] && seen[1] < seen[2]; took.push(seen[2] - seen[0]); } was = on;
    }); off();
    const gaps = starts.slice(1).map((s, i) => s - starts[i]);
    return ok(starts[0] < 6 && gaps.length >= 3 && gaps.every((g) => g > 7.9 && g < 15.1) && order && asked && least > 1.4 && took.every((s) => s > 0.8 && s < 3.5) && heard.length >= took.length, { first: r3(starts[0]), gaps: gaps.map(r3), order, asked, still: r3(least), took: took.map(r3), heard: heard.length });
  },
});

story('shore/mist-lies-in-the-hollows', {
  about: 'Mist lies in what is low and over standing water, not on the high ground. It is thin: it never changes the picture much, it opens round the jelly, and with a bug close by it thins to half.',
  shore: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); },
  play() {
    const M = shore(), A = air(), L = M.land, map = M.uniforms.uGlowMap.value.image, sum = { wet: [0, 0], high: [0, 0] }, step_ = 8.8 / map.width;
    for (let j = 8; j < map.width - 8; j += 2) for (let i = 8; i < map.width - 8; i += 2) { const x = (i + 0.5) * step_ - 4.4, z = (j + 0.5) * step_ - 4.4, y = L.at(x, z); let round = 0; for (let k = 0; k < 8; k++) round += L.at(x + 0.3 * Math.cos(k * 0.785), z + 0.3 * Math.sin(k * 0.785)) / 8; const s = L.level(x, z) > -1 && M.stain(x, z) < 0.2 ? sum.wet : L.level(x, z) < -1 && y - round > 0.03 && L.shore(x, z) > 0.2 ? sum.high : null; if (s) { s[0] += map.data[(j * map.width + i) * 4 + 3] / 255; s[1]++; } }
    const wet = sum.wet[0] / sum.wet[1], high = sum.high[0] / sum.high[1];
    // by a pool: the same moment with the veil and without
    const c = A.columns.find((q) => !q.spring && L.level(q.x, q.z) > -1), P = G().player.position; let at = null; for (let r = 0.3; r < 0.8 && !at; r += 0.05) for (let a = 0; a < 6.28 && !at; a += 0.3) { const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; if (L.level(x, z) < -1 && L.slope(x, z) < 0.4) at = [x, z]; }
    stand(...at); A.gust.wait = 99; A.great.next = 99; step(60 * 3); const more = () => { const on = look(); A.veil.visible = false; const off = look(); A.veil.visible = true; const w = G().APT.renderer.getContext().drawingBufferWidth, h = on.length / 4 / w; let most = 0, some = 0, by = 0, n = 0; for (let k = 0; k < on.length; k += 4) { const d = Math.max(on[k] - off[k], on[k + 1] - off[k + 1], on[k + 2] - off[k + 2]), x = (k / 4 % w) / w - 0.5, y = Math.floor(k / 4 / w) / h - 0.5; most = Math.max(most, d); if (d > 5) some++; if (Math.hypot(x * w / h, y) < 0.1) { by += d; n++; } } return { most, some: some / (w * h), by: by / n }; };
    const alone = more(), thick = A.V.z; spawn('roach', V(P.x + 0.3, L.at(P.x + 0.3, P.z) + 0.01, P.z), { still: true, hp: 9999 }); step(60 * 4); const fight = A.V.z / thick; G().enemies.clear();
    return ok(wet > 0.35 && high < 0.12 && alone.some > 0.015 && alone.most < 75 && alone.by < 7 && fight < 0.55, { wet: r3(wet), high: r3(high), most: alone.most, some: r3(alone.some), by: r3(alone.by), fight: r3(fight) });
  },
});

story('shore/glimmers-and-moths-are-by-the-way', {
  about: 'Glimmers go up in columns, apart from each other, near every road; from the first second of a night a few moths are about one near the jelly. As it runs on, those left behind come in from outside the picture: none is ever seen to jump.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); },
  play() {
    const A = air(), M = shore(), L = M.land, C = A.columns, { player } = G(), P = player.position; let close = 9, near = 0, all = 0, jump = 0, seen = 0, frames = 0, met = 0; for (const [i, a] of C.entries()) for (const b of C.slice(i + 1)) if (!(a.spring && b.spring)) close = Math.min(close, Math.hypot(a.x - b.x, a.z - b.z));
    for (let r = 0; r < L.roads.length; r++) for (let k = 0.05; k < 1; k += 0.05) { const [x, z] = road(r, k); all++; if (C.some((c) => Math.hypot(c.x - x, c.z - z) < 1)) near++; }
    const by = () => A.moths.filter((m) => Math.hypot(m.x - P.x, m.z - P.z) < 1.3).length; stand(...road(0, 0.02)); step(60); const first = by();
    const r = L.roads[0], was = A.moths.map((m) => [m.x, m.y, m.z, false]); let g = r[0].slice(0, 2);
    for (let i = 4; i < r.length; i++) { const [x, z] = r[i], d = Math.hypot(x - g[0], z - g[1]), n = Math.max(1, Math.round(d / 0.012)); for (let s = 1; s <= n; s++) { const X = g[0] + (x - g[0]) * s / n, Z = g[1] + (z - g[1]) * s / n; player.spawn(V(X, L.at(X, Z) + 0.005, Z)); step(1); frames++; const { sees } = M.view; let any = 0; A.moths.forEach((m, j) => { const w = was[j], now = sees(m.x, m.y, m.z); if (now || w[3]) jump = Math.max(jump, Math.hypot(m.x - w[0], m.y - w[1], m.z - w[2])); if (now) any++; w[0] = m.x; w[1] = m.y; w[2] = m.z; w[3] = now; }); if (any) seen++; met = Math.max(met, any); } g = [x, z]; }
    const told = []; A.living((k, x, y, z) => told.push(k)); return ok(C.length >= 20 && close > 0.75 && near / all > 0.7 && first >= 3 && jump < 0.03 && seen / frames > 0.3 && told.length === A.moths.length, { columns: C.length, close: r3(close), near: r3(near / all), first, jump: r3(jump), seen: r3(seen / frames), met });
  },
});

story('shore/something-vast-goes-over', {
  about: 'Within the first 25 seconds, and about every minute after, the shadow of something with wide wings goes over the land in 6 to 9 seconds. It only takes light away, the animals and the pools under it get darker too, and whoever wants to can ask where it is. While a Boss or an Elite is up none comes.',
  shore: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); G().tpc.pitch = 1.05; },
  play() {
    // Compare only the passing shadow. A fresh grain pattern changes even untouched pixels.
    stub(GRADE, 'grain', 0);
    const A = air(), M = shore(), S = A.great, heard = []; let t = 0, first = 0, over = 0, wide = 0; const off = bus.on('shore_sound', (e) => { if (/^great/.test(e.what)) heard.push(e.what); }); S.passes = 0; stand(...road(0, 0.5)); A.gust.wait = 99;
    step(60 * 26, () => { t += 1 / 60; return S.now.on > 0; }); first = t; let light = null;
    step(60 * 12, () => { const e = M.view.eye, d = Math.hypot(S.now.x - e.x, S.now.z - e.z); if (S.now.on > 0.5 && d < e.r + S.go?.half * 0.55) over += 1 / 60; if (!light && d < 0.25) { const on = look(); S.mesh.visible = false; const bare = look(); S.mesh.visible = true; let up = 0, down = 0, a = 0, b = 0; for (let k = 0; k < on.length; k += 4) { const x = on[k] + on[k + 1] + on[k + 2], y = bare[k] + bare[k + 1] + bare[k + 2]; up = Math.max(up, x - y); if (x < y * 0.9) { down++; a += x; b += y; } } light = { up, down: down / (on.length / 4), left: a / b }; } return !S.go; });
    off(); const gone = S.now.on === 0 && S.g.instanceCount === 0, next = S.next; A.tick({ phase: 'boss', elites: { alive: [] } }); const boss = A.held; A.tick({ phase: 'explore', elites: { alive: [{ awake: true }] } }); const elite = A.held; stub(A, 'tick', () => {}); S.next = 0.2; step(120); const held = !S.go; A.held = false; step(30); const then = !!S.go; S.still(); wide = S.wide;
    return ok(first < 25 && over > 5 && over < 9.5 && light && light.up <= 4 && light.down > 0.1 && light.left > 0.52 && light.left < 0.8 && gone && next > 25 && next < 72 && heard.includes('great-shadow') && heard.includes('great-call') && boss && elite && held && then, { first: r3(first), over: r3(over), light, next: r3(next), heard, held, then, wide });
  },
});

story('shore/a-landing-puffs-salt', {
  about: 'Landing on dry salt throws it up and out, more to one side than to the other, and it is gone in two seconds; landing in water throws none.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const A = air(), L = shore().land, at = pan(), { player } = G(); blow(0); stand(...at); step(60); A.live = 0;
    let up = 0, many = 99, left = 0; const sides = [];      // (five landings: now and then two gouts are as big as each other, across from each other; and no twist of dust gets up meanwhile)
    for (let q = 0; q < 5; q++) { A.devil.state = 'gone'; A.devil.wait = 99; A.live = 0; player.spawn(V(at[0], L.at(...at) + 0.25, at[1])); step(60, () => A.live > 0); step(12); many = Math.min(many, A.live); const side = [0, 0];
    for (let i = 0; i < A.live; i++) { const p = A.P[i]; side[0] += (p.x - at[0]) / A.live; side[1] += (p.z - at[1]) / A.live; up = Math.max(up, p.y - L.at(p.x, p.z)); }
      sides.push(Math.hypot(...side)); step(60 * 2); left = Math.max(left, A.live); }
    const sink = L.sinks.find((s) => L.water(s.x, s.z) > 0.01) || L.springs.find((s) => L.water(s.x, s.z) > 0.01), wet = sink ? A.burst(sink.x, L.at(sink.x, sink.z), sink.z, 1) : 0;
    return ok(many >= 5 && sides.filter((s) => s > 0.004).length > 2 && up > 0.02 && left === 0 && wet === 0, { many, sides: sides.map(r3), up: r3(up), left, wet });
  },
});

story('shore/a-salt-devil-wanders-and-breaks-up', {
  about: 'A twist of dust gets up near the jelly, wanders over the pan without going up on high ground or into water, and dies down by itself; walked into, it comes apart round the jelly and hurts nothing.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false, hurt: true }); },
  play() {
    const M = shore(), A = air(), D = A.devil, L = M.land, at = pan(), { player, run } = G(); stand(...at); D.state = 'gone';
    const get = () => { for (let i = 0; i < 60; i++) if (A.raise(A.at, player.position)) return true; return false; };
    let up = true, far = 0, wet = 0, climb = 0, thick = 0;
    // (one may get up right beside high ground, and die there at once: the next one then)
    for (let k = 0; k < 6 && up && (far < 0.25 || thick < 0.9); k++) { up = get(); const from = [D.x, D.z]; D.last = 9; let y = L.at(D.x, D.z); step(60 * 13, () => { if (D.state !== 'up') return D.state === 'gone'; far = Math.max(far, Math.hypot(D.x - from[0], D.z - from[1])); wet += L.level(D.x, D.z) > -1; climb = Math.max(climb, L.at(D.x, D.z) - y); y = L.at(D.x, D.z); thick = Math.max(thick, D.on); }); } const died = D.state;
    let tries = 0; while (D.state !== 'up' && tries++ < 8) { get(); D.last = 60; step(150); }      // (one may run into high ground at once, and die there)
    const health = run.health; A.live = 0; const state = [], P = player.position;
    // (walked there: put down far off, the shore takes it for a new run and clears its air)
    step(60, () => { const a = D.x - P.x, b = D.z - P.z, k = Math.min(1, 0.3 / Math.hypot(a, b)), x = P.x + a * k, z = P.z + b * k; player.spawn(V(x, L.at(x, z) + 0.005, z)); state.push(D.state); return D.state !== 'up'; }); const dust = A.live; step(60 * 3, () => D.state === 'gone');
    return ok(up && died === 'gone' && far > 0.25 && wet < 5 && climb < 0.05 && thick > 0.9 && state.includes('broken') && dust > 6 && D.state === 'gone' && run.health === health, { died, far: r3(far), wet, climb: r3(climb), thick: r3(thick), state: state.at(-1), dust, tries, end: D.state });
  },
});

story('shore/moths-keep-to-their-springs', {
  about: 'The moths fly about over the columns of glimmers. When the jelly comes to stand by one they drift off to its other side: none comes round the jelly, and none goes far.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); },
  play() {
    const M = shore(), A = air(), P = G().player.position, far = (m) => Math.hypot(m.x - s.x, m.z - s.z); let s = A.moths[0].home, x = s.x, z = s.z; for (let a = 0; a < 6.28; a += 0.3) { const u = s.x + Math.cos(a) * 0.4, v = s.z + Math.sin(a) * 0.4; if (M.land.level(u, v) < -1 && M.land.slope(u, v) < 0.4) { x = u; z = v; break; } }
    // (put down there, it is a new night for the moths, and they may choose another column by it)
    stand(x, z); step(60 * 3); s = A.moths.map((m) => m.home).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; const mine = A.moths.filter((m) => m.home === s); let near = 9, off = 0, moved = 0; const was = mine.map((m) => [m.x, m.z]); step(60 * 15, () => { for (const m of mine) { near = Math.min(near, Math.hypot(m.x - P.x, m.z - P.z)); off = Math.max(off, far(m)); } }); moved = Math.max(...mine.map((m, i) => Math.hypot(m.x - was[i][0], m.z - was[i][1])));
    return ok(mine.length > 0 && near > 0.16 && off < s.r + 0.8 && moved > 0.03, { mine: mine.length, near: r3(near), off: r3(off), r: r3(s.r), moved: r3(moved) });
  },
});

story('shore/a-star-falls-in-the-water', {
  about: 'A shooting star falls in the sky, and its streak is seen going across still water that looks up at it.',
  shore: true, readback: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); },
  play() {
    const { APT, GAME, tpc } = G(), M = shore(), A = air(), sky = A.sky, t = M.land.tops.find((q) => q.make === 'mirror'), gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const pitch = tpc.pitch; stand(t.x, t.z, 0); tpc.pitch = 0.6; step(30); sky.next = [99, 99, 99]; sky.still(); sky.next = [99, 99, 99];
    const look = () => { GAME.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; }, set = M.uniforms.uMeteor.value;
    // (the same moment with the star, and without)
    sky.fall(M.yaw + Math.PI, 0.75); step(22); const on = set.w, lit = look(); set.w = 0; const dark = look(); let more = 0; for (let k = 0; k < lit.length; k += 4) if (lit[k + 1] - dark[k + 1] > 16) more++;
    step(60); tpc.pitch = pitch; return ok(on > 0.5 && more > 6 && set.w === 0 && !sky.star, { on: r3(on), more });
  },
});

story('shore/the-moon-breathes', {
  about: "Thin cloud slides over the moon, and its light on the whole land rises and falls a little with it, slowly and never by more than a fifth.",
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const A = air(), U = A.U, seen = []; let jump = 0; for (let t = 0; t < 600; t += 0.5) { A.sky.update(0, t, 0); seen.push(U.uMoon.value.g / A.sky.full.g); } for (let i = 1; i < seen.length; i++) jump = Math.max(jump, Math.abs(seen[i] - seen[i - 1]));
    const low = Math.min(...seen), high = Math.max(...seen);
    return ok(low > 0.8 && high <= 1 && high - low > 0.08 && jump < 0.03, { low: r3(low), high: r3(high), jump: r3(jump) });
  },
});

story('shore/the-air-is-cheap', {
  about: 'With a gust blowing, a devil up, a landing and seeds in the air, and something vast going over, all of it is at most 7 draws and 12,000 triangles, the sky is one draw, and nothing new is built.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const { gfx, APT, GAME } = G(), A = air(), M = shore(), at = pan(), all = [A.veil, A.streamers, A.puffs, A.twist, A.drift, A.mothMesh, A.great.mesh], built = () => APT.renderer.info.programs.length;
    stand(...at); step(10); gfx.render(); const first = built(), count = () => { gfx.render(); return [gfx.frameInfo.calls, gfx.frameInfo.triangles]; };
    blow(1); A.gust.wait = 0; A.great.next = 0; for (let i = 0; i < 60 && !A.raise(A.at, G().player.position); i++); step(150); A.burst(...G().player.position.toArray(), 1); step(3); const on = count(); for (const m of all) m.visible = false; const off = count(); for (const m of all) m.visible = true; GAME.render();
    const draws = on[0] - off[0], tris = on[1] - off[1];
    return ok(draws <= 7 && draws >= 6 && tris < 12000 && built() === first && M.root.children.filter((m) => m.name === 'shore sky').length === 1, { draws, tris, more: built() - first });
  },
});
