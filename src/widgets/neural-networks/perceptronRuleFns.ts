// P4.2: the perceptron learning rule on small 2-D data sets, kept apart from the Svelte file so tests can check it.
// Labels are +1 / -1. A mistake is y * (w . x + b) <= EPS: a score of exactly 0 counts as a mistake
// (so training can start from w = 0, b = 0). The update on a mistake is w <- w + eta*y*x, b <- b + eta*y.
// Examples are visited in the order they are listed, with no shuffling. EPS only guards against rounding
// (for example 0.1 added three times is not exactly 0.3).
export const EPS = 1e-9;

export type Ex = { x: [number, number]; y: 1 | -1 };
export type Preset = { id: string; name: string; separable: boolean; pts: Ex[] };
export type StartKey = 'zero' | 'offset';
export const STARTS: Record<StartKey, { w: [number, number]; b: number }> = {
  zero: { w: [0, 0], b: 0 },
  offset: { w: [1, -1], b: 0.5 },
};

const e = (x1: number, x2: number, y: 1 | -1): Ex => ({ x: [x1, x2], y });
// Random sets made with NumPy (default_rng seeds 41 and 42), 14 points in the unit square, rounded to 2 decimals.
// "random": labelled by the line x1 + 0.7*x2 = 0.85 with every point at least 0.07 from it.
// "noisy": the same recipe (seed 42), then the labels of points 4 and 10 (1-based) are flipped.
const RANDOM: [number, number, 1 | -1][] = [[0.95, 0.77, 1], [0.13, 0.83, -1], [0.85, 0.35, 1], [0.73, 0.86, 1], [0.34, 0.43, -1], [0.59, 0.98, 1], [0.93, 0.06, 1], [0.28, 0.58, -1], [0.93, 0.35, 1], [0.84, 0.9, 1], [0.23, 0.16, -1], [0.88, 0.15, 1], [0.79, 0.99, 1], [0.08, 0.57, -1]];
const NOISY: [number, number, 1 | -1][] = [[0.77, 0.44, 1], [0.86, 0.7, 1], [0.76, 0.79, 1], [0.13, 0.45, 1], [0.37, 0.93, 1], [0.64, 0.82, 1], [0.44, 0.23, -1], [0.55, 0.06, -1], [0.83, 0.63, 1], [0.76, 0.35, -1], [0.97, 0.89, 1], [0.47, 0.04, -1], [0.15, 0.68, -1], [0.74, 0.97, 1]];

export const PRESETS: Preset[] = [
  { id: 'and', name: 'AND', separable: true, pts: [e(0, 0, -1), e(0, 1, -1), e(1, 0, -1), e(1, 1, 1)] },
  { id: 'or', name: 'OR', separable: true, pts: [e(0, 0, -1), e(0, 1, 1), e(1, 0, 1), e(1, 1, 1)] },
  { id: 'random', name: 'Random, separable', separable: true, pts: RANDOM.map(([a, b, y]) => e(a, b, y)) },
  { id: 'xor', name: 'XOR', separable: false, pts: [e(0, 0, -1), e(0, 1, 1), e(1, 0, 1), e(1, 1, -1)] },
  { id: 'noisy', name: 'Noisy', separable: false, pts: NOISY.map(([a, b, y]) => e(a, b, y)) },
];

export type State = {
  w: [number, number];
  b: number;
  idx: number; // next example to look at (0-based)
  epochsDone: number; // completed passes
  updates: number; // total mistakes so far
  mistakesThisEpoch: number;
  history: number[]; // mistakes in each completed epoch
  ends: string[]; // weights at the end of each completed epoch (used to spot an exact cycle)
};

export const score = (w: [number, number], b: number, x: [number, number]) => w[0] * x[0] + w[1] * x[1] + b;
export const isMistake = (w: [number, number], b: number, p: Ex) => p.y * score(w, b, p.x) <= EPS;

export function initState(start: StartKey): State {
  const s = STARTS[start];
  return { w: [...s.w], b: s.b, idx: 0, epochsDone: 0, updates: 0, mistakesThisEpoch: 0, history: [], ends: [] };
}

const sig = (w: [number, number], b: number) => [w[0], w[1], b].map((v) => v.toFixed(9)).join(',');

export type StepInfo = { i: number; z: number; mistake: boolean; before: { w: [number, number]; b: number }; epochEnded: boolean };

/** Look at one example; update on a mistake. Returns the new state and what happened. */
export function stepOnce(s: State, pts: Ex[], eta: number): { state: State; info: StepInfo } {
  const i = s.idx;
  const p = pts[i];
  const z = score(s.w, s.b, p.x);
  const mistake = p.y * z <= EPS;
  const before = { w: [...s.w] as [number, number], b: s.b };
  const w: [number, number] = mistake ? [s.w[0] + eta * p.y * p.x[0], s.w[1] + eta * p.y * p.x[1]] : [...s.w];
  const b = mistake ? s.b + eta * p.y : s.b;
  const next: State = {
    ...s,
    w,
    b,
    idx: i + 1,
    updates: s.updates + (mistake ? 1 : 0),
    mistakesThisEpoch: s.mistakesThisEpoch + (mistake ? 1 : 0),
  };
  const epochEnded = next.idx >= pts.length;
  if (epochEnded) {
    next.idx = 0;
    next.epochsDone = s.epochsDone + 1;
    next.history = [...s.history, next.mistakesThisEpoch];
    next.ends = [...s.ends, sig(w, b)];
    next.mistakesThisEpoch = 0;
  }
  return { state: next, info: { i, z, mistake, before, epochEnded } };
}

/** Finish the current epoch (or run a whole one when idx is 0). */
export function runEpoch(s: State, pts: Ex[], eta: number): State {
  let cur = s;
  const target = s.epochsDone + 1;
  while (cur.epochsDone < target) cur = stepOnce(cur, pts, eta).state;
  return cur;
}

export const converged = (s: State) => s.history.length > 0 && s.history[s.history.length - 1] === 0;

/** If the weights at the end of epoch k equal those at the end of an earlier epoch j (and the last epoch had mistakes),
 * the run is in an exact cycle: the same weights, the same data order and the same eta repeat for ever. */
export function cycle(s: State): { from: number; period: number } | null {
  const n = s.ends.length;
  if (n < 2 || converged(s)) return null;
  const last = s.ends[n - 1];
  for (let j = n - 2; j >= 0; j--) if (s.ends[j] === last) return { from: j + 1, period: n - 1 - j };
  return null;
}

export const misclassified = (w: [number, number], b: number, pts: Ex[]) => pts.filter((p) => isMistake(w, b, p)).length;
