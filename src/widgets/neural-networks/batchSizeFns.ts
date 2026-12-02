// P4.15: logistic regression on made-up 2-D data, trained with plain mini-batch SGD at a chosen batch size B.
// tests/data/P4.15-reference.py is the NumPy reference these functions are tested against.
import { mulberry32 } from '../probability/dice';

export const N = 256;               // training examples
export const EPOCHS = 20;           // fixed budget: 20 passes = 5120 examples seen
export const BUDGET = N * EPOCHS;
export const BREF = 8;              // the batch size at which "scale η with B" uses η0 unchanged
export const DATA_SEED = 7;
export const RUN_SEED = 1;
export const W0 = [-2, 2, 0];
export const BATCH_SIZES = [1, 2, 4, 8, 16, 32, 64, 128, 256];
export const NEAR = 0.05;

export type Data = { X: Float64Array; y: Float64Array };

/** Two overlapping blobs, centres (±1.5, ±1.2), standard deviation 2 in each coordinate. */
export function makeData(): Data {
  const r = mulberry32(DATA_SEED);
  const X = new Float64Array(N * 2);
  const y = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const c = r() < 0.5 ? 1 : 0;
    const u1 = Math.max(r(), 1e-12);
    const u2 = r();
    const rad = Math.sqrt(-2 * Math.log(u1));
    const n1 = rad * Math.cos(2 * Math.PI * u2);
    const n2 = rad * Math.sin(2 * Math.PI * u2);
    const s = c ? 1 : -1;
    X[2 * i] = s * 1.5 + 2 * n1;
    X[2 * i + 1] = s * 1.2 + 2 * n2;
    y[i] = c;
  }
  return { X, y };
}

const softplus = (z: number) => (z > 0 ? z + Math.log1p(Math.exp(-z)) : Math.log1p(Math.exp(z)));

export function fullLoss(w: number[], d: Data): number {
  let s = 0;
  for (let i = 0; i < N; i++) {
    const z = d.X[2 * i] * w[0] + d.X[2 * i + 1] * w[1] + w[2];
    s += softplus(z) - d.y[i] * z;
  }
  return s / N;
}

/** The lowest possible average loss (Newton's method on the 3 weights). */
export function optimum(d: Data): { w: number[]; loss: number; lamMax: number } {
  let w = [0, 0, 0];
  let lamMax = 0;
  for (let it = 0; it < 60; it++) {
    const g = [0, 0, 0];
    const H = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let i = 0; i < N; i++) {
      const a = [d.X[2 * i], d.X[2 * i + 1], 1];
      const p = 1 / (1 + Math.exp(-(a[0] * w[0] + a[1] * w[1] + w[2])));
      for (let r = 0; r < 3; r++) {
        g[r] += (a[r] * (p - d.y[i])) / N;
        for (let c = 0; c < 3; c++) H[r][c] += (a[r] * a[c] * p * (1 - p)) / N;
      }
    }
    const dw = solve3(H, g);
    w = w.map((v, k) => v - dw[k]);
    lamMax = maxEig3(H);
  }
  return { w, loss: fullLoss(w, d), lamMax };
}

function solve3(H: number[][], g: number[]): number[] {
  const A = H.map((r, i) => [...r, g[i]]);
  for (let c = 0; c < 3; c++) {
    let p = c;
    for (let r = c + 1; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = c + 1; r < 3; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < 4; k++) A[r][k] -= f * A[c][k];
    }
  }
  const x = [0, 0, 0];
  for (let r = 2; r >= 0; r--) {
    let s = A[r][3];
    for (let k = r + 1; k < 3; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

function maxEig3(H: number[][]): number {
  let v = [1, 1, 1];
  let lam = 0;
  for (let i = 0; i < 200; i++) {
    const u = H.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]);
    lam = Math.hypot(u[0], u[1], u[2]);
    v = u.map((q) => q / lam);
  }
  return lam;
}

export type Run = {
  B: number;
  eta: number;
  stepsPerEpoch: number;
  steps: number;
  batchLoss: Float64Array;       // the loss on each step's own batch, before the step
  ckSteps: number[];             // steps at which the loss on all N examples was recorded (1-based: after that many steps)
  ckLoss: number[];
  final: number;                 // loss on all N examples after the last step
};

/** Learning rate actually used: η0, or η0·B/BREF when the linear scaling rule is on. */
export const etaFor = (B: number, eta0: number, scale: boolean) => (scale ? (eta0 * B) / BREF : eta0);

export const DENSE = 2000;          // the loss on all N points is recorded after every step up to this step, then on a log grid
export function checkpoints(steps: number): number[] {
  const set = new Set<number>();
  for (let t = 1; t <= Math.min(steps, DENSE); t++) set.add(t);
  if (steps > DENSE) {
    for (let k = 0; k < 80; k++) set.add(Math.round(DENSE * Math.pow(steps / DENSE, k / 79)));
    set.add(steps);
  }
  return [...set].sort((a, b) => a - b);
}

/** First recorded step whose loss on all N points is within NEAR of the lowest possible loss, or null. */
export function reachStep(r: Run, lowest: number): number | null {
  for (let i = 0; i < r.ckLoss.length; i++) if (r.ckLoss[i] <= lowest + NEAR) return r.ckSteps[i];
  return null;
}

/** Plain mini-batch SGD with shuffled epochs (Fisher-Yates from mulberry32), for EPOCHS epochs. */
export function run(d: Data, B: number, eta: number, seed = RUN_SEED, epochs = EPOCHS): Run {
  const r = mulberry32(seed);
  const spe = Math.floor(N / B);
  const steps = spe * epochs;
  const w = [...W0];
  const batchLoss = new Float64Array(steps);
  const ck = checkpoints(steps);
  const ckLoss: number[] = [];
  let ci = 0;
  let t = 0;
  const perm = new Array<number>(N);
  for (let e = 0; e < epochs; e++) {
    for (let i = 0; i < N; i++) perm[i] = i;      // each epoch shuffles the identity order afresh
    for (let i = N - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      const tmp = perm[i]; perm[i] = perm[j]; perm[j] = tmp;
    }
    for (let s = 0; s < spe; s++) {
      let g0 = 0, g1 = 0, g2 = 0, L = 0;
      for (let q = s * B; q < (s + 1) * B; q++) {
        const i = perm[q];
        const z = d.X[2 * i] * w[0] + d.X[2 * i + 1] * w[1] + w[2];
        L += softplus(z) - d.y[i] * z;
        const dz = 1 / (1 + Math.exp(-z)) - d.y[i];
        g0 += dz * d.X[2 * i];
        g1 += dz * d.X[2 * i + 1];
        g2 += dz;
      }
      batchLoss[t] = L / B;
      w[0] -= (eta * g0) / B;
      w[1] -= (eta * g1) / B;
      w[2] -= (eta * g2) / B;
      t++;
      if (ci < ck.length && ck[ci] === t) { ckLoss.push(fullLoss(w, d)); ci++; }
    }
  }
  return { B, eta, stepsPerEpoch: spe, steps, batchLoss, ckSteps: ck, ckLoss, final: ckLoss[ckLoss.length - 1] };
}
