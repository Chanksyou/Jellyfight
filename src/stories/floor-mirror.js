// Stories: act 3's floor mirror (mirror.js): live on High and Medium only when it's worth it, static glass on Low.
import * as THREE from 'three';
import { G, act3, fresh, ok, spawn, near, story, tp } from './kit.js';

const FRONT = [1.08, 0.05, 10.55, Math.PI];   // the jelly a step in front of the glass, the camera behind it looking in
const frames = (n) => { const { GAME } = G(); for (let i = 0; i < n; i++) { GAME.step(1 / 60); GAME.render(); } };
async function onTier(q, fn) {
  const { gfx } = G(), was = gfx.choice;
  try { gfx.setQuality(q); await gfx.ready; return await fn(gfx.mirror); } finally { gfx.setQuality(was); await gfx.ready; }
}
// the readback stories read only the mirror's own picture: the screen drawn small (the runner draws theirs full) keeps them cheap
const small = () => { const { APT, gfx } = G(); APT.renderer.setPixelRatio(0.5); gfx.resize(); };
const draws = () => { G().GAME.render(); return G().gfx.frameInfo.calls; };

act3('floor-mirror-shows-the-jelly', {
  about: 'Close in front of act 3\'s floor mirror on Medium its glass shows a live reflection: the jelly is in it (hiding the jelly changes a good share of the picture\'s pixels).',
  readback: true,   // reads the mirror's picture back
  setup() { fresh({ elites: false }); tp(...FRONT); },
  play: () => onTier('medium', (M) => {
    const { APT, player } = G(), r = APT.renderer;
    small(); fresh({ elites: false }); tp(...FRONT);
    frames(20);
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
  about: 'Live, the floor mirror\'s picture is redrawn every frame on a desktop\'s High and every second frame on Medium (--mirror-every-medium); with more than --mirror-crowd bugs round it Medium holds its last picture.',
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

story('phone/floor-mirror-costs-less-on-high', {
  phone: true, act: 3,
  about: 'On a phone\'s High the live floor mirror is redrawn every second frame, as on Medium, into a --mirror-size-phone-high (512) picture with --mirror-msaa-phone-high (2) samples, not a desktop\'s 1024 with 4 every frame; and with more than --mirror-crowd bugs round it, it holds its last picture.',
  setup() { fresh({ elites: false }); tp(...FRONT); },
  play: () => onTier('high', (M) => {
    fresh({ elites: false }); tp(...FRONT); frames(30);
    const n0 = M.drawn; frames(20);
    const drawn = M.drawn - n0, { width, samples } = M.target, live = M.live.visible;
    for (let i = 0; i < M.crowd + 1; i++) spawn('beetle', near(-0.4 + i * 0.1, -0.3), { hp: 1e6, still: true });
    frames(4); const n1 = M.drawn; frames(10);
    const crowd = M.drawn - n1;
    return ok(live && drawn === 10 && width <= 512 && samples === 2 && crowd === 0, { live, drawn, width, samples, crowd });
  }),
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

act3('floor-mirror-reaches-4m-past-the-glass', {
  about: 'The floor mirror reflects up to --mirror-reach (4 m) of room past the glass, measured from the glass along each line of sight in it, not from the camera\'s image behind it: with the camera about 2 m from the glass, a bug 2.8 m out along that line (at the far side of the bedroom) shows in the picture.',
  readback: true,   // reads the mirror's picture back
  setup() { fresh({ elites: false }); tp(...FRONT); },
  play: () => onTier('medium', (M) => {
    const { APT, gfx } = G(), r = APT.renderer;
    small(); fresh({ elites: false, bubbles: false, lash: false }); tp(1.08, 0.05, 9.7, Math.PI); G().tpc.pitch = 0.3;   // the camera about 2 m from the glass, looking level at it
    frames(20);
    const glass = new THREE.Vector3(0, -0.4, 0).applyMatrix4(M.glass.matrixWorld), n = new THREE.Vector3(0, 0, 1).transformDirection(M.glass.matrixWorld);   // a spot low on the glass (its top is off screen here)
    const sight = glass.clone().sub(gfx.camera.position).normalize().reflect(n);   // the line of sight off it, into the room
    const read = () => { G().GAME.render(); G().GAME.render(); const t = M.target, a = new Uint16Array(t.width * t.height * 4); r.readRenderTargetPixels(t, 0, 0, t.width, t.height, a); return a; };   // (drawn, not stepped: nothing else moves)
    const shows = (dist) => {
      const e = spawn('dragonfly', glass.clone().addScaledVector(sight, dist), { hp: 1e6, still: true });
      frames(4);
      const a = read();
      e.root.visible = false;
      let b; try { b = read(); } finally { G().enemies.kill(e, true); }
      let changed = 0;
      for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) changed++;
      return changed;
    };
    const changed = shows(2.8), cam = +new THREE.Vector3().setFromMatrixPosition(M.glass.matrixWorld).distanceTo(gfx.camera.position).toFixed(2);
    return ok(M.live.visible && changed > 20, { changed, cam });
  }),
});

act3('floor-mirror-first-live-frames-draw-in-a-crowd', {
  about: 'Going live on Medium in a crowd (more than --mirror-crowd bugs near), the floor mirror still draws its first two pictures before it holds: the second has the bugs and furniture behind the camera, which the batches only keep from the frame after it went live.',
  setup() { fresh({ elites: false }); tp(...FRONT); },
  play: () => onTier('medium', (M) => {
    fresh({ elites: false }); tp(1.08, 0.05, 7.0, Math.PI); frames(40);
    const wasOff = M.k === 0;
    for (let i = 0; i < M.crowd + 1; i++) spawn('beetle', new THREE.Vector3(0.7 + i * 0.08, 0.05, 10.0), { hp: 1e6, still: true });   // round the mirror, before the jelly comes
    tp(...FRONT);
    const n0 = M.drawn; frames(10);
    const drawn = M.drawn - n0;
    return ok(wasOff && M.crowded() && M.live.visible && drawn === 2, { wasOff, crowded: M.crowded(), drawn });
  }),
});

act3('floor-mirror-cut-lies-past-the-bedroom', {
  about: 'The floor mirror\'s far cut never slices the bedroom: from close up, a metre back and two metres back, along every line of sight in the glass (a 5 by 5 grid) the first thing that line meets (wall, bed, vent, floor) is nearer than the cut, so nothing in the picture appears, vanishes or slides as the camera moves (Chan saw the vent and the far wall do that). The furniture left out of the picture, wholly past --mirror-reach, is all shown again for the room.',
  setup() { fresh({ elites: false }); tp(...FRONT); },
  play: () => onTier('high', (M) => {
    const { world, gfx } = G(), cam = M.cam, rev = gfx.camera.reversedDepth, n = new THREE.Vector3(), q = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector4();
    const P = M.glass.geometry.parameters, got = [];
    // how far along the line from `q` (on the glass) going `d` the mirror's picture is cut
    const cutAt = () => { for (let t = 0.05; t < 20; t += 0.05) { c.set(q.x + d.x * t, q.y + d.y * t, q.z + d.z * t, 1).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix); const z = c.z / c.w; if (rev ? z < 0 : z > 1) return t; } return 20; };
    for (const [z, pitch] of [[10.55, 0.6], [10.2, 0.45], [9.7, 0.3]]) {
      fresh({ elites: false, bubbles: false, lash: false }); tp(1.08, 0.05, z, Math.PI); G().tpc.pitch = pitch; frames(30);
      n.set(0, 0, 1).transformDirection(M.glass.matrixWorld);
      let lines = 0, cut = 0;
      for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) {
        q.set((i / 4 - 0.5) * P.width * 0.9, (j / 4 - 0.5) * P.height * 0.9, 0).applyMatrix4(M.glass.matrixWorld);
        d.copy(q).sub(gfx.camera.position).normalize().reflect(n);
        const hit = world.cast(q.clone().addScaledVector(d, 0.02), d, 15);
        if (!hit) continue;
        lines++;
        if (cutAt() < hit.distance + 0.02) cut++;
      }
      got.push({ z, live: M.live.visible, lines, cut });
    }
    const far = M.far?.length || 0, back = !!M.far?.some((o) => o.visible) && !M.hid.length;   // (each picture hides every one shown)
    return ok(got.every((g) => g.live && g.lines > 15 && !g.cut) && far > 50 && back, { got, far, back });
  }),
});

act3('floor-mirror-draws-only-what-the-glass-sees', {
  about: 'The floor mirror\'s picture leaves out the furniture the glass can\'t show: while it draws, each furniture batch culls its pieces to the mirror\'s own view (static-batch.js reveal), so a picture takes fewer draws than with every piece the camera sees, and the batches are back to the camera\'s own cull after it.',
  setup() { fresh({ elites: false }); tp(...FRONT); },
  play: () => onTier('high', (M) => {
    const { statics, APT, gfx } = G(), R = APT.renderer, info = R.info;
    fresh({ elites: false }); tp(...FRONT); frames(30);
    const picture = () => { info.autoReset = false; const c0 = info.render.calls; try { M.render(gfx.quality, gfx.camera); } finally { info.autoReset = true; } return info.render.calls - c0; };
    const culled = picture();
    const reveal = statics.reveal;
    statics.reveal = function (on) { reveal.call(this, on); if (on) for (const { batch } of this.batches) batch.perObjectFrustumCulled = false; };
    let all;
    try { all = picture(); } finally { delete statics.reveal; }
    const after = statics.batches.every(({ batch }) => !batch.perObjectFrustumCulled);
    return ok(M.live.visible && culled > 0 && culled < all && after, { culled, all, after });
  }),
});
