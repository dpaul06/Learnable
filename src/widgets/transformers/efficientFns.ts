// P7.13: attention patterns as T x T tables of allowed cells (row = query i, column = key j). Pure functions, no model.
// Definitions follow the lesson text: window (Longformer-style band), dilated window, strided and fixed patterns of the
// Sparse Transformer (Child et al., 2019), global tokens plus window (Longformer, BigBird) and BigBird's random keys.
import { mulberry32 } from '../probability/dice';

export type Pattern = 'full' | 'window' | 'dilated' | 'strided' | 'fixed' | 'global' | 'bigbird';

export interface Params {
  T: number;
  causal: boolean;
  /** window width: keys per row in the middle of the table (non-causal: 2*floor(w/2)+1) */
  w: number;
  /** gap between the keys of a dilated window */
  s: number;
  /** stride l of the strided and fixed patterns */
  l: number;
  /** global tokens: the first g positions */
  g: number;
  /** random keys per query (BigBird-like) */
  r: number;
  seed: number;
}

export const PATTERNS: { id: Pattern; label: string }[] = [
  { id: 'full', label: 'Full' },
  { id: 'window', label: 'Window' },
  { id: 'dilated', label: 'Dilated' },
  { id: 'strided', label: 'Strided' },
  { id: 'fixed', label: 'Fixed' },
  { id: 'global', label: 'Global + window' },
  { id: 'bigbird', label: 'Random + window + global' },
];

/** Which controls matter for a pattern. */
export function usesParam(p: Pattern, name: 'w' | 's' | 'l' | 'g' | 'r' | 'seed'): boolean {
  switch (name) {
    case 'w': return p === 'window' || p === 'dilated' || p === 'global' || p === 'bigbird';
    case 's': return p === 'dilated';
    case 'l': return p === 'strided' || p === 'fixed';
    case 'g': return p === 'global' || p === 'bigbird';
    case 'r':
    case 'seed': return p === 'bigbird';
  }
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

function windowCell(i: number, j: number, w: number, causal: boolean): boolean {
  return causal ? j <= i && j > i - w : Math.abs(i - j) <= Math.floor(w / 2);
}

function dilatedCell(i: number, j: number, w: number, s: number, causal: boolean): boolean {
  if (causal) {
    const k = i - j;
    return k >= 0 && k % s === 0 && k / s < w;
  }
  const k = Math.abs(i - j);
  return k % s === 0 && k / s <= Math.floor(w / 2);
}

/** The table of allowed cells, A[i][j] = true when query i may read key j. */
export function allowedMatrix(pattern: Pattern, p: Params): boolean[][] {
  const { T, causal } = p;
  const A: boolean[][] = Array.from({ length: T }, () => new Array<boolean>(T).fill(false));
  const rnd = mulberry32(p.seed * 7919 + 13);
  for (let i = 0; i < T; i++) {
    const hi = causal ? i : T - 1; // largest key index this query may read
    for (let j = 0; j <= hi; j++) {
      let ok = false;
      switch (pattern) {
        case 'full':
          ok = true;
          break;
        case 'window':
          ok = windowCell(i, j, p.w, causal);
          break;
        case 'dilated':
          ok = dilatedCell(i, j, p.w, p.s, causal);
          break;
        case 'strided':
          // A1: the l previous positions (and itself); A2: every l-th position. Non-causal: both sides.
          ok = (causal ? i - j <= p.l : Math.abs(i - j) <= p.l) || mod(i - j, p.l) === 0;
          break;
        case 'fixed':
          // A1: the same block of l positions; A2: the last position of every block (c = 1 summary cell).
          ok = Math.floor(j / p.l) === Math.floor(i / p.l) || mod(j, p.l) === p.l - 1;
          break;
        case 'global':
        case 'bigbird':
          ok = windowCell(i, j, p.w, causal) || j < p.g || (!causal && i < p.g);
          break;
      }
      A[i][j] = ok;
    }
    if (pattern === 'bigbird') {
      for (let n = 0; n < p.r; n++) A[i][Math.floor(rnd() * (hi + 1))] = true;
    }
  }
  return A;
}

export function countCells(A: boolean[][]): number {
  let n = 0;
  for (const row of A) for (const v of row) if (v) n++;
  return n;
}

/** Cells of the full table under the same causal setting. */
export function fullCells(T: number, causal: boolean): number {
  return causal ? (T * (T + 1)) / 2 : T * T;
}

export function rowCount(A: boolean[][], i: number): number {
  return A[i].filter(Boolean).length;
}

/**
 * Which tokens can influence query i after L layers: row i of the L-th boolean power of A, computed one layer at a
 * time as (reached set) x A. result[L-1][j] is true when token j is reached after L layers.
 */
export function reachByLayer(A: boolean[][], i: number, layers: number): boolean[][] {
  const T = A.length;
  const out: boolean[][] = [];
  let cur = new Array<boolean>(T).fill(false);
  cur[i] = true;
  for (let L = 0; L < layers; L++) {
    const next = new Array<boolean>(T).fill(false);
    for (let j = 0; j < T; j++) {
      if (!cur[j]) continue;
      const row = A[j];
      for (let k = 0; k < T; k++) if (row[k]) next[k] = true;
    }
    out.push(next);
    cur = next;
  }
  return out;
}

export function countTrue(v: boolean[]): number {
  let n = 0;
  for (const x of v) if (x) n++;
  return n;
}
