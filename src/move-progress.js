// Move progress: a phone keeps a separate save for Safari and for the home-screen app (iPhone gives
// each its own storage), so Settings shows a code holding this browser's save to paste into the other.
// The code is every `jellyrun.*` key except a run in progress and what belongs to this screen or the dev tools.
const PREFIX = 'jellyrun.', TAG = 'JR1.';
const SKIP = new Set(['jellyrun.run', 'jellyrun.wild', 'jellyrun.fps', 'jellyrun.graphics', 'jellyrun.dev', 'jellyrun.dev-group', 'jellyrun.soon-split', 'jellyrun.homes.test']);
export const moves = (k) => k.startsWith(PREFIX) && !SKIP.has(k);

export function progressCode(store = localStorage) {
  const save = {};
  for (let i = 0; i < store.length; i++) { const k = store.key(i); if (moves(k)) save[k] = store.getItem(k); }
  const bytes = new TextEncoder().encode(JSON.stringify(save));
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return TAG + btoa(bin);
}

// the save a code replaced, kept as a code outside jellyrun.* so a code never carries or wipes it
export const BACKUP_KEY = 'jf-move-backup';
// a restore code the player chose (a code or Undo put it here): the cloud save's next read says so, so the
// server's cookie moves to it (cloud-save.js; '*' when the save put back has no code yet)
export const PICK_KEY = 'jf-cloud-pick';
export const hasBackup = (store = localStorage) => !!store.getItem(BACKUP_KEY);
// puts back the save the last code replaced (and keeps the one it replaces, so Undo undoes itself)
export const undoProgress = (store = localStorage) => takeProgress(store.getItem(BACKUP_KEY), store);

// replaces this browser's save with the code's (keeping the old one for Undo); returns how many entries it wrote, or throws on a bad code
export function takeProgress(code, store = localStorage) {
  const clean = String(code).replace(/\s+/g, '');
  if (!clean.startsWith(TAG)) throw new Error('That isn\'t a Jelly Run code');
  const bin = atob(clean.slice(TAG.length));
  const save = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  const keys = Object.keys(save).filter((k) => moves(k) && typeof save[k] === 'string');
  if (!keys.length) throw new Error('That code holds no progress');
  const old = []; for (let i = 0; i < store.length; i++) { const k = store.key(i); if (moves(k)) old.push(k); }
  if (old.length) store.setItem(BACKUP_KEY, progressCode(store));
  for (const k of old) store.removeItem(k);
  for (const k of keys) store.setItem(k, save[k]);
  store.setItem(PICK_KEY, store.getItem('jellyrun.cloud') || '*');   // (cloud-save.js CODE_KEY)
  return keys.length;
}
