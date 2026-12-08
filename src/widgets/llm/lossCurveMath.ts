// P10.B2: helpers for the annotated loss-curve widget. All curves come from lossCurves.json, which holds the logged
// training runs of small character-level GPTs (the recipe of P7.11) on Shakespeare. Nothing here is made up.

export type EvalPoint = [number, number, number]; // step, train loss, validation loss (nats per character)
export type RunData = {
  label: string;
  steps: number;
  batch: number;
  peak: number;
  sched: 'cos' | 'const';
  warm: number;
  clip: number | null;
  d: number;
  L: number;
  p: number;
  params: number;
  eval: EvalPoint[];
  raw?: number[]; // loss of every step's own batch (dropout on when p > 0)
  gnorm?: number[]; // gradient norm before clipping, logged for the bad-batch runs
  corrupt?: [number, number]; // first step and number of steps whose targets were replaced by random characters
};
export type LossData = {
  meta: {
    V: number;
    lnV: number;
    ntrain: number;
    nval: number;
    baselines: { uniform: number; unigram: number; bigram: number; trigram: number };
    repeat: { ntrain: number; nval: number; positionsPerStep: number };
  };
  runs: Record<string, RunData>;
};


export const LN2 = Math.LN2;
export type RunKey = 'main' | 'lr' | 'batch' | 'repeat' | 'spike';
export const RUN_KEYS: RunKey[] = ['main', 'lr', 'batch', 'repeat', 'spike'];
export const RUN_LABEL: Record<RunKey, string> = {
  main: 'Main run',
  lr: 'Learning rate',
  batch: 'Batch size',
  repeat: 'Repeated text',
  spike: 'Bad batches (induced)',
};

/** Learning rate at a step, as in the logged runs: linear warm-up, then cosine to 10 % of the peak (or constant). */
export function lrAt(r: RunData, step: number): number {
  if (step < r.warm) return (r.peak * (step + 1)) / r.warm;
  if (r.sched === 'const') return r.peak;
  const prog = (step - r.warm) / Math.max(1, r.steps - r.warm);
  return r.peak * (0.1 + 0.9 * 0.5 * (1 + Math.cos(Math.PI * prog)));
}

/** Average of the last w values (fewer at the start). */
export function trailingMean(a: number[], w: number): number[] {
  const out: number[] = new Array(a.length);
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    s += a[i];
    if (i >= w) s -= a[i - w];
    out[i] = s / Math.min(i + 1, w);
  }
  return out;
}

/** Standard deviation of a batch's loss around its own trailing average, over steps [from, to). */
export function noiseSd(raw: number[], from: number, to: number, w = 50): number {
  const m = trailingMean(raw, w);
  let s = 0;
  let n = 0;
  for (let i = from; i < Math.min(to, raw.length); i++) {
    s += (raw[i] - m[i]) ** 2;
    n++;
  }
  return Math.sqrt(s / Math.max(1, n));
}

/** The logged point whose step is nearest to a step. */
export function nearestEval(r: RunData, step: number): EvalPoint {
  let best = r.eval[0];
  for (const e of r.eval) if (Math.abs(e[0] - step) < Math.abs(best[0] - step)) best = e;
  return best;
}
export const evalAt = (r: RunData, step: number): EvalPoint | undefined => r.eval.find((e) => e[0] === step);

export const perplexity = (nats: number) => Math.exp(nats);
export const bits = (nats: number) => nats / LN2;

/** The lowest validation loss and its step. */
export function bestVal(r: RunData): { step: number; loss: number } {
  let b = r.eval[0];
  for (const e of r.eval) if (e[2] < b[2]) b = e;
  return { step: b[0], loss: b[2] };
}
/** The largest step-to-step rise in the smoothed batch loss (a spike detector for the plain eye): step and size. */
export function biggestJump(raw: number[], w = 10): { step: number; from: number; to: number } {
  const m = trailingMean(raw, w);
  let best = { step: 0, from: m[0], to: m[0] };
  for (let i = w; i < m.length; i++) {
    if (m[i] - m[i - w] > best.to - best.from) best = { step: i, from: m[i - w], to: m[i] };
  }
  return best;
}
