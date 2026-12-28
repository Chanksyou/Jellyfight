import { LOOK } from './look.js';

const JELLY = LOOK.num('jelly-scale', 1);   // content/look.css
const JELLY_H = 0.08925 * JELLY;            // collision height (8.9 cm at --jelly-scale 1)

// All distances are in METERS. The apartment is built at real-world scale,
// and the player is a ~9 cm tall critter living inside it.
export const CONFIG = {
  player: {
    radius: 0.0306 * JELLY,   // collision radius (3.06 cm at --jelly-scale 1)
    height: JELLY_H,          // collision height (8.9 cm)
    walkSpeed: 0.42,     // m/s at 100% Pulse
    // a landed hit shoves you away from what hit you: stronger and longer the more it hurt,
    // with a brief grip drop (slide) so ground damping or holding forward doesn't swallow it,
    // and a small vertical hop on heavier hits (~3 cm at 1 dmg, ~17 cm at 6 dmg, ~33 cm at 10 dmg)
    hitPush: {
      base: 0.16, perDamage: 0.12, max: 1.5,
      slideBase: 0.06, slidePerDamage: 0.018, slideMax: 0.22, slideGrip: 0.72,
      launchFrom: 2.5, launchPerDamage: 0.025, launchMax: 0.24,
    },
    levelSafe: 1,  // seconds of play after a level-up pick that nothing can hurt the jelly (run.js levelUp)
    touchGap: 1,   // seconds before the same bug (or Boss) can hurt the jelly by touch again (run.js hit)
    jumpHeight: 0.2,     // 20 cm at 100% Jump height: clears the bathroom sink bowl (17.5 cm deep) with room to spare
    gravity: 1.0,        // very low: a jump hangs in the air for about a second
    maxFall: 1.1,        // terminal fall speed, so long drops stay gentle
    stepHeight: 0.013,   // ledges lower than this (rugs, mats, the tub's floor panel) are walked up automatically
    maxSlope: 1.2,       // on open hills (the jungle): the steepest ground the jelly can swim up, as rise over run (1.2 = 50 degrees)
    slipSpeed: 0.45,     // m/s it slips down anything steeper
    wade: 0.25,               // how much slower it swims in the jungle's river (jungle-river.js)
    current: 0.15,            // but with the current it swims this much faster than on land; the more it turns across it, the less
    groundAccel: 15,
    airAccel: 6,         // floaty jumps need good air control
    turnSpeed: 12,
    climbSpeed: 0.3,     // m/s up fabric
    ventRide: 1 / 0.6,   // a vent ride takes this times its base time (player.js launch): 40% slower, 1.8 to 2.6 s
    ventArcMargin: 0.17,  // how far a vent ride's peak clears the higher of its ends and the rim between (m): player.js launch
    ventArcPeak: 0.3,   // how far through a vent ride (0 to 1) it peaks: early, so it is above the furniture's edge before it crosses
    ventArcLift: 0.2,    // the share of a vent ride before it starts across (it eases in from there): clears an edge a hand from the vent
    airJumpMul: 0.85,    // a mid-air jump is a bit weaker than one from the ground
    // jump feel (platformer conventions: Mario's heavier fall, Celeste's buffer and coyote time)
    coyoteTime: 0.1,     // s after walking off an edge that a jump still works
    jumpBuffer: 0.12,    // s before landing that a jump press still counts (it jumps on touchdown)
    jumpCut: 3,          // gravity x this while rising after jump is let go: a tap is a short hop, a hold the full height
    fallGravity: 2.5,    // gravity x this on the way down: it floats up, hangs, then drops
    apexHang: 0.55,      // gravity x this near the top of a held jump (|vy| under apexBand): a beat of hang time
    apexBand: 0.12,      // m/s
  },
  camera: {
    distance: LOOK.num('camera-distance', 0.765),   // how far from the player the camera sits
    pitch: LOOK.num('camera-tilt', 1.05),         // starting tilt (~60 degrees down): mostly top-down, still behind the player
    minDistance: 0.2,
    maxDistance: 0.9,
    introDistance: LOOK.num('intro-camera-distance', 1.4),   // a first run's opening look at the room: m further back and radians higher, easing to the normal view
    introPitch: LOOK.num('intro-camera-pitch', 0.25),
    height: 0.051,       // look-at point above the player's feet
    minPitch: 0.45,      // never lower than ~26 degrees, so the floor around you stays in view
    maxPitch: 1.3,       // never fully overhead (~75 degrees)
    seeThrough: true,    // what blocks the view (over the jelly, or between it and the camera) fades out
    minFadeSize: JELLY_H * 2,   // only items larger than twice the jelly's height (~18 cm) fade out for the camera
    clearRadius: 0.015,  // what comes this close to the camera's line of sight fades too, so walls don't slice the frame edge
    sensitivity: 0.0025,
    fov: 60,
    near: 0.002,         // tiny near plane so walls don't vanish when the camera is close
    // Camera clearance (camera.js): the camera keeps inside the walls, floors and ceilings (the
    // `structural` pieces) by dollying in along the same view, never by turning it. content/look.css --camera-clear-*.
    clearMargin: LOOK.num('camera-clear-margin', 0.04),     // m kept between the lens and a wall: the near plane plus the biggest shake
    clearMin: LOOK.num('camera-clear-min', 0.16),           // m: it never dollies in closer than this, even hard against a wall
    clearBand: LOOK.num('camera-clear-band', 0.12),         // m before a wall where the dolly starts to ease in
    clearEase: LOOK.num('camera-clear-ease', 0.05),         // m it has already come in by when the lens reaches the wall
    clearHold: LOOK.num('camera-clear-hold', 0.1),          // s it stays in after the wall clears
    clearRecover: LOOK.num('camera-clear-recover', 9),      // per s: how fast it eases back out (about 0.25 s to settle)
    clearLook: LOOK.nums('camera-clear-look', [0.03, 0.07, 0.12, 0.2, 0.32]),   // s ahead along the turn and the jelly's motion that it looks for what will be in the way: one ray each
    clearSense: LOOK.num('camera-clear-sense', 40),         // per s: how fast it picks up a turn or a move
    clearSpeed: LOOK.num('camera-clear-speed', 3.6),        // m/s: the fastest it glides in (a wall reached sooner than that still moves it at once)
    clearSpeedOut: LOOK.num('camera-clear-speed-out', 2.4), // m/s: the fastest it eases back out
    fixtureLift: LOOK.num('camera-fixture-lift', 0.22),     // rad steeper the view tilts while a fixture that never fades (the kitchen) is in the way
    fixtureRate: LOOK.num('camera-fixture-rate', 6),        // per s: how fast it tilts there and back
    far: 60,
  },
};
