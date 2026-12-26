// A deployed page (tools/stamp.mjs) runs files from one version only, and one that can't start says so.
// In a browser, against a server that plays Cloudflare: the stamped page, stamp.json, and the api posts kept to look at.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, THREE_DIR, start } from './lib.mjs';
import { stamp } from '../tools/stamp.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const now = stamp();
const HOLD = Symbol('never answered');   // (keeps a page at its first loading step, so a test needn't wait for the 3D)
let chrome, server, base, site;   // site: what the server answers with (each test sets its own)
before(async () => {
  chrome = await start();
  server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x'), file = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname.slice(1));
    if (file.startsWith('api/')) {
      let body = ''; for await (const d of req) body += d;
      site.posts.push([file, JSON.parse(body || 'null')]);
      return res.end('ok');
    }
    site.asked.push(file + url.search);
    const own = site.answer(file, url.search);
    if (own === HOLD) return;
    const data = own !== undefined ? own : fs.existsSync(path.join(ROOT, file)) ? fs.readFileSync(path.join(ROOT, file)) : null;
    res.writeHead(data === null ? 404 : 200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'public, max-age=0, must-revalidate' });
    res.end(data);
  });
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}/`;
});
after(async () => { server.closeAllConnections(); server.close(); await chrome.close(); });

async function open(answer) {
  site = { asked: [], posts: [], answer };
  const context = await chrome.browser.newContext(), page = await context.newPage();
  if (THREE_DIR) await page.route(/cdn\.jsdelivr\.net\/npm\/three@[\d.]+\/(.*)$/, (r) => r.fulfill({ path: path.join(THREE_DIR, r.request().url().match(/three@[\d.]+\/(.*)$/)[1]), contentType: 'text/javascript' }));
  await page.addInitScript(() => { if (!localStorage.getItem('jellyrun.best')) localStorage.setItem('jellyrun.best', '{"score":123}'); });
  await page.goto(base, { waitUntil: 'commit' });
  return { page, close: () => context.close(), pages: () => site.asked.filter((f) => f === 'index.html').length };
}
const until = async (what, check, ms = 90000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 100))) if (await check()) return;
  assert.fail('waited too long for ' + what);
};
const best = (page) => page.evaluate(() => localStorage.getItem('jellyrun.best'));

test('a file changes its name only when it changes, and a stamped page is never stamped twice', () => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'jelly-stamp-'));
  try {
    for (const d of ['src', 'vendor', 'content', 'index.html']) fs.cpSync(path.join(ROOT, d), path.join(copy, d), { recursive: true });
    const same = stamp(copy);
    assert.equal(same.stamp.id, now.stamp.id, 'the same files give the same version');
    fs.appendFileSync(path.join(copy, 'src/words.js'), '\n// changed\n');
    const next = stamp(copy), moved = [...next.named].filter(([f, url]) => url !== now.named.get(f)).map(([f]) => f);
    assert.deepEqual(moved, ['src/words.js']);
    assert.notEqual(next.stamp.id, now.stamp.id);
    fs.writeFileSync(path.join(copy, 'index.html'), next.html);
    assert.throws(() => stamp(copy), /already stamped/);
  } finally { fs.rmSync(copy, { recursive: true }); }
});

test('a stamped page asks for every code and content file by its stamped name, and starts the game', { timeout: 150000 }, async () => {
  const own = /^(src|vendor|content)\//, right = new Set([...now.named.values()].map((u) => u.slice(2)));
  // a plain name answers as last version's copy in a phone's cache would: with nothing this version can use
  const { page, close, pages } = await open((f, v) => f === 'index.html' ? now.html : f === 'stamp.json' ? JSON.stringify(now.stamp) : own.test(f) && !v ? '' : undefined);
  await until('the game to run', () => page.evaluate(() => !!window.JF_BUILD && window.JF_LOAD?.steps.length > 2));
  const asked = site.asked.filter((f) => own.test(f));
  assert.deepEqual(asked.filter((f) => !right.has(f)), [], 'only stamped names');
  for (const f of ['src/words.js', 'src/main.js', 'content/elites.kdl', 'content/look.css']) assert.ok(asked.includes(now.named.get(f).slice(2)), f);
  assert.equal(pages(), 1, 'no reload');
  assert.deepEqual(site.posts.filter(([to]) => to === 'api/errors'), []);
  const rows = site.posts.filter(([to]) => to === 'api/visits').map(([, b]) => b);
  assert.ok(rows.length > 1 && rows.some((b) => b.build === now.stamp.build && b.last), 'the visit says its version and step while it loads, not only when it leaves');
  await close();
});

test('an old page a phone brought back reloads once into the new version, saves untouched', { timeout: 60000 }, async () => {
  const old = now.html.replace(now.stamp.id, '0ldpage000');
  let given = 0;
  const { page, close, pages } = await open((f) => f === 'index.html' ? (given++ ? now.html : old) : f === 'stamp.json' ? JSON.stringify(now.stamp) : f.startsWith('assets/apartment') ? HOLD : undefined);
  await until('the reload', () => pages() >= 3);
  await new Promise((r) => setTimeout(r, 4000));
  assert.equal(pages(), 3, 'one fetch past the cache and one reload, and it stays there');
  assert.equal(await page.evaluate(() => window.JF_STAMP.id), now.stamp.id);
  assert.equal(await best(page), '{"score":123}');
  await close();
});

test('a page that stays old after its reload plays on instead of looping', { timeout: 60000 }, async () => {
  const old = now.html.replace(now.stamp.id, '0ldpage000');
  const { page, close, pages } = await open((f) => f === 'index.html' ? old : f === 'stamp.json' ? JSON.stringify(now.stamp) : f.startsWith('assets/apartment') ? HOLD : undefined);
  await until('the reload', () => pages() >= 3);
  await new Promise((r) => setTimeout(r, 4000));
  assert.equal(await page.evaluate(() => !!window.JF_LOAD && !document.getElementById('jf-fatal')), true, 'still loading');
  assert.equal(pages(), 3);
  await close();
});

test('code that can\'t start reports itself, reloads once, then asks for a tap', { timeout: 60000 }, async () => {
  // what a refresh in WebKit gave before the stamps: this version's boot.js with last version's modules
  // (and the player looked away first, which must not hide why it failed)
  const away = now.html.replace('<script type="importmap">', `<script>Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); delete document.hidden;</script>$&`);
  const { page, close, pages } = await open((f) => f === 'index.html' ? away : f === 'stamp.json' ? JSON.stringify(now.stamp) : f === 'src/experiments.js' ? 'export const EXPERIMENTS = {};' : undefined);
  await until('the tap line', () => page.evaluate(() => /Tap to try again/.test(document.querySelector('#loading p')?.textContent)).catch(() => false));
  assert.equal(pages(), 3, 'one fetch past the cache and one reload');
  assert.equal(site.asked.filter((f) => f === now.named.get('src/boot.js').slice(2)).length, 3, 'the entry file is fetched again too, not only the preloaded ones');
  await until('both loads to say so', () => site.posts.length >= 6);
  const errors = site.posts.filter(([to]) => to === 'api/errors').map(([, b]) => b), visits = site.posts.filter(([to]) => to === 'api/visits').map(([, b]) => b);
  assert.equal(errors.length, 2);
  assert.match(errors[0].msg, /worldOf/);
  assert.equal(errors[0].where, 'before start'); assert.equal(errors[0].build, now.stamp.build);
  assert.deepEqual(visits.map((b) => [b.id, b.last]).sort(), errors.flatMap((b) => [[b.visit, 'code never started'], [b.visit, 'left before the code started']]).sort());
  assert.equal(await best(page), '{"score":123}');
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('loading')).cursor), 'pointer', 'an iPhone sends no click for a tap without it');
  await page.mouse.click(50, 50); await page.mouse.click(50, 50);
  await until('the tap to reload', () => pages() >= 5);
  await close();
});

test('someone else\'s script failing first doesn\'t stop the game or make a tap reload it', { timeout: 60000 }, async () => {
  const foreign = now.html.replace('<script type="importmap">', `<script>throw new ReferenceError("Can't find variable: _AutofillCallbackHandler");</script><script src="/not-ours.js"></script>$&`);
  const { page, close, pages } = await open((f) => f === 'index.html' ? foreign : f === 'stamp.json' ? JSON.stringify(now.stamp) : f.startsWith('assets/apartment') ? HOLD : undefined);
  await until('the game\'s code to run', () => page.evaluate(() => window.JF_EARLY?.done));
  await page.mouse.click(50, 50);
  await new Promise((r) => setTimeout(r, 1500));
  assert.equal(pages(), 1);
  assert.deepEqual(site.posts.filter(([to]) => to === 'api/errors'), []);
  await close();
});

test('a missing import as WebKit reports it is caught, and a reload nobody answers doesn\'t hang the page', { timeout: 60000 }, async () => {
  const webkit = now.html.replace('<script type="importmap">', `<script>addEventListener('DOMContentLoaded', () => dispatchEvent(new ErrorEvent('error', { message: "SyntaxError: Importing binding name 'worldOf' is not found.", filename: '', error: new SyntaxError("Importing binding name 'worldOf' is not found.") })));</script>$&`);
  let given = 0;
  const { page, close } = await open((f) => f === 'index.html' ? (given++ === 1 ? HOLD : webkit) : f === 'stamp.json' ? JSON.stringify(now.stamp) : f === 'src/boot.js' ? '' : undefined);
  await until('the tap line', () => page.evaluate(() => /Tap to try again/.test(document.querySelector('#loading p')?.textContent)).catch(() => false), 30000);
  await close();
});
