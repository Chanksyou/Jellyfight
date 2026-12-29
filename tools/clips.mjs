// Social clips: films the scenes in tools/clips/scenes.js (not stories: Game checks never play them) as vertical
// 9:16 MP4s with the game's own sound, for Instagram Reels. Frame by frame: every frame is exactly 1/30 s of
// play, so a clip can't stutter however slowly this machine draws, and the same commit, scene and seed give
// the same clip. The sound is the game's real mix (effects, the act's music, the room tone) rendered by an
// OfflineAudioContext that pauses at every 1/60 s step while the game takes that step, so each sound lands on
// its frame. The page clock (performance.now) moves with the game too, so sound rate limits and timers act as
// in live play.
//
//   node tools/clips.mjs                  every clip, 1080x1920, into .wrangler/clips/<commit>/
//   node tools/clips.mjs vacuum           the clips whose name contains "vacuum"
//   node tools/clips.mjs --draft          540x960 (about 4 times quicker, for checking a scene)
//   node tools/clips.mjs --wide           16:9, 1920x1080 (draft 960x540), for the trailer: files end _wide
//   node tools/clips.mjs --no-music       the game's effects and room tone only, no music bed (a scene's `music: false` does too);
//                                         the sound is also written as <scene>_s<seed>.wav
//   node tools/clips.mjs --secs=N         film only N seconds (a quick look at a scene's start)
//   node tools/clips.mjs --seed=N         another roll (default: the story's own seed)
//   node tools/clips.mjs --out=DIR        somewhere else
//
// Writes <scene>_s<seed>.mp4 (H.264 + AAC, 30 fps), <scene>_s<seed>-strip.jpg (6 frames) and
// <scene>_s<seed>.check.txt (and a .wav of the filmed sound when the music is off). A scene with `hud: true` keeps
// the game's HUD in the picture (the rest hide it, for room for text). The run fails if a check does: a constant 30 fps, the frame count, sound as long
// as the picture, every frame 1/30 s of game time, the file under 15 MB, and no still over 0.5 s that the scene didn't plan (`still`).
// About 2 s a frame at full size (software GL): a 12 s clip takes about 12 minutes. One page at a time:
// desktop High crashes with 3 or more Chromiums.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { start, openGame, ROOT } from '../tests/lib.mjs';
import { DEFAULT_SEED, seedFor } from '../src/story-random.mjs';

const args = process.argv.slice(2), arg = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const filter = args.find((a) => !a.startsWith('--')) || '';
const draft = args.includes('--draft'), wide = args.includes('--wide'), noMusic = args.includes('--no-music'), baseSeed = arg('seed') ? +arg('seed') : DEFAULT_SEED;
const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT }).toString().trim();
const out = path.resolve(arg('out') || path.join(ROOT, '.wrangler/clips', commit + (draft ? '-draft' : '') + (wide ? '-wide' : '')));
const RATE = 48000, FADE = 0.4;
const ff = (a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { maxBuffer: 1 << 26 }).toString();
const probe = (f, a) => execFileSync('ffprobe', ['-v', 'error', ...a, '-of', 'default=nw=1:nk=1', f]).toString().trim();
fs.mkdirSync(out, { recursive: true });

const env = await start();
let failed = 0;
try {
  // the list (from a plain act 1 page), then one page per clip on its own act
  const list = await openGame(env, { viewport: { width: 400, height: 400 } });
  const clips = (await list.page.evaluate(async () => Object.entries((await import('/tools/clips/all.js')).CLIPS)
    .map(([name, c]) => ({ name, act: c.act, scene: c.scene, query: c.query, secs: c.secs, loop: c.loop !== false, still: c.still || 0, hud: !!c.hud, music: c.music !== false }))))
    .filter((c) => c.name.includes(filter)).map((c) => (arg('secs') ? { ...c, secs: +arg('secs') } : c));
  await list.page.close();
  if (!clips.length) throw new Error(`no clip matches "${filter}"`);
  for (const c of clips) {
    const story = `clips/${c.name}`, seed = seedFor(story, baseSeed), base = `${c.name}_s${seed}${wide ? '_wide' : ''}`, music = c.music && !noMusic;
    const frames = path.join(out, base + '-frames');
    fs.rmSync(frames, { recursive: true, force: true }); fs.mkdirSync(frames, { recursive: true });
    const t0 = Date.now();
    const { page, errors } = await openGame(env, {
      viewport: wide ? { width: 960, height: 540 } : { width: 540, height: 960 }, deviceScaleFactor: draft ? 1 : 2,
      ...(c.query ? { query: c.query } : {}),   // (a land of the new world: '?jungle=1')
      ...(c.act > 1 || c.scene ? { act: { act: c.act || 1, scene: c.scene } } : {}),
    });
    if (!c.hud) await page.addStyleTag({ content: 'body > :not(canvas) { visibility: hidden !important; }' });   // no HUD: room for text
    const preroll = await page.evaluate(async ({ name, seed, RATE, music }) => {
      APT.renderer.setAnimationLoop(null);
      const { gfx } = (await import('/src/stories/kit.js')).G();
      gfx.setQuality('high'); await gfx.ready;
      const { seededRandom } = await import('/src/story-random.mjs');
      const S = await import('/src/sfx.js'), K = await import('/tools/clips/all.js');
      const c = K.CLIPS[name];
      // the page clock follows the game's steps
      let clock = performance.now();
      performance.now = () => clock;
      // fetches and decodes in flight: a step waits for them (the render is paused meanwhile), so a recording
      // starts on the step it would in play instead of whenever this machine finishes decoding it
      let pending = 0;
      const counted = (p) => { pending++; return p.finally(() => { pending--; }); };
      const fetch0 = window.fetch, heard = [];
      window.fetch = (...a) => { const u = String(a[0].url || a[0]); if (/\.mp3/.test(u)) heard.push(u.split('/').pop()); return counted(fetch0(...a)); };
      const dec0 = BaseAudioContext.prototype.decodeAudioData;
      BaseAudioContext.prototype.decodeAudioData = function (...a) { return counted(dec0.apply(this, a)); };
      const idle = async () => { for (let w = 0; pending && w < 3000; w++) await new Promise((r) => setTimeout(r, 10)); };
      // the game's sound, built on an offline context that renders in step (it says "running" so the game plays
      // its recordings into it, as it does to the speakers once sound is on)
      const ctx = new OfflineAudioContext(2, Math.ceil(RATE * ((c.prerollMax || 10) + c.secs + 2)), RATE);
      Object.defineProperty(ctx, 'state', { get: () => 'running' });
      // only this tool resumes the render (ctx.go): a pick's click makes the game call resume() on its sound, which would let the render run on past its next pause
      const go = ctx.resume.bind(ctx); ctx.go = go; ctx.resume = () => Promise.resolve();
      const comp = ctx.createDynamicsCompressor(); comp.connect(ctx.destination);   // as unlock() builds it
      S.preview(ctx, comp);
      if (!music) S.setMusicLevel('off');   // the music's own bus at 0: effects and room tone stay
      let n = 0, started = false;
      window.__clip = { ctx, steps: () => n, clock: () => clock, done: null, heard };
      K.tick.step = async () => {
        await idle();
        clock += 1000 / 60;
        window.GAME.step(1 / 60);
        // the page's animations (CSS and WAAPI: the reward spin's reels, the HUD's) follow the game's clock too, not this machine's
        for (const a of document.getAnimations()) { if (a.__t0 === undefined) { a.__t0 = clock - (a.currentTime || 0); a.pause(); } a.currentTime = clock - a.__t0; }
        n++;
        const reached = ctx.suspend(n / 60);
        if (!started) { started = true; window.__clip.done = ctx.startRendering(); } else ctx.go();
        await reached;
      };
      Math.random = seededRandom(seed);   // the story's own roll
      return K.clipStart(name);
    }, { name: c.name, seed, RATE, music }).catch((e) => ({ error: e.message.split('\n')[0] }));
    if (preroll.error) {   // the moment never came (or the setup threw): no clip, and the run fails
      failed++; console.log(`✗ ${c.name}: ${preroll.error}`);
      await page.close(); fs.rmSync(frames, { recursive: true, force: true }); continue;
    }
    const total = Math.round(c.secs * 30), clocks = [];
    for (let i = 0; i < total; i++) {
      clocks.push(await page.evaluate(async ({ name, i }) => {
        await (await import('/tools/clips/all.js')).clipFrame(name, i);
        window.GAME.render();
        return window.__clip.clock();
      }, { name: c.name, i }));
      await page.screenshot({ path: path.join(frames, `f${String(i).padStart(4, '0')}.png`), timeout: 180000 });
      if (i % 60 === 59) console.log(`  ${c.name}: ${i + 1}/${total} frames`);
    }
    const heard = await page.evaluate(() => [...new Set(window.__clip.heard)]);
    const check = await page.evaluate(async ({ name }) => (await import('/tools/clips/all.js')).CLIPS[name].check(), { name: c.name })
      .catch((e) => ({ ok: false, info: { error: e.message.split('\n')[0] } }));
    // the sound: let the render finish, then hand it over as 16-bit PCM
    const pcm = await page.evaluate(async () => {
      const C = window.__clip; C.ctx.go(); const b = await C.done;
      const L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(b.length * 2);
      for (let i = 0; i < b.length; i++) { o[2 * i] = Math.max(-1, Math.min(1, L[i])) * 32767; o[2 * i + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let s = '';
      for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
      return btoa(s);
    });
    const raw = path.join(frames, 'sound.raw');
    fs.writeFileSync(raw, Buffer.from(pcm, 'base64'));
    await page.close();
    if (!music) ff(['-f', 's16le', '-ar', String(RATE), '-ac', '2', '-ss', (preroll / 60).toFixed(6), '-t', String(c.secs), '-i', raw, path.join(out, base + '.wav')]);   // (the filmed seconds, no loop seam)

    // ffmpeg: filmed seconds only (the sound from the end of the pre-roll), then the loop seam
    const mp4 = path.join(out, base + '.mp4'), from = (preroll / 60).toFixed(6), len = c.secs;
    const pcmIn = (ss, t) => ['-f', 's16le', '-ar', String(RATE), '-ac', '2', '-ss', (+from + ss).toFixed(6), '-t', String(t), '-i', raw];
    const inputs = ['-framerate', '30', '-i', path.join(frames, 'f%04d.png'), ...pcmIn(0, len)];
    const enc = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '20', '-maxrate', '7.5M', '-bufsize', '15M', '-profile:v', 'high',   // (7.5 Mb/s at most, plus 192 kb/s sound: a 15 s clip stays under 15 MB)
     '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '192k', '-ar', String(RATE), '-movflags', '+faststart'];
    if (c.loop) {
      // the clip opens FADE s in and its last FADE s melt into that opening, so it plays round without a seam
      const f = `[0:v]split[va][vb];[va]trim=${FADE}:${len},setpts=PTS-STARTPTS[a];[vb]trim=0:${FADE},setpts=PTS-STARTPTS[b];` +
        `[a][b]xfade=transition=fade:duration=${FADE}:offset=${(len - 2 * FADE).toFixed(3)},format=yuv420p[v];` +
        `[2:a][3:a]acrossfade=d=${FADE}:c1=tri:c2=tri[au]`;   // (the sound's two pieces as two inputs: asplit + atrim into acrossfade stalls)
      ff(['-framerate', '30', '-i', path.join(frames, 'f%04d.png'), ...pcmIn(0, len), ...pcmIn(FADE, len - FADE), ...pcmIn(0, FADE), '-filter_complex', f, '-map', '[v]', '-map', '[au]', ...enc, mp4]);
    } else ff([...inputs, '-map', '0:v', '-map', '1:a', ...enc, mp4]);
    const strip = path.join(out, base + '-strip.jpg');
    ff(['-i', mp4, '-vf', `select='not(mod(n\\,${Math.floor(total / 6)}))',scale=270:-1,tile=6x1`, '-frames:v', '1', strip]);

    // the checks
    const want = Math.round((c.loop ? len - FADE : len) * 30);
    const nb = +probe(mp4, ['-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames']);
    const rate = probe(mp4, ['-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate,avg_frame_rate']).split('\n');
    const vDur = +probe(mp4, ['-select_streams', 'v:0', '-show_entries', 'stream=duration']), aDur = +probe(mp4, ['-select_streams', 'a:0', '-show_entries', 'stream=duration']);
    const steps = clocks.slice(1).map((t, i) => t - clocks[i]), even = steps.every((d) => Math.abs(d - 1000 / 30) < 1e-6);
    const freeze = spawnSync('ffmpeg', ['-hide_banner', '-i', mp4, '-vf', 'freezedetect=n=0.002:d=0.5', '-map', '0:v', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const stillSecs = [...freeze.matchAll(/freeze_duration: ([\d.]+)/g)].reduce((t, m) => t + +m[1], 0);
    const lines = [
      [rate.every((r) => r === '30/1'), `frame rate constant 30/1 (${rate.join(', ')})`],
      [nb === want, `frames ${nb}, want ${want}`],
      [Math.abs(vDur - aDur) < 0.05, `sound ${aDur.toFixed(3)} s, picture ${vDur.toFixed(3)} s`],
      [even, `every frame 1/30 s of game time (${clocks.length} frames, steps ${Math.min(...steps).toFixed(3)} to ${Math.max(...steps).toFixed(3)} ms)`],
      [stillSecs <= c.still + 0.05, `stills over 0.5 s: ${stillSecs.toFixed(2)} s, planned ${c.still} s`],
      [!heard.some((h) => /encore-around-the-world/.test(h)), `recordings loaded into the sound: ${heard.join(', ') || 'none'} (never the Encore song: it has no licence)`],
      [fs.statSync(mp4).size < 15e6, `file ${(fs.statSync(mp4).size / 1e6).toFixed(1)} MB, under 15 MB`],
      [check.ok, `the moment happened (story check): ${JSON.stringify(check.info)}`],
    ];
    const bad = lines.filter((l) => !l[0]).length;
    failed += bad ? 1 : 0;
    const report = [`${c.name}  seed ${seed}  commit ${commit}  pre-roll ${from} s  ${wide ? (draft ? 'draft 960x540' : '1920x1080') : (draft ? 'draft 540x960' : '1080x1920')}  ${music ? 'with music' : 'effects only'}${c.hud ? '  HUD' : ''}`, ...lines.map(([g, t]) => `${g ? 'ok  ' : 'FAIL'} ${t}`), ...(errors.length ? ['page errors:', ...errors.slice(0, 5)] : [])].join('\n');
    fs.writeFileSync(path.join(out, base + '.check.txt'), report + '\n');
    console.log(`${bad ? '✗' : '✓'} ${mp4}  (${Math.round((Date.now() - t0) / 1000)} s)\n${report.replace(/^/gm, '    ')}`);
    if (!bad) fs.rmSync(frames, { recursive: true, force: true });   // (kept when a check fails, to look at)
  }
} finally { await env.close(); }
process.exit(failed ? 1 : 0);
