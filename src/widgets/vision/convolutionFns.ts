// Pure functions for the P5.2 widgets: valid-mode cross-correlation, the flipped (true) convolution, shifts and the
// gradient with respect to the kernel. Everything is a plain array of rows; indices start at 0.

export type Grid = number[][];

export const IMAGES: { id: string; name: string; pixels: Grid }[] = [
  { id: 'edge', name: 'Edge (worked example)', pixels: [[1, 2, 0, 8, 9], [2, 1, 1, 9, 8], [1, 0, 2, 7, 9], [2, 1, 1, 9, 9], [0, 2, 1, 8, 7]] },
  { id: 'plus', name: 'Plus', pixels: [[0, 0, 9, 0, 0], [0, 0, 9, 0, 0], [9, 9, 9, 9, 9], [0, 0, 9, 0, 0], [0, 0, 9, 0, 0]] },
  { id: 'diag', name: 'Diagonal', pixels: [[9, 0, 0, 0, 0], [0, 9, 0, 0, 0], [0, 0, 9, 0, 0], [0, 0, 0, 9, 0], [0, 0, 0, 0, 9]] },
];

export const KERNELS: Record<number, { id: string; name: string; k: Grid }[]> = {
  3: [
    { id: 'vedge', name: 'Vertical edge', k: [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]] },
    { id: 'hedge', name: 'Horizontal edge', k: [[-1, -1, -1], [0, 0, 0], [1, 1, 1]] },
    { id: 'copy', name: 'Centre only', k: [[0, 0, 0], [0, 1, 0], [0, 0, 0]] },
  ],
  2: [
    { id: 'vedge', name: 'Vertical edge', k: [[-1, 1], [-1, 1]] },
    { id: 'hedge', name: 'Horizontal edge', k: [[-1, -1], [1, 1]] },
    { id: 'copy', name: 'Corner only', k: [[1, 0], [0, 0]] },
  ],
};

export const rows = (g: Grid) => g.length;
export const cols = (g: Grid) => (g.length ? g[0].length : 0);
export const clone = (g: Grid): Grid => g.map((r) => r.slice());

/** Output size of a valid, stride-1 operation: n - k + 1 (never below 0). */
export const outSize = (n: number, k: number) => Math.max(0, n - k + 1);

/** Rotate a kernel by 180 degrees: reverse the rows and reverse the columns. */
export const flip = (K: Grid): Grid => K.map((r) => r.slice().reverse()).reverse();

/** The k*k products of one window with the kernel; their sum plus the bias is one output value. */
export function windowProducts(x: Grid, K: Grid, i: number, j: number): Grid {
  return K.map((row, a) => row.map((w, c) => x[i + a][j + c] * w));
}
export const sumGrid = (g: Grid) => g.reduce((s, r) => s + r.reduce((t, v) => t + v, 0), 0);

/** Valid cross-correlation (what nn.Conv2d computes): y[i][j] = b + sum_{a,c} K[a][c] * x[i+a][j+c]. */
export function crossCorrelate(x: Grid, K: Grid, b = 0): Grid {
  const out: Grid = [];
  for (let i = 0; i < outSize(rows(x), rows(K)); i++) {
    const r: number[] = [];
    for (let j = 0; j < outSize(cols(x), cols(K)); j++) r.push(sumGrid(windowProducts(x, K, i, j)) + b);
    out.push(r);
  }
  return out;
}

/** Mathematical convolution in valid mode: the same sliding sum, but with the kernel rotated by 180 degrees first. */
export const convolve = (x: Grid, K: Grid, b = 0): Grid => crossCorrelate(x, flip(K), b);

/** Move the content by (dr, dc), filling with zeros and dropping what leaves the grid. */
export function shiftGrid(g: Grid, dr: number, dc: number): Grid {
  const R = rows(g), C = cols(g);
  return g.map((_, i) => g[0].map((__, j) => (i - dr >= 0 && i - dr < R && j - dc >= 0 && j - dc < C ? g[i - dr][j - dc] : 0)));
}

/** The shape of the shift widget: a 3-pixel "L" of value 9 on a zero SHIFT_N x SHIFT_N background, top-left corner at (r, c). */
export const L_SHAPE: [number, number][] = [[0, 0], [1, 0], [1, 1]];
export const SHIFT_N = 9;
export const SHIFT_START: [number, number] = [3, 3];
export const SHIFT_MAX = SHIFT_N - 2; // the L is 2 x 2, so its corner can be at 0..SHIFT_N-2
export const SHIFT_KERNEL: Grid = [[-1, 0, 1], [-1, 0, 1], [-1, 0, 1]];
export function shapeImage(r: number, c: number): Grid {
  const g: Grid = Array.from({ length: SHIFT_N }, () => Array(SHIFT_N).fill(0));
  for (const [dr, dc] of L_SHAPE) g[r + dr][c + dc] = 9;
  return g;
}

/** Zero-pad a grid by p pixels on every side (used only to show the responses that a valid-mode map cannot hold). */
export function padGrid(g: Grid, p: number): Grid {
  const W = cols(g) + 2 * p;
  return [...Array.from({ length: p }, () => Array(W).fill(0)), ...g.map((r) => [...Array(p).fill(0), ...r, ...Array(p).fill(0)]), ...Array.from({ length: p }, () => Array(W).fill(0))];
}

/** The L at (r, c) with the 3x3 kernel: the (N+2)x(N+2) map of every window that touches the image, and which cells are inside
 * the (N-2)x(N-2) valid map. Nonzero responses outside it are "lost" in valid mode. */
export function shiftReport(r: number, c: number) {
  const full = crossCorrelate(padGrid(shapeImage(r, c), 2), SHIFT_KERNEL);
  const inside = (i: number, j: number) => i >= 2 && i <= SHIFT_N - 1 && j >= 2 && j <= SHIFT_N - 1;
  let total = 0, lost = 0;
  const lostCell = full.map((row, i) => row.map((v, j) => { const l = v !== 0 && !inside(i, j); if (v !== 0) total++; if (l) lost++; return l; }));
  const valid = full.slice(2, SHIFT_N).map((row) => row.slice(2, SHIFT_N));
  return { full, valid, total, lost, lostCell, inside };
}

/** Gradient of the loss with respect to the kernel, given the upstream gradient G = dL/dy: a cross-correlation of x with G. */
export const kernelGradient = (x: Grid, G: Grid): Grid => crossCorrelate(x, G, 0);
export const biasGradient = (G: Grid) => sumGrid(G);

export const GRAD_UPSTREAM: Grid = [[1, 0, -1], [2, 1, 0], [0, -1, 1]];

/** Terms that make up one entry of the kernel gradient: G[i][j] * x[i+a][j+c] for every output position (i, j). */
export function gradTerms(x: Grid, G: Grid, a: number, c: number): Grid {
  return G.map((row, i) => row.map((g, j) => g * x[i + a][j + c]));
}
