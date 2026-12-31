// The UI's icons: one hidden SVG sprite of rounded, 2 px line icons, drawn in the text's own colour
// (currentColor) and sized with it (src/ui-kit.css .ui-icon). For UI chrome. Illustrated game content follows below.
// Paths are Lucide's (lucide-static 1.74.0, ISC licence: Copyright (c) Lucide Icons and Contributors);
// `pearl`, `jump` and `trident` are ours. A new icon is one entry here, a 24x24 drawing in the same style.
//
//   button.innerHTML = icon('close');                 decorative, beside a word or under an aria-label
//   el.innerHTML = icon('lock', 'Locked');            an icon that says something on its own
const ICONS = {
  sound: '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
  'sound-off': '<path d="M11 4.702a.7.7 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.7.7 0 0 0 11 19.298z"/><path d="m16.5 14.5 5-5"/><path d="m16.5 9.5 5 5"/>',
  music: '<path d="M21 16V3a1 1 0 0 0-1.28-.96l-10 2.917a1 1 0 0 0-.72.96V19"/><circle cx="18" cy="16" r="3"/><circle cx="6" cy="19" r="3"/>',
  trophy: '<path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2"/><path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2"/><path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"/>',
  medal: '<path d="M7.21 15 2.66 7.14a2 2 0 0 1 .13-2.2L4.4 2.8A2 2 0 0 1 6 2h12a2 2 0 0 1 1.6.8l1.6 2.14a2 2 0 0 1 .14 2.2L16.79 15"/><path d="M11 12 5.12 2.2"/><path d="m13 12 5.88-9.8"/><path d="M8 7h8"/><circle cx="12" cy="17" r="5"/><path d="M12 18v-2h-.5"/>',
  book: '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z"/>',
  palette: '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>',
  gear: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  home: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  reroll: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  back: '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  close: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  pause: '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
  jump: '<path d="M5 10 12 3l7 7h-4v6H9v-6zM4 20q4-2 8 0t8 0"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
  install: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  heart: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  map: '<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11"/>',
  'turn-left': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  'turn-right': '<path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/>',
  up: '<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>',
  down: '<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  pearl: '<circle cx="10.5" cy="13.5" r="7.5"/><path d="M7 13a4 4 0 0 1 3-3.2M18 2v6m-3-3h6"/>',
  trident: '<path d="M12 21V4"/><path d="m9.5 6.5 2.5-3 2.5 3"/><path d="M5 6v4a4 4 0 0 0 4 4h6a4 4 0 0 0 4-4V6"/><path d="m3.5 8 1.5-3 1.5 3"/><path d="m17.5 8 1.5-3 1.5 3"/>',
  ticket: '<path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/>',
};
export const ICON_NAMES = Object.keys(ICONS);

const SVG = 'http://www.w3.org/2000/svg';
let sprite = null;
// the sprite goes into the page the first time an icon is asked for
function mount() {
  sprite = document.createElementNS(SVG, 'svg');
  sprite.setAttribute('aria-hidden', 'true');
  sprite.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  sprite.innerHTML = Object.entries(ICONS).map(([name, body]) =>
    `<symbol id="ui-i-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</symbol>`).join('');
  document.body.appendChild(sprite);
}

export function icon(name, label = '') {
  if (!ICONS[name]) throw new Error(`icons.js: no icon called "${name}" (have: ${ICON_NAMES.join(', ')})`);
  if (!sprite?.isConnected) mount();
  const says = label ? `role="img" aria-label="${label.replace(/[&"<]/g, (c) => `&#${c.charCodeAt(0)};`)}"` : 'aria-hidden="true"';
  return `<svg class="ui-icon" ${says} focusable="false"><use href="#ui-i-${name}"/></svg>`;
}

// Evolutions share the Legendary pool but keep their own silhouette.
export function rewardFrame(t) {
  return t.evolution ? ' ui-evolution' : t.rarity === 'legendary' ? ' ui-legendary' : '';
}

// Each full/compact pair shares a row-major layout. IDs can repeat across families.
// Only the sheets used on a screen are requested. Cache positions, including the last row.
const cells = new Map();
function sheet(name, cols, rows, keys) {
  keys.forEach((key, i) => {
    if (!key) return;   // reserved cells keep the other icons at stable positions
    const x = (i % cols) * 100 / (cols - 1), y = Math.floor(i / cols) * 100 / (rows - 1);
    cells.set(key, { name, position: x + '% ' + y + '%' });
  });
}

sheet('illustrated', 10, 5, [
  'stats/bubbles', 'stats/range', 'stats/bubbleDamage', 'stats/fireRate', 'stats/bubbleSize',
  'stats/health', 'stats/shield', 'stats/moveSpeed', 'stats/jumpHeight', 'stats/regen',
  'stats/dodge', 'stats/luck', 'stats/pierce', 'stats/burnDamage', 'stats/tentacles',
  null, null, null, 'upgrades/doubleBubble', 'upgrades/popcorn',
  'upgrades/bubbleTrap', 'upgrades/bigBubble', 'upgrades/homing', 'upgrades/wobble', 'upgrades/bubbleChain',
  'upgrades/rapidPop', 'upgrades/bigFinish', 'upgrades/wakeBubbles', 'upgrades/bubbleRing', 'upgrades/weeby',
  'jellies/normal', 'jellies/fire', 'jellies/lightning', 'jellies/ice', 'jellies/poison',
  'jellies/wind', 'jellies/glitter', 'jellies/summoner', 'jellies/prism', 'jellies/plunder',
  'jellies/tentacle', 'treasures/goldRing', 'treasures/rubberDuck', 'treasures/whale', 'treasures/discoBall',
  'treasures/toyMouse', 'treasures/jellyMould', 'treasures/espressoCup', 'treasures/cassetteTape', 'treasures/twinCherries',
]);

sheet('attacks', 12, 10, [
  'upgrades/flashpoint', 'upgrades/slowBurn', 'upgrades/fireBreath', 'upgrades/wildfire', 'upgrades/hotHead', 'upgrades/stoke',
  'upgrades/inferno', 'upgrades/fannedFlames', 'upgrades/fuel', 'upgrades/blueFlame', 'upgrades/flareUp', 'upgrades/melt',
  'upgrades/permafrost', 'upgrades/brittle', 'upgrades/shatterShards', 'upgrades/coldSnap', 'upgrades/glacierShell', 'upgrades/icicleLance',
  'upgrades/frostbite', 'upgrades/hoarfrost', 'upgrades/snowball', 'upgrades/deepFreeze', 'upgrades/cryoSleep', 'upgrades/avalanche',
  'upgrades/stingingNettle', 'upgrades/tapeMeasureReel', 'upgrades/spaghettiSweep', 'upgrades/toasterCord', 'upgrades/chopstickRush', 'upgrades/paperclipHop',
  'upgrades/whipCrack', 'upgrades/anchor', 'upgrades/inkCloud', 'upgrades/venomSac', 'upgrades/coil', 'upgrades/bellPulse',
  'upgrades/wither', 'upgrades/lingeringDose', 'upgrades/overdose', 'upgrades/splatter', 'upgrades/festering', 'upgrades/wasteAway',
  'upgrades/toxicCloud', 'upgrades/burstSac', 'upgrades/leech', 'upgrades/contagion', 'upgrades/poisonRain', 'upgrades/splitBlob',
  'upgrades/prism', 'upgrades/rainbow', 'upgrades/luckySparkle', 'upgrades/confettiPop', 'upgrades/midasTouch', 'upgrades/discoBomb',
  'upgrades/mirrorGlitter', 'upgrades/wish', 'upgrades/jackpot', 'upgrades/hotStreak', 'upgrades/partyPopper', 'upgrades/starBurst',
  'upgrades/cyclone', 'upgrades/bowling', 'upgrades/tailwind', 'upgrades/updraft', 'upgrades/gale', 'upgrades/slipstream',
  'upgrades/crosswind', 'upgrades/eyeOfTheStorm', 'upgrades/slamDunk', 'upgrades/secondWind', 'upgrades/jetStream', 'upgrades/glide',
  'upgrades/overcharge', 'upgrades/conductor', 'upgrades/staticSkin', 'upgrades/stormCell', 'upgrades/thunderclap', 'upgrades/ballLightning',
  'upgrades/chainReaction', 'upgrades/lightningRod', 'upgrades/overload', 'upgrades/staticCharge', 'upgrades/surge', 'upgrades/grounded',
  'upgrades/cinderMould', 'upgrades/frostMould', 'upgrades/sporeMould', 'upgrades/highFive', 'upgrades/graduation', 'upgrades/secondHelping',
  'upgrades/budding', 'upgrades/relay', 'upgrades/crossPollination', 'upgrades/martyrPop', 'upgrades/choir', 'upgrades/thickGlass',
  'upgrades/backboard', 'upgrades/crystalWeb', 'upgrades/splitSpectrum', 'upgrades/farFocus', 'upgrades/steadyLens', 'upgrades/shatterLight',
  'upgrades/ribbonBeam', 'upgrades/focusLock', 'upgrades/burstRay', 'upgrades/dazzle', 'upgrades/afterimage', 'upgrades/whiteout',
  'upgrades/loadedDice', 'upgrades/pairUp', 'upgrades/pawnShop', 'upgrades/doubleDown', 'upgrades/allIn', 'upgrades/cursedDoubloon',
  'upgrades/broadside', 'upgrades/overclockedHoard', 'upgrades/smugglersCut', 'upgrades/treasureMap', 'upgrades/blackSpot', 'upgrades/deadMansHoard',
]);

sheet('discoveries', 12, 12, [
  'treasures/bobbyPin', 'treasures/reedStick', 'treasures/nailClipper', 'treasures/stickyNote', 'treasures/penSpring', 'treasures/cottonBall',
  'treasures/babyBottle', 'treasures/bathSalt', 'treasures/guitarPick', 'treasures/bathBomb', 'treasures/iceCube', 'treasures/remote',
  'treasures/legoBrick', 'treasures/marble', 'treasures/fairyLights', 'treasures/magnifier', 'treasures/glowStick', 'treasures/coin',
  'treasures/dice', 'treasures/handCream', 'treasures/sock', 'treasures/bandage', 'treasures/coffeeBean', 'treasures/straw',
  'treasures/lemon', 'treasures/bubbleWand', 'treasures/magnet', 'treasures/shotGlass', 'treasures/chili', 'treasures/flipFlop',
  'treasures/fangs', 'treasures/trophy', 'treasures/stopwatch', 'treasures/houseplant', 'treasures/notebook', 'treasures/snailShell',
  'treasures/sugar', 'treasures/medicineBall', 'treasures/rollerSkate', 'treasures/piggyBank', 'treasures/drySock', 'treasures/dustpan',
  'treasures/meatball', 'treasures/cactus', 'treasures/staticBalloon', 'treasures/thumbtack', 'treasures/handMirror', 'treasures/snooze',
  'treasures/bubbleBath', 'treasures/hotWaterBottle', 'treasures/newtonsCradle', 'treasures/spareChange', 'treasures/teaBag', 'treasures/flySwatter',
  'treasures/insole', 'treasures/windUpKey', 'treasures/canOpener', 'treasures/pizzaCutter', 'treasures/rollingPin', 'treasures/thimble',
  'treasures/fishFood', 'treasures/nightLight', 'treasures/choreList', 'treasures/pedometer', 'treasures/bloodyFangs', null,
  'treasures/pocketVacuum', 'treasures/tetherCurrent', 'treasures/bioWake', 'treasures/glowStar', 'treasures/crankFlashlight', 'treasures/ovenMitt',
  'treasures/bubbleWrap', 'treasures/potLid', 'treasures/goodieBag', 'treasures/racket', 'treasures/pogoStick', 'treasures/juiceBox',
  'treasures/luckySeven', 'treasures/laserPointer', 'treasures/humidifier', 'treasures/readingGlasses', 'treasures/letterOpener', 'treasures/storeCoupon',
  'treasures/goldMedal', 'treasures/dampSponge', 'treasures/popRocks', 'treasures/toyRocket', 'treasures/pocketWatch', 'treasures/feather',
  'treasures/stepStool', 'treasures/dartboard', 'treasures/cheeseWedge', 'treasures/doorstop', 'treasures/metronome', 'treasures/sewingMachine',
  'treasures/cameraFlash', 'treasures/domino', 'treasures/priceTag', 'treasures/receipt', 'treasures/redEnvelope', 'treasures/pressedClover',
  'treasures/blackCat', 'treasures/rabbitsFoot', 'treasures/lintRoller', 'evolutions/cinder', 'evolutions/rebound', 'evolutions/mirage',
  'evolutions/manOWar', 'evolutions/immortal', 'evolutions/moonJelly', 'evolutions/lionsMane', 'evolutions/upsideDown', 'elites/controller',
  'elites/mug', 'elites/kettle', 'elites/soap', 'elites/clock', 'elites/whipper', 'elites/croc',
  'elites/bull', 'elites/coffer', 'elites/bowl', 'elites/pillow', 'elites/headphones', 'bosses/vacuum',
  'bosses/clog', 'bosses/shark', 'bosses/encore', 'pressures/hardBacks', 'pressures/soreSpots', 'pressures/quickLegs',
  'pressures/brushOff', 'pressures/leanPickings', 'pressures/thinSkin', 'pressures/noTakeBacks', 'pressures/shortHand', 'pressures/rottenLuck',
  'pressures/toughFurniture', 'pressures/bigFinish', 'pressures/badNight', 'stats/crit', 'treasures/getWellCard', 'treasures/telescope',
]);

// The new world's Treasures and renamed Attack upgrades (assets/ui/wild/<id>.svg, packed by tools/wild-icons.mjs). Shown only in that world: keys
// here are filed under 'wild/' and worldArt moves them over the apartment's pictures.
sheet('wild', 12, 11, [
  'wild/treasures/bobbyPin', 'wild/treasures/goldRing', 'wild/treasures/reedStick', 'wild/treasures/nailClipper', 'wild/treasures/stickyNote', 'wild/treasures/penSpring',
  'wild/treasures/cottonBall', 'wild/treasures/rubberDuck', 'wild/treasures/whale', 'wild/treasures/babyBottle', 'wild/treasures/bathSalt', 'wild/treasures/guitarPick',
  'wild/treasures/bathBomb', 'wild/treasures/iceCube', 'wild/treasures/remote', 'wild/treasures/legoBrick', 'wild/treasures/marble', 'wild/treasures/fairyLights',
  'wild/treasures/magnifier', 'wild/treasures/glowStick', 'wild/treasures/coin', 'wild/treasures/dice', 'wild/treasures/handCream', 'wild/treasures/sock',
  'wild/treasures/bandage', 'wild/treasures/coffeeBean', 'wild/treasures/straw', 'wild/treasures/telescope', 'wild/treasures/lemon', 'wild/treasures/bubbleWand',
  'wild/treasures/magnet', 'wild/treasures/shotGlass', 'wild/treasures/chili', 'wild/treasures/flipFlop', 'wild/treasures/fangs', 'wild/treasures/trophy',
  'wild/treasures/stopwatch', 'wild/treasures/houseplant', 'wild/treasures/notebook', 'wild/treasures/snailShell', 'wild/treasures/sugar', 'wild/treasures/medicineBall',
  'wild/treasures/rollerSkate', 'wild/treasures/piggyBank', 'wild/treasures/drySock', 'wild/treasures/dustpan', 'wild/treasures/meatball', 'wild/treasures/cactus',
  'wild/treasures/staticBalloon', 'wild/treasures/thumbtack', 'wild/treasures/handMirror', 'wild/treasures/snooze', 'wild/treasures/discoBall', 'wild/treasures/bubbleBath',
  'wild/treasures/hotWaterBottle', 'wild/treasures/toyMouse', 'wild/treasures/newtonsCradle', 'wild/treasures/spareChange', 'wild/treasures/teaBag', 'wild/treasures/flySwatter',
  'wild/treasures/insole', 'wild/treasures/windUpKey', 'wild/treasures/canOpener', 'wild/treasures/pizzaCutter', 'wild/treasures/rollingPin', 'wild/treasures/thimble',
  'wild/treasures/fishFood', 'wild/treasures/nightLight', 'wild/treasures/choreList', 'wild/treasures/jellyMould', 'wild/treasures/pedometer', 'wild/treasures/bloodyFangs',
  null, 'wild/treasures/pocketVacuum', 'wild/treasures/tetherCurrent', 'wild/treasures/bioWake', 'wild/treasures/glowStar', 'wild/treasures/crankFlashlight',
  'wild/treasures/ovenMitt', 'wild/treasures/bubbleWrap', 'wild/treasures/potLid', 'wild/treasures/goodieBag', 'wild/treasures/racket', 'wild/treasures/pogoStick',
  'wild/treasures/juiceBox', 'wild/treasures/espressoCup', 'wild/treasures/luckySeven', 'wild/treasures/laserPointer', 'wild/treasures/humidifier', 'wild/treasures/readingGlasses',
  'wild/treasures/letterOpener', 'wild/treasures/storeCoupon', 'wild/treasures/goldMedal', 'wild/treasures/dampSponge', 'wild/treasures/popRocks', 'wild/treasures/toyRocket',
  'wild/treasures/pocketWatch', 'wild/treasures/feather', 'wild/treasures/stepStool', 'wild/treasures/dartboard', 'wild/treasures/cheeseWedge', 'wild/treasures/doorstop',
  'wild/treasures/metronome', 'wild/treasures/sewingMachine', 'wild/treasures/cameraFlash', 'wild/treasures/domino', 'wild/treasures/priceTag', 'wild/treasures/receipt',
  'wild/treasures/cassetteTape', 'wild/treasures/redEnvelope', 'wild/treasures/pressedClover', 'wild/treasures/blackCat', 'wild/treasures/rabbitsFoot', 'wild/treasures/twinCherries',
  'wild/treasures/lintRoller', 'wild/treasures/getWellCard', 'wild/upgrades/tapeMeasureReel', 'wild/upgrades/spaghettiSweep', 'wild/upgrades/toasterCord', 'wild/upgrades/chopstickRush',
  'wild/upgrades/paperclipHop', 'wild/upgrades/popcorn', 'wild/upgrades/discoBomb', 'wild/upgrades/partyPopper', 'wild/upgrades/confettiPop', 'wild/upgrades/bowling', 'wild/upgrades/slamDunk', 'wild/upgrades/backboard',
]);

// A world with its own words (content/worlds/, content.js) shows its own pictures, and drops the apartment's picture of
// anything else it renamed, so a new name never sits on the old object (that shows its stand-in emoji).
export function worldArt(world, family, ids) {
  for (const id of ids) {
    const own = cells.get(world + '/' + family + '/' + id);
    if (own) cells.set(family + '/' + id, own); else cells.delete(family + '/' + id);
  }
}

// Plain text, canvas and entries without artwork keep their symbol.
export function art(family, id, symbol, compact = false) {
  const cell = cells.get(family + '/' + id);
  if (!cell) return symbol;
  return `<bdi class="ui-art ui-art--${cell.name}${compact ? ' ui-art--small' : ''}" aria-hidden="true" style="background-position:${cell.position}">${symbol}</bdi>`;
}
