// Stories: the Paleshore's dry lightning (src/shore-bolt.js), on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, spawn, step, story, tp } from './kit.js';
import { BOLT } from '../shore-bolt.js';
import { TIDE } from '../shore-tide.js';
import { juice } from '../juice.js';

const shore = () => G().APT.jungle, bolt = () => shore().parts.find((p) => p.bolt).bolt, tide = () => shore().parts.find((p) => p.thins).tide;      // (the reef has a `tide` of its own)
const clock = (t) => { shore().t = TIDE.every * 30 + t; shore().uniforms.uT.value = shore().t; tide().clear(); bolt().clear(); };
const quiet = (opts = {}) => { fresh({ bubbles: false, lash: false, elites: false, weather: true, ...opts }); clock(BOLT.at + 5); step(2); };      // (nothing comes by itself for 7 s)
const done = () => { G().enemies.clear(); shore().sleep(); bolt().clear(); G().GAME.render(); };
const dry = (x, z) => shore().land.level(x, z) - shore().land.at(x, z) < 0.002;
// a tree that may be struck and has water by it; and spots round it
const tree = () => { const B = bolt(), L = B.tall().filter((c) => B.fair(c) && c.tip.y - c.foot.y > 0.6); for (const c of L) c.wet = B.water(c); return L.filter((c) => c.wet.some((w) => Math.hypot(w.x - c.foot.x, w.z - c.foot.z) > BOLT.near + 0.12)).sort((a, b) => b.wet.length - a.wet.length)[0]; };
const round = (c, d, is) => { for (let a = 0; a < 6.3; a += 0.1) { const x = c.foot.x + Math.cos(a) * d, z = c.foot.z + Math.sin(a) * d; if (is(x, z) && shore().land.slope(x, z) < 0.5) return [x, z]; } return null; };

story('shore/lightning-on-the-other-breath', {
  about: 'Once in every two breaths of the hill, half way between two swells of the tide, one tall thing near the jelly (a dead tree, a prism, a tower) spits sparks for 3 s and is struck, once. The tide is over by then.',
  shore: true,
  setup() { quiet(); },
  play() {
    const B = bolt(), T = tide(), c = tree(), log = record('shore_sound'), at = round(c, 0.7, dry) || [c.foot.x + 0.7, c.foot.z]; tp(at[0], shore().land.at(...at) + 0.01, at[1], 0); clock(TIDE.at - 0.1);
    let began = null, struck = null, both = 0, away = 0, t = 0; step(60 * 20, () => { t += 1 / 60; const o = B.on; if (o && began === null) { began = t; away = Math.hypot(o.foot.x - at[0], o.foot.z - at[1]); } if (o && o.t >= 0 && struck === null) struck = t; if (o && (T.front >= 0 || T.columns.length)) both++; });
    const n = (w) => log.filter((s) => s.what === w).length, r = { began, glows: struck - began, away, both, hums: n('bolt-hum'), strikes: n('bolt-strike'), over: !B.on && !B.mesh.visible }; done();
    return ok(Math.abs(began - 12.1) < 0.1 && Math.abs(r.glows - BOLT.glows) < 0.05 && away <= BOLT.seeks[1] + 0.05 && !both && r.hums === 1 && r.strikes === 1 && r.over, r);
  },
});

story('shore/lightning-hurts-by-the-tree-and-in-the-water', {
  about: 'Struck, a tall thing hurts and throws a jelly beside it, and one in the water within 90 cm of it is hurt less and not thrown; each once. One on dry open ground, or over the water in mid-jump, is left alone. Bugs are hurt more, by the same rule.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { player, run } = G(), B = bolt(), c = tree(), hurt = record('damage_taken'), r = {}, L = shore().land, w = c.wet.filter((q) => Math.hypot(q.x - c.foot.x, q.z - c.foot.z) > BOLT.near + 0.12).sort((a, b) => (L.level(b.x, b.z) - L.at(b.x, b.z)) - (L.level(a.x, a.z) - L.at(a.x, a.z)))[0];
    const by = round(c, 0.14, dry) || [c.foot.x + 0.14, c.foot.z], off = round(c, 0.62, dry) || round(c, 0.75, dry);
    const go = (name, x, y, z) => { G().enemies.clear(); clock(BOLT.at + 5); step(70); run.health = 100; tp(x, y, z, 0); player.position.y = y; player.velocity.set(0, 0, 0); const from = player.position.clone(); hurt.length = 0; B.begin(c); B.on.t = -0.001; let up = 0; step(30, () => { up = Math.max(up, player.position.y - from.y); }); const m = hurt.filter((d) => d.targetId === 'player' && d.source === 'lightning'); r[name] = { hits: m.length, asks: m[0]?.amount, up: +up.toFixed(3), lost: +(100 - run.health).toFixed(2), moved: +Math.hypot(player.position.x - from.x, player.position.z - from.z).toFixed(3) }; };
    go('by', by[0], L.at(...by) + 0.01, by[1]); go('wet', w.x, L.at(w.x, w.z) + 0.005, w.z); go('off', off[0], L.at(...off) + 0.01, off[1]); go('over', w.x, w.y + 0.2, w.z);
    G().enemies.clear(); clock(BOLT.at + 5); tp(c.foot.x + 1.5, 0.6, c.foot.z, 0); const a = spawn('roach', V(by[0], L.at(...by) + 0.01, by[1]), { still: true, hp: 100 }), b = spawn('roach', V(off[0], L.at(...off) + 0.01, off[1]), { still: true, hp: 100 }); step(3); B.begin(c); B.on.t = -0.001; step(20); const bugs = [100 - a.hp, 100 - b.hp]; done();
    return ok(r.by.hits === 1 && r.by.asks === BOLT.hurt && r.by.lost > 0 && r.by.up > 0.04 && r.by.moved > 0.03 && r.wet.up < 0.02 && r.wet.hits === 1 && r.wet.asks === BOLT.wet && r.wet.lost < r.by.lost && !r.off.hits && !r.over.hits && bugs[0] === BOLT.bug && !bugs[1], { ...r, bugs });
  },
});

story('shore/lightning-strikes-fair-ground', {
  about: 'On other shores too there is something to strike, and nothing that is stands by the start, a road or a high ground. A tree that has come down is struck no more, nor anything where a river has come; and in a Boss fight there is none.',
  shore: true,
  setup() { quiet(); },
  play() {
    const { run } = G(), B = bolt(), L = shore().land, fair = B.tall().filter((c) => B.fair(c)), bad = fair.filter(({ foot: f }) => Math.min(...L.roads.flat().map(([x, z]) => Math.hypot(x - f.x, z - f.z))) < BOLT.near || Math.hypot(f.x - shore().start.x, f.z - shore().start.z) < 1 || L.tops.some((t) => Math.hypot(t.x - f.x, t.z - f.z) < 0.75 + BOLT.near)).length;
    const T = shore().parts.find((p) => p.fallers), t = T.trees[0], all = B.tall().length; t.state = 'down'; const fewer = B.tall().length < all; t.state = '';
    const c = fair[0], phase = run.phase; B.begin(c); run.phase = 'boss'; B.tick(run, 0.02); const boss = !B.on; run.phase = phase; for (let i = 0; i < 3; i++) shore().wake(i, 1); step(3); const awake = B.tall().filter((q) => B.fair(q)).length; done(); step(2);
    return ok(fair.length > 8 && !bad && fewer && boss && !awake, { all, fair: fair.length, bad, fewer, boss, awake });
  },
});

story('shore/lightning-asks-again-before-it-strikes', {
  about: 'If the tree has come down while it sparked, or a river has reached it, nothing is struck and nobody is hurt.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { run } = G(), B = bolt(), c = tree(), T = shore().parts.find((p) => p.fallers).trees.find((t) => Math.hypot(t.x - c.foot.x, t.z - c.foot.z) < 0.01), log = record('shore_sound'), hurt = record('damage_taken'), r = { tree: !!T };
    const go = (name, change) => { clock(BOLT.at + 5); step(2); tp(c.foot.x + 0.14, shore().land.at(c.foot.x + 0.14, c.foot.z) + 0.01, c.foot.z, 0); run.health = 100; log.length = hurt.length = 0; B.begin(c); B.on.t = -0.02; change(); for (let i = 0; i < 5; i++) B.tick(run, 0.02); r[name] = log.filter((s) => s.what === 'bolt-strike').length + hurt.filter((d) => d.source === 'lightning').length; };
    go('stands', () => {}); if (T) { go('down', () => { T.state = 'down'; }); T.state = ''; } go('river', () => { for (let i = 0; i < 3; i++) shore().wake(i, 1); }); done();
    return ok(r.tree && r.stands === 2 && r.down === 0 && r.river === 0, r);
  },
});

story('shore/lightning-does-not-flicker-when-calm', {
  about: 'With Reduce effects on, the bolt is one stroke that only fades. Without it there are three.',
  shore: true,
  setup() { quiet(); },
  play() {
    const B = bolt(), c = tree(), was = juice.calm, line = B.line, seen = {};
    for (const calm of [false, true]) { juice.calm = calm; const bright = []; B.begin(c); B.on.t = 0; B.on.path = null; B.line = function (l, wide, b, ...more) { if (wide === 0.05) bright.push(b); return line.call(this, l, wide, b, ...more); }; for (let t = 0; t < 0.4; t += 0.02) { B.on.t = t; B.spark(B.on); } delete B.line; B.clear(); seen[calm ? 'calm' : 'plain'] = bright.filter((b, i) => i && b > bright[i - 1] + 1e-6).length; }
    juice.calm = was; done();
    return ok(seen.plain === 2 && seen.calm === 0, seen);      // (how often it grows brighter again)
  },
});

story('shore/lightning-is-one-draw', {
  about: 'All the sparks and the bolt are one draw, only while there are any, and its shader builds on the graphics card.',
  shore: true,
  setup() { quiet(); },
  play() {
    const { APT, GAME } = G(), B = bolt(), c = tree(), at = round(c, 0.7, dry); tp(at[0], shore().land.at(...at) + 0.01, at[1], 0); step(2); GAME.render(); const none = B.mesh.visible; let most = 0; B.begin(c); step(60 * (BOLT.glows + 0.5), () => { most = Math.max(most, B.n); }); GAME.render(); const on = B.mesh.visible;
    const built = APT.renderer.info.programs.filter((p) => p.name === 'shore bolt'), broken = built.map((p) => p.diagnostics?.vertexShader.log || p.diagnostics?.fragmentShader.log || p.diagnostics?.programLog).filter(Boolean); step(60 * BOLT.gone); const after = B.mesh.visible; done();
    return ok(!none && on && !after && built.length > 0 && !broken.length && most > 100 && most * 4 <= B.g.attributes.position.count, { none, on, after, built: built.length, broken, most });
  },
});
