// The Sourmere's hazards.
export function placeHazards() { return { clasps: [], swells: [], dewhands: [], gulpers: [] }; }
export class Hazards {
  constructor(mire) { this.mire = mire; }
  update(dt, ctx) {}
  reset() {}
}
