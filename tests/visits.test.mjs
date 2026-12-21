// The doorway's measurements through the real Worker, on SQLite (D1's engine): the visit row (src/visit.js, POST /api/visits)
// and the first-minute thumbs and load split that ride the run log (details.thumbs, details.perf.load).
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';

const sqlite = new DatabaseSync(':memory:');
const statement = (sql, values = []) => ({
  sql, values,
  bind(...next) { return statement(sql, next); },
  async all() { return { results: sqlite.prepare(sql).all(...values) }; },
  async first() { return sqlite.prepare(sql).get(...values) || null; },
  async run() { return sqlite.prepare(sql).run(...values); },
});
const db = {
  prepare: statement,
  async batch(list) { sqlite.exec('BEGIN'); try { const out = list.map((s) => ({ results: sqlite.prepare(s.sql).all(...s.values) })); sqlite.exec('COMMIT'); return out; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } },
};
const env = { DB: db, ASSETS: { fetch: async () => new Response('asset') } };
const post = async (path, body, ip = 'x') => {
  const r = await worker.fetch(new Request('https://game.test' + path, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, 'user-agent': 'Mozilla/5.0 (iPhone)' }, body: typeof body === 'string' ? body : JSON.stringify(body) }), env);
  return { status: r.status, data: await r.json() };
};
const visit = (body, ip) => post('/api/visits', body, ip);
const row = (id = 'visit-aaaaaaaa') => sqlite.prepare('SELECT * FROM visits WHERE id = ?').get(id);
const unlimit = () => { try { sqlite.exec('DELETE FROM posts'); } catch {} };
beforeEach(unlimit);

test('a visit row only moves forward: steps and times keep the first told, the step and upright time only grow', async () => {
  assert.equal((await visit({ id: 'visit-aaaaaaaa', device: 'phone', step: 0, open: 120 })).data.saved, true);
  assert.equal(row().step, 0);
  unlimit();
  await visit({ id: 'visit-aaaaaaaa', device: 'phone', step: 1, open: 120, ready: 24500, build: 'v1040', first: 1, from: 'reddit-x', last: 'Almost ready…', lastF: 0.99, upright: 3000,
    load: { steps: [0, 900], hiddenMs: 0, first: 1, net: 40, cache: 0, bytes: 4000000, split: { import: 2000, prep: 14000, bogus: 5 }, programs: 152, parallel: true, gpu: 'Apple GPU', map: 'marked', mapMs: 900, soon: 0, soft: 1 } });
  unlimit();
  await visit({ id: 'visit-aaaaaaaa', device: 'phone', step: 2, ready: 99999, play: 31000, upright: 1000, last: 'Building the rooms…', lastF: 0.55 });
  unlimit();
  await visit({ id: 'visit-aaaaaaaa', device: 'phone', step: 1, ready: 1, lastF: 0.2 });   // late and out of order: nothing goes back
  const r = row();
  assert.equal(r.step, 2);
  assert.equal(r.t_ready, 24500, 'a time stays as first told');
  assert.equal(r.t_play, 31000);
  assert.equal(r.upright_ms, 3000);
  assert.equal(r.last_step, 'Almost ready…', 'the furthest load step wins');
  assert.equal(r.build, 'v1040'); assert.equal(r.first, 1); assert.equal(r.from_tag, 'reddit-x'); assert.equal(r.device, 'phone');
  assert.match(r.ua, /iPhone/);
  const load = JSON.parse(r.load);
  assert.deepEqual(load.split, { import: 2000, prep: 14000 }, 'only the known parts');
  assert.equal(load.programs, 152); assert.equal(load.parallel, 1); assert.equal(load.gpu, 'Apple GPU'); assert.equal(load.map, 'marked');
  assert.equal(load.soon, 0, "the start split's side"); assert.equal(load.soft, 1);
});

test('a visit keeps the first language tag, cleaned, and an old client without one still saves', async () => {
  await visit({ id: 'visit-langaaaa', step: 0, lang: 'en-US' });
  unlimit();
  await visit({ id: 'visit-langaaaa', step: 1, lang: 'fr' });
  assert.equal(row('visit-langaaaa').lang, 'en-US', 'the first told stays');
  unlimit();
  await visit({ id: 'visit-langbbbb', step: 0, lang: '<b>zh-Hant-TW</b>-extra-long' });
  assert.equal(row('visit-langbbbb').lang, 'bzh-Hant-TWb');
  assert.match(row('visit-langbbbb').lang, /^[A-Za-z0-9-]{1,12}$/);
  unlimit();
  await visit({ id: 'visit-langcccc', step: 0 });
  assert.equal(row('visit-langcccc').lang, null, 'an old client sends none');
});

test('bad visits are refused and an address posts at most every 300 ms', async () => {
  for (const body of [{}, { id: 'x' }, { id: 'Visit With Spaces!' }, [], 'not json', { id: 12345678 }]) assert.equal((await visit(body)).status, 400, JSON.stringify(body));
  unlimit();
  const large = await visit({ id: 'visit-bbbbbbbb', last: 'x'.repeat(5000) });
  assert.equal(large.status, 413);
  assert.equal(sqlite.prepare("SELECT COUNT(*) n FROM visits WHERE id = 'visit-bbbbbbbb'").get().n, 0);
  unlimit();
  assert.equal((await visit({ id: 'visit-cccccccc', step: 99, open: -5, upright: 1e12 })).status, 200);
  const r = row('visit-cccccccc');
  assert.equal(r.step, 3); assert.equal(r.t_open, 0); assert.equal(r.upright_ms, 3600000, 'numbers are clamped');
  assert.equal((await visit({ id: 'visit-cccccccc', step: 1 })).status, 429, 'the same address again at once');
  assert.equal((await visit({ id: 'visit-dddddddd', step: 1 }, 'other')).status, 200, 'another address');
  const get = await worker.fetch(new Request('https://game.test/api/visits'), env);
  assert.equal(get.status, 405);
});

test("the first minute's thumbs and the finer load split ride the run log, clamped", async () => {
  const row1 = (details) => ({ run: 'run-abcdefgh', act: 1, revision: 1, outcome: 'in-progress', build: 'v1040', device: 'phone', details });
  const ok = await post('/api/runs', { id: 'player-one', rows: [row1({ thumbs: { first: 3.04, move: 21.26, turned: 1, jumps: 4, evil: 'x' },
    perf: { ms: 16, p95: 20, slow: 0, n: 100, minRatio: 1, tier: 'medium', cap: 60, dpr: 2, w: 800, h: 400, loadMs: 24000, lost: 0,
      load: { steps: [0, 5], hiddenMs: 0, first: 1, net: 1, cache: 0, bytes: 1, split: { spawn: 1200, composer: 'no' }, programs: 152, parallel: false, gpu: '<b>Adreno (TM) 740</b>', map: 'stored', mapMs: 12, soon: 1, soft: 'x' } } })] });
  assert.equal(ok.data.saved, true);
  const d = JSON.parse(sqlite.prepare('SELECT details FROM run_summaries').get().details);
  assert.deepEqual(d.thumbs, { first: 3, move: 21.3, turned: 1, jumps: 4 });
  assert.deepEqual(d.perf.load.split, { spawn: 1200 });
  assert.equal(d.perf.load.parallel, 0); assert.equal(d.perf.load.gpu, 'bAdreno (TM) 740/b'); assert.equal(d.perf.load.map, 'stored');
  assert.equal(d.perf.load.soon, 1); assert.ok(!('soft' in d.perf.load));
  assert.ok(!('worst' in d.perf) && !('over50' in d.perf) && !('slowFirst' in d.perf), 'an older client sends none of the long frame fields');
  unlimit();
  await post('/api/runs', { id: 'player-one', rows: [{ ...row1({ thumbs: { first: null, move: 0, turned: 0, jumps: 0 } }), revision: 2 }] });
  assert.equal(JSON.parse(sqlite.prepare('SELECT details FROM run_summaries').get().details).thumbs.first, null, 'a player who never moved has no first time');
});

test('the long frames ride the run log, clamped, with causes from the fixed list', async () => {
  const perf = { ms: 16, p95: 20, slow: 0.02, n: 9000, minRatio: 1, tier: 'medium', cap: 60, dpr: 2, w: 800, h: 400, loadMs: 1, lost: 0,
    over50: 12, over100: 3.2, slowFirst: 0.0104, slowLast: 7,
    worst: [[250.4, 31.26, 9, 'kill'], [1e9, -5, 'x', '<b>'], 'no', [0, 1, 1, 'jump'], [60, 2, 3, 'start'], [59, 1, 1, 'vent']] };
  const saved = await post('/api/runs', { id: 'player-long', rows: [{ run: 'run-longfram', act: 2, revision: 1, outcome: 'died', build: 'v1115', device: 'phone', details: { perf } }] });
  assert.equal(saved.data.saved, true);
  const p = JSON.parse(sqlite.prepare("SELECT details FROM run_summaries WHERE run_id = 'run-longfram'").get().details).perf;
  assert.deepEqual([p.over50, p.over100, p.slowFirst, p.slowLast], [12, 3, 0.01, 1]);
  assert.deepEqual(p.worst, [[250, 31.3, 9, 'kill'], [60000, 0, 0, 'none'], [60, 2, 3, 'start']], 'five entries read, the bad ones dropped');
});
