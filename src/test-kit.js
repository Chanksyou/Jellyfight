// Dev: the test kit (pause menu → 🧪 Test kit, behind the dev password). Try any treasure or
// evolution on the run in front of you: add or take away copies and levels, see what you have,
// give level-up cards (any stat, at Common, Rare or Epic) or flat Attack damage and Fire rate, spawn a pack of bugs to try it on, turn the waves off and stop yourself dying. Nothing here is
// for players; it only changes the run it's opened on.
import { TREASURES, EVOLUTIONS, TREASURE_RARITY, RARITY, STAT_INFO, applyCard, cardAmount, cardText } from './stats.js';
import { jellyStats } from './jelly-types.js';
import { CONTENT } from './content.js';

const CSS = `
.jf-kit { position: fixed; inset: 0; z-index: 40; display: flex; justify-content: center; align-items: stretch; background: rgba(8, 10, 22, .7);
  font: 14px system-ui, sans-serif; color: #fff; padding: max(10px, env(safe-area-inset-top)) 10px max(10px, env(safe-area-inset-bottom)); box-sizing: border-box; }
.jf-kit[hidden] { display: none; }
.jf-kit .box { width: min(760px, 100%); display: flex; flex-direction: column; background: #161a2c; border: 1px solid #ffffff22; border-radius: 16px; overflow: hidden; }
.jf-kit header { display: flex; align-items: center; gap: 8px; padding: 12px 14px 8px; }
.jf-kit header h2 { margin: 0; font-size: 20px; flex: 1; }
.jf-kit button { font: inherit; color: #fff; background: #ffffff14; border: 1px solid #ffffff2a; border-radius: 10px; padding: 8px 12px; cursor: pointer; min-height: 38px; }
.jf-kit button.on { background: #3d8cff55; border-color: #5fb4ff; }
.jf-kit button.go { background: #2ff0c455; border-color: #2ff0c4; font-weight: 700; }
.jf-kit .tools, .jf-kit .chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 0 14px 8px; }
.jf-kit .chips button { padding: 5px 10px; min-height: 32px; font-size: 13px; }
.jf-kit .stats { display: none; flex: 1; padding: 0 8px 8px; overflow-y: auto; }
.jf-kit .list[hidden] { display: none; }
.jf-kit .stats.show { display: block; }
.jf-kit .stats .tiers { display: flex; gap: 6px; padding: 0 6px 6px; }
.jf-kit .stats .n { width: auto; min-width: 70px; }
.jf-kit .have { padding: 4px 14px 8px; font-size: 18px; line-height: 1.5; min-height: 28px; word-break: break-word; }
.jf-kit .have small { font-size: 12px; opacity: .6; }
.jf-kit input[type=search] { margin: 0 14px 8px; padding: 9px 12px; border-radius: 10px; border: 1px solid #ffffff30; background: #0006; color: #fff; font: inherit; }
.jf-kit .list { flex: 1; overflow-y: auto; padding: 0 8px 8px; -webkit-overflow-scrolling: touch; }
.jf-kit .row { display: flex; align-items: center; gap: 10px; padding: 8px 6px; border-bottom: 1px solid #ffffff10; }
.jf-kit .row .ic { font-size: 26px; width: 34px; text-align: center; }
.jf-kit .row .tx { flex: 1; min-width: 0; }
.jf-kit .row .tx b { display: block; }
.jf-kit .row .tx span { font-size: 12px; opacity: .75; }
.jf-kit .row .tag { font-size: 11px; padding: 1px 6px; border-radius: 6px; margin-left: 6px; color: #10121e; font-weight: 700; }
.jf-kit .row .n { width: 34px; text-align: center; font-weight: 800; }
.jf-kit .row button { width: 40px; padding: 6px 0; }
.jf-kit footer { display: flex; gap: 8px; padding: 10px 14px; border-top: 1px solid #ffffff18; }
.jf-kit footer .go { flex: 1; }
`;

const TAG = Object.fromEntries(TREASURE_RARITY.map((r) => [r.id, r.color]));
const FILTERS = [['all', 'All'], ['evolution', 'Evolutions'], ['common', 'Common'], ['rare', 'Rare'], ['epic', 'Epic'], ['legendary', 'Legendary'], ['upgrade', 'Element upgrades'], ['stats', 'Stats']];

export class TestKit {
  constructor(parent) {
    if (!document.getElementById('jf-kit-css')) {
      const s = document.createElement('style');
      s.id = 'jf-kit-css'; s.textContent = CSS;
      document.head.appendChild(s);
    }
    this.el = document.createElement('div');
    this.el.className = 'jf-kit';
    this.el.hidden = true;
    parent.appendChild(this.el);
    this.filter = 'all';
    this.tier = 0;   // the level-up card tier a stat's + and − give (RARITY index)
    this.query = '';
    this.el.addEventListener('click', (e) => this.click(e));
    this.el.addEventListener('input', (e) => { if (e.target.type === 'search') { this.query = e.target.value.trim().toLowerCase(); this.drawList(); } });
  }

  get open() { return !this.el.hidden; }

  // run: the Run to change. onPlay(): close and play on; onBack(): close back to the pause menu
  show(run, { onPlay, onBack }) {
    this.run = run;
    this.onPlay = onPlay;
    this.onBack = onBack;
    if (run.phase === 'dead' || run.phase === 'won' || run.phase === 'metamorph') this.newRun();
    else run.devRun();   // a run you've changed here no longer counts (no leaderboard, no run log)
    this.el.innerHTML = `<div class="box">
      <header><h2>🧪 Test kit</h2><button data-k="back">✕</button></header>
      <div class="tools">
        <button data-k="new">New test run</button>
        <button data-k="waves">Waves</button>
        <button data-k="god">Can't die</button>
        <button data-k="pack">Spawn 10 roaches</button>
        <button data-k="mix">Spawn a mixed pack</button>
        <button data-k="heal">Full Health</button>
        <button data-k="clear">Take everything off</button>
        <button data-k="resetStats">Reset stats</button>
      </div>
      <div class="have"></div>
      <input type="search" class="search" placeholder="Search treasures and evolutions" value="${this.query}">
      <div class="chips">${FILTERS.map(([id, label]) => `<button data-f="${id}">${label}</button>`).join('')}</div>
      <div class="list"></div>
      <div class="stats"></div>
      <footer><button data-k="back">Back to menu</button><button data-k="play" class="go">▶ Play with this</button></footer>
    </div>`;
    this.el.hidden = false;
    this.draw();
  }

  hide() { this.el.hidden = true; }

  // a clean run to test in: no element pick, no waves, no dying (turn them back on above)
  newRun() {
    const R = this.run;
    R.start();
    R.devRun();
    R.startPicked = true;
    R.devCalm = true;
    R.devGod = true;
  }

  items() {
    const q = this.query, f = this.filter;
    const evo = EVOLUTIONS.map((e) => ({ ...e, kind: 'evolution' }));
    const tre = TREASURES.map((t) => ({ ...t, kind: t.rarity }));
    return [...evo, ...tre].filter((t) => (f === 'all' || t.kind === f)
      && (!q || `${t.name} ${t.text} ${t.id}`.toLowerCase().includes(q)));
  }

  count(t) { return t.kind === 'evolution' ? (this.run.evolved.includes(t.id) ? 1 : 0) : this.run.owned.count(t.id); }

  draw() {
    const R = this.run, $ = (s) => this.el.querySelector(s);
    this.el.querySelector('[data-k="waves"]').classList.toggle('on', !R.devCalm);
    this.el.querySelector('[data-k="waves"]').textContent = R.devCalm ? 'Waves off' : 'Waves on';
    this.el.querySelector('[data-k="god"]').classList.toggle('on', !!R.devGod);
    this.el.querySelectorAll('[data-f]').forEach((b) => b.classList.toggle('on', b.dataset.f === this.filter));
    const evo = R.evolved.map((id) => EVOLUTIONS.find((e) => e.id === id)?.icon).join(' ');
    const tre = [...R.owned].map((id) => { const t = TREASURES.find((x) => x.id === id), n = R.owned.count(id); return t ? t.icon + (n > 1 ? `<small>×${n}</small>` : '') : ''; }).join(' ');
    $('.have').innerHTML = evo || tre ? `${evo}${evo && tre ? ' · ' : ''}${tre}` : '<small>Nothing yet: tap + to add a treasure or an evolution.</small>';
    this.drawList();
  }

  // Stats: one row per level-up card (+ or − gives one card at the chosen tier), then flat Attack damage and Fire rate
  drawStats() {
    const R = this.run, S = R.S, box = this.el.querySelector('.stats');
    const row = (key, stat, label, amount, text) => `<div class="row" data-stat="${stat}" data-key="${key}">
      <div class="ic">${STAT_INFO[stat].icon}</div><div class="tx"><b>${label}</b><span>${text}</span></div>
      <button data-k="statMinus">−</button><div class="n">${STAT_INFO[stat].fmt(S[stat])}</div><button data-k="statPlus">+</button></div>`;
    const cards = Object.keys(CONTENT.levelups.cards).map((stat) => {
      const a = cardAmount(stat, CONTENT.levelups.cards[stat].amounts[this.tier] || CONTENT.levelups.cards[stat].amounts.find((x) => x) || 0, S[stat], S.dodgeCap);
      return row('card', stat, STAT_INFO[stat].name, a, cardText({ stat, amount: a }));
    });
    box.innerHTML = `<div class="tiers">${RARITY.map((r, i) => `<button data-tier="${i}" class="${i === this.tier ? 'on' : ''}">${r.name || r.id}</button>`).join('')}</div>`
      + row('flat', 'bubbleDamage', 'Flat Attack damage', 5, '±5 straight onto Attack damage')
      + row('flat', 'fireRate', 'Flat Fire rate', 1, '±1 blow a second straight onto Fire rate')
      + cards.join('');
  }

  drawList() {
    const list = this.el.querySelector('.list');
    if (!list) return;
    const stats = this.filter === 'stats';
    list.hidden = stats;
    this.el.querySelector('.stats').classList.toggle('show', stats);
    this.el.querySelector('.search')?.toggleAttribute('hidden', stats);
    if (stats) { this.drawStats(); return; }
    list.innerHTML = this.items().map((t) => {
      const n = this.count(t), max = t.kind === 'evolution' ? 1 : t.stack;
      const tag = t.kind === 'evolution' ? `<span class="tag" style="background:#2ff0c4">Evolution</span>` : `<span class="tag" style="background:${TAG[t.rarity]}">${t.rarity}${t.kind === 'upgrade' ? ' · upgrade' : ''}</span>`;
      const text = t.levels?.length > 1 && n > 0 ? t.levelText[Math.min(n, t.levels.length) - 1] : t.text;
      return `<div class="row" data-id="${t.id}" data-kind="${t.kind === 'evolution' ? 'evolution' : 'treasure'}">
        <div class="ic">${t.icon}</div>
        <div class="tx"><b>${t.name}${tag}</b><span>${text}</span></div>
        <button data-k="minus" ${n ? '' : 'disabled'}>−</button><div class="n">${n ? (t.levels?.length > 1 ? `Lv${n}` : n) : ''}</div><button data-k="plus" ${n >= max ? 'disabled' : ''}>+</button>
      </div>`;
    }).join('') || '<p style="padding:14px;opacity:.7">Nothing matches.</p>';
  }

  click(e) {
    const b = e.target.closest('button');
    if (!b) return;
    const R = this.run, k = b.dataset.k;
    if (b.dataset.tier) { this.tier = +b.dataset.tier; this.draw(); return; }
    const st = b.closest('[data-stat]');
    if (st && (k === 'statPlus' || k === 'statMinus')) { this.giveStat(st.dataset.key, st.dataset.stat, k === 'statPlus' ? 1 : -1); return; }
    if (b.dataset.f) { this.filter = b.dataset.f; this.draw(); return; }
    const row = b.closest('.row');
    if (row && (k === 'plus' || k === 'minus')) { this.change(row.dataset.kind, row.dataset.id, k === 'plus' ? 1 : -1); return; }
    if (k === 'back') { this.hide(); this.onBack?.(); return; }
    if (k === 'play') { this.hide(); this.onPlay?.(); return; }
    if (k === 'new') this.newRun();
    else if (k === 'waves') R.devCalm = !R.devCalm;
    else if (k === 'god') R.devGod = !R.devGod;
    else if (k === 'heal') R.health = R.S.health;
    else if (k === 'resetStats') R.stats = jellyStats(R.jelly);
    else if (k === 'clear') { R.owned.clear(); R.evolved.length = 0; R.health = Math.min(R.health, R.S.health); }
    else if (k === 'pack') this.spawn(['roach']);
    else if (k === 'mix') this.spawn(CONTENT.waves.bugs.filter((w) => w.act === R.stage.id).map((w) => w.id));
    R.refreshHud();
    this.draw();
  }

  // add (+1) or take away (-1) a copy, a level or an evolution
  change(kind, id, d) {
    const R = this.run;
    if (kind === 'evolution') {
      const i = R.evolved.indexOf(id);
      if (d > 0 && i < 0) R.evolved.push(id);
      if (d < 0 && i >= 0) R.evolved.splice(i, 1);
    } else if (d > 0) R.owned.add(id);
    else R.owned.remove(id);
    R.health = Math.min(Math.max(R.health, 1), R.S.health);
    R.refreshHud();
    this.draw();
  }

  // add (+1) or take away (-1) one level-up card at the chosen tier, or a flat bit of Attack damage / Fire rate
  giveStat(key, stat, d) {
    const R = this.run, info = CONTENT.levelups.cards[stat];
    const amount = key === 'flat' ? (stat === 'fireRate' ? 1 : 5) : cardAmount(stat, info.amounts[this.tier] || info.amounts.find((x) => x) || 0, R.S[stat], R.S.dodgeCap, R.baseStats);
    if (key === 'flat') R.stats[stat] += d * amount;
    else applyCard(R.stats, { stat, amount: d * amount }, R.baseStats);
    R.stats.fireRate = Math.max(0.1, R.stats.fireRate);
    R.stats.bubbleDamage = Math.max(1, R.stats.bubbleDamage);
    R.stats.bubbles = Math.max(1, R.stats.bubbles);
    R.stats.health = Math.max(1, R.stats.health);
    if (stat === 'health' && d > 0) R.heal?.(amount);
    R.health = Math.min(Math.max(R.health, 1), R.S.health);
    R.refreshHud();
    this.draw();
  }

  // ten bugs in a ring a little way in front of the jelly, of the given kinds in turn
  spawn(types) {
    const R = this.run, P = R.player.position, f = R.player.facing;
    for (let k = 0; k < 10; k++) {
      const a = f + (k / 10 - 0.5) * 1.6, d = 0.28 + (k % 3) * 0.04;
      R.enemies.spawn(types[k % types.length], P.clone().set(P.x + Math.sin(a) * d, P.y, P.z + Math.cos(a) * d));
    }
  }
}
