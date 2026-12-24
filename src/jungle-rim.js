// The edge of the jungle: a wall of rock all the way round, with giant roots grown over it and woven together. Its face
// stands where the way ends (jungle-land.js PLAY), so what looks shut is shut: there is no ground to see past it, only
// the thicket along its top and the far grove. Where the river comes in and goes out, the roots hang close as bars.
// A thread of the Weave runs in them: touch the wall and a light runs off along it both ways (jungle.js).
import { HALF, PLAY, smooth } from './jungle-land.js';

export const WALL = 0.5;                 // how tall it stands over the ground at its foot (m)

// The roots, as lines of points { x, z, y, r }, a list for each side
export function rimRoots(land, random, noise) {
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([sx, sz]) => {
    // along the wall (l), out from its face (o)
    const put = (l, o) => (sx ? [sx * (PLAY + o), l] : [l, sz * (PLAY + o)]), key = sx * 7 + sz * 13;
    const foot = (l) => { const [x, z] = put(Math.max(-PLAY + 0.03, Math.min(PLAY - 0.03, l)), -0.03); return land.at(x, z); };
    // the foot, evened out: a root spans a gap rather than dipping into it
    const base = (l) => { let y = -9; for (let d = -0.35; d <= 0.36; d += 0.07) y = Math.max(y, foot(l + d) - Math.abs(d) * 0.25); return y; };
    // out along the ground from the foot to where the face stands this high, so a root lies on the rock and not in it
    const face = (l, y) => { let o = -0.02; while (o < 0.4) { const [x, z] = put(l, o); if (land.at(x, z) >= y) break; o += 0.01; } return o; };
    const out = [], n = 26, reach = PLAY + 0.22;
    for (let q = -1; q < 5; q++) {   // one thick along the foot, so the line is plain; the rest climb and dive and cross each other, no two alike
      const own = random() * 40, turn = random() * 6.3, often = 1.1 + random() * 1.3, low = q < 0, r = low ? 0.042 : 0.026 + 0.022 * random(), mid = low ? 0.012 : 0.12 + 0.09 * q, swing = low ? 0 : 0.1 + 0.16 * random();
      out.push(Array.from({ length: n + 1 }, (_, i) => {
        const l = -reach + 2 * reach * i / n, up = Math.max(0.02, mid + swing * Math.sin(l * often + turn) + (low ? 0.03 : 0.16) * noise(l / 0.45 + own, key + 5)), y = base(l) + up, R = r * (1 + (low ? 0.6 : 0.9) * noise(l / 0.7 + own, key + 9)), [x, z] = put(l, Math.min(0.16, face(l, y)) - R * (0.1 + 0.2 * Math.max(0, q)));
        return { x, z, y, r: R };
      }));
    }
    // and those that come down over it, to the ground: close together where the river runs through
    for (let l = -PLAY + 0.1; l < PLAY - 0.05;) {
      const [x, z] = put(l, -0.02), wet = land.shore(x, z) < 0.04, lean = (random() - 0.5) * (wet ? 0.06 : 0.9), y0 = foot(l + lean), y1 = base(l) + WALL + 0.05, r = wet ? 0.014 + random() * 0.01 : 0.009 + 0.024 * random() ** 2;
      out.push(Array.from({ length: 6 }, (_, i) => { const u = i / 5, [X, Z] = put(l + lean * u * u + 0.03 * Math.sin(u * 7 + l * 9), wet ? 0.02 : Math.min(0.13, face(l + lean * u * u, y1 + (y0 - y1) * u)) - r - 0.012); return { x: X, z: Z, y: y1 + (y0 - 0.02 - y1) * u, r: r * (1.2 - 0.5 * u + 0.9 * smooth(0.75, 1, u)) }; }));
      l += wet ? 0.055 + random() * 0.03 : 0.25 + random() * 0.8;
    }
    return out;
  });
}

// the thread that runs in it, as points [x, z] once round
export const rimLine = () => { const out = [], P = PLAY + 0.04, at = (a, b) => out.push([a, b]); for (let i = 0; i < 210; i++) { const l = -P + 2 * P * i / 210; at(l, -P); at(P, l); at(-l, P); at(-P, -l); } return out.filter(([x, z]) => Math.max(Math.abs(x), Math.abs(z)) < HALF); };
