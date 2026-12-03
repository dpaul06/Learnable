// Helpers for the P6.4 widgets: a small subset of the pretrained GloVe vectors (glove.6B, 50 numbers per word).
// The shipped file embSubset.json stores each vector as signed bytes (value = byte / SCALE) in base64.
import data from './embSubset';

export type Group = { key: string; label: string; words: string[] };
export const DIM: number = data.dim;
export const SCALE: number = data.scale;
export const WORDS: string[] = data.words;
export const GROUPS: Group[] = data.groups as Group[];
export const INDEX = new Map<string, number>(WORDS.map((w, i) => [w, i]));

function decode(b64: string): Float64Array {
  const bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
  const out = new Float64Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    const b = bin.charCodeAt(i);
    out[i] = (b > 127 ? b - 256 : b) / SCALE;
  }
  return out;
}
export const VEC: Float64Array = decode(data.b64); // (V, DIM), row-major
export const V = WORDS.length;
export const HAND: string[] = Array.from(new Set(GROUPS.flatMap((g) => g.words)));

export function row(i: number): Float64Array { return VEC.subarray(i * DIM, (i + 1) * DIM); }
export function dot(a: ArrayLike<number>, b: ArrayLike<number>): number { let s = 0; for (let k = 0; k < a.length; k++) s += a[k] * b[k]; return s; }
export function norm(a: ArrayLike<number>): number { return Math.sqrt(dot(a, a)); }
export function cosine(a: ArrayLike<number>, b: ArrayLike<number>): number {
  const d = norm(a) * norm(b);
  return d === 0 ? 0 : dot(a, b) / d;
}

// Unit-length copy of every row, so that a cosine is a dot product.
export const UNIT: Float64Array = (() => {
  const u = new Float64Array(VEC.length);
  for (let i = 0; i < V; i++) {
    const r = row(i); const n = norm(r) || 1;
    for (let k = 0; k < DIM; k++) u[i * DIM + k] = r[k] / n;
  }
  return u;
})();

export type Hit = { id: number; cos: number };

/** The `n` words with the largest cosine to the vector `q`, skipping the ids in `skip`. */
export function nearestTo(q: ArrayLike<number>, n: number, skip: Set<number> = new Set(), pool?: number[]): Hit[] {
  const qn = norm(q) || 1;
  const hits: Hit[] = [];
  const ids = pool ?? Array.from({ length: V }, (_, i) => i);
  for (const i of ids) {
    if (skip.has(i)) continue;
    let s = 0;
    for (let k = 0; k < DIM; k++) s += UNIT[i * DIM + k] * q[k];
    hits.push({ id: i, cos: s / qn });
  }
  hits.sort((a, b) => b.cos - a.cos || a.id - b.id);
  return hits.slice(0, n);
}

/** Nearest neighbours of word `i` (the word itself is never listed). */
export function neighbours(i: number, n: number): Hit[] {
  return nearestTo(row(i), n, new Set([i]));
}

/** The analogy vector for "a is to b as c is to ?": b - a + c, with every vector scaled to length 1 first. */
export function analogyVector(a: number, b: number, c: number): Float64Array {
  const out = new Float64Array(DIM);
  for (let k = 0; k < DIM; k++) out[k] = UNIT[b * DIM + k] - UNIT[a * DIM + k] + UNIT[c * DIM + k];
  return out;
}
/** Top answers for "a is to b as c is to ?". By the usual rule the three input words are excluded. */
export function analogy(a: number, b: number, c: number, n: number, exclude: boolean): Hit[] {
  return nearestTo(analogyVector(a, b, c), n, exclude ? new Set([a, b, c]) : new Set());
}

/** PCA: fit the top two directions on the words `fit` (centred, power iteration on the covariance), then project the words `show`. */
export type Pca = { xy: [number, number][]; kept: [number, number]; keptTotal: number; fitShare: [number, number] };
export function pca(fit: number[], show: number[] = fit): Pca {
  const n = fit.length;
  const mean = new Float64Array(DIM);
  for (const i of fit) for (let k = 0; k < DIM; k++) mean[k] += VEC[i * DIM + k] / n;
  const X = fit.map((i) => Array.from(row(i), (v, k) => v - mean[k]));
  let total = 0;
  for (const r of X) total += dot(r, r);
  total /= Math.max(1, n - 1);
  const covMul = (v: number[]) => {
    const t = X.map((r) => dot(r, v));
    const out = new Array(DIM).fill(0);
    for (let j = 0; j < n; j++) for (let k = 0; k < DIM; k++) out[k] += X[j][k] * t[j];
    return out.map((x) => x / Math.max(1, n - 1));
  };
  const comps: number[][] = [];
  const vals: number[] = [];
  for (let c = 0; c < 2; c++) {
    let v = Array.from({ length: DIM }, (_, k) => Math.sin(1.7 * (k + 1) * (c + 1)) + 0.3);
    for (let it = 0; it < 100; it++) {
      let w = covMul(v);
      for (const p of comps) { const d = dot(w, p); w = w.map((x, k) => x - d * p[k]); }
      const m = norm(w) || 1;
      v = w.map((x) => x / m);
    }
    const lam = dot(v, covMul(v));
    // fix the sign so that the picture does not flip: the entry of largest size is positive
    let big = 0; for (let k = 0; k < DIM; k++) if (Math.abs(v[k]) > Math.abs(v[big])) big = k;
    if (v[big] < 0) v = v.map((x) => -x);
    comps.push(v); vals.push(lam);
  }
  // project the shown words (centred on the fit mean) and measure how much of THEIR spread the two axes keep
  const P = show.map((i) => { const r = Array.from(row(i), (v, k) => v - mean[k]); return [dot(r, comps[0]), dot(r, comps[1]), dot(r, r)]; });
  const m = P.length;
  const mx = P.reduce((s, p) => s + p[0], 0) / m, my = P.reduce((s, p) => s + p[1], 0) / m;
  let spread = 0, v0 = 0, v1 = 0;
  const sm = new Float64Array(DIM);
  for (const i of show) for (let k = 0; k < DIM; k++) sm[k] += VEC[i * DIM + k] / m;
  for (const i of show) { const r = Array.from(row(i), (v, k) => v - sm[k]); spread += dot(r, r); }
  for (const p of P) { v0 += (p[0] - mx) ** 2; v1 += (p[1] - my) ** 2; }
  return {
    xy: P.map((p) => [p[0], p[1]] as [number, number]),
    kept: [v0 / spread, v1 / spread],
    keptTotal: (v0 + v1) / spread,
    fitShare: [vals[0] / total, vals[1] / total],
  };
}

/** Of the `k` nearest words of each word (by cosine, among `ids`), the average share that are also among its `k` nearest in the 2D picture. */
export function neighbourhoodKept(ids: number[], xy: [number, number][], k = 5): number {
  let tot = 0;
  for (let r = 0; r < ids.length; r++) {
    const real = ids.map((j, c) => ({ c, s: c === r ? -9 : cosine(row(ids[r]), row(j)) })).sort((a, b) => b.s - a.s || a.c - b.c).slice(0, k).map((h) => h.c);
    const flat = ids.map((_, c) => ({ c, d: c === r ? 1e9 : Math.hypot(xy[c][0] - xy[r][0], xy[c][1] - xy[r][1]) })).sort((a, b) => a.d - b.d || a.c - b.c).slice(0, k).map((h) => h.c);
    tot += real.filter((c) => flat.includes(c)).length / k;
  }
  return tot / ids.length;
}

/** Direction from the average of difference vectors of word pairs (first minus second), unit length. */
export function pairDirection(pairs: [string, string][]): Float64Array {
  const g = new Float64Array(DIM);
  for (const [a, b] of pairs) {
    const ia = INDEX.get(a)!, ib = INDEX.get(b)!;
    for (let k = 0; k < DIM; k++) g[k] += (UNIT[ia * DIM + k] - UNIT[ib * DIM + k]) / pairs.length;
  }
  const n = norm(g) || 1;
  return g.map((x) => x / n);
}
/** Cosine between word i and a direction. */
export function cosToDirection(i: number, g: ArrayLike<number>): number { return cosine(row(i), g); }
/** The vector with its component along the unit direction g removed. */
export function removeDirection(v: ArrayLike<number>, g: ArrayLike<number>): Float64Array {
  const d = dot(v, g);
  return Float64Array.from(v as ArrayLike<number>, (x, k) => x - d * g[k]);
}

export const GENDER_PAIRS: [string, string][] = [['he', 'she'], ['man', 'woman'], ['boy', 'girl'], ['father', 'mother'], ['brother', 'sister'], ['husband', 'wife'], ['son', 'daughter'], ['king', 'queen']];
