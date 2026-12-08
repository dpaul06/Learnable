// P9.7: tabular REINFORCE with a learned baseline (S&B 13.4) and one-step actor-critic (S&B 13.5) on the shared gridworld of P9.1.
// Kept apart from the Svelte file so tests can compare it with the NumPy reference (tests/data/P9.7-reference.py).
//
// Policy: softmax over a 16 x 4 table of preferences (zeros at the start), critic: a table v(s) (zeros). Random numbers: one policy number per step
// (inverse cdf: the first action whose cumulative probability exceeds u), one environment number per step (the slip draw). Seeds: environment
// mulberry32(2 seed - 1), policy mulberry32(2 seed). An episode stops at a terminal state or after `limit` steps.
//   actor-critic (per step, after seeing S', R):  delta = R + gamma v(S') - v(S)  (v(terminal) = 0; a cut-off at the limit still bootstraps);
//      v(S) += alphaW delta;  theta(S, .) += alphaTheta I delta (e_A - pi(.|S));  I *= gamma.
//   REINFORCE with baseline (per episode, then t = 0..T-1 in order):  G_t = R_{t+1} + gamma G_{t+1};  delta = G_t - v(S_t);
//      v(S_t) += alphaW delta;  theta(S_t, .) += alphaTheta gamma^t delta (e_A - pi(.|S_t)).
// The per-episode quantity recorded is the discounted return G_0 of the episode.
import { START, isTerminal, step, mulberry32, N_STATES } from './gridworld';
import { optimalQ, stateValues } from './qlearnFns';

export type AcAlgo = 'reinforce' | 'ac';
export type AcParams = { alphaTheta: number; alphaW: number; gamma: number; slip: number; limit: number };
export const AC_DEFAULTS: AcParams = { alphaTheta: 0.5, alphaW: 0.1, gamma: 0.9, slip: 0.2, limit: 100 };
export const AC_EPISODES = 300;

export function softmax(h: ArrayLike<number>, off: number): number[] {
  let m = -Infinity;
  for (let k = 0; k < 4; k++) m = Math.max(m, h[off + k]);
  const e = [0, 1, 2, 3].map((k) => Math.exp(h[off + k] - m));
  const z = e[0] + e[1] + e[2] + e[3];
  return e.map((x) => x / z);
}

/** One run; returns the discounted return of every episode. */
export function runAc(algo: AcAlgo, seed: number, p: AcParams, episodes = AC_EPISODES): number[] {
  const env = mulberry32(2 * seed - 1);
  const pol = mulberry32(2 * seed);
  const cfg = { slip: p.slip, stepReward: 0 };
  const th = new Float64Array(N_STATES * 4);
  const v = new Float64Array(N_STATES);
  const rets: number[] = [];
  for (let ep = 0; ep < episodes; ep++) {
    let s = START;
    let I = 1;
    const S: number[] = [], A: number[] = [], R: number[] = [];
    for (let t = 0; t < p.limit; t++) {
      const pr = softmax(th, s * 4);
      const u = pol();
      let a = 3, c = 0;
      for (let k = 0; k < 4; k++) { c += pr[k]; if (u < c) { a = k; break; } }
      const res = step(s, a, cfg, env());
      S.push(s); A.push(a); R.push(res.reward);
      if (algo === 'ac') {
        const d = res.reward + (res.done ? 0 : p.gamma * v[res.next]) - v[s];
        v[s] += p.alphaW * d;
        for (let k = 0; k < 4; k++) th[s * 4 + k] += p.alphaTheta * I * d * ((k === a ? 1 : 0) - pr[k]);
        I *= p.gamma;
      }
      s = res.next;
      if (isTerminal(s)) break;
    }
    if (algo === 'reinforce') {
      const G = new Array<number>(R.length);
      let g = 0;
      for (let t = R.length - 1; t >= 0; t--) { g = R[t] + p.gamma * g; G[t] = g; }
      for (let t = 0; t < R.length; t++) {
        const st = S[t];
        const d = G[t] - v[st];
        v[st] += p.alphaW * d;
        const pr = softmax(th, st * 4);
        for (let k = 0; k < 4; k++) th[st * 4 + k] += p.alphaTheta * Math.pow(p.gamma, t) * d * ((k === A[t] ? 1 : 0) - pr[k]);
      }
    }
    let g0 = 0;
    for (let t = R.length - 1; t >= 0; t--) g0 = R[t] + p.gamma * g0;
    rets.push(g0);
  }
  return rets;
}

/** Moving average (window w) of a series; the first entries average what is available. */
export function movingAverage(x: number[], w: number): number[] {
  const out: number[] = [];
  let sum = 0;
  for (let i = 0; i < x.length; i++) {
    sum += x[i];
    if (i >= w) sum -= x[i - w];
    out.push(sum / Math.min(w, i + 1));
  }
  return out;
}

export const vStarStart = (slip: number, gamma: number) => stateValues(optimalQ(slip, gamma))[START];
