// P10.C5: pure functions for the mixture-of-experts routing lab. No DOM, no randomness at run time.
// The router logits are a fixed 16 x 8 table (generated once with NumPy, rounded to 2 decimals) so that
// every number the widget shows can be reproduced in Python.

export const T = 16; // tokens in the batch
export const E = 8; // experts

// Token t likes expert (t mod 8) at +1.6, plus normal noise (standard deviation 0.6). Constructed, not trained.
export const Z: number[][] = [
  [1.12, -0.79, -0.15, 0.25, 0.68, 0.07, -0.33, -0.47],
  [0.45, 2.58, 0.16, -0.74, -0.57, 0.96, 0.12, -1.04],
  [-0.05, -0.7, 1.22, -0.29, -0.43, 0.33, -0.04, -0.35],
  [0.25, 0.5, -0.99, 1.45, -0.59, -0.1, -0.77, 0.01],
  [-0.02, -0.18, -0.63, -0.24, 0.95, -0.81, 0.13, -0.67],
  [0.7, 0.43, -1.2, 0.16, -0.66, 1.62, 0.03, -1.19],
  [-0.14, -0.15, 0.58, -0.71, 0.44, -0.66, 1.4, -0.5],
  [0.87, 0.34, 1.46, 0.39, 0.51, 0.5, -0.36, 1.56],
  [2.41, -0.24, 0.11, -0.01, 0.37, -0.22, -0.09, 0.15],
  [0.06, 1.08, 0.54, -0.78, -0.72, -0.77, 0.58, -0.22],
  [-0.58, -0.68, 1.85, -0.63, -0.76, 0.37, -0.72, -0.19],
  [0.0, -0.27, -0.03, 2.4, -0.31, -0.76, -1.1, -0.12],
  [-0.21, 0.16, -0.28, -0.29, 1.17, -0.31, 0.1, -0.23],
  [0.06, 1.14, 0.29, -0.95, 1.04, 1.81, -0.56, 0.54],
  [0.01, -0.37, -0.38, -0.6, 0.03, 0.64, 1.4, 0.25],
  [1.13, -0.73, 0.15, -0.18, -0.64, -0.62, -0.01, 1.86],
];
// Added to every token's logits, multiplied by the skew s. Favours expert 1, then 2, and so on.
export const BIAS = [1.0, 0.7, 0.4, 0.1, -0.2, -0.5, -0.8, -1.1];

export const KS = [1, 2, 4];
export const SKEW_MAX = 4;

export function logits(skew: number): number[][] {
  return Z.map((row) => row.map((v, i) => v + skew * BIAS[i]));
}

export function softmaxRow(row: number[]): number[] {
  const m = Math.max(...row);
  const e = row.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** Expert capacity: the average load times the capacity factor, rounded up. */
export function capacity(cf: number, k: number): number {
  return Math.ceil(cf * k * T / E - 1e-9);
}

export type Square = { t: number; j: number; kept: boolean };

export type Routing = {
  order: number[][]; // order[t] = chosen experts of token t, best first
  gates: number[][]; // gates[t] = softmax over the chosen logits
  cap: number;
  cols: Square[][]; // cols[e] = assignments to expert e in arrival order
  load: number[];
  keptLoad: number[];
  P: number[]; // mean full-softmax probability per expert
  f: number[]; // fraction of the T*k assignments per expert
  aux: number; // E * sum f_i P_i
  dropped: number; // assignments dropped
  droppedTokens: number; // tokens that lost all their experts
};

export function route(skew: number, k: number, cf: number): Routing {
  const L = logits(skew);
  const order = L.map((row) =>
    row
      .map((v, i) => [v, i] as const)
      .sort((a, b) => b[0] - a[0] || a[1] - b[1])
      .slice(0, k)
      .map((x) => x[1]),
  );
  const gates = L.map((row, t) => softmaxRow(order[t].map((i) => row[i])));
  const cap = capacity(cf, k);
  const cols: Square[][] = Array.from({ length: E }, () => []);
  const keptLoad = new Array(E).fill(0);
  const keptFlag = order.map(() => new Array(k).fill(false));
  // First choices are placed before second choices (GShard's order); tokens in index order.
  for (let j = 0; j < k; j++) {
    for (let t = 0; t < T; t++) {
      const e = order[t][j];
      const ok = keptLoad[e] < cap;
      if (ok) keptLoad[e]++;
      keptFlag[t][j] = ok;
      cols[e].push({ t, j, kept: ok });
    }
  }
  const load = cols.map((c) => c.length);
  const probs = L.map(softmaxRow);
  const P = Array.from({ length: E }, (_, i) => probs.reduce((a, r) => a + r[i], 0) / T);
  const f = load.map((n) => n / (T * k));
  const aux = E * f.reduce((a, v, i) => a + v * P[i], 0);
  const dropped = keptFlag.flat().filter((x) => !x).length;
  const droppedTokens = keptFlag.filter((r) => !r.some(Boolean)).length;
  return { order, gates, cap, cols, load, keptLoad, P, f, aux, dropped, droppedTokens };
}

// Mixtral 8x7B, from its config.json (Apache-2.0): hidden_size 4096, intermediate_size 14336, 32 layers,
// 8 experts, 2 per token, 32 query heads, 8 key-value heads (head size 128), vocabulary 32000, untied embeddings.
const D = 4096, H = 14336, LAYERS = 32, KVD = 1024, VOC = 32000;
export const EXPERT_PARAMS = 3 * D * H; // gate, up and down matrices
export const NON_EXPERT_PARAMS = LAYERS * (2 * D * D + 2 * D * KVD + D * E + 2 * D) + 2 * VOC * D + D;

export function mixtralParams(k: number): { total: number; active: number } {
  return {
    total: NON_EXPERT_PARAMS + LAYERS * E * EXPERT_PARAMS,
    active: NON_EXPERT_PARAMS + LAYERS * k * EXPERT_PARAMS,
  };
}

export function fmtInt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
export function fmtB(n: number): string {
  return `${(n / 1e9).toFixed(2)} B`;
}
