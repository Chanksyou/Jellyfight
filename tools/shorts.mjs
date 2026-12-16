// Shorts: captioned 9:16 clips for YouTube Shorts, Reels and TikTok, cut from the films tools/clips.mjs makes
// (the trailer's scenes, filmed in portrait with `--no-music`). Nothing is posted: the files and a posts.md
// (title, caption, hashtags, tagged link for each) are written for the owner to upload.
//
//   node tools/shorts.mjs                 every short in tools/shorts.json into /mnt/project-files/trailer/shorts/
//   node tools/shorts.mjs kettle          one short (its id)
//   node tools/shorts.mjs --draft         half size, quick encode
//   node tools/shorts.mjs --clips=DIR --out=DIR --list=FILE
//
// Only films made with --no-music count (they alone leave a .wav beside the .mp4), so no music bed gets in.
// A short is { id, scene, seed?, in, secs, title, text: [{ t, from, to }], tags }. Captions are burned in,
// at most 6 words, and the first one starts inside 1 s (the hook). The sound is the film's own game sound,
// normalised to -14 LUFS. No music, so nothing here carries the Encore song; Encore scenes are refused.
// Checks (the run fails on a miss): 1080x1920, 30 fps, length, a sound track, loudness, under 50 MB.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const MAX_WORDS = 6, MAX_SECS = 60, REFUSED = /encore|stage|laser/i;

// problems with one short, as text (empty when it is sound)
export function validate(s) {
  const bad = [], id = `short "${s.id}"`;
  if (!/^[a-z0-9-]+$/.test(s.id || '')) bad.push(`${id}: id must be letters, digits and -`);
  if (!s.scene) bad.push(`${id}: no scene`);
  else if (REFUSED.test(s.scene)) bad.push(`${id}: scene ${s.scene} is the Encore (its song is not cleared)`);
  if (!(s.secs > 0 && s.secs <= MAX_SECS)) bad.push(`${id}: secs must be 1 to ${MAX_SECS}`);
  if (!s.title) bad.push(`${id}: no title`);
  if (!s.text?.length) bad.push(`${id}: no captions`);
  else if (!(s.text[0].from < 1)) bad.push(`${id}: the first caption must start inside 1 s (the hook)`);
  for (const c of s.text || []) {
    if (c.t.trim().split(/\s+/).length > MAX_WORDS) bad.push(`${id}: caption "${c.t}" is over ${MAX_WORDS} words`);
    if (!(c.from >= 0 && c.to > c.from && c.to <= s.secs)) bad.push(`${id}: caption "${c.t}" runs ${c.from} to ${c.to} s, outside the ${s.secs} s short`);
  }
  return bad;
}

// the post text for one short
export const post = (s, link) => `## ${s.title}\n\n${s.title}. Free in your browser, no download: ${link}${s.id}\n\n${(s.tags || []).map((t) => '#' + t).join(' ')}\n`;

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

async function main() {
  const args = process.argv.slice(2), arg = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  const draft = args.includes('--draft'), want = args.find((a) => !a.startsWith('--'));
  const list = JSON.parse(fs.readFileSync(arg('list') || path.join(HERE, 'shorts.json'), 'utf8'));
  const clipsDir = path.resolve(arg('clips') || list.clips), out = path.resolve(arg('out') || list.out);
  const shorts = list.shorts.filter((s) => !want || s.id === want);
  if (!shorts.length) throw new Error(`no short "${want}" (${list.shorts.map((s) => s.id).join(', ')})`);
  const run = (cmd, a) => execFileSync(cmd, a, { maxBuffer: 1 << 28 });
  const ff = (a) => run('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
  const probe = (f, a) => run('ffprobe', ['-v', 'error', ...a, '-of', 'default=nw=1:nk=1', f]).toString().trim();
  const font = path.join(HERE, 'trailer-font.ttf');
  const problems = shorts.flatMap(validate);
  const film = (s) => {
    const hit = fs.existsSync(clipsDir) ? fs.readdirSync(clipsDir).filter((f) => !f.endsWith('_wide.mp4') && f.endsWith('.mp4') && f.startsWith(`${s.scene}_s`)
      && /^\d+$/.test(f.slice(s.scene.length + 2, -4)) && fs.existsSync(path.join(clipsDir, f.replace(/\.mp4$/, '.wav'))) && (s.seed === undefined || f === `${s.scene}_s${s.seed}.mp4`)) : [];
    if (hit.length === 1) return path.join(clipsDir, hit[0]);
    problems.push(`${s.scene}: ${hit.length ? 'several films, name a seed' : 'no film'}. node tools/clips.mjs ${s.scene} --no-music${draft ? ' --draft' : ''} --out=${clipsDir}`);
  };
  for (const s of shorts) if (!validate(s).length) s.file = film(s);
  if (problems.length) { console.log(problems.map((p) => '✗ ' + p).join('\n')); process.exit(1); }
  fs.mkdirSync(out, { recursive: true });
  let failed = 0;
  const W = draft ? 540 : 1080, H = draft ? 960 : 1920;
  for (const s of shorts) {
    const have = +probe(s.file, ['-select_streams', 'v:0', '-show_entries', 'format=duration']);
    if ((s.in || 0) + s.secs > have + 0.05) throw new Error(`${s.scene}: the film is ${have.toFixed(2)} s, the short wants ${(s.in || 0)} to ${(s.in || 0) + s.secs} s`);
    const work = path.join(out, `${s.id}-work`); fs.mkdirSync(work, { recursive: true });
    const f = [`scale=${W}:${H}:flags=lanczos`, 'fps=30', 'setsar=1'];
    for (const [i, c] of s.text.entries()) {
      const file = path.join(work, `c${i}.txt`); fs.writeFileSync(file, c.t);
      const size = Math.min(W * 0.075, (0.88 * W) / (c.t.length * 0.55));
      f.push(`drawtext=fontfile=${font}:textfile=${file}:fontsize=${size.toFixed(1)}:fontcolor=white:x=(w-text_w)/2:y=h*0.72:box=1:boxcolor=black@0.45:boxborderw=${Math.round(W * 0.02)}:enable='between(t,${c.from},${c.to})':alpha='min(1,min((t-${c.from})/0.15,(${c.to}-t)/0.15))'`);
    }
    f.push('format=yuv420p');
    const raw = path.join(work, 'cut.mkv'), mp4 = path.join(out, `${s.id}.mp4`);
    ff(['-ss', String(s.in || 0), '-t', String(s.secs), '-i', s.file, '-vf', f.join(','), '-af', 'aresample=48000', '-c:v', 'libx264', '-crf', '8', '-preset', 'veryfast', '-c:a', 'pcm_s16le', raw]);
    const m = spawnSync('ffmpeg', ['-hide_banner', '-i', raw, '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const ms = JSON.parse(m.slice(m.lastIndexOf('{')));
    const norm = `loudnorm=I=-14:TP=-1:LRA=11:measured_I=${ms.input_i}:measured_TP=${ms.input_tp}:measured_LRA=${ms.input_lra}:measured_thresh=${ms.input_thresh}:offset=${ms.target_offset}:linear=true`;
    ff(['-i', raw, '-af', norm, '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'slow', '-crf', draft ? '24' : '19', '-maxrate', '8M', '-bufsize', '16M', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-r', '30', '-movflags', '+faststart', mp4]);
    const size = probe(mp4, ['-select_streams', 'v:0', '-show_entries', 'stream=width,height']).split('\n').join('x');
    const rate = probe(mp4, ['-select_streams', 'v:0', '-show_entries', 'stream=r_frame_rate']);
    const dur = +probe(mp4, ['-show_entries', 'format=duration']), audio = probe(mp4, ['-select_streams', 'a:0', '-show_entries', 'stream=codec_name']);
    const e = spawnSync('ffmpeg', ['-hide_banner', '-i', mp4, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' }).stderr;
    const lufs = +/I:\s+(-?[\d.]+) LUFS/.exec(e.slice(e.lastIndexOf('Summary:')))?.[1], mb = fs.statSync(mp4).size / 1e6;
    const lines = [[size === `${W}x${H}`, `size ${size}, want ${W}x${H}`], [rate === '30/1', `frame rate ${rate}`], [Math.abs(dur - s.secs) < 0.1, `length ${dur.toFixed(2)} s, want ${s.secs}`],
      [!!audio, 'has a sound track'], [Math.abs(lufs + 14) <= 1.5, `loudness ${lufs} LUFS, want -14`], [mb < 50, `file ${mb.toFixed(1)} MB, under 50`]];
    const bad = lines.filter((l) => !l[0]).length; failed += bad ? 1 : 0;
    console.log(`${bad ? '✗' : '✓'} ${mp4}\n${lines.map(([g, t]) => `    ${g ? 'ok  ' : 'FAIL'} ${t}`).join('\n')}`);
    if (!bad) fs.rmSync(work, { recursive: true, force: true });
  }
  fs.writeFileSync(path.join(out, 'posts.md'), `# Posts (nothing is sent: copy these when uploading)\n\n${list.shorts.map((s) => post(s, list.link)).join('\n')}`);
  process.exit(failed ? 1 : 0);
}
