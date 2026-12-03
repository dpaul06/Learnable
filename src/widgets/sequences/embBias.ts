// Helpers for the P6.4 bias widget: scores of the job words along a gender direction, and what removing that direction does.
import { GROUPS, INDEX, GENDER_PAIRS, row, cosine, removeDirection, type Hit } from './embFns';

export const JOBS: string[] = GROUPS.find((g) => g.key === 'jobs')!.words;
export const JOB_IDS: number[] = JOBS.map((w) => INDEX.get(w)!);
export const PAIR_SETS: Record<string, [string, string][]> = { eight: GENDER_PAIRS, one: [['he', 'she']] };

/** Vectors of the job words, optionally with the direction g removed from each one. */
export function jobVectors(g: ArrayLike<number>, remove: boolean): Float64Array[] {
  return JOB_IDS.map((i) => (remove ? removeDirection(row(i), g) : Float64Array.from(row(i))));
}
/** The k nearest other jobs (by cosine) of job number r, as indices into JOBS. */
export function jobNearest(vecs: Float64Array[], r: number, k = 5): Hit[] {
  const hits: Hit[] = [];
  for (let j = 0; j < vecs.length; j++) if (j !== r) hits.push({ id: j, cos: cosine(vecs[r], vecs[j]) });
  hits.sort((a, b) => b.cos - a.cos || a.id - b.id);
  return hits.slice(0, k);
}
/** Pearson correlation between each job's score and the average ORIGINAL score of its k nearest jobs in the given space. */
export function neighbourBiasCorr(scores: number[], vecs: Float64Array[], k = 5): number {
  const n = scores.length;
  const nb = scores.map((_, r) => jobNearest(vecs, r, k).reduce((s, h) => s + scores[h.id], 0) / k);
  const ma = scores.reduce((s, x) => s + x, 0) / n, mb = nb.reduce((s, x) => s + x, 0) / n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { sab += (scores[i] - ma) * (nb[i] - mb); saa += (scores[i] - ma) ** 2; sbb += (nb[i] - mb) ** 2; }
  return sab / Math.sqrt(saa * sbb);
}
