// How the Tanglecrown's body lies (src/tanglecrown.js drives it): the path its front has taken, and how its loops rest on
// each other, on its old skin and against the taproot, so that no part of it is ever inside another.
//
//   Trail    the path. Its front lays points along the floor (or round the taproot) and the body flows through them, always
//            its own length. A kink too tight for so thick a body eases out by itself (`ease`), most of it while that stretch
//            is still under the raised neck; a ring can be drawn tight (`tighten`), and pulls the rest of the body in after it.
//   over     where two stretches cross, the one nearer the head goes over the other, with a long low rise and fall to either
//            side, as a snake's does; the taproot is kept out of it (`hug`).
import { tapR } from './jungle-hollow.js';

const { hypot, max, min, sqrt, abs, cos, PI, floor } = Math;
const STEP = 0.01;                                         // m between the points of the path as they are laid
const REACH = 8, TIGHT = 0.21;                             // points to either side a bend is measured over; its smallest radius (m), about twice as wide as the body is thick
const CLEAR = tapR(0.08) + 0.09;                           // how far from the taproot's middle the path keeps on the floor: its body lies against it
const RISE = 0.40;                                         // m of it to either side of a crossing that rise to it
const smooth = (a, b, v) => { const k = max(0, min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

export class Trail {
  // body: m of it the body lies on; long: m of it to keep (easing and drawing a ring tight use it up from behind)
  constructor(body, long) {
    this.body = body;
    this.keep = Math.ceil(long / STEP); this.p = new Float32Array(this.keep * 3); this.head = 0; this.n = 0;
    this.arc = new Float32Array(this.keep); this.gone = 0;   // m from the lead back to each point (0 the newest), and m it has gone since the start
    this.long = long; this.spare = new Float32Array(this.keep * 3);
    this.lead = null; this.hint = 1;
  }
  at(i) { return (((this.head - i) % this.keep) + this.keep) % this.keep * 3; }   // where point i back from the newest is kept
  push(x, y, z) { this.head = (this.head + 1) % this.keep; this.n = min(this.keep, this.n + 1); this.gone += STEP; const k = this.head * 3; this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z; }
  // the newest `s` m of it taken up again
  cut(s) { const i = Math.ceil(this.index(s)); this.gone -= s; this.head = this.at(i) / 3; this.n -= i; }
  // from `s` m back on it runs along `q` instead (x, y, z of each point)
  relay(s, q) {
    const p = this.p; this.n = Math.ceil(this.index(s));
    for (let i = 0; i < q.length; i += 3) for (; this.n < this.keep;) {
      const a = this.at(this.n - 1), dx = q[i] - p[a], dy = q[i + 1] - p[a + 1], dz = q[i + 2] - p[a + 2], d = sqrt(dx * dx + dy * dy + dz * dz); if (d < STEP) break;
      const k = this.at(this.n++); p[k] = p[a] + dx / d * STEP; p[k + 1] = p[a + 1] + dy / d * STEP; p[k + 2] = p[a + 2] + dz / d * STEP;
    }
    this.lay(this.lead);
  }
  // begun anew somewhere else (all of the body is out of sight)
  restart() { this.n = 0; this.arc[0] = 0; }
  // its front has moved to L: points are laid up to it, and the whole path measured
  lay(L) {
    const p = this.p; this.lead = L;
    for (let guard = 0; guard < 400; guard++) {
      const k = this.head * 3, dx = L.x - p[k], dy = L.y - p[k + 1], dz = L.z - p[k + 2], d = sqrt(dx * dx + dy * dy + dz * dz); if (d < STEP) break;
      this.push(p[k] + dx / d * STEP, p[k + 1] + dy / d * STEP, p[k + 2] + dz / d * STEP);
    }
    this.measure(); if (this.n === this.keep && this.arc[this.n - 1] < this.long * 0.85) this.space();
    // never shorter than the body: its far end goes straight on
    while (this.n < this.keep && this.n > 9 && this.arc[this.n - 1] < this.body) { const n = this.n++, k = this.at(n), a = this.at(n - 1), b = this.at(n - 9), l = STEP / max(1e-6, this.arc[n - 1] - this.arc[n - 9]); for (let c = 0; c < 3; c++) p[k + c] = p[a + c] + (p[a + c] - p[b + c]) * l; this.arc[n] = this.arc[n - 1] + STEP; }
  }
  // its points put STEP apart again (they draw together where it eases)
  space() {
    const A = this.arc, q = this.spare; let n = 0;
    for (let i = 1, s = A[0]; i < this.n; i++) for (; s <= A[i] && n < this.keep; s += STEP, n++) { const w = (s - A[i - 1]) / max(1e-6, A[i] - A[i - 1]), a = this.at(i - 1), b = this.at(i); for (let c = 0; c < 3; c++) q[n * 3 + c] = this.p[a + c] + (this.p[b + c] - this.p[a + c]) * w; }
    this.n = n; this.head = n - 1; for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) this.p[(n - 1 - i) * 3 + c] = q[i * 3 + c];
    this.measure();
  }
  measure() {
    const p = this.p, A = this.arc, L = this.lead; let x = L.x, y = L.y, z = L.z, s = 0; this.hint = 1;
    for (let i = 0; i < this.n; i++) { const k = this.at(i); s += hypot(p[k] - x, p[k + 1] - y, p[k + 2] - z); A[i] = s; x = p[k]; y = p[k + 1]; z = p[k + 2]; }
  }
  // which point lies `s` m back (a fraction between two)
  index(s) {
    const A = this.arc, last = this.n - 1; let i = min(last, max(1, this.hint)); if (A[i - 1] > s) { let a = 0, b = i; while (b - a > 1) { const m = (a + b) >> 1; if (A[m] > s) b = m; else a = m; } i = max(1, b); }
    while (i < last && A[i] < s) i++; this.hint = i;
    return i - 1 + max(0, min(1, (s - A[i - 1]) / max(1e-6, A[i] - A[i - 1])));
  }
  // the place `s` m back along it
  along(s, out) {
    const p = this.p, L = this.lead; if (s < this.arc[0]) { const k = this.at(0), w = s / max(1e-6, this.arc[0]); return out.set(L.x + (p[k] - L.x) * w, L.y + (p[k + 1] - L.y) * w, L.z + (p[k + 2] - L.z) * w); }
    const f = this.index(s), i = min(this.n - 2, floor(f)), w = f - i, a = this.at(i), b = this.at(i + 1);
    return out.set(p[a] + (p[b] - p[a]) * w, p[a + 1] + (p[b + 1] - p[a + 1]) * w, p[a + 2] + (p[b + 2] - p[a + 2]) * w);
  }
  // bends tighter than its body can take open out, clear of the taproot (its middle at C, standing on `y0`); and its points spread evenly along it again
  ease(rounds, C, y0) {
    const p = this.p, A = this.arc, end = min(this.n - 1, Math.ceil(this.index(this.body)) + REACH);
    for (let r = 0; r < rounds; r++) for (let i = 1; i < end; i++) {
      const h = min(r & 1 ? REACH >> 1 : REACH, i, this.n - 1 - i), k = this.at(i), a = this.at(i - h), b = this.at(i + h), half = (A[i + h] - A[i - h]) / 2, most = half * half / (2 * TIGHT);
      const dx = (p[a] + p[b]) / 2 - p[k], dy = (p[a + 1] + p[b + 1]) / 2 - p[k + 1], dz = (p[a + 2] + p[b + 2]) / 2 - p[k + 2];
      const tx = p[b] - p[a], ty = p[b + 1] - p[a + 1], tz = p[b + 2] - p[a + 2], t = (dx * tx + dy * ty + dz * tz) / (tx * tx + ty * ty + tz * tz + 1e-9), ux = dx - tx * t, uy = dy - ty * t, uz = dz - tz * t;   // (along it, and across it)
      const d = sqrt(ux * ux + uy * uy + uz * uz), f = d > most ? 0.6 * (d - most) / d : 0, g = 0.5 * max(-0.4, min(0.4, t));
      p[k] += ux * f + tx * g; p[k + 1] += uy * f + ty * g; p[k + 2] += uz * f + tz * g;
      if (abs(p[k + 1] - y0) < 0.05) { const x = p[k] - C.x, z = p[k + 2] - C.z, o = hypot(x, z) || 1e-6, c = CLEAR * smooth(0.1, 0.5, A[i]); if (o < c) { p[k] = C.x + x / o * c; p[k + 2] = C.z + z / o * c; } }   // (not its newest part: pushed off the lead, it would be laid again and again, and heap up there)
    }
    this.measure();
  }
  // all of it turned round c by `a`
  turn(c, a) { const p = this.p, s = Math.sin(a), k = cos(a); for (let i = 0; i < this.n; i++) { const o = this.at(i), x = p[o] - c.x, z = p[o + 2] - c.z; p[o] = c.x + x * k + z * s; p[o + 2] = c.z + z * k - x * s; } }
  // the newest `long` m of it drawn in toward c by `f`
  tighten(c, f, long) { const p = this.p; for (let i = 0; i < this.n && this.arc[i] < long; i++) { const k = this.at(i), w = 1 + (f - 1) * smooth(long, long - 0.4, this.arc[i]); p[k] = c.x + (p[k] - c.x) * w; p[k + 2] = c.z + (p[k + 2] - c.z) * w; } }
}

// P: n points (x, y, z), r: their radii, seg: m between them, neck: from which point on,
// foot: where its raised tail begins (n: it isn't raised).
// Every point is lifted till it rests on whatever it crosses; `own` gets how high each lay before, `lift` how far it went up.
// air: 1 for each point left as it lies (it goes in or out of the ground there). old: its old skin (x, y, z, radius each), and `inside`: from which point on it still lies in that skin
export function over(P, r, n, seg, neck, foot, lift, own, old = null, inside = n, air = NONE) {
  Q.air = air;
  Q.P = P; Q.r = r; Q.n = n; Q.neck = neck; Q.lift = lift; Q.own = own; Q.wide = Math.ceil(RISE / seg); Q.seg = seg; Q.span = min(foot, n); Q.old = old; Q.inside = inside;
  lift.fill(0); for (let i = 0; i < n; i++) own[i] = P[i * 3 + 1];
  const span = Q.span; sweep();
  // a loop wound up round the taproot is pushed up by what passes under it, and what lies on that goes up again
  let pushed = false;
  for (let i = neck; i < span; i++) {
    let up = lift[i]; if (!Q.air[i]) for (let j = neck; j < i - 14; j++) if (wound(i, j)) up = max(up, need(i, P[j * 3], own[j] + lift[j], P[j * 3 + 2], r[i] + r[j], 9));
    if (up > lift[i]) { raise(i, up); pushed = true; }
  }
  if (pushed) sweep();
  // the raised tail goes over everything else, and what lies on its foot goes up with it
  if (span < n) {
    for (let i = span; i < n; i++) {
      let up = lift[i]; for (let j = 0; j < i - 5; j++) if (j < span || i - j > 14) up = max(up, need(i, P[j * 3], P[j * 3 + 1] + lift[j], P[j * 3 + 2], r[i] + r[j], lift[j]));
      if (up > lift[i]) raise(i, up);
    }
    sweep();
  }
  for (let i = 0; i < n; i++) P[i * 3 + 1] += lift[i];
}
const NONE = new Uint8Array(512), Q = {};                                              // what `over` is working on, for its parts below (nothing is made anew each frame)
// how far point i must go up to clear a stretch at (x, z), `y` high (`up` of it because it is lifted itself), both R thick together
function need(i, x, y, z, R, up) {
  const dx = Q.P[i * 3] - x, dz = Q.P[i * 3 + 2] - z, d2 = dx * dx + dz * dz; if (d2 >= R * R) return 0;
  const h = sqrt(R * R - d2), dy = Q.own[i] - y; return dy >= h || dy + up < -h ? 0 : h - dy;   // (it passes under one that is well above it)
}
// point i goes up by `up`, and so, less and less, does what is to either side of it
function raise(i, up) { const { lift, own, wide } = Q; for (let k = max(Q.neck, i - wide); k <= min(Q.n - 1, i + wide); k++) { if (Q.air[k]) continue; const w = cos(PI / 2 * abs(k - i) / (wide + 1)); lift[k] = max(lift[k], up * w * w - max(0, own[k] - own[i])); } }
// j is up on the taproot, and i passes under it: settled by the path alone, so it never changes its mind
function wound(j, i) { const { own, r } = Q; return own[j] - r[j] * 0.92 - own[i] + r[i] * 0.92 > 0.08; }
// from the tail up to the head: each over all that lies behind it
function sweep() {
  const { P, r, lift, old, span, seg } = Q;
  for (let i = span - 1; i >= Q.neck; i--) {
    let up = lift[i];
    if (!Q.air[i]) for (let j = i + Math.ceil(r[i] * 3.6 / seg) + 1; j < span; j++) if (!wound(j, i) && !(Q.air[j] && j - i < 24)) up = max(up, need(i, P[j * 3], P[j * 3 + 1] + lift[j], P[j * 3 + 2], r[i] + r[j], lift[j]));
    if (old && i < Q.inside) for (let j = 0; j < old.length; j += 8) up = max(up, need(i, old[j], old[j + 1], old[j + 2], r[i] + old[j + 3], 0));
    if (up > lift[i]) raise(i, up);
  }
}

// the taproot (its middle at C, standing on `y0`): a point `r` thick is kept out of it, and one wound round it up off the floor lies close against it
export function hug(P, i, r, C, y0, cling = 1) {
  const dx = P[i * 3] - C.x, dz = P[i * 3 + 2] - C.z, d = hypot(dx, dz) || 1e-6, y = P[i * 3 + 1] - y0, want = tapR(y) + r, on = d < want + 0.09 ? smooth(0.16, 0.30, y) * cling : 0, to = d < want ? want : d + (want - d) * on;
  P[i * 3] = C.x + dx / d * to; P[i * 3 + 2] = C.z + dz / d * to;
}
