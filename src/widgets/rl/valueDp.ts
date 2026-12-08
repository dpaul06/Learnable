// P9.3: dynamic programming on the shared gridworld (gridworld.ts is imported, not copied).
// v_{k+1}(s) = sum_a pi(a|s) sum_{s',r} p(s',r|s,a) [r + gamma v_k(s')]   (S&B Eq. 4.5, one sweep with two arrays)
// v_{k+1}(s) = max_a   sum_{s',r} p(s',r|s,a) [r + gamma v_k(s')]         (S&B Eq. 4.10, value iteration)
// Terminal cells (and the wall) keep the value 0. There is no 100-step limit here: DP gives the infinite-horizon values.
import { N_STATES, PLAN, dynamics, isTerminal, isWall, rowOf, colOf, START, type Config, type Outcome } from './gridworld';

export type Model = { cfg: Config; out: Outcome[][][] };
export type PolicyKind = 'random' | 'arrows' | 'optimal';

export function buildModel(cfg: Config): Model {
  const out: Outcome[][][] = [];
  for (let s = 0; s < N_STATES; s++) out.push([0, 1, 2, 3].map((a) => dynamics(s, a, cfg)));
  return { cfg, out };
}

/** The cells where the agent decides something. */
export const isActive = (s: number) => !isTerminal(s) && !isWall(s);

/** q(s, a) = sum p(s', r | s, a) [r + gamma v(s')] for a value function v. */
export function qOf(m: Model, v: readonly number[], s: number, a: number, gamma: number): number {
  let q = 0;
  for (const o of m.out[s][a]) q += o.prob * (o.reward + gamma * v[o.next]);
  return q;
}

export function qTable(m: Model, v: readonly number[], gamma: number): number[][] {
  const q: number[][] = [];
  for (let s = 0; s < N_STATES; s++) q.push([0, 1, 2, 3].map((a) => (isActive(s) ? qOf(m, v, s, a, gamma) : 0)));
  return q;
}

/** pi(a | s) for the two policies of the lesson. Rows of inactive cells are all zero. */
export function policyTable(kind: 'random' | 'arrows'): number[][] {
  const pi: number[][] = [];
  for (let s = 0; s < N_STATES; s++) {
    const row = [0, 0, 0, 0];
    if (isActive(s)) {
      if (kind === 'random') row.fill(0.25);
      else row['URDL'.indexOf(PLAN[rowOf(s)][colOf(s)])] = 1;
    }
    pi.push(row);
  }
  return pi;
}

/** One sweep of iterative policy evaluation with two arrays (Eq. 4.5). */
export function sweepEval(m: Model, v: readonly number[], pi: readonly (readonly number[])[], gamma: number): number[] {
  const nv = new Array(N_STATES).fill(0);
  for (let s = 0; s < N_STATES; s++) {
    if (!isActive(s)) continue;
    let x = 0;
    for (let a = 0; a < 4; a++) if (pi[s][a] > 0) x += pi[s][a] * qOf(m, v, s, a, gamma);
    nv[s] = x;
  }
  return nv;
}

/** One sweep of value iteration (Eq. 4.10). */
export function sweepOpt(m: Model, v: readonly number[], gamma: number): number[] {
  const nv = new Array(N_STATES).fill(0);
  for (let s = 0; s < N_STATES; s++) {
    if (!isActive(s)) continue;
    let best = -Infinity;
    for (let a = 0; a < 4; a++) best = Math.max(best, qOf(m, v, s, a, gamma));
    nv[s] = best;
  }
  return nv;
}

export const maxChange = (a: readonly number[], b: readonly number[]) => a.reduce((d, x, i) => Math.max(d, Math.abs(x - b[i])), 0);

/** Actions whose q is within tol of the best (greedy actions; several when tied). Empty for inactive cells. */
export function greedyActions(m: Model, v: readonly number[], s: number, gamma: number, tol = 1e-9): number[] {
  if (!isActive(s)) return [];
  const qs = [0, 1, 2, 3].map((a) => qOf(m, v, s, a, gamma));
  const best = Math.max(...qs);
  return [0, 1, 2, 3].filter((a) => qs[a] >= best - tol);
}

export type Run = { v: number[]; sweeps: number; delta: number };
export function runSweeps(m: Model, kind: PolicyKind, gamma: number, n: number): Run {
  const pi = kind === 'optimal' ? null : policyTable(kind);
  let v = new Array(N_STATES).fill(0);
  let delta = 0;
  for (let k = 0; k < n; k++) {
    const nv = pi ? sweepEval(m, v, pi, gamma) : sweepOpt(m, v, gamma);
    delta = maxChange(nv, v);
    v = nv;
  }
  return { v, sweeps: n, delta };
}

export const THETA = 1e-4; // the stopping threshold used in the lesson text
export { START };
