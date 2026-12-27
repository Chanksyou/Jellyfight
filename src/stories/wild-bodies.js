// Stories: in the new world, a Treasure that was a household object has a body of its own (src/wild-bodies.js); in the
// apartment it is the object it always was. Looks only: each hits as hard in one as in the other. Shared helpers are in ./kit.js.
import { bus } from '../events.js';
import { G, V, fresh, holdJelly, near, ok, record, roachAt, step, story, tp } from './kit.js';

const hurt = () => { G().run.iFrames = 0; G().run.hit(1); };
const lucky = (fn) => { const real = Math.random; Math.random = () => 0.001; try { fn(); } finally { Math.random = real; } };
const target = () => G().enemies.list[0], ground = () => G().player.position.y;
const killed = (at) => lucky(() => bus.emit('enemy_killed', { type: 'roach', pos: near(at, 0, 0.02), floor: ground(), r: 0.02, xp: 1 }));

// Every Treasure with a body: what it's called in wild-bodies.js, the bugs it needs, and what sets it off
// (else its own timer does)
const roach = () => roachAt(0.12, 0), crowd = () => { roachAt(0.2, 0); roachAt(0.22, 0.03); };
export const BODIES = {
  legoBrick: { body: 'burstPod', bugs: crowd },
  marble: { body: 'geode' },
  toyMouse: { body: 'beetle', bugs: () => roachAt(0.25, 0) },
  nightLight: { body: 'wardGlow', start: () => { const { run } = G(); run.gadgets.plugIn(near(0.09, 0), run.mods.nightLight); } },
  fairyLights: { body: 'firefly', bugs: () => roachAt(0.1, 0) },
  magnifier: { body: 'moonPearl', bugs: roach },
  glowStick: { body: 'nettleHalo', bugs: () => roachAt(0.04, 0) },
  popRocks: { body: 'fuseBurr', bugs: roach, start: () => { const { run } = G(), B = run.mods.bombOnHit; run.gadgets.attachBomb(target(), run.S.bubbleDamage * B.dmg, B.fuse, B.radius); } },
  toyRocket: { body: 'seekerPod', bugs: () => roachAt(0.3, 0), start: () => { const { run, player } = G(), M = run.mods.missileOnHit; run.gadgets.launchRocket(near(0, 0, 0.05), player.facing, run.S.bubbleDamage * M.dmg, M.speed, M.turn, M.life); } },
  dampSponge: { body: 'seaSponge' },
  flySwatter: { body: 'snapjaw', bugs: roach },
  bathBomb: { body: 'geyserPod', bugs: crowd },
  iceCube: { body: 'rimeBloom' },
  discoBall: { body: 'elderGaze', bugs: () => roachAt(0.05, 0) },
  rubberDuck: { body: 'thornpuff', bugs: roach, start: hurt },
  guitarPick: { body: 'thrumShell', bugs: () => roachAt(0.06, 0) },
  racket: { body: 'frond', start: () => G().run.gadgets.bursts.swat(near(0.08, 0, 0.05), V(0.7, 0, 0.7)) },
  snooze: { body: 'rebirthSeed', start: () => { G().run.health = 1; G().run.hurt(2); } },
  newtonsCradle: { body: 'skipStone', bugs: () => { roachAt(0.2, 0, { still: true, hp: 1 }); roachAt(0.3, 0, { still: true, hp: 100 }); }, start: () => bus.emit('damage_taken', { targetId: target().id, amount: 50, source: 'bubble' }) },
  redEnvelope: { body: 'claimFeather', start: () => G().run.eliteDefeated({ kind: 'mug', name: 'The Mug', spec: { kind: 'mug', area: 'test' }, base: near(0.2, 0), r: 0.04 }) },
  domino: { body: 'sporeCap', bugs: () => { roachAt(0.1, 0, { still: true, hp: 5 }); roachAt(0.2, 0.02); roachAt(0.12, 0.1); }, start: () => { G().run.bubbles.ignite(target(), 10, null); bus.emit('damage_taken', { targetId: target().id, amount: 999, source: 'story' }); } },
  dustpan: { body: 'sporeDrift', start: () => killed(0.1) },
  meatball: { body: 'paleGrub', start: () => killed(0.1) },
};

// (the Lego Brick and the Marble meet no bug here: treasures/brick and treasure-feel/marble-roll prove their damage)
// what each other one lands on the bug by it, as a share of your Attack damage: the same in both worlds
const HITS = {
  'toyMouse toy-mouse': '5', 'fairyLights orbit-lights': '1.5', 'magnifier beam': '0.3', 'glowStick aura': '0.07', 'popRocks bomb-treasure': '1', 'toyRocket missile-treasure': '1.39',
  'flySwatter swatter': '2', 'bathBomb geyser': '2', 'guitarPick ring': '2', 'newtonsCradle cradle': '3.89',
};
const differ = (hits) => Object.keys({ ...HITS, ...hits }).filter((k) => hits[k] !== HITS[k]);

// the bodies on the screen now: every visible mesh with a new-world shape (not the batcher's own, which are as old as the last picture)
const shown = () => { const out = new Set(); G().APT.scene.traverseVisible((o) => { const n = o.geometry?.name; if (n?.startsWith('wild-') && !o.isInstancedMesh) out.add(n.slice(5)); }); return out; };

// Set one Treasure up alone, on the ground at (x, z), and set it off
export function show(id, x, z) {
  const T = BODIES[id], land = G().APT.jungle?.land;
  fresh({ elites: false, hurt: true, bubbles: false, lash: false });
  tp(x, land ? land.at(x, z) + 0.01 : 0.05, z, 0);
  G().run.owned.add(id); holdJelly(); G().run.S.dodge = 0; step(2);
  G().run.S.dodge = 0;
  T.bugs?.(); T.start?.();
}
// Play every one: which never showed its body, and what each hit for (its share of your Attack damage), by source
function playAll(x, z) {
  const missing = [], hits = {}, seen = new Set(), stray = new Set();
  for (const [id, T] of Object.entries(BODIES)) {
    show(id, x, z);
    const log = record('damage_taken'), power = G().run.power;
    let here = false;
    step(60 * 9, (i) => { if (i % 4 === 0) for (const n of shown()) { seen.add(n); if (n === T.body) here = true; } });
    if (!here) missing.push(id);
    for (const h of log) if (h.targetId !== 'player' && h.source !== 'story') { const k = `${id} ${h.source}`; (hits[k] ||= new Set()).add(+(h.amount / power).toFixed(2)); }
  }
  return { missing, seen: [...seen], hits: Object.fromEntries(Object.entries(hits).map(([k, v]) => [k, [...v].join()])) };
}

story('jungle/treasures-have-bodies-of-the-new-world', {
  about: 'In the new world every Treasure that is a household object in the apartment shows its own body when it plays (a Burst Pod for the Lego Brick, a Hunting Beetle for the Toy Mouse…), and each that lands a hit here (HITS) hits for just what it does in the apartment.',
  jungle: true,
  setup() { show('legoBrick', 0, 0); },
  play() { const r = playAll(0, 0); return ok(!r.missing.length && !differ(r.hits).length, { ...r, differ: differ(r.hits) }); },
});

story('treasures/the-apartment-keeps-its-objects', {
  about: 'In the apartment the same Treasures are the objects they always were: nothing of the new world\'s bodies is on the screen, whichever one plays, and each that lands a hit here (HITS) hits for the same.',
  setup() { show('legoBrick', 3.2, 3); },
  play() { const r = playAll(3.2, 3); return ok(!r.seen.length && !differ(r.hits).length, { seen: r.seen, hits: r.hits, differ: differ(r.hits) }); },
});

story('jungle/omen-moth-flies-across-the-card', {
  about: 'In the new world the Omen Moth (Black Cat) flies across the level-up\'s empty card, its wings beating, where the cat walks in the apartment (transform and opacity only); a small moth, not a paw print, marks the empty card.',
  jungle: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false, levels: true }); G().run.owned.add('blackCat'); step(2); },
  play() {
    const { run } = G();
    run.pendingLevels = 1; run.levelUp();
    const slot = document.querySelector('.jf-modal .jf-cat-slot'), anim = slot?.querySelector('span').getAnimations()[0];
    const props = [...new Set((anim?.effect.getKeyframes() || []).flatMap((f) => Object.keys(f)).filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)))];
    const flies = anim?.animationName === 'jfMothFly', paw = !!slot?.querySelector('i circle');
    return ok(!!slot && flies && !paw && props.length > 0 && props.every((p) => p === 'transform' || p === 'opacity'), { slot: !!slot, flies, paw, props });
  },
});
