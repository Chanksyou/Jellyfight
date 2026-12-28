// Which of the jungle's plants stand together. PLANTS (jungle-plants.js) says where each kind can live; here the kinds of one
// layer share that ground out, as they do in a real forest:
// - each kind spreads from its parents into a colony (`wide`), where nearly all of its layer is that kind. The colonies run together at their edges, and a few strays stand in the next one
// - which kind wins a spot goes by the land (`home`): hollow or rise, by water, at the foot of rock, under a wood, along a thread or a trail, so the colonies follow the land
// - what stands above comes first, and what grows under it, or on the same roots, looks for it (`beside`)
// - the oldest and biggest stand in the middle of a colony, the youngest at its edge and by the trails (`ripe`)
// - among the middle layer nobody holds some of the ground (`calm`), so a group reads as a group, and bugs show between them
// How much grows at a spot stays what PLANTS says (`many`, `where`), all its layer together: only which of them it is, is decided here.
// A kind that isn't listed grows as its `where` says
import { HALF, PLAY, noise, rng, smooth } from './jungle-land.js';
import { SIZE } from './jungle-weave.js';

const SQUARE = 2 * HALF / SIZE;
const HOLD = { tall: 6, middle: 11, cover: 11 };      // how firmly a colony holds its ground: more, and its edge is sharper and it lets fewer strays in
const MORE = 1.1;     // (standing close, some find no room: this many more are tried, so as much grows as before)
const dry = (S) => smooth(0.03, -0.05, S.low), damp = (S) => Math.max(smooth(0.0, 0.07, S.low), S.shore), rock = (S) => Math.max(S.edge, S.by('rock'));

// layer: who it shares the ground with · part: its share of it, against the others · foot: how much room one takes, against others of its layer · wide: how far apart its colonies are (m) ·
// home(S): how well it does there, against the others (1: no better than elsewhere; S as in PLANTS, and S.shore 1 by a pool or the river, S.by(kind) 1 beside one of those)
export const COMPANY = {
  // The tall ones, in small woods at the foot of rock: tree ferns on the damp side, great leaves by the water, lantern boughs where it is dry
  skyfrond:   { layer: 'tall', part: 1, foot: 0.6, wide: 1.1, home: (S) => 0.5 + 1.5 * damp(S) },
  sailleaf:   { layer: 'tall', part: 0.7, foot: 0.6, wide: 1.1, home: (S) => 0.4 + 3 * S.shore + damp(S) },
  lantern:    { layer: 'tall', part: 0.8, foot: 0.8, wide: 1.0, home: (S) => 0.5 + 2 * dry(S) },
  // The middle layer
  calm:       { layer: 'middle', part: 1.1, wide: 0.7, home: (S) => 1 + S.trail },
  veilfern:   { layer: 'middle', part: 1.2, foot: 0.9, wide: 0.75, home: (S) => 0.5 + rock(S) + damp(S) + 3 * S.by('skyfrond') },              // young ferns round the old ones, in the shade under a bank
  umbraleaf:  { layer: 'middle', part: 0.8, foot: 1.2, wide: 0.8, home: (S) => 0.5 + 2 * S.by('heart') + 3 * S.by('sailleaf') + 0.6 * rock(S) },
  emberwhorl: { layer: 'middle', part: 0.8, foot: 1.1, wide: 0.7, home: (S) => 0.3 + 2.5 * dry(S) + smooth(0.3, 0.8, S.slope) },                // rosettes on the open rises
  puffcap:    { layer: 'middle', part: 0.7, foot: 1.4, wide: 0.6, home: (S) => 0.3 + 2 * S.thread + 3 * S.by('heart') + 1.5 * S.by('rock') },   // on the threads and on old wood
  coilhead:   { layer: 'middle', part: 0.5, foot: 1.2, wide: 0.6, home: (S) => 0.4 + 1.5 * S.thread + 2 * S.by('skyfrond') },
  hushbell:   { layer: 'middle', part: 0.5, foot: 0.5, wide: 0.6, home: (S) => 0.2 + 8 * S.by('lantern') + S.thread },                          // under the lantern boughs
  beadreed:   { layer: 'middle', part: 0.8, foot: 0.45, wide: 0.7, home: (S) => 0.1 + 6 * S.shore + 0.8 * damp(S) },                              // reeds, along the water
  sipwell:    { layer: 'middle', part: 0.4, foot: 1.2, wide: 0.6, home: (S) => 0.2 + 2.5 * damp(S) },
  bandsedge:  { layer: 'middle', part: 0.7, foot: 0.6, wide: 0.7, home: (S) => 0.3 + 4 * smooth(0.05, 0.3, S.trail) * smooth(0.95, 0.5, S.trail) + 0.8 * dry(S) },
  // The ground cover: one lawn runs into the next
  tripling:   { layer: 'cover', part: 1.9, foot: 0.8, wide: 0.9, home: () => 1 },
  moongrass:  { layer: 'cover', part: 1.0, foot: 0.7, wide: 0.9, home: (S) => 0.4 + 2 * dry(S) },
  mosscushion:{ layer: 'cover', part: 0.9, foot: 1.3, wide: 0.7, home: (S) => 0.3 + 4 * rock(S) + 3 * S.by('heart') + 0.8 * damp(S) },
  fingerfan:  { layer: 'cover', part: 0.6, foot: 1.15, wide: 0.7, home: (S) => 0.4 + 1.5 * smooth(0.5, 0.8, S.thick) + 2 * Math.max(S.by('skyfrond'), S.by('sailleaf')) },
  dewcup:     { layer: 'cover', part: 0.6, foot: 1.2, wide: 0.7, home: (S) => 0.2 + 5 * S.shore + damp(S) },
};
const REACH = { skyfrond: 0.42, sailleaf: 0.42, lantern: 0.36, heart: 0.4, rock: 0.24 };   // who others look for, and how far off (m)

export class Company {
  constructor(here, seed, weave, bare) {
    const random = rng(seed + 31);
    this.weave = weave; this.random = random; this.near = Object.fromEntries(Object.keys(REACH).map((n) => [n, new Float32Array(SIZE * SIZE)]));
    const names = this.names = Object.keys(COMPANY), layers = {};
    names.forEach((n, i) => (layers[COMPANY[n].layer] ||= []).push(i));
    this.layers = layers;
    // how each kind's colonies happen to lie
    this.wave = names.map((n) => { const f = noise(random), g = noise(random), w = COMPANY[n].wide; return Float32Array.from({ length: SIZE * SIZE }, (_, i) => { const x = this.x(i) / w, z = this.z(i) / w; return f(x, z) + 0.35 * g(x * 2.7, z * 2.7); }); });
    // what each square is like, worked out once (way: 1 on a trail and just beside it, where nothing tall may hang over the jelly)
    const around = Array.from({ length: 8 }, (_, q) => [0.2 * Math.cos(q * Math.PI / 4), 0.2 * Math.sin(q * Math.PI / 4)]);
    this.spots = Array.from({ length: SIZE * SIZE }, (_, i) => {
      const x = this.x(i), z = this.z(i), S = here(x, z), by = (n) => this.near[n][i];
      return { thick: S.thick, wet: S.wet, low: S.low, slope: S.slope, thread: S.thread, trail: S.trail, worn: S.worn, heart: S.heart, pool: S.pool, bar: S.bar, edge: S.edge, likes: (n) => S.likes(n), shore: smooth(0.32, 0.06, S.pool), by, way: Math.max(S.worn, ...around.map(([a, b]) => weave.read(bare, x + a, z + b))), rim: Math.max(Math.abs(x), Math.abs(z)) > PLAY + 0.05 };
    });
  }
  x(i) { return (i % SIZE + 0.5) * SQUARE - HALF; }
  z(i) { return (((i / SIZE) | 0) + 0.5) * SQUARE - HALF; }
  // one of those that others look for stands here
  add(x, z, name) { if (REACH[name]) this.weave.spot(this.near[name], x, z, REACH[name], 1.3); }

  // each kind's share of every square of its layer, 0..1. Worked out as its first is about to grow, when what stands above it is up
  shares(layer) {
    const own = this.layers[layer], out = own.map(() => new Float32Array(SIZE * SIZE)), a = new Float32Array(own.length);
    this.spots.forEach((S, i) => {
      let sum = 0;
      own.forEach((n, k) => { const name = this.names[n], c = COMPANY[name]; sum += a[k] = c.part * c.home(S) * (name === 'calm' ? 1 : S.likes(name)) * Math.exp(HOLD[layer] * this.wave[n][i]); });
      own.forEach((_, k) => { out[k][i] = a[k] / sum; });
    });
    return Object.fromEntries(own.map((n, k) => [this.names[n], out[k]]));
  }

  // `kinds` (PLANTS, or what High adds: `like`) with where each will stand, for `grow` to fill
  settle(kinds, crowd) {
    const big = (k) => k.gap >= 0.07, who = (name) => kinds[name].like ?? name, listed = Object.keys(kinds).filter((name) => COMPANY[who(name)]), done = {};
    // how many of each kind of a layer stand in every square
    const lay = (layer) => {
      const share = this.shares(layer), own = listed.filter((name) => COMPANY[who(name)].layer === layer), room = new Float64Array(SIZE * SIZE), out = {}; let had = 0, has = 0;
      for (const name of own) {   // the room they would take if each grew by itself
        const k = kinds[name], w = who(name), want = this.spots.map((S, i) => {
          const likes = k.where(S) * S.likes(w) * (big(k) ? 1 : 0.8 + crowd.near(this.x(i), this.z(i)));
          return (S.rim ? Math.max(0.35 * S.likes(w), likes) : likes) * (1 - (layer === 'tall' ? S.way : S.worn));
        }), each = k.many * COMPANY[w].foot / (want.reduce((sum, v) => sum + v, 0) || 1);
        out[name] = want; want.forEach((v, i) => { room[i] += v * each; });
      }
      for (const name of own) { const w = who(name), { foot } = COMPANY[w]; out[name] = out[name].map((v, i) => { const n = v > 0 ? share[w][i] * room[i] : 0; had += n; return n / foot; }); }
      for (const v of room) has += v;
      for (const name of own) { const by = kinds[name].like ? kinds[name].many / (out[name].reduce((sum, v) => sum + v, 0) || 1) : MORE * has / (had || 1); let sum = 0; out[name] = Float64Array.from(out[name], (v) => sum += v * by); }   // (what High adds keeps its own number; summed up as it goes, to pick a square by)
      return { share, out };
    };
    const tall = ([name]) => COMPANY[who(name)]?.layer === 'tall';   // (they go in first: the rest gather round them)
    return Object.fromEntries(Object.entries(kinds).sort((a, b) => tall(b) - tall(a)).map(([name, k]) => {
      const w = who(name), c = COMPANY[w], company = this, { random, spots, weave } = this;
      if (!c) return [name, k];
      const laid = () => done[c.layer] ||= lay(c.layer);
      return [name, Object.defineProperty({ ...k, clump: k.clump ?? SQUARE * 0.8,
        shuns: c.layer === 'tall' ? (x, z) => (spots[weave.square(x, z)]?.way ?? 0) > 0.7 : undefined,
        ripe: (x, z, r) => { const i = weave.square(x, z); return i < 0 ? r : 0.5 * r + 0.6 * smooth(0.1, 0.95, laid().share[w][i]) * (1 - 0.4 * spots[i].trail) - 0.05; },
      }, 'middles', { get() {
        const sum = laid().out[name], all = sum[sum.length - 1], jog = () => (random() - 0.5) * SQUARE;
        this.many = Math.round(all);   // (the tall ones need room round them, so each has more places to try)
        return Array.from({ length: k.clump ? Math.ceil(all / 9) : this.many * (c.layer === 'tall' ? 7 : 1) }, () => {
          const v = random() * all; let a = 0, b = sum.length - 1;
          while (a < b) { const m = (a + b) >> 1; if (sum[m] < v) a = m + 1; else b = m; }
          return [company.x(a) + jog(), company.z(a) + jog()];
        });
      } })];
    }));
  }
}
