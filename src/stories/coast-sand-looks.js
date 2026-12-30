// Stories: how the coast's two sand hazards look (coast number 7): the slip (src/coast-slip.js) and sinking sand (src/coast-sinks.js), both drawn by src/coast-sand.js. They read the picture,
// so they come after coast/the-scenery-sits-back-from-a-fight in src/stories.js, which passes only while no fight has been stepped on its page before it.
import { G, fresh, ok, step, story } from './kit.js';
import { juice } from '../juice.js';
import { SLIP } from '../coast-slip.js';
import { coast, stand } from './coast.js';

const part = () => coast().parts.find((p) => p.wave), begin = () => { fresh({ bubbles: false, lash: false, elites: false, weather: true }); part().wave.wait = 999; G().tpc.pitch = 1.05; };      // (looking down as in play, however the last story left the view)
// the picture as it is now, and how many spots of it (share of all) two of them differ in
const shot = () => { const { APT, batcher, gfx } = G(), gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4); batcher.sync(); gfx.render(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
const differ = (a, b, by = 24) => { let n = 0; for (let i = 0; i < a.length; i += 4) n += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > by; return +(n / (a.length / 4)).toFixed(4); };
const whole = () => { const { renderer } = G().APT, gl = renderer.getContext(); return renderer.info.programs.filter((p) => !gl.getProgramParameter(p.program, gl.LINK_STATUS)).map((p) => p.name); };

story('coast/slip-cracks-open-first', {
  about: 'While a crest hums, cracks open along it and sand trickles out of them, more and more, until it lets go: nothing shows as it begins, and by the end of the hum it can be seen from the play camera. Then its front runs down, and there is far more to see.',
  coast: true, readback: true,
  setup() { begin(); },
  play() {
    const { slip } = part(), land = coast().land, face = [...slip.faces].sort((a, b) => b[b.length >> 1].drop - a[a.length >> 1].drop)[0], i = face.length >> 1, l = face[i], x = l.x - l.dx * 0.12, z = l.z - l.dz * 0.12;
    stand(x, z, Math.atan2(l.dx, l.dz) + Math.PI); step(30); slip.start(face, i); const s = slip.slots.find((q) => q.t >= 0);
    const seen = (t) => { s.t = t; slip.show(); const on = shot(); slip.mesh.visible = false; const off = shot(); slip.mesh.visible = true; return differ(on, off); }, r = { begins: seen(0.02), half: seen(SLIP.hum * 0.6), full: seen(SLIP.hum * 0.98), runs: seen(SLIP.hum + SLIP.runs * 0.4) }, bad = whole();
    part().sleep(); G().GAME.render();
    return ok(!bad.length && r.begins < 0.0005 && r.half > r.begins && r.full > r.half && r.full > 0.001 && r.runs > r.full * 1.5, { ...r, bad });
  },
});

story('coast/sinking-sand-turns', {
  about: 'Sinking sand turns slowly in to its middle, in its own patch and nowhere else, so it can be told from wet sand. With Reduce effects it lies still.',
  coast: true, readback: true,
  setup() { begin(); },
  play() {
    const { land, uniforms } = coast(), s = land.sinks[0], a = Math.atan2(s.x, s.z), was = juice.calm, turn = uniforms.uSwirl, d = s.r + 0.2;
    const goes = (calm) => { juice.calm = calm; const from = turn.value; for (let i = 0; i < 30; i++) coast().parts.find((p) => p.sinks).update(1 / 60, null); return +(turn.value - from).toFixed(2); }, moves = [goes(false), goes(true)]; juice.calm = was;
    const change = (x, z, yaw) => { stand(x, z, yaw); step(20); const one = shot(); turn.value += 3; const two = shot(); turn.value -= 3; return differ(one, two, 9); };
    const by = change(s.x - Math.sin(a) * d, s.z - Math.cos(a) * d, a + Math.PI), away = change(s.x - Math.sin(a) * (d + 0.6), s.z - Math.cos(a) * (d + 0.6), a), bad = whole(); G().GAME.render();
    return ok(!bad.length && moves[0] === 0.5 && moves[1] === 0 && by > 0.002 && away < by / 4, { moves, by, away, bad });
  },
});
