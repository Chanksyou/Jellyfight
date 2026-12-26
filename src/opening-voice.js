// The voice over how an act of the new world opens (act-opening.js, jungle-birth.js): one woman, no words, the same call in every act and darker each
// time (assets/audio/opening-<the stage's bed>.mp3). It swells over the wide view, thins as the camera comes down to the jelly, and rings on a little past it.
//
// It keeps the opening's own seconds (`ran`): the pause menu holds it where it is, one that starts late (sound comes on, or the file lands, part way
// through) comes in where it would be by then, and a hurried opening lets it fade. It plays through the music's bus, so Music and Sound set its level.
// Level and fades: content/look.css, `--opening-voice-*`. Story: sound/the-openings-voice
import { LOOK } from './look.js';
import { holdAt } from './sfx.js';
import { fetchTrack } from './song-track.js';

export class OpeningVoice {
  constructor(url) { this.track = { url }; this.buffer = this.src = null; this.busy = this.leads = false; fetchTrack(this.track).catch(() => {}); }   // (fetched with the act: it is wanted the moment the run starts)

  // decoded only once sound is on: a decode on a silent context can stall (song-track.js)
  async load(ctx) {
    this.busy = true;
    try { this.buffer = await ctx.decodeAudioData((await fetchTrack(this.track)).slice(0)); } catch { /* no voice: the opening is as it was */ }
  }

  // after each step of the opening `O`. A: sfx.js audio(), or null while there is no sound to hear
  follow(A, O) {
    if (A?.ctx.state === 'running' && !this.busy) this.load(A.ctx);
    if (O.on && O.hurried) this.stop(LOOK.num('opening-voice-hurry', 0.9));
    else if (O.on && !O.moves) this.stop();
    else if (O.on && !this.src && this.buffer && A?.ctx.state === 'running' && O.ran < this.buffer.duration) this.play(A, O.ran);
    this.leads = O.on && !!this.src;
  }

  play({ ctx, music }, from) {
    const src = ctx.createBufferSource(), g = ctx.createGain(), t = ctx.currentTime;
    src.buffer = this.buffer; src.connect(g).connect(music);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(LOOK.num('opening-voice-level', 0.8), t + (from > 0.1 ? 0.4 : 0.02));
    src.start(t, from); this.src = src; this.g = g; this.ctx = ctx;
    src.onended = () => { if (this.src === src) this.src = null; };
  }

  // fades over `sec` s and is gone
  stop(sec = 0.2) {
    if (!this.src) return;
    const t = this.ctx.currentTime;
    holdAt(this.g.gain, t); this.g.gain.setTargetAtTime(0, t, sec / 5);   // (from wherever it is now: a ramp would be drawn from the last event, long ago, and drop at once)
    this.src.stop(t + sec); this.src = null; this.leads = false;
  }
}
