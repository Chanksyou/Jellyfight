// The new world's cosmetics from the jungle (act 1): the Veilcrane, the Lampback, the Loomwalker and the Tanglecrown.
// What a piece is made of, and how to make one: wild-looks.js.
import { v3, dice, ramp, smooth, tube, blade, ball, paint } from './wild-looks.js';

export const hats = {
  // young ferns round the crown, still curled, a grain of light in the heart of each
  fernring: {
    name: 'Fern ring',
    build({ add, seat, bellR, toTop }) {
      const rnd = dice(5), rc = 0.135, n = 9;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.35, tall = 0.12 + rnd() * 0.09, big = 0.021 + rnd() * 0.011, lean = 0.02 + rnd() * 0.035;
        const out = v3(Math.sin(a), 0, Math.cos(a)), y0 = seat(rc) - 0.012, at = (r, y) => out.clone().multiplyScalar(r).setY(y);
        // the stem rises and leans out, then rolls in on itself
        const pts = [at(rc * 0.93, y0), at(rc * 0.98 + lean * 0.2, y0 + tall * 0.45), at(rc + lean, y0 + tall)];
        for (let j = 1; j <= 15; j++) { const f = j / 15, th = Math.PI - f * Math.PI * 3.1, r = big * (1 - f * 0.8); pts.push(at(rc + lean - big - Math.cos(th) * -r, y0 + tall + Math.sin(th) * r * 1.05 + big * 0.1)); }
        add(paint(tube(pts, (u) => 0.0088 * (1 - u * 0.62), { seg: 54, sides: 7 }), {
          color: (p, u) => ramp(['#16301f', '#2f6a48', '#6fae7c', '#c9f2c8'], u ** 1.3), rim: 0.7, glow: (p, u) => 0.05 + 0.5 * smooth(0.55, 1, u),
          sway: (p) => 0.016 * smooth(0, 0.2, p.y - y0) , phase: i * 1.7 }));
        const heart = pts[pts.length - 1];
        add(paint(ball(0.0062, 10, 8).translate(heart.x, heart.y, heart.z), { color: '#d8fff0', glow: 2.2, beat: 0.6, sway: 0.016 * smooth(0, 0.2, heart.y - y0), phase: i * 1.7 }));
        // leaflets down the back of the stem
        for (let j = 0; j < 9; j++) for (const s of [-1, 1]) {
          const f = 0.16 + j * 0.095, base = pts[0].clone().lerp(pts[2], f), L = 0.036 * Math.sin(Math.PI * (0.18 + f * 0.75)) + 0.008, sd = v3(out.z, 0, -out.x).multiplyScalar(s);
          add(paint(blade([base, base.clone().addScaledVector(sd, L * 0.55).addScaledVector(out, L * 0.18).add(v3(0, L * 0.28, 0)), base.clone().addScaledVector(sd, L).addScaledVector(out, L * 0.42).add(v3(0, L * 0.2, 0))],
            (u) => 0.0085 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.88)) ** 0.8, { seg: 5, across: 2, face: v3(out.x * 0.5, 1, out.z * 0.5), fold: 0.35 }), {
            color: (p, u) => ramp(['#1d4a31', '#3f8a5c', '#9fd8a0'], u), rim: 0.5, glow: (p, u) => 0.04 + u * 0.16, sway: (p) => 0.016 * smooth(0, 0.2, p.y - y0) , phase: i * 1.7 }));
        }
      }
      // moss under them, hugging the bell
      const y = seat(rc);
      add(paint(tube(Array.from({ length: 25 }, (_, i) => { const a = (i / 24) * Math.PI * 2; return v3(Math.sin(a) * rc * 0.97, y - 0.004, Math.cos(a) * rc * 0.97); }), 0.014, { seg: 72, sides: 7, bump: (u, v) => 0.28 * Math.sin(u * 190 + v * 9) * Math.sin(v * 19 + u * 70) }), {
        color: (p) => ramp(['#12281a', '#2c5a35', '#4f8a4c'], 0.5 + 0.5 * Math.sin(p.x * 260) * Math.sin(p.z * 230 + p.y * 300)), rim: 0.35, glow: 0.05 }));
    },
  },
};
export const patterns = {};
