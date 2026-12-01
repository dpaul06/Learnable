// P1.G3: the model behind SeedReplayBox. A small seeded generator (mulberry32, NOT NumPy's PCG64) draws five numbers
// in [0, 1) and then shuffles the letters A to F with a Fisher-Yates shuffle that uses the same stream.
import { mulberry32 } from '../probability/dice';

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export type Run = { seed: number; extra: boolean; nums: number[]; order: string };

/** One "run of the program": the same seed and the same settings always give the same result. */
export function runOnce(seed: number, extra: boolean): Run {
  const rand = mulberry32(seed);
  if (extra) rand(); // one additional draw first shifts every later number by one place
  const nums = Array.from({ length: 5 }, () => rand());
  const letters = [...LETTERS];
  for (let i = letters.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [letters[i], letters[j]] = [letters[j], letters[i]];
  }
  return { seed, extra, nums, order: letters.join('') };
}

export const same = (a: Run, b: Run) => a.order === b.order && a.nums.every((v, i) => v === b.nums[i]);
export const show = (v: number) => v.toFixed(3);
