// P9.2: the bandit models shared by the two widgets (the slot-machine game and the agent race) and by the tests.
// Everything is seeded and uses a fixed order of random numbers, so tests/P9.2-reference.py (pure Python) can reproduce it exactly.
//
// Testbed of Sutton and Barto (2018), Section 2.3: k arms, true values q*(a) ~ N(0, 1), reward R ~ N(q*(a), 1).
// Per step an agent consumes exactly four uniform numbers, in this order: u_explore, u_action, u1, u2.
//   - explore: with probability eps (u_explore < eps) the action is floor(u_action * k)  (uniform over all k arms, as in Section 2.2)
//   - otherwise the action is picked uniformly among the arms with the largest score (ties broken at random, Section 2.2): floor(u_action * ties)
//   - the reward noise is a Box-Muller normal: z = sqrt(-2 ln(1 - u1)) cos(2 pi u2)

export type Rng = () => number;

/** A small seeded pseudo-random generator (mulberry32): the same seed gives the same sequence. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mixes two integers into one seed (the same arithmetic as in the Python reference). */
export const mix = (a: number, b: number) => (Math.imul(a, 2654435761) + Math.imul(b, 40503)) >>> 0;

/** One standard normal number from two uniforms. */
export function normalFrom(u1: number, u2: number): number {
  return Math.sqrt(-2 * Math.log(1 - u1)) * Math.cos(2 * Math.PI * u2);
}

/** The true action values q*(a) of the bandit with this seed: k draws from N(0, 1). */
export function makeBandit(seed: number, k: number): number[] {
  const rng = mulberry32(mix(seed, 0));
  const q: number[] = [];
  for (let a = 0; a < k; a++) {
    const u1 = rng();
    const u2 = rng();
    q.push(normalFrom(u1, u2));
  }
  return q;
}

export type MethodId = 'greedy' | 'eps' | 'optimistic' | 'ucb';
export const METHODS: { id: MethodId; name: string }[] = [
  { id: 'greedy', name: 'Greedy' },
  { id: 'eps', name: 'ε-greedy' },
  { id: 'optimistic', name: 'Optimistic' },
  { id: 'ucb', name: 'UCB' },
];
export const OPT_Q0 = 5; // Section 2.6: Q1(a) = +5 and a constant step size alpha = 0.1 (Figure 2.3)
export const OPT_ALPHA = 0.1;

export type Params = { eps: number; c: number };

export const argmax = (q: number[]) => q.reduce((b, v, i) => (v > q[b] ? i : b), 0);

/** One learning agent on one bandit. */
export class Agent {
  readonly k: number;
  readonly q: number[];
  readonly method: MethodId;
  readonly params: Params;
  readonly best: number;
  readonly qBest: number;
  Q: number[];
  N: number[];
  t = 0; // steps taken
  sum = 0; // total reward
  optimal = 0; // number of times the best arm was chosen
  regret = 0; // sum of q*(best) - q*(chosen)
  last = { a: -1, r: 0, explored: false };
  private rng: Rng;
  private sc: number[];

  constructor(q: number[], method: MethodId, params: Params, seed: number) {
    this.k = q.length;
    this.q = q;
    this.method = method;
    this.params = params;
    this.best = argmax(q);
    this.qBest = q[this.best];
    this.Q = new Array(this.k).fill(method === 'optimistic' ? OPT_Q0 : 0);
    this.N = new Array(this.k).fill(0);
    this.rng = mulberry32(seed);
    this.sc = new Array(this.k).fill(0);
  }

  /** The score that the greedy rule maximises: Q, or Q plus the UCB bonus (Eq. 2.10). Infinity when N = 0. */
  score(a: number, tNext: number): number {
    if (this.method !== 'ucb') return this.Q[a];
    if (this.N[a] === 0) return Infinity;
    return this.Q[a] + this.params.c * Math.sqrt(Math.log(tNext) / this.N[a]);
  }

  step(): { a: number; r: number; explored: boolean } {
    const k = this.k;
    const tNext = this.t + 1;
    const uE = this.rng();
    const uA = this.rng();
    const u1 = this.rng();
    const u2 = this.rng();
    const sc = this.sc;
    let mx = -Infinity;
    for (let a = 0; a < k; a++) {
      const s = this.score(a, tNext);
      sc[a] = s;
      if (s > mx) mx = s;
    }
    let ties = 0;
    for (let a = 0; a < k; a++) if (sc[a] === mx) ties++;
    let pick = Math.floor(uA * ties);
    let action = 0;
    for (let a = 0; a < k; a++) {
      if (sc[a] === mx) {
        if (pick === 0) { action = a; break; }
        pick--;
      }
    }
    let explored = false;
    if (this.method === 'eps' && this.params.eps > 0 && uE < this.params.eps) {
      action = Math.floor(uA * k);
      explored = true;
    }
    const r = this.q[action] + normalFrom(u1, u2);
    this.N[action]++;
    const alpha = this.method === 'optimistic' ? OPT_ALPHA : 1 / this.N[action];
    this.Q[action] += alpha * (r - this.Q[action]);
    this.t = tNext;
    this.sum += r;
    if (action === this.best) this.optimal++;
    this.regret += this.qBest - this.q[action];
    this.last = { a: action, r, explored };
    return this.last;
  }
}

export type Curves = { reward: Float64Array; optimal: Float64Array; regret: Float64Array };

/** Averages over many independent bandits (Section 2.3). Call addRuns repeatedly (a few runs at a time) so the page stays responsive. */
export class Testbed {
  readonly steps: number;
  readonly k: number;
  readonly seed: number;
  readonly params: Params;
  runs = 0;
  private bestSum = 0;
  readonly sums: Record<MethodId, Curves>;
  constructor(seed: number, steps: number, k: number, params: Params) {
    this.seed = seed;
    this.steps = steps;
    this.k = k;
    this.params = params;
    const z = (): Curves => ({ reward: new Float64Array(steps), optimal: new Float64Array(steps), regret: new Float64Array(steps) });
    this.sums = { greedy: z(), eps: z(), optimistic: z(), ucb: z() };
  }
  /** Runs one more bandit (run index = this.runs) with all four methods. */
  addRun() {
    const i = this.runs;
    const bseed = mix(this.seed, 1000 + i);
    const q = makeBandit(bseed, this.k);
    this.bestSum += Math.max(...q);
    METHODS.forEach((m, mi) => {
      const ag = new Agent(q, m.id, this.params, mix(bseed, mi + 1));
      const s = this.sums[m.id];
      let cumReg = 0;
      for (let t = 0; t < this.steps; t++) {
        const o = ag.step();
        s.reward[t] += o.r;
        if (o.a === ag.best) s.optimal[t] += 1;
        cumReg += ag.qBest - q[o.a];
        s.regret[t] += cumReg;
      }
    });
    this.runs++;
  }
  /** The best possible average reward on the bandits so far: the mean of the largest q*(a). */
  bestMean() { return this.runs ? this.bestSum / this.runs : 0; }
  /** Average over the runs so far. */
  mean(id: MethodId, kind: keyof Curves): Float64Array {
    const s = this.sums[id][kind];
    const out = new Float64Array(this.steps);
    const n = Math.max(1, this.runs);
    for (let t = 0; t < this.steps; t++) out[t] = s[t] / n;
    return out;
  }
}

/** The game: a bandit that the player pulls. Reward noise comes from its own stream, one draw per pull. */
export class Game {
  readonly q: number[];
  readonly k: number;
  readonly seed: number;
  N: number[];
  S: number[]; // sum of rewards per machine
  total = 0;
  pulls = 0;
  regret = 0;
  bestPulls = 0;
  last = { a: -1, r: 0 };
  private rng: Rng;
  constructor(seed: number, k: number) {
    this.seed = seed;
    this.k = k;
    this.q = makeBandit(seed, k);
    this.N = new Array(k).fill(0);
    this.S = new Array(k).fill(0);
    this.rng = mulberry32(mix(seed, 99));
  }
  get best() { return argmax(this.q); }
  pull(a: number) {
    const u1 = this.rng();
    const u2 = this.rng();
    const r = this.q[a] + normalFrom(u1, u2);
    this.N[a]++;
    this.S[a] += r;
    this.total += r;
    this.pulls++;
    this.regret += this.q[this.best] - this.q[a];
    if (a === this.best) this.bestPulls++;
    this.last = { a, r };
    return r;
  }
  avg(a: number) { return this.N[a] ? this.S[a] / this.N[a] : NaN; }
}
