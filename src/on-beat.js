// An attack that keeps the act's song's time (the new world's Elites). `elites` counts the run's beats (run.js keepTime).
// Q: s in one beat. first(least): s from now to the first beat at least `least` s away, so an attack plans itself once,
// as it starts, and every blow after that is a whole or half Q on. A hit-stop holds the fight but not the song: `caughtUp`
// (elites.js, each frame) hurries the attack a little until it is back on the beat.
export function onBeat(elites) {
  const Q = 60 / (elites.bpm || 120), into = ((elites.beat % 1) + 1) % 1;
  elites.asked = elites.beat;
  return { Q, first: (least) => (Math.ceil(least / Q + into - 1e-6) - into) * Q };
}
// this frame's dt for an attack begun on beat `song.beat`, which has had song.t s so far: up to a fifth more while it is behind the song
export function caughtUp(song, elites, dt) {
  const behind = (elites.beat - song.beat) * 60 / (elites.bpm || 120) - song.t - dt, go = behind > 0 && behind < 0.5 ? dt + Math.min(behind, dt * 0.2) : dt;
  song.t += go; return go;
}
// the same for a Boss's string of blows, half beats counted too: s from now to the first beat or half beat at least `least` s away (`at`), and s in a beat (`Q`)
export function halfBeat(clock, least) { const { Q, first } = onBeat({ beat: (clock.beat || 0) * 2, bpm: (clock.bpm || 120) * 2 }); return { Q: Q * 2, at: first(least) }; }
// how the jelly really moves over the floor (`boss.ran`, m/s, evened out a little), for a blow that goes for where it will be: its `velocity` also holds a knock it hasn't taken yet
export function ranBy(boss, dt, P) {
  const v = boss.ran ||= P.clone().set(0, 0, 0), w = boss.wasAt ||= P.clone(), k = (1 - Math.exp(-14 * dt)) / Math.max(dt, 1e-4), x = P.x - w.x, z = P.z - w.z, most = 1.2 * dt / Math.max(Math.hypot(x, z), 1.2 * dt, 1e-9); w.copy(P);      // (a stunned Boss's dt is 0)
  v.x += (x * most - v.x * dt) * k; v.z += (z * most - v.z * dt) * k;
}
