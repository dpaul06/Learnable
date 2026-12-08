// P10.B8: published device specs, operation counts and the roofline formula.
// Every spec below is a number from the vendor page named in `source`; sparsity figures are NOT used (dense only).

export type Prec = 'fp32' | 'tf32' | 'bf16' | 'fp8';

export interface Device {
  id: string;
  name: string;
  /** memory bandwidth, GB/s (10^9 bytes per second) */
  bw: number;
  /** memory size, GB */
  memGB: number;
  /** dense peak, TFLOP/s per precision (10^12 FLOP/s) */
  peaks: Partial<Record<Prec, number>>;
  source: string;
  note: string;
}

export const DEVICES: Device[] = [
  {
    id: 'a100', name: 'NVIDIA A100 80GB SXM', bw: 2039, memGB: 80,
    peaks: { fp32: 19.5, tf32: 156, bf16: 312 },
    source: 'NVIDIA A100 product page',
    note: 'Dense figures. The page also lists 312 (TF32) and 624 (BF16) "with sparsity", which are not used here.',
  },
  {
    id: 'h100', name: 'NVIDIA H100 SXM', bw: 3350, memGB: 80,
    peaks: { fp32: 67, tf32: 494.5, bf16: 989, fp8: 1979 },
    source: 'NVIDIA H100 product page',
    note: 'The page marks its tensor-core figures "with sparsity" (TF32 989, BF16 1,979, FP8 3,958). Dense is half: 494.5, 989 and 1,979. FP32 (67) is not a sparsity figure.',
  },
  {
    id: 'tpu', name: 'Google TPU v5p (one chip)', bw: 2765, memGB: 95,
    peaks: { bf16: 459 },
    source: 'Google Cloud TPU v5p documentation',
    note: 'Only the bf16 peak is stated on the page. 95 GiB of HBM is user-allocatable.',
  },
  {
    id: 'rtx4090', name: 'NVIDIA GeForce RTX 4090', bw: 1008, memGB: 24,
    peaks: { fp32: 82.6, tf32: 82.6, bf16: 165.2 },
    source: 'NVIDIA Ada GPU Architecture whitepaper, Appendix A',
    note: 'BF16 is the dense tensor rate with FP32 accumulation (165.2; 330.4 with sparsity). FP32 is the non-tensor rate.',
  },
  {
    id: 'rtx3050ti', name: 'RTX 3050 Ti Laptop (author laptop)', bw: 192, memGB: 4,
    peaks: { fp32: 8.68 },
    source: 'NVIDIA laptop compare page (2,560 CUDA cores, boost 1,035 to 1,695 MHz, 4 GB, 128-bit); the rest is derived',
    note: 'Derived, not published: FP32 peak = 2 x 2,560 cores x 1.695 GHz = 8.68 TFLOP/s (5.30 at the 1,035 MHz end); bandwidth = 128 bits x 12 Gbps / 8 = 192 GB/s (the 12 Gbps data rate is from press reports). Laptop clocks depend on the power limit.',
  },
];

export const PRECS: { id: Prec; label: string; bytes: number }[] = [
  { id: 'fp32', label: 'FP32', bytes: 4 },
  { id: 'tf32', label: 'TF32', bytes: 4 },
  { id: 'bf16', label: 'BF16', bytes: 2 },
  { id: 'fp8', label: 'FP8', bytes: 1 },
];

export const bytesOf = (p: Prec) => PRECS.find((q) => q.id === p)!.bytes;

/** peak FLOP/s (not TFLOP/s) */
export const peakOf = (d: Device, p: Prec) => (d.peaks[p] ?? NaN) * 1e12;
/** bandwidth in bytes/s */
export const bwOf = (d: Device) => d.bw * 1e9;
/** ridge point: FLOPs per byte where the slope meets the ceiling */
export const ridge = (d: Device, p: Prec) => peakOf(d, p) / bwOf(d);
/** the roofline: attainable FLOP/s at arithmetic intensity I */
export const attainable = (d: Device, p: Prec, I: number) => Math.min(peakOf(d, p), bwOf(d) * I);

export interface OpPoint {
  key: string;
  label: string;
  short: string;
  flops: number;
  bytes: number;
  I: number;
  detail: string;
}

const mk = (key: string, label: string, short: string, flops: number, bytes: number, detail: string): OpPoint => ({
  key, label, short, flops, bytes, I: flops / bytes, detail,
});

export const HEAD_DIM = 64;
export const DECODE_D = 4096;

/**
 * Operations as dots. b = bytes per number. Traffic counted is the ideal minimum to main memory:
 * every input read once and every output written once (caches ignored).
 * n: size of a square matrix, B: decode batch, T: tokens of attention.
 */
export function ops(n: number, B: number, T: number, b: number): OpPoint[] {
  const d = HEAD_DIM;
  const D = DECODE_D;
  return [
    mk('matmul', 'Matrix product, n by n by n', 'matmul', 2 * n ** 3, 3 * n * n * b, '2n^3 FLOPs; reads two n x n matrices, writes one'),
    mk('add', 'Elementwise add of two n by n matrices', 'add', n * n, 3 * n * n * b, 'n^2 FLOPs; reads two, writes one'),
    mk('layernorm', 'Layer norm of an n by n matrix', 'layer norm', 8 * n * n, 2 * n * n * b, 'about 8 FLOPs per number (our count); one read, one write'),
    mk('softmax', 'Softmax of an n by n matrix', 'softmax', 5 * n * n, 2 * n * n * b, 'about 5 FLOPs per number (our count); one read, one write'),
    mk('attn', `Attention, scores stored (T=${T}, head width ${d})`, 'attention', 4 * T * T * d + 5 * T * T, 4 * T * d * b + 4 * T * T * b, 'two products plus a softmax; the T x T table is written and read twice'),
    mk('flash', `Attention, scores kept on chip (T=${T})`, 'fused attention', 4 * T * T * d + 5 * T * T, 4 * T * d * b, 'same FLOPs; only Q, K, V and the output touch main memory (a lower bound)'),
    mk('decode', `One decode step, weight ${D} by ${D}, batch ${B}`, 'decode', 2 * B * D * D, (D * D + 2 * B * D) * b, '2BD^2 FLOPs; the weight matrix is read once'),
  ];
}

export const sciNum = (v: number): string => {
  if (!isFinite(v) || v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  if (e >= -2 && e <= 4) return v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(3);
  return `${(v / 10 ** e).toFixed(1)}e${e}`;
};

/** FLOP/s with a unit */
export const fmtRate = (v: number): string => {
  if (v >= 1e12) return `${sciNum(v / 1e12)} TFLOP/s`;
  if (v >= 1e9) return `${sciNum(v / 1e9)} GFLOP/s`;
  return `${sciNum(v / 1e6)} MFLOP/s`;
};

export const fmtI = (v: number): string => (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v >= 1 ? v.toFixed(2) : v.toFixed(3));
