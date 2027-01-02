// One run of stage 1: grow until the timer runs out (grabbing treasures that turn up in the room and
// the ones elites drop), then beat the stage's boss and evolve.
import * as THREE from 'three';
import { roomExits, preferred, byEdge } from './habitats.js';
import { addForceField, showForceField } from './forcefield.js';
import { actCleared, startingJelly, jellyStats, jellyAttack, typeLock, typeShown, nearestLock, openTypes, seenJellies, markSeen, saveJelly, TYPE_PICK } from './jelly-types.js';
import { BASE_STATS, isFocus, focused, knockFor, cardsNotFor, rollCards, rollTreasures, threeOfAKind, threeOfAKindTreasures, treasureTier, applyCard, fireRateMult, xpToNext, TREASURES, EVOLUTIONS, MAX_BUBBLES, MAX_DODGE, MAX_TENTACLES, DISPLAY_STATS, CHEST_WEIGHTS, RARITY } from './stats.js';
import { inPoly } from './hud.js';
import { APARTMENT, STAGES, WORLDS, clockText, forgetRun, forgetWild, goOn, goToAct, goToWorld, keepAct, keepRun, keepWild, keptRun, keptWild, pageWorld, wildAct } from './stages.js';
import { STAGE1 } from './stage1.js';
import { fitMark } from './floor-marks.js';
import { Vacuum } from './vacuum.js';
import { Clog } from './clog.js';
import { Shark } from './shark.js';
import { Encore } from './encore.js';
import { ticketStubs, clock } from './encore-memory.js';
import { TYPES } from './enemies.js';
import { CONTENT, compileMods, cooldownWaits, isRemoved, withBadNight } from './content.js';
import { wildBody } from './wild-bodies.js';
import { NEST } from './critters.js';
import { Gadgets } from './gadgets.js';
import { Adornments } from './adornments.js';
import { Shield } from './shield.js';
import { BuffLooks } from './buff-looks.js';
import { Mirage } from './mirage.js';
import { FireTrail } from './fire-trail.js';
import { Tether } from './tether.js';
import { Wake } from './wake.js';
import { Turrets } from './turrets.js';
import { EvolutionReveal } from './evolution-reveal.js';
import { Victory } from './victory.js';
import { wordsOf } from './world-words.js';
import { deaths, lineFor, reach, remember } from './deaths.js';
import { settlePieces, showPieces, piecesFound } from './pieces.js';
import { DriedOut } from './dried-out.js';
import { Sunrise } from './sunrise.js';
import { ConcertDressing } from './concert-dressing.js';
import { SONGS } from './music.js';
import { TRACKS, recordingOf, nextSixteenthDelay, fetchTrack } from './song-track.js';
import { recordLook, trackedLook, hasGift, addFeats, unlockedAwards, opened, nextAward, needText, needShort, requirement, feats, addPearls, bank, pearlsFor, PEARLS } from './cosmetics.js';
import { discover, isFound, found } from './collection.js';
import { OPTIONS, PRINTS, drawScale } from './character.js';
import { LOOK } from './look.js';
import { tierOdds } from './spin.js';
import { meshesNamed } from './traversal.js';
import { BossSet } from './boss-set.js';
import { Elites, ELITE_NAMES, ELITE_DOWN, ELITE_SELF } from './elites.js';
import { Bubbles } from './bubbles.js';
import { RoomTreasure, XpDrops, treasureUrgency } from './pickups.js';
import { Blight } from './blights.js';
import { FirstRun, STOPS, markPlayed, deathHint } from './first-run.js';
import { cleanSet, deepWin, depthOf, depthRecords, runPressures, TRIDENTS, TRIDENT_NAMES } from './depth.js';
import { trident, tridentRise } from './deep-end.js';
import { juice } from './juice.js';
import { sfx, attackSfx, calm, wantPacks } from './sfx.js';
import { fromTag } from './source.js';
import { Thumbs } from './thumbs.js';
import { soundOf } from './surfaces.js';
import { bus, PLAYER } from './events.js';
import { EASY, easyChosen, chooseEasy, noteAct1Death, easyOffered } from './easy.js';
import { FRIENDLY as friendlyColor } from './vfx.js';
import { esc } from './leaderboard.js';
import { art, icon } from './icons.js';
import { endStyles, stamp, dressEnd, topDamage, sourceName } from './end-screen.js';
import { shareCard } from './share-card.js';
import { ACHIEVEMENTS, newChallenges, earnedAchievements, awardAchievements, awardEarly } from './achievements.js';
import { balanceChanges } from './balance-editor.js';
import { loadLayout } from './layout.js';
import { actParts, depthBonus, SEASON } from './score.js';
import { WALL_START_HEIGHT } from './bug-climb.js';

const RINGS = [0, 0.04, 0.08, 0.12, 0.16, 0.2, 0.25, 0.3, 0.4, 0.5];   // m: how far from where an Elite fell its Treasure may land (openSpotNear)
const LEVEL = 0.035;   // m: how far the ground may fall away under a Blight's foot; it stands that much lower (footing)
const TALLEST = 0.7;   // m: over the tallest rock a Treasure could be buried in (63 cm), under the hall shelf over act 2's bin (78 cm; a shelf has no underside to see) (openSpot)
const REACH = 0.12;       // m: and how far from the jelly at least (it opens by itself at `chest-grab`)
const DOWN = new THREE.Vector3(0, -1, 0);
const WALL_REST = 15;    // s a failed wall search waits before the next
const TIP_SHARE = 0.4, TIP_MIN = 5;   // the death tip follows the source that took this share of the Health you lost, and at least this much
const NEAR_SECONDS = 15, NEAR_BOSS_PCT = 10;   // a death this close to the boss (its arrival, or its last Health) reads "So close" on the recap
const WALL_TRIES = 15;   // floor spots a wall arrival tries (each looks for a wall beside it: a few ray casts a try)
const _view = new THREE.Frustum(), _vp = new THREE.Matrix4(), _ball = new THREE.Sphere(), _at = new THREE.Vector3(), _body = { point: new THREE.Vector3(), normal: new THREE.Vector3() };   // arriveFrom
const _ground = new THREE.Vector3(), _way = new THREE.Vector3(), _drop = new THREE.Vector3(), p0 = new THREE.Vector3(), _mid = new THREE.Vector3(), _bug = new THREE.Vector3(), _hitDir = new THREE.Vector3();
const _foot = new THREE.Vector3();   // scratch: a step's sparkle at the feet, a milestone's burst at the bell
const _flashAt = new THREE.Vector3(), _flashFloor = new THREE.Vector3(), _flashBug = new THREE.Vector3(), _flashDown = new THREE.Vector3(0, -0.02, 0);   // cameraFlash, domino
const _wallAt = new THREE.Vector3(), _wallTo = new THREE.Vector3();   // wallSpring
const _featherAt = new THREE.Vector3(), _featherUp = new THREE.Vector3(), _featherCol = new THREE.Color();   // featherMotes
const UP_AIR = new THREE.Vector3(0, 1, 0), _near = new THREE.Vector3(), NEARBY = 0.3;   // per of="burning-nearby": how close a Burning bug counts (m)
export const UNHURT = 4;   // while "unhurt": seconds without damage before it holds
const UPGRADE_TIER = { name: 'Attack upgrade', color: '#7ff6ee' };   // how an Attack upgrade's pick card reads (no rarity)
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

const TREASURE_LINE = 2.8;     // seconds a scheduled Treasure's line is up; covered with more than TREASURE_UNREAD unread, it comes back (treasureLineBack)
const TREASURE_UNREAD = 1;
const SOW_AHEAD = 14;         // s before a Treasure is due that its spot is chosen, where a light runs there first (sow): a way longer than this goes a little faster
const GIFT_LINE = 'A Treasure appeared right by you. Touch it!';

// Standing this far (m) above the act's floor counts as high ground (a `while` treasure): furniture,
// not a rug or a threshold
const ROOTED = 1;          // seconds standing still on the ground before a `while "rooted"` holds

// The treasures you own; counts changes so the combined effects are rebuilt only when needed
// The treasures you own: a set of ids that also counts each one's level
class Owned extends Set {
  add(v) { super.add(v); (this.n ||= new Map()).set(v, this.count(v) + 1); this.version = (this.version || 0) + 1; return this; }
  delete(v) { const r = super.delete(v); this.n?.delete(v); this.version = (this.version || 0) + 1; return r; }
  remove(v) { if (this.count(v) > 1) { this.n.set(v, this.count(v) - 1); this.version++; } else this.delete(v); }   // a level down
  clear() { super.clear(); this.n?.clear(); this.version = (this.version || 0) + 1; }
  count(v) { return this.n?.get(v) || 0; }
}

// Where a wasp nest hanging at `spot` (stage.nests) has its middle: out from the surface by its
// widest radius, so its side rests against it, and half its height below where its top meets it
// (`r`: the nest's size, content/enemies.kdl)
// The dev tools are unlocked in this tab (main.js keeps the flag through a reload into another act)
export const DEV_KEY = 'jellyrun.dev';
export function devSession() { try { return !!sessionStorage.getItem(DEV_KEY); } catch { return false; } }

export function nestMiddle(spot, r) {
  const [x, y, z] = spot.at, [ox, oz] = spot.out, k = NEST.width * r * 0.98;
  return new THREE.Vector3(x + ox * k, y - NEST.height / 2 * r, z + oz * k);
}

// The boss classes, by the kind a stage's boss block names (the Clog is 'hair')
export const BOSSES = { vacuum: Vacuum, hair: Clog, shark: Shark, encore: Encore };   // (a test world's stage brings its own as `boss.brain`, as its Elites do: jungle.js, so apartment pages never load it)
// the boss a stage's boss block names (B.kind), built for its arena; an unknown kind is a mistake in
// the stage file, not a reason to fight some other boss. ctx: what an arena boss needs (encore.js:
// the built arena, the song it plays to, the act's toughness for what it calls)
export function makeBoss(B, scene, enemies, fx, world, ctx = {}) {
  const Boss = B.brain || BOSSES[B.kind];
  if (!Boss) throw new Error(`no boss of kind "${B.kind}" (${B.name}): the kinds are ${Object.keys(BOSSES).join(', ')} (run.js BOSSES)`);
  return new Boss(scene, enemies, fx, B, world, ctx);
}

// Which act's bugs come out at night: its own, unless the stage borrows another's (`night`: mire.js)
const nightOf = (stage) => stage.night || stage.id;

// The bug kinds a stage can send, so a load builds only theirs (main.js warmUp): its night's waves, its
// wasp nests, its boss's helpers (a boss class's static `bugs`), and what those bring (a word's `calls`:
// hatch, brood). Guard story warm/every-bug-and-elite-comes-warm.
export function stageBugs(stage) {
  const kinds = new Set([
    ...(stage.duration ? CONTENT.waves.bugs.filter((b) => b.act === nightOf(stage)).map((b) => b.id) : []),
    ...(stage.nests ? ['nest'] : []),
    ...((stage.boss?.brain || BOSSES[stage.boss?.kind])?.bugs || []),
  ]);
  for (const k of kinds) for (const w of TYPES[k]?.words || []) if (w.calls) kinds.add(w.calls);
  return [...kinds];
}

const _lv = new THREE.Vector3(), _lw = new THREE.Vector3();   // scratch for the leave-on-kill flare
let _steam = null;
const STEAM = () => _steam || (_steam = new THREE.Color(LOOK.color('left-steam', '#f3d9b8')));   // glow.emit keeps the colour by reference: one that never changes

export class Run {
  // ctx: { scene, stage, plan, world, player, cfg, enemies, lash, xpDrops, traversal, hud, ui, fx, tpc, input, setNight }
  constructor(ctx) {
    Object.assign(this, ctx);
    this.gadgets = new Gadgets(ctx.scene, ctx.enemies, ctx.fx, ctx.world);
    this.bubbles = new Bubbles(ctx.scene, ctx.enemies, ctx.fx, ctx.world);
    this.bubbles.treasureLooks=this.gadgets.looks;
    this.gadgets.bubbles = this.bubbles;   // the flame cone sets Burn and draws with the Fire looks
    this.enemies.treasureLooks=this.gadgets.looks;
    this.enemies.treasureLegends=this.gadgets.legends;
    this.bubbles.grace = this.cfg.radius;
    // treasures waiting in the room as golden chests: on a schedule (stage.treasures) and where elites fall
    this.roomTreasures = [new RoomTreasure(ctx.scene, ctx.fx)];
    this.blight = this.wild ? new Blight(ctx.scene, this.enemies, ctx.fx, this.wild, { send: (type, at) => this.sendBug(type, at), freed: (b) => this.blightFreed(b), ground: ctx.stage.ground || null }) : null;   // the new world's scheduled Treasures come inside one (blights.js)
    this.friendly = friendlyColor().getHex();   // look.css --friendly: reflect and death-save flashes
    // a soft cool ring under the jelly that fades in while bugs crowd it, so you can always find yourself
    this.crowdRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: this.friendly, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
    this.crowdRing.renderOrder = 3; this.crowdRing.visible = false;
    ctx.scene.add(this.crowdRing);
    this.buffLooks = new BuffLooks(this);   // signs for the Treasures that change numbers only (buff-looks.js)
    this.shield = new Shield(this);   // the Shield stat's pool and shell (shield.js)
    this.mirage = new Mirage(this);
    this.fireTrail = new FireTrail(this);
    this.tether = new Tether(this);   // Tether Current's beam (tether.js)
    this.wake = new Wake(this);       // Bioluminescent Wake's trail (wake.js)
    this.turrets = new Turrets(this); // Jelly Mould's little jellies (turrets.js)
    this.bubbles.turrets = this.turrets;   // turret-relay: your shots passing one take its Element (bubbles.js)
    this.decoys = [];                 // what bugs can go for instead of you this frame (enemies.update)
    this._origin = new THREE.Vector3(); this._mouth = new THREE.Vector3();   // scratch: the jelly's middle and the top of its bell, rewritten each frame
    this.onWall = (normal, point) => this.wallSpring(normal, point);   // wall-spring (Doorstop): player.js calls it on a head-on bump
    this.xpDrops.onRipen = (at) => { const r = LOOK.num('xp-ripe-pulse-glow', 0.1); this.fx.glow.emit(at, this.xpDrops.ripeMat.emissive, r, r, LOOK.num('xp-ripe-pulse-time', 0.5), this.stillScreen() ? 0.5 : 1); };   // ripen-xp: a glow that fades as a drop ripens (its swell: pickups.js)
    this.onWalk = (from, dir, length) => { if (this.fireTrail.config) this.fireTrail.onWalk(from, dir, length); if (this.mods.wake) this.wake.onWalk(from, dir, length); };
    this.evolutionReveal = new EvolutionReveal(this);
    this.victory = new Victory(this);   // the ending, after the last act's boss (victory.js)
    this.driedOut = new DriedOut(this); // behind the death screen: your jelly dried out (dried-out.js)
    this.sunrise = new Sunrise(this);   // a stage's sun (act 4's room): the line creeping across, drying you out (sunrise.js)
    this.dress = new ConcertDressing(this);   // a stage's dressing: the lit props on the beat, the stage door moment (concert-dressing.js)
    this.crumbs = new XpDrops(ctx.scene, ctx.world, 'health-crumb');   // Health crumbs bugs drop (crumb-on-kill)
    this.left = { dust: new XpDrops(ctx.scene, ctx.world, 'left-dust'), meatball: new XpDrops(ctx.scene, ctx.world, 'left-meatball') };   // leave-on-kill: they wait, you swim to them
    this.adorn = new Adornments(ctx.scene, ctx.player, { ...ctx.cfg, height: ctx.cfg.height * drawScale() });          // what evolutions add to the jelly's look
    this.bubbles.onBlow = () => { this.player.avatar?.pulse?.(0.6); attackSfx.blow(); attackSfx.whiz(); };   // the bell squeezes as it blows
    this.lash.onLash = () => this.player.avatar?.pulse?.(0.3);   // and twitches as its tentacles whip out
    this.bubbles.onAttack = this.lash.onAttack = () => this.attacked();   // on-attack (Pocket Vacuum)
    this.bubbles.onWindCharge = k => this.player.avatar?.pulse?.(0.15 + k * 0.55);
    this.bubbles.onWindRelease = () => this.player.avatar?.pulse?.(1);
    this.bubbles.onElementRelease = () => this.player.avatar?.pulse?.(0.75);   // the bell squeezes as an element shot leaves
    this.bubbles.onPrismFire = (dir, big) => { this.player.avatar?.recoil?.(dir, big ? 1.45 : 1); juice.feel(big ? 'hit-big' : 'hit'); juice.punch(dir, big ? -0.7 : -0.35); };   // Light Beam: directional kickback and feel step
    this.bubbles.hoard = () => this.ownedOf('epic') + this.ownedOf('legendary');   // broadside: shots per Epic or Legendary owned
    this.bubbles.onRecoil = (k) => this.player.avatar?.pulse?.(k);   // the bell's recoil on a Metronome volley (bubbles.js)
    this.bubbles.onBroadside = () => { this.player.avatar?.pulse?.(1); juice.feel('hit-big'); juice.fovKick(LOOK.num('feel-fov-dash', 1.6)); sfx.broadside?.(); };
    this.bubbles.onCharged = (C) => { for (const k of C.keys) this.chargeT[k] = 0; this.player.avatar?.pulse?.(1); };   // spent: it builds again from none
    this.elites = new Elites(ctx.scene, ctx.enemies, ctx.fx, ctx.world, ctx.tpc.camera, ctx.apartment);
    this.elites.hpScale = this.stage.eliteHp || 1;
    this.elites.decorSpecs = this.stage.decor || [];   // what only hangs there in this act (the hall clock)
    // the room rearranged for the fight (boss-set.js: act 2's widened tub)
    this.bossSet = new BossSet(ctx.scene, ctx.world, ctx.stage.boss.set);
    // low invisible walls around the boss arena, solid only during the fight
    this.bossWalls = (ctx.stage.boss.walls || []).map((w) => {
      const size = w.max.map((v, i) => v - w.min[i]);
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshBasicMaterial());
      m.position.set(...w.min.map((v, i) => v + size[i] / 2));
      m.visible = false;
      m.updateMatrixWorld();
      ctx.world.addCollider(m);
      // and what you see of it: up only while the fight is (forcefield.js)
      const field = addForceField(ctx.scene, w, { hidden: !ctx.stage.boss.forceField && !LOOK.num('boss-force-field', 0) });   // invisible unless the stage draws it: the camera can stand behind it
      if (field) { showForceField(field, false); m.userData.field = field; }
      return m;
    });
    this.rooms = ctx.plan;
    this.fade = document.createElement('div');
    // z-index 9: over the HUD and the touch controls (8), under the pause menu (10), so a pause while it's up still shows the menu
    this.fade.style.cssText = 'position:fixed;inset:0;background:radial-gradient(#fffbe8,#cfe2ff);opacity:0;pointer-events:none;z-index:9;transition:opacity .5s';
    document.body.appendChild(this.fade);

    // The run owns the jelly's health, slow and knockback, and what kills are worth
    bus.on('damage_taken', ({ targetId, amount, drain, from, contact, touch, body, knock, at, source, unit, exact }) => {
      if (targetId !== PLAYER || this.bossFallen) return;
      if (!exact) amount *= this.hitPower(unit || this.enemies.byId.get(from)?.type || source);       // later acts hit harder (stage files)
      if (this.enemies.striking) { this.enemies.striking.hurt(amount); return; }   // a bug going for a Jelly Mould's jelly: its hit lands there (turrets.js)
      if (this.easy) amount *= EASY.taken;   // Easy mode (easy.js)
      const bug = from != null && this.mods.statusTaken.length ? this.enemies.byId.get(from) : null;
      if (bug && !bug.proxy) for (const T of this.mods.statusTaken) if (this.enemies.statuses[T.status](bug)) amount *= 1 - T.less;   // status-taken
      const beforeBy = this.hurtBy, beforeUnit = this.hurtUnit, beforeTouch = this.hurtTouch;
      this.hurtTouch = !!touch;
      this.hurtBy = source || 'other';
      this.hurtUnit = unit || (from != null ? this.enemies.byId.get(from)?.type : null);
      try {
        if (drain) { if (this.levelSafeT <= 0 && this.safeT <= 0) this.hurt(amount, true); }   // puddles and suction: no i-frames, no flinch (only a level-up's safe moment and cantBeHurt hold them)
        else this.hit(amount, from, contact, knock, at, body ? (from ?? source ?? 'other') : null);
      } finally { this.hurtBy = beforeBy; this.hurtUnit = beforeUnit; this.hurtTouch = beforeTouch; }
    });
    // slow: you swim `strength` slower (0.4 unless it says; an Aerial root's hold is 0.5)
    bus.on('status_applied', ({ targetId, status, duration, strength, unit }) => {
      if (this.enemies.striking) return;   // aimed at a Jelly Mould's jelly, not you
      if (targetId === PLAYER && status === 'slow' && strength == null) this.slowT = Math.max(this.slowT, duration);
      else if (targetId === PLAYER && status === 'slow') {
        this.slowK = this.slowHardT > 0 ? Math.max(this.slowK, strength) : strength;
        this.slowHardT = Math.max(this.slowHardT, duration);
      }
      if (targetId === PLAYER && status === 'slip') this.slipT = Math.max(this.slipT, duration);   // soap underfoot: you slide
      // bleed (a mosquito's bite): `strength` Health a second for `duration` s; every bleed runs on its own, so they stack
      if (targetId === PLAYER && status === 'bleed' && this.phase !== 'dead' && !this.bossFallen) {
        this.bleeds.push({ t: duration, dps: strength ?? 1, unit });
        const P = this.player.position;
        this.fx.number(P.clone().setY(P.y + this.cfg.height * 1.1), 'BLEED', LOOK.color('bleed', '#ff2a4a'), 13);
      }
    });
    bus.on('knockback', ({ targetId, dir, force, launch, tumble, slide }) => {
      if (targetId !== PLAYER || this.enemies.striking) return;
      if (tumble) {   // thrown: no grip for a moment, so the stick can't cancel it; squashed flat in the freeze, then it somersaults off
        this.tumbleT = this.tumbleMax = Math.max(this.tumbleT, tumble); this.thrownAir = true;
        sfx.thrown(tumble);
        this.player.avatar?.thrown?.(LOOK.num('jelly-thrown-squash', 0.45));
      } else if (force > 0) {
        const H = this.cfg.hitPush;
        const hold = slide ?? Math.min(H.slideMax, H.slideBase + force * 0.1);
        if (hold > 0) this.hitSlideT = Math.max(this.hitSlideT, hold);
      }
      this.shovedAt = this.frame; this.hitPush = null;   // an attack that shoves you itself takes the place of the hit's pushback
      const v = this.player.velocity;
      const into = v.x * dir.x + v.z * dir.z;   // clear motion opposing the shove so running into a hit doesn't swallow it
      if (into < 0) v.addScaledVector(dir, -into);
      v.addScaledVector(dir, force);
      if (launch) { v.y = Math.max(v.y, launch); this.player.grounded = false; this.player.held = false; this.player.cut = false; }
    });
    // the score's Bugs cleared (score.js): bugs that came out during the night, and which of those the jelly cleared
    bus.on('enemy_spawned', ({ targetId }) => { if (this.phase === 'explore') { this.bugsOut++; this.outIds.add(targetId); } });
    bus.on('enemy_killed', (k) => { this.touchAt.delete(k.targetId); if (this.outIds.delete(k.targetId) && !k.silent) this.bugsCleared++; if (!k.silent) this.onKill(k); });
    bus.on('damage_dealt', ({ source, amount }) => { this.dealt[source] = (this.dealt[source] || 0) + amount; });   // Health the jelly's sources really took off bugs, Elites and Bosses (enemies.js dealtLog)
    // heal-on-hit (treasures): a chance that your bubble or tentacle hits give back health
    this._procOrigin = new THREE.Vector3();
    bus.on('damage_taken', (d) => {
      if (d.targetId !== PLAYER) this.buff(d.source === 'lightning' ? 'arc' : d.source === 'bubble' || d.source === 'tentacle' ? 'hit' : null);   // stack-buff
      if (d.targetId !== PLAYER && d.feedback?.crit && !d.feedback.sameRoll) {   // (a Glitter splash's one Crit counts once, not once per bug)
        this.buff('crit');
        if (this.mods.luckCrit) { const t = this.enemies.byId.get(d.targetId); if (t) this.gadgets.luck.clover(this.enemies.center(t), t.r); }   // crit-per-luck (Pressed Clover): its leaf on the Crit
        if (this.mods.healOnCrit > 0) {
          const t = this.enemies.byId.get(d.targetId);
          if (t && this.health < this.S.health) this.buffLooks.sip(this.enemies.center(t), this.buffLooks.juice);
          this.heal(this.mods.healOnCrit, false, true, 'heal-on-crit');
        }
      }
      const H = this.mods.healOnHit;
      if (H && d.targetId !== PLAYER && (d.source === 'bubble' || d.source === 'tentacle') && Math.random() < H.chance) {
        const t = this.enemies.byId.get(d.targetId);
        if (t && this.health < this.S.health) this.buffLooks.bite(this.enemies.center(t));
        const was = this.health;
        this.heal(H.health, false, true, 'heal-on-hit');
        if (this.health > was) { const P = this.player.position; this.fx.number(P.clone().setY(P.y + this.cfg.height * 1.6), `+${Math.round((this.health - was) * 10) / 10}`, '#c6ffb0', 14); }
      }
      const hit = d.targetId !== PLAYER && !d.feedback?.tick && !d.feedback?.pass && (d.source === 'bubble' || d.source === 'tentacle' || d.source === 'splash');
      const Bl = this.mods.bleedOnHit;
      if (Bl && hit && Math.random() < Bl.chance) {
        const target = this.enemies.byId.get(d.targetId);
        if (target && !target.dead) { this.lash.bleed(target, 1, { dps: Bl.dmg / Bl.time, time: Bl.time, stacks: Bl.stacks }, this.S.bubbleDamage, 'bleed'); this.buffLooks.cut(this.enemies.center(target), target.r); }
      }
      const Bo = this.mods.bombOnHit;
      if (Bo && hit && this.nth('bomb', Bo.every)) {
        const target = this.enemies.byId.get(d.targetId);
        if (target && !target.dead) this.gadgets.attachBomb(target, this.S.bubbleDamage * Bo.dmg, Bo.fuse, Bo.radius);
        else this.growCount.bomb = Bo.every - 1;   // that hit killed it: the next enemy hit gets the bomb
      }
      const Mi = this.mods.missileOnHit;
      if (Mi && hit && this.nth('missile', Mi.every)) {
        const P = this.player.position;
        this._procOrigin.set(P.x, P.y + this.cfg.height * 0.45, P.z);
        if (this.gadgets.launchRocket(this._procOrigin, this.player.facing, this.S.bubbleDamage * Mi.dmg, Mi.speed, Mi.turn, Mi.life)) this.player.avatar?.pulse?.(0.18);   // the bell kicks as it goes
      }
    });
    const flashOn = ({ pos, feedback }) => {   // idle-flash (Camera Flash): your next hit once it is full, on a bug, an Elite or the Boss
      if (this.flashFull && feedback && !feedback.tick && !feedback.pass && ['bubble', 'tentacle', 'splash'].includes(feedback.dealtBy)) { this.flashAt = pos.clone(); this.flashT = 0; this.flashFull = false; }
    };
    bus.on('enemy_hit', flashOn); bus.on('elite_hit', flashOn);
    bus.on('elite_defeated', ({ elite }) => this.eliteDefeated(elite));
    bus.on('splash_kill', ({ kills }) => { this.buff('splash-kill'); this.wish(kills); });
    bus.on('vent_ride', () => { this.ventHintSeen(); sfx.ventGust(); juice.feel('vent'); juice.fovKick(LOOK.num('feel-fov-vent', 2.2)); });   // (the vent's own gust is vent-air.js's)
    bus.on('elder_touched', ({ much }) => { sfx.elderTouch(much); juice.feel('vent'); });
    this.player.onAirJump=()=>{bus.emit('moment','jump');this.gadgets.looks.spring(this.player.position);this.gadgets.looks.arc(this.player.position,.035);sfx.gadgetSpring();};
    // a jump's takeoff: a pop of droplets under the bell and a bloop (no floor ring: those are for Warnings and area reach)
    this.player.onJump = () => {
      const P = this.player.position, r = this.cfg.radius, c = LOOK.color('jump-splash', '#cfefff');
      this.fx.burst(_drop.set(P.x, P.y + r * 0.3, P.z), [c, '#ffffff'], 5, r * 0.09, 0.22, P.y);
      sfx.jump(true);
      bus.emit('moment', 'jump');
      this.dress.skip();   // a jump skips the stage door's warm-up
      this.firstRun.jumpDone = true;   // a first run: it found jumping on its own (first-run.js)
      this.wake.ignite();   // wake (Bioluminescent Wake): a jump off the ground sets the trail off
    };
    this.player.onLand = (drop) => {
      if (this.thrownAir) {   // a throw comes down: a bounce, a puff and a scuff where it lands (then it skids, still tumbling)
        this.thrownAir = false;
        const P = this.player.position;
        this.player.avatar?.land(1.2);
        sfx.thrownLand();
        this.fx.puff(_drop.set(P.x, P.y + 0.01, P.z), 0xb8a890, this.cfg.radius * 2.2, 0.4, 0.5);
        if (!this.fx.landing) this.fx.splat(_drop, null, this.cfg.radius * 1.4, 'dust');
      }
      // the landing: a splash mark and droplets, bigger and louder the further it fell (not a step down)
      if (drop > LOOK.num('land-splash-from', 0.04)) {
        const P = this.player.position, r = this.cfg.radius, k = Math.min(1, drop / 0.3), c = LOOK.color('jump-splash', '#cfefff');
        if (this.fx.landing) this.fx.landing.land(P, k, r);
        else {
          this.fx.splat(_drop.set(P.x, P.y, P.z), c, fitMark(this.world, _drop, r * (0.8 + 0.8 * k)), 'splash');   // not hanging past the edge of what it landed on
          this.fx.burst(_drop.set(P.x, P.y + r * 0.2, P.z), [c, '#ffffff', '#9fd8ff'], Math.round(4 + 8 * k), r * 0.1, 0.18 + 0.2 * k, P.y);
        }
        sfx.land(k, soundOf(this.player.groundMesh));
        bus.emit('land', { pos: P, drop, mesh: this.player.groundMesh });   // presentation only: soft things give (ambient.js)
      }
      const M = this.mods;
      const L = M.landingShockwave;
      if (L && drop > L.drop) this.shockwave(this.player.position.clone(), L.radius, this.power * L.dmg, 0xffffff, L.push);
      const LB = M.landingBurn;
      if (LB && drop > LB.drop) this.burnDraft(LB, M.element.fire);
      const W = M.landHeal, cd = M.cooldownScale ?? 1;   // land-heal (Whale Bath Toy): a landing spouts water and gives Health back
      if (W && drop > 0.04 && this.t - this.spoutAt >= W.every * cd) {
        const P = this.player.position;
        this.spoutAt = this.t; const healed = this.heal(W.health, false, true, 'land-heal');
        this.gadgets.looks.spout(P.clone(), this.cfg.radius); sfx.whaleSpout(); this.player.avatar?.pulse(0.5);
        this.fx.number(P.clone().setY(P.y + this.cfg.height), `+${healed} Health`, '#c6ffb0', 14);
      }
    };
    this.player.onFall = (from, to) => this.stomp(from, to);   // stomp (Pogo Stick): a fall onto a bug bounces instead of landing
    // a little wake of bubbles behind each stroke of the bell
    this.player.onStroke = () => {
      const P = this.player.position, f = this.player.facing;
      this.fx.puff(new THREE.Vector3(P.x - Math.sin(f) * this.cfg.radius * 1.4, P.y + this.cfg.height * 0.45, P.z - Math.cos(f) * this.cfg.radius * 1.4), 0xdff4ff, 0.008, 0.3);
    };
    this.carry = ctx.carry || null;   // a later act: what the run brought from the act before (stages.js)
    this.start();
  }

  // dash (Moon Jelly): a burst of speed; with dmg, the bugs you surge through are stung once and shoved aside.
  // One without dmg (Second Wind) keeps its own time and speed, so a surge never cuts it short: the two add up
  dash(k, time, ef) {
    if (ef?.dmg) { this.dashK = k; this.dashT = time; this.dashEf = ef; this.dashHit = new Set(); this.player.avatar?.pulse(0.3); }
    else { this.rushK = k; this.rushT = time; }
    juice.fovKick(LOOK.num('feel-fov-dash', 1.6));
    sfx.dash();
  }
  get dashing() { return this.dashT > 0 || this.rushT > 0; }
  surgeThrough() {
    const P = this.player.position, D = this.dashEf, f = this.player.facing, side = _near.set(Math.cos(f), 0, -Math.sin(f));
    this.fx.puff(P.clone().setY(P.y + this.cfg.height * 0.4), new THREE.Color(LOOK.color('moon-surge', '#dff4ff')).getHex(), 0.012, 0.35);
    for (const e of this.gadgets.near(P, D.reach + this.cfg.radius)) {
      if (this.dashHit.has(e)) continue;
      this.dashHit.add(e);
      bus.emit('damage_taken', { targetId: e.id, amount: this.power * D.dmg, color: '#dff4ff', source: 'surge' });
      if (D.push) { const away = e.pos.clone().sub(P).setY(0), s = Math.sign(away.dot(side)) || 1; bus.emit('knockback', { targetId: e.id, dir: side.clone().multiplyScalar(s), force: D.push }); }
      this.fx.impact(this.enemies.center(e), 0xdff4ff, 0.012, 6);
    }
  }

  // ------------------------------------------------------------ setup
  start() {
    this.evolutionReveal.cancel();
    this.victory.cancel();
    this.driedOut.cancel();
    const s = this.stage;
    // a later act reloaded part way through (keepProgress), or come through its stage door: it picks
    // up where it was, once. Only in the scene it was kept in: a run kept in act 4 before it had a
    // night (no scene) was in the arena, so its room starts the act afresh from the act's carry.
    const mid = this.carry?.mid, M = (!this.resumed && mid && (mid.scene ?? (s.stageDoor ? 2 : 1)) === (s.scene || 1) && mid) || null;
    if (M) this.resumed = true;
    else if (this.carry?.act1) this.carry = null;   // act 1 picked up once (keepProgress): its Try again or Main menu is a new run
    const beaten = new Set((M?.eliteLog || []).map(([kind]) => kind));
    // the Deep End's Pressures (depth.js): read once as the run begins, then carried with it; Depth 0 is {}
    this.pressures = this.carry ? cleanSet(this.carry.pressures) : runPressures(this.carry?.jelly || startingJelly(), { easy: easyChosen(), firstRun: FirstRun.forStage(s).active });
    this.depth = depthOf(this.pressures);   // the run's Depth: its score and Pearls are worth depthBonus(depth) (score.js)
    this.depthPearls = 0;             // the fraction of a Pearl the Depth bonus has carried to the next award
    this.deepWin = null;              // what a full win changed in the Deep End (depth.js deepWin), for the end screen
    this.pressureMods = compileMods(new Set(), [], [], null, this.pressures);   // what they do alone: read before the run's own mods exist (this act's Elites and first Nests)
    this.elites.hpScale = (s.eliteHp || 1) * this.pressureMods.eliteHealth;   // elite-health
    this.duel = null;                 // dev: one on one with a single enemy (startDuel)
    calm();                           // a balloon's deep sound doesn't outlast the run
    this.enemies.clear();
    this.elites?.start((this.stage.elites || []).filter((s) => !isRemoved('elite', s.kind) && !beaten.has(s.kind)), (this.stage.elites || []).filter((s) => beaten.has(s.kind)));   // an elite the dev editor removed doesn't spawn (duels, which pick one on purpose, still can)
    // the act's wasp nests hang from the start, or from `nests.from` seconds in (spawnWaves)
    this.nestsAt = this.stage.nests?.from > 0 ? this.stage.nests.from : null;
    if (this.nestsAt == null) this.spawnNests(); else this.nestSpots(this.stage.nests);   // (looked for now, not in play)
    this.roomTreasures?.forEach((t) => t.hide());
    if (this.blight) { this.blight.hide(); this.elites.props = [this.blight]; } this.blightsOut = 0; this.blightRest = 0;   // how many have stood this act; not before this (run time) does the next one
    this.treasureTimesLeft = [...(this.stage.treasures?.at || [])];   // seconds into the night each scheduled treasure appears
    this.bonusTreasureAt = new Set();                                  // which of those a Wind-Up Key added (they don't bring more)
    this.lastTreasureSpot = null;
    this.unsow();
    this.recentTreasureSpots = [];   // the last few spots, so each one turns up somewhere new
    this.treasureLine = null;        // the last scheduled Treasure's line while it's unread: { chest, label, unread, covered } (treasureLineBack)
    this.xpDrops.clear();
    this.xpChain = this.xpChainT = this.xpFeedbackT = 0;
    this.hud.resetXp();
    this.crumbs?.clear(); for (const k in this.left || {}) this.left[k].clear();
    this.fx.clear();
    this.lash.reset();
    this.shield.reset();
    this.mirage.reset();
    this.fireTrail.reset();
    this.tether.reset();
    this.wake.reset();
    this.turrets.reset();
    juice.reset();
    this.bubbles.reset();
    this.gadgets.reset();
    this.boss?.dispose();
    this.boss = null;
    this.stage.boss?.leave?.();       // (what the Boss's arrival did to the land goes back before the jelly is put down on it: farbell-tide.js)
    this.traversal.bossMode = false;
    this.bossWalls.forEach((m) => { m.visible = false; if (m.userData.field) showForceField(m.userData.field, false); });
    this.bossSet.apply(false);
    this.hud.setBoss(null);
    this.hud.setElite(null);
    this.hud.resetHealth(); this.healthPulse = false;
    this.ui.close();
    this.fade.style.opacity = 0;

    this.phase = 'explore';
    this.doorOpen = false;            // a two-scene act's stage door (openStageDoor)
    this.doorWarming = false;         // time's up: the door's few beats of flare before it opens (concert-dressing.js)
    this.thumbs = new Thumbs(() => this.onFirstMove?.());   // the first minute's input (thumbs.js)
    this.t = 0; this.hurtAt = 0; this.spoutAt = -1e9;
    this.hitPush = null; this.frame = 0; this.shovedAt = -1;
    this.touchAt = new Map();         // body touches: when each bug (or the Boss) may next hurt by touch (hit, cfg.touchGap)
    this.startPicked = false;         // the run's opening tip is shown on its first frame
    this.opened = false;              // an act of the new world has begun its opening (main.js beginOpening)
    this.hint = null; this.hintT = 0; this.hintAfter = null;
    this.ventHinted = true; try { this.ventHinted = !!localStorage.getItem(VENT_HINT_KEY); } catch {}
    this.tools = false;               // the dev tools had a hand in it (devRun)
    this.dev = !!this.stage.test && !this.wildRun;   // a dev mode's run (1 on 1, fight the boss) or a visit to a new world's act by its own address: never a first run, never counts as played
    this.easy = this.carry ? !!this.carry.easy : easyChosen();   // Easy mode (easy.js): fixed for the whole run
    this.easyPearls = 0;
    this.jelly = this.carry?.jelly || startingJelly();   // the jelly type (content/jellies.kdl): Normal for a first run, else the pick (pick-screen.js)
    this.stats = jellyStats(this.jelly);
    this.attack = jellyAttack(this.jelly);   // { kind, hit }: the one attack it fires
    wantPacks(`act ${nightOf(this.stage)}`, `jelly ${this.jelly}`, ...(this.stage.elites || []).map((e) => `elite ${e.kind}`), ...(this.stage.boss?.kind ? [`boss ${this.stage.boss.kind}`] : []), ...(CONTENT.world ? ['world wild'] : []));   // the sound packs this run plays (sfx.js; downloads once sound is on)
    this.typeAdorn = this.attack && CONTENT.jellies[this.jelly].adorn ? [CONTENT.jellies[this.jelly].adorn] : [];   // the type's look (adornments.js)
    this.firstRun = FirstRun.forStage(this.stage);   // a player's first run (first-run.js)
    this.level = 1;
    this.xp = 0;
    this.xpFrac = 0;   // the part of a kill's XP not yet paid (kills pay whole XP)
    this.purse = 0;
    this.health = this.stats.health;
    this.owned = new Owned();
    this.kills = 0;
    this.featKills = 0;               // of those, already added to the lifetime totals (cosmetics.js)
    this.elitesBeaten = 0;            // high-ground elites beaten (score)
    this.bugsOut = 0; this.bugsCleared = 0; this.outIds = new Set();   // this act's night bugs, and the ones cleared (score)
    this.taken = 0;                   // Health lost (after Shield) until the boss falls (score: Clean play)
    this.bossTime = null;             // how long this act's boss fight took (score: Boss pace)
    this.bossStartT = null;
    this.bossWon = false;
    this.bossDeadT = false;           // a death left over from a restarted run would keep this boss from ending
    this.bossXpLeft = 0;              // the Boss's XP not dropped yet (bossFell, bossXp)
    this.movedOn = false;             // the next act is the one kept (actComplete): nothing of this one is any more
    this.winPick = null;              // the Boss is beaten, and this is on screen (keepProgress): { step: 'gift' | 'upgrade' | 'done', ids }
    this.banked = null;               // the run is over and what it leaves is kept (bankRun): { best }
    this.owedWin = null;              // a reload after the Boss fell: the win as it was kept, gone on with once in play (backToWin)
    this.collectAll = false;
    this.runId = (this.runId || 0) + 1;    // delayed steps (later()) belong to this run only
    if (this.fadeLook != null && this.fade) this.fade.style.background = this.fadeLook;   // (a Boss intro cut short leaves its own fade colour)
    this.pendingLevels = 0;
    this.wishedIn = null;               // wish: the act its free level-up was used in
    this.choosingCard = false;        // a level-up's cards are open (keepProgress)
    this.owedCards = [];              // cards a reload owes, offered before any new roll
    this.treasureOnOffer = null;      // a chest's Treasure pick on screen (keepProgress): { title, sub, source, bonus, spun, more, ids }
    this.treasureMore = 0;            // Store Coupon picks still to come after the one being dealt
    this.upgradeOnOffer = null;       // the run's first Attack upgrade pick on screen (keepProgress): its ids
    this.owedUpgrade = null;          // that pick, owed by a reload of act 1: the same upgrades come back
    this.owedTreasure = null;         // that pick, owed by a reload: the same Treasures come back
    this.levelSafeT = 0;              // what's left of the safe moment after a level-up pick (cfg.levelSafe): no drains either, and the shell shows
    this.iFrames = 0; this.grace = 0; this.graceFrom = null; this.touchTook = 0;   // grace: the part of iFrames a plain hit left (hit)
    this.safeT = 0;                   // what's left of a "You can't be hurt" (cantBeHurt): no hit, touch or damage over time
    this.stompChain = 0;              // stomp (Pogo Stick): stomps in a row since the jelly last touched the ground
    this.burningNear = 0;             // per of="burning-nearby" (Fuel): counted only while a run has it, so a new run starts at none
    this.slowT = 0;
    this.slowHardT = this.slowK = 0;    // a slow with its own strength
    this.slipT = 0; this.tumbleT = 0; this.tumbleMax = 0; this.thrownAir = false; this.hitSlideT = 0;
    this.bleeds = [];                 // bleeds running on the jelly (status 'bleed'): { t, dps }
    this.bleedDripT = 0;
    this.stillT = 0;
    this.chargeT = {};                // charged-shot: seconds each one's condition has been held
    this.charged = { chain: 0, strike: 0, dmg: 1, keys: [] };   // what the next lightning shot spends
    this.dashT = 0; this.dashK = 0;  // dash: a burst of speed (Moon Jelly)
    this.rushT = 0; this.rushK = 0;  // and one that hits nothing (Second Wind)
    this.wallSpringAt = 0; this.wallSpeedT = 0; this.wallSpeedK = 0;   // wall-spring (Doorstop): ready again at, and its speed burst
    this.hotHandT = 0;                // Hot Hand (a Wanted kill): seconds left
    this.flashT = 0; this.flashFull = false; this.flashAt = null;   // idle-flash (Camera Flash): seconds charged, and whether it has rung full
    this.polypT = 0;                  // rebirth: seconds left as a polyp (Immortal Jelly)
    this.rebornThisAct = false;       // rebirth is once an act: a later act starts fresh
    this.onceUsed = new Set();        // when-hit once-per-act: the ones that have gone off this act (a later act starts fresh)
    this.reborn = false;              // rebirth has saved you at least once this run (no-regen revived=#true)
    this.rerolls = 1;                 // level-up card rerolls: one an act, a later act starts fresh
    this.actBonus = {};               // stats raised for this act only (spin-option gamble's loss, on-treasure-stats): a later act starts fresh
    this.treasureSaved = false;       // treasure-save is once an act
    this.luckySaved = false;          // lucky-save is once an act
    this.catWalked = false;           // card-choices -1 (Black Cat): its cat has walked the empty card slot (ui.levelUp)
    this.devCalm = false; this.devGod = false;   // dev test kit (test-kit.js): no waves, can't die
    this.player.avatar?.root.scale.setScalar(drawScale());
    this.squeakCd = []; this.hurtCd = {}; this.ink = null;
    this.mirrorUntil = 0;
    this.answer = null;               // reflect: what goes back next frame (hit)
    this.reflectAt = 0;               // when a reflect treasure is ready again (seconds into the night)
    this.saved = false;               // the run's one death-save is spent
    this.grown = {}; this.growCount = {}; this.growTotal = {}; this.buffs = {};
    this.chestsOpened = 0;            // treasure chests opened this run (every 3rd offers an Element upgrade)
    this.actTreasuresOpened = 0;      // first-treasure-bonus (Store Coupon): resets each act
    this.eliteJumpT = 0;              // elite-jump (Gold Medal): seconds of extra mid-air jump left
    this.evolved = [];                // evolutions taken (content/evolutions.kdl): one per act's boss, or with jelly types any number from the Legendary pick
    this.upgrades = [];               // Attack upgrades taken (content/upgrades.kdl), one after each of the first three bosses
    this.lost = {};                   // Health lost this act, by what took it (recordRun)
    this.walked = 0; this.wakeWalked = 0; this.walkFrom = null;   // distance-xp (Pedometer): metres swum toward the next XP, and from where
    this.eliteLog = [];
    this.pickupLog = [];
    this.offerLog = [];               // each Treasure, Legendary and Attack upgrade pick shown: [kind, seconds, [ids], picked id] (recordRun; balance facts)
    this.cardLog = [];                // each level-up: [seconds, [stat-rarity shown], stat-rarity picked, rerolls spent on it]
    this.healed = {}; this.overheal = {}; this.prevented = {}; this.shieldRefilled = 0;   // run log: Health restored, Health a full bar wasted, damage that never landed (by source), Shield recharged
    this.dealt = {};                  // damage the jelly's sources dealt this act, by source (what really came off their Health: after marks and bonuses, not the overkill)
    this.bossDoor = null;             // the jelly's level and stats as the Boss fight begins
    this.treasuresObtained = 0;
    this.killedBy = null;
    this.logStarted = false;
    this.logFinal = null;
    this.logRevision = 0;
    this.logSnapshot = null;
    this.logId = this.carry?.logId || (crypto.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).toLowerCase();   // one run across its acts, in the run log
    this.newFinds = [];               // first-ever finds this run, for the end screen (collection.js)
    this.fightLine = null;            // the Encore's line for the win screen (encore.js fightLine)
    this.pearls = 0;                  // Pearls this run has earned (cosmetics.js), already in the bank
    this.awardsBefore = unlockedAwards();   // golden awards held when the run began: the end screen names the new ones
    this.openedBefore = opened();     // and the new world's looks already for sale (cosmetics.js LIGHT)
    seenJellies();                    // an older save's open types count as met before this run can open one (jelly-types.js)
    this.typesBefore = openTypes();   // jelly types open when the run began (jelly-types.js): the end screen names the new ones
    this.bossHurt = false;            // lost Health in this act's boss fight (the Diamond tiara asks for a fight without)
    // a later act: the run carries on from the act before (main.js gives it: stages.js), or from
    // where this act stood when the page went (its level, Treasures, stats as they were then)
    const C = M ? { ...this.carry, ...M.now } : this.carry;
    this.challenges = newChallenges(this.act, C?.challenges);
    this.selves = [...(C?.selves || [])];   // how each past self was left in the Boss fights so far, this run: 'whole', 'used' or 'broken' (a new world's Boss says, `leaves`; the Farbell reads it)
    this.challenges.light = !!this.wild;
    if (balanceChanges().length || Object.keys(loadLayout(s.id)).length) this.disqualifyChallenges();
    this.newAchievements = [];
    this.scheduledTreasureSlots = Object.fromEntries((s.treasures?.at || []).map((at, i) => [at, i]));
    if (C) {
      this.stats = { ...BASE_STATS, ...C.stats };
      this.level = C.level; this.xp = C.xp; this.purse = C.purse;
      // a Treasure an older save names that the game no longer has (or, with jelly types, has retired) is dropped
      for (const [id, n] of C.owned) { const t = TREASURES.find((x) => x.id === id); if (t && !t.retired) for (let k = 0; k < Math.min(n, t.levels.length); k++) this.owned.add(id); }   // (never past its top level)
      this.grown = { ...C.grown }; this.growCount = { ...C.growCount }; this.growTotal = { ...C.growTotal };
      this.chestsOpened = C.chestsOpened || 0;
      this.evolved = (C.evolved || []).filter((id) => EVOLUTIONS.some((e) => e.id === id));
      this.upgrades = (C.upgrades || []).filter((id) => CONTENT.upgrades.some((u) => u.id === id));
      this.newFinds = [...(C.newFinds || [])];
      this.pearls = C.pearls || 0;
      if (C.awardsBefore) this.awardsBefore = C.awardsBefore;
      if (C.openedBefore) this.openedBefore = C.openedBefore;
      if (C.typesBefore) this.typesBefore = C.typesBefore;
      this.saved = !!C.saved;
      this.reborn = !!C.reborn;
      this.health = this.S.health;   // with what its evolution and treasures add
      this.rerolls += this.mods.extraRerolls;   // extra-rerolls (Cassette Tape), treasure-reroll (Receipt): more each act (a reload keeps what was left: resumeAct)
      this.startPicked = !this.wild || !!M;   // you already have your treasures (walking into an act of the new world still has its opening: main.js beginOpening)
    } else if (this.attack && CONTENT.jellies[this.jelly].start) this.owned.add(CONTENT.jellies[this.jelly].start);   // start-treasure= (the Summoner Jelly's Jelly Mould): owned from the start, not found
    this.rerolls = Math.max(0, this.rerolls - this.mods.fewerRerolls);   // fewer-rerolls (a Pressure); a reload's own count comes back in resumeAct
    this.spawnAcc = 0; this.arrived = 0; this.wallAfter = 0;
    this.exits?.trails.clear();
    this.bursts = [];
    this.nightT = 0;

    const start = new THREE.Vector3(...s.start);
    this.world.focus(start, 1);
    this.player.spawn(start);
    this.player.snapToGround();
    this.tpc.endFight();
    if (s.face != null) { this.player.facing = s.face; this.tpc.yaw = s.face + Math.PI; }   // a start that faces the room
    this.tpc.snapTo(this.player.position);

    // Only open, easy-to-reach treasure spots (the apartment is static, so check once)
    this.sunrise.start(s);
    this.bpm = SONGS[s.music]?.bpm || 120; this.beat = 0;   // the act's song's tempo, and the run's own count of its beats
    this.dress.start(s);
    if (!this.spots) {
      this.spots = [];
      this.spotRejects = [];
      for (const sp of s.spots) {
        const r = this.openSpot(sp.at);
        if (!r.ok) { this.spotRejects.push(`${sp.label}: ${r.why}`); continue; }
        const moved = this.offLanding(sp, r.y), spot = this.blight && moved ? this.levelSpot(moved) : moved;
        if (spot) this.spots.push(spot); else if (moved) this.spotRejects.push(`${sp.label}: too uneven for a Blight`);
        else this.spotRejects.push(`${sp.label}: on a vent landing`);
      }
      if (!this.spots.length) this.spots = s.spots.map((sp) => ({ ...sp, y: sp.at[1] }));
    }
    this.setNight(s.clock[0]);
    this.adorn.update(0, this);       // reset evolution visuals even when the main menu pauses the run
    this.shield.update(0);            // a later act starts with its Shield full
    if (M) { this.resumeAct(M); s.regrow?.(beaten); }
    this.logResumed = !!M;
    this.keepT = 1;
    if (devSession()) this.devRun();  // a tab with the dev tools unlocked never plays a run that counts
    if (this.wild && !this.dev) reach(pageWorld());   // (deaths.js)
    this.refreshHud();
  }

  // Where a later act stands, kept every second and as the page goes (main.js), so a reload or a
  // phone dropping the page comes back to the same act clock, Health, kills, Treasures and chests
  // waiting: refreshing can't buy a fresh act. What's kept is only the run's own numbers; the bugs
  // around you, an Elite or boss fight under way and XP on the floor start over. Act 1 has
  // Act 1 keeps itself on the device the same way (the title then offers Continue act 1), once the run is under way;
  // a guided first run there keeps nothing until its Boss falls. A dev run keeps nothing.
  // A beaten Boss stays beaten: the picks after it are kept as they were dealt, until the next act is (actComplete).
  // The new world's runs are kept too, in their own place, from its first act on.
  keepProgress() {
    if (this.dev || this.duel || this.movedOn || (this.bossWon ? !this.nextAct || this.phase === 'dead' : !['explore', 'intro', 'boss'].includes(this.phase))) return;
    if (this.wildRun) {
      if (!this.startPicked) return;
      const { mid, ...C } = this.carry || { ...this.carryOver(), score: 0, act1: true };
      keepWild(this.seed, { ...C, mid: this.progress() });
      return;
    }
    if (!this.carry) {
      if (this.stage.id === 1 && (this.bossWon || (this.logStarted && !this.firstRun.active))) keepRun(1, { ...this.carryOver(), score: 0, act1: true, mid: this.progress() });   // score 0: no earlier acts
      return;
    }
    const { mid, ...C } = this.carry;
    keepAct({ ...C, mid: this.progress() });
  }
  // A REAL NEW WORLD RUN: one that began in the jungle and came here through the acts before (its carry says so: `light`), with no Dev tools. Not one: a
  // later act opened by its own address (?shore=1: nothing carried), a Boss or 1 on 1 fight, a tab with the Dev tools open.
  // (`dev` is false for it and true for the others, so what a run may save asks `dev`, in either world; ask this only for what is the new world's alone)
  get wildRun() { return !!this.wild && !this.tools && !this.duel && (this.wild === 1 || !!this.carry?.light); }
  // the run is over, or moves into its last fight's ending: what was kept of it goes (never another run's)
  forget() { if (this.dev) return; if (this.wild) forgetWild(); else forgetRun(); }
  // which act of the new world this is, 1 to 4 (0: the apartment); the act a player is told they're in; and the one after it
  // ({ id, subtitle }), if there is one
  get wild() { return this.stage.test ? wildAct() : 0; }
  get act() { return this.wild || this.stage.id; }
  // a scene of the new world that plays itself: a Boss coming for you, its going, and your own death or win (main.js: the controls fade away)
  get inScene() { return !!this.wild && (this.phase === 'intro' || this.phase === 'dead' || this.phase === 'won' || (this.phase === 'boss' && this.bossDeadT)); }
  get say() { return wordsOf(this.wild); }   // its words at the run's turns (world-words.js)
  get nextAct() { const w = this.wild && WORLDS[this.wild]; return this.wild ? w && { id: this.wild + 1, subtitle: w.place, world: w.id } : STAGES[this.stage.id]; }
  // where the act stands now (keepProgress, throughStageDoor), as resumeAct reads it back
  progress() {
    return {
      scene: this.stage.scene || 1, now: this.carryOver(), t: this.t, health: this.health, shield: this.shield.hp, polypT: this.polypT, rebornThisAct: this.rebornThisAct, onceUsed: [...this.onceUsed], wishedIn: this.wishedIn, actTreasuresOpened: this.actTreasuresOpened, actBonus: this.actBonus, treasureSaved: this.treasureSaved, luckySaved: this.luckySaved,
      levels: this.pendingLevels + (this.choosingCard ? 1 : 0), cards: this.choosingCard ? this.cardsOnOffer : null, treasure: this.treasureOnOffer, upgrade: this.upgradeOnOffer, rerolls: this.rerolls, bleeds: this.bleeds,
      kills: this.kills, elitesBeaten: this.elitesBeaten, bossHurt: this.bossHurt, bugsOut: this.bugsOut, bugsCleared: this.bugsCleared, taken: this.taken,
      lost: this.lost, eliteLog: this.eliteLog, pickupLog: this.pickupLog, offerLog: this.offerLog, cardLog: this.cardLog, dealt: this.dealt, healed: this.healed, overheal: this.overheal, prevented: this.prevented, shieldRefilled: this.shieldRefilled, bossDoor: this.bossDoor, treasuresObtained: this.treasuresObtained,
      treasureTimesLeft: this.treasureTimesLeft, bonusTreasureAt: [...this.bonusTreasureAt], recentTreasureSpots: this.recentTreasureSpots,
      blight: this.blight?.kept() || null, blightsOut: this.blightsOut, blightRest: this.blightRest,
      achieved: this.newAchievements,
      won: this.bossWon ? this.owedWin || { ...this.winPick, time: this.bossTime, xp: this.bossXpLeft + this.xpDrops.list.reduce((n, d) => n + d.value, 0) } : null,   // xp: what hadn't reached you yet
      chests: this.roomTreasures.filter((c) => c.active)   // one still opening comes back shut: its pick wasn't dealt yet
        .map((c) => ({ at: c.pos.toArray(), facing: c.chest.rotation.y, stay: c.timed ? c.stay : null, left: c.timed ? c.left : null, slot: c.scheduledSlot, freed: c.freed,
          line: c === this.treasureLine?.chest ? { label: this.treasureLine.label, unread: this.treasureLine.unread } : null })),   // its line, unread: back after the reload
    };
  }

  resumeAct(M) {
    this.t = M.t;
    Object.assign(this, {
      kills: M.kills, featKills: M.kills, elitesBeaten: M.elitesBeaten, bossHurt: !!M.bossHurt, bugsOut: M.bugsOut || 0, bugsCleared: M.bugsCleared || 0, taken: M.taken || 0,
      lost: M.lost || {}, eliteLog: M.eliteLog || [], pickupLog: M.pickupLog || [], offerLog: M.offerLog || [], cardLog: M.cardLog || [], dealt: M.dealt || {}, healed: M.healed || {}, overheal: M.overheal || {}, prevented: M.prevented || {}, shieldRefilled: M.shieldRefilled || 0, bossDoor: M.bossDoor || null, treasuresObtained: M.treasuresObtained || 0,
      pendingLevels: M.levels || 0, rerolls: M.rerolls ?? 1, bleeds: M.bleeds || [], polypT: M.polypT || 0, rebornThisAct: !!M.rebornThisAct, onceUsed: new Set(M.onceUsed || []), wishedIn: M.wishedIn ?? null, actTreasuresOpened: M.actTreasuresOpened || 0,
      actBonus: { ...M.actBonus }, treasureSaved: !!M.treasureSaved, luckySaved: !!M.luckySaved,
      treasureTimesLeft: M.treasureTimesLeft || [], bonusTreasureAt: new Set(M.bonusTreasureAt || []), recentTreasureSpots: M.recentTreasureSpots || [],
    });
    if (M.recentTreasureSpots?.length) { this.firstRun.takeGift(); this.firstRun.treasureAppeared(); }   // a first run's gift came before the reload: no second one, and the minimap stays
    this.newAchievements = M.achieved || [];
    this.owedTreasure = M.treasure || null;
    this.owedUpgrade = M.upgrade || null;
    if (M.cards) this.owedCards = [M.cards.map((c) => ({ ...c, rarity: RARITY.find((r) => r.id === c.rarity?.id) || RARITY[0] }))];
    this.health = Math.min(this.S.health, M.health);
    this.shield.max = this.S.shield;
    this.shield.hp = Math.min(this.shield.max, M.shield || 0);
    this.blight?.restore(M.blight); this.blightsOut = M.blightsOut || 0; this.blightRest = M.blightRest || 0;
    for (const c of M.chests || []) {
      const t = this.placeTreasure(new THREE.Vector3(...c.at), c.stay ?? Infinity, c.facing);
      if (c.stay != null) t.left = c.left;
      t.scheduledSlot = c.slot ?? null; t.freed = !!c.freed;
      if (c.line) this.treasureLine = { chest: t, ...c.line, covered: true };
    }
    this.setNight(this.stage.clock[0] + (this.stage.clock[1] - this.stage.clock[0]) * this.night);
    if (M.won) { this.owedWin = M.won; this.bossWon = this.bossDeadT = true; this.bossTime = M.won.time; this.phase = 'boss'; this.movedOn = M.won.step === 'done'; }
  }

  // Back after a reload with the Boss beaten: the XP that was still on its way, then the picks from where they stood
  backToWin() {
    const { step, ids, xp } = this.owedWin;
    this.owedWin = null;
    this.winPick = step ? { step, ids } : null;
    this.bossXpLeft = xp;
    this.bossXp();
    this.metamorph();
  }

  get paused() { return this.ui.open; }
  // how hard treasures that attack on their own hit: scales with bubble damage
  // Your stats as they stand: the starting values plus level-up cards (this.stats) plus what
  // your treasures add (stat words). One object, refilled on each read: no garbage per frame.
  get S() {
    const S = (this._S ||= {}), add = this.mods.stats.add, pct = this.mods.stats.pct, base = this.baseStats;
    const grown = this.grown || {}, act = this.actBonus || {};
    let dmgPct = pct.bubbleDamage || 0;
    for (const k in this.stats) S[k] = this.stats[k] + (add[k] || 0) + (grown[k] || 0) + (act[k] || 0) + (k === 'bubbleDamage' ? 0 : base[k] * (pct[k] || 0) / 100);
    // while: conditionals, true right now or not (the jelly in the air, or low on Health)
    const whiles = this.mods.whiles;
    if (whiles.length) {
      const P = this.player, air = !P.grounded && !P.climbing, rooted = this.stillT >= ROOTED;
      for (const c of whiles) if (c.when === 'airborne' ? air : c.when === 'rooted' ? rooted : c.when === 'moving' ? P.fullSpeed : c.when === 'lit' ? this.gadgets.lit : c.when === 'unhurt' ? this.t - (this.hurtAt ?? 0) >= UNHURT : c.when === 'wet' ? this.gadgets.house.wetNow : !this.mods.shield.fromHealth && this.health < S.health * c.under) {   // (under Pot Lid 1 of 1 Health is full Health: never low)
        if (c.stat === 'bubbleDamage' && c.percent) dmgPct += c.amount;
        else S[c.stat] += c.percent ? base[c.stat] * c.amount / 100 : c.amount;
      }
    }
    // stack-buff: what each one's live stacks add
    for (const b of this.mods.buffs) {
      const n = this.buffs?.[b.key]?.n;
      if (!n) continue;
      if (b.stat === 'bubbleDamage' && b.percent) dmgPct += n * b.amount;
      else S[b.stat] += n * (b.percent ? base[b.stat] * b.amount / 100 : b.amount);
    }
    // per: converters read the stats above (not each other's results), so the order doesn't matter
    const per = this.mods.per;
    if (per.length) {
      const was = (this._perAt ||= {}); was.health = S.health; was.moveSpeed = S.moveSpeed;
      for (const c of per) {
        const v = Math.min(c.most ?? Infinity, this.perSource(c.of, was) / c.every) * c.amount;
        if (c.stat === 'bubbleDamage' && c.percent) dmgPct += v;
        else S[c.stat] += v * (c.percent ? base[c.stat] / 100 : 1);
      }
    }
    for (const k in this.mods.stats.times) S[k] *= this.mods.stats.times[k];   // a Range cost comes off what you have now, so it never reaches 0
    if (dmgPct) S.bubbleDamage = Math.max(0, S.bubbleDamage * (1 + dmgPct / 100));
    S.bubbles = Math.max(1, Math.min(MAX_BUBBLES, Math.round(S.bubbles)));
    // Dodge from treasures: each closes its share of the gap to the cap from 0, as a card does, so Odd Socks never stack past it;
    // it adds to the rest (the cards, which already shrink by the total), and the cap is the end of it
    const cap = S.dodgeCap = MAX_DODGE + this.mods.dodgeCap;   // (dodge-cap: Odd Sock raises it 5 a level)
    let left = 1;
    for (const d of this.mods.stats.dodge) left *= 1 - Math.min(1, d / cap);
    S.dodge = Math.min(cap, Math.max(0, S.dodge) + cap * (1 - left));
    S.tentacles = Math.max(1, Math.min(MAX_TENTACLES, Math.round(S.tentacles)));
    if (this.mods.regenMult !== 1) S.regen *= this.mods.regenMult;
    if (this.regenGone()) S.regen = 0;
    S.health = Math.max(1, S.health);   // max Health never goes below 1 (Plastic Fangs' cost)
    if (this.mods.shield.fromHealth) { S.shield += Math.max(0, S.health - 1); S.health = 1; }   // health-to-shield
    if (this.dashT > 0) S.moveSpeed += BASE_STATS.moveSpeed * this.dashK;   // dash (Moon Jelly's pulse)
    if (this.rushT > 0) S.moveSpeed += BASE_STATS.moveSpeed * this.rushK;   // dash without dmg (Second Wind)
    if (this.wallSpeedT > 0) S.moveSpeed += base.moveSpeed * this.wallSpeedK;   // wall-spring (Doorstop): the spring off a wall
    if (this.hotHandT > 0 && this.mods.wanted) S.fireRate += base.fireRate * this.mods.wanted.rate / 100;   // Hot Hand (a Wanted kill)
    const AS = this.mods.attackScale;   // attack-scale (Metronome, Sewing Machine): true multipliers, after every addition
    S.fireRate = base.fireRate * fireRateMult(S.fireRate / base.fireRate) * AS.rate;
    S.bubbleSize *= AS.size;
    // crit-per-luck (Pressed Clover): its Crit chance follows your Luck; the crit objects are this compile's own, so moving them by the change is enough
    const LC = this.mods.luckCrit;
    if (LC) {
      const give = Math.min(LC.most, Math.max(0, S.luck) / LC.every / 100);
      if (give !== LC.given) { for (const k of LC.scopes) this.mods.hits[k].crit.chance += give - LC.given; LC.given = give; }
    }
    return S;
  }

  // A snapshot for cards. The Range a Tentacle jelly can use is its lash distance.
  get shownStats() {
    const stats = { ...this.S };
    if (this.attack?.kind === 'tentacle') stats.range = stats.reach;
    return stats;
  }

  // What taking one more of treasure `t` would change in your stats: [{ stat, from, to }], for the pick card's "now → after" line
  statChanges(t) {
    const live = this.mods, now = this.shownStats;
    const ids = { count: (id) => this.owned.count(id) + (id === t.id ? 1 : 0), has: (id) => id === t.id || this.owned.has(id) };
    this._mods = compileMods(ids, this.evolved || [], this.upgrades || [], this.attack ? this.jelly : null, this.pressures);
    const next = this.shownStats;
    this._mods = live;
    return DISPLAY_STATS.filter((k) => Math.abs(next[k] - now[k]) > 1e-6).slice(0, 3).map((stat) => ({ stat, from: now[stat], to: next[stat] }));
  }

  // The stats this jelly starts with: what a % in a treasure or upgrade is a % of (Normal's)
  get baseStats() { return this._baseOf === this.jelly ? this._base : (this._baseOf = this.jelly, this._base = jellyStats(this.jelly)); }

  // what a per converter counts (`of`), read from stats S
  perSource(of, S) {
    return of === 'max-health' ? S.health : of === 'move-speed-bonus' ? Math.max(0, (S.moveSpeed / this.baseStats.moveSpeed - 1) * 100) : of === 'levels' ? this.level - 1
      : of === 'burning-nearby' ? this.burningNear || 0 : of === 'little-jellies' ? this.turrets.list.length
      : of === 'epic-treasures' ? this.ownedOf('epic') : of === 'legendary-treasures' ? this.ownedOf('legendary') : this.chestsOpened || 0;
  }
  // levels of the Treasures of `rarity` you own (per of="epic-treasures", Broadside); Legendary counts evolutions too. Kept until they change
  ownedOf(rarity) {
    const O = this.owned, E = this.evolved?.length || 0;
    const C = this._ownedOf;
    if (!C || C.of !== O || C.v !== O.version || C.e !== E) {
      const n = { common: 0, rare: 0, epic: 0, legendary: E };
      for (const id of O) { const t = TREASURES.find((x) => x.id === id); if (t) n[t.rarity] += O.count(id); }
      this._ownedOf = { of: O, v: O.version, e: E, n };
    }
    return this._ownedOf.n[rarity];
  }

  get power() { return this.S.bubbleDamage * 1.8; }   // gadgets and treasures: pop 6 -> 10.8, as before the slower, harder stream
  // The tentacles' stats, with their treasures applied
  // The combined effects of your treasures (content/treasures.kdl, src/words.js): every system
  // reads these, never treasure ids
  get mods() {
    const el = this.evolved?.length || 0, ul = this.upgrades?.length || 0, j = this.attack ? this.jelly : '';
    if (!this._modsE || this._modsOf !== this.owned || this._modsV !== this.owned.version || this._modsEL !== el || this._modsUL !== ul || this._modsJ !== j || this._modsP !== this.pressures) {
      this._mods = compileMods(this.owned, this.evolved || [], this.upgrades || [], this.attack ? this.jelly : null, this.pressures);
      this._modsP = this.pressures;
      this._modsOf = this.owned;
      this._modsV = this.owned.version;
      this._modsEL = el; this._modsUL = ul; this._modsJ = j;
      this._modsE = true;
    }
    return this._mods;
  }

  // (the Tentacle jelly's lash is its attack: Attacks tentacles, each for Attack damage, Fire rate lashes a second)
  get tentacleStats() {
    const s = this.S, A = this.attack;   // treasures can raise all four (stat, per)
    if (A?.kind === 'tentacle') return { tentacles: Math.min(MAX_TENTACLES, s.bubbles), reach: s.reach, tentacleDamage: s.bubbleDamage * A.hit * this.mods.attackScale.dmg, tentacleSpeed: s.fireRate };   // (attack-scale: the sting is its attack)
    return { tentacles: s.tentacles, reach: s.reach, tentacleDamage: s.tentacleDamage, tentacleSpeed: s.tentacleSpeed };
  }
  // seconds until the boss comes (treasures can make the night longer)
  get duration() { return this.stage.duration; }
  // how far through the night (0..1); an act with no night (duration 0, act 4) is straight into its fight
  get night() { return this.duration ? Math.min(1, this.t / this.duration) : 1; }

  // ------------------------------------------------------------ main update
  update(dt) {
    if (!this.logStarted && !this.dev && dt > 0) { this.logStarted = true; this.fieldReset?.(); this.recordRun(this.logResumed ? 'in-progress' : 'started'); }   // an act picked up part way (a reload, a stage door) goes on
    if ((this.keepT -= dt) <= 0) { this.keepT = 1; this.keepProgress(); }
    // a hit's pushback waits a frame: if its attack sent a knockback of its own (before or after the damage), that one stands
    if (this.hitPush) { const { dir, force, launch, slide } = this.hitPush; this.hitPush = null; bus.emit('knockback', { targetId: PLAYER, dir, force, launch, slide }); }
    this.frame++;
    this.adorn.update(dt, this);      // evolutions' pieces on the jelly, in every phase
    this.mirage.update(0);
    this.fireTrail.update(dt);
    this.tether.update(dt);
    this.wake.update(dt);
    this.turrets.update(dt);
    this.buffLooks.update(dt);
    this.shield.update(this.phase === 'explore' || this.phase === 'boss' ? dt : 0);
    this.enemies.shieldFullMore = this.shield.full ? this.mods.shield.fullDamage : 0;   // shield-full-damage (Oven Mitt): joins the situational bucket
    this.enemies.damageMult = this.easy ? EASY.dealt : 1;   // Easy mode (easy.js)
    this.enemies.power = this.power;    // swat (Badminton Racket): a Shot knocked back hits for x Attack damage
    this.enemies.mods = this.mods;      // status-damage (Shatter too) is worked out where hits land
    this.keepTime(dt);
    this.dress.update(dt);   // the room's lit props on the beat, and the stage door's moment
    if (this.phase === 'dead' || this.phase === 'won' || this.phase === 'metamorph' || this.phase === 'door') { return; }
    if (!this.startPicked && this.phase === 'explore') {
      this.startPicked = true;
      // a returning player's run opens with 1 of 3 Attack upgrades from the jelly's pool (not a first run, a dev run or a later act)
      if (!this.carry && (!this.dev || (this.stage.test && !this.duel)) && !this.firstRun.active) this.pickUpgrade(null, () => this.resume());
      if (this.opened && this.ui.open) this.ui._arm = 0.4;   // (a second tap to hurry the opening takes no card)
      const hint = !this.carry && this.firstRun.active && this.say.start;   // a first run opens with four short sentences, then how it's played (first-run.js)
      if (hint && !this.opened && !document.body.classList.contains('calm')) { this.tpc.introSeconds = LOOK.num('intro-camera-seconds', 2); this.tpc.startIntro(); }   // the room first, then the usual view (Reduce effects, or an opening that showed it: none)
      if (hint) { this.hint = hint; this.hintT = 5; this.hintAfter = this.firstRun.playHint; }   // the opening, then how it's played
    }
    if (this.owedWin) this.backToWin();
    if (!this.duel?.roam) this.t += dt;   // free roam holds the night where it began
    this.thumbs?.step(this.t, dt, this.input);
    const P = this.player, s = this.S;
    this.crowdCue(dt);

    // --- movement, with vents, fabric, the drain's pull and an elite's (the Coffer's tongue: elites.pull,
    // set as it updated last frame)
    const tr = this.traversal.query(P.position);
    let push = null;
    if (this.phase === 'boss' && this.boss) {
      push = this.boss.update(dt * this.enemies.timeScale(this.boss), P).push;
      if (this.boss.dead && !this.bossDeadT) this.onBossDead();
    } else if (this.phase === 'explore') {
      push = this.elites.pull;
    }
    if (this.phase !== 'intro') {
      this.world.focus(P.position, dt);
      const riding = !!P.flight, moving = P.fullSpeed;
      P.update(dt, this.input, this.tpc.yaw, {
        speedMul: s.moveSpeed * (this.stage.wading?.(P.position) ? 1 - this.cfg.wade + (this.cfg.wade + this.cfg.current) * this.stage.downstream(P.position, P.velocity) : 1), jumpMul: s.jumpHeight, vent: this.phase === 'explore' ? tr.vent : null, climb: !!tr.climb,
        airJumps: this.mods.extraJumps + (this.eliteJumpT > 0 && this.mods.eliteJump ? this.mods.eliteJump.jumps : 0),       // no mid-air jump until Pen Spring or Gold Medal
        glide: this.mods.glide?.fall,         // hold jump in the air to drift down (Glide)
        fallScale: this.mods.fallScale,       // fall slower (Feather)
        slow: Math.max(this.slowT > 0 ? 0.4 : 0, this.slowHardT > 0 ? this.slowK : 0), push,
        slip: this.slipT > 0 ? 1 : 0, tumble: this.tumbleT > 0 ? 1 : 0, hitSlide: this.hitSlideT > 0 ? 1 : 0, spin: this.thrownSpin(),
        onWalk: this.fireTrail.config || this.mods.wake ? this.onWalk : null,
        onWall: this.mods.wallSpring && this.t >= this.wallSpringAt ? this.onWall : null,
      });
      if (!moving && P.fullSpeed && P.grounded && !this.dashing) sfx.swim();
      if (!riding && P.flight && tr.vent) bus.emit('vent_ride', { vent: tr.vent });
      this.tpc.lag = this.tumbleT > 0 && !this.stillScreen() ? LOOK.num('camera-thrown-lag', 0.75) : 0;   // thrown: the camera falls a touch behind, then catches up
      if (this.phase === 'boss' && this.boss) this.keepInArena(P);
      if (P.grounded) this.stompChain = 0;   // stomp: a chain runs until you touch the floor or furniture
      if (this.mods.fallScale < 1) this.featherMotes(P, dt);
    }

    sfx.ventHum(this.traversal.near(P.position));   // the air's soft hiss beside a vent

    // --- timers
    this.fireTrail.draw();
    this.wake.draw();
    this.iFrames = Math.max(0, this.iFrames - dt); this.grace = Math.max(0, this.grace - dt); this.safeT = Math.max(0, this.safeT - dt);
    this.levelSafeT = Math.max(0, this.levelSafeT - dt);
    if (this.answer) { const back = this.answer; this.answer = null; back(); }   // reflect (Hand Mirror)
    this.slowT = Math.max(0, this.slowT - dt);
    this.slowHardT = Math.max(0, this.slowHardT - dt);
    this.dashT = Math.max(0, (this.dashT || 0) - dt);
    this.rushT = Math.max(0, (this.rushT || 0) - dt);
    this.wallSpeedT = Math.max(0, (this.wallSpeedT || 0) - dt);
    this.hotHandT = Math.max(0, (this.hotHandT || 0) - dt);
    if (this.dashT > 0) this.surgeThrough();
    for (const k in this.buffs) if ((this.buffs[k].t -= dt) <= 0) delete this.buffs[k];   // stack-buff: its stacks run out together
    if (this.eliteJumpT > 0) this.eliteJumpT = Math.max(0, this.eliteJumpT - dt);
    if (this.mods.per.some((c) => c.of === 'burning-nearby')) {   // per of="burning-nearby" (Fuel): counted once a frame
      let n = 0;
      for (const [e, f] of this.bubbles.burning) if (!e.dead && f.t > 0 && this.enemies.center(e, _near).distanceTo(P.position) < NEARBY) n++;
      this.burningNear = n;
    }
    this.stillT = P.speed < 0.02 && P.grounded ? this.stillT + dt : 0;   // standing still (rooted)
    if (this.polypT > 0 && (this.polypT -= dt) <= 0) this.bloom();       // rebirth: back from a polyp
    this.slipT = Math.max(0, this.slipT - dt); this.tumbleT = Math.max(0, this.tumbleT - dt); this.hitSlideT = Math.max(0, this.hitSlideT - dt);
    if (this.bleeds.length) this.bleed(dt);
    if (this.ink && this.t < this.ink.until && (this.inkT = (this.inkT || 0) - dt) <= 0) {   // the Ink Cloud drifting round you while it lasts
      this.inkT = 0.12;
      const a = Math.random() * Math.PI * 2, r = this.ink.radius * Math.random();
      this.fx.puff(_drop.set(P.position.x + Math.cos(a) * r, P.position.y + this.cfg.height * 0.4, P.position.z + Math.sin(a) * r), (this.inkHex ||= new THREE.Color(LOOK.color('ink-cloud', '#0b0a22')).getHex()), 0.024, 0.9, 0.8);
    }
    // --- the night: waves, treasures, and the boss when time runs out
    if (this.phase === 'explore' && this.duel) this.updateDuel(dt);
    else if (this.phase === 'explore') {
      this.spawnWaves(dt);
      this.scheduleTreasures();
      this.updateRoomTreasures(dt);
      // time's up: the boss comes, or in a two-scene act the stage door opens (and you go through it)
      if (this.t >= this.duration && this.phase === 'explore' && !this.stage.openEnd) { if (this.stage.stageDoor) this.openStageDoor(); else this.startBossIntro(); }
      if (this.doorOpen && !this.pendingLevels && this.atStageDoor(P.position)) this.throughStageDoor();
    }
    this.nightT -= dt;
    if (this.nightT <= 0) {
      this.nightT = 10;
      const [c0, c1] = this.stage.clock;
      this.setNight(c0 + (c1 - c0) * this.night);
    }

    // --- attacks and enemies
    const origin = this._origin.copy(P.position); origin.y = P.position.y + this.cfg.height * 0.45;   // scratch, reused every frame: nothing keeps it
    this.mirage.update(dt);
    if (this.phase === 'explore' || this.phase === 'boss') {
      const polyp = this.polypT > 0;     // rebirth: a polyp can't attack
      // main attack: bubbles, blown from the top of the bell (a jelly type: only its own attack)
      const A = this.attack;
      this.charge(dt, P, A, s);
      const G = this.mods.glide, gliding = !!G && P.gliding;
      this.bubbles.pushMul = gliding ? G.push : 1;   // glide: gusts blown while you drift push further
      if (gliding && (this.glideT = (this.glideT || 0) - dt) <= 0) {   // air streaming up past the bell while you drift
        this.glideT = LOOK.num('glide-streak-every', 0.09);
        const a = Math.random() * Math.PI * 2, r = this.cfg.radius * 1.1;
        this.fx.wind.streaks(_drop.set(P.position.x + Math.cos(a) * r, P.position.y + this.cfg.height * 0.3, P.position.z + Math.sin(a) * r), UP_AIR, 1, 0.5, this.cfg.height * 0.9);
      }
      this.bubbles.update(dt, this._mouth.copy(P.position).setY(P.position.y + this.cfg.height * 0.75), s, this.mods, polyp, A);
      // close-range sting: tentacles, improved only by treasures (a jelly type: only the Tentacle jelly lashes)
      if (!polyp && (!A || A.kind === 'tentacle')) this.lash.update(dt, origin, this.tentacleStats, this.mods.hits.tentacles, { nth: this.mods.nth, stingCount: this.mods.stingCount, mods: this.mods });
      else this.lash.animate(dt, origin);
      if (this.mods.idleFlash) this.flashCharge(dt, polyp, A);
      if (!polyp) {   // one options object for the whole run (its closures too): only the numbers that change are written
        const g = this._gadgetCtx ||= this.gadgetCtx();
        g.mods = this.mods; g.feet = P.position; g.center = origin; g.facing = P.facing; g.power = this.power; g.radius = this.cfg.radius; g.moving = P.fullSpeed;
        g.stillT = this.stillT; g.maxHealth = s.health;
        g.mirrorReady = this.t >= this.reflectAt; g.mirrorActive = this.t < this.mirrorUntil && this.iFrames > 0; g.levelSafeT = this.levelSafeT;
        g.growTotal = this.growTotal; g.beat = this.beat; g.steaming = this.lowHealthWhile();
        this.gadgets.update(dt, g);
      }
      if (this.phase === 'explore') {
        this.elites.beat = this.beat; this.elites.bpm = this.bpm;   // the song's time (the Singing Bowl keeps it)
        this.elites.update(dt, P, this.cfg);
        this.elites.bump(dt, P, this.cfg, this.dashT > 0);
        if (!this.boss) this.tpc.fight = this.elites.view;   // a tall Elite is seen head to feet
        // the elite fighting you (the closest awake one): its name and health on the HUD
        let fe = null, fd = 0;   // the nearest one (the first of equals, as a sort would pick)
        for (const e of this.elites.list) {
          if (e.dead || e.decor || e.beaten || !(e.awake || e.state !== 'idle')) continue;
          const d = e.base.distanceTo(P.position);
          if (!fe || d < fd) { fe = e; fd = d; }
        }
        this.hud.setElite(fe ? fe.name : null, fe ? fe.hp / fe.maxHp : 0);
      } else this.hud.setElite(null);
      this.enemies.pace = this.mods.bugSpeed;
      this.enemies.eliteDamage = this.mods.eliteDamage;
      this.decoys.length = 0;
      if (this.mirage.target) this.decoys.push(this.mirage.target);
      for (const T of this.turrets.list) if (T.health > 0) this.decoys.push(T);
      this.enemies.update(dt, { position: P.position, height: this.cfg.height, radius: this.cfg.radius, grounded: P.grounded, velocity: P.velocity }, this.t, this.decoys);
      this.contactDamage();
      this.enemies.shotHits(_mid.copy(P.position).setY(P.position.y + this.cfg.height * 0.5), this.cfg.radius);
    }
    for (const b of this.bursts.splice(0)) this.burst(b);
    if (this.flashAt) { this.cameraFlash(this.flashAt); this.flashAt = null; }

    // --- treasure effects that tick here (timed and area ones run in gadgets.js)
    if (s.regen > 0 && this.phase !== 'intro') this.heal(s.regen * dt, true, false, 'regen');   // health regen (cards, treasures; S.regen already scaled by regenMult)
    if (this.phase === 'explore' || this.phase === 'boss') { this.drain(dt); this.pedometer(); }
    this.sunrise.update(dt);   // a stage's sun: drying the jelly while it stands in it
    this.stage.tick?.(this, dt);   // what the place itself does to whoever is in it (the Sourmere's hazards: mire-hazards.js)

    // --- XP
    if (this.collectAll) this.xpDrops.magnetAll = true;   // the boss is down: everything on the floor flies to you
    const ripen = this.mods.ripenXp;
    const got = this.xpDrops.update(dt, origin, this.mods.xpReach, ripen, !!ripen && this.duration - this.t <= ripen.time);   // (last: what drops now can't ripen before the Boss)
    this.xpChainT -= dt; this.xpFeedbackT -= dt;
    if (got) {
      this.gainXp(got);
      if (this.xpDrops.ripeGot) {   // ripen-xp (Cheese Wedge): ripe XP gets its own warm chime and glow
        sfx.xpRipe();
        this.fx.glow.emit(origin, this.xpDrops.ripeMat.emissive, LOOK.num('xp-collect-size', 0.012) * 1.8, 0, LOOK.num('xp-collect-life', 0.16) * 1.5, juice.calm || this.fx.reducedMotion.matches ? 0.25 : 0.6);
      }
      if (this.xpFeedbackT <= 0) {
        this.xpChain = this.xpChainT > 0 ? (this.xpChain === 10 ? 6 : this.xpChain + 1) : 0;
        this.xpFeedbackT = LOOK.num('xp-feedback-gap', 0.075);
        sfx.xp(this.xpChain, got >= 5);
        bus.emit('xp_collected', { amount: got, chain: this.xpChain });
        const big = got >= 5, quiet = juice.calm || this.fx.reducedMotion.matches;
        this.fx.glow.emit(origin, this.xpDrops.bigMat.color, LOOK.num('xp-collect-size', 0.012) * (big ? 1.5 : 1), 0, LOOK.num('xp-collect-life', 0.16), quiet ? 0.2 : 0.5);
      }
      this.xpChainT = LOOK.num('xp-chain-window', 0.65);
    }
    const crumbs = this.crumbs.update(dt, origin, this.mods.xpReach);   // each crumb is worth its Health
    if (crumbs) { const healed = this.heal(crumbs, false, true, 'crumb'); this.fx.number(origin.clone().setY(origin.y + this.cfg.height), `+${healed} Health`, '#c6ffb0', 14); }
    for (const L of this.mods.leaves) {   // leave-on-kill: only swimming onto one picks it up (well inside XP's reach, never Fridge Magnet's)
      const pool = this.left[L.look]; pool.life = L.last;
      const n = pool.update(dt, origin, 0.6);
      if (L.look === 'meatball') this.meatballSteam(dt, pool);
      if (!n) continue;
      if (L.health) { const healed = this.heal(n * L.health, false, true, 'leave-on-kill'); this.fx.number(origin.clone().setY(origin.y + this.cfg.height), `+${healed} Health`, '#c6ffb0', 14); }
      for (let i = 0; i < n; i++) this.buff(L.event);
      this.leftFlare(L.look, origin);
      if (L.look === 'meatball') sfx.snackChomp(); else sfx.dustSweep();
    }
    const low = this.health > 0 && this.S?.health > 0 && this.health / this.S.health < 0.3 ? 1 : 0;
    const heat = juice.combo >= 50 ? 1 : juice.combo >= 25 ? 0.65 : juice.combo >= 10 ? 0.35 : 0;
    juice.lowHp = low;
    this.player.avatar?.mood?.({ low, heat });
    juice.update(dt);
    this.hud.setCombo(juice.combo, juice.comboT / 2.5, juice.bonus);

    // --- hints
    const jumpKey = this.touch ? (this._jumpIcon ||= icon('jump')) : '<kbd>Space</kbd>';
    if (tr.vent) this.lastVent = tr.vent.to;
    // the first time near a vent on a device that has never ridden one: how it works, once
    if (this.hintT <= 0 && !this.ventHinted && !this.dev && this.phase === 'explore' && !P.flight && this.traversal.near(P.position) > LOOK.num('vent-hint-near', 0.35)) {
      this.hint = 'Step onto a vent to ride it up.'; this.hintT = 5; this.ventHintSeen();
    }
    if (this.hintT <= 0 && this.hintAfter) { this.hint = this.hintAfter; this.hintT = 7; this.hintAfter = null; }
    if (this.firstRun.active && !this.ui.open && !this.teach?.open) {   // a first run: how to swim, then how to jump (first-run.js has each stop's rules)
      if (!this.stop('move', () => [{ at: this.litPlayer() }])) this.stop('jump', () => [this.touch ? { sel: '#touch .jump', round: true } : { at: this.litPlayer() }]);
    }
    if (this.hintT > 0) { this.hintT -= dt; this.hud.hint(this.hint); }   // a timed line (first-run.js) wins for its few seconds
    else if (tr.climb && !P.climbing && this.phase === 'explore') this.hud.hint(`Hold ${jumpKey} to climb the ${tr.climb.name.toLowerCase()}`);
    else if (P.flight) this.hud.hint(`Whoosh! Up to ${this.lastVent}`);
    else if (this.doorOpen) this.hud.hint(this.stage.stageDoor.hint);
    else this.hud.hint(null);

    this.blight?.update(dt, this.player, this.tpc.camera.position);
    if (this.phase === 'intro') this.updateBossIntro(dt);
    if (this.owedUpgrade && !this.ui.open && this.phase !== 'intro') { const ids = this.owedUpgrade; this.owedUpgrade = null; this.pickUpgrade(null, () => this.resume(), ids); }
    if (this.owedTreasure && !this.ui.open && this.phase !== 'intro') { const o = this.owedTreasure; this.owedTreasure = null; this.treasureMore = o.more || 0; this.dealTreasures(o.title, o.sub, o.source, this.couponNext(o.source, o.more || 0), o.bonus, o.spun || 0, o.ids); }
    if (this.pendingLevels > 0 && !this.ui.open && this.phase !== 'intro' && !this.boss?.cut) this.levelUp();
    this.treasureLineBack(dt);   // after the picks above: a line comes back only once none is about to open
    this.refreshHud();
  }

  // The options gadgets.update reads, made once: the closures read the run, never a frame's values.
  gadgetCtx() {
    const P = () => this.player;
    return {
      heal: (n) => this.heal(n, true, true, 'effect'),
      pulse: (k) => P().avatar?.pulse(k),
      grab: (ef) => this.lash.grab(this._origin, this.tentacleStats, this.mods.hits.tentacles, ef),
      flare: (mult) => { this.lash.flare = Math.max(this.lash.flare, mult); return this.tentacleStats.reach * mult; },
      dropXp: (n) => this.xpDrops.drop(P().position.clone().setY(P().position.y + 0.01), 1, n),
      bubbleRing: (n, k) => this.bubbles.ring(this._origin, n, this.S.bubbleDamage * k, this.S, this.mods),
      blob: (ef) => this.bubbles.rain(this._origin, ef.count, ef.range, this.S, this.mods),
      nextAttack: (ef) => { if (!this.attack || this.attack.kind === 'bubble' || this.attack.kind === 'tentacle') return false; this.bubbles.next = ef; return true; },   // an Element shot only
      dash: (k, time, ef) => this.dash(k, time, ef),
      turret: (ef) => this.turrets.place(P().position, ef),
    };
  }

  // leave-on-kill pickup flare (looks only): the dust bunny a sweep arc and lint, the meatball a savoury burst and a mint ring
  leftFlare(look, origin) {
    const at = _lv.copy(origin).setY(origin.y + 0.004), floor = this.player.position.y, avatar = this.player.avatar;
    const own = wildBody() ? LOOK.color(`wild-left-${look}`, '#ffe08a') : LOOK.color(`left-${look}`, look === 'meatball' ? '#8a4a2c' : '#a9a6b8');
    this.fx.puff(origin, own, 0.014, 0.3);
    if (look === 'meatball') {
      this.fx.burst(origin, [own, LOOK.color('left-steam', '#f3d9b8'), '#ffffff'], 8, 0.003, 0.3, floor);
      this.gadgets.looks.arc(at, 0.04, this.gadgets.looks.fizz, 0.25);   // the mint ring: a healing sign
      avatar?.pulse(0.3);
    } else {
      this.gadgets.looks.arc(at, 0.045, this.buffLooks.cols.fireRate, 0.22);
      this.gadgets.looks.flecks(origin, own, 4, 0.04);
      this.fx.burst(origin, [own, LOOK.color('buff-fireRate', '#ffe2a8')], 7, 0.0025, 0.3, floor);
      avatar?.pulse(0.2);
    }
  }

  // a waiting meatball sends up a thin warm wisp now and then (not the new world's live grub, nor on Low graphics or Reduce effects)
  meatballSteam(dt, pool) {
    if (!pool.list.length || wildBody() || this.fx.low() || juice.calm || this.fx.reducedMotion.matches) return;
    if ((this.steamT = (this.steamT || 0) - dt) > 0) return;
    this.steamT = LOOK.num('left-steam-gap', 0.35);
    const d = pool.list[(Math.random() * pool.list.length) | 0];
    _lv.set(d.pos.x + (Math.random() - 0.5) * 0.004, d.pos.y + 0.008, d.pos.z + (Math.random() - 0.5) * 0.004);
    _lw.set((Math.random() - 0.5) * 0.004, LOOK.num('left-steam-rise', 0.025), (Math.random() - 0.5) * 0.004);
    this.fx.glow.emit(_lv, STEAM(), LOOK.num('left-steam-size', 0.012), 0.002, 0.9, 0.5, _lw, -0.01);
  }

  lowHealthWhile() {
    for (const c of this.mods.whiles) if (c.when === 'low-health' && !this.mods.shield.fromHealth && this.health < this.S.health * c.under) return true;
    return false;
  }

  // ------------------------------------------------------------ dev: one on one
  // A fresh run with nothing in it but one enemy, to see how it moves and attacks: a bug that
  // turns up in front of you (another 1.5 s after you clear it), or one of this act's elites with
  // you on its high ground (it comes back after you beat it). No waves, no scheduled treasures, no boss.
  duelChoices() {
    const bugs = Object.values(TYPES).map((T) => ({ name: T.name, bug: T.id }));
    // every act's elites: one from another act reloads the game into that act first (startDuel)
    const elites = STAGES.flatMap((st) => (st.elites || []).map((spec) => ({ name: `${ELITE_NAMES[spec.kind]} (elite, act ${st.id})`, elite: spec, act: st.id })));
    return [...bugs, ...elites];
  }

  // ------------------------------------------------------------ dev: fight boss
  // Every act's boss, offered by the pause menu's Fight boss button: a fresh run (level 1,
  // no treasures) straight to its intro. Another act's boss reloads into that act first,
  // like a duel pick. The new world's Bosses come after them, each fought in its own world.
  bossChoices() {
    return [...STAGES.map((st) => (st.test ? STAGE1 : st)).filter((st) => st.boss?.kind).map((st) => ({ name: `${st.boss.name} (boss, act ${st.id})`, act: st.id })),
      ...WORLDS.filter((w) => w.boss).map((w) => ({ name: `${w.boss} (boss, new world)`, act: 1, world: w.id }))];
  }

  startBossFight(pick) {
    const scene = STAGES[pick.act - 1].stageDoor ? 2 : 1, world = pick.world || null;
    if (world !== pageWorld()) { goToWorld(world, { boss: pick.name }, { act: pick.act, scene, seed: 1 }); return; }
    // its arena is in another act, or the other side of this act's stage door
    if (pick.act !== this.stage.id || this.stage.stageDoor) { goToAct(pick.act, null, { boss: pick.name }, scene); return; }
    this.start();
    this.devRun();
    this.startBossIntro();
  }

  // dev: free roam. Any act's room with no bugs, no Elites, no damage and the clock stopped, to walk
  // round and look at it (lighting, vents, ambient life). Another act reloads into it first.
  roamChoices() {
    return STAGES.filter((st) => !st.scene || st.scene === 1).map((st) => ({ name: `Act ${st.id}`, roam: st.id }));
  }

  startRoam(pick) {
    if (pick.roam !== this.stage.id || this.stage.scene > 1) { goToAct(pick.roam, null, { roam: pick.name }); return; }
    this.start();
    this.devRun();
    this.startPicked = true;
    this.duel = { name: 'Free roam', roam: true, wait: 0 };
    this.elites.start([]);
    this.hud.toast(`Free roam: ${pick.name}`, 2000);
  }

  startDuel(pick) {
    if (pick.act && pick.act !== this.stage.id) { goToAct(pick.act, null, { duel: pick.name }); return; }   // its room is in another act
    this.start();
    this.devRun();
    this.startPicked = true;
    this.duel = { ...pick, wait: 0 };
    this.elites.start(pick.elite ? [pick.elite] : []);
    if (pick.elite) {
      // up on its high ground: where the vent that goes there lands you (or its own standing spot, for one on the floor)
      const at = pick.elite.at, v = [...this.traversal.vents].sort((a, b) => Math.hypot(a.land[0] - at[0], a.land[2] - at[2]) - Math.hypot(b.land[0] - at[0], b.land[2] - at[2]))[0];
      const p = new THREE.Vector3(...(pick.elite.stand || (v ? v.land : at)));
      this.world.focus(p, 1);
      this.player.spawn(p);
      this.player.snapToGround();
      this.tpc.snapTo(this.player.position);
    } else this.duelSpawn();
    this.hud.toast(`1 on 1: ${pick.name}`, 2000);
  }

  // the duel's bug, a little way off where it can reach you (straight ahead if nowhere else)
  duelSpawn() {
    const type = this.duel.bug, P = this.player.position, f = this.player.facing;
    const at = this.spawnPoint(type) || P.clone().add(new THREE.Vector3(Math.sin(f) * 0.4, TYPES[type].fly ? 0.08 : 0.02, Math.cos(f) * 0.4));
    const e = this.enemies.spawn(type, at, (this.stage.toughness || 1) * this.mods.bugHealth);
    if (this.mods.bugGuards) this.enemies.guard(e, this.mods.bugGuards);
  }

  updateDuel(dt) {
    const D = this.duel;
    if (D.roam) return;
    const left = D.bug ? this.enemies.list.some((e) => !e.dead && !e.proxy) : this.elites.alive.length > 0;
    if (left) { D.wait = 0; return; }
    if ((D.wait += dt) < (D.bug ? 1.5 : 4)) return;
    D.wait = 0;
    if (D.bug) this.duelSpawn();
    else this.elites.start([D.elite]);
  }

  // the crowd ring: how many bugs are pressed round the jelly (flat, within --crowd-near), easing the
  // ring in from the 2nd and to full by the 5th
  crowdCue(dt) {
    const P = this.player.position, near = LOOK.num('crowd-near', 0.12), R = this.crowdRing;
    let n = 0;
    for (const e of this.enemies.list) if (!e.dead && !e.proxy && Math.abs(e.pos.y - P.y) < 0.1 && Math.hypot(e.pos.x - P.x, e.pos.z - P.z) < near) n++;
    const want = Math.min(1, Math.max(0, (n - 1) / 4)) * LOOK.num('crowd-ring', 0.5);
    R.material.opacity += (want - R.material.opacity) * (1 - Math.exp(-6 * dt));
    R.visible = R.material.opacity > 0.01;
    if (!R.visible) return;
    R.position.set(P.x, P.y + 0.003, P.z);
    R.scale.setScalar(this.cfg.radius * 2.3 * (1 + 0.05 * Math.sin(this.t * 6)));
  }

  // ------------------------------------------------------------ waves
  // How the night fills with bugs: content/waves.kdl
  spawnWaves(dt) {
    if (this.devCalm || !this.duration || this.doorOpen || this.doorWarming) return;   // dev test kit: waves off; none in an act with no night, nor once its stage door is warming up or open
    if (this.nestsAt != null && this.t >= this.nestsAt) { this.nestsAt = null; this.spawnNests(); }   // nests that come later in the night
    const W = CONTENT.waves, night = nightOf(this.stage), bugs = W.bugs.filter((b) => b.act === night);   // this act's bugs
    if (!bugs.length) return;
    roomExits(this);   // once the floor map is ready, before the first wave
    const more = this.mods.moreBugs * (this.stage.bugs || 1);   // more-bugs (treasures), and the act's own `bugs`
    const S = { ...W, ...W.byAct[night] };   // an act's own `spawning act=N` over the plain one
    const rate = (S.rate + this.t * S.grow) * more;
    const cap = Math.min(S.capMax, S.cap + this.t / S.capEvery) * more;
    this.spawnAcc += rate * dt;
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      if (this.enemies.alive >= cap) continue;
      const w = bugs.map((b) => [b.id, this.t >= b.from ? b.weight : 0]);
      let r = Math.random() * w.reduce((a, [, x]) => a + x, 0), type = bugs[0].id;
      for (const [k, x] of w) if ((r -= x) <= 0) { type = k; break; }
      // out of view from cover (arriveFrom), unless a first run is still showing its first bugs; else in view, growing in
      const A = W.arrive, first = this.firstRun.active && (this.arrived || 0) < (A?.firstRun || 0);
      let pos = A && !first && this.arriveFrom(type, A);
      const hidden = !!pos;
      if (!pos) pos = this.spawnPoint(type) || (type !== bugs[0].id ? this.spawnPoint((type = bugs[0].id)) : null);
      if (!pos) continue;
      const e = this.sendBug(type, pos);
      this.arrived = (this.arrived || 0) + 1;
      if (hidden && e) e.spawnT = 1;   // it crawls out (or flies in) whole: nothing grows from nothing where you can see
      if (e && pos.wall) this.enemies.startDescent(e, pos.wall);
      if (e && pos.drop != null) this.enemies.startDrop(e, pos.drop);
      if (e && hidden) for (const w of e.T.words) w.arrive?.(e);   // it digs out of the floor (the digs-out word), only where arriveFrom found open floor: the fallback spot may be a table top, where it walks in as ever
      // Only regular, hidden arrivals use the notice window. No new wait or velocity.
      if (e && hidden && e.noticeT > 0 && !e.under && !this.stillScreen()) {
        e.entryDuration = e.noticeT;
        const right = this.tpc.camera.matrixWorld.elements, v = _at.copy(pos).sub(this.player.position);
        const pan = (v.x*right[0]+v.z*right[2]) / Math.max(0.01, v.length());
        sfx.arrival(e.T.fly, pan, v.length());
        if (!e.T.fly && pos.drop == null && !pos.wall && pos.sourceKind !== 'floor' && !this.fx.low()) {
          this.fx.burst(pos, [0x967862,0xcab596,0x81736b],3,0.0019,0.12,pos.y);
        }
      }
    }
  }

  // one of this act's bugs, with the Health and guards it has here; it notices you first (a first run's bugs don't wait)
  sendBug(type, pos) {
    const W = CONTENT.waves, e = this.enemies.spawn(type, pos, (this.stage.toughness || 1) * this.mods.bugHealth);   // bug-health (a Pressure)
    if (e && this.mods.bugGuards) this.enemies.guard(e, this.mods.bugGuards);   // bug-guard (Brush-Off, a Pressure)
    if (e && W.noticeMax && !this.firstRun.active) e.noticeT = W.noticeMin + Math.random() * (W.noticeMax - W.noticeMin);
    return e;
  }

  inStage(x, z) { return this.rooms.some(([, poly]) => inPoly(x, z, poly)); }

  // Prefer a species' habitat. Walk length and straight-line clearance are separate:
  // being on the other side of a chair leg shouldn't count as being far away.
  arriveFrom(type, A) {
    const nav = this.enemies.nav, cam = this.tpc.camera, T = TYPES[type];
    if (!nav?.ready || !cam) return null;
    cam.updateMatrixWorld();
    const view = _view.setFromProjectionMatrix(_vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const P = this.player.position, rule = CONTENT.waves.bugs.find(b => b.id === type);
    const exits = roomExits(this), out = new THREE.Vector3();
    const unseen = (x,y,z) => !view.intersectsSphere(_ball.set(_at.set(x,y + (T.fly ? 0 : T.r),z),Math.max(T.r * 3,0.15)));
    const near = rule?.near ?? A.near, far = rule?.far ?? A.far, cover = rule?.cover ?? A.cover;
    const away = (x,z) => Math.hypot(x-P.x,z-P.z) >= near;
    const clear = (x,y,z) => away(x,z) && unseen(x,y,z);
    const from = kind => { out.sourceKind = kind; return out; };
    const valid = (p, limit) => {
      const d = nav.distAt(p.x,p.y,p.z,T.r);
      return d >= near && d <= limit && away(p.x,p.z) && unseen(p.x,p.y,p.z);
    };
    if (T.fly) {
      const pc = P.clone().setY(P.y + this.cfg.height * 0.5);
      const flight = (x,z,up) => {
        out.set(x,pc.y+up,z);
        if (!this.inStage(x,z) || !unseen(x,out.y,z)) return false;
        // Reject blocked centre lines cheaply before testing the full wingspan.
        const delta = _at.copy(out).sub(pc), length = delta.length();
        if (this.world.cast(pc,delta.normalize(),length)) return false;
        return !this.world.sweepSphere(pc,delta.copy(out).sub(pc),T.r,_body);
      };
      // Leave an elevated edge first. Check the whole flight from the jelly, even at authored exits.
      const perch = preferred(exits,rule,P,near,far,p =>
        !p.tags.includes('floor') && flight(p.x,p.z,0.35));
      if (perch) {
        exits.trails.set(rule.id,perch);
        // Vary the height and lateral offset so the whole swarm never starts on one point.
        const x = perch.x + (Math.random()-0.5)*0.19, z = perch.z + (Math.random()-0.5)*0.19;
        if (!away(x,z) || Math.hypot(x-P.x,z-P.z)>far || !flight(x,z,0.35+0.18*Math.random())) {
          out.set(perch.x,pc.y+0.35,perch.z);
        }
        return from('perch');
      }
      for (let i=0; i<14; i++) {
        const a = Math.random()*Math.PI*2;
        const d = i<10 ? near+Math.random()*(far-near) : A.near+Math.random()*(A.far-A.near);
        const x = P.x+Math.cos(a)*d, z = P.z+Math.sin(a)*d;
        for (const up of [0.35,0.55,0.8]) if (flight(x,z,up)) return from('air');
      }
      return null;
    }
    if (T.digsOut) {
      const dig = preferred(exits,rule,P,near,far,p => nav.distAt(p.x,p.y,p.z,T.r)<=far);
      if (dig) { out.copy(dig); return from('earth'); }
      return nav.spot(T.r,near,far,false,(x,y,z)=>away(x,z),out) ||
        nav.spot(T.r,A.near,A.far,false,()=>true,out) ? from('earth') : null;
    }
    if (T.wallShare && nav.climb && this.t >= (this.wallAfter || 0) && Math.random() < T.wallShare) {
      const wall = {};
      const found = nav.spot(T.r,near,far,false,(x,y,z) => unseen(x,y+WALL_START_HEIGHT[1],z) && nav.climb.wallFace(x,y,z,T.r,wall)
        && clear(wall.x,wall.floor+WALL_START_HEIGHT[1],wall.z),out,WALL_TRIES);
      if (!found) this.wallAfter = this.t + WALL_REST;
      if (found) {
        out.set(wall.x,wall.floor+WALL_START_HEIGHT[1],wall.z);
        out.wall = wall;
        return from('wall');
      }
    }
    if (T.dropShare && Math.random() < T.dropShare) {
      const H = LOOK.num('spider-drop-height',0.7);
      if (nav.spot(T.r,near,far,false,(x,y,z) => clear(x,y+H,z) && !this.world.cast(_at.set(x,y+T.r*2,z),UP_AIR,H),out,WALL_TRIES)) {
        out.drop = out.y;
        out.y += H;
        return from('silk');
      }
    }
    if (!this.traversal.bossMode && Math.random() < A.vents) {
      const vents = this.traversal.vents.filter(v => v.radius >= T.r && valid(v,cover));
      if (vents.length) { out.copy(vents[Math.floor(Math.random()*vents.length)]); return from('vent'); }
    }
    const seam = preferred(exits,rule,P,near,cover,p => valid(p,cover));
    if (seam && (rule.trail || seam.tags.some(tag=>rule.habitat.includes(tag)))) {
      exits.trails.set(rule.id,seam);
      out.copy(seam); return from('seam');
    }
    if (nav.spot(T.r,near,cover,true,clear,out,240)) return from('cover');
    if (seam) { exits.trails.set(rule.id,seam); out.copy(seam); return from('seam'); }
    if (nav.spot(T.r,near,far,false,(x,y,z)=>clear(x,y,z) && byEdge(nav,x,y,z,T.r),out,100)) return from('edge');
    if (nav.spot(T.r,near,far,false,clear,out)) return from('floor');
    // The old reachable band is a last resort in tight spaces, before spawnPoint.
    return nav.spot(T.r,A.near,A.cover,true,unseen,out) || nav.spot(T.r,A.near,A.far,false,unseen,out) ? from('tight') : null;
  }

  spawnPoint(type) {
    const P = this.player.position;
    const pc = P.clone().setY(P.y + this.cfg.height * 0.5);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2, d = 0.35 + Math.random() * 0.5;
      const x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d;
      if (!this.inStage(x, z)) continue;
      const dir = new THREE.Vector3(x - P.x, 0, z - P.z).normalize();
      if (this.world.castAll(pc, dir, d)) continue;
      let at;
      if (TYPES[type].fly) at = new THREE.Vector3(x, pc.y + 0.05 + Math.random() * 0.06, z);
      else {
        const hit = this.world.cast(new THREE.Vector3(x, P.y + 0.12, z), DOWN, 0.3);
        if (!hit || Math.abs(hit.point.y - P.y) >= 0.1) continue;
        if (this.enemies.nav?.ready && this.enemies.nav.walledIn(hit.point.x, hit.point.y, hit.point.z, TYPES[type].r)) continue;   // never in a closed pocket the floor map knows of
        at = hit.point.clone();
      }
      const center = at.clone();
      if (!TYPES[type].fly) center.y += TYPES[type].r;
      const body = { point: new THREE.Vector3(), normal: new THREE.Vector3() };
      if (this.world.sweepSphere(pc, center.sub(pc), TYPES[type].r, body)) continue;
      return at;
    }
    return null;
  }

  // ------------------------------------------------------------ damage
  contactDamage() {
    const P = this.player.position;
    const pc = _mid.copy(P).setY(P.y + this.cfg.height * 0.5);
    for (const e of this.enemies.list) {
      if (e.dead || e.proxy || e.freezeT > 0 || e.under) continue;     // frozen things (and a bug under the floor) can't hurt you
      if (e.airborne) continue;                             // mid-leap: its landing does the hurting (the leap word)
      if (!e.T.dmg) continue;                               // harmless to touch (an Aerial root: its hold does the hurting)
      const d = this.enemies.center(e, _bug).distanceTo(pc);
      if (d < (e.hitR || e.r) + this.cfg.radius) {
        // rolling bugs hit harder
        const roll = e.state === 'dash' && e.T.rollDmg;   // (a millipede's ball: the roll is its attack, the rest is just its body)
        bus.emit('damage_taken', { targetId: PLAYER, amount: roll ? e.T.rollDmg : e.T.dmg, source: e.type, from: e.id, contact: true, touch: !roll, body: !roll });   // a touch, once a second per bug (hit); the roll is an attack
      }
    }
  }

  // The act's Boss is down (or on its way down: the cat's finish, the Encore's fall): from then on nothing takes Health
  get bossFallen() { const B = this.phase === 'boss' && this.boss; return this.bossWon || !!(B && (B.dead || B.dying || B.falling)); }

  // A card's "You can't be hurt for `s` s": no hit, touch or damage over time lands. It never shortens a longer no-hurt time.
  // `hits`: how long hits miss, when that's longer (Cryo Sleep's comes on top of the breaking hit's own 0.4 s)
  cantBeHurt(s, hits = s) { this.iFrames = Math.max(this.iFrames, hits); this.safeT = Math.max(this.safeT, s); }

  // Who dealt the hit landing now: the bug of id `from`, else the Boss or the Elite its source names (they send no id; of two
  // alike, the nearest). Nobody while it can't be hurt itself
  hitter(from) {
    const is = (e) => e && !e.dead && !e.proxy?.immune, bug = from != null && this.enemies.list.find((e) => e.id === from);
    if (bug) return is(bug) ? bug : null;
    if (this.hurtBy === 'boss') return is(this.boss?.entry) ? this.boss.entry : null;
    const kind = this.unitOf(this.hurtBy || 'other'), P = this.player.position;
    return this.elites.list.filter((e) => e.kind === kind && is(e.entry)).sort((a, b) => a.position.distanceToSquared(P) - b.position.distanceToSquared(P))[0]?.entry ?? null;
  }

  // from: the enemy id that dealt the hit, if one did (when-hit effects can answer it)
  // toucher: set for a body touch (a bug or Boss bumping into you): its id, which may hurt by touch once every
  // touchGap s (config.js). A touch skips the short no-hurt time another bug's hit leaves (grace), so two bugs
  // touching at once both land; longer no-hurt times (a revive, a Reflect) and the same bug's own hit still hold it.
  // A corrupted Elite's body is one too (elites.js bump).
  hit(amount, from = null, contact = false, knock = false, at = null, toucher = null) {
    if (this.phase === 'dead') return;
    const by = this.hurtBy === 'boss' ? null : this.unitOf(this.hurtBy || 'other');   // an Elite's touch and its attacks: neither has a `from`, so they know each other by its name
    if (toucher != null) {
      if (this.iFrames > 0 && (this.safeT > 0 || this.iFrames > this.grace + 1e-9 || this.graceFrom === toucher)) return;
      if (this.t < (this.touchAt.get(toucher) ?? -1)) return;
      this.touchAt.set(toucher, this.t + this.cfg.touchGap);
    } else if (this.iFrames > 0) {
      // an Elite's attack that lands right after its body touched you isn't held by the touch: it takes what it has over it
      if (!(this.touchTook > 0) || this.graceFrom !== by || this.safeT > 0 || this.iFrames > this.grace + 1e-9 || amount <= this.touchTook) return;
      amount -= this.touchTook;
    }
    this.iFrames = this.grace = 0.4; this.graceFrom = toucher ?? from ?? by; this.touchTook = toucher != null && toucher === by ? amount : 0;
    const M = this.mods;
    amount *= M.damageTaken;
    if (M.hitLess && amount > M.hitLeast) { const was = amount; amount = Math.max(M.hitLeast, amount * M.hitShare, amount - M.hitLess); this.tally(this.prevented, 'hit-less', was - amount); this.buffLooks.tink(); }   // hit-less (Thimble)
    // dodge: the hit misses (and a moment of grace, so touching a bug doesn't re-roll every frame)
    // ink (Ink Cloud): while the cloud lasts, a hit from a bug close to you misses more often
    const I = this.ink, inked = I && this.t < I.until && from != null && this.enemies.list.some((e) => e.id === from && !e.dead && e.pos.distanceTo(this.player.position) <= I.radius);
    // (two independent chances to be missed, so Dodge and the ink together never reach 100%)
    if (Math.random() < 1 - (1 - this.S.dodge / 100) * (1 - (inked ? I.miss : 0))) {
      this.iFrames = this.grace = 0.4;
      this.tally(this.prevented, 'dodge', amount);
      const P = this.player.position;
      this.fx.number(P.clone().setY(P.y + this.cfg.height), 'DODGE', '#bfffd0', 15);
      return;
    }
    // reflect: the first hit every so often goes back where it came from, and you take none of it
    const cd = M.cooldownScale ?? 1;
    if (M.reflect && this.t >= this.reflectAt) {
      this.reflectAt = this.t + M.reflect.every * cd;
      this.tally(this.prevented, 'reflect', amount);
      this.cantBeHurt(M.reflect.invuln);
      this.mirrorUntil=this.t+M.reflect.invuln;
      const P = this.player.position, at = P.clone().setY(P.y + this.cfg.height * 0.5);
      const R = M.reflect, power = this.power;
      this.gadgets.mirrorState(at,false,true);this.gadgets.mirrorBurst(at);
      sfx.gadgetMirror(true);this.player.avatar?.pulse(.3);
      this.fx.number(at.clone().setY(at.y + 0.04), 'REFLECT', '#cfe8ff', 22);
      const by = this.hitter(from);
      // next frame, not now: killing a Boss, or pushing it into its next part, from inside its own attack pulls that attack's lists from under it
      this.answer = () => {
        const e = by && !by.dead && !by.proxy?.immune ? by : null;
        if (e) { this.gadgets.looks.streak(at,this.enemies.center(e),this.gadgets.looks.silver,.0025,.22);this.fx.impact(this.enemies.center(e), this.friendly, 0.025, 10); bus.emit('damage_taken', { targetId: e.id, amount: power * R.dmg, color: '#cfe8ff', source: 'reflect' }); }
      };
      return;
    }
    amount = this.stage.soften?.(this, amount) ?? amount;   // what the place has grown on the jelly takes some of it (kept for the Stillclaw's salt)
    // squeak-when-hit effects (they stack), each on its own cooldown
    M.squeaks.forEach((Q, i) => {
      if ((this.squeakCd[i] || 0) > this.t) return;
      this.squeakCd[i] = this.t + Q.cooldown * cd;
      const P = this.player.position;
      this.gadgets.bursts.squeak(P,Q.radius);sfx.gadgetSqueak();
      this.fx.number(P.clone().setY(P.y + 0.05), 'SQUEAK', '#ffe066', 16);
      for (const e of this.gadgets.near(P.clone().setY(P.y + this.cfg.height * 0.5), Q.radius, { proxies: false })) {   // in 3D from your middle to its body, as the ring word
        const away = e.pos.clone().sub(P).setY(0);
        if (Q.push) bus.emit('knockback', { targetId: e.id, dir: away.normalize(), force: Q.push });
        this.gadgets.looks.streak(this.enemies.center(e),this.enemies.center(e).addScaledVector(away,.018),this.gadgets.looks.duck,.001,.16);
        if (Q.dmg) bus.emit('damage_taken', { targetId: e.id, amount: Q.dmg * this.power, color: '#ffe066', source: 'squeak' });
        if (Q.stun) { bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: Q.stun }); if (e.stunT > 0) this.gadgets.bursts.star(e); }
      }
    });
    // when-hit effects: a { ring, zap … } block on its own cooldown, aimed at whoever hit you
    for (const H of M.onHurt) {
      if ((this.hurtCd[H.key] || 0) > this.t) continue;
      if (H.lowHealth != null && (this.mods.shield.fromHealth || this.health > this.S.health * H.lowHealth)) continue;   // low-health: only when you are down (never under Pot Lid: 1 of 1 is full)
      if (H.oncePerAct) { if (this.onceUsed.has(H.key)) continue; this.onceUsed.add(H.key); }   // once-per-act
      this.hurtCd[H.key] = this.t + H.cooldown * cd;
      const P = this.player.position, center = P.clone().setY(P.y + this.cfg.height * 0.5);
      const lash = (e, k) => this.lash.strike(center, e, this.tentacleStats.tentacleDamage * k, this.mods.hits.tentacles);   // the lash word: a tentacle hits back
      const lashAll = (k) => this.lash.sweepNow(center, this.tentacleStats, this.mods.hits.tentacles, k);   // the lash word with all=#true
      const ink = (ef) => { this.ink = { until: this.t + ef.time, miss: ef.miss, radius: ef.radius }; };   // the ink word
      const ctx = { feet: P, center, facing: this.player.facing, power: this.power, from, taken: amount, lash, lashAll, ink, pulse: (k) => this.player.avatar?.pulse(k), dash: (k, time, ef) => this.dash(k, time, ef) };
      for (const ef of H.effects) this.gadgets.fire(ef, ctx);
    }
    this.hurt(amount, false, from, contact, knock, at);
  }

  // on-attack (Pocket Vacuum): every `every`th attack you make does its { block }
  attacked() {
    this.tether.attacked();   // tether (Tether Current): every Nth attack
    const L = this.mods.onAttack;
    if (!L?.length) return;
    const P = this.player.position, center = P.clone().setY(P.y + this.cfg.height * 0.5);
    const ctx = { feet: P, center, facing: this.player.facing, power: this.power, mods: this.mods, pulse: (k) => this.player.avatar?.pulse(k) };
    for (const A of L) if (this.nth('attack', A.every)) for (const ef of A.effects) this.gadgets.fire(ef, ctx);
  }

  // health-drain (Bloody Fangs): Health (never the Shield) seeps away, never below its least, red drops falling off the bell
  drain(dt) {
    const D = this.mods.drain;
    this.draining = false;
    if (!(D?.dps > 0) || this.polypT > 0 || this.bossFallen) return;
    const take = Math.min(D.dps * dt, this.health - Math.max(D.least, D.share * this.S.health));
    if (take <= 0) return;
    this.health -= take;
    this.lost.drain = (this.lost.drain || 0) + take;
    this.draining = true;   // the Health bar shows it seeping (refreshHud)
    const Pl = this.player;
    this.gadgets.legends.heartbeat(dt, Pl.position, this.cfg.height, this.cfg.radius, (k) => Pl.avatar?.pulse(k), Pl.fullSpeed);
    if ((this.drainDripT = (this.drainDripT ?? 0) - dt) > 0) return;
    this.drainDripT = LOOK.num('drain-drip', 0.4);
    const P = this.player.position, c = LOOK.color('bleed', '#ff2a4a');
    this.fx.burst(_drop.set(P.x, P.y + this.cfg.height * 0.35, P.z), [c, c], 2, this.cfg.radius * LOOK.num('bleed-drop', 0.16), 0.12, P.y);
  }

  // distance-xp (Pedometer): every `every` m swum gives XP straight away, with a click and a small "+XP" over the jelly;
  // wake-bubble: every `every` m swum leaves a bubble floating behind
  pedometer() {
    const D = this.mods.distanceXp, W = this.mods.wakeBubble, P = this.player.position;
    if (!(D?.xp > 0) && !W) { this.walkFrom = null; return; }
    if (this.walkFrom) {
      const d = Math.min(0.2, Math.hypot(P.x - this.walkFrom.x, P.z - this.walkFrom.z));   // a jump between rooms isn't swimming
      this.walked += d; this.wakeWalked += d;
    }
    (this.walkFrom ||= new THREE.Vector3()).copy(P);
    if (W && this.wakeWalked >= W.every) {
      this.wakeWalked -= W.every;
      this.bubbles.leaveBubble(_drop.set(P.x, P.y + this.cfg.height * 0.35, P.z), this.S, W);
    }
    if (!(D?.xp > 0) || this.walked < D.every) return;
    this.walked -= D.every;
    this.gainXp(D.xp);
    sfx.pedometerClick();
    this.fx.number(_drop.set(P.x, P.y + this.cfg.height * 1.2, P.z), `+${D.xp} XP`, LOOK.color('pedometer', '#7fe7ff'), 12);
    if (!this.fx.low()) this.fx.glow.emit(_foot.set(P.x, P.y + 0.008, P.z), this._pedCol ||= new THREE.Color(LOOK.color('pedometer', '#7fe7ff')), 0.016, 0.003, 0.25, 0.85);   // a step's sparkle at the feet
    this.player.avatar?.pulse?.(0.12);
  }

  // bleeding: Health lost each second (no i-frames, no flinch), and drops of it dripping off the
  // jelly to the floor, faster the more bleeds are running, for exactly as long as it lasts
  bleed(dt) {
    let dps = 0;
    let unit;
    for (const b of this.bleeds) { const run = Math.min(dt, b.t); dps += b.dps * run / dt; b.t -= dt; if (run > 0) unit = unit === undefined ? b.unit : unit === b.unit ? unit : 'unknown'; }
    this.bleeds = this.bleeds.filter((b) => b.t > 0);
    if (dps > 0) bus.emit('damage_taken', { targetId: PLAYER, amount: dps * dt, source: 'bleed', unit, drain: true });
    if ((this.bleedDripT -= dt) > 0) return;
    this.bleedDripT = LOOK.num('bleed-drip', 0.22) / Math.min(3, this.bleeds.length + 1);
    const P = this.player.position, c = LOOK.color('bleed', '#ff2a4a');
    this.fx.burst(_drop.set(P.x, P.y + this.cfg.height * 0.35, P.z), [c, c, '#ffffff'], 3, this.cfg.radius * LOOK.num('bleed-drop', 0.16), 0.12, P.y);
  }

  // at: where the hit landed or came from (a Shot, a Blast's middle), when the attack knows; else its attacker
  hurt(amount, silent = false, from = null, contact = false, knock = false, at = null) {
    if (this.polypT > 0 || this.duel?.roam) return;      // rebirth: nothing hurts a polyp (not even puddles and suction); nor anything in free roam
    if (this.phase === 'dead') return;
    this.hurtAt = this.t;   // while "unhurt" (Hand Cream) waits UNHURT s from here: a hit or damage over time, as the Shield does
    const asked = amount;
    const attacker = !silent && from != null && this.enemies.list.find(e => e.id === from);
    const hitter = silent ? null : attacker ? this.enemies.center(attacker) : this.phase === 'boss' ? this.boss?.center?.() : null;
    amount = this.shield.absorb(amount, silent, at || hitter);
    this.tally(this.prevented, 'shield', asked - amount);
    if (amount <= 0) return;
    if (!this.bossWon) this.taken += amount;   // Health lost (after Shield), until the boss falls (score: Clean play)
    if (this.devGod) amount = Math.max(0, Math.min(amount, this.health - 1));   // dev test kit: can't die (hits still land, for treasures that react to them)
    const wasSafe = this.health >= this.S.health * 0.3;
    this.health -= amount;
    if (wasSafe && this.health > 0 && this.health < this.S.health * 0.3) sfx.lowHealth();
    const by = this.hurtBy || 'other';
    this.lost[by] = (this.lost[by] || 0) + amount;   // Health taken by each source this act (recordRun)
    if (amount > 0) this.challenges.hurt = true;
    if (amount > 0 && this.phase === 'boss') this.bossHurt = true;
    const hint = amount > 0 && this.firstRun.hintOnHit();   // a first run's one line about Health (first-run.js)
    if (hint) { this.hint = hint; this.hintT = 4.5; }
    if (!silent && amount > 0) {
      const weight = Math.min(1, Math.max(0, (amount - 1) / 9));
      juice.feel(amount >= 8 ? 'hurt' : amount >= 4 ? 'hurt-mid' : 'hurt-minor');
      sfx.hurt(weight);
      // pushback away from what hit you (a bug, boss, or impact point), harder the more it hurt; backwards if nothing says where from
      const origin = hitter || at;
      const away = origin ? this.player.position.clone().sub(origin).setY(0) : new THREE.Vector3();
      const P = this.player.position, mid = _drop.set(P.x, P.y + this.cfg.height * 0.5, P.z);
      if (at || hitter) this.gadgets.looks.hurt(mid, at || hitter, this.cfg.radius);   // a red arc on the side it hit
      if (at && this.hurtTouch) this.fx.impact(at, LOOK.color(`hostile-${this.unitOf(this.hurtBy)}`, '#ff2a4d'), 0.02, 8);   // a corrupted Elite's skin sparks where you touch it
      if (away.lengthSq() < 1e-8) away.set(-Math.sin(this.player.facing), 0, -Math.cos(this.player.facing));
      away.normalize();
      const H = this.cfg.hitPush;
      if (!knock && this.shovedAt !== this.frame) {
        const force = Math.min(H.max, H.base + H.perDamage * amount);
        const slide = Math.min(H.slideMax, H.slideBase + H.slidePerDamage * amount);
        const launch = amount > H.launchFrom ? Math.min(H.launchMax, (amount - H.launchFrom) * H.launchPerDamage) : 0;
        this.hitPush = { dir: away, force, launch, slide };
      }
      if (amount >= 4 && !juice.calm) this.fx.puff(_drop.set(P.x, P.y + 0.004, P.z), 0xdff6ff, 0.016 + weight * 0.014, 0.25 + weight * 0.12);
      juice.punch(away, 0.5 + weight * 0.8);
      this.player.avatar?.wince?.();
      if (this.player.avatar?.recoil) this.player.avatar.recoil(_hitDir.copy(away).negate(), 0.55 + weight * 1.25);
      else this.player.avatar?.land(1.5);
      bus.emit('player_hurt', { amount, from, contact, touch: !!this.hurtTouch });   // the hit really landed: its attacker's feedback (enemies.js landed)
    } else if (!silent) {
      this.player.avatar?.land(1.5);
    }
    // lucky-save (Rabbit's Foot): once an act, a roll against your Luck first; a lucky one leaves you at 1 Health and spends only itself
    const LS = this.mods.luckySave;
    if (this.health <= 0 && LS && !this.luckySaved && this.phase !== 'dead' && Math.random() < Math.min(LS.most, Math.max(0, this.S.luck) / 100)) {
      this.luckySaved = true;
      this.health = Math.min(this.S.health, LS.health);
      this.healthPulse = true;
      this.cantBeHurt(LS.invuln);
      this.gadgets.luck.foot(this.player, this.cfg.height);
      this.hud.toast(`Lucky! Your ${this.ownerName('luckySave', 'Rabbit\'s Foot')} held you at 1 Health.`, 2400);
      return;
    }
    // death-save: once per run, the last of your Health holds
    const D = this.mods.deathSave, R = this.mods.rebirth;
    // (once rebirth has saved you in this run its price is paid, so its free revive each act goes before the one-time save)
    if (this.health <= 0 && D && !this.saved && !(R && this.reborn && !this.rebornThisAct) && this.phase !== 'dead') {
      this.saved = true;
      this.holdOn(D.health);
      this.cantBeHurt(this.iFrames);   // (a treasure-save's card promises no such moment, so drains still land after one)
      const P = this.player.position;
      this.fx.impact(P.clone().setY(P.y + this.cfg.height * 0.5), this.friendly, 0.05, 16);
      this.gadgets.legends.snooze(P, this.cfg.height);sfx.gadgetSnooze();this.player.avatar?.pulse(.6);
      this.hud.toast(`${this.ownerName('deathSave', 'Snooze')}! Back up with half your Health.`, 2400, 'clock');
      return;
    }
    // rebirth (Immortal Jelly): once an act, back to a polyp instead, then bloom with full Health
    if (this.health <= 0 && R && !this.rebornThisAct && this.phase !== 'dead') {
      this.rebornThisAct = this.reborn = true;
      this.health = 1;
      this.polypT = R.time;
      this.iFrames = R.time + 0.5;
      this.player.avatar?.root.scale.setScalar(0.45 * drawScale());
      const P = this.player.position;
      this.fx.ring(P.clone().setY(P.y + 0.004), this.friendly, 0.1, 0.8);
      this.hud.toast(this.say.reborn(R.time), 2400);
      return;
    }
    // treasure-save (Dead Man's Hoard): once an act, a Treasure you own (never a Legendary) is given up to hold on
    const TS = this.mods.treasureSave, given = TS && this.health <= 0 && !this.treasureSaved && this.phase !== 'dead' && TREASURES.filter((t) => this.owned.has(t.id) && t.rarity !== 'legendary');
    if (given?.length) {
      const t = given[Math.floor(Math.random() * given.length)];
      this.owned.remove(t.id);
      this.treasureSaved = true;
      this.holdOn(TS.health);
      const P = this.player.position;
      this.fx.burst(P.clone().setY(P.y + this.cfg.height * 0.5), ['#ffd86a', '#fff4c0', '#4de0c8'], 14, 0.004, 0.45);
      sfx.treasureSave?.(); this.player.avatar?.pulse(0.6);
      this.hud.toast(`Dead Man's Hoard! Gave up ${t.name} to hold on with half your Health.`, 2600, '', [t]);
      return;
    }
    if (this.health <= 0) {
      // Resolve attack aliases only for a fatal hit, never for every contact/i-frame attempt.
      this.killedBy = { unit: this.hurtUnit || this.unitOf(by), source: by };
      this.die();
    }
  }

  // a save (death-save, treasure-save): `share` of max Health back, and a moment nothing can hurt you. Under health-to-shield
  // (Pot Lid) nearly all your max Health is Shield, so the same share of the Shield comes back too
  holdOn(share) {
    const P = this.player.position;
    this.health = this.S.health * share;
    if (this.mods.shield.fromHealth) this.shield.hp = Math.max(this.shield.hp, this.S.shield * share);
    this.healthPulse = true;
    this.iFrames = Math.max(this.iFrames, 1.5);
    this.fx.ring(P.clone().setY(P.y + 0.004), this.friendly, 0.12, 0.6);
  }

  // rebirth's end: the polyp blooms back into a jelly with full Health
  bloom() {
    this.polypT = 0;
    this.health = this.S.health;
    this.healthPulse = true;
    this.iFrames = 1;
    this.player.avatar?.root.scale.setScalar(drawScale());
    const P = this.player.position, c = P.clone().setY(P.y + this.cfg.height * 0.5);
    this.fx.ring(P.clone().setY(P.y + 0.004), this.friendly, 0.18, 0.7);
    this.fx.impact(c, this.friendly, 0.05, 18);
    this.hud.toast('You bloom again, whole.', 2000);
  }

  // `source` names where the Health came from (the run log's healed / overheal, by source)
  heal(amount, quiet = false, scale = true, source = 'other') {
    if (scale && amount > 0) amount *= this.mods.regenMult || 1;
    const before = this.health;
    this.health = Math.min(this.S.health, this.health + amount);
    if (amount > 0) { this.tally(this.healed, source, this.health - before); this.tally(this.overheal, source, amount - (this.health - before)); }
    if (scale && this.health > before && this.mods.regenMult > 1) this.buffLooks.mist();   // regen-mult (Humidifier)
    if (!quiet && this.health > before) {
      this.healthPulse = true;
      if (this.health - before >= 1) sfx.heal();
    }
    return amount;
  }

  // how many times its number a hit does here (`kind`: what lands it). The act's `power`; its bugs' and its Boss's own where it has one (`bugPower`: the new world's acts; `bossPower`: 1 there, so a Boss's `dmg` in bosses.kdl is the Health it takes)
  hitPower(kind) { return (TYPES[kind] && this.stage.bugPower) || (kind === 'boss' && this.stage.bossPower) || this.stage.power || 1; }

  tally(map, key, n) { if (n > 1e-9) map[key] = (map[key] || 0) + n; }

  // an enemy_killed event: { pos, r, xp, elite }
  // where they can hang: the stage's list, or, on a land that is new every time, what it finds itself, once (shore.js)
  nestSpots(N) { const r = CONTENT.enemies.nest.r; return typeof N.spots === 'function' ? N.spots(NEST.width * r, NEST.height * r) : N.spots; }

  // The act's wasp nests (stage.nests): `count` of its spots, each a different one, get a nest
  // hanging there (nestMiddle). They're as tough as the act's bugs.
  spawnNests(stage = this.stage) {
    const N = stage.nests;
    if (!N) return [];
    const T = CONTENT.enemies.nest, spots = [...this.nestSpots(N)].sort(() => Math.random() - 0.5).slice(0, N.count ?? 1);
    return spots.map((spot) => {
      const e = this.enemies.spawn('nest', nestMiddle(spot, T.r), (stage.toughness ?? 1) * this.pressureMods.bugHealth);
      e.root.rotation.y = Math.atan2(spot.out[0], spot.out[1]);
      e.spawnT = 1;                    // it's been there all along
      e.spot = spot;
      return e;
    });
  }

  // wish (Wish): once an act, a splash that killed enough gives a free level-up (the rest of the level's XP)
  wish(kills) {
    const W = this.mods.wish;
    if (!W || kills < W.kills || this.wishedIn === this.stage.id) return;
    this.wishedIn = this.stage.id;
    this.gainXp(Math.max(1, Math.ceil(xpToNext(this.level) - this.xp)));
    const P = this.player.position;
    this.fx.number(P.clone().setY(P.y + this.cfg.height * 1.3), 'WISH!', '#ffd23a', 22);
    this.hud.toast('Your wish came true: a free level-up!', 1800);
  }

  // stack-buff: an event adds a stack to every buff that answers it (up to its most) and restarts its time
  buff(event) {
    if (!event) return;
    for (const b of this.mods.buffs) {
      if (b.event !== event) continue;
      const B = (this.buffs[b.key] ||= { n: 0, t: 0 });
      B.n = Math.min(b.stacks, B.n + 1); B.t = b.time;
    }
  }

  // charged-shot: holding "rooted" or "moving" long enough charges the next lightning shot (bubbles.js
  // elementVolley spends it); the bell crackles while one waits
  charge(dt, P, A, s) {
    const C = this.charged;
    C.chain = C.strike = 0; C.dmg = 1; C.keys.length = 0;
    for (const W of this.mods.charged) {
      const held = W.when === 'rooted' ? this.stillT > 0 : P.fullSpeed;
      const t = this.chargeT[W.key] = held ? (this.chargeT[W.key] || 0) + dt : 0;
      if (t < W.time) continue;
      C.chain += W.chain; C.strike = Math.max(C.strike, W.strike); C.dmg = Math.max(C.dmg, W.dmg); C.keys.push(W.key);
    }
    const ready = C.keys.length > 0 && (A?.kind === 'lightning' || A?.kind === 'prism');   // a lightning shot or a Light Beam spends it
    if (ready && !this.bubbles.charge) { this.fx.number(P.position.clone().setY(P.position.y + this.cfg.height * 1.2), 'CHARGED', A.kind === 'prism' ? LOOK.color('prism-crit', '#e8ffff') : LOOK.color('number-lightning', '#fff27a'), 14); sfx.gadgetStatic(); }
    this.bubbles.charge = ready ? C : null;
    if (ready) this.bubbles.looks.gather(A.kind, (this._chargeAt ||= new THREE.Vector3()).copy(P.position).setY(P.position.y + this.cfg.height * 0.75), 0.7, s.bubbleSize);
  }

  onKill({ targetId, pos: c, r, xp: baseXp, elite, floor = c.y, by, statuses = {}, silent, golden, bug }) {
    this.kills++;
    // golden-bubble coin (Gold Ring): a bug a golden attack finished drops a gold coin worth several times its XP
    const Gc = this.mods.bubbles.golden;
    if (golden && Gc?.coin && baseXp > 0 && this.xpDrops.gem(c, Math.round(baseXp * Gc.coin))) {
      this.fx.burst(c, ['#ffd23a', '#fff4c0'], 10, 0.0025, 0.25, floor); sfx.goldCoin();
      this.fx.number(c.clone().setY(c.y + r * 3), 'GOLD', '#ffd23a', 16);
    }
    this.buff('kill');
    if (bug?.T?.fly) floor = this.enemies.floorBelow(c, floor, 3, 0.01);   // a flier died in the air: what it leaves (puddle, Treasure, ...) lands on the floor under it
    if (targetId != null && targetId === this.gadgets.wantedId) this.wantedKill(c, r, floor);
    if (this.mods.spreadStatuses && bug) this.domino(bug, c);   // spread-statuses (Domino)
    // bounty (Chore List): the bug with the gold target pays out for the rest of the run
    const B = this.mods.bounty;
    if (B && targetId != null && targetId === this.gadgets.bountyId) {
      this.gadgets.bountyPaid(c);
      const had = this.growTotal.bounty || 0, paid = Math.max(0, Math.min(B.amount, B.cap - had));   // growTotal: what it has given, and what the pause menu shows (treasure-bag.js)
      this.growTotal.bounty = had + paid;
      this.grown[B.stat] = (this.grown[B.stat] || 0) + paid;
      if (paid) this.fx.number(c.clone().setY(c.y + r * 3), `+${paid}`, '#ffd23a', 18, { stat: B.stat });
    }
    // ghosts (Glow-in-the-Dark Star): now and then a cleared bug rises again on your side
    const Gh = this.mods.ghosts;
    if (Gh && !silent && Math.random() < Gh.chance) this.gadgets.ghost(c, Gh);
    // on-kill-of: a bug that died with a status (or to `by`) sets off the block where it fell
    for (const K of this.mods.killsOf) {
      if ((K.status && !(statuses[K.status] >= K.stacks)) || (K.by && K.by !== by)) continue;
      const feet = new THREE.Vector3(c.x, floor, c.z);
      const ctx = { feet, center: c, facing: this.player.facing, power: this.power, mods: this.mods, statuses, heal: (n) => this.heal(n, false, true, 'effect'),
        dropXp: (n) => this.xpDrops.drop(feet, 1, n), bubbleRing: (n, k) => this.bubbles.ring(c, n, this.S.bubbleDamage * k, this.S, this.mods),
        splash: (k) => this.bubbles.confetti(c, k, this.S, this.mods),
        dash: (k, time, ef) => this.dash(k, time, ef), pulse: (k) => this.player.avatar?.pulse(k) };
      for (const ef of K.effects) this.gadgets.fire(ef, ctx);
    }
    const combo = juice.kill();
    if (combo === 5 || combo === 25 || combo % 10 === 0) {
      const ms = this.musicState(), rec = recordingOf(ms), track = rec ? TRACKS[rec] : null;
      const root = track ? track.root : (ms.song ? SONGS[ms.song]?.chords?.[0]?.root ?? null : null);
      const bpm = track?.bpm || this.bpm || 120;
      const delay = nextSixteenthDelay(this.song?.beat?.(), bpm);
      sfx.combo(combo, { root, delay });
    }
    if (combo % 10 === 0 || combo === 25) {
      const col = combo >= 50 ? LOOK.color('combo-t3', '#ff6ef0') : combo >= 25 ? LOOK.color('combo-t2', '#ff9a3c') : LOOK.color('combo-t1', '#70f6ff');
      this.fx.number(c.clone().setY(c.y + r * 3), `${combo} COMBO!`, col, 22);
      if (combo === 10 || combo === 25 || combo % 50 === 0) {
        this.player.avatar?.joy?.(0.32);
        juice.bloomPulse(LOOK.num('bloom-pulse-combo', 0.25));
      }
    }
    // the act's own xpMult rounds as before (act rates stay); Treasure and combo bonuses carry their fraction to the next kill, so Lucky Penny pays on 1 XP bugs
    const exact = Math.round(baseXp * (this.stage.xpMult || 1)) * this.mods.xpMult * juice.bonus + this.xpFrac;
    const xp = Math.floor(exact + 1e-9);
    this.xpFrac = exact > 0 ? Math.max(0, exact - xp) : 0;
    if (xp > 0) {                     // some bugs are worth nothing (a nest's wasps)
      this.xpDrops.drop(c, 1, xp);
      this.fx.number(c.clone().setY(c.y + r * 1.5), `+${xp} XP`, '#ffe27a', elite ? 20 : 14);
      this.stop('xp', () => [{ at: new THREE.Vector3(c.x, floor, c.z) }, { sel: '#hud .xp' }]);   // a first run: the first droplet, and the bar it fills
    }
    if (this.mods.healOnKill) { if (this.health < this.S.health) this.buffLooks.sip(c); this.heal(this.mods.healOnKill, false, true, 'heal-on-kill'); }
    this.grow(c, !!elite);
    // crumb-on-kill: now and then a bug leaves a Health crumb to pick up
    const cr = this.mods.crumbs;
    if (cr && Math.random() < cr.chance) this.crumbs.drop(c, cr.health);
    for (const L of this.mods.leaves) if (L.every ? this.nth(L.event, L.every) : Math.random() < L.chance) {   // leave-on-kill: a bigger thing that waits where the bug fell
      const pool = this.left[L.look], n = pool.list.length; pool.drop(c, 1);
      if (pool.list.length > n) pool.list[n].k = L.look === 'dust' ? 5 : 4;   // a 2 cm dust bunny, a 1.5 cm meatball: big enough to swim for
    }
    // crumb-on-kill drop="level" (Jackpot): now and then a big XP gem worth the rest of the level
    if (this.mods.jackpot && Math.random() < this.mods.jackpot.chance) {
      if (this.xpDrops.gem(c, Math.max(1, Math.ceil(xpToNext(this.level) - this.xp)))) { this.fx.number(c.clone().setY(c.y + r * 3), 'JACKPOT!', '#ffd23a', 20); sfx.combo(10); }
    }
    if (elite) {                         // elites leave a treasure where they fall
      this.buff('elite-kill');
      if (this.mods.eliteJump) this.eliteJumpT = this.mods.eliteJump.time;
      this.fx.puff(c, 0xffd23a, r * 3, 0.5);
      if (this.phase === 'explore') this.eliteTreasure(_drop.set(c.x, floor, c.z), 'Elite beaten! It left a Treasure.', 1800);
    }
    if (this.mods.burstOnKill) {this.gadgets.looks.salt(c,this.mods.burstOnKill.radius,true);this.bursts.push(c);}
  }

  // The `every`th time this is asked for `key` (every 20th hit, every 10th kill), counted for the whole run
  nth(key, every) { return (this.growCount[key] = ((this.growCount[key] || 0) + 1) % every) === 0; }

  // grow-on-kills: every N kills a stat grows for good (with a cap: it stops growing once it has added
  // `cap` in all); elite=#true ones count only Elite kills. at: where the kill fell; eliteOnly: a high-ground
  // Elite (eliteDefeated), which plain grow-on-kills never counted
  grow(at, elite, eliteOnly = false) {
    let flown = null;   // look= gains, added up per look: one flight each
    for (const g of this.mods.growth) {
      if (g.elite ? !elite : eliteOnly) continue;
      if (g.cap != null && (this.growTotal[g.key] || 0) >= g.cap) continue;
      const n = (this.growCount[g.key] || 0) + 1;
      this.growCount[g.key] = n % g.kills;
      if (n < g.kills) continue;
      const step = g.cap != null ? Math.min(g.amount, g.cap - (this.growTotal[g.key] || 0)) : g.amount;
      this.growTotal[g.key] = (this.growTotal[g.key] || 0) + step;
      const amount = g.percent ? this.baseStats[g.stat] * step / 100 : step;
      this.grown[g.stat] = (this.grown[g.stat] || 0) + amount;
      if (g.stat === 'health') this.heal(amount, false, false, 'max-health');
      if (g.percent) continue;             // a percent grows in small steps: no number (or burst) for each one
      const P = this.player.position;
      if (g.look) { const F = ((flown ||= {})[g.look] ||= { amount: 0, stat: g.stat }); F.amount += g.amount; continue; }   // its own flight to the jelly, below
      if (!this.fx.low()) this.fx.glow.emit(_foot.set(P.x, P.y + this.cfg.height * 0.7, P.z), this._mileCol ||= new THREE.Color(LOOK.color('milestone-glow', '#f2ffb0')), this.cfg.height * 0.7, this.cfg.height * 0.15, 0.3, 0.9);   // a mint-gold burst at the bell
      this.player.avatar?.pulse?.(0.22); sfx.xp(3, false);
      this.fx.number(P.clone().setY(P.y + this.cfg.height * 1.2), `+${g.amount}`, '#c6ffb0', 17, { stat: g.stat });
    }
    for (const look in flown) this.gadgets.luck.grew(look, at, flown[look].amount, flown[look].stat, this.player, this.cfg.height);   // (luck-looks.js)
  }

  // The Wanted bug is killed (wanted, wanted-up): the next room Treasure comes `pull` s sooner, Hot Hand, Treasure cooldowns
  // trimmed, and a Wanted Elite may leave an extra Treasure. elite: the Elite, when it was one
  wantedKill(c, r, floor, elite = null) {
    const W = this.mods.wanted, U = this.mods.wantedUp;
    this.gadgets.wantedPaid(c);
    if (!W) return;
    const L = this.treasureTimesLeft, at = L[0];
    if (at != null && W.pull > 0) {
      const to = Math.max(this.t, at - W.pull);
      L[0] = to;
      if (at in this.scheduledTreasureSlots) { this.scheduledTreasureSlots[to] = this.scheduledTreasureSlots[at]; if (to !== at) delete this.scheduledTreasureSlots[at]; }   // its reward slot moves with it
      if (this.bonusTreasureAt.delete(at)) this.bonusTreasureAt.add(to);
    }
    if (W.rate && W.time) this.hotHandT = W.time;
    if (U.cooldown) this.trimCooldowns(U.cooldown);
    this.fx.number(c.clone().setY(c.y + r * 3), W.pull ? `WANTED! Treasure ${W.pull} s sooner` : 'WANTED!', '#ffe680', 16);
    if (elite && U.eliteDrop && this.phase === 'explore' && Math.random() < U.eliteDrop) {
      this.placeTreasure(this.spotBeside(elite.base), Infinity, Math.random() * Math.PI * 2);
      this.hud.toast('Black Spot! The Wanted Elite left an extra Treasure.', 2200);
    }
  }
  // every Treasure cooldown `s` s nearer (wanted-up cooldown: Overclocked Hoard): timers, when-hit, squeaks, reflect, land-heal,
  // wall-spring, wake, and the gadgets' own (the mouse, the spotlight, the bounty)
  trimCooldowns(s) {
    const T = this.gadgets.t;
    for (const k of [...this.mods.timed.map((x) => x.key), 'mouse', 'spotlight', 'bounty']) if (T[k] != null) T[k] = Math.max(0, T[k] - s);
    for (const k in this.hurtCd) this.hurtCd[k] -= s;
    this.squeakCd = this.squeakCd.map((x) => x - s);
    this.reflectAt -= s; this.spoutAt -= s; this.wallSpringAt -= s; this.wake.lastIgnite -= s;
  }

  // One of the high-ground elites (elites.js) is beaten
  eliteDefeated(e) {
    this.buff('elite-kill');
    this.grow(e.base, true, true);
    if (this.mods.eliteJump) this.eliteJumpT = this.mods.eliteJump.time;
    this.challenges.eliteKills++;
    this.earnEarly();
    const list = this.challenges.elites[this.act] ||= [];
    if (this.phase === 'explore' && this.t < this.duration && !list.includes(e.spec.kind)) {
      list.push(e.spec.kind);
      if (this.act === 1 && list.length === 3 && this.t < 180) this.challenges.early = true;
    }
    this.kills++;
    this.elitesBeaten++;
    if (this.eliteLog.length < 32) this.eliteLog.push([e.kind, Math.round(this.t * 10) / 10]);
    if (!this.dev) { addFeats({ elites: 1, [`elite_${e.kind}`]: 1 }); this.earn(PEARLS.elite); }
    this.found('elites', e.kind, e.name);
    if (e.entry && e.entry.id === this.gadgets.wantedId) this.wantedKill(e.base.clone().setY(e.base.y + 0.03), 0.03, e.base.y, e);
    juice.feel('elite-kill'); if (ELITE_DOWN[e.kind]) sfx[ELITE_DOWN[e.kind]](); else sfx.boom();   // an Elite's own breaking sound (elites.js KINDS `down`), else the plain boom
    this.eliteTreasure(e.base, this.say.freed(e.name, ELITE_SELF[e.kind] || 'itself', e.spec.area), 2400);
  }

  // What a one-off toast calls the Treasure that set the effect (mods.owners, content.js): in a world with its own
  // words (content/worlds/), that Treasure's name there; in the game as shipped, `fallback`, the toast's own word
  ownerName(key, fallback) { return (CONTENT.world && TREASURES.find((t) => t.id === this.mods.owners?.[key])?.name) || fallback; }

  // A beaten Elite's treasure; with the Goodie Bag (elite-bonus) every `every`th Elite leaves a second one beside it
  eliteTreasure(at, text, ms) {
    const first = this.dropTreasure(at), B = this.mods.eliteBonus;
    // in the new world the color comes back into it first, with nothing over it, and it looks at you; then the line, low on the screen
    const says = (line) => (this.wild ? this.hud.tells(line, LOOK.num('elite-freed-ms', 3600), LOOK.num('elite-freed-wait', 4000)) : this.hud.toast(line, ms));
    if (!B) return says(text);
    const n = this.growCount.goodieBag = (this.growCount.goodieBag || 0) + 1;
    if (n % B.every) return says(`${text} ${this.ownerName('eliteBonus', 'Goodie Bag')}: next one.`);
    const bonus = this.spotBeside(first);
    this.placeTreasure(bonus, Infinity, Math.random() * Math.PI * 2);
    this.buffLooks.goodie(first, bonus);
    says(`${this.ownerName('eliteBonus', 'Goodie Bag')}! It left two Treasures.`);
  }

  // stomp (Pogo Stick): the jelly's underside falling from `from` to `to` (after a drop) through the top of
  // a bug close enough under it stomps the nearest such bug: a plain hit (no crit, no on-hit effects),
  // harder for each stomp in a row, and the jelly bounces back up (player.bounce, never a landing)
  stomp(from, to) {
    const T = this.mods.stomp, P = this.player;
    if (!T || (this.phase !== 'explore' && this.phase !== 'boss')) return false;
    let best = null, bestD = Infinity, top = 0;
    for (const e of this.enemies.list) {
      if (e.dead || e.proxy?.immune || e.under) continue;   // a shielded or rising boss is no step to spring off
      const r = e.hitR || e.r, c = this.enemies.center(e, _bug), t = e.proxy?.stompTop ?? c.y + r;   // a boss names the top of its back (stompTop) so a plain jump can reach it
      if (t > from || t < to || P.peakY - t < T.drop) continue;
      const d = Math.hypot(c.x - P.position.x, c.z - P.position.z);
      if (d <= this.cfg.radius + r + T.reach && d < bestD) { best = e; bestD = d; top = t; }
    }
    if (!best) return false;
    const n = this.stompChain = (this.stompChain || 0) + 1, k = Math.min(T.most, T.dmg + T.step * (n - 1));
    const at = this.enemies.center(best).setY(top), friendly = LOOK.color('friendly', '#5ff0ff');
    bus.emit('damage_taken', { targetId: best.id, amount: this.power * k, color: friendly, source: 'stomp' });
    if (!best.proxy) {   // Elites and the boss are neither squashed nor give a safe moment
      bus.emit('status_applied', { targetId: best.id, status: 'squash', duration: LOOK.num('stomp-squash-time', 0.3) });
      this.iFrames = Math.max(this.iFrames, T.safe);
    } else if (best.proxy.def?.touch) this.touchAt.set(best.proxy.kind, this.t + this.cfg.touchGap);   // (springing off a corrupted Elite is not touching it)
    // feel: sparks off its back, droplets off the bell, STOMP and the chain over the jelly, a boing a step higher each time
    this.fx.impact(at, this.friendly, LOOK.num('stomp-spark', 0.02) * (1 + 0.1 * (n - 1)), 8 + n);
    this.fx.burst(_drop.copy(at), [LOOK.color('jump-splash', '#cfefff'), '#ffffff'], 6, this.cfg.radius * 0.1, 0.3, this.enemies.floorBelow(at, best.pos.y));
    this.fx.number(_drop.copy(P.position).setY(top + this.cfg.height * 1.2), n > 1 ? `STOMP ×${n}` : 'STOMP', friendly, 16 + 2 * Math.min(n, 5));
    juice.feel('hit-big');
    sfx.stomp(n - 1);
    P.bounce(top, LOOK.num('stomp-squeeze', 0.8));
    return true;
  }

  // A ring along the ground (Cotton Ball): it stings bugs on the ground, never one in the air
  // push (m): a gust ring (Updraft), blasting everything in it that far away from you; no push is the cotton puff
  // landing-burn (Fanned Flames): the draft feeds every flame in reach (Burn's power is Attack damage x 4.5). Shown as a ring of
  // flame out to its real reach, embers thrown outward, a lick on each bug it lights and a whoosh; blue with Blue Flame
  burnDraft(LB, ep) {
    const P = this.player.position, L = this.bubbles.looks, blue = L.isBlue(ep), F = L.firePalette(blue), fx = this.fx;
    fx.ring(_drop.set(P.x, P.y + 0.004, P.z), F.edge.getHex(), LB.radius, LOOK.num('fire-land-ring-life', 0.28));   // the whole reach, even over nothing (kept in Reduce effects: it is the reach)
    let lit = 0;
    for (const e of this.gadgets.near(P, LB.radius)) {
      this.bubbles.ignite(e, this.power * 2.5, ep, 1, 1);
      L.fireLaunch(this.enemies.center(e, _near), e.r * 0.7, blue); lit++;
    }
    if (!fx.low() && !juice.calm) {   // embers off the ring (decoration: not on Low graphics or Reduce effects)
      const n = LOOK.num('fire-land-embers', 6), speed = LB.radius / LOOK.num('fire-land-ember-life', 0.3);
      for (let k = 0; k < n; k++) {
        const a = k / n * Math.PI * 2;
        _near.set(Math.cos(a) * speed, speed * 0.35, Math.sin(a) * speed);
        fx.glow.emit(_drop.set(P.x + Math.cos(a) * LB.radius * 0.3, P.y + 0.006, P.z + Math.sin(a) * LB.radius * 0.3), k % 2 ? F.ember : F.flame, LOOK.num('fire-land-ember-size', 0.006), 0.001, LOOK.num('fire-land-ember-life', 0.3), 0.9, _near, 0.2);
      }
    }
    sfx.fireFlare(lit ? 0.9 : 0.5);   // (fireLaunch is the fireball's flight voice)
  }

  shockwave(c, radius, dmg, color, push = 0) {
    if (push > 0) {
      this.fx.ring(_drop.copy(c).setY(c.y + 0.003), 0xffffff, radius, 0.35);
      for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2; this.fx.wind.streaks(_drop.set(c.x + Math.cos(a) * radius * 0.4, c.y + 0.006, c.z + Math.sin(a) * radius * 0.4), _near.set(Math.cos(a), 0, Math.sin(a)), 1, 0.9, radius * 0.55); }
      this.player.avatar?.pulse(.4); sfx.windLaunch();
    }
    if (dmg > 0 || !push) { this.gadgets.looks.cushion(c,radius);this.player.avatar?.pulse(.3);sfx.gadgetCotton(); }   // (Cotton Ball's look; with Updraft too, both show)
    for (const e of this.enemies.list) {
      if (e.dead || e.under || e.proxy?.immune) continue;
      if (this.enemies.center(e).distanceTo(c) < radius + e.r) {
        if (dmg > 0 && !this.enemies.inAir(e)) { this.gadgets.looks.contact(this.enemies.center(e),this.gadgets.looks.cotton,.008);bus.emit('damage_taken', { targetId: e.id, amount: dmg, color: '#ffd0ec', source: 'shockwave' }); }
        if (push > 0 && !e.dead && !e.proxy) bus.emit('knockback', { targetId: e.id, dir: e.pos.clone().sub(c).setY(0).normalize(), force: push });
      }
    }
  }

  burst(c) {
    const B = this.mods.burstOnKill;
    if (!B) return;
    sfx.gadgetSalt(this.gadgets.bursts.salt(c,B.radius));
    for (const e of this.enemies.list) {
      if (e.dead || e.proxy?.immune || e.under) continue;
      if (this.enemies.center(e).distanceTo(c) < B.radius + e.r) {this.gadgets.looks.contact(this.enemies.center(e),this.gadgets.looks.silver,.006);bus.emit('damage_taken', { targetId: e.id, amount: this.power * B.dmg, color: '#bfe8ff', source: 'burst' });}
    }
  }

  // ------------------------------------------------------------ growth
  gainXp(n) {
    this.purse += n;
    this.xp += n;
    while (this.xp >= xpToNext(this.level)) {
      this.xp -= xpToNext(this.level);
      this.level++;
      this.pendingLevels++;
    }
  }

  // All the XP still on the floor (or on its way) is yours now; end-sweep (Lint Roller) adds its bonus to it and shows the sweep.
  // Returns the XP gained
  // The night ends: XP still on the floor is lost, unless end-sweep (Lint Roller) gathers it
  endNightXp() {
    if (this.mods.endSweep) this.sweepXp(); else this.xpDrops.clear();
  }
  sweepXp() {
    const left = this.xpDrops.list.reduce((n, d) => n + d.value, 0);
    this.xpDrops.clear();
    if (!left) return 0;
    const ES = this.mods.endSweep, got = ES ? Math.round(left * (1 + ES.bonus)) : left;
    this.gainXp(got);
    if (ES) {
      const P = this.player.position, h = this.cfg.height, c = LOOK.color('treasure-lintRoller', '#ffd25a');
      this.fx.glow.emit(new THREE.Vector3(P.x, P.y + h * 0.8, P.z), c, h * 0.9, h * 0.4, 0.5, 0.8);
      this.fx.number(new THREE.Vector3(P.x, P.y + h * 1.6, P.z), `+${got} XP`, c, 20);
      this.player.avatar?.pulse?.(0.3);
      sfx.xpSweep();
    }
    return got;
  }

  levelUp() {
    this.pendingLevels--;
    this.buff('level-up');   // stack-buff "level-up" (Coffee Bean)
    if (this.mods.nightLight) this.gadgets.plugIn(this.player.position, this.mods.nightLight);   // night-light: one plugged in where you are
    // the cards on offer are still owed if the page goes before one is picked (keepProgress): the
    // same ones come back, so a reload isn't a free reroll
    const roll = () => threeOfAKind(this.rollLevelUp(), this.S, Math.random, this.baseStats);
    const owed = this.owedCards.shift();
    this.cardsOnOffer = owed || roll();
    this.choosingCard = true;
    let rerolled = 0;   // rerolls spent on this level-up, for the run log
    sfx.levelUp();   // (the mouse stays held: the pick draws its own cursor, menu-cursor.js)
    // the ding: a gold ring leaves the jelly and the badge pops while the cards wait a beat (ui.js),
    // and the picked card's icon flies into the badge
    const at = this.player.position.clone().setY(this.player.position.y + this.cfg.height * 0.5).project(this.tpc.camera);
    this.hud.levelDing((at.x + 1) / 2 * innerWidth, (1 - at.y) / 2 * innerHeight);
    this.ui.levelUp(this.level - this.pendingLevels, this.cardsOnOffer, this.shownStats, this.rerolls, (card) => {
      const before = this.stats.health;
      this.choosingCard = false;
      const tag = (c) => `${c.stat}-${c.rarity?.id || 'common'}`;
      if (this.cardLog.length < 48) this.cardLog.push([Math.round(this.t * 10) / 10, this.cardsOnOffer.map(tag), tag(card), rerolled]);
      const focus = isFocus(this.challenges.cards[card.stat]);   // the third pick of a card counts double
      applyCard(this.stats, focus ? focused(card) : card, this.baseStats);
      this.challenges.cards[card.stat] = (this.challenges.cards[card.stat] || 0) + 1;
      if (this.stats.health > before) this.heal(this.stats.health - before, false, false, 'max-health');
      this.levelSafeT = this.cfg.levelSafe; this.iFrames = Math.max(this.iFrames, this.levelSafeT);   // runs down only in play, so it starts as the fight moves again
      if (!this.pendingLevels) { this.player.avatar?.joy?.(); juice.bloomPulse(LOOK.num('bloom-pulse-level', 0.45)); }
      this.resume();
    }, () => { this.rerolls--; this.challenges.rerolls++; rerolled++; return (this.cardsOnOffer = roll()); }, this.hud.$('.lvl').getBoundingClientRect(),
    // the reward spin (spin-screen.js): not for cards a reload owes; its filler is real rolls on its own dice
    { first: !owed, ...(!owed && this.spinFirst('levelup')), rollOne: (rng) => this.rollLevelUp(1, rng), luck: this.S.luck, odds: tierOdds('levelup', { luck: this.S.luck, bonus: this.mods.cardRarity }) },
    this.challenges.cards, this.mods.cardChoices < 0 ? { walk: !this.catWalked && (this.catWalked = true) } : null);   // card-choices -1 (Black Cat): the empty slot, its cat walking it once
  }

  // The level-up roll: n cards as a level-up offers them (rng: the reward spin's own dice for its
  // reel filler, which must never move the real roll)
  rollLevelUp(n = Math.max(2, 3 + this.mods.cardChoices), rng = Math.random) {   // card-choices: Notebook +1, Black Cat -1, never under 2
    const skip = [...(this.mods.shield.fromHealth ? ['health', 'regen'] : this.regenGone() ? ['regen'] : []), ...cardsNotFor(this.attack?.kind)];
    return rollCards(this.stats, n, this.mods.cardRarity, this.S.luck, this.S, skip, rng, this.baseStats);
  }

  // A Treasure the player could take now (not owned, or below its top level)
  takeable(t) { return this.owned.count(t.id) < t.levels.length && (!t.needs || this.owned.has(t.needs)) && this.hasStat(t) && this.forAttack(t) && this.fitsHealth(t) && !t.notWith.some((id) => this.owned.has(id)) && !TREASURES.some((o) => o.notWith.includes(t.id) && this.owned.has(o.id)) && (!t.needsNextAct || !!this.nextAct) && (!t.needsLevels || this.levelable().length > 0); }   // not-with: never beside those Treasures, whichever of the two says so; needs-next-act: never in the last act
  // heals= and low-health=: no use at 1 of 1 max Health (Pot Lid: always full); heals="regen": none once Health regen is 0 for good
  fitsHealth(t) { return !((t.heals || t.lowHealth) && this.mods.shield.fromHealth) && !(t.heals === 'regen' && this.regenGone()); }
  regenGone() { return this.mods.noRegen === true || (!!this.mods.noRegen && this.reborn); }   // no-regen (Immortal Jelly: once reborn)

  // Treasures you own that can still go up a level: all that a level given for free may go to
  levelable() { return TREASURES.filter((t) => this.owned.has(t.id) && this.owned.count(t.id) < t.levels.length); }

  // A chest's roll: n Treasures it can hold, at its source's rarity weights (CHEST_WEIGHTS, times chest-rarity-mult's) and
  // your Luck (plus `luck`: a Re-spin's); rng as rollLevelUp above
  rollChest(source = 'room', n = 3, rng = Math.random, luck = 0) {
    const weights = CHEST_WEIGHTS[source], mult = this.mods.chestRarityMult;
    // rollTreasures already supports a weight multiplier; cancel its base weights, retaining Luck.
    const favor = (t) => weights[t.rarity] / treasureTier(t).weight * (mult[t.rarity] ?? 1);
    return rollTreasures(TREASURES.filter((t) => weights[t.rarity] > 0 && this.takeable(t)), n, this.S.luck + luck, favor, rng);
  }

  resume() {
    this.firstRun.picked(this.t);   // a first run: the next stop (and its first Treasure) waits after a pick (first-run.js)
    this.treasureOnOffer = this.upgradeOnOffer = null;   // however a Treasure pick ended (a take, Skip, Trade, Gamble), it isn't owed any more; a Store Coupon's next pick deals its own
    if (!this.ui.open || this.ui.closing) this.onResume?.();
  }

  // a dev mode's run (1 on 1, fight the boss): played as a normal run, and not counted as one
  disqualifyChallenges() { this.challenges.eligible = false; }

  // a dev run: no Pearls, finds, achievements, saved best, run log or leaderboard
  devRun() { this.dev = this.tools = true; this.easy = false; this.challenges.eligible = false; this.firstRun = new FirstRun(false); }

  // Pick 1 of 3 treasures you can still take (takeable) from a treasure chest.
  // source: chest-specific rarity weights (CHEST_WEIGHTS), with no forced minimum rarity
  pickTreasure(title = 'A Treasure', sub = 'Choose a Treasure.', source = 'room', bonusLeft = null) {
    this.chestsOpened++;
    bus.emit('moment', 'chest');
    if (bonusLeft === null) this.actTreasuresOpened++;
    const extra = bonusLeft === null ? (this.actTreasuresOpened === 1 ? this.mods.firstTreasureBonus : 0) : bonusLeft;
    this.treasureMore = extra;   // Store Coupon picks still to come after this one (kept with the pick, keepProgress)
    this.dealTreasures(title, sub, source, this.couponNext(source, extra), bonusLeft !== null, 0);
  }
  couponNext(source, extra) { return extra > 0 ? () => this.pickTreasure(`${this.ownerName('firstTreasureBonus', 'Store Coupon')}!`, 'Choose an extra Treasure.', source, extra - 1) : undefined; }

  // One deal of a Treasure pick: `spun` Re-spins (treasure-respin) used on it so far, each adding its Luck.
  // owed: the ids a reload owes (keepProgress), dealt again as they were instead of a fresh roll
  dealTreasures(title, sub, source, then, bonus, spun, owed = null) {
    const M = this.mods, luck = spun * M.treasureRespin.luck;
    // three of a kind (or spin-match's pair): one goes up a rarity, from anything takeable (chest weight or not)
    let left = owed ? owed.map((id) => TREASURES.find((t) => t.id === id)).filter((t) => t && this.takeable(t))
      : shuffle(threeOfAKindTreasures(this.rollChest(source, 3, Math.random, luck), TREASURES.filter((t) => this.takeable(t)), Math.random, M.spinMatch));
    if (!left.length) { if (bonus || owed) this.resume(); return; }
    this.treasureOnOffer = { title, sub, source, bonus, spun, more: this.treasureMore || 0, ids: left.map((t) => t.id) };   // owed if the page goes before the pick ends (keepProgress)
    left = left.map((t) => this.atNext(t));
    const pool = TREASURES.filter((t) => CHEST_WEIGHTS[source][t.rarity] > 0 && this.takeable(t));   // what the chest could hold (the Luck panel's odds)
    const L = this.S.luck + luck;
    this.offer(title, sub, left, then, { kind: 'treasure', ...(!spun && this.spinFirst('treasure')), rollOne: (rng) => this.rollChest(source, 1, rng, luck), luck: L, odds: tierOdds('treasure', { luck: L, source, pool, rarityMult: M.chestRarityMult }) }, false,
      (shown) => this.treasureActions(title, sub, source, then, bonus, spun, shown));
  }

  // A Treasure as a pick's card shows it: the level it'd be (`at`), what that level gives, and what the level you have gives (`was`), if you do
  atNext(t) {
    const at = this.owned.count(t.id) + 1;
    return { ...t, tier: treasureTier(t), at, text: t.levelText[at - 1], was: t.levelText[at - 2] };
  }

  // The Plunder Jelly's buttons on a Treasure pick (treasure-respin, spin-option): [{ id, label, key, disabled, run(done) }].
  // run(done): done(i) plays the pick's outro (i: the won card, -1 none, 'all' every card) when the pick ends there
  treasureActions(title, sub, source, next, bonus, spun, shown) {
    const then = next || (() => this.resume()), M = this.mods, R = M.treasureRespin, T = M.spinOptions.trade, Gm = M.spinOptions.gamble, out = [];
    if (R.count) out.push({ id: 'respin', label: `Re-spin (${R.count - spun})`, key: 'R', disabled: spun >= R.count,
      run: () => { sfx.respin?.(); this.dealTreasures(title, sub, source, next, bonus, spun + 1); } });
    const RR = this.rerollAction(() => this.dealTreasures(title, sub, source, next, bonus, spun), R.count ? 'E' : 'R');
    if (RR) out.push(RR);
    if (T) {
      const can = this.tradeable().length > 0;
      out.push({ id: 'trade', label: can ? `Trade: level up ${T.count}` : 'Trade (none can level up)', key: 'T', disabled: !can, run: (done) => { done(-1); this.trade(T.count); then(); } });
    }
    if (Gm && Gm.takes > 0) out.push({ id: 'gamble', label: `Gamble: 1 in 2 for ${Math.min(Gm.takes, shown.length)}`, key: 'G', run: (done) => this.gamble(Gm, shown, then, done) });
    return out;
  }

  // treasure-reroll (Receipt): a Reroll button on Treasure picks that spends one of the level-up rerolls on a fresh deal
  // (again(): the same pick dealt again, not another chest opened). Its key: R, or E beside a Re-spin
  rerollAction(again, key = 'R') {
    if (!this.mods.treasureReroll) return null;
    return { id: 'reroll', label: `Reroll (${this.rerolls})`, key, disabled: this.rerolls <= 0,
      run: () => { this.rerolls--; this.challenges.rerolls++; sfx.respin?.(); again(); } };
  }

  // Treasures Trade can level up: ones you own with a level to go (never a Legendary)
  tradeable() { return this.levelable().filter((t) => t.rarity !== 'legendary' && this.takeable(t)); }
  // spin-option "trade" (Pawn Shop): the offer is skipped and `n` random Treasures you own go up a level
  trade(n) {
    const can = shuffle(this.tradeable()).slice(0, n);
    for (const t of can) this.gain(t);
    this.hud.toast(`Traded up: ${can.map((t) => t.name).join(', ')}.`, 2400, '', can);
  }
  // spin-option "gamble": a 1 in 2 chance. Won: take `takes` of the offered Treasures
  // (each checked again as its turn comes: taking one can rule out another); lost: none, and its stats for the act. Never costs Health
  gamble(Gm, shown, then, done) {
    if (Math.random() < 0.5) {
      sfx.gambleWin?.();
      const want = Math.min(Gm.takes, shown.length);
      if (want >= shown.length) {
        done('all');
        const left = [];
        for (const t of shown) { if (!this.takeable(t)) { left.push(t.name); continue; } this.pickedOffer(t.id); this.gain(t); this.twin(t); }
        this.hud.toast(left.length ? `Jackpot! Took ${shown.length - left.length} Treasure${shown.length - left.length > 1 ? 's' : ''}. ${left.join(' and ')} can't go with them.` : `Jackpot! Took all ${shown.length} Treasures!`, 2400);
        then();
        return;
      }
      const more = (left, n) => this.ui.choose('Gamble won!', `Choose ${n} more Treasure${n > 1 ? 's' : ''}.`, left, (t) => {
        this.pickedOffer(t.id);
        this.gain(t);
        this.twin(t);
        const rest = left.filter((x) => x !== t && this.takeable(x));
        if (n > 1 && rest.length) more(rest, Math.min(n - 1, rest.length)); else then();
      }, (t) => this.treasureSlot(t));
      more(shown, want);
      return;
    }
    done(-1);
    sfx.gambleBust?.();
    const base = this.baseStats, A = this.actBonus, said = [];
    if (Gm.speed) { A.moveSpeed = (A.moveSpeed || 0) + base.moveSpeed * Gm.speed / 100; said.push(`+${Gm.speed}% Move speed`); }
    if (Gm.damage) { A.bubbleDamage = (A.bubbleDamage || 0) + base.bubbleDamage * Gm.damage / 100; said.push(`+${Gm.damage}% Attack damage`); }
    this.hud.toast(`Gamble busted!${said.length ? ` ${said.join(' and ')} for this act.` : ''}`, 2400);
    then();
  }

  // The Boss reward: a Legendary pick of three from the Legendary treasures you can take, the
  // evolutions not taken yet among them (docs/jelly-types/spec-legendaries.md)
  // owed: the ids a reload owes (backToWin), offered again as they were
  pickLegendary(title, sub, then = () => this.resume(), owed = null) {
    const can = (t) => t.rarity === 'legendary' && this.takeable(t);
    const evos = EVOLUTIONS.filter((e) => !this.evolved.includes(e.id) && this.forAttack(e));
    const all = [...TREASURES.filter(can), ...evos], left = owed ? all.filter((t) => owed.includes(t.id)) : shuffle(all).slice(0, 3);
    if (!left.length) { then(); return; }
    this.dealLegendary(title, sub, then, left, all);
  }
  // One deal of the Legendary pick; a reroll (Receipt) deals three others where there are more to choose from
  dealLegendary(title, sub, then, left, all) {
    this.keepPick('gift', left);
    const again = () => this.dealLegendary(title, sub, then, [...shuffle(all.filter((t) => !left.includes(t))), ...shuffle(left)].slice(0, 3), all);
    this.offer(title, sub, shuffle(left).map((t) => (t.levels ? this.atNext(t) : { ...t, tier: treasureTier(t) })), then, null, true, () => [this.rerollAction(again)].filter(Boolean));
  }

  // a throw's somersault (radians, about the jelly's middle): eases out to whole turns as the tumble ends; none under Reduce effects
  thrownSpin() {
    if (!(this.tumbleT > 0) || !this.tumbleMax || this.stillScreen()) return 0;
    const u = 1 - this.tumbleT / this.tumbleMax;
    return Math.PI * 2 * LOOK.num('jelly-thrown-turns', 1) * (1 - (1 - u) ** 2);
  }
  stillScreen() { return juice.calm || !!this.fx.reducedMotion?.matches; }

  // idle-flash (Camera Flash): charges while the attack is ready but has nothing to fire at (its timer full and waiting);
  // the bell gathers cool light as it fills and pings once full. Firing at something, it never charges, but keeps what it has.
  flashCharge(dt, polyp, A) {
    const F = this.mods.idleFlash, B = this.bubbles;
    const ready = A?.kind === 'tentacle' ? this.lash.timer >= 1 : !A || A.kind === 'bubble' ? B.timer >= 1 : (B.elTimers[A.kind] ?? 0) >= 1 && !B.windCharge;
    if (polyp || !(this.phase === 'explore' || this.phase === 'boss')) return;
    if (ready) this.flashT = Math.min(F.charge, this.flashT + dt);
    const k = this.flashT / F.charge, bell = this._mouth;
    if (k >= 1 && !this.flashFull) {   // full: a glint and a quiet ready chime
      this.flashFull = true;
      sfx.cameraReady();
      this.fx.glow.emit(bell, this.flashColor(), 0.03, 0.005, 0.25, 1);
    }
    if (this.flashT > 0 && !this.stillScreen() && !this.fx.low()) this.fx.glow.hold(bell, this.flashColor(), 0.016 + 0.034 * k, 0.4 + 0.6 * k);   // the bell holds the light it has gathered
  }
  flashColor() { return (this._flashCol ||= new THREE.Color(LOOK.color('treasure-cameraFlash', '#f4fdff'))); }
  // The flash, where the hit that spent the full charge landed (the frame after it: never a hit inside a hit): every enemy
  // within the radius takes the damage, a Stun and a shove; a shutter flash there and a ring out to the real edge
  cameraFlash(hit) {
    const F = this.mods.idleFlash, E = this.enemies, P = this.player, col = this.flashColor();
    if (!F) return;
    const at = _flashAt.copy(hit), floor = E.floorBelow(at, at.y);
    const lit = E.list.filter((e) => !e.dead && !e.under && !e.proxy?.immune && E.center(e, _flashBug).distanceTo(at) - e.r <= F.radius);
    const dmg = this.S.bubbleDamage * F.dmg, calm = this.stillScreen();
    this.fx.impact(at, col, 0.06, calm ? 4 : 14);
    this.fx.glow.emit(at, col, F.radius * 0.6, F.radius * 0.2, 0.12, calm ? 0.35 : 1);   // the flash itself (dimmer under Reduce effects: no full-screen strobe)
    this.fx.ring(_flashFloor.copy(at).setY(floor + 0.003), col, F.radius, LOOK.num('flash-ring-life', 0.32));
    P.avatar?.pulse?.(0.85);
    juice.feel('impact');
    sfx.cameraFlash(1);
    for (const e of lit) {
      if (e.dead) continue;   // (another's hit just killed it)
      const c = E.center(e, _flashBug);
      const dir = c.clone().sub(at).setY(0);
      if (dir.lengthSq() < 1e-6) dir.copy(c).sub(P.position).setY(0);   // the one it landed on: straight on from you
      dir.normalize();
      this.gadgets.looks?.contact?.(c, col, 0.012);
      bus.emit('damage_taken', { targetId: e.id, amount: dmg, color: '#f4fdff', source: 'flash', feedback: { dir } });
      if (F.stun > 0 && !e.dead) bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: F.stun });
      if (!e.dead && !e.proxy && !e.T.fly) bus.emit('knockback', { targetId: e.id, dir, force: knockFor(dmg) });
    }
    this.fx.number(at.clone().setY(at.y + this.cfg.height), 'FLASH', '#f4fdff', 16);
    if (!calm && !this.fx.low()) for (let i = 0; i < 10; i++) {   // aftermath: motes settling round the rim
      const a = i / 10 * Math.PI * 2;
      this.fx.glow.emit(_flashBug.set(at.x + Math.cos(a) * F.radius, floor + 0.03, at.z + Math.sin(a) * F.radius), col, 0.008, 0.002, 0.6, 0.6, _flashDown);
    }
  }

  // spread-statuses (Domino): a dying bug's statuses, as they stood, go to the nearest few ordinary bugs round it,
  // each tied to it by a quick streak, with a clack of tiles (nothing at all if it had none)
  domino(dead, c) {
    const D = this.mods.spreadStatuses, E = this.enemies;
    if (dead.proxy || dead.elite) return;
    const timers = { mark: dead.markT, chill: dead.chillT, slow: dead.slowT, stun: dead.stunT, freeze: dead.freezeT, trap: dead.trapT };
    const dots = this.bubbles.burning.get(dead)?.t > 0 || this.bubbles.poisoned.get(dead)?.t > 0 || this.bubbles.frostbitten.get(dead)?.t > 0 || this.lash.venom.get(dead)?.t > 0;
    if (!dots && !Object.values(timers).some((t) => t > 0)) return;
    const near = [];
    for (const e of E.list) {
      if (e === dead || e.dead || e.proxy || e.elite || e.under) continue;
      const d = E.center(e, _flashBug).distanceTo(c) - e.r;
      if (d <= D.range) near.push([d, e]);
    }
    near.sort((a, b) => a[0] - b[0]);
    const to = near.slice(0, D.count).map((x) => x[1]);
    if (!to.length) return;
    // the streaks and tiles take the colour of the status that went: the first of Burn, Chill/Freeze, Poison, Bleed, Mark, Stun
    const B = this.bubbles, D2 = (this._dominoCols ||= Object.fromEntries(Object.entries({ burn: '#ffa65a', chill: '#bff4ff', poison: '#7aff4a', bleed: '#ff2a4a', mark: '#ffe27a', stun: '#fff27a', other: '#a7e4ff' }).map(([k, v]) => [k, new THREE.Color(LOOK.color(k === 'other' ? 'treasure-domino' : 'treasure-domino-' + k, v))])));
    const col = B.burning.get(dead)?.t > 0 ? D2.burn : timers.freeze > 0 || timers.chill > 0 || B.frostbitten.get(dead)?.t > 0 ? D2.chill : B.poisoned.get(dead)?.t > 0 ? D2.poison
      : this.lash.venom.get(dead)?.t > 0 ? D2.bleed : timers.mark > 0 ? D2.mark : timers.stun > 0 ? D2.stun : D2.other;
    const gap = LOOK.num('treasure-domino-gap', 0.04), from = c.clone();
    to.forEach((e, i) => {
      for (const status of ['chill', 'slow', 'stun', 'freeze']) if (timers[status] > 0) bus.emit('status_applied', { targetId: e.id, status, duration: timers[status] });
      if (timers.mark > 0) bus.emit('status_applied', { targetId: e.id, status: 'mark', duration: timers.mark, more: dead.markMore ?? 0.5 });
      if (timers.trap > 0) this.bubbles.trapBug(e, timers.trap);
      if (timers.freeze > 0) bus.emit('enemy_frozen', { targetId: e.id, pos: E.center(e), r: e.r });
      this.bubbles.copyStatuses(dead, e);
      this.lash.copyBleed(dead, e);
      const p = E.center(e).clone(), L = this.gadgets.looks, floor = E.floorBelow(p, p.y);
      this.gadgets.bursts.at(i * gap, () => {   // a cascade: each bug's streak, flash and tile a beat after the last
        L.streak(from, p, col, LOOK.num('treasure-domino-streak', 0.003), 0.3);
        L.contact(p, col, 0.016);
        const t = p.clone().setY(floor), back = from.clone().setY(floor).sub(t), d = back.length();   // the tile stands just in front of the bug, toward the one that died, so its body never hides it
        if (d > 1e-4) t.addScaledVector(back, Math.min(0.5, e.r * 1.6 / d));
        L.tile(t, from, col, floor);
      });
    });
    sfx.dominoClack(to.length);
  }
  // wall-spring (Doorstop): a head-on bump springs you back off the wall's face at your (boosted) Move speed, a burst of
  // speed and a moment you can't be hurt; a bright twang where you hit. Then a cooldown (Pocket Watch shortens it)
  wallSpring(normal, point) {
    const W = this.mods.wallSpring, P = this.player;
    if (!W || this.t < this.wallSpringAt || this.phase === 'dead') return;
    this.wallSpringAt = this.t + W.cooldown * (this.mods.cooldownScale ?? 1);
    this.wallSpeedT = W.time; this.wallSpeedK = W.speed / 100;
    this.cantBeHurt(W.invuln);
    const sp = this.cfg.walkSpeed * this.S.moveSpeed;
    P.velocity.x = normal.x * sp; P.velocity.z = normal.z * sp;
    P.avatar?.pulse?.(0.9);
    juice.feel('hit');
    sfx.doorstopSpring();
    const col = (this._wallCol ||= new THREE.Color(LOOK.color('treasure-doorstop', '#6be7ff')));
    this.fx.impact(point, col, 0.03, 12);
    if (!this.stillScreen() && !this.fx.low()) {   // a fan of streaks off the wall, the way you're thrown
      const L = this.gadgets.looks, at = _wallAt.copy(point);
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.35, c = Math.cos(a), s = Math.sin(a);
        L?.streak?.(at, _wallTo.set(at.x + (normal.x * c - normal.z * s) * 0.05, at.y + 0.005, at.z + (normal.x * s + normal.z * c) * 0.05), col, 0.0012, 0.2);
      }
    }
  }
  // fall-slow (Feather): while you fall, a few pale motes drift up past the bell, so the slow fall reads as held up
  featherMotes(P, dt) {
    if (P.grounded || P.climbing || P.velocity.y > -0.02 || this.stillScreen() || this.fx.low()) { this.featherT = 0; return; }
    if ((this.featherT = (this.featherT || 0) - dt) > 0) return;
    this.featherT = LOOK.num('feather-mote-every', 0.08);
    const a = Math.random() * Math.PI * 2, r = this.cfg.radius * (0.8 + Math.random() * 0.5);
    _featherAt.set(P.position.x + Math.cos(a) * r, P.position.y + this.cfg.height * (0.3 + Math.random() * 0.5), P.position.z + Math.sin(a) * r);
    _featherUp.set(0, 0.05 + Math.random() * 0.03, 0);
    this.fx.glow.emit(_featherAt, _featherCol.set(LOOK.color('treasure-feather', '#e6f7ff')), 0.014, 0.004, 0.6, 0.8, _featherUp);
  }
  // a first run's one extra line on its first spin of each kind (first-run.js); null once told, or when no spin plays
  spinHint(kind) { return this.ui.spinOn ? this.firstRun.spinHint(kind) : null; }
  // the spin's first-run extras: the sign's line, and a stop card over the landed machine (the game is paused by the pick already)
  spinFirst(kind) {
    const h = this.spinHint(kind);
    if (!h) return null;
    const id = h.id;
    return { hint: h.line, explain: id && this.teach ? (close) => {
      if (this.firstRun.taught.has(id)) return close();   // (a reroll's new machine)
      this.teach.show({ id, z: 31, text: STOPS[id].text(), lit: [{ sel: '.jf-spin .sp-luck' }], beside: true, touch: this.touch, onClose: (o) => { this.firstRun.closed(id, this.t, o); close(); } });
    } : null };
  }

  // needs-stat: a treasure offered only once that stat is above 0 (shield treasures need a Shield bar)
  hasStat(t) { return (!t.needsStat || this.S[t.needsStat] > 0)
    && (!t.needsCooldown || cooldownWaits(compileMods(this.owned)).some((s) => s > 1)); }   // needs-cooldown: a Treasure of yours has a wait to shorten (1 s or less is an inner limit no card names)
  // not-for: a treasure that does nothing for the jelly type's attack isn't offered (Range for tentacles).
  // and no retired=#true Treasure (the old tentacle ones, now Tentacle Attack upgrades)
  forAttack(t) { return !(t.notFor?.includes(this.attack.kind) || t.retired); }

  // Which pick after the Boss is on screen, kept at once: a reload offers the same one, once
  keepPick(step, choices = null) { this.winPick = { step, ids: choices?.map((c) => c.id) }; if (this.bossWon) this.keepProgress(); }

  // The end of an act (with jelly types): 1 of 3 Attack upgrades from the jelly's pool
  // (content/upgrades.kdl), without ones taken or whose needs= isn't; then: what happens after.
  // next: the act it is for, or null at the start of a run
  // owed: the ids a reload owes (keepProgress), offered again as they were
  pickUpgrade(next, then, owed = null) {
    const pool = CONTENT.upgrades.filter((u) => u.jelly === this.jelly && !this.upgrades.includes(u.id) && (!u.needs || this.upgrades.includes(u.needs)) && (!u.needsTurretElement || this.mods.turretElements.length) && this.fitsHealth(u));
    const left = shuffle(pool).slice(0, 3).map((u) => ({ ...u, tier: UPGRADE_TIER }));
    if (owed) left.splice(0, left.length, ...owed.map((id) => pool.find((u) => u.id === id)).filter(Boolean).map((u) => ({ ...u, tier: UPGRADE_TIER })));
    if (!left.length) { then(); return; }
    if (next) this.keepPick('upgrade', left); else this.upgradeOnOffer = left.map((u) => u.id);   // owed if the page goes before it's taken
    sfx.treasure();
    this.logOffer('upgrade', left);
    this.ui.choose('An Attack upgrade', next ? this.say.grow(next) : 'Choose how your attack grows to start the run.', left, (u) => {
      const before = this.S.health;
      this.pickedOffer(u.id);
      this.upgrades.push(u.id);
      this.found('upgrades', u.id, u.name);
      if (this.S.health > before) this.heal(this.S.health - before, false, false, 'max-health');
      this.health = Math.min(this.health, this.S.health);
      this.ui.treasure(u);
      then();
    }, null, null, then);
  }

  // The Treasure book (collection.js): note a find, and list it for the end screen when it's a first
  markNew(kind, choices) { return choices.map((c) => ({ ...c, fresh: !this.dev && !isFound(c.evolution ? 'evolutions' : kind, c.id) })); }
  // (true when it's a first)
  found(kind, id, label = id) { if (!this.dev && discover(kind, id)) { this.newFinds.push({ kind, id, label }); return true; } return false; }

  // spin: the reward spin's { kind, rollOne, odds, luck } (ui.choose), or none
  // Balance facts: what a pick showed and what was taken (the entry's last item is filled in by the pick; a Skip leaves it empty)
  logOffer(kind, choices) {
    const ids = (list) => list.slice().sort().join(), last = this.offerLog.at(-1);
    if (this.resumed && last && last[0] === kind && !last[3] && ids(last[2]) === ids(choices.map((c) => c.id))) return;   // (a reload's owed pick, again: one offer)
    if (this.offerLog.length < 48) this.offerLog.push([kind, Math.round(this.t * 10) / 10, choices.map((c) => c.id), '']);
  }
  pickedOffer(id) { const o = this.offerLog.findLast((e) => !e[3]); if (o) o[3] = id; }

  // skip: true adds a Skip button (the Legendary pick): nothing taken, the run carries on
  // actions(shown): the pick's own buttons (treasureActions), given the cards as shown
  // skip-treasure (Price Tag): every Treasure pick has a Skip, and skipping pays (skipTreasurePick)
  offer(title, sub, choices, then = () => this.resume(), spin = null, skip = false, actions = null) {
    const K = this.mods.skipTreasure;
    sfx.treasure();
    this.logOffer(spin?.kind === 'treasure' ? 'chest' : 'legendary', choices);
    const shown = this.markNew('treasures', choices).map((c) => (c.evolution ? c : { ...c, changes: this.statChanges(c) }));
    this.ui.choose(title, sub, shown, (t) => {
      this.pickedOffer(t.id);
      if (t.evolution) { this.evolve(t, then); return; }   // (jelly types: an evolution in the Legendary pick)
      this.gain(t);
      this.twin(t);
      then();
      if (!this.ui.open) { this.player.avatar?.joy?.(); juice.bloomPulse(LOOK.num('bloom-pulse-level', 0.45)); }
    }, (t) => this.treasureSlot(t), spin, K ? () => this.skipTreasurePick(then) : skip ? then : null, actions?.(shown), K ? `Skip: ${this.skipPays(', ')}` : null);
  }

  // skip-treasure (Price Tag): a skipped Treasure pick grows your stats for the rest of the run (carried like growth: grown)
  skipTreasurePick(then = () => this.resume()) {
    const K = this.mods.skipTreasure, G = this.grown, before = this.S.health;
    G.bubbleDamage = (G.bubbleDamage || 0) + K.dmg;
    G.fireRate = (G.fireRate || 0) + this.baseStats.fireRate * K.rate / 100;
    G.health = (G.health || 0) + K.health;
    if (this.S.health > before) this.heal(this.S.health - before, false, false, 'max-health');
    this.health = Math.min(this.health, this.S.health);   // (health-to-shield keeps it at 1)
    sfx.goldCoin();
    const at = this.player.position;
    this.fx.number(_flashAt.copy(at).setY(at.y + this.cfg.height * 1.6), this.skipPays('  '), '#ffd23a', 14);
    then();
  }
  skipPays(gap) { const K = this.mods.skipTreasure; return [K.dmg && `+${K.dmg} Attack damage`, K.rate && `+${K.rate}% Fire rate`, K.health && `+${K.health} max Health`].filter(Boolean).join(gap); }

  // twin-copy (Twin Cherries): a Treasure just taken from a pick may gain one more level, rolled
  // against half your Luck; only while it has levels to go. Not a Treasure found
  twin(t) {
    const TC = this.mods.twinCopy;
    if (!TC || !this.takeable(t)) return false;
    if (Math.random() >= Math.min(TC.most, TC.share * Math.max(0, this.S.luck) / 100)) return false;
    this.gain(t, true);
    this.gadgets.luck.cherries(this.player, this.cfg.height, t);
    return true;
  }

  // Treasure `t`, or its next level, with what it gives at once: its rerolls, its max Health and on-treasure-level's stats. None of a pick's bonuses (gain)
  addLevel(t, before = this.S.health) {
    const rerolls = this.mods.extraRerolls, base = this.baseStats;
    if (this.owned.has(t.id)) for (const O of this.mods.onTreasureLevel) this.grown[O.stat] = (this.grown[O.stat] || 0) + (O.percent ? base[O.stat] * O.amount / 100 : O.amount);
    this.owned.add(t.id);
    this.rerolls += Math.max(0, this.mods.extraRerolls - rerolls);   // extra-rerolls (Cassette Tape), treasure-reroll (Receipt): taken mid-act, its extra rerolls come now
    if (this.S.health > before) this.heal(this.S.health - before, false, false, 'max-health');
    this.health = Math.min(this.health, this.S.health);   // health-to-shield takes all but 1
  }

  // One more of Treasure `t` is yours (a pick, a Trade, a Gamble): counted, found, its Health and the toast.
  // twin: Twin Cherries' extra level (not counted as a pick for challenges or a find)
  gain(t, twin = false) {
    this.addLevel(t);
    this.treasuresObtained++;
    // shortcut: retain the first 128 choices per act (normal acts offer far fewer); totals keep counting.
    if (this.pickupLog.length < 128) this.pickupLog.push([t.id, Math.round(this.t * 10) / 10, this.owned.count(t.id)]);   // (a twin level logs as a second take at the same moment)
    if (!twin) {
      this.challenges.treasures++;
      this.earnEarly();
      if (this.challenges.seen.includes(t.id)) this.challenges.duplicate = true;
      else this.challenges.seen.push(t.id);
      this.found('treasures', t.id, t.name);
    }
    if (!twin && this.mods.healOnTreasure && this.health < this.S.health) {   // heal-on-treasure (Get Well Card): a share of max Health back, not scaled by regen-mult
      const P = this.player.position, got = this.health;
      this.heal(this.S.health * this.mods.healOnTreasure, false, false, 'heal-on-treasure');
      this.fx.number(_flashAt.copy(P).setY(P.y + this.cfg.height * 1.6), `+${Math.round(this.health - got)} Health`, '#c6ffb0', 14);
    }
    this.ui.treasure(t, this.owned.count(t.id), twin);
  }

  // Touching a Treasure in the room (as it opens): on-treasure's effects round you and on-treasure-stats' Health and Shield for the act
  treasureOpened() {
    const M = this.mods;
    if (M.onTreasure.length) {
      const P = this.player.position, ctx = { ...this.gadgetCtx(), feet: P, center: P.clone().setY(P.y + this.cfg.height * 0.45), facing: this.player.facing, power: this.power, mods: M };
      for (const T of M.onTreasure) for (const ef of T.effects) this.gadgets.fire(ef, ctx);
    }
    const O = M.onTreasureStats;
    if (!O) return;
    const A = this.actBonus, shield = Math.max(0, Math.min(O.shield, O.shieldMost - (A.shield || 0)));
    if (O.health) { A.health = (A.health || 0) + O.health; this.heal(O.health, false, false, 'max-health'); }
    if (shield) A.shield = (A.shield || 0) + shield;
  }

  // Where a Treasure just picked belongs in the HUD's row, for its icon to fly to (measured once, as it's picked):
  // a Treasure you have already has its slot (its count bumps), a new one goes after the last, wrapping like the row does.
  // A new one's slot stays empty until the icon lands, then the slot pops. null: no slot to fly to (an evolution, a hidden HUD)
  treasureSlot(t) {
    if (t.evolution) return null;
    const row = this.hud.$('.items'), at = row.querySelector(`[data-id="${t.id}"]`), box = row.getBoundingClientRect(), last = row.lastElementChild?.getBoundingClientRect();
    const size = last?.width || at?.getBoundingClientRect().width || (innerHeight < 500 ? 28 : 34), gap = parseFloat(getComputedStyle(row).columnGap) || 5;   // (an empty row: the phone's slot size or the desktop's)
    if (!box.width || this.hud.el.hidden) return null;
    let to = at?.getBoundingClientRect();
    if (!to) {
      const x = last ? last.right + gap : box.left, wrap = last && x + size > box.right + 1;
      to = new DOMRect(wrap ? box.left : x, wrap ? last.bottom + gap : last ? last.top : box.top, size, size);
    }
    // Keep an existing item visible. Only its count bump waits for the flight.
    const slot = () => row.querySelector(`[data-id="${t.id}"]`);
    const hold = new MutationObserver(() => slot()?.classList.add('jf-landing'));
    hold.observe(row, { childList: true });
    const land = () => {
      hold.disconnect();
      slot()?.classList.remove('jf-landing');
    };
    return { to, done: land };
  }

  // ------------------------------------------------------------ a first run's stops (first-run.js, teach-card.js)
  // Freeze the game, dim the picture, light `lit()` (a list of { at: point } or { sel, round }) and say the stop's line,
  // if first-run.js says it is due (once per device, STOP_GAP after the last one, never over a pick or a Boss). True if shown
  stop(id, lit, stay) {
    if (!this.teach || this.ui.open || this.teach.open || this.phase !== 'explore') return false;
    const text = this.firstRun.stop(id, this.t, this.touch, stay);
    if (!text) return false;
    this.teach.show({ id, text, lit: lit(), touch: this.touch, onClose: (o) => this.firstRun.closed(id, this.t, o) });
    return true;
  }
  // the middle of the jelly: what the move and jump stops light
  litPlayer() { return this.player.position.clone().setY(this.player.position.y + this.cfg.height * 0.5); }

  // ------------------------------------------------------------ treasures in the room
  // At each time in stage.treasures.at a treasure turns up somewhere else in the room and waits
  // stage.treasures.stay seconds; touch it in time for a treasure pick
  scheduleTreasures() {
    const T = this.stage.treasures;
    if (!T || !this.treasureTimesLeft.length) return;
    if (this.blight && !this.blightDue()) return;
    const sower = this.firstRun.giftGiven && this.stage.sower;   // (a first run's first Treasure is right by you: nothing leads to it)
    if (this.t < this.treasureDue - (sower ? SOW_AHEAD : 0) && !this.sown?.at) return;
    if (this.roomTreasures.some((t) => t.active && t.timed)) return;   // one scheduled at a time: the next waits
    if (this.firstRun.giftWaits(this.t)) return;   // a first run's first Treasure waits for a fresh stop or pick to settle (first-run.js)
    if (sower && !this.sow(sower)) return;
    const at = this.treasureTimesLeft.shift(), bonus = this.bonusTreasureAt.delete(at);
    const gift = this.firstRun.takeGift() ? this.giftSpot() : null;   // a first run's first Treasure: right by you, waits (first-run.js)
    const spot = gift || this.sown?.spot || this.nextTreasureSpot();
    const sown = !!this.sown; this.sown = null;
    if (!spot) return;
    // a Boss's arrival clears the room's chests: a late one (Wind-Up Key) counts down to that, not past it
    let stay = T.stay;
    if (!this.blight && this.stage.boss && this.duration && !this.stage.openEnd && !this.stage.stageDoor) stay = Math.max(1, Math.min(stay, Math.floor(this.duration - this.t)));
    const slot = bonus ? null : this.scheduledTreasureSlots[at] ?? null;
    if (this.blight) { this.blight.show(_at.set(spot.at[0], spot.y, spot.at[2]), this.blightsOut++, { slot, gift: !!gift, sink: Math.min(LEVEL, this.footing(spot.at)) }); this.firstRun.treasureAppeared(); }
    const chest = this.blight || this.placeTreasure(spot, gift ? Infinity : stay, 0, sown);
    chest.gift = !!gift;
    if (!this.blight) chest.scheduledSlot = slot;
    // more-treasures (Wind-Up Key): a scheduled one may bring another, a little after it goes
    if (!bonus && Math.random() < this.mods.moreTreasures) {
      const next = this.t + T.stay + 5;
      this.bonusTreasureAt.add(next);
      this.treasureTimesLeft.push(next);
      this.treasureTimesLeft.sort((a, b) => a - b);
    }
    this.lastTreasureSpot = spot;
    this.recentTreasureSpots = [spot.label, ...this.recentTreasureSpots].slice(0, 3);
    if (this.blight) {
      const name = this.blight.name, say = `A corrupted ${name} holds a Treasure: ${spot.label}.`;
      if (gift && this.stop('blight', () => [{ at: this.blight.center() }], name)) return;
      const tell = () => {
        this.hud.toast(say, TREASURE_LINE * 1000); this.treasureLine = { chest, label: spot.label, unread: TREASURE_LINE, covered: false, say };
        if (!gift) this.stop('blightMap', () => [{ sel: '#hud .map', round: true }], name);
      };
      if (this.blight.born < 0) this.blight.closed = tell; else tell();   // (its line would lie right over the corruption closing in: blight-creep.js)
      return;
    }
    if (gift && this.stop('treasure', () => [{ at: chest.pos.clone().setY(chest.pos.y + 0.03) }])) return;   // the first Treasure says it in a stop instead (first-run.js)
    this.hud.toast(gift ? GIFT_LINE : `A Treasure appeared: ${spot.label}. ${stay} s to grab it!`, TREASURE_LINE * 1000);
    this.treasureLine = { chest, label: spot.label, unread: TREASURE_LINE, covered: false };
    if (!gift) this.stop('map', () => [{ sel: '#hud .map', round: true }], stay);   // a first run: the first Treasure to race for explains the minimap and the Elites on it
  }

  // The new world: may the next Treasure come? Not while the last one's Blight stands, nor just after it broke: one that fell due meanwhile is only put off.
  // With too little of the night left to break it before the Boss comes, it stays away
  get treasureDue() { return Math.max(this.treasureTimesLeft[0], this.blightRest); }
  blightDue() {
    const B = CONTENT.waves.blights, L = this.treasureTimesLeft;
    if (this.blight.active) return false;
    if (this.sown?.at || !this.stage.boss || !this.duration || this.treasureDue <= this.duration - B.late) return true;
    L.length = 0; this.unsow(); return false;
  }
  // A Blight has broken: its Treasure stands there, and waits
  blightFreed(b) {
    const t = this.placeTreasure(b.position, Infinity, Math.random() * Math.PI * 2, true);
    t.freed = true; t.scheduledSlot = b.slot; this.blightRest = this.t + CONTENT.waves.blights.rest;
  }

  // The light that goes ahead of a scheduled Treasure (a stage's `sower`: treasure-seed.js). Its spot is chosen a little early, the way
  // to it measured, and the light sent just soon enough to get there as the Treasure is due (at once, if that has gone by). True once it is there
  sow(sower) {
    const S = this.sown ||= { spot: this.nextTreasureSpot(), at: 0 };
    if (!S.spot || S.at) return !S.spot || this.t >= S.at;
    const due = this.treasureDue, secs = sower.time(this.player.position, S.spot);
    if (this.t < due - secs) return false;
    S.at = Math.max(due, this.t + Math.min(secs * 0.9, 5));   // (a frame late is no matter; one pulled forward by a Wanted bug waits 5 s at most, so its light hurries)
    sower.send(this.player.position, S.spot, S.at - this.t); sfx.seedRun(S.at - this.t);
    return false;
  }
  unsow() { this.sown = null; this.stage?.sower?.clear(); }

  // The game stood still behind a menu, a pick, pause or the resume count (GameplaySystem): an unread line's
  // real-time toast ran out under it
  covered() { if (this.treasureLine) this.treasureLine.covered = true; }

  // A scheduled Treasure's line, covered with more than TREASURE_UNREAD s unread, comes back on the first frame
  // you're in control, with the chest's real seconds left (the chest's own clock is never touched). Read through
  // (counted only on frames you play), or the chest taken, touched or gone: it's done. Never in a Boss's intro or
  // fight, or once the stage door is open (their own lines stand)
  treasureLineBack(dt) {
    const L = this.treasureLine, c = L?.chest;
    if (!L) return;
    if (!c.active || c.opening !== null || L.unread <= 0) { this.treasureLine = null; return; }
    if (this.phase !== 'explore' || this.ui.open || this.doorOpen) return;
    if (!L.covered) { L.unread -= dt; return; }
    L.covered = false;
    if (L.unread <= TREASURE_UNREAD) { this.treasureLine = null; return; }
    this.hud.toast(L.say || (c.timed ? `Treasure: ${L.label}. ${Math.ceil(c.left)} s left!` : GIFT_LINE), TREASURE_LINE * 1000);
    L.unread = TREASURE_LINE;
  }

  // On the floor the jelly stands on, as far ahead as the camera still shows it (about 0.4 m, in the
  // middle of the picture under the HUD): open (openSpot) and, where the floor map is built, walkable
  // from here. Returns a spot, or null (the usual spot is used instead)
  giftSpot() {
    const cam = this.tpc.camera, P = this.player.position, d = cam.getWorldDirection(new THREE.Vector3()), a0 = Math.atan2(d.z, d.x), nav = this.enemies.nav, n = new THREE.Vector3();
    for (const r of [0.4, 0.5, 0.3, 0.6]) for (const da of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05]) {
      const x = P.x + Math.cos(a0 + da) * r, z = P.z + Math.sin(a0 + da) * r, o = this.openSpot([x, P.y, z]);
      n.set(x, o.y, z).project(cam);
      if (o.ok && (!this.blight || this.footing([x, o.y, z]) < LEVEL) && Math.abs(n.x) < 0.4 && n.y > -0.2 && n.y < 0.7 && Math.abs(o.y - P.y) < 0.05 && (!nav?.ready || nav.distAt(x, o.y, z, 0.069) < Infinity)) return { at: [x, o.y, z], y: o.y, label: 'right by you' };
    }
    return null;
  }

  // A beaten elite leaves its treasure where it fell, on the nearest open spot (openSpot: open
  // overhead, nothing crowding it, flat), so it's never inside or under furniture; it waits there
  // for the rest of the act. Nothing open close by: it settles on the surface under where it fell
  // (the wall clock's lands on the bench below).
  dropTreasure(at) {
    const p = this.openSpotNear(at);
    if (!p) { const hit = this.world.castAll(_drop.set(at.x, at.y + 0.03, at.z), DOWN, 2.5); p0.copy(at); if (hit) p0.y = hit.point.y; }
    const spot = (p || p0).clone();
    this.placeTreasure(spot, Infinity, Math.random() * Math.PI * 2);
    return spot;
  }

  // The closest open spot to `at` (rings out to 50 cm), on the same surface if there is one there
  openSpotNear(at) {
    const P = this.player.position, solid = this.elites.covers(at.x, at.y, at.z, this.cfg); let other = null;
    // a rock stands between it and the jelly, at the jelly's height
    const behind = (p) => { const from = _drop.set(P.x, P.y + 0.05, P.z), to = p.clone(); to.y += 0.05; const far = to.sub(from).length(); return !!this.world.castAll(from, to.normalize(), far); };
    const open = (a, d) => {
      const x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d, r = this.openSpot([x, at.y, z]);
      if (!r.ok || this.elites.covers(x, r.y, z, this.cfg) || solid && Math.hypot(x - P.x, z - P.z) < REACH) return null;
      const spot = new THREE.Vector3(x, r.y, z);
      if (Math.abs(r.y - at.y) < 0.1 && !(solid && behind(spot))) return spot;
      other ||= spot; return null;
    };
    // a new world's Elite lies there, solid: beside it, on the jelly's side of it if that is open, else ever
    // further round, and not so close that it opens before you have seen the Elite heal
    if (solid) {
      const to = Math.atan2(P.z - at.z, P.x - at.x);
      for (let k = 0; k < 16; k++) for (const d of RINGS) { const spot = open(to + (k % 2 ? 1 : -1) * Math.ceil(k / 2) / 16 * Math.PI * 2, d); if (spot) return spot; }
    } else for (const d of RINGS) for (let k = 0, n = d ? 16 : 1; k < n; k++) { const spot = open(k / n * Math.PI * 2, d); if (spot) return spot; }
    return other;
  }

  // An open spot 10-30 cm from `first` on the same surface (openSpot: clear of walls and furniture, so
  // it can be reached). None: the same spot, so a second chest is never put out of reach
  spotBeside(first) {
    for (const d of [0.1, 0.14, 0.18, 0.24, 0.3]) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + d * 10, x = first.x + Math.cos(a) * d, z = first.z + Math.sin(a) * d;
        const r = this.openSpot([x, first.y, z]);
        if (r.ok && Math.abs(r.y - first.y) < 0.05 && !this.elites.covers(x, r.y, z, this.cfg)) return new THREE.Vector3(x, r.y, z);
      }
    }
    return first.clone();
  }

  placeTreasure(at, stay, facing, sown) {
    let t = this.roomTreasures.find((x) => !x.active);
    if (!t) this.roomTreasures.push(t = new RoomTreasure(this.scene, this.fx));
    t.show(at, stay, facing, sown);
    t.gift = t.freed = false;
    t.scheduledSlot = null;   // pooled chests must never inherit an earlier scheduled reward
    this.firstRun.treasureAppeared();
    return t;
  }

  updateRoomTreasures(dt) {
    for (const t of this.roomTreasures) {
      if (t.freed && t.active && t.opening === null && this.firstRun.active) this.stop('treasure', () => [{ at: t.pos.clone().setY(t.pos.y + 0.03) }]);   // (a first run's: what to do with it, once)
      const r = t.update(dt, this.t, this.player.position, this.player.avatar);
      if (r === 'taken') {
        if (t.scheduledSlot != null) {
          const slots = this.challenges.scheduled[this.act] ||= [];
          if (!slots.includes(t.scheduledSlot)) slots.push(t.scheduledSlot);
        }
        this.treasureOpened();
        this.pickTreasure(this.wild ? 'A pod opens' : 'A Treasure!', 'Choose a Treasure.', t.timed || t.gift || t.freed ? 'room' : 'elite');
      }
      else if (r === 'gone') this.hud.toast('The Treasure faded away…', 1800);
    }
  }

  // somewhere else: away from you, in another part of the room from the last one, not one of the
  // last three spots (from the stage's open spots: flat, nothing overhead), never where the sun
  // (a stage's `sun`) reaches before it fades. In a new world also at least
  // `treasures.beyond` from you, and no farther than `treasures.within` on foot
  nextTreasureSpot() {
    const P = this.player.position, last = this.lastTreasureSpot, until = this.t + (this.stage.treasures?.stay || 0), { beyond = 0, within = Infinity } = this.stage.treasures || {}, nav = this.enemies.nav;
    const away = (sp) => { const line = Math.hypot(sp.at[0] - P.x, sp.at[2] - P.z), walk = nav?.ready ? nav.distAt(sp.at[0], sp.y, sp.at[2], 0.069) : Infinity; return walk < Infinity ? Math.max(line, walk) : line; };   // (the floor map can't say from everywhere: then the straight line)
    let near = this.spots || [];
    if (within < Infinity && near.length) { const d = new Map(near.map((sp) => [sp, away(sp)])), reach = Math.max(within, Math.min(...d.values())); near = near.filter((sp) => d.get(sp) <= reach); }   // (none that close: the closest)
    const ok = (sp, far, elsewhere) => Math.hypot(sp.at[0] - P.x, sp.at[2] - P.z) > far && this.sunrise.shaded(sp.at[2], until)
      && (!elsewhere || !last || (sp.area !== last.area && Math.hypot(sp.at[0] - last.at[0], sp.at[2] - last.at[2]) > 0.8 && !this.recentTreasureSpots.includes(sp.label)))
      && (elsewhere || !far || within === Infinity || !last || sp.at[0] !== last.at[0] || sp.at[2] !== last.at[2]);   // (so few are near in a new world: at least never the same one twice running)
    for (const [far, elsewhere] of [...(beyond ? [[beyond, true], [beyond, false]] : []), [0.8, true], [0.5, true], [0.5, false], [0, false]]) {
      const c = near.filter((sp) => ok(sp, far, elsewhere));
      if (c.length) return c[Math.floor(Math.random() * c.length)];
    }
    return null;
  }

  // ------------------------------------------------------------ treasure spots
  // A treasure on a vent's landing point would be grabbed just by taking the vent, so a spot that
  // close to one moves over (15-35 cm, staying on the same surface and open), or is dropped
  offLanding(sp, y) {
    const lands = this.traversal.vents.map((v) => v.land);
    const near = (x, z, yy) => lands.some((L) => Math.hypot(L[0] - x, L[2] - z) < 0.13 && Math.abs(L[1] - yy) < 0.08);
    if (!near(sp.at[0], sp.at[2], y)) return { ...sp, y };
    for (const d of [0.15, 0.2, 0.25, 0.3, 0.35]) {
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, x = sp.at[0] + Math.cos(a) * d, z = sp.at[2] + Math.sin(a) * d;
        const r = this.openSpot([x, y, z]);
        if (r.ok && Math.abs(r.y - y) < 0.02 && !near(x, z, r.y)) return { ...sp, at: [x, r.y, z], y: r.y };
      }
    }
    return null;
  }

  // A treasure spot must be easy to see and reach: open sky above it (the camera looks down),
  // nothing crowding it, and flat ground. Returns the surface height, or null with a reason.
  openSpot([x, y, z]) {
    const W = this.world, V = (a, b, c) => new THREE.Vector3(a, b, c);
    const hit = W.castAll(V(x, y + 0.15, z), DOWN, 0.4);
    if (!hit) return { ok: false, why: 'no surface' };
    const sy = hit.point.y;
    const over = W.castAll(V(x, sy + 0.01, z), V(0, 1, 0), TALLEST);
    if (over && (over.distance < 0.3 || over.normal?.y > 0)) return { ok: false, why: 'covered overhead' };      // (a top seen from below: it is inside)
    // a ray that starts inside something (a kettle standing on the spot, a column of rock) passes through its faces
    // without a hit, so also look down from above the tallest, or from under what is overhead: the first thing below must be the surface
    const top = W.castAll(V(x, over ? over.point.y - 0.001 : sy + TALLEST, z), DOWN, TALLEST + 0.01);
    if (!top || top.point.y > sy + 0.01) return { ok: false, why: 'inside or under something' };
    // nothing beside it, low down or overhanging at the jelly's height (it would stand on it, too high to touch)
    for (const h of [0.015, 0.05, 0.09]) for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      if (W.castAll(V(x, sy + h, z), V(Math.cos(a), 0, Math.sin(a)), 0.06)) return { ok: false, why: 'crowded' };
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4;
      const h = W.castAll(V(x + Math.cos(a) * 0.03, sy + 0.05, z + Math.sin(a) * 0.03), DOWN, 0.1);
      if (!h || Math.abs(h.point.y - sy) > 0.012) return { ok: false, why: 'uneven or on an edge' };
    }
    return { ok: true, y: sy };
  }

  // How far (m) the ground falls away under a Blight standing there, whose foot is far wider than a pod's; Infinity
  // if it would hang over an edge, be buried in a bank or stand in something
  footing([x, y, z]) {
    const W = this.world; let drop = 0;
    for (const [r, n] of [[0.16, 12], [0.09, 8]]) for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2, h = W.castAll(_ground.set(x + Math.cos(a) * r, y + 0.12, z + Math.sin(a) * r), DOWN, 0.2);
      if (!h || h.point.y > y + 0.06) return Infinity;
      drop = Math.max(drop, y - h.point.y);
    }
    for (const h of [0.08, 0.2]) for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; if (W.castAll(_ground.set(x, y + h, z), _way.set(Math.cos(a), 0, Math.sin(a)), 0.13)) return Infinity; }
    return drop;
  }
  // the spot itself where the ground is level enough for a Blight, else the nearest place by it that is, else null
  levelSpot(sp) {
    if (this.footing(sp.at) < LEVEL) return sp;
    for (const d of [0.1, 0.2, 0.3, 0.45, 0.6]) for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2, x = sp.at[0] + Math.cos(a) * d, z = sp.at[2] + Math.sin(a) * d, hit = this.world.castAll(_ground.set(x, sp.y + 0.15, z), DOWN, 0.3);
      if (!hit || this.stage.open?.(x, z) === false || !(this.footing([x, hit.point.y, z]) < LEVEL)) continue;
      const r = this.openSpot([x, hit.point.y, z]); if (r.ok) return { ...sp, at: [x, r.y, z], y: r.y };
    }
    return null;
  }

  // ------------------------------------------------------------ stage door
  // A two-scene act's night is over (stage.stageDoor: act 4): the bugs go, the XP comes to you, and
  // the door opens; the act goes on through it (throughStageDoor)
  openStageDoor() {
    if (this.doorOpen || this.doorWarming) return;
    for (const e of this.enemies.list) if (!e.dead && !e.proxy) this.enemies.kill(e, true);
    this.endNightXp();
    this.collectAll = true;
    this.doorWarming = true;
    if (!this.dress.door()) this.showStageDoor();   // the dressing's few beats of TV flare first, if the stage has it
  }
  // the door is open (a toast, a hint, a marker on the map)
  showStageDoor() {
    this.doorOpen = true;
    this.hud.toast(this.stage.stageDoor.opens, 2600, 'clock');
  }
  atStageDoor(p) {
    const { min, max } = this.stage.stageDoor;
    return p.x >= min[0] && p.x <= max[0] && p.y >= min[1] && p.y <= max[1] && p.z >= min[2] && p.z <= max[2];
  }
  // Through the door: the next scene loads (the same reload as an act change, stages.js), picking the
  // act up as it stands here (progress(): Health, level, kills, the act's clock), with nothing of the
  // room's (its chests and their times) and no pick, since no boss was beaten
  throughStageDoor() {
    if (this.sweepXp() && this.pendingLevels) return;   // XP still on its way counts; its level-ups first, then the door
    this.phase = 'door';
    this.fade.style.opacity = 1;
    this.flushFeats();                // the room's bugs into the lifetime totals (and its Pearls into the carry)
    const to = this.stage.stageDoor.to, { mid, ...C } = this.carry || this.carryOver();
    const carry = { ...C, mid: { ...this.progress(), scene: to.scene, chests: [], treasureTimesLeft: [], bonusTreasureAt: [], recentTreasureSpots: [] } };
    if (!this.dev) keepRun(this.stage.id, carry, to.scene);
    goToAct(this.stage.id, carry, { continue: true }, to.scene);
  }

  // ------------------------------------------------------------ boss
  startBossIntro() {
    this.phase = 'intro';
    this.blight?.shrivel();
    this.liftT = 0;
    this.fadeLook ??= this.fade.style.background;
    this.fade.style.background = this.stage.boss.fade || this.fadeLook;   // (the jungle's Boss drags you down into the dark)
    bus.emit('moment', 'boss');
    const B = this.stage.boss;
    if (TRACKS[B.track]) fetchTrack(TRACKS[B.track]).catch(() => {});   // (Dev tools come straight here, before the act's bed has asked for it: main.js bossLoop)
    if (this.duration && !this.wild) this.hud.toast(`Time's up! ${B.name} is coming…`, 2400, 'clock');
    if (B.sleeps || B.carried) { this.elites.lull(); this.hud.setElite(null); this.tpc.fight = B.view || null; }   // (a ride you see)
    if (B.sleeps) this.enemies.lull(B.sleeps);   // everything falls asleep where it is, and lies there as you go by
    else for (const e of this.enemies.list) if (!e.dead) this.enemies.kill(e, true);
    this.endNightXp();
  }

  updateBossIntro(dt) {
    this.liftT += dt;
    const P = this.player, B = this.stage.boss, pull = B.pull;
    if (B.sleeps) {   // the sleepers breathe, and what was already in the air goes on its way
      this.elites.update(dt, P, this.cfg); this.enemies.update(dt, { position: P.position, height: this.cfg.height, radius: this.cfg.radius, grounded: false, velocity: P.velocity }, this.t);
      this.bubbles.update(dt, this._mouth.copy(P.position).setY(P.position.y + this.cfg.height * 0.75), this.S, this.mods, true, this.attack); this.lash.animate(dt, this._origin);
    }
    else if (B.carried) this.elites.update(dt, P, this.cfg);   // (a ride you see: what lives on the high grounds still moves as you go by, and hurts nobody)
    if (pull && this.liftT < B.pullSecs) {   // its own way of taking you to its arena (the jungle's: roots grab the jelly and drag it under, jungle-hollow.js Grab; the bog's: its water carries it, mire-hush.js)
      const swims = pull(P.position, this.liftT, dt, P);   // (how the jelly holds itself on the way, if it says: character.js update)
      P.syncMesh();
      P.avatar?.update(dt, swims || { speed: 0, walkSpeed: 1, grounded: true, vy: 0 });
      if (B.carried) {   // it takes you all the way there, seen: the camera comes round behind you, to look over you at the arena's middle (or at what it says: `look`)
        const [lx, lz] = B.look || [(B.arenaMin[0] + B.arenaMax[0]) / 2, (B.arenaMin[2] + B.arenaMax[2]) / 2], turn = Math.atan2(P.position.x - lx, P.position.z - lz) - this.tpc.yaw;
        this.tpc.yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-LOOK.num('boss-carry-turn', 2.4) * dt));
      } else this.fade.style.opacity = THREE.MathUtils.clamp((this.liftT - this.stage.boss.pullSecs + 0.9) / 0.75, 0, 1);
    } else if (!pull && this.liftT < 1.4) {
      P.position.y += dt * 0.1;
      P.syncMesh();
      P.avatar?.update(dt, { speed: 0, walkSpeed: 1, grounded: false, vy: 0.3 });
      this.fade.style.opacity = Math.min(1, this.liftT / 1.2);
    } else if (!this.bossStarted) {
      this.bossStarted = true;
      this.later(() => { this.fade.style.opacity = 0; this.later(() => { this.fade.style.background = this.fadeLook; }, 700); }, 150);   // set first: if anything below throws, the fade still comes down
      this.bossDoor = { level: this.level, ...Object.fromEntries(Object.keys(BASE_STATS).map((k) => [k, Math.round(this.S[k] * 100) / 100])) };
      const here = !!B.carried?.();   // (its ride has put the jelly where the fight begins: it stays as it is, and so does the camera)
      B.enter?.();   // a stage whose arena is a place of its own shows it now (the jungle's Hollow)
      this.enemies.clear();
      this.traversal.bossMode = true;
      this.bossSet.apply(true);
      // what stands round the arena and would hide the fight (the Clog's shower curtain and door) goes faint
      this.tpc.keepFaint((B.seeThrough || []).flatMap((n) => meshesNamed(this.scene, n)), LOOK.num('boss-see-through', 0.15));
      if (!B.sleeps) this.elites.clear();   // (else they sleep on, out where they lie)
      this.roomTreasures.forEach((t) => t.hide()); this.blight?.hide(); this.unsow();
      this.bossWalls.forEach((m) => { m.visible = true; if (m.userData.field) showForceField(m.userData.field, true, CONTENT.bosses[B.kind]?.skills.arrival?.barrier||0); });
      const p = here ? P.position : new THREE.Vector3(...B.playerStart);
      this.world.focus(p, 1);
      if (!here) {
        P.spawn(p);
        P.snapToGround();
        P.facing = -Math.PI / 2;
        this.tpc.snapTo(P.position);
        this.tpc.yaw = -Math.PI / 2 + Math.PI;
      }
      this.boss = makeBoss(B, this.scene, this.enemies, this.fx, this.world, { arena: this.arena, song: this.song, toughness: this.stage.toughness, jelly: this.jelly, selves: this.selves });
      if (this.mods.badNight.includes(this.boss.def?.id)) {   // bad-night (a Pressure): its raised numbers and its extra attack, read fresh each attack
        this.boss.def = withBadNight(this.boss.def);
        if (this.boss.ghost) this.boss.ghost.def = this.boss.def;   // (the Great White One's illusion fights with the same numbers)
      }
      this.boss.maxHp = this.boss.hp = Math.round(this.boss.maxHp * (B.hpScale ?? this.stage.bossHp ?? 1) * this.mods.bossHealth);   // boss-health (a Pressure)
      // a boss with its own fight view (the shark: back and up, to keep it and the bed in frame), or a
      // stage that asks (B.faceBoss: act 4's arena), turns you to face it; with a view, the camera
      // eases into it for the fight
      if (this.boss.camera || B.faceBoss) {
        const bp = this.boss.position;
        if (!here) { this.tpc.yaw = Math.atan2(P.position.x - bp.x, P.position.z - bp.z); P.facing = this.tpc.yaw - Math.PI; }
        if (this.boss.camera) this.tpc.fight = this.boss.camera;
      }
      this.enemies.addProxy(this.boss).boss = true;   // percent-dot spares the boss
      this.phase = 'boss';
      bus.emit('moment', 'boss');
      this.bossStartT = this.t;
      this.bossStarted = false;
      this.bossHurt = false;
      const says = () => { sfx.bossEntrance(); if (B.line) bus.emit('title_card', { title: B.name.toUpperCase(), sub: (isFound('bosses', B.kind) && B.lineWon) || (deaths().by[B.kind] && B.lineLost) || B.line, ms: LOOK.num('boss-card-ms', 2200) }); };   // the name card (a stage's boss entry names its line, and what it says once it has put you out, `lineLost`, or you have beaten it, `lineWon`), with each act's own recording (the threats pack's boss-entrance)
      if (B.namesItself) this.boss.announce = says; else says();   // (one that comes out of the dark is named when it is seen: tanglecrown-arrival.js)
      if (!B.line && !this.boss.cards) this.hud.toast(B.intro || `${B.name} rises!`, 2400);   // (a boss with its own title cards opens on those)
    }
  }

  // The Boss is beaten, for good: what the win is worth, and the run kept with it, before anything is shown. Once a Boss:
  // as the cat comes to finish it (main.js startBossScene) or the Encore starts to fall (its `cut`), both seconds long, else from onBossDead
  bossFell() {
    if (this.bossWon) return;
    this.bossWon = true;
    this.bleeds.length = 0;
    this.selves.push(...(this.boss.leaves?.() || []));
    const first = this.found('bosses', this.stage.boss.kind, this.stage.boss.name);
    if (!this.dev) {
      this.earn(pearlsFor({ bosses: 1, firstBosses: first ? 1 : 0 }));
      if (!this.bossHurt) addFeats({ flawless: 1, [`flawless_${this.stage.boss.kind}`]: 1 });
    }
    this.bossTime = this.t - (this.bossStartT ?? this.t);
    this.fightLine = this.boss.fightLine?.(this.bossTime) ?? null;   // (before it remembers this one: the best it beat)
    if (!this.dev) this.boss.remember?.(this.bossTime, this.depth, this.easy);   // (the Encore remembers its wins and their Ticket stubs: encore-memory.js)
    this.fed = this.feedTreasures(this.mods.bossLevels);
    this.bossXpLeft = 30;
    if (this.nextAct) this.keepProgress(); else { this.forget(); this.settleWin(); this.bankRun(true); }   // (the last act: the run is over, and what it opened is yours before the ending)
  }

  onBossDead({ impact = true, announced = false } = {}) {
    this.bossDeadT = true;
    bus.emit('moment', 'boss');
    this.collectAll = true;           // the boss's XP and its summons' all come to you
    this.bossFell();
    if (!this.boss.outro) this.tpc.fight = null;   // back to the player's own view (a Boss with an `outro` keeps its own till that's over)
    this.tpc.dropKeep();
    const still = juice.calm || this.fx.reducedMotion?.matches;   // the device asks for reduced motion: no slow motion or shake
    if (impact) { sfx.bossDefeat(); juice.feel('boss-kill'); juice.bloomPulse(LOOK.num('bloom-pulse-boss', 0.65)); if (!still) juice.slow(...LOOK.list('boss-kill-slow', [0.7, 0.25]).map(Number)); sfx.boom(); }
    const c = this.boss.center();
    if (!this.boss.outro) this.fx.puff(c, 0x5a4030, 0.12, 0.8);      // (one with an ending of its own has no need of it)
    if (!this.stage.test) this.dropBossXp();      // (a new world's Boss has an ending to watch: what it was worth comes after that, in bossXp(), so that no level-up card opens over it)
    if (!this.wild) this.tellFed(this.fed, announced ? 0 : 1200);   // (its line waits for the "is beaten!" stamp below, which would replace it)
    for (const e of this.enemies.list) if (!e.dead && !e.proxy) this.enemies.kill(e, true);
    if (this.stage.boss.falls) this.hud.tells(this.stage.boss.falls, LOOK.num('boss-falls-ms', 4200), 1200);   // (a new world's Boss goes quietly)
    else if (!announced) {
      this.hud.toast(`${this.stage.boss.name} is beaten!`, 2200, 'stamp');
      if (!still) juice.shake(LOOK.num('cleared-shake', 0.35));
      sfx.stamp();
    }
    // the last act's boss: straight on to the ending (nothing after it to grow into); otherwise the metamorphosis
    const on = () => { if (this.wild) this.tellFed(this.fed, 0); if (this.nextAct) { this.bossXp(); this.metamorph(); } else this.won(); }, B = this.boss;
<<<<<<< HEAD
    if (B.outro === true) {   // (one whose ending is played, not waited for, says itself when it is over: main.js stepBossCut)
      B.over = on;
=======
    if (B.outro === true) {   // (one whose ending is played, not waited for, says itself when it is over: main.js stepBossCut; and `goesUnder` as the screen fills with the sea before that: farbell-home.js)
      B.goesUnder = () => { this.fade.style.background = LOOK.color('farbell-home-under', '#175c70'); this.fade.style.opacity = 1; };
      B.over = () => { on(); this.fade.style.opacity = 0; this.later(() => { this.fade.style.background = this.fadeLook; }, 700); };
>>>>>>> origin/main
    } else this.later(this.nextAct && this.stage.leaving ? () => this.leavesLand(this.stage.leaving, on) : on, B.outro || 2200);
  }
  // A land of the new world has its own way out (its stage's `leaving`: jungle-leaving.js), played in the dark between its Boss's end and the picks: dark, the scene, and dark
  // again. `on` goes on from there, and the dark stays till the next land has loaded. While a level still owed is picked, it waits
  leavesLand(way, on) {
    if (this.phase !== 'boss') return;
    if ((this.ui.open && !this.ui.closing) || this.pendingLevels > 0) { this.later(() => this.leavesLand(way, on), 250); return; }
    const F = this.fade, B = this.boss, dark = () => { F.style.background = LOOK.color('leaving-dark', '#02070a'); F.style.opacity = 1; };
    dark();
    this.later(() => { if (this.phase !== 'boss') { F.style.opacity = 0; return; } this.tpc.fight = null; this.elites.clear(); B.over = on; B.cut = way.begin(this.player, dark); this.later(() => { F.style.opacity = 0; }, 150); }, 600);
  }
  // a new world's Boss's XP, once its ending is over
  bossXp() { this.dropBossXp(); this.sweepXp(); }
  dropBossXp() { const n = this.bossXpLeft; this.bossXpLeft = 0; if (n) this.xpDrops.drop(this.boss?.center() ?? this.player.position, 1, n); }

  // boss-levels (Fish Food): `n` Treasures that still have levels to go, picked at random, each go up one. Returns which
  feedTreasures(n) {
    const can = shuffle(this.levelable()).slice(0, n);
    for (const t of can) this.addLevel(t);
    return can;
  }
  // says which went up, after `wait` ms
  tellFed(can, wait) {
    if (!can.length) return;
    const line = `${this.ownerName('bossLevels', 'Fish Food')}: ${can.map((t) => t.name).join(' and ')} ${can.length > 1 ? 'level' : 'levels'} up!`, tell = () => this.hud.toast(line, 2600, '', can);
    if (wait) this.later(tell, wait); else tell();
  }

  // The run is won (the last act's boss is beaten): the jelly swims home to the sea (victory.js), then
  // the score, to post if it makes the top 10
  won() {
    if (this.phase === 'dead') return;   // lingering damage can end the run before the delayed victory callback
    if ((this.ui.open && !this.ui.closing) || this.pendingLevels > 0) { this.later(() => this.won(), 250); return; }   // (a pick still open finishes first)
    this.phase = 'won';
    this.forget();
    this.settleWin();
    if (!this.dev) markPlayed();
    this.bossDeadT = false;
    this.collectAll = false;
    this.bossXp();   // whatever XP hadn't reached you still counts
    this.hud.setBoss(null);
    if (document.pointerLockElement) document.exitPointerLock();
    if (this.boss?.home) this.victory.dawn(this.boss, () => this.endRun(this.say.won, `<i class="jf-said">${this.stage.won}</i>`, this.say.again, { parts: true }));   // (the sea it swam out to stays, and the words come over it)
    else this.victory.begin(() => this.endRun(`${icon('trophy')} Run complete`, '', this.say.again, { parts: true }));
  }

  // what the last act's Boss beaten opens for good, once
  settleWin() {
    this.finishChallengeBoss();
    this.settleDeep();
    if (!this.nextAct && this.bossWon && !this.challenges.awarded) this.newAchievements.push(...awardAchievements(this.challenges, true, this.dev));
  }

  // the Deep End (depth.js): a full win from act 1 (the Achievements' bar: all four Bosses, no dev tools), not a dev run and
  // not Easy, opens this jelly type's Deep End, raises its best Depth, earns its Tridents and pays the first-clear Pearls
  settleDeep(act = this.act) {
    const C = this.challenges, full = act === STAGES.length && this.bossWon && C.eligible && !C.awarded && [1, 2, 3, 4].every((a) => C.bosses.includes(a));
    if (!full || this.dev || this.easy || this.deepWin) return;
    this.deepWin = deepWin(this.jelly, this.depth);
    this.earn(this.deepWin.pearls, true);
  }

  metamorph() {
    if (this.phase === 'dead') return;
    // a pick still open (a level-up from the boss's XP) or still to come: it's finished first, never
    // replaced by the metamorphosis
    if ((this.ui.open && !this.ui.closing) || this.pendingLevels > 0) { this.later(() => this.metamorph(), 250); return; }
    this.finishChallengeBoss();
    this.phase = 'metamorph';
    if (!this.dev) markPlayed();      // a run ended: the player isn't new any more (first-run.js)
    this.bossDeadT = false;
    // whatever XP hadn't reached you yet still counts
    this.collectAll = false;
    this.sweepXp();
    this.hud.setBoss(null);
    if (document.pointerLockElement) document.exitPointerLock();
    const next = this.nextAct, W = this.winPick;   // the act after this one, if there is one; and the pick a reload came back to
    const grow = (ids) => { this.phase = 'won'; this.pickUpgrade(next, () => this.actComplete(next), ids); };
    // no separate evolution pick (they're in the Legendary pick), then an Attack upgrade
    if (next && W?.step === 'done') { this.phase = 'won'; this.actComplete(next, true); }
    else if (next && W?.step === 'upgrade') grow(W.ids);
    else if (next) this.pickLegendary(this.say.gift, this.say.giftSub(next), () => grow(), W?.ids);
    else { this.phase = 'won'; this.endRun(`${icon('trophy')} You won!`, this.stage.won || 'Your jelly is a full-grown Medusa, and the apartment is yours.', this.say.again, { parts: true }); }
  }

  // Take an evolution: its effects join the run's, Health refills, and the metamorphosis plays; then: after it
  evolve(evo, then) {
    const before = this.mods;
    this.evolved.push(evo.id);
    this.found('evolutions', evo.id, evo.name);
    this.health = this.S.health;
    if (this.winPick) this.keepPick('upgrade');   // taken: a page closed during the metamorphosis comes back to the pick after it
    const F = this.fade, dark = this.phase === 'metamorph' && F.style.opacity === '1';   // (picked in the dark after a land's way out: it lifts for this, and comes back)
    if (dark) F.style.opacity = 0;
    this.evolutionReveal.begin(evo, before, dark ? () => { F.style.opacity = 1; then?.(); } : then);
  }

  // A delayed step (real time, ms) that only happens if this run is still the one being played:
  // restart quickly after dying and the old death screen won't land on the new run
  later(fn, ms) {
    const id = this.runId;
    setTimeout(() => { if (this.runId === id) fn(); }, ms);
  }

  die() {
    if (this.phase === 'dead') return;
    this.phase = 'dead';
    this.tpc.dropKeep();
    this.forget();
    if (!this.dev) markPlayed();
    if (!this.dev && this.act === 1) noteAct1Death();   // the death screen offers Easy mode after the second (easy.js)
    this.health = 0;
    if (document.pointerLockElement) document.exitPointerLock();
    this.hud.setBoss(null);
    this.driedOut.begin();
    if (!this.wild) sfx.deathDry();
    // the new world remembers it, and the Elderbell says its one line (deaths.js)
    const memory = this.wild && !this.dev ? remember({ place: pageWorld(), by: this.killedBy?.unit, jelly: this.jelly, look: this.playerLook?.() }) : null;
    const finish = () => this.endRun(this.say.died, this.wild ? `<i class="jf-said">“${lineFor(memory, !!CONTENT.enemies[this.killedBy?.unit])}”</i>` : this.say.diedSub, 'Try again');
    if (this.driedOut.pulse) this.driedOut.pulse.play(finish);
    else this.later(finish, 700);
  }

  // ------------------------------------------------------------ score
  // One number for the whole run (the leaderboard ranks by it): the earlier acts' total, then this
  // act's parts (score.js), each with its label
  scoreFacts() {
    const B = this.boss, round = (n, k = 100) => Math.round(n * k) / k;
    return {
      act: this.act, ...(this.wild ? { world: 'light' } : {}), nightShare: round(Math.min(1, this.t / STAGES[this.stage.id - 1].duration)),   // the act's night (in act 4's arena, the room's)
      bossShare: round(this.bossWon ? 1 : B ? 1 - Math.max(0, B.hp) / B.maxHp : 0), won: this.bossWon, elites: this.elitesBeaten,
      bugsOut: this.bugsOut, bugsCleared: this.bugsCleared, damageTaken: round(this.taken, 10), bossSeconds: this.bossTime == null ? null : round(this.bossTime, 10),
    };
  }
  scoreParts() {
    const boss = this.stage.boss.name;
    const label = { night: 'Night survived', bossDamage: `${boss} damage`, bossBeaten: `${boss} beaten`, elites: 'Elites beaten', bugs: 'Bugs cleared', clean: 'Clean play', pace: 'Boss pace' };
    return [...(this.carry && this.act > 1 ? [['Earlier acts', this.carry.score]] : []), ...actParts(this.scoreFacts()).map(([k, v]) => [label[k], v])];
  }
  // a short line on the two parts that need one, the first time an end screen shows them
  scoreHint(parts) {
    if (!parts.some(([k, v]) => v && (k === 'Clean play' || k === 'Boss pace'))) return '';
    try { if (localStorage.getItem(SCORE_HINT_KEY)) return ''; localStorage.setItem(SCORE_HINT_KEY, '1'); } catch {}
    return 'Clean play: the less Health you lose, the more it pays. Boss pace: the faster you beat the Boss, the more it pays.';
  }

  score() { return this.scoreParts().reduce((n, [, v]) => n + v, 0); }

  // The end of a run: the summary with the score, posted to the leaderboard (board: the
  // Leaderboard, given by main.js), and a button to see the board
  // (parts: also list what the score is made of, as the winning end does)
  achievementRow() { return [`${icon('medal')} Achievements earned`, `<span class="jf-wrap">${this.newAchievements.map((a) => esc(a.name)).join(', ')}</span>`]; }
  // the run as the boards keep it
  runEntry() { return { score: this.score(), season: SEASON, run: this.logId, jelly: this.jelly, upgrades: [...this.upgrades], body: this.playerBody?.() || 'nettle', look: this.playerLook?.() || null, level: this.level, kills: this.kills, time: Math.round(this.t), won: this.bossWon, ...(this.wild ? { world: 'light' } : {}), build: (typeof window !== 'undefined' && window.JF_BUILD) || '' }; }

  // What a run that is over leaves for good: your best in this browser, posted or not (a Deep run's before its bonus; never a dev run's), its place in
  // the lifetime totals, its Pearls and the look you wore. As the last act's Boss falls (bossFell), then from the end screen, which adds only what came
  // since. Returns whether it is your best
  bankRun(won) {
    const entry = this.runEntry(), first = !this.banked, best = !!this.board && !this.dev && !this.easy && this.board.keepBest(entry);
    this.flushFeats(first ? { runs: 1, wins: won ? 1 : 0, ...(won ? { [`won_${entry.body}`]: 1 } : {}) } : {});
    if (first && !this.dev && entry.look) recordLook(entry.look, entry, won);
    this.banked = { best: best || !!this.banked?.best };
    return this.banked.best;
  }

  endRun(title, sub, again, { parts = false } = {}) {
    this.forget();   // a finished run can't be continued (stages.js)
    this.recordRun(this.phase === 'won' ? 'won' : this.phase === 'dead' ? 'died' : 'ended');
    const score = this.score(), deep = this.depth, DW = this.deepWin;
    const shown = deep ? Math.round(score * depthBonus(deep)) : score;   // the Deep End: the whole run's score times its Depth bonus (your best keeps the score before it)
    const won = this.phase === 'won', entry = this.runEntry();
    const B = this.board;
    const posting = deep ? { ...entry, score: shown, depth: deep } : entry;   // a Deep run posts its score with the bonus, to the Deep End's board
    // the run counts toward earned cosmetics; anything it unlocked is shown here (a boss or an Elite
    // can unlock one mid-run), with the Pearls it earned
    const had = new Set(this.awardsBefore), best = this.bankRun(won);
    const earned = unlockedAwards().filter((k) => !had.has(k)).map((k) => { const [key, id] = k.split(':'); return { key, id, name: OPTIONS[key].find(([v]) => v === id)?.[1] || id }; });
    // the new world's looks its deeds put up for sale
    const forSale = opened().filter((k) => !this.openedBefore.includes(k)).map((k) => { const [key, id] = k.split(':'); return OPTIONS[key].find(([v]) => v === id)[1]; });
    // jelly types this run opened (jelly-types.js typeLock), named with the awards
    // the pieces of the new world's story this run found (pieces.js)
    const pieces = this.wild && !this.dev ? settlePieces() : [];
    const typeIds = openTypes().filter((id) => !this.typesBefore.includes(id)), types = typeIds.map((id) => CONTENT.jellies[id].name);
    let typed = B?.mine?.name || savedName();
    // a death: how close it came, your best, and the unlock you're nearest, to pull you into the next run
    const dead = this.phase === 'dead', near = dead ? this.howClose() : null, hook = dead && this.firstRun.active, goal = dead && !hook && !this.dev && trackedLook(), jelly = dead && !hook && !goal && !this.dev ? nearestLock() : null, next = dead && !hook && !jelly ? nextAward() : null;   // a tracked Wardrobe goal comes first, then a jelly type within reach (as its "?"), then the nearest cosmetic; a first run's recap points at the Attack upgrade pick instead of an unlock
    // your own jelly wearing it (jelly-portrait.js, as the leaderboard draws players)
    const unlockFace = next && this.jellyFace?.({ ...(this.playerLook?.() || {}), [next.key]: next.id });
    // Keep one progress row. The first run keeps its attack hint and shows the reward beside Pearls.
    const freeAccessory = hook && !this.dev && hasGift();
    const pull = [
      ...(near ? [near] : []),
      ...(dead && B?.localBest && !best ? [['Your best', B.localBest.score.toLocaleString()]] : []),
      ...(hook ? [['Next run', 'Choose how your attack grows.']] : []),
      ...(goal ? [['Wardrobe', esc(goal)]] : jelly ? [['Next jelly', `<span class="jf-lockq" style="color:${typeShown(jelly.id).mark}">?</span> ${jelly.goal}${jelly.left ? ` <small>· ${jelly.left} to go</small>` : ''}`]] : next ? [[`${icon('lock')} Next unlock`, `${unlockFace ? `<img class="jf-unlock" src="${unlockFace}" alt="">` : ''}${OPTIONS[next.key].find(([v]) => v === next.id)?.[1] || next.id} <small>· ${needShort(next.need, feats())}</small>`]] : []),
    ];
    // Easy mode offered after a second act 1 death by a player who has never cleared it (easy.js)
    const offerEasy = dead && !this.dev && !this.easy && this.act === 1 && easyOffered(actCleared(1));
    // a death in act 1 or 2: one random hint for doing better next run (first-run.js)
    const hint = offerEasy ? 'Try Easy mode: you do 2x damage, take 50% less and earn 50% fewer Pearls. Your score is not on the leaderboard. Turn it off in Settings.' : dead && this.act <= 2 ? this.deathTip() || deathHint(!!this.attack) : parts ? this.scoreHint(this.scoreParts()) : '';   // or, on a win, what Clean play and Boss pace are
    const killer = dead ? this.killerName() : '', top = topDamage(this.dealt), loss = dead ? this.biggestLoss() : '';
    const one = dead && killer && this.killedBy.source === this.topLoss()?.[0];   // the same source dried you out and took the most: one row says both
    const discovery = (entry) => {
      // Carried runs from older builds saved plain labels, sometimes with an emoji prefix.
      if (typeof entry === 'string') return esc(entry.replace(/^\p{Extended_Pictographic}\S* /u, ''));
      const { kind, id, label } = entry;
      const key = kind === 'bosses' ? Object.values(CONTENT.bosses).find((b) => b.name === label)?.id : id;
      return art(kind, key, '', true) + ' ' + esc(label);
    };
    const finds = this.newFinds.length ? [[`${icon('book')} New in your book`, `${this.newFinds.slice(0, 3).map(discovery).join(', ')}${this.newFinds.length > 3 ? ` <small>+${this.newFinds.length - 3} more</small>` : ''}`]] : [];
    // result: what came of a Submit (null until you submit); last: the newest one, for coming back from elsewhere
    const pulse = dead && this.driedOut.pulse, quiet = pulse || (won && !!this.victory.boss);   // (quiet: a few words over the scene itself, the rest behind Run details)
    let last = null, details = false;
    const show = (result) => {
      this.endView = 'summary';
      last = result;
      const said = !result ? '' : result.posted ? ' <small>· on the leaderboard</small>'
        : { taken: '', slow: ' <small>· please wait 15 s and try again</small>', lower: ' <small>· not posted: your best on the board is higher</small>', unverified: ' <small>· not posted: this run couldn\'t be checked</small>', readonly: ' <small>· view-only here, not posted</small>' }[result.why] ?? ' <small>· couldn\'t post, try again</small>';
      // the first time it's shown, its numbers count up (ui.js tally): the score, the Pearls going into your bank, each part
      const n = (v, pre = '', from = 0) => (result ? pre + v.toLocaleString() : counter(v, pre, from)), banked = bank().pearls;
      const firstClear = DW?.pearls ? [['First clear', `+${DW.pearls} <small>· Depth ${DW.from === DW.to ? DW.to : `${DW.from} to ${DW.to}`}</small>`]] : [];   // its own row: on a phone it cut off the Pearls line
      const rows = [['Score', `<span class="jf-score">${n(shown)}</span>${best && !deep ? ' <small class="jf-best">new best!</small>' : ''}${said}`],
        ...(this.fightLine && won ? [['The Encore', this.fightLine]] : []),
        ...(this.dev ? [] : [[`${icon('pearl')} Pearls`, `${n(this.pearls, '+')} <small>· ${freeAccessory ? 'Free accessory' : n(banked, '', Math.max(0, banked - this.pearls)) + ' in all'}</small>`], ...firstClear]),
        ...(forSale.length ? [['New to buy', `<span class="jf-wrap">${forSale.slice(0, 3).join(', ')}${forSale.length > 3 ? ` <small>+${forSale.length - 3} more</small>` : ''}</span>`]] : []),
        ...(killer ? [[this.say.by, `<b>${esc(killer)}</b>${one ? ` <small>· ${Math.round(100 * this.topLoss()[2])}% of the Health you lost</small>` : ''}`]] : []), ...(top ? [['Most damage', `<span class="jf-wrap">${top}</span>`]] : []), ...(dead && loss && !one ? [['Hurt most by', `<b>${loss}</b>`]] : []),
        ...pull, ...(parts ? this.scoreParts().filter(([, v]) => v).map(([k, v]) => [k, n(v, '+')]) : []), ...(deep ? [[`Depth ${deep}`, `×${depthBonus(deep)}`]] : []), ...finds];
      const jellyName = esc(CONTENT.jellies[this.jelly]?.name || '');
      if (DW?.tridents.length) rows.unshift([`${tridentRise(DW.tridents)}Trident`, `<b>${DW.tridents.map((k) => TRIDENT_NAMES[k]).join(', ')}</b> <small>· ${jellyName}</small>`]);
      if (DW?.opened) rows.unshift([`<span style="color:var(--ui-mint)">${icon('trident')}</span> The Deep End`, `<b>open for ${jellyName}</b>`]);
      if (earned.length || types.length) rows.unshift([`${icon('star')} Unlocked`, `<b>${[...types, ...earned.map((a) => a.name)].map(esc).join(', ')}</b>`]);
      if (this.newAchievements.length) rows.unshift(this.achievementRow());
      // only a score that makes the board's top 10 can be entered (leaderboard.js qualifies)
      const high = !B || B.qualifies(shown, entry.jelly), canPost = B && !this.dev && !this.easy && B.status !== 'offline' && high && !result?.posted && !['readonly', 'lower', 'unverified', 'sending'].includes(result?.why);
      if (this.easy) rows.push(['Easy mode', '<small>score not on the leaderboard</small>']);
      else if (this.dev) rows.push(['Dev run', '<small>score not on the leaderboard</small>']);
      else if (B && B.status !== 'offline' && !high && !result) { const on = `${B.web ? ' with this jelly type' : ''}`; rows.push(['Leaderboard', B.mineOf(entry.jelly)?.score >= shown ? `<small>your best on the board${on} is higher</small>` : `<small>not enough for the top 10${on} this time (#10: ${B.cutoff(entry.jelly).toLocaleString()})</small>`]); }
      // your name for the board: whatever you typed last time, or Guest if you leave it empty
      // (a name someone else has: said beside the box, which is scrolled to and picked so typing replaces it)
      if (canPost) rows.push(['Name', `<input name="player" class="jf-name" maxlength="20" placeholder="Guest" autocomplete="nickname" value="${esc(typed)}">${result?.why === 'taken' ? '<small class="jf-wrap jf-taken">That name is already in use. Type another.</small>' : ''}`]);
      const buttons = [], openPieces = () => { this.endView = 'pieces'; showPieces(this.ui, () => show(last), pieces.map((p) => p.id)); };
      const found = pieces.length ? [{ label: piecesFound(pieces), cls: 'jf-new-pieces', onClick: openPieces }] : [];   // dressEnd puts it among the results
      // back to the title, whose Play picks a jelly and a world; after a death it is the big button (Enter still submits).
      // A new world's later act opened by its own address starts over there
      const tryAgain = { label: again, go: dead || !canPost, onClick: () => { if (this.wild > 1 && !this.carry) goToAct(1); else this.onMainMenu(); } };
      if (quiet) {
        const retry = { label: again, go: true, onClick: !pulse ? tryAgain.onClick : () => {
          this.endView = 'retry';
          pulse.retry(() => goToWorld('jungle', { continue: true, fresh: true }));
        } };
        if (!details) {
          endStyles();
          const more = { label: canPost ? 'Run details & submit' : 'Run details', onClick: () => { details = true; show(last); } };
          this.ui.message(title, sub, [], [retry, more, { label: 'Main menu', onClick: () => this.onMainMenu() }, ...found], `jf-end${dead ? ' jf-end-dead' : ''} jf-pulse`);
          dressEnd(this.ui.modal, this, { memorial: {
            place: WORLDS[this.wild - 1]?.place || '', killer, shown, best: best && !deep,
            record: !deep && B?.localBest?.score,
          } });
          return;
        }
        buttons.push({ label: 'Back', onClick: (v) => { typed = v.player ?? typed; details = false; show(last); } });
      } else if (dead) buttons.push(tryAgain);
      if (offerEasy) buttons.push({ label: 'Try Easy mode', onClick: () => { chooseEasy(true); tryAgain.onClick(); } });
      if (canPost) {
        buttons.push({ label: `${icon('share')} Submit score`, go: !dead, enter: true, onClick: (v) => {
          typed = (v.player || '').trim().slice(0, 20);
          show({ posted: false, why: 'sending' });
          B.post({ ...posting, name: typed || 'Guest' }).then((r) => { if (r.posted) saveName(typed); this.lastPost = last = r; if (this.endView === 'summary') show(r); });
        } });
      }
      if (!dead) buttons.push(tryAgain);
      if (B) buttons.push({ label: `${icon('trophy')} Leaderboard`, onClick: () => this.showBoard(() => { typed = B.mine?.name || typed; show(result); }, entry.jelly) });
      buttons.push({ label: `${icon('medal')} Achievements`, onClick: () => this.showAchievements(() => { typed = B?.mine?.name || savedName() || typed; show(result); }) });
      if (this.wild) buttons.push(...(found.length && !details ? found : [{ label: 'Pieces', onClick: openPieces }]));   // (Run details: the screen before it showed them)
      // Share: a picture of how the run ended, made on this tap only; if it fails, the screen comes back as it was
      if (!this.dev) buttons.push({ label: `${icon('share')} Share`, onClick: () => {
        if (this.sharing) return show(last);   // a second tap while the first is still being made
        this.sharing = true;
        const card = { score: shown, time: this.t, won, jelly: CONTENT.jellies[this.jelly]?.name || '', title: won ? this.say.won : this.say.died, line: won ? this.say.survived : killer ? `${this.say.by} ${killer}` : this.say.diedOf, face: null };
        try { card.face = this.shareFace?.(this.playerLook?.() || {}) || null; } catch {}
        shareCard(card).catch(() => {}).finally(() => { this.sharing = false; if (this.endView === 'summary') show(last); });
      } });
      // the beta bubble: only the game's own site keeps feedback (leaderboard.js feedback)
      if (B?.web) buttons.push({ label: 'Jelly Run is still in beta! Tap to bloop us your thoughts', corner: true, onClick: () => this.showFeedback(() => show(last), entry) });
      endStyles();
      // a death's numbers wait for the jelly to finish drying out behind it (dried-out.js)
      const settle = dead && !pulse && this.driedOut.active && !this.driedOut.reduced ? Math.max(0, LOOK.num('death-dry-time', 0.8) - this.driedOut.t) * 1000 : 0;
      this.ui.message(title, result?.why === 'sending' ? 'Sending your score…' : sub, rows, buttons, dead ? 'jf-end jf-end-dead' : 'jf-end', hint, settle);
      dressEnd(this.ui.modal, this);   // time, Level and bugs; the Treasures taken
      const box = result?.why === 'taken' && this.ui.modal.querySelector('input[name="player"]');
      if (box) { box.parentElement.scrollIntoView({ block: 'nearest' }); box.focus({ preventScroll: true }); box.select(); }
    };
    show(null);
    // the game's own site keeps a board for each jelly type: read this run's, and offer Submit score only if it makes that one
    if (B?.web && !this.dev && !this.easy) {
      const could = B.qualifies(shown, entry.jelly);
      B.open();
      B.load(entry.jelly).then(() => {
        if (this.endView !== 'summary' || B.qualifies(shown, entry.jelly) === could) return;
        const box = this.ui.modal.querySelector('input[name="player"]');
        if (box) typed = box.value.trim().slice(0, 20);   // what was typed so far survives the redraw
        show(last);
      });
    }
    // each golden award it earned gets its own reveal over that, your jelly wearing it (ui.js award)
    const say = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    const playAs = (id) => { TYPE_PICK.start = TYPE_PICK.reveal = id; saveJelly(id); markSeen(id); };   // the pick screen then opens on it
    const reveals = typeIds.map((id) => ({ jelly: true, name: CONTENT.jellies[id].name, need: CONTENT.jellies[id].about, mark: typeShown(id).mark, play: () => playAs(id), face: this.jellyFace?.(this.playerLook?.() || {}) }));
    this.ui.award([...reveals, ...earned.map((a) => ({ name: a.name, need: say(needText(requirement(a.key, a.id))), wear: () => this.onWear?.(a.key, a.id),
      face: this.jellyFace?.({ ...(this.playerLook?.() || {}), [a.key]: a.id }) }))]);
  }

  // The beta feedback box (the end screens' bubble): what the player types goes to the Worker's
  // feedback table with this run's build, act, score and device; back() returns to the end screen
  showFeedback(back, entry, note = '', text = '') {   // entry.screen: where the box was opened (end, pause or title)
    this.endView = 'feedback';
    const title = 'Bloop us a message';
    const send = { label: 'Send', go: true, onClick: (v) => {
      const typed = (v.feedback || '').trim();
      if (!typed) { this.showFeedback(back, entry, 'Type something first.'); return; }
      this.ui.message(title, 'Sending…', [], [{ label: 'Back', onClick: back }]);
      const device = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 'phone' : 'desktop';
      this.board.feedback({ text: typed, build: entry.build, act: this.act, won: entry.won, score: entry.score, device, from: fromTag(), screen: entry.screen || 'end' }).then((r) => {
        if (this.endView !== 'feedback') return;
        if (r.sent) this.ui.message('Message received!', 'Your note just floated up to us. Thanks for helping the jelly grow!', [], [{ label: 'Back', go: true, onClick: back }]);
        else this.showFeedback(back, entry, r.why === 'slow' ? 'Please wait a moment before sending more.' : 'Couldn\'t send it. Check your connection and try again.', typed);
      });
    } };
    this.ui.message(title, `${note ? `<b>${note}</b><br>` : ''}Loved a fight? Got stung by a bug? Tell the jelly everything.
      <textarea name="feedback" class="jf-feedback" maxlength="1000" rows="5" placeholder="Type your thoughts here…">${esc(text)}</textarea>`, [], [send, { label: 'Back', onClick: back }]);
  }

  // Compact act snapshots for balancing; transport retries without blocking the game.
  // Only actual play counts, never menus, dev modes or story URLs.
  recordRun(outcome) {
    if (this.dev || !this.logStarted || !this.board?.runLog || this.telemetryDisabled) return;
    if (outcome === 'in-progress') {
      if (this.phase === 'dead') outcome = 'died';
      else if (this.phase === 'won' || this.bossWon) outcome = this.nextAct ? 'next-act' : 'won';
    }
    if (['died', 'won', 'ended', 'next-act'].includes(outcome)) this.logFinal = outcome;
    outcome = this.logFinal || outcome;
    const B = this.boss, round = (n) => Math.round(n * 10) / 10, tens = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(v)])), field = (() => { try { return this.fieldNumbers?.(); } catch { return null; } })();
    const row = {
      run: this.logId, build: (typeof window !== 'undefined' && window.JF_BUILD) || '', act: this.act, outcome,
      score: this.score(), time: Math.round(this.t), level: this.level, kills: this.kills, body: this.playerBody?.() || '',
      treasures: [...this.owned].map((id) => [id, this.owned.count(id)]), evolutions: [...this.evolved],
      lost: Object.fromEntries(Object.entries(this.lost).map(([k, v]) => [k, round(v)])),
      details: { season: SEASON, ...(this.wild ? { world: 'light' } : {}), from: fromTag(), easy: this.easy, jelly: this.jelly, ...(this.depth ? { depth: this.depth, pressures: { ...this.pressures } } : {}), upgrades: [...this.upgrades], elitesBeaten: this.elitesBeaten, score: (({ won, elites, act, world, ...f }) => f)(this.scoreFacts()), elites: [...this.eliteLog], treasuresObtained: this.treasuresObtained,
        pickups: [...this.pickupLog], ...(this.firstRun.log.length ? { stops: this.firstRun.log.map((x) => [x.id, x.seconds, +x.skip]) } : {}), offers: this.offerLog.map((o) => [...o]), cards: this.cardLog.map((c) => [...c]), dealt: Object.fromEntries(Object.entries(this.dealt).map(([k, v]) => [k, round(v)])), healed: tens(this.healed), overheal: tens(this.overheal), prevented: tens(this.prevented), shieldRefilled: round(this.shieldRefilled), bossDoor: this.bossDoor, ...(this.act === 1 ? { thumbs: this.thumbs?.details } : {}), killedBy: outcome === 'died' ? this.killedBy : null, perf: field?.perf, settings: field?.settings },
      bossLeft: B && !this.bossWon ? Math.round((100 * Math.max(0, B.hp)) / B.maxHp) : null,
      device: typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 'phone' : 'desktop',
    };
    const snapshot = JSON.stringify(row);
    if (snapshot === this.logSnapshot) return;
    this.logSnapshot = snapshot;
    this.logRevision = Math.max(Date.now(), this.logRevision + 1);
    this.board.saveRun({ ...row, revision: this.logRevision });
  }

  // the vent hint is for a device that has never ridden one or been told: either one settles it for good
  ventHintSeen() {
    this.ventHinted = true;
    try { localStorage.setItem(VENT_HINT_KEY, '1'); } catch {}
  }

  // the bug, Elite or Boss behind a damage source ('boss', 'coffee', 'ants-pin' …)
  unitOf(by) {
    return by === 'boss' ? this.stage.boss.kind : ({ coffee: 'mug', cream: 'whipper', balloon: 'whipper' }[by]) || by.split('-')[0];
  }
  // what took Health (or landed the last hit), in words: a bug, an Elite, the act's Boss, else the source in plain words
  sourceName(key) {
    if (key === 'boss') return this.stage.boss.name;
    const w = String(key).replace(/[-_]+/g, ' ').trim();
    return CONTENT.enemies[key]?.name || ELITE_NAMES[key] || CONTENT.bosses[key]?.name || sourceName(key) || w.charAt(0).toUpperCase() + w.slice(1);
  }
  killerName() {
    const k = this.killedBy;
    return k ? this.sourceName(k.unit || k.source) : '';
  }
  // the source that took the most Health this act: [key, Health, share of all Health lost], or null (run.lost)
  topLoss() {
    const all = Object.entries(this.lost).filter(([, v]) => v > 0), sum = all.reduce((n, [, v]) => n + v, 0);
    if (!sum) return null;
    const [k, v] = all.sort((x, y) => y[1] - x[1])[0];
    return [k, v, v / sum];
  }
  // "Mosquito · 60% of the Health you lost" (run.lost)
  biggestLoss() {
    const t = this.topLoss();
    return t ? `${esc(this.sourceName(t[0]))} <small>· ${Math.round(100 * t[2])}% of the Health you lost</small>` : '';
  }
  // the death tip of the bug, Elite or Boss that took the most Health, when it took TIP_SHARE of it and at least TIP_MIN (content tip=); else null
  deathTip() {
    const t = this.topLoss();
    if (!t || t[2] < TIP_SHARE || t[1] < TIP_MIN) return null;
    const u = this.unitOf(t[0]);
    return (CONTENT.enemies[u] || CONTENT.elites[u] || CONTENT.bosses[u])?.tip || null;
  }
  // Where a death left the act, as a recap row: "So close" only for a real near miss (the last NEAR_SECONDS
  // before the boss, or the boss at NEAR_BOSS_PCT Health or less); else the time still to come, or the boss's Health left
  howClose() {
    const name = this.stage.stageDoor ? 'The stage door' : this.stage.boss.name, B = this.boss;   // a two-scene act's room: the door is what's coming
    if (B && !this.bossWon) {
      const pct = Math.max(1, Math.round((100 * Math.max(0, B.hp)) / B.maxHp));
      return pct <= NEAR_BOSS_PCT ? ['So close', `${name} had ${pct}% Health left`] : ['Health left', `${name} · ${pct}%`];
    }
    const left = Math.ceil(this.duration - this.t);
    if (left <= 0) return null;
    return [left <= NEAR_SECONDS ? 'So close' : 'Time to', `${name.replace(/^The /, 'the ')} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`];
  }

  // What the run takes into the next act (stages.js; Run.start reads it back as this.carry)
  finishChallengeBoss() {
    if (!this.bossWon || this.challenges.bosses.includes(this.act)) return;
    this.challenges.bosses.push(this.act);
    if (!this.bossHurt) this.challenges.perfect.push(this.act);
    this.earnEarly();
  }

  // the early Achievements (achievements.js): earned the moment a run does them, never in a dev or Easy run
  earnEarly() {
    if (this.easy) return;
    const fresh = awardEarly(this.challenges, this.dev);
    if (!fresh.length) return;
    this.newAchievements.push(...fresh);
    this.hud.toast(`Achievement: ${fresh.map(a => a.name).join(', ')}`, 3200);
  }

  carryOver() {
    return {
      ...(this.wild ? { light: this.wildRun } : {}), score: this.score(), easy: this.easy, stats: this.stats, jelly: this.jelly, level: this.level, xp: this.xp, purse: this.purse,
      owned: [...this.owned].map((id) => [id, this.owned.count(id)]), grown: this.grown, growCount: this.growCount, growTotal: this.growTotal,
      chestsOpened: this.chestsOpened, saved: this.saved, reborn: this.reborn, evolved: this.evolved, upgrades: this.upgrades, newFinds: this.newFinds,
      selves: this.selves, pearls: this.pearls, awardsBefore: this.awardsBefore, openedBefore: this.openedBefore, typesBefore: this.typesBefore, logId: this.logId, pressures: this.pressures, challenges: JSON.parse(JSON.stringify(this.challenges)),
    };
  }

  // A walled boss arena keeps the jelly in. The walls stop it, but should it ever end up past one
  // (squeezed out where two meet, over the top on a stack of mid-air jumps), it's put straight back
  // just inside, on the arena's floor, instead of falling out of the fight. Its bugs are held inside
  // too (enemies.keepIn): one the boss dumps out against a wall can't end up stuck in or behind it
  keepInArena(P) {
    const B = this.stage.boss;
    if (!B.walls?.length) return;
    this.enemies.keepIn(B.arenaMin, B.arenaMax);
    const p = P.position, r = P.cfg.radius, [x0, y0, z0] = B.arenaMin, [x1, , z1] = B.arenaMax;
    const out = p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1, fell = p.y < y0 - 0.05;
    if (!out && !fell) return;
    p.x = THREE.MathUtils.clamp(p.x, x0 + r, x1 - r);
    p.z = THREE.MathUtils.clamp(p.z, z0 + r, z1 - r);
    P.velocity.x = P.velocity.z = 0;
    if (fell) { p.y = B.arenaMax[1]; P.velocity.y = 0; P.snapToGround(B.arenaMax[1] - y0 + 0.1); }
    P.syncMesh();
  }

  // The lifetime totals earned cosmetics are judged by (cosmetics.js): this run's bugs cleared since
  // last time, and anything else (a run ended, a win). Called as a run ends, before the next act
  // loads, and when the page goes away mid-run (main.js), so no bug is counted twice or lost.
  // A dev mode (1 on 1, fight the boss) counts nothing.
  flushFeats(extra = {}) {
    if (this.dev) return;
    addFeats({ kills: this.kills - this.featKills, ...extra });
    // and its Pearls: the bugs since last time, and a run ended or won
    this.earn(pearlsFor({ kills: this.kills }) - pearlsFor({ kills: this.featKills }) + pearlsFor({ won: extra.wins > 0 }));
    this.earn(pearlsFor({ ended: extra.runs > 0 }), true);   // a run's ending Pearls are never raised by Depth: dying at once deep is no farm
    this.featKills = this.kills;
  }
  // Pearls into the bank as they're earned (cosmetics.js), so a closed tab keeps them; a dev run earns none
  // plain: not raised by the run's Depth (a run's ending, the Deep End's first-clear Pearls)
  earn(n, plain = false) {
    if (this.dev || !(n > 0)) return;
    if (this.easy) { this.easyPearls += n * EASY.pearls; n = Math.floor(this.easyPearls); this.easyPearls -= n; if (!n) return; }   // half, the odd one carried to the next
    else if (this.depth && !plain) { this.depthPearls += n * depthBonus(this.depth); n = Math.floor(this.depthPearls); this.depthPearls -= n; if (!n) return; }   // the Depth bonus, the fraction carried
    this.pearls += n;
    addPearls(n);
  }

  // An act beaten with another to come: the run moves on with everything it has (level, stats,
  // treasures, score so far); you submit the score at the end of the run. The device keeps the next act from here on, and
  // the tab that this screen is up (`again`: a reload came back to it, and the next act is kept already, perhaps further on)
  actComplete(next, again = false) {
    this.flushFeats();
    const carry = this.carryOver(), score = carry.score;
    if (next.world) carry.behind = { t: this.t, earned: this.newAchievements.map((a) => a.name) };   // said under the next land's name (place-card.js)
    this.recordRun('next-act');
    endStyles();
    const seed = 2 + Math.floor(Math.random() * 1e6);   // (a new world's next act: land of its own)
    const keep = () => { if (this.dev) return; if (next.world) keepWild(seed, carry, next.world); else keepRun(next.id, carry); };
    this.keepPick('done');
    this.movedOn = true;
    if (!again) keep();
    const go = () => {
      const k = !this.dev && (next.world ? keptWild() : keptRun());
      if (k && k.act > this.act && k.carry.logId === this.logId) { goOn(!!next.world); return; }   // (kept as this screen opened, or gone further on since, in another tab)
      keep();
      if (next.world) goToWorld(next.world, { continue: true }, { carry, seed });   // another address
      else goToAct(next.id, carry, { continue: true });
    };
    if (next.world) { go(); return; }   // no screen between two lands: the next one's own card says how the last went
    this.ui.message(`${stamp()} ${this.say.done(this.act)}`, `Next: ${next.subtitle}${next.clock ? `, ${clockText(next.clock[0])}` : ''}`,
      [...(this.newAchievements.length ? [this.achievementRow()] : []), ['Score so far', `<span class="jf-score">${counter(score, '', this.carry?.score || 0)}</span>`], ...this.scoreParts().filter(([, v]) => v).map(([k, v]) => [k, counter(v, '+')])],
      [{ label: this.say.onward(next), go: true, onClick: go }], 'jf-end', this.scoreHint(this.scoreParts()));   // straight into it, no main menu
    dressEnd(this.ui.modal, this);   // time, Level and bugs; the Treasures taken
    sfx.stamp();
  }

  // The Treasure book (collection.js) as a dialog: every Treasure, evolution, Elite and boss, found or not.
  // With jelly types on (docs/jelly-types/spec-meta.md): a Jellies page first (locked types as silhouettes
  // with their goal), then each type's Attack upgrades; the Treasures page leaves out retired
  // Treasures and takes the former evolutions in with the Legendaries; no Evolutions page
  showBook(back) {
    const f = found(), RANK = ['common', 'rare', 'epic', 'legendary'], types = true;
    const sec = (title, kind, list) => ({ title, items: list.map((x) => ({ kind, ...x, found: isFound(x.kind || kind, x.id, f) })) });
    const treasures = TREASURES.filter((t) => !t.retired).map((t) => ({ id: t.id, icon: t.icon, name: t.name, text: t.text, color: treasureTier(t).color, rank: RANK.indexOf(t.rarity), rarity: t.rarity[0].toUpperCase() + t.rarity.slice(1) }));
    const evolutions = EVOLUTIONS.filter((e) => !e.retired).map((e) => ({ id: e.id, icon: e.icon, name: e.name, text: e.text, ...(types ? { kind: 'evolutions', color: treasureTier({ rarity: 'legendary' }).color, rank: RANK.length - 1, rarity: 'Legendary' } : {}) }));
    const jellies = types ? [
      { title: 'Jellies', items: Object.values(CONTENT.jellies).map((J) => { const S = typeShown(J.id); return { kind: 'jellies', id: J.id, icon: S.icon, name: S.name, text: S.about, found: !S.lock, locked: S.lock?.goal, color: S.mark }; }) },
      ...Object.values(CONTENT.jellies).filter((J) => !typeLock(J.id)).map((J) => sec(`${art('jellies', J.id, J.icon, true)} ${J.name}: Attack upgrades`, 'upgrades', CONTENT.upgrades.filter((u) => u.jelly === J.id).map((u) => ({ id: u.id, icon: u.icon, name: u.name, text: u.text })))).filter((s) => s.items.length),
    ] : [];
    // found() lists ids in the order they were found, so the last few are the newest
    const recent = (f.treasures || []).slice(-6).reverse().map((id) => treasures.find((t) => t.id === id)).filter(Boolean).map((t) => ({ kind: 'treasures', ...t, found: true }));
    this.ui.book('Treasure book', [
      ...jellies,
      sec('Treasures', 'treasures', [...treasures, ...(types ? evolutions : [])].sort((a, b) => a.rank - b.rank)),
      ...(types ? [] : [sec('Evolutions', 'evolutions', evolutions)]),
      sec('Elites', 'elites', Object.values(CONTENT.elites).filter((e) => e.id && (!e.test || isFound('elites', e.id, f))).map((e) => ({ id: e.id, icon: e.icon, name: e.name, text: 'beaten.' }))),
      sec('Bosses', 'bosses', [...APARTMENT, ...WORLDS.filter((w) => isFound('bosses', w.kind, f)).map((w) => ({ boss: { kind: w.kind, name: w.boss } }))].map((st) => {   // (the new world's as they are met: beaten)
        const boss = Object.values(CONTENT.bosses).find((b) => b.name === st.boss.name);   // the Clog's discovery key differs from its content ID
        return { id: st.boss.kind, artId: boss?.id, icon: boss?.icon, name: st.boss.name, text: 'beaten.' };
      })),
    ], back, recent);
  }

  // The leaderboard as a dialog; back() returns to where it was opened from
  showAchievements(back) {
    this.endView = 'achievements';
    const earned = earnedAchievements();
    const prints = Object.values(PRINTS);
    this.ui.achievements(ACHIEVEMENTS.map(a => ({ ...a, text: a.typesText || a.text, earned: earned[a.id],
      print: prints.find(([,id]) => id === a.id)?.[0] })), back,
      () => this.showAchievementBoard(() => this.showAchievements(back)));
  }

  // Trophies' Ticket stubs: a slot per jelly type in roster order, filled once it has beaten the Encore (encore-memory.js)
  showStubs(back) {
    this.endView = 'stubs';
    const stubs = ticketStubs();
    this.ui.stubs(Object.keys(CONTENT.jellies).map((id) => {
      const S = typeShown(id), s = stubs[id];
      const hide = S.lock && !s;                                     // (a type with a stub has won: never hidden)
      return { id: hide ? null : id, name: hide ? '?' : CONTENT.jellies[id].name, icon: hide ? '?' : CONTENT.jellies[id].icon, accent: hide ? S.mark : LOOK.color(`type-${id}`, '#8fd9ff'), stub: s ? { ...s, time: clock(s.secs) } : null };
    }), back);
  }

  // Trophies' Tridents: every jelly type in roster order, its three Tridents and the deepest it has won (depth.js)
  showTridents(back) {
    this.endView = 'tridents';
    const rec = depthRecords();
    this.ui.tridents(Object.keys(CONTENT.jellies).map((id) => {
      const S = typeShown(id), r = rec[id], got = r?.tridents || {};
      return { id, name: S.name, icon: CONTENT.jellies[id].icon, accent: S.lock ? S.mark : LOOK.color(`type-${id}`, '#8fd9ff'), locked: !!S.lock, open: !!r, best: r?.best || 0,
        tris: TRIDENTS.map((k) => trident(k, !!got[k])).join(''), earned: TRIDENTS.filter((k) => got[k]).length };
    }), back);
  }

  async showAchievementBoard(back, entry = null) {
    this.endView = 'achievement-board';
    const request = this.achievementRequest = (this.achievementRequest || 0) + 1;
    const backButton = { label: 'Back to achievements', go: true, onClick: () => { this.endView = 'achievements'; back(); } };
    this.ui.message('Achievement Top 5', entry ? 'Sharing your achievements…' : 'Loading players…', [], [backButton], 'jf-book jf-board');
    const data = await this.board?.achievementBoard?.(entry) || { error: 'offline' };
    if (this.endView !== 'achievement-board' || this.achievementRequest !== request) return;
    const earned = earnedAchievements(), ids = ACHIEVEMENTS.filter(a => earned[a.id]).map(a => a.id), rows = [];
    let rank = 0;
    for (const [i, player] of (data.top || []).slice(0, 5).entries()) {
      if (!i || player.count !== data.top[i - 1].count) rank = i + 1;
      const portrait = this.jellyFace?.(player.look || { body: player.body });
      rows.push([`<i class="jf-rank">${rank}.</i>${portrait ? `<img class="jf-jelly" src="${portrait}" alt="">` : ''}<span class="jf-who">${esc(player.name || 'Guest')}${player.id === this.board?.id ? ' <small>(you)</small>' : ''}</span>`, `${player.count}/${ACHIEVEMENTS.length}`]);
    }
    const buttons = [];
    if (data.error) buttons.push({ label: 'Retry', onClick: () => this.showAchievementBoard(back) });
    if (data.mine) rows.push(['Your shared total', `${data.mine.count}/${ACHIEVEMENTS.length}`]);
    if ((!data.error || data.error === 'taken') && ids.length) {
      rows.push(['Your earned total', `${ids.length}/${ACHIEVEMENTS.length}`]);
      rows.push(['Player name', `<input name="achievementPlayer" class="jf-name" maxlength="20" placeholder="Guest" autocomplete="nickname" value="${esc(data.mine?.name || entry?.name || this.board?.mine?.name || savedName())}">`]);
      buttons.push({ label: 'Share my achievements', enter: true, onClick: values => {
        const name = (values.achievementPlayer || '').trim().slice(0, 20) || 'Guest';
        this.showAchievementBoard(back, { name, achievements: ids, look: this.playerLook?.() });
      } });
    }
    buttons.push(backButton);
    const note = data.error === 'taken' ? 'That name is already in use. Choose another.' : data.error === 'slow' ? 'Please wait a moment before sharing again.' : data.error === 'unplayed' ? 'Finish an act first, then share your achievements.' : data.error ? 'The shared achievement board is unavailable. Your earned achievements are safe in this browser.'
      : `${entry ? 'Achievements shared. ' : ''}${data.top.length ? 'Most unique achievements earned across winning runs. Equal totals share a rank.' : 'No players yet. Earn an achievement and share it to enter.'}`;
    this.ui.message('Achievement Top 5', note, rows, buttons, 'jf-book jf-board jf-achievement-board');
  }

  // tab: the board to open on (a jelly type's id, 'all' or 'champions'); only the game's own site has tabs
  showBoard(back, tab = 'champions') {
    const B = this.board;
    this.endView = 'board';
    if (B.web) return this.showTabs(back, tab);
    const draw = () => {
      if (this.endView !== 'board') return;
      const buttons = [{ label: 'Back', go: true, onClick: () => { B.onChange = null; back(); } }];
      this.ui.message('Leaderboard', B.note(), B.table(this.jellyFace, (id) => (CONTENT.jellies[id] || CONTENT.jellies.normal).name), buttons, 'jf-board');
    };
    draw();
    B.onChange = draw;                  // redraw as the scores come in (and when someone else posts)
    B.ready.then(() => B.refresh());
  }

  // The tabbed board: Champions, All, then a tab for each open jelly type (a locked one stays a surprise).
  // A Deep End run is a row like any other, with its Depth (and the Trident its win earned) beside the score
  showTabs(back, tab) {
    const B = this.board;
    const types = Object.entries(CONTENT.jellies).map(([id, j]) => ({ id, name: j.name, icon: j.icon, locked: !!typeLock(id) }));
    const tabs = [{ id: 'champions', label: `${icon('trophy')} Champions` }, { id: 'all', label: 'All' }, ...types.filter((t) => !typeLock(t.id)).map((t) => ({ id: t.id, label: art('jellies', t.id, t.icon, true), name: t.name }))];
    if (!tabs.some((t) => t.id === tab)) tab = 'champions';
    const T = CONTENT.tridents, tri = (r) => { const k = r.won && [...TRIDENTS].reverse().find((m) => r.depth >= T[m]); return k ? trident(k, true) : ''; };   // the Trident that row's win earned
    const body = (fade) => { if (this.endView !== 'board') return; const v = B.view(tab, { face: this.jellyFace, types, tri }); this.ui.boardBody(v.note, v.rows, { cls: v.cls, fade }); };
    const buttons = [{ label: 'Back', go: true, onClick: () => { B.onChange = null; back(); } }];
    if (B.mine) buttons.unshift({ label: 'Change name', onClick: () => { B.onChange = null; this.changeBoardName(() => this.showBoard(back, tab)); } });
    if ((B.season ?? SEASON) > 1) buttons.unshift({ label: 'Past seasons', onClick: () => { B.onChange = null; this.showPast(back, tab); } });
    B.open();                           // this visit reads each tab afresh
    this.ui.board({ title: 'Leaderboard', season: B.season ?? SEASON, tabs, active: tab, buttons, onTab: (id) => { tab = id; this.ui.setTab(id); body(true); B.load(id); } });
    body(false);
    B.onChange = () => body(false);     // redraw as a tab's scores come in
    B.ready.then(() => B.load(tab));
  }

  // Past seasons: a tab for each (newest first), its Champions and the top 3 of All. Read-only; back returns to the board on `tab`
  showPast(back, tab) {
    const B = this.board;
    const types = Object.entries(CONTENT.jellies).map(([id, j]) => ({ id, name: j.name, icon: j.icon, locked: !!typeLock(id) }));
    const tabs = Array.from({ length: (B.season ?? SEASON) - 1 }, (_, i) => ({ id: String((B.season ?? SEASON) - 1 - i), label: `Season ${(B.season ?? SEASON) - 1 - i}` }));
    let at = tabs[0].id;
    const body = (fade, data = B.past.get(Number(at))) => { if (this.endView !== 'past') return; const n = Number(at), v = B.pastView(n, data, { face: this.jellyFace, types }); this.ui.boardBody(v.note, v.rows, { cls: v.cls, fade }); };
    const show = async (id) => { at = id; this.ui.setTab(id); body(true); const data = await B.loadPast(Number(id)); if (at === id) body(false, data); };
    this.endView = 'past';
    this.ui.board({ title: 'Past seasons', tabs, active: at, buttons: [{ label: 'Back', go: true, onClick: () => this.showBoard(back, tab) }], onTab: show });
    body(false);
    show(at);
  }

  changeBoardName(back) {
    this.endView = 'rename';
    let typed = this.board.mine?.name || savedName();
    const draw = (note = 'Your score and place stay the same.', sending = false) => {
      const buttons = [{ label: 'Cancel', onClick: back }];
      if (!sending) buttons.unshift({ label: 'Save name', go: true, onClick: async values => {
        typed = (values.player || '').trim();
        if (!typed) { draw('Enter a name.'); return; }
        draw('Saving your name…', true);
        const result = await this.board.rename(typed);
        if (this.endView !== 'rename') return;
        if (result.renamed) { back(); return; }
        draw({ taken: 'That name is already in use. Choose another.', slow: 'Please wait 15 s and try again.' }[result.why] || 'Couldn’t save your name. Please try again.');
      } });
      this.ui.message('Change name', note, [['Name', `<input name="player" class="jf-name" maxlength="20" autocomplete="nickname" aria-label="Leaderboard name" value="${esc(typed)}">`]], buttons);
    };
    draw();
  }

  // ------------------------------------------------------------ music
  // The beat now, for what goes off on the music (bugs and the Encore on the beat): the song's as the
  // speakers play it (main.js song.beat), or, while no song plays (sound off, not started, a story), the
  // run's own count at the act's song's tempo
  keepTime(dt) {
    const b = this.song?.beat?.();
    const bpm = (this.phase === 'boss' && TRACKS[this.stage.boss?.track]?.bpm) || this.bpm || 120;   // (a Boss's fight has its own song)
    this.beat = Number.isFinite(b) ? b : (this.beat ?? 0) + dt * bpm / 60;
    this.enemies.beat = this.beat; this.enemies.bpm = bpm;   // the song's beat for bugs with on-beat, and its tempo (a word's beats turned into seconds)
  }

  // What the soundtrack (music.js) should play: the act's own song while you explore (its stage's
  // `music`: "Puddle Drift", "Ephyra Tide", "Medusa Bloom"; its `track`, a recorded bed with the drums on it, once loaded), building with the bugs close by and the hour; "Domestic Machinery" for the Vacuum, wilder as it weakens
  musicState() {
    if (this.phase === 'explore') {
      const P = this.player.position;
      let near = 0;
      for (const e of this.enemies.list) if (!e.dead && !e.proxy?.conf && e.pos.distanceTo(P) < 0.7) near += e.proxy ? 4 : 1;   // elites count for more
      return { song: this.stage.music || 'drift', track: this.stage.track, intensity: Math.min(1, 0.12 + 0.6 * Math.min(1, near / 10) + 0.3 * this.night) };
    }
    if (this.phase === 'boss' && this.boss && !this.boss.dead && !this.boss.falling) return { song: this.boss.music === null ? null : this.boss.music || 'machinery', track: this.stage.boss.track, intensity: 0.62 + 0.45 * (1 - this.boss.hp / this.boss.maxHp), suck: this.boss.state === 'suction', muffle: this.boss.muffle ?? 0 };
    // under the death and win screens: the act's bed, very quiet and muffled (Music Off keeps it silent, main.js); the Encore's arena plays only its recording
    if ((this.phase === 'dead' || this.phase === 'won') && this.stage.track && !this.stage.arena) return { song: this.stage.music || 'drift', track: this.stage.track, intensity: 0, hush: 1, muffle: 1 };
    return { song: null, intensity: 0, fade: this.hushed ? LOOK.num('ambience-hush', 0.6) : undefined };
  }
  // a Boss that comes in silence (its block's `silent`): not a sound until its fight begins
  get hushed() { return this.phase === 'intro' ? !!this.stage.boss.silent : this.phase === 'explore' && !!this.stage.hush?.(); }

  // What the room tone (ambience.js) should do: which act's bed, how far the sun is up (act 4's birds), and
  // whether to step back (a Boss, bugs close in, paused) or fall silent (the Encore's arena plays only its recording)
  ambienceState() {
    const S = this._amb ||= { act: 1, dawn: 0, off: false, boss: false, intensity: 0, paused: false };
    S.act = this.stage.bed ?? this.stage.id;      // (a test world is silent unless it has a bed of its own)
    S.hears = this.stage.hears?.(this.player.position) ?? null;
    S.hush = this.hushed;
    S.off = S.hush || !!this.stage.arena || (!!this.stage.test && !this.stage.bed) || this.phase === 'dead' || this.phase === 'won';
    S.boss = this.phase === 'boss' || this.phase === 'intro';
    S.intensity = this.phase === 'explore' ? this.musicState().intensity : 0;
    S.dawn = this.stage.sun ? this.night : 0;
    S.paused = !!this.paused;
    return S;
  }

  // ------------------------------------------------------------ HUD
  // How far along each timed treasure or evolution is, by its id: { left, spent }, where left is the
  // share of its wait still to go (0 = ready or going off now, 1 = just went off) and spent is a
  // once-a-run (or once-an-act) effect already used. The HUD draws them as clock faces.
  cooldowns() {
    const M = this.mods, G = this.gadgets, cd = M.cooldownScale ?? 1, out = (this._cd ||= {});
    for (const k in out) delete out[k];
    const put = (id, left, spent = false) => {
      if (!id) return;
      left = Math.max(0, Math.min(1, left));
      if (!out[id] || left < out[id].left) out[id] = { left, spent };   // several copies: the soonest
    };
    for (const T of M.timed) { const k = T.effects.some((ef) => ef.kind === 'turret') ? cd * M.turretUp.rate : cd; put(T.owner, (G.t[T.key] ?? T.first * k) / (T.every * k)); }   // (turret-up rate=, as gadgets.js)
    for (const H of M.onHurt) {
      const used = H.oncePerAct && this.onceUsed.has(H.key);   // once-per-act: spent until the next act
      put(H.owner, used ? 1 : ((this.hurtCd[H.key] || 0) - this.t) / (H.cooldown * cd), used);
    }
    M.squeaks.forEach((Q, i) => put(Q.owner, ((this.squeakCd[i] || 0) - this.t) / (Q.cooldown * cd)));
    const O = M.owners;
    if (M.mouse) put(O.mouse, (G.t.mouse ?? M.mouse.every * cd * 0.6) / (M.mouse.every * cd));
    if (M.reflect) put(O.reflect, (this.reflectAt - this.t) / (M.reflect.every * cd));
    if (M.deathSave) put(O.deathSave, this.saved ? 1 : 0, this.saved);
    if (M.luckySave) put(O.luckySave, this.luckySaved ? 1 : 0, this.luckySaved);   // Rabbit's Foot: grey until the next act
    if (M.rebirth) put(O.rebirth, this.polypT > 0 ? 0 : this.rebornThisAct ? 1 : 0, this.rebornThisAct && !(this.polypT > 0));
    if (M.decoy) put(O.decoy, 1 - this.mirage.wait / (M.decoy.every * cd));
    if (M.wallSpring) put(O.wallSpring, (this.wallSpringAt - this.t) / (M.wallSpring.cooldown * cd));
    if (M.firstTreasureBonus) put(O.firstTreasureBonus, this.actTreasuresOpened >= 1 ? 1 : 0, this.actTreasuresOpened >= 1);
    return out;
  }

  refreshHud() {
    this.hud.showMap(this.firstRun.mapShown);   // a first run: hidden until the first Treasure (first-run.js)
    const h = this.hud;
    h.setHealth(this.health, this.S.health, { heal: !!this.healthPulse, seep: !!this.draining });
    h.setDraining(!!this.draining && (this.phase === 'explore' || this.phase === 'boss'));
    h.setVeil(this.fx.low() ? juice.grey : 0);   // Snooze's colour drain on Low (no output pass to grey the frame)
    h.setEasy(this.easy);
    h.setShield(this.shield); this.shield.state = null;
    this.healthPulse = false;
    h.setXp(this.level, this.xp, xpToNext(this.level), this.purse);
    if (this._hudItemsOf !== this.owned || this._hudItemsV !== this.owned.version || this._hudItemsE !== this.evolved.length) {
      this._hudItemsOf = this.owned; this._hudItemsV = this.owned.version; this._hudItemsE = this.evolved.length;
      h.setItems([...this.evolved.map((id) => EVOLUTIONS.find((e) => e.id === id)), ...[...this.owned].map((id) => { const t = TREASURES.find((x) => x.id === id); return t.levels.length > 1 ? { ...t, text: t.levelText[Math.min(this.owned.count(id), t.levels.length) - 1], count: this.owned.count(id) } : t; })]);
    }
    h.setCooldowns(this.cooldowns());
    const [c0, c1] = this.stage.clock, signs = this.stage.signs;
    const mins = c0 + (c1 - c0) * this.night;
    const hh = Math.floor(mins / 60), mm = Math.floor(mins % 60);
    const left = Math.max(0, Math.ceil(this.duration - this.t));
    // big: how long until the boss; small: the night's clock and who's coming
    const exploring = this.phase === 'explore';
    // (the new world has no hours: its lands each have their own signs of the night going, `signs`, the last of them once the Boss is up)
    const clock = signs ? signs[exploring ? Math.min(signs.length - 2, Math.floor(this.night * (signs.length - 1))) : signs.length - 1] : `${hh === 0 ? 12 : hh}:${String(mm).padStart(2, '0')} AM`;
    const until = this.stage.openEnd ? clock : `${this.stage.stageDoor ? 'Stage door' : 'Boss'} in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
    h.setClock(exploring ? (this.doorOpen ? 'Stage door open' : until) : clock, exploring && left <= 20 && !this.doorOpen && !this.stage.openEnd);
    h.setStage(this.duel?.roam ? 'Dev: free roam · pause to pick another act' : this.duel ? `Dev: 1 on 1 with ${this.duel.name} · pause to pick another` : exploring ? (this.stage.openEnd ? this.stage.name : `${clock} · ${this.stage.boss.name}`) : '');
  }

  // What the minimap marks (hud.js update): no ordinary bugs, only what's worth going to (a bug a Treasure or jelly needs killed counts). Called every frame, so
  // the list and its marks are kept and written over: use the result before the next call.
  markers() {
    const out = this._markers || (this._markers = []), pool = this._markPool || (this._markPool = []);
    out.length = 0;
    const add = this._markAdd ||= (kind, x, y, z, u = 0) => { const m = pool[out.length] || (pool[out.length] = {}); m.kind = kind; m.x = x; m.y = y; m.z = z; m.u = u; out.push(m); };
    if (this.phase === 'explore') if (this.blight?.active) { const p = this.blight.position; add('blight', p.x, p.y, p.z); }
    if (this.phase === 'explore') for (const t of this.roomTreasures) if (t.active) add('treasure', t.pos.x, t.pos.y, t.pos.z, t.timed && !t.gift ? treasureUrgency(t.left, t.stay) : -1);   // u: how near it is to fading (-1: it waits for good)
    if (this.phase === 'explore') for (const e of this.elites.alive) add('elite', e.base.x, e.base.y, e.base.z);
    // a bug a Treasure or jelly needs killed (Chore List's gold target, the Plunder Jelly's Wanted): its own shape, so colour isn't the only clue
    const G = this.gadgets, B = G.bountyBug, W = G.wantedBug;
    if (B && !B.dead) add('bounty', B.pos.x, B.pos.y, B.pos.z);
    if (W && !W.dead) add('wanted', W.pos.x, W.pos.y, W.pos.z);
    if (this.doorOpen) { const { min, max } = this.stage.stageDoor; add('exit', (min[0] + max[0]) / 2, min[1], (min[2] + max[2]) / 2); }
    if (this.phase === 'boss' && this.boss && !this.boss.dead) { const p = this.boss.position; add('boss', p.x, p.y, p.z); }
    return out;
  }
}

// The name you put on the leaderboard, kept in this browser for next time ('' = Guest)
const NAME_KEY = 'jellyrun.name';
const VENT_HINT_KEY = 'jellyrun.ventHint';   // a device that has seen the vent line or ridden a vent
const SCORE_HINT_KEY = 'jellyrun.scoreHint';   // the end screen has explained Clean play and Boss pace
// A number an end screen counts up (ui.js tally): from `from`, written with `pre` in front
const counter = (n, pre = '', from = 0) => `<span class="jf-count" data-n="${n}" data-pre="${pre}" data-from="${from}">${pre}${n.toLocaleString()}</span>`;
function savedName() { try { return localStorage.getItem(NAME_KEY) || ''; } catch { return ''; } }
function saveName(n) { try { localStorage.setItem(NAME_KEY, n); } catch {} }
