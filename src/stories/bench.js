// Stories: the phone bench (src/bench.js, index.html?bench). It plays this act's moments in real frames,
// replays the busiest once per switch and ends on a results card, and leaves the game as it found it.
// Here each moment is cut to a fraction of a second: these prove the bench works, not how fast anything is.
import * as THREE from 'three';
import { G, offs, ok, story, fresh, step } from './kit.js';
import { runBench, showResults, sendable } from '../bench.js';
import { MOMENTS, PAGES, pageFor } from '../bench-moments.js';
import { EXPERIMENTS, readExperiments, experimentQuery } from '../experiments.js';
import { LOOK } from '../look.js';
import { DRAWN } from '../pacing.js';
import { loadN8AO, Graphics } from '../graphics.js';
import { act2 } from './kit.js';

const SHORT = { settle: 0.05, secs: 0.25, headroom: false };

story('bench/runs-to-its-results', {
  phone: true, readback: true,   // played first: it times real frames, and a page's queued software drawing (a vent ride's, say) stalls them for seconds
  about: 'The phone bench plays act 1\'s quiet room, crowd and Vacuum fight in real frames, then the crowd again with bloom off, pixel ratio 1.0, lamps off, AO off and on Low, and ends on a results card with a row for each and the results ready to copy.',
  setup() {},
  async play() {
    const res = await runBench(SHORT);
    const el = showResults(res);
    offs.push(() => el.remove());
    const measured = res.moments.filter((m) => !m.skipped);
    const sane = measured.every((m) => m.frames > 0 && m.ms > 0 && m.stepMs >= 0 && m.renderMs > 0 && m.draws > 0 && m.tris > 0);
    const names = res.moments.map((m) => m.name);
    const want = [...Object.keys(MOMENTS.act1), ...['bloom off', 'pixel ratio 1.0', 'lamps off', 'AO off', 'Low'].map((s) => `bugs + Controller, ${s}`)];
    const lowRow = res.moments.find((m) => m.name.endsWith(', Low'));
    const e = res.env;
    const envOk = e.build === G().JF_BUILD && e.raf.fps > 0 && typeof e.gpu === 'string' && typeof e.multiDraw === 'boolean' && /offered/.test(e.gpuTime);
    const rows = el.querySelectorAll('tbody tr').length;
    const json = JSON.parse(JSON.stringify(res)).moments.length === res.moments.length;
    return ok(sane && want.every((n, i) => names[i] === n) && lowRow?.tier === 'low' && G().gfx.quality === 'medium' && envOk && rows === res.moments.length && json,
      { names, skipped: res.moments.filter((m) => m.skipped).map((m) => m.name), low: lowRow?.tier, tierAfter: G().gfx.quality, env: { ...e, ua: e.ua.slice(0, 40) }, rows, first: measured[0] });
  },
});

story('bench/leaves-no-trace', {
  phone: true,
  about: 'A phone bench is not a run: it queues no run summary, posts no score, keeps nothing on the device, and puts back the frame cap, the governor, the pixel ratio, the graphics tier and its passes, the lamps and the game\'s own frame loop.',
  setup() {},
  async play() {
    const { GAME, APT, gfx, pacing, run } = G(), R = APT.renderer;
    const queued = () => JSON.stringify([...(G().run.board?.runLog?.pending || [])]);   // run summaries waiting to be sent (run-log.js)
    const q0 = queued();
    const store = JSON.stringify({ ...localStorage }), frame = GAME.frame, sample = pacing.governor.sample;
    const before = { fps: pacing.pacer.fps, scale: pacing.governor.scale, target: pacing.governor.target, ratio: R.getPixelRatio(), tier: gfx.quality, off: [...gfx.off], lamps: litLamps() };
    await runBench({ ...SHORT, only: ['bugs + Controller'], switches: ['bloom off', 'pixel ratio 1.0', 'lamps off', 'AO off'] });
    const after = { fps: pacing.pacer.fps, scale: pacing.governor.scale, target: pacing.governor.target, ratio: R.getPixelRatio(), tier: gfx.quality, off: [...gfx.off], lamps: litLamps() };
    const same = JSON.stringify(before) === JSON.stringify(after);
    const kept = JSON.stringify({ ...localStorage }) === store;
    const loop = GAME.frame === frame && pacing.governor.sample === sample;
    const nothingQueued = queued() === q0;
    return ok(same && kept && loop && nothingQueued && run.dev, { before, after, nothingQueued, dev: run.dev, kept, loop });
  },
});
function litLamps() { let n = 0; G().APT.scene.traverse((o) => { if (o.isPointLight && o.visible) n++; }); return n; }

story('bench/never-sends-from-a-story', {
  phone: true,
  about: 'A bench results card opened from a story URL has no Send button (the card shows it on a real `?bench` link only), so a test never fills the developer\'s results table.',
  setup() {},
  play() {
    const el = showResults({ env: { build: 'v0', act: 1 }, moments: [{ name: 'quiet room', frames: 10, ms: 16.7 }] });
    offs.push(() => el.remove());
    const has = (k) => !!el.querySelector(`[data-bench=${k}]`);   // the test runner's own page has no ?story, so it shows Send
    const rule = !sendable('?story=bench/x') && !sendable('?stories') && sendable('?bench&act=3') && sendable('');
    return ok(has('copy') && has('back') && has('send') && rule, { copy: has('copy'), back: has('back'), send: has('send'), rule });
  },
});

story('bench/experiment-switches-read-once', {
  phone: true,
  about: 'The experiment links (?lights=3|4|6, ?rt=packed|half, ?msaa=0|2|4, ?lite=1, ?shimmer=1, ?drop=1, ?tone=agx|aces) are read once at boot: a good value is kept, a bad one is ignored, none given changes nothing, and the lamp slots on this phone are the --phone-lights number the page shipped with.',
  setup() {},
  async play() {
    const none = readExperiments('');
    const all = readExperiments('?lights=4&rt=packed&msaa=2&lite=1&shimmer=1&drop=1&tone=agx');
    const half = readExperiments('?rt=half&msaa=0');
    const bad = readExperiments('?lights=5&rt=float&msaa=8&lite=2&shimmer=yes&drop=2&tone=linear');
    const absent = Object.values(none).every((v) => v === null) && experimentQuery(none) === '';
    const kept = all.lights === 4 && all.rt === 'packed' && all.msaa === 2 && all.lite === 1 && all.shimmer === 1 && all.drop === 1 && all.tone === 'agx' && half.rt === 'half' && half.msaa === 0 && experimentQuery(all) === '&lights=4&rt=packed&msaa=2&lite=1&shimmer=1&drop=1&tone=agx';
    const ignored = Object.values(bad).every((v) => v === null);
    const slots = G().pacing.lightSlots?.count;
    const res = await runBench({ ...SHORT, only: ['quiet room'], switches: [] });
    return ok(absent && kept && ignored && slots === LOOK.num('phone-lights', 6) && res.env.lights === slots && res.env.experiments === '',
      { absent, kept, ignored, slots, env: res.env.lights, words: res.env.experiments });
  },
});

story('bench/packed-buffers-fall-back', {
  phone: true,
  about: 'Medium defaults to R11G11B10 (32 bits a pixel instead of 64) when the GPU can draw to it, built without a new shader in play; ?rt=half forces half floats, and if the GPU can\'t draw to R11G11B10 half floats stay.',
  setup() {},
  play() {
    const gfx = G().gfx, R = G().APT.renderer, canPack = gfx.canPack;
    const types = () => [gfx.composer.renderTarget1.texture.type, gfx.composer.renderTarget2.texture.type, ...gfx.bloom.down.map((t) => t.texture.type)];
    const all = (t) => types().every((x) => x === t);
    offs.push(() => { EXPERIMENTS.rt = null; gfx.canPack = canPack; gfx.build(); });
    const HALF = THREE.HalfFloatType, PACKED = THREE.UnsignedInt101111Type;
    EXPERIMENTS.rt = 'half';
    gfx.build();
    const plain = all(HALF) && gfx.bufferType === HALF;
    EXPERIMENTS.rt = null;
    const target = R.getRenderTarget();
    const supported = canPack.call(gfx);
    const restored = R.getRenderTarget() === target;   // the probe leaves the renderer as it found it
    gfx.build();
    gfx.render();
    const programs = R.info.programs.length;
    gfx.render();
    const steady = R.info.programs.length === programs;
    const packed = !supported || (all(PACKED) && gfx.composer.renderTarget1.texture.format === THREE.RGBFormat);   // a GPU that can't pack keeps half floats (fellBack covers it)
    gfx.canPack = () => false;   // a GPU that fails the check
    gfx.build();
    gfx.render();
    const fellBack = all(HALF) && gfx.bufferType === HALF;
    return ok(plain && packed && steady && fellBack && restored, { plain, restored, supported, packed, steady, fellBack, types: types() });
  },
});

story('bench/msaa-smooths-edges-on-one-target', {
  phone: true,
  about: 'With ?msaa=4 (or the Medium default) the scene is drawn into one multisampled target (the other buffer stays plain), built without a new shader in play, and it still holds after many frames; with ?msaa=0 no target has samples.',
  setup() {},
  async play() {
    await loadN8AO();
    const gfx = G().gfx, R = G().APT.renderer;
    const samples = () => [gfx.composer.renderTarget1.samples, gfx.composer.renderTarget2.samples];
    offs.push(() => { EXPERIMENTS.msaa = null; EXPERIMENTS.rt = null; gfx.build(); });
    EXPERIMENTS.msaa = 0; gfx.build();
    const zero = samples().every((s) => s === 0) && gfx.msaa === 0;
    EXPERIMENTS.msaa = 4; gfx.build();
    gfx.render();
    const programs = R.info.programs.length;
    const first = gfx.composer.readBuffer;
    for (let i = 0; i < 4; i++) gfx.render();
    const steady = R.info.programs.length === programs && gfx.composer.readBuffer === first;   // the scene lands in the same target every frame
    const one = first.samples === 4 && samples().filter((s) => s === 4).length === 1;
    EXPERIMENTS.rt = 'packed'; gfx.build(); gfx.render();
    const both = samples().filter((s) => s === 4).length === 1;   // packed buffers or the half-float fallback, either way smoothed
    EXPERIMENTS.rt = null;
    const baked = gfx.baked; offs.push(() => { gfx.baked = baked; });
    gfx.baked = false; gfx.build(); gfx.render();   // a room without baked shadows: N8AO draws the scene into its own target
    const n8ao = !!gfx.ao && gfx.ao.beautyRenderTarget.samples === 4 && samples().every((s) => s === 0);
    return ok(zero && one && steady && both && n8ao, { zero, one, steady, both, n8ao, samples: samples(), type: gfx.bufferType });
  },
});

story('bench/the-room-saves-only-what-is-read', {
  phone: true, readback: true,
  about: 'On Medium the room\'s depth is not copied out of the smoothed buffer (nothing reads it; ?shimmer=1 still gets it), and ?drop=1 throws the edge samples away once the smoothed picture is copied out, with no GPU error and the same picture.',
  setup() { fresh({ elites: false }); step(2); },
  play() {
    const gfx = G().gfx, R = G().APT.renderer, gl = R.getContext(), blits = [], drops = [];
    const heat = gfx.heat, blit = gl.blitFramebuffer, drop = gl.invalidateFramebuffer;
    gl.blitFramebuffer = function (...a) { blits.push(a[8]); blit.apply(gl, a); };
    gl.invalidateFramebuffer = function (t, a) { drops.push(a.length); drop.call(gl, t, a); };
    offs.push(() => { delete gl.blitFramebuffer; delete gl.invalidateFramebuffer; EXPERIMENTS.drop = null; gfx.heat = heat; gfx.build(); });
    const picture = () => {
      gfx.build(); gfx.render(); gfx.render();
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    };
    const plain = picture(), smoothed = gfx.msaa > 0 && blits.length > 0, colourOnly = blits.every((m) => m === gl.COLOR_BUFFER_BIT), keptByDefault = drops.length === 0;
    EXPERIMENTS.drop = 1;
    const dropped = picture(), once = drops.length === 2 && drops.every((n) => n === 2);
    let differ = 0, lit = 0;
    for (let i = 0; i < plain.length; i++) { if (plain[i] !== dropped[i]) differ++; if (plain[i]) lit++; }
    EXPERIMENTS.drop = null;
    const error = gl.getError();
    gfx.heat = heat || new THREE.Scene(); gfx.build();
    const shimmerDepth = gfx.composer.readBuffer.resolveDepthBuffer;
    return ok(smoothed && colourOnly && keptByDefault && once && !differ && lit > 1000 && !error && shimmerDepth, { smoothed, colourOnly, keptByDefault, once, differ, lit, error, shimmerDepth });
  },
});

story('engine/a-phone-changes-sharpness-without-new-buffers', {
  phone: true, readback: true,
  about: 'On a phone\'s Medium the governor\'s pixel ratio change draws the room into a corner of buffers that keep their size: no buffer or canvas is made anew and no shader is built, the picture still fills the screen (nothing of the sharper one left at its edges), and point sprites shrink with it. Switching to Low meanwhile resizes the canvas to that ratio, and back at the top ratio the picture is the first one again.',
  setup() { fresh({ elites: false }); step(2); },
  async play() {
    const gfx = G().gfx, R = G().APT.renderer, gl = R.getContext(), c = R.domElement, made = [], names = ['texImage2D', 'texStorage2D', 'renderbufferStorage', 'renderbufferStorageMultisample'];
    offs.push(() => { for (const n of names) delete gl[n]; });
    const picture = () => {
      gfx.render(); gfx.render();
      const px = new Uint8Array(c.width * c.height * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    };
    const w = 32, rows = (px, y0, y1, x0 = 0, x1 = c.width) => { let s = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) s += px[(y * c.width + x) * 4 + 1]; return s / ((y1 - y0) * (x1 - x0)); };
    // the brightness of the whole picture and of a strip along its top and right, where a stale edge would show
    const strips = (px) => [rows(px, 0, c.height), rows(px, c.height - w, c.height), rows(px, 0, c.height, c.width - w)];
    gfx.setRatio(1.5, 1.5);
    const sharp = picture(), size = [c.width, c.height], programs = R.info.programs.length;
    for (const n of names) { const f = gl[n]; gl[n] = function (...a) { made.push(n); return f.apply(gl, a); }; }
    gfx.setRatio(1, 1.5);
    const soft = picture(), corner = gfx.composer.readBuffer.viewport, part = DRAWN.part;
    const nothingMade = made.length === 0 && R.info.programs.length === programs && c.width === size[0] && c.height === size[1];
    const inCorner = Math.abs(corner.z / gfx.composer.readBuffer.width - 2 / 3) < 0.01 && Math.abs(part - 2 / 3) < 0.001 && Math.abs(gfx.drawnRatio - 1) < 0.001;
    const A = strips(sharp), B = strips(soft), fills = A.every((v, i) => Math.abs(v - B[i]) < 1.5 + v * 0.06);
    for (const n of names) delete gl[n];
    gfx.setRatio(1.5, 1.5);
    const again = picture(), back = again.every((v, i) => v === sharp[i]);
    const was = gfx.choice;
    let low, medium;
    try {
      gfx.setRatio(1, 1.5);
      gfx.setQuality('low'); await gfx.ready; low = R.getPixelRatio() === 1 && DRAWN.part === 1;
      gfx.setQuality('medium'); await gfx.ready; medium = R.getPixelRatio() === 1.5 && Math.abs(gfx.drawnRatio - 1) < 0.001;
    } finally { gfx.setRatio(1); gfx.setQuality(was); await gfx.ready; }
    return ok(nothingMade && inCorner && fills && back && low && medium, { nothingMade, made, inCorner, fills, A, B, back, low, medium, error: gl.getError() });
  },
});

story('engine/n8ao-loads-only-when-wanted', {
  phone: true,
  about: 'N8AO is not in the page\'s first imports: a phone in a baked room builds without it on Medium and on High (plain scene render) and picking High never asks for it; in a room with no baked shadows High picks it up when it has loaded, rebuilding behind the menu; where the first picture needs it, it is loaded before the graphics are made.',
  setup() {},
  async play() {
    const gfx = G().gfx, was = gfx.choice, baked = gfx.baked;
    const plain = () => !!gfx.composer.passes[0].isRenderPass, asked = () => performance.getEntriesByType('resource').some((e) => e.name.includes('n8ao'));
    const medium = plain(), before = asked();   // (another story may have loaded it)
    const wants = [['medium', true], ['medium', false], ['high', true], ['high', false]].map((a) => Graphics.wantsAO(...a));
    let high, fetched, unbaked;
    try {
      gfx.setQuality('high'); await gfx.ready;
      high = plain(); fetched = !before && asked();
      gfx.baked = false; gfx.setQuality('high'); await gfx.ready;
      unbaked = !plain();
    } finally { gfx.baked = baked; gfx.setQuality(was); await gfx.ready; }
    return ok(baked && medium && high && !fetched && unbaked && wants.join() === 'false,true,false,true' && !document.querySelector('link[href*="n8ao"]'), { baked, medium, high, fetched, unbaked, wants });
  },
});

story('engine/medium-keeps-no-unused-full-size-buffer', {
  phone: true,
  about: 'On Medium, and on a phone\'s High, in a baked room no pass swaps, so the composer\'s second buffer is never drawn into and stays 1 pixel; the scene buffer keeps its full size. High with N8AO (here a room with no baked shadows) keeps both full, and a tier switch, a resize and a graphics-reset rebuild each size them right.',
  setup() {},
  async play() {
    await loadN8AO();
    const gfx = G().gfx, was = gfx.choice, R = G().APT.renderer;
    const full = () => { const c = gfx.composer; return c.renderTarget2.width === Math.floor(c._width * c._pixelRatio) && c.renderTarget2.width > 1; };   // the size the composer asked for
    const spare = () => gfx.composer.writeBuffer.width === 1 && gfx.composer.writeBuffer.height === 1;
    gfx.setQuality('medium'); await gfx.ready; gfx.render();
    const medium = !gfx.ao && spare() && full() && gfx.composer.writeBuffer === gfx.composer.renderTarget1 && gfx.composer.readBuffer === gfx.composer.renderTarget2;
    gfx.setQuality('high'); await gfx.ready; gfx.render();
    const high = !gfx.ao && spare() && full();
    const baked = gfx.baked;
    let n8ao;
    try { gfx.baked = false; gfx.build(); gfx.render(); n8ao = !!gfx.ao && !spare() && full() && gfx.composer.renderTarget1.width === gfx.composer.renderTarget2.width; } finally { gfx.baked = baked; }
    gfx.setQuality('medium'); await gfx.ready; gfx.resize(); gfx.render();
    const back = !gfx.ao && spare() && full();
    gfx.build(); gfx.render();   // what a graphics reset does (gpu-recovery.js)
    const rebuilt = !gfx.ao && spare() && full();
    gfx.setQuality(was); await gfx.ready;
    return ok(medium && high && n8ao && back && rebuilt, { medium, high, n8ao, back, rebuilt });
  },
});

act2('bench/act-2-has-its-own-page', {
  about: 'Act 2 has its own bench page (?bench&act=2): a quiet room, 14 bugs, Soap angry, the Clog and its acid, each measured in real frames; the bench link for act 2 is on the start card.',
  setup() {},
  async play() {
    const res = await runBench({ ...SHORT, switches: [] });
    const names = res.moments.map((m) => m.name);
    const want = Object.keys(MOMENTS.act2);
    const measured = res.moments.filter((m) => !m.skipped && !m.error && m.frames > 0 && m.draws > 0);
    const page = pageFor(2) === 'act2' && pageFor(2, 2) === 'act2' && PAGES.act2.act.act === 2;
    const acid = G().run.boss;
    return ok(want.every((n, i) => names[i] === n) && measured.length === res.moments.length && page && res.env.act === 2,
      { names, bad: res.moments.filter((m) => m.error || m.skipped).map((m) => [m.name, m.error]), acid: acid?.state });
  },
});

story('bench/headroom-ladder-stops-where-it-stops-holding', {
  phone: true, readback: true,   // (two cheap steps, played first: drawing at a high ratio queues work a later pixel read would wait behind)
  about: 'After the switches the bench draws the busiest moment at ever higher cost (pixel ratio 1.5 to 3, then 2 to 4 more draws a frame) and reports each step\'s frame time; the ladder stops at the first step that does not hold the browser\'s callback rate and names the last one that did, and the pixel ratio comes back.',
  setup() {},
  async play() {
    const R = G().APT.renderer, was = R.getPixelRatio();
    const res = await runBench({ settle: 0.05, secs: 0.25, only: ['quiet room'], switches: [], headroom: { settle: 0.05, secs: 0.2, steps: 2 } });
    const L = res.ladder;
    const shape = L && Array.isArray(L.steps) && L.steps.length >= 1 && L.steps.every((x) => x.length === 5 && x[1] > 0);
    const stops = L && L.steps.every((x, i) => (i < L.steps.length - 1 ? x[4] === 1 : true)) && (L.steps.at(-1)[4] === 1 ? L.steps.length === 2 : L.holds === (L.steps.length > 1 ? L.steps.at(-2)[0] : null));
    const held = L && L.steps.filter((x) => x[4]).length;
    const el = showResults(res);
    offs.push(() => el.remove());
    return ok(shape && stops && R.getPixelRatio() === was && /Headroom/.test(el.textContent) && !!L.holds === (held > 0), { L, ratio: R.getPixelRatio(), was });
  },
});

story('bench/draws-at-most-60-on-a-120hz-screen', {
  phone: true,
  about: 'On a screen that calls back 120 times a second the bench draws every other callback, as a phone game at its 60 cap would: the moment reads 16.7 ms frames, not 8.3, and says the screen ran at 120 Hz.',
  setup() {},
  async play() {
    let now = performance.now();
    const realRaf = window.requestAnimationFrame;
    let queued = [], on = true;   // a 120 Hz screen on a fast clock: one tick every few ms, every callback asked for before it gets its time
    const tick = () => { if (!on) return; const due = queued; queued = []; now += 1000 / 120; due.forEach((f) => f(now)); setTimeout(tick, 1); };
    window.requestAnimationFrame = (cb) => { queued.push(cb); return 0; };   // (put back below, not in offs: the moment's own setup runs those)
    setTimeout(tick, 1);
    let res;
    try { res = await runBench({ settle: 0.05, secs: 0.5, only: ['quiet room'], switches: [], headroom: false }); }
    finally { on = false; window.requestAnimationFrame = realRaf; queued.forEach((f) => realRaf(f)); }
    const m = res.moments[0];
    return ok(Math.abs(m.ms - 16.67) < 0.1 && m.hz === 120 && m.frames >= 25 && m.frames <= 32, { ms: m.ms, hz: m.hz, frames: m.frames });
  },
});
