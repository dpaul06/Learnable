// P11.11: a point mass pushed round a square arena, a linear world model fitted from random play, imagined
// rollouts, and a random-shooting planner. Kept apart from the Svelte file so that tests can check it against
// the NumPy-side reference (scripts/p11-11-reference.py). The arithmetic is in the same order as the Python,
// so both give the same numbers to the last digit.
import data from './worldData.json' with { type: 'json' };
import { mulberry32 } from '../probability/dice';

export type State = [number, number, number, number];
export type Kind = 'true' | 'A' | 'B';
export type Mode = 'mpc' | 'open';
export type Stepper = (s: State, a: number) => State;

export const F = 0.08; // size of one push
export const D0 = 0.05; // drag at rest
export const D1 = 0.4; // extra drag per unit of speed
export const START: State = [1.5, 5, 0, 0];
export const GOAL: [number, number] = [8, 5];
export const GOAL_R = 0.5;
export const ROCK = { x0: 4.5, x1: 5.5, y0: 3, y1: 7 };
export const ACT: [number, number][] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
export const ACT_NAMES = ['coast', 'push right', 'push left', 'push up', 'push down'];
export const BLOCK = 5; // each candidate holds one action for 5 steps
export const N_CAND = 200; // candidate plans per planning call
export const T_EP = 40; // steps in one episode
export const H_PLAN = 30; // planning horizon of the replanning (MPC) agent
export const H_MAX = 30; // longest imagined rollout in the widget

const W_A: number[][] = data.A.W;
const W_B_ROCK: number[][] = data.B_rock.W;
const W_B_FREE: number[][] = data.B_free.W;
export const N_A: number = data.A.n;
export const N_B: number = data.B_rock.n;
export const ONE_STEP_RMSE_A: number = data.oneStepPosRmseA;
export const WEIGHTS = { A: W_A, B_rock: W_B_ROCK, B_free: W_B_FREE };

const inRock = (x: number, y: number) => x > ROCK.x0 && x < ROCK.x1 && y > ROCK.y0 && y < ROCK.y1;

/** One step of the true world (nonlinear drag, walls, and an optional rock). */
export function trueStep(s: State, a: number, rock: boolean): State {
  const [x, y, u, v] = s;
  const d = D0 + D1 * Math.sqrt(u * u + v * v);
  let u2 = (1 - d) * u + F * ACT[a][0];
  let v2 = (1 - d) * v + F * ACT[a][1];
  let nx = x + u2;
  if (nx < 0 || nx > 10 || (rock && inRock(nx, y))) { nx = x; u2 = 0; }
  let ny = y + v2;
  if (ny < 0 || ny > 10 || (rock && inRock(nx, ny))) { ny = y; v2 = 0; }
  return [nx, ny, u2, v2];
}

/** One step of the linear model: next state = [x, y, u, v, ax, ay, 1] times W (7 by 4). */
export function modelStep(W: number[][], s: State, a: number): State {
  const z = [s[0], s[1], s[2], s[3], ACT[a][0], ACT[a][1], 1];
  const out: number[] = [];
  for (let j = 0; j < 4; j++) {
    let acc = 0;
    for (let i = 0; i < 7; i++) acc += z[i] * W[i][j];
    out.push(acc);
  }
  return out as State;
}

export function stepper(kind: Kind, rock: boolean): Stepper {
  if (kind === 'true') return (s, a) => trueStep(s, a, rock);
  const W = kind === 'A' ? W_A : rock ? W_B_ROCK : W_B_FREE;
  return (s, a) => modelStep(W, s, a);
}

export function rollout(f: Stepper, s: State, acts: number[]): State[] {
  const out: State[] = [s];
  for (const a of acts) { s = f(s, a); out.push(s); }
  return out;
}

export const dist = (s: State | number[]) => Math.hypot(s[0] - GOAL[0], s[1] - GOAL[1]);

/** Imagined rollouts the reader can compare with the true world. */
export const PROGRAMS: { key: string; label: string; acts: number[] }[] = [
  { key: 'right', label: 'Push right', acts: Array(30).fill(1) },
  { key: 'upright', label: 'Up, then right', acts: [...Array(10).fill(3), ...Array(20).fill(1)] },
  { key: 'square', label: 'Loop', acts: [...Array(6).fill(1), ...Array(6).fill(3), ...Array(6).fill(2), ...Array(6).fill(4), ...Array(6).fill(1)] },
];

/** Random shooting: N_CAND candidate plans of H steps, each holding one random action for BLOCK steps;
 *  every candidate is rolled out in the model f and scored by the sum of squared distances to the goal;
 *  the cheapest wins (the first one on a tie). */
export function plan(rnd: () => number, f: Stepper, s: State, H: number): { acts: number[]; cost: number } {
  const nb = H / BLOCK;
  let best: number[] = [];
  let bc = Infinity;
  for (let i = 0; i < N_CAND; i++) {
    const blocks: number[] = [];
    for (let b = 0; b < nb; b++) blocks.push(Math.floor(rnd() * 5));
    let m = s;
    let c = 0;
    for (let t = 0; t < H; t++) {
      m = f(m, blocks[Math.floor(t / BLOCK)]);
      const dx = m[0] - GOAL[0];
      const dy = m[1] - GOAL[1];
      c += dx * dx + dy * dy;
    }
    if (c < bc) { bc = c; best = blocks; }
  }
  const acts: number[] = [];
  for (const b of best) for (let k = 0; k < BLOCK; k++) acts.push(b);
  return { acts, cost: bc };
}

export type Episode = { path: State[]; plans: State[][]; acts: number[]; costs: number[] };

/** One episode. kind: which world the planner thinks in ('true' = the real simulator, 'A' or 'B' = linear model
 *  fitted on data A or B). mode 'mpc': replan every step with a 30-step plan and take its first action;
 *  mode 'open': plan once for all 40 steps and execute it without looking. Seed s uses mulberry32(1000 + s). */
export function episode(kind: Kind, rock: boolean, mode: Mode, seed: number): Episode {
  const rnd = mulberry32(1000 + seed);
  const planF = stepper(kind, rock);
  let s: State = START;
  const path: State[] = [s];
  const plans: State[][] = [];
  const acts: number[] = [];
  const costs: number[] = [];
  if (mode === 'open') {
    const p = plan(rnd, planF, s, T_EP);
    plans.push(rollout(planF, s, p.acts));
    costs.push(p.cost);
    for (const a of p.acts) { s = trueStep(s, a, rock); path.push(s); acts.push(a); }
    return { path, plans, acts, costs };
  }
  for (let t = 0; t < T_EP; t++) {
    const p = plan(rnd, planF, s, H_PLAN);
    plans.push(rollout(planF, s, p.acts));
    costs.push(p.cost);
    s = trueStep(s, p.acts[0], rock);
    path.push(s);
    acts.push(p.acts[0]);
  }
  return { path, plans, acts, costs };
}

/** Summary over seeds 0..n-1: mean final distance, mean closest approach, number of episodes that came within the goal radius. */
export function summary(kind: Kind, rock: boolean, mode: Mode, n: number) {
  let fin = 0, mn = 0, hit = 0, pf = 0;
  for (let sd = 0; sd < n; sd++) {
    const e = episode(kind, rock, mode, sd);
    const ds = e.path.map(dist);
    fin += ds[ds.length - 1];
    const m = Math.min(...ds);
    mn += m;
    if (m <= GOAL_R) hit++;
    if (mode === 'open') pf += dist(e.plans[0][e.plans[0].length - 1]);
  }
  const r4 = (v: number) => Math.round((v / n) * 1e4) / 1e4;
  return { final: r4(fin), min: r4(mn), reached: hit, predFinal: mode === 'open' ? r4(pf) : null };
}
