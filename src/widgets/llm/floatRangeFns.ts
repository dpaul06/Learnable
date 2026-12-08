// P10.B5: number formats, and what happens to a set of real gradient values after loss scaling.
// A snapshot holds a histogram of log2|g| of nonzero fp32 gradients, in bins 1/BINS of a power of two wide.

export type FormatId = 'fp32' | 'bf16' | 'fp16' | 'e5m2' | 'e4m3';

export type Fmt = {
  id: FormatId;
  name: string;
  /** exponent of the smallest subnormal, log2 */
  subExp: number;
  /** exponent of the smallest normal, log2 */
  normExp: number;
  /** largest finite value */
  max: number;
  /** values at or above this round to overflow (largest value plus half the last gap) */
  overflowAt: number;
  minSub: number;
  minNorm: number;
  /** text for tables */
  maxText: string;
  minNormText: string;
  minSubText: string;
};

const mk = (id: FormatId, name: string, e: number, m: number, bias: number, max: number, overflowAt: number, t: [string, string, string]): Fmt => ({
  id, name, subExp: 1 - bias - m, normExp: 1 - bias, max, overflowAt,
  minSub: Math.pow(2, 1 - bias - m), minNorm: Math.pow(2, 1 - bias),
  maxText: t[0], minNormText: t[1], minSubText: t[2],
});

// Values from IEEE 754 (fp32, fp16), the bfloat16 definition (8 exponent bits as fp32, 7 fraction bits) and
// Micikevicius et al. 2022, Table 1 (E4M3, E5M2). All checked with torch.finfo in the lesson plan.
export const FORMATS: Fmt[] = [
  mk('fp32', 'fp32', 8, 23, 127, 3.4028234663852886e38, 3.4028235677973366e38, ['3.4×10³⁸', '1.2×10⁻³⁸', '1.4×10⁻⁴⁵']),
  mk('bf16', 'bf16', 8, 7, 127, 3.3895313892515355e38, 3.3961775292304087e38, ['3.4×10³⁸', '1.2×10⁻³⁸', '9.2×10⁻⁴¹']),
  mk('fp16', 'fp16', 5, 10, 15, 65504, 65520, ['65504', '6.1×10⁻⁵', '6.0×10⁻⁸']),
  mk('e5m2', 'fp8 E5M2', 5, 2, 15, 57344, 61440, ['57344', '6.1×10⁻⁵', '1.5×10⁻⁵']),
  mk('e4m3', 'fp8 E4M3', 4, 3, 7, 448, 464, ['448', '0.0156', '0.00195']),
];
export const fmtById = (id: FormatId) => FORMATS.find((f) => f.id === id)!;

export type Snapshot = {
  step: number;
  loss: number;
  /** nonzero fp32 gradient entries and entries that are exactly zero */
  nonzero: number;
  zeros: number;
  /** lowest bin index (bin i holds |g| in [2^(i/bins), 2^((i+1)/bins))) */
  lo: number;
  counts: number[];
  max: number;
};
export type RangeData = { bins: number; model: string; snapshots: Snapshot[] };

export type Kind = 'lost' | 'sub' | 'norm' | 'over';

/** Class of a gradient of size 2^e after it is multiplied by 2^k and stored in the format. e is the lower edge of its bin. */
export function classify(f: Fmt, e: number, k: number): Kind {
  const x = e + k;
  if (x < f.subExp - 1) return 'lost'; // below half of the smallest subnormal: rounds to 0
  if (x < f.normExp) return 'sub';
  if (x < Math.log2(f.overflowAt)) return 'norm';
  return 'over';
}

export type Shares = { lost: number; sub: number; norm: number; over: number; n: number };

/** Number of gradient values in each class, for scale 2^k. */
export function shares(snap: Snapshot, f: Fmt, k: number, bins: number): Shares {
  const s = { lost: 0, sub: 0, norm: 0, over: 0, n: 0 };
  snap.counts.forEach((c, i) => {
    if (!c) return;
    const e = (snap.lo + i) / bins;
    s[classify(f, e, k)] += c;
    s.n += c;
  });
  return s;
}

/** Smallest k (integer) at which at least one gradient overflows the format, or null if none up to kMax. */
export function firstOverflowK(snap: Snapshot, f: Fmt, bins: number, kMax: number): number | null {
  for (let k = 0; k <= kMax; k++) if (shares(snap, f, k, bins).over > 0) return k;
  return null;
}

export const pct = (a: number, n: number) => (n ? (100 * a) / n : 0);
export function fmtPct(a: number, n: number): string {
  if (a === 0) return '0%';
  const p = pct(a, n);
  if (p < 0.01) return '<0.01%';
  if (p >= 99.5 && a < n) return (Math.min(99.9, Math.floor(p * 10) / 10)).toFixed(1) + '%';
  if (p < 1) return p.toFixed(2) + '%';
  return (p >= 10 ? p.toFixed(0) : p.toFixed(1)) + '%';
}
export function scaleText(k: number): string {
  return (2 ** k).toLocaleString('en-US');
}
