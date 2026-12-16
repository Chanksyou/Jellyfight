import { api } from './portal.js';
// Compact act summaries only. Retry timers run only while an upload is pending.
const PREFIX = 'jellyrun.log:';
const MAX_PENDING = 32, MAX_AGE = 7 * 86400000, MAX_BYTES = 48000;
// A run's 'started' row waits this long unless another row comes first: the Worker takes one post a player every
// 5 s, and a hidden phone page never retries, so a leave in the first 30 s must be the run's first post. (A leave
// 30-35 s in is still refused; a page that dies in its first 30 s logs nothing until the player comes back.)
const START_HOLD = 30000;
const hidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';
export const finalOutcome = outcome => ['died', 'won', 'ended', 'next-act'].includes(outcome);

export class RunLog {
  constructor(id) {
    this.id = id;
    this.pending = new Map();
    this.retry = null;
    this.hold = null;   // a 'started' row waiting (START_HOLD)
    this.busy = false;
    this.delay = 5000;
    try {
      for (const key of Object.keys(localStorage).filter(k => k.startsWith(PREFIX + id + ':'))) {
        try { this.pending.set(key, JSON.parse(localStorage.getItem(key))); } catch { localStorage.removeItem(key); }
      }
    } catch {} // Storage can be unavailable; keep the queue in memory instead.
    this.trim();
  }

  remove(key) {
    this.pending.delete(key);
    try { localStorage.removeItem(key); } catch {}
  }

  trim() {
    const rows = [...this.pending].sort((a, b) => a[1]?.revision - b[1]?.revision);
    for (const [key, row] of rows) if (!row || !Number.isSafeInteger(row.revision) || row.revision < Date.now() - MAX_AGE) this.remove(key);
    // shortcut: retain at most 32 pending acts for seven days; longer offline histories are dropped.
    while (this.pending.size > MAX_PENDING) this.remove([...this.pending].sort((a, b) => a[1].revision - b[1].revision)[0][0]);
  }

  save(row) {
    const key = `${PREFIX}${this.id}:${row.run}:${row.act}`;
    let old = this.pending.get(key);
    try {
      const stored = JSON.parse(localStorage.getItem(key));
      if (stored && (!old || finalOutcome(stored.outcome) && !finalOutcome(old.outcome)
        || finalOutcome(stored.outcome) === finalOutcome(old.outcome) && stored.revision > old.revision)) old = stored;
    } catch {}
    if (old && (finalOutcome(old.outcome) && !finalOutcome(row.outcome)
      || finalOutcome(old.outcome) === finalOutcome(row.outcome) && old.revision >= row.revision)) {
      this.pending.set(key, old);
      void this.flush();
      return;
    }
    if (new TextEncoder().encode(JSON.stringify(row)).length > 40000) return;
    this.pending.set(key, row);
    try { localStorage.setItem(key, JSON.stringify(row)); } catch {}
    this.trim();
    clearTimeout(this.hold); this.hold = null;
    if (row.outcome === 'started' && !hidden()) { this.hold = setTimeout(() => { this.hold = null; void this.flush(); }, START_HOLD); return; }
    void this.flush(hidden());
  }

  // leaving: the page is hidden or closing, so send now even while another upload is in flight or waiting
  // to retry: a hidden phone page may never run its timers again (a player who left seconds into a run
  // stayed 'started' in the log). The server keeps the highest revision, so overlap is safe.
  async flush(leaving = false) {
    if (!this.pending.size || !leaving && (this.busy || this.retry)) return;
    this.trim();
    const entries = [];
    for (const entry of this.pending) {
      const rows = [...entries.map(([, row]) => row), entry[1]];
      if (rows.length > 8 || new TextEncoder().encode(JSON.stringify({ id: this.id, rows })).length > MAX_BYTES) break;
      entries.push(entry);
    }
    if (!entries.length) return;
    if (!leaving) this.busy = true;
    try {
      const response = await fetch(api('api/runs'), { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: this.id, rows: entries.map(([, row]) => row) }), signal: AbortSignal.timeout(15000) });
      const data = await response.json();
      if (!response.ok || !data.saved) throw new Error('Run log unavailable');
      for (const [key, row] of entries) {
        if (this.pending.get(key) === row) this.pending.delete(key);
        // Another checkpoint or tab may have saved a newer revision while this request was in flight.
        try { if (localStorage.getItem(key) === JSON.stringify(row)) localStorage.removeItem(key); } catch {}
      }
      if (!leaving) this.delay = 5000;
    } catch {
      if (!leaving) this.delay = Math.min(this.delay * 2, 300000);
    } finally {
      if (!leaving) this.busy = false;
      // (a refused leave tries again too, on a page that still runs timers)
      if (this.pending.size && !this.busy && !this.retry) this.retry = setTimeout(() => { this.retry = null; void this.flush(); }, this.delay + Math.random() * 1000);
    }
  }
}
