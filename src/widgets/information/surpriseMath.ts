// P1.E1: helpers for the surprise widget. Surprise (self-information) of an event with probability p is -log p.
// The widget's probability axis stops at PMIN = 1/1024, which is exactly 10 bits. The slider is linear in bits:
// u = 100 * (10 + log2 p), so one slider unit is 0.01 bit and 100 units halve or double p.

export const PMIN = 1 / 1024;
export const U_MAX = 1000;
export type Base = 'bits' | 'nats';

export const clampP = (p: number) => Math.min(1, Math.max(PMIN, p));
export const bitsOf = (p: number) => (p >= 1 ? 0 : -Math.log2(p));
export const natsOf = (p: number) => (p >= 1 ? 0 : -Math.log(p));
export const surprise = (p: number, base: Base) => (base === 'bits' ? bitsOf(p) : natsOf(p));

/** Slider position (0 to 1000) of a probability, and back. */
export const uOf = (p: number) => Math.min(U_MAX, Math.max(0, 100 * (10 + Math.log2(clampP(p)))));
export const pOfU = (u: number) => (u >= U_MAX ? 1 : clampP(Math.pow(2, -10 + u / 100)));

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
/** A probability for students: plain decimals down to 0.0001, then a × 10 power. */
export function fmtP(p: number): string {
  if (p >= 0.01) return String(+p.toFixed(4));
  if (p >= 0.0001) return String(+p.toPrecision(3));
  const [m, e] = p.toExponential(2).split('e');
  return `${+m} × 10${[...String(Number(e))].map((c) => SUP[c] ?? c).join('')}`;
}

/** "1 in 6", "1 in 1,024", "1 in 1.25". */
export function oneIn(p: number): string {
  const n = 1 / p;
  if (Math.abs(n - Math.round(n)) < 1e-9 * n || n >= 100) return `1 in ${Math.round(n).toLocaleString('en-US')}`;
  if (n >= 10) return `1 in ${+n.toFixed(1)}`;
  return `1 in ${+n.toFixed(2)}`;
}

/** k when p = 1/2^k exactly (k = 0 to 10), otherwise -1. */
export function powerOfTwo(p: number): number {
  const b = bitsOf(p);
  const k = Math.round(b);
  return Math.abs(b - k) < 1e-9 ? k : -1;
}

/** A surprise for students: three significant figures below 1 (0.0145), three decimals above. */
export function fmtS(x: number): string {
  if (x === 0) return '0';
  return String(Math.abs(x) < 1 ? +x.toPrecision(3) : +x.toFixed(3));
}

export const same =(a: number, b: number) => Math.abs(a - b) < 1e-9;
export const MODEL_RIGHT = 0.99;
export const MODEL_WRONG = 0.01;
