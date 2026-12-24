// The Sourmere's plants: entries of the same kind as jungle-plants.js PLANTS, drawn and grown by it.
import { PLANTS, leaf, mix, pod, ring, stem, turn } from './jungle-plants.js';
import { smooth } from './jungle-land.js';

const TAU = Math.PI * 2;

// What the corners are like: the first is the one the jungle ends in, the other three are dealt to the rest
export const MIRE_REGIONS = [
  { name: 'home', cast: [0.72, 1.02, 0.98], rest: 0.7, likes: {} },
  { name: 'rust', cast: [1.32, 0.98, 0.74], rest: 0.7, likes: {} },
  { name: 'bone', cast: [1.08, 1.06, 1.0], rest: 0.7, likes: {} },
  { name: 'honey', cast: [1.2, 1.06, 0.68], rest: 0.7, likes: {} },
];
export const MIRE_PLANTS = {
  ashmoss: { ...PLANTS.mosscushion, many: 3700, perch: 0.85, tint: ['#a9a894', '#8f9a7c'], where: (S) => (S.y > 0.01 && S.slope < 0.9 ? 1 : 0) },
};
