// The healed Saltwright's days (src/saltwright.js hands over here once it's well): a mason with nothing left to shut. It
// wanders its high ground in little runs and stops, as a mantis shrimp does, and wherever it settles it does something
// else: taps along a crack, listens with its feelers down, and lets the light out along it; sits up and cleans its eyes;
// opens its painted arms, slowly, for nobody; looks about with each eye going its own way; sweeps the plates with its
// tail; folds in half to see to that; stretches; pats out a wet place and sits in it. Come up to it after a while and
// both eyes stop on you, its feelers come out, and it knocks once. Nothing runs on a loop: what comes next, where, how
// long and how often is rolled anew each time, never the last two again, and it always walks somewhere else first.
//
// A new thing for it to do is one entry in ACTS: `odds`, and a `make(b)` that rolls its `secs`, its `keys` (as in
// saltwright.js) and what happens when (`cues`: [time, do]); `walk`: { from, to, pace, turn }, it creeps on meanwhile;
// `still`: its feet stay where they are. The keys are written with `score()`: each part of it starts and ends in its own time.
import { FRONT, REST, STANDING } from './saltwright-model.js';
import { spot } from './elite-roam.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, atan2, PI, abs, min, max, floor, exp } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), some = (a, b) => a + floor(random() * (b - a + 1)), wrap = (a) => atan2(sin(a), cos(a));
const smooth = (a, b, x) => { const u = max(0, min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };
const PACE = 0.1, ROOM = 0.32, ROAM = 0.46, APART = 0.16;               // m/s it walks at; how much room it leaves you; how far from its spot it goes; how far from the last two places it settles (m)
// how it carries itself when nothing says otherwise (over REST)
const WELL = { look: 0, rear: 0.3, scan: 0.75, feel: 0.45, fuss: 0.15, fan: 0.3 };
const base = (c) => WELL[c] ?? REST[c] ?? 0;

// keys, written as a player's part each: `go` holds a channel where it is till `at`, then takes it to `v` over `secs`
function score() {
  const K = {}; for (const c in WELL) K[c] = [[0, WELL[c]]];
  const go = (c, at, secs, v, ease) => { const k = K[c] ||= [[0, base(c)]], l = k[k.length - 1]; if (at > l[0]) k.push([at, l[1]]); const e = max(at, l[0]) + secs; k.push([e, v, ease]); return e; };
  return { K, go,
    // it is never quite still: `c` wanders about `mid`, by up to `by`, from a to b
    drift(c, a, b, mid, by, every = 1) { for (let t = a; t < b;) { const s = roll(0.5, 1.3) * every; go(c, t, min(s, b - t), mid + roll(-by, by)); t += s + roll(0, 0.7) * every; } },
    // its small arms at work, in bursts
    busy(a, b, k = 1) { for (let t = a; t < b;) { const s = roll(0.5, 1.4); go('fuss', t, 0.18, k * roll(0.75, 1)); t = go('fuss', min(t + s, b), 0.2, k * roll(0.1, 0.35)) + roll(0.1, 0.5); } },
    // everything back to how it carries itself, no two parts of it at once
    rest(at, secs = 0.8) { let e = at; for (const c in K) e = max(e, go(c, at + roll(0, 0.35), secs * roll(0.8, 1.25), base(c))); return e; } };
}
// a point `f` ahead of its middle and `a` to its left, from its spot
const from = (b, f, a) => ({ x: b.x + sin(b.yaw) * f + cos(b.yaw) * a, z: b.z + cos(b.yaw) * f - sin(b.yaw) * a, a: atan2(a, f), hand: a > 0 ? 0 : 1 });
// `n` places to knock before it, one after another along the cracks between the plates (on the plate itself where there are none)
function seams(b, n) {
  const near = b.jungle.uniforms?.uSalt?.value?.near, all = [], out = [];
  if (near) for (let i = 0; i < 160; i++) { const w = roll(-0.62, 0.62), r = roll(FRONT + 0.03, FRONT + 0.115), p = from(b, cos(w) * r, sin(w) * r); if (near(b.home.x + p.x, b.home.z + p.z) < 0.008) all.push(p); }
  for (let i = 0; i < n; i++) { const q = out[i - 1], can = all.filter((p) => out.every((o) => hypot(o.x - p.x, o.z - p.z) > 0.035) && (!q || hypot(q.x - p.x, q.z - p.z) < 0.11)); out.push(can.length ? can[floor(random() * can.length)] : from(b, FRONT + roll(0.04, 0.09), roll(0.03, 0.09) * (q ? -1 + 2 * q.hand : side()))); }
  return out;
}
const light = (b, p, k) => b.jungle.weave.pulse(b.home.x + p.x, b.home.z + p.z, k);
const knock = (b, p, k) => { if (b.near) sfx.saltTap(); b.dust(p.x, p.z, k > 0.6 ? 3 : 1); light(b, p, k); };
// one arm reaches out over `p` and knocks `n` times, each its own length after the last; `cues` get the knocks. When it's done with
function tap(S, cues, p, t, n, k, stay = 0.3) {
  const c = p.hand ? 'cr' : 'cl'; let e = S.go(c, t, roll(0.4, 0.55), 0.84);
  cues.push([t, (b) => { const H = b.model.hits[p.hand]; H.x = p.x; H.z = p.z; H.y = 0; }]);
  for (let i = 0; i < n; i++) { e = S.go(c, e + (i ? roll(0.08, 0.3) : 0.06), 0.09, 1, 'in'); cues.push([e, (b) => knock(b, p, i === n - 1 ? k : k * 0.6)]); S.go('hp', e - 0.05, 0.07, -0.34); S.go('hp', e + 0.02, 0.2, -0.26); e = S.go(c, e + 0.03, 0.16, 0.87, 'out'); }
  S.go(c, e + stay, roll(0.5, 0.7), 0); return e;
}

export const ACTS = {
  // a crack it once sealed: it knocks along it, puts its feelers down and listens, knocks again; the last knock opens it, and light runs out along it
  open: { odds: 3.5, make(b) {
    const S = score(), cues = [], P = seams(b, some(2, 4)); let t = 0.35;
    S.go('rear', 0, 0.9, 0.12); S.go('hp', 0.1, 0.7, -0.26); S.go('ahead', 0.1, 0.8, 0.012); S.go('fan', 0.3, 0.9, 0.15); S.go('scan', 0.2, 0.5, 0.15);
    P.forEach((p, i) => {
      const last = i === P.length - 1, hear = roll(1.1, 2.4);
      S.go('hyaw', t - 0.1, 0.4, p.a * 0.75); S.go('roll', t, 0.5, p.hand ? 0.05 : -0.05); S.go('feel', t, 0.3, 0.35);
      t = tap(S, cues, p, t, some(1, 3), last ? 1.25 : 0.3, last ? 0.5 : 0.1);
      if (last) { P.slice(0, -1).reverse().forEach((q, j) => cues.push([t + 0.12 + j * 0.13, (m) => light(m, q, 1.1)])); cues.push([t + 1.8, (m) => light(m, p, 0.9)]); return; }   // (and once more: it goes on running)
      // listening: feelers down on the salt, head cocked, not a leg moving
      S.go('feel', t + 0.15, 0.4, 1); S.go('htilt', t + 0.25, 0.45, 0.32 * (p.hand ? 1 : -1)); S.go('hp', t + 0.3, 0.5, -0.42); S.go('fuss', t, 0.2, 0); S.go('scan', t + 0.2, 0.2, 0);
      S.go('htilt', t + hear * 0.75, 0.4, roll(-0.1, 0.1)); S.go('hp', t + hear * 0.8, 0.35, -0.26); S.go('scan', t + hear * 0.8, 0.2, 0.2); t += hear;
    });
    // up, to watch it go
    S.go('hp', t + 0.3, 0.7, 0.08); S.go('rear', t + 0.25, 1, 0.62); S.go('feel', t + 0.35, 0.8, 0.8); S.go('fan', t + 0.2, 0.7, 0.9); S.go('scan', t + 0.4, 0.4, 1); S.go('ahead', t + 0.3, 0.8, 0);
    S.drift('hyaw', t + 0.5, t + 2, 0, 0.3); const e = t + roll(2.1, 3.4); return { secs: S.rest(e) + 0.1, keys: S.K, cues };
  } },
  // sat up, its small arms go over its eyes and draw its feelers down, one side and then the other
  groom: { odds: 3, make() {
    const S = score(), n = some(3, 5); let t = 0.6, s = side();
    S.go('rear', 0, 1, 0.7); S.go('scan', 0.3, 0.5, 0.35); S.go('curl', 0.2, 1.2, 0.18); S.go('fan', 0.3, 1, 0.12); S.go('wide', 0.2, 1.1, roll(0.22, 0.32));   // (its big arms held out of the way)
    for (let i = 0; i < n; i++) {
      const w = roll(1, 2.1); S.busy(t + 0.1, t + w - 0.25);
      S.go('hp', t, 0.35, roll(-0.62, -0.42)); S.go('htilt', t + 0.06, 0.45, roll(0.25, 0.5) * s); S.go('hyaw', t + 0.03, 0.4, roll(0.08, 0.25) * s); S.go('bend', t + 0.1, 0.8, -0.1 * s);
      S.go('feel', t + 0.15, 0.3, 0.7); S.go('feel', t + 0.5, w * 0.5, 0.02); S.drift('hp', t + 0.4, t + w - 0.2, -0.5, 0.08, 0.3);
      if (random() < 0.4) { S.go('hp', t + w - 0.2, 0.3, 0.02); S.go('scan', t + w - 0.15, 0.1, 1); S.go('scan', t + w + 0.4, 0.3, 0.35); t += roll(0.3, 0.7); }   // (a look round between)
      s = random() < 0.75 ? -s : s; t += w;
    }
    S.go('feel', t, 0.35, 1); S.go('shake', t + 0.1, 0.12, 0.25); S.go('shake', t + 0.25, 0.4, 0);
    return { secs: S.rest(t + 0.5) + 0.1, keys: S.K };
  } },
  // the arms it threw wide to frighten you, opened slowly, the painted eyes shown; a sway, and folded away again
  show: { odds: 1.6, make() {
    const S = score(), up = roll(1.5, 2.2), w = roll(2.4, 4.6), e = up + w, s = side();
    S.go('rear', 0, up * 0.9, 0.95); S.go('hp', 0.15, up, 0.1); S.go('wide', up * 0.35, up * 0.9, 1); S.go('fan', up * 0.5, up, 1); S.go('feel', up * 0.3, up, 0.85); S.go('fuss', 0.2, 0.5, 0.05); S.go('scan', 0.4, 1, 0.3); S.go('curl', up * 0.4, up, -0.25);
    let k = s; for (let t = up * 0.9; t < e - 0.6;) { const d = roll(0.9, 1.5); S.go('roll', t, d, 0.09 * k); S.go('aside', t + 0.05, d, 0.012 * k); S.go('htilt', t + 0.15, d, -0.16 * k); S.go('bend', t + 0.25, d, 0.16 * k); S.go('wide', max(t, up * 1.3), d * 0.8, roll(0.86, 1)); k = -k; t += d; }
    S.go('wide', e, roll(1, 1.4), 0); S.go('rear', e + 0.3, 1.3, 0.3);
    return { secs: S.rest(e + 0.4, 1.1) + 0.1, keys: S.K, cues: [[up, (b) => { if (b.near) b.say('well'); }]] };
  } },
  // looking about: its head slowly, its eyes each on business of its own
  watch: { odds: 2.5, make() {
    const S = score(), n = some(2, 4), hi = roll(0.45, 0.7); let t = 0.3;
    S.go('rear', 0, 0.9, hi); S.go('scan', 0.1, 0.3, 1); S.go('feel', 0.2, 0.7, 0.75);
    for (let i = 0; i < n; i++) {
      const a = roll(0.25, 0.75) * side(), turn = 0.35 + abs(a) * 0.5, stay = roll(0.9, 2.3);
      S.go('hyaw', t, turn, a); S.go('htilt', t + 0.12, turn, roll(-0.22, 0.22)); S.go('hp', t + 0.05, turn, roll(-0.12, 0.2)); S.go('bend', t + 0.2, turn * 1.5, -0.22 * a); S.go('rear', t + 0.1, turn, hi + roll(-0.12, 0.12)); S.go('feel', t + 0.15, 0.6, roll(0.45, 1));
      if (random() < 0.45) S.busy(t + turn, t + turn + stay * 0.6, 0.5); t += turn + stay;
    }
    return { secs: S.rest(t) + 0.1, keys: S.K };
  } },
  // the plate behind it swept clean, tail fan spread on the stroke and shut coming back, creeping on as it goes; then a look over its shoulder
  sweep: { odds: 2.5, make() {
    const S = score(), cues = [], n = some(4, 7); let t = 0.6, s = side();
    S.go('pitch', 0, 0.8, 0.05); S.go('curl', 0.1, 0.8, 0.14); S.go('rear', 0, 0.8, 0.38); S.go('fuss', 0, 0.3, 0.05);
    for (let i = 0; i < n; i++) {
      const w = roll(0.5, 0.8), k = roll(0.5, 0.75) * s;
      S.go('fan', t - 0.18, 0.22, 1); S.go('bend', t, w, k); S.go('fan', t + w * 0.8, 0.25, 0.25); S.go('aside', t + 0.05, w, -0.008 * s); S.go('roll', t + 0.05, w, 0.035 * s); S.go('hyaw', t + 0.1, w, -0.14 * s); S.go('htilt', t + 0.2, w, roll(-0.1, 0.1));
      for (const u of [0.45, 0.75]) cues.push([t + w * u, (b) => { const p = from(b, -0.3, 0.2 * k * u); b.dust(p.x, p.z, 2); const W = b.jungle.weave; W.spot(W.press, b.home.x + p.x, b.home.z + p.z, 0.07, 0.4); }]);
      t += w + roll(0.03, 0.22); s = -s;
    }
    const a = roll(0.8, 1) * side(); S.go('bend', t, 0.7, 0.3 * a); S.go('hyaw', t + 0.05, 0.6, a); S.go('htilt', t + 0.2, 0.5, 0.2 * a); S.go('hp', t + 0.1, 0.5, -0.12); S.go('rear', t, 0.6, 0.55);
    cues.push([t + 0.5, (b) => light(b, from(b, -0.3, 0), 0.7)]);      // (what lay in the cracks is out of them)
    return { secs: S.rest(t + roll(1, 1.9)) + 0.1, keys: S.K, cues, walk: { from: 0.5, to: t, pace: roll(0.018, 0.03), turn: roll(-0.12, 0.12) } };
  } },
  // folded in half: the end of its tail brought round under its eyes, and seen to
  tidy: { odds: 2, still: true, make() {
    const S = score(), s = side(), n = some(2, 4), k = roll(2.15, 2.4); let t = 2.1;
    S.go('bend', 0.15, 2, k * s); S.go('curl', 0.5, 1.3, 0.3); S.go('rear', 0, 1.1, 0.55); S.go('rear', 1.15, 0.7, 0.22); S.go('hyaw', 0.4, 1.3, 1.05 * s); S.go('hp', 0.8, 0.9, -0.4); S.go('roll', 0.5, 1.2, -0.08 * s); S.go('scan', 0.8, 0.6, 0.15); S.go('feel', 0.4, 0.9, 0.3); S.go('fan', 0.9, 0.7, 0.8); S.go('aside', 0.4, 1.4, -0.012 * s);
    for (let i = 0; i < n; i++) { const w = roll(1.1, 2.2); S.busy(t, t + w - 0.2); S.go('fan', t + 0.1, 0.4, roll(0.55, 1)); S.go('fan', t + w * 0.6, 0.35, roll(0.2, 0.5)); S.go('htilt', t, 0.5, roll(-0.3, 0.3)); S.drift('hp', t, t + w, -0.42, 0.1, 0.4); S.drift('hyaw', t + 0.1, t + w, 1.05 * s, 0.12, 0.5); S.drift('bend', t + 0.1, t + w, k * s, 0.08, 0.8); t += w; }
    S.go('bend', t + 0.1, 1.8, -0.2 * s); S.go('hyaw', t, 0.9, -0.1 * s); S.go('curl', t + 0.4, 1.2, -0.12); S.go('fan', t + 0.8, 0.5, 1); S.go('hp', t, 0.8, 0.1); S.go('rear', t + 0.2, 1, 0.5); S.go('shake', t + 1.45, 0.12, 0.3); S.go('shake', t + 1.65, 0.35, 0);
    return { secs: S.rest(t + 1.7) + 0.1, keys: S.K };
  } },
  // low in front, one arm out along the salt and then the other, its tail up and spread; a shudder, and it gathers itself
  stretch: { odds: 1.5, still: true, make(b) {
    const S = score(), i = some(0, 1), w = roll(1.4, 2.4), e = 1.4 + w, far = [0, 1].map((k) => from(b, FRONT + 0.12, (k ? -1 : 1) * roll(0.045, 0.075))), arm = ['cl', 'cr'];
    S.go('rear', 0, 1, 0); S.go('ahead', 0.1, 1.2, -0.012); S.go('ahead', 1.4, w, 0.004); S.go('hp', 0.2, 1, 0.22); S.go('pitch', 0.1, 1.1, -0.05); S.go('curl', 0.3, 1.3, -0.65); S.go('fan', 0.8, 0.9, 1); S.go('feel', 0.4, 1, 1); S.go('fuss', 0.1, 0.4, 0);
    S.go(arm[i], 0.35, 1.2, 0.72); S.go(arm[1 - i], 0.95, 1.2, 0.68); S.go(arm[i], e - 0.1, 0.9, 0); S.go(arm[1 - i], e + 0.25, 0.9, 0);
    S.go('scan', 0.9, 0.5, 0.2); S.go('curl', e - 0.5, 0.45, -0.8); S.go('shake', e - 0.4, 0.2, 0.4); S.go('shake', e - 0.05, 0.4, 0); S.go('bend', 0.8, 0.8, 0.1); S.go('bend', 1.7, 0.9, -0.1);
    return { secs: S.rest(e + 0.1, 1) + 0.1, keys: S.K, cues: [[0.01, (m) => far.forEach((p, k) => Object.assign(m.model.hits[k], { x: p.x, z: p.z, y: 0.012 }))]] };
  } },
  // both fists pat the salt down before it, and it lets itself down there and sits; its breath sends rings out over the water, once the water is back
  soak: { odds: 1.8, still: true, make(b) {
    const S = score(), cues = [], P = [from(b, FRONT + 0.03, 0.045), from(b, FRONT + 0.035, -0.045)], i = some(0, 1); let t = 0.3;
    S.go('rear', 0, 0.6, 0.2); S.go('hp', 0.05, 0.5, -0.26); S.go('scan', 0.2, 0.4, 0.2);
    const a = tap(S, cues, P[i], t, some(1, 2), 0.4, 0.05), c = tap(S, cues, P[1 - i], t + roll(0.3, 0.6), some(2, 3), 0.7, 0.05); t = max(a, c) + 0.5;
    const w = roll(6, 11), e = t + 1.2 + w, ring = (m, k) => m.jungle.ripples?.push(m.home.x + m.x, m.home.z + m.z, 0.07, k);
    S.go('y', t, 1.3, STANDING * 0.45, 'in'); S.go('rear', t + 0.1, 1.4, 0.22); S.go('pitch', t + 0.4, 0.9, 0.02); S.go('fan', t + 0.7, 1, 0.75); S.go('curl', t + 0.3, 1.2, 0.05); S.go('squash', t + 1.2, 0.12, 0.18); S.go('squash', t + 1.35, 0.4, 0); S.go('hp', t + 0.6, 1, 0.04); S.go('scan', t + 1, 0.8, 0.5);
    S.drift('bend', t + 1, e, 0.12 * side(), 0.08, 2); S.drift('feel', t + 1, e, 0.4, 0.2, 1.4); S.drift('hyaw', t + 1.5, e, 0, 0.22, 1.6); S.drift('htilt', t + 1.6, e, 0, 0.12, 1.8); S.busy(t + roll(2, 4), t + roll(4.5, 6), 0.5);
    cues.push([t + 1.25, (m) => { ring(m, 1.2); if (m.near) light(m, m, 0.6); }]);
    for (let q = t + 2.2; q < e;) { const u = roll(1.6, 2.4); S.go('squash', q, u * 0.4, -0.07); S.go('squash', q + u * 0.45, u * 0.5, 0.05); cues.push([q + u * 0.5, (m) => ring(m, 0.45)]); q += u; }
    S.go('y', e, 0.9, STANDING, 'out');
    return { secs: S.rest(e + 0.1, 1) + 0.1, keys: S.K, cues };
  } },
  // you came up to it: both eyes stop dead on you, it holds still a moment, its feelers come out to you, and it knocks, once
  greet: { odds: 0, faces: true, make() {
    const S = score(), cues = [], i = some(0, 1), c = i ? 'cr' : 'cl', s = i ? 1 : -1, t = roll(1.5, 1.9);
    S.go('look', 0.05, 0.35, 1); S.go('scan', 0, 0.12, 0); S.go('fuss', 0, 0.12, 0); S.go('rear', 0.25, 0.7, 0.6); S.go('feel', 0.55, 0.8, 1); S.go('htilt', 0.75, 0.4, 0.28 * s); S.go('fan', 0.9, 0.8, 0.95); S.go('hp', 0.4, 0.6, 0.06);
    S.go(c, t, 0.45, 0.82); S.go('rear', t, 0.45, 0.4); S.go('hp', t + 0.1, 0.3, -0.12); const hit = S.go(c, t + 0.52, 0.09, 1, 'in'); S.go(c, hit + 0.03, 0.18, 0.86, 'out'); S.go(c, hit + 0.45, 0.6, 0);
    let P; cues.push([t, (b) => { P = from(b, FRONT + 0.04, -0.035 * s); const H = b.model.hits[i]; H.x = P.x; H.z = P.z; H.y = 0; }], [hit, (b) => { if (P) knock(b, P, 0.8); }], [hit + 0.35, (b) => b.say('well')]);
    S.go('hp', hit + 0.1, 0.35, 0.14); S.go('htilt', hit + 0.2, 0.4, -0.15 * s); S.go('rear', hit + 0.1, 0.5, 0.55); S.go('hp', hit + 0.55, 0.3, 0); S.go('scan', hit + 1.2, 0.4, 0.5);
    return { secs: S.rest(hit + roll(1.4, 2.1)) + 0.1, keys: S.K, cues };
  } },
};

export class Life {
  constructor(wright) { this.b = wright; this.reset(); }
  reset() { this.last = []; this.places = []; this.act = null; this.to = null; this.shy = 4; this.apart = true; this.held = 0; this.pace = 0; this.gait = 1; this.turnsAt = 0; }
  start() { this.stroll(); }
  // somewhere else to be: a way there over good ground, past you, and not where it did either of the last two things; with nowhere to go it does something where it is
  stroll() {
    const b = this.b; let to = null;
    for (let i = 0; i < 6 && !to; i++) { const p = spot(b, ROOM, 0.2, 0.55, fits); if (p && this.places.every((q) => hypot(p.x - q.x, p.z - q.z) > APART)) to = p; }
    if (!to) { this.some(); return; }
    const S = score(); S.drift('hyaw', 0.3, 16, 0, 0.16, 1.2); S.drift('feel', 0.2, 16, 0.65, 0.3, 0.9); S.drift('rear', 0.2, 16, 0.28, 0.08, 1.5); S.drift('hp', 0.4, 16, 0, 0.08, 1.4); S.drift('fan', 0.5, 16, 0.3, 0.15, 2); S.busy(roll(1, 3), roll(3, 6), 0.5);
    this.to = to; this.held = 0; this.act = null; this.gait = 1; this.turnsAt = roll(1.2, 2.8); b.play('stroll', 9e9, S.K); b.fade = 0.6;
  }
  begin(name) {
    const b = this.b, A = ACTS[name].make(b); this.act = A; A.name = name;
    if (!ACTS[name].faces) { this.last = [name, this.last[0]]; this.places = [{ x: b.x, z: b.z }, ...this.places.slice(0, 1)]; }
    b.play(name, A.secs, A.keys); b.fade = 0.45;
  }
  // any of its acts but the last two, the likelier ones more often
  some() {
    let sum = 0; const can = Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k)); for (const k of can) sum += ACTS[k].odds;
    let r = random() * sum; this.begin(can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0]);
  }
  // a step along its own nose, never off its ground
  creep(v, dt) { const b = this.b, x = b.x + sin(b.yaw) * v * dt, z = b.z + cos(b.yaw) * v * dt, ok = fits(b, x, z) || !fits(b, b.x, b.z); if (ok) { b.x = x; b.z = z; } return ok; }
  // every frame once it's well; true while its feet may step by themselves
  update(dt, you) {
    const b = this.b; this.shy -= dt;
    if (b.move === 'stroll') {
      const dx = this.to.x - b.x, dz = this.to.z - b.z, d = hypot(dx, dz), a = atan2(dx, dz), off = abs(wrap(a - b.yaw)), ahead = b.far < ROOM && cos(you - a) > 0.3;
      if (this.meets()) return true;
      if (d < 0.03) { this.some(); return true; }
      if (ahead && (this.held += dt) > 1 || b.t > 25) { this.stroll(); return true; }   // (you're in its way: it goes somewhere else)
      // little runs, and stops to look
      if (b.t > this.turnsAt) { this.gait = this.gait ? 0 : roll(0.75, 1.15); this.turnsAt = b.t + (this.gait ? roll(1.2, 3.2) : roll(0.35, 1.1)); }
      const go = ahead ? 0 : this.gait * PACE * smooth(0.9, 0.25, off) * min(1, 0.35 + d / 0.1);
      this.pace += (go - this.pace) * (1 - exp(-6 * dt));
      if (this.gait || off > 0.5) b.turnTo(a, 2.2, dt, 1);
      // (at the edge of its ground, its nose still out over it: it turns first. Only what is in its way once it faces there sends it elsewhere)
      if (this.pace > 0.002 && !this.creep(min(this.pace, d / max(dt, 1e-4)), dt)) { this.pace = 0; if (off < 0.3) this.stroll(); }
      return true;
    }
    this.pace = 0; const A = this.act; if (!A) { this.stroll(); return true; }
    if (ACTS[b.move]?.faces) b.turnTo(you, 2.4, dt, 1.1);
    const w = A.walk; if (w && b.t > w.from && b.t < w.to && b.far > ROOM && this.creep(w.pace * smooth(w.from, w.from + 0.5, b.t) * smooth(w.to, w.to - 0.5, b.t), dt)) b.yaw += w.turn * dt;
    if (A.cues) for (const [at, go] of A.cues) if (b.now(at)) go(b);
    if (b.move !== 'greet' && this.meets()) return true;
    if (b.t >= b.secs) this.stroll();
    return !ACTS[A.name].still;
  }
  // you've come up to it, and it hasn't greeted you for a while
  meets() {
    const b = this.b; if (b.far > 0.7) this.apart = true;
    if (!this.apart || this.shy > 0 || b.far > 0.44) return false;
    this.apart = false; this.shy = roll(14, 26); this.begin('greet'); return true;
  }
}
// ground it can stand on: near its spot, no drop under any of it, clear of what has grown up out of the salt
function fits(b, x, z) { return hypot(x, z) < ROAM && b.firm(x, z) && !b.jungle.rooted?.some((p) => hypot(p.x - b.home.x - x, p.z - b.home.z - z) < p.r + 0.17); }
