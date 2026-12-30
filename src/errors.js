// What goes wrong, three ways. The first three different errors of a page load are sent to the server (api/errors, so
// "no errors" means none happened, not none were reported). Players see nothing for an error the game survives; the red
// panel with the code is for dev mode (the dev tools unlocked, #debug or the pause menu's debug readout). When the game
// can't go on (loading failed, the frame loop is dead) `fatal` shows a calm card with Reload and "Show details".
import { visit } from './visit.js';

const seen = new Set();
let panel = null;
let debugOn = false;
const dev = () => { try { return debugOn || location.hash.includes('debug') || !!sessionStorage.getItem('jellyrun.dev'); } catch { return debugOn; } };
// story pages, the bench and the act 4 preview break things on purpose or aren't players
export const hook = { post: null, sent: null };   // stories: take the posts instead of sending them, and the page's list of what was sent
const quiet = () => dev() || (!hook.post && ['story', 'stories', 'bench', 'arena'].some((k) => new URLSearchParams(location.search).has(k)));

function show(msg) {
  if (!dev() || seen.has(msg) || seen.size > 6) return;
  seen.add(msg);
  if (!panel) {
    panel = document.createElement('div');
    panel.className = 'jf-keep';   // survives game mode's hide-the-apartment-UI rule
    panel.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99;background:#2a0d12ee;color:#ffd9dc;border:1px solid #ff6b7a;'
      + 'border-radius:10px;padding:8px 12px;font:12px/1.4 ui-monospace,Menlo,monospace;max-height:40vh;overflow:auto;white-space:pre-wrap;word-break:break-word';
    const close = document.createElement('button');
    close.textContent = '✕';
    close.style.cssText = 'float:right;border:0;background:none;color:inherit;font-size:16px;cursor:pointer';
    close.onclick = () => { panel.remove(); panel = null; seen.clear(); };
    panel.appendChild(close);
    document.body.appendChild(panel);
  }
  const line = document.createElement('div');
  line.textContent = '⚠ ' + msg;
  panel.appendChild(line);
}

const sent = hook.sent = new Set();
const post = (body) => {
  if (hook.post) return hook.post(body);
  try { fetch('api/errors', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {}); } catch {}
};
// where the page was: loading, the menu, or a run (the game objects are on window)
const phase = () => (!window.JF_LOAD?.settled ? 'loading' : window.run?.logStarted ? 'run' : 'menu');
const facts = (where) => ({ visit: visit.id, where, build: window.JF_BUILD || window.JF_STAMP?.build || null, device: matchMedia('(pointer: coarse)').matches ? 'phone' : 'desktop', act: window.run?.stage?.id ?? null, phase: phase(), ms: Math.round(performance.now()) });

// what an error says: its message and up to three stack lines; null for the noise (a bare "Script error." from another
// origin with no stack, the browser's harmless ResizeObserver notices)
function describe(e) {
  const err = e?.error || e?.reason || e;
  const msg = String(err?.message || err), stack = (err?.stack || '').split('\n').slice(0, 3).map((l) => l.trim().slice(0, 200));
  if (/ResizeObserver loop/.test(msg) || (msg === 'Script error.' && !stack[0])) return null;
  return { msg: msg.slice(0, 200), stack };
}

export function reportError(e, where = '') {
  const d = describe(e);
  if (!d) return;
  show(`${where ? where + ': ' : ''}${d.msg}${d.stack[0] ? '\n   ' + d.stack.join(' | ') : ''}`);
  const key = d.msg + d.stack[0];
  if (sent.size >= 3 || sent.has(key) || quiet()) return;
  sent.add(key);
  post({ ...facts(where), msg: d.msg, stack: d.stack.join('\n') });
}

// The page before this one in this tab never said goodbye (no pagehide) while a run was kept: a phone reloading a page
// it dropped from memory. Best effort: the row says only that it happened, and which visit it was.
export function reportDied(visitId, was = '') {   // was: 'loading' when it never finished opening
  if (!quiet()) post({ ...facts('page died'), visit: visitId, msg: was ? 'page died while ' + was : 'page died' });
}

// The game can't go on: a calm card with what happened in a line, Reload, and the details to show for a screenshot
const SAYS = { loading: "Jelly Run couldn't finish loading.", graphics: "Jelly Run couldn't start the graphics.", frame: 'Jelly Run stopped drawing.' };
export function fatal(e, where = 'loading') {
  reportError(e, where);
  if (document.getElementById('jf-fatal')) return;
  const d = describe(e) || { msg: String(e), stack: [] };
  const card = document.createElement('div');
  card.id = 'jf-fatal';
  card.className = 'jf-keep';   // survives game mode's hide-the-apartment-UI rule
  card.setAttribute('role', 'alertdialog');
  card.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:100;width:min(340px,88vw);box-sizing:border-box;padding:20px;text-align:center;'
    + 'border-radius:16px;border:1px solid #b4ecff3d;background:var(--ui-panel,#0e1c32f5);color:var(--ui-ink,#f1fbff);font:15px/1.4 var(--ui-font-text,system-ui,sans-serif);box-shadow:0 12px 40px #0008';
  const line = document.createElement('p');
  line.textContent = (SAYS[where] || 'Something went wrong.') + ' Reloading usually fixes it.';
  line.style.cssText = 'margin:0 0 14px';
  const reload = document.createElement('button');
  reload.textContent = 'Reload';
  reload.style.cssText = 'display:block;width:100%;min-height:44px;border:0;border-radius:999px;background:var(--ui-mint,#7ef7df);color:var(--ui-deep,#07111f);font:700 16px var(--ui-font-text,system-ui,sans-serif);cursor:pointer';
  reload.onclick = () => (reload.disabled = true, reload.textContent = 'Reloading…', import('./fresh.js')).then((f) => f.freshReload(), () => location.reload());   // past the cache, so a press can't load the same stale files again
  const more = document.createElement('button');
  more.textContent = 'Show details';
  more.style.cssText = 'margin-top:10px;border:0;background:none;color:var(--ui-ink-dim,#a9c7da);font:14px var(--ui-font-text,system-ui,sans-serif);text-decoration:underline;cursor:pointer';
  const pre = document.createElement('pre');
  pre.hidden = true;
  pre.textContent = `${window.JF_BUILD || ''} ${where}\n${d.msg}\n${d.stack.join('\n')}`;
  pre.style.cssText = 'margin:10px 0 0;text-align:left;font:11px/1.4 ui-monospace,Menlo,monospace;white-space:pre-wrap;word-break:break-word;user-select:text;-webkit-user-select:text;max-height:30vh;overflow:auto';
  more.onclick = () => { pre.hidden = !pre.hidden; more.textContent = pre.hidden ? 'Show details' : 'Hide details'; };
  card.append(line, reload, more, pre);
  (document.body || document.documentElement).appendChild(card);
}

// Lets the browser give a lost context back (it won't unless the loss is preventDefault-ed).
// Once the game runs, gpu-recovery.js pauses it and rebuilds when that happens.
export function watchCanvas(canvas) {
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
}

if (window.JF_EARLY) window.JF_EARLY.done = true;   // index.html's own watch for a page whose code never starts stands down
addEventListener('error', (e) => reportError(e));
addEventListener('unhandledrejection', (e) => reportError(e, 'async'));
window._jfError = reportError;

// Open the page with #debug for a live readout. The counter ticks on a timer, so if the
// picture freezes but the counter keeps going, the page is alive and only drawing stopped.
// Also switchable from the pause menu (the Claude app can drop the #debug part of a link).
export function enableDebug() {
  if (debugOn) return;
  debugOn = true;
  let frames = 0, last = performance.now(), beats = 0;
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => raf((t) => { frames++; last = performance.now(); cb(t); });
  const box = document.createElement('div');
  box.className = 'jf-keep';
  box.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 92px);transform:translateX(-50%);z-index:99;'
    + 'background:#000a;color:#9f9;font:11px ui-monospace,Menlo,monospace;padding:3px 8px;border-radius:6px;pointer-events:none;white-space:nowrap';
  const attach = () => { if (!box.isConnected) document.body.appendChild(box); };
  if (document.body) attach(); else addEventListener('DOMContentLoaded', attach);
  setInterval(() => {
    beats++;
    const r = window.APT?.renderer;
    const since = Math.round(performance.now() - last), sound = window.pacing?.skips();
    box.textContent = `${window.JF_BUILD || ''} | up ${Math.round(performance.now() / 1000)}s | alive ${beats} | ${frames * 2} fps | last frame ${since} ms ago | dpr ${r ? r.getPixelRatio().toFixed(2) : '-'}`
      + ` | draws ${r ? r.info.render.calls : '-'} | depth ${r ? (r.capabilities.reversedDepthBuffer ? 'reversed' : r.capabilities.logarithmicDepthBuffer ? 'log' : 'normal') : '-'}`
      + (sound?.skips >= 0 ? ` | sound skips ${sound.skips} (${sound.skipMs} ms)` : '');   // Chrome only: a run from Dev tools logs nothing, so read it here
    box.style.color = since > 1000 ? '#f99' : '#9f9';
    frames = 0;
  }, 500);
}
if (location.hash.includes('debug')) enableDebug();
