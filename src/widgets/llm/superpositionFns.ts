// P10.G5: helpers for the superposition toy-model widget. All trained numbers are precomputed (scripts/p10-g5/toy.py, grid.py)
// and stored in superpositionToy.json; nothing here trains anything.
import data from './superpositionToy.json';

export type Mode = 'decay' | 'equal';
export type Row = { S: number; W: number[][]; b: number[]; loss: number; top2: number };
export type Feat = { i: number; imp: number; len: number; angle: number; x: number; y: number; status: 'kept' | 'partial' | 'dropped' };

export const MODES: Mode[] = ['decay', 'equal'];
export const SPARSITIES: number[] = (data.modes.decay.rows as Row[]).map((r) => r.S);
export const N_FEATURES = data.n;

export function rowAt(mode: Mode, si: number): Row {
  return (data.modes[mode].rows as Row[])[si];
}
export function importance(mode: Mode): number[] {
  return data.modes[mode].imp;
}
// A feature counts as kept when its direction has length of at least 0.5, dropped below 0.2, partial in between.
export function features(mode: Mode, si: number): Feat[] {
  const r = rowAt(mode, si);
  const imp = importance(mode);
  return r.W[0].map((_, i) => {
    const x = r.W[0][i];
    const y = r.W[1][i];
    const len = Math.hypot(x, y);
    const angle = len < 0.2 ? NaN : (Math.atan2(y, x) * 180) / Math.PI;
    return { i, imp: imp[i], len, angle, x, y, status: len >= 0.5 ? 'kept' : len >= 0.2 ? 'partial' : 'dropped' };
  });
}
export function keptCount(f: Feat[]): number {
  return f.filter((a) => a.status === 'kept').length;
}
// Pairs of kept features whose directions are within 6 degrees of opposite.
export function antipodalPairs(f: Feat[]): number {
  const k = f.filter((a) => a.status === 'kept');
  let n = 0;
  for (let a = 0; a < k.length; a++)
    for (let b = a + 1; b < k.length; b++) {
      let d = Math.abs(k[a].angle - k[b].angle) % 360;
      if (d > 180) d = 360 - d;
      if (d > 174) n++;
    }
  return n;
}
// Smallest angle (degrees) between two kept directions.
export function minGap(f: Feat[]): number {
  const k = f.filter((a) => a.status === 'kept');
  let m = 180;
  for (let a = 0; a < k.length; a++)
    for (let b = a + 1; b < k.length; b++) {
      let d = Math.abs(k[a].angle - k[b].angle) % 360;
      if (d > 180) d = 360 - d;
      m = Math.min(m, d);
    }
  return m;
}
export function describe(f: Feat[]): string {
  const k = keptCount(f);
  const p = antipodalPairs(f);
  const g = minGap(f);
  if (k <= 2) return k === 0 ? 'No feature is kept.' : `${k} features, each on its own axis: the dense answer.`;
  if (k === 5 && p === 0) return 'All five features share the plane. No two are exactly opposite; the closest are ' + Math.round(g) + ' degrees apart.';
  return `${p} pair${p === 1 ? '' : 's'} of features point in exactly opposite directions; the closest two non-opposite directions are ${Math.round(g)} degrees apart.`;
}
export const f3 = (x: number) => x.toFixed(3);
export const f2 = (x: number) => x.toFixed(2);
