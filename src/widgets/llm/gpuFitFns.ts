// P10.B4: pure functions of the "Will it fit on my GPU?" calculator. No DOM here; the widget and the tests use them.

export type Prec = 'fp32' | 'bf16' | 'fp16' | 'int8' | 'int4';
export type Opt = 'sgd' | 'sgdm' | 'adam';
export type Mode = 'train' | 'infer';

export const BYTES: Record<Prec, number> = { fp32: 4, bf16: 2, fp16: 2, int8: 1, int4: 0.5 };
export const VOCAB = 50257; // GPT-2's vocabulary size, used for every shape
export const HEAD_SIZE = 64; // assumed: heads = width / 64

export type Shape = { label: string; L: number; d: number };
export const SHAPES: Shape[] = [
  { label: 'GPT-2 small shape', L: 12, d: 768 },
  { label: 'GPT-2 XL shape', L: 48, d: 1600 },
  { label: '1B-style shape', L: 24, d: 2048 },
  { label: '7B-style shape', L: 32, d: 4096 },
  { label: 'GPT-3 175B shape', L: 96, d: 12288 },
];

// Parameters of a GPT-2 style model with a tied output layer, as in P10.A1 and P7.11, without the learned position table.
export function paramCount(L: number, d: number, V = VOCAB): number {
  return V * d + L * (12 * d * d + 13 * d) + 2 * d;
}

export type Settings = {
  L: number; d: number; mode: Mode; prec: Prec; opt: Opt; master: boolean; ckpt: boolean; flash: boolean; batch: number; seq: number;
};

export type Memory = {
  N: number; weights: number; grads: number; optim: number; acts: number; kv: number; total: number;
  perLayerActs: number; actBytes: number;
};

// Bytes of activations stored for the backward pass by one layer (Korthikanti et al. 2022 Eq. 1, without dropout):
// 32*s*b*h bytes in a 16-bit format, plus 2*a*s^2*b bytes if the s x s attention weights are stored.
export function layerActs(s: Settings, actBytes: number): number {
  const a = s.d / HEAD_SIZE;
  const sbh = s.seq * s.batch * s.d;
  const scores = s.flash ? 0 : 2 * a * s.seq * s.seq * s.batch;
  return (actBytes / 2) * (32 * sbh + scores);
}

export function memory(s: Settings): Memory {
  const N = paramCount(s.L, s.d);
  const training = s.mode === 'train';
  const prec: Prec = training && (s.prec === 'int8' || s.prec === 'int4') ? 'bf16' : s.prec;
  const wb = BYTES[prec];
  const actBytes = prec === 'fp32' ? 4 : 2;
  let weights = N * wb;
  let grads = 0;
  let optim = 0;
  let acts = 0;
  let kv = 0;
  const per = layerActs(s, actBytes);
  if (training) {
    grads = N * wb;
    const slots = s.opt === 'adam' ? 2 : s.opt === 'sgdm' ? 1 : 0; // extra numbers per parameter
    if (prec !== 'fp32' && s.master) optim = (4 + 4 * slots) * N; // fp32 master copy and fp32 states
    else optim = slots * wb * N; // states in the same format as the weights
    // After the blocks: the inputs of the final norm and of the output layer (4 s b h bytes in 16 bits), and the
    // fp32 log-probabilities of the loss (4 s b V bytes), which the backward pass needs (Korthikanti et al. 2022, Section 4.3).
    const out = (actBytes / 2) * 4 * s.seq * s.batch * s.d + 4 * s.seq * s.batch * VOCAB;
    acts = (s.ckpt ? s.L * (actBytes / 2) * 2 * s.seq * s.batch * s.d + per : s.L * per) + out;
  } else {
    const kvb = prec === 'fp32' ? 4 : 2; // the cache stays in 16 bits when the weights are int8 or int4 (an assumption)
    kv = 2 * s.L * s.d * s.seq * s.batch * kvb;
  }
  weights = N * wb;
  return { N, weights, grads, optim, acts, kv, total: weights + grads + optim + acts + kv, perLayerActs: per, actBytes };
}

export const GPUS = [
  { id: 'laptop', name: 'RTX 3050 Ti Laptop (this lesson’s machine)', gb: 4 },
  { id: 't4', name: 'NVIDIA T4', gb: 16 },
  { id: 'rtx4090', name: 'RTX 4090', gb: 24 },
  { id: 'big', name: 'A100 80GB or H100 SXM 80GB', gb: 80 },
];

export const PEAKS = [
  { id: 'a100', name: 'A100 (312 TFLOPS bf16, dense)', tflops: 312 },
  { id: 'h100', name: 'H100 SXM (about 989 TFLOPS bf16, dense)', tflops: 989 },
  { id: 't4', name: 'T4 (65 TFLOPS fp16)', tflops: 65 },
];

export function trainFlops(N: number, tokens: number): number { return 6 * N * tokens; }
export function trainSeconds(flops: number, gpus: number, tflops: number, mfu: number): number {
  return flops / (gpus * tflops * 1e12 * mfu);
}

export function fmtBytes(b: number): string {
  if (b >= 1e12) return (b / 1e12).toFixed(2) + ' TB';
  if (b >= 1e9) return (b / 1e9).toFixed(b >= 1e11 ? 0 : b >= 1e10 ? 1 : 2) + ' GB';
  if (b >= 1e6) return (b / 1e6).toFixed(b >= 1e8 ? 0 : 1) + ' MB';
  return '0 GB';
}
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export function fmtSci(x: number): string {
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(x));
  const m = x / 10 ** e;
  return `${m.toFixed(2)}×10${String(e).split('').map((c) => SUP[+c]).join('')}`;
}
export function fmtRatio(x: number): string {
  if (x < 10) return x.toFixed(1);
  if (x < 1e6) return Math.round(x).toLocaleString('en-US');
  return 'over 1,000,000';
}
export function fmtDuration(sec: number): string {
  const day = 86400;
  if (sec < 120) return `${sec.toFixed(0)} seconds`;
  if (sec < 7200) return `${(sec / 60).toFixed(0)} minutes`;
  if (sec < 2 * day) return `${(sec / 3600).toFixed(1)} hours`;
  if (sec < 365 * 2 * day) return `${(sec / day).toFixed(1)} days`;
  return `${(sec / (365 * day)).toFixed(0)} years`;
}
