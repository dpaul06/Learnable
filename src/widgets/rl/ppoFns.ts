// P9.7: pure functions of the PPO clipping plot and of the GAE worked example (compared with tests/data/P9.7-reference.py).
// L^CLIP for one sample (Schulman et al., 2017, Eq. 7): min(r A, clip(r, 1 - eps, 1 + eps) A).

export const clipTo = (r: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, r));

/** The unclipped term L^CPI = r A of one sample. */
export const unclipped = (r: number, A: number) => r * A;
/** The clipped term clip(r, 1 - eps, 1 + eps) A. */
export const clippedTerm = (r: number, A: number, eps: number) => clipTo(r, 1 - eps, 1 + eps) * A;
/** L^CLIP of one sample. */
export const lClip = (r: number, A: number, eps: number) => Math.min(unclipped(r, A), clippedTerm(r, A, eps));

/** d L^CLIP / d r: A where the min picks r A, 0 on the flat side. */
export function slope(r: number, A: number, eps: number): number {
  if (A > 0) return r <= 1 + eps ? A : 0; // on the edge the two terms are equal: take the unclipped slope
  if (A < 0) return r >= 1 - eps ? A : 0;
  return 0;
}

export type Region = 'inside' | 'flat' | 'undo';
/** inside: r within [1 - eps, 1 + eps]; flat: clipped, zero gradient; undo: outside the range on the side where the min keeps the gradient. */
export function region(r: number, A: number, eps: number): Region {
  if (r >= 1 - eps && r <= 1 + eps) return 'inside';
  if (A > 0) return r > 1 + eps ? 'flat' : 'undo';
  if (A < 0) return r < 1 - eps ? 'flat' : 'undo';
  return 'flat';
}

/** GAE (Schulman et al., 2016, Eq. 16): A_t = sum_l (gamma lambda)^l delta_{t+l}; v has one entry per step, vLast is the value after the last step. */
export function gae(rewards: number[], v: number[], vLast: number, gamma: number, lambda: number): { delta: number[]; adv: number[] } {
  const T = rewards.length;
  const delta = rewards.map((r, t) => r + gamma * (t + 1 < T ? v[t + 1] : vLast) - v[t]);
  const adv = new Array<number>(T).fill(0);
  let acc = 0;
  for (let t = T - 1; t >= 0; t--) { acc = delta[t] + gamma * lambda * acc; adv[t] = acc; }
  return { delta, adv };
}
