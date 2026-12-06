// A Stun holds an ordinary bug: it neither walks, flies nor starts an attack while Stunned (src/enemies.js
// stunT, c.slow in src/words.js), then carries on. Elites and the boss take only a mini-stun (events-boss.js).
import { bus, PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { G, V, holdJelly, ok, setupFight, spawn, step, story, stub } from './kit.js';

const TYPES = ['roach', 'ants', 'mosquito', 'lanternfly', 'spider', 'housefly', 'millipede', 'ladybug', 'dragonfly', 'butterfly', 'firefly', 'mantis', 'worm', 'beetle', 'cicada'];
const attacking = (e) => (e.state !== 'approach' && e.state !== 'rest') || e.aimT > 0 || (e.atk && e.atk.phase !== 'idle');

// one bug of each type, alone, 0.16 m from a still jelly for `secs`; stunned (or not) from the first frame
function trial(type, stun, secs) {
  setupFight({ bubbles: false, lash: false }); holdJelly();
  const { run, enemies } = G(); stub(run, 'hurt', () => {}); stub(run, 'hit', () => {}); run.health = 1e6;
  const P = G().player.position, fly = CONTENT.enemies[type]?.fly;
  const e = spawn(type, V(P.x + 0.16, P.y + (fly ? 0.06 : 0.01), P.z), { hp: 1e7 });
  const hits = []; const off = bus.on('damage_taken', (d) => { if (d.targetId === PLAYER) hits.push(d); });
  if (stun) bus.emit('status_applied', { targetId: e.id, status: 'stun', duration: secs + 1 });
  const from = e.pos.clone(); let started = false, states = new Set();
  step(Math.round(secs * 60), () => { if (attacking(e)) { started = true; states.add(e.state + '/' + (e.atk?.phase || '')); } });
  const moved = e.pos.distanceTo(from);
  off(); enemies.kill(e, true);
  return { moved: +moved.toFixed(3), started, hits: hits.length, states: [...states].join() };
}

story('bugs/a-stunned-bug-holds-still', {
  about: 'Every ordinary bug type (Cockroach to Cicada) alone beside a still jelly and Stunned for 3 s: it moves less than 2 cm (the easing out of its last step), starts no attack and does not touch the jelly (the blast of a Horsehair worm coming up out of the floor aside). The same bug unstunned moves or attacks, so the check can tell.',
  setup() {},
  play() {
    const rows = TYPES.map((type) => ({ type, free: trial(type, false, 3), held: trial(type, true, 3) }));
    const quiet = (r) => r.type === 'worm' ? !/windup|lash/.test(r.held.states) : !r.held.started && !r.held.hits;   // (a worm's coming up out of the floor is its blast, not a stun's to hold)
    const stuck = rows.filter((r) => r.held.moved > 0.02 || !quiet(r));
    const blind = rows.filter((r) => !(r.free.moved > 0.02 || r.free.started || r.free.hits));
    return ok(!stuck.length && blind.length <= 2, { stuck, blind: blind.map((r) => r.type) });
  },
});
