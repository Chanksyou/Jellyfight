// Stories: the set dressing's detailed stand-ins (src/set-dressing.js): they take the room's shading like the baked
// pieces, and act 3's bedroom pieces are detailed, solid where they stand, within a phone's budget.
import * as THREE from 'three';
import { G, V, fresh, ok, story } from './kit.js';
import { DRESSED } from '../set-dressing.js';

const standIns = () => G().APT.scene.children.filter((o) => DRESSED.includes(o.name));
const tris = (o) => { let n = 0, draws = 0; o.traverse((m) => { if (m.isMesh) { draws++; n += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3; } }); return { n, draws }; };

story('dressing/stand-ins-take-the-room-shading', {
  about: 'Every detailed stand-in (the TV, the candles, the nightstand...) is shaded like the furniture round it: baked corner shadows, baked light, fine grain and mist. The TV screen keeps its own screensaver shader.',
  setup() { fresh({ elites: false }); },
  play() {
    const { APT } = G(), app = APT.root.getObjectByName('Apartment') || APT.root;
    let patch = null;
    app.traverse((m) => { if (!patch && m.isMesh && m.material.isMeshStandardMaterial && m.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) patch = m.material.onBeforeCompile; });
    const missed = [], own = [];
    for (const g of standIns()) g.traverse((m) => {
      if (!m.isMesh || !m.material.isMeshStandardMaterial) return;
      if (m.material.userData.ownShader) own.push(m.name);
      else if (m.material.onBeforeCompile !== patch) missed.push(g.name);
    });
    return ok(!!patch && standIns().length > 0 && missed.length === 0 && own.includes('TV screen'), { standIns: standIns().length, missed, own });
  },
});

story('dressing/bedroom-pieces-are-detailed', {
  about: "Act 3's changing dresser and vanity chair are detailed stand-ins in place of the baked boxes, each at most 3,000 triangles in 2 draws; the jelly can stand on the changing pad; the diaper pail corner, deleted in the layout, gets no stand-in and the floor where its bag stood is clear.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G(), app = APT.root.getObjectByName('Apartment') || APT.root, out = {};
    let good = true;
    for (const name of ['Dresser_and_changing_station', 'Vanity_chair']) {
      const baked = app.children.find((o) => o.name === name), made = standIns().find((o) => o.name === name);
      const t = made ? tris(made) : { n: 0, draws: 0 };
      out[name] = t;
      good &&= !!baked && !baked.visible && !!made && t.n > 0 && t.n <= 3000 && t.draws <= 2;
    }
    const pad = run.world.cast(V(-0.59, 1.4, 8.37), V(0, -1, 0), 1)?.point.y ?? -1;   // the middle of the changing pad
    const bag = run.world.cast(V(0.49, 0.5, 8.31), V(0, -1, 0), 1)?.point.y ?? -1;    // where the bag stood: the floor now
    out.pad = +pad.toFixed(3); out.bag = +bag.toFixed(3);
    out.pail = standIns().filter((o) => o.name === 'Diaper_pail').length;
    return ok(good && out.pail === 0 && pad > 1.12 && pad < 1.16 && bag < 0.01, out);
  },
});
