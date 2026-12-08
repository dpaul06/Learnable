// P9.6: the REINFORCE learner of the policy-gradient widget, on the shared gridworld of Part 9 or on Sutton and Barto's short corridor.
// Kept apart from the Svelte file so tests can compare it with the NumPy reference (tests/data/P9.6-reference.py).
//
// Policy: softmax over action preferences (S&B Eq. 13.2) with ONE-HOT features, so a preference is one number theta[idx(s, a)]:
//   gridworld: idx = 4 s + a (a table, 16 x 4);  corridor: idx = a (two numbers shared by all three states, as in S&B Example 13.1).
// One episode, then one update pass in the order of the boxes of S&B Section 13.3 and 13.4, step by step (theta changes inside the pass):
//   G_t = R_{t+1} + gamma G_{t+1};  delta = G_t - b(S_t)  with b = 0 or a learned V(S_t);  V(S_t) += alphaW delta  (only with a baseline);
//   theta += alpha gamma^t delta (e_A - pi(.|S_t))   because grad ln pi(a|s) = x(s,a) - sum_b pi(b|s) x(s,b)  (Eq. 13.9).
// Random numbers: the policy uses one number per step (inverse cdf: the first action whose cumulative probability exceeds u); the gridworld
// uses one more number per step for slipping (the corridor is deterministic and uses none). Seeds: environment mulberry32(2 seed - 1),
// policy mulberry32(2 seed), as in qlearnFns.ts.
import {
  N_STATES, START, GOAL, PIT, WALL, MAX_STEPS, isTerminal, isWall, dynamics, step as gridStep, mulberry32, SLIP, GAMMA,
} from './gridworld';
import { optimalQ, stateValues } from './qlearnFns';

export type World = 'grid' | 'corridor';
export type Params = {
  alpha: number; alphaW: number; baseline: boolean; gamma: number; slip: number; limit: number;
};
export const CORRIDOR_LIMIT = 1000;
export const CORRIDOR_P0 = 0.05; // initial probability of "right": preference difference ln 19
export const CORRIDOR_OPT_P = 2 - Math.SQRT2; // 0.5858, the best probability of right (S&B Exercise 13.1)
export const CORRIDOR_OPT_J = -(6 + 4 * Math.SQRT2); // -11.657

export function defaultParams(world: World): Params {
  return world === 'grid'
    ? { alpha: 0.5, alphaW: 0.1, baseline: false, gamma: GAMMA, slip: 0, limit: MAX_STEPS }
    : { alpha: 2 ** -13, alphaW: 2 ** -6, baseline: false, gamma: 1, slip: 0, limit: CORRIDOR_LIMIT };
}

export const nActions = (w: World) => (w === 'grid' ? 4 : 2);
export const nTheta = (w: World) => (w === 'grid' ? N_STATES * 4 : 2);
export const nV = (w: World) => (w === 'grid' ? N_STATES : 1);
export const thetaIndex = (w: World, s: number, a: number) => (w === 'grid' ? s * 4 + a : a);
export const vIndex = (w: World, s: number) => (w === 'grid' ? s : 0);
export const corridorStart = 0;
export const CORRIDOR_GOAL = 3;

export function initialTheta(w: World): Float64Array {
  const th = new Float64Array(nTheta(w));
  if (w === 'corridor') th[1] = Math.log((1 - CORRIDOR_P0) / CORRIDOR_P0); // pi(right) = 0.05
  return th;
}

/** pi(. | s) from the preferences (stable softmax). */
export function policyAt(w: World, th: ArrayLike<number>, s: number): number[] {
  const n = nActions(w);
  const h: number[] = [];
  let m = -Infinity;
  for (let a = 0; a < n; a++) { const v = th[thetaIndex(w, s, a)]; h.push(v); if (v > m) m = v; }
  let z = 0;
  const e = h.map((v) => { const x = Math.exp(v - m); z += x; return x; });
  return e.map((x) => x / z);
}

/** The exact J(theta) = v_pi(start): policy evaluation (no time limit, as in P9.3) for the gridworld, a 3-state linear system for the corridor. */
export function exactJ(w: World, th: ArrayLike<number>, slip: number, gamma: number): number {
  if (w === 'corridor') {
    const p = policyAt('corridor', th, 0)[0];
    const q = 1 - p;
    // v0 = -1 + p v1 + q v0 ; v1 = -1 + p v0 + q v2 ; v2 = -1 + q v1   (state 1 has the actions switched)
    // p v0 - p v1 = -1 ; -p v0 + v1 - q v2 = -1 ; -q v1 + v2 = -1  -> solve by elimination
    // from the third: v2 = -1 + q v1; from the first: v0 = v1 - 1/p; the second: -p (v1 - 1/p) + v1 - q(-1 + q v1) = -1
    // v1 (1 - p - q^2) + 1 + q = -1 -> v1 = -(2 + q) / (1 - p - q^2) = -(2 + q) / (q - q^2) -> v1 = -(2+q)/(q p)
    const v1 = -(2 + q) / (q * p);
    return v1 - 1 / p;
  }
  const v = new Float64Array(N_STATES);
  const cfg = { slip, stepReward: 0 };
  const pis: number[][] = [];
  for (let s = 0; s < N_STATES; s++) pis.push(isTerminal(s) || isWall(s) ? [] : policyAt('grid', th, s));
  for (let sweep = 0; sweep < 3000; sweep++) {
    let delta = 0;
    for (let s = 0; s < N_STATES; s++) {
      if (isTerminal(s) || isWall(s)) continue;
      let tot = 0;
      for (let a = 0; a < 4; a++) {
        let q = 0;
        for (const o of dynamics(s, a, cfg)) q += o.prob * (o.reward + (isTerminal(o.next) ? 0 : gamma * v[o.next]));
        tot += pis[s][a] * q;
      }
      delta = Math.max(delta, Math.abs(tot - v[s]));
      v[s] = tot;
    }
    if (delta < 1e-12) break;
  }
  return v[START];
}

/** The best possible J for the world (value iteration, P9.3 / P9.4). */
export function bestJ(w: World, slip: number, gamma: number): number {
  if (w === 'corridor') return CORRIDOR_OPT_J;
  return stateValues(optimalQ(slip, gamma))[START];
}

export type EndKind = 'goal' | 'pit' | 'limit';
export type Move = { s: number; a: number; r: number; s2: number; slid: boolean };
export type UpdateRow = {
  t: number; s: number; a: number; r: number; G: number; b: number; delta: number; scale: number; // scale = alpha gamma^t delta
  pi: number[]; // pi(. | s) just before this step's update
};
export type EpisodeSummary = { episode: number; end: EndKind; steps: number; G0: number; rows: UpdateRow[] };

export class PgAgent {
  readonly world: World;
  readonly seed: number;
  params: Params;
  theta: Float64Array;
  V: Float64Array;
  private env: () => number;
  private pol: () => number;
  s: number;
  moves: Move[] = []; // the current episode so far
  episodes = 0;
  steps = 0;
  returns: number[] = []; // G_0 of every finished episode
  ends: EndKind[] = [];
  cum: number[] = [0];
  last: EpisodeSummary | null = null;
  thetaBefore: Float64Array; // preferences before the last update pass (for the ghost bars)

  constructor(world: World, seed: number, params: Params) {
    this.world = world;
    this.seed = seed;
    this.params = { ...params };
    this.theta = initialTheta(world);
    this.V = new Float64Array(nV(world));
    this.thetaBefore = this.theta.slice();
    this.env = mulberry32(2 * seed - 1);
    this.pol = mulberry32(2 * seed);
    this.s = world === 'grid' ? START : corridorStart;
  }

  private sample(s: number): number {
    const p = policyAt(this.world, this.theta, s);
    const u = this.pol();
    let c = 0;
    for (let a = 0; a < p.length; a++) { c += p[a]; if (u < c) return a; }
    return p.length - 1;
  }

  /** One action in the environment. Returns the finished episode's summary when this action ended the episode (and the update has been done). */
  step(): EpisodeSummary | null {
    const s = this.s;
    const a = this.sample(s);
    let s2: number, r: number, done: boolean, slid = false;
    if (this.world === 'grid') {
      const res = gridStep(s, a, { slip: this.params.slip, stepReward: 0 }, this.env());
      s2 = res.next; r = res.reward; done = res.done; slid = res.direction !== a;
    } else {
      const d = s === 1 ? 1 - a : a; // state 1: the actions are switched
      s2 = d === 0 ? s + 1 : Math.max(0, s - 1);
      r = -1; done = s2 === CORRIDOR_GOAL;
    }
    this.moves.push({ s, a, r, s2, slid });
    this.steps++;
    this.s = s2;
    const cut = !done && this.moves.length >= this.params.limit;
    if (done || cut) return this.finish(done ? (this.world === 'grid' && s2 === PIT ? 'pit' : 'goal') : 'limit');
    return null;
  }

  private finish(end: EndKind): EpisodeSummary {
    const { alpha, alphaW, baseline, gamma } = this.params;
    const w = this.world;
    const T = this.moves.length;
    const G = new Array<number>(T);
    let g = 0;
    for (let t = T - 1; t >= 0; t--) { g = this.moves[t].r + gamma * g; G[t] = g; }
    this.thetaBefore = this.theta.slice();
    const rows: UpdateRow[] = [];
    let disc = 1;
    for (let t = 0; t < T; t++) {
      const { s, a, r } = this.moves[t];
      const vi = vIndex(w, s);
      const b = baseline ? this.V[vi] : 0;
      const delta = G[t] - b;
      if (baseline) this.V[vi] += alphaW * delta;
      const pi = policyAt(w, this.theta, s);
      const scale = alpha * disc * delta;
      for (let c = 0; c < pi.length; c++) this.theta[thetaIndex(w, s, c)] += scale * ((c === a ? 1 : 0) - pi[c]);
      rows.push({ t: t + 1, s, a, r, G: G[t], b, delta, scale, pi });
      disc *= gamma;
    }
    this.episodes++;
    this.returns.push(G[0]);
    this.cum.push(this.cum[this.cum.length - 1] + G[0]);
    this.ends.push(end);
    const summary: EpisodeSummary = { episode: this.episodes, end, steps: T, G0: G[0], rows };
    this.last = summary;
    this.moves = [];
    this.s = w === 'grid' ? START : corridorStart;
    return summary;
  }

  runEpisode(): EpisodeSummary {
    let out: EpisodeSummary | null = null;
    while (!out) out = this.step();
    return out;
  }
  /** True when the next step starts a new episode. */
  get atStart(): boolean { return this.moves.length === 0; }

  /** Mean of the last `w` episode returns (up to episode i). */
  movingAverage(i: number, w: number): number {
    const lo = Math.max(0, i - w);
    return (this.cum[i] - this.cum[lo]) / (i - lo);
  }
}

/** Learning curves of many seeds for the comparison chart: the moving average (window `win`) of the return at every episode. */
export function runSeed(world: World, seed: number, params: Params, episodes: number, win: number): { curve: number[]; returns: number[] } {
  const ag = new PgAgent(world, seed, params);
  const curve: number[] = [];
  for (let i = 1; i <= episodes; i++) { ag.runEpisode(); curve.push(ag.movingAverage(i, win)); }
  return { curve, returns: ag.returns };
}

export function meanSd(xs: number[]): { mean: number; sd: number; se: number } {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
  return { mean, sd, se: sd / Math.sqrt(n) };
}

export { START, GOAL, PIT, WALL, SLIP, GAMMA };
