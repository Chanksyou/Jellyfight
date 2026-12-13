// Stage 4: the Encore. Played in two scenes. First the living room at dawn (act 1's room, entered
// from the hallway end), 6 am to 8 am: a 3 minute night with no boss at the end of it. When the
// time is up the stage door opens on the media console (`stageDoor`), and stepping through it
// loads the second scene, the concert arena (ENCORE, built by act4-arena.js), with the act carried
// over as it stands: the same reload as an act change (run.js throughStageDoor, stages.js scene 2).
// Beating the Encore wins the run. Positions are world metres; the living room's are as stage1.js
// describes them.
import { STAGE1, HALL_CLOCK } from './stage1.js';

// The concert arena: the act's second scene. Positions are metres round the arena's middle; the
// floor is 12 x 12 tiles of 12 cm. No night to explore: the fight starts straight away.
const HALF = 0.72;
export const ENCORE = {
  id: 4,
  scene: 2,
  name: 'The Encore',
  subtitle: 'The concert',
  arena: 'encore',                    // built by act4-arena.js (boot.js), not loaded from the apartment
  rooms: ['Arena'],
  plan: [['Arena', [[-HALF, -HALF], [HALF, -HALF], [HALF, HALF], [-HALF, HALF]]]],   // the minimap's outline
  parts: [],
  won: 'Your Medusa brought the house down.',   // the winning end's line
  evolve: 'Your Medusa takes the stage.',
  start: [0, 0.01, 0.48],
  duration: 0,                        // straight into the fight
  clock: [360, 360],
  // tougher again than act 3: the Encore's Health (18000 x 2 = 36000: the run log's 35 wins took a median 71 s and a mean 2 minutes at 18000,
  // so a projected 2 minutes and 3 to 4, a little less as the act's room makes you stronger), every hit you take, the XP
  toughness: 3.5,
  bossHp: 2,
  power: 2,
  bugs: 1,
  xpMult: 1.6,
  spots: [], vents: [], climbs: [], walls: [], elites: [], treasures: { at: [] },

  // the arena's own numbers (act4-arena.js and the Encore's attacks)
  tiles: 12, tileSize: 0.12,
  bossSpace: { center: [0, 0, -0.36], width: 0.62, depth: 0.48 },
  // where a DJ stands on the floor for his solo ([x, z]; the Encore vaults him there and back, encore.js
  // floorStep): the silver DJ out on the floor in front of his side of the stage; the gold DJ at the stage
  // front, mid lane 4 (x 0.24 to 0.48), inside his own flames. The duet's: one for each DJ, side by side at
  // the stage front (its target is between them). The Mashup's: the gold DJ at his own mark, the silver DJ further
  // out, past the flames' reach (z beyond the stage lip + `pyro reach`), so neither stands in the jelly's safe lanes
  marks: { silver: [-0.3, 0.1], gold: [0.36, 0.02], duet: { silver: [-0.12, -0.06], gold: [0.12, -0.06] }, mashup: { silver: [-0.3, 0.6], gold: [0.36, 0.02] } },

  boss: {
    name: 'The Encore',
    kind: 'encore',
    intro: 'The Encore takes the stage!',
    arenaMin: [-HALF, 0, -HALF],
    arenaMax: [HALF, 1, HALF],
    playerStart: [0, 0.01, 0.48],
    faceBoss: true,                   // start facing the booth (run.js)
  },
};

// The living room's three Elites, as plain data (STAGE4.elites spawns those whose kinds exist in
// elites.js; the threads building the others add them there). Each stands on its own furniture,
// clear of the clutter (layout-baked.js act 4 moves and hides the props round them).
//   at: where it stands (world metres, y = the surface)   face: yaw toward its vent's landing (the jelly's side)
//   wake: the box that wakes it   vent: the vent that lands you on the same furniture (`land`)
//   returnTo: an act (1) whose layout puts the hidden piece back when the Elite is beaten (Elites.giveBack)
//   hide: the apartment object it stands in for while alive   stand: where a 1 on 1 with it puts you
// No two are ever awake together (guard story night4/elite-spots-are-spread-out): their wake boxes never
// overlap and each stands 2 m or more from the next.
// "Nothing from the back shelves" (Chan): the Glass-dome speaker is up there, so the third is the Headphones.
// clears: act 1's things that stand where the Elite does, hidden in act 4 only (layout-baked.js)
export const ELITES4 = [
  { kind: 'bowl', hide: 'Singing_bowl', clears: ['Glass_shade_floor_lamp'], area: 'lounge chair', face: 0.7, vent: 'Vent by the lounge chair',
    at: [3.16, 0.365, 1.03], wake: { min: [2.82, 0.32, 0.593], max: [3.49, 1.2, 1.433] }, stand: [3.17, 0.385, 1.275],
    seat: { min: [2.95, 0.803], max: [3.39, 1.303] } },   // seat: the cushion's top (x, z), where the bowl's Hum fills (measured: the wake box also takes in the chair's back and arms)
  { kind: 'pillow', hide: 'Mushroom_pillow', returnTo: 1, clears: ['Mustard_pillow'], area: 'sofa', face: 0.49, vent: 'Vent by the sofa',
    at: [1.196, 0.508, 1.46], wake: { min: [0.515, 0.46, 0.482], max: [2.015, 1.2, 1.782] }, stand: [1.215, 0.511, 1.70] },
  { kind: 'headphones', hide: 'Headphones', area: 'kitchen counter', face: -2.906, vent: 'Vent by the stove',
    at: [4.62, 0.94, 2.85], wake: { min: [4.35, 0.89, 1.7], max: [5.0, 1.6, 3.0] }, stand: [4.57, 0.94, 2.65] },
];

// Keep the dawn layout's floor vents tied to its own furniture placements.
const VENT_PLACEMENTS = {
  'Vent by the coffee table': { at: [2.696, 0, 2.639], land: [2.357, 0.465, 2.405] },
  'Vent by the TV': { at: [2.387, 0, 4.43], land: [2.324, 0.6, 4.428] },
  'Vent by the desk': { at: [0.803, 0, 4.069], land: [0.574, 0.752, 3.51] },
};

// The living room at dawn: the act's first scene, and the act as STAGES lists it
export const STAGE4 = {
  id: 4,
  name: 'The Encore',
  subtitle: 'Living room at dawn',
  rooms: STAGE1.rooms,
  parts: STAGE1.parts,                // act 1's apartment file (already cached from act 1)
  start: [3.05, 0, 4.4],              // just inside the hallway door, by the TV wall
  face: Math.PI,                      // facing the room, toward the window (run.js start)
  duration: 180,                      // seconds until the stage door opens (3:00)
  clock: [360, 480],                  // in-game minutes after midnight: 6:00 AM -> 8:00 AM
  sky: 'dawn',                        // the look: content/look.css --dawn-* (blue hour at 6:00 warming to gold by 8:00; main.js)
  music: 'sunrise',                   // "Sunrise Set" (music.js)
  track: 'act4',                      // the recorded bed it explores over once loaded, the drums on its beat (song-track.js TRACKS); `music` until then
  // regular bugs' Health is exactly what content/enemies.kdl says (Firefly 700, Monarch butterfly 1000, Cicada 1200), so no multiplier here; `bugs` is how many come at once: act 3's 0.7 left this room's
  // bugs costing a third of act 3's Health a second, 1 brings 43% more of them (the spawn rate and the most alive at once both rise with it)
  toughness: 1,
  power: 2,
  bugs: 1,
  xpMult: 1.6,

  noCollide: [],
  status: STAGE1.status,              // the same room: the same lights and smoke (powered.js)
  smoke: STAGE1.smoke,
  floorLight: STAGE1.floorLight.filter((s) => s.kind === 'screen').slice(1),   // the monitor's glow only: the concert dressing owns the TV
  cat: STAGE1.cat,                    // the same room: Dendi still asleep on the cat scratcher at dawn
  hide: STAGE1.hide,
  decor: [HALL_CLOCK],
  fade: {},
  doors: STAGE1.doors,
  walls: STAGE1.walls,                // the hallway opening, the safety floor and the kitchen toe kick, as in act 1
  vents: STAGE1.vents.map((v) => ({ ...v, ...VENT_PLACEMENTS[v.name] })), // the three Elite vent overrides are in layout-baked.js
  climbs: [],
  // act 1's spots, less the two the Elites' props now crowd (the sofa seat under the Mushroom pillow, the lounge chair seat)
  spots: STAGE1.spots.filter((sp) => !['sofa seat', 'lounge chair'].includes(sp.label)),
  treasures: { at: [15, 65, 115], stay: 22 },   // three in the 3 minute night
  // the opening acts (elites.js): the Singing Bowl, the Mushroom Pillow and the Headphones
  elites: ELITES4,
  eliteHp: 4,                         // 800 x 4 = 3200: each of act 4's Elites (the Singing Bowl, the Mushroom Pillow, the Headphones)

  // The sun (sunrise.js): its line runs straight across the room in x and creeps from the window
  // wall (z `from`) to `to` over the night (`duration`), then stays. All of the room on the window
  // side of it is sunlit, floor and furniture tops alike, and a jelly there loses `drain` Health a
  // second before the act's `power` (1.5 x 2 = 3; the Clog's acid is 2.667 x 1.5 = 4). Bugs and
  // Elites aren't hurt. It never reaches the stage door (z 4.35 up). `across`: the room's x span.
  sun: { from: 0.3, to: 3.3, drain: 1.5, across: [0, 5] },
  // dust in the sun (air-light.js): the room on the window side of its line; the sun comes in from -z (the grid's direction 5)
  motes: { min: [0, 0.05, -0.1], max: [5, 1.7, 3.3], face: 5, sun: true },

  // The room dressed as a show about to start (concert-dressing.js): small pieces on the real props,
  // painted flat, never a collider or a light.
  //   pulse: the lit props that flash on the song's beat (their emissive, by the apartment's names)
  dressing: {
    pulse: ['LED_cove_strip', 'Corner_LED_floor_lamp', 'Spotlight_floor_lamp'],
  },

  // When the time is up this opens on the media console (stage1.js: x 0.9-2.4, z 4.35-4.8, top 0.6):
  // land on its top (the vent by the TV goes there) to go through to the arena
  stageDoor: {
    min: [0.9, 0.55, 4.35],
    max: [2.4, 1.3, 4.83],
    to: ENCORE,
    starts: '⏰ 8:00 AM! The show is starting…',   // the TV flares and the console lights up for a few beats (concert-dressing.js), then:
    opens: '⏰ 8:00 AM! The stage door is open on the media console',
    hint: 'The stage door is open: get onto the media console by the TV',
  },

  // the act's boss, in its second scene (the Treasure book, the dev Fight boss and the death screen name it)
  boss: ENCORE.boss,
};
