// P10.G5: helpers for the sparse-autoencoder toy widget. Results are precomputed (scripts/p10-g5/sae_grid.py, sae_toy.py).
import data from './saeToy.json';

export type Cell = { al: number; d: number; lam: number; dec: number[][]; mse: number; l0: number; dead: number; rec: number };
export const SIZES = [2, 5, 10];
export const LAMS: number[] = [0, 0.03, 0.1, 0.2, 0.3, 0.5, 1];
export const TRUE_W: number[][] = data.W; // 2 x 5, the feature directions of the toy model (all of length 1.1)
export const POINTS: number[][] = data.points; // 300 hidden vectors with at least one active feature
export function cell(d: number, lam: number): Cell {
  return (data.cells as Cell[]).find((c) => c.d === d && Math.abs(c.lam - lam) < 1e-9)!;
}
// Latents of the autoencoder are columns of the decoder: dec is stored as d rows of 2 numbers.
export const pct = (x: number) => (100 * x).toFixed(1);
export const f2 = (x: number) => x.toFixed(2);
export const unit = (v: number[]): number[] => { const L = Math.hypot(v[0], v[1]) || 1; return [v[0] / L, v[1] / L]; };
