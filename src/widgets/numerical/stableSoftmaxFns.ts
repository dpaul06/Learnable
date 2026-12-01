// P1.G2: naive and stable softmax with the overflow and underflow limits of three number formats.
// Only the limits are modelled (the largest value, the smallest positive value); digits are not rounded.

export type Prec = 'fp64' | 'fp32' | 'fp16';

export const LIMITS: Record<Prec, { max: number; overflowAt: number; minPos: number }> = {
  // overflowAt: the first value that rounds to infinity (halfway between the largest number and the next step up)
  fp64: { max: 1.7976931348623157e308, overflowAt: Infinity, minPos: 5e-324 },
  fp32: { max: 3.4028234663852886e38, overflowAt: 3.4028235677973366e38, minPos: 1.401298464324817e-45 },
  fp16: { max: 65504, overflowAt: 65520, minPos: 5.960464477539063e-8 },
};

export const BASE = [1, 2, 3];

/** exp in the format: infinity above the range, 0 below the smallest positive number. */
export function expIn(prec: Prec, x: number): number {
  const v = Math.exp(x);
  const L = LIMITS[prec];
  if (v >= L.overflowAt) return Infinity;
  if (v < L.minPos / 2) return 0;
  return v;
}

export type Sim = {
  z: number[];
  naiveExp: number[];
  naiveSum: number;
  naiveP: number[];
  shifted: number[];
  stableExp: number[];
  stableP: number[];
  naiveOk: boolean;
};

export function simulate(prec: Prec, c: number, base: number[] = BASE): Sim {
  const L = LIMITS[prec];
  const z = base.map((b) => b + c);
  const naiveExp = z.map((v) => expIn(prec, v));
  const rawSum = naiveExp.reduce((a, b) => a + b, 0);
  const naiveSum = rawSum >= L.overflowAt ? Infinity : rawSum;
  const naiveP = naiveExp.map((e) => e / naiveSum);
  const m = Math.max(...z);
  const shifted = z.map((v) => v - m);
  const stableExp = shifted.map((v) => expIn(prec, v));
  const s = stableExp.reduce((a, b) => a + b, 0);
  const stableP = stableExp.map((e) => e / s);
  const naiveOk = naiveP.every((p, i) => Number.isFinite(p) && Math.abs(p - stableP[i]) < 1e-9);
  return { z, naiveExp, naiveSum, naiveP, shifted, stableExp, stableP, naiveOk };
}

/** Number as Python would print it, shortened for a narrow screen. */
export function show(v: number): string {
  if (Number.isNaN(v)) return 'NaN';
  if (v === Infinity) return 'inf';
  if (v === -Infinity) return '-inf';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e5 || a < 1e-3) return v.toExponential(2).replace('e+', 'e');
  return String(Number(v.toPrecision(4)));
}
