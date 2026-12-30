// Which stories a change touches (tests/run.mjs --changed): those whose own setup or play the changed lines are in, however their names are put together.
//   touched(sources, stories): sources is [{ text, lines }] (a story file's text and its changed line numbers, from 1), stories [{ name, play, code }]: its play's source, and every one of its functions'.
//   A story whose play is wrapped by a helper hands the inner one over as `body`, or a change to it is not seen.
export function touched(sources, stories) {
  const out = new Set();
  for (const { text, lines } of sources) {
    const line = (at) => text.slice(0, at).split('\n').length;
    for (const { name, play, code } of stories) {
      const home = text.indexOf(play); if (home < 0) continue;
      for (const c of code) {   // (many stories have the same short setup: its own is the one nearest its play)
        let at = -1; for (let i = text.indexOf(c); i >= 0; i = text.indexOf(c, i + 1)) if (at < 0 || Math.abs(i - home) < Math.abs(at - home)) at = i;
        if (at >= 0 && lines.some((n) => n >= line(at) && n <= line(at + c.length))) out.add(name);
      }
    }
  }
  return [...out];
}

// the changed line numbers of each file in a `git diff -U0`: { path: [n, ...] } (a deletion counts as the line above it)
export function changedLines(diff) {
  const out = {};
  let file = null;
  for (const l of diff.split('\n')) {
    const f = /^\+\+\+ (?:b\/)?(.+)$/.exec(l), h = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (f) file = f[1] === '/dev/null' ? null : f[1];
    else if (h && file) (out[file] ||= []).push(...Array.from({ length: Math.max(1, +(h[2] ?? 1)) }, (_, i) => Math.max(1, +h[1] + i)));
  }
  return out;
}
