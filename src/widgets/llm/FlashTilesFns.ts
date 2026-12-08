// P10.C4: tiled attention with an online softmax on a tiny example (T = 8 tokens, head width d = 2).
// Pure functions; the widget and the tests use them. The 1/sqrt(d) scale is folded into Q.
export const T = 8;
export const D = 2;
export const BYTES = 2; // 16-bit numbers

export const Q: number[][] = [[1, 0], [0, 1], [1, 1], [-1, 1], [2, 0], [0, 2], [1, -1], [2, 1]];
export const K: number[][] = [[1, 1], [2, 0], [0, 1], [1, -1], [0, 2], [-1, 0], [1, 2], [0, -1]];
export const V: number[][] = [[1, 0], [0, 1], [2, 1], [1, 2], [3, 0], [0, 3], [1, 1], [2, 2]];

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1];
export const scoreOf = (i: number, j: number) => dot(Q[i], K[j]);

export interface Step { i: number; j: number }

/** Blocks processed, in the Q-outer order (one Q block, then every K/V block it needs). */
export function buildSteps(b: number, causal: boolean): Step[] {
  const n = T / b;
  const out: Step[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (!causal || j <= i) out.push({ i, j });
  return out;
}

/** Elements (numbers) crossing the HBM boundary by the plain code: Q, K in; S out, in; P out, in; V in; O out. */
export const standardElements = () => 4 * T * D + 4 * T * T;

/** Elements moved by the tiled code after `done` steps (0 = nothing yet). Q block when its first step starts,
 *  K and V blocks at every step, O block and its log-sum-exp when its last step ends. */
export function tiledElements(b: number, causal: boolean, done: number): number {
  const steps = buildSteps(b, causal);
  let e = 0;
  for (let s = 0; s < Math.min(done, steps.length); s++) {
    const { i, j } = steps[s];
    const first = steps.findIndex((x) => x.i === i) === s;
    const last = steps.length - 1 === s || steps[s + 1].i !== i;
    if (first) e += b * D;
    e += 2 * b * D;
    if (last) e += b * D + b;
  }
  return e;
}

export interface RowState { m: number; l: number; o: [number, number]; alpha: number | null; mOld: number }
export interface StateAt {
  rows: RowState[]; // all T rows after `done` steps
  s: (number | null)[][]; // scores of the block of the last step (null = masked), b x b
  cur: Step | null;
  finished: boolean[]; // per row: its Q block is complete
  out: number[][]; // normalised output rows for finished Q blocks (zeros otherwise)
}

export function stateAt(b: number, causal: boolean, done: number): StateAt {
  const steps = buildSteps(b, causal);
  const rows: RowState[] = Array.from({ length: T }, () => ({ m: -Infinity, l: 0, o: [0, 0], alpha: null, mOld: -Infinity }));
  let s: (number | null)[][] = [];
  let cur: Step | null = null;
  for (let k = 0; k < Math.min(done, steps.length); k++) {
    const { i, j } = steps[k];
    cur = steps[k];
    s = [];
    for (let r = 0; r < b; r++) {
      const row = i * b + r;
      const st = rows[row];
      const sc: (number | null)[] = [];
      for (let c = 0; c < b; c++) {
        const col = j * b + c;
        sc.push(causal && col > row ? null : scoreOf(row, col));
      }
      s.push(sc);
      const vals = sc.filter((x): x is number => x !== null);
      const mNew = Math.max(st.m, ...vals);
      const alpha = st.m === -Infinity ? null : Math.exp(st.m - mNew);
      let l = alpha === null ? 0 : st.l * alpha;
      let o0 = alpha === null ? 0 : st.o[0] * alpha;
      let o1 = alpha === null ? 0 : st.o[1] * alpha;
      sc.forEach((x, c) => {
        if (x === null) return;
        const p = Math.exp(x - mNew);
        l += p;
        o0 += p * V[j * b + c][0];
        o1 += p * V[j * b + c][1];
      });
      rows[row] = { m: mNew, l, o: [o0, o1], alpha, mOld: st.m };
    }
  }
  const finished = Array(T).fill(false);
  const out = Array.from({ length: T }, () => [0, 0]);
  const doneN = Math.min(done, steps.length);
  for (let k = 0; k < doneN; k++) {
    const last = k === steps.length - 1 || steps[k + 1].i !== steps[k].i;
    if (last) for (let r = 0; r < b; r++) {
      const row = steps[k].i * b + r;
      finished[row] = true;
      out[row] = [rows[row].o[0] / rows[row].l, rows[row].o[1] / rows[row].l];
    }
  }
  return { rows, s, cur, finished, out };
}

/** Plain attention, for the comparison. */
export function plainAttention(causal: boolean): number[][] {
  return Q.map((q, i) => {
    const sc = K.map((k, j) => (causal && j > i ? -Infinity : dot(q, k)));
    const m = Math.max(...sc);
    const e = sc.map((x) => Math.exp(x - m));
    const z = e.reduce((a, c) => a + c, 0);
    return [0, 1].map((c) => e.reduce((a, p, j) => a + (p / z) * V[j][c], 0));
  });
}
