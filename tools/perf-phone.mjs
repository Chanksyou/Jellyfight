// Measures the game's busiest moments on the phone page (844x390, touch), for the
// jelly-phone-performance workflow (.claude/skills/jelly-phone-performance/SKILL.md):
// draw calls and triangles across all passes (gfx.frameInfo), shader programs (at startup and any
// built during the moment), lights, the JS time a frame's game step and render call take under a 4x
// CPU slowdown, what the frames allocate (V8 sampling heap profiler, collected objects included),
// how often a frame uploads to the GPU (texSubImage2D, texImage2D, bufferSubData, bufferData: median
// calls a frame) and a count of the scene (materials by type, see-through ones, batches, lights,
// textures). Each moment also gets a census, taken on 8 separate frames after the timed ones so it never
// distorts them: the draws by owner (which furniture batch, bug kind, effect, the jelly or a composer
// pass; instanced groups are named for what they draw, so a bug kind's draws sum under `bug:<type>`;
// a trailing * is an Elite), the scene walk (nodes the renderer visits, the ones it could draw, the
// ones on the hidden layer it still walks, against draws: what only the batches draw is out of the walk, as in the render), and the bufferSubData /
// bufferData uploads by owner (a typed array found in the scene's geometry or instance buffers;
// the rest is `unknown`). The owners' draws add up to the frame's draws (it prints the check). Each
// page and tier ends with the load stages: the loading screen's steps (JF_LOAD.steps, the page
// load as it ran, unthrottled), and the bug floor map and climb map built again alone (CPU slowdown on).
// With --profile, a CDP CPU profile of the same frames: the 30 functions with the most
// self time and the time by file, in ms a frame.
//
//   node tools/perf-phone.mjs                       every act, Medium and Low
//   node tools/perf-phone.mjs --tiers=medium        one tier
//   node tools/perf-phone.mjs --only=night4,arena   some pages (act1, act2, act3, night4, arena)
//   node tools/perf-phone.mjs --profile             also profile the CPU (top 30 functions, time by file)
//   node tools/perf-phone.mjs --overdraw            instead of the timings: layers drawn per pixel (src/overdraw.js) at each moment and the heaviest stacks of see-through marks (STACKS)
//   node tools/perf-phone.mjs --json=out.json       also write everything as JSON (counts, uploads, scene, profile)
//   node tools/perf-phone.mjs --second-load        also reload the page in the same profile and report how the maps came (marked or stored) and the load steps again
//   node tools/perf-phone.mjs --query=shimmer=1     open the game with an experiment switch on (src/experiments.js)
//
// Headless Chromium draws with SwiftShader (software WebGL): counts are real, times are not a
// phone's. A phone's own frame times come from the phone bench (index.html?bench, src/bench.js), which
// plays the same moments (src/bench-moments.js).
import fs from 'node:fs';
import { start, openGame } from '../tests/lib.mjs';
import { PAGES, MOMENTS, STACKS } from '../src/bench-moments.js';

const args = process.argv.slice(2), arg = (k, d) => (args.find((a) => a.startsWith(`--${k}=`)) || '').split('=')[1] || d;
const TIERS = arg('tiers', 'medium,low').split(','), ONLY = arg('only', '').split(',').filter(Boolean), JSON_OUT = arg('json', '');
const FRAMES = +arg('frames', 240), THROTTLE = +arg('throttle', 4), PROFILE = args.includes('--profile'), OVERDRAW = args.includes('--overdraw'), SECOND = args.includes('--second-load');

// The moments, and the pages they play in, are shared with the phone bench (src/bench-moments.js): each
// sets its moment up in the page with the story kit; the frames after it are measured.

// Counts what the scene holds, from what the camera could draw (shown, on its layers).
function census() {
  const r = APT.renderer, gl = r.getContext(), types = {}, lights = {}, seen = new Set(), texSeen = new Set();
  let shown = 0, transparent = 0, doubleSidedTwoPass = 0, batches = 0, batchInstances = 0, instanced = 0, texBytes = 0;
  const on = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  APT.scene.traverse((o) => {
    if (o.isLight) { if (on(o)) lights[o.type] = (lights[o.type] || 0) + 1; return; }
    if (!(o.isMesh || o.isPoints || o.isLine) || !on(o) || !o.layers.test(APT.camera.layers)) return;
    shown++;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      types[m.type] = (types[m.type] || 0) + 1;
      seen.add(m);
      if (m.transparent) { transparent++; if (m.side === THREE.DoubleSide && !m.forceSinglePass) doubleSidedTwoPass++; }
      for (const k in m) {
        const t = m[k];
        if (t && t.isTexture && t.image && !texSeen.has(t)) { texSeen.add(t); texBytes += (t.image.width || 0) * (t.image.height || 0) * (t.image.depth || 1) * 4 * (t.generateMipmaps ? 1.33 : 1); }
      }
    }
    if (o.isBatchedMesh) { batches++; batchInstances += o.instanceCount; }
    if (o.isInstancedMesh) instanced++;
  });
  return {
    shownObjects: shown, materialsByType: types, uniqueMaterials: seen.size, transparent, doubleSidedWithoutSinglePass: doubleSidedTwoPass,
    batches, batchInstances, instanced, lights, textures: texSeen.size, textureMBEstimate: +(texBytes / 1048576).toFixed(1),
    multiDraw: !!gl.getExtension('WEBGL_multi_draw'), pixelRatio: r.getPixelRatio(), canvas: [r.domElement.width, r.domElement.height],
  };
}


// Draws, scene walk and uploads by owner over N frames (run after the timed ones). Owner names: a bug is
// `bug:<type>` (a trailing * for an Elite), the jelly `jelly`, an instanced group the owner of the meshes it
// draws (else `inst:<name or material/vertices>`), a static batch its own name, a composer pass `pass:<material>`,
// anything else its nearest named ancestor.
function drawCensus(N) {
  const R = APT.renderer, gl = R.getContext(), info = R.info, cam = APT.camera, scene = APT.scene;
  const roots = new Map(), cache = new Map(), groupOf = new Map(), draws = {}, outside = {}, up = [];
  for (const e of enemies.list) if (e.root && !e.dead) roots.set(e.root, `bug:${e.type}${e.elite ? '*' : ''}`);
  if (player.avatar) roots.set(player.avatar.root, 'jelly');
  for (const e of enemies.list) if (e.proxy?.holder && !e.dead) roots.set(e.proxy.holder, `elite:${e.proxy.kind || e.proxy.name || '?'}`);   // an Elite
  if (run.boss?.holder) roots.set(run.boss.holder, 'boss');
  for (const g of batcher.all) if (g.mesh) groupOf.set(g.mesh, g);
  const top = (o) => { while (o.parent) o = o.parent; return o; };
  const mat = (o) => { const m = Array.isArray(o.material) ? o.material[0] : o.material; return m ? (m.name || m.type) : '-'; };
  const verts = (o) => o.geometry?.attributes?.position?.count ?? 0;
  const ownerOf = (o) => {
    let t = cache.get(o);
    if (t) return t;
    for (let k = o; k && !t; k = k.parent) t = roots.get(k);
    if (!t) for (let k = o; k && !t; k = k.parent) if (k.name) t = k.name;
    t = t || `${o.type}:${mat(o)}/${verts(o)}v`;
    cache.set(o, t);
    return t;
  };
  const ownerOfDraw = (o) => {
    if (o.isInstancedMesh && groupOf.has(o)) {
      const g = groupOf.get(o), tags = new Set();
      for (let i = 0; i < Math.min(g.n, 64) && tags.size < 3; i++) tags.add(ownerOf(g.list[i]));
      const tag = [...tags].join('+') || `${g.src.name || g.src.type}/${g.geo.attributes.position.count}v`;
      return /^(bug:|jelly)/.test(tag) ? tag : 'inst:' + tag;
    }
    if (!o.parent || top(o) !== scene) return `pass:${mat(o)}`;
    if (o.isBatchedMesh) return `${o.name}/${o.instanceCount}p`;   // a furniture batch: its material's name (often none), how many pieces it holds
    return ownerOf(o);
  };
  const rbd = R.renderBufferDirect, bs = gl.bufferSubData, bd = gl.bufferData;
  let total = 0, inside = false;
  const render = gfx.render;   // draws outside gfx.render (the frame's own count, gfx.frameInfo) are kept apart
  gfx.render = function () { inside = true; try { return render.call(this); } finally { inside = false; } };
  R.renderBufferDirect = function (camera, sc, geometry, material, object, group) {
    const before = info.render.calls;
    rbd.call(this, camera, sc, geometry, material, object, group);
    const d = info.render.calls - before;
    if (d) { const k = ownerOfDraw(object), to = inside ? draws : outside; to[k] = (to[k] || 0) + d; if (inside) total += d; }
  };
  const bytesOf = (a, n) => (n === undefined ? a.byteLength : n * a.BYTES_PER_ELEMENT);
  gl.bufferSubData = (t, off, a, so, n) => { if (a && a.buffer) up.push([a, bytesOf(a, n)]); return bs.call(gl, t, off, a, so, n); };
  gl.bufferData = (t, a, u, so, n) => { if (a && a.buffer) up.push([a, bytesOf(a, n)]); return bd.call(gl, t, a, u, so, n); };
  let frameCalls = 0;
  const yaw0 = tpc.yaw;
  try {
    for (let i = 0; i < N; i++) { tpc.yaw = yaw0 + (i / N) * Math.PI * 2; GAME.step(1 / 60); GAME.render(); frameCalls += gfx.frameInfo.calls; }
  } finally { R.renderBufferDirect = rbd; delete gfx.render; delete gl.bufferSubData; delete gl.bufferData; }
  // what the renderer's scene walk reaches: every node whose chain of parents is visible, whatever its layers,
  // with what only the batches draw taken out of it as the render does (RenderSystem.draw: batch.js, static-batch.js park)
  const walk = { visited: 0, lights: 0, renderable: 0, onCameraLayers: 0, onHiddenLayer: 0 };
  const seen = (o) => {
    if (!o.visible) return;
    walk.visited++;
    if (o.isLight) walk.lights++;
    else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { walk.renderable++; if (o.layers.test(cam.layers)) walk.onCameraLayers++; else walk.onHiddenLayer++; }
    for (let i = 0; i < o.children.length; i++) seen(o.children[i]);
  };
  batcher.park(); statics.park();
  try { seen(scene); } finally { statics.unpark(); batcher.unpark(); }
  // uploads: the arrays that went up, named by the scene object holding them
  const arrays = new Map();
  scene.traverse((o) => {
    const name = o.isInstancedMesh && groupOf.has(o) ? ownerOfDraw(o) : o.isBatchedMesh ? o.name : ownerOf(o);
    for (const a of [o.geometry?.index, ...Object.values(o.geometry?.attributes || {}), o.instanceMatrix, o.instanceColor]) if (a?.array && !arrays.has(a.array)) arrays.set(a.array, name);
  });
  const uploads = {};
  for (const [a, b] of up) { const k = arrays.get(a) || 'unknown', u = (uploads[k] ||= { calls: 0, kb: 0 }); u.calls++; u.kb += b / 1024; }
  const per = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? +(v / N).toFixed(2) : { calls: +(v.calls / N).toFixed(2), kb: +(v.kb / N).toFixed(1) }]));
  const kinds = {};
  for (const e of enemies.list) if (!e.dead && e.type) kinds[e.type + (e.elite ? '*' : '')] = (kinds[e.type + (e.elite ? '*' : '')] || 0) + 1;
  return { frames: N, drawsMean: +(frameCalls / N).toFixed(2), ownerDrawsMean: +(total / N).toFixed(2), draws: per(draws), drawsOutsideGfxRender: per(outside), walk, uploads: per(uploads), bugsPresent: kinds };
}

// The load stages: the loading screen's steps as the page's load ran them, then the floor map and the climb map built again alone with the CPU slowed
async function loadStages(page, cdp) {
  const steps = await page.evaluate(() => {
    const s = JF_LOAD.steps, end = pacing.field.loadMs || s.at(-1)[2];
    return s.map(([text, , t], i) => ({ step: text, sec: +(((s[i + 1]?.[2] ?? end) - t) / 1000).toFixed(2) }));
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  const maps = await page.evaluate(async () => {
    const nav = enemies.nav;
    if (!nav) return null;
    nav.store = null;   // marked again, not read back (src/nav-store.js)
    let climb = 0;
    const cb = nav.climb.build.bind(nav.climb);
    nav.climb.build = async (p) => { const t = performance.now(); try { return await cb(p); } finally { climb = performance.now() - t; } };
    const t = performance.now();
    await nav.build(null);
    const all = performance.now() - t;
    return { floorMapSec: +((all - climb) / 1000).toFixed(3), climbMapSec: +(climb / 1000).toFixed(3) };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return { steps, maps };
}

// Runs a second sample of frames (the game has moved on a few seconds from the first, so uploads, profile and scene describe a slightly later state) with the GL upload calls wrapped (and the CPU profiler on, with --profile).
async function uploadsAndProfile(page, cdp) {
  await page.evaluate(() => {
    const gl = APT.renderer.getContext(), c = window.__uploads = { names: ['texSubImage2D', 'texImage2D', 'bufferSubData', 'bufferData'], frame: {}, perFrame: {} };
    for (const n of c.names) {
      c.frame[n] = 0; c.perFrame[n] = [];
      const orig = gl[n].bind(gl);
      gl[n] = (...a) => { c.frame[n]++; return orig(...a); };
    }
    window.__flushUploads = () => { for (const n of c.names) { c.perFrame[n].push(c.frame[n]); c.frame[n] = 0; } };
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
  if (PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
  const uploads = await page.evaluate((N) => {
    const yaw0 = tpc.yaw, gl = APT.renderer.getContext(), c = window.__uploads, out = {};
    try {
      for (let i = 0; i < N; i++) { tpc.yaw = yaw0 + (i / N) * Math.PI * 2; GAME.step(1 / 60); GAME.render(); window.__flushUploads(); }
      for (const n of c.names) {
        const s = [...c.perFrame[n]].sort((a, b) => a - b);
        out[n] = { median: s[Math.floor(s.length / 2)], max: s[s.length - 1] };
      }
    } finally {
      for (const n of c.names) delete gl[n];   // the prototype's own method again
      delete window.__uploads; delete window.__flushUploads;
    }
    return out;
  }, FRAMES);
  let profile = null;
  if (PROFILE) {
    const p = (await cdp.send('Profiler.stop')).profile;
    await cdp.send('Profiler.disable');
    const nodes = new Map(p.nodes.map((n) => [n.id, n])), self = new Map(), files = new Map();
    let software = 0;   // (program) is the time the software GL spends drawing, (idle) and (root) are not work: neither is a phone's, so they stay out of the table
    for (let i = 0; i < p.samples.length; i++) {
      const f = nodes.get(p.samples[i]).callFrame;
      if (/^\((program|idle|root)\)$/.test(f.functionName)) { if (f.functionName === '(program)') software += p.timeDeltas[i] / 1000 / FRAMES; continue; }
      const file = f.url.replace(/^.*\/src\//, 'src/').replace(/^.*\/vendor\//, 'vendor/').replace(/^.*\/(three\.[\w.]+\.js)/, '$1') || '(native)';
      const k = `${f.functionName || '(anon)'} ${file}:${f.lineNumber + 1}`, dt = p.timeDeltas[i] / 1000 / FRAMES;
      self.set(k, (self.get(k) || 0) + dt); files.set(file, (files.get(file) || 0) + dt);
    }
    const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => ({ at: k, msPerFrame: +v.toFixed(2) }));
    profile = { totalMsPerFrame: +[...files.values()].reduce((a, b) => a + b, 0).toFixed(2), nativeNonScriptMsPerFrame: +software.toFixed(1), topFunctions: top(self, 30), byFile: top(files, 20) };
  }
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  return { uploads, profile };
}


function printCensus(c) {
  const top = (o, n, f) => Object.entries(o).sort((a, b) => f(b[1]) - f(a[1])).slice(0, n);
  const w = c.walk;
  console.log(`  census over ${c.frames} frames: draws ${c.drawsMean}/frame, owners sum ${c.ownerDrawsMean} (${c.ownerDrawsMean === c.drawsMean ? 'matches' : 'MISMATCH'}), bugs present ${JSON.stringify(c.bugsPresent)}`);
  const out = Object.values(c.drawsOutsideGfxRender).reduce((a, b) => a + b, 0);
  if (out) console.log(`  plus ${+out.toFixed(2)} draws/frame outside gfx.render (not in the frame's count): ` + top(c.drawsOutsideGfxRender, 5, (v) => v).map(([k, v]) => `${k} ${v}`).join(', '));
  console.log('  draws by owner (top 15 of ' + Object.keys(c.draws).length + '): ' + top(c.draws, 15, (v) => v).map(([k, v]) => `${k} ${v}`).join(', '));
  const bugs = Object.entries(c.draws).filter(([k]) => k.startsWith('bug:'));
  if (bugs.length) console.log('  draws per bug kind: ' + bugs.sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(', '));
  console.log(`  scene walk: ${w.visited} nodes visited (${w.lights} lights, ${w.renderable} meshes/points/lines; ${w.onCameraLayers} on the camera's layers, ${w.onHiddenLayer} on the hidden layer, still walked) for ${c.drawsMean} draws`);
  const ut = Object.values(c.uploads).reduce((a, b) => ({ calls: a.calls + b.calls, kb: a.kb + b.kb }), { calls: 0, kb: 0 });
  console.log(`  buffer uploads/frame: ${+ut.calls.toFixed(1)} calls, ${+ut.kb.toFixed(1)} KB; top 10 by KB: ` + top(c.uploads, 10, (v) => v.kb).map(([k, v]) => `${k} ${v.kb} KB (${v.calls})`).join(', '));
}

async function measure(env, pageKey, tier) {
  const { page } = await openGame(env, { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, ...PAGES[pageKey], seed: 1 });
  // the tier is a stored choice (graphics.js); switching rebuilds behind the menu, so store it and reload
  await page.evaluate((t) => localStorage.setItem('jellyrun.graphics', t), tier);
  await page.reload();
  await page.waitForFunction(() => window.GAME && window.run && document.querySelector('#g-over .play') && !document.querySelector('#g-over .play').disabled, null, { timeout: 300000 });
  await page.evaluate(async () => { APT.renderer.setAnimationLoop(null); await (window.gfx.ready || Promise.resolve()); });
  const cdp = await page.context().newCDPSession(page);
  const base = await page.evaluate(async () => {
    window.K = await import('/src/stories/kit.js'); window.NAV = (await import('/src/stages.js')).nav; window.BM = await import('/src/bench-moments.js');
    const lights = []; APT.scene.traverse((o) => { if (o.isLight) lights.push(o.type); });
    return { tier: gfx.quality, programs: APT.renderer.info.programs.length, lights: lights.length, pointLights: lights.filter((t) => t === 'PointLight').length, phone: matchMedia('(pointer: coarse)').matches };
  });
  const out = { page: pageKey, tier, ...base, moments: {} };
  if (OVERDRAW) {
    // layers a pixel gets (overdraw.js): all pieces, and the see-through ones alone (what the fight adds to the room)
    const moments = { ...MOMENTS[pageKey], ...STACKS[pageKey] };
    for (const name of Object.keys(moments)) {
      out.moments[name] = await page.evaluate(async ([p, n]) => {
        const { measureOverdraw } = await import('/src/overdraw.js');
        const all = window.BM.STACKS[p]?.[n] || window.BM.MOMENTS[p][n];
        all({ K, G: window, nav: NAV }); K.step(30); GAME.render();
        const R = APT.renderer, args = [R, APT.scene, APT.camera], yaw0 = tpc.yaw, rows = { all: [], seeThrough: [] };
        for (let i = 0; i < 4; i++) { tpc.yaw = yaw0 + i * Math.PI / 2; K.step(6); GAME.render(); rows.all.push(measureOverdraw(...args)); rows.seeThrough.push(measureOverdraw(...args, { seeThrough: true, room: APT.arena ? null : APT.root })); }
        const worst = (a, k) => a.reduce((m, x) => (x[k] > m ? x[k] : m), 0), mean = (a, k) => +(a.reduce((s, x) => s + x[k], 0) / a.length).toFixed(2);
        const sum = (a) => ({ avg: mean(a, 'avg'), worst: worst(a, 'worst'), p99: worst(a, 'p99'), covered: mean(a, 'covered') });
        return { all: sum(rows.all), seeThrough: sum(rows.seeThrough) };
      }, [pageKey, name]);
      const m = out.moments[name];
      console.log(`${pageKey} | ${name}: all avg ${m.all.avg} worst ${m.all.worst} p99 ${m.all.p99} | see-through avg ${m.seeThrough.avg} worst ${m.seeThrough.worst} p99 ${m.seeThrough.p99} covered ${m.seeThrough.covered}`);
    }
    await page.close();
    return out;
  }
  for (const name of Object.keys(MOMENTS[pageKey])) {
    const pre = await page.evaluate(([p, n]) => {
      BM.MOMENTS[p][n]({ K, G: window, nav: NAV });
      K.step(30); GAME.render();
      return APT.renderer.info.programs.length;
    }, [pageKey, name]);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: THROTTLE });
    await cdp.send('HeapProfiler.enable');
    await cdp.send('HeapProfiler.collectGarbage');
    await cdp.send('HeapProfiler.startSampling', { samplingInterval: 256, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
    const m = await page.evaluate((N) => {
      const calls = [], tris = [], stepMs = [], renderMs = [], P = APT.renderer.info.programs.length, yaw0 = tpc.yaw;
      for (let i = 0; i < N; i++) {
        tpc.yaw = yaw0 + (i / N) * Math.PI * 2;   // turn the camera once round over the sample: the busiest view counts
        const t0 = performance.now(); GAME.step(1 / 60); const t1 = performance.now(); GAME.render(); const t2 = performance.now();
        stepMs.push(t1 - t0); renderMs.push(t2 - t1); calls.push(gfx.frameInfo.calls); tris.push(gfx.frameInfo.triangles);
      }
      const lights = []; APT.scene.traverse((o) => { if (o.isLight) lights.push(o); });
      const q = (a, k) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(k * s.length))].toFixed(2); };
      return {
        calls: { median: q(calls, 0.5), max: Math.max(...calls) }, triangles: { median: q(tris, 0.5), max: Math.max(...tris) },
        stepMs: { median: q(stepMs, 0.5), p95: q(stepMs, 0.95), max: +Math.max(...stepMs).toFixed(1) },
        renderCallMs: { median: q(renderMs, 0.5), p95: q(renderMs, 0.95) },
        programsBuiltDuring: APT.renderer.info.programs.length - P, lights: lights.length,
        bugs: enemies.list.filter((e) => !e.dead).length, newest: APT.renderer.info.programs.slice(P).map((p) => p.name || p.cacheKey.slice(0, 60)),
      };
    }, FRAMES);
    const { profile } = await cdp.send('HeapProfiler.stopSampling');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    // allocation sites: self bytes per frame, by function and line
    const sites = new Map(); let total = 0;
    const walk = (n) => { if (n.selfSize) { const f = n.callFrame, k = `${f.functionName || '(anon)'} ${f.url.replace(/^.*\/src\//, 'src/').replace(/^.*\/three\.\w+\.js/, 'three')}:${f.lineNumber + 1}`; sites.set(k, (sites.get(k) || 0) + n.selfSize); total += n.selfSize; } n.children.forEach(walk); };
    walk(profile.head);
    m.allocKBPerFrame = +(total / FRAMES / 1024).toFixed(1);
    m.topAlloc = [...sites].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => `${(v / FRAMES / 1024).toFixed(2)} KB/f ${k}`);
    m.programsBuiltInSetup = pre - base.programs;
    const extra = await uploadsAndProfile(page, cdp);
    m.uploadsPerFrame = extra.uploads;
    if (extra.profile) m.profile = extra.profile;
    m.scene = await page.evaluate(`(${census})()`);
    m.census = await page.evaluate(`(${drawCensus})(8)`);
    out.moments[name] = m;
    console.log(`${pageKey} ${tier} | ${name}: draws ${m.calls.median}/${m.calls.max}, tris ${m.triangles.max}, step ${m.stepMs.median}/${m.stepMs.p95} ms, alloc ${m.allocKBPerFrame} KB/f, programs +${m.programsBuiltInSetup} setup +${m.programsBuiltDuring} during, lights ${m.lights}`);
    const u = m.uploadsPerFrame, sc = m.scene;
    console.log(`  uploads/frame (median): texSub ${u.texSubImage2D.median}, tex ${u.texImage2D.median}, bufSub ${u.bufferSubData.median}, buf ${u.bufferData.median} | scene: ${sc.shownObjects} shown, ${sc.uniqueMaterials} materials, ${sc.transparent} see-through (${sc.doubleSidedWithoutSinglePass} two-pass), ${sc.batches} batches/${sc.batchInstances} pieces, ~${sc.textureMBEstimate} MB textures`);
    printCensus(m.census);
    if (m.profile) {
      console.log(`  CPU profile at ${THROTTLE}x, ms a frame: ${m.profile.totalMsPerFrame} of script and calls (${m.profile.nativeNonScriptMsPerFrame} of native non-script time, mostly software GL, left out). Top functions:`);
      for (const f of m.profile.topFunctions) console.log(`    ${String(f.msPerFrame).padStart(6)}  ${f.at}`);
      console.log('  By file: ' + m.profile.byFile.map((f) => `${f.at} ${f.msPerFrame}`).join(', '));
    }
  }
  out.load = await loadStages(page, cdp);
  console.log(`${pageKey} ${tier} load: ` + out.load.steps.map((x) => `${x.step} ${x.sec}s`).join(', ') + (out.load.maps ? ` | rebuilt alone at ${THROTTLE}x: floor map ${out.load.maps.floorMapSec}s, climb map ${out.load.maps.climbMapSec}s` : ''));
  if (SECOND) {   // the same browser profile again: IndexedDB now holds the maps (src/nav-store.js)
    const made = () => page.evaluate(() => { const m = enemies.nav?.made; return m && { how: m.how, ms: Math.round(m.ms), key: Math.round(m.key), read: Math.round(m.read) }; });
    const reload = async (rate) => {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate });
      await page.reload({ waitUntil: 'commit' });
      await page.waitForFunction(() => window.GAME && window.run && document.querySelector('#g-over .play') && !document.querySelector('#g-over .play').disabled, null, { timeout: 600000 });
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    };
    const first = await made();
    await reload(1);
    const steps = await page.evaluate(() => JF_LOAD.steps.map(([text, , t], i, s) => ({ step: text, sec: +(((s[i + 1]?.[2] ?? pacing.field.loadMs) - t) / 1000).toFixed(2) })));
    const again = await made();
    await reload(THROTTLE);
    const slowed = await made();
    out.second = { first, again, slowed, steps };
    console.log(`${pageKey} ${tier} map at load, unthrottled: first visit ${JSON.stringify(first)}, second visit ${JSON.stringify(again)}; at ${THROTTLE}x second visit ${JSON.stringify(slowed)} | second load: ` + steps.map((x) => `${x.step} ${x.sec}s`).join(', '));
  }
  await page.close();
  return out;
}

const env = await start(), results = [];
if (arg('query')) env.url += '?' + args.find((a) => a.startsWith('--query=')).slice(8);
try {
  for (const tier of TIERS) for (const p of Object.keys(PAGES)) {
    if (ONLY.length && !ONLY.includes(p)) continue;
    const r = await measure(env, p, tier);
    console.log(`${p} ${tier}: startup programs ${r.programs}, lights ${r.lights} (${r.pointLights} point), tier ${r.tier}, phone ${r.phone}`);
    results.push(r);
  }
} finally { await env.close(); }
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(results, null, 1));
