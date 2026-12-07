// P7.14: numbers for the rotary position embedding (RoPE) widget and the ALiBi table.
//   RoPE (Su et al., 2021, Eq. 14-16): pair i of a query at position m is turned by the angle m * theta_i, with
//   theta_i = base^(-2i / d_k) for i = 0 .. d_k/2 - 1 (the paper counts i from 1 and writes base^(-2(i-1)/d)).
//   ALiBi (Press, Smith and Lewis, 2022, Section 3): the score of query i for key j (j <= i) gets + m * (j - i), with
//   head slopes the geometric sequence that starts at 2^(-8/n) and has that same ratio, for n heads.
import { mulberry32 } from '../probability/dice';

export const DK = 16;
export const BASE = 10000;
export const NPOS = 64;
export const NPAIRS = DK / 2;

/** angle per position (radians) of pair i */
export const theta = (i: number, dk = DK, base = BASE) => Math.pow(base, (-2 * i) / dk);
/** positions per full turn of pair i */
export const wavelength = (i: number, dk = DK, base = BASE) => (2 * Math.PI) / theta(i, dk, base);

/** the fixed, seeded query and key (before rotation) used by the widget: DK numbers each */
export function seededVectors(seed = 66): { q: number[]; k: number[] } {
  const r = mulberry32(seed);
  const draw = () => {
    // sum of two uniforms, centred: values mostly between -1.3 and 1.3
    const v = r() + r() - 1;
    return Math.round(v * 130) / 100;
  };
  const q = Array.from({ length: DK }, draw);
  const k = Array.from({ length: DK }, draw);
  return { q, k };
}

/** rotate the 2-D vector (a, b) by angle (counter-clockwise, as in P1.B10 and Su et al. Eq. 15) */
export function rot(a: number, b: number, ang: number): [number, number] {
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  return [a * c - b * s, a * s + b * c];
}

/** pair i of a vector, rotated for position pos: the entries (2i, 2i+1) */
export function rotatedPair(v: number[], i: number, pos: number, dk = DK): [number, number] {
  return rot(v[2 * i], v[2 * i + 1], pos * theta(i, dk));
}

/** the dot product of pair i of the rotated query (position m) and the rotated key (position n) */
export function pairScore(q: number[], k: number[], i: number, m: number, n: number): number {
  const a = rotatedPair(q, i, m);
  const b = rotatedPair(k, i, n);
  return a[0] * b[0] + a[1] * b[1];
}

/** the score q_m . k_n over all pairs (this is the full dot product of the two rotated vectors) */
export function totalScore(q: number[], k: number[], m: number, n: number): number {
  let s = 0;
  for (let i = 0; i < NPAIRS; i++) s += pairScore(q, k, i, m, n);
  return s;
}

/** signed angle in degrees, from the rotated query to the rotated key, in (-180, 180] */
export function angleBetween(q: number[], k: number[], i: number, m: number, n: number): number {
  const a = rotatedPair(q, i, m);
  const b = rotatedPair(k, i, n);
  const cross = a[0] * b[1] - a[1] * b[0];
  const dotv = a[0] * b[0] + a[1] * b[1];
  return (Math.atan2(cross, dotv) * 180) / Math.PI;
}

/** the score as a function of the offset n - m only (it is the same for every m), offsets -63 .. 63 */
export function offsetCurve(q: number[], k: number[]): { d: number; y: number; yPair: (i: number) => number }[] {
  const out = [];
  for (let d = -(NPOS - 1); d <= NPOS - 1; d++) {
    out.push({ d, y: totalScore(q, k, 0, d), yPair: (i: number) => pairScore(q, k, i, 0, d) });
  }
  return out;
}

/** the same score for every pair of positions with the offset n - m = delta (largest gap, for the test) */
export function shiftGap(q: number[], k: number[], m: number, n: number, s: number): number {
  return Math.abs(totalScore(q, k, m, n) - totalScore(q, k, m + s, n + s));
}

// ---- ALiBi ----

/** slopes for n heads: the geometric sequence starting at 2^(-8/n) with ratio 2^(-8/n) */
export const alibiSlopes = (n: number) => Array.from({ length: n }, (_, h) => Math.pow(2, (-8 / n) * (h + 1)));

/** the T x T bias added to the scores: -m (i - j) for j <= i, and null where the causal mask blocks the cell */
export function alibiBias(T: number, m: number): (number | null)[][] {
  return Array.from({ length: T }, (_, i) => Array.from({ length: T }, (_, j) => (j <= i ? -m * (i - j) : null)));
}

/** softmax weights of the last row when every raw score is 0, so the bias alone decides */
export function biasOnlyWeights(T: number, m: number): number[] {
  const row = alibiBias(T, m)[T - 1] as number[];
  const mx = Math.max(...row);
  const e = row.map((v) => Math.exp(v - mx));
  const z = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / z);
}

export const f2 = (x: number) => (Math.abs(x) < 0.005 ? '0.00' : (x < 0 ? '−' : '') + Math.abs(x).toFixed(2));
export const f3 = (x: number) => (Math.abs(x) < 0.0005 ? '0.000' : (x < 0 ? '−' : '') + Math.abs(x).toFixed(3));
export const f4 = (x: number) => (Math.abs(x) < 0.00005 ? '0.0000' : (x < 0 ? '−' : '') + Math.abs(x).toFixed(4));
