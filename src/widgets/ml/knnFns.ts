// k-nearest-neighbour helpers for the P3.B1 widget. Plane is [0, 10] x [0, 10].
import type { Pt } from './knnPresets';

export type Metric = 'l2' | 'l1';
export const SIDE = 10;
export const G = 48; // grid cells per side for the decision regions

/** Squared L2 distance, or L1 distance. Ranking by squared L2 equals ranking by L2. */
export function dist(metric: Metric, ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return metric === 'l2' ? dx * dx + dy * dy : Math.abs(dx) + Math.abs(dy);
}

/**
 * Indices of the k nearest points to (x, y), nearest first. Equal distances are ordered by index
 * (the same rule as a stable sort). If there are fewer than k points, all of them are returned.
 */
export function nearest(pts: Pt[], x: number, y: number, k: number, metric: Metric, skip = -1): number[] {
  const idx: number[] = [];
  const d: number[] = [];
  for (let i = 0; i < pts.length; i++) {
    if (i === skip) continue;
    idx.push(i);
    d.push(dist(metric, x, y, pts[i][0], pts[i][1]));
  }
  const order = idx.map((_, j) => j).sort((a, b) => d[a] - d[b] || a - b);
  return order.slice(0, Math.min(k, order.length)).map((j) => idx[j]);
}

/**
 * Majority vote among the neighbours (listed nearest first). If several classes tie for the most
 * votes, the class of the nearest neighbour among the tied classes wins.
 */
export function vote(pts: Pt[], nn: number[], classes = 3): number {
  const counts = new Array(classes).fill(0);
  for (const i of nn) counts[pts[i][2]]++;
  const top = Math.max(...counts);
  for (const i of nn) if (counts[pts[i][2]] === top) return pts[i][2];
  return -1;
}

export function predictAt(pts: Pt[], x: number, y: number, k: number, metric: Metric): number {
  if (pts.length === 0) return -1;
  return vote(pts, nearest(pts, x, y, k, metric));
}

/** Predicted class of every cell centre, row-major, row 0 at y = 0 (the bottom). Empty data gives -1. */
export function predictGrid(pts: Pt[], k: number, metric: Metric): Int8Array {
  const out = new Int8Array(G * G).fill(-1);
  if (pts.length === 0) return out;
  const n = pts.length;
  const kk = Math.min(k, n);
  const d = new Float64Array(n);
  const order = new Array<number>(n);
  const counts = [0, 0, 0];
  for (let r = 0; r < G; r++) {
    const y = ((r + 0.5) * SIDE) / G;
    for (let c = 0; c < G; c++) {
      const x = ((c + 0.5) * SIDE) / G;
      for (let i = 0; i < n; i++) {
        d[i] = dist(metric, x, y, pts[i][0], pts[i][1]);
        order[i] = i;
      }
      order.sort((a, b) => d[a] - d[b] || a - b);
      counts[0] = counts[1] = counts[2] = 0;
      for (let j = 0; j < kk; j++) counts[pts[order[j]][2]]++;
      const top = Math.max(counts[0], counts[1], counts[2]);
      let cls = -1;
      for (let j = 0; j < kk; j++) {
        if (counts[pts[order[j]][2]] === top) { cls = pts[order[j]][2]; break; }
      }
      out[r * G + c] = cls;
    }
  }
  return out;
}

/** How many of `evalPts` the `train` set classifies correctly. Passing the training set itself counts each point as its own neighbour. */
export function accuracy(train: Pt[], evalPts: Pt[], k: number, metric: Metric): { right: number; total: number } {
  let right = 0;
  for (const p of evalPts) if (predictAt(train, p[0], p[1], k, metric) === p[2]) right++;
  return { right, total: evalPts.length };
}

/** Horizontal runs of equal class in one grid row: [startCell, length, class]. Class -1 (no data) is skipped. */
export function runsOfRow(grid: Int8Array, r: number): Array<[number, number, number]> {
  const runs: Array<[number, number, number]> = [];
  let c = 0;
  while (c < G) {
    const cls = grid[r * G + c];
    let e = c + 1;
    while (e < G && grid[r * G + e] === cls) e++;
    if (cls >= 0) runs.push([c, e - c, cls]);
    c = e;
  }
  return runs;
}
