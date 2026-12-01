// P1.E5: helpers for the "entropies of two variables" widget. A joint table of two yes/no variables X and Y has four cells,
// in the order [x0y0, x0y1, x1y0, x1y1], and they add to 1. Everything is in bits (log base 2); a cell with p = 0 adds 0
// (the convention 0 * log 0 = 0).

export const EPS = 1e-9;
export type Cells = [number, number, number, number];

const term = (p: number) => (p <= EPS ? 0 : -p * Math.log2(p));
const snap0 = (v: number) => (Math.abs(v) < 1e-12 ? 0 : v);

export interface Stats {
  px: [number, number];
  py: [number, number];
  HX: number;
  HY: number;
  HXY: number;
  /** H(X | Y) = H(X, Y) - H(Y) and H(Y | X) = H(X, Y) - H(X): the uncertainty left after seeing the other variable. */
  HXgY: number;
  HYgX: number;
  /** Mutual information, computed as the KL divergence from the product of the marginals to the joint. */
  I: number;
  /** Cell by cell: p log2 (p / (px py)), the terms of that KL divergence. */
  terms: Cells;
}

export function stats(c: Cells): Stats {
  const px: [number, number] = [c[0] + c[1], c[2] + c[3]];
  const py: [number, number] = [c[0] + c[2], c[1] + c[3]];
  const HX = px.reduce((s, v) => s + term(v), 0);
  const HY = py.reduce((s, v) => s + term(v), 0);
  const HXY = c.reduce((s, v) => s + term(v), 0);
  const marg = [px[0] * py[0], px[0] * py[1], px[1] * py[0], px[1] * py[1]];
  const terms = c.map((v, i) => (v <= EPS || marg[i] <= EPS ? 0 : v * Math.log2(v / marg[i]))) as Cells;
  const I = snap0(Math.max(0, terms.reduce((s, v) => s + v, 0)));
  return { px, py, HX, HY, HXY, HXgY: snap0(Math.max(0, HXY - HY)), HYgX: snap0(Math.max(0, HXY - HX)), I, terms };
}

/** Set one cell to h; the other three keep their ratios and share what is left (so the cells always add to 1). */
export function setCell(c: Cells, i: number, h: number): Cells {
  const hh = Math.min(1, Math.max(0, h));
  const others = c.reduce((s, v, j) => (j === i ? s : s + v), 0);
  const out = c.map((v, j) => (j === i ? hh : others > EPS ? (v * (1 - hh)) / others : (1 - hh) / 3));
  return out.map((v) => (v < EPS ? 0 : v)) as Cells;
}

/** A fair coin X and a copy Y that is flipped with probability f. */
export const noisyCopy = (f: number): Cells => [(1 - f) / 2, f / 2, f / 2, (1 - f) / 2];

export const PRESETS: { key: string; name: string; cells: Cells }[] = [
  { key: 'independent', name: 'Independent', cells: [0.45, 0.05, 0.45, 0.05] },
  { key: 'copy', name: 'Exact copy', cells: [0.5, 0, 0, 0.5] },
  { key: 'noisy', name: 'Noisy copy', cells: noisyCopy(0.1) },
  { key: 'machine', name: 'Stress test', cells: [0.9, 0, 0.05, 0.05] },
];

export const sameCells = (a: Cells, b: Cells) => a.every((v, i) => Math.abs(v - b[i]) < 1e-6);

/** Round for display: three decimals, "0" for an exact zero. */
export function fmtB(x: number): string {
  if (Math.abs(x) < 1e-9) return '0';
  return String(+x.toFixed(3));
}
