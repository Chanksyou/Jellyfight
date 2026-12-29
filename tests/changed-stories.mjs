// Which stories a change touches (tests/run.mjs --changed): those whose own setup or play the changed lines are in, however their names are put together.
//   touched(sources, stories): sources is [{ text, lines }] (a story file's text and its changed line numbers, from 1), stories [{ name, code: [the source of each of its functions] }]. A story whose play is
//   wrapped by a helper hands the inner one over as `body`, or a change to it is not seen.
export function touched(sources, stories) {
  const out = new Set();
  for (const { text, lines } of sources) {
    const at = (from, to) => { const first = text.slice(0, from).split('\n').length, last = first + text.slice(from, to).split('\n').length - 1; return lines.some((n) => n >= first && n <= last); };
    for (const { name, code } of stories) for (const c of code) for (let i = text.indexOf(c); c && i >= 0 && !out.has(name); i = text.indexOf(c, i + 1)) if (at(i, i + c.length)) out.add(name);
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
