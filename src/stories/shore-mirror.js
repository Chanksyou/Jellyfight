// Stories for what the Paleshore's still water shows upside down (shore-mirror.js).
import * as THREE from 'three';
import { G, fresh, ok, step, story, stub, tp } from './kit.js';
import { rng } from '../jungle-land.js';
import { LIKENESS, mostly } from '../shore-mirror.js';

const shore = () => G().APT.jungle, W = 240, H = 136;

story('shore/nothing-is-mirrored-out-of-water', {
  about: 'Whatever is mirrored on the shore (trees, birds, crystals, coral, salt, Shellkin) shows only in brine that stands at the height it is mirrored at, or in the film on level ground that high: never on a hillside or in the air, and never nearer than that water, so nothing in front of it is drawn over. From forty places, many of them low down. Each coral is mirrored at the height most of the water about it stands at: that of the lagoon, or of a pool higher up in the reef.',
  shore: true, readback: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    const M = shore(), { land } = M, R = G().APT.renderer, caps = R.capabilities, random = rng(5), to = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType }), px = new Float32Array(W * H * 4), cam = new THREE.PerspectiveCamera(55, W / H, 0.05, 40), v = new THREE.Vector3(), out = {}; let lit = 0;
    tp(M.start.x, land.at(M.start.x, M.start.z) + 0.01, M.start.z, 0); [0, 1, 2].forEach((i) => M.wake(i)); M.awake.set(1, 1, 1);
    const first = M.parts[0], was = first.update; let view; stub(first, 'update', (dt, v) => { view = v; was.call(first, dt, v); }); step(20); G().GAME.render();
    const all = []; M.root.traverse((m) => { if (m.renderOrder === LIKENESS.renderOrder && m.material?.fragmentShader?.includes('float mirrored()')) all.push(m); });
    // the same shapes, saying where in the water each of their pixels is, the height it is mirrored at, and how far off it is drawn
    const probes = all.map((m) => { const p = m.material.clone(); p.uniforms = m.material.uniforms; p.blending = THREE.NoBlending; p.depthTest = p.depthWrite = false; p.fragmentShader = p.fragmentShader.replace(/}\s*$/, 'gl_FragColor = vec4(vGlass.x, vGlass.z, vUnder.w, gl_FragCoord.z + 2.0); }'); return p; });
    const wood = M.parts.find((p) => p.trees && p.deep), at = [...land.places, ...land.tops, ...wood.trees].map((p) => [p.x, p.z]), near = (x, z, y) => [[0, 0], [0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]].some(([a, b]) => Math.abs(land.level(x + a, z + b) - y) < 0.02 || Math.abs(land.at(x + a, z + b) - y) < 0.035 && level(x, z)), level = (x, z) => Math.hypot(land.at(x + 0.05, z) - land.at(x - 0.05, z), land.at(x, z + 0.05) - land.at(x, z - 0.05)) < 0.045;
    for (let q = 0; q < 40; q++) {
      const [x, z] = at[q % at.length], a = random() * 6.28, d = 0.7 + 1.3 * random(), ex = Math.max(-3.4, Math.min(3.4, x + d * Math.cos(a))), ez = Math.max(-3.4, Math.min(3.4, z + d * Math.sin(a)));
      cam.position.set(ex, Math.max(land.at(ex, ez), land.level(ex, ez)) + 0.08 + 0.5 * random() ** 2, ez); cam.lookAt(x, land.at(x, z) + 0.05, z); cam.updateMatrixWorld(); for (const p of M.parts) p.update?.(0, { ...view, camera: cam });
      all.forEach((m, i) => {
        if (!m.visible) return; const own = m.material; m.material = probes[i]; R.setRenderTarget(to); R.setClearColor(0, 0); R.clear(); R.render(m, cam); m.material = own; R.readRenderTargetPixels(to, 0, 0, W, H, px); const P = cam.projectionMatrix.elements;
        for (let k = 0; k < W * H; k++) if (px[k * 4 + 3] > 1) {
          const gx = px[k * 4], gz = px[k * 4 + 1], y = px[k * 4 + 2], f = px[k * 4 + 3] - 2, ndc = caps.reversedDepthBuffer ? f : f * 2 - 1, far = P[14] / (ndc + P[10]), is = -v.set(gx, y, gz).applyMatrix4(cam.matrixWorldInverse).z, low = 0.006 / Math.max(0.01, cam.position.y - y); lit++;      // (`low`: it is drawn 3 to 5 mm over the water, which from close down to it is some way nearer)
          const o = out[m.name] ||= { n: 0, dry: 0, over: 0 }; o.n++; if (!near(gx, gz, y)) { o.dry++; o.at ||= [+gx.toFixed(2), +y.toFixed(3), +gz.toFixed(2), q]; } if (!caps.logarithmicDepthBuffer && far < is * (1 - low) - 0.02) { o.over++; o.how ||= [+far.toFixed(2), +is.toFixed(2), q]; }
        }
      });
    }
    R.setRenderTarget(null); to.dispose(); probes.forEach((p) => p.dispose());
    const low = 0.08, tide = mostly({ level: (x, z) => (x > 3 ? -9 : x > 2 ? 0.21 : low) }, Array.from({ length: 50 }, (_, i) => [i / 10, 0]));
    const reef = M.parts.find((p) => p.name === 'reef'), own = reef.items.filter((i) => i.wet && Math.abs(i.tide - reef.tide) > 0.01), stands = reef.items.every((i) => i.tide === reef.tide || [...Array(121).keys()].some((k) => Math.abs(land.level(i.x + (k % 11 - 5) * 0.05, i.z + ((k / 11 | 0) - 5) * 0.05) - i.tide) < 1e-6));
    // (a pixel or two may lie half over the edge of the water, or at the very edge of a triangle, where its depth is a guess)
    return ok(all.length >= 6 && lit > 2000 && tide === low && own.length > 0 && stands && out['reef in the brine']?.n > 300 && Object.values(out).every((o) => o.dry <= Math.max(2, o.n * 0.002) && o.over <= o.n * 0.002), { kinds: all.length, lit, tide, own: own.length, stands, out });
  },
});
