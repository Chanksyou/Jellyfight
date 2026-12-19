// The balance sheets' model (tools/balance-sheet.mjs, docs/agents/balance-model.md): it must reproduce the
// numbers the content files' own comments work out by hand, and every number and knob must cite a real line.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './lib.mjs';
const B = await import('../tools/balance-sheet.mjs');

test('level 1 damage a second matches each type\'s note in content/jellies.kdl', () => {
  const want = { normal: 12.32, fire: 16.065, lightning: 12.1, ice: 12, poison: 12.34, wind: 9.45, glitter: 13.65, tentacle: 17.6 };
  for (const [type, dps] of Object.entries(want)) assert.ok(Math.abs(B.offence(type, B.baseOf(type)) - dps) < 0.1, `${type}: ${B.offence(type, B.baseOf(type))}`);
  assert.ok(Math.abs(B.offence('glitter', B.baseOf('glitter'), 'clump') - (13.65 + 4 * 7 * 0.4 * 1.5)) < 0.1);   // its note: a crowd of 5 takes 26.1 more
  assert.equal(B.offPts(B.OFF0), 100);
});
test('the night, the level curve and the reference jelly', () => {
  assert.ok(Math.abs(B.night(B.ACTS[0]).out - 107.9) < 1);   // 0.22 x 260 + 0.00075 x 260² (act 1's own grow, 0.0015)
  assert.equal(B.levelAt(3), 2);                             // the first level costs 3 XP (`first`)
  assert.equal(B.levelAt(8), 3);                             // then round(4 x 1.35) = 5
  assert.deepEqual(B.refStats('normal', 1), B.baseOf('normal'));
  assert.ok(B.refStats('normal', 10).bubbleDamage > B.baseOf('normal').bubbleDamage);
  assert.ok(Math.abs(Object.values(B.offerChance('normal')).reduce((a, b) => a + b, 0) - 3) < 1e-9);
  assert.equal(B.DEF0, 25);
});
test('every number and every knob cites a line that exists', () => {
  const sheets = B.buildSheets({ runs: 160 });
  assert.deepEqual(sheets.map((s) => s.id), ['S0', 'A1', 'A2', 'A3', 'A4', 'A5', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'C1', 'C2', 'C3', 'C4', 'C5', 'D1', 'D2', 'D3']);
  const real = (src) => {
    const m = /^([\w./-]+):(\d+)$/.exec(src);
    if (!m) return /^(src|content|tools|docs)\//.test(src);
    return +m[2] <= fs.readFileSync(path.join(ROOT, m[1]), 'utf8').split('\n').length;
  };
  for (const s of sheets) {
    for (const [label, , src] of s.numbers) for (const one of String(src).split(', ')) assert.ok(real(one.split(' ')[0]), `${s.id} ${label}: ${src}`);
    for (const f of s.flags) { assert.ok(f.text && f.knob.change && f.knob.does, `${s.id}: ${f.text}`); assert.ok(real(f.knob.at), `${s.id} knob ${f.knob.at}`); }
  }
});

test('Wave B prices a pick with the game\'s own mods', () => {
  const lemon = B.worth('normal', B.MOMENTS[0], { t: { lemon: 1 } });
  assert.ok(Math.abs(lemon.off - 100 * 2 / 7) < 0.01, `Lemon Slice +2 on 7: ${lemon.off}`);     // +2 Attack damage on a level 1 Normal jelly
  assert.equal(lemon.def, 0);
  const pick = B.worth('normal', B.MOMENTS[0], { t: { guitarPick: 1 } });
  assert.ok(Math.abs(pick.dps - 7 * 1.8 * 2 * B.ASSUME.area / 5) < 1e-9, `Guitar Pick every 5 s, ring 2: ${pick.dps}`);   // power x multiple x bugs / seconds
  const glass = B.worth('normal', B.MOMENTS[0], { t: { shotGlass: 1 } });
  assert.ok(Math.abs(glass.off - 50) < 0.01 && glass.def < -19 && glass.def > -21, `Shot Glass: ${glass.off} ${glass.def}`);   // +50% damage, hits take x1.25
});
test('chest odds are seeded, and a Common is likelier than a Rare', () => {
  const x = B.chestOdds('room', 0, 800), y = B.chestOdds('room', 0, 800);
  assert.deepEqual(x, y);
  assert.ok(x.per.common > x.per.rare && x.per.rare > x.per.epic && x.per.epic > x.per.legendary, JSON.stringify(x.per));
  assert.ok(B.chestOdds('elite', 0, 800).legend > x.legend);
});
test('growth reads kills, levels and picks from the night model and the run log', () => {
  const trophy = B.growthWorth(B.nodeOf('treasures', 'trophy'), 0, 3), late = B.growthWorth(B.nodeOf('treasures', 'trophy'), 3, 3);
  assert.ok(trophy.pts > late.pts && late.pts > 0);
  assert.ok(trophy.add.bubbleDamage > 0 && Math.abs(trophy.add.bubbleDamage - Math.min(5, 0.25 * Math.floor(B.FLOW.reduce((s, f) => s + f.kills, 0) / 10))) < 0.5);  // cap=5 per copy
});

test('Wave C reads the bugs and the night', () => {
  const fly = B.attackOf('housefly');
  assert.equal(fly.hits[0].dmg, 4); assert.equal(fly.hits[0].cycle, 1.5); assert.equal(fly.warn, 0.5);
  assert.equal(B.attackOf('roach').hits[0].word, 'touch');
  B.ACTS.forEach((A, i) => { const P = B.pressure(A); assert.ok(Math.abs(P[P.length - 1].level - [9.7, 14.96, 19.2, 22.8][i]) < 0.3, `act ${A.n} ends at level ${P[P.length - 1].level}`); });   // the levels at each Boss door under the steady curve (the old x1.35 curve gave 11.7 / 16.2 / 19.3 / 20.6; acts 2 and 3 send 15% fewer bugs since 15.4 / 19.65; another 15% fewer would give 14.55 / 18.8, so their xpMult went 1.2 → 1.4 and 1.4 → 1.6 to keep these)
});

test('Wave C3 to C5 read the Elites, the Bosses and the jump from the code', () => {
  assert.equal(B.landed([0, 0.1, 0.5, 1.0, 1.6]), 4);                        // one hit per 0.4 s of i-frames (run.js hit): the 0.1 s one is blocked
  const barrage = B.eliteAttacks('controller')[0], P = B.CONTENT.elites;
  assert.ok(Math.abs(barrage.warn - P.controller.skills.barrage.windup / P.pace.tempo) < 1e-9, `barrage warns ${barrage.warn}`);
  assert.equal(B.eliteAttacks('clock').length, 2); assert.equal(B.eliteAttacks('clock', true).length, 3);   // the hour only when angry
  const J = B.jumpArc();
  assert.ok(Math.abs(J.top - 0.2) < 0.005 && J.air > 0.8 && J.air < 2, `a jump: top ${J.top}, ${J.air} s`);   // config.js jumpHeight, 'about a second'
  const vac = B.bossFight(B.ACTS[0]);
  assert.ok(Math.abs(vac.secs - B.RUN_LOG.bossSeconds[0]) < 1, `the Normal jelly's Vacuum fight is solved to the run log: ${vac.secs}`);
});
test('D3 rolls runs with the game\'s own dice, the same every time', () => {
  const a = B.rollRun('fire', 7), b = B.rollRun('fire', 7), c = B.rollRun('fire', 8);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.items, c.items);
  assert.equal(a.doors.length, 4);
  const held = {};
  for (const id of a.items) held[id] = (held[id] || 0) + 1;
  for (const [id, n] of Object.entries(held)) { const t = B.CONTENT.treasures.find((x) => x.id === id); if (t) assert.ok(n <= t.stack, `${id} x${n} over its stack ${t.stack}`); }
  assert.ok(a.doors[3].off > a.doors[0].off, 'a build grows door to door');
});
