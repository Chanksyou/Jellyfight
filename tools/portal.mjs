// A portal build: the game as one zip that runs from any static host (itch.io, CrazyGames…), for the owner to upload by hand.
//   node tools/portal.mjs <name> [--tag=<tag>] [--out=<dir>]
// writes <out>/jelly-run-<name>.zip (default out: /mnt/project-files/marketing/portal) and prints its file count and size.
// What the site serves (git's files less .assetsignore), less the dev pages (stories, the bench, sounds.html) and the
// Westend edit (never in a zip: Streamer-safe music is held on), plus three.js from tests/node_modules (the CDN copy
// index.html names), with src/portal.js saying where the API is (jellyrun.org) and the `from` tag (default: <name>).
// Fails above CrazyGames' caps for a game with no SDK (50 MB, 1,500 files) or if any import would leave the zip.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const CAPS = { bytes: 50 * 1024 * 1024, files: 1500 };
export const API = 'https://jellyrun.org/';
export const NEVER = ['assets/audio/encore-around-the-world.mp3'];
const DEV = ['src/stories', 'src/stories.js', 'src/bench.js', 'src/bench-moments.js', 'sounds.html'];   // dev pages (?story, ?bench): main.js imports them only on asking
const CDN = /https:\/\/cdn\.jsdelivr\.net\/npm\/three@([\d.]+)\//g, THREE = path.join(ROOT, 'tests/node_modules/three');
const under = (f, list) => list.some((p) => f === p || f.startsWith(p + '/'));
export const clean = (s) => String(s ?? '').replace(/[^a-z0-9_-]/gi, '').slice(0, 32);   // as src/source.js keeps a tag

// every import a module names: [spec, dynamic]
const importsOf = (src) => [...src.matchAll(/(?:^|[;}])[ \t]*(?:import|export)\s+(?:[\w*{}\s,$]+?\s*from\s*)?['"]([^'"\n]+)['"]|\bimport\(\s*['"]([^'"\n]+)['"]\s*\)/gm)].map((m) => [m[1] ?? m[2], m[2] != null]);

// the zip's files: Map of its path -> Buffer
export function portalFiles(name, { tag = name, root = ROOT } = {}) {
  const from = clean(tag);
  if (!clean(name) || !from) throw new Error('usage: node tools/portal.mjs <name> [--tag=<tag>] (letters, digits, - and _)');
  const ignored = fs.readFileSync(path.join(root, '.assetsignore'), 'utf8').split(/\r?\n/).map((s) => s.split('#')[0].trim()).filter(Boolean);
  const listed = execFileSync('git', ['ls-files', '-z'], { cwd: root }).toString().split('\0').filter(Boolean);
  const out = new Map();
  for (const f of listed) if (!under(f, ignored) && !under(f, DEV) && !NEVER.includes(f) && fs.existsSync(path.join(root, f))) out.set(f, fs.readFileSync(path.join(root, f)));
  // three.js from the CDN, vendored: the importmap and preloads point at ./vendor/three/
  let html = out.get('index.html').toString(), version = null;
  html = html.replace(CDN, (_, v) => { if (version && v !== version) throw new Error(`index.html names three@${version} and three@${v}`); version = v; return './vendor/three/'; });
  const have = fs.existsSync(path.join(THREE, 'package.json')) && JSON.parse(fs.readFileSync(path.join(THREE, 'package.json'), 'utf8')).version;
  if (have !== version) throw new Error(`index.html loads three@${version} but tests/node_modules has ${have || 'none'}: run npm install --prefix tests`);
  out.set('index.html', Buffer.from(html));
  out.set('vendor/three/LICENSE', fs.readFileSync(path.join(THREE, 'LICENSE')));   // (MIT: its notice travels with it)
  const map = JSON.parse(html.match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  // where an import lands in the zip (null: a bare name the importmap doesn't know)
  const resolve = (spec, at) => {
    if (spec.startsWith('.') || spec.startsWith('/')) return path.posix.normalize(spec.startsWith('/') ? spec.slice(1) : path.posix.join(path.posix.dirname(at), spec));
    const key = Object.keys(map).filter((k) => k === spec || (k.endsWith('/') && spec.startsWith(k))).sort((a, b) => b.length - a.length)[0];
    return key ? path.posix.normalize(map[key] + spec.slice(key.length)) : null;
  };
  // follow every import from the game's modules; three.js's files come in as they're named
  const todo = [...out.keys()].filter((f) => /\.m?js$/.test(f)).concat(Object.values(map).filter((v) => v.endsWith('.js')).map((v) => path.posix.normalize(v)), html.match(/href="(\.\/vendor\/three\/[^"]+)"/g)?.map((h) => path.posix.normalize(h.slice(6, -1))) || []);
  const missing = [];
  for (const seen = new Set(); todo.length;) {
    const f = todo.pop();
    if (seen.has(f)) continue; seen.add(f);
    if (!out.has(f) && f.startsWith('vendor/three/')) { const src = path.join(THREE, f.slice('vendor/three/'.length)); if (fs.existsSync(src)) out.set(f, fs.readFileSync(src)); }
    if (!out.has(f)) { missing.push(f); continue; }
    for (const [spec, dynamic] of importsOf(out.get(f).toString())) {
      const to = resolve(spec, f);
      if (to == null) { missing.push(`${spec} (from ${f})`); continue; }
      if (dynamic && f === 'src/main.js' && under(to, DEV)) continue;   // the dev pages stay behind
      todo.push(to);
    }
  }
  if (missing.length) throw new Error(`imports that would leave the zip: ${[...new Set(missing)].join(', ')}`);
  // the build's settings (src/portal.js): the API on jellyrun.org, its tag, Streamer-safe music held on
  const line = 'export const PORTAL = null;', portal = out.get('src/portal.js').toString();
  if (!portal.includes(line)) throw new Error(`src/portal.js has no "${line}" to fill in`);
  out.set('src/portal.js', Buffer.from(portal.replace(line, `export const PORTAL = ${JSON.stringify({ api: API, from, safeMusic: true })};`)));
  for (const f of NEVER) if ([...out.keys()].some((k) => path.posix.basename(k) === path.posix.basename(f))) throw new Error(`${f} must never be in a portal zip`);
  return out;
}

// the zip's caps (CrazyGames, no SDK): [] or what's over
export function overCaps(files) {
  const bytes = [...files.values()].reduce((n, b) => n + b.length, 0), bad = [];
  if (files.size > CAPS.files) bad.push(`${files.size} files (cap ${CAPS.files})`);
  if (bytes > CAPS.bytes) bad.push(`${(bytes / 1048576).toFixed(1)} MB (cap ${CAPS.bytes / 1048576} MB)`);
  return bad;
}

// a plain zip (deflate, or stored where that's no smaller), UTF-8 names, no extra fields
export function zip(files) {
  const parts = [], central = [];
  let at = 0;
  const T = new Date(), time = (T.getHours() << 11) | (T.getMinutes() << 5) | (T.getSeconds() >> 1), date = ((T.getFullYear() - 1980) << 9) | ((T.getMonth() + 1) << 5) | T.getDate();
  for (const [name, data] of [...files].sort(([a], [b]) => a.localeCompare(b))) {
    const packed = zlib.deflateRawSync(data, { level: 9 }), deflate = packed.length < data.length, body = deflate ? packed : data;
    const n = Buffer.from(name), crc = zlib.crc32(data), head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(0x0800, 6); head.writeUInt16LE(deflate ? 8 : 0, 8);
    head.writeUInt16LE(time, 10); head.writeUInt16LE(date, 12); head.writeUInt32LE(crc, 14); head.writeUInt32LE(body.length, 18); head.writeUInt32LE(data.length, 22); head.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(deflate ? 8 : 0, 10);
    c.writeUInt16LE(time, 12); c.writeUInt16LE(date, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(at, 42);
    parts.push(head, n, body); central.push(c, n); at += 30 + n.length + body.length;
  }
  const dir = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.size, 8); end.writeUInt16LE(files.size, 10); end.writeUInt32LE(dir.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, dir, end]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.split('=')[1];
  const name = args.find((a) => !a.startsWith('--')), out = opt('out') || '/mnt/project-files/marketing/portal';
  try {
    const files = portalFiles(name, { tag: opt('tag') ?? name }), bad = overCaps(files);
    const bytes = [...files.values()].reduce((n, b) => n + b.length, 0);
    console.log(`${files.size} files, ${(bytes / 1048576).toFixed(1)} MB unpacked (caps: ${CAPS.files} files, ${CAPS.bytes / 1048576} MB)`);
    if (bad.length) { console.error(`✗ over the caps: ${bad.join(', ')}`); process.exit(1); }
    const z = zip(files), file = path.join(out, `jelly-run-${clean(name)}.zip`);
    fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(file, z);
    console.log(`✓ ${file}: ${(z.length / 1048576).toFixed(1)} MB zipped, from=${clean(opt('tag') ?? name)}, API ${API}api/…, Streamer-safe music on`);
  } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); }
}
