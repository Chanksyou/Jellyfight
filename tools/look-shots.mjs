// Pictures of the jelly in any looks, in a few seconds: only the jelly is loaded, not the game. From the repo root:
//
//   node tools/look-shots.mjs out.png top:fernring "top:fernring,body:moon,color:#ff6fb5" pattern:koi
//
// One row for each look, one column for each view: the wardrobe's three-quarter view, the front, from behind as in a run
// (the play camera's steep angle), and close on the crown; asked for, 4 the arms and tentacles from the side and 5 the face up close.
// --size=420 the tile in px, --views=0,2 only some of them, --calm with Reduce effects on, --strike a tentacle mid-Lash,
// --swim swimming hard to the front, --t=2.5 seconds in, --world=night the new world's dark instead of the menu's water.
// --each: every picture its own .jpg in the folder `out` names, as <file>-<view>.jpg (a look may say file:… and bg:#…)
// (The light is close to the menu's, without bloom. Look at the finished piece in the game too.)
import fs from 'node:fs';
import { start, THREE_DIR } from '../tests/lib.mjs';
import path from 'node:path';

const args = process.argv.slice(2), flags = Object.fromEntries(args.filter((a) => a.startsWith('--')).map((a) => { const [k, v = '1'] = a.slice(2).split('='); return [k, v]; }));
const [out, ...looks] = args.filter((a) => !a.startsWith('--'));
if (!out || !looks.length) { console.log('node tools/look-shots.mjs out.png top:fernring …'); process.exit(1); }
const list = looks.map((l) => Object.fromEntries(l.split(',').map((p) => { const i = p.indexOf(':'); return [p.slice(0, i), p.slice(i + 1)]; })));
const size = +flags.size || 420, views = (flags.views || '0,1,2,3').split(',').map(Number);
const app = await start();
try {
  const page = await app.browser.newPage({ viewport: { width: 400, height: 300 } });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/GPU stall|swiftshader/i.test(m.text())) console.log(m.type() + ':', m.text().slice(0, 600)); });
  if (THREE_DIR) await page.route(/cdn\.jsdelivr\.net\/npm\/three@0\.186\.1\/(.*)$/, (r) => r.fulfill({ path: path.join(THREE_DIR, r.request().url().match(/three@0\.186\.1\/(.*)$/)[1]), contentType: 'text/javascript' }));
  const map = fs.readFileSync('index.html', 'utf8').match(/<script type="importmap">[\s\S]*?<\/script>/)[0];
  await page.route('**/look-shots.html', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html>${map}<canvas></canvas>` }));
  await page.goto(app.url.replace('index.html', 'look-shots.html'));
  const { url, info, each } = await page.evaluate(async ({ list, size, views, flags }) => {
    const THREE = await import('three');
    THREE.ColorManagement.enabled = false;   // as boot.js
    const { patchLegacyFalloff } = await import('./src/legacy-lighting.js'); patchLegacyFalloff(THREE);
    const { loadLook } = await import('./src/look.js'); await loadLook();
    const { buildCharacter, DEFAULT_LOOK } = await import('./src/character.js');
    (await import('./src/juice.js')).juice.calm = !!flags.calm;
    const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size, false); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.outputColorSpace = THREE.SRGBColorSpace;
    const sheet = document.createElement('canvas'); sheet.width = size * views.length; sheet.height = size * list.length;
    const ctx = sheet.getContext('2d'), info = [], each = [], night = flags.world === 'night';
    for (const [row, look] of list.entries()) {
      const scene = new THREE.Scene(); scene.background = new THREE.Color(look.bg || (night ? '#070b0d' : '#06162e'));
      scene.add(new THREE.HemisphereLight(night ? '#5f7f86' : '#b4dfed', night ? '#10181a' : '#254156', night ? 1 : 2.2));
      for (const [c, k, x, y, z] of [['#b8e8f0', night ? 1 : 2.5, -1, 2, 1.5], ['#a3f5d5', night ? 0.8 : 2, 1, 0.5, -1]]) { const l = new THREE.DirectionalLight(c, k); l.position.set(x, y, z); scene.add(l); }
      const a = buildCharacter({ ...DEFAULT_LOOK, color: '#267598', accent: '#ffaf70', ...look }, 1), swim = !!flags.swim;
      scene.add(a.root);
      const T = +flags.t || 1.2;
      for (let t = 0; t < T; t += 1 / 60) a.update(1 / 60, swim ? { speed: 0.42, walkSpeed: 0.42, grounded: false, vy: 0, vel: new THREE.Vector3(0, 0, 4.7), swim: (t * 1.4) % 1 } : { speed: 0, walkSpeed: 1, grounded: true, vy: 0 });
      if (flags.strike) { a.tentacles.aim(0, new THREE.Vector3(0.9, 0.3, 0.9), 1); a.update(1 / 60, { speed: 0, walkSpeed: 1, grounded: true, vy: 0 }); }
      a.root.updateMatrixWorld(true);
      const top = Math.max(1, a.hatTop), cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
      const at = [[-0.45, 0.35, top * 0.58, top * 1.28], [0, 0.12, (0.62 + top) / 2 + 0.03, 0.95 + (top - 1) * 0.8], [Math.PI + 0.25, 1.05, 0.7, 1.7], [-0.55, 0.55, (0.98 + top) / 2 - 0.03, 0.62 + (top - 1) * 0.6], [-0.45, 0.02, 0.33, 0.92], [0, 0.1, 0.8, 0.62]];
      let draws = 0, tris = 0, all = '', hat = a.root.getObjectByName('Top');
      hat.traverse((o) => { if (o.isMesh) { draws++; tris += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3; } });
      for (const [col, v] of views.entries()) {
        const [turn, tilt, y, room] = at[v], d = room * 1.9;
        cam.position.set(Math.sin(turn) * Math.cos(tilt) * d, y + Math.sin(tilt) * d, Math.cos(turn) * Math.cos(tilt) * d); cam.lookAt(0, y, 0);
        renderer.render(scene, cam); all = `${renderer.info.render.calls} draws, ${renderer.info.render.triangles} triangles`;
        if (flags.each) each.push([`${look.file || row}-${v}.jpg`, renderer.domElement.toDataURL('image/jpeg', 0.9)]);
        else ctx.drawImage(renderer.domElement, col * size, row * size);
      }
      info.push(`${JSON.stringify(look)}: hat ${draws} draws, ${Math.round(tris)} triangles, top at ${a.hatTop.toFixed(2)}; all of it ${all}`);
      a.dispose();
    }
    return { url: flags.each ? '' : sheet.toDataURL('image/png'), info, each };
  }, { list, size, views, flags });
  const keep = (file, data) => fs.writeFileSync(file, Buffer.from(data.split(',')[1], 'base64'));
  if (each.length) { fs.mkdirSync(out, { recursive: true }); for (const [name, data] of each) keep(path.join(out, name), data); } else keep(out, url);
  console.log(info.join('\n'));
} finally { await app.close(); }
