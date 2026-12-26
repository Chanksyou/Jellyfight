// One small row per page load (POST api/visits): how far a visit got before Play, and the first move after it.
// It lives here, not in main.js, because main.js has not loaded yet during the wait this measures.
// Times are ms since the page began opening. Numbers and a few words only (the browser's main language tag, e.g. en-US): nothing typed, no location.
// It never throws, is never waited on and never delays loading.
import { IS_TOUCH } from './touch.js';

const STEPS = { ready: 1, play: 2, move: 3 };   // 0 is the page opening; the Worker's row only moves forward
const BEAT_MS = 400;                            // between the posts loading makes on its own (the Worker takes one per 300 ms)
const MAX_POSTS = 16;                           // a page flipping between hidden and shown must not flood

export class Visit {
  constructor(post = defaultPost, id) {
    this.post = post;
    this.id = id || Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(16).padStart(2, '0')).join('');
    this.step = 0;
    this.t = { open: Math.round(performance.now()) };
    this.facts = { build: window.JF_STAMP?.build || null, first: null, from: null, app: null, load: null };   // app: the in-app browser's name (set where it is known)
    this.upMs = 0; this.upAt = 0;   // time held upright under the sideways cover
    this.sent = 0; this.sentAt = 0;
    this.send();
  }

  // a step reached: the first time only
  mark(name) {
    const n = STEPS[name];
    if (!n || this.t[name] !== undefined) return;
    this.t[name] = Math.round(performance.now());
    this.step = Math.max(this.step, n);
    this.send();
  }

  // loading moved on: say so before the step's work blocks the page, so a page that freezes or dies there leaves its last step
  beat() { if (this.step === 0 && performance.now() - this.sentAt >= BEAT_MS) this.send(); }

  // something learned about this visit (build, first, load…); sent with the next post, never on its own
  set(facts) { Object.assign(this.facts, facts); }

  // the sideways cover went up or down (main.js `upright`)
  upright(on) {
    const now = performance.now();
    if (on && !this.upAt) this.upAt = now;
    else if (!on && this.upAt) { this.upMs += now - this.upAt; this.upAt = 0; }
  }

  // the page is hidden or going away: say where it got to
  leave() { this.send(); }

  body() {
    const last = window.JF_LOAD?.steps?.at?.(-1);
    return {
      id: this.id, device: IS_TOUCH ? 'phone' : 'desktop', lang: String(navigator.language || '').slice(0, 12), step: this.step, ...this.t, ...this.facts,
      ...(last ? { last: String(last[0]).slice(0, 40), lastF: last[1] } : {}),
      upright: Math.round(this.upMs + (this.upAt ? performance.now() - this.upAt : 0)),
    };
  }

  send() {
    if (this.sent >= MAX_POSTS) return;
    this.sent++; this.sentAt = performance.now();
    try { this.post(this.body()); } catch {}
  }
}

const defaultPost = (body) => {
  if (['story', 'stories', 'bench', 'arena'].some((k) => new URLSearchParams(location.search).has(k))) return;
  try { if (sessionStorage.getItem('jellyrun.dev')) return; } catch {}   // a dev tab (run.js DEV_KEY) is not a player
  fetch('api/visits', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => {});
};

export const visit = new Visit(defaultPost, window.JF_EARLY?.id);
// (a hidden phone page may never run a timer again, so the leave is sent at once, with keepalive)
document.addEventListener('visibilitychange', () => { if (document.hidden) visit.leave(); });
addEventListener('pagehide', () => visit.leave());
