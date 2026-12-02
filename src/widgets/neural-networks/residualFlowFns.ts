// P4.20: a deep stack of blocks, with and without skip connections, and a tiny training run. Kept apart from the Svelte file so
// tests can compare it with a NumPy reference (tests/data/P4.20-reference.py).
// Model: h0 = E [x; 1] (12 units), L blocks, yhat = r . hL, loss = mean over 32 samples of (yhat - y)^2.
// Block branch: F(h) = W2 relu(W1 h). Plain block: h <- F(h). Residual block: h <- h + F(h).
// Weights: W1 ~ N(0, 2 g^2 / 12) (He), W2 ~ N(0, g^2 / 12) (times 1/sqrt(L) for the branch scale, 0 for zero-init).
import { mulberry32 } from '../probability/dice';

export const N = 12;
export const B = 32;
export const MAX_BLOCKS = 24;
export const STEPS = 300;
export const DIVERGED = 1e6;

function normals(rnd: () => number, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const u1 = 1 - rnd();
    const u2 = rnd();
    out[i] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }
  return out;
}

export type Opts = { blocks: number; g: number; zero: boolean; scaled: boolean; seed: number };
type Params = { E: Float64Array; W1: Float64Array[]; W2: Float64Array[]; r: Float64Array };

const cache = new Map<number, { X: Float64Array; y: Float64Array; raw1: Float64Array[]; raw2: Float64Array[]; E: Float64Array; r: Float64Array }>();
function draws(seed: number) {
  let d = cache.get(seed);
  if (!d) {
    const x = normals(mulberry32(seed * 1000 + 900), 2 * B);
    const X = new Float64Array(3 * B); // rows: x1, x2, 1
    const y = new Float64Array(B);
    for (let b = 0; b < B; b++) {
      X[b] = x[b];
      X[B + b] = x[B + b];
      X[2 * B + b] = 1;
      y[b] = Math.sin(2 * x[b]) + 0.5 * x[B + b] * x[B + b] - 0.25;
    }
    const raw1: Float64Array[] = [];
    const raw2: Float64Array[] = [];
    for (let l = 1; l <= MAX_BLOCKS; l++) {
      raw1.push(normals(mulberry32(seed * 1000 + l), N * N));
      raw2.push(normals(mulberry32(seed * 1000 + 100 + l), N * N));
    }
    const E = normals(mulberry32(seed * 1000 + 800), N * 3);
    for (let i = 0; i < E.length; i++) E[i] /= Math.sqrt(3);
    const r = normals(mulberry32(seed * 1000 + 850), N);
    for (let i = 0; i < N; i++) r[i] /= Math.sqrt(N);
    d = { X, y, raw1, raw2, E, r };
    if (cache.size > 6) cache.clear();
    cache.set(seed, d);
  }
  return d;
}

export function makeParams(o: Opts): Params {
  const d = draws(o.seed);
  const s1 = o.g * Math.sqrt(2 / N);
  const s2 = o.zero ? 0 : o.g * Math.sqrt(1 / N) * (o.scaled ? 1 / Math.sqrt(o.blocks) : 1);
  const W1: Float64Array[] = [];
  const W2: Float64Array[] = [];
  for (let l = 0; l < o.blocks; l++) {
    W1.push(d.raw1[l].map((v) => v * s1));
    W2.push(d.raw2[l].map((v) => v * s2));
  }
  return { E: Float64Array.from(d.E), W1, W2, r: Float64Array.from(d.r) };
}

// out (N x B) = W (N x N) @ H (N x B)
function mm(W: Float64Array, H: Float64Array, out: Float64Array) {
  out.fill(0);
  for (let i = 0; i < N; i++) {
    const oi = i * B;
    for (let k = 0; k < N; k++) {
      const w = W[i * N + k];
      if (w === 0) continue;
      const hk = k * B;
      for (let b = 0; b < B; b++) out[oi + b] += w * H[hk + b];
    }
  }
}
// out (N x B) = W^T @ G
function mmT(W: Float64Array, G: Float64Array, out: Float64Array) {
  out.fill(0);
  for (let k = 0; k < N; k++) {
    const gk = k * B;
    for (let i = 0; i < N; i++) {
      const w = W[k * N + i];
      if (w === 0) continue;
      const oi = i * B;
      for (let b = 0; b < B; b++) out[oi + b] += w * G[gk + b];
    }
  }
}
// acc (N x N) += A (N x B) @ C (N x B)^T
function outerAdd(A: Float64Array, C: Float64Array, acc: Float64Array) {
  for (let i = 0; i < N; i++)
    for (let k = 0; k < N; k++) {
      let s = 0;
      for (let b = 0; b < B; b++) s += A[i * B + b] * C[k * B + b];
      acc[i * N + k] = s;
    }
}

export class Net {
  P: Params;
  skip: boolean;
  blocks: number;
  seed: number;
  private hs: Float64Array[] = [];
  private zs: Float64Array[] = [];
  private as: Float64Array[] = [];
  private tmp = new Float64Array(N * B);
  constructor(o: Opts, skip: boolean) {
    this.P = makeParams(o);
    this.skip = skip;
    this.blocks = o.blocks;
    this.seed = o.seed;
    for (let l = 0; l <= o.blocks; l++) this.hs.push(new Float64Array(N * B));
    for (let l = 0; l < o.blocks; l++) {
      this.zs.push(new Float64Array(N * B));
      this.as.push(new Float64Array(N * B));
    }
  }
  /** Forward pass, backward pass and loss. Returns the loss; gradH[l] is the length of dL/dh_l for l = 0..blocks; grads are filled when asked. */
  run(grads?: { E: Float64Array; W1: Float64Array[]; W2: Float64Array[]; r: Float64Array }): { loss: number; gradH: number[] } {
    const { X, y } = draws(this.seed);
    const P = this.P;
    const L = this.blocks;
    const h0 = this.hs[0];
    for (let i = 0; i < N; i++)
      for (let b = 0; b < B; b++) h0[i * B + b] = P.E[i * 3] * X[b] + P.E[i * 3 + 1] * X[B + b] + P.E[i * 3 + 2];
    for (let l = 0; l < L; l++) {
      const h = this.hs[l];
      const z = this.zs[l];
      const a = this.as[l];
      const nxt = this.hs[l + 1];
      mm(P.W1[l], h, z);
      for (let i = 0; i < N * B; i++) a[i] = z[i] > 0 ? z[i] : 0;
      mm(P.W2[l], a, nxt);
      if (this.skip) for (let i = 0; i < N * B; i++) nxt[i] += h[i];
    }
    const hL = this.hs[L];
    const dy = new Float64Array(B);
    let loss = 0;
    for (let b = 0; b < B; b++) {
      let yh = 0;
      for (let i = 0; i < N; i++) yh += P.r[i] * hL[i * B + b];
      const e = yh - y[b];
      loss += e * e;
      dy[b] = (2 * e) / B;
    }
    loss /= B;
    const gradH = new Array<number>(L + 1).fill(0);
    if (!Number.isFinite(loss)) return { loss, gradH };
    let G = new Float64Array(N * B);
    for (let i = 0; i < N; i++) for (let b = 0; b < B; b++) G[i * B + b] = P.r[i] * dy[b];
    const norm = (v: Float64Array) => {
      let s = 0;
      for (let i = 0; i < v.length; i++) s += v[i] * v[i];
      return Math.sqrt(s);
    };
    gradH[L] = norm(G);
    if (grads) for (let i = 0; i < N; i++) { let s = 0; for (let b = 0; b < B; b++) s += hL[i * B + b] * dy[b]; grads.r[i] = s; }
    const da = new Float64Array(N * B);
    const back = new Float64Array(N * B);
    for (let l = L - 1; l >= 0; l--) {
      if (grads) outerAdd(G, this.as[l], grads.W2[l]);
      mmT(P.W2[l], G, da);
      const z = this.zs[l];
      for (let i = 0; i < N * B; i++) if (!(z[i] > 0)) da[i] = 0;
      if (grads) outerAdd(da, this.hs[l], grads.W1[l]);
      mmT(P.W1[l], da, back);
      if (this.skip) { const nG = new Float64Array(N * B); for (let i = 0; i < N * B; i++) nG[i] = G[i] + back[i]; G = nG; }
      else G = Float64Array.from(back);
      gradH[l] = norm(G);
    }
    if (grads) {
      for (let i = 0; i < N; i++)
        for (let k = 0; k < 3; k++) {
          let s = 0;
          for (let b = 0; b < B; b++) s += G[i * B + b] * X[k * B + b];
          grads.E[i * 3 + k] = s;
        }
    }
    return { loss, gradH };
  }
}

/** One forward/backward pass at initialization: the length of dL/dh_l for l = 0..blocks, and the loss. */
export function gradientBars(o: Opts, skip: boolean): { loss: number; gradH: number[] } {
  return new Net(o, skip).run();
}

/** Plain gradient descent with learning rate lr. losses[t] is the loss before step t; stops early when the loss passes DIVERGED. */
export class Trainer {
  net: Net;
  lr: number;
  losses: number[] = [];
  diverged = false;
  private grads: { E: Float64Array; W1: Float64Array[]; W2: Float64Array[]; r: Float64Array };
  constructor(o: Opts, skip: boolean, lr: number) {
    this.net = new Net(o, skip);
    this.lr = lr;
    this.grads = { E: new Float64Array(N * 3), W1: [], W2: [], r: new Float64Array(N) };
    for (let l = 0; l < o.blocks; l++) { this.grads.W1.push(new Float64Array(N * N)); this.grads.W2.push(new Float64Array(N * N)); }
  }
  get done() { return this.diverged || this.losses.length > STEPS; }
  /** Run up to n more steps. */
  advance(n: number) {
    const P = this.net.P;
    for (let k = 0; k < n && !this.done; k++) {
      const { loss } = this.net.run(this.grads);
      this.losses.push(loss);
      if (!Number.isFinite(loss) || loss > DIVERGED) { this.diverged = true; return; }
      if (this.losses.length > STEPS) return; // the loss after the last step has been recorded
      const lr = this.lr;
      for (let i = 0; i < P.E.length; i++) P.E[i] -= lr * this.grads.E[i];
      for (let i = 0; i < N; i++) P.r[i] -= lr * this.grads.r[i];
      for (let l = 0; l < this.net.blocks; l++) {
        const a = P.W1[l], ga = this.grads.W1[l], b = P.W2[l], gb = this.grads.W2[l];
        for (let i = 0; i < N * N; i++) { a[i] -= lr * ga[i]; b[i] -= lr * gb[i]; }
      }
    }
  }
}
