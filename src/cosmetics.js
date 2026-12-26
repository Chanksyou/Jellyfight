import { refundStarters } from './cloud-save.js';
// Earned and bought cosmetics: which creator options a player has unlocked, and what a locked
// one asks for. The registry is plain data keyed by the same option ids the look
// descriptor uses (character.js OPTIONS), so an option means the same thing in the
// creator, in the saved look and in a leaderboard row: everything travels as the
// descriptor (normalizeLook in character.js), never as creator state. A look a
// player already wears stays valid if its option later becomes an award —
// normalizeLook never gates; only the creator gates changing to a locked option.
//
// Two kinds of locked option:
//  - golden awards (NEEDS), earned by feats and never sold: proof of what you did
//  - shop looks (PRICES), bought with Pearls, which every run that ends pays (pearlsFor)
//
// A requirement is an object over the player's feats: their lifetime totals in this browser
// (FEATS_KEY, kept by run.js as runs end and acts change), their best run (the same entry the
// leaderboard keeps, leaderboard.js BEST_KEY) and their Treasure book (collection.js):
//   { wins: 3 }            won this many runs (beat the last act's boss)
//   { runs: 25 }           played this many runs to the end
//   { kills: 1000 }        cleared this many bugs, all runs together
//   { elites: 10 }         beaten this many Elites, all runs together
//   { elite_kettle: 10 }   beaten this Elite kind this many times
//   { flawless: 1 }        beaten a boss without losing Health in the fight
//   { bestScore: 10000 }   a personal best of at least this
//   { bestLevel: 8 }       reached this level in a run
//   { bestKills: 100 }     this many kills in one run
//   { boss: 'vacuum' }     beaten this boss (a stage's boss kind), or every one of a list of them
//   { flawless_farbell: 1 }  beaten this boss without losing Health in the fight
//   { winAs: 'moon' }      won a run as this species
//   { book: 0.5 }          found this share of all Treasures
//   { allGold: true }      earned every other golden award
// Every key present must hold; no entry in NEEDS or PRICES = always unlocked.
//
// The awards and the shop's looks are their own items, so nothing a player could already pick gets
// locked. Making a cosmetic an award or a shop look is one line here; the item itself is built in
// character.js.
import { BEST_KEY } from './leaderboard.js';
import { found } from './collection.js';
import { CONTENT } from './content.js';
import { APARTMENT, LIGHT_OPEN, WORLDS } from './stages.js';
import { ACHIEVEMENTS, earnedAchievements } from './achievements.js';
import { OPTIONS, SPECIES, PRINTS } from './character.js';

export const NEEDS = {
  top: {
    goldcrown: { wins: 1 }, laurel: { kills: 1000 }, goldantlers: { kills: 5000 },
    earmuffs: { boss: 'vacuum' }, duck: { boss: 'hair' }, sharkfin: { boss: 'shark' }, headset: { boss: 'encore' },
    goldbook: { book: 1 }, goldkettle: { elite_kettle: 10 }, tiara: { flawless: 1 },
    crown_nettle: { winAs: 'nettle' }, crown_moon: { winAs: 'moon' }, crown_lion: { winAs: 'lion' },
    crown_box: { winAs: 'box' }, crown_crystal: { winAs: 'crystal' }, crown_egg: { winAs: 'egg' },
  },
  eyes: { goldmask: { wins: 3 }, shades: { runs: 25 }, goldspecs: { book: 0.5 }, pixelshades: { elite_controller: 10 } },
  mouth: { goldtooth: { elites: 10 } },
  finish: { gilded: { allGold: true } },
};

// The shop: what each look costs in Pearls
export const PRICES = {
  top: { bottlecap: 60, thimble: 60, paperboat: 60, stickynote: 60, showercap: 150, shell: 150, starfish: 150, sock: 150, lampshade: 300, fishbowl: 300, coral: 300 },
  eyes: { googly: 60, hearts: 60, stars: 150, snorkel: 150, monocle: 150, glasses3d: 150 },
  mouth: { moustache: 60, tongue: 60, bubblegum: 150 },
  pattern: { spots: 100, hearts: 100, stars: 100, zigzag: 100, spiral: 100 },
  body: { onion: 150, bubble: 150, gem: 150, comb: 300 },
  arms: { streamers: 60, pompoms: 100 },
  tentacles: { beaded: 100, ribbon: 100 },
};

// The new world's ("Again, Little Light"): every one of them has to be won there. Either it is an award, by a deed
// alone (`need`), or a deed there opens it (`opens`) and from then on it is for sale (`cost`, in the same Pearls as
// everything else). They stay out of the apartment's golden set (allGold), and out of sight until the new world is open to players.
const beat = (...elites) => Object.fromEntries(elites.map((k) => ['elite_' + k, 1])), often = (elite) => ({ ['elite_' + elite]: 5 });
export const LIGHT = {
  top: {
    fernring: { opens: beat('veilcrane'), cost: 150 }, lanternbuds: { opens: beat('lampback'), cost: 200 }, veilplumes: { need: often('veilcrane') }, tanglecrown: { need: { boss: 'tanglecrown' } },
    ghostcaps: { opens: beat('barrowback'), cost: 150 }, gloammoth: { opens: beat('gloamwing'), cost: 250 }, sourlily: { opens: beat('wickmother'), cost: 200 }, drownedcandles: { need: often('wickmother') },
    saltspires: { opens: beat('saltwright'), cost: 200 }, driftantlers: { opens: beat('wrackhound'), cost: 250 }, ghostshell: { opens: beat('shellwarden'), cost: 300 }, stillclaw: { need: { boss: 'stillclaw' } },
    pearlcrest: { opens: beat('broodkeeper'), cost: 250 }, nightray: { opens: beat('nightmantle'), cost: 300 }, heldpearls: { opens: beat('holdfast'), cost: 300 }, lastdark: { need: { flawless_farbell: 1 } },
  },
  eyes: { loom: { opens: beat('loomwalker'), cost: 150 }, wrack: { opens: beat('wrackhound'), cost: 150 }, tideeyes: { need: { boss: ['tanglecrown', 'underbell', 'stillclaw', 'farbell'] } } },
  pattern: {
    rootlight: { opens: beat('lampback'), cost: 150 }, dewweb: { need: often('loomwalker') }, mothwing: { need: often('gloamwing') }, kept: { need: { boss: 'underbell' } },
    weavecracks: { need: often('wrackhound') }, saltbloom: { opens: beat('saltwright'), cost: 150 }, ebbsand: { opens: beat('broodkeeper'), cost: 150 }, swalloweddawn: { opens: { boss: 'farbell' }, cost: 300 },
  },
  finish: { saltglass: { need: often('saltwright') }, nightglass: { need: often('nightmantle') }, nacre: { need: { boss: 'farbell' } } },
  body: { elderbell: { opens: beat('veilcrane', 'lampback', 'loomwalker'), cost: 400 } },
  arms: { veils: { opens: { boss: 'underbell' }, cost: 200 }, wardenarms: { need: often('shellwarden') } },
  tentacles: { lightline: { need: often('lampback') }, kelp: { opens: beat('holdfast'), cost: 200 } },
};
const light = (key, id) => (Object.hasOwn(LIGHT[key] || {}, id) ? LIGHT[key][id] : null);
export const ofLight = (key, id) => !!light(key, id);
// may the wardrobe show it (one of the new world's, only once that is open to players)
export const shown = (key, id) => LIGHT_OPEN || !light(key, id);

// What a run pays in Pearls (run.js credits it as it goes: bugs and Elites as they fall, a boss when
// it's beaten, the rest as the run ends). Score never feeds it, so a hard run still pays.
export const PEARLS = { run: 5, bugs: 10, elite: 3, boss: 10, firstBoss: 25, win: 20 };   // bugs: one Pearl per this many cleared
export const pearlsFor = ({ kills = 0, elites = 0, bosses = 0, firstBosses = 0, ended = false, won = false }) =>
  Math.floor(kills / PEARLS.bugs) + elites * PEARLS.elite + bosses * PEARLS.boss + firstBosses * PEARLS.firstBoss + (ended ? PEARLS.run : 0) + (won ? PEARLS.win : 0);

export const FEATS_KEY = 'jellyrun.feats';
const ZERO = { runs: 0, wins: 0, kills: 0, elites: 0, flawless: 0 };

// lifetime totals in this browser
export function lifetime() {
  try { const f = JSON.parse(localStorage.getItem(FEATS_KEY)); return { ...ZERO, ...(f && typeof f === 'object' ? f : {}) }; } catch { return { ...ZERO }; }
}
// add to them (run.js: a run's bugs as it goes, an Elite beaten, a run ended or won)
export function addFeats(delta) {
  const f = lifetime();
  // the totals above, and per-kind counts: elite_<kind> (Elites beaten), won_<species> (runs won as it), flawless_<boss>
  for (const k of Object.keys(delta)) if (delta[k] > 0 && (k in ZERO || /^(elite|won|flawless)_\w+$/.test(k))) f[k] = (f[k] || 0) + delta[k];
  try { localStorage.setItem(FEATS_KEY, JSON.stringify(f)); } catch {}
  return f;
}

// The player's feats: lifetime totals, their best run and their Treasure book.
export function feats() {
  let b = null;
  try { b = JSON.parse(localStorage.getItem(BEST_KEY)) || null; } catch {}
  const L = lifetime(), book = found(), all = CONTENT.treasures.length;
  const f = {
    ...L, achievements: Object.entries(earnedAchievements()).filter(([,date])=>date).map(([id])=>id),
    won: !!b?.won, bestScore: b?.score || 0, bestLevel: b?.level || 0, bestKills: b?.kills || 0,
    boss: Array.isArray(book.bosses) ? book.bosses : [],
    winAs: Object.keys(L).filter((k) => k.startsWith('won_') && L[k] > 0).map((k) => k.slice(4)),
    book: all ? CONTENT.treasures.filter((t) => book.treasures?.includes(t.id)).length / all : 0,
  };
  f.allGold = Object.entries(NEEDS).every(([key, ids]) => Object.entries(ids).every(([id, need]) => need.allGold || meets(need, f)));
  return f;
}

const meets = (need, f) => Object.entries(need).every(([k, v]) => (v === true ? !!f[k] : Array.isArray(v) ? v.every((one) => (f[k] || []).includes(one)) : typeof v === 'string' ? (f[k] || []).includes(v) : (f[k] || 0) >= v));

// Trophy prints follow existing wins. Keep them out of the golden set and its end-of-run queue.
export const requirement = (key, id) => key === 'pattern' && Object.hasOwn(PRINTS,id)
  ? { achievements: PRINTS[id][1] } : NEEDS[key]?.[id] || light(key, id)?.need || null;
export const price = (key, id) => PRICES[key]?.[id] || light(key, id)?.cost || 0;
// what has to be done in the new world before a look there is for sale, or null: for sale to anyone, or already open
export const closed = (key, id, f = null) => { const need = light(key, id)?.opens; return need && !meets(need, f || feats()) ? need : null; };

// The Pearl bank: how many a player has and which shop looks they've bought ('key:id')
export const PEARLS_KEY = 'jellyrun.pearls';
export function bank() {
  try { const b = JSON.parse(localStorage.getItem(PEARLS_KEY)); if (b && typeof b === 'object') return { pearls: Math.max(0, b.pearls | 0), bought: Array.isArray(b.bought) ? b.bought : [] }; } catch {}
  return { pearls: 0, bought: [] };
}
const keepBank = (b) => { try { localStorage.setItem(PEARLS_KEY, JSON.stringify(b)); } catch {} return b; };
export const addPearls = (n) => { const b = bank(); if (n > 0) b.pearls += n | 0; return keepBank(b); };
// buy a shop look; false when it isn't for sale, is already yours or costs more than you have
export function buy(key, id) {
  const b = bank(), cost = price(key, id), k = `${key}:${id}`;
  if (!cost || !shown(key, id) || unlocked(key, id, null, b.bought) || closed(key, id) || b.pearls < cost) return false;
  b.pearls -= cost; b.bought.push(k);
  keepBank(b);
  return bank().bought.includes(k);
}

// f: feats (an award); bought: the bank's list (a shop look)
export function unlocked(key, id, f = null, bought = null) {
  const need = requirement(key, id);
  if (!shown(key, id)) return false;
  if (need) return meets(need, f || feats());
  if (price(key, id)) {
    const list = bought || bank().bought;
    return list.includes(key + ':' + id) || list.includes('gift:' + key + ':' + id);
  }
  return true;
}

// every award unlocked with these feats, as 'key:id'
export const unlockedAwards = (f = feats()) => [NEEDS, LIGHT].flatMap((all) => Object.entries(all).flatMap(([key, ids]) => Object.keys(ids).filter((id) => requirement(key, id) && unlocked(key, id, f)).map((id) => `${key}:${id}`)));
// every look of the new world its deeds have put up for sale, as 'key:id'
export const opened = (f = feats()) => Object.entries(LIGHT).flatMap(([key, ids]) => Object.keys(ids).filter((id) => ids[id].opens && shown(key, id) && !closed(key, id, f)).map((id) => `${key}:${id}`));

// The locked award a player is nearest to, by its least-done requirement, as { key, id, need },
// or null when all are earned (the death screen points at it)
export function nextAward(f = feats()) {
  let best = null, most = -1;
  for (const [key, ids] of Object.entries(NEEDS)) for (const [id, need] of Object.entries(ids)) {
    if (unlocked(key, id, f)) continue;
    const done = Math.min(...Object.entries(need).map(([k, v]) => (v === true || typeof v === 'string' ? +meets({ [k]: v }, f) : (f[k] || 0) / v)));
    if (done > most) { most = done; best = { key, id, need }; }
  }
  return best;
}

// How far along a count is, in a few words for the death screen ("3 of 10 Elites"); other needs in full
const COUNTED = { kills: 'bugs', elites: 'Elites', runs: 'runs', wins: 'wins' };
export function needShort(need, f) {
  const [k, v] = Object.entries(need || {})[0] || [], noun = COUNTED[k] || (k?.startsWith('elite_') && `${CONTENT.elites[k.slice(6)]?.name || k.slice(6)} wins`);
  return Object.keys(need || {}).length === 1 && noun && v > 1 && f ? `${Number(f[k] || 0).toLocaleString()} of ${Number(v).toLocaleString()} ${noun}` : needText(need, f);
}

// What a locked option asks for, in words, for the creator (with how far along you are, given f)
export const requirementText = (need, f = null) => (need ? 'Earned: ' + needText(need, f) : '');
const theName = (n) => n.replace(/^The /, 'the ');
const bossName = (kind) => theName(APARTMENT.find((s) => s.boss.kind === kind)?.boss.name || WORLDS.find((w) => w.boss?.toLowerCase() === 'the ' + kind)?.boss || kind);
export function needText(need, f = null) {
  if (!need) return '';
  const so = (k, v) => (f && typeof v === 'number' && v > 1 && k in f ? ` (${Number(f[k] || 0).toLocaleString()} so far)` : '');
  const parts = Object.entries(need).map(([k, v]) => {
    if (k === 'achievements') { const a = ACHIEVEMENTS.find(a => a.id === v); return (a.early ? 'earn ' : 'win with ') + a.name; }
    if (k === 'won') return 'win a run';
    if (k === 'wins') return (v === 1 ? 'win a run' : `win ${v} runs`) + so(k, v);
    if (k === 'runs') return `play ${v} runs` + so(k, v);
    if (k === 'kills') return `kill ${Number(v).toLocaleString()} bugs` + so(k, v);
    if (k === 'elites') return `beat ${v} Elites` + so(k, v);
    if (k === 'bestScore') return `a best of ${Number(v).toLocaleString()}`;
    if (k === 'bestLevel') return `reach Level ${v}`;
    if (k === 'bestKills') return `${v} kills in a run`;
    if (k === 'flawless') return 'beat a Boss without losing Health';
    if (k === 'boss' && Array.isArray(v)) return `beat every Boss of Again, Little Light` + (f?.boss ? ` (${v.filter((b) => f.boss.includes(b)).length} of ${v.length} so far)` : '');
    if (k === 'boss') return `beat ${bossName(v)}`;
    if (k.startsWith('flawless_')) return `beat ${bossName(k.slice(9))} without losing Health`;
    if (k === 'winAs') return `win a run as a ${SPECIES[v]?.name || v}`;
    if (k === 'book') return v >= 1 ? 'find every Treasure' : `find ${Math.round(v * 100)}% of all Treasures` + (f && 'book' in f ? ` (${Math.round(f.book * 100)}% so far)` : '');
    if (k === 'allGold') return 'earn every other golden award';
    if (k.startsWith('elite_')) return `beat ${theName(CONTENT.elites[k.slice(6)]?.name || k.slice(6))}${v > 1 ? ` ${v} times` : ''}` + so(k, v);
    return k;
  });
  return parts.length > 2 && parts.every((p) => p.startsWith('beat ')) ? 'beat ' + parts.slice(0, -1).map((p) => p.slice(5)).join(', ') + ' and ' + parts[parts.length - 1].slice(5) : parts.join(' and ');
}

// A former purchase and its refund marker travel together when backups are merged.
export function starterCredit() {
  const b = bank(), credit = refundStarters(b);
  if (credit) keepBank(b);
  return credit && bank().pearls === b.pearls ? credit : 0;
}
export const gifts = ['top:paperboat','top:bottlecap','eyes:googly'];
export function hasGift(b = bank()) {
  return lifetime().runs > 0 && !b.bought.some(k => gifts.includes(String(k).slice(5)) && String(k).startsWith('gift:'))
    && gifts.some(k => !b.bought.includes(k));
}
export function claim(k) {
  const b = bank();
  if (!gifts.includes(k) || b.bought.includes(k) || !hasGift(b)) return false;
  b.bought.push('gift:' + k);
  keepBank(b);
  return bank().bought.includes('gift:' + k);
}
export const GOAL = 'jellyrun.wardrobeGoal';
export function trackedLook() {
  try {
    const [key,id] = (localStorage.getItem(GOAL) || '').split(':');
    const name = OPTIONS[key]?.find(([v]) => v === id)?.[1];
    if (!name || !shown(key, id)) return '';
    if (unlocked(key,id)) return '';
    const cost = price(key,id), have = bank().pearls, shut = closed(key,id);
    if (shut) return name + ' · ' + needShort(shut, feats());
    return name + ' · ' + (cost ? (have >= cost ? 'Ready to buy' : have + ' / ' + cost + ' Pearls') : needShort(requirement(key,id), feats()));
  } catch { return ''; }
}

// Keep the most recent 16 named jelly histories. Only the end screen writes them.
const HISTORY = 'jellyrun.jellyHistory';
export function histories() {
  try { const a = JSON.parse(localStorage.getItem(HISTORY)); if (Array.isArray(a)) return a.filter(x => typeof x?.name === 'string').slice(0,16); } catch {}
  return [];
}
export function recordLook(look, entry, won) {
  const list = histories(), stat = list.find(x => x.name === look.name) || { name:look.name };
  if (entry.run && stat.last === entry.run) return;
  stat.last = entry.run; stat.runs = (stat.runs | 0) + 1; stat.wins = (stat.wins | 0) + Number(won);
  stat.kills = (stat.kills | 0) + entry.kills;
  if (won && !stat.first) stat.first = new Date().toISOString().slice(0,10);
  try { localStorage.setItem(HISTORY,JSON.stringify([stat,...list.filter(x => x !== stat)].slice(0,16))); } catch {}
}
