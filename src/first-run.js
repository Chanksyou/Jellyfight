// A player's first run introduces the game's systems one at a time instead of all at once
// (spec: GitHub issue #1). The run asks a FirstRun a few yes/no questions at the moments that
// change; nothing else knows the first-run rules. Every other run behaves as before.
//
//   - the run opens with one tip about how it's played: attacks are automatic, XP, the boss
//   - the first hit shows one plain line about the Health bar, once
//   - stops: a few times (move, XP, jump, Treasure, map) the game freezes, dims, lights one thing and says one line, once per
//     device (TAUGHT_KEY); at least STOP_GAP played seconds apart, and after any pick (teach-card.js is the card)
//   - the first Treasure spin and the first level-up spin each say, on a stop card over the landed machine, that the reels show chance rolls and that Luck shifts them, once per device
//   - the minimap stays hidden until the first Treasure appears in the room, then stays
//   - the first scheduled Treasure turns up on the floor right by the jelly (in view) and waits until it's taken
//   - a first run is always the Normal jelly: the type pick screen is skipped (picksType) and Play goes to the pick of a world
//
// Who's new: no finished run on record and no saved best score (a run that posted a score). The
// record is written when a run ends (dried out, or the act's boss beaten), not when it starts, so
// reloading mid-run keeps a new player new. The leaderboard's player id can't tell: it's made on
// the first load. Act 2 and later are never a first run: getting there means a run was played.
// The dev modes (1 on 1, fight the boss) never are either, and never count as a played run.
import { BEST_KEY } from './leaderboard.js';
import { CONTENT } from './content.js';

export const PLAYED_KEY = 'jellyrun.played';
export const TAUGHT_KEY = 'jellyrun.taught';   // the stops a device has closed, as ids
export const STOP_GAP = 8;                      // played seconds a closed stop or pick keeps the next stop away
const MOVE_AT = 5;                              // the move stop comes once the opening lines are done
const JUMP_AT = 12;                             // the jump stop: this far in, once the Treasure stop has been closed (or by JUMP_LATE)
const JUMP_LATE = 40;

// The Spin's explainer: what the reels are (chance rolls) and what Luck does (luckWeights, stats.js)
const SPIN_LINES = (what, rarer) => [`Every ${what} has 3 possible choices. The rarity is up to chance.`, `More Luck gives you higher chances of a rarer ${rarer}.`];

// The stops (one card each), in the order a first run meets them; text(touch, stay) is its line (stay: a Treasure's seconds; in the new world, what its Blight is: blights.js).
export const STOPS = {
  move: { text: (touch) => touch ? "That's you. Drag on the left to swim, on the right to look around." : "That's you. Swim with W\u00a0A\u00a0S\u00a0D and look with the mouse." },
  xp: { text: () => 'Bugs drop XP. Swim over it to fill this bar and level up.' },
  blight: { text: (touch, name) => `The corruption has grown a ${name} over a Treasure. Break it to get the Treasure. Bugs come out when you do.` },
  treasure: { text: () => 'A Treasure. Touch it to choose 1 of 3. Each one changes your run.' },
  jump: { text: (touch) => touch ? 'Tap Jump to jump. Hold it to jump higher.' : 'Press Space to jump. Hold it to jump higher.' },
  spinTreasure: { text: () => SPIN_LINES('Treasure', 'Treasure') },
  spinLevelup: { text: () => SPIN_LINES('level-up', 'upgrade') },
  blightMap: { text: (touch, name) => `The gold dot in thorns on the map is the next corrupted ${name}, with a Treasure inside. It stays until you break it or the Boss comes. Red diamonds are Elites: beat one for a rarer Treasure and XP.` },
  map: { text: (touch, stay) => `Gold on the map is a Treasure. You have ${stay} s. Red diamonds are Elites: beat one for a rarer Treasure and XP.` },
};
const readTaught = () => { try { return new Set((localStorage.getItem(TAUGHT_KEY) || '').split(',').filter(Boolean)); } catch { return new Set(); } };

// Hints on the death screen of acts 1 and 2 (run.js endRun): one, picked at random, per death
// (with jelly types on, TYPE_HINTS join them)
export const TYPE_HINTS = [
  'Each jelly type has its own attack. Pick Treasures that fit the way yours hits.',
  'Finish acts and defeat Elites to unlock new jelly types. Each one plays differently.',
];
export const DEATH_HINTS = [
  'You attack on your own. Keep swimming and let bugs come into range instead of standing still.',
  'Grab XP droplets as you go. An early Level makes the rest of the act easier.',
  'Every beaten Elite drops a Treasure, rarer than the ones in the room.',
  'You get one reroll per act. Save it for a Level-up where no card helps.',
  'Watch the Warnings. Step out of the shape before it fills, or jump over a low Blast.',
  'Shield refills after 5 s without damage, Health does not. Back off for a moment instead of trading hits.',
  'Each Dodge card gives less the more Dodge you have, up to 60%. After a few, take Health or Shield.',
  'Mosquito bites Bleed 1 Health a second for 2 s, and each bite stacks. Kill them first.',
];
export const deathHint = (types = false) => {
  const list = types ? [...DEATH_HINTS, ...TYPE_HINTS] : DEATH_HINTS;
  return list[Math.floor(Math.random() * list.length)].replace('Mosquito', CONTENT.enemies.mosquito.name);   // (a world can have its own: content/worlds, bug)
};

export function isNewPlayer() {
  try { return !localStorage.getItem(PLAYED_KEY) && !localStorage.getItem(BEST_KEY); } catch { return false; }
}

// A first-time player never sees the jelly type pick screen (pick-screen.js): their run is Normal
export const picksType = () => !isNewPlayer();

export function markPlayed() {
  try { localStorage.setItem(PLAYED_KEY, '1'); } catch {}
}

export class FirstRun {
  constructor(active) {
    this.active = !!active;
    this.hitHintShown = !this.active;
    this.mapShown = !this.active;
    this.jumpTipShown = false;
    this.spinHintShown = new Set(this.active ? [] : ['treasure', 'levelup']);
    this.giftGiven = !this.active;
    this.taught = this.active ? readTaught() : new Set(Object.keys(STOPS));   // the stops this device has closed
    this.skipped = false;      // Skip tips: no more stops this run (the ids are saved too)
    this.jumpDone = false;     // the jelly has jumped on its own: the jump stop has nothing to say
    this.lastClosed = -Infinity;   // run time a stop or pick last closed
    this.log = [];             // every stop shown: { id, seconds, skip } (the run log)
  }

  // the line for stop `id`, if it is due at run time t: a first run, not taught or skipped, STOP_GAP after the last stop or pick
  stop(id, t, touch = false, stay = 22) {
    if (!this.active || this.skipped || this.taught.has(id) || t - this.lastClosed < STOP_GAP) return null;
    if (id === 'move' && t < MOVE_AT) return null;
    if (id === 'jump') {
      if (this.jumpDone) { this.taught.add('jump'); return null; }
      if (t < JUMP_AT || !(this.taught.has('treasure') || this.taught.has('blight') || t >= JUMP_LATE)) return null;
    }
    return STOPS[id].text(touch, stay);
  }

  // the card for `id` closed at run time t after `seconds`; skip: Skip tips (it ends the rest of them too)
  closed(id, t, { seconds = 0, skip = false } = {}) {
    this.taught.add(id);
    if (skip) { this.skipped = true; for (const k in STOPS) this.taught.add(k); }
    this.lastClosed = t;
    this.log.push({ id, seconds: +seconds.toFixed(1), skip });
    try { localStorage.setItem(TAUGHT_KEY, [...this.taught].join(',')); } catch {}
  }

  // a pick closed at run time t: the next stop waits too
  picked(t) { this.lastClosed = t; }

  // the first Treasure waits while a stop or pick is fresh (it is not scheduled until then)
  giftWaits(t) { return this.active && !this.skipped && !this.giftGiven && t - this.lastClosed < STOP_GAP; }

  // the first scheduled Treasure: true once, on a first run (it is put right by the jelly (in view) and waits)
  takeGift() { const g = !this.giftGiven; this.giftGiven = true; return g; }

  // a reward spin of this kind ('treasure' or 'levelup'), the first time this run: the sign's line and the stop id for its explainer
  // (null when none: not a first run, or it is taught or skipped). It keeps the player's first level-up from passing unexplained
  // when a Treasure came first
  spinHint(kind) {
    if (this.spinHintShown.has(kind)) return null;
    this.spinHintShown.add(kind);
    const id = kind === 'levelup' ? 'spinLevelup' : 'spinTreasure';
    return { line: 'The reels roll your chances.', id: this.skipped || this.taught.has(id) ? null : id };
  }

  // a Treasure just appeared in the room (scheduled, or left by an Elite): the minimap comes with it
  treasureAppeared() { this.mapShown = true; }

  // Run.start: a player's first run is act 1, for a new player
  static forStage(stage) { return new FirstRun(stage.id === 1 && isNewPlayer()); }

  // what follows a first run's opening (world-words.js `start`): how it's played
  get playHint() {
    return this.active ? 'Your jelly attacks bugs within Range on its own.' : null;
  }

  // the jelly was just hurt: the hint to show (once, on the first hit), or null
  hintOnHit() {
    if (this.hitHintShown) return null;
    this.hitHintShown = true;
    return "That's your Health, top left. Run out and the run ends.";
  }
}

// The Encore's first-time lines (encore.js), once each for good, whatever the run: the first bow, and the
// first duet record standing before its wall, the first DJ landing on the floor. `take(id)` gives the line the first time, then null.
export const ENCORE_HINTS_KEY = 'jellyrun.encoreHints';
export const ENCORE_HINTS = {
  bow: 'A DJ bowing leaves the Encore EXPOSED: hits do full damage again.',
  cover: 'Get behind a record: its white strip is safe from the wall.',
  floor: "A DJ on the floor is the one to hit. The booth can't be hurt until he is back.",
};
export class EncoreHints {
  constructor() {
    try { this.seen = new Set((localStorage.getItem(ENCORE_HINTS_KEY) || '').split(',')); } catch { this.seen = new Set(); }
  }
  take(id) {
    if (this.seen.has(id)) return null;
    this.seen.add(id);
    try { localStorage.setItem(ENCORE_HINTS_KEY, [...this.seen].join(',')); } catch {}
    return ENCORE_HINTS[id];
  }
}
