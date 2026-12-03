// Shared functions for the P5.13 widgets: the transposed convolution by scattering, and the idealised U-Net information flow.

// ---------- transposed convolution ----------
export const TC_INPUTS: Record<number, number[][]> = {
  2: [[1, 2], [3, 4]],
  3: [[1, 2, 0], [0, 3, 1], [2, 0, 1]],
};
/** Kernel of the widget: K[a][b] = (b - a + 1) mod 3, which is the 3x3 kernel [[1,2,0],[0,1,2],[2,0,1]] of the lesson for k = 3. */
export function tcKernel(k: number): number[][] {
  return Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => (((b - a + 1) % 3) + 3) % 3));
}
/** Output size along one axis, as in the nn.ConvTranspose2d documentation (dilation 1). */
export const tcSize = (n: number, k: number, s: number, p: number, o: number) => (n - 1) * s - 2 * p + (k - 1) + o + 1;

export type TcResult = {
  size: number; valid: boolean; full: number; // size of the uncropped scatter grid (without output padding)
  grid: number[][]; gridCounts: number[][]; // the whole scatter grid before cropping (size full + o)
  out: number[][]; counts: number[][]; // output values, and how many inputs reach each output cell
};
export function transposedConv(x: number[][], K: number[][], s: number, p: number, o: number): TcResult {
  const n = x.length, k = K.length;
  const size = tcSize(n, k, s, p, o);
  const full = (n - 1) * s + k;
  const valid = size > 0;
  const G = full + o; // o extra rows and columns at the bottom and right stay zero
  const v = Array.from({ length: G }, () => new Array(G).fill(0));
  const c = Array.from({ length: G }, () => new Array(G).fill(0));
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
    v[i * s + a][j * s + b] += x[i][j] * K[a][b];
    c[i * s + a][j * s + b] += 1;
  }
  const out: number[][] = [], counts: number[][] = [];
  if (valid) for (let r = 0; r < size; r++) { out.push(v[r + p].slice(p, p + size)); counts.push(c[r + p].slice(p, p + size)); }
  return { size, valid, full, grid: v, gridCounts: c, out, counts };
}

// ---------- U-Net information flow (idealised) ----------
export const N = 32;
/** A 32 by 32 scene mask drawn by code: a disc, a rectangle, a one-pixel line and a 2 by 2 dot (1 = object, 0 = background). */
export function sceneMask(): number[][] {
  const m = Array.from({ length: N }, () => new Array(N).fill(0));
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if ((r - 11) ** 2 + (c - 11) ** 2 <= 7 ** 2) m[r][c] = 1; // disc, centre (11,11), radius 7
    if (r >= 18 && r <= 27 && c >= 17 && c <= 29) m[r][c] = 1; // rectangle
  }
  for (let c = 19; c <= 30; c++) m[5][c] = 1; // thin line, one pixel wide
  for (let r = 26; r <= 27; r++) for (let c = 3; c <= 4; c++) m[r][c] = 1; // small dot
  return m;
}
export function avgPool2(m: number[][]): number[][] {
  const h = m.length / 2;
  return Array.from({ length: h }, (_, i) => Array.from({ length: h }, (_, j) => (m[2 * i][2 * j] + m[2 * i][2 * j + 1] + m[2 * i + 1][2 * j] + m[2 * i + 1][2 * j + 1]) / 4));
}
/** 2x bilinear upsampling with half-pixel centres (align_corners=False in PyTorch). */
export function upBilinear2(m: number[][]): number[][] {
  const h = m.length, H = 2 * h;
  const at = (a: number, b: number) => m[Math.min(h - 1, Math.max(0, a))][Math.min(h - 1, Math.max(0, b))];
  return Array.from({ length: H }, (_, i) => Array.from({ length: H }, (_, j) => {
    const y = (i + 0.5) / 2 - 0.5, x = (j + 0.5) / 2 - 0.5;
    const y0 = Math.floor(y), x0 = Math.floor(x), wy = y - y0, wx = x - x0;
    return (1 - wy) * (1 - wx) * at(y0, x0) + (1 - wy) * wx * at(y0, x0 + 1) + wy * (1 - wx) * at(y0 + 1, x0) + wy * wx * at(y0 + 1, x0 + 1);
  }));
}
export type Stage = { name: string; short: string; shape: [number, number, number]; res: number };
export const STAGES: Stage[] = [
  { name: 'Input image', short: 'Input', shape: [3, 32, 32], res: 32 },
  { name: 'Encoder level 1', short: 'Enc 1', shape: [16, 32, 32], res: 32 },
  { name: 'Encoder level 2', short: 'Enc 2', shape: [32, 16, 16], res: 16 },
  { name: 'Encoder level 3', short: 'Enc 3', shape: [64, 8, 8], res: 8 },
  { name: 'Bottleneck', short: 'Neck', shape: [128, 4, 4], res: 4 },
  { name: 'Decoder level 3', short: 'Dec 3', shape: [64, 8, 8], res: 8 },
  { name: 'Decoder level 2', short: 'Dec 2', shape: [32, 16, 16], res: 16 },
  { name: 'Decoder level 1', short: 'Dec 1', shape: [16, 32, 32], res: 32 },
  { name: 'Output (class scores)', short: 'Out', shape: [2, 32, 32], res: 32 },
];
/** skips = [skip at 32, skip at 16, skip at 8]. Returns what the decoder knows about the mask at each resolution. */
export function flow(mask: number[][], skips: [boolean, boolean, boolean]) {
  const L32 = mask, L16 = avgPool2(L32), L8 = avgPool2(L16), L4 = avgPool2(L8);
  const d8 = skips[2] ? L8 : upBilinear2(L4);
  const d16 = skips[1] ? L16 : upBilinear2(d8);
  const d32 = skips[0] ? L32 : upBilinear2(d16);
  const pred = d32.map((row) => row.map((v) => (v >= 0.5 ? 1 : 0)));
  let tp = 0, fp = 0, fn = 0;
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    if (pred[i][j] && mask[i][j]) tp++; else if (pred[i][j]) fp++; else if (mask[i][j]) fn++;
  }
  const iou = tp + fp + fn === 0 ? 1 : tp / (tp + fp + fn);
  return { L32, L16, L8, L4, d8, d16, d32, pred, tp, fp, fn, iou };
}
