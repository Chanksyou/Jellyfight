// Makes a sound pack smaller without touching a sample of its sound (docs/agents/sound.md, Budgets): the empty MP3 frames in the silence between
// its takes are cut out of the file and the rest is copied byte for byte, so nothing is encoded again. Moves each take's start in packs.json with it.
// The last two empty frames stay in each silence: the sound before rings out in them, and the one after may keep the first 511 of its bytes there.
// So do the file's own first frame and at least 55 ms between takes. Then it decodes both files and stops, with nothing written, unless every take comes out the same to the last bit. Needs ffmpeg.
//
//   node tools/tighten.mjs <pack> [<pack>…]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../assets/audio'), list = path.join(OUT, 'packs.json');
const RATE = 48000, FRAME = 1152, KEEP = 2, GAP = 0.055 * RATE, KBPS = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const packs = JSON.parse(fs.readFileSync(list, 'utf8'));
const crc16 = (b, c = 0) => { for (const v of b) { c ^= v; for (let i = 0; i < 8; i++) c = c & 1 ? (c >> 1) ^ 0xa001 : c >> 1; } return c; };
const decode = (b) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', '-', '-f', 'f32le', '-'], { input: b, maxBuffer: 1 << 30 }); if (r.status) throw new Error(String(r.stderr)); return r.stdout; };

for (const name of process.argv.slice(2)) {
  const pack = packs[name], file = path.join(OUT, pack.file), old = fs.readFileSync(file), takes = Object.values(pack.roles).flatMap((r) => r.takes).sort((a, b) => a.start - b.start);
  // the frames: where each is, and whether it holds nothing (mono: both granules' part2_3_length are 0)
  let at = old.toString('latin1', 0, 3) === 'ID3' ? 10 + (old[6] << 21 | old[7] << 14 | old[8] << 7 | old[9]) : 0;
  const head = at, frames = [];
  for (; at < old.length; at += frames.at(-1).data.length) {
    if (old[at] !== 0xff || (old[at + 1] & 0xfe) !== 0xfa || (old[at + 2] & 0x0c) !== 4 || old[at + 3] >> 6 !== 3) throw new Error(`${name}: not a mono 48 kHz MP3 frame at ${at}`);
    const data = Buffer.from(old.subarray(at, at + 3 * KBPS[old[at + 2] >> 4] + (old[at + 2] >> 1 & 1))), side = BigInt('0x' + data.subarray(4, 21).toString('hex')), bits = (from) => Number(side >> BigInt(136 - from - 12) & 4095n);
    frames.push({ data, empty: !bits(18) && !bits(77) });
  }
  const info = frames.shift().data, tag = info.indexOf('Info'); if (tag < 0) throw new Error(`${name}: no Info frame`);   // (what a decoder reads the length from)
  // each run of empty frames, cut but for its last two (and the file's first)
  const cut = [], delay = (info[tag + 141] << 4 | info[tag + 142] >> 4) + 529;   // (decoded frame i starts at FRAME * i - delay)
  for (let i = 0; i < frames.length; i++) {
    if (!frames[i].empty) continue;
    let end = i; while (frames[end]?.empty) end++;
    const pos = FRAME * i - delay, next = takes.find((t) => t.start * RATE > pos), prev = takes.findLast((t) => t.start * RATE <= pos), room = next && prev ? Math.floor(((next.start - prev.start - prev.length) * RATE - GAP) / FRAME) : Infinity;
    const from = Math.max(i, 1), n = Math.max(0, Math.min(end - from - KEEP, room)); for (let k = 0; k < n; k++) cut.push(from + k); i = end;
  }
  const gone = new Set(cut), kept = frames.filter((_, i) => !gone.has(i)).map((f) => f.data), sound = Buffer.concat(kept);
  info.writeUInt32BE(kept.length, tag + 8); info.writeUInt32BE(info.length + sound.length, tag + 12);
  for (let i = 0; i < 100; i++) info[tag + 16 + i] = Math.floor(i * 2.56);
  info.writeUInt32BE(info.length + sound.length, tag + 148); info.writeUInt16BE(crc16(sound), tag + 152); info.writeUInt16BE(crc16(info.subarray(0, tag + 154)), tag + 154);
  const made = Buffer.concat([old.subarray(0, head), info, sound]), was = decode(old), is = decode(made);
  for (const t of takes) {
    const from = Math.round(t.start * RATE), moved = cut.filter((i) => FRAME * i - delay < from).length * FRAME, n = Math.round(t.length * RATE);
    if (was.subarray(from * 4, (from + n) * 4).compare(is.subarray((from - moved) * 4, (from - moved + n) * 4))) throw new Error(`${name}: the take at ${t.start} s did not come out the same`);
    t.start = +(t.start - moved / RATE).toFixed(4);
  }
  fs.writeFileSync(file, made); pack.bytes = made.length; pack.seconds = +(pack.seconds - cut.length * FRAME / RATE).toFixed(2);
  console.log(`${pack.file}: ${cut.length} empty frames out, ${old.length} to ${made.length} bytes, all ${takes.length} takes the same to the last bit`);
}
fs.writeFileSync(list, JSON.stringify(packs, null, 1) + '\n');
