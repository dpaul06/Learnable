// P9.4: the learning agent of the Q-learning widget (tabular Q-learning and Sarsa on the shared gridworld of P9.1).
// Kept apart from the Svelte file so tests can compare it with the NumPy reference (tests/data/P9.4-reference.py).
//
// One step of the agent:
//   - epsilon-greedy choice uses two numbers of the POLICY stream: u1 (explore if u1 < eps) and u2 (which action: floor(4 u2) when
//     exploring, otherwise the u2-th of the actions that tie for the largest Q value). The environment uses one number of its own stream
//     (the slip draw of gridworld.ts). Seeds: environment mulberry32(2 seed - 1), policy mulberry32(2 seed).
//   - Q-learning chooses A at the start of each step; Sarsa chooses A' right after it has seen S' (it needs Q(S', A')) and keeps it.
//   - target: R when S' is terminal (Q of a terminal state is 0), otherwise R + gamma max_a Q(S', a) (Q-learning) or R + gamma Q(S', A') (Sarsa).
//     When the 100-step limit cuts the episode off, S' is not terminal, so the target still bootstraps.
//   - update: Q(S, A) <- Q(S, A) + alpha (target - Q(S, A)).
import {
  N_STATES, START, GOAL, PIT, WALL, MAX_STEPS, GOAL_REWARD, PIT_REWARD, isTerminal, isWall, dynamics, step, mulberry32,
} from './gridworld';

export type Algo = 'q' | 'sarsa';
export type Params = { alpha: number; eps: number; gamma: number; slip: number; algo: Algo; limit: number };
export type EndKind = 'goal' | 'pit' | 'limit';
export type How = 'explore' | 'greedy' | 'tie'; // a random exploratory pick, the one best action, or a random pick among tied best actions

export const DEFAULT_LIMIT = MAX_STEPS;
export const ACTIONS = 4;
export const qIndex = (s: number, a: number) => s * ACTIONS + a;

/** q* by value iteration (no step limit): the answer key the learning curve is compared with. Terminal and wall cells stay 0. */
export function optimalQ(slip: number, gamma: number): Float64Array {
  const Q = new Float64Array(N_STATES * ACTIONS);
  const cfg = { slip, stepReward: 0 };
  for (let sweep = 0; sweep < 5000; sweep++) {
    const old = Q.slice();
    let delta = 0;
    for (let s = 0; s < N_STATES; s++) {
      if (isTerminal(s) || isWall(s)) continue;
      for (let a = 0; a < ACTIONS; a++) {
        let v = 0;
        for (const o of dynamics(s, a, cfg)) {
          let best = 0;
          if (!isTerminal(o.next)) {
            best = -Infinity;
            for (let b = 0; b < ACTIONS; b++) best = Math.max(best, old[qIndex(o.next, b)]);
          }
          v += o.prob * (o.reward + gamma * best);
        }
        delta = Math.max(delta, Math.abs(v - old[qIndex(s, a)]));
        Q[qIndex(s, a)] = v;
      }
    }
    if (delta < 1e-13) break;
  }
  return Q;
}
export const stateValues = (Q: Float64Array): number[] =>
  Array.from({ length: N_STATES }, (_, s) => (isTerminal(s) || isWall(s) ? 0 : Math.max(...Array.from({ length: ACTIONS }, (_, a) => Q[qIndex(s, a)]))));

/** The actions with the largest Q value in state s (all four when they are equal). */
export function greedyActions(Q: ArrayLike<number>, s: number): number[] {
  let best = -Infinity;
  for (let a = 0; a < ACTIONS; a++) best = Math.max(best, Q[qIndex(s, a)]);
  const out: number[] = [];
  for (let a = 0; a < ACTIONS; a++) if (Q[qIndex(s, a)] === best) out.push(a);
  return out;
}

export type Transition = {
  episode: number; // 1-based number of the episode this step belongs to
  t: number; // 1-based step number inside the episode
  s: number; a: number; r: number; s2: number;
  how: How; // how A was chosen
  slid: boolean; // the move went sideways
  a2: number | null; // Sarsa: the action chosen in S'
  end: EndKind | null; // how the episode ended after this step, if it did
  qNext: number; // the value used for S': 0 (terminal), max_a Q(S', a) (Q-learning) or Q(S', A') (Sarsa)
  target: number; qOld: number; delta: number; qNew: number;
  alpha: number; gamma: number; algo: Algo; // the settings used for this step (the sliders may change later)
};

export class QAgent {
  Q = new Float64Array(N_STATES * ACTIONS);
  params: Params;
  readonly seed: number;
  private env: () => number;
  private pol: () => number;
  s = START;
  t = 0; // steps taken in the current episode
  pending: number | null = null; // Sarsa: the action already chosen for the current state
  episodes = 0; // finished episodes
  steps = 0; // all steps
  rewards: number[] = []; // rewards of the current episode
  returns: number[] = []; // discounted return of every finished episode
  ends: EndKind[] = [];
  cum: number[] = [0]; // prefix sums of returns, for moving averages
  last: Transition | null = null;
  epLog: Transition[] = []; // the transitions of the current episode
  prevLog: Transition[] = []; // the transitions of the last finished episode

  constructor(seed: number, params: Params) {
    this.seed = seed;
    this.params = { ...params };
    this.env = mulberry32(2 * seed - 1);
    this.pol = mulberry32(2 * seed);
  }

  private choose(s: number): { a: number; how: How } {
    const u1 = this.pol();
    const u2 = this.pol();
    if (u1 < this.params.eps) return { a: Math.min(ACTIONS - 1, Math.floor(u2 * ACTIONS)), how: 'explore' };
    const ties = greedyActions(this.Q, s);
    return { a: ties[Math.min(ties.length - 1, Math.floor(u2 * ties.length))], how: ties.length > 1 ? 'tie' : 'greedy' };
  }

  /** One transition (S, A, R, S') and its update. */
  step(): Transition {
    const { alpha, gamma, slip, algo, limit } = this.params;
    const s = this.s;
    let a: number;
    let how: How;
    if (this.pending !== null) { a = this.pending; how = this.pendingHow; }
    else ({ a, how } = this.choose(s));
    const res = step(s, a, { slip, stepReward: 0 }, this.env());
    this.t++;
    const term = isTerminal(res.next);
    const cut = !term && this.t >= limit;
    let a2: number | null = null;
    let a2How: How = 'greedy';
    if (algo === 'sarsa' && !term) ({ a: a2, how: a2How } = this.choose(res.next));
    let qNext = 0;
    if (!term) {
      if (algo === 'q') {
        qNext = -Infinity;
        for (let b = 0; b < ACTIONS; b++) qNext = Math.max(qNext, this.Q[qIndex(res.next, b)]);
      } else qNext = this.Q[qIndex(res.next, a2 as number)];
    }
    const target = res.reward + (term ? 0 : gamma * qNext);
    const i = qIndex(s, a);
    const qOld = this.Q[i];
    const delta = target - qOld;
    this.Q[i] = qOld + alpha * delta;
    this.steps++;
    this.rewards.push(res.reward);
    const end: EndKind | null = res.next === GOAL ? 'goal' : res.next === PIT ? 'pit' : cut ? 'limit' : null;
    const tr: Transition = {
      episode: this.episodes + 1, t: this.t, s, a, r: res.reward, s2: res.next, how, slid: res.direction !== a, a2, end,
      qNext, target, qOld, delta, qNew: this.Q[i], alpha, gamma, algo,
    };
    if (end) {
      let g = 0;
      for (let k = this.rewards.length - 1; k >= 0; k--) g = this.rewards[k] + gamma * g;
      this.returns.push(g);
      this.cum.push(this.cum[this.cum.length - 1] + g);
      this.ends.push(end);
      this.episodes++;
      this.s = START; this.t = 0; this.pending = null; this.rewards = [];
    } else {
      this.s = res.next;
      this.pending = a2;
      this.pendingHow = a2How;
    }
    this.epLog.push(tr);
    if (end) { this.prevLog = this.epLog; this.epLog = []; }
    this.last = tr;
    return tr;
  }
  private pendingHow: How = 'greedy';

  /** Steps until the current episode ends (at most 100 steps). */
  runEpisode(): void {
    const n = this.episodes;
    while (this.episodes === n) this.step();
  }
  /** True when the next step starts a new episode. */
  get atStart(): boolean { return this.t === 0; }

  /** Mean of the last `w` episode returns (or of all, if fewer); null before the first episode. */
  movingAverage(i: number, w: number): number {
    const lo = Math.max(0, i - w);
    return (this.cum[i] - this.cum[lo]) / (i - lo);
  }
}

export { START, GOAL, PIT, WALL, GOAL_REWARD, PIT_REWARD };
