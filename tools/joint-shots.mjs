// Screenshots of the room's joints and the sheer curtains (src/ambient.js): each kind at rest (left) and at full swing
// (right), from a camera on the piece, on a phone held sideways (844x390) and a desktop (1280x720).
//
//   node tools/joint-shots.mjs                       every kind, phone and desktop, into .wrangler/joint-shots
//   node tools/joint-shots.mjs hang sheer            just those kinds (hang, hinge, rock, sheer)
//   node tools/joint-shots.mjs --phone | --desktop | --out=DIR
//
// Uses the test runner's Playwright and three.js (tests/lib.mjs). A software renderer: looks only, never a frame rate.
import fs from 'node:fs';
import path from 'node:path';
import { start, openGame, ROOT } from '../tests/lib.mjs';

const args = process.argv.slice(2), arg = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const out = path.resolve(arg('out') || path.join(ROOT, '.wrangler/joint-shots'));
const SIZES = [
  { name: 'phone', opts: { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
  { name: 'desktop', opts: { viewport: { width: 1280, height: 720 } } },
];
// each kind: the act it lives in, the piece shot, and where the camera stands from it (m: along x, up, along z)
const KINDS = {
  hang: { act: 1, piece: 'Disco-ball_mobile', from: [-0.9, -0.5, 0.9] },
  hinge: { act: 1, piece: 'door-front', from: [-1.4, -0.1, 0.6] },
  rock: { act: 2, piece: 'Lotion_bottle', from: [0.25, 0.12, -0.3] },
  sheer: { act: 3, piece: 'Sheer_curtain', from: [2.4, 0.1, 0] },
};
const picked = SIZES.filter((d) => args.includes('--' + d.name)), kinds = Object.keys(KINDS).filter((k) => args.includes(k));
fs.mkdirSync(out, { recursive: true });

const env = await start();
try {
  for (const kind of kinds.length ? kinds : Object.keys(KINDS)) for (const device of picked.length ? picked : SIZES) {
    const K = KINDS[kind], { page, errors } = await openGame(env, { ...device.opts, act: { act: K.act } });
    await page.evaluate(async () => { APT.renderer.setAnimationLoop(null); await gfx.ready; });
    const files = [];
    for (const swing of [false, true]) {
      await page.evaluate(async ([K, kind, swing]) => {
        const { fresh, step } = await import('/src/stories/kit.js');
        fresh({ elites: false, bubbles: false, lash: false }); step(5);
        for (const el of document.body.children) if (el.tagName !== 'CANVAS') el.style.visibility = 'hidden';
        const R = APT.renderer, far = new THREE.Vector3(99, 0, 99), u = ambient.uniforms, base = (n) => n.replace(/(\.\d+|_\d+)+$/, '');
        ambient.calm = () => false;
        u.ambientGust.value.forEach((g) => g.set(0, 0, 0, 0));
        ambient.update(0, far, 0);
        u.ambientTime.value = 0;   // the idle swing at its middle: the rest pose and the full swing differ only by the swing
        const j = ambient.joints.find((x) => base(x.piece.name) === K.piece), box = new THREE.Box3();
        if (kind === 'sheer') {
          for (const p of ambient.panels) { p.mid.x = p.hem.x = swing ? 1.2 : 0; u.ambientSheerPanel.value[p.slot].set(p.n.x, p.n.z, p.mid.x, p.hem.x); }
          if (!swing) ambient.calm = () => true;
          APT.scene.traverse((o) => o.name === K.piece && box.setFromObject(o));
        } else {
          const T = ambient.tune[kind];
          j.s.set(0, 0); j.amp = 0;
          if (swing && kind === 'hang') j.s.set(T.most - T.idle, 0);
          if (swing && kind === 'rock') j.s.set(T.most, 0);
          if (swing && kind === 'hinge') { j.amp = j.most; j.age = Math.PI / 2 / T.rate; j.sign = 1; }
          if (!swing) ambient.calm = () => true;
          box.copy(j.box);
        }
        ambient.update(0, far, 0);
        if (kind !== 'sheer') ambient.joint(j, 0, 0);
        const c = box.getCenter(new THREE.Vector3()), cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.01, 20);
        cam.position.copy(c).add(new THREE.Vector3(...K.from)); cam.lookAt(c); cam.updateMatrixWorld();
        statics.camera = cam; statics.at.pos.x = Infinity; statics.sync();
        R.setRenderTarget(null); R.render(APT.scene, cam);
      }, [K, kind, swing]);
      await page.waitForTimeout(200);
      const file = path.join(out, `${kind}-${device.name}-${swing ? 'swing' : 'rest'}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 88, timeout: 180000 });
      files.push(file);
    }
    const both = await page.evaluate(async (pics) => {
      const imgs = await Promise.all(pics.map((b64) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/jpeg;base64,' + b64; })));
      const c = document.createElement('canvas'); c.width = imgs[0].width * 2 + 8; c.height = imgs[0].height;
      const x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(imgs[0], 0, 0); x.drawImage(imgs[1], imgs[0].width + 8, 0);
      return c.toDataURL('image/png').split(',')[1];
    }, files.map((f) => fs.readFileSync(f).toString('base64')));
    fs.writeFileSync(path.join(out, `${kind}-${device.name}.png`), Buffer.from(both, 'base64'));
    files.forEach((f) => fs.rmSync(f));
    console.log(`${kind} ${device.name}`);
    if (errors.length) console.log(errors.slice(0, 5).join('\n'));
    await page.close();
  }
} finally { await env.close(); }
