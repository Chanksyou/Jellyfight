// Stage 2: Ephyra. The hallway and the bathroom, 2 am to 4 am. Reached by beating stage 1's boss
// (the run carries on: your level, stats and treasures come with you).
// All positions are world meters (x, y, z); y is the surface height, measured from the
// apartment model. Surfaces are re-found at runtime with a downward ray, so small
// errors in y are fine.
//
// Rough layout (x runs west to east, z from the living room toward the bedroom):
//   hallway x 1.76-3.59, z 4.85-9.0 (its west wall steps in to x 2.52 by the coat closet, z < 6.03)
//   bathroom x 0.06-1.6, z 5.08-7.9: vanity and sink at the north end (z 5.3-5.7), the toilet
//     by the west wall (x 0.5, z 5.6), the tub along the south wall (z 7.22-7.84; 6.81-7.78 for the
//     Clog fight, when it's 1.6 times as wide: boss.set below)
//   laundry closet x 3.59-4.48, z 4.89-5.81 (off the hall's east wall), coat closet x 1.6-2.52,
//     z 4.85-6.03 (off its west wall): both doors left ajar to peek in, but walled off
//   sideboard on the hall's east wall (x 3.27, z 6.3-7.1, top 0.8), bench on its west (x 2.08, z 7.4)
import { HALL_CLOCK } from './stage1.js';

export const STAGE2 = {
  id: 2,
  name: 'Ephyra',
  subtitle: 'Hallway & bathroom',
  rooms: ['Hallway', 'Bathroom'],
  doorways: [[1.5985, 6.1, 1.7595, 6.94]],   // the minimap's opening between them (hud.js): the bathroom door's floor across the wall, [x0, z0, x1, z1] (jambs measured at z 6.1 and 6.94)
  parts: ['act1', 'act2'],           // apartment files to load (apartment.js): act 2 adds the bathroom and closets
  evolve: 'Your ephyra grows into a young <b>Medusa</b>.',   // the metamorphosis after the Clog
  start: [2.75, 0, 6.6],             // the middle of the hall
  duration: 260,                      // seconds until the boss comes (4:20)
  clock: [120, 240],                  // in-game minutes after midnight: 2:00 AM -> 4:00 AM
  music: 'tide',                      // the song while you explore (music.js SONGS): "Ephyra Tide"
  track: 'act2',                    // the recorded bed it explores over once loaded, the drums on its beat (song-track.js TRACKS); `music` until then
  details: 'bathroom',                // the tub dressed after the real one (bathroom.js)
  // you arrive levelled up with act 1's treasures, so everything here is tougher and hits harder:
  // `toughness` the regular bugs' health (the same all act), `eliteHp` and
  // `bossHp` the elites' and the Clog's, `power` every hit you take (run.js)
  toughness: 2,
  eliteHp: 2,                         // the Soap Dispenser's, the Wall Clock's and the Cream Whipper's Health: 400 x 2 = 800
  bossHp: 1.6,
  power: 1.5,
  // a little fewer bugs than act 1's waves (spawn rate and how many at once), each dropping
  // more XP (run.js spawnWaves, onKill); 1.4 keeps the level at the Boss door where it was before
  // content/waves.kdl's second 15% cut to act 2's spawn rate
  bugs: 0.85,
  xpMult: 1.4,

  // Things the player shouldn't bump into or can pass through
  // The powered apartment (powered.js): the candle's and the oil burner's curls
  status: [
    { at: [0.43, 0.933, 5.2], colour: 'flame', pattern: 'flicker', period: 4, size: 1.6 },   // the candle's flame, glowing
  ],
  smoke: [
    { at: [0.43, 0.945, 5.2], h: 0.1, kind: 'thread' },          // the open candle's flame (set-dressing.js)
    { at: [1.05, 1.0, 5.18], h: 0.16, kind: 'thread' },
  ],
  noCollide: ['Shower curtain'],      // the curtain is cloth to look at and sway, not to climb or stand on: the jelly walks through it
  hide: ['Ornate wall clock', 'Bathtub_3'],   // the detailed clock replaces the simple one; Bathtub_3 is a green see-through blob in the tub (the boss arena)
  decor: [HALL_CLOCK],                // it still hangs there when it isn't fighting (a 1 on 1 with another elite)
  // the closets are left ajar (a fraction of fully open) so you can peek in; a wall keeps you out
  doors: { bath: 'open', laundry: 0.3, coat: 0.3, bedroom: 'closed', front: 'closed' },
  walls: [
    // Fill the hollow cabinet body beneath its top; the flutes are instanced.
    { min: [3.131, 0, 6.354], max: [3.519, 0.767, 7.399] },
    // where the hallway opens into the living room: you can look back, not go back
    { min: [2.45, 0, 4.83], max: [3.65, 2.7, 4.87] },
    // the closets: an invisible wall across each doorway (like act 1's wall into the hall)
    // (just inside each closet, the shimmer drawn across the doorway only: not on the hall wall round it, Chan Dec 10)
    { min: [3.62, 0, 4.85], max: [3.66, 2.7, 5.85], field: { min: [3.62, 0, 4.95], max: [3.66, 2.1, 5.67] } },    // laundry closet, off the hall's east wall
    { min: [2.44, 0, 4.85], max: [2.48, 2.7, 6.05], field: { min: [2.44, 0, 5.0], max: [2.48, 2.1, 5.53] } },     // coat closet, off its west wall
    // a safety floor just under the real one: door thresholds have gaps you could fall into
    { min: [0, -0.05, 4.8], max: [4.55, 0, 9.05] },
  ],

  // Floor vents: step on one and the air blows you up in an arc that lands on `land` (positions
  // placed in the layout editor)
  vents: [
    { name: 'Vanity toe-kick vent', at: [1.502, 0.004, 5.618], radius: 0.056, land: [1.5, 0.881, 5.52], to: 'the vanity' },   // beside the sink, not in it
    { name: 'Bathroom vent by the toilet', at: [0.795, 0.004, 5.663], radius: 0.05, land: [0.5, 0.49, 5.58], to: 'the toilet lid' },
    { name: 'Hall vent by the sideboard', at: [3.018, 0, 6.627], radius: 0.056, land: [3.27, 0.8, 6.8], to: 'the sideboard' },
    { name: 'Hall vent by the bench', at: [2.215, 0, 7.361], radius: 0.05, land: [2.08, 0.46, 7.39], to: 'the bench' },
    { name: 'Hall vent by the recycling bin', at: [3.179, 0, 5.752], radius: 0.05, land: [3.39, 0.696, 5.92], to: 'the recycling bin' },
  ],

  // Fabric you can climb: hold jump inside the box
  climbs: [
    { name: 'Drawstring bag', min: [0.2, 0, 7.0], max: [0.42, 0.83, 7.2], boss: false },   // it moves out of the widened tub
  ],

  // Where treasures can turn up. At the start of each run the game keeps only spots that
  // are open: nothing overhead, nothing crowding them, flat ground (see Run.openSpot), and
  // moves any on a vent's landing point over.
  spots: [
    { area: 'Bathroom', at: [1.0, 0.004, 6.8], label: 'bath mat' },
    { area: 'Bathroom', at: [1.25, 0.025, 5.95], label: 'duck rug' },
    { area: 'Bathroom', at: [0.75, 0.004, 6.35], label: 'bathroom floor' },
    { area: 'Bathroom', at: [1.5, 0.88, 5.52], label: 'vanity top' },
    { area: 'Bathroom', at: [1.29, 0.705, 5.37], label: 'in the sink' },
    { area: 'Bathroom', at: [0.5, 0.49, 5.58], label: 'toilet lid' },
    { area: 'Hallway', at: [2.4, 0, 7.9], label: 'hall runner' },
    { area: 'Hallway', at: [2.75, 0, 6.6], label: 'middle of the hall' },
    { area: 'Hallway', at: [3.0, 0, 5.35], label: 'hall by the closets' },
    { area: 'Hallway', at: [2.9, 0, 8.4], label: 'end of the hall' },
    { area: 'Hallway', at: [3.27, 0.8, 6.4], label: 'sideboard' },
    { area: 'Hallway', at: [3.27, 0.8, 7.05], label: 'sideboard, by the carved bear' },
    { area: 'Hallway', at: [1.97, 0.46, 7.38], label: 'bench' },
    { area: 'Hallway', at: [3.39, 0.696, 5.92], label: 'recycling bin lid' },
  ],

  // Treasures in the room, as in stage 1
  treasures: { at: [15, 75, 135, 200], stay: 22 },   // four a night: treasures stay rare; 22 s to reach each

  // High-ground elites (elites.js): the soap dispenser on the vanity, by the tap (the vanity vent
  // lands you beside it)
  elites: [
    { kind: 'soap', at: [1.54, 0.88, 5.19], hide: 'Soap dispenser', area: 'vanity', wake: { min: [0.97, 0.83, 5.08], max: [1.62, 1.58, 5.63] } },
    HALL_CLOCK,                       // the ornate clock over the cubby bench: the bench vent lands you below it
    // the cream whipper and its N2O cylinder, a little out from the hall's far corner beside the front door (room to swim behind it)
    { kind: 'whipper', at: [3.3, 0.002, 8.62], area: 'front door', stand: [2.95, 0.02, 8.3], wake: { min: [1.76, -0.05, 4.85], max: [3.6, 0.4, 9.05] } },
  ],

  // The boss arena: the bathtub. You're carried in when the timer runs out.
  boss: {
    name: 'The Clog',
    kind: 'hair',
    track: 'boss-clog',                 // its fight's recorded loop (song-track.js TRACKS); the synthesized 'machinery' plays until it loads
    intro: 'The Clog rises from the drain!',
    line: 'Something in the drain is awake.',                 // under its name card as the fade clears (run.js updateBossIntro)
    arenaMin: [0.14, 0.15, 6.81],
    arenaMax: [1.5, 0.6, 7.78],
    playerStart: [1.2, 0.15, 7.3],
    drain: [0.3, 0.15, 7.3],           // in the middle of the widened tub's end, under the spout (bathroom.js)
    // invisible walls over the widened tub's rim (40 cm over its floor, at y 0.55), up to the ceiling: a
    // high jump can't land the jelly on the rim, on a wall's top, or out of the tub on the sink, where
    // nothing the Clog does reaches. Each reaches 4 cm in past the rim's inner edge (x 0.138 and 1.522,
    // z 6.818 and 7.764), more than the jelly's radius, so it can't rest on the edge either
    // (run.js keepInArena puts it back in the tub should it ever get past them)
    walls: [
      { min: [1.48, 0.5, 6.68], max: [1.64, 2.45, 7.9] },    // the front rim, on the room side
      { min: [0.02, 0.5, 6.68], max: [0.18, 2.45, 7.9] },    // along the tiled wall at its back
      { min: [0.02, 0.5, 6.68], max: [1.64, 2.45, 6.86] },   // the end rims
      { min: [0.02, 0.5, 7.72], max: [1.64, 2.45, 7.9] },
    ],
    seeThrough: ['Shower curtain'],    // the curtain in front of the tub: faint during the fight so it never blocks the camera
    // for the fight only (boss-set.js: under the fade in, put back for the next run): the tub 1.6 times
    // as wide, out from the back wall (and the tile over its end), so the fight has room; what stood
    // in front of it moves out of its way, the door (it would stand in the wider tub) and the old
    // curtain rod (the dressed curtain has its own) go, and the tub's dressing swaps for the wide one
    set: {
      stretch: [{ name: 'Bathtub', z: [7.901, 1.6] }, { name: 'Shell_110', z: [7.901, 1.6] }],
      move: {
        'Laundry shelf': [0, 0, -0.43], 'Bottle sterilizer': [0, 0, -0.43], 'Washcloths': [0, 0, -0.43], 'Leaf dish': [0, 0, -0.43],
        'Mouthwash': [0, 0, -0.43], 'Jar in a bowl': [0, 0, -0.43], 'Gold ring': [0, 0, -0.43], 'Drawstring bag': [0, 0, -0.48],
        'Bath mat': [0, 0, -0.405], 'Shower curtain': [0, 0, -0.453], 'Step stool': [0.12, 0, 0],
      },
      hide: ['door-bath', 'Shell_113', 'Bathroom details'],
      show: ['Bathroom details, widened'],
    },
  },
};
