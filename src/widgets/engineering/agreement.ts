// P12.2: percent agreement and Cohen's kappa for two annotators and two labels (a 2 x 2 table of counts).
export type Table = { a: number; b: number; c: number; d: number };
// a: both say yes, b: annotator 1 yes and annotator 2 no, c: annotator 1 no and annotator 2 yes, d: both say no.

export const total = (t: Table) => t.a + t.b + t.c + t.d;
export const observed = (t: Table) => (t.a + t.d) / total(t);
export const yes1 = (t: Table) => (t.a + t.b) / total(t);
export const yes2 = (t: Table) => (t.a + t.c) / total(t);
/** Agreement expected if each annotator kept their own rate of "yes" but answered independently of the other. */
export const expected = (t: Table) => yes1(t) * yes2(t) + (1 - yes1(t)) * (1 - yes2(t));
/** Cohen's kappa = (p_o - p_e) / (1 - p_e); null when p_e = 1 (both always give the same single label). */
export function kappa(t: Table): number | null {
  const pe = expected(t);
  if (1 - pe < 1e-12) return null;
  return (observed(t) - pe) / (1 - pe);
}

export const PRESETS: { id: string; label: string; note: string; t: Table }[] = [
  { id: 'balanced', label: 'Balanced labels', note: 'Both labels are common.', t: { a: 40, b: 10, c: 10, d: 40 } },
  { id: 'rare', label: 'Rare label', note: 'Both say "no" almost always.', t: { a: 0, b: 3, c: 2, d: 95 } },
  { id: 'draft', label: 'Draft guideline', note: 'Round 1 of a made-up pilot.', t: { a: 25, b: 15, c: 20, d: 40 } },
  { id: 'revised', label: 'Revised guideline', note: 'Round 2, after adding an edge-case rule.', t: { a: 32, b: 8, c: 7, d: 53 } },
];
