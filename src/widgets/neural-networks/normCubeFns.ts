// P4.19: the tensor of the "which cells share one statistic" widget. Shape (N, C, L) = 4 examples, 4 channels (features),
// 3 positions (pixels or tokens). Kept apart from the Svelte file so tests can compare it with NumPy (tests/data/P4.19-expected.json).
export const N = 4;
export const C = 4;
export const L = 3;
export const EPS = 1e-5;

// V[n][c][l], one decimal, made with a seeded NumPy generator (channels differ in centre and spread, examples in offset).
export const V: number[][][] = [
  [[0.6, 2.0, 1.4], [6.5, 11.7, 3.2], [-2.8, -5.1, -2.7], [6.3, 2.7, 6.6]],
  [[2.3, 1.4, 4.0], [13.2, 5.3, 6.0], [-2.4, -2.4, -4.5], [9.6, 6.3, 3.4]],
  [[2.6, 2.8, 1.4], [7.7, 3.8, 9.8], [-0.8, -4.6, -1.4], [3.5, 6.5, 5.5]],
  [[3.8, 4.5, 3.8], [14.2, 13.2, 17.8], [-2.9, 2.2, -0.2], [10.2, 8.4, 13.6]],
];

export type Mode = 'bn' | 'ln' | 'gn' | 'in' | 'rms';
export type Cell = [number, number, number]; // n, c, l

export const MODES: { id: Mode; name: string; short: string }[] = [
  { id: 'bn', name: 'BatchNorm', short: 'one statistic per channel, over the examples and positions' },
  { id: 'ln', name: 'LayerNorm', short: 'one statistic per example and position, over the channels (the transformer form)' },
  { id: 'gn', name: 'GroupNorm', short: 'one statistic per example and group of channels, over the group and the positions' },
  { id: 'in', name: 'InstanceNorm', short: 'one statistic per example and channel, over the positions' },
  { id: 'rms', name: 'RMSNorm', short: 'like LayerNorm, but only a root mean square, with no mean subtracted' },
];

/** The cells that share one statistic, for every statistic of the method. */
export function slices(mode: Mode, g = 1): Cell[][] {
  const out: Cell[][] = [];
  if (mode === 'bn') {
    for (let c = 0; c < C; c++) { const s: Cell[] = []; for (let n = 0; n < N; n++) for (let l = 0; l < L; l++) s.push([n, c, l]); out.push(s); }
  } else if (mode === 'ln' || mode === 'rms') {
    for (let n = 0; n < N; n++) for (let l = 0; l < L; l++) { const s: Cell[] = []; for (let c = 0; c < C; c++) s.push([n, c, l]); out.push(s); }
  } else if (mode === 'gn') {
    const cg = C / g;
    for (let n = 0; n < N; n++) for (let gi = 0; gi < g; gi++) {
      const s: Cell[] = [];
      for (let c = gi * cg; c < (gi + 1) * cg; c++) for (let l = 0; l < L; l++) s.push([n, c, l]);
      out.push(s);
    }
  } else {
    for (let n = 0; n < N; n++) for (let c = 0; c < C; c++) { const s: Cell[] = []; for (let l = 0; l < L; l++) s.push([n, c, l]); out.push(s); }
  }
  return out;
}

export type Result = { before: number[]; after: number[]; mean: number; stat: number; cells: Cell[] };

/** Normalizes one slice. stat is the variance (mean of squares for RMSNorm). */
export function normalize(mode: Mode, cells: Cell[]): Result {
  const before = cells.map(([n, c, l]) => V[n][c][l]);
  const k = before.length;
  const mean = before.reduce((a, b) => a + b, 0) / k;
  if (mode === 'rms') {
    const ms = before.reduce((a, b) => a + b * b, 0) / k;
    const r = Math.sqrt(ms + EPS);
    return { before, after: before.map((v) => v / r), mean, stat: ms, cells };
  }
  const v = before.reduce((a, b) => a + (b - mean) ** 2, 0) / k;
  const r = Math.sqrt(v + EPS);
  return { before, after: before.map((x) => (x - mean) / r), mean, stat: v, cells };
}

/** The box (index ranges) that a slice occupies; every slice of every method is a box. */
export function box(cells: Cell[]) {
  const lo = [99, 99, 99], hi = [-1, -1, -1];
  for (const c of cells) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], c[a]); hi[a] = Math.max(hi[a], c[a]); }
  return { n0: lo[0], n1: hi[0] + 1, c0: lo[1], c1: hi[1] + 1, l0: lo[2], l1: hi[2] + 1 };
}
