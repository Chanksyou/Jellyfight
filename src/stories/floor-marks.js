// Stories: the marks the jelly leaves where it lands (src/floor-marks.js). Helpers are in ./kit.js.
import * as THREE from 'three';
import { G, V, fresh, ok, step, story, tp } from './kit.js';
import { ground, groundMaterial } from '../ground-look.js';

// a slab 0.3 m up with its edge at z = 0.3, in the open room, and the jelly landing 2 cm in from that edge
story('floor-marks/landing-splash-stays-on-the-surface', {
  about: 'The splash where the jelly lands on a table top shrinks to fit the top, so none of it hangs in the air past the edge; on open floor it stays full size.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); step(30); },
  play() {
    const { world, player, fx, run, enemies } = G(), scene = enemies.scene, at = player.position.clone();
    const slab = new THREE.Mesh(new THREE.BoxGeometry(1, 0.1, 1), new THREE.MeshBasicMaterial());
    slab.position.set(at.x, 0.25, at.z - 0.5 + 0.02); slab.updateMatrixWorld(true);   // top at 0.3, edge 2 cm ahead of the jelly in +z
    scene.add(slab); world.addCollider(slab, false);
    const reach = () => { const s = fx.splats.filter((x) => x.alive).at(-1); return s ? s.r * 1.25 : 0; };
    try {
      for (const x of fx.splats) { x.alive = false; x.m.visible = false; }
      world.focus(at, 1); world._focusAge = Infinity; player.position.set(at.x, 0.3, at.z); player.groundMesh = slab;
      run.player.onLand(0.25);
      const onSlab = reach();
      for (const x of fx.splats) { x.alive = false; x.m.visible = false; }
      tp(at.x - 0.6, 0.05, at.z - 1.5); step(30);   // open floor away from the slab (the world follows the jelly)
      const f = player.position.y;
      run.player.onLand(0.25);
      const onFloor = reach();
      return ok(onFloor > 0 && onSlab <= 0.04 && onSlab < onFloor * 0.7, { onSlab: +onSlab.toFixed(3), onFloor: +onFloor.toFixed(3) });
    } finally { scene.remove(slab); slab.visible = false; }
  },
});

story('floor-marks/a-landing-wets-the-ground', {
  jungle: true,
  about: 'In the new world a landing leaves a wet mark that lies on the ground and dries away; on something that stands there it is laid over it and ends at its edge; into water it leaves none; on the floor of the Hollow it always does. It is never the grey splat, a small step leaves nothing, and hopping on and on keeps only a few.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { APT, run, player, fx, enemies, world } = G(), L = fx.landing, C = enemies.crawl, wet = APT.jungle.ripples, P = player.position, out = {};
    const find = (good) => { for (let x = -2.4; x < 2.4; x += 0.05) for (let z = -2.4; z < 2.4; z += 0.05) if (good(x, z)) return V(x, C.at(x, z), z); return null; };
    const near = (x, z) => { let m = 0; for (let k = 0; k < 8; k++) m = Math.max(m, Math.abs(C.at(x + Math.cos(k * 0.785) * 0.08, z + Math.sin(k * 0.785) * 0.08) - C.at(x, z))); return m; };
    const dry = find((x, z) => !wet.wetAt(x, z) && C.rise(x, z) < 0.001 && C.land(x, z) > 0.02 && near(x, z) < 0.02), pool = find((x, z) => wet.wetAt(x, z));
    const drop = (at, d = 0.25) => { fx.clear(); P.copy(at); run.player.onLand(d); };
    drop(dry, 0.02); out.step = L.marks.length;
    drop(dry); const m = L.marks[0]?.m; out.dry = L.marks.length; out.off = m ? +Math.abs(m.position.y - C.land(dry.x, dry.z)).toFixed(4) : 9; out.splats = fx.splats.filter((s) => s.alive).length; out.drops = L.drops.filter((d) => d.m.visible).length;
    for (let i = 0; i < 20; i++) run.player.onLand(0.25); out.many = L.marks.length;
    for (let i = 0; i < 60 * (L.secs + 0.2); i++) L.update(1 / 60); out.left = L.marks.length + [...L.stones, ...L.drops].filter((d) => d.m.visible).length;
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), new THREE.MeshBasicMaterial()); slab.position.copy(dry).add(V(0, 0.05, 0.13)); slab.updateMatrixWorld(true);   // 2 cm in from its edge
    enemies.scene.add(slab); world.addCollider(slab, false);
    try {
      world.focus(dry, 1); world._focusAge = Infinity; drop(dry.clone().setY(dry.y + 0.1)); const s = L.stones.find((x) => x.m.visible)?.m; out.stone = !!s && !L.marks.length;
      if (s) { const A = s.geometry.attributes.position; let far = -9, off = 0; for (let i = 0; i < A.count; i++) { far = Math.max(far, -A.getZ(i) * s.scale.x); off = Math.max(off, Math.abs(s.position.y + A.getY(i) * s.scale.x - dry.y - 0.1)); } out.past = +far.toFixed(3); out.up = +off.toFixed(4); }
    } finally { enemies.scene.remove(slab); slab.visible = false; }
    drop(pool); out.pool = L.marks.length;
    const H = APT.jungle.hollow, c = H.center, wetThere = []; for (let x = -0.8; x <= 0.8; x += 0.1) for (let z = -0.8; z <= 0.8; z += 0.1) if (wet.wetAt(c.x + x, c.z + z)) wetThere.push([c.x + x, c.z + z]);   // where the land's water, asked off its map, says there is some
    out.hollow = wetThere.length; if (out.hollow) { const [x, z] = wetThere[out.hollow >> 1]; drop(V(x, H.at(x, z), z)); out.inHollow = L.stones.filter((s) => s.m.visible).length; } fx.clear();
    return ok(out.step === 0 && out.dry === 1 && out.off < 0.004 && !out.splats && out.drops > 5 && out.many > 1 && out.many <= 6 && !out.left && out.stone && out.past < 0.025 && out.up < 0.004 && !out.pool && (!out.hollow || out.inHollow === 1), out);
  },
});

story('floor-marks/what-lies-on-the-ground-keeps-to-its-shape', {
  readback: true,
  about: 'What an attack leaves on the ground is drawn only inside the shape it is given, turned the way it was laid: half a circle shows half of what a whole one does, on the side it faces.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); step(30); },
  play() {
    const { APT, enemies, player, batcher, gfx } = G(), renderer = APT.renderer, gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const look = 'vec4 look(vec2 p, vec2 q, float into, float heat, float t) { return vec4(vTint, 1.0); }', at = player.position.clone().setZ(player.position.z - 0.12);
    const shot = () => { batcher.sync(); gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const off = shot(), shown = (reach, yaw) => {   // how much of the picture it covers, and the middle of that, left to right
      const kind = ground(enemies.scene, 'story ' + reach, () => groundMaterial({ look, reach })), m = kind.lay(at, 0.05, yaw); m.userData.color.set(4, 0, 4); m.userData.opacity = 1;
      const on = shot(); kind.lift(m); let n = 0, x = 0;
      for (let i = 0; i < on.length; i += 4) if (Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]) > 90) { n++; x += (i / 4) % w; }
      return { n, x: x / n };
    };
    const round = shown('1.0 - length(p)', 0), half = 'min(1.0 - length(p), p.x)', a = shown(half, 0), b = shown(half, Math.PI), part = a.n / round.n;
    const broken = renderer.info.programs.filter((p) => p.diagnostics && !p.diagnostics.runnable).length;
    return ok(round.n > 200 && part > 0.35 && part < 0.62 && (a.x - round.x) * (b.x - round.x) < 0 && !broken, { round, a, b, part: +part.toFixed(2), broken });
  },
});
