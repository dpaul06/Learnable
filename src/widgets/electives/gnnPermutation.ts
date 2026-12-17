// P11.1: the same four-node graph written down in different orders. Nodes A to D, edges A-B, A-C, B-C, C-D,
// one number per node. The "mean layer" gives each node the average of its own number and its neighbours' numbers.
export const NAMES = ['A', 'B', 'C', 'D'];
export const BASE_EDGES: [number, number][] = [[0, 1], [0, 2], [1, 2], [2, 3]];
export const BASE_X = [1, 2, 3, 4];
export const ORDERS: number[][] = [[0, 1, 2, 3], [3, 2, 1, 0], [1, 3, 0, 2], [2, 0, 3, 1]];

/** Adjacency matrix when the nodes are listed in `order` (order[r] = which node sits in row r). */
export function adjacency(order: number[]): number[][] {
  const a = Array.from({ length: 4 }, () => Array(4).fill(0));
  for (const [i, j] of BASE_EDGES) {
    const r = order.indexOf(i), c = order.indexOf(j);
    a[r][c] = 1; a[c][r] = 1;
  }
  return a;
}
export const features = (order: number[]) => order.map((i) => BASE_X[i]);

/** Mean layer, computed from the matrix and the list only (no names): row r gets the mean over itself and its neighbours. */
export function meanLayer(a: number[][], x: number[]): number[] {
  return a.map((row, r) => {
    let s = x[r], n = 1;
    row.forEach((v, c) => { if (v) { s += x[c]; n += 1; } });
    return s / n;
  });
}
/** The same output regrouped by node name (A to D). */
export function byName(order: number[], out: number[]): number[] {
  const res = Array(4).fill(0);
  order.forEach((node, r) => { res[node] = out[r]; });
  return res;
}
export const flatten = (a: number[][]) => a.flat().join('');
