// The score: what an act earns, from what the jelly did in it. One table, read by the game (run.js
// scoreParts), the leaderboard's cap (leaderboard.js) and the Worker (worker/index.js). Plain data and
// pure functions: no DOM, no three.js, nothing the Worker can't import.
//
// Facts (one act): { nightShare, bossShare, won, elites, bugsOut, bugsCleared, damageTaken, bossSeconds }
//   nightShare   0..1 of the act's night lived (act 4: its room's night)
//   bossShare    0..1 of the boss's Health removed
//   won          the act's boss is beaten
//   elites       high-ground Elites beaten
//   bugsOut      bugs that came out during the night, counted at spawn: waves, Nests, split-off children and
//                Elite summons all count; the boss fight's summons don't (on either side)
//   bugsCleared  of those, the ones the jelly cleared (the same night-only rule)
//   damageTaken  Health the act's hits took (after Shield), until the boss falls (each damage-over-time
//                tick counts; a Treasure's own Health drain, Bloody Fangs, is a price you chose and doesn't)
//   bossSeconds  how long the boss fight took
//   act          which act (1-4; read by Clean play and Boss pace, default 1)
//   world        world id ('apartment' or 'light'; default 'apartment')
// The board's season: rows are kept per season (worker/index.js `board`), and the game sends this with every
// run-log act and score post. Ending a season is bumping this number, only when the owner asks.
export const SEASON = 1;

// The worlds a run can be played in: they share one board, and each score there says which it was made in. A run's log
// names its world (run.js recordRun `details.world`); one that names none is the apartment's, as every score was before Dec 26 2026.
export const WORLD_NAMES = { apartment: 'Escape the Apartment', light: 'Again, Little Light' };
export const worldOf = (v) => (v == null ? 'apartment' : Object.hasOwn(WORLD_NAMES, v) ? v : null);   // null: no world we know

export const SCORE = {
  night: 2000,          // Night survived: all of it for the whole night
  bossDamage: 3000,     // <Boss> damage: all of it for all its Health
  bossBeaten: 5000,     // <Boss> beaten
  elite: 500,           // Elites beaten: each, up to `elites` an act
  elites: 3,
  bugs: 1250,           // Bugs cleared: all of it for every bug that came out
  clean: 1500,          // Clean play (a cleared act only): all of it with no Health lost (after Shield),
  cleanGone: [100, 250, 300, 350],   //   none at this much Health lost, in acts 1 to 4 (later acts hit harder)
  pace: 1250,           // Boss pace (a cleared act only): all of it at `paceFull` s or less (acts 1 to 4: the Encore holds
  paceFull: [60, 60, 60, 75],   //   its Health at each stage's set-piece), none at `paceNone` s
  paceNone: 180,
  // Per-world curve overrides (Again, Little Light has longer, harder-hitting Boss fights than the apartment)
  worlds: {
    light: {
      cleanGone: [150, 350, 500, 650],
      paceFull: [50, 65, 85, 110],
      paceNone: [160, 190, 240, 280],
    },
  },
  acts: 4,
};

const share = (v) => Math.max(0, Math.min(1, +v || 0));

// The act's parts as [key, points]; keys: night, bossDamage, bossBeaten, elites, bugs, clean, pace
export function actParts(f) {
  const S = SCORE, won = !!f.won, out = Math.max(0, f.bugsOut || 0);
  const act = Math.max(0, Math.min(S.acts, f.act || 1) - 1);
  const W = S.worlds[f.world] || S;
  const cleanGone = W.cleanGone[act], paceFull = W.paceFull[act];
  const paceNone = Array.isArray(W.paceNone) ? W.paceNone[act] : W.paceNone;
  return [
    ['night', S.night * share(f.nightShare)],
    ['bossDamage', S.bossDamage * (won ? 1 : share(f.bossShare))],
    ['bossBeaten', won ? S.bossBeaten : 0],
    ['elites', S.elite * Math.max(0, Math.min(S.elites, Math.floor(f.elites || 0)))],
    ['bugs', out ? S.bugs * share((f.bugsCleared || 0) / out) : 0],
    ['clean', won ? S.clean * share(1 - Math.max(0, f.damageTaken || 0) / cleanGone) : 0],
    ['pace', won ? S.pace * share((paceNone - (f.bossSeconds ?? paceNone)) / (paceNone - paceFull)) : 0],
  ].map(([k, v]) => [k, Math.round(v)]);
}

export const actScore = (f) => actParts(f).reduce((n, [, v]) => n + v, 0);

// a perfect act, times the acts: the most a run can score
export const MAX_SCORE = actScore({ nightShare: 1, won: true, elites: SCORE.elites, bugsOut: 1, bugsCleared: 1, damageTaken: 0, bossSeconds: 0 }) * SCORE.acts;

// The Deep End (src/depth.js): a run's score at Depth `depth` is its score times this, once at the end. Each Depth adds
// 5%, all the way to the deepest a run can go (every Pressure at its top rank: Depth 36, x2.8), so the most a Deep
// run can score is DEPTH_MAX_BONUS x MAX_SCORE. A new Pressure rank raises DEPTH_PAID_TO too (a test checks they match).
export const DEPTH_STEP = 0.05, DEPTH_PAID_TO = 36;
export const depthBonus = (depth) => 1 + DEPTH_STEP * Math.max(0, Math.min(DEPTH_PAID_TO, depth | 0));
export const DEPTH_MAX_BONUS = depthBonus(DEPTH_PAID_TO);
