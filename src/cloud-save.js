// Cloud save: this browser's progress backed up on the game's own site (worker/index.js POST api/cloud)
// under a restore code only the player holds. There are no accounts: the code is the key. Settings
// shows it; typing it on a wiped or new device merges that backup into what the device already has.
//
// Merging never loses progress on either side: lists and the Treasure book join, counters keep the
// higher, the best score keeps the better run, and Pearls keep the most ever earned less what either
// side bought. Plain choices (name, look, settings) take one side whole: this device's when it backs
// up, the backup's when the player restores it.
//
// The server also remembers the code in a cookie only it can read (worker/index.js), because Safari deletes
// everything a script stored after 7 days without a visit, the code included. A browser with no code asks
// first (rememberSave, before the game reads its save) and gets its backup back.
//
// The server keeps only the save and a hash of the code, and never trusts the save for anything:
// scores and Achievements are still checked on their own (the run log), so a cloud save can't forge
// more than editing this browser's storage already could.
import { moves, BACKUP_KEY, PICK_KEY, progressCode } from './move-progress.js';
import { joinDeaths } from './deaths.js';

export const CODE_KEY = 'jellyrun.cloud';   // travels in a Move progress code, so Safari and the home-screen app share one backup
const API = 'api/cloud';
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';   // Crockford: no I, L, O or U to misread
export const MAX_SAVE = 64000;                    // characters of JSON; a long-played save is a few KB
// what a backup holds: what a Move progress code carries, less its own code and unsent run logs
export const backs = (k) => moves(k) && k !== CODE_KEY && !k.startsWith('jellyrun.log:');

// a typed code as the server knows it: 16 characters, misreadable letters mapped, dashes and spaces dropped
export function cleanCode(s) {
  const c = String(s ?? '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1').replace(/U/g, 'V');
  return c.length === 16 && [...c].every((ch) => ABC.includes(ch)) ? c : null;
}
export const showCode = (c) => c.match(/.{4}/g).join('-');
export function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((b) => ABC[b & 31]).join('');   // 80 random bits
}
export function codeOf(store = localStorage) {
  let c = cleanCode(store.getItem(CODE_KEY));
  if (!c) { c = newCode(); store.setItem(CODE_KEY, c); }
  return c;
}

export function saveOf(store = localStorage) {
  const save = {};
  for (let i = 0; i < store.length; i++) { const k = store.key(i); if (backs(k)) save[k] = store.getItem(k); }
  return save;
}

// --- merging: `mine` wins plain choices; nothing either side earned is dropped
const WHOLE = new Set(['jellyrun.look.v2', 'jellyrun.favJellies', 'jellyrun.depthSet']);   // one choice, never mixed (depthSet: each jelly type's Deep End choice, depth.js)
const parse = (v) => { try { return JSON.parse(v); } catch { return undefined; } };
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
// cost: what a bought shop look ('key:id') cost (cosmetics.js price; passed in so the Worker needn't load the game)
const spentOn = (bought, cost) => bought.reduce((n, k) => n + (cost(String(k)) || 0), 0);
function joinValue(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) { const seen = new Set(a.map((x) => JSON.stringify(x))); return [...a, ...b.filter((x) => !seen.has(JSON.stringify(x)))]; }
  if (isObj(a) && isObj(b)) { const o = { ...b, ...a }; for (const k of Object.keys(a)) if (k in b) o[k] = joinValue(a[k], b[k]); return o; }
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  if (typeof a === 'boolean' && typeof b === 'boolean') return a || b;
  return a;
}
const refunds = {'pattern:rings':100,'pattern:stripes':100,'pattern:freckles':100,'arms:curly':60,'tentacles:curly':100};
export function refundStarters(b) {
  let credit = 0;
  if (!Array.isArray(b.bought)) return 0;
  for (const [item, value] of Object.entries(refunds)) {
    if (b.bought.includes(item) && !b.bought.includes('returned:' + item)) {
      credit += value; b.bought.push('returned:' + item);
    }
  }
  b.pearls = Math.max(0, b.pearls | 0) + credit;
  return credit;
}
function joinKey(k, a, b, cost) {
  if (WHOLE.has(k) || k.startsWith('jellyrun.outfit.')) return a;
  if (k === 'jellyrun.encoreHints') return [...new Set([...a.split(','), ...b.split(',')])].filter(Boolean).join(',');
  const x = parse(a), y = parse(b);
  if (k === 'jellyrun.best') return ((y?.score ?? -1) > (x?.score ?? -1)) ? b : a;
  if (k === 'jellyrun.jellyHistory' && Array.isArray(x) && Array.isArray(y)) {
    const unique = new Map();
    for (const entry of [...x,...y]) {
      if (typeof entry?.name !== 'string') continue;
      if (!unique.has(entry.name) || unique.get(entry.name).runs < entry.runs) unique.set(entry.name, entry);
    }
    return JSON.stringify([...unique.values()].slice(0,16));
  }
  if (k === 'jellyrun.pearls' && isObj(x) && isObj(y)) {
    refundStarters(x); refundStarters(y);
    const ba = Array.isArray(x.bought) ? x.bought : [], bb = Array.isArray(y.bought) ? y.bought : [];
    const bought = [...new Set([...ba, ...bb])];
    const earned = Math.max((x.pearls | 0) + spentOn(ba, cost), (y.pearls | 0) + spentOn(bb, cost));   // the most either side ever had
    return JSON.stringify({ ...y, ...x, pearls: Math.max(0, earned - spentOn(bought, cost)), bought });
  }
  if (k === 'jellyrun.encore' && isObj(x) && isObj(y)) {   // (encore-memory.js: the most wins, but each jelly type's best is the fastest)
    const o = joinValue(x, y);
    for (const t of Object.keys(o.types || {})) {
      const bs = [x.types?.[t]?.best, y.types?.[t]?.best].filter(Number.isFinite); if (bs.length) o.types[t].best = Math.min(...bs);
      const ss = [x.types?.[t]?.stub, y.types?.[t]?.stub].filter((s) => Number.isFinite(s?.secs)); if (ss.length) o.types[t].stub = ss.reduce((a, b) => (b.secs < a.secs ? b : a));   // (its Ticket stub: the faster win)
      if (x.types?.[t]?.gold || y.types?.[t]?.gold) o.types[t].gold = true;
    }
    return JSON.stringify(o);
  }
  if (k === 'jellyrun.deaths' && isObj(x) && isObj(y)) return JSON.stringify(joinDeaths(x, y));
  if ((k === 'jellyrun.act1deaths' || k === 'jellyrun.homes') && typeof x === 'number' && typeof y === 'number') return String(Math.max(x, y));
  if (isObj(x) && isObj(y) || Array.isArray(x) && Array.isArray(y)) return JSON.stringify(joinValue(x, y));   // Treasure book, Achievements, feats
  return a;
}
export function mergeSaves(mine, theirs, cost = () => 0) {
  const out = { ...theirs, ...mine };
  for (const k of Object.keys(mine)) if (k in theirs && mine[k] !== theirs[k]) out[k] = joinKey(k, mine[k], theirs[k], cost);
  return out;
}
// writes what differs; true when anything changed
export function applySave(save, store = localStorage) {
  let changed = false;
  for (const [k, v] of Object.entries(save)) if (backs(k) && typeof v === 'string' && store.getItem(k) !== v) { store.setItem(k, v); changed = true; }
  return changed;
}
const same = (a, b) => JSON.stringify(Object.entries(a).sort()) === JSON.stringify(Object.entries(b || {}).sort());

// --- talking to the Worker: pull { save, rev }, push { save, rev } (409 hands back the newer backup)
export class CloudSave {
  constructor(store = localStorage, send = (body, keepalive) => fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), keepalive, cache: 'no-store' }), cost = () => 0) {
    this.store = store; this.send = send; this.cost = cost;
    this.rev = null;          // the backup's revision as last seen; null until this page has pulled it
    this.sent = null;         // the save as last backed up
    this.at = 0;              // when it was
    this.state = 'idle';      // 'idle' | 'ok' | 'offline' | 'busy'
    this.busy = null;
    this.mayJoin = () => true;   // may a remembered backup join this page's save now? (main.js: not mid-run)
    this.joined = false;         // it did, and brought something: the page should load again to use it
  }
  get code() { return codeOf(this.store); }
  async call(body, keepalive = false) {
    const r = await this.send(body, keepalive);
    if (!(r.headers.get('content-type') || '').includes('json')) throw new Error('away');   // a plain file server (or the claude.ai copy): no Worker
    return { status: r.status, data: await r.json() };
  }
  // pull once, merge it in, push what the backup lacks; a stale push merges the newer backup and goes again
  sync() { return (this.busy ||= this.syncNow().finally(() => { this.busy = null; })); }
  async syncNow() {
    let code = this.code, switched = false;
    try {
      let cloud = null;
      if (this.rev === null) {
        const pick = this.store.getItem(PICK_KEY), typed = pick === code || pick === '*';   // the player chose this code: the server's cookie follows it
        const { status, data } = await this.call(typed ? { code, typed } : { code });
        if (status !== 200) throw new Error(data.why);
        if (data.remembered && cleanCode(data.code)) {   // this browser remembers another backup (the read before loading was missed): join it, back up there
          if (!this.mayJoin()) throw new Error('later');
          code = cleanCode(data.code); this.store.setItem(CODE_KEY, code); switched = true;
        }
        if (typed && data.save) this.store.removeItem(PICK_KEY);   // (a chosen code with no backup yet: its first backup moves the cookie)
        cloud = data.save; this.rev = data.rev;
      }
      for (let tries = 0; tries < 3; tries++) {
        const save = cloud ? mergeSaves(saveOf(this.store), cloud, this.cost) : saveOf(this.store);
        if (applySave(save, this.store) && switched) this.joined = true;
        if (same(save, this.sent) || same(save, cloud)) { this.sent = save; this.at = Date.now(); this.state = 'ok'; return true; }
        const pick = this.store.getItem(PICK_KEY), typed = pick === code || pick === '*';
        const { status, data } = await this.call(typed ? { code, save, rev: this.rev, typed } : { code, save, rev: this.rev });
        if (status === 200) { if (typed) this.store.removeItem(PICK_KEY); this.rev = data.rev; this.sent = save; this.at = Date.now(); this.state = 'ok'; return true; }
        if (status !== 409) throw new Error(data.why);
        cloud = data.save; this.rev = data.rev;   // another device backed up first: take its progress too
      }
      throw new Error('stale');
    } catch (e) { this.state = { away: 'away', later: 'idle' }[e.message] || 'offline'; return false; }
  }
  // the page is going away: back up what changed since, without waiting (only once this page has merged the backup)
  flush() {
    if (this.rev === null || this.busy) return;
    const save = saveOf(this.store);
    if (same(save, this.sent)) return;
    try { void this.call({ code: this.code, save, rev: this.rev }, true).then(({ status, data }) => { if (status === 200) { this.rev = data.rev; this.sent = save; } }, () => {}); } catch {}
  }
  // take the backup under a typed code: what it holds joins what is here (its choices win), the old save
  // is kept for Undo last code (move-progress.js), and this device backs up to that code from now on
  async restore(typed) {
    const code = cleanCode(typed);
    if (!code) throw new Error('A restore code has 16 letters and numbers');
    let got;
    try { got = await this.call({ code, typed: true }); } catch (e) { throw new Error(e.message === 'away' ? 'Restore works on jellyrun.org' : 'Can\'t reach the backup: try again online'); }
    if (got.status === 429) throw new Error('Too quick: wait a moment and try again');
    if (got.status !== 200) throw new Error('Can\'t reach the backup: try again later');
    if (!got.data.save) throw new Error('No backup has that code');
    const mine = saveOf(this.store);
    if (Object.keys(mine).length) this.store.setItem(BACKUP_KEY, progressCode(this.store));
    applySave(mergeSaves(got.data.save, mine, this.cost), this.store);
    this.store.setItem(CODE_KEY, code);
    this.rev = got.data.rev; this.sent = got.data.save;
    await this.sync();
    return code;
  }
}

// At load, before the game reads its save: a browser with no restore code (a new one, or one Safari wiped)
// asks which backup the server's cookie remembers, and joins it in, the backup's choices winning as with a
// typed restore. True when one came back (`welcome.back`: the title says so once). Never throws; gives up
// after `wait` ms; nothing happens where there's no Worker or no cookie.
export const welcome = { back: false };
export async function rememberSave(store, send = (body, signal) => fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store', signal }), wait = 4000) {
  let timer = 0;
  try {
    store ??= localStorage;   // (inside: reading it throws where storage is blocked)
    if (cleanCode(store.getItem(CODE_KEY))) return false;
    const stop = new AbortController();
    timer = setTimeout(() => stop.abort(), wait);
    const r = await send({ remembered: true }, stop.signal);
    if (r.status !== 200 || !(r.headers.get('content-type') || '').includes('json')) return false;
    const data = await r.json(), code = cleanCode(data?.code);
    if (!code || !data.save || typeof data.save !== 'object') return false;
    applySave(mergeSaves(data.save, saveOf(store)), store);
    store.setItem(CODE_KEY, code);
    return (welcome.back = true);
  } catch { return false; } finally { clearTimeout(timer); }
}

// ask the browser not to clear this site's storage when space runs low (Safari's 7-day rule doesn't apply
// to a home-screen app; Chrome grants it to sites a player uses). Only once there's progress worth keeping.
export async function keepStorage(store = localStorage) {
  try {
    if (!store.getItem('jellyrun.played') && !store.getItem('jellyrun.best')) return false;
    if (await navigator.storage?.persisted?.()) return true;
    return !!(await navigator.storage?.persist?.());
  } catch { return false; }
}
