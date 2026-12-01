// P3.B5: gradient boosting for squared error on one input. The data are made up: y = sin(1.4 x) + 0.25 x + noise (sd 0.4) on
// [0, 6], 30 training and 30 validation points, drawn once with NumPy (default_rng(3)) and rounded to two decimals. The lesson's
// runnable cell regenerates exactly these numbers. The model starts at the mean of the training targets and adds `rounds` small
// regression trees; each tree is fitted (least squares, greedy splits) to the current residuals and scaled by the learning rate.

export const XT = [0.01, 0.18, 0.51, 0.56, 0.68, 0.96, 1.42, 1.71, 1.76, 1.79, 1.88, 2.35, 2.58, 2.6, 2.83, 2.87, 3.1, 3.49, 3.51, 3.52, 3.89, 4.18, 4.24, 4.41, 4.43, 4.64, 4.81, 5.35, 5.74, 5.84];
export const YT = [-0.34, 0.18, 1.14, 1.08, 1.02, 1.48, 0.14, 1.52, 0.68, 0.37, 1.07, 0.72, 0.01, -0.26, -0.01, -0.07, 0.41, 0.19, -0.02, 0.35, 0.15, 0.26, 0.95, 1.23, 0.94, 1.06, 1.73, 1.27, 2.69, 2.61];
export const XV = [0.31, 0.32, 0.51, 0.76, 1.01, 1.16, 1.23, 1.28, 1.28, 1.78, 2.22, 2.96, 3.27, 3.4, 3.64, 3.74, 4.08, 4.24, 4.25, 4.48, 4.51, 4.72, 4.74, 5.1, 5.11, 5.15, 5.53, 5.79, 5.79, 5.82];
export const YV = [1.05, -0.07, 0.54, 0.94, 1.33, 1.52, 0.8, 0.6, 1.29, 1.54, 0.89, -0.02, -0.3, -0.03, -0.11, 0.4, 0.16, 0.77, 0.69, 1.33, 1.25, 2.52, 2.13, 2.63, 1.23, 1.95, 2.13, 2.63, 1.5, 2.88];
export const MAX_ROUNDS = 100;
export const X_MAX = 6;

export type Node = { leaf: true; v: number } | { leaf: false; t: number; l: Node; r: Node };

/** Greedy least-squares regression tree of the given depth on inputs already sorted by x; leaf value = mean target. */
export function buildTree(x: number[], r: number[], depth: number): Node {
  const grow = (lo: number, hi: number, d: number): Node => {   // examples lo..hi-1
    const n = hi - lo;
    let s = 0;
    for (let i = lo; i < hi; i++) s += r[i];
    const mean = s / n;
    if (d === 0 || n < 2) return { leaf: true, v: mean };
    let best = -Infinity, cut = -1, sl = 0;
    for (let i = lo; i < hi - 1; i++) {
      sl += r[i];
      if (x[i + 1] === x[i]) continue;
      const nl = i + 1 - lo, nr = hi - (i + 1), sr = s - sl;
      const gain = (sl * sl) / nl + (sr * sr) / nr;          // maximising this minimises the squared error
      if (gain > best + 1e-12) { best = gain; cut = i + 1; }
    }
    if (cut < 0) return { leaf: true, v: mean };
    return { leaf: false, t: (x[cut - 1] + x[cut]) / 2, l: grow(lo, cut, d - 1), r: grow(cut, hi, d - 1) };
  };
  return grow(0, x.length, depth);
}

export const predictTree = (tr: Node, x: number): number => (tr.leaf ? tr.v : x <= tr.t ? predictTree(tr.l, x) : predictTree(tr.r, x));
export function thresholds(tr: Node, out: number[] = []): number[] {
  if (!tr.leaf) { out.push(tr.t); thresholds(tr.l, out); thresholds(tr.r, out); }
  return out;
}

export type Boosted = { f0: number; nu: number; depth: number; trees: Node[]; train: number[]; val: number[]; best: number };

const mse = (y: number[], p: number[]) => y.reduce((a, v, i) => a + (v - p[i]) ** 2, 0) / y.length;

/** The initial prediction (mean of the training targets), then `rounds` trees. train[m] and val[m] are the mean squared errors after m trees. */
export function boost(nu: number, depth: number, rounds = MAX_ROUNDS): Boosted {
  const f0 = YT.reduce((a, b) => a + b, 0) / YT.length;
  const Ft = YT.map(() => f0), Fv = YV.map(() => f0);
  const trees: Node[] = [], train = [mse(YT, Ft)], val = [mse(YV, Fv)];
  for (let m = 0; m < rounds; m++) {
    const tree = buildTree(XT, YT.map((y, i) => y - Ft[i]), depth);
    trees.push(tree);
    for (let i = 0; i < Ft.length; i++) Ft[i] += nu * predictTree(tree, XT[i]);
    for (let i = 0; i < Fv.length; i++) Fv[i] += nu * predictTree(tree, XV[i]);
    train.push(mse(YT, Ft)); val.push(mse(YV, Fv));
  }
  let best = 0;
  for (let m = 1; m <= rounds; m++) if (val[m] < val[best] - 1e-12) best = m;   // first round with the lowest validation MSE
  return { f0, nu, depth, trees, train, val, best };
}

/** The ensemble after m trees at x. */
export const ensemble = (b: Boosted, m: number, x: number) => {
  let s = b.f0;
  for (let k = 0; k < m; k++) s += b.nu * predictTree(b.trees[k], x);
  return s;
};

/** Breakpoints and values of a piecewise-constant function on [0, X_MAX] as a list of [x, y] corners for a step path. */
export function stepPath(cuts: number[], value: (x: number) => number): [number, number][] {
  const c = [...new Set(cuts)].filter((t) => t > 0 && t < X_MAX).sort((a, b) => a - b);
  const edges = [0, ...c, X_MAX];
  const pts: [number, number][] = [];
  for (let i = 0; i < edges.length - 1; i++) {
    const v = value((edges[i] + edges[i + 1]) / 2);
    pts.push([edges[i], v], [edges[i + 1], v]);
  }
  return pts;
}
export const ensembleCuts = (b: Boosted, m: number) => b.trees.slice(0, m).flatMap((t) => thresholds(t));
