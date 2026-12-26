// The "Where will you wake?" cards' pictures (src/world-pick.js): each world photographed in the real game from one
// spot, as a colour picture and a depth picture (white near .. black far: nearest distance / distance), so the card's
// shader can move through it. Retake them when the living room or the jungle's clearing changes much.
//
//   node tools/world-plates.mjs                 both worlds, into assets/ui/worlds
//   node tools/world-plates.mjs --only=wild     one (apartment | wild)
//   node tools/world-plates.mjs --gpu           on this computer's graphics chip (seconds, not minutes)
//
// Prints each camera's numbers: they are VIEWS in src/world-pick.js too, and must match.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { start, openGame, ROOT } from '../tests/lib.mjs';

const args = process.argv.slice(2), only = args.find((a) => a.startsWith('--only='))?.slice(7);
const out = path.join(ROOT, 'assets/ui/worlds'), W = 1200, H = 900;
// at, to: the camera (m); fov: degrees, up and down; near: the nearest thing in the picture (m)
const SHOTS = {
  apartment: { query: '', at: [3.36, 0.07, 3.3], to: [2.0, 0.47, 1.6], fov: 60, near: 0.14 },
  wild: { query: '?jungle=7', at: [-1.1, 0.2, 1.0], to: [0, 0.35, 0], fov: 50, near: 0.3 },
};
fs.mkdirSync(out, { recursive: true });
const env = await start();
if (args.includes('--gpu')) {
  await env.browser.close();
  env.browser = await createRequire(path.join(ROOT, 'tests/lib.mjs'))('playwright').chromium.launch({ args: ['--use-angle=default', '--enable-gpu', '--ignore-gpu-blocklist'] });
}
for (const [name, shot] of Object.entries(SHOTS)) {
  if (only && only !== name) continue;
  const { page } = await openGame(env, { viewport: { width: W, height: H }, seed: 5, query: shot.query });
  const files = await page.evaluate(async ({ shot, W, H, wild }) => {
    const THREE = await import('three'), { APT, gfx, player, run } = { APT: window.APT, gfx: window.gfx, player: window.player || window.run.player, run: window.run };
    const R = APT.renderer, cam = APT.camera;
    R.setAnimationLoop(null); document.getElementById('g-over').hidden = true;
    const bag = document.createElement('canvas'), g = bag.getContext('2d');
    const file = (w, h, from, q, soft = 0) => { bag.width = w; bag.height = h; g.filter = soft ? `blur(${soft}px)` : 'none'; g.drawImage(from, 0, 0, w, h); return bag.toDataURL('image/webp', q).split(',')[1]; };
    const { fresh, step } = await import('/src/stories/kit.js');
    if (!wild) { fresh({ elites: false }); step(90); }   // (the jungle as its title shows it: in play its vines hang into this view)
    player.avatar.root.visible = false;
    gfx.setQuality('medium');   // (no far blur: the card's own depth does that)
    gfx.setRatio?.(1);
    cam.layers.set(0); cam.clearViewOffset(); cam.fov = shot.fov; cam.position.set(...shot.at); cam.lookAt(...shot.to); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    for (let i = 0; i < 3; i++) gfx.render();
    const color = file(W, H, R.domElement, 0.86);
    // depth, from the room drawn once more into a buffer that keeps it: every shader moves its own points, so an override material would miss them
    const T = new THREE.WebGLRenderTarget(W, H, { depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) });
    R.setRenderTarget(T); R.clear(); R.render(APT.scene, cam);
    const small = new THREE.WebGLRenderTarget(W / 2, H / 2), mat = new THREE.ShaderMaterial({ depthTest: false,
      uniforms: { d: { value: T.depthTexture }, inv: { value: cam.projectionMatrixInverse }, near: { value: shot.near }, bell: { value: new THREE.Vector4() }, bellAt: { value: 0 } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 v; uniform sampler2D d; uniform mat4 inv; uniform float near, bellAt; uniform vec4 bell;
        void main() { float z = texture2D(d, v).x; vec4 p = inv * vec4(v * 2.0 - 1.0, ${R.capabilities.reversedDepthBuffer ? 'z' : 'z * 2.0 - 1.0'}, 1.0); float k = clamp(near / max(near, -p.z / p.w), 0.0, 1.0);
          if (bellAt > 0.0) { vec2 q = (v - bell.xy) / bell.zw; if (q.y > 0.0) k = max(k, near / bellAt * (1.0 - smoothstep(0.97, 1.03, length(q)))); }   // the Elderbell is only light: it leaves no depth of its own
          gl_FragColor = vec4(vec3(k), 1.0); }` });
    if (wild) {   // where its bell stands in the picture (jungle-elder.js BASE, TALL, WIDE)
      const E = APT.jungle.elder.y, at = (x, y, z) => new THREE.Vector3(x, y, z).project(cam).multiplyScalar(0.5).addScalar(0.5), side = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(0.37);
      const rim = at(0, E + 0.2, 0), top = at(0, E + 0.45, 0), edge = at(side.x, E + 0.2, side.z);
      mat.uniforms.bell.value.set(rim.x, rim.y, edge.x - rim.x, top.y - rim.y); mat.uniforms.bellAt.value = new THREE.Vector3(0, E + 0.3, 0).applyMatrix4(cam.matrixWorldInverse).z * -1;
    }
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), S = new THREE.Scene(); quad.frustumCulled = false; S.add(quad);
    R.setRenderTarget(small); R.render(S, new THREE.OrthographicCamera());
    const px = new Uint8Array(W * H); R.readRenderTargetPixels(small, 0, 0, W / 2, H / 2, px); R.setRenderTarget(null);
    const pic = document.createElement('canvas'); pic.width = W / 2; pic.height = H / 2;
    const c = pic.getContext('2d'), im = c.createImageData(W / 2, H / 2); let most = 0;
    for (let y = 0; y < H / 2; y++) for (let x = 0; x < W / 2; x++) { const a = ((H / 2 - 1 - y) * W / 2 + x) * 4, b = (y * W / 2 + x) * 4; im.data[b] = im.data[b + 1] = im.data[b + 2] = px[a]; most = Math.max(most, px[a]); im.data[b + 3] = 255; }
    c.putImageData(im, 0, 0);
    const res = { color, depth: file(W / 2, H / 2, pic, 0.92, 1.5), said: { bell: mat.uniforms.bell.value.toArray().map((v) => +v.toFixed(3)), bellAt: +mat.uniforms.bellAt.value.toFixed(3), nearest: most } };
    if (!wild) {   // and the ladybug that walks across the floor, side on, on nothing
      const { buildLadybug } = await import('/src/critters.js'), L = buildLadybug(), s2 = new THREE.Scene(), root = L.root || L.body || L;
      s2.environment = APT.scene.environment; s2.environmentIntensity = 0.5; s2.add(new THREE.HemisphereLight('#ffe2c4', '#50303a', 2.2)); const k = new THREE.DirectionalLight('#ffd9a8', 3); k.position.set(1, 2, 2); s2.add(k, root);
      root.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(root), m = box.getCenter(new THREE.Vector3()), r = box.getSize(new THREE.Vector3()).length() / 2;
      const c2 = new THREE.PerspectiveCamera(20, 1, r * 0.1, r * 40); c2.position.set(m.x + r * 5.4, m.y + r * 1.5, m.z + r * 1.6); c2.lookAt(m);
      const B = new THREE.WebGLRenderTarget(256, 256, { samples: 4 }), was = R.getClearAlpha(); B.texture.colorSpace = THREE.SRGBColorSpace;
      R.setRenderTarget(B); R.setClearColor(0, 0); R.clear(); R.render(s2, c2);
      const q = new Uint8Array(256 * 256 * 4); R.readRenderTargetPixels(B, 0, 0, 256, 256, q); R.setRenderTarget(null); R.setClearAlpha(was);
      pic.width = pic.height = 256; const i2 = c.createImageData(256, 256);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const a = ((255 - y) * 256 + x) * 4, b = (y * 256 + x) * 4, al = q[a + 3] / 255; for (let j = 0; j < 3; j++) i2.data[b + j] = al ? Math.min(255, q[a + j] / al) : 0; i2.data[b + 3] = q[a + 3]; }
      c.putImageData(i2, 0, 0); res.bug = file(256, 256, pic, 0.9);
    }
    return res;
  }, { shot, W, H, wild: name === 'wild' });
  for (const [k, end] of [['color', ''], ['depth', '-depth'], ['bug', '-bug']]) if (files[k]) { const f = path.join(out, `${name}${end}.webp`); fs.writeFileSync(f, Buffer.from(files[k], 'base64')); console.log(path.relative(ROOT, f), fs.statSync(f).size); }
  console.log(name, JSON.stringify({ ...shot, ...files.said }));
  await page.close();
}
await env.close();
process.exit(0);
