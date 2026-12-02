// P5.6: pooling on a small image, with a shift and the gradient of the sum of the outputs.
// out = floor((n - k) / s) + 1 per axis (no padding); max pooling sends the gradient to the first maximum of a window
// (row by row), average pooling gives 1/k^2 to every cell of the window.

export type Img = number[][];
export type PoolKind = 'max' | 'avg';

export const N = 8;

/** A short stroke like a handwritten 7, values 0-9. */
export const STROKE: Img = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 6, 9, 9, 6, 0, 0],
  [0, 0, 0, 0, 4, 9, 4, 0],
  [0, 0, 0, 4, 9, 4, 0, 0],
  [0, 0, 0, 4, 9, 4, 0, 0],
  [0, 0, 4, 9, 4, 0, 0, 0],
  [0, 0, 4, 9, 4, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

/** One bright pixel on a dark background. */
export const DOT: Img = Array.from({ length: N }, (_, r) => Array.from({ length: N }, (_, c) => (r === 3 && c === 2 ? 9 : 0)));

/** Shift to the right by n pixels (left when n < 0); cells that come in are 0 and cells that leave are dropped. */
export function shiftImg(img: Img, n: number): Img {
  return img.map((row) => row.map((_, c) => (c - n >= 0 && c - n < N ? row[c - n] : 0)));
}

export const outLen = (k: number, s: number): number => Math.floor((N - k) / s) + 1;

export type Pooled = { out: number[][]; arg: [number, number][][] };

export function pool(img: Img, kind: PoolKind, k: number, s: number): Pooled {
  const m = outLen(k, s);
  const out: number[][] = [], arg: [number, number][][] = [];
  for (let i = 0; i < m; i++) {
    const row: number[] = [], arow: [number, number][] = [];
    for (let j = 0; j < m; j++) {
      let best = -Infinity, br = 0, bc = 0, sum = 0;
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
        const v = img[i * s + a][j * s + b];
        sum += v;
        if (v > best) { best = v; br = i * s + a; bc = j * s + b; }
      }
      row.push(kind === 'max' ? best : sum / (k * k));
      arow.push([br, bc]);
    }
    out.push(row); arg.push(arow);
  }
  return { out, arg };
}

/** Gradient of the sum of all outputs with respect to every input pixel. */
export function gradSum(img: Img, kind: PoolKind, k: number, s: number): number[][] {
  const m = outLen(k, s);
  const g = Array.from({ length: N }, () => new Array(N).fill(0));
  const { arg } = pool(img, kind, k, s);
  for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) {
    if (kind === 'max') g[arg[i][j][0]][arg[i][j][1]] += 1;
    else for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) g[i * s + a][j * s + b] += 1 / (k * k);
  }
  return g;
}
