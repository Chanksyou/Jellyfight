// Stage 1: Polyp. The living room and its kitchen strip, midnight to 2 am.
// All positions are world meters (x, y, z); y is the surface height, measured from the
// apartment model. Surfaces are re-found at runtime with a downward ray, so small
// errors in y are fine.
//
// Rough layout (x runs from the desk wall to the kitchen, z from the window to the TV wall):
//   sofa x 0.5-2.9, z 0.5-2.1 (seat 0.51)   coffee table x 1.3-2.7, z 1.9-2.9 (top 0.46)
//   lounge chair x 2.8-3.5, z 0.6-1.4 (0.43) standing desk x 0.1-0.8, z 2.6-3.9 (0.78)
//   media console x 0.9-2.4, z 4.35-4.8 (0.6) kitchen counters x 4.35-5.0 (0.94, under cabinets)
//   stovetop x 4.4-4.65, z 3.0-3.8 (0.90), pans to its right, the kettle behind it
// The ornate wall clock in the hallway, over the cubby bench (the one with the tennis ball on it).
// It's an elite in act 2 (elites.js, kind 'clock'): it hangs at `wall`, and when you come onto the
// bench it slides down the wall to fight you there; `at` is the bench top below it. It stands in
// for the apartment's own simple clock, which every act hides (`hide`). Act 1 sees it down the hall.
export const HALL_CLOCK = { kind: 'clock', at: [1.8, 0.46, 7.415], wall: { x: 1.76, y: 1.12, z: 7.415, yaw: Math.PI / 2 }, area: 'cubby bench', wake: { min: [1.78, 0.41, 7.04], max: [2.18, 1.16, 7.79] } };

// act 1's hit damage, 80% of the usual (every hit the jelly takes here, see `power` below)
export const ACT1_POWER = 0.8;

export const STAGE1 = {
  id: 1,
  name: 'Polyp',
  subtitle: 'Living room',
  rooms: ['Living room'],
  parts: ['act1'],                   // apartment files to load (apartment.js): the living room, plus the hallway to look at (the wall below keeps you out)
  start: [3.2, 0, 3.0],               // open floor between the coffee table and the kitchen
  duration: 260,                      // seconds until the boss comes (4:20)
  clock: [0, 120],                    // in-game minutes after midnight: 12:00 AM -> 2:00 AM
  music: 'drift',                     // the song while you explore (music.js SONGS): "Puddle Drift"
  track: 'act1',                    // the recorded bed it explores over once loaded, the drums on its beat (song-track.js TRACKS); `music` until then
  // act 1 is 20% easier: every bug, Elite and the Vacuum has 80% of its Health, and every hit you take does 80% damage (run.js)
  toughness: 0.8,                     // the regular bugs' Health (run.js spawnWaves)
  eliteHp: 0.8,                       // the Elites' Health (elites.js hpScale)
  bossHp: 0.8,                        // the Vacuum's Health (run.js boss setup)
  power: ACT1_POWER,                  // every hit you take here, bugs, Elites, the Vacuum and bleeds, does 80% (run.js)

  // Dendi asleep on the cat scratcher all night (cat.js addDendi; he gets up only to finish the boss)
  cat: { at: [3.775, 0.058, 4.498], yaw: Math.PI / 2 - 0.12 },
  // Light on the floor (floor-light.js): the TV's colours on the rug in front of the media console, the monitor's by the desk
  floorLight: [{ at: [1.62, 3.8], r: 0.7, kind: 'screen' }, { at: [1.0, 3.2], r: 0.55, kind: 'screen' },
    { at: [1.65, 4.815], wall: { y: 0.72, w: 1.7, h: 1.1 }, kind: 'strip' }],   // the pink LED strip behind the media console washing the wall above it
  // The powered apartment (powered.js): the little lights on what is plugged in, and the smoke off what burns
  status: [
    { at: [0.797, 0.42, 2.804], colour: 'blue', pattern: 'pulse', period: 6 },                      // the PC tower's alien head, breathing
    { at: [1.42, 0.40, 4.385], colour: 'blue', pattern: 'pulse', period: 5, phase: 0.3 },          // the game console, in standby
    { at: [1.5, 0.40, 4.385], colour: 'white', pattern: 'activity', period: 30, phase: 0.6 },         // ... its disc light
    { at: [1.725, 0.686, 4.439], colour: 'flame', pattern: 'flicker', period: 4, size: 1.6 },      // the candle's flame, glowing
  ],
  smoke: [
    { at: [1.2, 0.62, 4.415], h: 0.3, kind: 'thread' },                                            // the incense, a thin curl
    { at: [1.725, 0.7, 4.439], h: 0.1, kind: 'thread' },                                           // the open candle's flame
  ],
  tvScreensaver: true,                // the wall TV shows its idle colours (set-dressing.js); act 4's concert dressing owns it there
  rain: true,                         // rain on the windows (rain.js) and in the room tone (ambience.js); act 4 is the same room, dry

  noCollide: [],
  hide: ['Ornate wall clock'],         // replaced by the detailed clock (HALL_CLOCK, drawn as decor here)
  decor: [HALL_CLOCK],
  fade: {},
  doors: { bath: 'closed', laundry: 'closed', coat: 'closed', bedroom: 'closed', front: 'closed' },
  walls: [
    // where the living room opens into the hallway
    { min: [2.45, 0, 4.83], max: [3.65, 2.7, 4.87] },
    // a safety floor just under the real one
    { min: [0, -0.05, 0], max: [5.0, 0, 4.9] },
    // the kitchen cabinets' toe kick (6 cm deep, 10 cm high, along the counter to the fridge): the jelly fitted
    // under the cabinets, where no bug could reach it and the cabinet front (never faded) filled the screen. Its
    // face is 3.4 cm in from the cabinet fronts, so the stove vent's grille plate stays clear in acts 1 and 4 (vent-grilles-clear-the-furniture)
    { min: [4.38, 0, 0.82], max: [4.41, 0.1, 4.25] },
    // flush with the fronts either side of that vent, so a jump against them doesn't hit the lip of the doors above
    { min: [4.342, 0, 0.82], max: [4.38, 0.1, 2.1] }, { min: [4.342, 0, 2.225], max: [4.38, 0.1, 4.25] },
  ],

  // Floor vents: step on one and the air blows you up in an arc that lands on `land`
  vents: [
    { name: 'Vent by the sofa', at: [1.809, 0, 1.839], radius: 0.056, land: [1.823, 0.508, 1.549], to: 'the sofa' },
    { name: 'Vent by the coffee table', at: [2.765, 0, 2.492], radius: 0.056, land: [2.357, 0.465, 2.405], to: 'the coffee table' },
    { name: 'Vent by the TV', at: [2.404, 0, 4.401], radius: 0.056, land: [2.324, 0.6, 4.428], to: 'the media console' },
    { name: 'Vent by the desk', at: [0.738, 0, 3.97], radius: 0.05, land: [0.694, 0.75, 3.85], to: 'the desk' },
    { name: 'Vent by the lounge chair', at: [3.572, 0, 1.296], radius: 0.056, land: [3.347, 0.407, 1.164], to: 'the lounge chair' },
    { name: 'Vent by the stove', at: [4.304, 0, 2.162], radius: 0.056, land: [4.442, 0.94, 2.675], to: 'the stovetop' },
  ],

  climbs: [],

  // Where treasures can turn up. At the start of each run the game keeps only spots that
  // are open: nothing overhead, nothing crowding them, flat ground (Run.openSpot).
  spots: [
    { area: 'Floor', at: [3.2, 0, 3.0], label: 'middle of the room' },
    { area: 'Floor', at: [3.5, 0, 1.8], label: 'by the lounge chair' },
    { area: 'Floor', at: [1.15, 0, 3.5], label: 'by the desk' },
    { area: 'Kitchen', at: [4.15, 0.013, 2.6], label: 'on the kitchen mat' },
    { area: 'Kitchen', at: [3.8, 0, 3.5], label: 'kitchen floor' },
    { area: 'Floor', at: [2.2, 0.01, 3.08], label: 'by the play gym' },
    { area: 'Floor', at: [3.3, 0, 4.2], label: 'by the cat scratcher' },
    { area: 'Sofa', at: [1.6, 0.508, 1.66], label: 'sofa seat' },
    { area: 'Sofa', at: [2.4, 0.508, 1.43], label: 'sofa, by the blue pillow' },
    { area: 'Furniture', at: [3.17, 0.365, 1.0], label: 'lounge chair' },
    { area: 'Furniture', at: [0.56, 0.775, 3.3], label: 'standing desk' },
    { area: 'Furniture', at: [2.05, 0.46, 2.2], label: 'coffee table' },
    { area: 'Furniture', at: [1.0, 0.603, 4.45], label: 'media console' },
  ],

  // Treasures in the room (pickups.js RoomTreasure, a golden chest): one turns up at each of these
  // times (seconds into the night) at an open spot somewhere else in the room, and waits `stay`
  // seconds. Touch it in time for a treasure pick; if you don't, it fades away. (Elites also leave
  // one where they fall, which waits for good.)
  treasures: { at: [15, 75, 135, 200], stay: 22 },   // four a night: treasures stay rare; 22 s to reach each

  // High-ground elites (elites.js): real objects that came alive, one on each raised area.
  // `hide` is the apartment object each one stands in for while it's alive.
  elites: [
    { kind: 'controller', at: [1.31, 0.603, 4.52], hide: 'Controllers', area: 'media console', wake: { min: [0.85, 0.55, 4.35], max: [2.4, 1.3, 4.83] } },
    { kind: 'mug', at: [0.61, 0.752, 2.784], hide: 'Mug', area: 'standing desk', wake: { min: [0.05, 0.72, 2.61], max: [0.76, 1.48, 3.92] } },
    { kind: 'kettle', at: [4.66, 0.94, 3.9], hide: 'Kettle', area: 'stovetop', wake: { min: [4.3, 0.85, 1.47], max: [5.01, 1.65, 4.31] } },
  ],

  // The boss: a robot vacuum that powers on in front of the kitchen (vacuum.js). While it's
  // up, low invisible walls (`walls`) keep the fight there.
  boss: {
    name: 'The Vacuum',
    kind: 'vacuum',
    track: 'boss-vacuum',                 // its fight's recorded loop (song-track.js TRACKS); the synthesized 'machinery' plays until it loads
    intro: 'The Vacuum powers on!',
    line: 'Cleaning day.',                 // under its name card as the fade clears (run.js updateBossIntro)
    // Only during this fight, the kitchen stops hiding the arena from the camera.
    seeThrough: ['Kitchen', 'Gas_range', 'Range_controls', 'Saute_pan', 'Saucepan',
      'Water_filter_pitcher', 'Oils_and_grinders', 'Blender', 'Kettle',
      'Spice_carousel', 'Cutting_board', 'Glass_dish', 'Dish_cloth'],
    arenaMin: [2.9, 0, 2.0],
    arenaMax: [4.3, 0.6, 4.3],
    playerStart: [3.1, 0, 3.9],
    drain: [3.6, 0, 3.1],             // where it powers on
    forceField: true,                 // its walls' force field is drawn (look.css --boss-force-field hides other arenas')
    walls: [
      { min: [2.85, 0, 1.95], max: [2.9, 0.6, 4.35] },
      { min: [4.3, 0, 1.95], max: [4.35, 0.6, 4.35] },
      { min: [2.85, 0, 1.95], max: [4.35, 0.6, 2.0] },
      { min: [2.85, 0, 4.3], max: [4.35, 0.6, 4.35] },
    ],
  },
};
