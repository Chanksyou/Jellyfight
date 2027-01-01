// Loads the game's content: plain-text files in content/ that say what things are, read
// before the game starts (boot.js). A mistake in a file stops loading with a message naming
// the file, the line and what's wrong, instead of a game that half works.
//
//   content/enemies.kdl   the bugs: numbers + behaviour words (src/words.js)
//   content/waves.kdl     how the night fills with them
//   content/treasures.kdl the treasures (effect words: src/words.js)
//   content/evolutions.kdl what the jelly can become after an act's boss (the same effect words)
//   content/bosses.kdl    the bosses: Health and every attack's numbers (src/vacuum.js, src/clog.js, src/shark.js, src/encore.js)
//   content/elites.kdl    the elites: Health, aggro and every attack's numbers (src/elites.js)
//   content/levelups.kdl  level-ups: the XP curve, card rarities and card amounts (src/stats.js)
//   content/jellies.kdl   the jelly types a run can start as (src/jelly-types.js)
//   content/upgrades.kdl  each jelly type's Attack upgrades, picked after an act's boss (the same effect words)
//   content/pressures.kdl the Deep End's Pressures, chosen hardness for a jelly type that has won (src/depth.js)
//   content/props.kdl     the props the layout editor can add to a room (src/props.js)
//   content/look.css      colours and render numbers (src/look.js)
import { parse } from './kdl.js';
import { fileUrl } from './look.js';
import { worldArt } from './icons.js';
import { KINDS as AURA_KINDS } from './pick-aura.js';
import { ADORNMENTS, ENEMY_WORDS, PRESSURE_WORDS, STAT_NAMES, TREASURE_WORDS, makeWord, newMods } from './words.js';

export const CONTENT = { enemies: {}, waves: null, treasures: [], evolutions: [], bosses: {}, elites: {}, levelups: null, jellies: {}, upgrades: [], pressures: [], tridents: null, props: [], nodes: null };

// Dev-editor removals (src/balance-editor.js): keys like 'elite:mug' and 'card:health'.
// Session-only, never written to the files: a removed elite doesn't spawn (run.js) and a
// removed card isn't offered (stats.js rollCards), until it's restored or the page reloads.
export const REMOVED = new Set();
export const isRemoved = (kind, id) => REMOVED.has(`${kind}:${id}`);

const need = (node, keys, where) => { for (const k of keys) if (typeof node.props[k] !== 'number') throw new Error(`${where}: "${node.args[0]}" needs a number for ${k}=`); };

// enemy "id" name="…" hp= r= dmg= xp= model="…" { words… }
// tip="…" proof="story/name" on a bug, an Elite or a Boss: the death screen's tip when it took the most of your Health.
// A tip says what a jelly can do to take no hit, so it names the story that plays that out (the guard story content/death-tips-are-proved checks it).
function tipOf(n, where) {
  const { tip, proof } = n.props;
  if ((tip == null) !== (proof == null)) throw new Error(`${where}: tip="…" and proof="story name" go together`);
  if (tip != null && (typeof tip !== 'string' || typeof proof !== 'string')) throw new Error(`${where}: tip= and proof= must be text`);
  return tip == null ? null : { tip, proof };
}

// what a bug does, from its words: a bug's own (enemies.kdl), or the ones a world gives it instead (content/worlds, bug)
function behaviour(id, children, file, where) {
  const words = children.map((w) => makeWord(ENEMY_WORDS, w, `${file}:${w.line}`));
  if (!words.some((w) => w.ground || w.fly)) throw new Error(`${where}: "${id}" has no way to move (give it chase, hover or sortie)`);
  const T = {
    words,
    fly: words.some((w) => w.fly),
    rolls: words.some((w) => w.rolls),
    wallShare: words.find((w) => w.wallShare)?.wallShare ?? 0,   // the share of its arrivals that come down a wall (the climbs word's wall)
    dropShare: words.find((w) => w.dropShare)?.dropShare ?? 0,   // the share of its arrivals that lower on a silk thread (the climbs word's drop)
    digsOut: words.some((w) => w.digsOut),   // it arrives digging out of open floor, in view or not (the digs-out word)
    headUp: words.find((w) => w.headUp)?.headUp ?? 0,   // radians its nose lifts while it notices you (the head-up word)
    rooted: words.some((w) => w.rooted),   // never moved by anything (rooted, hangs)
    rollDmg: words.find((w) => w.rollDmg != null)?.rollDmg ?? null,
    vocabulary: children.map((w) => w.name),
    attack: attackPhases(children),
    attackMotion: words.find((w) => w.attackMotion)?.attackMotion || null,   // src/attack-motion.js
    reach: Math.max(0, ...children.map((w) => { const p = { ...ENEMY_WORDS[w.name].props, ...w.props }; return Math.max(+p.range || 0, +p.reach || 0); })),   // the farthest its attack words start or strike from (m): enemies.js moves a bug farther than this on alternate frames
  };
  if (T.attackMotion && !T.attack && T.attackMotion.style !== 'nip') throw new Error(`${where}: "${id}" has attack-motion but no attack word that names its phases`);
  return T;
}

export function compileEnemies(nodes, file = 'content/enemies.kdl') {
  const out = {};
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name !== 'enemy') throw new Error(`${where}: expected "enemy", got "${n.name}"`);
    const id = n.args[0];
    if (typeof id !== 'string') throw new Error(`${where}: enemy needs an id, like enemy "roach"`);
    need(n, ['hp', 'r', 'dmg', 'xp'], where);
    out[id] = {
      id, name: n.props.name || id, hp: n.props.hp, r: n.props.r, dmg: n.props.dmg, xp: n.props.xp, model: n.props.model || id,
      ...tipOf(n, where),
      ...behaviour(id, n.children, file, where),
    };
  }
  return out;
}

// What its attack words' states are (build, swing, fire, recoil: words.js `phases`), for src/attack-motion.js:
// one map for the bug, with each word's lock points, spans (a step with no clock) and timers worked out
function attackPhases(children) {
  const A = { phases: {}, lock: {}, span: {}, timer: {}, more: {}, shot: false, thrown: {} };
  let any = false;
  for (const w of children) {
    const def = ENEMY_WORDS[w.name];
    if (!def.phases) continue;
    any = true;
    const p = { ...def.props, ...w.props }, val = (v) => (typeof v === 'function' ? v(p) : v);
    if (def.phases === 'shot') { A.shot = true; if (def.thrown) A.thrown.fired = true; }
    else {
      Object.assign(A.phases, def.phases);
      if (def.thrown) for (const k of Object.keys(def.phases)) A.thrown[k] = true;   // (the throw's recoil: its eyes don't droop, the thing thrown lands later)
      const steps = Object.entries(def.phases);   // a step another of its phase follows (a fire step's recoil runs on into a recoil)
      steps.forEach(([k, v], i) => { const next = steps[i + 1]?.[1]; if (next && (next === v || (v === 'fire' && next === 'recoil'))) A.more[k] = true; });
    }
    for (const [k, v] of Object.entries(def.lock || {})) A.lock[k] = val(v);
    for (const [k, v] of Object.entries(def.span || {})) A.span[k] = val(v);
    Object.assign(A.timer, def.timer || {});
  }
  return any ? A : null;
}

// spawning { rate … cap … arrive … }, attack-gap, and  bug "id" weight= from= act=
export function compileWaves(nodes, enemies, file = 'content/waves.kdl') {
  const w = { byAct: {}, rate: 0.22, grow: 0, cap: 6, capEvery: 15, capMax: 20, noticeMin: 0, noticeMax: 0, loseTrack: 0, startleRange: 0, startleTime: 0, arrive: null, attackGap: 0, blights: null, bugs: [] };
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name === 'spawning' && n.props.act != null) {   // spawning act=N { rate … cap … }: that act's own rate and cap, over the plain block's
      const o = w.byAct[n.props.act] = {};
      for (const s of n.children) {
        if (s.name === 'rate') { o.rate = s.args[0]; o.grow = s.props.grow ?? 0; }
        else if (s.name === 'cap') { o.cap = s.args[0]; o.capEvery = s.props.every ?? Infinity; o.capMax = s.props.max ?? o.cap; }
        else throw new Error(`${where}: an act's spawning block takes only rate and cap, got "${s.name}"`);
      }
    } else if (n.name === 'spawning') {
      for (const s of n.children) {
        if (s.name === 'rate') { w.rate = s.args[0]; w.grow = s.props.grow ?? 0; }
        else if (s.name === 'cap') { w.cap = s.args[0]; w.capEvery = s.props.every ?? Infinity; w.capMax = s.props.max ?? w.cap; }
        else if (s.name === 'notice') { w.noticeMin = s.args[0]; w.noticeMax = s.args[1] ?? s.args[0]; }
        else if (s.name === 'lose-track') w.loseTrack = s.args[0];
        else if (s.name === 'startle') { w.startleRange = s.args[0]; w.startleTime = s.props.time ?? 0.4; }
        else if (s.name === 'arrive') w.arrive = { near: s.props.near ?? 0.3, far: s.props.far ?? 0.75, cover: s.props.cover ?? s.props.far ?? 0.75, vents: s.props.vents ?? 0, firstRun: s.props['first-run'] ?? 0 };
        else throw new Error(`${file}:${s.line}: unknown spawning setting "${s.name}" (rate, cap, arrive, notice, lose-track, startle)`);
      }
    } else if (n.name === 'blights') {   // blights { gap … rest … late …  act N name="…" { out "bug" count … } }
      const B = w.blights = { gap: 0, rest: 0, late: 0, acts: {} };
      for (const s of n.children) {
        const at = `${file}:${s.line}`;
        if (s.name === 'act') {
          const out = s.children.map((o) => {
            if (o.name !== 'out' || !enemies[o.args[0]] || !(Number.isInteger(o.args[1]) && o.args[1] > 0)) throw new Error(`${file}:${o.line}: expected  out "bug" count`);
            return { type: o.args[0], count: o.args[1] };
          });
          if (!s.props.name || !out.length) throw new Error(`${at}: an act's Blights need name= and at least one "out"`);
          B.acts[s.args[0]] = { name: s.props.name, out };
        } else if (['gap', 'rest', 'late'].includes(s.name)) B[s.name] = s.args[0];
        else throw new Error(`${at}: unknown Blight setting "${s.name}" (gap, rest, late, act)`);
      }
    } else if (n.name === 'attack-gap') w.attackGap = n.args[0];
    else if (n.name === 'bug') {
      const id = n.args[0];
      if (!enemies[id]) throw new Error(`${where}: no enemy called "${id}" in content/enemies.kdl`);
      const { near, far, cover, habitat, trail } = n.props;
      if (habitat != null && (typeof habitat !== 'string' || !habitat.trim() || !(near > 0 && far >= near && cover >= far))) {
        throw new Error(where + ': expected habitat tags and 0 < near <= far <= cover');
      }
      w.bugs.push({ id, near, far, cover, habitat: habitat?.trim().split(/\s+/), trail: !!trail, weight: n.props.weight ?? 1, from: n.props.from ?? 0, act: n.props.act ?? 1 });
    } else throw new Error(`${where}: expected "spawning", "blights", "attack-gap" or "bug", got "${n.name}"`);
  }
  if (!w.bugs.length) throw new Error(`${file}: no bugs listed`);
  return w;
}

// treasure "id" name="…" icon="…" text="…" rarity="…" attack=#true levels=N { effect words… }: its words once more each level
//   or with each level written out:  { words…  level 2 text="…" { words… }  level 3 text="…" { words… } }
const TIERS = ['common', 'rare', 'epic', 'legendary'];   // the ids of TREASURE_RARITY (stats.js)
const LEVELS_MAX = 5;
// a levels=N treasure's text at level i (0 = the first): each number that grows is written {level 1|level 2|...}
const textAt = (text, i) => text.replace(/\{([^}]*)\}/g, (_, v) => v.split('|')[i]);
// not-for="tentacle …": the attacks (a jelly's attack=, content/jellies.kdl) a card or treasure does
// nothing for, so it isn't offered to a run with one of them (with the types switch on)
const notFor = (v, where, id) => {
  if (v === undefined) return [];
  const list = typeof v === 'string' ? v.split(/\s+/).filter(Boolean) : [];
  const bad = list.find((a) => !JELLY_ATTACKS.includes(a));
  if (!list.length || bad) throw new Error(`${where}: "${id}" not-for= takes attacks from ${JELLY_ATTACKS.join(', ')}, not "${bad ?? v}"`);
  return list;
};
const needsStat = (name, where, id) => {
  if (name === undefined) return null;
  if (!STAT_NAMES[name]) throw new Error(`${where}: "${id}" needs-stat= must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${name}"`);
  return STAT_NAMES[name];
};
export function compileTreasures(nodes, file = 'content/treasures.kdl') {
  const out = [], seen = new Set();
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name !== 'treasure') throw new Error(`${where}: expected "treasure", got "${n.name}"`);
    const id = n.args[0];
    if (typeof id !== 'string') throw new Error(`${where}: treasure needs an id, like treasure "bobbyPin"`);
    if (seen.has(id)) throw new Error(`${where}: there are two treasures called "${id}"`);
    seen.add(id);
    for (const k of ['name', 'icon', 'text']) if (typeof n.props[k] !== 'string') throw new Error(`${where}: "${id}" needs ${k}="…"`);
    const count = n.props.levels ?? 1;
    if (!(Number.isInteger(count) && count >= 1 && count <= LEVELS_MAX)) throw new Error(`${where}: "${id}" levels= must be a whole number from 1 to ${LEVELS_MAX}`);
    if (n.props.rarity !== undefined && !TIERS.includes(n.props.rarity)) throw new Error(`${where}: "${id}" rarity= must be one of ${TIERS.join(', ')}, not "${n.props.rarity}"`);
    // `level 2 text="…" { words }`, `level 3 …`: the treasure levels up when you take it again,
    // and each level is its whole word list (replacing the one before)
    const base = n.children.filter((w) => w.name !== 'level'), lv = n.children.filter((w) => w.name === 'level');
    if (!base.length) throw new Error(`${where}: "${id}" does nothing (give it effect words)`);
    lv.forEach((L, i) => {
      const at = `${file}:${L.line}`;
      if (L.args[0] !== i + 2) throw new Error(`${at}: "${id}" levels go in order: expected level ${i + 2}, got level ${L.args[0]}`);
      if (typeof L.props.text !== 'string') throw new Error(`${at}: "${id}" level ${i + 2} needs text="…" (what it adds, for the pick card)`);
      if (!L.children.length) throw new Error(`${at}: "${id}" level ${i + 2} does nothing (give it effect words)`);
    });
    if (lv.length && n.props.levels !== undefined) throw new Error(`${where}: "${id}" writes its levels out, so it doesn't take levels= too`);
    const grows = [...n.props.text.matchAll(/\{([^}]*)\}/g)];
    if (count > 1 && !grows.length) throw new Error(`${where}: "${id}" has ${count} levels, so its text says what each gives: "+{10|20|30}% Crit chance."`);
    if (grows.some((g) => g[1].split('|').length !== count)) throw new Error(`${where}: "${id}" needs ${count} numbers in each { | } of its text, one a level`);
    const rarity = n.props.rarity ?? 'common', vocabulary = [...base, ...lv.flatMap((L) => L.children)].map((w) => w.name);
    if (rarity === 'legendary' && count + lv.length > 1) throw new Error(`${where}: "${id}" is Legendary, so it has one level`);
    const words = (list) => list.map((w) => makeWord(TREASURE_WORDS, w, `${file}:${w.line}`));
    const first = words(base), once = (k) => first.map((fx) => (m) => fx(m, k));   // k: the level that adds it, for the words that keep a timer or count of their own
    const levels = lv.length ? [first, ...lv.map((L) => words(L.children))] : Array.from({ length: count }, (_, i) => Array.from({ length: i + 1 }, (_, k) => once(k)).flat());
    out.push({
      needs: n.props.needs ?? null,   // offered only once you own this treasure (an element's upgrades: its base)
      needsStat: needsStat(n.props['needs-stat'], where, id),   // offered only once that stat is above 0 (shield treasures: you have a Shield bar)
      needsLevels: !!n.props['needs-levels'],   // offered only while a Treasure you own can still level up (Fish Food; run.js takeable)
      needsCooldown: !!n.props['needs-cooldown'],   // offered only once a Treasure you own has a cooldown to shorten (Pocket Watch; run.js hasStat)
      lowHealth: !!n.props['low-health'],   // low-health=#true: works off low Health or spends it, so not offered once Pot Lid holds you at 1 of 1 (always full)
      notWith: String(n.props['not-with'] ?? '').split(/\s+/).filter(Boolean),   // not-with="id id": never offered while you own one of those treasures
      needsTurretElement: !!n.props['needs-turret-element'],   // offered only once your little jellies fire an Element (Cross-Pollination; run.js pickUpgrade)
      needsNextAct: !!n.props['needs-next-act'],   // needs-next-act=#true: only pays in a later act, so never offered in a run's last one
      heals: n.props.heals === 'regen' ? 'regen' : !!n.props.heals,   // heals=#true: only gives back Health, so not offered once health-to-shield (Pot Lid) is owned; heals="regen": through Health regen, so not once no-regen has it at 0 either
      retired: !!n.props.retired,     // retired=#true: never offered with jelly types on (a tentacle Treasure that becomes a Tentacle Attack upgrade)
      notFor: notFor(n.props['not-for'], where, id),            // never offered to a run with one of these attacks
      id, name: n.props.name, icon: n.props.icon, text: textAt(n.props.text, 0), attack: !!n.props.attack, rarity,
      effects: levels[0], levels, levelText: lv.length ? [n.props.text, ...lv.map((L) => L.props.text)] : levels.map((_, i) => textAt(n.props.text, i)),
      cost: n.props.cost ?? null,   // the words after a number that is this Treasure's cost, so its next level's card doesn't show it as a gain (ui.js gains)
      vocabulary,
    });
    if (n.props.cost && !n.props.text.includes(`% ${n.props.cost}`)) throw new Error(`${where}: "${id}" cost="${n.props.cost}", but its text has no number before those words`);
  }
  for (const t of out) if (t.needs && !seen.has(t.needs)) throw new Error(`${file}: "${t.id}" needs="${t.needs}", but there is no treasure called that`);
  for (const t of out) for (const id of t.notWith) if (!seen.has(id)) throw new Error(`${file}: "${t.id}" not-with="${id}", but there is no treasure called that`);
  return out;
}

// evolution "id" name="…" icon="…" text="…" { effect words… }: one is picked after each act's boss
// (Run.metamorph) and kept for the rest of the run. The same words as treasures; one of a kind.
export function compileEvolutions(nodes, file = 'content/evolutions.kdl') {
  for (const n of nodes) if (n.name !== 'evolution') throw new Error(`${file}:${n.line}: expected "evolution", got "${n.name}"`);
  const asTreasures = nodes.map((n) => ({ ...n, name: 'treasure', props: { ...n.props, rarity: 'legendary' } }));
  return compileTreasures(asTreasures, file).map((t) => ({ ...t, evolution: true }));
}

// upgrade "id" jelly="…" name="…" icon="…" text="…" needs="…" { effect words… }: a jelly type's Attack
// upgrades, 1 of 3 offered after each of the first three bosses (Run.pickUpgrade). The same words as
// treasures, feeding the run's combined effects; never in a chest, and each one of a kind. needs= is
// another upgrade of the same jelly that must be taken first.
export function compileUpgrades(nodes, jellies, file = 'content/upgrades.kdl') {
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name !== 'upgrade') throw new Error(`${where}: expected "upgrade", got "${n.name}"`);
    if (!jellies[n.props.jelly]) throw new Error(`${where}: "${n.args[0]}" jelly= must be one of ${Object.keys(jellies).join(', ')}, not "${n.props.jelly}"`);
    for (const k of ['rarity', 'levels']) if (n.props[k] !== undefined) throw new Error(`${where}: "${n.args[0]}" takes no ${k}= (an Attack upgrade is one of a kind)`);
  }
  const asTreasures = nodes.map((n) => ({ ...n, name: 'treasure', props: { ...n.props } }));
  const out = compileTreasures(asTreasures, file).map((t, i) => ({ ...t, jelly: nodes[i].props.jelly, upgrade: true }));
  for (const u of out) if (u.needs && out.find((x) => x.id === u.needs).jelly !== u.jelly) throw new Error(`${file}: "${u.id}" needs="${u.needs}", an upgrade of another jelly`);
  return out;
}

// boss "id" name="…" icon="…" hp= contact= { skill key=number … }: the boss fights' numbers. A skill
// block is just named numbers (no words, no args); the boss classes read the ones they know,
// fresh from the compiled object each attack, so the balance editor's edits land mid-fight.
export function compileBosses(nodes, file = 'content/bosses.kdl') {
  const out = {};
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name !== 'boss') throw new Error(`${where}: expected "boss", got "${n.name}"`);
    const id = n.args[0];
    if (typeof id !== 'string') throw new Error(`${where}: boss needs an id, like boss "vacuum"`);
    if (out[id]) throw new Error(`${where}: there are two bosses called "${id}"`);
    need(n, ['hp', 'contact'], where);
    if (typeof n.props.icon !== 'string') throw new Error(`${where}: "${id}" needs icon="…" (its Treasure book picture)`);
    if (n.props.test !== undefined && typeof n.props.test !== 'boolean') throw new Error(`${where}: "${id}" test= must be #true or #false`);
    const skills = {};
    let night = null, phrases = null, combos = null, lines = null, farewell = [];
    for (const s of n.children) {
      if (s.name === 'bad-night') { if (night) throw new Error(`${file}:${s.line}: "${id}" has two bad-night blocks`); night = s; continue; }
      if (s.name === 'lines') { if (lines) throw new Error(`${file}:${s.line}: "${id}" has two lines blocks`); lines = linesOf(id, s, file); continue; }
      if (s.name === 'phrases') { if (phrases) throw new Error(`${file}:${s.line}: "${id}" has two phrases blocks`); phrases = phrasesOf(id, s, file); continue; }
      if (s.name === 'combos') { if (combos) throw new Error(`${file}:${s.line}: "${id}" has two combos blocks`); combos = s; continue; }
      // farewell { - "<line>" … }: what is said over its last scene, one line a win, in order (farbell-home.js)
      if (s.name === 'farewell') { farewell = s.children.map((l) => { if (l.args.length !== 1 || typeof l.args[0] !== 'string') throw new Error(`${file}:${l.line}: "${id}" farewell takes lines like - "Go on."`); return l.args[0]; }); continue; }
      if (skills[s.name]) throw new Error(`${file}:${s.line}: "${id}" has two "${s.name}" blocks`);
      if (s.args.length || s.children.length) throw new Error(`${file}:${s.line}: "${id}" ${s.name} takes only key=number settings`);
      skills[s.name] = {};
      for (const [k, v] of Object.entries(s.props)) {
        const list = typeof v === 'string' ? v.trim().split(/\s+/).map(Number) : v;   // (a rhythm is a row of numbers: gaps="1 1 0.5")
        if ([list].flat().some((x) => typeof x !== 'number' || !Number.isFinite(x))) throw new Error(`${file}:${s.line}: "${id}" ${s.name} ${k}= must be a number, or a row of them`);
        skills[s.name][k] = list;
      }
    }
    out[id] = { id, name: n.props.name || id, icon: n.props.icon, hp: n.props.hp, contact: n.props.contact, test: n.props.test ?? false, ...tipOf(n, where), skills, phrases, combos: combos && combosOf(id, combos, skills, file), lines, farewell, badNight: night && badNightOf(id, night, skills, file) };
  }
  return out;
}

// combos { <part> "<attack> <attack>+<attack> …" … }: the strings a Boss fights in, several for a part; `a+b` lays b over a, `a/b` is whichever it has a way into. `limp`: it lies open
function combosOf(id, block, skills, file) {
  const out = {};
  for (const c of block.children) {
    const at = `${file}:${c.line}`; if (c.args.length !== 1 || typeof c.args[0] !== 'string') throw new Error(`${at}: "${id}" combos takes lines like first "fall drum close"`);
    const steps = c.args[0].trim().split(/\s+/).map((w) => w.split('+')); for (const w of steps.flat().flatMap((s) => s.split('/'))) if (w !== 'limp' && !skills[w]) throw new Error(`${at}: "${id}" has no attack "${w}"`);
    (out[c.name] ||= []).push(steps);
  }
  return out;
}

// phrases { <stage> "<bar>" "<bar>" "<bar>" "<bar>" … }: the Encore's written floor-wave phrases (encore.js SetList), each
// four bars, several per stage, one picked at random each time. A bar is "-" (no wave) or a wave, or two joined by "+":
// a line shape (sweep, arrow, gate, pincer), then ":down", ":left" or ":right" for its way (an arrow or gate from a wing is
// that side's DJ: right comes from the silver DJ's wing), and "@silver" or "@gold" for whose it is when it comes from no wing.
// Every phrase holds two waves (as many as the plain set's one every other bar), so phrases change which shape comes when, never how many.
export const PHRASE_SHAPES = ['sweep', 'arrow', 'gate', 'pincer'];
export function parsePhraseBar(bar, at = 'a phrase') {
  if (bar === '-') return null;
  return bar.split('+').map((w) => {
    const m = /^([a-z]+)(?::(down|left|right))?(?:@(silver|gold))?$/.exec(w);
    if (!m || !PHRASE_SHAPES.includes(m[1])) throw new Error(`${at}: "${w}" is not a wave (a shape: ${PHRASE_SHAPES.join(', ')}; then :down, :left or :right; then @silver or @gold)`);
    if (m[2] && !['arrow', 'gate'].includes(m[1])) throw new Error(`${at}: "${w}": only an arrow or a gate takes a way`);
    if (m[3] && m[2] && m[2] !== 'down') throw new Error(`${at}: "${w}": a wave from a wing is that side's DJ already`);
    return { name: m[1], dir: m[2] ?? null, dj: m[3] ?? null };
  });
}
function phrasesOf(id, block, file) {
  const out = {};
  for (const p of block.children) {
    const at = `${file}:${p.line}`;
    if (p.args.length !== 4 || p.args.some((a) => typeof a !== 'string')) throw new Error(`${at}: "${id}" phrase ${p.name} needs four bars, like "arrow:right" "-" "gate:left" "-"`);
    const bars = p.args.map((a) => parsePhraseBar(a, at));
    if (bars.filter(Boolean).length !== 2) throw new Error(`${at}: "${id}" phrase ${p.name} must hold two waves (the plain set's one every other bar)`);
    (out[p.name] ||= []).push(bars);
  }
  return out;
}

// lines { <need> "<CALLOUT>" … }: the Encore's marquee callouts (src/encore-memory.js callouts), 3 to 6 words in capitals
// (the DJs never speak). <need> is when it can show: first (never beaten yet), again ({n}: this will be win #n), type
// ({type}: the jelly type's name), best and last ({best}, {last}: this jelly type's best and last fight time), any
export const LINE_NEEDS = ['first', 'again', 'type', 'best', 'last', 'any'];
function linesOf(id, block, file) {
  const out = {};
  for (const l of block.children) {
    const at = `${file}:${l.line}`, text = l.args[0];
    if (!LINE_NEEDS.includes(l.name)) throw new Error(`${at}: "${id}" line needs one of ${LINE_NEEDS.join(', ')}, not "${l.name}"`);
    if (l.args.length !== 1 || typeof text !== 'string') throw new Error(`${at}: "${id}" ${l.name} takes one line, like ${l.name} "OPENING ACTS CLEARED"`);
    const sample = text.replace('{type}', 'FIRE JELLY').replace(/\{(n|best|last)\}/g, '#3'), words = sample.split(/\s+/).filter((w) => w !== '·');
    if (/\{/.test(sample) || words.length < 3 || words.length > 6 || sample !== sample.toUpperCase()) throw new Error(`${at}: "${text}" must be 3 to 6 words in capitals ({type}, {n}, {best}, {last} fill in)`);
    (out[l.name] ||= []).push(text);
  }
  return out;
}

// bad-night { skill key=number … }: the Deep End's Bad Night (content/pressures.kdl, word bad-night) for
// one Boss. It names skills and keys the plain fight already has and may only raise them, and only keys on
// NIGHT_KEYS: how many of a thing (flies, leaps, waves, pools, strikes in a row, arms), never a time, speed or size, so every windup,
// lock, tell and Warning stays readable (docs/agents/attack-feel.md). A new key here is a deliberate yes
// after a fairness check. Story bosses/bad-night-keeps-every-warning.
// attack "<name>" key=number …: one the Boss has on a Bad Night only, its numbers all its own. Its `skills` hold
// that name only then, and its class does the attack only if they do. Story bosses/bad-night-adds-an-attack.
export const NIGHT_KEYS = ['count', 'max', 'waves', 'times', 'rawTimes', 'more', 'most'];
// and how often, in whole beats (the Encore's songs): `every` may come down, never below 1 beat, and stays whole
export const NIGHT_SOONER = ['every'];
function badNightOf(id, n, skills, file) {
  const out = {};
  for (const s of n.children) {
    const at = `${file}:${s.line}: "${id}" bad-night ${s.name}`;
    if (s.name === 'attack') {
      const name = s.args[0];
      if (s.args.length !== 1 || typeof name !== 'string' || s.children.length || !Object.keys(s.props).length) throw new Error(`${at} takes a name and key=number settings, like attack "strangle" dmg=7`);
      if (skills[name] || out[name]) throw new Error(`${at} "${name}": the fight already has one`);
      for (const [k, v] of Object.entries(s.props)) if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${at} "${name}" ${k}= must be a number`);
      out[name] = { ...s.props }; continue;
    }
    if (!skills[s.name]) throw new Error(`${at}: the plain fight has no "${s.name}" block to raise`);
    if (s.args.length || s.children.length || out[s.name]) throw new Error(`${at} takes only key=number settings, once`);
    for (const [k, v] of Object.entries(s.props)) {
      const sooner = NIGHT_SOONER.includes(k);
      if (!NIGHT_KEYS.includes(k) && !sooner) throw new Error(`${at} ${k}=: a Bad Night raises only how many (${NIGHT_KEYS.join(', ')}), never a windup, lock, tell, Warning, time, speed or size`);
      if (sooner) {
        if (!(Number.isInteger(v) && v >= 1 && Number.isInteger(skills[s.name][k]) && v <= skills[s.name][k])) throw new Error(`${at} ${k}=${v}: a Bad Night's \`${k}\` comes down in whole beats, to 1 at least (the plain fight has ${skills[s.name][k]})`);
        continue;
      }
      if (typeof v !== 'number' || typeof skills[s.name][k] !== 'number') throw new Error(`${at} ${k}= must be a number the plain fight has`);
      if (v < skills[s.name][k]) throw new Error(`${at} ${k}=${v}: a Bad Night only raises (the plain fight has ${skills[s.name][k]})`);
    }
    out[s.name] = { ...s.props };
  }
  return out;
}
// A Boss's numbers for a Bad Night: its own, with the bad-night block's raised ones and its extra attack over them
// (a copy, so the plain fight's numbers never change)
export const withBadNight = (def) => ({ ...def, skills: Object.fromEntries(Object.keys({ ...def.skills, ...def.badNight }).map((s) => [s, { ...def.skills[s], ...def.badNight?.[s] }])) });

const needProps = (node, keys, where, label) => { for (const k of keys) if (typeof node.props[k] !== 'number') throw new Error(`${where}: ${label} needs a number for ${k}=`); };

// pace recover= tempo=  and  elite "id" name="…" icon="…" hp= aggro= angry= { skill key=number … }:
// the elites' numbers, in the bosses' shape. The models, radii and phase timings stay in
// elites.js (KINDS there keeps name/build/scale); a fighting elite holds its compiled
// object (this.def) and the update loop reads it fresh, so editor edits land mid-fight.
const ELITE_KINDS = ['controller', 'mug', 'kettle', 'soap', 'clock', 'whipper', 'croc', 'bull', 'coffer', 'bowl', 'pillow', 'headphones', 'veilcrane', 'lampback', 'loomwalker', 'barrowback', 'wrackhound', 'gloamwing', 'wickmother', 'saltwright', 'shellwarden',
  // the Nightmantle's
  'nightmantle',
  // the Holdfast's
  'holdfast',
  // the Broodkeeper's
  'broodkeeper',
];
export function compileElites(nodes, file = 'content/elites.kdl') {
  const out = { pace: null };
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name === 'pace') {
      if (out.pace) throw new Error(`${where}: two pace blocks`);
      needProps(n, ['recover', 'tempo'], where, 'pace');
      out.pace = { recover: n.props.recover, tempo: n.props.tempo };
      continue;
    }
    if (n.name !== 'elite') throw new Error(`${where}: expected "elite" or "pace", got "${n.name}"`);
    const id = n.args[0];
    if (!ELITE_KINDS.includes(id)) throw new Error(`${where}: no elite called "${id}" (the kinds are ${ELITE_KINDS.join(', ')})`);
    if (out[id]) throw new Error(`${where}: there are two elites called "${id}"`);
    need(n, ['hp', 'aggro'], where);
    if (typeof n.props.icon !== 'string') throw new Error(`${where}: "${id}" needs icon="…" (its Treasure book picture)`);
    if (n.props.angry !== undefined && typeof n.props.angry !== 'number') throw new Error(`${where}: "${id}" angry= must be a number`);
    if (n.props.step !== undefined && typeof n.props.step !== 'number') throw new Error(`${where}: "${id}" step= must be a number`);
    if (n.props.touch !== undefined && typeof n.props.touch !== 'number') throw new Error(`${where}: "${id}" touch= must be a number`);
    if (n.props.test !== undefined && typeof n.props.test !== 'boolean') throw new Error(`${where}: "${id}" test= must be #true or #false`);
    if (n.props.sight !== undefined && typeof n.props.sight !== 'boolean') throw new Error(`${where}: "${id}" sight= must be #true or #false`);
    const skills = {};
    let night = null;
    for (const s of n.children) {
      if (s.name === 'bad-night') { if (night) throw new Error(`${file}:${s.line}: "${id}" has two bad-night blocks`); night = s; continue; }
      if (skills[s.name]) throw new Error(`${file}:${s.line}: "${id}" has two "${s.name}" blocks`);
      if (s.args.length || s.children.length) throw new Error(`${file}:${s.line}: "${id}" ${s.name} takes only key=number settings`);
      for (const [k, v] of Object.entries(s.props)) if (typeof v !== 'number') throw new Error(`${file}:${s.line}: "${id}" ${s.name} ${k}= must be a number`);
      skills[s.name] = { ...s.props };
    }
    out[id] = { id, name: n.props.name || id, icon: n.props.icon, hp: n.props.hp, aggro: n.props.aggro, angry: n.props.angry ?? null, step: n.props.step ?? null, touch: n.props.touch ?? 0, sight: n.props.sight ?? true, test: n.props.test ?? false, ...tipOf(n, where), skills };
  }
  if (!out.pace) throw new Error(`${file}: no pace block (recover= and tempo= for every elite)`);
  for (const k of ELITE_KINDS) if (!out[k]) throw new Error(`${file}: no elite called "${k}"`);
  return out;
}

// xp base= growth= steady-from= step=, rarities common= rare= epic=, card "stat" common= rare= epic= weight= not-for="…":
// what a level-up offers. How an amount applies (percent of base, per second, points) stays
// with the stat in stats.js; this file is only the numbers.
const CARD_STATS = ['bubbles', 'range', 'bubbleDamage', 'fireRate', 'health', 'shield', 'moveSpeed', 'regen', 'dodge', 'luck', 'bubbleSize'];
// prop "id" source="…" label="…" size=1 stick="surface": the library of things the layout editor
// can add (src/props.js); source names a builder in tools/props-export.js
const PROP_STICKS = ['surface'];
export function compileProps(nodes, file = 'content/props.kdl') {
  const out = [], seen = new Set();
  for (const n of nodes) {
    const where = `${file}:${n.line}`, id = n.args[0];
    if (n.name !== 'prop') throw new Error(`${where}: expected "prop", got "${n.name}"`);
    if (typeof id !== 'string' || !/^[A-Za-z][A-Za-z0-9]*$/.test(id)) throw new Error(`${where}: prop needs an id of letters and digits, like prop "rubberPlant"`);
    if (seen.has(id)) throw new Error(`${where}: there are two props called "${id}"`);
    seen.add(id);
    if (typeof n.props.label !== 'string') throw new Error(`${where}: "${id}" needs label="…"`);
    if ((typeof n.props.source === 'string') === (typeof n.props.file === 'string')) throw new Error(`${where}: "${id}" needs either source="…" (a builder) or file="…" (an imported model), not both`);
    if (!(n.props.size >= 0.5 && n.props.size <= 2)) throw new Error(`${where}: "${id}" size= must be a number from 0.5 to 2`);
    if (!PROP_STICKS.includes(n.props.stick)) throw new Error(`${where}: "${id}" stick= must be one of ${PROP_STICKS.join(', ')}, not "${n.props.stick}"`);
    out.push({ id, source: n.props.source, file: n.props.file, label: n.props.label, size: n.props.size, stick: n.props.stick });
  }
  return out;
}

export function compileLevelups(nodes, file = 'content/levelups.kdl') {
  const out = { xp: null, rarities: null, cards: {} };
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name === 'xp') {
      if (out.xp) throw new Error(`${where}: two xp blocks`);
      needProps(n, ['growth'], where, 'xp');
      if (!n.args.length || n.args.some((x) => !(x > 0))) throw new Error(`${where}: xp needs the XP of the first level-ups, each over 0 (xp 3 9 16 growth=)`);
      out.xp = { first: [...n.args], growth: n.props.growth };
    } else if (n.name === 'rarities') {
      if (out.rarities) throw new Error(`${where}: two rarities blocks`);
      needProps(n, ['common', 'rare', 'epic'], where, 'rarities');
      out.rarities = { common: n.props.common, rare: n.props.rare, epic: n.props.epic };
    } else if (n.name === 'card') {
      const id = n.args[0];
      if (!CARD_STATS.includes(id)) throw new Error(`${where}: no level-up card called "${id}" (the cards are ${CARD_STATS.join(', ')})`);
      if (out.cards[id]) throw new Error(`${where}: there are two cards called "${id}"`);
      need(n, ['common', 'rare', 'epic'], where);
      if (n.props.weight !== undefined && typeof n.props.weight !== 'number') throw new Error(`${where}: "${id}" weight= must be a number`);
      out.cards[id] = { amounts: [n.props.common, n.props.rare, n.props.epic], weight: n.props.weight ?? 1, notFor: notFor(n.props['not-for'], where, id) };
    } else throw new Error(`${where}: expected "xp", "rarities" or "card", got "${n.name}"`);
  }
  if (!out.xp) throw new Error(`${file}: no xp block (the first level-ups' XP, then growth=)`);
  if (!out.rarities) throw new Error(`${file}: no rarities block (common= rare= epic=)`);
  for (const s of CARD_STATS) if (!out.cards[s]) throw new Error(`${file}: no card called "${s}"`);
  return out;
}

// jelly "id" name="…" icon="…" unlock-act=N|unlock-elites=N attack="…" hit=N adorn="…" aura="…" { stat <name> <value> … }: the jelly types. Each
// stat line replaces Normal's value (BASE_STATS); Normal itself lists none. adorn= is the type's
// look, a piece drawn on top of the player's own jelly (src/adornments.js); aura= the element the pick
// screen draws round it (src/pick-aura.js)
const JELLY_ATTACKS = ['bubble', 'fire', 'lightning', 'ice', 'poison', 'wind', 'glitter', 'signal', 'prism', 'plunder', 'tentacle'];
export function compileJellies(nodes, file = 'content/jellies.kdl') {
  const out = {};
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name !== 'jelly') throw new Error(`${where}: expected "jelly", got "${n.name}"`);
    const id = n.args[0];
    if (typeof id !== 'string') throw new Error(`${where}: jelly needs an id, like jelly "fire"`);
    if (out[id]) throw new Error(`${where}: there are two jellies called "${id}"`);
    if (typeof n.props.name !== 'string') throw new Error(`${where}: "${id}" needs name="…"`);
    if (!JELLY_ATTACKS.includes(n.props.attack)) throw new Error(`${where}: "${id}" attack= must be one of ${JELLY_ATTACKS.join(', ')}, not "${n.props.attack}"`);
    if (typeof n.props.about !== 'string') throw new Error(`${where}: "${id}" needs about="…" (the pick screen's line on its attack)`);
    if (n.props.area !== undefined && typeof n.props.area !== 'boolean') throw new Error(`${where}: "${id}" area= must be #true or #false`);
    if (!(typeof n.props.hit === 'number' && n.props.hit > 0)) throw new Error(`${where}: "${id}" needs hit= (a number above 0)`);
    const auras = AURA_KINDS();
    if (n.props.aura !== undefined && !auras.includes(n.props.aura)) throw new Error(`${where}: "${id}" aura= must be one of ${auras.join(', ')}, not "${n.props.aura}"`);
    if (n.props.adorn !== undefined && !ADORNMENTS.includes(n.props.adorn)) throw new Error(`${where}: "${id}" adorn= must be one of ${ADORNMENTS.join(', ')}, not "${n.props.adorn}"`);
    const act = n.props['unlock-act'], elites = n.props['unlock-elites'];
    if (act !== undefined && elites !== undefined) throw new Error(`${where}: "${id}" takes unlock-act= or unlock-elites=, not both`);
    if (act !== undefined && ![1, 2, 3, 4].includes(act)) throw new Error(`${where}: "${id}" unlock-act= must be an act, 1 to 4`);
    if (elites !== undefined && !(Number.isInteger(elites) && elites > 0)) throw new Error(`${where}: "${id}" unlock-elites= must be a whole number above 0`);
    const start = n.props['start-treasure'];
    if (start !== undefined && !CONTENT.treasures?.some((t) => t.id === start)) throw new Error(`${where}: "${id}" start-treasure= must be a Treasure's id, not "${start}"`);
    const stats = {}, effects = [];
    for (const s of n.children) {
      const at = `${file}:${s.line}`, [name, value] = s.args, key = STAT_NAMES[name];
      if (s.name !== 'stat') { effects.push(makeWord(TREASURE_WORDS, s, at)); continue; }   // any other effect word: the type's own, always on
      if (!key) throw new Error(`${at}: "${id}" stat must be one of ${Object.keys(STAT_NAMES).join(', ')}, not "${name}"`);
      if (typeof value !== 'number') throw new Error(`${at}: "${id}" stat ${name} needs a number`);
      if (key in stats) throw new Error(`${at}: "${id}" sets ${name} twice`);
      stats[key] = value;
    }
    out[id] = { id, name: n.props.name, about: n.props.about, attack: n.props.attack, hit: n.props.hit, adorn: n.props.adorn ?? null, aura: n.props.aura ?? null, area: n.props.area === true, stats, effects, vocabulary: n.children.filter((s) => s.name !== 'stat').map((s) => s.name),
      icon: typeof n.props.icon === 'string' ? n.props.icon : '🐙', unlock: act ? { act } : elites ? { elites } : null, start: start ?? null };
  }
  if (!out.normal) throw new Error(`${file}: no jelly called "normal"`);
  if (Object.keys(out.normal.stats).length) throw new Error(`${file}: "normal" is BASE_STATS, so it lists no stats`);
  if (out.normal.unlock) throw new Error(`${file}: "normal" is open from the start, so it takes no unlock`);
  return out;
}

// tridents bronze= silver= gold=  and  pressure "id" name="…" icon="…" text="…" { rank depth=N text="…" { words… } … }:
// the Deep End (src/depth.js). A rank's words come only from PRESSURE_WORDS, so a Pressure can't reach a Warning or a windup.
export function compilePressures(nodes, file = 'content/pressures.kdl') {
  const list = [], seen = new Set();
  let tridents = null;
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name === 'tridents') {
      if (tridents) throw new Error(`${where}: two tridents lines`);
      needProps(n, ['bronze', 'silver', 'gold'], where, 'tridents');
      const { bronze, silver, gold } = n.props;
      if (!(bronze > 0 && silver > bronze && gold > silver)) throw new Error(`${where}: tridents need 0 < bronze < silver < gold`);
      tridents = { bronze, silver, gold };
      continue;
    }
    if (n.name !== 'pressure') throw new Error(`${where}: expected "pressure" or "tridents", got "${n.name}"`);
    const id = n.args[0];
    if (typeof id !== 'string' || !/^[a-zA-Z]+$/.test(id)) throw new Error(`${where}: pressure needs an id of letters, like pressure "hardBacks"`);
    if (seen.has(id)) throw new Error(`${where}: there are two pressures called "${id}"`);
    seen.add(id);
    for (const k of ['name', 'icon', 'text']) if (typeof n.props[k] !== 'string') throw new Error(`${where}: "${id}" needs ${k}="…"`);
    if (!n.children.length) throw new Error(`${where}: "${id}" has no ranks`);
    const ranks = n.children.map((r) => {
      const at = `${file}:${r.line}`;
      if (r.name !== 'rank') throw new Error(`${at}: "${id}" takes only rank blocks, got "${r.name}"`);
      if (!(Number.isInteger(r.props.depth) && r.props.depth > 0)) throw new Error(`${at}: "${id}" rank needs depth= (a whole number above 0)`);
      for (const k of ['text', 'short', 'next']) if (typeof r.props[k] !== 'string') throw new Error(`${at}: "${id}" rank needs ${k}="…"`);
      if (!r.children.length) throw new Error(`${at}: "${id}" rank does nothing (give it Pressure words)`);
      const effects = r.children.map((w) => {
        if (!PRESSURE_WORDS[w.name]) throw new Error(`${file}:${w.line}: "${w.name}" is not a Pressure word (they are: ${Object.keys(PRESSURE_WORDS).join(', ')})`);
        return makeWord(PRESSURE_WORDS, w, `${file}:${w.line}`);
      });
      return { depth: r.props.depth, text: r.props.text, short: r.props.short, next: r.props.next, effects, vocabulary: r.children.map((w) => w.name) };
    });
    list.push({ id, name: n.props.name, icon: n.props.icon, text: n.props.text, ranks });
  }
  if (!tridents) throw new Error(`${file}: no tridents line (bronze= silver= gold=)`);
  return { list, tridents };
}

// The combined effects of the treasures you own (ids), the evolutions and the Attack upgrades
// you've taken: what the systems read
// jelly: a jelly type whose own effects (content/jellies.kdl) come first, with jelly types on
// pressures: the run's Deep End choice, { id: rank } (src/depth.js), applied after the jelly's own
export function compileMods(ids, evolved = [], upgrades = [], jelly = null, pressures = null) {
  const m = newMods();
  for (const fx of CONTENT.jellies[jelly]?.effects || []) fx(m, 0);
  if (pressures) for (const p of CONTENT.pressures) { const r = p.ranks[(pressures[p.id] | 0) - 1]; if (r) for (const fx of r.effects) fx(m, 0); }
  for (const e of CONTENT.evolutions) if (evolved.includes(e.id)) owned(m, e.id, () => { for (const fx of e.effects) fx(m, 0); });
  for (const u of CONTENT.upgrades) if (upgrades.includes(u.id)) owned(m, u.id, () => { for (const fx of u.effects) fx(m, 0); });
  for (const t of CONTENT.treasures) {
    const n = ids.count ? ids.count(t.id) : ids.has(t.id) ? 1 : 0;
    if (!n) continue;
    owned(m, t.id, () => { for (const fx of t.levels[Math.min(n, t.levels.length) - 1]) fx(m, 0); });   // its level's words
  }
  return m;
}

// Every wait in `m` that cooldown-scale (Pocket Watch) shortens, in s: a word whose time is read times `cooldownScale` adds it here
export const cooldownWaits = (m) => [...m.timed.map((T) => T.every), ...m.onHurt.filter((H) => !H.oncePerAct).map((H) => H.cooldown), ...m.squeaks.map((Q) => Q.cooldown),
  ...[m.mouse, m.reflect, m.landHeal, m.spotlight, m.bounty, m.wanted, m.decoy].map((x) => x?.every), m.wallSpring?.cooldown, m.wake?.cooldown].filter((s) => s > 0);

// Notes which treasure (or evolution) each timer it adds belongs to, so the HUD can show that
// treasure's countdown (Run.cooldowns) and the pause menu its growth (treasure-bag.js): what it adds
// to the timed, when-hit, squeak, growth and per lists, and the one-off effects it sets. Only for showing: the systems still read the combined effects.
const SINGLES = ['mouse', 'reflect', 'deathSave', 'rebirth', 'decoy', 'firstTreasureBonus', 'wallSpring', 'bounty', 'luckCrit', 'luckySave', 'twinCopy', 'endSweep', 'eliteBonus', 'bossLevels'];
function owned(m, id, apply) {
  const lists = [m.timed, m.onHurt, m.squeaks, m.growth, m.per], at = lists.map((l) => l.length), had = SINGLES.map((k) => m[k]);
  apply();
  lists.forEach((list, i) => { for (const x of list.slice(at[i])) x.owner = id; });
  SINGLES.forEach((k, i) => { if (m[k] !== had[i]) m.owners[k] = id; });
}

// A world's words for the Treasures (content/worlds/<world>.kdl): names, stand-in icons and pick-text swaps that
// replace the apartment's in what players read. Ids, numbers and effects never change, so saves, the Treasure Book
// and the run log are the same in every world. A `bug` line gives one of a place's bugs another name, body and tip the
// same way (its numbers stay enemies.kdl's, but for a dmg= of its own, and its words too, unless the line has its own in { }: then those are all it does). compileWorld checks the sheet; applyWorld lays it over compiled content.
export function compileWorld(nodes, treasures, file, enemies = CONTENT.enemies, upgrades = CONTENT.upgrades, jellies = CONTENT.jellies) {
  const ids = new Set(treasures.map((t) => t.id)), out = { keep: new Set(), treasures: {}, upgrades: {}, jellies: {}, bugs: {} };
  const swapsOf = (n) => n.children.map((w) => {
    if (w.name !== 'swap' || w.args.length !== 2 || !w.args.every((a) => typeof a === 'string')) throw new Error(`${file}:${w.line}: "${n.args[0]}" takes only swap "old words" "new words"`);
    return w.args;
  });
  const known = (id, where) => { if (!ids.has(id)) throw new Error(`${where}: there is no treasure called "${id}"`); if (out.keep.has(id) || out.treasures[id]) throw new Error(`${where}: "${id}" is named twice`); };
  for (const n of nodes) {
    const where = `${file}:${n.line}`;
    if (n.name === 'keep') { for (const id of n.args) { known(id, where); out.keep.add(id); } continue; }
    if (n.name === 'bug') {
      const id = n.args[0], { in: place, name, model, tip, proof, dmg } = n.props;
      if (!enemies[id]) throw new Error(`${where}: there is no bug called "${id}"`);
      for (const [k, v] of Object.entries({ in: place, name, model })) if (typeof v !== 'string') throw new Error(`${where}: "${id}" needs ${k}="…"`);
      if (!!tip !== !!enemies[id].tip) throw new Error(`${where}: "${id}" ${tip ? 'has no tip to replace' : 'needs its own tip="…"'}`);
      if (dmg !== undefined && !(dmg >= 0)) throw new Error(`${where}: "${id}" needs a number for dmg=`);
      const bugs = (out.bugs[place] ||= {});
      if (bugs[id]) throw new Error(`${where}: "${id}" is named twice in "${place}"`);
      bugs[id] = { name, model, ...(tip && { tip }), ...(proof && { proof }), ...(dmg !== undefined && { dmg }), ...(n.children.length && behaviour(id, n.children, file, where)) };
      continue;
    }
    if (n.name === 'upgrade' || n.name === 'jelly') {   // an Attack upgrade's name and icon (or neither: only its words), a jelly type's about
      const id = n.args[0], upgrade = n.name === 'upgrade', into = upgrade ? out.upgrades : out.jellies, { name, icon } = n.props;
      if (!(upgrade ? upgrades.some((u) => u.id === id) : jellies[id])) throw new Error(`${where}: there is no ${upgrade ? 'Attack upgrade' : 'jelly type'} called "${id}"`);
      if (into[id]) throw new Error(`${where}: "${id}" is named twice`);
      if (upgrade ? typeof name !== typeof icon : name || icon) throw new Error(`${where}: "${id}" ${upgrade ? 'needs both name="…" and icon="…", or neither' : 'keeps its name and icon'}`);
      into[id] = { name, icon, swaps: swapsOf(n) };
      continue;
    }
    if (n.name !== 'treasure') throw new Error(`${where}: expected "treasure", "upgrade", "jelly", "keep" or "bug", got "${n.name}"`);
    const id = n.args[0];
    known(id, where);
    for (const k of ['name', 'icon']) if (typeof n.props[k] !== 'string') throw new Error(`${where}: "${id}" needs ${k}="…"`);
    out.treasures[id] = { name: n.props.name, icon: n.props.icon, swaps: swapsOf(n) };
  }
  return out;
}
export function applyWorld(world, c = CONTENT) {
  for (const [id, b] of Object.entries(world.bugs[world.place] || {})) if (c.enemies) Object.assign(c.enemies[id], b);
  const was = new Map(c.treasures.map((t) => [t.id, t.name]));
  const renamed = (list, names) => (list || []).filter((t) => names[t.id]?.name).map((t) => [t.name, names[t.id].name]);
  const renames = [...renamed(c.treasures, world.treasures), ...renamed(c.upgrades, world.upgrades)].sort((a, b) => b[0].length - a[0].length);
  const say = (text) => (typeof text === 'string' ? renames.reduce((s, [a, b]) => s.replaceAll(a, b), text) : text);
  const fixer = (w) => (text) => say(w && typeof text === 'string' ? w.swaps.reduce((s, [a, b]) => s.replaceAll(a, b), text) : text);
  const lay = (list, names) => { for (const t of list || []) {
    const w = names[t.id], fix = fixer(w);
    t.text = fix(t.text);
    t.levelText = t.levelText.map(fix);
    if (w?.name) Object.assign(t, { name: w.name, icon: w.icon });
  } };
  lay(c.treasures, world.treasures);
  lay(c.upgrades, world.upgrades);
  for (const e of c.evolutions || []) { e.text = say(e.text); e.levelText = e.levelText.map(say); }
  for (const [id, j] of Object.entries(c.jellies || {})) j.about = fixer(world.jellies[id])(j.about);
  return was;
}

// base: another folder's copy (tools); the game's own is named by the page (look.js fileUrl)
export async function loadContent(base = null, world = null, place = null) {
  const read = async (f) => { const r = await fetch(base ? base + f : fileUrl('content/' + f)); if (!r.ok) throw new Error(`content/${f}: couldn't load (${r.status})`); return r.text(); };
  const [enemies, waves, treasures, evolutions, bosses, elites, levelups, jellies, upgrades, props, pressures] = await Promise.all([read('enemies.kdl'), read('waves.kdl'), read('treasures.kdl'), read('evolutions.kdl'), read('bosses.kdl'), read('elites.kdl'), read('levelups.kdl'), read('jellies.kdl'), read('upgrades.kdl'), read('props.kdl'), read('pressures.kdl')]);
  // The parsed files are kept (CONTENT.nodes): the dev balance editor edits their numbers and
  // recompiles from them, without reloading the page.
  CONTENT.nodes = { enemies: parse(enemies, 'content/enemies.kdl'), treasures: parse(treasures, 'content/treasures.kdl'), evolutions: parse(evolutions, 'content/evolutions.kdl'), bosses: parse(bosses, 'content/bosses.kdl'), elites: parse(elites, 'content/elites.kdl'), levelups: parse(levelups, 'content/levelups.kdl'), jellies: parse(jellies, 'content/jellies.kdl'), upgrades: parse(upgrades, 'content/upgrades.kdl') };
  CONTENT.enemies = compileEnemies(CONTENT.nodes.enemies);
  CONTENT.waves = compileWaves(parse(waves, 'content/waves.kdl'), CONTENT.enemies);
  CONTENT.treasures = compileTreasures(CONTENT.nodes.treasures);
  CONTENT.evolutions = compileEvolutions(CONTENT.nodes.evolutions);
  CONTENT.bosses = compileBosses(CONTENT.nodes.bosses);
  CONTENT.elites = compileElites(CONTENT.nodes.elites);
  CONTENT.levelups = compileLevelups(CONTENT.nodes.levelups);
  CONTENT.jellies = compileJellies(CONTENT.nodes.jellies);
  CONTENT.upgrades = compileUpgrades(CONTENT.nodes.upgrades, CONTENT.jellies);
  CONTENT.props = compileProps(parse(props, 'content/props.kdl'));
  ({ list: CONTENT.pressures, tridents: CONTENT.tridents } = compilePressures(parse(pressures, 'content/pressures.kdl')));
  if (world) {   // ?jungle=, ?mire= or ?world=wild (boot.js): that world's words in place of the apartment's
    const file = `content/worlds/${world}.kdl`;
    CONTENT.world = compileWorld(parse(await read(`worlds/${world}.kdl`), file), CONTENT.treasures, file);
    CONTENT.world.place = place;   // where in it this page plays (experiments.js placeOf): whose bugs
    applyWorld(CONTENT.world);
    worldArt(world, 'treasures', [...Object.keys(CONTENT.world.treasures), ...CONTENT.world.keep]);   // its own pictures, never the apartment's objects
    worldArt(world, 'upgrades', Object.keys(CONTENT.world.upgrades).filter((id) => CONTENT.world.upgrades[id].name));
  }
  return CONTENT;
}

// Rebuild the compiled content from the parsed files (CONTENT.nodes), in place, so the
// references the game already holds (stats.js's TREASURES, enemies.js's TYPES) see the new
// numbers: the next bug spawns with them and the run's combined effects pick them up on the
// next recompute. Everything compiles before anything is swapped in, so a bad number (the
// compiler names the file and line) changes nothing.
export function recompileContent() {
  const enemies = compileEnemies(CONTENT.nodes.enemies);
  const treasures = compileTreasures(CONTENT.nodes.treasures);
  const evolutions = compileEvolutions(CONTENT.nodes.evolutions);
  const bosses = compileBosses(CONTENT.nodes.bosses);
  const elites = compileElites(CONTENT.nodes.elites);
  const levelups = compileLevelups(CONTENT.nodes.levelups);
  const jellies = compileJellies(CONTENT.nodes.jellies);
  const upgrades = compileUpgrades(CONTENT.nodes.upgrades, jellies);
  for (const id of Object.keys(CONTENT.enemies)) if (!enemies[id]) delete CONTENT.enemies[id];
  Object.assign(CONTENT.enemies, enemies);
  CONTENT.treasures.forEach((t, i) => Object.assign(t, treasures[i]));
  CONTENT.evolutions.forEach((t, i) => Object.assign(t, evolutions[i]));
  CONTENT.upgrades.forEach((t, i) => Object.assign(t, upgrades[i]));
  for (const [id, j] of Object.entries(jellies)) Object.assign(CONTENT.jellies[id], j);   // a type's start stats and hit: read when a run starts
  if (CONTENT.world) applyWorld(CONTENT.world);   // the recompile brought back the apartment's words
  // bosses swap in place, skill by skill: a boss already fighting holds its compiled object
  // (vacuum.js's this.def) and reads it fresh each attack, so identity is the whole point
  for (const id of Object.keys(CONTENT.bosses)) if (!bosses[id]) delete CONTENT.bosses[id];
  for (const [id, b] of Object.entries(bosses)) {
    const cur = CONTENT.bosses[id] || (CONTENT.bosses[id] = { skills: {} });
    cur.id = b.id; cur.name = b.name; cur.hp = b.hp; cur.contact = b.contact; cur.badNight = b.badNight;
    for (const s of Object.keys(cur.skills)) if (!b.skills[s]) delete cur.skills[s];
    for (const [s, vals] of Object.entries(b.skills)) Object.assign(cur.skills[s] || (cur.skills[s] = {}), vals);
  }
  // elites swap the same way: a fighting elite holds its object (elites.js's this.def)
  Object.assign(CONTENT.elites.pace || (CONTENT.elites.pace = {}), elites.pace);
  for (const [id, d] of Object.entries(elites)) {
    if (id === 'pace') continue;
    const cur = CONTENT.elites[id] || (CONTENT.elites[id] = { skills: {} });
    cur.id = d.id; cur.name = d.name; cur.hp = d.hp; cur.aggro = d.aggro; cur.angry = d.angry; cur.touch = d.touch;
    for (const s of Object.keys(cur.skills)) if (!d.skills[s]) delete cur.skills[s];
    for (const [s, vals] of Object.entries(d.skills)) Object.assign(cur.skills[s] || (cur.skills[s] = {}), vals);
  }
  // level-ups: stats.js reads the values fresh on every roll, so swapping the numbers is all
  Object.assign(CONTENT.levelups.xp, levelups.xp);
  Object.assign(CONTENT.levelups.rarities, levelups.rarities);
  for (const [id, c] of Object.entries(levelups.cards)) {
    const cur = CONTENT.levelups.cards[id] || (CONTENT.levelups.cards[id] = {});
    cur.amounts = [...c.amounts]; cur.weight = c.weight;
  }
}
