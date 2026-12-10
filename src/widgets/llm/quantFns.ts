// P10.F1: simulated symmetric absmax quantization of a stored slice of a real weight matrix.
export type Gran = 'tensor' | 'channel' | 'group';

export const CLIP_SIGMAS = 4;

/** Raw bfloat16 bit patterns to numbers: a bfloat16 is the top 16 bits of a float32. */
export function bf16ToFloat(bits: number[]): Float32Array {
  const u = new Uint32Array(bits.length);
  const out = new Float32Array(u.buffer);
  for (let i = 0; i < bits.length; i++) u[i] = (bits[i] & 0xffff) << 16;
  return out;
}

export interface QuantResult {
  deq: Float32Array;
  /** scale of each unit (tensor: 1, channel: rows, group: rows x groups per row) */
  scales: number[];
  /** scale of the unit that holds element (r, c) */
  unitScale: (r: number, c: number) => number;
  levels: number;
  qmax: number;
  mse: number;
  mseOutlier: number;
  mseTypical: number;
  clipped: number;
  /** mean square of the weights, for a relative error */
  power: number;
}

export function quantizeSlice(
  w: Float32Array,
  rows: number,
  cols: number,
  bits: number,
  gran: Gran,
  clip: boolean,
  outlierRow: number,
  group = 128,
): QuantResult {
  const qmax = 2 ** (bits - 1) - 1;
  const gpr = Math.ceil(cols / group);
  const unitOf = (r: number, c: number) => (gran === 'tensor' ? 0 : gran === 'channel' ? r : r * gpr + Math.floor(c / group));
  const nUnits = gran === 'tensor' ? 1 : gran === 'channel' ? rows : rows * gpr;
  const amax = new Float64Array(nUnits);
  const sq = new Float64Array(nUnits);
  const cnt = new Float64Array(nUnits);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const u = unitOf(r, c);
      const v = w[r * cols + c];
      const a = Math.abs(v);
      if (a > amax[u]) amax[u] = a;
      sq[u] += v * v;
      cnt[u]++;
    }
  }
  const scales: number[] = [];
  for (let u = 0; u < nUnits; u++) {
    let range = amax[u];
    if (clip) range = Math.min(range, CLIP_SIGMAS * Math.sqrt(sq[u] / cnt[u]));
    scales.push(Math.max(range, 1e-12) / qmax);
  }
  const deq = new Float32Array(w.length);
  let clipped = 0;
  let e = 0, eo = 0, et = 0, p = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const s = scales[unitOf(r, c)];
      const q0 = Math.round(w[i] / s);
      const q = Math.max(-qmax, Math.min(qmax, q0));
      if (q !== q0) clipped++;
      deq[i] = q * s;
      const d = deq[i] - w[i];
      e += d * d;
      p += w[i] * w[i];
      if (r === outlierRow) eo += d * d;
      else et += d * d;
    }
  }
  const n = rows * cols;
  return {
    deq,
    scales,
    unitScale: (r, c) => scales[unitOf(r, c)],
    levels: 2 * qmax + 1,
    qmax,
    mse: e / n,
    mseOutlier: eo / cols,
    mseTypical: et / ((rows - 1) * cols),
    clipped,
    power: p / n,
  };
}

export interface Hist {
  lim: number;
  nb: number;
  typical: number[];
  outlier: number[];
  quant: number[];
}

export function histogram(w: Float32Array, deq: Float32Array, rows: number, cols: number, outlierRow: number, lim: number, nb: number): Hist {
  const typical = new Array(nb).fill(0);
  const outlier = new Array(nb).fill(0);
  const quant = new Array(nb).fill(0);
  const bin = (v: number) => {
    const b = Math.floor(((v + lim) / (2 * lim)) * nb);
    return b < 0 || b >= nb ? -1 : b;
  };
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const b = bin(w[i]);
      if (b >= 0) (r === outlierRow ? outlier : typical)[b]++;
      const bq = bin(deq[i]);
      if (bq >= 0) quant[bq]++;
    }
  }
  return { lim, nb, typical, outlier, quant };
}

export function levelsOf(scale: number, qmax: number): number[] {
  const out: number[] = [];
  for (let q = -qmax; q <= qmax; q++) out.push(q * scale);
  return out;
}

export function bitsPerWeight(bits: number, overhead: number): number {
  return bits + overhead;
}

export function fmtNum(v: number): string {
  if (!isFinite(v)) return '-';
  const a = Math.abs(v);
  if (a === 0) return '0';
  if (a >= 100) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  if (a >= 1) return v.toFixed(2);
  if (a >= 0.01) return v.toFixed(3);
  return v.toPrecision(2);
}
