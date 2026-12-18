// Shared by the test tools: serve the repo, start Chromium, open the game and wait for it.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';
import { seededRandom } from '../src/story-random.mjs';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Playwright: this folder's node_modules, else a global install
function playwright() {
  const require = createRequire(import.meta.url);
  try { return require('playwright'); } catch {}
  return require(path.join(execSync('npm root -g').toString().trim(), 'playwright'));
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.txt': 'text/plain', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.kdl': 'text/plain', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };

// three.js for the tests: JF_THREE (an unpacked three@0.186.1 npm package), else the copy the
// session start hook unpacks (.claude/hooks/session-start.sh), else the CDN
export const THREE_DIR = process.env.JF_THREE || [path.join(ROOT, 'tests/.three/package'), path.join(ROOT, 'tests/node_modules/three')].find(dir => fs.existsSync(path.join(dir, 'build/three.module.js'))) || null;

function installedChromium() {
  const roots = [process.env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers', path.join(process.env.HOME || '', '.cache/ms-playwright')].filter(Boolean);
  for (const r of roots) {
    if (!fs.existsSync(r)) continue;
    for (const d of fs.readdirSync(r).filter((n) => n.startsWith('chromium_headless_shell-')).sort().reverse()) {
      for (const exe of ['chrome-headless-shell-linux64/chrome-headless-shell', 'chrome-linux/headless_shell']) {
        const f = path.join(r, d, exe);
        if (fs.existsSync(f)) return f;
      }
    }
  }
  return null;
}

// A static server for the repo and a headless Chromium (software WebGL, works anywhere)
export async function start() {
  const server = http.createServer((req, res) => {
    // no leaderboard here (like a plain file host): answer without JSON, so the game goes offline quietly
    if (req.url.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('no board'); }
    const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/index.html`;
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  let browser;
  try { browser = await playwright().chromium.launch({ args }); }
  catch (e) {
    // the installed Playwright expects another Chromium build than the one on this machine (a cloud
    // image): use whichever headless shell is installed
    const exe = installedChromium();
    if (!exe || !/Executable doesn't exist/.test(String(e))) throw e;
    browser = await playwright().chromium.launch({ args, executablePath: exe });
  }
  return { url, browser, close: async () => { await browser.close(); server.close(); } };
}

// Open the game and wait until it's ready to play; exits with the on-screen error if it can't start
// (act: open that act, the way the game's own act change does: stages.js)
// (newPlayer: play as a first-time player: first-run.js)
export async function openGame({ url, browser }, { act, seed, newPlayer = false, ...opts } = {}) {
  const page = await browser.newPage(opts);
  if (seed !== undefined) await page.addInitScript({ content: `Math.random = (${seededRandom.toString()})(${seed >>> 0});` });
  if (act) await page.addInitScript((a) => sessionStorage.setItem('jellyrun.act', JSON.stringify(a)), act);
  // a fresh browser is a brand-new player to the game (first-run.js); pages play as a returning one
  // unless a test asks for a first run
  if (!newPlayer) await page.addInitScript(() => { try { localStorage.setItem('jellyrun.played', '1'); } catch {} });
  // the start split (experiments.js splitSoon) would put half the test pages on ?soon=1 by chance: keep them on the game as shipped
  await page.addInitScript(() => { try { localStorage.setItem('jellyrun.soon-split', '0'); } catch {} });
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED|KHR_parallel/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('page error: ' + e.message));
  if (THREE_DIR) {
    await page.route(/cdn\.jsdelivr\.net\/npm\/three@0\.186\.1\/(.*)$/, (r) => {
      const rel = r.request().url().match(/three@0\.186\.1\/(.*)$/)[1];
      r.fulfill({ path: path.join(THREE_DIR, rel), contentType: 'text/javascript' });
    });
  }
  await page.goto(url, { waitUntil: 'commit', timeout: 180000 });   // the wait below is for the game; the page's own "load" can take past 30 s on a busy runner
  try {
    await page.waitForFunction(() => window.GAME && window.run && document.querySelector('#g-over .play') && !document.querySelector('#g-over .play').disabled, null, { timeout: 240000 });
  } catch {
    // the game didn't start: show what it says on screen (content errors name the file and line)
    console.log('✗ the game did not start\n    ' + (await page.evaluate(() => document.body.innerText.slice(0, 600)).catch(() => '')).replace(/\n+/g, '\n    '));
    if (errors.length) console.log('    ' + errors.slice(0, 5).join('\n    '));
    process.exit(1);
  }
  return { page, errors };
}
