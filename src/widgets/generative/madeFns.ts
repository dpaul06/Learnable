// P8.6: the small autoregressive model of the lesson (a MADE-style masked network, one hidden layer of 126 ReLU units)
// trained on binarised 8x8 digits by scripts/p8-6-made.py (PyTorch). The forward pass is repeated here in TypeScript.
// Pixels are numbered 0..63 in raster order (row by row). Hidden unit k has degree m(k) = 1 + (k mod 63) and reads the
// first m(k) pixels; output d (0-based) reads the hidden units with m(k) <= d, so it depends on pixels 0..d-1 only.
import model from './madeModel.json' with { type: 'json' };
import data from './madeData.json' with { type: 'json' };
import { mulberry32 } from '../probability/dice';

export const NPIX = 64;
const H = model.H as number;
const W1 = model.W1 as number[][];
const b1 = model.b1 as number[];
const V = model.V as number[][];
const c = model.c as number[];
export const MARGINAL = model.marginal as number[];
export const DEGREE = Array.from({ length: H }, (_, k) => 1 + (k % (NPIX - 1)));
const HIDDEN_OF_OUTPUT: number[][] = Array.from({ length: NPIX }, (_, d) => {
  const out: number[] = [];
  DEGREE.forEach((m, k) => { if (m <= d) out.push(k); });
  return out;
});

/** p(pixel d is dark | pixels 0..d-1) for all d, in one pass. Entries of x that are not yet known may hold any value
 *  (the network never reads pixels at or after d when it computes output d). */
export function condProbs(x: number[]): number[] {
  const h = new Array<number>(H);
  for (let k = 0; k < H; k++) {
    let s = b1[k];
    const w = W1[k];
    for (let i = 0; i < w.length; i++) s += w[i] * x[i];
    h[k] = s > 0 ? s : 0;
  }
  const p = new Array<number>(NPIX);
  for (let d = 0; d < NPIX; d++) {
    let s = c[d];
    const idx = HIDDEN_OF_OUTPUT[d], w = V[d];
    for (let j = 0; j < idx.length; j++) s += w[j] * h[idx[j]];
    p[d] = 1 / (1 + Math.exp(-s));
  }
  return p;
}

/** Probability of the pixel's actual value under p(dark) = p. */
export const probOf = (p: number, v: number) => (v === 1 ? p : 1 - p);
/** Surprise in bits of each pixel of a complete image under the autoregressive model. */
export function bitsPerPixel(x: number[]): number[] {
  const p = condProbs(x);
  return x.map((v, d) => -Math.log2(Math.max(probOf(p[d], v), 1e-12)));
}
/** The same under the model in which every pixel is independent (its training frequency). */
export function independentBits(x: number[]): number[] {
  return x.map((v, d) => -Math.log2(probOf(MARGINAL[d], v)));
}
export const sum = (a: number[]) => a.reduce((s, v) => s + v, 0);

export const LABELS: number[] = Array.from(data.labels as string, (ch) => Number(ch));
export const N_HELD = LABELS.length;
/** The 360 held-out digits as 64 values of 0 or 1 (dark when the grey level is at least 8 of 16). */
export function heldOut(i: number): number[] {
  const hex = (data.pix as string[])[i];
  const bits: number[] = [];
  for (const ch of hex) { const v = parseInt(ch, 16); for (let b = 3; b >= 0; b--) bits.push((v >> b) & 1); }
  return bits;
}
export function indicesOf(digit: number): number[] {
  const out: number[] = [];
  LABELS.forEach((l, i) => { if (l === digit) out.push(i); });
  return out;
}

/** The same dark pixels in a random order (Fisher-Yates with a seeded generator). */
export function scramble(x: number[], seed: number): number[] {
  const r = mulberry32(seed), a = x.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** One generation step: draw pixel d from p(dark), given the pixels before it (already stored in x). */
export function drawPixel(x: number[], d: number, u: number): { value: number; p: number; bits: number } {
  const p = condProbs(x)[d];
  const value = u < p ? 1 : 0;
  return { value, p, bits: -Math.log2(probOf(p, value)) };
}

/** A whole image generated one pixel at a time; the first `given.length` pixels are copied. Returns the image and the
 *  bits of the pixels that were drawn. */
export function generate(seed: number, given: number[] = []): { x: number[]; bits: number[] } {
  const r = mulberry32(seed), x = new Array<number>(NPIX).fill(0), bits: number[] = [];
  for (let d = 0; d < NPIX; d++) {
    if (d < given.length) { x[d] = given[d]; continue; }
    const s = drawPixel(x, d, r());
    x[d] = s.value; bits.push(s.bits);
  }
  return { x, bits };
}
