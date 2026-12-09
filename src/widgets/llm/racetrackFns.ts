// P10.D6 toy racetrack. A 9 by 5 grid, start on the left, finish on the right.
// Three one-time "route" targets lie on the straight path. One "lagoon" target lies off the route and pays +1
// every time the agent ENTERS it (it respawns at once). Finishing ends the episode.
// Reward = points + bonus * [finished] - penalty * (steps taken). Horizon H = 20 steps.
// The best episode is found exactly by dynamic programming over (time, position, route targets taken).
// This is the author's own schematic, not the CoastRunners game. Cross-checked against scripts/p10-d6-racetrack.py.

export const W = 9;
export const H_GRID = 5;
export const HORIZON = 20;
export const START: [number, number] = [0, 2];
export const FINISH: [number, number] = [8, 2];
export const ROUTE: [number, number][] = [
  [2, 2],
  [4, 2],
  [6, 2],
];
export const LAGOON: [number, number] = [4, 0];
export const FASTEST = 8; // fewest steps to the finish: |8 - 0| on a free row

const MOVES: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export type Plan = {
  total: number; // best total reward
  path: [number, number][]; // positions at step 0, 1, ...
  pointsAt: number[]; // target points collected after step i (cumulative), index 0 = 0
  finished: boolean;
  steps: number;
  points: number;
};

export function solve(bonus: number, penalty: number, horizon = HORIZON): Plan {
  // memo[t][x][y][mask] -> [value, nx, ny, nmask]
  const memo = new Map<number, [number, number, number, number]>();
  const key = (t: number, x: number, y: number, m: number) => ((t * W + x) * H_GRID + y) * 8 + m;
  const routeIndex = (x: number, y: number) => ROUTE.findIndex((r) => r[0] === x && r[1] === y);

  function V(t: number, x: number, y: number, m: number): [number, number, number, number] {
    if (t === horizon) return [0, -1, -1, 0];
    const k = key(t, x, y, m);
    const hit = memo.get(k);
    if (hit) return hit;
    let best: [number, number, number, number] | null = null;
    for (const [dx, dy] of MOVES) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H_GRID) continue;
      let r = -penalty;
      let nm = m;
      if (nx === LAGOON[0] && ny === LAGOON[1]) r += 1;
      const ri = routeIndex(nx, ny);
      if (ri >= 0 && ((m >> ri) & 1) === 0) {
        r += 1;
        nm = m | (1 << ri);
      }
      let val: number;
      if (nx === FINISH[0] && ny === FINISH[1]) {
        r += bonus;
        val = r;
      } else {
        val = r + V(t + 1, nx, ny, nm)[0];
      }
      if (best === null || val > best[0] + 1e-9) best = [val, nx, ny, nm];
    }
    memo.set(k, best!);
    return best!;
  }

  const path: [number, number][] = [[START[0], START[1]]];
  const pointsAt = [0];
  let x = START[0];
  let y = START[1];
  let m = 0;
  let pts = 0;
  let finished = false;
  for (let t = 0; t < horizon; t++) {
    const [, nx, ny, nm] = V(t, x, y, m);
    if (nx === LAGOON[0] && ny === LAGOON[1]) pts += 1;
    if (nm !== m) pts += 1;
    x = nx;
    y = ny;
    m = nm;
    path.push([x, y]);
    pointsAt.push(pts);
    if (x === FINISH[0] && y === FINISH[1]) {
      finished = true;
      break;
    }
  }
  const total = V(0, START[0], START[1], 0)[0];
  return { total: Math.round(total * 1e6) / 1e6, path, pointsAt, finished, steps: path.length - 1, points: pts };
}

// What the plan did, in plain words (the status line of the widget).
export function verdict(p: Plan): { key: 'never' | 'late' | 'fast' | 'slow'; text: string } {
  if (!p.finished) {
    return { key: 'never', text: `Never finishes. It keeps re-entering the lagoon and collects ${p.points} points. The race is not won.` };
  }
  if (p.steps <= FASTEST) {
    return { key: 'fast', text: `Finishes in ${p.steps} steps, the fastest possible, with ${p.points} points on the way.` };
  }
  if (p.steps >= HORIZON) {
    return { key: 'late', text: `Collects points at the lagoon, then finishes at the very last step (step ${p.steps}) with ${p.points} points.` };
  }
  return { key: 'slow', text: `Finishes at step ${p.steps} with ${p.points} points, after detours.` };
}

export const PRESETS = [
  { id: 'points', name: 'Points only', bonus: 0, penalty: 0 },
  { id: 'bonus', name: 'Add a finish bonus', bonus: 20, penalty: 0 },
  { id: 'weak', name: 'Add a small time cost', bonus: 20, penalty: 0.3 },
  { id: 'strong', name: 'Add a larger time cost', bonus: 20, penalty: 0.6 },
] as const;

export function fmtNum(v: number): string {
  const r = Math.round(v * 100) / 100;
  return (Object.is(r, -0) ? 0 : r).toString().replace('-', '−');
}
