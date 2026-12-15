// What a new player's thumbs did in an act's first minute (run.js, details.thumbs): numbers only, no positions,
// nothing per touch. The jelly attacks by itself, so kills say nothing about whether the player ever moved.
const MINUTE = 60;

export class Thumbs {
  constructor(onFirst) { this.onFirst = onFirst; this.first = null; this.move = 0; this.turned = 0; this.jumps = 0; }

  // once a frame while playing: t is the act's clock (s), dt the frame (s)
  step(t, dt, input) {
    if (t > MINUTE) return;
    const a = input.moveAxes();
    if (a.x || a.y) {
      if (this.first === null) { this.first = t; this.onFirst?.(); }
      this.move += dt;
    }
    if (input.mouseDX || input.mouseDY) this.turned = 1;
    if (input.jumpQueued) this.jumps++;
  }

  // first: when the first move came (s), move: seconds moving, turned: 1 if the camera ever turned, jumps: presses
  get details() { return { first: this.first === null ? null : Math.round(this.first * 10) / 10, move: Math.round(this.move * 10) / 10, turned: this.turned, jumps: this.jumps }; }
}
