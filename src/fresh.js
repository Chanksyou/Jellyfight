// Is this page the version the server has now? A phone can hold on to an old one: WebKit brings a dropped tab back with
// all the code it had, and on a refresh keeps the modules it has in memory, while content/*.kdl comes fresh. Old code
// reading new content can't load (Dec 25: `no elite called "veilcrane"`), and a new boot.js importing from an old module
// never even starts. A deployed page names its files by their contents (tools/stamp.mjs), so no cache can hand it
// another version's; all that is left to ask is whether the page itself is old, and one reload fetches the new one.
import { nav } from './stages.js';

// room to remember every file the page loads, so a stale page can name what to fetch again
try { performance.setResourceTimingBufferSize(2000); } catch {}

const TRIED = 'jellyrun.freshReload';
// { id, build } of this page, written into index.html by the deploy; null on a plain file server
export const STAMP = window.JF_STAMP || null;
// what the server has now, asked past every cache (unstamped, a version is only its BUILD)
export const serverStamp = () => (STAMP
  ? fetch('./stamp.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null))
  : fetch('./src/main.js', { cache: 'no-store' }).then((r) => (r.ok ? r.text() : '')).then((t) => { const b = /const BUILD = '(v\d+)';/.exec(t)?.[1]; return b ? { id: b, build: b } : null; })
).catch(() => null);

// The game files this page loaded or was told to preload (index.html's modulepreload list): same origin, under src/, vendor/ or content/
export function gameFiles() {
  const urls = [...performance.getEntriesByType('resource').map((r) => r.name), ...[...document.querySelectorAll('link[rel=modulepreload]')].map((l) => l.href)];
  return [...new Set(urls.filter((u) => u.startsWith(location.origin) && /\/(src|vendor|content)\/[^?#]*\.(m?js|kdl|css)(\?v=\w+)?$/.test(u)))];
}
// Fetch the page and these files past the cache, so the cache holds the server's copies, then reload (a dead network waits at most 8 s).
export async function freshReload(files = gameFiles()) {
  const page = location.href.split('#')[0];
  await Promise.race([Promise.all([page, ...files].map((u) => fetch(u, { cache: 'reload' }).catch(() => {}))), new Promise((r) => setTimeout(r, 8000))]);
  nav.reload();
}
// once per tab per server version, so a reload that is still broken shows its error instead of looping. Every version tried is
// kept: while a deploy spreads, the server can answer old, new, old again.
const firstTry = (now) => {
  try {
    const tried = (sessionStorage.getItem(TRIED) || '').split(',').filter(Boolean);
    if (tried.includes(now)) return false;
    sessionStorage.setItem(TRIED, [...tried, now].slice(-50).join(','));
    return true;
  } catch { return false; }
};
const soon = (asked) => Promise.race([asked, new Promise((r) => setTimeout(r, 3000, null))]);   // (a stalled network: don't hold the game or the card a minute)

// When this page isn't the server's version: reload, once per tab per version; if that still gives the old one, play on
// rather than loop. Resolves true when it's reloading. A stamped page needs only itself fetched again: the new one
// names its own files. An unstamped one can't tell its files apart, so all of them are.
export async function reloadIfStale(asked, running = STAMP?.id || window.JF_BUILD, files = STAMP ? [] : undefined) {
  const now = (await soon(asked))?.id;
  if (!now || !running || now === running || !firstTry(now)) return false;
  await freshReload(files);
  return true;
}

// When loading fails for any other reason (a file that came broken, a version mix on an unstamped page): fetch every game
// file past the cache and reload, once per tab per server version (the same once as reloadIfStale's). Resolves true
// when it's reloading; false means show the error.
export async function reloadAfterFailure(asked) {
  if (!firstTry((await soon(asked))?.id || 'unknown')) return false;
  await freshReload();
  return true;
}
