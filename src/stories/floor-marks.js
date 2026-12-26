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
