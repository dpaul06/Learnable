// P12.5: helpers shared by the two drift widgets and the spec. All statistics are precomputed in scripts/p12-5-drift.py.
export type Row = { w: number; mean: number; shift: number; psi: number; ks: number; p: number; hist: number[] };

/** A weekly alert fires when PSI is at least the threshold; with `twice` it needs this week and the week before. */
export function alertWeeks(rows: Row[], thr: number, twice: boolean): boolean[] {
  const raw = rows.map((r) => r.psi >= thr);
  return raw.map((v, i) => (twice ? v && i > 0 && raw[i - 1] : v));
}
export const firstAlert = (a: boolean[]) => { const i = a.indexOf(true); return i < 0 ? null : i + 1; };
export const fmtP = (p: number) => (p < 1e-4 ? '< 0.0001' : p.toFixed(4));
export const fmtPsi = (v: number) => v.toFixed(3);
