// P4.17: the dropout masks used by the signature visual, kept apart from the Svelte file so tests can check them.
// p is the DROP probability (the PyTorch and P1.D4 convention); a unit is kept with probability 1 - p.
import { mulberry32 } from '../probability/dice';

export const SEED = 417;
export const HIDDEN = 16; // two hidden layers of 8 units
export const MAX_STEPS = 5000;
/** The output that the tracked unit A would send if nothing were dropped. */
export const A_VALUE = 3;

const cache = new Map<number, number[]>();

/** The 16 uniform draws of training step t (t = 1, 2, ...): the same every time for the same step. */
export function draws(t: number): number[] {
  let u = cache.get(t);
  if (!u) {
    const rnd = mulberry32((SEED + Math.imul(t, 2654435761)) >>> 0);
    rnd(); rnd(); // warm up
    u = Array.from({ length: HIDDEN }, () => rnd());
    cache.set(t, u);
  }
  return u;
}

/** Which hidden units are kept at step t when the drop probability is p. The same draws are reused for every p. */
export function keptMask(t: number, p: number): boolean[] {
  return draws(t).map((u) => u >= p);
}

/** The factor that the kept outputs are multiplied by in training (inverted dropout). */
export const scaleFor = (p: number) => 1 / (1 - p);

export function keptCount(t: number, p: number): number {
  return keptMask(t, p).filter(Boolean).length;
}

/** Averages over steps 1..t: kept fraction of hidden units, and the value that unit A sends (A_VALUE x mask / (1 - p)). */
export function averages(t: number, p: number): { keptFraction: number; sentA: number } {
  let kept = 0;
  let sent = 0;
  const s = scaleFor(p);
  for (let i = 1; i <= t; i++) {
    const m = keptMask(i, p);
    for (const k of m) if (k) kept++;
    if (m[0]) sent += A_VALUE * s;
  }
  return { keptFraction: kept / (t * HIDDEN), sentA: sent / t };
}

/** Training and validation loss every 20 steps for the lesson's noisy-label task (seed 0 run of the lesson's NumPy cell). */
export type Curve = { train: number[]; val: number[] };
