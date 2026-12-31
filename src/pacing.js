// How often the game draws, and how sharp. Two small pieces the frame loop in main.js uses:
//
//  - FramePacer: skips animation frames to hold a frame-rate cap (phones: 60 by default, 30 if the
//    player picks it for a cooler long run) and draws slowly behind a menu.
//  - FrameGovernor: watches how long frames really take and trades sharpness for smoothness:
//    lowers the pixel ratio when frames run long and raises it back with headroom. (The graphics
//    tier is the player's pick in the pause menu; the governor never changes it.)
//
// Frame times alone can't tell "the GPU is slow" from "the browser caps us" (Low Power Mode on an
// iPhone, Chrome's Energy Saver on a laptop's low battery, or a claude.ai frame before its first tap: all a steady
// 30 fps). So while frames run long main.js asks the GPU whether it was done early all the same (`quick`): then
// the pace isn't the pixels' doing and the sharpness stays. Where the GPU can't say, every drop is a
// probe: if frames hardly got faster, the slowness wasn't ours to fix, the drop is undone and that frame
// time becomes the target until frames beat it. Every change of ratio reallocates all the picture's
// buffers (except on a phone's Medium and High, DRAWN below), so changes are few and large: a drop goes straight to the ratio that should hold the target,
// and each drop doubles the wait before a sharper one is tried. Frames made late by their own script
// don't count against the ratio. Pure logic, fed frame intervals and script times, so stories can
// drive it with made-up numbers (src/stories/main-screen-modes-engine.js: engine/governor-*).

// The share of the canvas's width and height play is drawn at: under 1 where a lower ratio draws into a corner of
// buffers that keep their size (graphics.js setRatio). What sizes itself in drawn pixels (point sprites) multiplies by it.
export const DRAWN = { part: 1 };

// The title's pixel ratio on a desktop: up to `cap`, but never more than `maxWidth` pixels across (4K), never under 1.
export const titlePixelRatio = (width, cap, maxWidth) => Math.max(1, Math.min(cap, maxWidth / width));

export class FramePacer {
  constructor({ fps = 0, menuFps = 0 } = {}) {
    this.fps = fps;          // 0 = draw on every animation frame
    this.menuFps = menuFps;  // while a menu covers the game
    this.next = -Infinity;   // when the next frame is due
    this.rate = 0;           // the rate `next` was set for
  }
  // true when this animation frame should run the game. Keeps a schedule rather than the last
  // stamp: a callback stamped late (a busy main thread) doesn't push the next slot back, so when the
  // browser itself calls back at the cap (Low Power Mode's 30 Hz) the next on-time callback still
  // counts instead of being skipped for a ~60 ms frame. Up to a fifth of a frame early still counts,
  // so a 60 Hz screen whose timestamps jitter doesn't skip frames at a 60 cap.
  due(now, menu = false) {
    const fps = menu && this.menuFps ? this.menuFps : this.fps;
    if (!fps) return true;
    const T = 1000 / fps;
    // a new rate (a menu opens or closes, the player's pick) counts from the last frame drawn
    if (fps !== this.rate) { if (this.rate) this.next += T - 1000 / this.rate; this.rate = fps; }
    if (now < this.next - 0.2 * T) return false;
    // a gap (tab away, a hitch) re-anchors, never a burst of catch-up frames. Otherwise the slot
    // moves on by T, kept within a fifth of a frame behind now + T and never ahead of it: a screen
    // a hair off 60 Hz then drifts against the slots without ever gaining or losing a whole frame
    this.next = now - this.next > T ? now + T : Math.min(Math.max(this.next + T, now + 0.8 * T), now + T);
    return true;
  }
}

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };

const SETTLE = 300;                       // ms after a change that aren't judged: new buffers, frames still queued at the old ratio
const PIXEL_SHARE = 0.55;                 // how much of a frame's time falls with the pixel count (High in act 3 on a desktop GPU: 5.6 ms at 1.5, 3.9 at 1)
const WAIT = 30000, WAIT_MAX = 240000;    // ms before a sharper ratio is tried after a drop; doubles with every drop

export class FrameGovernor {
  constructor({
    fps = 60,            // the frame rate we want (the pacer's cap)
    scale = 1,           // pixel ratio now
    min = 1, max = 1,    // pixel ratio range (max = min turns resolution steps off)
    step = 0.125,        // ratios are whole steps, so a hair's difference never reallocates the buffers
    window = 1000,       // ms of frames judged together
    slow = 1.05,         // a sharper ratio is undone when frames run this much longer
    fast = 1.02,         // at or under this much of target holds the target
  } = {}) {
    Object.assign(this, { scale, min, max, step, windowMs: window, slowF: slow, fastF: fast });
    this.base = 1000 / fps;
    this.target = this.base;   // learned: rises to a pace fewer pixels can't beat, falls back when frames beat it
    this.t = 0;                // ms of play the governor has seen
    this.frames = []; this.pixels = [];   // this window's intervals, and the same with frames their own script made late counted as on time
    this.lates = this.quicks = 0;         // long frames the GPU was asked about this window, and how many of them it had done early
    this.scripts = this.windowT = 0;      // how many those were; ms in the window (negative while settling)
    this.over = 0;             // how far over target lately, summed over windows (one bad second isn't enough)
    this.fastN = 0;
    this.probe = null;
    this.wait = WAIT; this.holdUp = 0;    // no step up before holdUp
    this.log = [];             // what it did and why (F3 readout, stories)
  }

  // frames run long, and there are no more pixels to give up: whatever is only there for show may go (jungle.js)
  get struggling() { return this.scale <= this.min && this.over > 0.1; }

  // the player picked another frame rate or graphics tier: what was learned about the old one is no guide, so a sharper ratio may be tried at once
  restart(fps = 1000 / this.base) {
    this.base = this.target = 1000 / fps;
    this.probe = null; this.over = this.fastN = 0; this.wait = WAIT; this.holdUp = 0;
    this._clear(-SETTLE);
  }

  // frames run long: worth asking the GPU whether it is why (main.js askGpu)
  get wondering() { return this.over > 0; }

  // one frame's interval in ms, how long its script ran, and whether the GPU had it drawn well within `base` (null: not known);
  // returns a change to apply ({ scale }) or null
  sample(ms, work = 0, quick = null) {
    if (!(ms > 0) || ms > 250) return null;   // a hitch, a tab switch, a menu: not a frame time
    this.t += ms; this.windowT += ms;
    if (this.windowT <= 0) return null;
    const script = work > 0.9 * this.target;
    if (script) this.scripts++;
    if (quick !== null && ms > 1.3 * this.base) { this.lates++; if (quick) this.quicks++; }
    this.frames.push(ms);
    this.pixels.push(script ? Math.min(ms, this.target) : ms);
    if (this.windowT < this.windowMs) return null;
    // fewer pixels can't help a frame its script made late. When nearly every script runs over, it may be
    // the GPU holding the script up (a drawing call that waits), so the frames count as they are and the probe finds out
    const f = this.scripts < 0.8 * this.frames.length ? this.pixels : this.frames, mid = median(f);
    // the average, not the median: a 60 Hz screen shows a 20 ms frame as a mix of 16.7 and 33.3, whose median is 16.7
    const m = f.reduce((a, x) => a + Math.min(x, 2 * mid), 0) / f.length;   // (a hitch counts as two frames at most)
    const paced = this.lates >= 5 && this.quicks >= 0.8 * this.lates;
    this._clear(0);
    return this._judge(m, paced);
  }

  _clear(from) { this.frames.length = this.pixels.length = this.scripts = this.lates = this.quicks = 0; this.windowT = from; }

  _do(scale, why) {
    this.scale = scale; this.over = this.fastN = 0;
    this._clear(-SETTLE);
    this._note(why);
    return { scale };
  }

  _note(why) { this.log.push({ t: Math.round(this.t), scale: this.scale, why }); if (this.log.length > 20) this.log.shift(); }

  _backOff() { this.holdUp = this.t + this.wait; this.wait = Math.min(WAIT_MAX, 2 * this.wait); }

  // the ratio that should bring a frame of m ms just under target
  _predict(m) {
    const pixels = Math.max(0, 1 - (1 - 0.95 * this.target / m) / PIXEL_SHARE);
    const s = Math.floor(this.scale * Math.sqrt(pixels) / this.step + 0.01) * this.step;
    return Math.max(this.min, Math.min(this.scale - this.step, s));
  }

  // m: the window's average frame; paced: its long frames were drawn early, so something else sets the pace
  _judge(m, paced) {
    const p = this.probe;
    this.probe = null;
    if (p?.kind === 'down' && m > this.target * this.fastF) {
      if (!p.first) { p.first = m; this.probe = p; return null; }   // still slow: judge two windows together
      if (p.before - (p.first + m) / 2 < Math.min((p.before - this.target) / 3, 0.1 * p.before)) {
        // hardly faster with fewer pixels: something else sets the pace (a frame-rate cap, the script)
        this.target = p.before;
        return this._do(p.from, 'capped');
      }
    }
    if (p?.kind === 'up' && m > Math.max(this.base, p.before) * this.slowF) { this._backOff(); return this._do(p.from, 'no-headroom'); }
    // the cap lifted (Low Power Mode off, the frame was tapped): aim for full speed again
    if (m < this.target * 0.85) this.target = this.base;
    const r = m / this.target;
    // 10% over: two seconds; 4% over: six. A learned pace is a rough one, so only well over it counts
    this.over = Math.max(0, this.over + Math.min(r - (this.target > this.base ? 1.15 : 1.02), 0.09));
    if (this.over > 0.1 && paced) { if (m > 1.3 * this.base) this.target = m; this.over = 0; this._note('paced'); }   // as sharp as before, and a cap's pace is the new aim (a few hitches' is not: a chip a little slow later must still show)
    else if (this.over > 0.1) {
      if (this.scale > this.min) {
        this.probe = { kind: 'down', from: this.scale, before: m };
        this._backOff();
        return this._do(this._predict(m), 'slow');
      }
      // shortcut: a GPU that holds exactly 30 here looks the same as a cap, and then keeps 30 fps sharp instead of 60 soft; it needs a second probe if phones turn out to do that
      if (Math.abs(m / this.base - 2) < 0.03) this.target = m;   // a 30 fps cap that came while at the lowest ratio: aim for it, and sharpness can come back
    }
    if (r > this.fastF) { this.fastN = 0; return null; }
    if (++this.fastN < 3) return null;
    this.over = 0;
    if (this.scale >= this.max || this.t < this.holdUp) return null;
    this.probe = { kind: 'up', from: this.scale, before: m };
    return this._do(Math.min(this.max, this.scale + 2 * this.step), 'headroom');
  }
}
