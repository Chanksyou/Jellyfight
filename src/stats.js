// The jelly's stats, level-up cards, treasures and evolutions.
// Everything a player reads is here, so tuning lives in one place.
import { CONTENT, isRemoved } from './content.js';

export const BASE_STATS = {
  // Bubbles: the main attack, ranged. Level-up cards improve these.
  bubbles: 1,         // bubbles blown side by side at once, flying parallel; each extra one costs damage (BUBBLE_PENALTY)
  range: 0.3,         // meters a bubble flies before it pops on its own
  bubbleDamage: 7,   // damage when a bubble pops on an enemy (a slower stream, each bubble hits hard)
  fireRate: 1.76,     // blows per second (each blow is `bubbles` bubbles at once)
  bubbleSize: 1.0,    // size multiplier: bigger bubbles are easier to land and splash wider
  health: 25,         // max health
  shield: 0,          // Shield on top of Health: refills after a few seconds without damage (src/shield.js)
  moveSpeed: 1.0,     // move speed multiplier
  jumpHeight: 1.0,    // jump height multiplier
  regen: 0,           // health refilled per second
  dodge: 0,           // % chance a hit misses you entirely (60% at most; cards near it with diminishing returns)
  luck: 0,            // shifts level-up cards and treasures toward the rarer kinds (see luckWeights)
  pierce: 0,          // more enemies each bubble pops on, on top of Bobby Pin (Upside-down Jelly, rooted)
  burnDamage: 1,      // how hard Burn hurts (1 = as usual): Fire Attack upgrades raise it (content/upgrades.kdl)
  // Tentacles: an automatic lash at close range. Only treasures improve these.
  tentacles: 1,       // tentacles that lash out at once (the jelly has 6 in all)
  reach: 0.083,       // meters a tentacle reaches, from the middle of the bell (~5 cm past its rim)
  tentacleDamage: 4,  // damage per tentacle
  tentacleSpeed: 1.0, // lashes per second
};

// How far a hit shoves a bug (meters): more damage, bigger knockback (docs/agents/attack-feel.md).
// A base bubble (6) shoves 6 mm, as before; it stops growing at 3 cm, about a roach's length.
export const knockFor = (dmg) => Math.min(0.03, 0.001 * dmg);

// How each stat is shown on a card and in the stats panel
export const STAT_INFO = {
  bubbles:         { name: 'Attacks',         icon: '🔘', fmt: (v) => (v > 1 ? `${v} side by side · ${Math.round(bubbleShare(v) * 100)}% damage each` : `${v}`) },
  range:           { name: 'Range',           icon: '📏', fmt: (v) => `${+(v * 100).toFixed(1)} cm` },
  bubbleDamage:    { name: 'Attack damage',   icon: '💥', fmt: (v) => `${+v.toFixed(1)}` },
  fireRate:        { name: 'Fire rate',       icon: '💨', fmt: (v) => `${v.toFixed(2)}/s` },
  bubbleSize:      { name: 'Attack size',     icon: '🔵', fmt: (v) => `${Math.round(v * 100)}%` },
  health:          { name: 'Health',          icon: '💧', fmt: (v) => `${Math.round(v)}` },
  shield:          { name: 'Shield',          icon: '🛡️', fmt: (v) => `${Math.round(v)}` },
  moveSpeed:       { name: 'Move speed',      icon: '⏩', fmt: (v) => `${Math.round(v * 100)}%` },
  jumpHeight:      { name: 'Jump height',     icon: '⤴️', fmt: (v) => `${Math.round(v * 100)}%` },
  regen:           { name: 'Health regen',    icon: '💦', fmt: (v) => `${+(v * 5).toFixed(2)} every 5 s` },
  dodge:           { name: 'Dodge',           icon: '🍃', fmt: (v) => `${Math.round(v)}%` },
  luck:            { name: 'Luck',            icon: '🍀', fmt: (v) => `${Math.round(v)}` },
  pierce:          { name: 'Pierce',          icon: '🧷', fmt: (v) => `+${Math.round(v)}` },
  burnDamage:      { name: 'Burn damage',     icon: '🔥', fmt: (v) => `${Math.round(v * 100)}%` },
  tentacles:       { name: 'Tentacles',       icon: '🐙', fmt: (v) => `${v}` },
  reach:           { name: 'Tentacle reach',  icon: '📐', fmt: (v) => `${(v * 100).toFixed(1)} cm` },
  tentacleDamage:  { name: 'Tentacle damage', icon: '⚡', fmt: (v) => `${Math.round(v)}` },
  tentacleSpeed:   { name: 'Tentacle speed',  icon: '🌀', fmt: (v) => `${v.toFixed(2)}/s` },
};

// Old saves still use the lash fields. Players see Range, Attack damage and Fire rate.
export const DISPLAY_STATS = Object.keys(STAT_INFO).filter((k) => !['reach', 'tentacleDamage', 'tentacleSpeed'].includes(k));

// Level-up card rarities. How often each rolls with no luck lives in content/levelups.kdl
// (rarities), read fresh by rollCards; this is just how a rarity reads.
export const RARITY = [
  { id: 'common', name: 'Common', color: '#cfd6e0' },
  { id: 'rare', name: 'Rare', color: '#5fb4ff' },
  { id: 'epic', name: 'Epic', color: '#c77bff' },
];

// Treasure rarities (rarity="…" in content/treasures.kdl), and how often a pick slot rolls each
// with no luck. Rated by tests/clear.mjs (how much faster ten clumped cockroaches die) for
// treasures that hurt things, and by how unique the effect is for the rest.
export const TREASURE_RARITY = [
  { id: 'common', name: 'Common', color: '#cfd6e0', weight: 55 },
  { id: 'rare', name: 'Rare', color: '#5fb4ff', weight: 30 },
  { id: 'epic', name: 'Epic', color: '#c77bff', weight: 12 },
  { id: 'legendary', name: 'Legendary', color: '#ffe9a0', weight: 3 },   // unique rule-changers and the Elements
];
// Base chance per offered chest option at 0 Luck, before eligible-pool normalization.
export const CHEST_WEIGHTS = {
  room: { common: 60, rare: 30, epic: 8, legendary: 2 },
  elite: { common: 40, rare: 40, epic: 15, legendary: 5 },
};
const TREASURE_TIER = Object.fromEntries(TREASURE_RARITY.map((r, i) => [r.id, i]));
export const treasureTier = (t) => TREASURE_RARITY[TREASURE_TIER[t.rarity]];

// Luck: each tier above common is (1 + luck/200)x likelier per step up, so 60 luck makes rares
// 1.3x, epics 1.69x and legendaries 2.2x as likely (before the shares are re-normalised)
export const luckWeights = (tiers, luck = 0) => tiers.map((r, i) => r.weight * Math.max(0, 1 + luck / 200) ** i);

// The cards' numbers — [common, rare, epic] amounts and how likely each is offered — live in
// content/levelups.kdl (CONTENT.levelups.cards, read fresh on every roll, so the balance
// editor's edits land at the next level-up). What's here is how an amount applies:
// `pct` = percent of the base value, added; `suffix` = how the amount reads on the card;
// `toward` = a cap the stat nears with diminishing returns: the card's amount is what it gives
// at 0, shrunk by how much of the gap to the cap is already filled, so it never reaches it.
export const MAX_DODGE = 60;   // % chance a hit misses, at most
// The Shield (src/shield.js): after SHIELD_WAIT s without damage it refills, empty to full in SHIELD_FILL s
export const SHIELD_WAIT = 5, SHIELD_FILL = 2;
const CARD_FLAGS = {
  range:      { pct: true },
  bubbleDamage: { pct: true },
  fireRate:   { pct: true },
  moveSpeed:  { pct: true },
  regen:      { per: 5 },         // Health a second, read as Health every `per` seconds
  dodge:      { suffix: '%', toward: MAX_DODGE },   // percentage points
  bubbleSize: { pct: true },
};
const cardDef = (stat) => CONTENT.levelups.cards[stat];

// Each bubble past the first makes every bubble in the blow 25% weaker (compounding): 2 bubbles
// do 75% each (1.5x in all), 3 do 56% (1.7x), 6 do 24% (1.4x). More bubbles, more spread, less punch.
export const BUBBLE_PENALTY = 0.25;
export const bubbleShare = (n) => (1 - BUBBLE_PENALTY) ** Math.max(0, n - 1);

export function cardText(card) {
  const info = STAT_INFO[card.stat];
  const v = CARD_FLAGS[card.stat] || {};
  if (v.per) return `+${+(card.amount * v.per).toFixed(2)} Health every ${v.per} s`;
  const amount = v.pct ? `${card.amount}%` : `${card.amount}${v.suffix || ''}`;
  if (card.stat === 'bubbles') return `+${amount} ${card.amount === 1 ? 'Attack' : 'Attacks'} side by side · ${Math.round((1 - bubbleShare(card.amount + 1)) * 100)}% less damage each`;
  return `+${amount} ${card.stat === 'health' ? 'Max Health' : info.name}`;   // the card raises the most Health the jelly can hold
}

// Fire rate multiplier from the unified Attack Speed pool: floored at 0.25x, linear up to 2.5x
// (+150% bonus), then smoothly tapering toward 4x (+300% bonus) with diminishing returns.
export const MIN_FIRE_RATE_MULT = 0.25;
export const SOFT_FIRE_RATE_MULT = 2.5;
export const MAX_FIRE_RATE_MULT = 4.0;
export function fireRateMult(rawMult) {
  if (rawMult <= MIN_FIRE_RATE_MULT) return MIN_FIRE_RATE_MULT;
  if (rawMult <= SOFT_FIRE_RATE_MULT) return rawMult;
  const head = MAX_FIRE_RATE_MULT - SOFT_FIRE_RATE_MULT;
  const over = rawMult - SOFT_FIRE_RATE_MULT;
  return SOFT_FIRE_RATE_MULT + head * over / (over + head);
}

// Focus: every third pick of the same card counts double (picks: how many times it was taken this run)
export const FOCUS_EVERY = 3;
export const isFocus = (picks = 0) => picks % FOCUS_EVERY === FOCUS_EVERY - 1;
export const focused = (card) => ({ ...card, amount: card.amount * 2 });
// the first level-up where a card has a filled dot says once, ever, what the dots mean (ui.js levelUp)
export const FOCUS_KEY = 'jellyrun.focus';
export const FOCUS_TIP = 'Choose an upgrade. A card\'s dots fill each time you take it. The third pick counts double (Focus x2).';
export function focusTipDue(picks = {}) {
  if (!Object.values(picks).some((n) => n % FOCUS_EVERY > 0)) return false;
  try { if (localStorage.getItem(FOCUS_KEY)) return false; localStorage.setItem(FOCUS_KEY, '1'); } catch { return false; }
  return true;
}

export function applyCard(stats, card, base = BASE_STATS) {
  const v = CARD_FLAGS[card.stat] || {};
  if (v.pct) stats[card.stat] += (base[card.stat] ?? BASE_STATS[card.stat]) * card.amount / 100;
  else stats[card.stat] += card.amount;
  if (card.stat === 'range') stats.reach += (base.reach ?? BASE_STATS.reach) * card.amount / 100;   // Range stretches tentacles too
  stats.bubbles = Math.min(MAX_BUBBLES, stats.bubbles);
}

// rng: the dice (Math.random in play; the reward spin passes its own so filler never moves a roll)
function pickWeighted(list, w, rng = Math.random) {
  let r = rng() * list.reduce((s, x) => s + w(x), 0);
  for (const x of list) if ((r -= w(x)) <= 0) return x;
  return list[list.length - 1];
}

// What a card's tier amount gives you now: a `toward` stat closes the same share of the gap
// left to its cap (10 of 60 at 0 Dodge, about 5 at 30), rounded to 0.1, never less than 0.1.
export function cardAmount(stat, amount, now = 0, top = 0) {
  const cap = CARD_FLAGS[stat]?.toward && Math.max(CARD_FLAGS[stat].toward, top);   // top: a raised cap (dodge-cap)
  if (!cap) return amount;
  return Math.max(0.1, Math.round(amount * (1 - Math.min(cap, now) / cap) * 10) / 10);
}

// The cards that do nothing for an attack (not-for= in content/levelups.kdl): rollCards' skip
export const cardsNotFor = (attack) => (attack ? Object.keys(CONTENT.levelups.cards).filter((k) => cardDef(k).notFor?.includes(attack)) : []);

// Three different stats, each with a rolled rarity
// bonus: rarity steps added to every card (Game Die); luck: your Luck stat (luckWeights);
// now: the stats you have with treasures (what a `toward` card's gain is measured from)
// skip: stats whose cards would do nothing now (health-to-shield: Health and Health regen)
// A card the dev editor has removed isn't offered (content.js REMOVED).
export function rollCards(stats, n = 3, bonus = 0, luck = 0, now = stats, skip = [], rng = Math.random, base = BASE_STATS) {
  const tiers = RARITY.map((r) => ({ ...r, weight: CONTENT.levelups.rarities[r.id] }));
  const w = luckWeights(tiers, luck);
  const capped = (k) => CARD_FLAGS[k]?.toward && Math.max(CARD_FLAGS[k].toward, k === 'dodge' ? now.dodgeCap || 0 : 0) <= (now[k] || 0);   // treasures alone filled it (five Odd Socks)
  const pool = Object.keys(CONTENT.levelups.cards).filter((k) => cardDef(k).weight > 0 && (k !== 'bubbles' || stats.bubbles < MAX_BUBBLES) && !capped(k) && !skip.includes(k) && !isRemoved('card', k));
  const cards = [];
  while (cards.length < n && pool.length) {
    const stat = pickWeighted(pool, (s) => cardDef(s).weight ?? 1, rng);
    pool.splice(pool.indexOf(stat), 1);
    const rarity = pickWeighted(tiers, (r) => w[tiers.indexOf(r)], rng);
    let ri = Math.min(RARITY.length - 1, tiers.indexOf(rarity) + bonus);
    while (cardDef(stat).amounts[ri] === 0) ri++;   // a card with no lower tiers (Bubbles) rolls up to its first
    cards.push({ stat, rarity: RARITY[ri], amount: cardAmount(stat, cardDef(stat).amounts[ri], now[stat] || 0, now.dodgeCap, base) });
  }
  return cards;
}

// Three of a kind (Chan, Nov 20): when every offered card (3, or 4 with the Notebook) shares a
// rarity, one at random goes up one: same stat, the next tier's amount, marked upgraded. Epic is
// the top level-up tier, so three Epics stay. now: as rollCards. Draws nothing unless they match.
// The upgraded card keeps the one it replaced (was), for the spin to land on first.
export function threeOfAKind(cards, now = {}, rng = Math.random, base = BASE_STATS) {
  const ri = RARITY.findIndex((r) => r.id === cards[0]?.rarity.id);
  if (cards.length < 3 || ri >= RARITY.length - 1 || cards.some((c) => c.rarity.id !== RARITY[ri].id)) return cards;
  const i = Math.floor(rng() * cards.length), c = cards[i];
  const out = [...cards];
  out[i] = { ...c, rarity: RARITY[ri + 1], amount: cardAmount(c.stat, cardDef(c.stat).amounts[ri + 1], now[c.stat] || 0, now.dodgeCap, base), upgraded: true, was: c };
  return out;
}

// XP needed to go from `level` to the next one, from content/levelups.kdl: base x growth^(level-1)
// up to `steady-from` (4, 5, 7, 10, 13, 18, 24), then each level costs `step` more than the last
// (54, 84, 114…)
export const xpToNext = (level) => {
  const { base, growth, steadyFrom, step, first } = CONTENT.levelups.xp;
  if (level === 1 && first != null) return first;
  const to = Math.min(level, steadyFrom);
  return Math.round(base * growth ** (to - 1)) + step * Math.max(0, level - steadyFrom);
};

// Up to n different treasures from pool: each slot rolls a rarity (with luck) among the rarities
// still in the pool, then one treasure of that rarity
// favor(t): how much likelier than usual t is (1 = as usual); a tier's chance is its rarity
// weight, shared across what's left in it, so with every favor at 1 this is the plain roll
export function rollTreasures(pool, n = 3, luck = 0, favor = () => 1, rng = Math.random) {
  const left = [...pool], out = [], w = luckWeights(TREASURE_RARITY, luck);
  while (out.length < n && left.length) {
    const inTier = (t) => left.filter((o) => o.rarity === t.rarity).length;
    const t = pickWeighted(left, (o) => w[TREASURE_TIER[o.rarity]] / inTier(o) * favor(o), rng);
    left.splice(left.indexOf(t), 1);
    out.push(t);
  }
  return out;
}

// Three of a kind for Treasures: when every offered Treasure shares a rarity below Legendary, one
// slot at random becomes a Treasure of the next rarity from pool (what the player could take now)
// that isn't already offered, marked upgraded (was: the one it replaced); none left, no change.
export function threeOfAKindTreasures(offer, pool, rng = Math.random, need = 3) {
  // need 3: every offered Treasure the same rarity (as always); spin-match need 2 (Pair Up): any rarity there twice, the highest
  const tiers = offer.map((t) => TREASURE_TIER[t.rarity]);
  const ti = need >= 3 ? (offer.length >= 3 && tiers.every((x) => x === tiers[0]) ? tiers[0] : -1)
    : Math.max(-1, ...tiers.filter((x) => tiers.filter((y) => y === x).length >= need));
  if (ti < 0 || ti >= TREASURE_RARITY.length - 1) return offer;
  const next = pool.filter((t) => TREASURE_TIER[t.rarity] === ti + 1 && !offer.some((o) => o.id === t.id));
  if (!next.length) return offer;
  const out = [...offer], slots = out.map((_, i) => i).filter((i) => tiers[i] === ti);
  const i = slots[Math.floor(rng() * slots.length)];
  out[i] = { ...next[Math.floor(rng() * next.length)], upgraded: true, was: out[i] };
  return out;
}

// Treasures: things you keep, each with its own effects; unique ones once per run, stackable ones up to stack=N.
// Treasures live in content/treasures.kdl (name, icon, text and effect words; src/words.js)
export const TREASURES = CONTENT.treasures;


export const MAX_TENTACLES = 6;
export const MAX_BUBBLES = 6;

// What the jelly can become after an act's boss (content/evolutions.kdl): pick 1 of 3, one per act
export const EVOLUTIONS = CONTENT.evolutions;
