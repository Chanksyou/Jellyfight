// The event bus: how systems tell each other things happened instead of reaching into each
// other's data. It's synchronous: emit() runs every listener before it returns, so a bubble's
// damage has landed (and a kill has been counted) before the next bubble checks its target.
//
// Events (payloads):
//   damage_taken    { targetId, amount, color?, source, drain?, from? }   targetId 'player' or an enemy id;
//                   from: the enemy id that dealt it, when one did (on-hurt treasures answer it)
//                   drain: ongoing damage that skips i-frames and the flinch (puddles, suction)
//                   feedback?: { crit, element, tick, slam, dir } presentation only; forwarded through confirmed damage, never changes hit rules
//                   contact: a bug touching the jelly (run.js contactDamage), presentation only
//                   unit?: the attacking kind, retained by projectiles and bleeds for run-log death attribution
//                   body: a touch, once every touchGap s from the same one (run.js hit); exact: that much whatever the act's `power` (a corrupted Elite's touch)
//                   knock: the attack shoves the jelly itself, so the hit adds no pushback of its own (a boss's push)
//                   at: where a hit on the jelly landed or came from (a Shot, a Blast's middle), presentation only: its red arc
//   player_hurt     { amount, from?, contact?, touch? }   a hit on the jelly that really landed (past i-frames, dodge,
//                   shields), after its Health went down; feedback only (enemies.js answers its attacker).
//                   touch: only the bug's body brushed the jelly (run.js contactDamage) or a corrupted Elite's (elites.js bump), not its attack
//   boss_marked     { on, face }  the Boss you're fighting is Marked now, or no longer (the HUD shows a skull beside its name)
//   status_applied  { targetId, status, duration? }  status: 'slow' | 'mark' | 'stun' | 'pin' (a stun that stops it dead) | 'trap' (held still in a bubble, with no sparks: trap-on-hit) | 'chill' | 'freeze' | 'thaw' | 'crust' (salt over a bug on the Paleshore: `slow` of its speed lost until the next hit, which does `more`) | 'bleed' (the jelly: `strength` Health a second for `duration` s, each one stacking)
//   knockback       { targetId, dir, force, launch?, tumble?, collisionDamage? } dir: unit Vector3. launch: minimum upward speed; tumble: seconds the jelly has almost no grip (the stick can't cancel the throw); collisionDamage: extra damage if the push hits scenery (never another enemy); pushHits: damage to each other bug it slides through (pushed-hits)
//   crust_cracked   { targetId, pos, r }            a hit cracked the salt over a bug open (enemies.js; for the Stillclaw's fight)
//   enemy_spawned   { targetId, type }               a bug came out (enemies.js spawn; never an Elite or a boss)
//   damage_dealt    { source, amount }               Health a hit really took off a bug, Elite or Boss (after bonuses, not the overkill); run.dealt adds it up by source
//   enemy_hit       { targetId, amount, color, pos, feedback?, shell? }  after an enemy's HP went down; shell: it has a hard shell (the hard-shell word), presentation only
//   elite_hit       { targetId, pos, sound?, feedback? }  an Elite or Boss really took a hit and lives (enemies.js); its thunk (feedback.js) and Camera Flash's trigger (run.js)
//   enemy_frozen    { targetId, pos, r }
//   enemy_killed    { targetId, type, elite, pos, floor (its own height), ground (the floor or furniture top under it), r, xp, silent, chilled, element, dir, by, statuses, body, remains? } by: what dealt the last hit (words.js hitBy); statuses: what it was as it died, name -> stacks (on-kill-of); remains: presentation-only model/pose, never a target; chilled: it died chilled (ice), so it shatters; element: what its last hit was (glitter: it bursts into glitter; acid: its body melts; wind: it's blown away along dir)
//   enemy_sliced    { pos, r, color }                execute finished a bug off; color: its body's (presentation only: buff-looks.js)
//   bonus_damage    { pos, r }                       fresh-damage or elite-damage added to a hit, at most 5 a second (presentation only)
//   crit_bonus      { pos, r }                       a Crit with crit-damage on it (Laser Pointer glint); presentation only
//   tempo_fire      { pos }                          a timed Treasure fired while cooldown-scale is under 1 (Pocket Watch sweep); presentation only
//   splash_kill     { pos, kills }                   one splash killed at least one bug (stack-buff's splash-kill, wish)
//   elite_defeated  { elite }                         a high-ground elite (elites.js) was beaten
//   got_home        { dev }                          the jelly swam out to the open sea after the Farbell (farbell-home.js), once a win; dev: in a dev run, which counts for no record (coast-homes.js)
//   boss_health     { name, hp, maxHp, shielded?, exposed?, tag?, bars?: [which, of how many], cells? }
//   toast           { text, ms? }                    a line in the middle of the screen (hud.js)
//   impact          { pos, size }                    a big hit landed (fx.impact at --ambient-gust-min or more); presentation only: plants near it sway (ambient.js)
//   land            { pos, drop, mesh }              the jelly landed after a fall of `drop` m on `mesh` (run.js); presentation only: soft things dent (ambient.js)
//   stir            { kind, name, pos, k }           a gust stirred a joint (ambient.js): a door leaf's shiver ('hinge'), an ornament's swing ('hang'); presentation only: the rattle, the wind chime's notes
//   xp_collected    { amount, chain }                grouped pickup feedback, at most once per XP feedback gap
//   elder_touched   { pos, much }                    the jelly sprang off the Elderbell's bell (jungle-elder.js); much 0..1, how hard; presentation only: its sound
//   vent_ride       { vent }                         a vent caught the jelly and a ride began (run.js): its gust, sound and lift
//   moment          name                             something heavy may have just begun: 'elite' (one woke) | 'boss' (its intro, its arrival, its fall) | 'chest' (it pops, its pick opens) | 'fade' (the cat scene cuts behind black) | 'jump'; measurement only (field-perf.js names a long frame's cause)
export const PLAYER = 'player';

const listeners = new Map();

export const bus = {
  on(type, fn) {
    listeners.set(type, [...(listeners.get(type) || []), fn]);   // a new list: an emit in progress keeps its own
    return () => this.off(type, fn);
  },
  off(type, fn) {
    const list = listeners.get(type);
    if (list) listeners.set(type, list.filter((f) => f !== fn));
  },
  emit(type, payload) {
    const list = listeners.get(type);
    if (!list) return;
    for (const fn of list) fn(payload);   // on/off replace the list, so a listener may subscribe or emit while we loop
  },
};

let lastId = 0;
export const nextId = () => ++lastId;
