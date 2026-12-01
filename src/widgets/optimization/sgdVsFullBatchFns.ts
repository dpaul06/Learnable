// P1.F4: full-batch gradient descent versus mini-batch SGD on a small made-up linear-regression problem.
// Model y-hat = w x + b, loss on one example (w x + b - y)^2, loss on the data = the average over the N examples.
import { mulberry32 } from '../probability/dice';

/** 32 made-up points (x, y), generated once as y = 1.5 x + 1 plus noise and rounded to 1 decimal. Not real data. */
export const XS = [0.2, 0.3, 0.4, 0.8, 1.0, 1.0, 1.1, 1.1, 1.2, 1.3, 1.3, 1.8, 1.9, 1.9, 2.0, 2.0, 2.1, 2.1, 2.2, 2.4, 2.4, 2.5, 2.5, 3.0, 3.1, 3.1, 3.2, 3.3, 3.4, 3.5, 3.8, 3.8];
export const YS = [1.4, 0.6, 0.9, 3.2, 1.8, 2.5, 3.4, 2.1, 2.7, 3.0, 3.0, 2.6, 3.9, 5.1, 2.6, 4.8, 4.3, 3.6, 6.1, 5.3, 3.5, 4.8, 5.3, 5.3, 6.3, 5.6, 6.4, 7.2, 5.5, 6.4, 6.3, 6.8];
export const N = XS.length;
export const BATCHES = [1, 2, 4, 8, 16, 32];

/** Normal equations for the exact minimum (w*, b*) of the average loss. */
const mx = XS.reduce((a, v) => a + v, 0) / N;
const my = YS.reduce((a, v) => a + v, 0) / N;
const sxx = XS.reduce((a, v) => a + (v - mx) * (v - mx), 0);
const sxy = XS.reduce((a, v, i) => a + (v - mx) * (YS[i] - my), 0);
export const W_STAR = sxy / sxx;
export const B_STAR = my - W_STAR * mx;
export const STAR: [number, number] = [W_STAR, B_STAR];

/** The loss on all the data: the average of (w x + b - y)^2. */
export function loss(w: number, b: number): number {
  let s = 0;
  for (let i = 0; i < N; i++) { const e = w * XS[i] + b - YS[i]; s += e * e; }
  return s / N;
}
export const L_MIN = loss(W_STAR, B_STAR);

/** The curvature of the loss: eigenvalues of the Hessian 2 [[mean x^2, mean x], [mean x, 1]]. */
const mxx = XS.reduce((a, v) => a + v * v, 0) / N;
const tr = 2 * (mxx + 1);
const det = 4 * (mxx - mx * mx);
export const LAM_MAX = tr / 2 + Math.sqrt((tr * tr) / 4 - det);
export const LAM_MIN = tr / 2 - Math.sqrt((tr * tr) / 4 - det);
/** Full-batch gradient descent is stable for step sizes below 2 / (largest curvature). */
export const ETA_STABLE = 2 / LAM_MAX;

export const dist = (p: [number, number]) => Math.hypot(p[0] - W_STAR, p[1] - B_STAR);
export const DIVERGED_LOSS = 1e4;

export type Run = {
  path: [number, number][];     // the start, then the point after every step
  excess: number[];             // loss on ALL the data minus the minimum loss, after every step (same length as path)
  examples: number[];           // examples processed so far (same length as path)
  steps: number;
  diverged: boolean;
  etaEnd: number;               // the step size used in the last step
  batch: number;
};

/** The step size at the moment `examples` examples have been processed: eta, or eta / (1 + epochs / 4) when decaying. */
export const etaAt = (eta: number, examples: number, decay: boolean) => (decay ? eta / (1 + examples / N / 4) : eta);

function finish(path: [number, number][], excess: number[], examples: number[], diverged: boolean, etaEnd: number, batch: number): Run {
  return { path, excess, examples, steps: path.length - 1, diverged, etaEnd, batch };
}

/** Gradient of the average of (w x + b - y)^2 over the examples listed in idx. */
function batchGrad(w: number, b: number, idx: ArrayLike<number>, n: number): [number, number] {
  let gw = 0, gb = 0;
  for (let k = 0; k < n; k++) {
    const i = idx[k];
    const e = w * XS[i] + b - YS[i];
    gw += 2 * e * XS[i];
    gb += 2 * e;
  }
  return [gw / n, gb / n];
}

/** Full-batch gradient descent: every step uses all N examples, so `epochs` epochs are `epochs` steps. */
export function runFull(start: [number, number], eta: number, epochs: number, decay: boolean): Run {
  const all = Array.from({ length: N }, (_, i) => i);
  let [w, b] = start;
  const path: [number, number][] = [[w, b]];
  const excess = [loss(w, b) - L_MIN];
  const examples = [0];
  let etaEnd = eta;
  for (let t = 0; t < epochs; t++) {
    const [gw, gb] = batchGrad(w, b, all, N);
    etaEnd = etaAt(eta, t * N, decay);
    w -= etaEnd * gw; b -= etaEnd * gb;
    const L = loss(w, b);
    path.push([w, b]); excess.push(L - L_MIN); examples.push((t + 1) * N);
    if (!Number.isFinite(L) || L > DIVERGED_LOSS) return finish(path, excess, examples, true, etaEnd, N);
  }
  return finish(path, excess, examples, false, etaEnd, N);
}

/** Mini-batch SGD with batch size B (B divides N). With `replace` false, every epoch shuffles the examples and cuts them into
 *  N/B batches (sampling without replacement within the epoch); with B = N the batch is simply all the examples, so the run is
 *  identical to full-batch gradient descent. With `replace` true, each batch is B independent draws from the N examples. */
export function runSgd(start: [number, number], B: number, eta: number, epochs: number, decay: boolean, seed: number, replace: boolean): Run {
  const rnd = mulberry32(seed);
  const per = Math.floor(N / B);
  let [w, b] = start;
  const path: [number, number][] = [[w, b]];
  const excess = [loss(w, b) - L_MIN];
  const examples = [0];
  let etaEnd = eta;
  let seen = 0;
  const perm = Array.from({ length: N }, (_, i) => i);
  const batch = new Array<number>(B);
  for (let e = 0; e < epochs; e++) {
    if (!replace && B < N) {
      for (let i = 0; i < N; i++) perm[i] = i;
      for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    }
    for (let j = 0; j < per; j++) {
      if (replace) for (let k = 0; k < B; k++) batch[k] = Math.floor(rnd() * N);
      else { for (let k = 0; k < B; k++) batch[k] = perm[j * B + k]; if (B < N) batch.sort((p, q) => p - q); }
      etaEnd = etaAt(eta, seen, decay);
      const [gw, gb] = batchGrad(w, b, batch, B);
      w -= etaEnd * gw; b -= etaEnd * gb;
      seen += B;
      const L = loss(w, b);
      path.push([w, b]); excess.push(L - L_MIN); examples.push(seen);
      if (!Number.isFinite(L) || L > DIVERGED_LOSS) return finish(path, excess, examples, true, etaEnd, B);
    }
  }
  return finish(path, excess, examples, false, etaEnd, B);
}

/** The distances from the exact minimum over the last epoch of a run (min, mean, max). */
export function lastEpochDist(run: Run): { min: number; mean: number; max: number } {
  const per = Math.max(1, Math.round(N / run.batch));
  const pts = run.path.slice(Math.max(0, run.path.length - per));
  const d = pts.map(dist);
  return { min: Math.min(...d), mean: d.reduce((a, v) => a + v, 0) / d.length, max: Math.max(...d) };
}

/** Final distance to the minimum for seeds 1..n with the same settings: sorted, plus how many diverged. */
export function seedSpread(start: [number, number], B: number, eta: number, epochs: number, decay: boolean, replace: boolean, n = 20) {
  const d: number[] = [];
  let bad = 0;
  for (let s = 1; s <= n; s++) {
    const r = runSgd(start, B, eta, epochs, decay, s, replace);
    if (r.diverged) bad++; else d.push(dist(r.path[r.path.length - 1]));
  }
  d.sort((a, b) => a - b);
  const median = d.length ? (d.length % 2 ? d[(d.length - 1) / 2] : (d[d.length / 2 - 1] + d[d.length / 2]) / 2) : NaN;
  return { n, bad, median, lo: d[0] ?? NaN, hi: d[d.length - 1] ?? NaN };
}

export const XR: [number, number] = [-0.6, 3.8];
export const YR: [number, number] = [-0.9, 3.5];
/** Contour levels of the loss, as excess over the minimum loss. */
export const LEVEL_EXCESS = [0.1, 0.5, 1.5, 4, 8, 14, 22];
export const LEVELS = LEVEL_EXCESS.map((v) => L_MIN + v);
