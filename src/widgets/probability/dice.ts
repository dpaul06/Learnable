// P1.D1: models for the coin and dice simulator, kept apart from the Svelte file so tests can check them.

export const MAX_ROLLS = 100000;

/** A small seeded pseudo-random generator (mulberry32): the same seed gives the same sequence. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type ExpKey = 'fair-coin' | 'biased-coin' | 'die' | 'two-dice';
export type EventDef = { id: string; label: string; test: (code: number) => boolean };
export type Experiment = {
  key: ExpKey;
  name: string;
  verb: string;
  biased: boolean;
  /** number of outcome codes (coin 2, die 6, two dice 36 ordered pairs) */
  codeCount: number;
  /** bar index of an outcome code (the sum for two dice) */
  barOf: (code: number) => number;
  barLabels: string[];
  axisTitle: string;
  /** probability of every outcome code */
  codeProbs: (p: number) => number[];
  /** cumulative probabilities (the last one is 1 up to rounding) */
  cumulative: (p: number) => number[];
  events: EventDef[];
};

const d1 = (c: number) => Math.floor(c / 6) + 1; // first die, 1..6
const d2 = (c: number) => (c % 6) + 1; // second die, 1..6

const cum = (ps: number[]) => {
  let s = 0;
  return ps.map((q) => (s += q));
};

export const EXPERIMENTS: Record<ExpKey, Experiment> = {
  'fair-coin': {
    key: 'fair-coin', name: 'Fair coin', verb: 'Flip', biased: false, codeCount: 2,
    barOf: (c) => c, barLabels: ['Heads', 'Tails'], axisTitle: 'outcome',
    codeProbs: () => [0.5, 0.5], cumulative: () => [0.5, 1],
    events: [
      { id: 'heads', label: 'heads', test: (c) => c === 0 },
      { id: 'tails', label: 'tails', test: (c) => c === 1 },
    ],
  },
  'biased-coin': {
    key: 'biased-coin', name: 'Biased coin', verb: 'Flip', biased: true, codeCount: 2,
    barOf: (c) => c, barLabels: ['Heads', 'Tails'], axisTitle: 'outcome',
    codeProbs: (p) => [p, 1 - p], cumulative: (p) => [p, 1],
    events: [
      { id: 'heads', label: 'heads', test: (c) => c === 0 },
      { id: 'tails', label: 'tails', test: (c) => c === 1 },
    ],
  },
  die: {
    key: 'die', name: 'One die', verb: 'Roll', biased: false, codeCount: 6,
    barOf: (c) => c, barLabels: ['1', '2', '3', '4', '5', '6'], axisTitle: 'face',
    codeProbs: () => Array(6).fill(1 / 6), cumulative: () => cum(Array(6).fill(1 / 6)),
    events: [
      { id: 'six', label: 'a six', test: (c) => c === 5 },
      { id: 'even', label: 'an even number', test: (c) => c % 2 === 1 },
      { id: 'low', label: 'at most 2', test: (c) => c <= 1 },
      { id: 'notsix', label: 'not a six', test: (c) => c !== 5 },
    ],
  },
  'two-dice': {
    key: 'two-dice', name: 'Two dice, sum', verb: 'Roll', biased: false, codeCount: 36,
    barOf: (c) => d1(c) + d2(c) - 2, barLabels: ['2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], axisTitle: 'sum of the two dice',
    codeProbs: () => Array(36).fill(1 / 36), cumulative: () => cum(Array(36).fill(1 / 36)),
    events: [
      { id: 'sum7', label: 'sum is 7', test: (c) => d1(c) + d2(c) === 7 },
      { id: 'sum2', label: 'sum is 2', test: (c) => d1(c) + d2(c) === 2 },
      { id: 'sum10', label: 'sum is at least 10', test: (c) => d1(c) + d2(c) >= 10 },
      { id: 'doubles', label: 'doubles (both dice equal)', test: (c) => d1(c) === d2(c) },
      { id: 'sixes', label: 'at least one six', test: (c) => d1(c) === 6 || d2(c) === 6 },
    ],
  },
};

/** Running relative frequency of an event: points [n, count/n] at every n up to 30, then about every 3 percent of n, and the last n. */
export function runningSeries(hist: number[], test: (code: number) => boolean): [number, number][] {
  const out: [number, number][] = [];
  let count = 0;
  let next = 1;
  for (let i = 0; i < hist.length; i++) {
    if (test(hist[i])) count++;
    const k = i + 1;
    if (k >= next || k === hist.length) {
      out.push([k, count / k]);
      next = k < 30 ? k + 1 : Math.ceil(k * 1.03);
    }
  }
  return out;
}

/** Short label for a tick on the n axis: 1, 10, 100, 1k, 10k, 100k. */
export function tickLabel(t: number): string {
  return t >= 1000 ? `${t / 1000}k` : String(t);
}
