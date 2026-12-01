// P1.G1: pure helpers for the bit-flipper widget. Every format is described by its field widths, and one decoder and
// one encoder serve all of them. Bits are arrays of 0/1, most significant bit first (index 0), so 32-bit patterns need
// no integer tricks. All arithmetic is exact in JavaScript doubles (a value of any format here has at most 24
// significant bits and an exponent inside the double range).

export type FormatKey = 'fp32' | 'fp16' | 'bf16' | 'e4m3' | 'e5m2' | 'int8';

export interface Format {
  key: FormatKey;
  name: string;
  /** total bits */
  n: number;
  /** exponent bits (0 for int8) */
  e: number;
  /** fraction (mantissa) bits (0 for int8) */
  m: number;
  bias: number;
  kind: 'ieee' | 'e4m3' | 'int';
  /** short note shown under the name */
  note: string;
}

export const FORMATS: Format[] = [
  { key: 'fp32', name: 'fp32', n: 32, e: 8, m: 23, bias: 127, kind: 'ieee', note: '1 sign, 8 exponent, 23 fraction bits' },
  { key: 'fp16', name: 'fp16', n: 16, e: 5, m: 10, bias: 15, kind: 'ieee', note: '1 sign, 5 exponent, 10 fraction bits' },
  { key: 'bf16', name: 'bf16', n: 16, e: 8, m: 7, bias: 127, kind: 'ieee', note: '1 sign, 8 exponent, 7 fraction bits' },
  { key: 'e4m3', name: 'fp8 E4M3', n: 8, e: 4, m: 3, bias: 7, kind: 'e4m3', note: '1 sign, 4 exponent, 3 fraction bits; no infinity' },
  { key: 'e5m2', name: 'fp8 E5M2', n: 8, e: 5, m: 2, bias: 15, kind: 'ieee', note: '1 sign, 5 exponent, 2 fraction bits' },
  { key: 'int8', name: 'int8', n: 8, e: 0, m: 0, bias: 0, kind: 'int', note: '8-bit signed integer (two\'s complement)' },
];

export const fmtOf = (key: FormatKey): Format => FORMATS.find((f) => f.key === key)!;

export type Field = 'sign' | 'exp' | 'frac' | 'int';

/** Which field each bit (index 0 = most significant) belongs to, and its label such as "S", "e7", "m22" or "b3". */
export function fieldOf(f: Format, i: number): { field: Field; label: string; name: string; index: number } {
  const idx = f.n - 1 - i; // bit number, 0 = least significant
  if (f.kind === 'int') {
    return i === 0
      ? { field: 'sign', label: 'b7', name: 'sign bit, weight −128', index: idx }
      : { field: 'int', label: `b${idx}`, name: `value bit, weight ${2 ** idx}`, index: idx };
  }
  if (i === 0) return { field: 'sign', label: 'S', name: 'sign', index: idx };
  if (i <= f.e) return { field: 'exp', label: `e${idx - f.m}`, name: `exponent bit ${idx - f.m}`, index: idx };
  return { field: 'frac', label: `m${idx}`, name: `fraction bit ${idx}`, index: idx };
}

export type Cls = 'zero' | 'subnormal' | 'normal' | 'inf' | 'nan' | 'int';

export interface Decoded {
  cls: Cls;
  sign: 0 | 1;
  /** the exponent field read as an integer */
  E: number;
  /** the fraction field read as an integer */
  M: number;
  /** the decoded value (NaN, ±Infinity allowed) */
  value: number;
  /** the exponent field minus the bias (or 1 − bias for subnormals); NaN for specials */
  unbiased: number;
}

const fieldInt = (bits: number[], from: number, len: number) => {
  let v = 0;
  for (let i = 0; i < len; i++) v = v * 2 + bits[from + i];
  return v;
};

/** Decode a bit pattern (array of 0/1, most significant first) in the given format. */
export function decode(f: Format, bits: number[]): Decoded {
  if (f.kind === 'int') {
    let v = -128 * bits[0];
    for (let i = 1; i < 8; i++) v += bits[i] * 2 ** (7 - i);
    return { cls: 'int', sign: bits[0] as 0 | 1, E: 0, M: 0, value: v, unbiased: NaN };
  }
  const sign = bits[0] as 0 | 1;
  const E = fieldInt(bits, 1, f.e);
  const M = fieldInt(bits, 1 + f.e, f.m);
  const eMax = 2 ** f.e - 1;
  const sg = sign ? -1 : 1;
  if (f.kind === 'ieee' && E === eMax) {
    return M === 0
      ? { cls: 'inf', sign, E, M, value: sg * Infinity, unbiased: NaN }
      : { cls: 'nan', sign, E, M, value: NaN, unbiased: NaN };
  }
  if (f.kind === 'e4m3' && E === eMax && M === 2 ** f.m - 1) return { cls: 'nan', sign, E, M, value: NaN, unbiased: NaN };
  if (E === 0) {
    if (M === 0) return { cls: 'zero', sign, E, M, value: sign ? -0 : 0, unbiased: NaN };
    return { cls: 'subnormal', sign, E, M, value: sg * 2 ** (1 - f.bias) * (M / 2 ** f.m), unbiased: 1 - f.bias };
  }
  return { cls: 'normal', sign, E, M, value: sg * 2 ** (E - f.bias) * (1 + M / 2 ** f.m), unbiased: E - f.bias };
}

export function toBits(f: Format, sign: number, q: number): number[] {
  // q = the exponent and fraction fields read together as one integer
  const out = [sign];
  const w = f.e + f.m;
  for (let i = w - 1; i >= 0; i--) out.push(Math.floor(q / 2 ** i) % 2);
  return out;
}

/** Index of the largest finite magnitude pattern (exponent and fraction fields read as one integer). */
export function maxFiniteQ(f: Format): number {
  if (f.kind === 'ieee') return (2 ** f.e - 1) * 2 ** f.m - 1;
  return (2 ** f.e - 1) * 2 ** f.m + (2 ** f.m - 2); // E4M3: all ones except the last fraction pattern, which is NaN
}

/** Round to the nearest integer, ties to even (like IEEE 754 and np.rint). */
export function roundEven(v: number): number {
  const fl = Math.floor(v);
  const d = v - fl;
  if (d < 0.5) return fl;
  if (d > 0.5) return fl + 1;
  return fl % 2 === 0 ? fl : fl + 1;
}

export interface Encoded {
  bits: number[];
  /** the value actually stored (may be ±Infinity or NaN) */
  value: number;
  /** true when the number was too big for the format */
  overflow: boolean;
  cls: Cls;
}

/** Nearest representable value to x (round to nearest, ties to even), as bits. */
export function encode(f: Format, x: number): Encoded {
  if (f.kind === 'int') {
    if (Number.isNaN(x)) return { bits: [1, 0, 0, 0, 0, 0, 0, 0], value: -128, overflow: true, cls: 'int' };
    let r = Number.isFinite(x) ? roundEven(x) : x > 0 ? 127 : -128;
    const over = r > 127 || r < -128;
    r = Math.min(127, Math.max(-128, r));
    const u = r < 0 ? r + 256 : r;
    const bits: number[] = [];
    for (let i = 7; i >= 0; i--) bits.push(Math.floor(u / 2 ** i) % 2);
    return { bits, value: r, overflow: over, cls: 'int' };
  }
  const allOnes = 2 ** f.e - 1;
  if (Number.isNaN(x)) {
    const q = f.kind === 'e4m3' ? allOnes * 2 ** f.m + (2 ** f.m - 1) : allOnes * 2 ** f.m + 2 ** (f.m - 1);
    const bits = toBits(f, 0, q);
    return { bits, value: NaN, overflow: false, cls: 'nan' };
  }
  const sign = x < 0 || Object.is(x, -0) ? 1 : 0;
  const ax = Math.abs(x);
  const qMax = maxFiniteQ(f);
  const infQ = allOnes * 2 ** f.m;
  let q: number;
  let overflow = false;
  if (ax === 0) q = 0;
  else if (ax === Infinity) {
    q = f.kind === 'ieee' ? infQ : qMax;
    overflow = true;
  } else {
    const minExp = 1 - f.bias;
    if (ax < 2 ** minExp) {
      q = roundEven(ax / 2 ** (minExp - f.m)); // subnormal spacing; a carry into 2^m lands on the smallest normal
    } else {
      let ex = Math.floor(Math.log2(ax));
      while (2 ** ex > ax) ex--;
      while (2 ** (ex + 1) <= ax) ex++;
      const frac = roundEven((ax / 2 ** ex - 1) * 2 ** f.m); // may be 2^m: the carry bumps the exponent
      q = (ex + f.bias) * 2 ** f.m + frac;
    }
    if (q > qMax) {
      overflow = true;
      q = f.kind === 'ieee' ? infQ : qMax; // E4M3 has no infinity: the widget clips to the largest value
    }
  }
  const bits = toBits(f, sign, q);
  const d = decode(f, bits);
  return { bits, value: d.value, overflow, cls: d.cls };
}

export interface Gap {
  /** the next number in the direction away from zero, or null when there is none (largest finite number, ∞, NaN) */
  next: number | null;
  gap: number | null;
}

/** The distance to the next representable number of larger magnitude (the "ulp" at this value). */
export function gapUp(f: Format, bits: number[]): Gap {
  const d = decode(f, bits);
  if (d.cls === 'nan' || d.cls === 'inf') return { next: null, gap: null };
  if (f.kind === 'int') {
    return d.value >= 127 ? { next: null, gap: null } : { next: d.value + 1, gap: 1 };
  }
  const q = d.E * 2 ** f.m + d.M;
  if (q >= maxFiniteQ(f)) return { next: null, gap: null };
  const nb = toBits(f, d.sign, q + 1);
  const nd = decode(f, nb);
  return { next: nd.value, gap: Math.abs(nd.value) - Math.abs(d.value) };
}

/** Step the whole pattern by +1 or −1 as an unsigned integer (wraps around), which shows wrap-around in int8. */
export function stepPattern(bits: number[], delta: 1 | -1): number[] {
  const out = bits.slice();
  let i = out.length - 1;
  if (delta === 1) {
    while (i >= 0 && out[i] === 1) out[i--] = 0;
    if (i >= 0) out[i] = 1;
  } else {
    while (i >= 0 && out[i] === 0) out[i--] = 1;
    if (i >= 0) out[i] = 0;
  }
  return out;
}

/** The largest finite value, smallest normal and smallest subnormal as bit patterns (positive). */
export function notable(f: Format) {
  const qMax = maxFiniteQ(f);
  return {
    max: toBits(f, 0, qMax),
    minNormal: toBits(f, 0, 2 ** f.m),
    minSub: toBits(f, 0, 1),
    inf: f.kind === 'ieee' ? toBits(f, 0, (2 ** f.e - 1) * 2 ** f.m) : null,
    nan: encode(f, NaN).bits,
    negZero: toBits(f, 1, 0),
  };
}

export const bitString = (bits: number[]) => bits.join('');

/** Parse what a student types: numbers, 1e-3, 0.1, inf, -inf, nan. Returns null if it is not a number. */
export function parseNumber(text: string): number | null {
  const t = text.trim().toLowerCase().replace(/−/g, '-').replace(/∞/g, 'inf');
  if (t === '') return null;
  if (t === 'nan') return NaN;
  if (t === 'inf' || t === '+inf' || t === 'infinity') return Infinity;
  if (t === '-inf' || t === '-infinity') return -Infinity;
  if (!/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(t)) return null;
  const v = Number(t);
  return Number.isNaN(v) ? null : v;
}

/** Significant digits worth showing for a value of this format (a bit more than the format can hold). */
export const digitsFor = (f: Format) => (f.kind === 'int' ? 4 : Math.min(17, Math.ceil((f.m + 1) * Math.log10(2)) + 3));

/** A number as text: plain for moderate sizes, scientific otherwise, real minus sign, trailing zeros trimmed. */
export function show(v: number, sig = 7): string {
  if (Number.isNaN(v)) return 'NaN';
  if (v === Infinity) return '∞';
  if (v === -Infinity) return '−∞';
  if (Object.is(v, -0)) return '−0';
  if (v === 0) return '0';
  const a = Math.abs(v);
  let s: string;
  if (a >= 1e6 || a < 1e-4) {
    const [mant, ex] = v.toExponential(sig - 1).split('e');
    const m2 = mant.includes('.') ? mant.replace(/0+$/, '').replace(/\.$/, '') : mant;
    s = `${m2}×10${superscript(Number(ex))}`;
  } else {
    s = String(+v.toPrecision(sig));
  }
  return s.replace('-', '−');
}

function superscript(n: number): string {
  const map: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  return String(n).split('').map((c) => map[c]).join('');
}
