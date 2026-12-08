// P10.C7 widget maths: the cost counters of the scan-versus-attention widget and the weight table of a
// scalar state space model. Everything is computed from formulas; nothing is measured.

// ---- Widget 1: attention (growing KV cache) against a recurrent scan (fixed state) ----

export const D_MODEL = 64; // toy width, so that the numbers stay small
export const EXPAND = 2; // channels of the scan = EXPAND * D_MODEL (as in the Mamba block)
export const NS = [4, 8, 16]; // state size N per channel
export const T_MAX = 64;

export interface Costs {
  // attention, one layer, multi-head attention (every head has its own keys and values)
  cache: number; // numbers in the KV cache after t tokens: 2 t d
  attnStep: number; // pair FLOPs of the step that reads t tokens: 4 t d
  attnTotal: number; // sum over steps 1..t of 4 i d = 2 d t (t + 1)
  // recurrent layer: D channels, N state numbers each, diagonal A
  state: number; // D N
  ssmStep: number; // 5 D N (about 5 N operations per channel and step)
  ssmTotal: number;
  // the same quantities in "token units" used to draw the bars
  cacheUnits: number; // one unit = 2 d numbers (the keys and values of one token)
  stateUnits: number; // D N / (2 d)
  attnWorkUnits: number; // one unit = 4 d FLOPs (the pair work of one cached token)
  ssmWorkUnits: number; // 5 D N / (4 d)
}

export function costs(t: number, n: number): Costs {
  const d = D_MODEL;
  const D = EXPAND * d;
  return {
    cache: 2 * t * d,
    attnStep: 4 * t * d,
    attnTotal: 2 * d * t * (t + 1),
    state: D * n,
    ssmStep: 5 * D * n,
    ssmTotal: 5 * D * n * t,
    cacheUnits: t,
    stateUnits: (D * n) / (2 * d),
    attnWorkUnits: t,
    ssmWorkUnits: (5 * D * n) / (4 * d),
  };
}

// first t at which the cache holds more numbers than the state, and the first t at which one attention
// step costs more than one recurrent step
export function crossovers(n: number): { mem: number; work: number } {
  const c = costs(1, n);
  return { mem: Math.floor(c.stateUnits) + 1, work: Math.floor(c.ssmWorkUnits) + 1 };
}

export const fmtInt = (v: number) => Math.round(v).toLocaleString('en-US');

// ---- Widget 2: the weight table of a scalar state space model ----

export const TOKENS = [1, 0, 0, 2, 0, 1, 0, 0]; // inputs x_1..x_8; a nonzero token is a "mark"
export const A_CONT = -1; // continuous state coefficient a
export const C_OUT = 1; // readout c

export interface Table {
  abar: number[];
  bbar: number[];
  M: number[][]; // M[t][s] = c * (abar_{s+1} ... abar_t) * bbar_s for s <= t, else 0
  yRec: number[];
  yTable: number[];
  yConv: number[]; // convolution with the kernel taken from the first column of M
  kernel: number[];
  diffTable: number; // max |recurrence - table|
  diffConv: number; // max |recurrence - one-kernel convolution|
  toeplitz: boolean; // does every diagonal of M hold one value?
}

// ZOH for a scalar system with a = A_CONT, b = 1: abar = exp(dt a), bbar = (abar - 1)/a
export function zoh(dt: number): { abar: number; bbar: number } {
  const abar = Math.exp(dt * A_CONT);
  return { abar, bbar: (abar - 1) / A_CONT };
}

// selective rule used by the widget: a mark (x != 0) gets a large step, a filler a small one
export function deltas(base: number, selective: boolean): number[] {
  return TOKENS.map((x) => (!selective ? base : x !== 0 ? 4 * base : base / 10));
}

export function table(base: number, selective: boolean): Table {
  const dts = deltas(base, selective);
  const T = TOKENS.length;
  const abar = dts.map((d) => zoh(d).abar);
  const bbar = dts.map((d) => zoh(d).bbar);
  const M: number[][] = [];
  for (let t = 0; t < T; t++) {
    const row: number[] = [];
    for (let s = 0; s < T; s++) {
      if (s > t) row.push(0);
      else {
        let p = 1;
        for (let r = s + 1; r <= t; r++) p *= abar[r];
        row.push(C_OUT * p * bbar[s]);
      }
    }
    M.push(row);
  }
  // recurrence
  let h = 0;
  const yRec: number[] = [];
  for (let t = 0; t < T; t++) {
    h = abar[t] * h + bbar[t] * TOKENS[t];
    yRec.push(C_OUT * h);
  }
  const yTable = M.map((row) => row.reduce((s, m, i) => s + m * TOKENS[i], 0));
  const kernel = M.map((row) => row[0]); // response at lag k to an input at step 1
  const yConv = M.map((_, t) => {
    let s = 0;
    for (let k = 0; k <= t; k++) s += kernel[k] * TOKENS[t - k];
    return s;
  });
  const maxd = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  let toeplitz = true;
  for (let t = 0; t < T; t++)
    for (let s = 0; s <= t; s++) if (Math.abs(M[t][s] - M[t - s][0]) > 1e-12) toeplitz = false;
  return { abar, bbar, M, yRec, yTable, yConv, kernel, diffTable: maxd(yRec, yTable), diffConv: maxd(yRec, yConv), toeplitz };
}
