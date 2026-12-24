// Stories: the Tanglecrown (src/tanglecrown.js, src/tanglecrown-model.js), the test jungle's Boss, fought in its Hollow
// (src/jungle-hollow.js), on jungle number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { EVERY_ATTACK, G, checkAttack, fresh, ok, record, shownWarnings, step, story, tangleFight, tangleHold, tp } from './kit.js';

const SK = () => CONTENT.bosses.tanglecrown.skills;
const hits = (log, what) => log.filter((d) => d.targetId === PLAYER && d.source === 'boss' && (!what || d.from === 'tanglecrown-' + what));
const tcStory = (name, about, play, more = {}) => story('tanglecrown/' + name, { about, jungle: true, setup() {}, play, ...more });
const r3 = (v) => +v.toFixed(3);
// the point of a body (`s` numbers each, x y z first) that lies lowest: not its raised neck or tail, nor where it is wound round the taproot
function lowest(p, s) { let at = 0; for (let i = s; i < p.length; i += s) if (p[i + 1] < p[at + 1]) at = i; return at; }
// off the taproot and stretched out over the floor, after a jelly that circles it
function uncoil(B) { const C = B.C; let a = B.look; step(60 * 8, () => { a += 0.012; tp(C.x + Math.sin(a) * 1.3, B.floor + 0.05, C.z + Math.cos(a) * 1.3); }); }
// play its attack to its end (back to watching)
function through(B, most = 60 * 8, each = () => {}) { let n = 0; for (; n < most; n++) { each(n); step(1); if (B.state === 'stalk' && n > 2) break; } return n; }

tcStory('arrives-at-five-minutes', "At 5:00 roots burst out of the ground round the jelly, wrap it and drag it under, the screen goes black, and it wakes in the Tanglecrown's Hollow: the jungle hidden, the Hollow shown, the Tanglecrown coiled round the taproot.", () => {
  fresh({ bubbles: false, lash: false, elites: false });
  const { run, player, APT } = G(), J = APT.jungle, from = player.position.clone();
  step(30); run.t = run.duration - 0.05;
  let roots = 0, sank = 0, black = 0, bg = '';
  step(60 * 5, () => {
    const m = APT.scene.getObjectByName('grabbing roots');
    if (m?.visible) roots++;
    if (run.phase === 'intro') { sank = Math.max(sank, from.y - player.position.y); black = Math.max(black, +run.fade.style.opacity); bg ||= run.fade.style.background; }
    return run.phase === 'boss';
  });
  const B = run.boss, P = player.position, H = J.hollow, ground = APT.scene.getObjectByName('jungle ground');
  const shown = { hollow: H.group.visible, jungleHidden: ground ? !ground.visible : true, inside: H.has(P.x, P.z), onFloor: r3(P.y - H.y) };
  return ok(roots > 20 && sank > 0.05 && black > 0.95 && /0, 0, 0|#000|black/.test(bg) && B?.kind === 'tanglecrown' && B.state === 'rise' && shown.hollow && shown.jungleHidden && shown.inside && Math.abs(shown.onFloor) < 0.06,
    { roots, sank: r3(sank), black, bg, kind: B?.kind, state: B?.state, ...shown });
});

tcStory('every-attack-warns', "Each of its attacks shows a floor shape with a volume over it, the two filling together, builds no shader, and leaves no Warning behind.", () => {
  const out = {}, bad = [];
  for (const [name, a] of Object.entries(EVERY_ATTACK.jungle.tanglecrown)) { const r = out[name] = checkAttack('tanglecrown', name, a); if (!(r.shown && r.filling && r.gone && r.newShaders === 0)) bad.push(name); }
  return ok(!bad.length, { bad, ...out });
});

tcStory('strike-sticks-its-fangs', "Strike: a lane fills from its head to the jelly; held in it, the jelly is hit once; then its fangs stay stuck in the soil for `stuck` s, when it can be hurt. Out of the lane, the strike misses.", () => {
  const S = SK().strike, B = tangleFight(), a = record('damage_taken');
  tangleHold(B, 0.45); B.go('strike');
  let stuck = 0, hurt = 0;
  through(B, 60 * 8, () => { if (B.state === 'strike' && B.sub === 2) { stuck++; const hp = B.hp; B.damage(1); if (B.hp < hp) hurt++; } });
  const inLane = hits(a, 'strike').length;
  // aside: it aims, the jelly swims out of the lane after its lock
  const b = record('damage_taken'); tangleHold(B, 0.45); B.go('strike');
  let moved = false;
  through(B, 60 * 8, () => { if (!moved && B.sub === 0 && B.st > S.windup - S.lock + 0.05) { moved = true; const P = G().player.position, a2 = B.aim + Math.PI / 2; tp(P.x + Math.sin(a2) * 0.25, P.y + 0.05, P.z + Math.cos(a2) * 0.25); G().player.velocity.set(0, 0, 0); } });
  const aside = hits(b, 'strike').length;
  return ok(inLane === 1 && aside === 0 && stuck >= S.stuck * 60 - 3 && hurt === stuck, { inLane, aside, stuckFrames: stuck, hurt });
});

tcStory('coil-squeezes-who-stays', "Coil: it races round the jelly and squeezes the ring shut. Stay inside and it hits; get out before it closes, or be up in a jump as it squeezes, and it misses.", () => {
  const S = SK().coil, B = tangleFight(), inside = record('damage_taken');
  tangleHold(B, 0.6); B.go('coil'); through(B);
  const stayed = hits(inside, 'coil').length;
  // out of the ring as it closes
  const out = record('damage_taken'); tangleHold(B, 0.6); B.go('coil');
  let left = false;
  through(B, 60 * 8, () => { if (!left && B.sub === 1 && B.st > S.windup * 0.5) { left = true; const c = B.ringAt, P = G().player.position, a = Math.atan2(P.x - c.x, P.z - c.z) || 0; tp(c.x + Math.sin(a) * (S.radius + 0.2), B.floor + 0.05, c.z + Math.cos(a) * (S.radius + 0.2)); } });
  const escaped = hits(out, 'coil').length;
  // up in a jump as it squeezes
  const up = record('damage_taken'); tangleHold(B, 0.6); B.go('coil');
  through(B, 60 * 8, () => { if (B.sub === 2) G().player.position.y = B.floor + S.height + 0.02; });
  const jumped = hits(up, 'coil').length;
  return ok(stayed === 1 && escaped === 0 && jumped === 0, { stayed, escaped, jumped });
});

tcStory('rattle-lashes-behind-it', "Rattle: with the jelly behind it the tail rises and rattles over a half circle, then lashes across it, and fig pods fly to burst round the jelly in small domes.", () => {
  const S = SK().rattle, B = tangleFight(), a = record('damage_taken');
  tangleHold(B, 0.3, true); B.go('rattle');
  let pods = 0, half = 0;
  through(B, 60 * 8, () => { pods = Math.max(pods, B.pods.length); if (B.half) half++; });
  step(60 * 2);
  const lash = hits(a, 'rattle').length, burst = hits(a, 'pod').length;
  return ok(lash === 1 && pods === S.pods && burst >= 1 && half >= S.windup * 60 - 3 && !B.pods.length, { lash, pods, burst, halfFrames: half });
});

tcStory('flood-runs-out-along-the-roots', "Root flood (every 4th attack): it rears high and slams; sap floods out along the three roots across the floor. Standing on a root, the jelly is hit; between them, it isn't.", () => {
  const B = tangleFight(), H = G().APT.jungle.hollow, a = record('damage_taken');
  const onRoot = (a2) => tp(H.center.x + Math.sin(a2) * 0.8, H.y + 0.05, H.center.z + Math.cos(a2) * 0.8);
  onRoot(H.roots[0]); G().player.update = () => {}; B.go('flood'); let lanes = 0;
  through(B, 60 * 8, () => { lanes = Math.max(lanes, B.lanes?.length || 0); });
  const on = hits(a, 'flood').length;
  const b = record('damage_taken'); onRoot(H.roots[0] + Math.PI / 3); B.go('flood'); through(B);
  const between = hits(b, 'flood').length;
  return ok(lanes === 3 && on === 1 && between === 0, { lanes, on, between, every: SK().flood.every });
});

tcStory('swarms-at-three-marks', "At 75, 50 and 25% of its Health the walls split and 8 roaches pour out of the gaps at the jelly: three swarms a fight, never a fourth.", () => {
  const B = tangleFight(), { enemies } = G(), count = () => enemies.list.filter((e) => !e.dead && !e.proxy && e.type === 'roach').length, got = [];
  for (const k of [0.74, 0.49, 0.24, 0.1]) { B.hp = B.maxHp * k; step(60); got.push(count()); for (const e of enemies.list) if (!e.dead && !e.proxy) enemies.kill(e, true); step(2); }
  const n = SK().swarm.roaches;
  return ok(got[0] === n && got[1] === n && got[2] === n && got[3] === 0 && B.swarms === 3, { got, swarms: B.swarms });
});

tcStory('sheds-at-half', "At half Health it sheds: it can't be hurt while it tears free, its husk stays where it lay and stops the jelly like its body does, and afterwards it is raw and strikes twice.", () => {
  const B = tangleFight(); uncoil(B); B.hp = B.maxHp * 0.49; step(2);
  const shedding = B.state === 'shed', hp = B.hp; B.damage(50); const immune = B.hp === hp;
  step(60 * (SK().shed.time + 0.3));
  const husk = !!B.husk && B.model.husk.visible, raw = B.angry && B.model.uniforms.uShed.value > 0.9;
  // the husk is solid
  const h = B.husk, at = lowest(h, 4), { player } = G(); tp(h[at] + 0.01, B.floor + 0.01, h[at + 2]); const push = B.solid(player).length();
  // two strikes in a row
  let strikes = 0, wasSub = -1; tangleHold(B, 0.45); B.go('strike');
  for (let i = 0; i < 60 * 10 && B.state === 'strike'; i++) { step(1); if (B.sub === 1 && wasSub !== 1) strikes++; wasSub = B.sub; }
  return ok(shedding && immune && husk && raw && push > 0.5 && strikes === 2, { shedding, immune, husk, raw, push: r3(push), strikes });
});

tcStory('its-body-is-solid', "Its body stops the jelly: swimming into it pushes the jelly back out; up in a jump over it, nothing does.", () => {
  const B = tangleFight(), { player } = G(), p = B.model.points; uncoil(B); const i = lowest(p, 3);
  tp(p[i] + 0.01, B.floor + 0.01, p[i + 2]); const inSide = B.solid(player).length();
  player.position.y = p[i + 1] + 0.12; const above = B.solid(player).length();
  return ok(inSide > 0.3 && above === 0, { inSide: r3(inSide), above });
});

tcStory('beaten-climbs-the-taproot', "Beaten, the fight ends at once; it climbs the Elderbell's taproot and coils round it, the Elderbell's light running up it from the tail, and no Warning is left. The run then ends as a test world's does: it never carries into act 2 and is never kept.", () => {
  const B = tangleFight(), { run } = G(); tangleHold(B, 0.45); B.go('strike'); step(20);
  B.damage(B.hp + 10); step(60 * 3);
  const U = B.model.uniforms, lead = B.lead, H = G().APT.jungle.hollow, near = Math.hypot(lead.x - H.center.x, lead.z - H.center.z);
  const climbed = B.dead && run.bossWon && U.uHeal.value > 0.3 && near < 0.35 && !shownWarnings().floor.length, info = { dead: B.dead, won: run.bossWon, heal: r3(U.uHeal.value), near: r3(near), up: r3(lead.y - H.y) };
  // past the hand-off (its `outro`): a test world's run ends there, never carried into a real act, never kept
  step(60 * 3);
  const stayed = run.stage.test === true && run.phase !== 'metamorph' && localStorage.getItem('jellyrun.run') === null;
  return ok(climbed && stayed, { ...info, stayed, phase: run.phase, stage: run.stage.id });
});
