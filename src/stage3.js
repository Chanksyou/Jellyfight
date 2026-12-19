// Stage 3: Medusa. The bedroom, 4 am to 6 am. Reached by beating stage 2's boss (the run carries
// on, as into act 2). Beating its boss, the Great White One, carries the run on into act 4, the Encore's
// concert (stage4.js).
// All positions are world meters (x, y, z); y is the height.
//
// Rough layout (x runs west to east, z from the hallway toward the back wall):
//   bedroom x -1.9 to 1.6, z 8.06 to 11.21; the hallway door is in its east wall (x 1.6, z 8.1-9)
//   (as laid out in the game: src/layout-baked.js moves some things from where the model has them)
//   bed x -0.93 to 0.72, z 9.1 to 11.3 (its frame 0.34 high, the mattress to 0.6-0.85), headboard
//     on the back wall; the bassinet beside it on the west (x -1.48 to -0.95, z 9.87 to 10.86)
//   vanity desk in the north-west corner (x -1.89 to -1.43, z 8.4 to 9.34, top 0.78): its back half
//     and west side cluttered (acrylic bins, a drawer tower, the wavy lamp on a jewelry box), open
//     along the front (x -1.62 to -1.43) and across the middle (z 8.8 to 9.04)
//   nightstand in the south-west corner (x -1.47 to -1.09, z 10.87 to 11.21), air purifier by the
//     west wall (x -1.6, z 9.8), floor mirror against the back wall (x 0.82 to 1.34, z 10.92 to 11.12)
//   closet doors in the east wall (x 1.56, z 9.46 to 10.27); a dresser with a changing pad on top
//     (the changing table: x -1.01 to -0.25, z 8.13 to 8.6, top 1.146) and a diaper pail along the north wall
export const STAGE3 = {
  // The powered apartment (powered.js): the air purifier's light, and the humidifier's plume
  status: [{ at: [-1.52, 0.3, 9.78], colour: 'green', pattern: 'steady' }],
  smoke: [{ at: [-1.28, 0.93, 11.03], h: 0.3, kind: 'mist' }],
  floorLight: [{ at: [-1.25, 8.7], r: 0.5, kind: 'night' }],   // the night light's pool (floor-light.js), drifting pink to amber
  id: 3,
  name: 'Medusa',
  subtitle: 'Bedroom',
  rooms: ['Bedroom'],
  // dust drifting in the moonlight from the west window (air-light.js): the box it drifts in, and the grid direction the moon comes from (1: from -x)
  motes: { min: [-1.9, 0.05, 8.1], max: [1.6, 1.9, 11.2], face: 1 },
  parts: ['act1', 'act3'],           // apartment files to load (apartment.js): act 3 adds the bedroom
  evolve: 'Your ephyra grows into a full-grown <b>Medusa</b>.',
  start: [1.0, 0, 8.85],             // open floor between the foot of the bed and the dresser
  duration: 260,                      // seconds until the boss comes (4:20)
  clock: [240, 360],                  // in-game minutes after midnight: 4:00 AM -> 6:00 AM
  music: 'bloom',                     // the song while you explore (music.js SONGS): "Medusa Bloom"
  track: 'act3',                    // the recorded bed it explores over once loaded, the drums on its beat (song-track.js TRACKS); `music` until then
  // tougher again than act 2 (stage2.js says what each one is): 3x the bugs' health, 2x every hit
  // you take, 1.6x the XP (1.6 keeps the level at the Boss door where it was before content/waves.kdl's
  // second 15% cut to act 3's spawn rate)
  toughness: 3,
  eliteHp: 2.25,                      // the Alligator's, the Bull's and the Coffer's Health: 800 x 2.25 = 1800
  bossHp: 1.6,                        // the shark's Health: 5000 x 1.6 = 8000
  power: 2,
  bugs: 0.7,                        // 18% fewer regular spawns than before; at most 14 alive
  xpMult: 1.6,

  // Wasp nests (content/enemies.kdl "nest"): from `from` seconds into the night (1:30), `count` of
  // these spots get one (run.js spawnNests). A spot is
  // where the nest's flat top meets a wall or the side of furniture (`at`), and the way out from
  // that surface (`out`, x and z); the nest hangs from there with its side against it, low enough
  // that you can hit it from the floor. The story nests/bedroom-spots checks every one.
  nests: {
    count: 2,
    from: 90,
    spots: [
      { on: 'the east side of the bed', at: [0.72, 0.55, 9.6], out: [1, 0] },
      { on: 'the west side of the bed', at: [-0.92, 0.55, 9.4], out: [-1, 0] },
      { on: 'the foot of the bed', at: [-0.1, 0.55, 9.1], out: [0, -1] },
      { on: 'the closet doors', at: [1.56, 0.45, 9.9], out: [-1, 0] },
      { on: 'the east wall by the closet', at: [1.59, 0.42, 10.6], out: [-1, 0] },
      { on: 'the front of the floor mirror', at: [1.08, 0.5, 10.95], out: [0, -1] },
    ],
  },

  // The retired shelf plant's trailing strands (parts of the shelf, Floating_shelf_3-5) and the baked plushies stay hidden to keep the shark arena clear.
  // (The planter above the bed is drawn again by set-dressing.js, which also hides its baked leaves; they are instances of the model's shared leaf meshes.)
  // Vanity_desk_22 is the inlaid wooden box on the vanity desk: the Coffer takes its place
  hide: ['Baby_wipes', 'Ornate wall clock', 'Pothos', 'Plush_crocodile', 'Yellow_plush', 'Red_plush', 'Vanity_desk_22', 'Vanity_desk_26',
    'Floating_shelf_3', 'Floating_shelf_4', 'Floating_shelf_5',
    { name: 'Shell_114', within: [[-1.6, 0.9, 10.8], [0.3, 1.85, 11.21]] }, { name: 'Shell_115', within: [[-1.6, 0.9, 10.8], [0.3, 1.85, 11.21]] }],
  noCollide: [],
  fade: {},
  doors: { bath: 'closed', laundry: 'closed', coat: 'closed', bedroom: 'closed', front: 'closed' },
  walls: [
    // a safety floor just under the real one
    { min: [-1.95, -0.05, 8.0], max: [1.65, 0, 11.25] },
    // under the bed, from the floor to the top of its slats, out to the inner faces of the frame's rails (set-dressing.js
    // buildBed): the jelly walked in under the rails and got up among the slats, where six layers of bed hid it from the
    // camera. Under the rails stays open: a bug stands there to climb the bed's side (bug-climb.js links)
    { min: [-0.929, 0, 9.077], max: [0.643, 0.29, 11.209] },
  ],

  // Floor vents: step on one and the air blows you up in an arc that lands on `land` (`over`, if given, is the
  // height of a rim in the way: the arc rises above it before crossing, the bassinet's side is 0.81 m, plus room for the jelly)
  vents: [
    { name: 'Bedroom vent by the bed', at: [0.848, 0.002, 9.002], radius: 0.056, land: [0.536, 0.641, 9.203], to: 'the bed' },
    { name: 'Bedroom vent by the dresser', at: [-0.161, 0.002, 8.489], radius: 0.056, land: [-0.354, 1.146, 8.364], to: 'the dresser' },
    { name: 'Bedroom vent by the vanity', at: [-1.641, 0.002, 9.44], radius: 0.05, land: [-1.476, 0.78, 9.275], to: 'the vanity desk' },
    { name: 'Bedroom vent by the air purifier', at: [-1.311, 0.002, 9.874], radius: 0.05, land: [-1.055, 0.571, 10.048], over: 0.95, to: 'the bassinet' },
  ],
  // Fabric you can climb (none here yet)
  climbs: [],

  // Where treasures can turn up (only the open ones are kept: Run.openSpot)
  spots: [
    { area: 'Bedroom', at: [1.0, 0, 8.85], label: 'by the door' },
    { area: 'Bedroom', at: [1.1, 0, 9.9], label: 'by the closet' },
    { area: 'Bedroom', at: [1.1, 0, 10.6], label: 'by the floor mirror' },
    { area: 'Bedroom', at: [-0.2, 0, 8.8], label: 'in front of the diaper pail' },
    { area: 'Bedroom', at: [-1.2, 0, 9.5], label: 'between the vanity and the bassinet' },
    { area: 'Bedroom', at: [-1.65, 0, 9.4], label: 'by the air purifier' },
    { area: 'Bedroom', at: [0.3, 0.641, 9.4], label: 'foot of the bed' },
    { area: 'Bedroom', at: [0.4, 0.641, 9.9], label: 'middle of the bed' },
    { area: 'Bedroom', at: [-0.6, 0.641, 9.6], label: 'the bed, by the bassinet' },
    { area: 'Bedroom', at: [-0.5, 1.146, 8.25], label: 'the dresser' },
  ],
  treasures: { at: [15, 75, 135, 200], stay: 22 },   // as in acts 1 and 2

  // The act's Elites (elites.js): the plush alligator, resting on the pillows at the head of the bed
  // in the gap between them, facing the foot of the bed (`face`; the real plush, out on the
  // mattress, is hidden above). It sleeps until you're on the bed (`wake`: the top of the bed) and
  // settles back when you leave; `stand` is where a 1 on 1 with it puts you.
  // The shark takes over the bed: elites are cleared at its intro.
  elites: [
    { kind: 'croc', at: [-0.105, 0.596, 10.03],   // on the mattress, clear of the pillows (z 10.44 up) even as it turns round (about 36 cm each way): guard elite-room
      face: Math.PI, area: 'bed', wake: { min: [-0.97, 0.55, 9.05], max: [0.76, 1.3, 11.3] }, stand: [-0.1, 0.65, 9.75] },
    // the plush bull on the changing table: the dresser on the north wall (Dresser_and_changing_station,
    // x -1.01 to -0.25, z 8.13 to 8.6), its pad 1.146 up. It sits at the west end of the pad, facing
    // the room; the vent by the dresser lands you 27 cm east of it. Awake while you're on the table top
    { kind: 'bull', at: [-0.82, 1.146, 8.36], face: 0.3, area: 'changing table', wake: { min: [-1.02, 1.1, 8.2], max: [-0.4, 1.7, 8.53] }, stand: [-0.5, 1.146, 8.36] },
    // the Latticework Coffer on the vanity desk, where its inlaid wooden box sat (hidden above), at
    // the back of the desk's open front strip, facing down it (south); the vent by the vanity lands
    // you 70 cm in front of it. Awake while you're on the desk top (its jewels rain anywhere in `wake`)
    { kind: 'coffer', at: [-1.48, 0.78, 8.51], face: 0, area: 'vanity desk', wake: { min: [-1.89, 0.74, 8.4], max: [-1.19, 1.4, 9.34] }, stand: [-1.52, 0.78, 9.0] },
  ],

  // The shark's arena is the bed: it walks on its fins and dives beneath the quilt.
  boss: {
    name: 'The Great White One',
    kind: 'shark',
    track: 'boss-shark',                 // its fight's recorded loop (song-track.js TRACKS); the synthesized 'machinery' plays until it loads
    intro: 'Something is moving beneath the quilt…',
    line: 'A fin under the quilt.',                 // under its name card as the fade clears (run.js updateBossIntro)
    spawn: [-0.15, 0.65, 10.05],       // the middle of the open bed, in front of the pillows
    faceBoss: true,
    // the flat of the bed, edge to edge (x -0.95 to 0.67, where the sheet starts to roll over the sides) and from its
    // foot to the front edge of the pillows (z 10.48): the force field
    // closes right along the pillows, so the pillows and the bolster behind them stay outside the
    // fight and the whole arena is level, somewhere the shark can reach
    arenaMin: [-0.95, 0.6, 9.07],
    arenaMax: [0.67, 1.3, 10.48],
    playerStart: [-0.1, 0.7, 9.4],
    // round the open bed (only there in the fight), a little below the mattress so there's no gap
    walls: [
      { min: [-0.99, 0.55, 9.03], max: [-0.95, 1.3, 10.52] },   // west, by the bassinet
      { min: [0.67, 0.55, 9.03], max: [0.71, 1.3, 10.52] },     // east
      { min: [-0.99, 0.55, 9.03], max: [0.71, 1.3, 9.07] },     // the foot
      { min: [-0.99, 0.55, 10.48], max: [0.71, 1.3, 10.52] },   // along the front of the pillows
    ],
  },
};
