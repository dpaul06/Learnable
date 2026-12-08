// P9.11: the toy "language model" of the KL widget. Vocabulary {ok, good, great, wow}; a response is two tokens.
// The reference policy is a hand-made table. The policy being trained is the reference plus one adjustable bias per position
// (8 numbers: pi(. | context, position t) = softmax(log pi_ref(. | context) + delta_t)), so learning in one context carries over to
// the others, as shared weights do in a neural network. The reward model scores a response by the sum of the token scores U (it
// over-rewards "wow"); the hand-made "true quality" is the sum of Q. Training is REINFORCE with a batch-mean baseline and a per-token
// KL penalty: the reward of token t is -beta log(pi/pi_ref), and the last token also gets the reward-model score. No discounting.
// tests/data/P9.11-reference.py is the same computation in plain Python floats; tests/P9.11.spec.ts compares the two.
import { mulberry32 } from '../probability/dice';

export const TOKENS = ['ok', 'good', 'great', 'wow'] as const;
export const REF0 = [0.4, 0.35, 0.2, 0.05];
export const REF1 = [
  [0.45, 0.35, 0.15, 0.05],
  [0.3, 0.4, 0.25, 0.05],
  [0.25, 0.35, 0.3, 0.1],
  [0.35, 0.3, 0.25, 0.1],
];
export const U = [0, 1, 2, 2.5];
export const Q = [0, 1, 2, -2];
export const LR = 1.0;
export const BATCH = 32;
export const BETAS = [0, 0.1, 0.2, 0.5, 1, 2, 5];
export const MAX_STEPS = 600;

export const reward = (a: number, b: number) => U[a] + U[b];
export const truth = (a: number, b: number) => Q[a] + Q[b];

export function softmax(l: number[]): number[] {
  const m = Math.max(...l);
  const e = l.map((x) => Math.exp(x - m));
  let s = 0;
  for (const x of e) s += x;
  return e.map((x) => x / s);
}

const LOG0 = REF0.map(Math.log);
const LOG1 = REF1.map((r) => r.map(Math.log));

export function policy(d0: number[], d1: number[]) {
  const p0 = softmax(LOG0.map((x, i) => x + d0[i]));
  const p1 = LOG1.map((row) => softmax(row.map((x, i) => x + d1[i])));
  return { p0, p1 };
}

export const joint = (p0: number[], p1: number[][]): number[][] => p0.map((p, a) => p1[a].map((q) => p * q));
export const J_REF = joint(REF0, REF1);

export type Metrics = { reward: number; truth: number; kl: number; entropy: number; ww: number; objective: number };

export function metrics(P: number[][], beta: number): Metrics {
  let er = 0, et = 0, kl = 0, h = 0;
  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 4; b++) {
      const p = P[a][b];
      er += p * reward(a, b);
      et += p * truth(a, b);
      if (p > 0) {
        kl += p * Math.log(p / J_REF[a][b]);
        h -= p * Math.log(p);
      }
    }
  }
  return { reward: er, truth: et, kl, entropy: h, ww: P[3][3], objective: er - beta * kl };
}

/** The best policy for the penalised objective: pi*(y) proportional to pi_ref(y) exp(r(y)/beta). Needs beta > 0. */
export function closedForm(beta: number): number[][] {
  let rmax = -Infinity;
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) rmax = Math.max(rmax, reward(a, b));
  const w = J_REF.map((row, a) => row.map((p, b) => p * Math.exp((reward(a, b) - rmax) / beta)));
  let z = 0;
  for (const r of w) for (const x of r) z += x;
  return w.map((r) => r.map((x) => x / z));
}

function sample(rng: () => number, p: number[]): number {
  const u = rng();
  let c = 0;
  for (let i = 0; i < 3; i++) {
    c += p[i];
    if (u < c) return i;
  }
  return 3;
}

export class Trainer {
  beta: number;
  d0 = [0, 0, 0, 0];
  d1 = [0, 0, 0, 0];
  stepNo = 0;
  private rng: () => number;
  constructor(beta: number, seed: number) {
    this.beta = beta;
    this.rng = mulberry32(seed);
  }

  step(): void {
    const beta = this.beta;
    const { p0, p1 } = policy(this.d0, this.d1);
    const S: [number, number][] = [];
    for (let i = 0; i < BATCH; i++) {
      const a = sample(this.rng, p0);
      const b = sample(this.rng, p1[a]);
      S.push([a, b]);
    }
    const G0: number[] = [];
    const G1: number[] = [];
    for (const [a, b] of S) {
      const k0 = Math.log(p0[a] / REF0[a]);
      const k1 = Math.log(p1[a][b] / REF1[a][b]);
      const g1 = reward(a, b) - beta * k1;
      G1.push(g1);
      G0.push(g1 - beta * k0);
    }
    let s0 = 0, s1 = 0;
    for (let i = 0; i < BATCH; i++) { s0 += G0[i]; s1 += G1[i]; }
    const b0 = s0 / BATCH;
    const b1 = s1 / BATCH;
    const g0v = [0, 0, 0, 0];
    const g1v = [0, 0, 0, 0];
    S.forEach(([a, b], n) => {
      for (let i = 0; i < 4; i++) {
        g0v[i] += (G0[n] - b0) * ((i === a ? 1 : 0) - p0[i]);
        g1v[i] += (G1[n] - b1) * ((i === b ? 1 : 0) - p1[a][i]);
      }
    });
    for (let i = 0; i < 4; i++) {
      this.d0[i] += (LR * g0v[i]) / BATCH;
      this.d1[i] += (LR * g1v[i]) / BATCH;
    }
    this.stepNo += 1;
  }

  probs(): number[][] {
    const { p0, p1 } = policy(this.d0, this.d1);
    return joint(p0, p1);
  }

  metrics(): Metrics {
    return metrics(this.probs(), this.beta);
  }
}
