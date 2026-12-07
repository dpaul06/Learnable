// P8.3: the decoder of the small VAE trained on the 8x8 digits (2 -> 64 -> 64 -> 64, ReLU, sigmoid output), the codes
// of 360 held-out digits, and helpers. The weights come from scripts/p8-3-vae.py (PyTorch); the forward pass is repeated here.
import dec from './vaeDecoder.json' with { type: 'json' };
import codes from './vaeCodes.json' with { type: 'json' };
import { mulberry32 } from '../probability/dice';

export type Vec = number[];
const W1 = dec.W1 as number[][], b1 = dec.b1 as number[];
const W2 = dec.W2 as number[][], b2 = dec.b2 as number[];
const W3 = dec.W3 as number[][], b3 = dec.b3 as number[];

function layer(W: number[][], b: number[], x: Vec, relu: boolean): Vec {
  const out = new Array(W.length);
  for (let j = 0; j < W.length; j++) {
    let s = b[j];
    const w = W[j];
    for (let i = 0; i < x.length; i++) s += w[i] * x[i];
    out[j] = relu ? (s > 0 ? s : 0) : s;
  }
  return out;
}

/** The decoder: a 2-D latent code z to 64 pixel probabilities (the mean of each pixel), as in the PyTorch model. */
export function decode(z: Vec): Vec {
  const h = layer(W2, b2, layer(W1, b1, z, true), true);
  return layer(W3, b3, h, false).map((v) => 1 / (1 + Math.exp(-v)));
}

export const CHARS = '0123456789abcdefg';
export function pixelsFromString(s: string): Vec {
  return Array.from(s, (c) => CHARS.indexOf(c) / 16);
}

export const LABELS: number[] = Array.from(codes.labels as string, (c) => Number(c));
export const MU: Vec[] = codes.mu as Vec[];
export const PIX: string[] = codes.pix as string[];
export const N_CODES = MU.length;

/** Indices of the held-out digits with a given label. */
export function indicesOf(digit: number): number[] {
  const out: number[] = [];
  LABELS.forEach((l, i) => { if (l === digit) out.push(i); });
  return out;
}

/** Linear interpolation (1 - t) a + t b. */
export function lerp(a: Vec, b: Vec, t: number): Vec {
  return a.map((v, i) => (1 - t) * v + t * b[i]);
}

export const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The held-out digit whose code is nearest to z, and the distance. */
export function nearest(z: Vec): { index: number; digit: number; d: number } {
  let best = 0, bd = Infinity;
  for (let i = 0; i < N_CODES; i++) {
    const d = dist(z, MU[i]);
    if (d < bd) { bd = d; best = i; }
  }
  return { index: best, digit: LABELS[best], d: bd };
}

/** n draws z ~ N(0, I) in 2-D with the Box-Muller recipe (P1.D9) and a seeded generator. */
export function priorSamples(seed: number, n: number): Vec[] {
  const rnd = mulberry32(seed);
  const out: Vec[] = [];
  for (let i = 0; i < n; i++) {
    const u1 = 1 - rnd(), u2 = rnd();
    const r = Math.sqrt(-2 * Math.log(u1));
    out.push([r * Math.cos(2 * Math.PI * u2), r * Math.sin(2 * Math.PI * u2)]);
  }
  return out;
}

export const clampZ = (v: number) => Math.max(-3.2, Math.min(3.2, v));
