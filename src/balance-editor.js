// Dev: the balance editor (pause menu → ⚖️ Tuner, behind the dev password). Every number in
// content/enemies.kdl, content/treasures.kdl (the Legendary Treasures include the evolutions,
// content/evolutions.kdl), content/jellies.kdl, content/upgrades.kdl, content/bosses.kdl,
// content/elites.kdl and content/levelups.kdl as a box you can type into. It is shown in
// five groups: Bugs, Treasures (by rarity), Jelly types (each type's starting stats, then its
// Attack upgrades), Bosses and Elites, and Level-ups. Changing one
// recompiles the content on the spot: the next bug that spawns uses the new numbers, and so
// do the treasures you already hold (the run's combined effects recompute). A boss or elite
// already fighting reads its skills fresh each attack, so its new numbers land from the next
// attack (its Health, from its next spawn or power-on); level-up numbers land at the next
// level-up; a jelly type's starting stats, from the next run. Bugs already alive keep the numbers they spawned with. Elites and level-up cards
// can also be removed for the session: a removed elite doesn't spawn and a removed card
// isn't offered, until restored. Nothing is written back to the files: "Copy changes" lists
// what you changed, ready to make permanent (or hand to an agent), and Reset puts the file
// values back and restores everything removed. Only for tuning; players never see it.
import { CONTENT, recompileContent, REMOVED } from './content.js';
import { ENEMY_WORDS, TREASURE_WORDS, ELEMENT_HINTS, ELEMENT_ADD } from './words.js';
import { STAT_INFO } from './stats.js';

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

// What a number means, for the ones no word's doc describes: a bug's, treasure's, boss's or
// elite's own numbers, and the skill numbers the boss and elite files share (their headers).
const HINTS = {
  hp: 'its Health', r: 'body radius (m)', dmg: 'Health taken per hit', xp: 'XP it drops',
  contact: 'damage when it bumps into you', levels: 'how many levels it has (1–5): its text needs a number for each',
  aggro: 'how close (m) you get before it wakes', touch: 'the Health touching its body costs, once a second', angry: 'the Health fraction under which it turns angry',
  recover: 'rest between attacks runs down this many × as fast', tempo: 'each attack plays this many × as fast',
  base: 'XP for the first level-up', growth: 'each level-up needs this many × the XP of the last, up to the steady level',
  'steady-from': 'from this level on, the step replaces the growth', step: 'XP more each level costs than the last, from the steady level on',
  weight: 'how likely it is offered (1 = as likely as any; 0 = never)',
  windup: 'warning time (s)', time: 'how long it runs (s)', speed: 'm/s', rest: 'rest afterwards (s)',
  every: 'seconds between goes', slow: 'seconds you stay slowed', at: 'the Health fraction that trips it',
  hit: "multiplies the damage of this type's attack (the damage budget's one knob)",
  radius: 'radius (m)', reach: 'how far it reaches (m)', count: 'how many', height: 'how high (m)',
};
const OWN_HINTS = { ...HINTS, dmg: 'damage when it touches you' };   // an entry's own dmg is its touch

// A word's doc names each of its numbers in backticks (`speed` m/s); the hint for one is the
// clause of the doc around it, with the number's name in bold, e.g. "dashes at **speed** m/s".
export function hintFrom(doc, key) {
  const i = doc?.indexOf('`' + key + '`') ?? -1;
  if (i < 0) return '';
  const left = Math.max(0, ...['. ', ', ', '; ', ': ', '(', ') '].map((b) => { const j = doc.lastIndexOf(b, i - 1); return j < 0 ? 0 : j + b.length; }));
  const ends = [',', ';', ':', ')', '. '].map((b) => doc.indexOf(b, i + key.length + 2)).filter((j) => j >= 0).sort((a, b) => a - b);
  // too short to say much on its own ("With stop (m)"): run on to the next break
  const end = ends.find((j) => j - left >= 16) ?? doc.length;
  let s = doc.slice(left, end).replace(/\.$/, '').trim();
  if (s.includes('(') && !s.includes(')')) s += ')';
  return s.replace('`' + key + '`', '**' + key + '**').replace(/`/g, '').replace(/ s\b/g, ' seconds');
}
const originals = new Map();   // field -> the value it has in the file

// One editable number: a slot in a parsed content node (an arg or a prop), remembering the
// value it started with so changes can be listed and reset.
function leaf(where, label, box, key, hint = '') {
  const f = {
    where, label, hint,
    get: () => box[key],
    edited: () => originals.has(f) && f.get() !== originals.get(f),
    set: (v) => { if (!originals.has(f)) originals.set(f, box[key]); box[key] = v; },
    reset: () => { box[key] = originals.get(f); },
  };
  return f;
}

// Every number in one word: its positional args (named by the word's definition), then its
// props, then its block's words (every N { … }).
function wordFields(where, node, registry, path, out) {
  const def = registry?.[node.name];
  const hint = (k) => (def ? hintFrom(def.doc, k) : '') || (node.name === 'element-up' && ELEMENT_HINTS[k] && `${ELEMENT_ADD.has(k) ? 'adds to' : 'multiplies'} ${ELEMENT_HINTS[k]}`) || HINTS[k] || '';
  // a `stat` line is named by the stat it changes ("stat fire-rate"), not by its argument
  const named = node.name === 'stat' && typeof node.args[0] === 'string' ? node.args[0] : null;
  node.args.forEach((a, i) => { if (isNum(a)) { const k = def?.args?.[i]; out.push(leaf(where, `${path}${node.name} ${named ?? k ?? 'arg ' + (i + 1)}`, node.args, i, hint(k))); } });
  for (const k of Object.keys(node.props)) if (isNum(node.props[k])) out.push(leaf(where, `${path}${node.name} ${k}`, node.props, k, hint(k)));
  for (const c of node.children) wordFields(where, c, def?.block ?? registry, path, out);
}

// One content entry's numbers: its own numeric props first (a bug's hp/r/dmg/xp, a treasure's
// levels), then its words; a treasure's levels get their own word lists, labelled Lv2, Lv3.
function entryFields(where, node, registry, skip = []) {
  const out = [];
  for (const k of Object.keys(node.props)) if (isNum(node.props[k]) && !skip.includes(k)) out.push(leaf(where, k, node.props, k, OWN_HINTS[k] || ''));
  for (const c of node.children) {
    if (c.name === 'level') for (const w of c.children) wordFields(where, w, registry, `Lv${c.args[0]} · `, out);
    else if (c.name === 'bad-night') for (const w of c.children) wordFields(where, w, registry, 'Bad Night · ', out);   // a Boss's Deep End numbers
    else wordFields(where, c, registry, '', out);
  }
  return out;
}

let groups = null;
// The editable things, as the panel shows them: bugs, treasures, jelly types with their Attack
// upgrades, bosses, elites, then level-ups. Built once: the parsed nodes live as long as the page does, and the fields point into them.
export function balanceGroups() {
  if (groups) return groups;
  const build = (nodes, compiled, kind, file, registry, extra = () => ({})) => nodes.map((n, i) => ({
    kind, id: n.args[0], ...extra(compiled?.[i]), file, icon: compiled?.[i]?.icon || n.props.icon || (kind === 'boss' ? '👹' : kind === 'elite' ? '👺' : '🐞'), name: n.props.name || n.args[0], desc: compiled?.[i]?.text || n.props.text || '',
    fields: entryFields(`${file} · ${n.props.name || n.args[0]}`, n, registry),
  }));
  const lu = CONTENT.nodes.levelups;
  groups = [
    ...build(CONTENT.nodes.enemies, null, 'bug', 'content/enemies.kdl', ENEMY_WORDS),
    // Treasures by rarity; the evolutions are Legendary Treasures now
    ...[...build(CONTENT.nodes.treasures, CONTENT.treasures, 'treasure', 'content/treasures.kdl', TREASURE_WORDS, (t) => ({ sub: t.rarity })),
      ...build(CONTENT.nodes.evolutions, CONTENT.evolutions, 'treasure', 'content/evolutions.kdl', TREASURE_WORDS, () => ({ sub: 'legendary' }))]
      .sort((a, b) => TIERS.indexOf(a.sub) - TIERS.indexOf(b.sub)),
    // Jelly types: each one's starting stats, then its own Attack upgrades
    ...Object.keys(CONTENT.jellies).flatMap((jid) => [
      ...build(CONTENT.nodes.jellies.filter((n) => n.args[0] === jid), null, 'jelly', 'content/jellies.kdl', TREASURE_WORDS, () => ({ sub: jid })).map((g) => ({
        ...g, id: jid, icon: CONTENT.jellies[jid].icon, name: `${CONTENT.jellies[jid].name}: start`, desc: 'What a run of this type starts with (from the next run): its stats, and hit, the multiplier on its attack\'s damage.',
        fields: entryFields(`content/jellies.kdl · ${CONTENT.jellies[jid].name}`, CONTENT.nodes.jellies.find((n) => n.args[0] === jid), TREASURE_WORDS, ['unlock-act', 'unlock-elites']) })),
      ...build(CONTENT.nodes.upgrades.filter((n) => n.props.jelly === jid), CONTENT.upgrades.filter((u) => u.jelly === jid), 'upgrade', 'content/upgrades.kdl', TREASURE_WORDS, () => ({ sub: jid })),
    ]),
    ...build(CONTENT.nodes.bosses, null, 'boss', 'content/bosses.kdl', null),
    { kind: 'elite', id: 'pace', file: 'content/elites.kdl', icon: '⏱️', name: 'Elite pace', desc: 'How fast every elite fights: its rest between attacks runs down recover× as fast, and each attack plays tempo× as fast.', fields: entryFields('content/elites.kdl · Elite pace', CONTENT.nodes.elites.find((n) => n.name === 'pace'), null) },
    ...build(CONTENT.nodes.elites.filter((n) => n.name === 'elite'), null, 'elite', 'content/elites.kdl', null).map((g) => ({ ...g, removeKey: `elite:${g.id}` })),
    { kind: 'levelup', id: 'xp', file: 'content/levelups.kdl', icon: '⭐', name: 'XP curve', desc: 'XP to level up: base × growth^(level − 1) up to the steady level, then a steady step more each level.', fields: entryFields('content/levelups.kdl · XP curve', lu.find((n) => n.name === 'xp'), null) },
    { kind: 'levelup', id: 'rarities', file: 'content/levelups.kdl', icon: '🎲', name: 'Card rarities', desc: 'How often each level-up card rarity rolls, before Luck.', fields: entryFields('content/levelups.kdl · Card rarities', lu.find((n) => n.name === 'rarities'), null) },
    ...lu.filter((n) => n.name === 'card').map((n) => ({
      kind: 'levelup', id: n.args[0], file: 'content/levelups.kdl', icon: STAT_INFO[n.args[0]]?.icon || '🃏', name: STAT_INFO[n.args[0]]?.name || n.args[0],
      desc: 'Level-up card: what it gives at Common / Rare / Epic, and how likely it is to be offered (weight).',
      removeKey: `card:${n.args[0]}`, fields: entryFields(`content/levelups.kdl · ${STAT_INFO[n.args[0]]?.name || n.args[0]}`, n, null),
    })),
  ];
  return groups;
}

// What has been changed, one line each: where, which number, file value → your value.
// Removals ride along, so a copied list says everything a session changed.
export function balanceChanges() {
  const lines = [...originals].filter(([f]) => f.edited()).map(([f, was]) => `${f.where} · ${f.label}: ${was} → ${f.get()}`);
  for (const g of balanceGroups()) if (g.removeKey && REMOVED.has(g.removeKey)) lines.push(`${g.file} · ${g.name} · removed (${g.kind === 'elite' ? "won't spawn" : "won't be offered"})`);
  return lines;
}

// Remove a thing for the session (or put it back): a removed elite doesn't spawn and a
// removed card isn't offered. Returns true when the thing is now removed.
export function toggleRemoved(g) {
  if (REMOVED.has(g.removeKey)) { REMOVED.delete(g.removeKey); return false; }
  REMOVED.add(g.removeKey);
  return true;
}

// Rebuild the game's content from the edited files, and make the run in front of you pick the
// new numbers up (its combined effects recompute on the next read). Throws, naming the file
// and line, if a number the compiler won't take got in: then nothing has changed.
export function applyBalance(run) {
  recompileContent();
  run?.disqualifyChallenges?.();
  if (run) run.owned.version = (run.owned.version || 0) + 1;
}

export function resetBalance(run) {
  for (const f of originals.keys()) f.reset();
  originals.clear();
  REMOVED.clear();
  applyBalance(run);
}

const CSS = `
.jf-tune { position: fixed; inset: 0; z-index: 40; display: flex; justify-content: center; align-items: stretch; background: rgba(8, 10, 22, .7);
  font: 14px system-ui, sans-serif; color: #fff; padding: max(10px, env(safe-area-inset-top)) 10px max(10px, env(safe-area-inset-bottom)); box-sizing: border-box; }
.jf-tune[hidden] { display: none; }
.jf-tune .box { width: min(760px, 100%); display: flex; flex-direction: column; background: #161a2c; border: 1px solid #ffffff22; border-radius: 16px; overflow: hidden; }
.jf-tune header { display: flex; align-items: center; gap: 8px; padding: 12px 14px 8px; }
.jf-tune header h2 { margin: 0; font-size: 20px; flex: 1; }
.jf-tune button { font: inherit; color: #fff; background: #ffffff14; border: 1px solid #ffffff2a; border-radius: 10px; padding: 8px 12px; cursor: pointer; min-height: 38px; }
.jf-tune button.on { background: #3d8cff55; border-color: #5fb4ff; }
.jf-tune button.go { background: #2ff0c455; border-color: #2ff0c4; font-weight: 700; }
.jf-tune .note { padding: 0 14px 8px; font-size: 12px; opacity: .7; }
.jf-tune .note summary { cursor: pointer; }
.jf-tune .chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 8px; }
.jf-tune .chips button { padding: 5px 10px; min-height: 32px; font-size: 13px; }
.jf-tune input[type=search] { margin: 0 14px 8px; padding: 9px 12px; border-radius: 10px; border: 1px solid #ffffff30; background: #0006; color: #fff; font: inherit; }
.jf-tune .list { flex: 1; overflow-y: auto; padding: 0 8px 8px; -webkit-overflow-scrolling: touch; }
.jf-tune .row { border-bottom: 1px solid #ffffff10; }
.jf-tune .row .head { display: flex; align-items: center; gap: 10px; padding: 8px 6px; cursor: pointer; width: 100%; background: none; border: none; text-align: left; min-height: 0; }
.jf-tune .row .ic { font-size: 22px; width: 30px; text-align: center; }
.jf-tune .row .tx { flex: 1; }
.jf-tune .row .tx b { display: block; }
.jf-tune .row .tx span { display: block; font-size: 12px; opacity: .75; font-weight: 400; }
.jf-tune .row .dot { color: #ffd34d; }
.jf-tune .row.removed .tx b { text-decoration: line-through; opacity: .6; }
.jf-tune .rm { font-size: 12px; padding: 4px 8px; border: 1px solid #ffffff2a; border-radius: 8px; background: #ffffff14; white-space: nowrap; }
.jf-tune .fields { display: flex; flex-wrap: wrap; gap: 6px 14px; padding: 2px 6px 12px 46px; }
.jf-tune .fld { display: flex; align-items: center; gap: 6px; font-size: 12px; opacity: .95; }
.jf-tune .fld input { width: 76px; padding: 6px 8px; border-radius: 8px; border: 1px solid #ffffff30; background: #0006; color: #fff; font: inherit; font-size: 13px; }
.jf-tune .fld input.edited { border-color: #ffd34d; }
.jf-tune .hint { margin: 0 6px 6px 46px; padding: 6px 8px; border-radius: 8px; background: #ffffff0d; font-size: 12px; line-height: 1.35; min-height: 16px; }
.jf-tune .hint i { font-style: normal; opacity: .6; margin-right: 6px; }
.jf-tune .hint b { color: #5fb4ff; }
.jf-tune .status { padding: 6px 14px 0; font-size: 12px; min-height: 16px; color: #ffd34d; }
.jf-tune footer { display: flex; gap: 8px; padding: 10px 14px; border-top: 1px solid #ffffff18; }
.jf-tune footer .go { flex: 1; }
`;

const TAP = 'Tap a number to see what it does.';
const TIERS = ['common', 'rare', 'epic', 'legendary'];
const cap = (w) => w[0].toUpperCase() + w.slice(1);
// The top chips and the kinds each holds; Treasures and Jelly types have a second row of chips
const FILTERS = [['all', 'All', null], ['bug', 'Bugs', ['bug']], ['treasure', 'Treasures', ['treasure']], ['jelly', 'Jelly types', ['jelly', 'upgrade']], ['boss', 'Bosses', ['boss']], ['elite', 'Elites', ['elite']], ['levelup', 'Level-ups', ['levelup']]];
const kindsOf = (id) => FILTERS.find((f) => f[0] === id)?.[2];

export class BalanceEditor {
  constructor(parent) {
    if (!document.getElementById('jf-tune-css')) {
      const s = document.createElement('style');
      s.id = 'jf-tune-css'; s.textContent = CSS;
      document.head.appendChild(s);
    }
    this.el = document.createElement('div');
    this.el.className = 'jf-tune';
    this.el.hidden = true;
    parent.appendChild(this.el);
    this.filter = 'all';
    this.sub = 'all';
    this.query = '';
    this.openId = null;
    this.status = '';
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.addEventListener('input', (e) => { if (e.target.type === 'search') { this.query = e.target.value.trim().toLowerCase(); this.drawList(); } });
    this.el.addEventListener('change', (e) => this.change(e));
    this.el.addEventListener('focusin', (e) => this.explain(e.target));
  }

  // Tapping (or tabbing into) a number says what it does, in the row's one hint line.
  explain(input) {
    const hint = input.dataset?.f && input.closest('.row')?.querySelector('.hint');
    if (!hint) return;
    const f = this.groups[+input.dataset.g].fields[+input.dataset.f];
    hint.innerHTML = `<i>${f.label}</i>${f.hint ? f.hint.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>') : 'No note for this one yet.'}`;
  }

  get open() { return !this.el.hidden; }

  // run: the Run the new numbers apply to. onPlay(): close and play on; onBack(): back to the pause menu
  show(run, { onPlay, onBack } = {}) {
    this.run = run;
    run.devRun();   // a run played with tuned numbers doesn't count (no leaderboard, no run log)
    this.onPlay = onPlay;
    this.onBack = onBack;
    this.groups = balanceGroups();
    this.el.innerHTML = `<div class="box">
      <header><h2>⚖️ Balance editor</h2><button data-k="back">✕</button></header>
      <details class="note"><summary>How it works</summary>Type a number and it's live: the next bug spawns with it, treasures you hold use it at once, and a boss or elite uses a skill's new numbers from its next attack (its Health, from its next spawn or power-on). Level-up numbers land at the next level-up, and a jelly type's starting stats at the next run. Jelly types holds each type's starting stats and its Attack upgrades. ✕ Remove takes an elite out of the run or a card out of the offers until you restore it. Nothing is saved to the files — Copy changes lists your edits to make permanent. Tap a number to see what it does.</details>
      <input type="search" placeholder="Search bugs, treasures, jelly types, upgrades, bosses, elites and level-ups" value="${this.query}">
      <div class="chips">${FILTERS.map(([id, label]) => `<button data-f="${id}">${label}</button>`).join('')}</div>
      <div class="chips subs"></div>
      <div class="list"></div>
      <div class="status"></div>
      <footer><button data-k="back">Back to menu</button><button data-k="copy">Copy changes</button><button data-k="reset">Reset</button><button data-k="play" class="go">▶ Play with this</button></footer>
    </div>`;
    this.el.hidden = false;
    this.draw();
  }

  hide() { this.el.hidden = true; }

  items() {
    const q = this.query, f = this.filter;
    return this.groups.filter((g) => (f === 'all' || kindsOf(f).includes(g.kind)) && (this.sub === 'all' || g.sub === this.sub)
      && (!q || `${g.name} ${g.id}`.toLowerCase().includes(q)));
  }

  draw() {
    this.el.querySelectorAll('.chips:not(.subs) [data-f]').forEach((b) => b.classList.toggle('on', b.dataset.f === this.filter));
    const subs = this.el.querySelector('.subs');
    const ids = this.filter === 'treasure' ? TIERS : this.filter === 'jelly' ? Object.keys(CONTENT.jellies) : [];
    subs.hidden = !ids.length;
    subs.innerHTML = ids.length ? [['all', 'All'], ...ids.map((id) => [id, this.filter === 'jelly' ? `${CONTENT.jellies[id].icon} ${CONTENT.jellies[id].name.replace(' Jelly', '')}` : cap(id)])].map(([id, label]) => `<button data-s="${id}" class="${id === this.sub ? 'on' : ''}">${label}</button>`).join('') : '';
    this.drawStatus();
    this.drawList();
  }

  drawStatus() {
    const el = this.el.querySelector('.status');
    if (el) el.textContent = this.status || `${balanceChanges().length} change${balanceChanges().length === 1 ? '' : 's'} this session`;
  }

  drawList() {
    const list = this.el.querySelector('.list');
    if (!list) return;
    list.innerHTML = this.items().map((g) => {
      const gi = this.groups.indexOf(g);
      const removed = g.removeKey && REMOVED.has(g.removeKey);
      const key = `${g.kind}:${g.id}`, isOpen = key === this.openId;
      const fields = isOpen ? `<div class="hint">${TAP}</div><div class="fields">${g.fields.map((f, fi) =>
        `<label class="fld" title="${f.hint.replace(/\*\*/g, '')}">${f.label} <input type="number" step="any" data-g="${gi}" data-f="${fi}" value="${f.get()}" class="${f.edited() ? 'edited' : ''}"></label>`).join('')}</div>` : '';
      return `<div class="row${removed ? ' removed' : ''}" data-id="${g.id}" data-key="${key}">
        <button class="head" data-k="toggle"><span class="ic">${g.icon}</span><span class="tx"><b>${g.name}</b>${g.desc ? `<span>${g.desc}</span>` : ''}</span>${g.fields.some((f) => f.edited()) ? '<span class="dot">●</span>' : ''}${g.removeKey ? `<span class="rm" data-k="remove" data-g="${gi}">${removed ? '↩ Restore' : '✕ Remove'}</span>` : ''}<span>${isOpen ? '▾' : '▸'}</span></button>
        ${fields}
      </div>`;
    }).join('') || '<p style="padding:14px;opacity:.7">Nothing matches.</p>';
  }

  async click(e) {
    const rm = e.target.closest('[data-k="remove"]');
    if (rm) {
      toggleRemoved(this.groups[+rm.dataset.g]);
      try { applyBalance(this.run); this.status = ''; } catch (err) { this.status = err.message; }
      this.draw();
      return;
    }
    const b = e.target.closest('button');
    if (!b) return;
    const k = b.dataset.k;
    if (b.dataset.f) { this.filter = b.dataset.f; this.sub = 'all'; this.draw(); return; }
    if (b.dataset.s) { this.sub = b.dataset.s; this.draw(); return; }
    if (k === 'toggle') {
      const id = b.closest('.row').dataset.key;
      this.openId = this.openId === id ? null : id;
      this.drawList();
    } else if (k === 'back') { this.hide(); this.onBack?.(); }
    else if (k === 'play') { this.hide(); this.onPlay?.(); }
    else if (k === 'reset') { resetBalance(this.run); this.status = ''; this.draw(); }
    else if (k === 'copy') {
      const lines = balanceChanges();
      if (!lines.length) { this.status = 'No changes yet.'; this.drawStatus(); return; }
      try { await navigator.clipboard.writeText(lines.join('\n')); this.status = `Copied ${lines.length} change${lines.length === 1 ? '' : 's'}.`; }
      catch { this.status = lines.join('  ·  '); }
      this.drawStatus();
    }
  }

  change(e) {
    const input = e.target.closest('input[type=number]');
    if (!input) return;
    const f = this.groups[+input.dataset.g].fields[+input.dataset.f];
    const v = parseFloat(input.value);
    if (!Number.isFinite(v)) { input.value = f.get(); return; }
    f.set(v);
    try {
      applyBalance(this.run);
      this.status = '';
      input.classList.add('edited');
    } catch (err) {
      this.status = err.message;   // the compiler names the file and line; the game kept the old numbers
    }
    this.drawStatus();
    const row = input.closest('.row');
    if (row && f.edited() && !row.querySelector('.dot')) this.drawList();
  }
}
