// Stories: act 3's floor mirror (mirror.js): live on High and Medium only when it's worth it, static glass on Low.
import * as THREE from 'three';
import { G, act3, fresh, ok, spawn, near, tp } from './kit.js';

const FRONT = [1.08, 0.05, 10.55, Math.PI];   // the jelly a step in front of the glass, the camera behind it looking in
const frames = (n) => { const { GAME } = G(); for (let i = 0; i < n; i++) { GAME.step(1 / 60); GAME.render(); } };
async function onTier(q, fn) {
  const { gfx } = G(), was = gfx.choice;
  try { gfx.setQuality(q); await gfx.ready; return await fn(gfx.mirror); } finally { gfx.setQuality(was); await gfx.ready; }
}
const draws = () => { G().GAME.render(); return G().gfx.frameInfo.calls; };

act3('floor-mirror-shows-the-jelly', {
  about: 'Close in front of act 3\'s floor mirror on Medium its glass shows a live reflection: the jelly is in it (hiding the jelly changes a good share of the picture\'s pixels).',
  readback: true,   // reads the mirror's picture back
  setup() { fresh({ elites: false }); tp(...FRONT); },
  play: () => onTier('medium', (M) => {
    const { APT, player } = G(), r = APT.renderer;
    fresh({ elites: false }); tp(...FRONT);
    frames(30);
    const read = () => { frames(2); const t = M.target, a = new Uint16Array(t.width * t.height * 4); r.readRenderTargetPixels(t, 0, 0, t.width, t.height, a); return a; };
    const a = read();
    player.mesh.visible = false;
    let b; try { b = read(); } finally { player.mesh.visible = true; }
    let changed = 0;
    for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) changed++;
    const share = changed / (a.length / 4);
    return ok(M.k === 1 && M.live.visible && share > 0.005, { k: M.k, share: +share.toFixed(4) });
  }),
});

act3('floor-mirror-off-when-far-or-turned-away', {
  about: 'The floor mirror costs nothing when the camera is far from it or it is off screen: the frame draws as many things as with no mirror at all, and its picture isn\'t redrawn.',
  setup() { fresh({ elites: false }); },
  play: () => onTier('high', (M) => {
    const { gfx } = G(), got = {};
    for (const [name, at] of [['far', [1.08, 0.05, 7.0, Math.PI]], ['turned away', [1.08, 0.05, 9.6, 0]]]) {
      fresh({ elites: false }); tp(...at); frames(40);
      const n0 = M.drawn, on = draws(), drawn = M.drawn - n0;
      gfx.mirror = null; const off = draws(); gfx.mirror = M;
      got[name] = { on, off, drawn, live: M.live.visible };
    }
    return ok(Object.values(got).every((g) => g.on === g.off && !g.drawn && !g.live), got);
  }),
});

act3('floor-mirror-static-on-low', {
  about: 'On Low graphics the floor mirror is its tinted glass alone, even close in front of it: no picture, no reflection drawn, and no shader built for it.',
  setup() { fresh({ elites: false }); tp(...FRONT); },
  play: () => onTier('low', (M) => {
    const { APT } = G(), before = APT.renderer.info.programs.length;
    fresh({ elites: false }); tp(...FRONT);
    const n0 = M.drawn; frames(30);
    return ok(!M.target && !M.live.visible && M.drawn === n0 && APT.renderer.info.programs.length === before, { target: !!M.target, live: M.live.visible, drawn: M.drawn - n0, built: APT.renderer.info.programs.length - before });
  }),
});

act3('floor-mirror-medium-every-second-frame', {
  about: 'Live, the floor mirror\'s picture is redrawn every frame on High and every second frame on Medium (--mirror-every-medium); with more than --mirror-crowd bugs round it Medium holds its last picture.',
  setup() { fresh({ elites: false }); tp(...FRONT); },
  async play() {
    const count = (M) => { fresh({ elites: false }); tp(...FRONT); frames(30); const n0 = M.drawn; frames(20); return M.drawn - n0; };
    const high = await onTier('high', count), medium = await onTier('medium', count);
    const crowd = await onTier('medium', (M) => {
      fresh({ elites: false }); tp(...FRONT);
      for (let i = 0; i < M.crowd + 1; i++) spawn('beetle', near(-0.4 + i * 0.1, -0.3), { hp: 1e6, still: true });
      frames(30); const n0 = M.drawn; frames(20); return M.drawn - n0;
    });
    return ok(high === 20 && medium === 10 && crowd === 0, { high, medium, crowd });
  },
});

act3('floor-mirror-keeps-the-room-behind-the-camera', {
  about: 'While the floor mirror is live, the furniture it sees behind the camera is drawn in its picture: every batched piece within --mirror-reach of the glass and out of the camera\'s view is kept for the mirror (static-batch.js keep), and only the mirror\'s picture draws it.',
  setup() { fresh({ elites: false }); tp(...FRONT); },
  play: () => onTier('high', (M) => {
    const { statics, gfx } = G(), camera = gfx.camera;
    fresh({ elites: false }); tp(...FRONT); frames(30);
    const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const kept = new Set(statics.kept.filter((x, i) => i % 2));
    let behind = 0, missing = 0, shownInPlay = 0;
    for (const { batch, pieces } of statics.batches) for (const p of pieces) {
      if (!p.inBatch || !p.sphere || f.intersectsSphere(p.sphere) || !M.keepSphere.intersectsSphere(p.sphere)) continue;
      behind++;
      if (!kept.has(p) && !p.inView) missing++;
      if (kept.has(p) && batch.getVisibleAt(p.id)) shownInPlay++;
    }
    return ok(M.live.visible && behind > 0 && missing === 0 && shownInPlay === 0, { behind, missing, shownInPlay });
  }),
});
