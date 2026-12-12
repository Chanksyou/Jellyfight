// Where a player came from: a link like jellyrun.org/?from=reddit-webgames-0112 is remembered (first link wins)
// and sent with the run log (details.from). A short tag of letters, digits, - and _; nothing else is kept.
const KEY = 'jf-from';
const clean = (s) => String(s ?? '').replace(/[^a-z0-9_-]/gi, '').slice(0, 32);

export function fromTag() {
  try {
    const seen = clean(new URLSearchParams(location.search).get('from'));
    if (seen && !localStorage.getItem(KEY)) localStorage.setItem(KEY, seen);
    return clean(localStorage.getItem(KEY)) || null;
  } catch { return null; }
}
