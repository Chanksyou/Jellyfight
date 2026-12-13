// Cloud save end to end: devices (in-memory storage) back up and restore through the real Worker, on SQLite (D1's engine).
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';
import { CloudSave, CODE_KEY, cleanCode, mergeSaves, showCode } from '../src/cloud-save.js';
import { BACKUP_KEY, undoProgress } from '../src/move-progress.js';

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
const api = (ip) => async (body) => worker.fetch(new Request('https://game.test/api/cloud', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), env);
const call = async (body, ip = 'x') => { const r = await api(ip)(body); return { status: r.status, data: await r.json() }; };
function store(init = {}) {
  const m = new Map(Object.entries(init));
  return { get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m };
}
const unlimit = () => { try { sqlite.exec("DELETE FROM posts WHERE key LIKE 'cloud:%'"); } catch {} };
beforeEach(unlimit);

test('a device backs up, and a wiped one restores it by code, keeping what it had', async () => {
  const phone = store({ 'jellyrun.player': 'player-aaaaaaaa', 'jellyrun.name': 'Marlin', 'jellyrun.pearls': '{"pearls":120,"bought":[]}',
    'jellyrun.found': '{"treasures":["candle","sock"]}', 'jellyrun.achievements': '{"first":"2026-12-01"}', 'jellyrun.best': '{"score":9000}',
    'jellyrun.graphics': 'high', 'jellyrun.dev': '1', 'jellyrun.log:run-1': '{}', other: 'x' });
  const a = new CloudSave(phone, api('phone'));
  assert.equal(await a.sync(), true);
  const code = phone.getItem(CODE_KEY);
  assert.match(showCode(code), /^[0-9A-Z]{4}(-[0-9A-Z]{4}){3}$/);
  const row = sqlite.prepare('SELECT * FROM cloud_saves').get();
  assert.ok(!row.slot.includes(code) && !row.save.includes(code), 'the server keeps a hash of the code, never the code');
  const held = JSON.parse(row.save);
  assert.equal(held['jellyrun.name'], 'Marlin');
  for (const k of ['jellyrun.graphics', 'jellyrun.dev', 'jellyrun.log:run-1', 'other', CODE_KEY]) assert.ok(!(k in held), k + ' stays on the device');
  assert.equal(row.player_id, 'player-aaaaaaaa');

  unlimit();
  // the wiped phone: a fresh id and one new Treasure found since
  const fresh = store({ 'jellyrun.player': 'player-bbbbbbbb', 'jellyrun.name': 'Guest', 'jellyrun.found': '{"treasures":["mould"]}', 'jellyrun.pearls': '{"pearls":5,"bought":[]}' });
  const b = new CloudSave(fresh, api('fresh'));
  await b.restore(showCode(code).toLowerCase().replace(/0/g, 'o'));   // typed loosely
  assert.equal(fresh.getItem(CODE_KEY), code);
  assert.equal(fresh.getItem('jellyrun.player'), 'player-aaaaaaaa', 'the player is who they were');
  assert.equal(fresh.getItem('jellyrun.name'), 'Marlin');
  assert.deepEqual(JSON.parse(fresh.getItem('jellyrun.found')).treasures.sort(), ['candle', 'mould', 'sock']);
  assert.equal(JSON.parse(fresh.getItem('jellyrun.pearls')).pearls, 120);
  assert.ok(fresh.getItem(BACKUP_KEY), 'Undo last code can put the wiped phone back');
  // and the backup now holds the new Treasure too
  assert.ok(JSON.parse(sqlite.prepare('SELECT save FROM cloud_saves').get().save)['jellyrun.found'].includes('mould'));
  undoProgress(fresh);
  assert.equal(fresh.getItem('jellyrun.player'), 'player-bbbbbbbb');
});

test('two devices on one code never drop each other\'s progress (a stale write is refused and merged)', async () => {
  const one = store({ 'jellyrun.found': '{"treasures":["a"]}', 'jellyrun.feats': '{"runs":3,"kills":50}' });
  const A = new CloudSave(one, api('one'));
  await A.sync();
  unlimit();
  const two = store({ [CODE_KEY]: one.getItem(CODE_KEY), 'jellyrun.found': '{"treasures":["b"]}', 'jellyrun.feats': '{"runs":5,"kills":20}' });
  const B = new CloudSave(two, api('two'));
  await B.sync();
  unlimit();
  one.setItem('jellyrun.found', '{"treasures":["a","c"]}');   // A plays on without having seen B's backup
  assert.equal(await A.sync(), true);
  const held = JSON.parse(JSON.parse(sqlite.prepare('SELECT save FROM cloud_saves WHERE rev = 3').get().save)['jellyrun.found']).treasures.sort();
  assert.deepEqual(held, ['a', 'b', 'c']);
  assert.deepEqual(JSON.parse(one.getItem('jellyrun.feats')), { runs: 5, kills: 50 });
  unlimit();
  // a raw write with an old revision is refused and hands back the newer backup
  const stale = await call({ code: one.getItem(CODE_KEY), save: { 'jellyrun.name': 'x' }, rev: 1 });
  assert.equal(stale.status, 409);
  assert.equal(stale.data.rev, 3);
});

test('merging: Pearls can\'t be spent twice, looks and the best run stay whole', () => {
  const cost = 60, price = (k) => (k === 'top:crown' ? cost : 0);
  const mine = { 'jellyrun.pearls': JSON.stringify({ pearls: 120 - cost, bought: ['top:crown'] }), 'jellyrun.look.v2': '{"color":"pink","top":"crown"}', 'jellyrun.best': '{"score":100,"level":3}', 'jellyrun.name': '007' };
  const theirs = { 'jellyrun.pearls': '{"pearls":120,"bought":[]}', 'jellyrun.look.v2': '{"color":"blue","eyes":"big"}', 'jellyrun.best': '{"score":900,"level":9}', 'jellyrun.name': '12' };
  const m = mergeSaves(mine, theirs, price);
  assert.equal(JSON.parse(mergeSaves(theirs, mine, price)['jellyrun.pearls']).pearls, 120 - cost, 'either way round');
  assert.equal(JSON.parse(m['jellyrun.pearls']).pearls, 120 - cost, 'spending survives a sync with an older backup');
  assert.equal(m['jellyrun.look.v2'], mine['jellyrun.look.v2']);
  assert.equal(m['jellyrun.best'], theirs['jellyrun.best']);
  assert.equal(m['jellyrun.name'], '007');
});

test('the Worker refuses bad codes, saves it does not keep, and quick guessing', async () => {
  assert.equal(cleanCode('ABCD-EFGH-JKMN-PQRS'), 'ABCDEFGHJKMNPQRS');
  assert.equal(cleanCode('short'), null);
  assert.equal((await call({ code: 'nope' })).status, 400);
  const code = 'ABCDEFGHJKMNPQRS';
  assert.equal((await call({ code, save: { other: 'x', 'jellyrun.dev': '1' }, rev: 0 })).status, 400, 'nothing worth keeping');
  assert.equal((await call({ code, save: { 'jellyrun.name': 'x'.repeat(70000) }, rev: 0 })).status, 400, 'too big');
  unlimit();
  assert.deepEqual((await call({ code: 'ZZZZZZZZZZZZZZZZ' }, 'guesser')).data, { save: null, rev: 0 });
  assert.equal((await call({ code: 'ZZZZZZZZZZZZZZZY' }, 'guesser')).status, 429, 'one read per address every 2 s');
  unlimit();
  assert.equal((await call({ code, save: { 'jellyrun.name': 'a' }, rev: 0 })).status, 200);
  assert.equal((await call({ code, save: { 'jellyrun.name': 'b' }, rev: 1 })).status, 429, 'one write per code every 5 s');
});

test('free starter refunds are counted once before merging and jelly histories stay bounded', () => {
  const key = 'jellyrun.pearls', log = 'jellyrun.jellyHistory';
  const one = { [key]: JSON.stringify({pearls:100,bought:['pattern:rings']}), [log]:JSON.stringify([{name:'Mochi',runs:1}]) };
  const two = { [key]: JSON.stringify({pearls:200,bought:[]}), [log]:JSON.stringify([{name:'Mochi',runs:2}]) };
  const saved = mergeSaves(one,two);
  assert.equal(JSON.parse(saved[key]).pearls,200);
  assert.deepEqual(JSON.parse(saved[log]),[{name:'Mochi',runs:2}]);
  assert.equal(JSON.parse(mergeSaves(saved,one)[key]).pearls,200);
  assert.equal(JSON.parse(mergeSaves(two,one)[key]).pearls,200);
});
