// P12.3: logic for the tracking lab. All numbers come from trackingLabData.json, written by
// scripts/p12-3-tracking-lab.py (a made-up two-moons set, a tiny NumPy network, five learning rates, ten seeds).
import data from './trackingLabData.json' with { type: 'json' };

export type Setting = { id: string; lr: number };
export const SETTINGS: Setting[] = data.settings;
export const SEEDS: number[] = data.seeds;
export const VAL: number[][] = data.val; // VAL[setting][seed]
export const TEST: number[][] = data.test;
export const SUMMARY = data.summary;
export const META = data.meta;
export const BEST_ALL = data.best_all;
export const RECORD = data.record;

export const fmt = (x: number, d = 3) => x.toFixed(d).replace(/^-/, '\u2212');

/** Settings that have the top validation accuracy when only this seed is run (ties are all listed). */
export function winnersFor(seed: number): string[] {
  const col = SETTINGS.map((_, k) => VAL[k][seed]);
  const top = Math.max(...col);
  return SETTINGS.filter((_, k) => col[k] === top).map((s) => s.id);
}

/** For every setting, in how many of the ten seeds it is (one of) the top. */
export function winCounts(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of SETTINGS) out[s.id] = 0;
  for (const sd of SEEDS) for (const id of winnersFor(sd)) out[id]++;
  return out;
}

/** Setting with the best mean over all seeds. */
export function bestByMean(): string {
  let best = 0;
  SUMMARY.forEach((s, k) => { if (s.mean > SUMMARY[best].mean) best = k; });
  return SETTINGS[best].id;
}

export const FIELDS = ['config', 'code', 'data', 'seed', 'env', 'metrics'] as const;
export type Field = (typeof FIELDS)[number];
export const FIELD_NAMES: Record<Field, string> = {
  config: 'Configuration', code: 'Code version', data: 'Data version', seed: 'Seed', env: 'Environment', metrics: 'Metrics',
};
export const FIELD_RECORDED: Record<Field, string> = {
  config: 'learning rate 0.3, 8 hidden units, 30 epochs, batch size 32',
  code: 'commit abc1234 (initial weights of scale 0.5)',
  data: 'snapshot v1 (150 training rows, 150 validation rows)',
  seed: 'seed 0',
  env: 'NumPy, 64-bit floats',
  metrics: 'validation accuracy 0.827',
};
export const FIELD_GUESS: Record<Field, string> = {
  config: 'you try the default learning rate 0.1 instead of 0.3',
  code: 'you run today\u2019s code, where the initial weights have scale 1.0',
  data: 'you load the newer snapshot, in which 15 of the 150 training labels were corrected',
  seed: 'you try seed 5 instead of seed 0',
  env: 'you run in 32-bit floats instead of 64-bit',
  metrics: 'no number to compare with',
};

export type Verdict = { kind: 'exact' | 'bits' | 'same' | 'moved' | 'blind'; val: number; maxdiff: number; delta: number; text: string };

/** What happens when the ticked fields are lost and each is replaced by a plausible guess. */
export function rerun(lost: Record<Field, boolean>): Verdict {
  const key = (['config', 'code', 'data', 'seed', 'env'] as const).map((f) => (lost[f] ? '1' : '0')).join('');
  const r = (RECORD.rerun as Record<string, { val: number; maxdiff: number }>)[key];
  const delta = r.val - RECORD.val;
  if (lost.metrics) {
    return { kind: 'blind', val: r.val, maxdiff: r.maxdiff, delta, text: key === '00000' ? 'The re-run is identical, but there is no recorded number to check it against, so nobody can tell.' : `The re-run scores ${fmt(r.val)}, but without the recorded number nobody can tell whether it matches.` };
  }
  if (r.maxdiff === 0) return { kind: 'exact', val: r.val, maxdiff: 0, delta: 0, text: 'Identical: every weight matches bit for bit.' };
  if (r.val === RECORD.val && r.maxdiff < 1e-5) return { kind: 'bits', val: r.val, maxdiff: r.maxdiff, delta: 0, text: 'The score matches, but the weights differ in the seventh decimal. The run is close, not bit-for-bit the same.' };
  if (r.val === RECORD.val) return { kind: 'same', val: r.val, maxdiff: r.maxdiff, delta: 0, text: 'The score matches by luck: the model is a different one (its weights differ).' };
  return { kind: 'moved', val: r.val, maxdiff: r.maxdiff, delta, text: `The score moved from ${fmt(RECORD.val)} to ${fmt(r.val)}.` };
}
