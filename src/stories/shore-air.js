// Stories for the Paleshore: what the wind carries, and what crosses the sky (src/shore-air.js, src/shore-horizon.js `Heavens`)
import { G, V, fresh, ok, spawn, step, story, stub, tp } from './kit.js';

const shore = () => G().APT.jungle, air = () => shore().parts.find((p) => p.ropes), r3 = (v) => +v.toFixed(3);
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
// the wind held as it is, blowing this hard everywhere
const blow = (hard) => stub(shore().wind, 'at', () => hard);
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
  about: 'The moths fly about over the springs. When the jelly comes to stand by one they drift off to its other side: none comes round the jelly, and none goes far.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false, lash: false }); },
  play() {
    const M = shore(), A = air(), P = G().player.position, s = A.moths[0].home, mine = A.moths.filter((m) => m.home === s), far = (m) => Math.hypot(m.x - s.x, m.z - s.z); let x = s.x, z = s.z; for (let a = 0; a < 6.28; a += 0.3) { const u = s.x + Math.cos(a) * 0.4, v = s.z + Math.sin(a) * 0.4; if (M.land.level(u, v) < -1 && M.land.slope(u, v) < 0.4) { x = u; z = v; break; } }
    stand(x, z); step(60 * 3); let near = 9, off = 0, moved = 0; const was = mine.map((m) => [m.x, m.z]); step(60 * 15, () => { for (const m of mine) { near = Math.min(near, Math.hypot(m.x - P.x, m.z - P.z)); off = Math.max(off, far(m)); } }); moved = Math.max(...mine.map((m, i) => Math.hypot(m.x - was[i][0], m.z - was[i][1])));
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
  about: 'With a gust blowing, a devil up, a landing and seeds in the air, all of it is at most 6 draws and 12,000 triangles, the sky is one draw, and nothing new is built.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const { gfx, APT, GAME } = G(), A = air(), M = shore(), at = pan(), all = [A.streamers, A.puffs, A.twist, A.drift, A.mothMesh], built = () => APT.renderer.info.programs.length;
    stand(...at); step(10); gfx.render(); const first = built(), count = () => { gfx.render(); return [gfx.frameInfo.calls, gfx.frameInfo.triangles]; };
    blow(1); for (let i = 0; i < 60 && !A.raise(A.at, G().player.position); i++); step(150); A.burst(...G().player.position.toArray(), 1); step(3); const on = count(); for (const m of all) m.visible = false; const off = count(); for (const m of all) m.visible = true; GAME.render();
    const draws = on[0] - off[0], tris = on[1] - off[1];
    return ok(draws <= 6 && draws >= 4 && tris < 12000 && built() === first && M.root.children.filter((m) => m.name === 'shore sky').length === 1, { draws, tris, more: built() - first });
  },
});
