// An attack that keeps the act's song's time (the new world's Elites). `elites` counts the run's beats (run.js keepTime).
// Q: s in one beat. first(least): s from now to the first beat at least `least` s away, so an attack plans itself once,
// as it starts, and every blow after that is a whole or half Q on.
export function onBeat(elites) {
  const Q = 60 / (elites.bpm || 120), into = ((elites.beat % 1) + 1) % 1;
  return { Q, first: (least) => (Math.ceil(least / Q + into - 1e-6) - into) * Q };
}
