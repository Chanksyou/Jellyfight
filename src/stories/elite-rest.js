// Stories: a new world Elite asleep, far off and out of sight, has its body left as it was (elites.js unseen), and is itself again
// once the camera may see it or the jelly comes near. Shared helpers are in ./kit.js.
import { G, fresh, ok, step, story, stub, tp } from './kit.js';

for (const world of ['jungle', 'mire', 'shore', 'coast']) story(`${world}/sleeping-elites-rest-out-of-sight`, {
  about: 'An Elite asleep across the land, where the camera does not see it, is not bent frame by frame. Once the camera turns to it, or you walk up to it, its body is drawn where it is.',
  [world]: true,
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const { run, player } = G(), E = run.elites, cam = E.camera, out = {}, bad = [];
    for (const e of E.list) {
      const B = e.brain, M = B.model; let drawn = 0; const real = M.update; stub(M, 'update', function (dt) { drawn++; return real.call(this, dt); });
      const near = () => Math.hypot(M.chest.x - e.base.x, M.chest.z - e.base.z) < 0.35;
      // the jelly 4 m off, toward the middle of the land, and the camera looking straight away from the Elite
      const k = 1 - 4 / Math.hypot(e.base.x, e.base.z); tp(e.base.x * k, (G().APT.jungle.land.at(e.base.x * k, e.base.z * k)) + 0.01, e.base.z * k); step(2);
      const look = (way) => { const P = player.position; cam.position.set(P.x, P.y + 0.3, P.z); cam.lookAt(P.x + (e.base.x - P.x) * way, P.y + 0.3, P.z + (e.base.z - P.z) * way); cam.updateMatrixWorld(); };
      const turn = (way, n) => { drawn = 0; for (let i = 0; i < n; i++) { look(way); E.update(1 / 60, player, run.cfg); } return drawn; };
      const away = turn(-1, 60), seen = turn(1, 60), there = near();
      look(-1); tp(e.base.x * (1 - 2 / Math.hypot(e.base.x, e.base.z)), e.base.y + 0.01, e.base.z * (1 - 2 / Math.hypot(e.base.x, e.base.z))); const close = turn(-1, 10), here = near();
      out[e.kind] = { far: +B.far.toFixed(2), away, seen, there, close, here };
      if (away || seen < 10 || !there || !close || !here) bad.push(e.kind);
    }
    return ok(E.list.length === 3 && !bad.length, { bad, ...out });
  },
});
