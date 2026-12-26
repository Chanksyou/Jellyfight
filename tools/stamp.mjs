// Names every code and content file by what's in it, for one deploy: index.html's import map sends src/words.js to
// src/words.js?v=<hash of the file>, and its own links and script the same. A page then asks for exactly the files it
// was published with, so a browser holding last version's copies can't mix them with this one's. (WebKit does: a refresh
// keeps the imported modules it has in memory, and a restored tab keeps all its old code but fetches content fresh.)
// A file that didn't change keeps its name, so a returning player downloads only what changed.
//
// wrangler.jsonc runs this before every deploy and preview. It writes only on Cloudflare's build machine (WORKERS_CI)
// or with --write, so the index.html in the repo stays plain and a local server needs no build.
//   stamp.json: { id, build } of what the server has now, which src/fresh.js compares with the page's own (JF_STAMP).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const hash = (data) => crypto.createHash('sha256').update(data).digest('hex').slice(0, 10);

// the game's own files, by path from the repo's root (stories are left out: they load what the game already named)
export function gameFiles(root = ROOT) {
  return ['src', 'vendor', 'content'].flatMap((dir) => fs.readdirSync(path.join(root, dir), { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(m?js|css|kdl)$/.test(e.name))
    .map((e) => path.relative(root, path.join(e.parentPath, e.name)).split(path.sep).join('/')))
    .filter((f) => !f.startsWith('src/stories/')).sort();
}

export function stamp(root = ROOT) {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  if (html.includes('window.JF_STAMP=')) throw new Error('index.html is already stamped: git checkout index.html');
  const named = new Map(gameFiles(root).map((f) => [f, `./${f}?v=${hash(fs.readFileSync(path.join(root, f)))}`]));
  const build = /const BUILD = '(v\d+)';/.exec(fs.readFileSync(path.join(root, 'src/main.js'), 'utf8'))[1];
  const id = hash(html + JSON.stringify([...named]));
  const out = html
    .replace(/(<script type="importmap">)([\s\S]*?)(<\/script>)/, (_, open, json, close) => {
      const map = JSON.parse(json), own = (u) => named.get(u.replace(/^\.\//, '')) || u;
      for (const k of Object.keys(map.imports)) map.imports[k] = own(map.imports[k]);
      for (const [f, url] of named) if (!f.endsWith('.css') || f.startsWith('content/')) map.imports['./' + f] = url;
      return `<script>window.JF_STAMP=${JSON.stringify({ id, build })}</script>\n${open}${JSON.stringify(map)}${close}`;
    })
    .replace(/((?:href|src)=")\.\/((?:src|vendor|content)\/[^"?]+)"/g, (all, attr, f) => {
      if (!named.has(f)) throw new Error(`index.html names ${f}, which isn't there`);
      return `${attr}${named.get(f)}"`;
    });
  return { html: out, stamp: { id, build }, named };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.env.WORKERS_CI || process.argv.includes('--write')) {
    const s = stamp();
    fs.writeFileSync(path.join(ROOT, 'index.html'), s.html);
    fs.writeFileSync(path.join(ROOT, 'stamp.json'), JSON.stringify(s.stamp));
    console.log(`stamped ${s.named.size} files: ${s.stamp.build} ${s.stamp.id}`);
  } else console.log('not Cloudflare\'s build machine: index.html left plain (--write stamps it)');
}
