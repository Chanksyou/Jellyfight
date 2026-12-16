// The portal build (tools/portal.mjs): its zip holds everything the game loads (three.js too), never the Westend edit
// or the dev pages, bakes in its tag, the API on jellyrun.org and Streamer-safe music, and stays under CrazyGames' caps;
// and the Worker answers a portal's calls (CORS, no cookies) but never opens the cloud save or the dev unlock to one.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { DatabaseSync } from 'node:sqlite';
import { portalFiles, overCaps, zip, CAPS } from '../tools/portal.mjs';
import worker from '../worker/index.js';

const three = fs.existsSync(new URL('./node_modules/three/package.json', import.meta.url));

test('a portal zip holds the game and three.js, and never the Westend edit or the dev pages', { skip: !three && 'three.js not installed (npm install --prefix tests)' }, () => {
  const files = portalFiles('itch', { tag: 'itch io!' }), names = [...files.keys()];
  assert.equal(names.some((f) => f.endsWith('encore-around-the-world.mp3')), false);
  assert.ok(files.has('assets/audio/encore-stand-in.mp3'));
  for (const f of ['index.html', 'src/boot.js', 'src/main.js', 'vendor/three/build/three.module.js', 'vendor/three/build/three.core.js', 'vendor/three/LICENSE']) assert.ok(files.has(f), f);
  assert.equal(names.some((f) => /^(src\/stories|tests|tools|docs|worker)\/|^sounds\.html$|^src\/bench\.js$/.test(f)), false);
  const html = files.get('index.html').toString();
  assert.doesNotMatch(html, /cdn\.jsdelivr\.net/);
  assert.match(html, /"three":"\.\/vendor\/three\/build\/three\.module\.js"/);
  assert.match(files.get('src/portal.js').toString(), /export const PORTAL = \{"api":"https:\/\/jellyrun\.org\/","from":"itchio","safeMusic":true\};/);
  assert.deepEqual(overCaps(files), []);
});

test('a build over the caps says so', () => {
  const big = new Map([['a', Buffer.alloc(CAPS.bytes + 1)]]), many = new Map(Array.from({ length: CAPS.files + 1 }, (_, i) => [`f${i}`, Buffer.alloc(1)]));
  assert.match(overCaps(big)[0], /MB \(cap 50 MB\)/);
  assert.match(overCaps(many)[0], /1501 files \(cap 1500\)/);
});

test('the zip reads back: each entry\'s name and bytes', () => {
  const files = new Map([['index.html', Buffer.from('<!DOCTYPE html>'.repeat(50))], ['a/b.bin', Buffer.from([1, 2, 3])]]), z = zip(files);
  const end = z.length - 22;
  assert.equal(z.readUInt32LE(end), 0x06054b50);
  assert.equal(z.readUInt16LE(end + 10), 2);
  const got = new Map();
  for (let at = z.readUInt32LE(end + 16), i = 0; i < 2; i++) {
    const method = z.readUInt16LE(at + 10), size = z.readUInt32LE(at + 20), n = z.readUInt16LE(at + 28), local = z.readUInt32LE(at + 42), name = z.toString('utf8', at + 46, at + 46 + n);
    const start = local + 30 + z.readUInt16LE(local + 26), body = z.subarray(start, start + size);
    got.set(name, method === 8 ? zlib.inflateRawSync(body) : body);
    at += 46 + n;
  }
  for (const [k, v] of files) assert.deepEqual(got.get(k), v, k);
});

// the Worker on SQLite (as tests/visits.test.mjs)
const sqlite = new DatabaseSync(':memory:');
const statement = (sql, values = []) => ({
  sql, values,
  bind(...next) { return statement(sql, next); },
  async all() { return { results: sqlite.prepare(sql).all(...values) }; },
  async first() { return sqlite.prepare(sql).get(...values) || null; },
  async run() { return sqlite.prepare(sql).run(...values); },
});
const env = { DB: { prepare: statement, async batch(list) { return list.map((s) => ({ results: sqlite.prepare(s.sql).all(...s.values) })); } }, ASSETS: { fetch: async () => new Response('asset') } };
const call = (path, init = {}) => worker.fetch(new Request('https://jellyrun.org' + path, { ...init, headers: { origin: 'https://html-classic.itch.zone', 'cf-connecting-ip': 'x', ...init.headers } }), env);

test('a portal may read the scoreboard and post to it, with no cookies', async () => {
  const pre = await call('/api/scores', { method: 'OPTIONS', headers: { 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get('access-control-allow-origin'), '*');
  assert.match(pre.headers.get('access-control-allow-headers'), /content-type/);
  const got = await call('/api/scores?tab=all');
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('access-control-allow-origin'), '*');
  assert.equal(got.headers.get('access-control-allow-credentials'), null);
  const visit = await call('/api/visits', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'visit-portal01', device: 'desktop', step: 0, open: 100 }) });
  assert.equal(visit.headers.get('access-control-allow-origin'), '*');
});

test('the cloud save, the dev unlock and the game\'s files stay same-origin', async () => {
  for (const path of ['/api/cloud', '/api/dev']) {
    const pre = await call(path, { method: 'OPTIONS' }), post = await call(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    assert.equal(pre.headers.get('access-control-allow-origin'), null, path);
    assert.equal(post.headers.get('access-control-allow-origin'), null, path);
  }
  assert.equal((await call('/index.html')).headers.get('access-control-allow-origin'), null);
});
