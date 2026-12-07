// P8.7: the small noise-predicting denoiser trained by scripts/p8-7-diffusion.py (PyTorch) and its forward pass, the noise
// schedule and the sampler. Weights ship as base64: per layer, int8 weights (out x in, row-major), one float16 scale per
// output row, float16 biases. The forward pass below repeats the PyTorch model (tests/P8.7.spec.ts compares them).
import blob from './diffusionDenoiser.json' with { type: 'json' };
import { mulberry32 } from '../probability/dice';
import codes from './vaeCodes.json' with { type: 'json' };

export type Vec = number[];
export const T = blob.T as number;                    // 100 steps
export const H = blob.H as number;                    // hidden width 192
const NF = blob.NF as number;                         // 8 sinusoid frequencies
const NIN = 64 + 1 + 2 * NF;

export const BETA: number[] = Array.from({ length: T }, (_, i) => 1e-3 + ((0.2 - 1e-3) * i) / (T - 1));
export const ALPHA = BETA.map((b) => 1 - b);
/** ABAR[t] is the cumulative product of alpha for steps 1..t; ABAR[0] = 1 (no noise). */
export const ABAR: number[] = (() => {
  const out = [1];
  for (let t = 1; t <= T; t++) out.push(out[t - 1] * ALPHA[t - 1]);
  return out;
})();
export const SIGNAL = (t: number) => Math.sqrt(ABAR[t]);
export const NOISE = (t: number) => Math.sqrt(1 - ABAR[t]);
/** Signal-to-noise ratio of x_t (signal power over noise power): abar / (1 - abar). Infinite at t = 0. */
export const SNR = (t: number) => (t === 0 ? Infinity : ABAR[t] / (1 - ABAR[t]));

function half(u: number): number {                    // IEEE float16 bits to number
  const s = u & 0x8000 ? -1 : 1, e = (u >> 10) & 0x1f, f = u & 0x3ff;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
}

type Layer = { W: Float64Array; b: Float64Array; nin: number; nout: number };
const layers: Layer[] = (() => {
  const bin = atob(blob.b64 as string);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dv = new DataView(bytes.buffer);
  let p = 0;
  const dims: [number, number][] = [[H, NIN], [H, H], [64, H]];
  return dims.map(([nout, nin]) => {
    const q = new Int8Array(bytes.buffer, p, nout * nin); p += nout * nin;
    const sc = Array.from({ length: nout }, (_, i) => half(dv.getUint16(p + 2 * i, true))); p += 2 * nout;
    const b = Float64Array.from({ length: nout }, (_, i) => half(dv.getUint16(p + 2 * i, true))); p += 2 * nout;
    const W = new Float64Array(nout * nin);
    for (let o = 0; o < nout; o++) for (let i = 0; i < nin; i++) W[o * nin + i] = q[o * nin + i] * sc[o];
    return { W, b, nin, nout };
  });
})();

/** Time features: t/T, then sin and cos of 2 pi k t/T for k = 1..8 (17 numbers). */
export function timeFeatures(t: number): number[] {
  const u = t / T, f = [u];
  for (let k = 1; k <= NF; k++) f.push(Math.sin(2 * Math.PI * k * u));
  for (let k = 1; k <= NF; k++) f.push(Math.cos(2 * Math.PI * k * u));
  return f;
}

function dense(L: Layer, x: ArrayLike<number>, silu: boolean): Float64Array {
  const out = new Float64Array(L.nout);
  for (let o = 0; o < L.nout; o++) {
    let s = L.b[o];
    const base = o * L.nin;
    for (let i = 0; i < L.nin; i++) s += L.W[base + i] * x[i];
    out[o] = silu ? s / (1 + Math.exp(-s)) : s;
  }
  return out;
}

/** The network: noisy image x_t (64 numbers) and step t (1..T) to its guess of the noise (64 numbers). */
export function predictNoise(x: ArrayLike<number>, t: number): Float64Array {
  const inp = new Float64Array(NIN);
  for (let i = 0; i < 64; i++) inp[i] = x[i];
  timeFeatures(t).forEach((v, i) => { inp[64 + i] = v; });
  return dense(layers[2], dense(layers[1], dense(layers[0], inp, true), true), false);
}

const clip1 = (v: number) => (v < -1 ? -1 : v > 1 ? 1 : v);

/** Guess of the clean image implied by a noise guess: (x_t - sqrt(1 - abar) eps) / sqrt(abar), pixels kept in [-1, 1]. */
export function cleanGuess(x: ArrayLike<number>, eps: ArrayLike<number>, t: number): Float64Array {
  const out = new Float64Array(64);
  const s = SIGNAL(t), n = NOISE(t);
  for (let i = 0; i < 64; i++) out[i] = clip1((x[i] - n * eps[i]) / s);
  return out;
}

/** One reverse step from x_t to x_{t-1}. z is fresh noise (ignored at t = 1). Same update as scripts/p8-7-diffusion.py. */
export function reverseStep(x: ArrayLike<number>, t: number, z: ArrayLike<number>) {
  const eps = predictNoise(x, t);
  const x0 = cleanGuess(x, eps, t);
  const a = ALPHA[t - 1], b = BETA[t - 1], ab = ABAR[t], abp = ABAR[t - 1];
  const c0 = (Math.sqrt(abp) * b) / (1 - ab), c1 = (Math.sqrt(a) * (1 - abp)) / (1 - ab), sd = Math.sqrt(b);
  const next = new Float64Array(64);
  for (let i = 0; i < 64; i++) next[i] = c0 * x0[i] + c1 * x[i] + (t > 1 ? sd * z[i] : 0);
  return { next, eps, x0 };
}

export type Trajectory = { xs: Float64Array[]; x0s: Float64Array[]; eps: Float64Array[] };
/** Full reverse chain (step t uses the fresh noise zs[t - 2], as scripts/p8-7-diffusion.py does). xs[k] is the image at step T - k (xs[0] = pure noise, xs[T] = the sample); x0s[k] and eps[k] are
 *  the network's guesses made at that step (undefined for the last entry). */
export function sample(xT: ArrayLike<number>, zs: ArrayLike<number>[]): Trajectory {
  const xs: Float64Array[] = [Float64Array.from(xT as number[])], x0s: Float64Array[] = [], eps: Float64Array[] = [];
  for (let t = T; t >= 1; t--) {
    const r = reverseStep(xs[xs.length - 1], t, zs[t - 2]);
    xs.push(r.next); x0s.push(r.x0); eps.push(r.eps);
  }
  return { xs, x0s, eps };
}

/** n standard-normal numbers from a seeded generator (Box-Muller, P1.D9). */
export function gaussians(rnd: () => number, n: number): number[] {
  const out: number[] = [];
  while (out.length < n) {
    const u1 = 1 - rnd(), u2 = rnd(), r = Math.sqrt(-2 * Math.log(u1));
    out.push(r * Math.cos(2 * Math.PI * u2));
    if (out.length < n) out.push(r * Math.sin(2 * Math.PI * u2));
  }
  return out;
}

/** The noise for one run: x_T and the T - 1 fresh draws, all from one seed. */
export function runNoise(seed: number) {
  const rnd = mulberry32(seed * 7919 + 13);
  const xT = gaussians(rnd, 64);
  const zs = Array.from({ length: T - 1 }, () => gaussians(rnd, 64));
  return { xT, zs };
}

/** Forward noising: x_t = sqrt(abar_t) x0 + sqrt(1 - abar_t) eps (the closed form that P8.8 derives). */
export function noised(x0: ArrayLike<number>, eps: ArrayLike<number>, t: number): number[] {
  const s = SIGNAL(t), n = NOISE(t);
  return Array.from({ length: 64 }, (_, i) => s * x0[i] + n * eps[i]);
}

// The 360 held-out digits (their pixels and labels are stored in vaeCodes.json, made for P8.3); pixels rescaled to [-1, 1].
const CHARS = '0123456789abcdefg';
export const LABELS: number[] = Array.from(codes.labels as string, (c) => Number(c));
export const PIX: string[] = codes.pix as string[];
export const toPixels = (s: string): number[] => Array.from(s, (c) => (CHARS.indexOf(c) / 16) * 2 - 1);
export function indicesOf(digit: number): number[] {
  const out: number[] = [];
  LABELS.forEach((l, i) => { if (l === digit) out.push(i); });
  return out;
}

/** Pearson correlation of two 64-vectors. */
export function corr(a: ArrayLike<number>, b: ArrayLike<number>): number {
  let ma = 0, mb = 0;
  for (let i = 0; i < 64; i++) { ma += a[i]; mb += b[i]; }
  ma /= 64; mb /= 64;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < 64; i++) { sab += (a[i] - ma) * (b[i] - mb); saa += (a[i] - ma) ** 2; sbb += (b[i] - mb) ** 2; }
  return saa === 0 || sbb === 0 ? 0 : sab / Math.sqrt(saa * sbb);
}
