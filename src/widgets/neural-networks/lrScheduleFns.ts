// P4.14: learning-rate schedules and a small fixed model trained with them.
// The model: a 2-8-1 tanh network on 200 made-up points in an XOR pattern (the data of the P4.13 cell, with spread 0.5),
// plain SGD, batches of 8 taken in order from the (already random) data, cyclically.
import { DATA_X, DATA_Y, INIT_W1, INIT_W2 } from './lrScheduleData';

export const STEPS = 300;
export const BATCH = 8;
export const MOMENTUM = 0; // plain SGD; the update below is the momentum form, which reduces to SGD for 0

export type SchedKey = 'constant' | 'step' | 'exponential' | 'cosine' | 'warmcos' | 'onecycle';
export const SCHED_ORDER: SchedKey[] = ['constant', 'step', 'exponential', 'cosine', 'warmcos', 'onecycle'];
export const SCHED_LABEL: Record<SchedKey, string> = {
  constant: 'Constant', step: 'Step decay', exponential: 'Exponential', cosine: 'Cosine', warmcos: 'Warmup + cosine', onecycle: 'One-cycle',
};

export interface SchedParams {
  peak: number;   // the largest rate, eta_0
  final: number;  // the rate the decay ends at (exponential, cosine, warmup + cosine)
  warmup: number; // warmup steps (warmup + cosine)
  every: number;  // steps between drops (step decay), each drop multiplies the rate by 0.1
}
export const DEFAULTS: SchedParams = { peak: 3, final: 0.001, warmup: 30, every: 100 };

const cosAnneal = (a: number, b: number, frac: number) => b + ((a - b) / 2) * (Math.cos(Math.PI * frac) + 1);

/** The learning rate used for update number t (t = 0, 1, ..., total - 1). */
export function lrAt(kind: SchedKey, p: SchedParams, t: number, total = STEPS): number {
  switch (kind) {
    case 'constant': return p.peak;
    case 'step': return p.peak * 0.1 ** Math.floor(t / p.every);
    case 'exponential': return p.peak * (p.final / p.peak) ** (t / total);
    case 'cosine': return p.final + ((p.peak - p.final) / 2) * (1 + Math.cos((Math.PI * t) / total));
    case 'warmcos': {
      const w = Math.min(p.warmup, total - 1);
      if (w > 0 && t < w) return (p.peak * (t + 1)) / w;
      return p.final + ((p.peak - p.final) / 2) * (1 + Math.cos((Math.PI * (t - w)) / (total - w)));
    }
    case 'onecycle': {
      // PyTorch OneCycleLR defaults: pct_start 0.3, div_factor 25, final_div_factor 1e4, cosine annealing
      const start = p.peak / 25;
      const end = start / 1e4;
      const up = 0.3 * total - 1;
      if (t <= up) return cosAnneal(start, p.peak, t / up);
      return cosAnneal(p.peak, end, (t - up) / (total - 1 - up));
    }
  }
}

export function lrCurve(kind: SchedKey, p: SchedParams, total = STEPS): number[] {
  return Array.from({ length: total }, (_, t) => lrAt(kind, p, t));
}

// ------------------------------------------------------------------ the model
const N = DATA_X.length;
const H = 8;

function lossAll(W1: number[], b1: number[], w2: number[], b2: number): number {
  let s = 0;
  for (let n = 0; n < N; n++) {
    const x0 = DATA_X[n][0], x1 = DATA_X[n][1];
    let z = b2;
    for (let j = 0; j < H; j++) z += Math.tanh(x0 * W1[j] + x1 * W1[H + j] + b1[j]) * w2[j];
    s += Math.max(z, 0) - z * DATA_Y[n] + Math.log1p(Math.exp(-Math.abs(z)));
  }
  return s / N;
}

/** Train with the given rate for each update. Returns the loss on all 200 points before the first update and after each update. */
export function train(lrOf: (t: number) => number, steps = STEPS): number[] {
  const W1: number[] = []; // 2 x 8, row-major: W1[i*8 + j]
  for (let i = 0; i < 2; i++) for (let j = 0; j < H; j++) W1.push(INIT_W1[i][j]);
  const b1 = new Array(H).fill(0);
  const w2 = INIT_W2.slice();
  let b2 = 0;
  const mW1 = new Array(2 * H).fill(0), mb1 = new Array(H).fill(0), mw2 = new Array(H).fill(0);
  let mb2 = 0;
  const out = [lossAll(W1, b1, w2, b2)];
  const h = new Array(H).fill(0);
  for (let t = 0; t < steps; t++) {
    const gW1 = new Array(2 * H).fill(0), gb1 = new Array(H).fill(0), gw2 = new Array(H).fill(0);
    let gb2 = 0;
    for (let k = 0; k < BATCH; k++) {
      const n = (k + t * BATCH) % N;
      const x0 = DATA_X[n][0], x1 = DATA_X[n][1];
      let z = b2;
      for (let j = 0; j < H; j++) { h[j] = Math.tanh(x0 * W1[j] + x1 * W1[H + j] + b1[j]); z += h[j] * w2[j]; }
      const dz = (1 / (1 + Math.exp(-z)) - DATA_Y[n]) / BATCH;
      gb2 += dz;
      for (let j = 0; j < H; j++) {
        gw2[j] += h[j] * dz;
        const dh = dz * w2[j] * (1 - h[j] * h[j]);
        gW1[j] += x0 * dh; gW1[H + j] += x1 * dh; gb1[j] += dh;
      }
    }
    const lr = lrOf(t);
    for (let i = 0; i < 2 * H; i++) { mW1[i] = MOMENTUM * mW1[i] + gW1[i]; W1[i] -= lr * mW1[i]; }
    for (let j = 0; j < H; j++) {
      mb1[j] = MOMENTUM * mb1[j] + gb1[j]; b1[j] -= lr * mb1[j];
      mw2[j] = MOMENTUM * mw2[j] + gw2[j]; w2[j] -= lr * mw2[j];
    }
    mb2 = MOMENTUM * mb2 + gb2; b2 -= lr * mb2;
    out.push(lossAll(W1, b1, w2, b2));
  }
  return out;
}

export const RANGE_STEPS = 150;
export const RANGE_LO = 1e-4;
export const RANGE_HI = 10;
export const rangeLr = (i: number) => RANGE_LO * (RANGE_HI / RANGE_LO) ** (i / (RANGE_STEPS - 1));

export interface RangeResult {
  eta: number[];
  loss: number[];      // loss on all points after the update made with eta[i]
  iMin: number;        // index of the lowest loss
  etaMin: number;
  suggested: number;   // etaMin / 10
  iBlow: number | null; // first index after iMin where the loss is above 1
}
export function rangeTest(): RangeResult {
  const L = train(rangeLr, RANGE_STEPS);
  const loss = L.slice(1);
  const eta = loss.map((_, i) => rangeLr(i));
  let iMin = 0;
  for (let i = 1; i < loss.length; i++) if (loss[i] < loss[iMin]) iMin = i;
  let iBlow: number | null = null;
  for (let i = iMin; i < loss.length; i++) if (loss[i] > 1) { iBlow = i; break; }
  return { eta, loss, iMin, etaMin: eta[iMin], suggested: eta[iMin] / 10, iBlow };
}
