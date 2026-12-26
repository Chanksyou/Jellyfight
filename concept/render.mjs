// node render.mjs scene.js out.jpg '{"W":1600,"H":900,"N":128,...}'
import http from 'node:http'; import { fileURLToPath } from 'node:url'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../tests/node_modules');
const { chromium } = createRequire(ROOT + '/../x.js')('playwright'); const [scene, out, P = '{}'] = process.argv.slice(2); const p = JSON.parse(P);
const srv = http.createServer((q, s) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') { s.setHeader('content-type', 'text/html'); return s.end(`<!doctype html><body style="margin:0;background:#000"><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script></body>`); } const f = u.startsWith('/three/') ? ROOT + u : HERE + u; fs.readFile(f, (e, b) => { if (e) { s.statusCode = 404; return s.end(); } s.setHeader('content-type', /\.js$/.test(f) ? 'text/javascript' : 'application/octet-stream'); s.end(b); }); }).listen(0);
await new Promise((z) => srv.on('listening', z)); const url = `http://localhost:${srv.address().port}/`;
const b = await chromium.launch({ channel: 'chromium', headless: true, args: [...(process.platform === 'win32' ? ['--use-angle=d3d11'] : []), '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }); const page = await b.newPage({ viewport: { width: 400, height: 300 } });
let said = 0; page.on('console', (m) => { const t = m.text(); if (/404|ReadPixels/.test(t) || said++ > 6) return; if (!/X4000|X3595|X3570|X4008|X3557/.test(t) || /error/i.test(t)) console.log(m.type(), t.slice(0, 1800)); }); page.on('pageerror', (e) => console.log('PAGEERROR', e.message, (e.stack || '').slice(0, 600)));
await page.goto(url, { timeout: 100000 }); const t0 = Date.now();
try {
  const r = await page.evaluate(async ({ scene, p }) => { const t = performance.now(); const m = await import('/' + scene); const S = await m.default(p); const t1 = performance.now(); await S.render(p.N || 96); const d = S.r.domElement.toDataURL('image/jpeg', p.q || 0.93); const i = S.r.info.render; return { d, build: t1 - t, all: performance.now() - t, tris: i.triangles }; }, { scene, p });
  fs.writeFileSync(out, Buffer.from(r.d.split(',')[1], 'base64')); console.log(out, 'build', Math.round(r.build), 'ms, all', Math.round(r.all), 'ms');
} catch (e) { console.log('FAIL', String(e.message).slice(0, 1500)); }
await b.close(); srv.close(); process.exit(0);
