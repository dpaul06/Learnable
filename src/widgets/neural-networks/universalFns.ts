// P4.11: targets, the piecewise-linear network built from ReLU units, and error measures.
// Kept apart from the Svelte file so tests can compare it with NumPy (lesson-plans/P4.11.md).

export type TargetId = 'sine' | 'kink' | 'steep' | 'bumpy';
export type Target = { id: TargetId; name: string; f: (x: number) => number; formula: string };

/** All targets live on [0, 1]. The "steep" and "bumpy" curves are made up for this lesson. */
export const TARGETS: Target[] = [
  { id: 'sine', name: 'sin', f: (x) => Math.sin(2 * Math.PI * x), formula: 'sin(2πx)' },
  { id: 'kink', name: 'corner', f: (x) => Math.abs(x - 0.3), formula: '|x − 0.3|' },
  { id: 'steep', name: 'steep', f: (x) => 1 / (1 + Math.exp(-40 * (x - 0.5))), formula: '1 / (1 + e^(−40(x − 0.5)))' },
  { id: 'bumpy', name: 'bumpy', f: (x) => 0.5 + 0.3 * Math.sin(4 * Math.PI * x) + 0.15 * Math.sin(14 * Math.PI * x), formula: '0.5 + 0.3 sin(4πx) + 0.15 sin(14πx)' },
];
export const targetById = (id: TargetId) => TARGETS.find((t) => t.id === id)!;

export const GRID = 801; // error is measured on 801 equally spaced points of [0, 1]
export const gridX = (j: number) => j / (GRID - 1);

export type Mode = 'interp' | 'ls';

/** Values of the n+1 knots t_i = i/n. */
export function interpValues(f: (x: number) => number, n: number): number[] {
  return Array.from({ length: n + 1 }, (_, i) => f(i / n));
}

/** Piecewise-linear function through the knot values v (knots i/n). */
export function evalPL(v: number[], x: number): number {
  const n = v.length - 1;
  const p = Math.min(n - 1, Math.max(0, Math.floor(x * n)));
  const u = x * n - p;
  return v[p] * (1 - u) + v[p + 1] * u;
}

/** Knot values that minimise the sum of squared errors on the grid (same knots, free output weights). */
export function lsValues(f: (x: number) => number, n: number): number[] {
  const m = n + 1;
  const A = Array.from({ length: m }, () => new Array(m + 1).fill(0));
  for (let j = 0; j < GRID; j++) {
    const x = gridX(j);
    const p = Math.min(n - 1, Math.max(0, Math.floor(x * n)));
    const u = x * n - p;
    const w = [1 - u, u];
    const y = f(x);
    for (let a = 0; a < 2; a++) {
      A[p + a][m] += w[a] * y;
      for (let b = 0; b < 2; b++) A[p + a][p + b] += w[a] * w[b];
    }
  }
  for (let c = 0; c < m; c++) {
    let piv = c;
    for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = c + 1; r < m; r++) {
      const k = A[r][c] / A[c][c];
      if (k !== 0) for (let q = c; q <= m; q++) A[r][q] -= k * A[c][q];
    }
  }
  const v = new Array(m).fill(0);
  for (let r = m - 1; r >= 0; r--) {
    let s = A[r][m];
    for (let q = r + 1; q < m; q++) s -= A[r][q] * v[q];
    v[r] = s / A[r][r];
  }
  return v;
}

export function knotValues(f: (x: number) => number, n: number, mode: Mode) {
  return mode === 'ls' ? lsValues(f, n) : interpValues(f, n);
}

/** Output weights of the n ReLU units ReLU(x - i/n): the first is the first slope, the rest are the changes of slope. */
export function reluWeights(v: number[]): { bias: number; c: number[] } {
  const n = v.length - 1;
  const s = Array.from({ length: n }, (_, i) => (v[i + 1] - v[i]) * n);
  return { bias: v[0], c: s.map((si, i) => (i === 0 ? si : si - s[i - 1])) };
}

export function errors(f: (x: number) => number, v: number[]) {
  let max = 0, sum = 0;
  for (let j = 0; j < GRID; j++) {
    const x = gridX(j);
    const e = Math.abs(evalPL(v, x) - f(x));
    if (e > max) max = e;
    sum += e;
  }
  return { max, mean: sum / GRID };
}
