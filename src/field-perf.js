// Frame numbers from real play, sent with the act summary (run.js recordRun → details.perf).
// Counts played frames (not paused, not behind a menu, and not the first interval after one) in a fixed
// 64-bucket histogram (0 to 128 ms, 2 ms each), so a long act costs no memory and no per-frame allocation.
// Frame times and screen size only: nothing typed, no location. (The load split below adds step times, the GPU name and program count.)
// Also, to tell our work from the browser's pacing: the script time of a drawn frame (`work`, 1 ms buckets),
// the gaps between browser callbacks before the pacer (`raf`) and the share it held back (`held`), the longest
// counted interval, how many hitches (over 250 ms) were thrown away, and how the load went (`load`).
// And where the drops come from: frames over 50 and 100 ms and the 5 longest (freezes over 250 ms included), each with the
// script time inside it and what had just happened, and the slow share early and late in the act (heat).
const BUCKETS = 64, BUCKET_MS = 2, MIN_FRAMES = 30, FINE = 64;
export const COLD = 30;                       // an act's first frames, drawn for the first time: not counted
export const CAUSES = ['none', 'start', 'menu', 'resize', 'vent', 'elite', 'boss', 'chest', 'fade', 'kill', 'jump'];   // what a long frame can be put down to (the Worker keeps only these)
const CAUSE_FRAMES = 6, START_MS = 3000;      // a cause stays the likely one this many frames; `start` for the count's first seconds
const WORST = 5, PART_MS = 120000, SLOT_MS = 10000, SLOTS = PART_MS / SLOT_MS;   // the last two minutes are a ring of 10 s slots
const share = (over, n) => (n ? Math.round((1000 * over) / n) / 1000 : 0);
const median = (hist, n, q, step = 1, mid = 0.5) => {   // the bucket middle below which this share fell (`mid` 0: the bucket's own value)
  let seen = 0;
  const want = Math.ceil(n * q);
  for (let i = 0; i < hist.length; i++) if ((seen += hist[i]) >= want) return (i + mid) * step;
  return hist.length * step;
};

// How the load went, from what main.js knows: when each step began (`JF_LOAD.steps` third values), how long the page
// was hidden meanwhile, whether this BUILD had loaded here before, and the game files that came over the network
// against from cache (Resource Timing: a cached file reports no transfer). Numbers only.
export function loadFacts(steps, hiddenMs, first, entries, extra = null) {
  let net = 0, cache = 0, bytes = 0;
  for (const e of entries) {
    if (e.transferSize > 0) { net++; bytes += e.transferSize; } else cache++;
  }
  return { steps: steps.map((s) => Math.round(s[2] || 0)), hiddenMs: Math.round(hiddenMs), first, net, cache, bytes, ...extra };
}

// Where the wait went, in ms, from the moments boot.js and main.js marked (JF_LOAD.mark): the import of main.js up to the
// warm-up's start, the warm-up spawning bugs before the graphics, prepareGraphics, uploadAll, the composer's passes, and
// the wait on the bug floor map. A part with a missing mark is left out.
export function loadSplit(marks) {
  const parts = { import: ['import0', 'warm0'], spawn: ['warm0', 'prep0'], prep: ['prep0', 'prep1'], upload: ['up0', 'up1'], composer: ['comp0', 'comp1'], map: ['map0', 'map1'] };
  const out = {};
  for (const [name, [a, b]] of Object.entries(parts)) if (marks[a] != null && marks[b] != null) out[name] = Math.max(0, marks[b] - marks[a]);
  return out;
}

// The GPU's name as the browser tells it (Safari says only "Apple GPU"); the phone bench reads it the same way
export function gpuName(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return (info && gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER);
}

export class FieldPerf {
  constructor() {
    this.hist = new Uint32Array(BUCKETS);
    this.n = 0; this.over = 0;       // frames counted; frames over 1.5x the target interval
    this.minRatio = Infinity;        // lowest pixel ratio the governor reached
    this.workHist = new Uint32Array(FINE); this.rafHist = new Uint32Array(FINE);
    this.works = this.calls = this.heldN = 0; this.lastRaf = 0;
    this.longest = this.gaps = 0;
    this.worst = Array.from({ length: WORST }, () => new Float64Array(4));   // ms, act second, script ms, cause (its place in CAUSES)
    this.lateN = new Uint32Array(SLOTS); this.lateOver = new Uint32Array(SLOTS);
    this.startOver(0);
    this.skip = false;               // the next interval began behind a menu
    this.load = null;                // loadFacts(), set by main.js once Play worked
    this.loadMs = 0;                 // navigation start to Play enabled (set by main.js)
  }

  // a new run or a changed tier or cap starts the count over, so one row never mixes settings
  // `cold`: how many frames to leave out first (a new act draws everything for the first time)
  reset(cold = 0) {
    this.hist.fill(0); this.workHist.fill(0); this.rafHist.fill(0);
    this.n = this.over = this.works = this.calls = this.heldN = this.longest = this.gaps = 0; this.lastRaf = 0; this.minRatio = Infinity;
    this.startOver(cold);
    this.skip = true;
  }

  startOver(cold) {
    for (const w of this.worst) w.fill(0);
    this.lateN.fill(0); this.lateOver.fill(0);
    this.over50 = this.over100 = this.t = this.slot = this.earlyN = this.earlyOver = 0;   // t: ms counted
    this.lastWork = this.drawn = this.cause = 0; this.causeAt = -Infinity;
    this.cold = cold;
  }

  // something heavy may have just begun (a name in CAUSES): the latest one is a long frame's likely cause
  mark(name) { this.cause = CAUSES.indexOf(name); this.causeAt = this.drawn; }
  get fresh() { return this.cause > 0 && this.drawn - this.causeAt <= CAUSE_FRAMES; }

  // the game stands still (a menu, a pick, a pause): the interval that brings it back is not a frame time
  rest() {
    if (this.skip) return;
    this.skip = true; this.lastRaf = 0;
    if (!(this.fresh && CAUSES[this.cause] === 'chest')) this.mark('menu');   // a chest's pick is still the chest
  }

  // a browser callback while playing, and whether the pacer held its frame back
  callback(now, held) {
    const d = now - this.lastRaf;
    this.lastRaf = now;
    if (!(d > 0) || d > 250) return;
    this.rafHist[Math.min(FINE - 1, Math.round(d))]++;
    this.calls++;
    if (held) this.heldN++;
  }

  // the script time of a drawn frame: the start of GAME.frame to the end of GAME.render
  work(ms) {
    if (!(ms >= 0)) return;
    this.lastWork = ms;
    if (this.cold > 0) return;
    this.workHist[Math.min(FINE - 1, Math.round(ms))]++;
    this.works++;
  }

  // one played frame: its interval, the governor's target interval and pixel ratio now, and the act's second
  sample(ms, target, ratio, sec = 0) {
    this.drawn++;
    if (this.skip) { this.skip = false; return; }
    if (this.cold > 0) { this.cold--; return; }
    if (!(ms > 0)) return;
    this.t += ms;
    if (ms > 50) this.over50++;
    if (ms > 100) this.over100++;
    this.keepWorst(ms, sec);
    if (ms > 250) { this.gaps++; return; }      // a freeze: not a frame time (the governor skips these too)
    if (ms > this.longest) this.longest = ms;
    this.hist[Math.min(BUCKETS - 1, (ms / BUCKET_MS) | 0)]++;
    this.n++;
    const slow = ms > 1.5 * target ? 1 : 0;
    this.over += slow;
    if (this.t <= PART_MS) { this.earlyN++; this.earlyOver += slow; }
    while (this.slot < Math.floor(this.t / SLOT_MS)) { this.slot++; this.lateN[this.slot % SLOTS] = this.lateOver[this.slot % SLOTS] = 0; }
    this.lateN[this.slot % SLOTS]++; this.lateOver[this.slot % SLOTS] += slow;
    if (ratio < this.minRatio) this.minRatio = ratio;
  }

  // the script inside an interval is the frame drawn at its start: the one before this
  keepWorst(ms, sec) {
    let w = this.worst[0];
    for (let i = 1; i < WORST; i++) if (this.worst[i][0] < w[0]) w = this.worst[i];
    if (ms <= w[0]) return;
    w[0] = ms; w[1] = sec; w[2] = this.lastWork;
    w[3] = this.fresh ? this.cause : this.t - ms < START_MS ? 1 : 0;
  }

  // the interval below which this share of frames fell, in ms (bucket middle)
  quantile(q) {
    return median(this.hist, this.n, q, BUCKET_MS);
  }

  // null until there are enough frames to mean something; `env` is what main.js knows (tier, cap, dpr, size, lost)
  summary(env) {
    if (this.n < MIN_FRAMES) return null;
    return {
      ms: this.quantile(0.5), p95: this.quantile(0.95), slow: share(this.over, this.n), n: this.n,
      minRatio: Math.round(this.minRatio * 1000) / 1000, loadMs: Math.round(this.loadMs),
      ...(this.works >= MIN_FRAMES ? { work: median(this.workHist, this.works, 0.5, 1, 0), workP95: median(this.workHist, this.works, 0.95, 1, 0) } : {}),
      ...(this.calls >= MIN_FRAMES ? { raf: median(this.rafHist, this.calls, 0.5, 1, 0), held: share(this.heldN, this.calls) } : {}),
      longest: Math.round(this.longest), gaps: this.gaps, over50: this.over50, over100: this.over100,
      worst: this.worst.filter((w) => w[0] > 0).sort((a, b) => b[0] - a[0]).map((w) => [Math.round(w[0]), Math.round(w[1] * 10) / 10, Math.round(w[2]), CAUSES[w[3]]]),
      // (under 4 minutes the two would overlap)
      ...(this.t >= 2 * PART_MS ? { slowFirst: share(this.earlyOver, this.earlyN), slowLast: share(this.lateOver.reduce((a, b) => a + b), this.lateN.reduce((a, b) => a + b)) } : {}),
      ...(this.load ? { load: this.load } : {}), ...env,
    };
  }
}
