// P8.16: a toy text watermark in the style of Kirchenbauer et al. (2023), arXiv 2301.10226, with the maths kept apart from
// the Svelte file so tests can check it against a NumPy reference (tests/data/P8.16-reference.json).
// A vocabulary of V = 48 token ids. The "green list" of a token's successors is a seeded shuffle of the vocabulary, seeded
// by a hash of the previous token; the first gamma*V ids of the shuffle are green. A toy unigram model proposes tokens;
// the watermark multiplies the probability of every green token by exp(delta) and renormalises (paper, Algorithm 2).

export const V = 48;
export const START = 0; // id of the token "before" the first generated token
export const Z_THRESHOLD = 4; // the paper's example threshold: one-sided false-positive rate about 3e-5
export const GAMMAS = [0.25, 0.5] as const;
export type Dist = 'varied' | 'predictable';
export const KEY = 0x5bd1e995;

/** Seeded generator (mulberry32), written out here so the NumPy reference can copy it line by line. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The base ("unwatermarked") next-token probabilities of the toy unigram model. */
export function baseProbs(dist: Dist): number[] {
  const w = Array.from({ length: V }, (_, i) => (dist === 'varied' ? Math.pow(i + 5, -0.6) : Math.pow(i + 1, -2.5)));
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / s);
}

/** Entropy in bits of the base distribution. */
export function entropyBits(dist: Dist): number {
  return -baseProbs(dist).reduce((a, p) => a + p * Math.log2(p), 0);
}

export function hashSeed(prev: number): number {
  return (Math.imul(prev + 1, 2654435761) ^ KEY) >>> 0;
}

const greenCache = new Map<number, Uint8Array>();
/** greenTable(gamma)[prev * V + tok] = 1 if tok is in the green list that follows token prev. */
export function greenTable(gamma: number): Uint8Array {
  const hit = greenCache.get(gamma);
  if (hit) return hit;
  const n = Math.round(gamma * V);
  const out = new Uint8Array(V * V);
  for (let prev = 0; prev < V; prev++) {
    const rng = mulberry32(hashSeed(prev));
    const perm = Array.from({ length: V }, (_, i) => i);
    for (let i = V - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [perm[i], perm[j]] = [perm[j], perm[i]];
    }
    for (let k = 0; k < n; k++) out[prev * V + perm[k]] = 1;
  }
  greenCache.set(gamma, out);
  return out;
}

/** Cumulative next-token probabilities after previous token prev: cum[prev * V + tok]. delta = 0 is the plain model. */
export function cumulative(dist: Dist, gamma: number, delta: number): Float64Array {
  const base = baseProbs(dist);
  const g = greenTable(gamma);
  const cum = new Float64Array(V * V);
  for (let prev = 0; prev < V; prev++) {
    let tot = 0;
    const w = new Array<number>(V);
    for (let k = 0; k < V; k++) { w[k] = base[k] * (g[prev * V + k] ? Math.exp(delta) : 1); tot += w[k]; }
    let acc = 0;
    for (let k = 0; k < V; k++) { acc += w[k] / tot; cum[prev * V + k] = acc; }
    cum[prev * V + V - 1] = 1;
  }
  return cum;
}

function draw(cum: Float64Array, prev: number, u: number): number {
  const o = prev * V;
  let k = 0;
  while (k < V - 1 && cum[o + k] < u) k++;
  return k;
}

export function generate(T: number, cum: Float64Array, seed: number): number[] {
  const rng = mulberry32(seed);
  const out: number[] = [];
  let prev = START;
  for (let t = 0; t < T; t++) { const k = draw(cum, prev, rng()); out.push(k); prev = k; }
  return out;
}

/** Replace round(frac*T) randomly chosen positions by tokens drawn from the plain model (a "paraphrase" of those spots). */
export function edit(tokens: number[], frac: number, plainCum: Float64Array, seed: number): { tokens: number[]; edited: boolean[] } {
  const T = tokens.length;
  const n = Math.round(frac * T);
  const rng = mulberry32((seed ^ 0x9e3779b9) >>> 0);
  const idx = Array.from({ length: T }, (_, i) => i);
  for (let i = T - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  const edited = new Array<boolean>(T).fill(false);
  const out = tokens.slice();
  for (let k = 0; k < n; k++) {
    const p = idx[k];
    edited[p] = true;
    out[p] = draw(plainCum, 0, rng());
  }
  return { tokens: out, edited };
}

export function isGreen(tokens: number[], t: number, gamma: number): boolean {
  const prev = t === 0 ? START : tokens[t - 1];
  return greenTable(gamma)[prev * V + tokens[t]] === 1;
}

/** The one-proportion z-statistic of the paper, Equation (3): z = (|s|_G - gamma T) / sqrt(T gamma (1 - gamma)). */
export function zScore(green: number, T: number, gamma: number): number {
  if (T <= 0) return 0;
  return (green - gamma * T) / Math.sqrt(T * gamma * (1 - gamma));
}

export function score(tokens: number[], gamma: number): { green: number; T: number; z: number } {
  const T = tokens.length;
  let green = 0;
  for (let t = 0; t < T; t++) if (isGreen(tokens, t, gamma)) green++;
  return { green, T, z: zScore(green, T, gamma) };
}

export type Settings = { T: number; delta: number; edit: number; gamma: number; dist: Dist };

/** One sample: watermarked (or plain when delta = 0), then edited. */
export function sample(s: Settings, seed: number) {
  const cum = cumulative(s.dist, s.gamma, s.delta);
  const plain = cumulative(s.dist, s.gamma, 0);
  const raw = generate(s.T, cum, seed);
  const e = edit(raw, s.edit, plain, seed);
  return { ...e, ...score(e.tokens, s.gamma) };
}

export const TRIALS = 200;
/** Fraction of seeded samples whose z exceeds the threshold, and their mean z. */
export function detectionRate(s: Settings, baseSeed: number, trials = TRIALS) {
  const cum = cumulative(s.dist, s.gamma, s.delta);
  const plain = cumulative(s.dist, s.gamma, 0);
  let hit = 0, zsum = 0;
  for (let k = 0; k < trials; k++) {
    const seed = baseSeed * 1000 + k;
    const e = edit(generate(s.T, cum, seed), s.edit, plain, seed);
    const r = score(e.tokens, s.gamma);
    if (r.z > Z_THRESHOLD) hit++;
    zsum += r.z;
  }
  return { hit, trials, rate: hit / trials, meanZ: zsum / trials };
}
