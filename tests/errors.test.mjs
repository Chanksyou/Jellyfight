// Errors reach the server (src/errors.js, POST /api/errors): through the real Worker, on SQLite (D1's engine).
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
const send = async (body, ip = 'x') => {
  const r = await worker.fetch(new Request('https://game.test/api/errors', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip, 'user-agent': 'Mozilla/5.0 (Linux; Android 14; Pixel 8)' }, body: typeof body === 'string' ? body : JSON.stringify(body) }), env);
  return { status: r.status, data: await r.json() };
};
const unlimit = () => { try { sqlite.exec('DELETE FROM posts'); } catch {} };
beforeEach(() => { unlimit(); try { sqlite.exec('DELETE FROM errors'); } catch {} });

test('an error is kept with where it was caught, trimmed and clamped', async () => {
  const ok = await send({ visit: 'visit-aaaaaaaa', where: 'frame', msg: 'x is not a function', stack: 'a\nb\nc\nd\ne', build: 'v1040', device: 'phone', act: 2, phase: 'run', ms: 90123.7 });
  assert.equal(ok.data.saved, true);
  const r = sqlite.prepare('SELECT * FROM errors').get();
  assert.deepEqual([r.visit, r.place, r.message, r.build, r.device, r.act, r.phase, r.ms], ['visit-aaaaaaaa', 'frame', 'x is not a function', 'v1040', 'phone', 2, 'run', 90124]);
  assert.equal(r.stack, 'a\nb\nc', 'three stack lines at most');
  assert.match(r.ua, /Pixel 8/);
  unlimit();
  await send({ visit: 'Not An Id!', where: 'page died', msg: 'm'.repeat(900), phase: 'bogus', act: 99, ms: -5, device: 'tablet' });
  const w = sqlite.prepare('SELECT * FROM errors ORDER BY at DESC, rowid DESC').get();
  assert.equal(w.visit, null); assert.equal(w.place, 'page died'); assert.equal(w.message.length, 200); assert.equal(w.phase, null);
  assert.equal(w.act, 4); assert.equal(w.ms, 0); assert.equal(w.device, 'desktop');
});

test('bad errors are refused, big ones too, and an address posts at most every 250 ms', async () => {
  for (const body of [{}, { msg: '' }, { msg: 5 }, [], 'not json']) assert.equal((await send(body)).status, 400, JSON.stringify(body));
  assert.equal((await send({ msg: 'x'.repeat(5000) })).status, 413);
  assert.equal(sqlite.prepare('SELECT COUNT(*) n FROM errors').get().n, 0);
  assert.equal((await send({ msg: 'one' })).status, 200);
  assert.equal((await send({ msg: 'two' })).status, 429, 'the same address again at once');
  assert.equal((await send({ msg: 'three' }, 'other')).status, 200, 'another address');
  assert.equal((await worker.fetch(new Request('https://game.test/api/errors'), env)).status, 405);
});
