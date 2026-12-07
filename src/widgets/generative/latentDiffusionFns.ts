// P8.11: the toy latent diffusion model of the lesson. Stage 1 is the P8.3 VAE (its decoder, vaeFns.ts, is imported
// read-only). Stage 2 is the small class-conditional noise-predicting network trained by scripts/p8-11-latent-diffusion.py
// on the 2-D codes of the 1437 training digits. Weights ship as base64: the 11 x 8 embedding table tau (row 10 = empty
// prompt) as float16, then per layer int8 weights (out x in, row-major), one float16 scale per output row, float16 biases.
// The forward pass and sampler below repeat the PyTorch code (tests/P8.11.spec.ts compares them).
import blob from './latentDiffusionNet.json' with { type: 'json' };
import { mulberry32 } from '../probability/dice';
import { decode, MU, LABELS } from './vaeFns';

export { decode, MU, LABELS };
export type Vec = number[];
export const T = blob.T as number;                    // 100 steps
const H = blob.H as number;                           // hidden width 128
const NF = blob.NF as number;                         // 8 sinusoid frequencies
const NEMB = blob.NEMB as number;                     // embedding size 8
export const NCLS = blob.NCLS as number;              // 10 digits; index 10 is the empty prompt
const NIN = 2 + 1 + 2 * NF + NEMB;

export const BETA: number[] = Array.from({ length: T }, (_, i) => 1e-3 + ((0.2 - 1e-3) * i) / (T - 1));
export const ALPHA = BETA.map((b) => 1 - b);
/** ABAR[t] = product of alpha for steps 1..t; ABAR[0] = 1. */
export const ABAR: number[] = (() => {
  const out = [1];
  for (let t = 1; t <= T; t++) out.push(out[t - 1] * ALPHA[t - 1]);
  return out;
})();

function half(u: number): number {                    // IEEE float16 bits to number
  const s = u & 0x8000 ? -1 : 1, e = (u >> 10) & 0x1f, f = u & 0x3ff;
  if (e === 0) return s * f * 2 ** -24;
  if (e === 31) return f ? NaN : s * Infinity;
  return s * (1 + f / 1024) * 2 ** (e - 15);
}

type Layer = { W: Float64Array; b: Float64Array; nin: number; nout: number };
const EMB: Float64Array[] = [];
const layers: Layer[] = (() => {
  const bin = atob(blob.b64 as string);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const dv = new DataView(bytes.buffer);
  let p = 0;
  for (let c = 0; c <= NCLS; c++) {
    EMB.push(Float64Array.from({ length: NEMB }, (_, j) => half(dv.getUint16(p + 2 * j, true))));
    p += 2 * NEMB;
  }
  const dims: [number, number][] = [[H, NIN], [H, H], [2, H]];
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

/** tau(y): the learned 8-number embedding of the prompt (a digit 0 to 9, or 10 for the empty prompt). */
export const embed = (y: number): Float64Array => EMB[y];

/** The network eps_theta(z_t, t, tau(y)): a latent (2 numbers), the step t (1..T) and the prompt y to its guess of the noise (2 numbers). */
export function predictNoise(z: ArrayLike<number>, t: number, y: number): Float64Array {
  const inp = new Float64Array(NIN);
  inp[0] = z[0]; inp[1] = z[1];
  timeFeatures(t).forEach((v, i) => { inp[2 + i] = v; });
  EMB[y].forEach((v, i) => { inp[2 + 1 + 2 * NF + i] = v; });
  return dense(layers[2], dense(layers[1], dense(layers[0], inp, true), true), false);
}

const clampZ = (v: number) => (v < -3.2 ? -3.2 : v > 3.2 ? 3.2 : v);

export type Step = {
  eps: Vec;            // the noise guess used for the update (the guided one when guidance is on)
  epsY: Vec;           // the guess given the prompt
  epsEmpty: Vec | null; // the guess for the empty prompt (null when guidance is off)
  z0: Vec;             // implied guess of the clean latent, (z_t - sqrt(1 - abar) eps) / sqrt(abar), clamped to [-3.2, 3.2] for display
};
export type Trajectory = { zs: Vec[]; steps: Step[]; passesPerStep: number };

/** One reverse step. s = guidance scale: eps = eps_empty + s (eps_y - eps_empty); with s = 1 only the prompt pass is run. */
export function reverseStep(z: Vec, t: number, noise: Vec, y: number, s: number) {
  const epsY = Array.from(predictNoise(z, t, y));
  const guided = s !== 1;
  const epsEmpty = guided ? Array.from(predictNoise(z, t, NCLS)) : null;
  const eps = guided ? epsEmpty!.map((e0, i) => e0 + s * (epsY[i] - e0)) : epsY;
  const a = ALPHA[t - 1], b = BETA[t - 1], ab = ABAR[t];
  const next = z.map((v, i) => (v - (b / Math.sqrt(1 - ab)) * eps[i]) / Math.sqrt(a) + (t > 1 ? Math.sqrt(b) * noise[i] : 0));
  const z0 = z.map((v, i) => clampZ((v - Math.sqrt(1 - ab) * eps[i]) / Math.sqrt(ab)));
  return { next, step: { eps, epsY, epsEmpty, z0 } as Step };
}

/** Full chain for a prompt y: zT = pure noise (2 numbers), draws[t - 2] = fresh noise of step t. zs[k] is the latent at step T - k (zs[0] = zT, zs[T] = z_0). */
export function sample(zT: Vec, draws: Vec[], y: number, s: number): Trajectory {
  const zs: Vec[] = [zT], steps: Step[] = [];
  for (let t = T; t >= 1; t--) {
    const r = reverseStep(zs[zs.length - 1], t, draws[t - 2], y, s);
    zs.push(r.next); steps.push(r.step);
  }
  return { zs, steps, passesPerStep: s !== 1 ? 2 : 1 };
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

/** The noise of one run: z_T and the T - 1 fresh draws, all from one seed. */
export function runNoise(seed: number) {
  const rnd = mulberry32(seed * 7919 + 29);
  const zT = gaussians(rnd, 2);
  const draws = Array.from({ length: T - 1 }, () => gaussians(rnd, 2));
  return { zT, draws };
}

/** Frames of the animation: 0 = prompt tokenised and encoded, 1 = start noise z_T drawn, 2..T+1 = denoising step number frame - 1, T+2 = decoded. */
export const N_FRAMES = T + 3;
/** Which latent step t the frame shows (T = pure noise, 0 = finished) and, for denoising frames, the step number (1..T) just done. */
export function frameInfo(frame: number): { t: number; done: number } {
  if (frame <= 1) return { t: T, done: 0 };
  if (frame >= T + 2) return { t: 0, done: T };
  return { t: T - (frame - 1), done: frame - 1 };
}
