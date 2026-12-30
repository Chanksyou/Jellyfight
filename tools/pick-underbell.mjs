// The Underbell on the new world's level-up screen (src/wild-pick.js): the real one from the bog's fight (src/underbell-model.js),
// hanging, photographed from under her rim, in two pictures the screen moves apart: her bell, and her arms with their lamps lit.
// Take them again when her look changes much.
//
//   node tools/pick-underbell.mjs            into assets/ui/pick (under-bell.webp, under-arms.webp)
//   node tools/pick-underbell.mjs /tmp/x     somewhere else
//
// Both have the same frame, so they lie exactly on each other. See-through parts come from drawing her on black and on white.
import fs from 'node:fs';
import path from 'node:path';
import { start, openGame, ROOT } from '../tests/lib.mjs';

const out = process.argv[2] || path.join(ROOT, 'assets/ui/pick'), W = 640, BIG = 2;
// round: rad round her; under: rad below her rim; far, fov, tilt (rad: she leans over the choices); well: how much of her own colour is back (0..1)
const SHOT = { round: 0.9, under: 0.8, far: 1.9, fov: 72, tilt: 0.45, well: 0.75, low: 0.33, long: 1.3 };
fs.mkdirSync(out, { recursive: true });
const env = await start(), { page } = await openGame(env, { viewport: { width: W, height: W }, query: '?mire=1' });
const pics = await page.evaluate(async ({ SHOT: s, S }) => {
  const THREE = await import('three'), { underFight } = await import('/src/stories/kit.js'), R = window.APT.renderer; R.setAnimationLoop(null);
  const M = underFight({ part: 2 }).model, U = M.uniforms.uState.value, home = M.holder.parent, scene = new THREE.Scene(), c = M.at; c.y += 1;   // (lifted, so her arms hang clear of the ground)
  U.set(s.well, 0, 0, 0); for (const A of M.arms) A.light = 1.2;
  for (let i = 0; i < 200; i++) { M.hangDown(s.long); M.update(1 / 60); }
  // (how she lies in the fight changes from run to run: turned so that this side of her always shows)
  const cam = new THREE.PerspectiveCamera(s.fov, 1, 0.02, 20), a = s.round;
  cam.position.set(c.x + Math.sin(a) * Math.cos(s.under) * s.far, c.y - Math.sin(s.under) * s.far, c.z + Math.cos(a) * Math.cos(s.under) * s.far);
  cam.up.set(Math.sin(s.tilt), Math.cos(s.tilt), 0); cam.lookAt(c.x, c.y - s.low, c.z); cam.updateMatrixWorld();
  R.setPixelRatio(1); R.setSize(S, S, false); scene.add(M.holder);
  const canvas = () => Object.assign(document.createElement('canvas'), { width: S, height: S });
  const shoot = (...parts) => {
    for (const [k, m] of Object.entries(M.meshes)) m.visible = parts.includes(k);
    const [b, w] = [0x000000, 0xffffff].map((bg) => { scene.background = new THREE.Color(bg); R.setRenderTarget(null); R.render(scene, cam); const g = canvas().getContext('2d', { willReadFrequently: true }); g.drawImage(R.domElement, 0, 0); return g.getImageData(0, 0, S, S); });
    const p = b.data, q = w.data;
    for (let i = 0; i < p.length; i += 4) {
      const see = 255 - (q[i] - p[i] + q[i + 1] - p[i + 1] + q[i + 2] - p[i + 2]) / 3, al = Math.min(255, Math.max(see, p[i], p[i + 1], p[i + 2]));
      for (let j = 0; j < 3; j++) p[i + j] = al ? Math.min(255, p[i + j] * 255 / al) : 0; p[i + 3] = al;
    }
    const o = canvas(); o.getContext('2d').putImageData(b, 0, 0); return o;
  };
  const grade = (pic, filter) => { const o = canvas(), g = o.getContext('2d'); g.filter = filter; g.drawImage(pic, 0, 0); return o; };
  const bell = grade(shoot('bell', 'skirt'), 'saturate(1.9) brightness(1.08) contrast(1.04)'), arms = grade(shoot('arms', 'frills'), 'saturate(1.35) brightness(1.25) contrast(1.05)');
  // her lamps glow (the game's bloom, which this drawing leaves out): what is green and bright, blurred and laid under
  const lamps = canvas(), L = lamps.getContext('2d'), d = arms.getContext('2d').getImageData(0, 0, S, S);
  for (let i = 0; i < d.data.length; i += 4) d.data[i + 3] *= Math.min(1, Math.max(0, (d.data[i + 1] - d.data[i] - 26) / 50)) * Math.min(1, Math.max(0, (d.data[i + 1] - 110) / 70));
  L.putImageData(d, 0, 0);
  const g = arms.getContext('2d'); g.globalCompositeOperation = 'destination-over'; for (const [r, k] of [[7, 1], [18, 0.9], [44, 0.8]]) { g.filter = `blur(${r}px)`; g.globalAlpha = k; g.drawImage(lamps, 0, 0); }
  home.add(M.holder); const small = (pic) => { const o = Object.assign(document.createElement('canvas'), { width: S / 2, height: S / 2 }), x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(pic, 0, 0, S / 2, S / 2); return o.toDataURL('image/webp', 0.86).split(',')[1]; };
  return { 'under-bell': small(bell), 'under-arms': small(arms) };
}, { SHOT, S: W * BIG });
for (const [k, data] of Object.entries(pics)) { const f = path.join(out, `${k}.webp`); fs.writeFileSync(f, Buffer.from(data, 'base64')); console.log(f, fs.statSync(f).size); }
await env.close();
process.exit(0);
