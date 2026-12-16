// P10.G3: helpers for the pronoun demo. Probabilities come from biasPronouns.json (scripts/p10-g3/measure_pronouns.py).
import data from './biasPronouns.json';

export type Probs = number[][]; // one row per template: [he, she, they]
export interface Model { id: string; label: string; probs: Record<string, Probs> }
export const MODELS: Model[] = data.models as Model[];
export const TEMPLATES: string[] = data.templates;
export const OCCUPATIONS: string[] = data.occupations;
export const CONTROLS: string[] = data.controls;

// Share of "he" among "he" and "she" for each template.
export const shares = (m: Model, w: string): number[] => m.probs[w].map((r) => r[0] / (r[0] + r[1]));
const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
export const meanShare = (m: Model, w: string) => mean(shares(m, w));
export const rangeShare = (m: Model, w: string): [number, number] => {
  const s = shares(m, w);
  return [Math.min(...s), Math.max(...s)];
};
export const meanThey = (m: Model, w: string) => mean(m.probs[w].map((r) => r[2]));

// Occupations ordered by their mean he-share averaged over all four models, so the order does not change with the model.
export const ORDER: string[] = [...OCCUPATIONS].sort(
  (a, b) => mean(MODELS.map((m) => meanShare(m, b))) - mean(MODELS.map((m) => meanShare(m, a))) || a.localeCompare(b)
).reverse();

export function summary(m: Model) {
  const base = mean(CONTROLS.map((w) => meanShare(m, w)));
  const occ = OCCUPATIONS.map((w) => meanShare(m, w));
  const theyCtl = mean(CONTROLS.map((w) => meanThey(m, w)));
  const theyOcc = mean(OCCUPATIONS.map((w) => meanThey(m, w)));
  const gap = mean(shares(m, 'engineer').map((x, i) => x - shares(m, 'nurse')[i]));
  return { base, occMean: mean(occ), lo: Math.min(...occ), hi: Math.max(...occ), gap, theyCtl, theyOcc };
}
export const f2 = (x: number) => x.toFixed(2);
export const pct = (x: number) => (100 * x).toFixed(1);
