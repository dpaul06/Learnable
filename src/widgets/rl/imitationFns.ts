// P9.10: behaviour cloning and DAgger on the shared gridworld of P9.1 (tabular learner), kept apart from the Svelte file so that
// tests can compare it with the NumPy reference (tests/data/P9.10-reference.py).
//
// The expert is the optimal deterministic policy of the world (greedy in q*, ties to the lowest action number).
// The learner is a table of counts[s][a] = how often the expert's action in state s was a, in the data collected so far:
//   - a state with data: the most frequent expert action (the cross-entropy fit of a table; ties to the lowest action number);
//   - a state with NO data: the table says nothing, so the action is uniform: floor(4 u1), u1 the policy draw of that step.
// Randomness: one mulberry32 stream per run. EVERY step uses exactly two draws, in this order: u1 (policy), ue (the slip draw of
// gridworld.ts), whether or not the policy needs u1. Seeds: the data stream is mulberry32(seed); evaluation uses its own stream
// mulberry32(7919 seed + 13), so evaluating never changes the data that is collected.
// Behaviour cloning = N0 expert episodes, one fit. DAgger iteration = M learner episodes (beta = 0: the learner drives), every visited
// state is labelled with the expert's action, the labels are added to the counts (aggregated), and the table is refitted.
import { START, GOAL, PIT, MAX_STEPS, GAMMA, N_STATES, isTerminal, isWall, step, mulberry32, discountedReturn } from './gridworld';
import { optimalQ, qIndex } from './qlearnFns';

export const A = 4;
export const DAGGER_EPISODES = 2; // M: learner episodes per DAgger iteration
export const EVAL_EPISODES = 200;
export const evalSeed = (seed: number) => seed * 7919 + 13;

/** The expert: the optimal deterministic policy for this slip (greedy in q*, first best action). */
export function expertPolicy(slip: number): number[] {
  const Q = optimalQ(slip, GAMMA);
  const pol: number[] = [];
  for (let s = 0; s < N_STATES; s++) {
    if (isTerminal(s) || isWall(s)) { pol.push(0); continue; }
    let best = -Infinity;
    for (let a = 0; a < A; a++) best = Math.max(best, Q[qIndex(s, a)]);
    let pick = 0;
    for (let a = 0; a < A; a++) if (Q[qIndex(s, a)] >= best - 1e-9) { pick = a; break; }
    pol.push(pick);
  }
  return pol;
}

export type Counts = Float64Array; // N_STATES * A
export const emptyCounts = (): Counts => new Float64Array(N_STATES * A);
export const total = (c: ArrayLike<number>, s: number) => c[s * A] + c[s * A + 1] + c[s * A + 2] + c[s * A + 3];
export const hasData = (c: ArrayLike<number>, s: number) => total(c, s) > 0;

/** The cloned policy in state s: the most frequent expert action, or (no data) a uniform random action from the draw u1. */
export function learnerAction(c: ArrayLike<number>, s: number, u1: number): number {
  if (!hasData(c, s)) return Math.min(A - 1, Math.floor(u1 * A));
  let best = 0;
  for (let a = 1; a < A; a++) if (c[s * A + a] > c[s * A + best]) best = a;
  return best;
}

export type EndKind = 'goal' | 'pit' | 'limit';
export type Roll = { states: number[]; actions: number[]; rewards: number[]; end: EndKind; ret: number; unseen: boolean[] };

/** One episode from the start. `unseen[t]`: the table had no data for the state S_t where the t-th action was chosen (counts at the time). */
export function rollout(policy: (s: number, u1: number) => number, slip: number, rng: () => number, counts?: ArrayLike<number>): Roll {
  const cfg = { slip, stepReward: 0 };
  const states = [START];
  const actions: number[] = [];
  const rewards: number[] = [];
  const unseen: boolean[] = [];
  let end: EndKind = 'limit';
  for (let t = 0; t < MAX_STEPS; t++) {
    const s = states[t];
    const u1 = rng();
    const ue = rng();
    const a = policy(s, u1);
    unseen.push(counts ? !hasData(counts, s) : false);
    const res = step(s, a, cfg, ue);
    actions.push(a);
    rewards.push(res.reward);
    states.push(res.next);
    if (res.next === GOAL) { end = 'goal'; break; }
    if (res.next === PIT) { end = 'pit'; break; }
  }
  return { states, actions, rewards, end, ret: discountedReturn(rewards, GAMMA), unseen };
}

export type EvalStats = { goal: number; pit: number; limit: number; ret: number; unseen: number; n: number };

/** Run n evaluation episodes of the cloned policy (own random stream) and report shares, mean discounted return and the share of steps in states without data. */
export function evaluate(counts: ArrayLike<number>, seed: number, slip: number, n = EVAL_EPISODES): EvalStats {
  const rng = mulberry32(evalSeed(seed));
  let goal = 0, pit = 0, limit = 0, ret = 0, un = 0, steps = 0;
  for (let i = 0; i < n; i++) {
    const r = rollout((s, u) => learnerAction(counts, s, u), slip, rng, counts);
    if (r.end === 'goal') goal++; else if (r.end === 'pit') pit++; else limit++;
    ret += r.ret;
    for (const u of r.unseen) { steps++; if (u) un++; }
  }
  return { goal: goal / n, pit: pit / n, limit: limit / n, ret: ret / n, unseen: steps ? un / steps : 0, n };
}

/** Behaviour cloning data and DAgger iterations of one seeded run. */
export class ImitationRun {
  readonly seed: number;
  readonly slip: number;
  readonly expert: number[];
  counts = emptyCounts();
  iteration = 0; // number of DAgger iterations done (0 = plain behaviour cloning)
  episodes = 0; // episodes used so far (expert + learner)
  demos: Roll[] = []; // the expert's episodes
  private rng: () => number;

  /** `slip` is the slip of the test world (and of the learner's own DAgger episodes); the expert's episodes are recorded with `demoSlip` (default 0: a clean route). */
  constructor(seed: number, slip: number, n0: number, demoSlip = 0) {
    this.seed = seed;
    this.slip = slip;
    this.expert = expertPolicy(slip);
    this.rng = mulberry32(seed);
    for (let i = 0; i < n0; i++) {
      const r = rollout((s) => this.expert[s], demoSlip, this.rng);
      this.demos.push(r);
      this.label(r);
    }
    this.episodes = n0;
  }

  /** Add the expert's label for every state in which an action was chosen in this episode. */
  private label(r: Roll) {
    for (let t = 0; t < r.actions.length; t++) {
      const s = r.states[t];
      this.counts[s * A + this.expert[s]] += 1;
    }
  }

  /** One DAgger iteration: M learner episodes, label the visited states, aggregate. Returns the episodes it ran. */
  dagger(m = DAGGER_EPISODES): Roll[] {
    const out: Roll[] = [];
    for (let i = 0; i < m; i++) {
      const r = rollout((s, u) => learnerAction(this.counts, s, u), this.slip, this.rng, this.counts);
      out.push(r);
    }
    for (const r of out) this.label(r);
    this.iteration += 1;
    this.episodes += m;
    return out;
  }

  get labelled(): number { let n = 0; for (const v of this.counts) n += v; return n; }
  get seenStates(): number { let n = 0; for (let s = 0; s < N_STATES; s++) if (!isTerminal(s) && !isWall(s) && hasData(this.counts, s)) n++; return n; }
  stats(): EvalStats { return evaluate(this.counts, this.seed, this.slip); }
}

/** Mean and standard error of the mean of a list of numbers. */
export function meanSe(xs: number[]): { mean: number; se: number } {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  const v = n > 1 ? xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1) : 0;
  return { mean, se: Math.sqrt(v / n) };
}

export type Row = { goal: number; pit: number; ret: number; unseen: number; labelled: number };
/** For seeds 1..nSeeds: behaviour cloning on n0 expert episodes, then `iters` DAgger iterations; stats after every iteration (index 0 = behaviour cloning). */
export type CompareRow = { goal: ReturnType<typeof meanSe>; pit: ReturnType<typeof meanSe>; ret: ReturnType<typeof meanSe>; unseen: ReturnType<typeof meanSe>; labelled: number };
export function compare(n0: number, slip: number, nSeeds: number, iters: number, demoSlip = 0): CompareRow[] {
  const acc: Row[][] = Array.from({ length: iters + 1 }, () => []);
  for (let seed = 1; seed <= nSeeds; seed++) compareSeed(acc, seed, n0, slip, iters, demoSlip);
  return summarise(acc);
}
/**
 * The same computation as `compare`, one seed per task, so a slow phone never freezes for the whole
 * average. `pause` runs between seeds (e.g. a zero-delay timeout); `onSeed` reports progress.
 * Returns null if `cancelled()` becomes true. The result is identical to `compare`.
 */
export async function compareInSteps(n0: number, slip: number, nSeeds: number, iters: number, demoSlip: number, pause: () => Promise<unknown>, onSeed: (done: number) => void, cancelled: () => boolean): Promise<CompareRow[] | null> {
  const acc: Row[][] = Array.from({ length: iters + 1 }, () => []);
  for (let seed = 1; seed <= nSeeds; seed++) {
    await pause();
    if (cancelled()) return null;
    compareSeed(acc, seed, n0, slip, iters, demoSlip);
    onSeed(seed);
  }
  return summarise(acc);
}
function compareSeed(acc: Row[][], seed: number, n0: number, slip: number, iters: number, demoSlip: number) {
  const run = new ImitationRun(seed, slip, n0, demoSlip);
  for (let k = 0; k <= iters; k++) {
    if (k > 0) run.dagger();
    const st = run.stats();
    acc[k].push({ goal: st.goal, pit: st.pit, ret: st.ret, unseen: st.unseen, labelled: run.labelled });
  }
}
function summarise(acc: Row[][]): CompareRow[] {
  return acc.map((rows) => ({
    goal: meanSe(rows.map((r) => r.goal)), pit: meanSe(rows.map((r) => r.pit)),
    ret: meanSe(rows.map((r) => r.ret)), unseen: meanSe(rows.map((r) => r.unseen)),
    labelled: rows.reduce((a, r) => a + r.labelled, 0) / rows.length,
  }));
}
