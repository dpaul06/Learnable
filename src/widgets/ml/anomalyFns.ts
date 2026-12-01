// P3.C5: the three anomaly scores of the contamination-slider widget, kept apart from the Svelte file so tests can check them.
// A bigger score always means "more unusual". Data and trees come from anomalyData.ts.
import { DATA_X, DATA_Y, FOREST, GRID, PSI } from './anomalyData';

export type Method = 'maha' | 'knn' | 'iso';
export const K = 5;

const N = DATA_X.length;
const mx = DATA_X.reduce((a, p) => a + p[0], 0) / N;
const my = DATA_X.reduce((a, p) => a + p[1], 0) / N;
let sxx = 0, sxy = 0, syy = 0;
for (const [x, y] of DATA_X) {
  sxx += (x - mx) ** 2;
  sxy += (x - mx) * (y - my);
  syy += (y - my) ** 2;
}
sxx /= N - 1; sxy /= N - 1; syy /= N - 1;
const det = sxx * syy - sxy * sxy;

/** Squared Mahalanobis distance from the mean of all 200 points (their sample covariance matrix, n - 1 in the denominator). */
export function mahalanobis2(px: number, py: number): number {
  const dx = px - mx, dy = py - my;
  return (syy * dx * dx - 2 * sxy * dx * dy + sxx * dy * dy) / det;
}

/** Distance to the k-th nearest of the 200 data points. For a data point, skip itself (k + 1 counting itself at 0). */
export function knnDistance(px: number, py: number, skipSelf: boolean): number {
  const d: number[] = [];
  for (const [x, y] of DATA_X) d.push(Math.hypot(px - x, py - y));
  d.sort((a, b) => a - b);
  return d[skipSelf ? K : K - 1];
}

/** Average path length of an unsuccessful search in a binary search tree of n items, c(n) of Liu, Ting and Zhou (2008). */
export function avgPath(n: number): number {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  return 2 * (Math.log(n - 1) + 0.5772156649015329) - (2 * (n - 1)) / n;
}

function treePath(tree: number[], px: number, py: number): number {
  let k = 0;
  for (;;) {
    const f = tree[4 * k];
    if (f < 0) return tree[4 * k + 1];
    k = (f === 0 ? px : py) <= tree[4 * k + 1] ? tree[4 * k + 2] : tree[4 * k + 3];
  }
}

/** Mean path length over the 50 trees. */
export function meanPath(px: number, py: number): number {
  let s = 0;
  for (const t of FOREST) s += treePath(t, px, py);
  return s / FOREST.length;
}

/** Isolation score s = 2^(-E[h] / c(psi)) with psi = 64, between 0 and 1; near 1 means isolated after very few cuts. */
export function isoScore(px: number, py: number): number {
  return Math.pow(2, -meanPath(px, py) / avgPath(PSI));
}

export function score(m: Method, px: number, py: number, skipSelf = false): number {
  if (m === 'maha') return mahalanobis2(px, py);
  if (m === 'knn') return knnDistance(px, py, skipSelf);
  return isoScore(px, py);
}

export function dataScores(m: Method): number[] {
  return DATA_X.map(([x, y]) => score(m, x, y, true));
}

export function gridScores(m: Method): Float64Array {
  const { x0, dx, nx, y0, dy, ny } = GRID;
  const out = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out[j * nx + i] = score(m, x0 + dx * (i + 0.5), y0 + dy * (j + 0.5));
  return out;
}

export type Flags = { n: number; threshold: number; flagged: boolean[]; caught: number; normalFlagged: number; precision: number; recall: number };

/** Flag the round(c * 200) highest scores. The threshold is the lowest flagged score. */
export function flagTop(scores: number[], c: number): Flags {
  const n = Math.max(1, Math.round(c * scores.length));
  const order = scores.map((s, i) => i).sort((a, b) => scores[b] - scores[a]);
  const flagged = new Array<boolean>(scores.length).fill(false);
  let caught = 0;
  for (let r = 0; r < n; r++) {
    flagged[order[r]] = true;
    if (DATA_Y[order[r]] === 1) caught += 1;
  }
  const total = DATA_Y.reduce((a, b) => a + b, 0);
  return { n, threshold: scores[order[n - 1]], flagged, caught, normalFlagged: n - caught, precision: caught / n, recall: caught / total };
}
