// Which stories a change touches (tests/run.mjs --changed): a changed line belongs to the nearest story declared at or above it.
//   touched(sources, all): sources is [{ text, lines }] (a story file's text and its changed line numbers, from 1), all every story's name
const DECLARED = /^\s*(?:export )?\w+\((['"`])(.+?)\1(\s*\+)?/;

export function touched(sources, all) {
  const out = new Set();
  for (const { text, lines } of sources) {
    const src = text.split('\n');
    for (const at of lines) {
      for (let i = Math.min(at, src.length) - 1; i >= 0; i--) {
        const d = DECLARED.exec(src[i]);
        if (!d) continue;
        // a name can be built (`elites/${kind}-bites`, 'rises-' + name) or lack its page's prefix (act2('x') is act2/x)
        const name = d[2].split(/\$\{.*?\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+') + (d[3] ? '.+' : '');
        const re = new RegExp(`(^|/)${name}$`), hit = all.filter((n) => re.test(n));
        if (hit.length) { hit.forEach((n) => out.add(n)); break; }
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
