// What the pause menu's Treasure shelf says about what you carry: every treasure and evolution you have, with its icon,
// name, copies or level, what it does, and for those that grow during the run (grow-on-kills, per)
// what they have given you so far and how near the next step is. It only reads the run's own
// counters (Run.growCount/growTotal, Run.perSource): nothing here changes them.
import { TREASURES, EVOLUTIONS, STAT_INFO, xpToNext } from './stats.js';

const statName = (k) => (k === 'health' ? 'max Health' : STAT_INFO[k]?.name || k);
const num = (v) => `${+v.toFixed(2)}`;
const plus = (v, pct, stat) => `+${num(v)}${pct ? '%' : ''} ${statName(stat)}`;
const bugs = (n) => `${n} ${n === 1 ? 'bug' : 'bugs'}`;
const PER_FROM = {
  'max-health': (n) => `from ${Math.round(n)} max Health`,
  'move-speed-bonus': (n) => `from +${Math.round(n)}% Move speed`,
  levels: (n) => `from ${n} ${n === 1 ? 'Level' : 'Levels'} gained`,
  chests: (n) => `from ${n} ${n === 1 ? 'Treasure' : 'Treasures'} found`,
};

// lines for what `id` has grown this run: { text, k } (k: 0..1 toward the next step, for a bar)
function growing(run, id) {
  const M = run.mods, out = [];
  const G = M.growth.filter((g) => g.owner === id);
  if (G.length) {
    const g0 = G[0], total = G.reduce((s, g) => s + (run.growTotal[g.key] || 0), 0);
    const live = G.filter((g) => g.cap == null || (run.growTotal[g.key] || 0) < g.cap);
    if (g0.cap != null) {
      const most = g0.cap * G.length;
      out.push({ text: `+${num(total)} / ${plus(most, g0.percent, g0.stat)}${live.length ? '' : ' (max)'}`, k: total / most });
    } else {
      out.push({ text: `So far: ${plus(total, g0.percent, g0.stat)}` });
      // copies count their own kills: the one nearest its next step
      const g = live.reduce((a, b) => ((run.growCount[b.key] || 0) > (run.growCount[a.key] || 0) ? b : a));
      const have = run.growCount[g.key] || 0;
      if (g.elite && g.kills === 1) out.push({ text: `Next ${plus(g.amount, g.percent, g.stat)} with the next Elite you beat` });
      else out.push({ text: `Next ${plus(g.amount, g.percent, g.stat)} in ${g.elite ? `${g.kills - have} Elites` : bugs(g.kills - have)}`, k: have / g.kills });
    }
  }
  const P = M.per.filter((c) => c.owner === id);
  if (P.length) {
    const c = P[0], S = run.S, src = run.perSource(c.of, S), each = c.amount * P.length, full = c.most != null && src / c.every >= c.most;
    out.push({ text: `Now: ${plus((full ? c.most : src / c.every) * each, c.percent, c.stat)}, ${PER_FROM[c.of](src)}${full ? ' (max)' : ''}` });
    if (c.of === 'levels' && !full) { const need = xpToNext(run.level); out.push({ text: `Next ${plus(each, c.percent, c.stat)} at Level ${run.level + 1}: ${Math.max(0, Math.ceil(need - run.xp))} XP to go`, k: run.xp / need }); }
    if (c.of === 'chests' && !full) out.push({ text: `Next ${plus(each, c.percent, c.stat)} with the next Treasure you open` });
  }
  const LC = M.luckCrit;   // crit-per-luck (Pressed Clover): what your Luck gives now
  if (LC && M.owners.luckCrit === id) { const luck = Math.max(0, run.S.luck); out.push({ text: `Now: +${num(LC.given * 100)}% Crit chance, from ${Math.round(luck)} Luck${LC.given >= LC.most ? ' (max)' : ''}`, k: LC.given / LC.most }); }
  if (M.bounty && M.owners.bounty === id) {
    const total = M.bounty.pays.reduce((s, b) => s + (run.growTotal[b.key] || 0), 0), most = M.bounty.pays.reduce((s, b) => s + b.cap, 0);
    out.push(most < Infinity ? { text: `+${num(total)} / ${plus(most, false, M.bounty.stat)}${total < most ? '' : ' (max)'}`, k: total / most } : { text: `So far: ${plus(total, false, M.bounty.stat)}` });
  }
  const cd = run.cooldowns()[id];
  if (cd?.spent) out.push({ text: 'Already used' });
  return out;
}

// what the pause menu lists, evolutions first (as the HUD shows them)
export function bagRows(run) {
  const rows = [];
  for (const id of run.evolved || []) {
    const e = EVOLUTIONS.find((x) => x.id === id);
    if (e) rows.push({ id, evolution: true, icon: e.icon, name: e.name, tag: 'Evolution', text: e.text, lines: growing(run, id) });
  }
  for (const id of run.owned) {
    const t = TREASURES.find((x) => x.id === id);
    if (!t) continue;
    const n = run.owned.count(id), top = t.levels.length, lines = growing(run, id);
    let tag = n > 1 ? `×${n}` : '', text = t.text;
    if (top > 1) {
      const at = Math.min(n, top);
      tag = `Level ${at}${at === top ? ' (max)' : ''}`;
      text = t.levelText[at - 1];
    }
    rows.push({ id, icon: t.icon, name: t.name, tag, text, lines });
  }
  return rows;
}
