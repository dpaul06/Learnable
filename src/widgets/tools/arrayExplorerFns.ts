// P2.2: pure functions behind ArrayExplorer.svelte. Python/NumPy semantics for slices and axis reductions on a
// small 3 x 4 array. No DOM here so the same functions can be tested under node.

export const A: number[][] = [
  [3, 1, 4, 1],
  [5, 9, 2, 6],
  [8, 3, 7, 0],
];
export const ROWS = A.length;
export const COLS = A[0].length;

// ---------- slices ----------

export type Axis1 = { kind: 'int'; i: number } | { kind: 'slice'; idx: number[] } | { kind: 'error'; message: string };

/** Python's slice.indices(): the positions picked by start:stop:step on an axis of length n. */
export function sliceIndices(n: number, start?: number, stop?: number, step?: number): number[] {
  const st = step ?? 1;
  if (st === 0) return [];
  const lower = st > 0 ? 0 : -1;
  const upper = st > 0 ? n : n - 1;
  const clamp = (v: number) => {
    if (v < 0) { v += n; if (v < lower) v = lower; } else if (v > upper) v = upper;
    return v;
  };
  const a = start === undefined ? (st > 0 ? lower : upper) : clamp(start);
  const b = stop === undefined ? (st > 0 ? upper : lower) : clamp(stop);
  const out: number[] = [];
  if (st > 0) for (let i = a; i < b; i += st) out.push(i);
  else for (let i = a; i > b; i += st) out.push(i);
  return out;
}

const INT = /^\s*([+-]?\d+)\s*$/;
const SLICE = /^\s*([+-]?\d+)?\s*:\s*([+-]?\d+)?\s*(?::\s*([+-]?\d+)?\s*)?$/;
const HELP = 'Type a whole number such as 1 or -1, or a slice such as 0:2, ::2 or -2:';

/** Parse the text for one axis: an integer (the axis disappears) or a slice (the axis stays). */
export function parseAxis(text: string, n: number): Axis1 {
  const m = INT.exec(text);
  if (m) {
    let i = Number(m[1]);
    if (i < -n || i >= n) return { kind: 'error', message: `Index ${i} is out of bounds for an axis of size ${n}.` };
    if (i < 0) i += n;
    return { kind: 'int', i };
  }
  const s = SLICE.exec(text);
  if (!s) return { kind: 'error', message: HELP };
  const num = (v?: string) => (v === undefined || v === '' ? undefined : Number(v));
  const step = num(s[3]);
  if (step === 0) return { kind: 'error', message: 'A slice step cannot be 0.' };
  return { kind: 'slice', idx: sliceIndices(n, num(s[1]), num(s[2]), step) };
}

export type SliceResult =
  | { ok: false; message: string }
  | { ok: true; sel: boolean[][]; values: number[][]; shape: number[]; scalar: boolean; count: number };

/** A[rows, cols] with the given texts. */
export function sliceArray(rowText: string, colText: string): SliceResult {
  const r = parseAxis(rowText, ROWS);
  const c = parseAxis(colText, COLS);
  if (r.kind === 'error') return { ok: false, message: 'Rows: ' + r.message };
  if (c.kind === 'error') return { ok: false, message: 'Columns: ' + c.message };
  const ri = r.kind === 'int' ? [r.i] : r.idx;
  const ci = c.kind === 'int' ? [c.i] : c.idx;
  const sel = A.map((_, i) => A[0].map((__, j) => ri.includes(i) && ci.includes(j)));
  const values = ri.map((i) => ci.map((j) => A[i][j]));
  const shape: number[] = [];
  if (r.kind === 'slice') shape.push(ri.length);
  if (c.kind === 'slice') shape.push(ci.length);
  return { ok: true, sel, values, shape, scalar: shape.length === 0, count: ri.length * ci.length };
}

/** The NumPy way to print a shape: (), (3,), (2, 3). */
export function shapeText(shape: number[]): string {
  if (shape.length === 0) return '()';
  if (shape.length === 1) return `(${shape[0]},)`;
  return `(${shape.join(', ')})`;
}

/** NumPy-like text of a slice result, given its shape. */
export function sliceText(res: Extract<SliceResult, { ok: true }>): string {
  if (res.scalar) return String(res.values[0][0]);
  if (res.shape.length === 1) {
    const flat = res.values.flat();
    return '[' + flat.join(' ') + ']';
  }
  return arrayText(res.values);
}

// ---------- axis reductions ----------

export type Fn = 'sum' | 'mean' | 'max' | 'min' | 'argmax';
export const FNS: Fn[] = ['sum', 'mean', 'max', 'min', 'argmax'];
export type Axis = null | 0 | 1;

function reduceList(fn: Fn, xs: number[]): number {
  switch (fn) {
    case 'sum': return xs.reduce((a, b) => a + b, 0);
    case 'mean': return xs.reduce((a, b) => a + b, 0) / xs.length;
    case 'max': return Math.max(...xs);
    case 'min': return Math.min(...xs);
    case 'argmax': return xs.indexOf(Math.max(...xs));
  }
}

export type ReduceResult = {
  /** One list of cell positions per output value, in output order. */
  groups: [number, number][][];
  values: number[];
  shape: number[];
  /** For max, min, argmax: the cell that wins in each group. */
  winners: [number, number][];
  code: string;
};

export function reduceArray(fn: Fn, axis: Axis, keepdims: boolean): ReduceResult {
  const cells = (pred: (i: number, j: number) => boolean) => {
    const out: [number, number][] = [];
    A.forEach((row, i) => row.forEach((_, j) => { if (pred(i, j)) out.push([i, j]); }));
    return out;
  };
  let groups: [number, number][][];
  let shape: number[];
  if (axis === null) {
    groups = [cells(() => true)];
    shape = keepdims ? [1, 1] : [];
  } else if (axis === 0) {
    groups = A[0].map((_, j) => cells((_i, jj) => jj === j));
    shape = keepdims ? [1, COLS] : [COLS];
  } else {
    groups = A.map((_, i) => cells((ii) => ii === i));
    shape = keepdims ? [ROWS, 1] : [ROWS];
  }
  const values = groups.map((g) => {
    const xs = g.map(([i, j]) => A[i][j]);
    const v = reduceList(fn, xs);
    // argmax with no axis counts positions in the flattened array (row by row)
    if (fn === 'argmax' && axis === null) return g[v][0] * COLS + g[v][1];
    return v;
  });
  const winners: [number, number][] = [];
  if (fn === 'max' || fn === 'min' || fn === 'argmax') {
    for (const g of groups) {
      const xs = g.map(([i, j]) => A[i][j]);
      const target = fn === 'min' ? Math.min(...xs) : Math.max(...xs);
      winners.push(g[xs.indexOf(target)]);
    }
  }
  const args = [axis === null ? '' : `axis=${axis}`, keepdims ? 'keepdims=True' : ''].filter(Boolean).join(', ');
  return { groups, values, shape, winners, code: `A.${fn}(${args})` };
}

/** 2 decimals at most, no trailing zeros: 5.33, 4.5, 49. */
export function fmtNum(x: number): string {
  if (Number.isInteger(x)) return String(x);
  return String(Number(x.toFixed(2)));
}

/** NumPy-like text of a 2D array of numbers: right-aligned columns. */
export function arrayText(rows: number[][]): string {
  const strs = rows.map((r) => r.map(fmtNum));
  const w = Math.max(...strs.flat().map((s) => s.length));
  return '[' + strs.map((r, k) => (k ? ' ' : '') + '[' + r.map((s) => s.padStart(w)).join(' ') + ']').join('\n') + ']';
}

/** NumPy-like text of a reduction result. */
export function reduceText(res: ReduceResult): string {
  const f = res.values.map(fmtNum);
  if (res.shape.length === 0) return f[0];
  if (res.shape.length === 1) return '[' + f.join(' ') + ']';
  if (res.shape[0] === 1) return '[[' + f.join(' ') + ']]';
  return arrayText(res.values.map((v) => [v]));
}
