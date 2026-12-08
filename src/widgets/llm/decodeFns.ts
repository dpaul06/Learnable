// P10.A5: the decoding pipeline for the "Decoding sliders" widget, kept apart from the Svelte file so tests can check it.
// The data are the real next-token logits of GPT-2 small (124M, MIT licence) after three prompts, rounded to 0.01.
// The 12 most likely tokens are stored by name; all other tokens are stored as (logit, count) pairs.
import raw from './decodeGpt2.json' with { type: 'json' };

export type Named = [string, number, number]; // text, logit, token id
export type PromptData = { key: string; prompt: string; named: Named[]; rest: [number, number][] };
export const VOCAB: number = raw.vocab;
export const PROMPTS: PromptData[] = raw.prompts as PromptData[];

export type Opts = {
  T: number; // temperature; 0 means greedy
  k: number; // top-k; 0 means off
  p: number; // top-p; 1 means off
  minp: number; // min-p; 0 means off
  theta: number; // repetition penalty; 1 means off
  seen: number[]; // indices (into `named`) of tokens already in the text
};
export const DEFAULTS: Opts = { T: 1, k: 0, p: 1, minp: 0, theta: 1, seen: [] };

export type Result = {
  /** final probability of each named token */
  named: number[];
  /** final probability of all other tokens together */
  other: number;
  /** probability of each named token at this temperature before any cutting (after the repetition penalty) */
  namedUncut: number[];
  /** number of tokens with a probability above 0 */
  kept: number;
  /** entropy of the final distribution, in bits */
  bits: number;
  /** probability, before cutting, of the tokens that survive the cutting */
  keptMass: number;
  /** final probabilities of all tokens, best first, and their labels (index into `named`, or -1) */
  pm: Float64Array;
  labels: Int16Array;
};

/** HF transformers' rule: divide a positive logit by theta, multiply a negative one by theta. */
export const penalise = (z: number, theta: number) => (z < 0 ? z * theta : z / theta);

export function run(pr: PromptData, o: Opts): Result {
  const nn = pr.named.length;
  // groups: [logit, count, label]
  const g: [number, number, number][] = [];
  pr.named.forEach(([, lg], i) => g.push([o.seen.includes(i) && o.theta !== 1 ? penalise(lg, o.theta) : lg, 1, i]));
  for (const [v, c] of pr.rest) g.push([v, c, -1]);
  // best first; ties: named tokens first, in their original order
  g.sort((a, b) => b[0] - a[0] || (a[2] < 0 ? 1 : 0) - (b[2] < 0 ? 1 : 0) || a[2] - b[2]);
  const n = VOCAB;
  const z = new Float64Array(n);
  const labels = new Int16Array(n);
  let at = 0;
  for (const [v, c, lab] of g) for (let j = 0; j < c; j++, at++) { z[at] = v; labels[at] = lab; }

  const pm = new Float64Array(n);
  const named = new Array<number>(nn).fill(0);
  const namedUncut = new Array<number>(nn).fill(0);
  let keptMass = 1;
  if (o.T === 0) {
    pm[0] = 1;
    keptMass = 0;
  } else {
    const inv = 1 / o.T;
    const m0 = z[0] * inv;
    // probabilities at this temperature, before cutting
    const e = new Float64Array(n);
    let sum = 0;
    for (let i = 0; i < n; i++) { e[i] = Math.exp(z[i] * inv - m0); sum += e[i]; }
    for (let i = 0; i < n; i++) if (labels[i] >= 0) namedUncut[labels[i]] = e[i] / sum;
    let limit = o.k > 0 && o.k < n ? o.k : n; // number of leading tokens kept
    if (o.p < 1) {
      let s2 = 0;
      for (let i = 0; i < limit; i++) s2 += e[i];
      let cum = 0, m = limit;
      for (let i = 0; i < limit; i++) {
        cum += e[i] / s2;
        if (cum >= o.p - 1e-12) { m = i + 1; break; }
      }
      limit = m;
    }
    if (o.minp > 0) {
      // the best token is first, so the threshold is minp times its probability (the ratio does not depend on the normaliser)
      const thr = o.minp * e[0] - 1e-15 * e[0];
      let m = 0;
      while (m < limit && e[m] >= thr) m++;
      limit = Math.max(m, 1);
    }
    let s3 = 0;
    for (let i = 0; i < limit; i++) s3 += e[i];
    for (let i = 0; i < limit; i++) pm[i] = e[i] / s3;
    keptMass = s3 / sum;
  }
  let other = 0;
  let h = 0;
  let kept = 0;
  for (let i = 0; i < n; i++) {
    const q = pm[i];
    if (q > 0) { kept++; h -= q * Math.log2(q); }
    if (labels[i] >= 0) named[labels[i]] = q;
    else other += q;
  }
  if (h < 0) h = 0;
  return { named, other, namedUncut, kept, bits: h, keptMass: o.T === 0 ? 1 : keptMass, pm, labels };
}

/** Draw one token with the uniform number u in [0,1): returns its rank (0 is the best) in the final distribution. */
export function draw(r: Result, u: number): number {
  let cum = 0;
  let last = 0;
  for (let i = 0; i < r.pm.length; i++) {
    if (r.pm[i] > 0) {
      cum += r.pm[i];
      last = i;
      if (u < cum) return i;
    }
  }
  return last;
}

export const fmtP = (p: number) => (p === 0 ? '0' : p >= 0.9995 ? '100%' : p < 0.0005 ? '<0.05%' : `${(p * 100).toFixed(1)}%`);
/** a token with its leading space made visible */
export const showTok = (t: string) => t.replace(/^ /, '␣');
