// Stories: the marks the jelly leaves where it lands (src/floor-marks.js). Helpers are in ./kit.js.
import * as THREE from 'three';
import { G, V, fresh, ok, step, story, tp } from './kit.js';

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
