// The trailer cut: lays films from tools/clips.mjs on the bar grid of tools/trailer-cut.json, draws the text cards
// and the clock, mixes the music over the game's own effects, and writes the files with checks. ffmpeg only.
//
//   node tools/trailer.mjs                     all outputs (main, vertical, loop) into /mnt/project-files/trailer/cut/
//   node tools/trailer.mjs vertical            one output (a name from the cut list's "outputs")
//   node tools/trailer.mjs --draft             half size, quick encode (film the clips with --draft too)
//   node tools/trailer.mjs --music=FILE        the track (60 s cut to the 32-bar map; default: the cut list's "music")
//   node tools/trailer.mjs --clips=DIR         where the films are (default: the cut list's "clips")
//   node tools/trailer.mjs --out=DIR --cut=FILE
//
// The films: `node tools/clips.mjs <scene> --wide --no-music --out=DIR` (the main cut and the loop) and
// `node tools/clips.mjs <scene> --no-music --out=DIR` (the vertical cut, filmed in portrait). Each film is
// <scene>_s<seed>[_wide].mp4 with its effects as .wav beside it; a missing one is listed with the command.
//
// The cut list: one object per output ({ size, bars, musicBar, maxrate, shots }) and per shot
// { bar, bars, scene, seed, in, text, clock, hud, flash, cut }. `bar` is where the shot starts (1 is the first
// bar, 1.5 half way through it) and `bars` how long (a beat is 0.25): a bar is 4 beats at `bpm`, so 128 BPM is
// 1.875 s and 32 bars exactly 60.0 s (1800 frames at 30). A shot's frames run from round((bar-1)*56.25) to
// round((bar-1+bars)*56.25), so shots never drift off the bar line, and together must cover the output with no gap.
// `in`: seconds into the film. `seed`: the number in the film's file name (left out when one film matches).
// `text`: a string (a kinetic card: capitals that slam in and hold still, at most 5 words) or a list of { t, beat, beats, style } (the end card;
// `beat` and `beats` count from the shot's start and must end inside the shot; styles lower | title | sub;
// `fade`: both (default) | in | out | none; `x`: the text's middle as a share of the width, default 0.5). A card over several shots is repeated on each, with `fade` in, none…, out. `clock`: "12:00 AM" in a corner.
// `hud`: whether the film shows the game's HUD (checked against the film's report). `flash: true`: ends on white;
// `flashIn: true`: starts from white; `punch: true`: a quick zoom punch as the shot starts; `speed`: 0.5 plays the
// film at half speed (silent).
// The music's bars start at `musicBar` of the track. The effects sit about 12 dB under it, the mix is
// normalised to -14 LUFS (peak -1 dB), and the run fails if length, loudness, size or frame rate is off.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const FPS = 30, RATE = 48000, BEAT_GAIN = 10 ** (-12 / 20);
const HERE = path.dirname(fileURLToPath(import.meta.url));

// --- the grid (exported for tests/trailer.test.mjs)
export const barFrames = (bar, bpm) => (bar * 240 * FPS) / bpm;          // a bar is 4 beats of 60/bpm s
export const frameSpan = (s, bpm) => [Math.round(barFrames(s.bar - 1, bpm)), Math.round(barFrames(s.bar - 1 + s.bars, bpm))];
const wordCount = (t) => t.trim().split(/\s+/).length;
const cards = (s) => (s.text === undefined ? [] : typeof s.text === 'string' ? [{ t: s.text, style: 'lower' }]
  : s.text.map((x) => (typeof x === 'string' ? { t: x, style: 'sub' } : { style: 'sub', ...x })));

// problems with one output of the cut list, as text (empty when it is sound)
export function validate(name, o, bpm) {
  const bad = [], total = Math.round(barFrames(o.bars, bpm));
  let at = 0;
  for (const [i, s] of o.shots.entries()) {
    const [a, b] = frameSpan(s, bpm), id = `${name} shot ${i + 1} (${s.scene})`;
    if (a !== at) bad.push(`${id}: starts at frame ${a}, the last shot ended at ${at}`);
    if (b <= a) bad.push(`${id}: no frames`);
    at = b;
    for (const c of cards(s)) {
      if (c.style === 'lower' && wordCount(c.t) > 5) bad.push(`${id}: card "${c.t}" is over 5 words`);
      if ((c.beat || 0) + (c.beats || 0) > s.bars * 4 + 1e-9) bad.push(`${id}: card "${c.t}" runs past the shot (beat ${c.beat || 0} + ${c.beats} beats, the shot is ${s.bars * 4}); repeat it on the next shots`);
    }
  }
  if (at !== total) bad.push(`${name}: shots end at frame ${at}, the output is ${total} frames (${o.bars} bars)`);
  return bad;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

async function main() {
  const args = process.argv.slice(2), arg = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const draft = args.includes('--draft'), want = args.find((a) => !a.startsWith('--'));
  const cut = JSON.parse(fs.readFileSync(arg('cut') || path.join(HERE, 'trailer-cut.json'), 'utf8'));
  const out = path.resolve(arg('out') || cut.out), clipsDir = path.resolve(arg('clips') || cut.clips), music = path.resolve(arg('music') || cut.music);
  const bpm = cut.bpm, names = Object.keys(cut.outputs).filter((n) => !want || n === want);
  if (!names.length) throw new Error(`no output "${want}" in the cut list (${Object.keys(cut.outputs).join(', ')})`);
  const run = (cmd, a, o = {}) => execFileSync(cmd, a, { maxBuffer: 1 << 28, ...o });
  const ff = (a) => run('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
  const probe = (f, a) => run('ffprobe', ['-v', 'error', ...a, '-of', 'default=nw=1:nk=1', f]).toString().trim();
  const pcm = (a) => { const b = run('ffmpeg', ['-loglevel', 'error', ...a, '-f', 'f32le', '-ac', '2', '-ar', String(RATE), '-']); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3))); };
  const font = path.join(HERE, 'trailer-font.ttf');
  fs.mkdirSync(out, { recursive: true });
  let failed = 0;

  // everything the cut needs, found first so one run lists every missing film
  const problems = [];
  for (const n of names) problems.push(...validate(n, cut.outputs[n], bpm));
  if (!fs.existsSync(music)) problems.push(`music not found: ${music} (--music=FILE)`);
  const film = (o, s) => {
    if (!s.scene) return null;
    const tail = o.wide ? '_wide' : '', hit = fs.existsSync(clipsDir) ? fs.readdirSync(clipsDir).filter((f) => f.endsWith(`${tail}.mp4`) && f.startsWith(`${s.scene}_s`) && /^\d+$/.test(f.slice(s.scene.length + 2, f.length - 4 - tail.length))
      && (s.seed === undefined || f === `${s.scene}_s${s.seed}${tail}.mp4`)) : [];
    if (hit.length === 1) return path.join(clipsDir, hit[0]);
    problems.push(`${s.scene}${s.seed ? ' seed ' + s.seed : ''}: ${hit.length ? 'several films, name a seed' : 'no film'}. node tools/clips.mjs ${s.scene} ${o.wide ? '--wide ' : ''}--no-music${draft ? ' --draft' : ''} --out=${clipsDir}`);
  };
  for (const n of names) for (const s of cut.outputs[n].shots) s.file = film(cut.outputs[n], s);
  if (problems.length) { console.log(problems.map((p) => '✗ ' + p).join('\n')); process.exit(1); }

  for (const n of names) {
    const o = cut.outputs[n], [W0, H0] = o.size, k = draft ? 0.5 : 1, W = W0 * k, H = H0 * k, unit = Math.min(W, H);
    const total = Math.round(barFrames(o.bars, bpm)), secs = total / FPS, work = path.join(out, `${n}-work`), t0 = Date.now();
    fs.rmSync(work, { recursive: true, force: true }); fs.mkdirSync(work, { recursive: true });
    const report = [], lines = [];

    // 1. each shot: the film's seconds, scaled, with its cards and clock, at an exact frame count
    const parts = [];
    for (const [i, s] of o.shots.entries()) {
      const [a, b] = frameSpan(s, bpm), n_ = b - a, dur = n_ / FPS, f = [];
      const have = s.file && +probe(s.file, ['-select_streams', 'v:0', '-show_entries', 'format=duration', '-show_entries', 'stream=duration']);
      if (s.file && (s.in || 0) + dur * (s.speed || 1) > have + 0.05) throw new Error(`${s.scene}: the film is ${have.toFixed(2)} s, the shot wants ${(s.in || 0).toFixed(2)} to ${((s.in || 0) + dur).toFixed(2)} s`);
      if (s.file && s.hud !== undefined) { const at = s.file.replace(/\.mp4$/, '.check.txt'), rep = fs.existsSync(at) ? fs.readFileSync(at, 'utf8') : '' /* no report beside the film: the check fails, the cut is still made */; lines.push([/ {2}HUD$/.test(rep.split('\n')[0]) === s.hud, `${s.scene}: HUD ${s.hud ? 'shown' : 'hidden'} in the film`]); }
      if (s.file && s.speed) f.push(`setpts=PTS/${s.speed}`, `framerate=fps=${FPS}`);   // slow motion (speed under 1): the film's seconds stretched, frames blended; its effects are left out of the mix
      if (s.file) f.push(`scale=${W}:${H}:flags=lanczos`, `fps=${FPS}`, 'setsar=1');   // (a shot with no scene is black)
      // a zoom punch on the cut: 14% in, back out over a quarter second (under the cards, which stay still)
      if (s.file && s.punch) f.push(`scale=w='2*trunc(${W}*(1+0.14*pow(max(0,1-t/0.25),2))/2)':h='2*trunc(${H}*(1+0.14*pow(max(0,1-t/0.25),2))/2)':eval=frame:flags=bilinear`, `crop=${W}:${H}`);
      if (s.flashIn) f.push(`fade=t=in:st=0:d=${(4 / FPS).toFixed(4)}:color=white`);
      const draw = (text, size, x, y, extra, from, to, fade = 'both') => {
        const file = path.join(work, `t${i}-${draw.n = (draw.n || 0) + 1}.txt`); fs.writeFileSync(file, text);
        const fit = Math.min(size, (0.88 * W) / (text.length * 0.55));   // (a long line shrinks to fit the width)
        f.push(`drawtext=fontfile=${font}:textfile=${file}:fontsize=${fit.toFixed(1)}:fontcolor=white:x=${x}:y=${y}:${extra}:enable='between(t,${from},${to})':alpha='min(1,min(${fade === 'in' || fade === 'both' ? `(t-${from})/0.15` : 1},${fade === 'out' || fade === 'both' ? `(${to}-t)/0.15` : 1}))'`);
      };
      // a kinetic card: capitals that slam in (1.9x down to size in 0.18 s), then hold still, and cut out fast
      const slam = (text, size, x, y, from, to, fade = 'both') => {
        const file = path.join(work, `t${i}-${draw.n = (draw.n || 0) + 1}.txt`); fs.writeFileSync(file, text.toUpperCase());
        const fit = Math.min(size, (0.86 * W) / (text.length * 0.62)), into = fade === 'in' || fade === 'both';
        const grow = `${fit.toFixed(1)}*(1${into ? `+0.9*pow(max(0,1-(t-${from})/0.18),2)` : ''})`;
        f.push(`drawtext=fontfile=${font}:textfile=${file}:fontsize='${grow}':fontcolor=white:bordercolor=black@0.85:borderw=${Math.max(2, Math.round(fit * 0.07))}:x=${x}:y=${y}-text_h/2:enable='between(t,${from},${to})':alpha='min(1,min(${into ? `(t-${from})/0.06` : 1},${fade === 'out' || fade === 'both' ? `(${to}-t)/0.08` : 1}))'`);
      };
      for (const c of cards(s)) {
        const from = ((c.beat || 0) * 60) / bpm, to = c.beats ? from + (c.beats * 60) / bpm : dur;
        if (c.style === 'title') slam(c.t, unit * 0.16, c.x == null ? '(w-text_w)/2' : `w*${c.x}-text_w/2`, `${(H * 0.42).toFixed(0)}`, from, to, c.fade);
        else if (c.style === 'sub') draw(c.t, unit * 0.05, c.x == null ? '(w-text_w)/2' : `w*${c.x}-text_w/2`, `${(H * (c.y ?? 0.55)).toFixed(0)}`, `shadowcolor=black@0.6:shadowx=2:shadowy=2`, from, to, c.fade);
        else slam(c.t, unit * 0.13, c.x == null ? '(w-text_w)/2' : `w*${c.x}-text_w/2`, `${(H * (c.y ?? 0.74)).toFixed(0)}`, from, to, c.fade);
      }
      if (s.clock) draw(s.clock, unit * 0.04, `w-text_w-${Math.round(W * 0.03)}`, `${Math.round(H * 0.04)}`, 'shadowcolor=black@0.7:shadowx=2:shadowy=2', 0, dur);
      if (s.flash) f.push(`fade=t=out:st=${(dur - 4 / FPS).toFixed(4)}:d=${(4 / FPS).toFixed(4)}:color=white`);
      f.push('format=yuv420p');
      const script = path.join(work, `f${i}.txt`); fs.writeFileSync(script, f.join(',\n'));
      const part = path.join(work, `s${String(i).padStart(2, '0')}.mkv`);
      ff([...(s.file ? ['-ss', String(s.in || 0), '-i', s.file] : ['-f', 'lavfi', '-i', `color=c=black:s=${W}x${H}:r=${FPS}`]), '-an', '-filter_script:v', script, '-frames:v', String(n_), '-c:v', 'libx264', '-crf', '8', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', part]);
      parts.push(part);
    }
    fs.writeFileSync(path.join(work, 'list.txt'), parts.map((p) => `file '${p}'`).join('\n'));

    // 2. the sound: the track from musicBar, the shots' effects under it, mixed as samples
    const need = Math.round((total / FPS) * RATE), mix = new Float32Array(need * 2);
    const bar = (240 / bpm), fxGain = cut.effectDb === undefined ? BEAT_GAIN : 10 ** (cut.effectDb / 20), track = pcm(['-ss', ((o.musicBar - 1) * bar + (cut.musicOffset || 0)).toFixed(6), '-t', secs.toFixed(6), '-i', music]);
    mix.set(track.subarray(0, mix.length));
    lines.push([track.length >= mix.length - 2 * (RATE / FPS), `music long enough: ${(track.length / 2 / RATE).toFixed(2)} s of ${secs.toFixed(2)} s`]);
    let fx = 0;
    for (const s of o.shots) {
      const wav = s.file?.replace(/\.mp4$/, '.wav');
      if (!wav || !fs.existsSync(wav) || s.speed) continue;
      const [a, b] = frameSpan(s, bpm), len = (b - a) / FPS, e = pcm(['-ss', String(s.in || 0), '-t', len.toFixed(6), '-i', wav]), at = Math.round((a / FPS) * RATE) * 2, ramp = Math.round(RATE * 0.008);
      for (let j = 0; j < e.length && at + j < mix.length; j++) {
        const fr = j >> 1, g = Math.min(1, fr / ramp, (e.length / 2 - fr) / ramp);   // 8 ms in and out: no click at a cut
        mix[at + j] += e[j] * fxGain * g;
      }
      fx++;
    }
    lines.push([true, `effects from ${fx} of ${o.shots.length} shots, gain relative to source: ${cut.effectDb ?? -12} dB`]);
    const raw = path.join(work, 'mix.f32'); fs.writeFileSync(raw, Buffer.from(mix.buffer));
    const rawIn = ['-f', 'f32le', '-ar', String(RATE), '-ac', '2', '-i', raw];
    const m = spawnSync('ffmpeg', ['-hide_banner', ...rawIn, '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const ms = JSON.parse(m.slice(m.lastIndexOf('{')));
    const norm = `volume=${(-14 - +ms.input_i).toFixed(2)}dB,alimiter=limit=0.75:attack=5:release=50:level=false`;   // a plain gain to -14 LUFS (measured above), then a limiter 2.5 dB under full scale; the AAC is 320k because ffmpeg's encoder overshoots the drop by 3 dB at 192k: loudnorm's own modes let the drop's first hits through

    // 3. one encode: the shots end to end, the mix, exactly `total` frames
    const mp4 = path.join(out, `${n}.mp4`), rate = o.maxrate || (draft ? '4M' : '12M');
    ff(['-f', 'concat', '-safe', '0', '-i', path.join(work, 'list.txt'), ...rawIn, '-af', norm, '-map', '0:v', '-map', '1:a', '-frames:v', String(total), '-r', String(FPS),
      '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'slow', '-crf', draft ? '24' : '18', '-maxrate', rate, '-bufsize', `${parseFloat(rate) * 2}M`, '-profile:v', 'high', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '320k', '-ar', String(RATE), '-t', secs.toFixed(6), '-movflags', '+faststart', mp4]);

    // 4. the checks
    const nb = +probe(mp4, ['-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames']);
    const rates = probe(mp4, ['-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate,avg_frame_rate']).split('\n');
    const vDur = +probe(mp4, ['-select_streams', 'v:0', '-show_entries', 'stream=duration']), aDur = +probe(mp4, ['-select_streams', 'a:0', '-show_entries', 'stream=duration']);
    const size = probe(mp4, ['-select_streams', 'v:0', '-show_entries', 'stream=width,height']).split('\n').join('x');
    const e = spawnSync('ffmpeg', ['-hide_banner', '-i', mp4, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const sum = e.slice(e.lastIndexOf('Summary:')), lufs = +/I:\s+(-?[\d.]+) LUFS/.exec(sum)?.[1], peak = +/Peak:\s+(-?[\d.]+) dBFS/.exec(sum)?.[1];
    const mb = fs.statSync(mp4).size / 1e6;
    lines.push(
      [nb === total, `frames ${nb}, want ${total} (${o.bars} bars at ${bpm} BPM = ${secs.toFixed(3)} s)`],
      [Math.abs(vDur - secs) < 1e-3 && Math.abs(aDur - secs) < 0.05, `picture ${vDur.toFixed(3)} s, sound ${aDur.toFixed(3)} s, want ${secs.toFixed(3)} s`],
      [rates.every((r) => r === `${FPS}/1`), `constant frame rate ${rates.join(', ')}`],
      [size === `${W}x${H}`, `size ${size}, want ${W}x${H}`],
      [Math.abs(lufs + 14) <= 1, `loudness ${lufs} LUFS, want -14 (within 1)`],
      [peak <= -0.5, `sample peak ${peak} dBFS, aimed at -1, fails over -0.5 (AAC can overshoot a little)`],
      [mb < (o.maxMB || Infinity), `file ${mb.toFixed(1)} MB${o.maxMB ? `, under ${o.maxMB} MB` : ''}`]);
    if (o.thumb !== undefined) ff(['-ss', String(o.thumb), '-i', mp4, '-frames:v', '1', '-q:v', '2', path.join(out, `${n}-thumbnail.jpg`)]);
    const bad = lines.filter((l) => !l[0]).length; failed += bad ? 1 : 0;
    report.push(`${n}  ${draft ? 'draft ' : ''}${W}x${H}  ${total} frames  commit ${(() => { try { return run('git', ['rev-parse', '--short', 'HEAD'], { cwd: HERE }).toString().trim(); } catch { return '?'; } })()}`, ...lines.map(([g, t]) => `${g ? 'ok  ' : 'FAIL'} ${t}`));
    fs.writeFileSync(path.join(out, `${n}.check.txt`), report.join('\n') + '\n');
    console.log(`${bad ? '✗' : '✓'} ${mp4}  (${Math.round((Date.now() - t0) / 1000)} s)\n${report.join('\n').replace(/^/gm, '    ')}`);
    if (!bad) fs.rmSync(work, { recursive: true, force: true });   // (kept when a check fails, to look at)
  }
  fs.writeFileSync(path.join(out, 'description-credit.txt'), `${cut.credit}\n`);
  process.exit(failed ? 1 : 0);
}
