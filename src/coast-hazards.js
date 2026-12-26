// The Morrowstrand's three natural hazards: the long wave (coast-wave.js), the sand that slips off a crest (coast-slip.js) and the sand that sinks (coast-sinks.js).
//
// None of them is a Warning: nothing here has an outline, fills up or glows in a hot colour. Each shows itself for a while before it hurts, each hurts the bugs as well, and
// none ever reaches a trail, the start or a high ground.
import { Sinks } from './coast-sinks.js';
import { Slip } from './coast-slip.js';
import { LongWave } from './coast-wave.js';

export function buildHazards(ctx) {
  const wave = new LongWave(ctx), slip = new Slip(ctx), sinks = new Sinks(ctx), all = [wave, slip, sinks]; let held = false;
  return {
    wave, slip, sinks, all, get held() { return held; },
    tick(run, dt) { if (held) return; if (run.phase !== 'explore') { for (const h of all) h.end(); return; } for (const h of all) h.tick(run, dt); },      // (once the Boss is up they are over)
    update(dt, view) { for (const h of all) h.update?.(dt, view); },
    sleep() { for (const h of all) h.sleep(); },
    reset() { for (const h of all) h.reset?.(); },
    shade(q, px, m) { for (const h of all) h.shade?.(q, px, m); },
    // true: they stay away (stories about other things: kit.js `fresh`)
    hold(on) { held = on; for (const h of all) h.sleep(); },
  };
}
