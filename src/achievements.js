// Challenges. Most are won at a full four-boss win; the ones marked `early` are earned the moment the run does
// them (awardEarly). Run history travels with the act; earned achievements stay on this device.
// apartment: about the apartment's own Bosses, household Elites or rooms, so a run in the new world never earns it (state.light)
// typesText: the text with jelly types on (run.js showAchievements), where there are no Elements
export const ACHIEVEMENTS_KEY = 'jellyrun.achievements';
const defense = s => (s.cards.health || 0) + (s.cards.regen || 0) + (s.cards.dodge || 0);
const offense = s => (s.cards.bubbleDamage || 0) + (s.cards.fireRate || 0);
const allRooms = (s, key, count, acts = [1, 2, 3]) => acts.every(act => (s[key][act] || []).length === count);

export const ACHIEVEMENTS = [
  // early: earned in the first nights, mid-run (awardEarly)
  { id: 'dust-settles', apartment: true, name: 'Dust Settles', text: 'Defeat the Vacuum.', early: true, test: s => s.bosses.includes(1) },
  { id: 'plunged', apartment: true, name: 'Plunged', text: 'Defeat the Clog.', early: true, test: s => s.bosses.includes(2) },
  { id: 'bigger-boat', apartment: true, name: 'Bigger Boat', text: 'Defeat the Great White One.', early: true, test: s => s.bosses.includes(3) },
  { id: 'rough-crowd', apartment: true, name: 'Rough Crowd', text: 'Defeat three household Elites in one run.', early: true, test: s => s.eliteKills >= 3 },
  { id: 'pack-rat', name: 'Pack Rat', text: 'Collect eight Treasures in one run.', early: true, test: s => s.treasures >= 8 },
  { id: 'floor-dweller', apartment: true, name: 'Floor Dweller', text: 'Defeat no household Elites.', test: s => s.eliteKills === 0 },
  { id: 'full-clearance', apartment: true, name: 'Full Clearance', text: 'Defeat all twelve household Elites before their act\'s Boss arrives or its stage door opens.', test: s => allRooms(s, 'elites', 3, [1, 2, 3, 4]) },
  { id: 'perfect-run', name: 'The Perfect Run', text: 'Complete the entire game without losing Health at any point. Shields and Dodge are allowed.', test: s => !s.hurt },
  { id: 'perfect-boss', name: 'Perfect Boss', text: 'Defeat one Boss without losing Health during its fight.', test: s => s.perfect.length >= 1 },
  { id: 'perfect-pair', name: 'Perfect Pair', text: 'Defeat two Bosses without losing Health during their fights.', test: s => s.perfect.length >= 2 },
  { id: 'one-of-everything', name: 'One of Everything', text: 'Never collect the same Treasure more than once. Element upgrades count as their own named Treasures; evolutions are separate.', typesText: 'Never collect the same Treasure more than once.', test: s => !s.duplicate },
  { id: 'early-retirement', apartment: true, name: 'Early Retirement', text: 'Defeat all three Act 1 household Elites before 3:00 of exploration.', test: s => s.early },
  { id: 'everything-must-go', apartment: true, name: 'Everything Must Go', text: 'Collect all four original scheduled room Treasures in each apartment act. Elite drops and bonus Treasures do not substitute.', test: s => allRooms(s, 'scheduled', 4) },
  { id: 'make-your-own-luck', name: 'Make Your Own Luck', text: 'Choose at least eight Luck level-up cards.', test: s => (s.cards.luck || 0) >= 8 },
  { id: 'built-to-last', name: 'Built to Last', text: 'Choose at least eleven Health, Health regen, or Dodge level-up cards in total.', test: s => defense(s) >= 11 },
  { id: 'glass-cannon', name: 'Glass Cannon', text: 'Choose at least ten Attack damage or Fire rate level-up cards, and no Health, Health regen, or Dodge cards.', test: s => offense(s) >= 10 && defense(s) === 0 },
  { id: 'pack-light', name: 'Pack Light', text: 'Collect no more than six Treasures total, counting starting Elements, Boss rewards, repeats, and upgrades. Evolutions do not count.', typesText: 'Collect no more than six Treasures total, counting Boss rewards and repeats. Evolutions and Attack upgrades do not count.', test: s => s.treasures <= 6 },
  { id: 'trust-the-hand', name: 'Trust the Hand', text: 'Never use a level-up reroll.', test: s => s.rerolls === 0 },
];

export function newChallenges(act, carry) {
  // Older saves have no full-run history: allow play, but never guess that earlier acts were flawless.
  return carry ? JSON.parse(JSON.stringify(carry)) : {
    eligible: act === 1, hurt: false, perfect: [], bosses: [], elites: {}, eliteKills: 0, scheduled: {}, cards: {},
    seen: [], treasures: 0, duplicate: false, early: false, rerolls: 0, awarded: false,
  };
}

export function earnedAchievements() {
  try {
    const saved = JSON.parse(localStorage.getItem(ACHIEVEMENTS_KEY));
    return saved && !Array.isArray(saved) && typeof saved === 'object' ? saved : {};
  } catch { return {}; }
}

// the early ones, any time in an eligible run: the ones done now and not yet earned
export const awardEarly = (state, dev) => (dev || !state.eligible ? [] : grant(state, ACHIEVEMENTS.filter(a => a.early)));

export function awardAchievements(state, won, dev) {
  if (!won || dev || !state.eligible || state.awarded || ![1, 2, 3, 4].every(act => state.bosses.includes(act))) return [];
  const fresh = grant(state, ACHIEVEMENTS);
  state.awarded = true;
  return fresh;
}

function grant(state, list) {
  const earned = earnedAchievements(), fresh = list.filter(a => !earned[a.id] && !(a.apartment && state.light) && a.test(state));
  if (!fresh.length) return fresh;
  const at = new Date().toISOString();
  for (const a of fresh) earned[a.id] = at;
  try { localStorage.setItem(ACHIEVEMENTS_KEY, JSON.stringify(earned)); } catch {}
  return fresh;
}
