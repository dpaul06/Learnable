// P3.A4: model code for the k-fold rotation widget, kept apart from the Svelte file so tests can check it.
// The data are 40 made-up points with two features and two classes: 28 of class 0 ("common") then 12 of class 1 ("rare"),
// stored in that order, like a file sorted by label. The model is a nearest-centroid classifier; the score is accuracy.
import { mulberry32 } from '../probability/dice';

export const DATA: [number, number][] = [
  [-1.74, -1.34], [-1.36, -0.35], [-2.31, -0.19], [-0.96, 0.89], [0.96, 1.39], [0.77, -0.05], [0.86, 1.51], [-0.65, 0.61],
  [-0.04, 1.44], [-0.84, -0.3], [0.36, 0.26], [-1.64, 0.36], [-0.12, -0.24], [-0.16, 0.22], [-1.82, 1.55], [-0.86, -2.24],
  [-0.08, 1.46], [-0.52, 1.55], [1.56, -0.86], [-2.47, -1.24], [1.19, -0.82], [-1.51, -1.34], [0.0, -0.03], [0.87, 0.99],
  [-0.93, -0.16], [-1.13, 0.07], [-1.15, -1.2], [2.12, 0.03], [1.74, 3.24], [1.89, 0.59], [1.15, -0.04], [2.19, 0.37],
  [2.86, 0.36], [0.75, 0.28], [1.73, 0.89], [2.47, 0.15], [1.39, 2.64], [0.86, 1.23], [2.67, 1.25], [0.47, -1.36],
];
export const LABELS: (0 | 1)[] = [...Array(28).fill(0), ...Array(12).fill(1)];
export const N = DATA.length;
export const K_MIN = 2;
export const K_MAX = 10;

/** Which fold (0 to k-1) each example is in. */
export function foldAssignment(k: number, shuffle: boolean, stratify: boolean, seed: number): number[] {
  const order = [...Array(N).keys()];
  if (shuffle) {
    const rnd = mulberry32(seed * 7919 + 13);
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }
  const fold = new Array<number>(N).fill(0);
  if (!stratify) {
    // consecutive chunks of the (possibly shuffled) order; the first N mod k folds get one extra example
    const base = Math.floor(N / k), extra = N % k;
    let p = 0;
    for (let f = 0; f < k; f++) {
      const size = base + (f < extra ? 1 : 0);
      for (let i = 0; i < size; i++) fold[order[p++]] = f;
    }
  } else {
    // deal each class out in turn, continuing from where the previous class stopped, so that every class
    // and the fold sizes are as even as possible
    let offset = 0;
    for (const c of [0, 1]) {
      const items = order.filter((i) => LABELS[i] === c);
      items.forEach((it, i) => { fold[it] = (offset + i) % k; });
      offset += items.length;
    }
  }
  return fold;
}

export type FoldResult = {
  fold: number;
  val: number[];          // example numbers in the validation fold
  nVal: number;
  nRare: number;          // class-1 examples in the validation fold
  nTrainRare: number;     // class-1 examples left for training
  correct: number;
  acc: number;
  missingClass: boolean;  // the training rows contain no example of one class
};

/** Train on every fold except f, score on fold f. */
export function scoreFold(assign: number[], f: number): FoldResult {
  const tr: number[] = [], val: number[] = [];
  assign.forEach((a, i) => (a === f ? val : tr).push(i));
  const n0 = tr.filter((i) => LABELS[i] === 0).length;
  const n1 = tr.length - n0;
  const cen = (c: number) => {
    const rows = tr.filter((i) => LABELS[i] === c);
    return [rows.reduce((s, i) => s + DATA[i][0], 0) / rows.length, rows.reduce((s, i) => s + DATA[i][1], 0) / rows.length];
  };
  let correct = 0;
  if (n0 === 0 || n1 === 0) {
    const guess = n0 === 0 ? 1 : 0;
    correct = val.filter((i) => LABELS[i] === guess).length;
  } else {
    const m0 = cen(0), m1 = cen(1);
    for (const i of val) {
      const d0 = Math.hypot(DATA[i][0] - m0[0], DATA[i][1] - m0[1]);
      const d1 = Math.hypot(DATA[i][0] - m1[0], DATA[i][1] - m1[1]);
      if ((d1 < d0 ? 1 : 0) === LABELS[i]) correct++;
    }
  }
  return {
    fold: f, val, nVal: val.length, nRare: val.filter((i) => LABELS[i] === 1).length, nTrainRare: n1,
    correct, acc: correct / val.length, missingClass: n0 === 0 || n1 === 0,
  };
}

export function runCV(k: number, shuffle: boolean, stratify: boolean, seed: number) {
  const assign = foldAssignment(k, shuffle, stratify, seed);
  const folds = Array.from({ length: k }, (_, f) => scoreFold(assign, f));
  return { assign, folds };
}

/** Mean and sample standard deviation (divide by n - 1) of a list of scores. */
export function meanSd(xs: number[]): { mean: number; sd: number } {
  const n = xs.length;
  const mean = xs.reduce((s, v) => s + v, 0) / n;
  const sd = n > 1 ? Math.sqrt(xs.reduce((s, v) => s + (v - mean) ** 2, 0) / (n - 1)) : 0;
  return { mean, sd };
}
