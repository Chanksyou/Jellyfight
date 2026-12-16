// The Cicada arrives digging out of the floor (the digs-out word, content/enemies.kdl): a mound rises where it
// will come up and it climbs out of it, one bar of the song; under the floor till then (no hits, no touch, no attack).
import { CONTENT } from '../content.js';
import { bus, PLAYER } from '../events.js';
import { G, fresh, near, night4, ok, record, spawn, step, story, stub, tp } from './kit.js';

// a cicada just arrived by a wave, `d` m off the jelly, its burrow ready to go (as words/burrow)
function digger(d, cd = 0) {
  stub(G().run, 'song', null);   // the run's own beat count (a song an earlier story started keeps its own time)
  step(60, () => Math.abs((G().run.beat % 1) - 0.5) < 0.2);   // it arrives between two beats of the song
  const e = spawn('cicada', near(d, 0));
  e.burrowCd = cd;
  for (const w of e.T.words) w.arrive?.(e);
  return e;
}
const beatFrames = () => 3600 / G().run.bpm;

story('words/digs-out', {
  about: 'A Cicada that arrives by a wave digs out of the floor for 4 beats of the song, counted from the song\'s next beat, so it comes out on a beat: right beside the jelly, with its burrow ready, it is under the floor all that time: a hit, a freeze and its own touch do nothing and it starts no attack. Then it is out and behaves as before: a hit lands, and within reach it digs in on the bar.',
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); digger(0.06); },
  play() {
    const { enemies, run } = G(), e = enemies.list[0], hurt = record('damage_taken'), hp = e.hp, b0 = run.beat;
    const mine = () => hurt.filter((d) => d.targetId === PLAYER && d.source === 'cicada').length;
    let frames = 0, safe = true, attacked = false, touched = 0;
    while (e.state === 'dig-out' && frames < 600) {
      enemies.applyDamage(e, 50);
      bus.emit('status_applied', { targetId: e.id, status: 'freeze', duration: 2 });
      safe = safe && e.under && e.hp === hp && !(e.freezeT > 0);
      const before = mine();
      step(1); frames++;
      if (e.state === 'dig-out') touched += mine() - before;
      if (e.state !== 'dig-out' && e.state !== 'approach') attacked = true;
    }
    const out = e.state === 'approach' && !e.under, outBeat = run.beat, span = outBeat - b0;
    const onBeat = outBeat % 1 < (run.bpm / 3600) * 1.01;   // within a frame after a beat of the song
    enemies.applyDamage(e, 50);
    const hitAfter = e.hp < hp;
    step(60 * 8, () => e.state === 'dig');
    return ok(span > 4 && span < 5 && onBeat && safe && !touched && !attacked && out && hitAfter && e.state === 'dig',
      { frames, startFrac: +(b0 % 1).toFixed(2), span: +span.toFixed(2), outFrac: +(outBeat % 1).toFixed(3), onBeat, safe, touched, attacked, out, hitAfter, state: e.state });
  },
});

story('words/digs-out-keeps-its-burrow-cooldown', {
  about: 'Its burrow cooldown only runs while it walks: a Cicada that comes out of the floor right beside the jelly with 1.5 s left on it does not dive straight back in; it walks those 1.5 s first, then digs in on the bar.',
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); digger(0.06, 1.5); },
  play() {
    const e = G().enemies.list[0];
    step(600, () => e.state !== 'dig-out');
    const cdOut = e.burrowCd;
    let walked = 0;
    step(60 * 8, () => { if (e.state === 'approach') walked++; return e.state === 'dig'; });
    return ok(Math.abs(cdOut - 1.5) < 1e-6 && walked >= 1.5 * 60 - 2 && e.state === 'dig', { cdOut: +cdOut.toFixed(3), walked, state: e.state });
  },
});

story('bugs/cicada-digs-out', {
  about: 'A Cicada arriving by a wave shows it: first only its mound, rising out of the floor over 2 beats from the song\'s next beat (its body hidden), then its body climbs up out of the mound as the mound sinks away over the last 2; out, the mound is gone and it stands on the floor as ever.',
  setup() { fresh({ hurt: false, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); digger(0.4); },
  play() {
    const { enemies } = G(), e = enemies.list[0], mound = e.root.getObjectByName('mound'), body = mound.parent.children[0];
    const F = [];
    step(Math.round(5 * beatFrames()) + 6, () => { F.push({ k: e.digOutK, state: e.state, mound: mound.visible ? mound.scale.y : 0, body: body.visible, y: body.position.y }); return false; });
    const rising = F.filter((f) => f.state === 'dig-out' && f.k > 0 && f.k < 0.45), climbing = F.filter((f) => f.state === 'dig-out' && f.k > 0.55);
    const grows = rising.length > 10 && rising.at(-1).mound > rising[2].mound * 1.5 && rising.every((f) => !f.body);
    const climbs = climbing.length > 10 && climbing.at(-1).y > climbing[0].y + 0.5 && climbing.at(-1).body && climbing.at(-1).mound < climbing[0].mound;
    const done = F.at(-1).state === 'approach' && !mound.visible && body.visible && Math.abs(body.position.y) < 0.1;
    return ok(grows && climbs && done, { grows, climbs, done, moundPeak: +Math.max(...F.map((f) => f.mound)).toFixed(2), bodyFrom: +(climbing[0]?.y ?? 0).toFixed(2), bodyTo: +(climbing.at(-1)?.y ?? 0).toFixed(2) });
  },
});

night4('cicada-arrives-digging-out', {
  about: 'In act 4\'s living room a Cicada the waves bring in digs out of the floor (it starts under, digging out), where the other bugs crawl in as ever; and where it may come up is open floor a walk in the arrive band from the jelly, in view or not (20 tries, all found).',
  setup() { fresh({ waves: true, elites: false }); },
  play() {
    const { run, enemies, player } = G(), A = CONTENT.waves.arrive;
    step(40);   // the floor map floods from the jelly's square
    const spots = [];
    for (let i = 0; i < 20; i++) { const at = run.arriveFrom('cicada', A); if (at) spots.push(enemies.nav.distAt(at.x, at.y, at.z, CONTENT.enemies.cicada.r)); }
    const banded = spots.length === 20 && spots.every((w) => w >= A.near - 0.04 && w <= A.far + 0.04);
    stub(run, 'arriveFrom', () => player.position.clone().setX(player.position.x + 0.4));
    let pick = 0;
    stub(Math, 'random', () => pick);
    const arrive = (p) => { enemies.clear(); pick = p; run.t = 90; run.spawnAcc = 1; run.spawnWaves(0); return enemies.list[0]; };
    const c = arrive(0.999999), other = arrive(0);
    const dug = c?.type === 'cicada' && c.state === 'dig-out' && c.under, plain = !!other && other.type !== 'cicada' && !other.under && other.state !== 'dig-out';
    return ok(banded && dug && plain, { found: spots.length, walks: spots.map((w) => +w.toFixed(2)), banded, dug, plain, other: other?.type });
  },
});
