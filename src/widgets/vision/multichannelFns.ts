// Pure functions for the P5.5 widgets: a multi-channel valid, stride-1 cross-correlation (tensors are (C, H, W),
// kernels are (C_out, C_in, k, k)), parameter and multiply-add counts, and the 1x1 (per-pixel) special case.

export type Grid = number[][];
export type Volume = number[][][]; // (C, H, W)
export type KernelBank = number[][][][]; // (C_out, C_in, k, k)

export const MC_INPUT: Volume = [
  [[1, 2, 0], [0, 1, 3], [2, 1, 1]],
  [[2, 0, 1], [1, 1, 0], [0, 3, 2]],
];
export const MC_KERNELS: KernelBank = [
  [[[1, 0], [0, -1]], [[0, 1], [1, 0]]],
  [[[1, 1], [1, 1]], [[-1, 0], [0, -1]]],
  [[[0, 1], [-1, 0]], [[1, -1], [0, 0]]],
];
export const MC_BIAS = [1, 0, -1];

export const outSize = (n: number, k: number) => Math.max(0, n - k + 1);

/** Products of one channel slice of the window with one channel slice of one kernel (k x k numbers). */
export function sliceProducts(x: Volume, K: KernelBank, o: number, c: number, i: number, j: number): Grid {
  return K[o][c].map((row, a) => row.map((w, d) => x[c][i + a][j + d] * w));
}
export const sumGrid = (g: Grid) => g.reduce((s, r) => s + r.reduce((t, v) => t + v, 0), 0);

/** One output value: the sum over all input channels of the k*k products, plus the bias of that output channel. */
export function outputValue(x: Volume, K: KernelBank, bias: number[], o: number, i: number, j: number): number {
  let s = bias[o];
  for (let c = 0; c < K[o].length; c++) s += sumGrid(sliceProducts(x, K, o, c, i, j));
  return s;
}

/** The whole output volume (C_out, H-k+1, W-k+1). */
export function convolveVolume(x: Volume, K: KernelBank, bias: number[], cout = K.length): Volume {
  const k = K[0][0].length;
  const H = x[0].length;
  const W = x[0][0].length;
  const out: Volume = [];
  for (let o = 0; o < cout; o++) {
    const m: Grid = [];
    for (let i = 0; i < outSize(H, k); i++) {
      const r: number[] = [];
      for (let j = 0; j < outSize(W, k); j++) r.push(outputValue(x, K, bias, o, i, j));
      m.push(r);
    }
    out.push(m);
  }
  return out;
}

/** Learned numbers of a convolution layer with groups g (g = 1 is the ordinary layer): C_out * (C_in/g * k^2 + 1). */
export const convParams = (cin: number, cout: number, k: number, groups = 1, bias = true) =>
  cout * ((cin / groups) * k * k + (bias ? 1 : 0));
/** Multiply-adds for an output of size ho x wo (one per weight use; bias additions not counted). */
export const convMacs = (cin: number, cout: number, k: number, ho: number, wo: number, groups = 1) =>
  ho * wo * cout * (cin / groups) * k * k;

// 1x1 widget data: three channels, a 2x2 image, and a 2x3 matrix.
export const PX_IMAGE: Volume = [
  [[3, 0], [1, 2]],
  [[5, 1], [0, 4]],
  [[2, 2], [1, 0]],
];
export const PX_W: Grid = [[1, 0, -1], [2, 1, 1]];
export const PX_B = [0, -1];

/** The 1x1 convolution applied pixel by pixel as W x + b on the vector of channel values. */
export function perPixel(x: Volume, W: Grid, b: number[], i: number, j: number): number[] {
  return W.map((row, o) => row.reduce((s, w, c) => s + w * x[c][i][j], b[o]));
}
