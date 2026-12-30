// Exercise the real Worker SQL against SQLite, the database engine used by D1.
import test, { beforeEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker, { nameKey, checkRun, JELLIES, WAVES, top, seasonOf, PRESSURES } from '../worker/index.js';
import { readFileSync } from 'node:fs';
import { ACHIEVEMENTS } from '../src/achievements.js';
import { SCORE, SEASON, actScore, depthBonus, MAX_SCORE, DEPTH_PAID_TO } from '../src/score.js';

const sqlite = new DatabaseSync(':memory:');
let rateBarrier = null;
const statement = (sql, values = []) => ({
  sql, values,
  bind(...next) { return statement(sql, next); },
  async all() {
    const result = { results: sqlite.prepare(sql).all(...values) };
    if (sql === 'SELECT key, at FROM posts WHERE key IN (?, ?)') await rateBarrier?.();
    return result;
  },
  async first() { return sqlite.prepare(sql).get(...values) || null; },
  async run() { return sqlite.prepare(sql).run(...values); },
});
const db = {
  prepare: statement,
  async batch(statements) {
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      const out = statements.map(s => ({ results: sqlite.prepare(s.sql).all(...s.values) }));
      sqlite.exec('COMMIT'); return out;
    } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  },
};
const env = { DB: db, ASSETS: { fetch: async () => new Response('asset') } };
const request = async (path, body) => {
  const response = await worker.fetch(new Request('https://game.test' + path, body === undefined ? {} : {
    method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': body.id || 'test' }, body: JSON.stringify(body),
  }), env);
  return { status: response.status, data: await response.json() };
};
// a score backed by a logged run: acts finished with those scores (the Worker checks them: checkRun) and, in each
// act's details, score facts that add up to what the act earned (the Worker scores the run itself: src/score.js)
function factsFor(points, won, time = 300, act = 1, world = 'apartment') {
  const W = SCORE.worlds[world] || SCORE;
  const gone = W.cleanGone[act - 1], full = W.paceFull[act - 1];
  const none = Array.isArray(W.paceNone) ? W.paceNone[act - 1] : W.paceNone;
  // (a fight time whose Boss pace is a round 10 points, so the other parts' steps can make up the rest)
  let secs = Math.max(10, Math.min(none, time));
  const pace = (t) => Math.round(SCORE.pace * Math.max(0, Math.min(1, (none - t) / (none - full))));
  while (secs > 10 && pace(secs) % 10) secs--;
  const f = won ? { act, world, nightShare: 0, bossShare: 1, bugsOut: 125, bugsCleared: 0, damageTaken: gone, bossSeconds: secs }
    : { act, world, nightShare: 0, bossShare: 0, bugsOut: 125, bugsCleared: 0, damageTaken: 0, bossSeconds: null };
  let r = points - actScore({ ...f, won, elites: 0 }), elites = Math.max(0, Math.min(3, Math.floor(r / 500)));
  r -= elites * 500;
  const night = Math.max(0, Math.min(2000, Math.floor(r / 20) * 20)); f.nightShare = night / 2000; r -= night;
  if (won) { const c = Math.max(0, Math.min(SCORE.clean, Math.floor(r / 30) * 30)); f.damageTaken = gone - c * gone / SCORE.clean; r -= c; }
  else { const b = Math.max(0, Math.min(3000, Math.floor(r / 30) * 30)); f.bossShare = b / 3000; r -= b; }
  f.bugsCleared = r / 10; delete f.act; delete f.world;
  if (actScore({ ...f, act, world, won, elites }) !== points || !Number.isInteger(f.bugsCleared) || f.bugsCleared > 125) throw new Error(`no act earns ${points}${won ? ' cleared' : ''}`);
  return { facts: f, elites };
}
const logAct = (id, run, act, outcome, extra = {}) => {
  const before = sqlite.prepare('SELECT score FROM run_summaries WHERE player_id = ? AND run_id = ? AND act = ?').get(id, run, act - 1)?.score ?? 0;
  const time = extra.time ?? 300, score = extra.score ?? 0;
  const parsed = extra.details ? JSON.parse(extra.details) : {};
  const made = extra.facts ? { facts: extra.facts, elites: 0 } : factsFor(score - before, outcome === 'next-act' || outcome === 'won', time, act, parsed.world || 'apartment');
  const details = JSON.stringify({ season: SEASON, elitesBeaten: made.elites, ...parsed, score: made.facts });
  sqlite.prepare(`INSERT OR REPLACE INTO run_summaries
  (player_id, run_id, act, at, updated_at, revision, finalized, outcome, score, time, level, treasures, details, boss_left)
  VALUES (?, ?, ?, 1, 1e10, 1, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, run, act, outcome === 'in-progress' ? 0 : 1, outcome,
  score, time, extra.level ?? 10, JSON.stringify(extra.treasures ?? [['candle', 1]]), extra.raw ?? details, extra.bossLeft ?? null);
};
const postScore = (body) => { logAct(body.id, 'run-' + body.id, 1, 'died', { score: body.score }); return request('/api/scores', { run: 'run-' + body.id, season: SEASON, ...body }); };
const played = (id) => logAct(id, 'run-played', 1, 'died');   // sharing achievements takes a finished act
const submit = (id, achievements, name = id) => { played(id); return request('/api/achievements', { id, name, achievements }); };
const clearRates = () => sqlite.exec('DELETE FROM posts');
await request('/api/achievements');
beforeEach(() => sqlite.exec('DELETE FROM player_names; DELETE FROM achievement_unlocks; DELETE FROM achievement_players; DELETE FROM posts; DELETE FROM scores; DELETE FROM feedback; DELETE FROM runs; DELETE FROM run_summaries; DELETE FROM perf_reports; DELETE FROM board; DELETE FROM deep_board; DELETE FROM hidden_scores'));
after(() => sqlite.close());

test('an existing summary database gains details without changing historical records', async () => {
  await request('/api/runs', { id: 'player-one', rows: [{ run: 'run-abcdefgh', act: 1, revision: 1, outcome: 'started' }] });
  sqlite.exec('ALTER TABLE run_summaries DROP COLUMN details');
  const { default: coldWorker } = await import('../worker/index.js?details-migration');
  const response = await coldWorker.fetch(new Request('https://game.test/api/runs'), env);
  assert.equal(response.status, 405);
  const row = sqlite.prepare('SELECT run_id, outcome, details FROM run_summaries').get();
  assert.deepEqual({ ...row }, { run_id: 'run-abcdefgh', outcome: 'started', details: null });
});

test('run details retain Elite defeats, pickup order and fatal attribution with bounded sanitized input', async () => {
  const row = { run: 'run-abcdefgh', act: 1, revision: 1, outcome: 'died', details: {
    elitesBeaten: 2, elites: [['mug', 75.35], ['<clock>', -5]], treasuresObtained: 3,
    pickups: [['candle', 10.25, 1], ['candle', 40, 2], ['bad', 'invalid', 1]],
    offers: [['chest', 12.34, ['candle', '<x>', 'rug', 'a', 'b', 'c', 'd'], 'candle'], ['bogus', 1, ['a'], ''], 'bad'],
    cards: [[20, ['fireRate-rare', 'health-common'], 'fireRate-rare', 2]], dealt: { bubble: 6.54, '<x>': 1, tentacle: 'no' }, healed: { regen: 3.26 }, overheal: { dodge: 'no', crumb: 1.04 }, prevented: { shield: 2.5 }, shieldRefilled: 7.77, bossDoor: { level: 9, fireRate: 2.345 },
    killedBy: { unit: '<ladybug>', source: 'missile', extra: 'discard' }, extra: 'discard',
  } };
  const save = async r => { clearRates(); return request('/api/runs', { id: 'player-one', rows: [r] }); };
  assert.equal((await save(row)).data.saved, true);
  const read = () => JSON.parse(sqlite.prepare('SELECT details FROM run_summaries').get().details);
  assert.deepEqual(read(), { jelly: 'normal', upgrades: [], elitesBeaten: 2, elites: [['mug', 75.4], ['clock', 0]], treasuresObtained: 3,
    pickups: [['candle', 10.3, 1], ['candle', 40, 2]],
    offers: [['chest', 12.3, ['candle', 'x', 'rug', 'a', 'b', 'c'], 'candle'], ['chest', 1, ['a'], '']],
    cards: [[20, ['fireRate-rare', 'health-common'], 'fireRate-rare', 2]], dealt: { bubble: 6.5, x: 1 }, healed: { regen: 3.3 }, overheal: { crumb: 1 }, prevented: { shield: 2.5 }, shieldRefilled: 7.8, bossDoor: { level: 9, fireRate: 2.3 },
    killedBy: { unit: 'ladybug', source: 'missile' } });
  await save({ ...row, revision: 2, details: undefined });
  assert.equal(read().elitesBeaten, 2);   // an older client cannot erase recorded detail
  await save({ ...row, revision: 3, details: { ...row.details, elites: Array(40).fill(['mug', 1]), pickups: Array(140).fill(['candle', 1, 2]) } });
  assert.equal(read().elites.length, 32);
  assert.equal(read().pickups.length, 128);
  await save({ ...row, run: 'another-run-id', outcome: 'next-act' });
  assert.equal(JSON.parse(sqlite.prepare('SELECT details FROM run_summaries WHERE run_id = ?').get('another-run-id').details).killedBy, null);
});

test('run details keep the link tag a player arrived by, cleaned, and none when absent', async () => {
  clearRates();
  const save = async (run, from) => { clearRates(); await request('/api/runs', { id: 'player-one', rows: [{ run, act: 1, revision: 1, outcome: 'died', details: { from } }] }); };
  await save('run-fromtag1', 'reddit-webgames_0112<x>');
  await save('run-fromtag2', undefined);
  const from = (run) => JSON.parse(sqlite.prepare('SELECT details FROM run_summaries WHERE run_id = ?').get(run).details).from;
  assert.equal(from('run-fromtag1'), 'reddit-webgames_0112x');
  assert.equal(from('run-fromtag2'), undefined);
});

test('run details keep frame numbers and Settings picks as clamped numbers and fixed words, and drop anything else', async () => {
  clearRates();
  const perf = { ms: 16.74, p95: 900, slow: 0.04871, n: 1200, minRatio: 1.125, tier: 'medium', cap: 30, dpr: 3, w: 844, h: 390, loadMs: 4200.6, lost: 1, ua: 'discard' };
  const settings = { graphics: 'low', fps: 30, text: 'large', easy: 1, music: false, sound: true, calm: false, calmOs: true, name: 'discard' };
  await request('/api/runs', { id: 'player-one', rows: [{ run: 'run-abcdefgh', act: 1, revision: 1, outcome: 'died', details: { perf, settings } }] });
  const read = () => JSON.parse(sqlite.prepare('SELECT details FROM run_summaries').get().details);
  assert.deepEqual(read().perf, { ms: 16.7, p95: 128, slow: 0.049, n: 1200, minRatio: 1.125, tier: 'medium', cap: 30, dpr: 3, w: 844, h: 390, loadMs: 4201, lost: 1 });
  assert.deepEqual(read().settings, { graphics: 'low', fps: 30, text: 'large', easy: true, music: false, sound: true, calm: false, calmOs: true });
  clearRates();
  await request('/api/runs', { id: 'player-one', rows: [{ run: 'run-abcdefgh', act: 1, revision: 2, outcome: 'died',
    details: { perf: { tier: '<b>', ms: 'x', cap: 'y' }, settings: { graphics: 'ultra', fps: 144 } } }] });
  assert.deepEqual(read().perf, { ms: null, p95: null, slow: null, n: 0, minRatio: null, tier: null, cap: 0, dpr: null, w: 0, h: 0, loadMs: 0, lost: 0 });
  assert.equal(read().settings.graphics, null);
  assert.equal(read().settings.fps, null);
  clearRates();
  const more = { ...perf, work: 3.26, workP95: 99, raf: 33.5, held: 0.5004, longest: 9999, gaps: 4, skips: 3, skipMs: 120.4, ua: 'discard',
    load: { steps: [0, 300.4, 'x', 4e6], hiddenMs: 1200.2, first: 1, net: 50, cache: 120.6, bytes: 123456, url: 'discard' } };
  await request('/api/runs', { id: 'player-one', rows: [{ run: 'run-abcdefgh', act: 1, revision: 3, outcome: 'died', details: { perf: more } }] });
  assert.deepEqual(read().perf, { ms: 16.7, p95: 128, slow: 0.049, n: 1200, minRatio: 1.125, tier: 'medium', cap: 30, dpr: 3, w: 844, h: 390, loadMs: 4201, lost: 1,
    work: 3.3, workP95: 64, raf: 33.5, held: 0.5, longest: 250, gaps: 4, skips: 3, skipMs: 120, load: { steps: [0, 300, 0, 600000], hiddenMs: 1200, first: 1, net: 50, cache: 121, bytes: 123456 } });
  clearRates();
  await request('/api/runs', { id: 'player-one', rows: [{ run: 'run-zzzzzzzz', act: 1, revision: 1, outcome: 'died', details: { elitesBeaten: 1 } }] });
  const older = JSON.parse(sqlite.prepare('SELECT details FROM run_summaries WHERE run_id = ?').get('run-zzzzzzzz').details);
  assert.equal('perf' in older || 'settings' in older, false);   // a client from before sends none
});

test('run details keep each act\'s score facts as clamped numbers, and an older client sends none', async () => {
  clearRates();
  const score = { bugsOut: 120.4, bugsCleared: 999999, damageTaken: 42.36, bossSeconds: 71.04, nightShare: 1.4, bossShare: -2, won: true };
  await request('/api/runs', { id: 'player-one', rows: [{ run: 'run-scoreabc', act: 1, revision: 1, outcome: 'next-act', details: { score } }] });
  const read = (run) => JSON.parse(sqlite.prepare('SELECT details FROM run_summaries WHERE run_id = ?').get(run).details);
  assert.deepEqual(read('run-scoreabc').score, { bugsOut: 120, bugsCleared: 100000, damageTaken: 42.4, bossSeconds: 71, nightShare: 1, bossShare: 0 });
  clearRates();
  await request('/api/runs', { id: 'player-one', rows: [{ run: 'run-scorexyz', act: 1, revision: 1, outcome: 'died', details: { score: { bossSeconds: null, damageTaken: 'x' } } }] });
  assert.deepEqual(read('run-scorexyz').score, { bugsOut: 0, bugsCleared: 0, damageTaken: null, bossSeconds: null, nightShare: null, bossShare: null });
  clearRates();
  await request('/api/runs', { id: 'player-one', rows: [{ run: 'run-scoreold', act: 1, revision: 1, outcome: 'died', details: { elitesBeaten: 1 } }] });
  assert.equal('score' in read('run-scoreold'), false);
  assert.equal('season' in read('run-scoreold'), false);   // an older client sends no season
  clearRates();
  await request('/api/runs', { id: 'player-one', rows: [{ run: 'run-season', act: 1, revision: 1, outcome: 'died', details: { season: SEASON } }] });
  assert.equal(read('run-season').season, SEASON);
});

test('the phone bench\'s results are kept in perf_reports: bounded, no player id, one per address every 30 seconds', async () => {
  const post = (body) => worker.fetch(new Request('https://game.test/api/perf', { method: 'POST', headers: { 'cf-connecting-ip': 'phone-a', 'user-agent': 'U'.repeat(300) }, body: JSON.stringify(body) }), env).then(async r => ({ status: r.status, data: await r.json() }));
  const bench = { env: { build: 'v1' }, moments: [{ name: 'quiet room', ms: 16.7 }] };
  assert.deepEqual((await post({ build: 'v1', device: 'phone', bench })).data, { sent: true });
  const row = sqlite.prepare('SELECT * FROM perf_reports').get();
  assert.deepEqual({ ...row, at: 0, ua: row.ua.length }, { at: 0, build: 'v1', device: 'phone', ua: 200, json: JSON.stringify(bench) });
  assert.equal((await post({ build: 'v1', bench })).status, 429);
  clearRates();
  assert.equal((await post({ bench: { pad: 'x'.repeat(9000) } })).status, 413);
  assert.equal((await post({ bench: 'text' })).status, 400);
  assert.equal((await post({})).status, 400);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM perf_reports').get().n, 1);
  const get = await worker.fetch(new Request('https://game.test/api/perf'), env);
  assert.equal(get.status, 405);
});

test('act summaries are idempotent, ordered, and final results survive late checkpoints', async () => {
  const save = async (rows) => {
    clearRates();
    return request('/api/runs', { id: 'player-one', rows });
  };
  const row = { run: 'run-abcdefgh', act: 1, revision: 1, outcome: 'started', build: 'v361', device: 'phone', lost: { roach: 4.35 } };
  assert.equal((await save([row])).data.saved, true);
  await save([{ ...row, outcome: 'in-progress', revision: 3, time: 90 }]);
  await save([{ ...row, revision: 2, time: 10 }]);
  assert.equal(sqlite.prepare('SELECT time FROM run_summaries').get().time, 90);
  await save([{ ...row, outcome: 'died', revision: 4, time: 100 }]);
  await save([{ ...row, outcome: 'in-progress', revision: 5, time: 95 }]);
  await save([{ ...row, outcome: 'died', revision: 4, time: 100 }]);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM run_summaries').get().n, 1);
  const saved = sqlite.prepare('SELECT * FROM run_summaries').get();
  assert.deepEqual([saved.outcome, saved.time, saved.finalized], ['died', 100, 1]);
  assert.deepEqual(JSON.parse(saved.health_lost), { roach: 4.4 });
  await save([{ ...row, act: 2 }, { ...row, run: 'another-run-id' }]);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM run_summaries').get().n, 3);
  assert.equal((await request('/api/runs', { id: 'player-one', rows: [row] })).status, 429);
});

test('summary batches reject invalid and oversized input atomically, and the old one-act format is refused', async () => {
  const row = { run: 'run-abcdefgh', act: 1, revision: 1, outcome: 'started' };
  for (const rows of [[], Array(9).fill(row), [row, { ...row, act: 5 }], [{ ...row, revision: NaN }], [{ ...row, outcome: 'invented' }], [null]]) {
    assert.equal((await request('/api/runs', { id: 'player-one', rows })).status, 400);
  }
  assert.equal((await request('/api/runs', { id: 'player-one', rows: [row], extra: 'x'.repeat(48000) })).status, 413);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM run_summaries').get().n, 0);
  assert.equal((await request('/api/runs', { id: 'player-one', run: 'old-run-abcdefgh', act: 1, outcome: 'died' })).status, 400);
  assert.equal((await request('/api/runs')).status, 405);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM runs').get().n, 0);
});

test('achievement board unions unique earned IDs without shrinking earlier totals', async () => {
  let result = await submit('player-one', ['perfect-boss', 'perfect-boss'], '<Jelly>');
  assert.equal(result.status, 200); assert.equal(result.data.mine.count, 1); assert.equal(result.data.mine.name, 'Jelly');
  clearRates();
  result = await submit('player-one', ['pack-light']);
  assert.equal(result.data.mine.count, 2);
  clearRates();
  result = await submit('player-one', ['perfect-boss']);
  assert.equal(result.data.mine.count, 2);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM achievement_unlocks').get().n, 2);
});

test('achievement board returns only five leaders, hides other IDs, and includes own total outside top five', async () => {
  const ids = ACHIEVEMENTS.map(a => a.id);
  for (let i = 1; i <= 7; i++) await submit('player-' + i, ids.slice(0, i));
  const { data } = await request('/api/achievements?me=player-1');
  assert.deepEqual(data.top.map(r => r.count), [7, 6, 5, 4, 3]);
  assert.ok(data.top.every(r => !Object.hasOwn(r, 'id')));
  assert.equal(data.mine.id, 'player-1'); assert.equal(data.mine.count, 1);
  const own = await request('/api/achievements?me=player-7');
  assert.equal(own.data.top[0].id, 'player-7');
});

test('invalid achievement IDs, empty submissions, oversized lists and invalid player IDs are rejected', async () => {
  for (const [id, ids] of [['bad', ['perfect-boss']], ['player-one', ['invented']], ['player-one', []], ['player-one', Array(ACHIEVEMENTS.length + 1).fill('perfect-boss')], ['player-one', [null]]]) {
    assert.equal((await submit(id, ids)).status, 400);
  }
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM achievement_players').get().n, 0);
  const response = await worker.fetch(new Request('https://game.test/api/achievements', { method: 'POST', body: '{' }), env);
  assert.equal(response.status, 400);
});

test('achievement portraits persist a sanitized look without needing a score and survive older clients', async () => {
  const look = { body: 'moon', color: '#12abcd', top: 'crown', unknown: 'discard', name: 'x'.repeat(50) };
  played('player-one');
  const send = extra => request('/api/achievements', { id: 'player-one', name: 'Portrait Jelly', achievements: ['perfect-boss'], ...extra });
  const first = await send({ look });
  const expected = { body: 'moon', color: '#12abcd', top: 'crown', name: 'x'.repeat(24) };
  assert.deepEqual(first.data.mine.look, expected);
  assert.deepEqual(first.data.top[0].look, expected);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM board').get().n, 0);
  clearRates(); await send({});
  assert.deepEqual((await request('/api/achievements?me=player-one')).data.mine.look, expected);
  clearRates(); await send({ look: { body: 'nettle', color: '#abcdef' } });
  assert.equal((await request('/api/achievements')).data.top[0].look.body, 'nettle');
});

test('legacy achievement rows gain portrait storage without losing totals and use an existing score look', async () => {
  await submit('player-one', ['perfect-boss'], 'Legacy Jelly');
  const look = { body: 'moon', color: '#123456' };
  await postScore({ id: 'player-one', name: 'Legacy Jelly', score: 100, look });
  sqlite.exec('ALTER TABLE achievement_players DROP COLUMN look');
  const { default: cold } = await import('../worker/index.js?achievement-look-migration');
  const response = await cold.fetch(new Request('https://game.test/api/achievements?me=player-one'), env);
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.mine.name, 'Legacy Jelly'); assert.equal(data.mine.count, 1);
  assert.deepEqual(data.mine.look, look); assert.deepEqual(data.top[0].look, look);
  assert.ok(sqlite.prepare('PRAGMA table_info(achievement_players)').all().some(c => c.name === 'look'));
});

test('sharing achievements is rate limited separately from posting game scores', async () => {
  assert.equal((await submit('player-one', ['perfect-boss'])).status, 200);
  assert.equal((await submit('player-one', ['pack-light'])).status, 429);
  assert.equal((await postScore({ id: 'player-one', name: 'Jelly', score: 100, won: true })).status, 200);
  clearRates();
  assert.equal((await submit('player-one', ['pack-light'])).data.mine.count, 2);
});

test('concurrent submissions preserve the union of different achievements', async () => {
  // Both requests can pass the asynchronous rate check before either writes; neither grant may be lost.
  let release, readers = 0; const ready = new Promise(resolve => { release = resolve; });
  rateBarrier = () => { if (++readers === 2) release(); return ready; };
  try {
    const responses = await Promise.all([submit('player-one', ['perfect-boss']), submit('player-one', ['pack-light'])]);
    assert.ok(responses.every(r => r.status === 200));
    assert.equal((await request('/api/achievements?me=player-one')).data.mine.count, 2);
  } finally { rateBarrier = null; }
});

test('counts come from grants rather than a supplied count, and ties have stable ordering', async () => {
  played('player-two');
  await request('/api/achievements', { id: 'player-two', achievements: ['perfect-boss'], count: 999 });
  await submit('player-one', ['perfect-boss']);
  sqlite.exec('UPDATE achievement_unlocks SET at = 1');
  const { data } = await request('/api/achievements');
  assert.deepEqual(data.top.map(r => r.count), [1, 1]);
  assert.deepEqual(data.top.map(r => r.name), ['player-one', 'Guest']);
});

test('beta feedback is kept as plain text with its run, rate limited, and never readable over the API', async () => {
  const send = (body) => request('/api/feedback', { id: 'player-one', build: 'v361', act: 2, won: false, score: 1234, device: 'phone', from: 'friends', screen: 'title', ...body });
  assert.equal((await send({ text: '  The Mug is too hard\nloved the jelly \u0007 ' })).data.sent, true);
  const row = sqlite.prepare('SELECT * FROM feedback').get();
  assert.equal(row.text, 'The Mug is too hard\nloved the jelly');
  assert.deepEqual([row.player_id, row.build, row.act, row.won, row.score, row.device], ['player-one', 'v361', 2, 0, 1234, 'phone']);
  assert.deepEqual([row.from_tag, row.screen], ['friends', 'title']);
  assert.equal((await send({ text: 'again' })).status, 429);
  clearRates();
  assert.equal((await send({ text: 'x'.repeat(5000) })).data.sent, true);
  assert.equal(sqlite.prepare('SELECT MAX(LENGTH(text)) AS n FROM feedback').get().n, 1000);
  clearRates();
  assert.equal((await send({ text: '   ' })).status, 400);
  assert.equal((await request('/api/feedback', { id: 'bad', text: 'hi' })).status, 400);
  assert.equal((await request('/api/feedback')).status, 405);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM feedback').get().n, 2);
});

test('names are unique across scores and achievements, including case and spaces', async () => {
  assert.equal((await postScore({ id: 'player-one', name: ' Sea   Jelly ', score: 500 })).data.posted, true);
  const clash = await postScore({ id: 'player-two', name: 'sea jelly', score: 700 });
  assert.equal(clash.status, 409); assert.equal(clash.data.why, 'taken');
  assert.equal((await submit('player-three', ['perfect-boss'], 'SEA JELLY')).data.why, 'taken');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM board').get().n, 1);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM achievement_unlocks').get().n, 0);
});

test('a player who leaves the name empty gets a free Guest name, and a named player keeps theirs', async () => {
  const named = (id) => sqlite.prepare('SELECT name FROM player_names WHERE id = ?').get(id).name;
  assert.equal((await postScore({ id: 'player-one', name: 'Guest', score: 500 })).data.posted, true);
  assert.equal((await postScore({ id: 'player-two', name: '  ', score: 700 })).data.posted, true);
  assert.equal((await submit('player-three', ['perfect-boss'], 'Guest')).data.posted, true);
  assert.deepEqual(['player-one', 'player-two', 'player-three'].map(named), ['Guest', 'Guest 2', 'Guest 3']);
  assert.equal(sqlite.prepare('SELECT name FROM board WHERE id = ?').get('player-two').name, 'Guest 2');
  await postScore({ id: 'player-four', name: 'Squid', score: 400 });
  clearRates(); sqlite.exec("DELETE FROM board WHERE id = 'player-four'");
  assert.equal((await postScore({ id: 'player-four', name: 'Guest', score: 600 })).data.posted, true);
  assert.equal(sqlite.prepare('SELECT name FROM board WHERE id = ?').get('player-four').name, 'Squid');
  assert.equal((await postScore({ id: 'player-five', name: 'guest 2', score: 300 })).data.why, 'taken');   // a numbered Guest is someone's own name
});

test('names that look the same are the same name, and nothing invisible is kept', async () => {
  const same = (a, b) => assert.equal(nameKey(a), nameKey(b), `${a} / ${b}`), differ = (a, b) => assert.notEqual(nameKey(a), nameKey(b), `${a} / ${b}`);
  same('Not Tim', 'N\u043et Tim'); same('Bill', 'B1Il'); same('JON', '\u0408\u039fN'); same('Sea\u200b Jelly', 'sea jelly'); same('\u202eJon', 'jon'); same('Jon\u3164', 'Jon'); same('Jon\u2800', 'Jon');
  differ('Jeff', 'Jeff!'); differ('Not Tim', 'Not, Not Tim'); differ('Guest 1', 'Guest 11'); differ('\u0412\u043e\u0432\u0430', '\u0412\u0438\u0442\u044f'); differ('\u6d77', '\u6708');
  assert.equal((await postScore({ id: 'player-one', name: 'Not Tim', score: 500 })).data.posted, true);
  assert.equal((await postScore({ id: 'player-two', name: 'N\u043et\u200b Tim', score: 700 })).data.why, 'taken');
  const family = '\u{1f468}\u200d\u{1f469}\u{1f3fd}\u200d\u{1f467} \u2764\ufe0f';                     // an emoji's own joiners stay
  await postScore({ id: 'player-three', name: '\u202e' + family + '\u200b\u00ad', score: 400 });
  assert.equal(sqlite.prepare('SELECT name FROM board WHERE id = ?').get('player-three').name, family);
  await postScore({ id: 'player-four', name: '\u200b\u3164', score: 300 });                                 // nothing to see: no name
  assert.equal(sqlite.prepare('SELECT name FROM board WHERE id = ?').get('player-four').name, 'Guest');
});

test('names claimed before lookalikes were told apart get their new key at the next cold start, the earlier of two keeping the name', async () => {
  const add = sqlite.prepare('INSERT INTO player_names (id, name, name_key, at) VALUES (?, ?, ?, ?)');
  add.run('player-late', 'B1ll', 'b1ll', 20); add.run('player-first', 'Bill', 'bill', 10); add.run('player-other', 'Guest 10', 'guest 10', 30);
  const { default: cold } = await import('../worker/index.js?name-keys');
  assert.equal((await cold.fetch(new Request('https://game.test/api/scores'), env)).status, 200);
  const keys = () => Object.fromEntries(sqlite.prepare('SELECT id, name_key FROM player_names').all().map((r) => [r.id, r.name_key]));
  assert.deepEqual(keys(), { 'player-late': 'b1ll', 'player-first': nameKey('Bill'), 'player-other': nameKey('Guest 10') });
  assert.equal((await postScore({ id: 'player-new', name: 'guest 10', score: 300 })).data.why, 'taken');
});

test('achievements, and the name they claim, take a finished act that lasted a minute by the server\'s clock', async () => {
  const share = () => { clearRates(); return request('/api/achievements', { id: 'player-one', name: 'Jelly', achievements: ['pack-rat'] }); };
  assert.deepEqual([(await share()).status, (await share()).data.why], [422, 'unplayed']);
  logAct('player-one', 'run-one', 1, 'in-progress');
  assert.equal((await share()).data.why, 'unplayed');
  logAct('player-one', 'run-one', 1, 'died'); sqlite.exec('UPDATE run_summaries SET updated_at = at + 5000');
  assert.equal((await share()).data.why, 'unplayed');
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM player_names').get().n, 0);
  sqlite.exec('UPDATE run_summaries SET updated_at = at + 60000');
  assert.equal((await share()).data.posted, true);
});

test('renaming preserves the run and achievement dates and frees the old name', async () => {
  await postScore({ id: 'player-one', name: 'Original', score: 500, look: { body: 'moon' } });
  await submit('player-one', ['perfect-boss'], 'Original');
  const before = { ...sqlite.prepare('SELECT * FROM board').get() };
  const earned = sqlite.prepare('SELECT at FROM achievement_unlocks').get().at;
  const result = await request('/api/name', { id: 'player-one', name: ' New   Name ' });
  assert.equal(result.data.renamed, true); assert.equal(result.data.name, 'New Name');
  assert.deepEqual({ ...sqlite.prepare('SELECT * FROM board').get() }, { ...before, name: 'New Name' });
  assert.equal(sqlite.prepare('SELECT name FROM achievement_players').get().name, 'New Name');
  assert.equal(sqlite.prepare('SELECT at FROM achievement_unlocks').get().at, earned);
  clearRates();
  await submit('player-one', ['pack-light'], 'New Name');
  assert.equal(sqlite.prepare('SELECT name FROM achievement_players').get().name, 'New Name');
  assert.equal((await postScore({ id: 'player-two', name: 'Original', score: 200 })).data.posted, true);
  clearRates();
  assert.equal((await request('/api/name', { id: 'player-one', name: 'original' })).data.why, 'taken');
  assert.equal(sqlite.prepare('SELECT name FROM board WHERE id = ?').get('player-one').name, 'New Name');
});

test('rename rejects unknown players, blank names, malformed requests and rapid repeat changes', async () => {
  assert.equal((await request('/api/name', { id: 'player-one', name: 'Unknown' })).status, 404);
  await postScore({ id: 'player-one', name: 'Jelly', score: 500 });
  assert.equal((await request('/api/name', { id: 'player-one', name: ' ' })).status, 400);
  assert.equal((await request('/api/name', { id: 'player-one', name: 'Squid' })).data.renamed, true);
  assert.equal((await request('/api/name', { id: 'player-one', name: 'Octopus' })).status, 429);
});

test('simultaneous name claims have one winner and do not partially save the loser', async () => {
  const results = await Promise.all(['player-one', 'player-two'].map(id => postScore({ id, name: 'Same Jelly', score: 500 })));
  assert.equal(results.filter(r => r.data.posted).length, 1);
  assert.equal(results.filter(r => r.data.why === 'taken').length, 1);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM board').get().n, 1);
});

test('migration keeps earliest saved name, reserves existing numbered names, and is idempotent', async () => {
  sqlite.exec("DELETE FROM migrations WHERE name = 'player-names'");
  const insert = sqlite.prepare('INSERT INTO scores (id, name, score, at) VALUES (?, ?, ?, ?)');
  insert.run('player-first', 'Jelly', 500, 10);
  insert.run('player-later', ' jelly ', 900, 20);
  insert.run('player-number', 'Jelly 2', 400, 30);
  const { default: cold } = await import('../worker/index.js?names-migration');
  const result = await cold.fetch(new Request('https://game.test/api/scores'), env);
  assert.equal(result.status, 200);
  assert.equal(sqlite.prepare('SELECT name FROM scores WHERE id = ?').get('player-first').name, 'Jelly');
  assert.equal(sqlite.prepare('SELECT name FROM scores WHERE id = ?').get('player-later').name, 'jelly 3');
  assert.equal(sqlite.prepare('SELECT name FROM scores WHERE id = ?').get('player-number').name, 'Jelly 2');
  assert.equal(sqlite.prepare('SELECT score FROM scores WHERE id = ?').get('player-later').score, 900);
  await request('/api/name', { id: 'player-first', name: 'Squid' });
  const { default: another } = await import('../worker/index.js?names-again');
  await another.fetch(new Request('https://game.test/api/scores'), env);
  assert.equal(sqlite.prepare('SELECT name FROM player_names WHERE id = ?').get('player-first').name, 'Squid');   // the rename stands (the old scores table is no longer kept in step)
});

test('a score must be the last act of a run its player logged, and the run must look playable', async () => {
  const post = (run, score) => { clearRates(); return request('/api/scores', { id: 'player-one', name: 'Jelly', run, score, season: SEASON }); };
  assert.equal((await post(undefined, 500)).data.why, 'unverified');            // no run named
  assert.equal((await post('run-missing', 500)).data.why, 'pending');           // its log hasn't arrived
  logAct('player-one', 'run-good', 1, 'next-act', { score: 12000, level: 13 });
  assert.equal((await post('run-good', 12000)).data.why, 'pending');            // still going
  logAct('player-one', 'run-good', 2, 'died', { score: 19000, level: 16, time: 90 });
  assert.equal((await post('run-good', 60000)).data.why, 'unverified');         // not the score it logged
  assert.equal((await post('run-good', 19000)).data.posted, true);
  logAct('player-one', 'run-skip', 1, 'next-act', { score: 10000 });             // act 2 missing
  logAct('player-one', 'run-skip', 3, 'died', { score: 16000, facts: {} });
  assert.equal((await post('run-skip', 16000)).data.why, 'unverified');
  logAct('player-one', 'run-open', 1, 'in-progress', { score: 5000 });          // act 1 never finished
  logAct('player-one', 'run-open', 2, 'died', { score: 11000 });
  assert.equal((await post('run-open', 11000)).data.why, 'unverified');
  logAct('player-one', 'run-level', 1, 'died', { score: 7000, level: 30 });     // level 30 in act 1
  assert.equal((await post('run-level', 7000)).data.why, 'unverified');
  logAct('player-one', 'run-stack', 1, 'died', { score: 7000, treasures: [['penSpring', 10]] });
  assert.equal((await post('run-stack', 7000)).data.why, 'unverified');
  logAct('player-one', 'run-rush', 1, 'next-act', { score: 10000, time: 40 });   // cleared act 1 in 40 s
  logAct('player-one', 'run-rush', 2, 'died', { score: 16000 });
  assert.equal((await post('run-rush', 16000)).data.why, 'unverified');
  assert.equal(sqlite.prepare('SELECT score FROM board').get().score, 19000);
});

test('act 4 has a night before its arena: a win or an Encore fight takes 170 s, and its levels go higher', async () => {
  const post = (run, score) => { clearRates(); return request('/api/scores', { id: 'player-one', name: 'Jelly', run, score, season: SEASON }); };
  const upTo3 = (run) => [1, 2, 3].forEach((act) => logAct('player-one', run, act, 'next-act', { score: act * 10000, level: 10 + act }));
  upTo3('run-won4'); logAct('player-one', 'run-won4', 4, 'won', { score: 40000, level: 31, time: 260 });       // the night, then the Encore beaten
  assert.equal((await post('run-won4', 40000)).data.posted, true);
  upTo3('run-quick'); logAct('player-one', 'run-quick', 4, 'won', { score: 40000, level: 20, time: 90 });    // won act 4 without its night
  assert.equal((await post('run-quick', 40000)).data.why, 'unverified');
  upTo3('run-arena'); logAct('player-one', 'run-arena', 4, 'died', { score: 36000, level: 20, time: 120, bossLeft: 60 });   // in the arena too soon
  assert.equal((await post('run-arena', 36000)).data.why, 'unverified');
  upTo3('run-room4'); logAct('player-one', 'run-room4', 4, 'died', { score: 36500, level: 20, time: 60 });     // dried out in the room: no rule on time
  assert.equal((await post('run-room4', 36500)).data.why, 'lower');                // verified, but below the win above
  upTo3('run-high4'); logAct('player-one', 'run-high4', 4, 'won', { score: 40000, level: 33, time: 300 });    // past act 4's level cap
  assert.equal((await post('run-high4', 40000)).data.why, 'unverified');
});

test('a score names the jelly type its run was logged as, and a missing type is Normal', async () => {
  const post = (run, score, jelly) => { clearRates(); return request('/api/scores', { id: 'player-one', name: 'Jelly', run, score, jelly, season: SEASON }); };
  logAct('player-one', 'run-older', 1, 'died', { score: 1000 });                                   // no jelly type logged or posted: Normal
  assert.deepEqual((await post('run-older', 1000)).data, { posted: true });
  logAct('player-one', 'run-fire', 1, 'next-act', { score: 10000, details: JSON.stringify({ jelly: 'fire' }) });
  logAct('player-one', 'run-fire', 2, 'died', { score: 15000, details: JSON.stringify({ jelly: 'fire' }) });
  assert.equal((await post('run-fire', 15000)).data.why, 'unverified');                          // posted as Normal
  assert.equal((await post('run-fire', 15000, 'ice')).data.why, 'unverified');                   // posted as another type
  assert.equal((await post('run-fire', 15000, 'fire')).data.posted, true);
  logAct('player-one', 'run-swap', 1, 'next-act', { score: 10000, details: JSON.stringify({ jelly: 'fire' }) });
  logAct('player-one', 'run-swap', 2, 'died', { score: 15000, details: JSON.stringify({ jelly: 'ice' }) });   // changed type mid-run
  assert.equal((await post('run-swap', 15000, 'ice')).data.why, 'unverified');
});

test('a jelly type run with up to 4 Attack upgrades (one at the start, one per boss) and several former evolutions posts, and the board shows its type', async () => {
  const post = (run, score, jelly) => { clearRates(); return request('/api/scores', { id: 'player-one', name: 'Jelly', run, score, jelly, season: SEASON }); };
  const typed = (upgrades) => JSON.stringify({ jelly: 'fire', upgrades });
  sqlite.prepare('UPDATE run_summaries SET evolutions = ?').run('[]');
  logAct('player-one', 'run-many', 1, 'next-act', { score: 10000, details: typed(['slowBurn']) });
  logAct('player-one', 'run-many', 2, 'next-act', { score: 20000, details: typed(['slowBurn', 'fireBreath']) });
  logAct('player-one', 'run-many', 3, 'next-act', { score: 30000, details: typed(['slowBurn', 'fireBreath', 'a', 'b', 'c']) });   // a fifth upgrade
  logAct('player-one', 'run-many', 4, 'died', { score: 35000, details: typed(['slowBurn', 'fireBreath', 'a', 'b', 'c']) });
  assert.equal((await post('run-many', 35000, 'fire')).data.why, 'unverified');
  logAct('player-one', 'run-fire', 1, 'next-act', { score: 10000, treasures: [['candle', 1]], details: typed(['slowBurn']) });
  logAct('player-one', 'run-fire', 2, 'next-act', { score: 20000, details: typed(['slowBurn', 'fireBreath']) });
  logAct('player-one', 'run-fire', 3, 'died', { score: 25000, details: typed(['start', 'slowBurn', 'fireBreath', 'a']) });   // the run's opening upgrade, then one per boss
  sqlite.prepare("UPDATE run_summaries SET evolutions = ? WHERE run_id = 'run-fire'").run('["moon","lion","box"]');   // three former evolutions as Legendaries
  assert.equal((await post('run-fire', 25000, 'fire')).data.posted, true);
  const { data } = await request('/api/scores?me=player-one');
  assert.equal(data.top[0].jelly, 'fire');
  assert.equal(data.mine.jelly, 'fire');
  const save = async r => { clearRates(); return request('/api/runs', { id: 'player-one', rows: [r] }); };
  await save({ run: 'run-upgrades', act: 1, revision: 1, outcome: 'died', details: { jelly: 'ice', upgrades: ['frostbite', '<bad>', 7] } });
  assert.deepEqual(JSON.parse(sqlite.prepare("SELECT details FROM run_summaries WHERE run_id = 'run-upgrades'").get().details).upgrades, ['frostbite', 'bad', '7']);
});

// One logged act as checkRun reads it: `points` this act earned (facts made by factsFor), changed by `facts` / `details`
const act = (n, outcome, score, points, { facts = {}, details = {}, time = 300 } = {}) => {
  const made = factsFor(points, outcome === 'next-act' || outcome === 'won', time, n, details.world || 'apartment');
  return { act: n, at: 1, updated_at: 1e10, outcome, finalized: 1, score, time, level: 10, treasures: '[]', boss_left: null,
    details: JSON.stringify({ season: SEASON, elitesBeaten: made.elites, ...details, score: { ...made.facts, ...facts } }) };
};

test('the Worker scores a run itself from its logged acts, and refuses one whose facts say another score', async () => {
  const run = [act(1, 'next-act', 12000, 12000), act(2, 'died', 19000, 7000)];
  assert.equal(checkRun(run, 19000), null);
  const off = [run[0], act(2, 'died', 19000, 7000, { facts: { bugsCleared: 0 } })];        // the facts earn 1,000 less than it logged
  assert.equal(checkRun(off, 19000), 'unverified');
  assert.equal(checkRun([act(2, 'died', 7000, 7000)], 7000), 'unverified');                  // not logged from act 1
  assert.equal(checkRun([{ ...run[0], details: JSON.stringify({ season: SEASON }) }], 12000), 'pending');
  const older = { ...run[0], outcome: 'died', details: JSON.stringify({ season: SEASON, jelly: 'normal' }) };   // no score facts: an older client
  assert.equal(checkRun([older], 12000), 'unverified');
});

test('a run from another season, or a post without the season, is unverified', async () => {
  assert.equal(checkRun([act(1, 'died', 7000, 7000)], 7000, 'normal', SEASON + 1), 'unverified');
  assert.equal(checkRun([act(1, 'died', 7000, 7000)], 7000, 'normal', null), 'unverified');
  assert.equal(checkRun([act(1, 'died', 7000, 7000, { details: { season: SEASON - 1 } })], 7000), 'unverified');
  logAct('player-one', 'run-noseason', 1, 'died', { score: 7000 });
  assert.equal((await request('/api/scores', { id: 'player-one', name: 'Jelly', run: 'run-noseason', score: 7000 })).data.why, 'unverified');
});

test('a boss a strong jelly beats in under 10 s still counts', () => {
  const f = { nightShare: 1, bossShare: 1, bugsOut: 100, bugsCleared: 100, damageTaken: 0, bossSeconds: 7.4 }, score = actScore({ ...f, act: 1, world: 'apartment', won: true, elites: 0 });
  assert.equal(checkRun([act(1, 'won', score, 12000, { facts: f, details: { elitesBeaten: 0 } })], score), null);
});

test('checkRun refuses score facts no real act can have', async () => {
  const one = (outcome, points, o) => checkRun([act(1, outcome, points, points, o)], points);
  assert.equal(one('died', 7000), null);
  assert.equal(one('died', 7000, { facts: { bugsOut: 40, bugsCleared: 41 } }), 'unverified');            // cleared more than came out
  assert.equal(one('died', 7000, { facts: { bugsOut: 100000, bugsCleared: 100000 } }), 'unverified');    // more than the waves could send
  assert.equal(one('won', 12000, { facts: { bossSeconds: 4.9 } }), 'unverified');                   // a boss beaten in under 5 s
  assert.equal(one('won', 12000, { facts: { bossSeconds: null } }), 'unverified');                  // a boss beaten with no fight
  assert.equal(one('died', 7000, { facts: { bossSeconds: 400 } }), 'unverified');                        // a fight longer than the act
  assert.equal(one('died', 7000, { details: { elitesBeaten: 4 } }), 'unverified');                       // 3 Elites an act at most
  assert.equal(one('died', 7000, { facts: { damageTaken: -1 } }), 'unverified');
  assert.equal(one('died', 7000, { facts: { damageTaken: null } }), 'unverified');
  assert.equal(one('died', 7000, { facts: { nightShare: 1.5 } }), 'unverified');
  assert.equal(one('died', 7000, { facts: { bossShare: null } }), 'unverified');
});

test('checkRun: a run lasts no longer than the server\'s own clock saw it, give or take the 2 minutes its first row may be late', () => {
  const run = (seconds) => { const [a, b] = [act(1, 'next-act', 12000, 12000), act(2, 'died', 19000, 7000)];   // 600 s of play
    return [{ ...a, at: 1000, updated_at: 1000 + seconds * 500 }, { ...b, at: 1000 + seconds * 500, updated_at: 1000 + seconds * 1000 }]; };
  assert.equal(checkRun(run(5000), 19000), null);      // paused for a long while
  assert.equal(checkRun(run(575), 19000), null);       // its first row came 25 s in
  assert.equal(checkRun(run(485), 19000), null);       // and with no signal just then
  assert.equal(checkRun(run(475), 19000), 'unverified');
  assert.equal(checkRun(run(300), 19000), 'unverified');   // each act fits the clock, the run does not
  assert.equal(checkRun([act(1, 'died', 7000, 7000)].map(({ at, ...a }) => a), 7000), 'unverified');
});

test('checkRun: only a jelly type the game has, and never an Easy run', () => {
  const one = (jelly, details) => checkRun([act(1, 'died', 7000, 7000, { details: { jelly, ...details } })], 7000, jelly);
  for (const jelly of JELLIES) assert.equal(one(jelly), null, jelly);
  assert.equal(one('banana'), 'unverified');
  assert.equal(one('fire', { easy: true }), 'unverified');
  assert.equal(one('fire', { settings: { easy: true } }), null);   // the Setting only: a run keeps the mode it began in
  assert.deepEqual([...readFileSync(new URL('../content/jellies.kdl', import.meta.url), 'utf8').matchAll(/^jelly "(\w+)"/gm)].map((m) => m[1]), JELLIES);
});

test('a run that ended keeps its ending, a cleared act may still change, and an Easy run says so in the log', async () => {
  let revision = 0;
  const save = (act, outcome, more = {}) => { clearRates(); return request('/api/runs', { id: 'player-one', rows: [{ run: 'run-ending', act, outcome, revision: ++revision, time: 300 + revision, ...more }] }); };
  const held = (act) => { const r = sqlite.prepare('SELECT outcome, time, details FROM run_summaries WHERE act = ?').get(act); return [r.outcome, r.time, JSON.parse(r.details || '{}').easy]; };
  await save(1, 'next-act'); await save(1, 'next-act', { details: { easy: true } });
  assert.deepEqual(held(1), ['next-act', 302, true]);
  await save(1, 'ended', { details: { easy: false } });      // back to the menu from a cleared act
  assert.deepEqual(held(1), ['ended', 303, undefined]);
  await save(2, 'died'); await save(2, 'died');              // the same ending, told more fully
  assert.deepEqual(held(2), ['died', 305, undefined]);
  await save(2, 'next-act'); await save(2, 'won');
  assert.deepEqual(held(2), ['died', 305, undefined]);
  await save(4, 'won'); await save(4, 'died');               // the page dropped during the last Boss's ending, and the fight lost the second time
  assert.equal(held(4)[0], 'died');
});

test('a board row\'s level, kills, time and body are the logged run\'s', async () => {
  logAct('player-one', 'run-facts', 1, 'died', { score: 7000, level: 12, time: 321 });
  sqlite.exec("UPDATE run_summaries SET kills = 88, body = 'moon'");
  assert.equal((await request('/api/scores', { id: 'player-one', name: 'Jelly', run: 'run-facts', score: 7000, season: SEASON, level: 5, kills: 9, time: 1, body: 'box' })).data.posted, true);
  assert.deepEqual({ ...sqlite.prepare('SELECT level, kills, time, body FROM board').get() }, { level: 12, kills: 88, time: 321, body: 'moon' });
});

test('the bugs-out ceiling uses the spawn rate in content/waves.kdl', () => {
  const [, rate, grow] = readFileSync(new URL('../content/waves.kdl', import.meta.url), 'utf8').match(/^\s*rate ([\d.]+) grow=([\d.]+)/m);
  assert.deepEqual(WAVES, { rate: +rate, grow: +grow });
});

test('the board keeps a best run per player and jelly type this season, with the act reached and acts cleared untouched', async () => {
  const post = (run, score, jelly) => { clearRates(); return request('/api/scores', { id: 'player-one', name: 'Jelly', run, score, jelly, season: SEASON }); };
  const typed = (jelly) => JSON.stringify({ jelly });
  logAct('player-one', 'run-normal1', 1, 'next-act', { score: 14000, details: typed('normal'),                  // cleared with no damage
    facts: { nightShare: 1, bossShare: 1, bugsOut: 100, bugsCleared: 100, damageTaken: 0, bossSeconds: 60 } });
  logAct('player-one', 'run-normal1', 2, 'died', { score: 20000, details: typed('normal') });   // and took no damage dying: not cleared, so it doesn't count
  assert.equal((await post('run-normal1', 20000, 'normal')).data.posted, true);
  logAct('player-one', 'run-fire1', 1, 'died', { score: 5000, details: typed('fire') });                     // lower, but another type: its own row
  assert.equal((await post('run-fire1', 5000, 'fire')).data.posted, true);
  logAct('player-one', 'run-fire2', 1, 'died', { score: 4000, details: typed('fire') });
  assert.equal((await post('run-fire2', 4000, 'fire')).data.why, 'lower');
  const rows = sqlite.prepare('SELECT season, jelly, score, acts, clean, won FROM board ORDER BY score DESC').all().map(r => ({ ...r }));
  assert.deepEqual(rows, [{ season: SEASON, jelly: 'normal', score: 20000, acts: 2, clean: 1, won: 0 }, { season: SEASON, jelly: 'fire', score: 5000, acts: 1, clean: 0, won: 0 }]);
  await request('/api/name', { id: 'player-one', name: 'Renamed' });
  assert.deepEqual(sqlite.prepare('SELECT DISTINCT name FROM board').all().map(r => r.name), ['Renamed']);
});

test('board tabs: champions, all and a jelly type, each with your own row and its real place', async () => {
  const add = sqlite.prepare('INSERT INTO board (season, id, jelly, name, score, won, acts, clean, at) VALUES (?, ?, ?, ?, ?, 0, 1, 0, ?)');
  for (let i = 1; i <= 12; i++) add.run(SEASON, 'player-' + String(i).padStart(2, '0'), 'normal', 'N' + i, 1000 * i, i);
  add.run(SEASON, 'player-01', 'fire', 'N1', 50000, 1);      // player 1's best is a Fire run
  add.run(SEASON, 'player-02', 'fire', 'N2', 50000, 0);      // the same score, earlier: first
  add.run(SEASON, 'player-03', 'ice', 'N3', 2000, 5);
  add.run(SEASON - 1, 'player-04', 'wind', 'Old', 60000, 5); // another season: never shown
  const tab = async (t, me = 'player-01') => (await request(`/api/scores?${t ? 'tab=' + t + '&' : ''}me=${me}`)).data;
  const all = await tab('all');
  assert.equal(all.season, SEASON); assert.equal(all.tab, 'all');
  assert.deepEqual(all.top.map(r => [r.name, r.jelly, r.score]).slice(0, 4), [['N2', 'fire', 50000], ['N1', 'fire', 50000], ['N12', 'normal', 12000], ['N11', 'normal', 11000]]);
  assert.equal(all.top.length, 10);
  assert.ok(all.top.every(r => r.name === 'N1' ? r.id === 'player-01' : !('id' in r)));    // only your own id comes back
  assert.deepEqual([all.mine.jelly, all.mine.score, all.mine.place], ['fire', 50000, 2]);
  assert.deepEqual(await tab(''), all);                                                   // no tab: all
  const normal = await tab('normal', 'player-03');
  assert.deepEqual(normal.top.map(r => r.score), [12000, 11000, 10000, 9000, 8000, 7000, 6000, 5000, 4000, 3000]);
  assert.deepEqual([normal.mine.score, normal.mine.place, normal.mine.id], [3000, 10, 'player-03']);
  const low = await tab('normal', 'player-01');
  assert.deepEqual([low.mine.score, low.mine.place], [1000, 12]);                          // outside the top 10: still there, with its place
  const champs = await tab('champions');
  assert.deepEqual(champs.top.map(r => [r.jelly, r.name]), [['fire', 'N2'], ['normal', 'N12'], ['ice', 'N3']]);
  assert.equal(champs.mine, null);
  assert.deepEqual((await tab('glitter')).top, []);                                        // a type nobody has played yet
  assert.equal((await tab('wind')).top.length, 0);
  assert.deepEqual(Object.keys(all.top[0]).sort(), ['acts', 'at', 'body', 'clean', 'jelly', 'kills', 'level', 'look', 'name', 'score', 'time', 'won', 'world']);
});

test('the dev password is checked against the secret, slowly, and never opens without one', async () => {
  const unlock = async (pass, secret) => { clearRates(); env.DEV_PASSWORD = secret; return (await request('/api/dev', { pass })).data.open; };
  assert.equal(await unlock('anything', undefined), false);
  assert.equal(await unlock('', ''), false);
  clearRates(); assert.equal((await request('/api/dev', { pass: 'x' })).data.why, 'unset');
  assert.equal(await unlock('nope', 'sea-secret'), false);
  assert.equal(await unlock(' sea-secret ', 'sea-secret'), true);
  assert.equal((await request('/api/dev', { pass: 'sea-secret' })).status, 429);
  clearRates();
  const many = await Promise.all(Array.from({ length: 8 }, () => request('/api/dev', { pass: 'nope' })));   // all at once: one goes through
  assert.equal(many.filter((r) => r.status === 200).length, 1);
  delete env.DEV_PASSWORD;
});

test('the owner can take a score off the board with the dev password and put it back; the same run can\'t return, another can', async () => {
  const board = async (tab) => (await request('/api/scores?me=player-one&tab=' + tab)).data;
  const hide = async (what, pass = 'sea-secret') => { clearRates(); env.DEV_PASSWORD = 'sea-secret'; const r = (await request('/api/dev', { pass, hide: what })).data; delete env.DEV_PASSWORD; return r; };
  const post = (run, score) => { clearRates(); return request('/api/scores', { id: 'player-one', name: 'Jelly', run, score, season: SEASON }); };
  logAct('player-one', 'run-oddly', 1, 'died', { score: 7000 }); assert.deepEqual((await post('run-oddly', 7000)).data, { posted: true });
  assert.deepEqual((await postScore({ id: 'player-two', name: 'Squid', score: 500 })).data, { posted: true });
  assert.deepEqual(await hide({ name: 'Jelly', score: '7000' }, 'nope'), { open: false });
  assert.equal((await board('all')).top.length, 2);                                  // a wrong password hides nothing
  assert.deepEqual(await hide({ name: 'jelly', score: 6999 }), { open: true, changed: 0 });
  assert.deepEqual(await hide({ name: 'Nobody', score: 7000 }), { open: true, changed: 0 });
  assert.deepEqual(await hide({ name: ' JELLY ', score: '7000' }), { open: true, changed: 1 });
  for (const tab of ['all', 'champions', 'normal']) { const b = await board(tab); assert.deepEqual([b.top.map((r) => r.name), b.mine], [['Squid'], null], tab); }
  assert.equal((await post('run-oddly', 7000)).data.why, 'unverified');
  assert.deepEqual(await hide({ name: 'Jelly', score: 7000, on: false }), { open: true, changed: 1 });
  assert.equal((await board('all')).top[0].score, 7000);
  await hide({ name: 'Jelly', score: 7000 });
  logAct('player-one', 'run-real', 1, 'died', { score: 6000 });                      // a lower score of theirs takes the hidden one's place
  assert.equal((await post('run-real', 6000)).data.posted, true);
  assert.deepEqual((await board('all')).top.map((r) => r.score), [6000, 500]);
  assert.deepEqual(await hide({ name: 'Jelly', score: 7000, on: false }), { open: true, changed: 0 });    // gone for good, and it says so
  const deep = JSON.stringify({ jelly: 'fire', depth: 12, pressures: DEEP });
  logAct('player-one', 'run-deep1', 1, 'died', { score: 7000, details: deep }); clearRates();
  assert.equal((await request('/api/scores', { id: 'player-one', name: 'Jelly', run: 'run-deep1', score: Math.round(7000 * depthBonus(12)), jelly: 'fire', depth: 12, season: SEASON })).data.posted, true);
  assert.equal((await board('fire')).top.length, 1);
  assert.equal((await hide({ name: 'Jelly', score: Math.round(7000 * depthBonus(12)) })).changed, 1);      // a Deep End row the same way
  assert.equal((await board('fire')).top.length, 0);
});

test('a past season is read-only: its Champions, or the top 3 of All', async () => {
  const add = sqlite.prepare('INSERT INTO board (season, id, jelly, name, score, won, acts, clean, at) VALUES (?, ?, ?, ?, ?, 0, 1, 0, ?)');
  for (let i = 1; i <= 5; i++) add.run(7, 'player-old' + i, 'normal', 'O' + i, 1000 * i, i);
  add.run(7, 'player-old1', 'fire', 'O1', 9000, 1);
  add.run(8, 'player-old9', 'normal', 'Now', 99000, 1);                  // the current season (now = 8) is never in a past read
  const read = (tab, season, me = 'player-old1') => top(db, me, tab, seasonOf(season, 8), 8);
  const champs = await read('champions', 7);
  assert.deepEqual([champs.season, champs.mine, champs.top.map(r => [r.jelly, r.score])], [7, null, [['fire', 9000], ['normal', 5000]]]);
  const all = await read('all', 7);
  assert.deepEqual(all.top.map(r => r.name), ['O1', 'O5', 'O4']);   // top 3 only, each player's best row
  assert.equal(all.mine, null);                                      // no place on a past board
  assert.equal(all.top[0].id, 'player-old1');                              // your own id, nobody else's
  assert.ok(all.top.slice(1).every(r => r.id === undefined));
  assert.equal((await read('fire', 7)).tab, 'all');                  // a type tab reads as all in a past season
  assert.equal((await read('all', 8)).top[0].name, 'Now');            // the current season keeps its own rules
  assert.deepEqual([seasonOf('0', 8), seasonOf('abc', 8), seasonOf('9', 8), seasonOf('3', 8)], [8, 8, 8, 3]);
});

test('a cold start clears rate-limit stamps older than a day and keeps recent ones', async () => {
  const now = Date.now();
  sqlite.prepare('INSERT INTO posts (key, at) VALUES (?, ?), (?, ?)').run('id:old-player', now - 2 * 86400000, 'id:new-player', now - 60000);
  const { default: cold } = await import('../worker/index.js?posts-prune');
  assert.equal((await cold.fetch(new Request('https://game.test/api/scores'), env)).status, 200);
  assert.deepEqual(sqlite.prepare('SELECT key FROM posts ORDER BY key').all().map((r) => r.key), ['id:new-player']);
});

// --- the Deep End's board (docs/heat-pact/design.md §5)
const DEEP = { hardBacks: 2, soreSpots: 1, quickLegs: 1, brushOff: 1, leanPickings: 1, thinSkin: 2, noTakeBacks: 1 };   // Depth 12
const deepAct = (n, outcome, score, points, set = DEEP, depth = 12) => act(n, outcome, score, points, { details: { depth, pressures: set } });

test('the Worker\'s Pressure costs match content/pressures.kdl', () => {
  const text = readFileSync(new URL('../content/pressures.kdl', import.meta.url), 'utf8'), kdl = {};
  let at = null;
  for (const line of text.split('\n')) {
    const p = line.match(/^pressure "(\w+)"/), r = line.match(/^\s+rank depth=(\d+)/);
    if (p) kdl[at = p[1]] = []; else if (r && at) kdl[at].push(+r[1]);
  }
  assert.deepEqual(PRESSURES, kdl);
});

test('checkRun: a Deep run past Depth 20 from an older copy of the game (bonus stopped at x2) still checks; other scores do not', () => {
  const all = Object.fromEntries(Object.entries(PRESSURES).map(([id, c]) => [id, c.length])), deepest = DEPTH_PAID_TO;
  const run = [deepAct(1, 'died', 7000, 7000, all, deepest)];
  assert.equal(checkRun(run, Math.round(7000 * depthBonus(deepest)), 'normal', SEASON, deepest), null);   // today's payout
  assert.equal(checkRun(run, 7000 * 2, 'normal', SEASON, deepest), null);                                // the old one, x2
  assert.equal(checkRun(run, 7000 * 2 + 1, 'normal', SEASON, deepest), 'unverified');
  assert.equal(checkRun(run, Math.round(7000 * (depthBonus(deepest) + 0.05)), 'normal', SEASON, deepest), 'unverified');
});

test('the Depth bonus keeps growing to the deepest Depth (every Pressure at its top rank)', () => {
  const deepest = Object.values(PRESSURES).flat().reduce((a, b) => a + b, 0);
  assert.equal(DEPTH_PAID_TO, deepest);
  assert.ok(depthBonus(deepest) > depthBonus(deepest - 1) && depthBonus(deepest + 5) === depthBonus(deepest));
});

test('checkRun: a Deep run posts its logged score times the Depth bonus, with the same Pressures every act adding up to its Depth; Depth 0 checks as before', () => {
  const run = [deepAct(1, 'next-act', 12000, 12000), deepAct(2, 'died', 19000, 7000)], deep = Math.round(19000 * depthBonus(12));
  assert.equal(checkRun(run, deep, 'normal', SEASON, 12), null);
  assert.equal(checkRun(run, 19000, 'normal', SEASON, 12), 'unverified');                    // the score without the bonus
  assert.equal(checkRun(run, deep + 1, 'normal', SEASON, 12), 'unverified');                 // a score that is not base × bonus
  assert.equal(checkRun(run, Math.round(19000 * depthBonus(13)), 'normal', SEASON, 13), 'unverified');   // a Depth its Pressures don't add up to
  assert.equal(checkRun(run, 19000), 'unverified');                                          // a Deep run posted as Depth 0
  const changed = [run[0], deepAct(2, 'died', 19000, 7000, { ...DEEP, hardBacks: 1, bigFinish: 1 })];     // same Depth, other Pressures in act 2
  assert.equal(checkRun(changed, deep, 'normal', SEASON, 12), 'unverified');
  assert.equal(checkRun([deepAct(1, 'died', 7000, 7000, { hardBacks: 5, soreSpots: 3, quickLegs: 2 }, 12)], Math.round(7000 * 1.6), 'normal', SEASON, 12), 'unverified');   // past a top rank
  assert.equal(checkRun([deepAct(1, 'died', 7000, 7000, { fullHouse: 1, hardBacks: 3, soreSpots: 3, quickLegs: 2, brushOff: 1 }, 12)], Math.round(7000 * 1.6), 'normal', SEASON, 12), 'unverified');   // an unknown Pressure
  const plain = [act(1, 'next-act', 12000, 12000), act(2, 'died', 19000, 7000)];
  assert.equal(checkRun(plain, 19000), null);
  assert.equal(checkRun(plain, Math.round(19000 * 1.6), 'normal', SEASON, 12), 'unverified');   // no Pressures logged, so no Depth
});

test('a Deep run is kept in deep_board (up to twice the plain ceiling) and the one leaderboard reads it with the row\'s Depth, best row per player and type', async () => {
  const deep = JSON.stringify({ jelly: 'fire', depth: 12, pressures: DEEP });
  logAct('player-one', 'run-deep1', 1, 'next-act', { score: 12000, details: deep });
  logAct('player-one', 'run-deep1', 2, 'died', { score: 19000, details: deep });
  clearRates();
  const posted = await request('/api/scores', { id: 'player-one', name: 'Jelly', run: 'run-deep1', score: Math.round(19000 * 1.6), jelly: 'fire', depth: 12, season: SEASON });
  assert.deepEqual(posted.data, { posted: true });
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM board').get().n, 0);
  const row = sqlite.prepare('SELECT score, depth, pressures, jelly FROM deep_board').get();
  assert.deepEqual({ ...row }, { score: 30400, depth: 12, pressures: JSON.stringify(DEEP), jelly: 'fire' });
  const read = await worker.fetch(new Request('https://game.test/api/scores?tab=fire&me=player-one'), env).then((r) => r.json());
  assert.equal(read.top[0].depth, 12);
  assert.equal(read.mine.place, 1);
  const all = await worker.fetch(new Request('https://game.test/api/scores?tab=all&me=player-one'), env).then((r) => r.json());
  assert.equal(all.top.length, 1);
  assert.equal(all.top[0].score, 30400);
  // a plain row below it for the same type does not show twice: the better one stands
  sqlite.prepare("INSERT INTO board (season, id, jelly, name, score, at) VALUES (?, 'player-one', 'fire', 'Jelly', 9000, 1)").run(SEASON);
  const both = await worker.fetch(new Request('https://game.test/api/scores?tab=fire&me=player-one'), env).then((r) => r.json());
  assert.deepEqual(both.top.map((r) => r.score), [30400]);
  sqlite.exec('DELETE FROM board');
  // the Depth 0 board's ceiling still holds a plain post to MAX_SCORE; a deep one may go to twice it
  logAct('player-two', 'run-deep2', 1, 'died', { score: 7000, details: JSON.stringify({ depth: 12, pressures: DEEP }) });
  clearRates();
  const capped = await request('/api/scores', { id: 'player-two', name: 'Two', run: 'run-deep2', score: MAX_SCORE * 3, depth: 12, season: SEASON });
  assert.equal(capped.data.why, 'unverified');   // clamped to MAX_SCORE × 2, which is not 7,000 × 1.6
  // the run log keeps a Deep run's Depth and Pressures, and a Depth 0 row gains neither
  clearRates();
  await request('/api/runs', { id: 'player-three', rows: [{ run: 'run-three1', act: 1, outcome: 'died', revision: 1, details: { jelly: 'normal', depth: 12, pressures: { ...DEEP, '<x>': 2 } } },
    { run: 'run-three2', act: 1, outcome: 'died', revision: 1, details: { jelly: 'normal', depth: 0, pressures: DEEP } }] });
  const kept = (run) => JSON.parse(sqlite.prepare('SELECT details FROM run_summaries WHERE run_id = ?').get(run).details);
  assert.equal(kept('run-three1').depth, 12);
  assert.deepEqual(kept('run-three1').pressures, { ...DEEP, x: 2 });
  assert.ok(!('depth' in kept('run-three2')) && !('pressures' in kept('run-three2')));
});

test('a score says which world it was made in, from its log: one best row per player and type whichever world, and a run of mixed or unknown worlds is refused', async () => {
  const typed = (world) => JSON.stringify({ jelly: 'fire', ...(world ? { world } : {}) });
  const play = async (run, score, world) => {
    logAct('player-one', run, 1, 'died', { score, details: typed(world) }); clearRates();
    return (await request('/api/scores', { id: 'player-one', name: 'Jelly', run, score, jelly: 'fire', season: SEASON, world: 'apartment' })).data;   // (what the post itself says is never read)
  };
  const board = async (tab) => (await request(`/api/scores?tab=${tab}&me=player-one`)).data;
  assert.equal((await play('run-home1', 4000)).posted, true);
  assert.equal((await board('fire')).mine.world, 'apartment');
  assert.equal((await play('run-light1', 5000, 'light')).posted, true);        // better, in the other world: it takes the row
  for (const tab of ['fire', 'all', 'champions']) assert.deepEqual((await board(tab)).top.map((r) => [r.score, r.world]), [[5000, 'light']]);
  assert.equal((await play('run-home2', 4500)).why, 'lower');
  assert.equal((await play('run-home3', 6000)).posted, true);                  // and back again
  assert.deepEqual((await board('fire')).top.map((r) => [r.score, r.world]), [[6000, 'apartment']]);
  assert.equal((await play('run-moon1', 7000, 'moon')).why, 'unverified');
  const light = { details: { world: 'light' } };
  assert.equal(checkRun([act(1, 'next-act', 12000, 12000, light), act(2, 'died', 19000, 7000, light)], 19000), null);
  assert.equal(checkRun([act(1, 'next-act', 12000, 12000, light), act(2, 'died', 19000, 7000)], 19000), 'unverified');
  clearRates();   // the run log keeps the world, and an apartment run's row is as before
  await request('/api/runs', { id: 'player-two', rows: ['light', undefined].map((world, i) => ({ run: 'run-world' + i, act: 1, outcome: 'died', revision: 1, details: { jelly: 'fire', world } })) });
  const kept = (run) => JSON.parse(sqlite.prepare('SELECT details FROM run_summaries WHERE run_id = ?').get(run).details);
  assert.equal(kept('run-world0').world, 'light'); assert.ok(!('world' in kept('run-world1')));
});

test('a board from before worlds gains the column, its scores untouched and shown as the apartment\'s, while a Worker from before it still reads and writes', async () => {
  const cols = 'season, id, name, body, look, jelly, score, level, kills, time, won, acts, clean, at';
  sqlite.exec(`DROP VIEW open_board; ALTER TABLE board DROP COLUMN world; ALTER TABLE deep_board DROP COLUMN world;
    CREATE VIEW all_board AS SELECT ${cols}, depth FROM (SELECT ${cols}, NULL AS depth FROM board UNION ALL SELECT ${cols}, depth FROM deep_board)`);
  const add = () => sqlite.prepare("INSERT INTO board (season, id, jelly, name, score, won, acts, clean, at) VALUES (?, 'player-old', 'ice', 'Old', 52442, 1, 4, 0, 7)").run(SEASON);
  add();
  sqlite.prepare("INSERT INTO deep_board (season, id, jelly, name, score, at, depth) VALUES (?, 'player-deep', 'fire', 'Deep', 60000, 8, 5)").run(SEASON);
  const before = sqlite.prepare('SELECT * FROM board').all().map((r) => ({ ...r }));
  const { default: cold } = await import('../worker/index.js?world-migration');
  const read = async () => (await cold.fetch(new Request('https://game.test/api/scores?tab=all'), env)).json();
  assert.deepEqual((await read()).top.map((r) => [r.name, r.score, r.world, r.depth]), [['Deep', 60000, 'apartment', 5], ['Old', 52442, 'apartment', undefined]]);
  assert.deepEqual(sqlite.prepare('SELECT * FROM board').all().map((r) => ({ ...r })), before.map((r) => ({ ...r, world: null })));
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM all_board').get().n, 2);   // the old Worker's view
  sqlite.exec('DELETE FROM board'); add();                                          // and its insert, which names no world
  assert.equal((await read()).top[1].world, 'apartment');
  sqlite.exec('DROP VIEW all_board');
});

test('a full run through the new world passes every check at its acts\' own shortest nights, and one act of it alone or a quicker night does not', async () => {
  const src = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8');
  // each new act takes its night from its apartment act, so the limits set for those hold for it
  for (const [file, stage] of [['jungle.js', 'STAGE1'], ['mire.js', 'STAGE2'], ['shore.js', 'STAGE3'], ['coast.js', 'STAGE4']]) assert.match(src(file), new RegExp(`\\{[^{}]*\\bduration\\b[^{}]*\\} = ${stage}\\b`), file);
  const nights = ['stage1.js', 'stage2.js', 'stage3.js', 'stage4.js'].map((f) => +[...src(f).matchAll(/^\s*duration: (\d+),/gm)].at(-1)[1]);
  assert.deepEqual(nights, [260, 260, 260, 180]);
  const light = { details: JSON.stringify({ world: 'light', jelly: 'normal', upgrades: ['a', 'b', 'c', 'd'] }) };
  const play = (run, times, from = 1) => { times.forEach((time, i) => logAct('player-one', run, from + i, from + i === 4 ? 'won' : 'next-act', { ...light, time, level: [18, 24, 28, 32][from + i - 1], score: 9000 * (i + 1) })); clearRates(); return request('/api/scores', { id: 'player-one', name: 'Jelly', run, score: 9000 * times.length, jelly: 'normal', season: SEASON }); };
  assert.equal((await play('run-whole', nights.map((n) => n + 10))).data.posted, true);
  const row = (await request('/api/scores?me=player-one&tab=normal')).data.mine;
  assert.deepEqual([row.score, row.world, row.acts], [36000, 'light', 4]);
  assert.equal((await play('run-coast', [190], 4)).data.why, 'unverified');       // act 4 by itself
  assert.equal((await play('run-quick', [270, 200, 270, 190])).data.why, 'unverified');
});

test('checkRun scores Again, Little Light runs with its own Clean play and Boss pace curves', () => {
  const f = { nightShare: 1, bossShare: 1, bugsOut: 100, bugsCleared: 100, damageTaken: 100, bossSeconds: 100 };
  const lightScore = actScore({ ...f, act: 1, world: 'light', won: true, elites: 0 });
  const aptScore = actScore({ ...f, act: 1, world: 'apartment', won: true, elites: 0 });
  assert.notEqual(lightScore, aptScore);
  const row = (score) => ({ act: 1, at: 1, updated_at: 1e10, outcome: 'won', finalized: 1, score, time: 360, level: 10, treasures: '[]', boss_left: null,
    details: JSON.stringify({ season: SEASON, world: 'light', elitesBeaten: 0, score: f }) });
  assert.equal(checkRun([row(lightScore)], lightScore), null);
  assert.equal(checkRun([row(aptScore)], aptScore), 'unverified');
});

