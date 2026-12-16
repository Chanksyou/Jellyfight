// The bugs' floor map and climb map (bug-nav.js, bug-climb.js) kept in IndexedDB between visits:
// marking them at load costs seconds on a phone, and for the same room, code and furniture the
// answer is the same. One entry per act; its key says what it was made from (mapKey): the code
// (mapCode: the whole text of the modules that mark it and of the body sweep, the vendored BVH,
// three.js's version), the levels, and every collider the body sweep can touch (its triangles,
// transform and whether it is shown). Not the game's BUILD: a deploy that leaves all of that alone
// keeps the stored map. Anything else changing means a new key, so a stale map never loads. Any
// trouble with the storage or the code's text (missing, blocked, slow) is a miss: the map is marked as before.
import * as THREE from 'three';

const DB = 'jelly-nav', TABLE = 'maps', SLOW = 1500;   // ms: slower than this is a miss

const SCRATCH = new Float64Array(16);   // (nums of up to 16 numbers: a collider's matrices, hashed with no new array)

// FNV-1a over 32-bit words in two lanes (64 bits all told: a change that cancels in one rarely does in both)
class Hash {
  constructor() { this.a = 0x811c9dc5; this.b = 0x9747b28c; }
  word(w) { this.a = Math.imul(this.a ^ w, 0x01000193); this.b = Math.imul(this.b ^ w, 0x85ebca6b); }
  words(u32) { for (let i = 0; i < u32.length; i++) this.word(u32[i]); }
  bytes(t) {
    if (t.byteOffset & 3) t = t.slice();   // (a 32-bit view needs a 4-byte start)
    const n = t.byteLength >> 2, u = new Uint8Array(t.buffer, t.byteOffset, t.byteLength);
    this.words(new Uint32Array(t.buffer, t.byteOffset, n));
    for (let i = n * 4; i < u.length; i++) this.word(u[i]);
  }
  text(s) { for (let i = 0; i < s.length; i++) this.word(s.charCodeAt(i)); }
  nums(list) { const f = list.length <= 16 ? SCRATCH : new Float64Array(list.length); for (let i = 0; i < list.length; i++) f[i] = list[i]; this.bytes(list.length <= 16 ? f.subarray(0, list.length) : f); }
  done() { return (this.a >>> 0).toString(16).padStart(8, '0') + (this.b >>> 0).toString(16).padStart(8, '0'); }
}

// The code's part of the key: every function, helper and constant in these files, so a change anywhere in them re-marks
export const SOURCES = ['./bug-nav.js', './bug-climb.js', './collision.js', '../vendor/three-mesh-bvh.module.js'].map((f) => new URL(f, import.meta.url).href);
export function codeKey(texts) {
  const h = new Hash();
  h.text(THREE.REVISION + (document.querySelector('script[type=importmap]')?.textContent || ''));   // (the import map names three.js's exact version)
  for (const t of texts) { h.word(t.length); h.text(t); }
  return h.done();
}
// read once, from the HTTP cache the page loaded the modules through (navStore starts it early); null if it can't be
let code = null;
export const mapCode = () => code || (code = Promise.all(SOURCES.map((f) => fetch(f, { cache: 'force-cache' })
  .then((r) => r.ok ? r.text() : Promise.reject(new Error(r.status))))).then(codeKey).catch(() => null));

// `code`: mapCode's answer
export function mapKey(nav, code) {
  const h = new Hash(), W = nav.world;
  h.text(code);
  for (const L of nav.levels) { h.nums([L.y, L.x0, L.z0, L.nx, L.nz, L.top]); h.bytes(L.region); }
  const geometry = new Map();   // a geometry shared by many meshes is read once
  for (let i = 0; i < W.colliders.length; i++) {
    const m = W.colliders[i], g = m.geometry;
    let id = geometry.get(g);
    if (id === undefined) {
      const p = g.attributes.position, gh = new Hash();
      gh.nums([p.count, p.itemSize, p.normalized ? 1 : 0, g.index ? g.index.count : -1]);
      gh.bytes(p.array);
      if (g.index) gh.bytes(g.index.array);
      geometry.set(g, id = gh.done());
    }
    h.text(id);
    h.nums(m.matrixWorld.elements); h.nums(W.sweepBounds[i].matrix.elements);
    let shown = 1;
    for (let o = m; o; o = o.parent) if (!o.visible) shown = 0;
    h.word(shown);
  }
  return h.done();
}

const openDb = () => new Promise((resolve, reject) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(TABLE);
  r.onsuccess = () => resolve(r.result);
  r.onerror = r.onblocked = () => reject(r.error || new Error('blocked'));
});
const request = (db, mode, work) => new Promise((resolve, reject) => {
  const t = db.transaction(TABLE, mode), r = work(t.objectStore(TABLE));
  t.oncomplete = () => resolve(r.result);
  t.onerror = t.onabort = () => reject(t.error);
});
const within = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), SLOW))]);
// a database that opens after the wait is over is closed at once, never left open
const openWithin = () => {
  const p = openDb();
  return within(p).catch((e) => { p.then((db) => db.close(), () => {}); throw e; });
};

// The storage for one act: load(key) gives the saved arrays when the saved key is this one (else null; the key may be a promise, so the read needn't wait for it), save(key, arrays) replaces them
export function navStore(act) {
  const name = 'act' + act;
  void mapCode();
  return {
    async load(key) {
      try {
        const db = await openWithin();
        try {
          const got = await within(request(db, 'readonly', (s) => s.get(name)));
          key = await key;
          return !!key && got && got.key === key && Array.isArray(got.arrays) ? got.arrays : null;
        } finally { db.close(); }
      } catch { return null; }
    },
    async save(key, arrays) {
      try {
        const db = await openWithin();
        try { await within(request(db, 'readwrite', (s) => s.put({ key, arrays }, name))); } finally { db.close(); }
        return true;
      } catch { return false; }
    },
  };
}
