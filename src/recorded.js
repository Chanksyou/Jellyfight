// Recordings laid over sounds that are worked out in a file of their own and played by where they happen (farbell-sound.js, holdfast-sound.js, coast-sound.js). How to choose and cut them: docs/agents/combat-sound-design.md.
// record(SOUNDS, { kind: [under, [role, how loud, options], …] }): once the pack is in, `kind` is one take of each role with what was worked out under it, at `under`; until then only what was worked out.
//   at: s after the start · most: ms more or less, by chance · side: how far to a side, by chance · over: only when it is asked for at this size or more
//   fill [from, to]: it lasts as long as `size` says (s, between the two) and swells to its end · end [from, to]: it starts when that is over
// `full`: the kinds whose `size` is not how hard it is, and so not how loud.
import { aside } from './ambience.js';
import { takeFrom } from './sfx.js';
import { rnd } from './shore-sound.js';

// (`value` too: until its first event a note would be at 440, and in a deep one that is a click)
export const slide = (p, path, t, dur) => { p.value = path[0]; p.setValueAtTime(path[0], t); path.slice(1).forEach((f, i) => p.exponentialRampToValueAtTime(f, t + dur * (i + 1) / (path.length - 1))); };
export const secs = (s, lo, hi) => Math.min(hi, Math.max(lo, s));
// one layer. No two times alike: how fast, how bright, and when; not only its pitch, which the ear hears through
function lay(c, out, t, q, loud, size, { at = 0, most = 0, side = 0, fill = null, end = null }) {
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), d = fill && secs(size, ...fill), v = loud * q.vol, when = t + at + Math.random() * most / 1000 + (end ? secs(size, ...end) : 0);
  let rate = rnd(0.94, 1.06), from = 0; if (d) { const long = q.length - 0.08; rate = Math.min(1.2, Math.max(0.8, long / d)); from = Math.max(0, long - d * rate); }      // (the last of it, if it is longer than it may be; but not its last 80 ms, which fade: tools/sounds.mjs)
  s.buffer = q.buf; f.type = 'highshelf'; f.frequency.value = 1800; f.gain.value = rnd(-3, 2); s.connect(f).connect(g).connect(side ? aside(c, out, rnd(-side, side)) : out);
  if (d) { slide(s.playbackRate, [rate * 0.9, rate, rate * 1.08], when, d); g.gain.value = 0; g.gain.setValueAtTime(v * 0.03, when); g.gain.exponentialRampToValueAtTime(v, when + d - 0.012); g.gain.linearRampToValueAtTime(0, when + d); } else { s.playbackRate.value = rate; g.gain.value = v; }
  s.start(when, q.start + from, d ? undefined : q.length); if (d) s.stop(when + d + 0.01);
}
export function record(sounds, recorded, full = []) {
  for (const [name, [under, ...all]] of Object.entries(recorded)) {
    const e = sounds[name], { play } = e; e.recorded = true;
    e.play = (c, out, t, n, hard, take) => {
      const layers = all.filter(([, , o]) => hard >= (o?.over ?? 0)), got = layers.map(([role]) => takeFrom(role)); if (!got.length || got.includes(null)) return play(c, out, t, n, hard, take);
      const g = c.createGain(), k = full.includes(name) ? 1 : 0.6 + 0.4 * Math.min(1, hard); g.gain.value = under; g.connect(out); play(c, g, t, n, hard, take); layers.forEach(([, loud, o = {}], i) => lay(c, out, t, got[i], loud * k, hard, o));
    };
  }
}
