// Is the code this page runs the version the server has now? Content files (content/*.kdl) come
// fresh off the CDN on every load, but a phone can keep running the last version's code (Safari
// holding on to cached modules across the act reload, or a page that loaded mid-deploy). Old code
// reading new content crashes every frame: on Nov 15 an iPhone's elites.js still asked for the
// Soap's `squirt` the day after content renamed it `trap`. The server's src/main.js is the truth
// (its BUILD is what the build bot numbers), asked past every cache while the rest of the page loads.
import { nav } from './stages.js';

// room to remember every file the page loads, so a stale page can name what to fetch again
try { performance.setResourceTimingBufferSize(2000); } catch {}

const TRIED = 'jellyrun.freshReload';
export const BUILD_RE = /const BUILD = '(v\d+)';/;
export const serverBuild = () => fetch('./src/main.js', { cache: 'no-store' })
  .then((r) => (r.ok ? r.text() : '')).then((t) => BUILD_RE.exec(t)?.[1] || null).catch(() => null);

// The game files this page loaded or was told to preload (index.html's modulepreload list): same origin, under src/, vendor/ or content/
export function gameFiles() {
  const urls = [...performance.getEntriesByType('resource').map((r) => r.name), ...[...document.querySelectorAll('link[rel=modulepreload]')].map((l) => l.href)];
  return [...new Set(urls.filter((u) => u.startsWith(location.origin) && /\/(src|vendor|content)\/[^?#]*\.(js|kdl|css)$/.test(u)))];
}
// Fetch them all past the cache, so the cache holds the server's copies, then reload (a dead network waits at most 8 s).
export async function freshReload() {
  await Promise.race([Promise.all(gameFiles().map((u) => fetch(u, { cache: 'reload' }).catch(() => {}))), new Promise((r) => setTimeout(r, 8000))]);
  nav.reload();
}
// once per tab per server version, so a reload that is still broken shows its error instead of looping
const firstTry = (now) => { try { if (sessionStorage.getItem(TRIED) === now) return false; sessionStorage.setItem(TRIED, now); return true; } catch { return false; } };

// When the running BUILD isn't the server's: fetch every game file past the cache and reload, once per tab per
// version; if the reload still runs old code, play on rather than loop. Resolves true when it's reloading.
export async function reloadIfStale(asked, running = window.JF_BUILD) {
  const now = await asked;
  if (!now || !running || now === running || !firstTry(now)) return false;
  await freshReload();
  return true;
}

// When loading fails, before main.js can say which BUILD runs: right after a deploy that's most likely files from two
// versions (Dec 18: an iPhone paired the new treasures.kdl with a cached words.js from before Toy Telescope and failed
// with `unknown word "far-damage"` three loads in a row, since a plain reload kept the cached file). Fetch every game
// file past the cache and reload, once per tab per server version (the same once as reloadIfStale's). Resolves true
// when it's reloading; false means show the error.
export async function reloadAfterFailure(asked) {
  const now = (await Promise.race([asked, new Promise((r) => setTimeout(r, 3000, null))])) || 'unknown';   // (a stalled network: don't hold the card a minute)
  if (!firstTry(now)) return false;
  await freshReload();
  return true;
}
