// Cloud save end to end: devices (in-memory storage) back up and restore through the real Worker, on SQLite (D1's engine).
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../worker/index.js';
import { CloudSave, CODE_KEY, cleanCode, mergeSaves, saveOf, showCode, rememberSave, welcome } from '../src/cloud-save.js';
import { BACKUP_KEY, PICK_KEY, undoProgress } from '../src/move-progress.js';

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

// a browser's cookie jar for /api/cloud: what the Worker set comes back on the next call (as a browser would)
function browser(ip) {
  const jar = { cookie: null, set: [] };
  jar.send = async (body) => {
    const headers = { 'content-type': 'application/json', 'cf-connecting-ip': ip };
    if (jar.cookie) headers.cookie = jar.cookie;
    const r = await worker.fetch(new Request('https://game.test/api/cloud', { method: 'POST', headers, body: JSON.stringify(body) }), env);
    const set = r.headers.get('set-cookie');
    if (set) { jar.set.push(set); jar.cookie = set.split(';')[0]; }
    return r;
  };
  return jar;
}
const cookieCode = (jar) => jar.cookie?.split('=')[1];

test('an address starts one new backup a minute, however many it sends at once; backups already kept go on', async () => {
  const codes = [...'ABCDEFGH'].map((c) => 'NEW' + c.repeat(13)), save = { 'jellyrun.name': 'a' };
  const got = await Promise.all(codes.map((code) => call({ code, save, rev: 0 }, 'crowd')));
  assert.deepEqual(got.map((r) => r.status).sort(), [200, ...Array(7).fill(429)]);
  assert.equal((await call({ code: codes[7], save, rev: 0 }, 'elsewhere')).status, 200);
  sqlite.exec("DELETE FROM posts WHERE key LIKE 'cloud:slot:%'");
  const first = codes[got.findIndex((r) => r.status === 200)];
  assert.equal((await call({ code: first, save: { 'jellyrun.name': 'b' }, rev: 1 }, 'crowd')).status, 200);
});

test('the browser remembers its code in a cookie the server sets, and a wiped browser gets its backup back before the game loads', async () => {
  const safari = browser('safari');
  const phone = store({ 'jellyrun.player': 'player-cccccccc', 'jellyrun.name': 'Nemo', 'jellyrun.found': '{"treasures":["candle"]}', 'jellyrun.graphics': 'low' });
  await new CloudSave(phone, safari.send).sync();
  const code = phone.getItem(CODE_KEY);
  assert.equal(cookieCode(safari), code);
  assert.match(safari.set[0], /HttpOnly/); assert.match(safari.set[0], /Secure/); assert.match(safari.set[0], /SameSite=Lax/);
  assert.match(safari.set[0], /Path=\/api\/cloud/); assert.match(safari.set[0], /Max-Age=34560000/);
  unlimit();
  // Safari's 7-day rule: everything the page stored is gone, the cookie is not
  const wiped = store({ 'jellyrun.graphics': 'high' });
  welcome.back = false;
  assert.equal(await rememberSave(wiped, safari.send), true);
  assert.equal(welcome.back, true);
  assert.equal(wiped.getItem(CODE_KEY), code, 'it backs up to the same code again');
  assert.equal(wiped.getItem('jellyrun.player'), 'player-cccccccc', 'the run log id comes back');
  assert.equal(wiped.getItem('jellyrun.name'), 'Nemo');
  assert.equal(wiped.getItem('jellyrun.graphics'), 'high', 'what a backup never held stays');
  unlimit();
  assert.equal(await rememberSave(wiped, safari.send), false, 'a browser that has a code asks nothing');
  // no cookie (a new browser, cookies blocked, private browsing): nothing, quietly
  unlimit();
  const other = browser('other');
  assert.deepEqual(await (await other.send({ remembered: true })).json(), { save: null, rev: 0 });
  assert.equal(await rememberSave(store(), other.send), false);
  assert.equal(other.cookie, null);
  // a plain file server (no Worker): nothing
  assert.equal(await rememberSave(store(), async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })), false);
});

test('a new code never replaces a remembered one that holds a backup unless the player chose it', async () => {
  const safari = browser('tab');
  const first = store({ 'jellyrun.found': '{"treasures":["candle"]}' });
  await new CloudSave(first, safari.send).sync();
  const kept = first.getItem(CODE_KEY);
  unlimit();
  // the read before loading was missed (offline): the page minted a new code and played a little
  const wiped = store({ 'jellyrun.found': '{"treasures":["sock"]}' });
  const c = new CloudSave(wiped, safari.send);
  c.mayJoin = () => false;   // mid-run: not now
  assert.equal(await c.sync(), false);
  assert.equal(cookieCode(safari), kept, 'the cookie still names the backup');
  assert.equal(c.rev, null, 'it asks again later');
  unlimit();
  c.mayJoin = () => true;
  assert.equal(await c.sync(), true);
  assert.equal(wiped.getItem(CODE_KEY), kept, 'it went back to the remembered code');
  assert.ok(c.joined, 'and brought progress (main.js loads the page again)');
  assert.deepEqual(JSON.parse(wiped.getItem('jellyrun.found')).treasures.sort(), ['candle', 'sock'], 'neither side lost anything');
  assert.equal(cookieCode(safari), kept);

  // typing another code in Restore moves the cookie to it; Undo last code moves it back
  unlimit();
  const elsewhere = store({ 'jellyrun.found': '{"treasures":["mould"]}' });
  await new CloudSave(elsewhere, browser('desk').send).sync();
  const typed = elsewhere.getItem(CODE_KEY);
  unlimit();
  const r = new CloudSave(wiped, safari.send);
  await assert.rejects(r.restore('ZZZZ-ZZZZ-ZZZZ-ZZZY'), /No backup/);
  assert.equal(cookieCode(safari), kept, 'a mistyped code leaves the cookie on the backup it had');
  unlimit();
  await r.restore(typed);
  assert.equal(cookieCode(safari), typed);
  unlimit();
  undoProgress(wiped);
  assert.equal(wiped.getItem(CODE_KEY), kept);
  assert.equal(wiped.getItem(PICK_KEY), kept, 'Undo marks the code as chosen');
  const u = new CloudSave(wiped, safari.send);
  assert.equal(await u.sync(), true);
  assert.equal(wiped.getItem(CODE_KEY), kept, 'not switched back to the typed code');
  assert.equal(cookieCode(safari), kept);
  assert.equal(wiped.getItem(PICK_KEY), null);
});

test('Undo to a save with no code: the new code takes the cookie with its first backup', async () => {
  const tab = browser('undo');
  const one = store({ 'jellyrun.found': '{"treasures":["a"]}' });
  await new CloudSave(one, tab.send).sync();
  const first = one.getItem(CODE_KEY);
  unlimit();
  const fresh = store({ 'jellyrun.found': '{"treasures":["b"]}', [PICK_KEY]: '*' });   // what takeProgress leaves when the save put back had no code
  const c = new CloudSave(fresh, tab.send);
  assert.equal(await c.sync(), true);
  const mine = fresh.getItem(CODE_KEY);
  assert.notEqual(mine, first);
  assert.equal(cookieCode(tab), mine, 'the chosen code holds a backup now, and the cookie follows it');
  assert.equal(fresh.getItem(PICK_KEY), null);
});

test('the lights off the Morrowstrand: the higher count is kept, and a test world\'s never leaves the device', () => {
  assert.equal(mergeSaves({ 'jellyrun.homes': '9' }, { 'jellyrun.homes': '12' })['jellyrun.homes'], '12');
  assert.deepEqual(saveOf(store({ 'jellyrun.homes': '3', 'jellyrun.homes.test': '5' })), { 'jellyrun.homes': '3' });
});

test('two saves of the new world\'s deaths join: the higher counts, the newest whole ones, every find', () => {
  const d = (t) => ({ t, place: 'mire', by: 'underbell', jelly: 'fire', look: null }), k = 'jellyrun.deaths';
  const a = { n: 15, at: { mire: 3 }, by: {}, last: Array.from({ length: 14 }, (_, i) => d(100 - i)), reached: ['coast'], pieces: ['a'] };
  const b = { n: 4, at: { mire: 1, jungle: 3 }, by: { underbell: 1 }, last: [d(200), d(100)], reached: [], pieces: ['b'] };
  const m = JSON.parse(mergeSaves({ [k]: JSON.stringify(a) }, { [k]: JSON.stringify(b) })[k]);
  assert.deepEqual([m.n, m.at, m.by, m.last.length, m.last[0].t, m.last[1].t, m.last[2].t, m.reached, m.pieces], [15, { mire: 3, jungle: 3 }, { underbell: 1 }, 14, 200, 100, 99, ['coast'], ['a', 'b']]);
});
