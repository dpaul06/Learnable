// P5.4: size arithmetic of one convolution dimension (the widget uses the same numbers for height and width).
// out = floor((H + 2p - d(k-1) - 1) / s) + 1, the formula of the nn.Conv2d documentation.

export type Cfg = { H: number; k: number; p: number; s: number; d: number };

/** Effective kernel size: the width of the window a dilated kernel covers. */
export const effKernel = (k: number, d: number): number => d * (k - 1) + 1;

/** Numerator of the formula: H + 2p - d(k-1) - 1. */
export const numerator = (c: Cfg): number => c.H + 2 * c.p - c.d * (c.k - 1) - 1;

/** Output length. A value below 1 means PyTorch would raise an error. */
export const outSize = (c: Cfg): number => Math.floor(numerator(c) / c.s) + 1;

/** Padded indices (0 = first padding cell) read by the kernel at output position j. */
export function taps(c: Cfg, j: number): number[] {
  const t: number[] = [];
  for (let i = 0; i < c.k; i++) t.push(j * c.s + i * c.d);
  return t;
}

/** How many output positions read each real input index (length H). Zero entries are never read. */
export function reads1d(c: Cfg): number[] {
  const out = outSize(c);
  const u = new Array(c.H).fill(0);
  for (let j = 0; j < out; j++) for (const t of taps(c, j)) {
    const r = t - c.p;
    if (r >= 0 && r < c.H) u[r]++;
  }
  return u;
}

export type Summary = {
  out: number; keff: number; num: number; valid: boolean; reads: number[]; unused: number[];
  minRead: number; maxRead: number; params: number; macs: number; same: boolean;
};

export function summarize(c: Cfg): Summary {
  const out = outSize(c);
  const valid = out >= 1;
  const reads = valid ? reads1d(c) : new Array(c.H).fill(0);
  const unused = valid ? reads.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0) : [];
  // in 2-D a pixel is read u_i * u_j times
  const mn = Math.min(...reads), mx = Math.max(...reads);
  return {
    out, keff: effKernel(c.k, c.d), num: numerator(c), valid, reads, unused,
    minRead: mn * mn, maxRead: mx * mx, params: c.k * c.k, macs: valid ? out * out * c.k * c.k : 0, same: valid && out === c.H,
  };
}

const minus = (v: number): string => String(v).replace('-', '−');

/** The formula with the numbers put in, as plain text. */
export function formulaText(c: Cfg): string {
  const n = numerator(c);
  const out = outSize(c);
  const top = `${c.H} + 2·${c.p} − ${c.d}·(${c.k} − 1) − 1`;
  return `⌊(${top}) / ${c.s}⌋ + 1 = ⌊${minus(n)} / ${c.s}⌋ + 1 = ${minus(out)}`;
}
