// The pause menu's character sheet: who you are (portrait, Level, Health, XP), what you can do (one tile per stat,
// with what it has gained since the run began), and what you carry (a shelf of Treasure icons, one read at a time).
// It only reads the run; treasure-bag.js says what each Treasure does.
import { bagRows } from './treasure-bag.js';
import { art, icon, rewardFrame } from './icons.js';
import { esc } from './leaderboard.js';
import { STAT_INFO, TREASURES, xpToNext } from './stats.js';
import { CONTENT } from './content.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const RARITY_NAME = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };

// "Boss in 3:20" (or "Stage door in …") for the title row; empty once the boss is up
export function whereHtml(run) {
  if (run.phase !== 'explore') return '';
  const left = Math.max(0, Math.ceil(run.duration - run.t));
  return `${icon('clock')}${run.stage.stageDoor ? 'Stage door' : 'Boss'} in ${clock(left)}`;
}

// The jelly's stats as they stand now (Treasures and upgrades included), as tiles: Attack damage, Fire rate, Range
// (a tentacle jelly's reach), Move speed, Crit chance once there is any, then any other stat that differs from where the jelly
// started. group: a = what it deals, b = how it moves and holds up, c = luck. gain: how far it has moved from the start.
const PCT = new Set(['bubbleDamage', 'fireRate', 'range', 'moveSpeed', 'jumpHeight', 'burnDamage']);
const EXTRA = [['shield', 'b'], ['dodge', 'b'], ['regen', 'b'], ['jumpHeight', 'b'], ['bubbles', 'a'], ['pierce', 'a'], ['burnDamage', 'a'], ['luck', 'c']];
const sign = (d, unit = '') => `${d >= 0 ? '+' : '−'}${+Math.abs(d).toFixed(1)}${unit}`;
const move = (now, was, k) => (Math.abs(now - was) < 1e-6 ? '' : PCT.has(k) ? sign((now / was - 1) * 100, '%') : sign(k === 'regen' ? (now - was) * 5 : now - was, k === 'dodge' ? '%' : ''));
export function statTiles(run) {
  const S = run.S, base = run.baseStats, melee = run.attack?.kind === 'tentacle', hit = run.attack?.hit ?? 1;
  const tile = (k, g, now = S[k], was = base[k]) => ({ k, g, name: STAT_INFO[k].name, icon: STAT_INFO[k].icon, value: STAT_INFO[k].fmt(now), gain: move(now, was, k), n: now });
  const tiles = [
    tile('bubbleDamage', 'a', S.bubbleDamage * hit, base.bubbleDamage * hit),
    tile('fireRate', 'a'),
    melee ? tile('range', 'a', S.reach, base.reach) : tile('range', 'a'),
    tile('moveSpeed', 'b'),
  ];
  const crit = Math.max(...Object.values(run.mods.hits).map((h) => h.crit?.chance || 0));
  if (crit > 0) tiles.push({ k: 'crit', g: 'a', name: 'Crit chance', icon: '🎯', value: `${Math.round(Math.min(1, crit) * 100)}%`, gain: sign(Math.min(1, crit) * 100, '%'), n: crit });
  for (const [k, g] of EXTRA) if (!(melee && k === 'bubbles') && Math.abs(S[k] - base[k]) > 1e-6) tiles.push(tile(k, g));
  return tiles;
}

// every stat tile's number as it stands, so the next pause can tell which ones moved
export const statSnapshot = (run) => Object.fromEntries(statTiles(run).map((t) => [t.k, +t.n.toFixed(4)]));

// a Deep run's Depth and the Pressures chosen for it, on one line, so the player can check what they picked (Depth 0: nothing)
function deepLine(run) {
  if (!run.depth) return '';
  // each Pressure as its icon and rank (names would not fit a phone's line); the names are its label and tooltip
  const on = CONTENT.pressures.filter((p) => run.pressures?.[p.id]), names = on.map((p) => `${p.name}${p.ranks.length > 1 ? ` ${run.pressures[p.id]}` : ''}`).join(', ');
  return `<div class="pz-deep" role="img" aria-label="${esc(`Depth ${run.depth}: ${names}`)}" title="${esc(names)}">${icon('trident')}<b>Depth ${run.depth}</b><span>${on.map((p) => `<i>${art('pressures', p.id, p.icon, true)}${p.ranks.length > 1 ? `<sub>${run.pressures[p.id]}</sub>` : ''}</i>`).join('')}</span></div>`;
}

// seen: statSnapshot from the last pause of this run (null the first time): a tile whose number moved since gets a pulse
export function sheetHtml(run, { face = '', name = 'Jelly', seen = null } = {}) {
  const S = run.S, max = Math.ceil(S.health), hp = Math.max(0, Math.min(max, Math.ceil(run.health)));
  const need = xpToNext(run.level), xp = Math.max(0, Math.min(need, run.xp));
  // the Attack upgrades taken (a short row above the Treasures) read in the same description box, so the two lists share one numbering
  const ups = (run.upgrades || []).map((id) => CONTENT.upgrades.find((u) => u.id === id)).filter(Boolean).map((u) => ({ id: u.id, icon: u.icon, name: u.name, tag: 'Attack upgrade', text: u.text, lines: [], rarity: 'upgrade' }));
  const treasures = bagRows(run).map((r) => ({ ...r, rarity: TREASURES.find((t) => t.id === r.id)?.rarity || 'legendary' }));
  const rows = [...ups, ...treasures];
  const tiles = statTiles(run).map((t, i) => `<div class="pz-stat ui-enter${seen && seen[t.k] !== +t.n.toFixed(4) ? ' changed' : ''}" style="--i:${i + 1}" data-g="${t.g}" data-k="${t.k}"><i aria-hidden="true">${art('stats', t.k, t.icon, true)}</i>${t.gain ? `<em>${esc(t.gain)}</em>` : ''}<b>${esc(t.value)}</b><span>${esc(t.name)}</span></div>`).join('');
  const picture = (r, small) => art(r.evolution ? 'evolutions' : r.rarity === 'upgrade' ? 'upgrades' : 'treasures', r.id, r.icon, small);
  const btn = (r, i) => `<button class="pz-t${rewardFrame(r)}" data-id="${esc(r.id)}" data-pick="${i}" data-r="${r.rarity}" aria-pressed="${i === 0}" aria-label="${esc(r.name)}">${picture(r, true)}${r.tag.startsWith('×') ? `<sub>${esc(r.tag.slice(1))}</sub>` : ''}</button>`;
  const detail = rows.map((r, i) => `<div class="pz-detail" data-id="${esc(r.id)}" data-r="${r.rarity}"${i ? ' hidden' : ''}><i aria-hidden="true">${picture(r, false)}</i><div><div class="n">${esc(r.name)}<span class="tag">${esc(r.tag.startsWith('×') ? `${RARITY_NAME[r.rarity]} ${r.tag}` : r.tag || RARITY_NAME[r.rarity])}</span></div><p>${esc(r.text)}</p>`
    + r.lines.map((l) => `<div class="g">${esc(l.text)}${l.k != null ? `<u style="--k:${Math.max(0, Math.min(1, l.k)).toFixed(3)}"></u>` : ''}</div>`).join('') + '</div></div>').join('');
  return `<section class="pz-card ui-panel ui-enter">
    <div class="pz-id">
      <div class="pz-face">${face ? `<img src="${face}" alt="">` : ''}<b class="pz-lv" aria-label="Level ${run.level}">${run.level}</b></div>
      <div class="pz-vitals">
        <div class="pz-name">${esc(name)}</div>
        <div class="ui-bar ui-bar--tall" data-kind="health" style="--value:${(hp / max).toFixed(3)}"><i></i><span>${hp} / ${max} Health</span></div>
        ${deepLine(run)}
        <div class="pz-xp"><div class="ui-bar" data-kind="xp" style="--value:${(xp / need).toFixed(3)}"><i></i></div><span>${Math.max(0, Math.ceil(need - xp))} XP to Level ${run.level + 1}</span></div>
      </div>
    </div>
    <div class="pz-stats">${tiles}</div>
  </section>
  <section class="pz-card ui-panel ui-enter" style="--i:2">
    ${ups.length ? `<h3 class="pz-h">Attack upgrades<small>${ups.length} taken</small></h3><div class="pz-ups">${ups.map((r, i) => btn(r, i)).join('')}</div>` : ''}
    <h3 class="pz-h">Treasures<small>${treasures.length} carried</small></h3>
    ${treasures.length ? `<div class="pz-shelf">${treasures.map((r, i) => btn(r, ups.length + i)).join('')}</div>` : '<p class="pz-none">No Treasures yet. Open the chests you find.</p>'}
    ${rows.length ? detail : ''}
  </section>`;
}
