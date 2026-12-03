// The pause menu's summary of the run so far: Health, Level, the time to the boss (or stage door),
// the jelly's stats as they stand now, and what you carry as icons. It only reads the run; treasure-bag.js lists what each one does.
import { bagRows } from './treasure-bag.js';
import { icon } from './icons.js';
import { esc } from './leaderboard.js';
import { STAT_INFO } from './stats.js';

const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export function summaryHtml(run) {
  const max = Math.ceil(run.S.health), hp = Math.max(0, Math.min(max, Math.ceil(run.health)));
  const exploring = run.phase === 'explore';
  const left = Math.max(0, Math.ceil(run.duration - run.t));
  const items = bagRows(run).map((r) => `<span class="ps-item" role="img" aria-label="${esc(r.name)}">${r.icon}${r.tag.startsWith('×') ? `<sub>${esc(r.tag)}</sub>` : ''}</span>`).join('');
  return `<div class="ps-row">
    <div class="ps-hp"><span class="ui-label">Health</span><div class="ui-bar ui-bar--tall" data-kind="health" style="--value:${(hp / max).toFixed(3)}"><i></i><span>${hp} / ${max}</span></div></div>
    <span class="ui-chip">${icon('star')}Level ${run.level}</span>
    ${exploring ? `<span class="ui-chip">${icon('clock')}${run.stage.stageDoor ? 'Stage door' : 'Boss'} in ${clock(left)}</span>` : ''}
  </div>${items ? `<div class="ps-items">${items}</div>` : ''}`;
}

// The jelly's stats as they stand now (Treasures and upgrades included): Attack damage, Fire rate, Range, Health and Move speed,
// then Crit chance and any other stat that differs from where the jelly started. A tentacle jelly shows its reach for Range.
const EXTRA = ['bubbles', 'shield', 'regen', 'dodge', 'jumpHeight', 'luck', 'pierce', 'burnDamage'];
export function statsHtml(run) {
  const S = run.S, base = run.baseStats, melee = run.attack?.kind === 'tentacle', f = (k, v = S[k]) => STAT_INFO[k].fmt(v);
  const tiles = [
    ['Attack damage', f('bubbleDamage', S.bubbleDamage * (run.attack?.hit ?? 1))],
    ['Fire rate', f('fireRate')],
    ['Range', melee ? f('reach') : f('range')],
    ['Health', f('health')],
    ['Move speed', f('moveSpeed')],
  ];
  const crit = Math.max(...Object.values(run.mods.hits).map((h) => h.crit?.chance || 0));
  if (crit > 0) tiles.push(['Crit chance', `${Math.round(Math.min(1, crit) * 100)}%`]);
  for (const k of EXTRA) if (!(melee && k === 'bubbles') && Math.abs(S[k] - base[k]) > 1e-6) tiles.push([STAT_INFO[k].name, f(k)]);
  return tiles.map(([n, v]) => `<div class="ps-stat"><span>${esc(n)}</span><b>${esc(v)}</b></div>`).join('');
}
