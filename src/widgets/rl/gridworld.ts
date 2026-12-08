// P9.1: THE shared gridworld of Part 9 (P9.1, P9.3, P9.4 and later lessons reuse this file and these numbers).
// Kept apart from the Svelte files so tests can check the step function against a NumPy reference.
//
// Layout (row 0 is the top; a cell is written (row, col)):
//     col0  col1  col2  col3
//   0 .     .     .     GOAL   +1, terminal
//   1 .     WALL  .     PIT    -1, terminal
//   2 .     .     .     .
//   3 START .     .     .
// Actions 0..3 = up, right, down, left. A move into the edge or the wall leaves the agent where it is.
// Reward R_{t+1}: +1 on entering GOAL, -1 on entering PIT, otherwise the step reward (0 by default, even when the agent stays put).
// Slip (optional): with probability `slip` the move goes sideways. One uniform draw u decides:
//   u < slip/2 -> the action turned one step clockwise (up -> right), slip/2 <= u < slip -> turned the other way (up -> left),
//   otherwise the action as chosen. So with slip = 0.2: 0.8 as chosen, 0.1 to each side.
// Episodes also stop after MAX_STEPS actions (a time limit, so that a wandering agent cannot go on forever).

export { mulberry32 } from '../probability/dice';

export const ROWS = 4;
export const COLS = 4;
export const N_STATES = ROWS * COLS;
export const ACTION_NAMES = ['up', 'right', 'down', 'left'] as const;
export const ACTION_ARROWS = ['↑', '→', '↓', '←'] as const;
export const MOVES: ReadonlyArray<readonly [number, number]> = [[-1, 0], [0, 1], [1, 0], [0, -1]];

export const stateOf = (r: number, c: number) => r * COLS + c;
export const rowOf = (s: number) => Math.floor(s / COLS);
export const colOf = (s: number) => s % COLS;
export const label = (s: number) => `(${rowOf(s)},${colOf(s)})`;

export const START = stateOf(3, 0);
export const GOAL = stateOf(0, 3);
export const PIT = stateOf(1, 3);
export const WALL = stateOf(1, 1);

export const GOAL_REWARD = 1;
export const PIT_REWARD = -1;
export const GAMMA = 0.9;
export const SLIP = 0.2;
export const STEP_COST = -0.04; // the optional step reward of the widget
export const MAX_STEPS = 100;

/** The whole specification in one object (for the lessons' text and for tests). */
export const SPEC = {
  rows: ROWS, cols: COLS, start: [3, 0], goal: [0, 3], pit: [1, 3], walls: [[1, 1]],
  goalReward: GOAL_REWARD, pitReward: PIT_REWARD, stepReward: 0, gamma: GAMMA, slip: SLIP, maxSteps: MAX_STEPS,
} as const;

export type Config = { slip: number; stepReward: number };

export const isWall = (s: number) => s === WALL;
export const isTerminal = (s: number) => s === GOAL || s === PIT;

/** Where an action takes you when nothing slips: edge and wall leave you in place. */
export function move(s: number, a: number): number {
  const r = rowOf(s) + MOVES[a][0];
  const c = colOf(s) + MOVES[a][1];
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return s;
  const n = stateOf(r, c);
  return n === WALL ? s : n;
}

/** Reward for arriving in state s2. */
export function rewardOf(s2: number, cfg: Config): number {
  return s2 === GOAL ? GOAL_REWARD : s2 === PIT ? PIT_REWARD : cfg.stepReward;
}

export type Outcome = { next: number; reward: number; prob: number };

/** p(s', r | s, a): every possible next state with its probability (outcomes that land in the same cell are merged). */
export function dynamics(s: number, a: number, cfg: Config): Outcome[] {
  if (isTerminal(s) || isWall(s)) return [];
  const parts: Array<[number, number]> = [[a, 1 - cfg.slip], [(a + 1) % 4, cfg.slip / 2], [(a + 3) % 4, cfg.slip / 2]];
  const out: Outcome[] = [];
  for (const [dir, p] of parts) {
    if (p <= 0) continue;
    const next = move(s, dir);
    const hit = out.find((o) => o.next === next);
    if (hit) hit.prob += p;
    else out.push({ next, reward: rewardOf(next, cfg), prob: p });
  }
  return out;
}

/** The direction really taken, given the action chosen and one uniform draw u in [0, 1). */
export function actualDirection(a: number, cfg: Config, u: number): number {
  if (u < cfg.slip / 2) return (a + 1) % 4;
  if (u < cfg.slip) return (a + 3) % 4;
  return a;
}

export type StepResult = { next: number; reward: number; done: boolean; direction: number };

/** One step of the environment: uses exactly one uniform draw u. */
export function step(s: number, a: number, cfg: Config, u: number): StepResult {
  const direction = actualDirection(a, cfg, u);
  const next = move(s, direction);
  return { next, reward: rewardOf(next, cfg), done: isTerminal(next), direction };
}

export function discountedReturn(rewards: readonly number[], gamma: number): number {
  let g = 0;
  for (let k = rewards.length - 1; k >= 0; k--) g = rewards[k] + gamma * g; // G_t = R_{t+1} + gamma G_{t+1}
  return g;
}
export const plainReturn = (rewards: readonly number[]) => rewards.reduce((a, b) => a + b, 0);

export type EndStatus = 'running' | 'goal' | 'pit' | 'timeout';
/** states has one more entry than actions; dirs[t] is the direction really taken (differs from actions[t] after a slip). */
export type Episode = { states: number[]; actions: number[]; dirs: number[]; rewards: number[]; status: EndStatus };
export const newEpisode = (): Episode => ({ states: [START], actions: [], dirs: [], rewards: [], status: 'running' });

/** Take action a in the episode (mutates it). Uses one draw from rng (the environment's). */
export function takeAction(ep: Episode, a: number, cfg: Config, rng: () => number): StepResult {
  const s = ep.states[ep.states.length - 1];
  const res = step(s, a, cfg, rng());
  ep.actions.push(a);
  ep.dirs.push(res.direction);
  ep.rewards.push(res.reward);
  ep.states.push(res.next);
  if (res.next === GOAL) ep.status = 'goal';
  else if (res.next === PIT) ep.status = 'pit';
  else if (ep.actions.length >= MAX_STEPS) ep.status = 'timeout';
  return res;
}

export type Policy = (s: number, rng: () => number) => number;
export const randomPolicy: Policy = (_s, rng) => Math.min(3, Math.floor(rng() * 4));

/** The deterministic shortest-path policy used in the lesson's code (one letter per cell). */
export const PLAN = ['RRR.', 'U#U.', 'URUL', 'UUUU'];
export const shortestPathPolicy: Policy = (s) => 'URDL'.indexOf(PLAN[rowOf(s)][colOf(s)]);

export function runEpisode(policy: Policy, cfg: Config, envRng: () => number, polRng: () => number): Episode {
  const ep = newEpisode();
  while (ep.status === 'running') takeAction(ep, policy(ep.states[ep.states.length - 1], polRng), cfg, envRng);
  return ep;
}

export type Stats = { n: number; sumG: number; sumGd: number; goals: number; pits: number; timeouts: number };
export const emptyStats = (): Stats => ({ n: 0, sumG: 0, sumGd: 0, goals: 0, pits: 0, timeouts: 0 });
export function addToStats(st: Stats, ep: Episode, gamma = GAMMA) {
  st.n++;
  st.sumG += plainReturn(ep.rewards);
  st.sumGd += discountedReturn(ep.rewards, gamma);
  if (ep.status === 'goal') st.goals++;
  else if (ep.status === 'pit') st.pits++;
  else st.timeouts++;
}
