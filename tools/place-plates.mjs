// The new world's loading cards' pictures (src/place-card.js): each land photographed in the real game from one spot, cut by how
// far things are into layers that the card slides past each other. Take a land's again when its look changes much.
//
//   node tools/place-plates.mjs                 every land and the swimming jelly, into assets/ui/places
//   node tools/place-plates.mjs --only=shore    one (jungle | mire | shore | coast | jelly)
//   node tools/place-plates.mjs --gpu           on this computer's graphics chip
//
// `<land>-far.webp` is all of it from `cuts[0]` m on, `-mid.webp` and `-near.webp` what stands before that on nothing. Each is taken
// with the camera's near plane at its own cut, so what a nearer layer hides is there behind it.
// `jelly.webp` is one swimming stroke, frame by frame in a row, which the card tints with the player's own colour.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { start, openGame, ROOT } from '../tests/lib.mjs';

const args = process.argv.slice(2), only = args.find((a) => a.startsWith('--only='))?.slice(7);
const out = path.join(ROOT, 'assets/ui/places'), W = 1600, H = 900;
// at, to: the camera (m, up from the ground under it); fov: degrees, up and down; cuts: where far and mid begin (m)
const SHOTS = {
  jungle: { at: [-1.9, 0.3, -0.9], to: [0, 0.69, 0], fov: 55, cuts: [1.35, 0.62] },
  mire: { at: [2.9, 0.35, 1.2], to: [-2, 1.15, -1.2], fov: 55, cuts: [3.2, 1.15] },
  shore: { at: [-2.9, 0.35, 1.7], to: [1.3, 0.95, -2.75], fov: 55, cuts: [2.6, 1.1] },
  coast: { at: [1.8, 0.2, 0], to: [-3, 1.15, 0.95], fov: 55, cuts: [3.4, 1.3] },
};
const JELLY = { frames: 18, w: 160, h: 200 };   // (place-card.js reads these off as SWIM)
fs.mkdirSync(out, { recursive: true });
const env = await start();
if (args.includes('--gpu')) {
  await env.browser.close();
  env.browser = await createRequire(path.join(ROOT, 'tests/lib.mjs'))('playwright').chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] });
}
const save = (name, data) => { const f = path.join(out, `${name}.webp`); fs.writeFileSync(f, Buffer.from(data, 'base64')); console.log(path.relative(ROOT, f), fs.statSync(f).size); };

for (const [name, shot] of Object.entries(SHOTS)) {
  if (only && only !== name) continue;
  const { page } = await openGame(env, { viewport: { width: W, height: H }, seed: 5, query: `?${name}=7` });
  const files = await page.evaluate(async ({ shot, W, H }) => {
    const THREE = await import('three'), { APT, gfx, run } = window, R = APT.renderer, cam = APT.camera;
    R.setAnimationLoop(null); document.getElementById('g-over').hidden = true;
    (window.player || run.player).avatar.root.visible = false;
    for (const e of run.elites.list || run.elites.all) for (const o of Object.values(e)) if (o?.isObject3D) o.visible = false;   // the land alone: its Elites are for the player to find
    gfx.setQuality('medium'); gfx.setRatio?.(1);
    const y = APT.jungle.land.at(shot.at[0], shot.at[2]), near = cam.near;
    cam.layers.set(0); cam.clearViewOffset(); cam.fov = shot.fov; cam.position.set(shot.at[0], y + shot.at[1], shot.at[2]); cam.lookAt(shot.to[0], y + shot.to[1], shot.to[2]); cam.updateMatrixWorld();
    const canvas = () => Object.assign(document.createElement('canvas'), { width: W, height: H });
    // the picture from `from` m on
    const picture = (from) => {
      cam.near = from; cam.updateProjectionMatrix(); for (let i = 0; i < 3; i++) gfx.render();
      const c = canvas(); c.getContext('2d').drawImage(R.domElement, 0, 0, W, H); return c;
    };
    // white where something stands nearer than `to` m, from the land drawn once more into a buffer that keeps its depth
    const T = new THREE.WebGLRenderTarget(W, H, { depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) }), flat = new THREE.WebGLRenderTarget(W, H);
    const mat = new THREE.ShaderMaterial({ depthTest: false, uniforms: { d: { value: T.depthTexture }, inv: { value: cam.projectionMatrixInverse }, to: { value: 1 } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 v; uniform sampler2D d; uniform mat4 inv; uniform float to;
        void main() { float z = texture2D(d, v).x; vec4 p = inv * vec4(v * 2.0 - 1.0, ${R.capabilities.reversedDepthBuffer ? 'z' : 'z * 2.0 - 1.0'}, 1.0); gl_FragColor = vec4(1.0 - smoothstep(to * 0.94, to, -p.z / p.w)); }` });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), S = new THREE.Scene(), eye = new THREE.OrthographicCamera(); quad.frustumCulled = false; S.add(quad);
    const px = new Uint8Array(W * H * 4);
    const cut = (from, to) => {
      const pic = picture(from), g = pic.getContext('2d'), im = g.getImageData(0, 0, W, H);
      R.setRenderTarget(T); R.clear(); R.render(APT.scene, cam); mat.uniforms.to.value = to;
      R.setRenderTarget(flat); R.render(S, eye); R.readRenderTargetPixels(flat, 0, 0, W, H, px); R.setRenderTarget(null);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) im.data[(y * W + x) * 4 + 3] = px[((H - 1 - y) * W + x) * 4];
      g.putImageData(im, 0, 0); return pic;
    };
    const soft = (pic) => { const c = canvas(), g = c.getContext('2d'); g.filter = 'blur(1.6px)'; g.drawImage(pic, 0, 0); return c; };   // the nearest is a little out of focus
    // (each cut laps over the next layer, so the ground never opens between them as they slide)
    const [a, b] = shot.cuts, res = { far: [picture(a * 0.8), 0.78], mid: [cut(b * 0.8, a), 0.66], near: [soft(cut(near, b)), 0.6] };
    return Object.fromEntries(Object.entries(res).map(([k, [c, q]]) => [k, c.toDataURL('image/webp', q).split(',')[1]]));
  }, { shot, W, H });
  for (const [k, data] of Object.entries(files)) save(`${name}-${k}`, data);
  await page.close();
}

if (!only || only === 'jelly') {
  const { page } = await openGame(env, { viewport: { width: 640, height: 360 }, seed: 5, query: '?jungle=7' });
  save('jelly', await page.evaluate(async ({ frames, w, h }) => {
    const THREE = await import('three'), { buildCharacter, normalizeLook } = await import('/src/character.js'), R = window.APT.renderer; R.setAnimationLoop(null);
    const scene = new THREE.Scene(), jelly = buildCharacter(normalizeLook({}), 0.09), cam = new THREE.PerspectiveCamera(24, w / h, 0.001, 10);
    scene.add(new THREE.HemisphereLight('#b4dfed', '#254156', 1.6)); const rim = new THREE.DirectionalLight('#dffcf4', 3); rim.position.set(0.6, 1, 1); scene.add(rim, jelly.root); jelly.root.traverse((o) => { if (o.isSprite) o.visible = false; });   // (its halo is the card's own)
    jelly.root.rotation.set(-0.3, Math.PI + 0.5, 0);   // away from us, into the land
    const T = new THREE.WebGLRenderTarget(w * 2, h * 2, { type: THREE.HalfFloatType, samples: 4 }), px = new Uint16Array(w * h * 16), one = Object.assign(document.createElement('canvas'), { width: w * 2, height: h * 2 }), g = one.getContext('2d');
    const row = Object.assign(document.createElement('canvas'), { width: w * frames, height: h }), to = row.getContext('2d'), im = g.createImageData(w * 2, h * 2), half = THREE.DataUtils.fromHalfFloat;
    const pose = { speed: 0.3, walkSpeed: 0.5, grounded: false, vy: 0.12, swim: 0, vel: new THREE.Vector3(0.05, 0.16, -0.1) }, SUB = 4;
    const swim = (k) => { for (let i = 0; i < SUB; i++) { pose.swim = (pose.swim + 1 / (frames * SUB)) % 1; jelly.update(1.7 / (frames * SUB), pose); } };
    for (let i = 0; i < frames * 4; i++) swim();
    const box = new THREE.Box3().setFromObject(jelly.root), mid = box.getCenter(new THREE.Vector3()), tall = box.getSize(new THREE.Vector3()).y;
    cam.position.set(mid.x, mid.y - tall * 0.5, mid.z + tall * 3.1); cam.lookAt(mid);
    R.setClearColor(0, 0);
    for (let f = 0; f < frames; f++) {
      swim(); R.setRenderTarget(T); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(T, 0, 0, w * 2, h * 2, px); R.setRenderTarget(null);
      for (let y = 0; y < h * 2; y++) for (let x = 0; x < w * 2; x++) {
        const s = ((h * 2 - 1 - y) * w * 2 + x) * 4, o = (y * w * 2 + x) * 4, c = [0, 1, 2].map((j) => 1 - Math.exp(-1.3 * Math.max(0, half(px[s + j])))), a = Math.min(1, Math.max(half(px[s + 3]), ...c));
        c.forEach((v, j) => { im.data[o + j] = a > 0 ? 255 * Math.min(1, v / a) ** (1 / 2.2) : 0; }); im.data[o + 3] = 255 * a;
      }
      g.putImageData(im, 0, 0); to.drawImage(one, f * w, 0, w, h);
    }
    return row.toDataURL('image/webp', 0.85).split(',')[1];
  }, JELLY));
  await page.close();
}
await env.close();
process.exit(0);
