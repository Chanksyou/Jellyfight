// Stories: what the Stillclaw does to its pan, the light and the air (src/stillclaw-dread.js), on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, fresh, holdJelly, ok, step, stillFight, stillHold, story, stub, tp } from './kit.js';
import { juice } from '../juice.js';
import { SCARS } from '../stillclaw-pan.js';

const scStory = (name, about, play, more = {}) => story('shore/stillclaw-' + name, { about, shore: true, setup() {}, play, ...more });
const { max, min, abs, hypot, sin, cos } = Math, r4 = (v) => +v.toFixed(4), shoreOf = () => G().APT.jungle;
// how far the picture of heights is from the land it is of: the most up, the most down (m), and how many squares are not to the last bit what they were
const off = (S, was) => { const D = S.uniforms.uLand.value.image.data, { H } = S.land, half = THREE.DataUtils; let up = 0, down = 0, wrong = 0; for (let k = 0; k < H.length; k++) { if (D[k * 2] === was[k * 2]) continue; wrong++; const y = half.fromHalfFloat(D[k * 2]) - half.fromHalfFloat(was[k * 2]); up = max(up, y); down = min(down, y); } return { up, down, wrong }; };
const picture = (S) => S.uniforms.uLand.value.image.data.slice();

scStory('quake-goes-level', 'Where it strikes, the plates of the pan heave outward one after another, several waves at once, under a Warning as well; then all of it is level again to the last bit, at 24, 30 and 60 frames a second. What is stood on never moves, nor does the jelly, and the ground never comes up over its feet. Reduce effects: nothing heaves.', () => {
  const B = stillFight(), S = shoreOf(), P = G().player.position, D = B.dread, out = {}, solid = () => S.root.children.filter((m) => m.name === 'jungle ground').reduce((a, m) => a + m.geometry.attributes.position.array.reduce((s, v, i) => s + v * (i % 97), 0), 0); let bad = 0;
  stillHold(B, 0.8); step(30); const was = picture(S), land = S.land.H.slice(), ground = solid(), at = P.clone();
  for (const fps of [24, 30, 60]) {
    D.quake(B.at.x + 0.3, B.at.z + 0.6, 1.2); let up = 0, near = 0, far = 0, feet = 0, first = 0, last = 0;
    for (let i = 0; i < fps * 3; i++) {
      if (i === (fps * 0.3 | 0)) D.quake(-0.6, 0.2, 0.8); if (i === (fps * 0.5 | 0)) D.quake(0.2, -0.7, 1.5); G().GAME.step(1 / fps); const o = off(S, was); up = max(up, o.up); if (o.wrong) last = i / fps;
      const hv = (x, z) => { const k = (Math.floor((z + 4.4) / 0.05)) * 176 + Math.floor((x + 4.4) / 0.05), d = S.uniforms.uLand.value.image.data; return THREE.DataUtils.fromHalfFloat(d[k * 2]) - THREE.DataUtils.fromHalfFloat(was[k * 2]); };
      if (!first && hv(B.at.x + 0.3, B.at.z + 0.6) > 0.02) first = i / fps; if (!far && i < fps * 0.3) { near = max(near, hv(B.at.x + 0.3, B.at.z + 0.6)); } feet = max(feet, hv(P.x, P.z));
    }
    const o = off(S, was); out[fps] = { up: r4(up), near: r4(near), feet: r4(feet), first: r4(first), last: r4(last), wrong: o.wrong }; if (o.wrong || up > 0.046 || near < 0.02 || feet > 0.02 || first > 0.15 || last > 2.6) bad++;
  }
  out.moved = r4(P.distanceTo(at)); out.land = S.land.H.every((y, k) => y === land[k]); out.solid = solid() === ground;
  stub(juice, 'calm', true); D.quake(0, 0.5, 1.5); step(6); out.calm = off(S, was).wrong;
  return ok(!bad && out.moved < 1e-6 && out.land && out.solid && !out.calm, out);
});

const LIGHT = (S) => { const U = S.uniforms, sky = S.parts.find((p) => p.puff).sky; return { night: U.uNight.value, haze: U.uHaze.value.getHex(), hazeK: U.uHazeK.value, mist: U.uMist.value.toArray().join(), low: U.uAirLow.value.toArray().join(), high: U.uAirHigh.value.toArray().join(), root: U.uRoot.value.toArray().join(), jelly: U.uJellyLight.value, moon: sky.full.toArray().join(), wind: S.wind.k, lamps: S.root.children.filter((o) => o.isLight).map((o) => o.intensity).join() }; };
scStory('dark-comes-back', 'The night closes in part by part and a salt storm gets up; beaten, it lets go, and the shore\'s own light and wind are back to the last bit before the night moves on. Left in the middle, a new night has them too.', () => {
  fresh({ bubbles: false, lash: false, elites: false }); G().GAME.step(1 / 60); const S = shoreOf(), was = LIGHT(S), same = () => { const is = LIGHT(S); return Object.keys(was).filter((k) => is[k] !== was[k]); }, out = {};
  let B = stillFight(); step(60 * 5); const one = S.uniforms.uNight.value; out.one = same().length; B = stillFight({ part: 3 }); step(60 * 5); const three = S.uniforms.uNight.value; out.darker = r4(three / one); out.storm = B.dread.storm.visible;
  B.hp = 0; B.die(); step(60 * 7); out.dead = same(); out.still = !B.dread.storm.visible && G().run.phase === 'boss';
  B = stillFight(); B.dread.dark(1, 0); B.dread.gust(1, 0); B.dread.quake(0, 0.5); B.dread.scar(0, 0.5, 0.1); step(8); out.told = same().length; const D = B.dread; fresh({ bubbles: false, lash: false, elites: false }); G().GAME.step(1 / 60); out.anew = same(); out.scars = S.rise.pan.f.uScar.value.filter((v) => v.w > 0).length; out.gone = !D.storm.parent && !D.chunks.parent;
  return ok(out.one > 6 && out.darker < 0.85 && out.storm && !out.dead.length && out.still && out.told > 6 && !out.anew.length && !out.scars && out.gone, out);
});

scStory('dread-builds-nothing', 'Broken floor, flying slabs, dust, the storm and its heart: capped, two draws more at most, and no shader is built for any of it once the fight has begun. A scar closes by itself.', () => {
  const B = stillFight({ part: 3 }), { APT, GAME } = G(), D = B.dread, I = APT.renderer.info; stillHold(B, 0.8); step(60); B.worn.stop(); B.worn.wait = 1e9; GAME.render(); const programs = new Set(I.programs), draws = () => { I.autoReset = false; I.reset(); GAME.render(); I.autoReset = true; return I.render.calls; };
  D.storm.visible = false; const slabs = D.chunks.count, before = draws(); let most = 0;
  for (let i = 0; i < 30; i++) { const a = i * 2.4; D.quake(sin(a) * 0.7, cos(a) * 0.7, 1.5); D.scar(sin(a) * 0.7, cos(a) * 0.7, 0.1, a, i % 2 ? 0.5 : 0); D.spray({ x: sin(a) * 0.7, z: cos(a) * 0.7 }, { x: sin(a), y: 1, z: cos(a) }, 1.5); D.kick({ x: 0, y: -1, z: 0 }, 1); step(3); most = max(most, D.chunks.count); }
  const scars = D.F.uScar.value.filter((v) => v.w > 0).length, after = draws(), made = I.programs.filter((p) => !programs.has(p)).map((p) => p.name); step(60 * 9); const left = D.F.uScar.value.filter((v) => v.w > 0).length;
  return ok(!made.length && after - before <= 3 && scars === SCARS && most <= D.chunks.instanceMatrix.count && !left && D.chunks.count === 0, { made, before, after, slabs, scars, most, left, lies: D.chunks.count });
});

scStory('eye-stays-low', 'The camera stays low, so that it towers. A claw in the air or a blow coming down does not lift it; its body between the eye and the jelly does, after a moment and never over --stillclaw-camera-over; and it is quickly down again.', () => {
  const B = stillFight(), low = B.view.pitch, out = {}, look = (n) => { let most = 0; step(n, () => { tpc._hands = 0; most = max(most, B.camera.pitch); return false; }); return r4(most); };      // (a hand on the view, so that it does not come round by itself)
  stillHold(B, 0.75); step(60); B.go('set'); out.blow = look(100); B.go('wait');
  const yaw = shoreOf().yaw || 0; tp(B.at.x - sin(yaw) * 0.55, B.y0 + 0.01, B.at.z - cos(yaw) * 0.55); holdJelly(); out.soon = look(9); out.behind = look(120); tp(B.at.x + sin(yaw) * 0.9, B.y0 + 0.01, B.at.z + cos(yaw) * 0.9); holdJelly(); look(75); out.back = r4(B.camera.pitch);
  return ok(out.blow < low + 0.02 && out.soon < low + 0.02 && out.behind > low + 0.2 && out.behind <= 0.7001 && out.back < low + 0.03, { low, ...out });
});
