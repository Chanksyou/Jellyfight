// Player-made jellyfish. A "look" is plain JSON (saved in localStorage) and buildCharacter(look)
// turns it into a model with procedural animation. `body` picks the species (SPECIES below):
// every species is the same kit of parts (a lathed bell, canals, a lobed rim with a fringe,
// oral arms, the six-ish hunting tentacles the Lash strikes with) with its own numbers.
//
// Anything with the same shape as buildCharacter's return value can be the player's
// avatar: { root: Object3D, update(dt, state), land(impact), dispose() }, plus optionally
// pulse() (a jump's bell squeeze), dry(k) (drying out in the sun) and tentacles (a TentacleRig the Lash strikes with). When we get a
// rigged model, a second builder can map the same look (colors, hat, eyes) onto it.
//
// Models are built in "units": 1 unit = the character's height, bottom at y = 0, facing +z.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TentacleRig } from './tentacles.js';
import { ArmRig, depth } from './arms.js';
import { squeeze, thrust, thrustPeak, holdOf, strokeAt, sinkOf, spring } from './swim.js';
import { bellFlex, flexWeights, patchBell, patchFace, wearSkin, RIM_LAG } from './bell-flex.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
const FINE_SIDES = 8;   // sides of a fringe hair on the title
import { IS_TOUCH } from './touch.js';
import { growHat } from './wild-looks.js';
import { WILD_HATS, WILD_PATTERNS, WILD_EYES, WILD_TENTACLES, WILD_ARMS } from './wild.js';
import { WILD_FINISHES, growSkin } from './wild-finishes.js';
import { eyeMaterial, eyePiece } from './wild-limbs.js';

// The jelly is drawn a little bigger (--jelly-draw on a desktop, --phone-jelly-draw on a phone): the picture only; hit size, camera and
// effect sizes stay as they are. Everything placed on the body reads the drawn height through this.
export const drawScale = () => LOOK.num(IS_TOUCH ? 'phone-jelly-draw' : 'jelly-draw', 1);
export const drawnBigger = (avatar) => { avatar.root.scale.setScalar(drawScale()); return avatar; };

// The species. Bell: `R` its radius and `profile` its outline from rim to crown ([radius, height],
// in multiples of R); `square` makes it a rounded box; `lobes` scallops the rim (`lobeAmp` deep).
// `canals`: glowing lines down the inner bell; `crownSpots`: bright dots on top. `fringe`: fine
// marginal tentacles ([count, shortest, longest, thickness]); `organs`: the bright sense dots on
// the rim. `arms`: oral arms ({ n, len, width, frill, twist }). `tentacles`: the hunting tentacles
// ({ count, length, thickness, flare, corners: bundles at a box bell's corners }). `outer`: how
// see-through the bell is. `extra`: a species' own feature (built in jellyParts). `sides`: a cut bell of
// that many flat facets (a gem) instead of a round one. A bell's rim is as wide as the first profile point.
export const SPECIES = {
  nettle: {
    name: 'Sea Nettle', blurb: 'Tall bell, long frilly arms, six long stinging tentacles.',
    R: 0.27, profile: [[1, -0.07], [1.02, 0.11], [1, 0.37], [0.945, 0.63], [0.83, 0.89], [0.67, 1.15], [0.44, 1.33], [0.22, 1.44], [0, 1.48]],
    canals: 16, crownSpots: 26, lobes: 16, lobeAmp: 0.06, fringe: [40, 0.12, 0.24, 0.006], organs: 8,
    arms: { n: 4, len: 0.5, width: 0.09, frill: 0.02, twist: 2.4 },
    tentacles: { count: 6, length: 0.95, thickness: 0.024, flare: 0.1 }, outer: 0.28,
  },
  moon: {
    name: 'Moon Jelly', blurb: 'A wide, flat saucer with four glowing rings and a fine fringe.',
    R: 0.34, profile: [[1, -0.05], [1.03, 0.06], [0.98, 0.18], [0.86, 0.31], [0.64, 0.42], [0.35, 0.5], [0, 0.53]],
    canals: 32, crownSpots: 0, lobes: 8, lobeAmp: 0.03, fringe: [120, 0.035, 0.06, 0.003], organs: 8,
    arms: { n: 4, len: 0.4, width: 0.09, frill: 0.016, twist: 1.2 },
    tentacles: { count: 6, length: 0.6, thickness: 0.014, flare: 0.25 }, outer: 0.24, extra: 'rings',
  },
  lion: {
    name: "Lion's Mane", blurb: 'A lobed dome with a huge mane of hair and eight heavy arms.',
    R: 0.3, profile: [[1, -0.05], [1.02, 0.1], [0.97, 0.35], [0.85, 0.6], [0.62, 0.82], [0.33, 0.95], [0, 0.99]],
    canals: 16, crownSpots: 10, lobes: 8, lobeAmp: 0.12, fringe: [160, 0.25, 0.55, 0.0045], organs: 8,
    arms: { n: 8, len: 0.72, width: 0.13, frill: 0.035, twist: 3 },
    tentacles: { count: 6, length: 1.1, thickness: 0.02, flare: 0.15 }, outer: 0.3,
  },
  box: {
    name: 'Box Jelly', blurb: 'A clear, square bell, tentacles bundled at its four corners.',
    R: 0.27, square: true, profile: [[1, -0.04], [1, 0.3], [0.96, 0.75], [0.82, 1.05], [0.48, 1.24], [0, 1.28]],
    canals: 4, crownSpots: 6, lobes: 0, lobeAmp: 0, fringe: null, organs: 4,
    arms: { n: 4, len: 0.42, width: 0.09, frill: 0.014, twist: 1.2 },
    tentacles: { count: 8, length: 1.05, thickness: 0.016, flare: 0.05, corners: true }, outer: 0.2, extra: 'pedalia',
  },
  crystal: {
    name: 'Crystal Jelly', blurb: 'Almost invisible, with dozens of fine glowing canals.',
    R: 0.3, profile: [[1, -0.04], [1.02, 0.08], [0.97, 0.25], [0.85, 0.42], [0.62, 0.57], [0.33, 0.66], [0, 0.68]],
    canals: 64, crownSpots: 0, lobes: 0, lobeAmp: 0, fringe: [140, 0.14, 0.22, 0.002], organs: 0,
    arms: { n: 4, len: 0.4, width: 0.09, frill: 0.014, twist: 1.4 },
    tentacles: { count: 6, length: 0.85, thickness: 0.012, flare: 0.2 }, outer: 0.14,
  },
  egg: {
    name: 'Fried Egg', blurb: 'A flat dome with a golden yolk and eight short club arms.',
    R: 0.3, profile: [[1, -0.04], [1.02, 0.1], [0.95, 0.3], [0.78, 0.5], [0.5, 0.64], [0, 0.7]],
    canals: 16, crownSpots: 0, lobes: 16, lobeAmp: 0.04, fringe: [60, 0.06, 0.1, 0.005], organs: 8,
    arms: { n: 8, len: 0.4, width: 0.09, frill: 0.016, twist: 1.2 },
    tentacles: { count: 6, length: 0.75, thickness: 0.018, flare: 0.15 }, outer: 0.3, extra: 'yolk',
  },
  onion: {
    name: 'Onion Dome', blurb: 'A swelling dome that rises to a point.',
    R: 0.27, profile: [[1, -0.05], [1.08, 0.2], [1.1, 0.45], [0.95, 0.75], [0.6, 1.05], [0.25, 1.3], [0.08, 1.5], [0, 1.62]],
    canals: 8, crownSpots: 8, lobes: 8, lobeAmp: 0.05, fringe: [30, 0.1, 0.18, 0.006], organs: 8,
    arms: { n: 4, len: 0.5, width: 0.1, frill: 0.02, twist: 2.4 },
    tentacles: { count: 6, length: 0.95, thickness: 0.022, flare: 0.1 }, outer: 0.3,
  },
  bubble: {
    name: 'Bubble', blurb: 'An almost-round ball of jelly.',
    R: 0.3, profile: [[0.7, -0.08], [0.95, 0.1], [1.02, 0.4], [0.95, 0.75], [0.72, 1.02], [0.4, 1.18], [0, 1.22]],
    canals: 0, crownSpots: 0, lobes: 0, lobeAmp: 0, fringe: [24, 0.06, 0.1, 0.005], organs: 0,
    arms: { n: 4, len: 0.45, width: 0.1, frill: 0.02, twist: 2 },
    tentacles: { count: 6, length: 0.9, thickness: 0.02, flare: 0.15 }, outer: 0.35,
  },
  gem: {
    name: 'Gem', blurb: 'A cut crystal with flat shining facets.',
    R: 0.3, sides: 6, profile: [[0.85, -0.04], [1, 0.15], [1, 0.5], [0.6, 0.95], [0, 1.1]],
    canals: 6, crownSpots: 0, lobes: 0, lobeAmp: 0, fringe: null, organs: 6,
    arms: { n: 4, len: 0.45, width: 0.1, frill: 0.012, twist: 1.5 },
    tentacles: { count: 6, length: 0.9, thickness: 0.02, flare: 0.1 }, outer: 0.4,
  },
  comb: {
    name: 'Comb Jelly', blurb: 'An oval jelly with eight rows of rainbow lights rippling down it.',
    R: 0.25, profile: [[0.6, -0.06], [0.86, 0.06], [1, 0.3], [1.02, 0.6], [0.92, 0.9], [0.7, 1.15], [0.38, 1.32], [0, 1.38]],
    canals: 8, crownSpots: 0, lobes: 0, lobeAmp: 0, fringe: null, organs: 0,
    arms: { n: 4, len: 0.42, width: 0.09, frill: 0.016, twist: 1.6 },
    tentacles: { count: 6, length: 1, thickness: 0.014, flare: 0.2 }, outer: 0.22, extra: 'combs',
  },
};

// Signature bells share the Nettle's rim, arms and hunting rig. Only the shell changes.
Object.assign(SPECIES, {
  lantern: {
    ...SPECIES.nettle, name: 'Lantern', blurb: 'A narrow waist under a round lantern cap.',
    profile: [[1,-0.07],[0.78,0.12],[0.69,0.31],[0.76,0.52],[1,0.83],[1,1.05],[0.86,1.28],[0.56,1.42],[0,1.46]],
    canals: 8, crownSpots: 0,
  },
  parasol: {
    ...SPECIES.nettle, name: 'Parasol', blurb: 'A flared skirt and a small raised dome.',
    profile: [[1,-0.07],[1.15,0.04],[1.12,0.16],[0.85,0.32],[0.61,0.44],[0.59,0.65],[0.45,0.81],[0.24,0.9],[0,0.92]],
    canals: 12, crownSpots: 0,
  },
  spool: {
    ...SPECIES.nettle, name: 'Spool', blurb: 'A sharply tapered base and a broad, flat crown.',
    profile: [[1,-0.07],[0.72,0.18],[1.06,0.6],[1.06,1.05],[0.78,1.29],[0,1.31]],
    canals: 8, crownSpots: 0,
  },
  // the new world's: the Elderbell (jungle-elder.js) as small as you are, its hem in deep folds, four spheres of light hung from it
  elderbell: {
    name: 'Little Elderbell', blurb: 'A wide, folded bell with four lit hearts and four spheres of light.',
    R: 0.3, ribs: [16, 0.035, 8, 0.1], profile: [[1.06, -0.12], [1.13, -0.02], [1.08, 0.1], [1.01, 0.24], [0.97, 0.42], [0.92, 0.62], [0.83, 0.82], [0.68, 1.01], [0.48, 1.15], [0.25, 1.23], [0, 1.25]],
    canals: 32, crownSpots: 34, lobes: 8, lobeAmp: 0.06, fringe: [72, 0.05, 0.2, 0.0035], organs: 0,
    arms: { n: 6, len: 0.62, width: 0.12, frill: 0.03, twist: 2.6 },
    tentacles: { count: 6, length: 1, thickness: 0.017, flare: 0.16 }, outer: 0.24, extra: 'spheres',
  },
});

// Trophy prints are painted once on the same texture as ordinary patterns.
// Each stamp is a 32-unit silhouette with optional cutouts.
export const PRINTS = {
  tide: ['Low tide','floor-dweller','M1 17 Q8 2 18 11 Q26 18 31 9 Q26 30 13 20 Q6 14 1 23Z'],
  sweep: ['Supernova','full-clearance','M16 0L20 10L29 4L23 14L32 18L21 20L25 31L16 24L7 31L11 20L0 18L9 14L3 4L12 10Z'],
  flawless: ['Halo diamond','perfect-run','M16 0L31 16L16 32L1 16Z M16 6L25 16L16 26L7 16Z M16 11L20 16L16 21L12 16Z'],
  shield: ['Aegis','perfect-boss','M16 1L29 6Q29 24 16 31Q3 24 3 6Z M16 7V24Q23 19 23 10Z'],
  twins: ['Twin moons','perfect-pair','M13 2Q-10 16 13 30Q3 16 13 2 M19 2Q42 16 19 30Q29 16 19 2 M16 9L20 16L16 23L12 16Z'],
  mosaic: ['Mosaic','one-of-everything','M1 1H14V14H1Z M23 1L31 14H16Z M8 16L15 23L8 31L1 23Z M17 17H31V31H17Z'],
  bolt: ['Flash','early-retirement','M16 1H28L19 12H29L7 32L13 19H3Z'],
  keyhole: ['Skeleton key','everything-must-go','M5 5A9 9 0 1 1 17 18L30 30H21L19 26H14V21L10 20A9 9 0 0 1 5 5 M8 10A4 4 0 1 0 16 10A4 4 0 1 0 8 10'],
  clover: ['Four-leaf','make-your-own-luck','M16 11C9 -9 -9 9 11 16C-9 23 9 41 16 21C23 41 41 23 21 16C41 9 23 -9 16 11Z'],
  stronghold: ['Stronghold','built-to-last','M2 3H9V10H13V3H19V10H23V3H30V15H26V29H19V20H13V29H6V15H2Z'],
  shards: ['Shards','glass-cannon','M2 4L19 1L12 19Z M24 4L31 18L16 21Z M3 14L13 30L1 26Z M17 25L30 22L22 31Z'],
  feather: ['Feather','pack-light','M1 30L7 21Q6 3 31 1L26 13L17 16L24 17Q19 25 10 24L4 31Z'],
  dust: ['Dust puff','dust-settles','M7 25A6 6 0 1 1 10 14A7 7 0 0 1 23 11A6 6 0 0 1 26 25Z'],
  plunger: ['Plunger','plunged','M14 1H18V15H14Z M3 17Q16 10 29 17L26 31H6Z'],
  fin: ['Fin','bigger-boat','M2 30Q10 22 12 3Q24 14 30 30Z'],
  trio: ['Trio','rough-crowd','M16 1L21 8L16 15L11 8Z M7 16L12 23L7 30L2 23Z M25 16L30 23L25 30L20 23Z'],
  gem: ['Gem','pack-rat','M8 4H24L31 13L16 30L1 13Z M9 13H23L16 24Z'],
  spade: ['Ace','trust-the-hand','M16 1C12 8 -4 16 4 23Q9 27 14 22L10 31H22L18 22Q23 27 28 23C36 16 20 8 16 1Z'],
};

export const OPTIONS = {
  body: Object.entries(SPECIES).map(([id, s]) => [id, s.name]),
  eyes: [['round', 'Dots'], ['big', 'Big'], ['sleepy', 'Sleepy'], ['angry', 'Fierce'], ['cyclops', 'Cyclops'],
    ['lynx','Cat eyes'], ['wink','Wink'], ['joy','Joy'], ['nova','Starstruck'], ['oracle','Third eye'],
    ['googly', 'Googly eyes'], ['hearts', 'Heart eyes'], ['stars', 'Star eyes'], ['snorkel', 'Snorkel mask'], ['monocle', 'Monocle'], ['glasses3d', '3D glasses'],
    ['goldmask', 'Golden mask'], ['shades', 'Gold shades'], ['goldspecs', 'Bookworm specs'], ['pixelshades', 'Pixel shades'],
    ...Object.entries(WILD_EYES).map(([id, w]) => [id, w.name])],
  mouth: [['smile', 'Smile'], ['open', 'Open'], ['fangs', 'Fangs'], ['purr','Whiskers'], ['smirk','Smirk'], ['grin','Grin'], ['pout','Pout'],
    ['none', 'None'], ['moustache', 'Moustache'], ['tongue', 'Tongue out'], ['bubblegum', 'Bubble gum'], ['goldtooth', 'Gold tooth']],
  top: [['none', 'None'], ['antennae', 'Antennae'], ['sprout', 'Sprout'], ['partyhat', 'Party hat'], ['bow', 'Bow'], ['crown', 'Crown'], ['horns', 'Horns'],
    ['tophat', 'Top hat'], ['beanie', 'Beanie'], ['witch', 'Witch hat'], ['cowboy', 'Cowboy hat'], ['halo', 'Halo'], ['flower', 'Flower'],
    ['propeller', 'Propeller cap'], ['chef', 'Chef hat'], ['catears', 'Cat ears'], ['unicorn', 'Unicorn horn'],
    // the shop's (bought with Pearls, cosmetics.js PRICES)
    ['bottlecap', 'Bottle cap'], ['thimble', 'Thimble helm'], ['paperboat', 'Paper boat'], ['stickynote', 'Sticky note'], ['showercap', 'Shower cap'],
    ['shell', 'Hermit shell'], ['starfish', 'Starfish'], ['sock', 'Odd sock'], ['lampshade', 'Lampshade'], ['fishbowl', 'Fishbowl'], ['coral', 'Coral crown'],
    // the golden ones are earned (cosmetics.js NEEDS)
    ['goldcrown', 'Golden crown'], ['laurel', 'Golden laurel'], ['goldantlers', 'Golden antlers'],
    ['earmuffs', 'Dust-bunny earmuffs'], ['duck', 'Golden duck'], ['sharkfin', 'Golden fin'], ['headset', 'Encore headset'],
    ['goldbook', 'Golden book'], ['goldkettle', 'Golden kettle'], ['tiara', 'Diamond tiara'],
    ['crown_nettle', 'Nettle crown'], ['crown_moon', 'Moon crown'], ['crown_lion', 'Mane crown'], ['crown_box', 'Box crown'], ['crown_crystal', 'Crystal crown'], ['crown_egg', 'Yolk crown'],
    ...Object.entries(WILD_HATS).map(([id, w]) => [id, w.name])],   // the new world's (wild.js)
  pattern: [['none', 'None'], ['rings', 'Rings'], ['stripes', 'Stripes'], ['freckles', 'Freckles'],
    ['spots', 'Spots'], ['hearts', 'Hearts'], ['stars', 'Stars'], ['zigzag', 'Zigzag'], ['spiral', 'Spiral'],
    ['petals','Petals'], ['mirror','Disco tiles'], ['tabby','Tabby'],
    ['koi','Koi'], ['orca','Orca'], ['galaxy','Galaxy'], ['lava','Lava lamp'], ['bone','Skeleton'], ['glass','Stained glass'], ['rosette','Leopard'], ['yin','Yin yang'],
    ...Object.entries(PRINTS).map(([id,[name]]) => [id,name]),
    ...Object.entries(WILD_PATTERNS).map(([id, w]) => [id, w.name])],   // drawn on the inner bell in the second color
  arms: [['frilly', 'Frilly'], ['curly', 'Curly'], ['pompoms', 'Pom-poms'], ['streamers', 'Streamers'],
    ...Object.entries(WILD_ARMS).map(([id, w]) => [id, w.name])],   // the oral arms' style
  tentacles: [['straight', 'Straight'], ['curly', 'Curly'], ['beaded', 'Beaded'], ['ribbon', 'Ribbon'],
    ...Object.entries(WILD_TENTACLES).map(([id, w]) => [id, w.name])],   // the hunting tentacles' style (the same reach)
  finish: [['glow', 'Glow'], ['glass','Glass'], ['pearl','Pearlescent'], ['frost','Frosted'], ['neon','Neon'],
    ['gummy','Gummy'], ['opal','Opal'], ['obsidian','Obsidian'], ['gilded', 'Gilded'],
    ...Object.entries(WILD_FINISHES).map(([id, f]) => [id, f.name])],
};
// tops that keep their own colour (the Hat colour row is hidden for them)
export const OWN_COLOR_TOPS = ['none', 'sprout', 'chef', 'goldcrown', 'laurel', 'goldantlers', 'thimble', 'shell', 'fishbowl', 'coral',
  'earmuffs', 'duck', 'sharkfin', 'headset', 'goldbook', 'goldkettle', 'tiara', 'crown_nettle', 'crown_moon', 'crown_lion', 'crown_box', 'crown_crystal', 'crown_egg', ...Object.keys(WILD_HATS)];

export const SWATCHES = ['#ff6fb5', '#ff5a4e', '#ffa23a', '#ffd23a', '#8ee07a', '#37c6a8', '#4fb3ff', '#6b6bff', '#b77bff', '#f4efe6', '#6b5b4f', '#2a2a33'];

// A finish changes the clear outer shell's surface, never the colour the player picked:
// [opacity, roughness, metalness, tint, glow, tint share, glow in the bell's own colour?, canal glow]
// (the glow is otherwise in the second colour; the tint share is how far the shell's colour moves to
// `tint`; the canal glow scales the inner bell's glowing canals that show through)
const GOLD_GLOW = '#a86c00';   // the warm glow inside polished gold (Gilded's shell, arms and tentacles)
const FINISH = {
  glass: [0.12, 0.02, 0.25, '#d4ffff', 0.08, 0.68],
  pearl: [0.42, 0.3, 0.4, '#fff2fa', 0.3, 0.12],             // soft satin with a light sheen
  frost: [0.66, 0.92, 0, '#eefbff', 0.42, 0.06, true],       // matte and milky
  neon: [0.4, 0.1, 0.1, '#05030f', 0.55, 0.78, true, 1.7],    // a dark shell, the canals glowing their hardest
  gummy: [0.86, 0.03, 0, '#ffffff', 0.45, 0, true],          // thick and glossy, the colour all the way through
  opal: [0.46, 0.2, 0.3, '#f4fff9', 0.95, 0.3],              // pale, with a strong second-colour glow
  obsidian: [0.78, 0.18, 0.87, '#080316', 0.07, 0.68],
  ...Object.fromEntries(Object.entries(WILD_FINISHES).map(([id, f]) => [id, f.values])),   // (these draw the shell in their own shader too)
};
export const MOODS = ['chill', 'curious', 'sleepy', 'sassy', 'goofy', 'shy', 'royal', 'chaotic'];
export const DEFAULT_LOOK = {
  name: 'Jelly', mood: 'chill',
  body: 'nettle',
  finish: 'glow',
  color: LOOK.color('jelly-color', '#2ff0c4'),     // content/look.css
  accent: LOOK.color('jelly-accent', '#3d8cff'),
  pattern: 'none',
  arms: 'frilly',
  tentacles: 'straight',
  eyes: 'big',
  eyeColor: '#123a4a',
  mouth: 'smile',
  top: 'none',
  topColor: '#ffd23a',
  size: 1,
};

export function normalizeLook(look) {
  const out = { ...DEFAULT_LOOK };
  if (!look || typeof look !== 'object') return out;
  if (look.body === 'jellyfish') look = { ...look, body: 'nettle' };   // saved before there were species
  for (const k of Object.keys(DEFAULT_LOOK)) {
    const v = look[k];
    if (v === undefined) continue;
    if (OPTIONS[k] && !OPTIONS[k].some(([id]) => id === v)) continue;
    if (typeof v !== typeof DEFAULT_LOOK[k]) continue;
    out[k] = v;
  }
  if (!MOODS.includes(out.mood)) out.mood = 'chill';
  out.name = String(out.name).slice(0, 16) || DEFAULT_LOOK.name;
  // every jelly is the same size (a finish and a pattern not in OPTIONS, from an older save, went above)
  out.size = DEFAULT_LOOK.size;
  for (const k of ['color', 'accent', 'eyeColor', 'topColor']) if (!/^#[0-9a-f]{6}$/i.test(out[k])) out[k] = DEFAULT_LOOK[k];
  return out;
}

// isOpen(key, id): may this option be picked (the creator passes cosmetics.js unlocked, so a random
// look never hands out an award not yet earned)
export function randomLook(isOpen = () => true) {
  const pick = (a) => a[(Math.random() * a.length) | 0];
  const option = (key) => pick(OPTIONS[key].filter(([id]) => isOpen(key, id)))[0];
  const hsl = (h, s, l) => '#' + new THREE.Color().setHSL(h, s, l).getHexString();
  const h = Math.random();
  return normalizeLook({
    name: pick(['Blip', 'Wobble', 'Gloop', 'Pip', 'Mochi', 'Dot', 'Squish', 'Nib', 'Boba', 'Fizz', 'Medusa', 'Ripple']),
    body: option('body'),
    color: hsl(h, 0.8, 0.6),
    accent: hsl((h + 0.08) % 1, 0.6, 0.85),
    eyes: option('eyes'),
    eyeColor: hsl(Math.random(), 0.5, 0.25),
    mouth: option('mouth'),
    top: option('top'),
    pattern: option('pattern'),
    arms: option('arms'),
    tentacles: option('tentacles'),
    topColor: hsl((h + 0.5) % 1, 0.8, 0.6),
  });
}

// The arms' styles, as shares of a species' own arms (len, width, frill, twist), plus a coil
// round the arm (units) and a pom-pom on its end (its radius, in arm widths)
const ARM_STYLES = {
  frilly: { len: 1, width: 1, frill: 1, twist: 1, coil: 0 },
  curly: { len: 1, width: 0.5, frill: 0.3, twist: 2.5, coil: 0.035 },
  pompoms: { len: 0.6, width: 0.35, frill: 0, twist: 0.4, coil: 0, puff: 0.7 },
  streamers: { len: 1.35, width: 0.55, frill: 0, twist: 0.3, coil: 0 },
};

// Where the face, the hat and the spots go on a species' bell (in units)
function placement(sp) {
  const P = sp.profile, top = P[P.length - 1][1], R = sp.R;
  const h = top * 0.4;                                     // initial eye sizing; the whole expression is fitted below
  return {
    faceY: BELL_Y + h * R, spread: 0.1 * R / 0.27, faceScale: 0.7 * Math.min(1.15, R / 0.27),
    topY: BELL_Y + top * R + (sp.extra === 'yolk' ? 0.06 : 0) - 0.02, bellTop: BELL_Y + top * R,
    spots: { c: [0, BELL_Y + top * R * 0.3, 0], r: [R, top * R * 0.7, R], upper: true },
    halo: BELL_Y + top * R * 0.4,
  };
}

// How far in front of the bell's axis its surface is at sideways offset x, where the bell is
// `radius` wide (the face is pressed onto it): round, a rounded square (box) or flat facets (gem)
export function bellFront(sp, radius, x) {
  if (sp.square) return Math.pow(Math.max(0, (radius * 0.8) ** 4 - x ** 4), 0.25);
  if (!sp.sides) return Math.sqrt(Math.max(0, radius * radius - x * x));
  // the facet the front looks through: the lathe puts a flat face square to the front
  const n = sp.sides, step = (Math.PI * 2) / n;
  let z = 0;
  for (let k = 0; k < n; k++) {
    const p0 = step / 2 + k * step, x0 = radius * Math.sin(p0), z0 = radius * Math.cos(p0), x1 = radius * Math.sin(p0 + step), z1 = radius * Math.cos(p0 + step);
    if (x0 !== x1 && (x - x0) * (x - x1) <= 0) z = Math.max(z, z0 + (z1 - z0) * (x - x0) / (x1 - x0));
  }
  return z;
}
// how wide the bell is sideways where it is `radius` wide (a box bell's flat sides sit inside it)
export const bellHalfWidth = (sp, radius) => radius * (sp.square ? 0.8 : 1);

// a round outline pushed out toward a rounded square (box jellies), on the x/z (or x/y) plane
function squarish(geo, b = 'z') {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = b === 'z' ? p.getZ(i) : p.getY(i), a = Math.atan2(z, x);   // flat sides face the axes
    const k = 1 / Math.pow(Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4, 0.25) * 0.8;
    p.setX(i, x * k);
    if (b === 'z') p.setZ(i, z * k); else p.setY(i, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// a folded bell: `ribs` [how many run from crown to rim, how deep, how many folds its hem hangs in, how deep], drawn inwards
// of the outline, so what sits on the bell (the face, a hat) still touches it
function fold(g, sp, size) {
  const [n, deep, hem, hang] = sp.ribs, p = g.attributes.position, tall = sp.profile[sp.profile.length - 1][1] * size;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), low = 1 - Math.min(1, Math.max(0, p.getY(i) / tall));
    const k = 1 - deep * Math.min(1, low * 3) * (0.5 - 0.5 * Math.cos(a * n)) - hang * low ** 6 * (0.5 + 0.5 * Math.sin(a * hem));   // (in step with the rim's lobes)
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  const at = g.attributes.normal, row = sp.profile.length, last = p.count - row;   // (the seam where the outline meets itself)
  for (let i = 0; i < row; i++) at.setXYZ(last + i, at.getX(i), at.getY(i), at.getZ(i));
  return g;
}

function makeMaterials(look) {
  const body = (hex) => {
    const c = new THREE.Color(hex).convertSRGBToLinear();
    if (look.finish === 'matte') return new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
    const m = new THREE.MeshPhysicalMaterial({
      color: c, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.4, sheenColor: c.clone(),
      emissive: c.clone(), emissiveIntensity: look.finish === 'glow' ? 0.9 : 0.12,
    });
    return m;
  };
  const std = (hex, o = {}) => new THREE.MeshStandardMaterial({ color: new THREE.Color(hex).convertSRGBToLinear(), roughness: 0.4, ...o });
  return {
    body: body(look.color),
    accent: body(look.accent),
    top: hatSurface(look) || std(look.topColor, { roughness: 0.35, metalness: look.top === 'crown' ? 0.8 : 0 }),
    // a hat band: satin with a sheen across it (the Top hat), or stitched leather (the Cowboy hat)
    band: (look.top === 'tophat' || look.top === 'cowboy') && new THREE.MeshStandardMaterial({ map: look.top === 'tophat' ? satinBand() : stitchedBand(), roughness: look.top === 'tophat' ? 0.25 : 0.7 }),
    // the open Golden book's pages, ruled with lines of writing
    pages: look.top === 'goldbook' && new THREE.MeshStandardMaterial({ map: ruledPages(), roughness: 0.8, side: THREE.DoubleSide, emissive: new THREE.Color('#fff4d0'), emissiveIntensity: 0.2 }),
    white: std('#ffffff', { roughness: 0.15 }),
    eyeWhite: std('#ffffff', { roughness: 0.2, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.35 }),   // reads white in a warm room
    iris: std(look.eyeColor, { roughness: 0.2, emissive: new THREE.Color(look.eyeColor), emissiveIntensity: 0.15 }),
    lid: std('#' + new THREE.Color(look.color).lerp(new THREE.Color('#000000'), 0.35).getHexString(), { roughness: 0.5 }),
    gold: std('#ffd23a', { roughness: 0.3, metalness: 0.6 }),
    // the earned golden pieces: polished, with a warm glow of their own so they read in a dark room
    award: std('#ffc93a', { roughness: 0.2, metalness: 0.9, emissive: new THREE.Color('#6a4300'), emissiveIntensity: 0.6 }),
    ruby: std('#ff2a4a', { roughness: 0.1, emissive: new THREE.Color('#ff2a4a'), emissiveIntensity: 0.5 }),
    sapphire: std('#2a7aff', { roughness: 0.1, emissive: new THREE.Color('#2a7aff'), emissiveIntensity: 0.5 }),
    pink: std('#ff9ab8', { roughness: 0.6 }),
    halo: new THREE.MeshBasicMaterial({ color: new THREE.Color(look.topColor), toneMapped: false }),
    black: std('#121018', { roughness: 0.15 }),
    mouth: std('#3a1020', { roughness: 0.6 }),
    tongue: std('#ff7a9a', { roughness: 0.6 }),
    leaf: std('#5fbf4a', { roughness: 0.6 }),
    stem: std('#3f8a34', { roughness: 0.6 }),
    // the shop's household bits, and the golden awards' gems and trims
    silver: std('#d4d9e0', { roughness: 0.3, metalness: 0.7, emissive: new THREE.Color('#5a606a'), emissiveIntensity: 0.5 }),
    paper: std('#f2eee4', { roughness: 0.9, side: THREE.DoubleSide }),
    glass: new THREE.MeshStandardMaterial({ color: new THREE.Color('#dff6ff'), roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    water: new THREE.MeshStandardMaterial({ color: new THREE.Color('#5fc8ff').convertSRGBToLinear(), roughness: 0.1, transparent: true, opacity: 0.45, depthWrite: false, emissive: new THREE.Color('#0a3550'), emissiveIntensity: 0.6 }),
    fish: std('#ff8a1e', { roughness: 0.35, emissive: new THREE.Color('#ff5a00'), emissiveIntensity: 0.35 }),
    diamond: std('#f4fbff', { roughness: 0.02, metalness: 0.3, emissive: new THREE.Color('#bfe6ff'), emissiveIntensity: 0.8, flatShading: true }),
    emerald: std('#20d68a', { roughness: 0.1, emissive: new THREE.Color('#20d68a'), emissiveIntensity: 0.5 }),
    amber: std('#ffa21a', { roughness: 0.1, emissive: new THREE.Color('#ff8a00'), emissiveIntensity: 0.6 }),
    moonstone: std('#eaf2ff', { roughness: 0.15, emissive: new THREE.Color('#bcd4ff'), emissiveIntensity: 0.9 }),
    ice: new THREE.MeshStandardMaterial({ color: new THREE.Color('#d8f4ff'), roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.7, emissive: new THREE.Color('#7fd0ff'), emissiveIntensity: 0.5, flatShading: true }),
    fluff: std('#cfc8c2', { roughness: 1 }),
    enamel: std('#fffdf4', { roughness: 0.2, side: THREE.DoubleSide, emissive: new THREE.Color('#fff4d0'), emissiveIntensity: 0.3 }),
    coral: std('#ff6f7d', { roughness: 0.75 }),
    coralTip: std('#ffd3c4', { roughness: 0.7, emissive: new THREE.Color('#ff9a8a'), emissiveIntensity: 0.25 }),
    shell: look.top === 'shell' && new THREE.MeshStandardMaterial({ map: shellBands(), roughness: 0.4 }),
    shellLip: std('#ffb8a8', { roughness: 0.3 }),
    heart: std('#ff3f78', { roughness: 0.25, emissive: new THREE.Color('#ff2a6a'), emissiveIntensity: 0.55 }),
    star: std('#ffe14a', { roughness: 0.25, emissive: new THREE.Color('#ffc21a'), emissiveIntensity: 0.8 }),
    brown: std('#4a2c1c', { roughness: 0.6 }),
    gum: std('#ff8ac4', { roughness: 0.3, transparent: true, opacity: 0.88, emissive: new THREE.Color('#ff5aa8'), emissiveIntensity: 0.25 }),
    red3d: std('#ff2a3a', { roughness: 0.1, transparent: true, opacity: 0.85, emissive: new THREE.Color('#ff2a3a'), emissiveIntensity: 0.4 }),
    cyan3d: std('#2ad8ff', { roughness: 0.1, transparent: true, opacity: 0.85, emissive: new THREE.Color('#2ad8ff'), emissiveIntensity: 0.4 }),
    lens: std('#9fe8ff', { roughness: 0.05, transparent: true, opacity: 0.35 }),
    snorkel: std('#ffb21a', { roughness: 0.5 }),
    snorkelTip: std('#ff5a2a', { roughness: 0.4 }),
    pebble: std('#8a7f9a', { roughness: 0.7 }),
    steam: new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffffff'), transparent: true, opacity: 0.55, depthWrite: false }),
    // (the printed ones only for the hat that wears them: each draws a canvas)
    thimble: look.top === 'thimble' && std('#d4d9e0', { roughness: 0.3, metalness: 0.7, emissive: new THREE.Color('#5a606a'), emissiveIntensity: 0.5, bumpMap: dimples(), bumpScale: 2 }),
    origami: std(look.topColor, { roughness: 0.85, side: THREE.DoubleSide, flatShading: true }),
    note: look.top === 'stickynote' && new THREE.MeshStandardMaterial({ map: stickyNote(look.topColor), roughness: 0.85, side: THREE.DoubleSide }),
    showercap: look.top === 'showercap' && new THREE.MeshStandardMaterial({ map: dotted(look.topColor), roughness: 0.25, transparent: true, opacity: 0.92, side: THREE.DoubleSide }),
    sock: look.top === 'sock' && new THREE.MeshStandardMaterial({ map: striped(look.topColor), roughness: 0.95 }),
    sockCuff: std('#f4efe6', { roughness: 0.95 }),
    sockToe: std('#' + new THREE.Color(look.topColor).lerp(new THREE.Color('#000000'), 0.35).getHexString(), { roughness: 0.95 }),
    fabric: std(look.topColor, { roughness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color(look.topColor), emissiveIntensity: 0.25 }),
  };
}

let painted = { key: '', canvas: null };   // the last new world pattern painted: they take a moment, and a Mirage wears the same one
function canvasTexture(w, h, draw, key = '') {
  const again = key && painted.key === key, c = again ? painted.canvas : document.createElement('canvas');
  if (!again) { c.width = w; c.height = h; draw(c.getContext('2d'), w, h); if (key) painted = { key, canvas: c }; }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

// the shop's printed and woven looks (character.js tops): drawn once per look
function dimples() {
  return canvasTexture(128, 64, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#6a6a6a';
    for (let y = 6; y < h * 0.8; y += 7) for (let x = (y / 7) % 2 ? 3.5 : 0; x < w; x += 7) { g.beginPath(); g.arc(x, h - y, 2.2, 0, 7); g.fill(); }
  });
}
// A hat's own surface, in the hat colour (each draws a grey canvas the colour multiplies, so the Hat
// color row still works): felt, knit ribs, woven straw, foil stripes. Only the worn hat's is made
function hatSurface(look) {
  const make = { tophat: [felt, 0.95, 0], witch: [felt, 0.95, 0], beanie: [knit, 0.9, 0], cowboy: [straw, 0.8, 0], partyhat: [foil, 0.28, 0.55] }[look.top];
  if (!make) return null;
  const [draw, roughness, metalness] = make;
  return new THREE.MeshStandardMaterial({ color: new THREE.Color(look.topColor).convertSRGBToLinear(), map: draw(), roughness, metalness });
}
function felt() {
  return canvasTexture(128, 128, (g, w, h) => {
    const rnd = rng(7);
    g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, w, h);
    g.lineWidth = 1; g.lineCap = 'round';
    for (let k = 0; k < 900; k++) {
      const x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI, l = 2 + rnd() * 4, v = 180 + rnd() * 75 | 0;
      g.strokeStyle = `rgb(${v},${v},${v})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  });
}
function knit() {
  return canvasTexture(256, 64, (g, w, h) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h);
    // columns of V stitches, a dark groove between each rib
    for (let x = 0; x < w; x += 8) for (let y = 0; y < h; y += 6) {
      g.fillStyle = '#f2f2f2';
      g.beginPath(); g.moveTo(x + 0.5, y); g.lineTo(x + 4, y + 5); g.lineTo(x + 4, y + 2.5); g.lineTo(x + 1.5, y - 1); g.fill();
      g.beginPath(); g.moveTo(x + 7.5, y); g.lineTo(x + 4, y + 5); g.lineTo(x + 4, y + 2.5); g.lineTo(x + 6.5, y - 1); g.fill();
    }
  });
}
function straw() {
  return canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, w, h);
    // a basket weave: strands over and under in a checker, each shaded round
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
      const across = ((x + y) / 8) % 2 === 0, grad = across ? g.createLinearGradient(0, y, 0, y + 8) : g.createLinearGradient(x, 0, x + 8, 0);
      grad.addColorStop(0, '#bdbdbd'); grad.addColorStop(0.5, '#ffffff'); grad.addColorStop(1, '#a8a8a8');
      g.fillStyle = grad; g.fillRect(x + 0.5, y + 0.5, 7, 7);
    }
  });
}
function foil() {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#9c9c9c';
    for (let k = -h; k < w; k += 32) { g.beginPath(); g.moveTo(k, h); g.lineTo(k + 14, h); g.lineTo(k + 14 + h, 0); g.lineTo(k + h, 0); g.fill(); }   // diagonal stripes
  });
}
function satinBand() {
  return canvasTexture(16, 64, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#141218'); grad.addColorStop(0.45, '#4a4656'); grad.addColorStop(0.55, '#4a4656'); grad.addColorStop(1, '#141218');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
}
function stitchedBand() {
  return canvasTexture(256, 32, (g, w, h) => {
    g.fillStyle = '#2a1a12'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e8d6b4';
    for (let x = 2; x < w; x += 10) { g.fillRect(x, 5, 5, 2); g.fillRect(x, h - 7, 5, 2); }   // stitches along both edges
  });
}
function ruledPages() {
  return canvasTexture(64, 64, (g, w, h) => {
    g.fillStyle = '#fbf6ea'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#9a8a70';
    for (let y = 10; y < h - 6; y += 6) g.fillRect(8, y, w - 16 - ((y * 7) % 13), 1.5);   // lines of writing
  });
}
function stickyNote(hex) {
  return canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = hex; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, 0, w, 16);                       // the sticky strip
    g.strokeStyle = 'rgba(30,20,60,0.75)'; g.lineWidth = 5; g.lineCap = 'round';
    g.beginPath(); g.moveTo(64, 98); g.bezierCurveTo(20, 70, 30, 30, 64, 52); g.bezierCurveTo(98, 30, 108, 70, 64, 98); g.stroke();   // a doodled heart
  });
}
function shellBands() {
  return canvasTexture(16, 256, (g, w, h) => {
    g.fillStyle = '#f3e2c8'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 5; k++) { const y = h * (1 - (k + 0.1) / 5); g.fillStyle = '#c9805a'; g.fillRect(0, y - 9, w, 9); g.fillStyle = '#8a4a30'; g.fillRect(0, y - 2, w, 2); }
  });
}
function dotted(hex) {
  return canvasTexture(256, 128, (g, w, h) => {
    g.fillStyle = hex; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    for (let y = 10; y < h; y += 22) for (let x = (y / 22) % 2 ? 11 : 0; x < w + 11; x += 22) { g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
  });
}
function striped(hex) {
  return canvasTexture(256, 32, (g, w, h) => {
    g.fillStyle = hex; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f4efe6';
    for (let x = 40; x < w * 0.85; x += 36) g.fillRect(x, 0, 13, h);                      // stripes down the leg
  });
}

function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}

// Seeded RNG so a look always builds the same spots
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296;
}
function hash(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

// The jellyfish's proportions (in units): a tall, lean bell sitting high, things hanging below
const BELL_Y = 0.56;

// A soft round glow for the jelly's halo (additive, so black = nothing)
let HALO = null;
function haloTexture() {
  return HALO ||= canvasTexture(64, 64, (g, w, h) => {
    const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.35)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, w, h);
  });
}

export function buildCharacter(look, heightMeters) {
  look = normalizeLook(look);
  const sp = SPECIES[look.body], shape = placement(sp);
  const M = makeMaterials(look);
  const root = new THREE.Group();
  root.name = 'Character';
  const scaler = new THREE.Group();          // units -> meters
  scaler.scale.setScalar(heightMeters * look.size);
  root.add(scaler);
  const squash = new THREE.Group();          // squash & stretch, pivot at the bottom
  scaler.add(squash);
  const lean = new THREE.Group();            // leans forward when running
  squash.add(lean);

  const wobblers = [];                       // things that sway: [object, axis, phase, amount]
  const spinners = [];                       // things that turn: [object, axis, speed]
  const scrollers = [];                      // textures that run down the bell (or round it): [texture, speed, 'x' for round]
  let bell = null, rig = null, arms = null, fringeCoarse = null, fringeFine = null;   // jellyfish only: the pulsing bell, its tentacles and oral arms
  const riders = [];                         // [object, rest position]: on the bell, moved to follow the bend at their height

  // --- Body: the jellyfish -------------------------------------------------
  // A fluorescent jelly in the dark: a clear bell over a glowing inner bell (radial canals,
  // bright spots on the crown), a luminous rim with a fringe of fine marginal tentacles, oral
  // arms twisting down from the middle, and long glowing hunting tentacles that trail behind it.
  // The bell pulses from its rim (see update). The species (SPECIES) sets the numbers.
  bell = new THREE.Group();
  bell.position.y = BELL_Y;
  lean.add(bell);
  const base = new THREE.Color(look.color), acc = new THREE.Color(look.accent);
  const gilded = look.finish === 'gilded';
  const bellCol = gilded ? base.clone().lerp(new THREE.Color('#ffc93a'), 0.8) : base;   // the inner bell's glow (a gilded bell's runs gold)
  const rimCol = gilded ? new THREE.Color('#ffd76a') : base.clone().lerp(new THREE.Color('#f4ff8a'), 0.55);
  const glow = LOOK.num('jelly-glow', 1);
  // the second color (the arms') also lights the rim and the tentacle tips, so it shows on every bell
  const trimCol = gilded ? rimCol : acc.clone();
  const R = sp.R, box = !!sp.square;
  const lathe = (k) => {
    const n = sp.sides || (sp.ribs ? 128 : 48);
    let g = new THREE.LatheGeometry(sp.profile.map(([r, y]) => new THREE.Vector2(r * R * k, y * R * k)), n, sp.sides ? Math.PI / n : 0, Math.PI * 2);
    if (sp.sides) { g = g.toNonIndexed(); g.computeVertexNormals(); }   // flat facets
    if (sp.ribs) fold(g, sp, R * k);
    return box ? squarish(g) : g;
  };
  // inner bell (u runs around the bell, canvas top = the crown): dark, with glowing canals,
  // a glowing ring at the rim and bright spots on the crown, used as color and glow map
  const css = (c) => '#' + c.getHexString();
  const wildPattern = WILD_PATTERNS[look.pattern];
  // (a new world pattern is drawn 4 times as sharp, on the same 256 x 128 coordinates)
  const innerTex = canvasTexture(wildPattern ? 1024 : 256, wildPattern ? 512 : 128, (g, w, h) => {
    if (wildPattern) { g.scale(4, 4); w = 256; h = 128; }
    g.fillStyle = css(bellCol.clone().multiplyScalar(0.18)); g.fillRect(0, 0, w, h);
    const grad = g.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, css(bellCol.clone().multiplyScalar(0.35))); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
    g.strokeStyle = css(bellCol); g.globalAlpha = 0.95;
    const n = sp.canals, thin = n > 24;
    for (let k = 0; k < n; k++) { const x = (k + 0.5) / n * w; g.lineWidth = thin ? 1.5 : k % 2 ? 2 : 4; g.beginPath(); g.moveTo(x, h * 0.12); g.bezierCurveTo(x + 3, h * 0.4, x - 3, h * 0.65, x, h); g.stroke(); }
    g.globalAlpha = 1;
    g.fillStyle = css(rimCol); g.fillRect(0, h * 0.9, w, h * 0.1);                         // the glowing rim band
    const rnd = rng(hash(look.body));
    for (let k = 0; k < sp.crownSpots; k++) {                                              // spots on the crown
      g.fillStyle = k % 3 ? '#fff6b0' : css(rimCol);
      g.beginPath(); g.ellipse(rnd() * w, h * (0.04 + rnd() * 0.32), 2.5 + rnd() * 4, 2 + rnd() * 3, 0, 0, 7); g.fill();
    }
    if (sp.extra === 'spheres') for (let k = 0; k < 4; k++) for (const [size, a, tone] of [[1, 0.35, 1], [0.72, 0.9, 1], [0.4, 1, 0.55]]) {   // the Elderbell's four hearts, seen through it
      g.globalAlpha = a; g.fillStyle = css(acc.clone().lerp(new THREE.Color('#ffffff'), 1 - tone));
      g.beginPath(); g.ellipse((k + 0.5) / 4 * w, h * 0.3, w * 0.085 * size, h * 0.12 * size, 0, 0, 7); g.fill();
    }
    // the bell pattern, in the arm color, glowing through the clear outer bell (the texture wraps
    // round the bell, so a shape near an edge is drawn again on the other side)
    g.fillStyle = css(acc.clone().lerp(new THREE.Color('#ffffff'), 0.25)); g.globalAlpha = 1;
    if (wildPattern) { g.save(); wildPattern.paint(g, w, h, { base: css(bellCol), acc: css(acc), rim: css(rimCol), mix: (a, b, t) => css(new THREE.Color(a).lerp(new THREE.Color(b), t)) }); g.restore(); }
    if (look.pattern === 'rings') for (const [y, t] of [[0.31, 14], [0.67, 17]]) g.fillRect(0, h * y - t / 2, w, t);
    if (look.pattern === 'stripes') for (let k = 0; k < 8; k++) {
      const x = (k + 0.5) / 8 * w;
      g.beginPath(); g.moveTo(x - 2.5, h * 0.06); g.lineTo(x + 2.5, h * 0.06); g.lineTo(x + 8, h * 0.88); g.lineTo(x - 8, h * 0.88); g.fill();
    }
    if (look.pattern === 'freckles') {
      const fr = rng(hash(look.body + 'freckles'));
      for (let k = 0; k < 46; k++) {
        const x = fr() * w, y = h * (0.12 + fr() * 0.43), r = 3 + fr() * 4;
        for (const dx of [-w, 0, w]) { g.beginPath(); g.arc(x + dx, y, r, 0, 7); g.fill(); }
      }
    }
    // a scattered set in three sizes, kept above the frill: each spot, heart or star drawn at (x, y), size r
    const scatter = (draw) => {
      const rnd = rng(hash(look.pattern + 'scatter')), placed = [];
      for (const [r, n] of [[16, 5], [10, 7], [6, 10]]) for (let k = 0, tries = 0; k < n && tries < 400; tries++) {
        const x = rnd() * w, y = h * 0.12 + r + rnd() * (h * 0.52 - 2 * r);
        if (placed.some(([px, py, pr]) => Math.min(Math.abs(px - x), w - Math.abs(px - x)) ** 2 + (py - y) ** 2 < (pr + r + 4) ** 2)) continue;
        placed.push([x, y, r]); k++;
        for (const dx of [-w, 0, w]) draw(x + dx, y, r);
      }
    };
    if (look.pattern === 'spots') scatter((x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); });
    if (look.pattern === 'hearts') scatter((x, y, r) => {
      r *= 0.95; g.beginPath(); g.moveTo(x, y + r);
      g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.8, y - r * 1.5, x, y - r * 0.5);
      g.bezierCurveTo(x + r * 0.8, y - r * 1.5, x + r * 1.6, y - r * 0.2, x, y + r); g.fill();
    });
    if (look.pattern === 'stars') scatter((x, y, r) => {
      g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.4 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
      g.fill();
    });
    if (look.pattern === 'zigzag') {
      g.strokeStyle = g.fillStyle; g.lineWidth = 11; g.lineJoin = 'round';
      for (const y of [0.35, 0.69]) { g.beginPath(); for (let k = 0; k <= 16; k++) g.lineTo(k / 16 * w, h * y + (k % 2 ? -7 : 7)); g.stroke(); }
    }
    if (look.pattern === 'spiral') {
      // stripes that wind round the bell from the crown to the rim
      g.strokeStyle = g.fillStyle; g.lineWidth = 14;
      for (let k = 0; k < 2; k++) for (const dx of [-w, 0]) { const x = k / 2 * w + dx; g.beginPath(); g.moveTo(x, h * 0.06); g.lineTo(x + w, h * 0.9); g.stroke(); }
    }
    // Bake markings into the existing bell texture. No second layer to animate or draw.
    const mark = look.pattern;
    g.strokeStyle = g.fillStyle;
    if (mark === 'koi' || mark === 'lava' || mark === 'rosette') {
      const spots = rng(hash(mark));
      for (let j = 0; j < (mark === 'rosette' ? 24 : 10); j++) {
        const x = w * spots(), y = h * (0.14 + spots() * 0.68), r = 10 + 16 * spots();
        g.fillStyle = mark === 'koi' && j % 3 === 0 ? '#fff2c6' : g.strokeStyle;
        for (const dx of [-w, 0, w]) {
          g.beginPath(); g.ellipse(x + dx, y, mark === 'rosette' ? 10 : r, mark === 'lava' ? 35 : 13, j, 0, 6.29);
          if (mark === 'rosette') { g.lineWidth = 5; g.stroke(); } else g.fill();
        }
      }
    }
    if (Object.hasOwn(PRINTS,mark)) {
      // a trophy print in gold foil ink, repeated round the whole bell in two staggered rows, so it
      // reads from the front, from behind in a run and in a portrait
      const stamp = new Path2D(PRINTS[mark][2]);
      g.save();
      const foil = g.createLinearGradient(0, 0, 0, h);
      foil.addColorStop(0, LOOK.color('print-foil', '#ffc840')); foil.addColorStop(0.5, LOOK.color('print-foil-deep', '#8a5200')); foil.addColorStop(1, LOOK.color('print-foil', '#ffc840'));
      g.fillStyle = foil; g.fillRect(0, 10, w, 4); g.fillRect(0, 92, w, 4);
      g.strokeStyle = LOOK.color('print-edge','#091437'); g.lineWidth = 2.5; g.lineJoin = 'round';
      for (let row = 0; row < 2; row++) for (let j = 0; j < 8; j++) for (const dx of [-w, 0]) {
        g.save(); g.translate((j + 0.5 + row * 0.5) * w / 8 + dx, row ? 70 : 38); g.scale(0.78, 0.86); g.translate(-16,-16);
        g.stroke(stamp); g.fill(stamp,'evenodd'); g.restore();
      }
      g.restore();
    }
    if (mark === 'petals') {
      for (let j = 0; j < 8; j++) {
        const x = (j + 0.5) * w / 8, y = h * (j % 2 ? 0.62 : 0.3);
        for (let i = 0; i < 5; i++) {
          const a = i * Math.PI * 0.4 + j;
          g.beginPath(); g.ellipse(x + 8*Math.cos(a), y + 8*Math.sin(a), 8, 4, a, 0, 7); g.fill();
        }
        g.fillStyle = '#ffb237'; g.beginPath(); g.arc(x,y,3,0,7); g.fill(); g.fillStyle = g.strokeStyle;
      }
    }
    if (mark === 'mirror') {
      const tiles = [css(acc), css(base), '#fffaff', '#91f8ff', '#be85ff'];
      for (let j = 0; j < 7; j++) for (let i = 0; i < 16; i++) {
        g.fillStyle = tiles[(i*i + 3*j + i*j) % tiles.length];
        g.fillRect(i*w/16, j*h/8, w/16-2, h/8-2);
      }
    }
    if (mark === 'tabby') {
      g.fillStyle = css(acc);
      for (let j = 0; j < 12; j++) {
        const x = (j + 0.5) * w / 12;
        g.beginPath(); g.moveTo(x-9,0); g.lineTo(x+9,0);
        g.quadraticCurveTo(x+2,32,x+4,h*(j%2 ? 0.42 : 0.72)); g.closePath(); g.fill();
      }
    }
    if (mark === 'galaxy') {
      const sky = rng(hash(mark));
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#080424'); grad.addColorStop(0.55, css(acc)); grad.addColorStop(1, '#210e46');
      g.fillStyle = grad; g.fillRect(0, 0, w, h * 0.9); g.fillStyle = '#fff';
      for (let i = 0; i < 72; i++) { const r = i % 7 ? 2 : 6; g.fillRect(sky()*w, sky()*h*0.86, r, r); }
    }
    if (mark === 'orca' || mark === 'yin') {
      g.fillStyle = mark === 'orca' ? '#07122a' : css(base); g.fillRect(0, 0, w, h * 0.9);
      g.fillStyle = mark === 'orca' ? '#ffffff' : css(acc);
      for (let i = 0; i < w; i++) g.fillRect(i, 0, 1, h * (0.45 + 0.25 * Math.sin(i * 4 * Math.PI / w)));
      for (let i = 0; i < 4; i++) {
        g.fillStyle = mark === 'orca' ? '#ffffff' : css(i % 2 ? acc : base);
        g.beginPath(); g.ellipse(32 + i * 64, i % 2 || mark === 'orca' ? 84 : 42, mark === 'orca' ? 20 : 10, 10, -0.4, 0, 7); g.fill();
      }
    }
    if (mark === 'bone' || mark === 'glass') {
      g.lineWidth = mark === 'bone' ? 6 : 3;
      for (let i = 0; i <= 8; i++) {
        const x = 32*i;
        g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 112);
        for (const y of [30, 60, 90]) {
          g.moveTo(x-16, y-14); g.lineTo(x, y); g.lineTo(x+16, y-14);
          if (mark === 'glass') { g.lineTo(x,y-30); g.closePath(); g.fillStyle = (i+y/30)%2 ? css(acc) : css(base); g.fill(); }
        }
        g.stroke();
      }
    }
    g.globalAlpha = 1;
  }, wildPattern ? [look.body, look.pattern, ...[bellCol, rimCol, acc].map(css)].join() : '');
  if (wildPattern?.drift) scrollers.push([innerTex, wildPattern.drift, 'x']);   // it goes slowly round the bell
  const inner = new THREE.MeshStandardMaterial({ map: innerTex, emissiveMap: innerTex, emissive: 0xffffff, emissiveIntensity: 1.6 * glow, roughness: 0.3 });
  mesh(lathe(0.9), inner, bell);
  // outer bell: clear and glossy, a tint of the body color
  // (gilded: an earned finish, cosmetics.js: a thin shell of polished gold the glow shows through)
  const outer = gilded
    ? new THREE.MeshPhysicalMaterial({ color: M.award.color.clone(), metalness: 1, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: 0.62, depthWrite: false, emissive: new THREE.Color(GOLD_GLOW), emissiveIntensity: 0.9 })
    : new THREE.MeshPhysicalMaterial({ color: base, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, transparent: true, opacity: sp.outer, depthWrite: false, emissive: base, emissiveIntensity: 0.25 * glow });
  // Same shader and geometry on every tier. Only existing material values change.
  const finish = FINISH[look.finish];
  if (finish) {
    const [opacity, roughness, metal, tint, light, share, own, canals = 1] = finish;
    outer.opacity = opacity; outer.roughness = roughness; outer.metalness = metal;
    outer.color.lerp(new THREE.Color(tint), share);
    outer.emissive.copy(own ? base : acc); outer.emissiveIntensity = light;
    inner.emissiveIntensity *= canals;
  }
  const skin = WILD_FINISHES[look.finish] ? growSkin(look.finish, base, acc, sp.profile[sp.profile.length - 1][1] * R) : null;
  wearSkin(outer, skin);
  const shell = mesh(lathe(1), outer, bell);
  shell.renderOrder = 2;
  // underside (the subumbrella), seen when it jumps
  const rim0 = sp.profile[0][0], underGeo = new THREE.CircleGeometry(R * 0.95 * rim0, sp.sides || 40);
  const under = mesh(box ? squarish(underGeo, 'y') : underGeo, inner, bell, 0, 0.005, 0);
  under.rotation.x = Math.PI / 2;
  // the edge of the bell: how far out the rim is at angle a (a box bell is a rounded square)
  // (a cut bell's rim runs straight between its corners)
  const cut = (a) => { const n = sp.sides, step = (Math.PI * 2) / n, d = ((((a - Math.PI / 2 + step / 2) % step) + step) % step) - step / 2; return Math.cos(step / 2) / Math.cos(d); };
  const edge = (a) => (box ? 0.8 / Math.pow(Math.abs(Math.cos(a)) ** 4 + Math.abs(Math.sin(a)) ** 4, 0.25) : sp.sides ? cut(a) : 1) * R * rim0;
  // luminous rim, scalloped into lobes
  const lit = (c, k) => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k * glow, roughness: 0.3 });
  const rimGeo = new THREE.TorusGeometry(R, 0.016, 8, 96);
  { const p = rimGeo.attributes.position, v = new THREE.Vector3();
    for (let k = 0; k < p.count; k++) {
      v.fromBufferAttribute(p, k);
      const a = Math.atan2(v.y, v.x), w = (1 + sp.lobeAmp * Math.sin(a * sp.lobes)) * edge(a) / R;
      p.setXY(k, v.x * w, v.y * w);
      if (sp.lobes) p.setZ(k, v.z + 0.012 * Math.sin(a * sp.lobes * 2));
    }
    rimGeo.computeVertexNormals(); }
  const rim = mesh(rimGeo, lit(trimCol, gilded ? 2.2 : LOOK.num('jelly-rim-glow', 1.1)), bell);
  rim.rotation.x = Math.PI / 2;
  // around the rim (angle a, measured like the rim: x = cos, z = sin) and a little in
  const onRim = (a, k = 1) => [Math.cos(a) * edge(a) * k, Math.sin(a) * edge(a) * k];
  // a fringe of fine glowing marginal tentacles
  if (sp.fringe) {
    const [n, short, long, thick] = sp.fringe, rnd = rng(hash(look.body + 'fringe')), parts = [], fine = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, len = short + (long - short) * rnd(), [x, z] = onRim(a);
      const hair = (sides) => new THREE.CylinderGeometry(thick * 0.5, thick, len, sides, 1).translate(0, -len / 2, 0).rotateX(0.18).rotateY(Math.PI / 2 - a).translate(x, -0.01, z);
      parts.push(hair(4)); fine.push(hair(FINE_SIDES));
    }
    const fringeMat = lit(base, 1.4);
    fringeCoarse = mesh(mergeGeometries(parts), fringeMat, bell);
    fringeFine = mesh(mergeGeometries(fine), fringeMat, bell);   // the title's finer hairs (finer(), below)
    fringeFine.visible = false;
    fringeFine.userData.titleOnly = true;
  }
  // bright sense organs around the rim
  const dot = lit(new THREE.Color('#fff6b0'), 3);
  for (let k = 0; k < sp.organs; k++) {
    const a = (k / sp.organs) * Math.PI * 2 + (box ? 0 : Math.PI / 16), [x, z] = onRim(a, 0.98);
    mesh(new THREE.SphereGeometry(box ? 0.02 : 0.012, 8, 6), dot, bell, x, box ? 0.03 : -0.015, z);
  }
  // oral arms twisting down from the middle
  // (gilded: the arms and tentacles are polished gold too, so it never reads as a yellow bell)
  const gold = { color: M.award.color, emissive: new THREE.Color(GOLD_GLOW), roughness: 0.22, metalness: 0.9 };
  const armMat = new THREE.MeshStandardMaterial({ color: acc, emissive: acc, roughness: 0.4, ...(gilded && gold), emissiveIntensity: LOOK.num('jelly-arm-glow', 0.55) * glow, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, opacity: 0.9 });
  // the arms' style (look.arms) stretches the species' own arms: longer, narrower, coiled, or ending in a puff
  const wildArm = WILD_ARMS[look.arms], armTint = armMat.color.clone(), AS = wildArm || ARM_STYLES[look.arms] || ARM_STYLES.frilly;
  wildArm?.material(armMat);   // (the new world's arms are built in wild-limbs.js)
  const A = { ...sp.arms, len: Math.min(sp.arms.len * AS.len, AS.most ?? Infinity), width: sp.arms.width * AS.width, frill: sp.arms.frill * AS.frill, twist: sp.arms.twist * AS.twist };
  arms = new ArmRig(A.len, scaler, root);   // each arm swings on its own chain (arms.js), with its own copy of armMat
  for (let k = 0; k < A.n; k++) {
    const a = (k / A.n) * Math.PI * 2 + Math.PI / 4;
    const pivot = new THREE.Group();
    const off = A.n > 1 ? 0.035 * Math.min(1.6, A.n / 4) : 0;
    pivot.position.set(Math.sin(a) * off, 0, Math.cos(a) * off);
    pivot.rotation.y = a;
    bell.add(pivot);
    riders.push([pivot, pivot.position.clone()]);
    if (wildArm) { mesh(wildArm.build(k, A, armTint, gilded), arms.add(pivot, armMat), pivot); continue; }
    const L = A.len, half = A.width / 2, armGeo = new THREE.PlaneGeometry(A.width, L, 6, 28).translate(0, -L / 2, 0);
    const ap = armGeo.attributes.position;
    for (let q = 0; q < ap.count; q++) {
      const x = ap.getX(q), y = ap.getY(q), e = Math.abs(x) / half, f = Math.max(0, -y / L);
      const ruffle = Math.sin(y * 70) * A.frill * e, tw = f * A.twist + k;            // frilly edges, and a slow twist
      const coil = AS.coil * Math.sqrt(f), turn = f * 18 + k;
      const xx = x * (1 - f * 0.35) + Math.cos(turn) * coil, zz = ruffle + Math.sin(-y * 8) * 0.02 + Math.sin(turn) * coil;
      ap.setXYZ(q, xx * Math.cos(tw) - zz * Math.sin(tw), y, xx * Math.sin(tw) + zz * Math.cos(tw));
    }
    armGeo.computeVertexNormals();
    const mat = arms.add(pivot, armMat);
    mesh(depth(armGeo, L), mat, pivot);
    if (AS.puff) mesh(depth(new THREE.IcosahedronGeometry(sp.arms.width * AS.puff, 1).translate(0, -L, 0), L, 1), mat, pivot);   // a pom-pom on the end (it rides the chain's end)
  }
  armMat.dispose();   // only its copies are drawn
  // the species' own feature
  const crownH = sp.profile[sp.profile.length - 1][1] * R;
  if (sp.extra === 'rings') {
    // moon jelly: four glowing horseshoe-shaped rings seen through the crown
    const ringMat = lit(acc, 1.6);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4, r = mesh(new THREE.TorusGeometry(R * 0.2, 0.012, 6, 24, Math.PI * 1.6), ringMat, bell, Math.sin(a) * R * 0.32, crownH * 0.9, Math.cos(a) * R * 0.32);   // between the inner and outer bell
      r.rotation.set(-Math.PI / 2 + 0.25, 0, a + Math.PI * 0.7);
    }
  } else if (sp.extra === 'yolk') {
    // fried egg jelly: a raised golden yolk on the crown
    const yolk = mesh(new THREE.SphereGeometry(R * 0.45, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), lit(new THREE.Color('#ffb21a'), 1.1), bell, 0, crownH * 0.82, 0);
    yolk.scale.y = 0.55;
  } else if (sp.extra === 'combs') {
    // comb jelly: eight rows of tiny paddles from crown to rim that catch the light in rainbow
    // colours, the colours rippling down the rows (a clear shell just over the bell, its texture scrolling)
    const combs = canvasTexture(256, 128, (g, w, h) => {
      for (let k = 0; k < 8; k++) for (let y = 4; y < h; y += 8) {
        g.fillStyle = `hsl(${(y / h) * 720 % 360}, 100%, 65%)`;
        g.fillRect((k + 0.5) / 8 * w - 4, y, 8, 4);
      }
    });
    combs.wrapT = THREE.RepeatWrapping;
    const rows = mesh(lathe(1.015), new THREE.MeshBasicMaterial({ map: combs, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), bell);
    rows.renderOrder = 2;
    scrollers.push([combs, LOOK.num('comb-ripple', 0.35)]);
  } else if (sp.extra === 'spheres') {
    // the Elderbell's (its four lit hearts are drawn on the inner bell): four spheres of light hung from the hem's folds on
    // curling stems, each with a bud beside it. One piece, one draw
    const parts = [], point = (a, r, y) => new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4, s = point(a, R * 0.97, -0.13);
      const stem = (line, r) => parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 14, r, 5, false));
      stem([point(a, R * 0.98, -0.02), point(a + 0.1, R * 1.06, -0.06), point(a + 0.06, R * 1.03, -0.1), s], 0.0045);
      parts.push(new THREE.SphereGeometry(0.034, 16, 12).translate(s.x, s.y - 0.02, s.z));
      const curl = Array.from({ length: 9 }, (_, i) => { const t = i / 8 * 5, q = 0.03 * (1 - i / 11); return point(a - 0.17 - (Math.sin(t) * q) / R, R * 1.0, -0.075 - i * 0.002 + (Math.cos(t) - 1) * q); });
      stem([point(a - 0.12, R * 0.98, -0.02), ...curl], 0.0035);
    }
    for (const g of parts) g.deleteAttribute('uv');
    mesh(mergeGeometries(parts), lit(acc, 0.8), bell);
  } else if (sp.extra === 'pedalia') {
    // box jelly: a fleshy pad at each corner that the tentacles hang from
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2, [x, z] = onRim(a, 0.95);
      const pad = mesh(new THREE.SphereGeometry(0.03, 10, 8), lit(rimCol, 1.4), bell, x, -0.02, z);
      pad.scale.set(0.8, 1.5, 0.8);
    }
  }
  // the bell bends from its rim (bell-flex.js): every piece drawn on it so far gets the patch
  const flex = { value: new THREE.Vector3(0, 0, crownH), sway: { value: new THREE.Vector2() }, lift: { value: new THREE.Vector2() } }, sway = flex.sway.value, flexAt = { k: 1, dy: 0, w: 0 }, rimAt = { k: 1, dy: 0, dx: 0, dz: 0 };
  // (the small pieces round the rim, off the bell's axis, ride on it instead: baking their placement
  // would round their vertices differently, and look/rest-pose-unchanged would see it)
  for (const o of bell.children) if (o.isMesh) { if (o.position.x || o.position.z) riders.push([o, o.position.clone()]); else patchBell(o, flex); }
  // the long, glowing hunting tentacles the Lash strikes with (see tentacles.js); a box jelly's
  // hang in bundles from its corners
  const T = sp.tentacles, corners = T.corners ? Array.from({ length: T.count }, (_, i) => Math.PI / 4 + Math.floor(i / 2) * Math.PI / 2 + (i % 2 ? 0.12 : -0.12)) : null;
  rig = new TentacleRig(lean, {
    count: T.count, radius: (box ? edge(Math.PI / 4) * 0.92 : R * rim0 * 0.92 * (sp.sides ? Math.cos(Math.PI / sp.sides) : 1)), y: BELL_Y, length: T.length, thickness: T.thickness, flare: T.flare, floorRoot: root,
    angles: corners && corners.map((a) => Math.PI / 2 - a),   // rig angles: x = sin, z = cos
    material: gilded ? new THREE.MeshStandardMaterial({ ...gold, emissiveIntensity: LOOK.num('jelly-tentacle-glow', 0.75) * glow }) : lit(base, LOOK.num('jelly-tentacle-glow', 0.75)),
    tipMaterial: lit(trimCol, LOOK.num('jelly-tip-glow', 0.9)), tipSize: LOOK.num('jelly-tip-size', 0.8),
    style: look.tentacles,
  });
  // a soft fluorescent halo, so it glows even without the bloom pass (phones)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTexture(), color: base, transparent: true, opacity: LOOK.num('jelly-halo', 0.37) * (glow + 0.15) / 1.15, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.setScalar(1.05 * R / 0.27);
  halo.position.y = shape.halo;
  lean.add(halo);

  // --- Face -----------------------------------------------------------------
  const face = new THREE.Group();
  face.name = 'Face';
  if (shape.faceScale) face.scale.setScalar(shape.faceScale);
  bell.add(face);
  const k = 1;
  const eyes = [];
  // Each eye is a flat disc pressed onto the bell (not a ball sticking out), sized per style and
  // spaced so a pair never overlaps
  // (on a flat bell, like a moon jelly's, they shrink so they stay below its top; a fierce eye
  // leaves room for its brow)
  const room = (shape.bellTop - shape.faceY) / (shape.faceScale || 1);
  const eyeR = Math.min({ round: 0.075, big: 0.12, sleepy: 0.11, angry: 0.11, cyclops: 0.17, goldmask: 0.11, shades: 0.12, googly: 0.13, hearts: 0.12, stars: 0.12, pixelshades: 0.12 }[look.eyes] ?? WILD_EYES[look.eyes]?.r ?? 0.11, room * (look.eyes === 'angry' ? 0.5 : 0.68));
  const googly = [];                         // googly eyes' pupils, which roll as the jelly moves
  const twinkle = [];                        // heart and star eyes: a beat or a twinkle
  // eyewear doesn't blink (the eyes behind it do, but you can't see them through the frames)
  const blinks = !['googly', 'snorkel', 'monocle', 'glasses3d', 'goldspecs', 'pixelshades', 'shades'].includes(look.eyes);
  // a flat shape for the face, from a THREE.Shape (the face is pressed onto the bell)
  const flat = (shape, mat, parent, x = 0, y = 0, z = 0) => mesh(new THREE.ShapeGeometry(shape, 12), mat, parent, x, y, z);
  const roundRect = (w, h, r, path = new THREE.Shape()) => {
    const x = -w / 2, y = -h / 2;
    path.moveTo(x + r, y); path.lineTo(x + w - r, y); path.quadraticCurveTo(x + w, y, x + w, y + r); path.lineTo(x + w, y + h - r);
    path.quadraticCurveTo(x + w, y + h, x + w - r, y + h); path.lineTo(x + r, y + h); path.quadraticCurveTo(x, y + h, x, y + h - r);
    path.lineTo(x, y + r); path.quadraticCurveTo(x, y, x + r, y);
    return path;
  };
  const frame = (w, h, r, t) => { const f = roundRect(w, h, r); f.holes.push(roundRect(w - 2 * t, h - 2 * t, Math.max(0.001, r - t), new THREE.Path())); return f; };
  const starShape = (ro, ri, n = 5) => {
    const st = new THREE.Shape();
    for (let i = 0; i <= n * 2; i++) { const a = Math.PI / 2 + (i * Math.PI) / n, r = i % 2 ? ri : ro; i ? st.lineTo(Math.cos(a) * r, Math.sin(a) * r) : st.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    return st;
  };
  const wildEye = WILD_EYES[look.eyes], wildEyeMat = wildEye && eyeMaterial(wildEye, look.eyeColor);
  const eyeAt = (x) => {
    const g = new THREE.Group(), R = eyeR;
    g.position.set(x, 0, -R * 0.12);
    face.add(g);
    g.userData.eyelid = true;   // the last blink, on the death scene copy only
    eyes.push(g);
    if (wildEye) { mesh(eyePiece(wildEye, R, x), wildEyeMat, g); return g; }
    if (look.eyes === 'joy' || (look.eyes === 'wink' && x > 0)) {
      const arc = new THREE.Shape();
      arc.moveTo(-R,-0.35*R); arc.quadraticCurveTo(0,1.65*R,R,-0.35*R);
      arc.lineTo(0.79*R,-0.55*R); arc.quadraticCurveTo(0,0.83*R,-0.79*R,-0.55*R);
      flat(arc,M.black,g);
      return g;
    }
    if (look.eyes === 'oracle') {
      const almond = new THREE.Shape();
      almond.moveTo(-R,0); almond.quadraticCurveTo(0,1.52*R,R,0);
      almond.quadraticCurveTo(0,-1.52*R,-R,0);
      flat(almond,M.eyeWhite,g);
      mesh(new THREE.CircleGeometry(R*0.65,24), M.iris, g).scale.x = 0.6;
      return g;
    }
    if (look.eyes === 'lynx' || look.eyes === 'nova') {
      const cat = look.eyes === 'lynx';
      const disc = (mat, w, h, dx=0, dy=0) => {
        const lens = mesh(new THREE.CircleGeometry(R,24), mat, g, dx*R, dy*R);
        lens.scale.set(w,h,1);
        if (cat) lens.rotation.z = Math.sign(x)*0.25;
      };
      disc(M.black,1,cat ? 0.72 : 1);
      disc(M.iris,0.85,cat ? 0.58 : 0.85);
      if (look.eyes === 'nova') flat(starShape(R*0.8,R*0.3,4),M.eyeWhite,g);
      else disc(M.black,0.19,0.62);
      disc(M.eyeWhite,0.16,0.16,-0.3,0.32);
      return g;
    }
    if (look.eyes === 'googly') {
      // craft-box googly eyes: a white dome with a dark rim, its loose pupil rolling round inside
      mesh(new THREE.SphereGeometry(R, 28, 16), M.eyeWhite, g).scale.z = 0.4;
      mesh(new THREE.TorusGeometry(R * 0.98, R * 0.07, 6, 32), M.black, g, 0, 0, R * 0.04).scale.z = 0.4;
      const pupil = mesh(new THREE.SphereGeometry(R * 0.5, 20, 12), M.black, g, 0, -R * 0.4, R * 0.3);
      pupil.scale.z = 0.3;
      googly.push({ pupil, R, x: 0, y: -R * 0.4, vx: 0, vy: 0 });
      return g;
    }
    if (look.eyes === 'hearts' || look.eyes === 'stars') {
      let shape;
      if (look.eyes === 'hearts') {
        shape = new THREE.Shape();
        shape.moveTo(0, -R); shape.bezierCurveTo(-R * 0.45, -R * 0.55, -R * 1.15, -R * 0.15, -R * 1.05, R * 0.38);
        shape.bezierCurveTo(-R * 0.98, R * 0.95, -R * 0.2, R * 1.05, 0, R * 0.48);
        shape.bezierCurveTo(R * 0.2, R * 1.05, R * 0.98, R * 0.95, R * 1.05, R * 0.38);
        shape.bezierCurveTo(R * 1.15, -R * 0.15, R * 0.45, -R * 0.55, 0, -R);
      } else {
        shape = starShape(R * 1.15, R * 0.5);
        flat(starShape(R * 1.32, R * 0.62), M.black, g, 0, 0, -0.001);   // a dark edge, so the star reads on any bell
      }
      const s = flat(shape, look.eyes === 'hearts' ? M.heart : M.star, g);
      const shine = mesh(new THREE.CircleGeometry(R * 0.2, 12), M.eyeWhite, g, -R * 0.4, R * 0.35, 0.002);
      shine.scale.y = 0.7;
      if (look.eyes === 'stars') mesh(new THREE.ShapeGeometry(starShape(R * 0.32, R * 0.08, 4)), M.eyeWhite, g, R * 0.3, -R * 0.25, 0.002);
      twinkle.push([s, x]);
      return g;
    }
    if (look.eyes === 'pixelshades') {
      // pixel-art shades, a step at a time: black pixels, two white glints, a gold bar across the top
      const P = R * 0.3, rows = [[-3, 3], [-3, 3], [-2, 2], [-1, 1]];
      rows.forEach(([a, b], r) => {
        for (let c = a; c <= b; c++) {
          const glint = (r === 1 && c === -2) || (r === 2 && c === -1);
          mesh(new THREE.PlaneGeometry(P * 1.18, P * 1.18), glint ? M.eyeWhite : M.black, g, (c + 0.5) * P - P * 0.5, R * 0.5 - r * P, glint ? 0.001 : 0);
        }
      });
      mesh(new THREE.PlaneGeometry(P * 8.5, P * 0.7), M.award, g, 0, R * 0.5 + P * 0.75, 0.001);
      return g;
    }
    if (look.eyes === 'goldmask') {
      // the mask's gold plate behind the eye, swept up and out to a point like a cat's eye (the face
      // is pressed flat onto the bell and layered in the order it's built, so it goes in first)
      const side = x < 0 ? -1 : 1;
      const plate = mesh(new THREE.SphereGeometry(R * 1.45, 24, 12), M.award, g, side * R * 0.25, R * 0.1, 0);
      plate.scale.set(1.15, 0.85, 0.15);
      const tip = mesh(new THREE.SphereGeometry(R * 0.8, 16, 10), M.award, g, side * R * 1.45, R * 0.75, 0);
      tip.scale.set(1.1, 0.45, 0.2); tip.rotation.z = side * 0.6;
    }
    if (look.eyes === 'shades') {
      // gold-rimmed shades: a dark glossy lens in a gold rim, a bright glint across it
      mesh(new THREE.SphereGeometry(R, 24, 16), M.black, g).scale.z = 0.3;
      mesh(new THREE.TorusGeometry(R, R * 0.13, 8, 28), M.award, g, 0, 0, R * 0.08);
      const glint = mesh(new THREE.BoxGeometry(R * 1.1, R * 0.12, R * 0.05), M.white, g, -R * 0.1, R * 0.3, R * 0.3);
      glint.rotation.z = 0.5;
      return g;
    }
    if (look.eyes === 'round') {
      mesh(new THREE.SphereGeometry(R, 16, 12), M.black, g).scale.z = 0.5;
      mesh(new THREE.SphereGeometry(R * 0.3, 8, 6), M.eyeWhite, g, R * 0.32, R * 0.36, R * 0.42);
      return g;
    }
    mesh(new THREE.SphereGeometry(R, 24, 16), M.eyeWhite, g).scale.z = 0.38;
    mesh(new THREE.SphereGeometry(R * 0.62, 20, 12), M.iris, g, 0, -R * 0.05, R * 0.24).scale.z = 0.3;
    mesh(new THREE.SphereGeometry(R * 0.33, 14, 10), M.black, g, 0, -R * 0.05, R * 0.36).scale.z = 0.3;
    if (look.eyes !== 'sleepy') mesh(new THREE.SphereGeometry(R * 0.17, 8, 6), M.eyeWhite, g, R * 0.26, R * 0.24, R * 0.46);
    if (look.eyes === 'sleepy') {
      // a heavy lid over the top half, in a darker shade of the bell, the same flat shape as the eye
      const lid = mesh(new THREE.SphereGeometry(R * 1.06, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), M.lid, g, 0, 0, R * 0.02);
      lid.scale.z = 0.44;
      const lash = mesh(new THREE.TorusGeometry(R * 1.04, R * 0.07, 6, 24, Math.PI), M.black, g, 0, -R * 0.2, R * 0.38);
      lash.rotation.z = Math.PI;
      lash.scale.y = 0.25;
    }
    if (look.eyes === 'angry') {
      const brow = mesh(new THREE.BoxGeometry(R * 1.7, R * 0.32, R * 0.25), M.black, g, x < 0 ? R * 0.1 : -R * 0.1, R * 1.02, R * 0.25);
      brow.rotation.z = x < 0 ? -0.4 : 0.4;
    }
    if (look.eyes === 'goldmask') {
      // a golden masquerade mask: a rim round the eye and a ruby above it, on the plate added first
      const side = x < 0 ? -1 : 1;
      mesh(new THREE.TorusGeometry(R * 1.05, R * 0.14, 8, 28), M.award, g, 0, 0, R * 0.14).scale.z = 0.5;
      mesh(new THREE.SphereGeometry(R * 0.2, 10, 8), M.ruby, g, side * R * 0.2, R * 1.2, R * 0.12);
    }
    // eyewear over the eye
    if (look.eyes === 'glasses3d') {
      // cardboard 3D glasses: a white frame, red lens on the left, cyan on the right
      flat(roundRect(R * 2.5, R * 2.1, R * 0.25), x < 0 ? M.red3d : M.cyan3d, g, 0, 0, 0.002);
      flat(frame(R * 2.7, R * 2.3, R * 0.3, R * 0.22), M.paper, g, 0, 0, 0.003);
    }
    if (look.eyes === 'monocle' && x > 0) {
      // a gold-rimmed monocle on the right eye, on a fine gold chain that loops down and away
      mesh(new THREE.CircleGeometry(R * 1.15, 28), M.lens, g, 0, 0, 0.003);
      mesh(new THREE.TorusGeometry(R * 1.18, R * 0.12, 8, 32), M.gold, g, 0, 0, R * 0.06).scale.z = 0.4;
      for (let i = 0; i < 9; i++) {
        const a = -0.9 - i * 0.2, rr = R * (1.35 + i * 0.12);
        const link = mesh(new THREE.TorusGeometry(R * 0.07, R * 0.025, 4, 10), M.gold, g, Math.cos(a) * rr * 0.55 + R * 0.6, Math.sin(a) * rr - R * 0.05 * i, 0.002);
        link.rotation.z = a + (i % 2) * 1.2;
      }
    }
    if (look.eyes === 'goldspecs') {
      // half-moon reading glasses in gold, perched low on the eye
      const lens = new THREE.Shape(); lens.absarc(0, 0, R * 1.05, Math.PI, 0, false); lens.lineTo(-R * 1.05, 0);
      flat(lens, M.lens, g, 0, -R * 0.15, 0.002).rotation.z = Math.PI;
      const rim = mesh(new THREE.TorusGeometry(R * 1.08, R * 0.11, 8, 28, Math.PI), M.award, g, 0, -R * 0.15, R * 0.04);
      rim.rotation.z = Math.PI; rim.scale.z = 0.4;
      mesh(new THREE.PlaneGeometry(R * 2.3, R * 0.16), M.award, g, 0, -R * 0.12, 0.004);
    }
    return g;
  };
  if (look.eyes === 'cyclops') eyeAt(0);
  else {
    const gap = Math.max(shape.spread * k, eyeR * (look.eyes === 'goldmask' ? 1.45 : 1.2));
    eyeAt(-gap);
    eyeAt(gap);
    // the mask and the shades join across the middle
    if (look.eyes === 'goldmask' || look.eyes === 'shades') mesh(new THREE.BoxGeometry(gap * 0.9, eyeR * 0.22, eyeR * 0.2), M.award, face, 0, eyeR * 0.15, eyeR * 0.05);
    if (look.eyes === 'goldspecs') mesh(new THREE.TorusGeometry(gap * 0.32, eyeR * 0.09, 6, 16, Math.PI), M.award, face, 0, -eyeR * 0.1, eyeR * 0.05).scale.z = 0.4;
    if (look.eyes === 'glasses3d') mesh(new THREE.PlaneGeometry(gap * 0.5, eyeR * 0.45), M.paper, face, 0, eyeR * 0.3, 0.002);
    if (look.eyes === 'pixelshades') mesh(new THREE.PlaneGeometry(gap * 0.7, eyeR * 0.3), M.black, face, 0, eyeR * 0.5, 0);
    if (look.eyes === 'snorkel') {
      // a dive mask: one wide tinted lens over both eyes in a rubber frame
      const w = gap * 2 + eyeR * 2.9, h = eyeR * 2.7;
      flat(roundRect(w, h, eyeR * 0.9), M.lens, face, 0, 0, 0.004);
      flat(frame(w + eyeR * 0.5, h + eyeR * 0.5, eyeR * 1.1, eyeR * 0.36), M.snorkel, face, 0, 0, 0.005);
    }
  }

  if (look.eyes === 'oracle') eyeAt(0).position.y = eyeR * 1.74;
  const mouthStart = face.children.length;
  const mouthY = (look.eyes === 'cyclops' ? -0.23 : -0.16) * k;
  if (['purr','smirk','grin','pout'].includes(look.mouth)) {
    const lip = new THREE.Shape(), lines = [lip];
    if (look.mouth === 'purr') {
      for (const side of [-1,1]) {
        const curl = new THREE.Shape();
        curl.moveTo(0,0.02); curl.quadraticCurveTo(side*0.04,-0.043,side*0.083,0.01);
        curl.quadraticCurveTo(side*0.06,-0.078,0,-0.018);
        lines.push(curl);
        for (const tilt of [-1,1]) {
          const whisker = new THREE.Shape();
          whisker.moveTo(side*0.10,tilt*0.005); whisker.lineTo(side*0.19,tilt*0.035);
          whisker.lineTo(side*0.105,tilt*0.022); lines.push(whisker);
        }
      }
      lip.moveTo(-0.032,0.028); lip.lineTo(0.032,0.028); lip.lineTo(0,-0.01);
    } else if (look.mouth === 'smirk') {
      lip.moveTo(-0.075,-0.01); lip.quadraticCurveTo(0.04,-0.035,0.09,0.048);
      lip.quadraticCurveTo(0.062,-0.071,-0.075,-0.01);
    } else if (look.mouth === 'grin') {
      lip.moveTo(-0.11,0.03); lip.lineTo(0.11,0.03); lip.quadraticCurveTo(0,-0.15,-0.11,0.03);
    } else {
      lip.moveTo(-0.074,-0.035); lip.quadraticCurveTo(0,0.09,0.074,-0.035);
      lip.quadraticCurveTo(0,0.025,-0.074,-0.035);
    }
    flat(lines,M.mouth,face,0,mouthY);
    if (look.mouth === 'grin') flat(roundRect(0.15,0.029,0.01),M.eyeWhite,face,0,mouthY+0.01);
  } else if (look.mouth === 'smile' || look.mouth === 'fangs' || look.mouth === 'goldtooth') {
    const m = mesh(new THREE.TorusGeometry(0.06 * k, 0.014 * k, 6, 16, Math.PI), M.mouth, face, 0, mouthY + 0.03 * k, 0.005);
    m.rotation.z = Math.PI;
    if (look.mouth === 'goldtooth') mesh(new THREE.BoxGeometry(0.042 * k, 0.05 * k, 0.016 * k), M.award, face, 0.03 * k, mouthY - 0.032 * k, 0.014);   // one shining gold tooth, hanging from the smile
    if (look.mouth === 'fangs') {
      for (const s of [-1, 1]) {
        const f = mesh(new THREE.ConeGeometry(0.018 * k, 0.05 * k, 8), M.white, face, s * 0.045 * k, mouthY - 0.03 * k, 0.01);
        f.rotation.x = Math.PI;
      }
    }
  } else if (look.mouth === 'open') {
    mesh(new THREE.SphereGeometry(0.06 * k, 16, 10), M.mouth, face, 0, mouthY, 0).scale.set(1, 0.75, 0.35);
    mesh(new THREE.SphereGeometry(0.035 * k, 12, 8), M.tongue, face, 0, mouthY - 0.02 * k, 0.012).scale.set(1, 0.6, 0.4);
  } else if (look.mouth === 'moustache') {
    // a curly handlebar moustache over a little smile
    const m = mesh(new THREE.TorusGeometry(0.04, 0.011, 6, 16, Math.PI), M.mouth, face, 0, mouthY - 0.005, 0.004);
    m.rotation.z = Math.PI;
    for (const s of [-1, 1]) {
      const lobe = mesh(new THREE.CircleGeometry(0.06, 24), M.brown, face, s * 0.05, mouthY + 0.03, 0.006);
      lobe.scale.set(1, 0.42, 1); lobe.rotation.z = s * 0.22;
      const curl = mesh(new THREE.TorusGeometry(0.02, 0.009, 6, 18, Math.PI * 1.25), M.brown, face, s * 0.105, mouthY + 0.04, 0.006);
      curl.rotation.z = s > 0 ? -Math.PI * 0.55 : Math.PI * 1.55 - Math.PI * 1.25 + Math.PI;
      curl.scale.x = s;
    }
  } else if (look.mouth === 'tongue') {
    // a cheeky grin with the tongue poking out, a line down its middle
    const m = mesh(new THREE.TorusGeometry(0.065, 0.013, 6, 16, Math.PI), M.mouth, face, 0, mouthY + 0.03, 0.004);
    m.rotation.z = Math.PI;
    const t = new THREE.Shape();
    t.moveTo(-0.032, 0); t.lineTo(-0.032, -0.03); t.absarc(0, -0.03, 0.032, Math.PI, 0, false); t.lineTo(0.032, 0);
    flat(t, M.tongue, face, 0.012, mouthY - 0.03, 0.005);
    mesh(new THREE.PlaneGeometry(0.005, 0.035), M.mouth, face, 0.012, mouthY - 0.05, 0.006);
  } else if (look.mouth === 'bubblegum') {
    // pursed lips; the bubble itself is blown out in front of the bell (below, once the face is on)
    mesh(new THREE.CircleGeometry(0.026, 16), M.mouth, face, 0, mouthY + 0.01, 0.004).scale.x = 0.8;
    mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 18), M.tongue, face, 0, mouthY + 0.01, 0.005).scale.x = 0.8;
  }

  for (const part of face.children.slice(mouthStart)) part.userData.lip = true;

  // Fit the entire expression inside the head, then wrap it onto the bell, including its pulse.
  face.updateWorldMatrix(true, true);
  const bounds = new THREE.Box3().setFromObject(face);
  const inverseFace = face.matrixWorld.clone().invert();
  bounds.applyMatrix4(inverseFace);
  const headHeight = shape.bellTop - BELL_Y;
  const fit = Math.min(face.scale.x, headHeight * LOOK.num('jelly-face-height', 0.82) / (bounds.max.y - bounds.min.y), R * LOOK.num('jelly-face-width', 1.45) / (bounds.max.x - bounds.min.x));
  face.scale.setScalar(fit);
  face.position.y = headHeight * 0.5 - (bounds.min.y + bounds.max.y) * 0.5 * fit;
  const point = new THREE.Vector3();
  const faceVertices = new Map();
  const faceOffset = LOOK.num('jelly-face-offset', 0.004), faceLayer = LOOK.num('jelly-face-layer', 0.003);
  let faceFits;
  face.traverse((o) => { if (o.isMesh) faceVertices.set(o, o.geometry.attributes.position.array.slice()); });
  function wrapFace() {
    faceFits = true;
    face.updateWorldMatrix(true, true);
    face.traverse((o) => {
      if (!o.isMesh) return;
      o.renderOrder = 3;
      const toBell = new THREE.Matrix4().multiplyMatrices(bell.matrixWorld.clone().invert(), o.matrixWorld);
      const fromBell = toBell.clone().invert();
      const positions = o.geometry.attributes.position, e = fromBell.elements;
      // where each point sits on the bell, for the bend (bell-flex.js patchFace): its offset from the bell's axis and its height, and the bell's up, in this piece's frame
      if (!o.geometry.attributes.faceBend) {
        o.geometry.setAttribute('faceBend', new THREE.BufferAttribute(new Float32Array(positions.count * 4), 4));
        for (const k of ['faceUp', 'faceSide', 'faceFront']) o.geometry.setAttribute(k, new THREE.BufferAttribute(new Float32Array(positions.count * 3), 3));
      }
      const bendAt = o.geometry.attributes.faceBend, { faceUp: up, faceSide: side, faceFront: front } = o.geometry.attributes;
      for (let i = 0; i < positions.count; i++) {
        point.fromArray(faceVertices.get(o), i * 3).applyMatrix4(toBell);
        const y = point.y / R;
        const upper = sp.profile.findIndex((p) => p[1] >= y);
        const [r0, y0] = sp.profile[Math.max(0, upper - 1)];
        const [r1, y1] = sp.profile[Math.max(1, upper)];
        const radius = R * (r0 + (r1 - r0) * (y - y0) / (y1 - y0));
        if (Math.abs(point.x) >= bellHalfWidth(sp, radius) * 0.98) faceFits = false;
        const z = bellFront(sp, radius, point.x);
        point.z = z + faceOffset + o.parent.children.indexOf(o) * faceLayer;
        const W = flexWeights(point.y, crownH, weight);
        bendAt.setXYZW(i, e[0] * point.x + e[8] * point.z, e[1] * point.x + e[9] * point.z, e[2] * point.x + e[10] * point.z, W.s);
        up.setXYZ(i, e[4], e[5], e[6]); side.setXYZ(i, e[0], e[1], e[2]); front.setXYZ(i, e[8], e[9], e[10]);
        point.applyMatrix4(fromBell);
        positions.setXYZ(i, point.x, point.y, point.z);
      }
      positions.needsUpdate = bendAt.needsUpdate = up.needsUpdate = side.needsUpdate = front.needsUpdate = true;
      o.geometry.computeVertexNormals();
    });
  }
  // the face bends with the bell beneath it on the GPU (bell-flex.js patchFace), from where it was wrapped at rest
  // (normals stay as wrapped: the face sits on the upper bell, which barely bends)
  const weight = {};
  // A blink wraps the face again, but only ever two ways (open, shut): the first time of each is kept
  // and put back after (the wrap is the same every time, so nothing is rebuilt or allocated per blink).
  const wraps = new Map(), WRAPPED = ['position', 'normal', 'faceBend', 'faceUp', 'faceSide', 'faceFront'];
  function wrapFaceFor(key) {
    let w = wraps.get(key);
    if (!w) { wrapFace(); const kept = []; face.traverse((o) => { if (o.isMesh) kept.push([o, WRAPPED.map((k) => o.geometry.attributes[k].array.slice())]); }); wraps.set(key, kept); return; }
    for (const [o, arrays] of w) WRAPPED.forEach((k, i) => { const a = o.geometry.attributes[k]; a.array.set(arrays[i]); a.needsUpdate = true; });
  }
  wrapFace();
  for (let i = 0; !faceFits && i < 32; i++) {
    face.scale.multiplyScalar(0.97);
    face.position.y = headHeight * 0.5 - (bounds.min.y + bounds.max.y) * 0.5 * face.scale.y;
    wrapFace();
  }

  // --- Fitting things to the bell -------------------------------------------
  // the bell's radius at height y (in the bell's frame, at rest); a box bell's at its corners
  const bellR = (y) => {
    const v = y / R, P = sp.profile;
    let i = P.findIndex((q) => q[1] >= v);
    if (i < 1) i = i === 0 ? 1 : P.length - 1;
    const [r0, y0] = P[i - 1], [r1, y1] = P[i];
    return R * Math.max(0, r0 + (r1 - r0) * THREE.MathUtils.clamp((v - y0) / (y1 - y0), 0, 1)) * (box ? 0.95 : sp.sides ? Math.cos(Math.PI / sp.sides) : 1);
  };
  const toTop = shape.topY - BELL_Y;          // from the bell's frame to the top's
  // where a round thing of radius r rests on the bell, in the top's frame: the highest point where
  // the bell is that wide (the very top, for anything narrower than the crown)
  // (a fried egg's yolk stands up off its crown, so it counts too)
  const yolk = sp.extra === 'yolk' ? { y: crownH * 0.82, r: R * 0.45, h: R * 0.45 * 0.55 } : null;
  const seat = (r) => {
    let y = crownH;
    while (y > 0 && bellR(y) < r) y -= 0.002;
    if (yolk && r < yolk.r) y = Math.max(y, yolk.y + yolk.h * Math.sqrt(1 - (r / yolk.r) ** 2));
    return y - toTop;
  };
  // the bell's own outline from depth D below its crown up to the crown, pushed out a little: a
  // cap that hugs any species' bell (in the bell's frame)
  const capProfile = (D, k, add) => Array.from({ length: 13 }, (_, i) => { const y = crownH - D + (D * i) / 12; return new THREE.Vector2(i === 12 ? 0.001 : bellR(y) * k + add, y + add * (i / 12)); });
  // lay a flat piece (built round y = 0) over the crown: each point drops to the bell beneath it
  const drape = (geo, lift) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + seat(Math.hypot(p.getX(i), p.getZ(i))) + lift);
    geo.computeVertexNormals();
  };
  // a band over the bell from side to side, radius r out at height y (the top's frame)
  const band = (r, y, t, mat) => {
    const peak = seat(0.001) + 0.012 - y;
    const arc = new THREE.CatmullRomCurve3(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * Math.PI; return new THREE.Vector3(Math.cos(a) * r, y + Math.sin(a) * Math.max(peak, 0.02), 0); }));
    mesh(new THREE.TubeGeometry(arc, 40, t, 8, false), mat, top);
  };
  // a tube that narrows along its curve, from k0 to k1 of its radius
  const taper = (geo, curve, k0, k1, mat) => {
    const p = geo.attributes.position, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) { const u = Math.min(1, uv.getX(i)), pt = curve.getPointAt(u), k = k0 + (k1 - k0) * u; p.setXYZ(i, pt.x + (p.getX(i) - pt.x) * k, pt.y + (p.getY(i) - pt.y) * k, pt.z + (p.getZ(i) - pt.z) * k); }
    geo.computeVertexNormals();
    return mesh(geo, mat, top);
  };
  const faceTop = face.position.y + bounds.max.y * face.scale.y;   // the top of the face (eyes, brows, frames), in the bell's frame
  const floaters = [], steam = [];           // things that bob in the air; steam puffs from a spout
  let soft = false;                          // a soft hat squeezes with the bell's pulse; a hard one rides on it

  // the face's pieces that stand off the bell: bubble gum's bubble, the snorkel's tube (both in the
  // bell's frame, so they pulse with it)
  let gum = null;
  if (look.mouth === 'bubblegum') {
    const my = face.position.y + (mouthY + 0.01) * face.scale.y;
    gum = mesh(new THREE.SphereGeometry(0.05, 24, 16), M.gum, bell, 0, my, bellR(my));
    gum.renderOrder = 4;
  }
  if (look.eyes === 'snorkel') {
    const fy = face.position.y, a = 0.75, c = (y, k = 1.04) => { const r = bellR(y) * k; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); };
    const curve = new THREE.CatmullRomCurve3([c(fy), c((fy + crownH) / 2), c(crownH * 0.95, 1.15).add(new THREE.Vector3(0, 0.02, 0)), c(crownH * 0.95, 1.15).add(new THREE.Vector3(0, 0.12, 0))]);
    const tube = M.snorkel.clone(), tipMat = M.snorkelTip.clone();   // their own copies: the face's frame (not bent by the patch) shares M.snorkel
    patchBell(mesh(new THREE.TubeGeometry(curve, 32, 0.014, 10, false), tube, bell), flex);
    const tip = curve.getPointAt(1);
    patchBell(mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.03, 12), tipMat, bell, tip.x, tip.y, tip.z), flex);
    const clip = c(fy, 1.0);
    patchBell(mesh(new THREE.SphereGeometry(0.016, 10, 8), tube, bell, clip.x, clip.y, clip.z), flex);
  }

  // --- Top ------------------------------------------------------------------
  const top = new THREE.Group();
  top.name = 'Top';
  top.position.y = shape.topY;
  lean.add(top);
  switch (look.top) {
    case 'antennae':
      for (const s of [-1, 1]) {
        const p = new THREE.Group();
        p.position.x = s * 0.12;
        p.rotation.z = -s * 0.35;
        top.add(p);
        mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.28, 8), M.black, p, 0, 0.12, 0);
        mesh(new THREE.SphereGeometry(0.055, 14, 10), M.top, p, 0, 0.27, 0);
        wobblers.push([p, 'x', s, 0.18]);
      }
      break;
    case 'sprout': {
      const p = new THREE.Group();
      top.add(p);
      mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.16, 8), M.stem, p, 0, 0.06, 0);
      for (const s of [-1, 1]) {
        const leaf = mesh(new THREE.SphereGeometry(0.085, 14, 8), M.leaf, p, s * 0.07, 0.15, 0);
        leaf.scale.set(1, 0.22, 0.5);
        leaf.rotation.z = s * 0.45;
      }
      wobblers.push([p, 'z', 0, 0.2]);
      break;
    }
    case 'partyhat': {
      const hat = mesh(new THREE.ConeGeometry(0.15, 0.36, 24), M.top, top, 0.04, 0.14, 0);
      hat.rotation.z = -0.18;
      // ruffled base trim + pom-pom
      const trim = new THREE.TorusGeometry(0.15, 0.022, 8, 28);
      const tp = trim.attributes.position;
      for (let i = 0; i < tp.count; i++) { const a = Math.atan2(tp.getY(i), tp.getX(i)); tp.setZ(i, tp.getZ(i) + Math.sin(a * 12) * 0.01); }
      trim.computeVertexNormals();
      mesh(trim, M.white, hat, 0, -0.175, 0).rotation.x = Math.PI / 2;
      mesh(new THREE.SphereGeometry(0.052, 12, 8), M.white, hat, 0, 0.19, 0);
      break;
    }
    case 'bow':
      // pinched ribbon loops + dangling ribbon tails + center knot
      for (const s of [-1, 1]) {
        const lobe = mesh(new THREE.SphereGeometry(0.085, 14, 10), M.top, top, 0.14 + s * 0.085, -0.015, 0.05);
        lobe.scale.set(1.15, 0.72, 0.45);
        lobe.rotation.z = s * 0.18;
        const tail = mesh(new THREE.BoxGeometry(0.042, 0.12, 0.012), M.top, top, 0.14 + s * 0.036, -0.085, 0.046);
        tail.rotation.z = s * 0.25;
      }
      mesh(new THREE.SphereGeometry(0.042, 12, 8), M.top, top, 0.14, -0.018, 0.055);
      break;
    case 'crown': {
      // the gems are painted into the crown's own vertex colours, so the whole crown stays one draw
      const paint = (geo, hex) => { const c = new THREE.Color(hex).toArray(), n = geo.attributes.position.count; geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, k) => c[k % 3]), 3)); return geo; };
      M.top.vertexColors = true;
      mesh(paint(new THREE.CylinderGeometry(0.16, 0.15, 0.09, 24, 1, true), '#ffffff'), M.top, top, 0, 0.02, 0).material.side = THREE.DoubleSide;
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        mesh(paint(new THREE.ConeGeometry(0.03, 0.08, 8), '#ffffff'), M.top, top, Math.sin(a) * 0.155, 0.1, Math.cos(a) * 0.155);
        mesh(paint(new THREE.SphereGeometry(i ? 0.012 : 0.022, 10, 8), LOOK.color('crown-gem', '#ff2a4a')), M.top, top, Math.sin(a) * 0.163, 0.025, Math.cos(a) * 0.163);   // a gem under each point, a big one at the front
      }
      break;
    }
    case 'horns':
      // curved tapered demon horns sweeping out and up
      for (const s of [-1, 1]) {
        const curve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.12, -0.03, 0),
          new THREE.Vector3(s * 0.22, 0.04, -0.01),
          new THREE.Vector3(s * 0.26, 0.15, 0.01),
          new THREE.Vector3(s * 0.21, 0.24, 0.03),
        ]);
        taper(new THREE.TubeGeometry(curve, 14, 0.052, 10, false), curve, 1, 0.08, M.top);
      }
      break;
    case 'tophat': {
      const hat = new THREE.Group();
      hat.rotation.z = -0.12;
      top.add(hat);
      mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.016, 28), M.top, hat, 0, 0.008, 0);
      mesh(new THREE.CylinderGeometry(0.105, 0.11, 0.22, 24), M.top, hat, 0, 0.12, 0);
      mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.035, 24), M.band, hat, 0, 0.035, 0);
      break;
    }
    case 'beanie': {
      const cap = mesh(new THREE.SphereGeometry(0.15, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.top, top, 0, -0.03, 0);
      cap.scale.y = 0.9;
      // knit-ribbed cuff with vertical pleat ripples
      const cuff = new THREE.CylinderGeometry(0.154, 0.158, 0.058, 36, 2, true);
      const cp = cuff.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const a = Math.atan2(cp.getZ(i), cp.getX(i)), r = Math.hypot(cp.getX(i), cp.getZ(i)) * (1 + 0.032 * Math.sin(a * 18));
        cp.setX(i, Math.cos(a) * r); cp.setZ(i, Math.sin(a) * r);
      }
      cuff.computeVertexNormals();
      mesh(cuff, M.top, top, 0, -0.025, 0);
      const rim = mesh(new THREE.TorusGeometry(0.152, 0.018, 8, 28), M.top, top, 0, -0.002, 0);
      rim.rotation.x = Math.PI / 2;
      mesh(new THREE.SphereGeometry(0.05, 12, 10), M.white, top, 0, 0.12, 0);
      break;
    }
    case 'witch': {
      const hat = new THREE.Group();
      hat.rotation.z = 0.1;
      top.add(hat);
      mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.012, 28), M.top, hat, 0, 0.006, 0);
      mesh(new THREE.CylinderGeometry(0.06, 0.115, 0.18, 20), M.top, hat, 0, 0.1, 0);
      const bend = new THREE.Group();                                     // the floppy tip, hinged where the crown ends
      bend.position.y = 0.19;
      bend.rotation.z = -0.55;
      hat.add(bend);
      mesh(new THREE.ConeGeometry(0.06, 0.17, 16).translate(0, 0.085, 0), M.top, bend);
      mesh(new THREE.CylinderGeometry(0.117, 0.117, 0.03, 20), M.black, hat, 0, 0.025, 0);
      for (const [w, h, x, y] of [[0.044, 0.008, 0, 0.0395], [0.044, 0.008, 0, 0.0105], [0.008, 0.037, -0.018, 0.025], [0.008, 0.037, 0.018, 0.025]]) mesh(new THREE.BoxGeometry(w, h, 0.01), M.gold, hat, x, y, 0.119);   // a square buckle
      mesh(new THREE.BoxGeometry(0.004, 0.026, 0.012), M.gold, hat, -0.004, 0.025, 0.12);   // its prong
      break;
    }
    case 'cowboy': {
      const hat = new THREE.Group();
      hat.rotation.x = -0.12;
      top.add(hat);
      // a wide brim bent up at the sides (a shallow bowl), and a tall pinched crown
      // (a band from the bottom of a sphere: its inner edge at the crown, its outer edge higher)
      const brim = mesh(new THREE.SphereGeometry(0.3, 32, 6, 0, Math.PI * 2, 2.32, 0.52), M.top, hat, 0, 0.31, 0);
      brim.scale.z = 0.8;
      brim.material.side = THREE.DoubleSide;
      const crown = mesh(new THREE.CylinderGeometry(0.075, 0.1, 0.2, 20), M.top, hat, 0, 0.1, 0);
      crown.scale.z = 0.8;
      mesh(new THREE.BoxGeometry(0.03, 0.02, 0.16), M.lid, hat, 0, 0.2, 0);   // the pinch on top
      mesh(new THREE.CylinderGeometry(0.102, 0.102, 0.025, 20), M.band, hat, 0, 0.022, 0).scale.z = 0.85;
      break;
    }
    case 'halo': {
      const ring = mesh(new THREE.TorusGeometry(0.13, 0.018, 10, 40), M.halo, top, 0, 0.1, 0);
      ring.rotation.x = Math.PI / 2 - 0.4;                                  // tipped toward the front so it reads as a ring
      spinners.push([ring, 'z', 0.8]);
      wobblers.push([ring, 'y', 0, 0.12]);
      floaters.push([ring, ring.position.y, 0.012]);                       // and it bobs
      break;
    }
    case 'flower': {
      const f = new THREE.Group();
      f.position.set(0.11, -0.02, 0.06);
      f.rotation.set(-0.4, 0.5, -0.3);
      top.add(f);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const petal = mesh(new THREE.SphereGeometry(0.05, 12, 8), M.top, f, Math.cos(a) * 0.055, Math.sin(a) * 0.055, 0);
        petal.scale.set(1, 0.55, 0.25);
        petal.rotation.z = a;
      }
      mesh(new THREE.SphereGeometry(0.032, 12, 8), M.gold, f, 0, 0, 0.012).scale.z = 0.5;
      wobblers.push([f, 'z', 1, 0.1]);
      break;
    }
    case 'propeller': {
      const cap = mesh(new THREE.SphereGeometry(0.13, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.top, top, 0, -0.03, 0);
      cap.scale.y = 0.75;
      const visor = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.01, 20, 1, false, -Math.PI / 2, Math.PI), M.top, top, 0, -0.02, 0.1);
      visor.scale.z = 0.8;
      mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.07, 8), M.black, top, 0, 0.1, 0);
      const prop = new THREE.Group();
      prop.position.y = 0.135;
      top.add(prop);
      for (const [s, mat] of [[1, M.top], [-1, M.gold]]) {
        const blade = mesh(new THREE.BoxGeometry(0.17, 0.008, 0.045), mat, prop, s * 0.09, 0, 0);
        blade.rotation.x = s * 0.35;
      }
      mesh(new THREE.SphereGeometry(0.014, 8, 6), M.black, prop, 0, 0.004, 0);
      spinners.push([prop, 'y', 14]);
      break;
    }
    case 'chef': {
      mesh(new THREE.CylinderGeometry(0.11, 0.115, 0.1, 24), M.white, top, 0, 0.04, 0);
      for (const [x, z] of [[0, 0], [-0.07, 0.03], [0.07, 0.03], [0, -0.07], [0.05, -0.05], [-0.05, -0.05]]) {
        mesh(new THREE.SphereGeometry(0.075, 14, 10), M.white, top, x, 0.13, z).scale.y = 0.8;
      }
      break;
    }
    case 'catears':
      for (const s of [-1, 1]) {
        const ear = mesh(new THREE.ConeGeometry(0.065, 0.13, 4), M.top, top, s * 0.12, 0.02, 0);
        ear.rotation.set(0, Math.PI / 4, -s * 0.35);
        ear.scale.z = 0.45;
        const inner = mesh(new THREE.ConeGeometry(0.04, 0.085, 4), M.pink, ear, 0, -0.012, 0.03);
        inner.scale.z = 0.4;
      }
      break;
    case 'unicorn': {
      const horn = new THREE.Group();
      horn.rotation.x = 0.35;
      top.add(horn);
      mesh(new THREE.ConeGeometry(0.035, 0.24, 16), M.top, horn, 0, 0.11, 0);
      for (let i = 0; i < 4; i++) {                                       // the spiral ridge
        const r = mesh(new THREE.TorusGeometry(0.03 - i * 0.006, 0.005, 6, 16), M.gold, horn, 0, 0.03 + i * 0.045, 0);
        r.rotation.set(Math.PI / 2 + 0.3, 0, 0);
      }
      break;
    }
    // --- earned (cosmetics.js): polished gold that glows a little
    case 'goldcrown': {
      // a tall jewelled crown: a band with a ruby and sapphires, five points topped with pearls
      mesh(new THREE.CylinderGeometry(0.17, 0.16, 0.08, 28, 1, true), M.award, top, 0, 0.03, 0).material.side = THREE.DoubleSide;
      mesh(new THREE.TorusGeometry(0.165, 0.012, 8, 32), M.award, top, 0, -0.01, 0).rotation.x = Math.PI / 2;
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const p = mesh(new THREE.ConeGeometry(0.038, 0.13, 4), M.award, top, Math.sin(a) * 0.16, 0.13, Math.cos(a) * 0.16);
        p.rotation.y = a;
        mesh(new THREE.SphereGeometry(0.018, 10, 8), M.white, top, Math.sin(a) * 0.16, 0.205, Math.cos(a) * 0.16);
        mesh(new THREE.SphereGeometry(0.02, 10, 8), i ? M.sapphire : M.ruby, top, Math.sin(a) * 0.172, 0.03, Math.cos(a) * 0.172).scale.z = 0.5;
      }
      break;
    }
    case 'laurel':
      // a victor's laurel wreath: a gold band round the bell with two rows of big golden leaves
      // standing up along it, from the back to either side of the front
      mesh(new THREE.TorusGeometry(0.17, 0.012, 8, 32), M.award, top, 0, -0.01, 0).rotation.x = Math.PI / 2;
      for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
        const a = s * (0.55 + i * 0.42), x = Math.sin(a) * 0.17, z = Math.cos(a) * 0.17;
        for (const lift of [0, 1]) {
          const leaf = mesh(new THREE.SphereGeometry(0.05, 10, 6), M.award, top, x, 0.03 + lift * 0.035, z);
          leaf.scale.set(0.42, 1, 0.16);
          leaf.rotation.set(0, a, s * (lift ? -0.5 : 0.5) + s * 0.4);
        }
      }
      break;
    case 'goldantlers':
      // golden antlers: curved tapered beam each side with two pointed branching tines
      for (const s of [-1, 1]) {
        const main = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.09, -0.01, 0),
          new THREE.Vector3(s * 0.16, 0.09, -0.02),
          new THREE.Vector3(s * 0.24, 0.2, 0.01),
          new THREE.Vector3(s * 0.22, 0.29, 0.04),
        ]);
        taper(new THREE.TubeGeometry(main, 14, 0.022, 8, false), main, 1, 0.14, M.award);
        const brow = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.15, 0.08, -0.01),
          new THREE.Vector3(s * 0.18, 0.12, 0.06),
          new THREE.Vector3(s * 0.16, 0.16, 0.1),
        ]);
        taper(new THREE.TubeGeometry(brow, 8, 0.015, 7, false), brow, 1, 0.12, M.award);
        const upper = new THREE.CatmullRomCurve3([
          new THREE.Vector3(s * 0.22, 0.17, 0.0),
          new THREE.Vector3(s * 0.29, 0.21, -0.02),
          new THREE.Vector3(s * 0.31, 0.26, -0.01),
        ]);
        taper(new THREE.TubeGeometry(upper, 8, 0.014, 7, false), upper, 1, 0.12, M.award);
      }
      break;
    // --- the shop's (cosmetics.js PRICES): household bits at jelly scale. Each rests where the bell
    // is as wide as it is (seat), so it sits on any species' bell, tall or flat
    case 'bottlecap': {
      // a crown bottle cap, crimped skirt in steel, its top painted in the hat color
      const r = 0.14, cap = new THREE.Group();
      cap.position.y = seat(r * 0.9) - 0.012;
      cap.rotation.set(0.1, 0, -0.16);
      top.add(cap);
      const skirt = new THREE.CylinderGeometry(r, r * 1.08, 0.05, 84, 2, true).translate(0, 0.025, 0);
      { const p = skirt.attributes.position;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), z = p.getZ(i), y = p.getY(i), a = Math.atan2(z, x), k = 1 + 0.07 * Math.max(0, Math.cos(a * 21)) * (1 - y / 0.05);
          p.setX(i, x * k); p.setZ(i, z * k);
        }
        skirt.computeVertexNormals(); }
      mesh(skirt, M.silver, cap).material.side = THREE.DoubleSide;
      mesh(new THREE.CylinderGeometry(r * 0.97, r, 0.012, 48), M.top, cap, 0, 0.054, 0);
      mesh(new THREE.TorusGeometry(r * 0.97, 0.007, 6, 48), M.silver, cap, 0, 0.056, 0).rotation.x = Math.PI / 2;
      mesh(new THREE.TorusGeometry(r * 0.62, 0.006, 6, 40), M.white, cap, 0, 0.061, 0).rotation.x = Math.PI / 2;
      const logo = mesh(new THREE.ShapeGeometry(starShape(r * 0.32, r * 0.14)), M.white, cap, 0, 0.0605, 0);
      logo.rotation.x = -Math.PI / 2;
      break;
    }
    case 'thimble': {
      // a silver thimble worn as a knight's helm, dimpled all over, a rolled rim at the bottom
      const r = 0.13, h = 0.2, pts = [[r * 1.05, 0], [r * 1.12, 0.008], [r * 1.12, 0.022], [r * 1.02, 0.03], [r, 0.04], [r * 0.95, 0.12], [r * 0.86, 0.16], [r * 0.68, 0.188], [r * 0.38, 0.2], [0.001, h]];
      const helm = mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 48), M.thimble, top, 0, seat(r * 0.95) - 0.03, 0);
      helm.rotation.z = -0.1;
      break;
    }
    case 'paperboat': {
      // a paper boat folded from a sheet in the hat color, worn crosswise like a bicorne
      const L = 0.2, Lb = 0.12, H = 0.075, D = 0.04, S = 0.2, v = [];
      const tri = (a, b, c) => v.push(...a, ...b, ...c);
      for (const s of [-1, 1]) {
        const tl = [-L, H, s * D], tr = [L, H, s * D], bl = [-Lb, 0, 0], br = [Lb, 0, 0];
        tri(bl, br, tr); tri(bl, tr, tl);                                   // a side of the hull
        tri([-L * 0.62, H, s * D * 0.9], [L * 0.62, H, s * D * 0.9], [0, S, s * 0.004]);   // the sail, folded up from it
      }
      for (const e of [-1, 1]) tri([e * L, H, D], [e * L, H, -D], [e * Lb, 0, 0]);   // the ends
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
      g.computeVertexNormals();
      const boat = mesh(g, M.origami, top, 0, seat(0.05) - 0.01, 0);
      boat.rotation.y = 0.15;
      wobblers.push([boat, 'z', 0.4, 0.06]);
      break;
    }
    case 'stickynote': {
      // a sticky note slapped on the brow, a corner curling up, a doodled heart on it
      const n = 0.19, g = new THREE.PlaneGeometry(n, n, 10, 10), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), y = p.getY(i), c = Math.max(0, (x - y) / n - 0.35);
        p.setZ(i, c * c * 0.12 + Math.max(0, -y / n + 0.2) * 0.0);
      }
      g.computeVertexNormals();
      const yb = seat(0.09), r = bellR(yb + toTop);
      const note = mesh(g, M.note, top, 0.02, yb + 0.045, r * 0.4);
      note.rotation.set(-0.95, 0.1, 0.18);
      break;
    }
    case 'showercap': {
      // a puffy shower cap in the hat color, white polka dots, gathered into a frilly elastic round the
      // crown above the eyes; it pulses with the bell
      const yb = Math.max(faceTop + 0.004, crownH - 0.13), rb = bellR(yb) * 1.04 + 0.006, peak = Math.max(crownH, yolk ? yolk.y + yolk.h : 0) + 0.07 - yb;
      const prof = Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * Math.PI / 2; return new THREE.Vector2(i === 14 ? 0.001 : rb * (1.08 + 0.06 * Math.sin(a * 2)) * Math.cos(a), 0.012 + peak * Math.sin(a)); });
      const cap = new THREE.LatheGeometry(prof, 64), p = cap.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.03 * Math.sin(a * 14) * Math.min(1, Math.hypot(x, z) * 6); p.setX(i, x * k); p.setZ(i, z * k); }
      cap.computeVertexNormals();
      const y0 = yb - toTop;
      mesh(cap, M.showercap, top, 0, y0, 0);
      const frill = new THREE.CylinderGeometry(rb * 1.12, rb, 0.03, 120, 1, true), q = frill.attributes.position;
      for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), a = Math.atan2(z, x), y = q.getY(i), k = y < 0 ? 1 : 1 + 0.05 * Math.sin(a * 36); q.setX(i, x * k); q.setZ(i, z * k); }
      frill.computeVertexNormals();
      mesh(frill, M.showercap, top, 0, y0 + 0.012, 0);
      soft = true;
      break;
    }
    case 'shell': {
      // a hermit's turret shell, whorl on whorl narrowing to a point, banded in brown, a pink lip
      // round its mouth; worn lying back on the crown, the mouth to the front
      const H = 0.25, base = 0.09, whorls = 5, prof = [new THREE.Vector2(0.001, -0.01)];
      for (let i = 0; i <= 80; i++) {
        const u = i / 80, w = (u * whorls) % 1;
        prof.push(new THREE.Vector2(Math.max(0.002, base * (1 - u) ** 0.85 * (0.74 + 0.26 * Math.sin(w * Math.PI))), u * H));
      }
      const sh = new THREE.Group();
      sh.position.set(0.01, seat(0.07) + 0.04, 0.0);
      sh.rotation.set(-1.0, 0, -0.45);
      top.add(sh);
      mesh(new THREE.LatheGeometry(prof, 40), M.shell, sh);
      const lip = mesh(new THREE.TorusGeometry(0.07, 0.014, 10, 32), M.shellLip, sh, 0, -0.004, 0.01);
      lip.rotation.x = Math.PI / 2; lip.scale.set(1, 1.2, 1);
      break;
    }
    case 'starfish': {
      // a starfish in the hat color draped over the crown, its arms following the bell down, bumps along each
      const star = new THREE.Shape(), ro = 0.15, ri = 0.055;
      for (let i = 0; i <= 10; i++) {
        const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? ri : ro;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        if (!i) star.moveTo(x, y);
        else if (i % 2) star.quadraticCurveTo(Math.cos(a - Math.PI / 10) * (ro + ri) * 0.45, Math.sin(a - Math.PI / 10) * (ro + ri) * 0.45, x, y);
        else star.quadraticCurveTo(Math.cos(a - Math.PI / 10) * (ro + ri) * 0.45, Math.sin(a - Math.PI / 10) * (ro + ri) * 0.45, x, y);
      }
      const g = new THREE.ExtrudeGeometry(star, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.014, bevelSegments: 3, curveSegments: 6 }).rotateX(-Math.PI / 2);
      const bumps = [];
      for (let i = 0; i < 5; i++) for (let j = 1; j < 5; j++) {
        const a = Math.PI / 2 + (i * 2 * Math.PI) / 5, r = j * 0.03;
        bumps.push(new THREE.SphereGeometry(0.009 - j * 0.0012, 8, 6).translate(Math.cos(a) * r, 0.028, -Math.sin(a) * r));
      }
      bumps.push(new THREE.SphereGeometry(0.011, 8, 6).translate(0, 0.028, 0));
      const b = mergeGeometries(bumps);
      for (const geo of [g, b]) drape(geo, 0.004);
      const sf = new THREE.Group();
      sf.rotation.y = 0.3;
      top.add(sf);
      mesh(g, M.top, sf);
      mesh(b, M.coralTip, sf);
      break;
    }
    case 'sock': {
      // an odd sock pulled on like a cap: a ribbed cuff round the crown, the leg flopped over to the
      // side, the heel at the bend and the toe hanging down
      const rc = 0.105, yc = seat(rc) + 0.005, c = (x, y, z) => new THREE.Vector3(x, y, z);
      const cuff = new THREE.CylinderGeometry(rc + 0.008, rc + 0.012, 0.045, 64, 1, true), q = cuff.attributes.position;
      for (let i = 0; i < q.count; i++) { const x = q.getX(i), z = q.getZ(i), k = 1 + 0.03 * Math.cos(Math.atan2(z, x) * 32); q.setX(i, x * k); q.setZ(i, z * k); }
      cuff.computeVertexNormals();
      mesh(cuff, M.sockCuff, top, 0, yc + 0.02, 0);
      const path = new THREE.CatmullRomCurve3([c(0, yc + 0.03, 0), c(0, yc + 0.1, 0), c(-0.035, yc + 0.15, 0.005), c(-0.1, yc + 0.155, 0.01), c(-0.145, yc + 0.1, 0.02), c(-0.15, yc + 0.03, 0.035)]);
      const tube = new THREE.TubeGeometry(path, 60, 0.042, 20, false);
      mesh(tube, M.sock, top);
      { const p = tube.attributes.position, uv = tube.attributes.uv;   // wide at the cuff, the leg narrowing to the foot
        for (let i = 0; i < p.count; i++) { const u = Math.min(1, uv.getX(i)), pt = path.getPointAt(u), k = u < 0.3 ? 1 + ((0.3 - u) / 0.3) ** 1.5 * (rc / 0.042 - 1) : 1 - Math.max(0, u - 0.7) * 0.4; p.setXYZ(i, pt.x + (p.getX(i) - pt.x) * k, pt.y + (p.getY(i) - pt.y) * k, pt.z + (p.getZ(i) - pt.z) * k); }
        tube.computeVertexNormals(); }
      const toe = path.getPointAt(1);
      mesh(new THREE.SphereGeometry(0.037, 16, 12), M.sockToe, top, toe.x, toe.y, toe.z).scale.set(1, 0.8, 1);
      const heel = path.getPointAt(0.62);
      mesh(new THREE.SphereGeometry(0.036, 14, 10), M.sockToe, top, heel.x - 0.006, heel.y + 0.014, heel.z - 0.004);
      soft = true;
      break;
    }
    case 'lampshade': {
      // the party classic: a pleated lampshade in the hat color, gold trims, a fringe of gold bobbles
      const rb = 0.19, rt = 0.1, h = 0.17, g = new THREE.CylinderGeometry(rt, rb, h, 96, 1, true), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + 0.035 * Math.abs(Math.sin(a * 18)); p.setX(i, x * k); p.setZ(i, z * k); }
      g.computeVertexNormals();
      const shade = new THREE.Group();
      shade.position.y = Math.max(seat(rb * 0.85) + h / 2 - 0.02, faceTop - toTop + h / 2 + 0.035);   // clear of the eyes
      shade.rotation.z = -0.22;
      top.add(shade);
      mesh(g, M.fabric, shade);
      for (const [y, r] of [[h / 2, rt * 1.03], [-h / 2, rb * 1.03]]) mesh(new THREE.TorusGeometry(r, 0.008, 6, 64), M.gold, shade, 0, y, 0).rotation.x = Math.PI / 2;
      const bob = [];
      for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; bob.push(new THREE.SphereGeometry(0.011, 8, 6).translate(Math.cos(a) * rb * 1.04, -h / 2 - 0.022, Math.sin(a) * rb * 1.04), new THREE.CylinderGeometry(0.002, 0.002, 0.018, 4).translate(Math.cos(a) * rb * 1.04, -h / 2 - 0.01, Math.sin(a) * rb * 1.04)); }
      mesh(mergeGeometries(bob), M.gold, shade);
      break;
    }
    case 'fishbowl': {
      // a little round fishbowl balanced on top: pebbles, water, and a goldfish swimming laps
      const r = 0.12, bowl = new THREE.Group();
      bowl.position.y = seat(0.05) - 0.01 + r * Math.cos(0.42);
      top.add(bowl);
      const water = mesh(new THREE.SphereGeometry(r * 0.95, 32, 16, 0, Math.PI * 2, 1.05, Math.PI - 1.05 - 0.42), M.water, bowl);
      water.renderOrder = 4;
      const surface = mesh(new THREE.CircleGeometry(r * 0.95 * Math.sin(1.05), 32), M.water, bowl, 0, r * 0.95 * Math.cos(1.05), 0);
      surface.rotation.x = -Math.PI / 2; surface.renderOrder = 4;
      const pebbles = [], rnd = rng(7);
      for (let i = 0; i < 14; i++) { const a = rnd() * Math.PI * 2, d = rnd() * r * 0.42; pebbles.push(new THREE.SphereGeometry(0.012 + rnd() * 0.008, 8, 6).scale(1, 0.6, 1).translate(Math.cos(a) * d, -r * Math.cos(0.42) + 0.012, Math.sin(a) * d)); }
      mesh(mergeGeometries(pebbles), M.pebble, bowl);
      const swim = new THREE.Group();
      bowl.add(swim);
      spinners.push([swim, 'y', -1.3]);
      const fish = new THREE.Group();
      fish.position.set(r * 0.42, -0.01, 0);
      swim.add(fish);
      mesh(new THREE.SphereGeometry(0.026, 16, 10), M.fish, fish).scale.set(0.7, 0.85, 1.3);
      const tail = new THREE.Group();
      tail.position.z = -0.03;
      fish.add(tail);
      const fin = mesh(new THREE.ConeGeometry(0.022, 0.035, 3), M.fish, tail, 0, 0, -0.012);
      fin.rotation.x = Math.PI / 2; fin.scale.x = 0.3;
      wobblers.push([tail, 'y', 0, 0.5]);
      for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.005, 6, 4), M.black, fish, s * 0.016, 0.006, 0.022);
      const glass = mesh(new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0.62, Math.PI - 0.62 - 0.42), M.glass, bowl);
      glass.renderOrder = 5;
      const lip = mesh(new THREE.TorusGeometry(r * Math.sin(0.62), 0.006, 8, 40), M.glass, bowl, 0, r * Math.cos(0.62), 0);
      lip.rotation.x = Math.PI / 2; lip.renderOrder = 5;
      break;
    }
    case 'coral': {
      // a crown of branching pink coral on a band, pale glowing tips
      const rc = 0.14, y0 = seat(rc), branch = [], tips = [];
      branch.push(new THREE.TorusGeometry(rc, 0.016, 8, 40).rotateX(Math.PI / 2).translate(0, y0, 0));
      const limb = (a, b, r0, r1) => {
        const d = new THREE.Vector3().subVectors(b, a), len = d.length();
        const g = new THREE.CylinderGeometry(r1, r0, len, 8).translate(0, len / 2, 0);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(a.x, a.y, a.z);
        branch.push(g);
        tips.push(new THREE.SphereGeometry(r1 * 1.5, 8, 6).translate(b.x, b.y, b.z));
      };
      const rnd = rng(11);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
        const base = out.clone().multiplyScalar(rc).setY(y0), tall = 0.09 + rnd() * 0.06;
        const mid = base.clone().addScaledVector(out, 0.02).setY(y0 + tall * 0.55);
        const tipA = mid.clone().addScaledVector(out, 0.035).add(new THREE.Vector3(0, tall * 0.5, 0)).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.0);
        const side = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(0.03 * (i % 2 ? 1 : -1));
        limb(base, mid, 0.014, 0.011);
        limb(mid, tipA, 0.011, 0.007);
        limb(mid, mid.clone().add(side).add(new THREE.Vector3(0, tall * 0.35, 0)).addScaledVector(out, 0.015), 0.009, 0.006);
      }
      mesh(mergeGeometries(branch), M.coral, top);
      mesh(mergeGeometries(tips), M.coralTip, top);
      break;
    }
    // --- earned (cosmetics.js NEEDS): polished gold that glows a little
    case 'earmuffs': {
      // the Vacuum's: two fluffy dust bunnies on a gold band over the bell, gold caps behind them
      const yb = crownH * 0.55, ys = yb - (shape.topY - BELL_Y), rs = bellR(yb);
      band(rs + 0.012, ys, 0.012, M.award);
      for (const s of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.016, 24), M.award, top, s * (rs + 0.012), ys, 0);
        cup.rotation.z = Math.PI / 2;
        // a dust bunny: a soft grey puff, tufted, with two little eyes looking forward
        const fluff = new THREE.IcosahedronGeometry(0.07, 5), p = fluff.attributes.position, v = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1 + 0.1 * Math.sin(v.x * 140 + s) * Math.sin(v.y * 130) * Math.sin(v.z * 150); p.setXYZ(i, v.x * k, v.y * k, v.z * k); }
        fluff.computeVertexNormals();
        const muff = new THREE.Group();
        muff.position.set(s * (rs + 0.055), ys, 0);
        top.add(muff);
        mesh(fluff, M.fluff, muff).scale.set(0.7, 1, 1);
        for (const e of [-1, 1]) mesh(new THREE.SphereGeometry(0.009, 8, 6), M.black, muff, e * 0.016, 0.012, 0.066);
        wobblers.push([muff, 'z', s, 0.06]);
      }
      break;
    }
    case 'duck': {
      // the Clog's: a golden rubber duck riding on top, amber beak, bobbing along
      const d = new THREE.Group();
      d.position.y = seat(0.08) + 0.045;
      d.scale.setScalar(1.3);
      top.add(d);
      mesh(new THREE.SphereGeometry(0.075, 24, 16), M.award, d).scale.set(1, 0.72, 1.25);
      const tail = mesh(new THREE.ConeGeometry(0.035, 0.07, 12), M.award, d, 0, 0.035, -0.085);
      tail.rotation.x = -1.0;
      mesh(new THREE.SphereGeometry(0.052, 20, 14), M.award, d, 0, 0.075, 0.055);
      const beak = mesh(new THREE.SphereGeometry(0.026, 14, 10), M.amber, d, 0, 0.065, 0.105);
      beak.scale.set(1.2, 0.45, 1.1);
      for (const s of [-1, 1]) {
        mesh(new THREE.SphereGeometry(0.009, 8, 6), M.black, d, s * 0.026, 0.09, 0.093);
        const wing = mesh(new THREE.SphereGeometry(0.04, 14, 10), M.award, d, s * 0.06, 0.012, -0.01);
        wing.scale.set(0.35, 0.6, 1);
      }
      wobblers.push([d, 'z', 0, 0.12], [d, 'x', 1.4, 0.06]);
      break;
    }
    case 'sharkfin': {
      // the Great White One's: a golden dorsal fin, swept back, standing fore and aft
      const f = new THREE.Shape();
      f.moveTo(-0.08, 0); f.quadraticCurveTo(-0.03, 0.06, -0.005, 0.2); f.quadraticCurveTo(0.03, 0.09, 0.08, 0); f.lineTo(-0.08, 0);
      const g = new THREE.ExtrudeGeometry(f, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -0.008);
      const fin = mesh(g, M.award, top, 0, seat(0.06) - 0.03, 0);
      fin.rotation.y = Math.PI / 2 - 0.6;     // the leading edge forward, turned a little so its shape shows from in front and behind
      break;
    }
    case 'headset': {
      // the Encore's: a gold stage headset, cushioned cups, a mic on a boom swung round to the mouth
      const yb = crownH * 0.6, ys = yb - (shape.topY - BELL_Y), rs = bellR(yb);
      band(rs + 0.01, ys, 0.011, M.award);
      for (const s of [-1, 1]) {
        const cup = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.03, 24), M.award, top, s * (rs + 0.022), ys, 0);
        cup.rotation.z = Math.PI / 2;
        const pad = mesh(new THREE.TorusGeometry(0.038, 0.01, 8, 24), M.black, top, s * (rs + 0.006), ys, 0);
        pad.rotation.y = Math.PI / 2;
      }
      // the mouth, from where the face ended up on the bell
      const my = face.position.y + mouthY * face.scale.y + 0.01, mz = bellR(my) + 0.025, myTop = my - (shape.topY - BELL_Y);
      const c = (x, y, z) => new THREE.Vector3(x, y, z);
      const mx = look.mouth === 'bubblegum' ? -0.11 : -0.06;   // beside a bubble, not in it
      const boom = new THREE.CatmullRomCurve3([c(-(rs + 0.035), ys, 0), c(-(rs + 0.03), (ys + myTop) / 2, mz * 0.6), c(mx, myTop, mz)]);
      mesh(new THREE.TubeGeometry(boom, 24, 0.006, 8, false), M.award, top);
      mesh(new THREE.SphereGeometry(0.018, 14, 10), M.black, top, mx + 0.01, myTop, mz + 0.004);
      break;
    }
    case 'goldbook': {
      // for a full Treasure book: an open golden book resting on the bell, tipped to the front so its
      // ruled pages show, a ruby ribbon hanging from the spine
      const b = new THREE.Group();
      b.position.set(0, seat(0.12) + 0.006, 0.01);
      b.rotation.x = 0.5;
      b.scale.setScalar(1.75);
      top.add(b);
      for (const s of [-1, 1]) {
        const half = new THREE.Group();
        half.rotation.z = s * 0.22;
        b.add(half);
        mesh(new THREE.BoxGeometry(0.1, 0.007, 0.14), M.award, half, s * 0.051, 0, 0);   // the golden cover
        const leaf = mesh(new THREE.BoxGeometry(0.092, 0.014, 0.128), M.pages, half, s * 0.048, 0.011, 0);   // its stack of pages
        leaf.rotation.z = -s * 0.04;
      }
      mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.142, 10), M.award, b, 0, -0.002, 0).rotation.x = Math.PI / 2;   // the spine
      const ribbon = mesh(new THREE.BoxGeometry(0.012, 0.002, 0.06), M.ruby, b, 0.006, 0.02, 0.085);
      ribbon.rotation.x = 0.9;
      break;
    }
    case 'goldkettle': {
      // for 10 Kettles: a little golden kettle on top, a ruby knob, puffs of steam from the spout
      const k = new THREE.Group();
      k.position.y = seat(0.075) - 0.012;
      k.scale.setScalar(1.25);
      top.add(k);
      const body = [[0.001, 0], [0.065, 0], [0.078, 0.02], [0.078, 0.045], [0.066, 0.075], [0.045, 0.09], [0.02, 0.095], [0.001, 0.095]];
      mesh(new THREE.LatheGeometry(body.map(([x, y]) => new THREE.Vector2(x, y)), 32), M.award, k);
      mesh(new THREE.SphereGeometry(0.012, 10, 8), M.ruby, k, 0, 0.105, 0);
      const c = (x, y, z) => new THREE.Vector3(x, y, z);
      const spout = new THREE.CatmullRomCurve3([c(0, 0.03, 0.06), c(0, 0.05, 0.1), c(0, 0.08, 0.125)]);
      const sg = new THREE.TubeGeometry(spout, 12, 0.012, 10, false), sp2 = sg.attributes.position, su = sg.attributes.uv;
      for (let i = 0; i < sp2.count; i++) { const pt = spout.getPointAt(Math.min(1, su.getX(i))), t = 1.4 - su.getX(i) * 0.7; sp2.setXYZ(i, pt.x + (sp2.getX(i) - pt.x) * t, pt.y + (sp2.getY(i) - pt.y) * t, pt.z + (sp2.getZ(i) - pt.z) * t); }
      sg.computeVertexNormals();
      mesh(sg, M.award, k);
      const handle = mesh(new THREE.TorusGeometry(0.05, 0.007, 8, 24, Math.PI), M.award, k, 0, 0.09, 0);
      handle.rotation.y = Math.PI / 2;
      for (let i = 0; i < 3; i++) {
        const puff = mesh(new THREE.SphereGeometry(0.014, 10, 8), M.steam, k, 0, 0.09, 0.13);
        steam.push([puff, i / 3, k]);
      }
      break;
    }
    case 'tiara': {
      // for a boss beaten without losing Health: a diamond tiara across the front of the bell
      const yb = seat(0.13) + (shape.topY - BELL_Y) - 0.02, r = bellR(yb) + 0.008, y = yb - (shape.topY - BELL_Y);
      const arc = new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => { const a = -1.9 + (i / 12) * 3.8; return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r); }));
      mesh(new THREE.TubeGeometry(arc, 48, 0.008, 8, false), M.award, top);
      for (let i = -3; i <= 3; i++) {
        const a = i * 0.36, h = 0.075 - Math.abs(i) * 0.016, x = Math.sin(a) * r, z = Math.cos(a) * r;
        const peak = new THREE.CatmullRomCurve3([new THREE.Vector3(x - Math.cos(a) * 0.02, y, z + Math.sin(a) * 0.02), new THREE.Vector3(x, y + h, z + 0.004), new THREE.Vector3(x + Math.cos(a) * 0.02, y, z - Math.sin(a) * 0.02)]);
        mesh(new THREE.TubeGeometry(peak, 12, 0.0045, 6, false), M.award, top);
        const gem = mesh(new THREE.OctahedronGeometry(i ? 0.012 : 0.022), M.diamond, top, x, y + h + (i ? 0.012 : 0.02), z + 0.004);
        gem.scale.y = 1.4;
        spinners.push([gem, 'y', 1.2 + Math.abs(i) * 0.3]);
        if (i) mesh(new THREE.OctahedronGeometry(0.007), M.diamond, top, x, y + 0.012, z + 0.006);
      }
      break;
    }
    case 'crown_nettle': case 'crown_moon': case 'crown_lion': case 'crown_box': case 'crown_crystal': case 'crown_egg': {
      // for winning as each species: a gold crown made in that jelly's image
      const kind = look.top.slice(6), rc = 0.14, y0 = seat(rc) - 0.01, out = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
      if (kind === 'box') {
        // a square crown, battlements along each wall, a sapphire on each corner post
        const w = rc * 1.6;
        for (let i = 0; i < 4; i++) {
          const wall = new THREE.Group();
          wall.rotation.y = (i * Math.PI) / 2;
          top.add(wall);
          mesh(new THREE.BoxGeometry(w, 0.05, 0.01), M.award, wall, 0, y0 + 0.025, w / 2);
          for (let j = -1; j <= 1; j++) mesh(new THREE.BoxGeometry(0.03, 0.025, 0.012), M.award, wall, j * w * 0.3, y0 + 0.062, w / 2);
          const [x, z] = out(Math.PI / 4 + (i * Math.PI) / 2, w * Math.SQRT1_2);
          mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.08, 10), M.award, top, x, y0 + 0.04, z);
          mesh(new THREE.SphereGeometry(0.014, 10, 8), M.sapphire, top, x, y0 + 0.088, z);
        }
        break;
      }
      // each species' band has its own outline: a nettle's waves at the top, a moon's low and slim, a
      // lion's flared out, a crystal's cut into facets, an egg's soft and round
      const [bh, flare, sides] = { nettle: [0.05, 1.02, 40], moon: [0.028, 1, 40], lion: [0.055, 1.14, 40], crystal: [0.05, 1.02, 8], egg: [0.04, 0.96, 40] }[kind];
      const bandGeo = new THREE.CylinderGeometry(rc * flare, rc, bh, sides, 2, true);
      if (kind === 'nettle') { const p = bandGeo.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) + 0.012 * Math.sin(Math.atan2(p.getZ(i), p.getX(i)) * 7)); bandGeo.computeVertexNormals(); }
      const ring = mesh(kind === 'crystal' ? bandGeo.toNonIndexed() : bandGeo, M.award, top, 0, y0 + bh / 2, 0);
      if (kind === 'crystal') ring.geometry.computeVertexNormals();
      ring.material.side = THREE.DoubleSide;
      mesh(new THREE.TorusGeometry(rc, kind === 'egg' ? 0.014 : 0.009, 8, sides), M.award, top, 0, y0, 0).rotation.x = Math.PI / 2;
      if (kind === 'nettle') {
        // seven tall curling points, like a nettle's tentacles, pearls at their tips
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2, [x, z] = out(a, rc), [ox, oz] = out(a, 1), c = (dx, y, dz) => new THREE.Vector3(x + ox * dx, y, z + oz * dz);
          const curl = new THREE.CatmullRomCurve3([c(0, y0 + 0.04, 0), c(0.012, y0 + 0.09, 0.012), c(-0.008, y0 + 0.13, -0.008), c(0.02, y0 + 0.16, 0.02)]);
          taper(new THREE.TubeGeometry(curl, 16, 0.012, 6, false), curl, 1, 0.35, M.award);
          const tip = curl.getPointAt(1);
          mesh(new THREE.SphereGeometry(0.012, 10, 8), M.emerald, top, tip.x, tip.y, tip.z);   // a nettle's green, at each tip
        }
      } else if (kind === 'moon') {
        // four gold rings stood round the band, a glowing moonstone in each
        for (let i = 0; i < 4; i++) {
          const a = Math.PI / 4 + (i / 4) * Math.PI * 2 + Math.PI / 4, [x, z] = out(a, rc * 1.02);
          const loop = mesh(new THREE.TorusGeometry(0.035, 0.008, 8, 24), M.award, top, x, y0 + 0.08, z);
          loop.rotation.y = -a + Math.PI / 2;
          mesh(new THREE.SphereGeometry(0.018, 12, 10), M.moonstone, top, x, y0 + 0.08, z);
        }
        for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + Math.PI / 4 + Math.PI / 4 + Math.PI / 4, [x, z] = out(a, rc * 1.03); mesh(new THREE.SphereGeometry(0.009, 8, 6), M.moonstone, top, x, y0 + 0.022, z); }
        const crescent = mesh(new THREE.TorusGeometry(0.05, 0.013, 8, 24, Math.PI * 1.25), M.moonstone, top, 0, y0 + 0.08, rc * 1.08);   // a moonstone crescent at the front
        crescent.rotation.z = -Math.PI * 0.12;
      } else if (kind === 'lion') {
        // a sunburst mane of golden rays, long and short, amber stones round the band
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2, long = i % 2 === 0, len = long ? 0.11 : 0.07, [x, z] = out(a, rc);
          const ray = mesh(new THREE.ConeGeometry(0.014, len, 6), M.award, top, x * 1.06, y0 + 0.04 + len * 0.4, z * 1.06);
          ray.rotation.set(Math.sin(a) * 0.45, 0, -Math.cos(a) * 0.45);
          if (long) mesh(new THREE.SphereGeometry(0.01, 8, 6), M.amber, top, x * 1.04, y0 + 0.022, z * 1.04);
        }
      } else if (kind === 'crystal') {
        // clear crystal spires of different heights rising from a gold band
        const rnd = rng(5);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2, [x, z] = out(a, rc * 0.92), h = 0.07 + rnd() * 0.07;
          const spire = mesh(new THREE.OctahedronGeometry(0.03), M.ice, top, x, y0 + 0.04 + h * 0.45, z);
          spire.scale.set(0.55, h / 0.05, 0.55);
          spire.rotation.y = a;
        }
      } else if (kind === 'egg') {
        // white enamel scallops round the top, like the white of an egg, and a big amber yolk at the front
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2, [x, z] = out(a, rc * 1.03);
          const sc = mesh(new THREE.CircleGeometry(0.034, 16, 0, Math.PI), M.enamel, top, x, y0 + 0.042, z);
          sc.rotation.y = Math.PI / 2 - a;
        }
        mesh(new THREE.SphereGeometry(0.03, 20, 14), M.amber, top, 0, y0 + 0.035, rc * 1.06).scale.z = 0.5;
        for (const s of [-1, 1]) { const [x, z] = out(Math.PI / 2 + s * 0.9, rc * 1.04); mesh(new THREE.SphereGeometry(0.014, 12, 8), M.amber, top, x, y0 + 0.025, z).scale.z = 0.6; }
      }
      break;
    }
  }

  // the new world's hats grow themselves, already one mesh (wild-looks.js)
  const wildHat = WILD_HATS[look.top] ? growHat(WILD_HATS[look.top], { top, seat, bellR, toTop, crownH, faceTop, R, box }) : null;

  // A hat of many parts is drawn as one mesh per material: every part that doesn't move on its own
  // (or sit on something that does) is baked into the top's frame and merged
  {
    const moving = new Set([...wobblers.map(([o]) => o), ...spinners.map(([o]) => o), ...floaters.map(([o]) => o), ...steam.map(([o]) => o)]);
    const still = (o) => { for (let q = o; q && q !== top; q = q.parent) if (moving.has(q)) return false; return true; };
    const byMat = new Map();
    top.updateMatrixWorld(true);
    const inv = top.matrixWorld.clone().invert();
    top.traverse((o) => { if (o.isMesh && still(o)) (byMat.get(o.material) || byMat.set(o.material, []).get(o.material)).push(o); });
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map((o) => { const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); return g; });
      const merged = mergeGeometries(geos);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      const m = mesh(merged, mat, top);
      m.renderOrder = Math.max(...list.map((o) => o.renderOrder));
      for (const o of list) { o.parent.remove(o); o.geometry.dispose(); }
    }
  }

  // the gems on a hat catch a slow glint now and then (their glow, nothing moves or is added)
  const glints = [];
  { const gems = new Set([M.ruby, M.sapphire, M.emerald, M.amber, M.moonstone, M.diamond]);
    top.traverse((o) => { if (o.isMesh && gems.has(o.material) && !glints.some(([m]) => m === o.material)) glints.push([o.material, o.material.emissiveIntensity]); }); }

  if (wildEyeMat) glints.push([wildEyeMat, wildEyeMat.emissiveIntensity]);   // the new world's eyes stir now and then too

  // how high the hat reaches, in shares of the jelly's height (adornments.js keeps the halo above it)
  root.updateMatrixWorld(true);
  const hatTop = top.children.length ? new THREE.Box3().setFromObject(top).max.y / (heightMeters * look.size) : 0;

  // the face bends on the GPU (bell-flex.js patchFace): its materials are its own, so where a piece off the face
  // shares one (a hat's black or white) the face takes a copy (made only then)
  const onFace = new Set(), offFace = new Set(), faceMats = new Map();
  face.traverse((o) => { if (o.isMesh) onFace.add(o); });
  root.traverse((o) => { if (o.isMesh && !onFace.has(o)) offFace.add(o.material); });
  for (const o of onFace) {
    if (!faceMats.has(o.material)) faceMats.set(o.material, offFace.has(o.material) ? o.material.clone() : o.material);
    o.material = faceMats.get(o.material);
  }
  for (const m of faceMats.values()) patchFace(m, flex);

  // --- Animation --------------------------------------------------------------
  // blinks have their own dice: a face's animation never draws on the game's Math.random, so how
  // long a page has been open (and when the jelly last blinked) can't change what the night rolls
  const blinkDice = rng(hash(look.body + 'blink'));
  let t = 0, phase = 0, impact = 0, impactV = 0, blinkIn = 1 + blinkDice() * 2;
  let kick = 0, idleSwim = 0, surge = 0;
  let winceT = 0, joyT = 0, dryK = 0, lowHp = 0, heatK = 0;
  // body weight: lean (pitch) and roll are springs chasing a goal that speed sets, and every change
  // of speed kicks them (a start tips the jelly back, a stop rocks it on forward and through
  // upright, then it settles). A kick per change of velocity (in walk speeds), not per second, so 30 and 60 fps match.
  // The rim swings the same way (swayX/Z, bell-flex.js), the body stretches as it speeds up and bunches up as it brakes
  // (pull), and it comes round after the way it swims, then a little past (yaw). All of them keep the way they were going
  // in the room while the jelly turns under them: that is the momentum
  const pitch = { x: 0, v: 0 }, roll = { x: 0, v: 0 }, recoilX = { x: 0, v: 0 }, recoilZ = { x: 0, v: 0 }, dv = new THREE.Vector3(), _rec = new THREE.Vector3();
  const swayX = { x: 0, v: 0 }, swayZ = { x: 0, v: 0 }, pull = { x: 0, v: 0 }, yaw = { x: 0, v: 0 }, lift = { x: 0, v: 0 }, WEIGHT = [pitch, roll, swayX, swayZ, pull, yaw, lift], XV = ['x', 'v'];
  lean.rotation.order = 'XZY';   // (it comes round inside its lean)
  let pvx = 0, pvz = 0, haveV = false, heading = 0, fell = 0;   // (fell: seconds it has been coming down)
  const BODY = {
    lean: LOOK.num('jelly-motion-lean', 0.28), max: LOOK.num('jelly-motion-lean-max', 0.7), pivot: LOOK.num('jelly-motion-lean-pivot', 0.35),
    pitchKick: LOOK.num('jelly-motion-lean-kick', 16), pitchHalf: LOOK.num('jelly-motion-lean-halflife', 0.24), pitchFreq: LOOK.num('jelly-motion-lean-freq', 1.4),
    rollKick: LOOK.num('jelly-motion-roll-kick', 11), rollHalf: LOOK.num('jelly-motion-roll-halflife', 0.24), rollFreq: LOOK.num('jelly-motion-roll-freq', 1.4),
    trail: LOOK.num('jelly-motion-sway-trail', 0.1), swayKick: LOOK.num('jelly-motion-sway-kick', 4.5), swayHalf: LOOK.num('jelly-motion-sway-halflife', 0.24), swayFreq: LOOK.num('jelly-motion-sway-freq', 1.7), swayMax: LOOK.num('jelly-motion-sway-max', 0.23),
    pullKick: LOOK.num('jelly-motion-pull-kick', 7), pullHalf: LOOK.num('jelly-motion-pull-halflife', 0.15), pullFreq: LOOK.num('jelly-motion-pull-freq', 2.2), pullMax: LOOK.num('jelly-motion-pull-max', 0.35),
    yawHalf: LOOK.num('jelly-motion-yaw-halflife', 0.14), yawFreq: LOOK.num('jelly-motion-yaw-freq', 1.6),
    fallFrom: LOOK.num('jelly-motion-fall-from', 0.3), fallFull: LOOK.num('jelly-motion-fall-full', 1.1), fallRate: LOOK.num('jelly-motion-fall-rate', 9), fallHalf: LOOK.num('jelly-motion-fall-halflife', 0.1), fallFreq: LOOK.num('jelly-motion-fall-freq', 2.4),
  };
  const baseRot = wobblers.map(([o, ax]) => o.rotation[ax]);
  const toUnits = 1 / (heightMeters * look.size);
  const localVel = new THREE.Vector3(), q = new THREE.Quaternion();
  const baseSpin = spinners.map(([o, ax]) => o.rotation[ax]), baseScroll = scrollers.map(([tex, , ax = 'y']) => tex.offset[ax]);

  const soft1 = (x, most) => most * Math.tanh(x / most);   // eases up to a limit instead of hitting it
  const contractAt = (p, move) => kick > 0.05 ? Math.max(kick, squeeze(p)) : squeeze(p) * (0.45 + 0.55 * move);
  const gumAt = gum ? gum.position.clone() : null;

  // put somewhere else (player.js spawn): none of the way it was going comes along
  function settle() { for (const w of WEIGHT) w.x = w.v = 0; haveV = false; fell = 0; }
  let long = 1, slim = 1;   // drawn out along its way, or bunched up; its size stays the same

  // s.rest (see restPose): the pose with every clock, spring and input at zero
  function update(dt, s) {
    if (s.rest) {
      t = phase = kick = impact = impactV = idleSwim = surge = 0;
      winceT = joyT = lowHp = heatK = 0;
      settle();
      recoilX.x = recoilX.v = recoilZ.x = recoilZ.v = 0;
      lean.position.x = lean.position.z = lean.rotation.y = 0;
      blinkIn = 1;   // eyes open
      spinners.forEach(([o, ax], i) => { o.rotation[ax] = baseSpin[i]; });
      scrollers.forEach(([tex, , ax = 'y'], i) => { tex.offset[ax] = baseScroll[i]; });
      for (const G of googly) G.x = G.y = G.vx = G.vy = 0;
    }
    t += dt;
    const move = Math.min(1, s.speed / (s.walkSpeed || 0.35));
    phase += dt * s.speed * 60;
    let contract = 0;

    if (bell) {
      // the swim cycle comes from the player (so the surge and the squeeze line up); menus and
      // the creator don't pass one, so keep a slow idle pulse going there
      let swim = s.swim;
      if (swim == null) swim = idleSwim = (idleSwim + dt * 0.6) % 1;
      kick = Math.max(0, kick - dt * 3);
      // power stroke: the bell squeezes narrow and tall; glide: it relaxes open, wide and flat
      // when it's still the stroke is quicker and the rest of the cycle a hold (swim.js)
      const hold = s.rest ? 0 : holdOf(1 - move), stroke = strokeAt(swim, hold);
      contract = s.rest ? 0 : contractAt(stroke, move);
      // the body's weight: lean into the swim, bank into turns, the rim swinging after (see BODY)
      localVel.set(0, 0, 0);
      dv.set(0, 0, 0);
      const walk = s.walkSpeed || 0.35, brisk = Math.min(1.8, s.speed / walk), k = juice.calm ? 0.4 : 1;   // (Reduce effects: much less of it)
      let faster = 0;
      if (s.vel) {
        root.getWorldQuaternion(q);
        const now = Math.atan2(2 * (q.w * q.y - q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));   // (by its side: its front flips over in a somersault)
        q.invert();
        localVel.copy(s.vel).applyQuaternion(q);
        if (haveV) {
          dv.set(s.vel.x - pvx, 0, s.vel.z - pvz).applyQuaternion(q).divideScalar(walk).clampLength(0, 4);   // (a shove counts, up to a limit)
          faster = THREE.MathUtils.clamp((Math.hypot(s.vel.x, s.vel.z) - Math.hypot(pvx, pvz)) / walk, -2, 2);
          const d = Math.atan2(Math.sin(now - heading), Math.cos(now - heading)), c = Math.cos(d), n = Math.sin(d);
          for (const w of XV) {   // held in the room while the jelly turns: (sway x, z) and (-roll, pitch) both point across the floor
            const sx = swayX[w], sz = swayZ[w], tx = -roll[w], tz = pitch[w];
            swayX[w] = sx * c - sz * n; swayZ[w] = sx * n + sz * c;
            roll[w] = tz * n - tx * c; pitch[w] = tx * n + tz * c;
          }
          yaw.x -= d * k;
        }
        pvx = s.vel.x; pvz = s.vel.z; heading = now; haveV = true;
      } else haveV = false;   // no velocity this frame (a menu): the next one isn't a start
      const sideways = localVel.x / walk, ahead = localVel.z / walk;
      localVel.multiplyScalar(toUnits);
      roll.v -= dv.x * BODY.rollKick * k;
      spring(roll, THREE.MathUtils.clamp(-sideways * 0.24, -0.35, 0.35), BODY.rollHalf, BODY.rollFreq, dt);
      pitch.v -= dv.z * BODY.pitchKick * k;
      spring(pitch, brisk * BODY.lean * (s.grounded ? 1 : 0.4), BODY.pitchHalf, BODY.pitchFreq, dt);
      swayX.v -= dv.x * BODY.swayKick * k; swayZ.v -= dv.z * BODY.swayKick * k;
      spring(swayX, -sideways * BODY.trail, BODY.swayHalf, BODY.swayFreq, dt);
      spring(swayZ, -ahead * BODY.trail, BODY.swayHalf, BODY.swayFreq, dt);
      pull.v += faster * BODY.pullKick * k;
      spring(pull, 0, BODY.pullHalf, BODY.pullFreq, dt);
      spring(yaw, 0, BODY.yawHalf, BODY.yawFreq, dt);
      // a long fall: the water rushing up lifts the rim and ruffles it, more the longer it lasts; a landing (or a mid-air jump) snaps it down
      fell = !s.grounded && s.vy < -0.05 ? fell + dt : 0;
      spring(lift, THREE.MathUtils.smoothstep(fell, BODY.fallFrom, BODY.fallFull) * k, BODY.fallHalf, BODY.fallFreq, dt);
      flex.lift.value.set(lift.x, juice.calm ? 0 : t * BODY.fallRate);
      lean.rotation.y = yaw.x;
      lean.rotation.z = soft1(roll.x, BODY.max);
      {   // the rim's swing, in the bell's own frame (it has yet to come round) and no further than swayMax
        const far = Math.hypot(swayX.x, swayZ.x), m = far > 1e-9 ? soft1(far, BODY.swayMax * k) / far : 0, c = Math.cos(yaw.x), n = Math.sin(yaw.x);
        sway.set((swayX.x * c - swayZ.x * n) * m, (swayX.x * n + swayZ.x * c) * m);
      }
      // (bell-flex.js bends the bell itself, crown first, the rim a moment behind)
      const wk = !s.rest && winceT > 0 ? Math.min(1, winceT / GLOW.wince) : 0;
      const sh = wk ? Math.sin(wk * Math.PI * 3) * wk * GLOW.winceShudder : 0;
      flex.value.x = contract + sh * 0.5;
      flex.value.y = (s.rest ? 0 : contractAt(strokeAt((swim + 1 - RIM_LAG) % 1, hold), move)) + sh;
      bell.position.y = BELL_Y + 0.05 * Math.max(0, contract);
      bellFlex(0, flex.value, flexAt, lift.x);   // the rim: where the tentacles hang from
      rimAt.dx = sway.x * flexAt.w; rimAt.dz = sway.y * flexAt.w; rimAt.k = flexAt.k; rimAt.dy = flexAt.dy + bell.position.y - BELL_Y;
      for (const [o, p] of riders) { bellFlex(p.y, flex.value, flexAt, lift.x); o.position.set(p.x * flexAt.k + sway.x * flexAt.w, p.y + flexAt.dy, p.z * flexAt.k + sway.y * flexAt.w); }
      if (gum) { bellFlex(gumAt.y, flex.value, flexAt, lift.x); gum.position.set(sway.x * flexAt.w, gumAt.y + flexAt.dy, gumAt.z * flexAt.k + sway.y * flexAt.w); }
      // the thrust lifts the body and tips it into the swim; it sinks back as it glides
      surge = thrust(stroke) / thrustPeak() * move;
      lean.position.y = 0.035 + Math.sin(t * 1.8) * 0.012 * (1 - move) + 0.07 * surge - sinkOf(swim, hold);
      spring(recoilX, 0, 0.08, 3.2, dt);
      spring(recoilZ, 0, 0.08, 3.2, dt);
      // (it tips about its middle, not its feet: a hard turn swings its arms out and keeps the body over where it can be hit)
      lean.rotation.x = soft1(pitch.x + surge * 0.3, BODY.max);
      lean.position.x = s.rest ? 0 : THREE.MathUtils.clamp(recoilX.x, -0.26, 0.26) + BODY.pivot * Math.sin(lean.rotation.z);
      lean.position.z = s.rest ? 0 : THREE.MathUtils.clamp(recoilZ.x, -0.26, 0.26) - BODY.pivot * Math.sin(lean.rotation.x);
      // the hat rides on the crown as the bell squeezes and relaxes (a soft one squeezes with it)
      bellFlex(crownH * 0.85, flex.value, flexAt);
      top.position.y = shape.topY + (bell.position.y - BELL_Y);   // (the crown itself barely moves)
      if (soft) top.scale.set(flexAt.k, 1, flexAt.k);
    }

    // landing squash as a damped spring
    impactV += (-impact * 180 - impactV * 14) * dt;
    impact += impactV * dt;

    let sy = 1 + Math.sin(t * 2.4) * 0.02 * (1 - move);           // breathing
    sy += THREE.MathUtils.clamp(s.vy * 0.25, -0.12, 0.2);           // stretch in the air
    sy -= impact;
    long = 1 + soft1(pull.x, BODY.pullMax * (juice.calm ? 0.4 : 1)); slim = 1 / Math.sqrt(long);
    const sxz = 1 / Math.sqrt(Math.max(0.5, sy));
    squash.scale.set(sxz * slim, sy * slim, sxz * long);
    if (!bell) lean.rotation.x = move * 0.14 * (s.grounded ? 1 : 0.4);
    rig?.update(dt, { localVel, contract, rim: rimAt, vy: s.vy || 0, rest: s.rest });
    arms?.update(dt, { contract, rest: s.rest });
    wildHat?.update(dt, localVel, s.rest);
    if (skin && !juice.calm) skin.uniforms.uSkinT.value = s.rest ? 0 : skin.uniforms.uSkinT.value + dt;


    // Reduce effects (juice.calm): the hat's spinning, bobbing and swaying parts and its gems hold still
    const still = s.rest || juice.calm;
    if (!juice.calm) spinners.forEach(([o, ax, sp]) => { o.rotation[ax] += dt * sp; });
    scrollers.forEach(([tex, sp, ax = 'y']) => { if (ax === 'y' || !still) tex.offset[ax] = (tex.offset[ax] + dt * sp) % 1; });
    floaters.forEach(([o, y, amt], i) => { o.position.y = y + (still ? 0 : Math.sin(t * 1.6 + i) * amt); });
    glints.forEach(([m, k], i) => { m.emissiveIntensity = k * (1 + (still ? 0 : 1.5 * Math.max(0, Math.sin(t * 0.9 + i * 2.1)) ** 16)); });
    // steam from the golden kettle: puffs rise from the spout, swelling and thinning out
    steam.forEach(([o, ph]) => { const u = (t * 0.6 + ph) % 1; o.position.set(0, 0.09 + u * 0.1, 0.13 + u * 0.03); o.scale.setScalar(0.4 + u * 1.4 - (u > 0.8 ? (u - 0.8) * 7 : 0)); });
    // heart eyes beat; star eyes twinkle
    twinkle.forEach(([o, x]) => { const b = look.eyes === 'hearts' ? 1 + 0.08 * Math.max(0, Math.sin(t * 7)) ** 8 : 1 + 0.06 * Math.sin(t * 3 + x * 20); o.scale.set(b, b, 1); });
    // googly pupils: loose, they lag behind the jelly's moves and fall back to the bottom
    for (const G of googly) {
      const ax = -localVel.x * 0.4, ay = -1 - (s.vy || 0) * 0.5;
      G.vx += (ax * G.R - G.x * 30) * dt - G.vx * 4 * dt; G.vy += (ay * G.R * 3 - G.y * 10) * dt - G.vy * 4 * dt;
      G.x += G.vx * dt * 6; G.y += G.vy * dt * 6;
      const d = Math.hypot(G.x, G.y), lim = G.R * 0.45;
      if (d > lim) { G.x *= lim / d; G.y *= lim / d; G.vx *= -0.3; G.vy *= -0.3; }
      G.pupil.position.x = G.x; G.pupil.position.y = G.y;
    }
    // bubble gum: blown up slowly, held a moment, then it pops and starts again
    if (gum) { const u = (t / 4) % 1; gum.scale.setScalar(u < 0.75 ? 0.15 + u * 1.1 : u < 0.8 ? 1 : 0.001); }
    wobblers.forEach(([o, ax, ph, amt], i) => {
      const drive = 0.3 + move * 0.7 + (s.grounded ? 0 : 0.6);
      o.rotation[ax] = baseRot[i] + (still ? 0 : Math.sin(t * 6 + ph) * amt * drive - (ax === 'x' ? move * amt : 0));
    });

    winceT = Math.max(0, winceT - dt);
    joyT = Math.max(0, joyT - dt);
    blinkIn -= dt;
    const joyBlink = joyT > 0 && ((joyT > 0.26 && joyT < 0.36) || (joyT > 0.06 && joyT < 0.16));
    const closing = (blinkIn < 0 && blinkIn > -0.12) || winceT > 0 || joyBlink;
    if (blinkIn < -0.12) blinkIn = 2 + blinkDice() * 3.5;
    const eyeHeight = closing && blinks ? 0.12 : 1;
    if (eyes[0].scale.y !== eyeHeight) {
      eyes.forEach((e) => { e.scale.y = eyeHeight; });
      wrapFaceFor(eyeHeight);
    }
    applyGlow(s.rest);
  }

  // landing: squash flat (impact > 0), harder the faster it came down; the spring overshoots
  // into a little stretch and settles. (It used to push the other way: a landing stretched.)
  function land(strength) {
    impactV += Math.min(1.6, strength) * 4.2;
  }
  // takeoff: a stretch up out of the squeeze, on the same spring
  function takeoff(k = 1) {
    impactV -= 2.2 * k;
  }

  function pulse(k = 1) { kick = Math.max(kick, k); }
  // directional kickback (Prism Jelly's Light Beam): slides and tilts the bell away from world `dir`, then springs back
  function recoil(dir, strength = 1) {
    if (!dir) { pulse(Math.min(1.2, strength)); return; }
    root.getWorldQuaternion(q);
    q.invert();
    _rec.copy(dir).setY(0);
    if (_rec.lengthSq() > 1e-8) _rec.normalize().applyQuaternion(q);
    else _rec.set(0, 0, 1);
    const k = Math.min(1.8, strength);
    recoilX.v -= _rec.x * LOOK.num('prism-recoil-slide', 2.4) * k;
    recoilZ.v -= _rec.z * LOOK.num('prism-recoil-slide', 2.4) * k;
    pitch.v -= _rec.z * LOOK.num('prism-recoil-tilt', 3.4) * k;
    roll.v += _rec.x * LOOK.num('prism-recoil-tilt', 3.4) * k;
    impactV += LOOK.num('prism-recoil-squash', 1.8) * k;
    pulse(Math.min(1.2, 0.9 * k));
  }
  // thrown by a hit (run.js): squashed flat at once, in the hit's freeze too, then the landing spring lets it go
  function thrown(k) {
    impact = Math.max(impact, k); impactV = 0;
    const sy = 1 - impact, sxz = 1 / Math.sqrt(Math.max(0.5, sy));
    squash.scale.set(sxz * slim, sy * slim, sxz * long);
  }

  // The rest pose: every animated value at its rest value (no stroke, breath, sway, lean, spring or
  // tentacle ripple), so a look can be compared before and after a motion change. Motion code
  // must leave it exactly as it is: add each new animated value's rest value here (`s.rest` in
  // update), and the story look/rest-pose-unchanged keeps it honest.
  function restPose() { update(0, { speed: 0, walkSpeed: 1, grounded: true, vy: 0, rest: true }); }

  // drying out in the sun (sunrise.js), k 0 (wet) to 1: the inner glow fades and the clear bell
  // goes dull and dusty. Only uniforms change, so no shader is rebuilt
  const wet = { glow: inner.emissiveIntensity, rough: outer.roughness, coat: outer.clearcoatRoughness, color: outer.color.clone() };
  const DRY = { tint: new THREE.Color(LOOK.color('sun-dry-tint', '#5e4b32')), glow: LOOK.num('sun-dry-glow', 0.65), rough: LOOK.num('sun-dry-rough', 0.7) };
  const GLOW = {
    wince: LOOK.num('jelly-wince-time', 0.25), winceDim: LOOK.num('jelly-wince-dim', 0.45), winceShudder: LOOK.num('jelly-wince-shudder', 0.22),
    joy: LOOK.num('jelly-joy-time', 0.45), joyBounce: LOOK.num('jelly-joy-bounce', 1.5),
    joyGlow: LOOK.num('jelly-joy-glow', 0.45), lowRate: LOOK.num('jelly-low-rate', 6.5), lowDim: LOOK.num('jelly-low-dim', 0.38), heat: LOOK.num('jelly-heat-glow', 0.35),
  };
  function applyGlow(rest = false) {
    let g = wet.glow * (1 - DRY.glow * dryK);
    if (!rest) {
      if (winceT > 0) g *= 1 - GLOW.winceDim * Math.min(1, winceT / GLOW.wince);
      if (lowHp > 0) g *= 1 - lowHp * GLOW.lowDim * (1 - Math.max(0, Math.sin(t * GLOW.lowRate)) ** 4);
      if (heatK > 0 || joyT > 0) g *= 1 + heatK * GLOW.heat + (joyT > 0 ? GLOW.joyGlow * Math.min(1, joyT / GLOW.joy) : 0);
    }
    inner.emissiveIntensity = g;
    if (skin) skin.uniforms.uLive.value = g / wet.glow;   // (a new world finish hides most of the inner bell: it tells the same)
  }
  function dry(k) {
    dryK = k;
    applyGlow(false);
    outer.roughness = wet.rough + (DRY.rough - wet.rough) * k;
    outer.clearcoatRoughness = wet.coat + (DRY.rough - wet.coat) * k;
    outer.color.copy(wet.color).lerp(DRY.tint, 0.5 * k);
    if (skin) skin.uniforms.uDry.value = k;
  }
  function wince(s = GLOW.wince) { winceT = Math.max(winceT, s); }
  function joy(s = GLOW.joy) { joyT = Math.max(joyT, s); impactV -= GLOW.joyBounce; pulse(0.45); }
  function mood({ low = 0, heat = 0 } = {}) { lowHp = low; heatK = heat; }

  function dispose() {
    rig?.dispose();
    root.traverse((o) => {
      if (o.isMesh) { o.geometry.dispose(); o.material.map?.dispose(); o.material.bumpMap?.dispose(); o.material.dispose(); }
      else if (o.isSprite) o.material?.dispose();
    });
    Object.values(M).forEach((m) => { if (!m) return; m.map?.dispose(); m.bumpMap?.dispose(); m.dispose(); });
  }

  // the title screen's close-up: the fringe drawn with rounder hairs (the play model keeps its cheap 4-sided ones)
  let coarseWas = true;   // (what the plain fringe's visibility was, to put back)
  const finer = (on) => {
    if (!fringeFine || fringeFine.visible === on) return;
    fringeFine.visible = on;
    if (on) { coarseWas = fringeCoarse.visible; fringeCoarse.visible = false; } else fringeCoarse.visible = coarseWas;
  };
  return { root, lean, finer, update, restPose, settle, land, takeoff, pulse, recoil, thrown, dry, wince, joy, mood, dispose, look, tentacles: rig, arms, squash, hatTop, bend: flex.value, sway, lift: flex.lift.value, crownH };
}
