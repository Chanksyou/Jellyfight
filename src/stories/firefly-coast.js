// Story: a Firefly's pool on open hills (coast number 7). After the other coast stories in src/stories.js: coast/the-scenery-sits-back-from-a-fight
// compares pictures, and passes only while no fight has been stepped on its page before it.
import { G, fresh, near, ok, step, story } from './kit.js';
import { pools, throwAt } from './firefly.js';

story('coast/firefly-pools-show-on-land-and-on-what-lies-on-it', {
  coast: true, readback: true,
  about: 'On open hills a Firefly\'s pool is drawn wherever it can burn you: lying on the sand, and whole and flat on a trunk or a stone standing out of it.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); step(2); },
  play() {
    const { APT, batcher, gfx } = G(), gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, land = APT.jungle.land;
    const shot = () => { batcher.sync(); gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const shown = (over) => {
      const to = near(0, 0.1); to.y = land.at(to.x, to.z) + over;
      pools().clear(); throwAt(to); step(120); const D = pools().pools[0];
      const on = shot(); D.m.visible = false; const off = shot(); D.m.visible = true;
      let n = 0; for (let i = 0; i < on.length; i += 4) if (Math.abs(on[i] - off[i]) + Math.abs(on[i + 1] - off[i + 1]) + Math.abs(on[i + 2] - off[i + 2]) > 60) n++;
      return +(n / (w * h)).toFixed(4);
    };
    const sand = shown(0), trunk = shown(0.07);
    pools().clear();
    return ok(sand > 0.005 && trunk > sand * 0.5, { sand, trunk });
  },
});
