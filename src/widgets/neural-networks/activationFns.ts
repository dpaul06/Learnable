// P4.4: activation functions, their derivatives, and a tiny seeded network, kept apart from the Svelte files so tests can check them.
import { mulberry32 } from '../probability/dice';

export type ActId = 'step' | 'sigmoid' | 'tanh' | 'relu' | 'leaky' | 'softplus' | 'elu' | 'gelu' | 'silu';
export type Act = {
  id: ActId;
  name: string;
  f: (z: number) => number;
  /** derivative; at a corner or jump the value is the convention PyTorch uses (ReLU 0, Leaky ReLU its slope on the left) */
  df: (z: number) => number;
};

export const LEAKY_SLOPE = 0.01;
export const ELU_ALPHA = 1;

const sig = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** erf to about 1e-16: the all-positive series e^(-x^2) * 2/sqrt(pi) * sum 2^n x^(2n+1) / (1*3*...*(2n+1)). */
export function erf(x: number): number {
  const ax = Math.abs(x);
  if (ax >= 6) return Math.sign(x);
  let term = ax;
  let sum = ax;
  for (let n = 1; n < 400; n++) {
    term *= (2 * ax * ax) / (2 * n + 1);
    sum += term;
    if (term < sum * 1e-17) break;
  }
  return Math.sign(x) * ((2 / Math.sqrt(Math.PI)) * Math.exp(-ax * ax) * sum);
}
const phi = (z: number) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);

// Phi on a fine grid, evaluated with the exact series above, then cubic Hermite interpolation (Phi' = phi): the error is below 1e-10.
const PH_LIM = 8;
const PH_RES = 256;
let phiTable: Float64Array | null = null;
function Phi(z: number): number {
  if (z <= -PH_LIM) return 0;
  if (z >= PH_LIM) return 1;
  if (!phiTable) {
    phiTable = new Float64Array(2 * PH_LIM * PH_RES + 1);
    for (let i = 0; i < phiTable.length; i++) phiTable[i] = 0.5 * (1 + erf((-PH_LIM + i / PH_RES) / Math.SQRT2));
  }
  const u = (z + PH_LIM) * PH_RES;
  const i = Math.min(Math.floor(u), phiTable.length - 2);
  const t = u - i;
  const h = 1 / PH_RES;
  const x0 = -PH_LIM + i * h;
  const t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * phiTable[i] + (t3 - 2 * t2 + t) * h * phi(x0) + (-2 * t3 + 3 * t2) * phiTable[i + 1] + (t3 - t2) * h * phi(x0 + h);
}

export const ACTS: Act[] = [
  { id: 'step', name: 'Step', f: (z) => (z >= 0 ? 1 : 0), df: () => 0 },
  { id: 'sigmoid', name: 'Sigmoid', f: sig, df: (z) => sig(z) * (1 - sig(z)) },
  { id: 'tanh', name: 'tanh', f: Math.tanh, df: (z) => 1 - Math.tanh(z) ** 2 },
  { id: 'relu', name: 'ReLU', f: (z) => Math.max(0, z), df: (z) => (z > 0 ? 1 : 0) },
  { id: 'leaky', name: 'Leaky ReLU', f: (z) => (z > 0 ? z : LEAKY_SLOPE * z), df: (z) => (z > 0 ? 1 : LEAKY_SLOPE) },
  { id: 'softplus', name: 'Softplus', f: (z) => Math.max(z, 0) + Math.log1p(Math.exp(-Math.abs(z))), df: sig },
  { id: 'elu', name: 'ELU', f: (z) => (z > 0 ? z : ELU_ALPHA * Math.expm1(z)), df: (z) => (z > 0 ? 1 : ELU_ALPHA * Math.exp(z)) },
  { id: 'gelu', name: 'GELU', f: (z) => z * Phi(z), df: (z) => Phi(z) + z * phi(z) },
  { id: 'silu', name: 'SiLU', f: (z) => z * sig(z), df: (z) => sig(z) * (1 + z * (1 - sig(z))) },
];
export const actById = (id: ActId): Act => ACTS.find((a) => a.id === id)!;

// ---------- the tiny network ----------

export const N_POINTS = 80;
export const STEPS = 500;
export const SNAP_EVERY = 10;
export const LR = 1;
export const TINY_SIZES = [2, 8, 8, 1];
export const DEEP_SIZES = [2, 8, 8, 8, 8, 8, 8, 1];
export const EXTENT = 3; // the plane shows [-3, 3] in both directions

/** Made-up task: class 0 is a disc around the origin (radius 0.4 to 1.4), class 1 is a ring around it (radius 1.9 to 2.8). */
export function makeData(): { X: number[][]; y: number[] } {
  const r = mulberry32(7);
  const X: number[][] = [];
  const y: number[] = [];
  for (let i = 0; i < N_POINTS; i++) {
    const cls = i % 2;
    const rad = cls === 0 ? 0.4 + 1.0 * r() : 1.9 + 0.9 * r();
    const th = 2 * Math.PI * r();
    X.push([rad * Math.cos(th), rad * Math.sin(th)]);
    y.push(cls);
  }
  return { X, y };
}

export type Net = { W: number[][][]; b: number[][] }; // W[l][i][j]: from unit i of layer l to unit j of layer l+1

/** Glorot-uniform weights (limit sqrt(6 / (fan_in + fan_out))), zero biases, drawn in a fixed order from a seeded generator. */
export function initNet(sizes: number[], seed = 11): Net {
  const r = mulberry32(seed);
  const W: number[][][] = [];
  const b: number[][] = [];
  for (let l = 0; l < sizes.length - 1; l++) {
    const lim = Math.sqrt(6 / (sizes[l] + sizes[l + 1]));
    W.push(Array.from({ length: sizes[l] }, () => Array.from({ length: sizes[l + 1] }, () => (2 * r() - 1) * lim)));
    b.push(new Array(sizes[l + 1]).fill(0));
  }
  return { W, b };
}
export const cloneNet = (n: Net): Net => ({ W: n.W.map((m) => m.map((row) => row.slice())), b: n.b.map((v) => v.slice()) });

/** Forward pass for one point; hidden layers use `act`, the output is a sigmoid (probability of class 1). Returns the activations and pre-activations. */
function forward(net: Net, act: Act, x: number[]) {
  const A: number[][] = [x];
  const Z: number[][] = [];
  const L = net.W.length;
  for (let l = 0; l < L; l++) {
    const prev = A[l];
    const nOut = net.b[l].length;
    const z = new Array<number>(nOut);
    for (let j = 0; j < nOut; j++) {
      let s = net.b[l][j];
      for (let i = 0; i < prev.length; i++) s += prev[i] * net.W[l][i][j];
      z[j] = s;
    }
    Z.push(z);
    A.push(l < L - 1 ? z.map(act.f) : z.map(sig));
  }
  return { A, Z };
}

export const predict = (net: Net, act: Act, x: number[]): number => forward(net, act, x).A[net.W.length][0];

/** Average binary cross-entropy (with the same 1e-12 guard as the NumPy reference) and the gradient for every weight and bias. */
export function lossAndGrads(net: Net, act: Act, X: number[][], y: number[]) {
  const L = net.W.length;
  const gW = net.W.map((m) => m.map((row) => row.map(() => 0)));
  const gb = net.b.map((v) => v.map(() => 0));
  let loss = 0;
  const n = X.length;
  for (let k = 0; k < n; k++) {
    const { A, Z } = forward(net, act, X[k]);
    const p = A[L][0];
    loss += -(y[k] * Math.log(p + 1e-12) + (1 - y[k]) * Math.log(1 - p + 1e-12));
    let d = [(p - y[k]) / n];
    for (let l = L - 1; l >= 0; l--) {
      const prev = A[l];
      for (let j = 0; j < d.length; j++) {
        gb[l][j] += d[j];
        for (let i = 0; i < prev.length; i++) gW[l][i][j] += prev[i] * d[j];
      }
      if (l > 0) {
        const nd = new Array<number>(prev.length).fill(0);
        for (let i = 0; i < prev.length; i++) {
          let s = 0;
          for (let j = 0; j < d.length; j++) s += d[j] * net.W[l][i][j];
          nd[i] = s * act.df(Z[l - 1][i]);
        }
        d = nd;
      }
    }
  }
  return { loss: loss / n, gW, gb };
}

export type TinyRun = {
  /** loss after s steps, s = 0..STEPS */
  losses: number[];
  /** the weights after s steps for s = 0, SNAP_EVERY, 2*SNAP_EVERY, ... */
  snaps: Net[];
};

export type Trainer = { advance: (nSteps: number) => boolean; done: () => boolean; stepsDone: () => number; run: TinyRun };

/**
 * Full-batch gradient descent for `steps` steps from the fixed start, in pieces: `advance(n)` does up to n more steps (so a page can
 * yield between pieces) and returns true when finished. The arithmetic is the same as in lossAndGrads, written with flat typed arrays
 * and no per-point allocation so that a new activation trains quickly on a phone.
 */
export function startTraining(actId: ActId, steps = STEPS): Trainer {
  const act = actById(actId);
  const { X, y } = makeData();
  const net0 = initNet(TINY_SIZES);
  const sizes = TINY_SIZES;
  const L = sizes.length - 1;
  const W = net0.W.map((m) => Float64Array.from(m.flat()));
  const b = net0.b.map((v) => Float64Array.from(v));
  const gW = W.map((m) => new Float64Array(m.length));
  const gb = b.map((v) => new Float64Array(v.length));
  const A = sizes.map((n) => new Float64Array(n));
  const Z = sizes.slice(1).map((n) => new Float64Array(n));
  const D = sizes.map((n) => new Float64Array(n));
  const n = X.length;
  const run: TinyRun = { losses: [], snaps: [] };
  let s = 0;
  let finished = false;
  const toNet = (): Net => ({
    W: W.map((m, l) => Array.from({ length: sizes[l] }, (_, i) => Array.from(m.subarray(i * sizes[l + 1], (i + 1) * sizes[l + 1])))),
    b: b.map((v) => Array.from(v)),
  });
  function oneStep() {
    for (const g of gW) g.fill(0);
    for (const g of gb) g.fill(0);
    let loss = 0;
    for (let k = 0; k < n; k++) {
      A[0][0] = X[k][0];
      A[0][1] = X[k][1];
      for (let l = 0; l < L; l++) {
        const nin = sizes[l], nout = sizes[l + 1];
        for (let j = 0; j < nout; j++) {
          let sum = b[l][j];
          for (let i = 0; i < nin; i++) sum += A[l][i] * W[l][i * nout + j];
          Z[l][j] = sum;
          A[l + 1][j] = l < L - 1 ? act.f(sum) : sig(sum);
        }
      }
      const p = A[L][0];
      loss += -(y[k] * Math.log(p + 1e-12) + (1 - y[k]) * Math.log(1 - p + 1e-12));
      D[L][0] = (p - y[k]) / n;
      for (let l = L - 1; l >= 0; l--) {
        const nin = sizes[l], nout = sizes[l + 1];
        for (let j = 0; j < nout; j++) {
          const dj = D[l + 1][j];
          gb[l][j] += dj;
          for (let i = 0; i < nin; i++) gW[l][i * nout + j] += A[l][i] * dj;
        }
        if (l > 0) {
          for (let i = 0; i < nin; i++) {
            let sum = 0;
            for (let j = 0; j < nout; j++) sum += D[l + 1][j] * W[l][i * nout + j];
            D[l][i] = sum * act.df(Z[l - 1][i]);
          }
        }
      }
    }
    run.losses.push(loss / n);
    if (s % SNAP_EVERY === 0) run.snaps.push(toNet());
    if (s === steps) {
      finished = true;
      return;
    }
    for (let l = 0; l < L; l++) {
      for (let q = 0; q < W[l].length; q++) W[l][q] -= LR * gW[l][q];
      for (let j = 0; j < b[l].length; j++) b[l][j] -= LR * gb[l][j];
    }
    s++;
  }
  return {
    advance(nSteps) {
      for (let c = 0; c < nSteps && !finished; c++) oneStep();
      return finished;
    },
    done: () => finished,
    stepsDone: () => run.losses.length - 1,
    run,
  };
}

/** The whole run at once. */
export function trainTiny(actId: ActId, steps = STEPS): TinyRun {
  const t = startTraining(actId, steps);
  t.advance(steps + 1);
  return t.run;
}

export const accuracy = (net: Net, actId: ActId): number => {
  const act = actById(actId);
  const { X, y } = makeData();
  let ok = 0;
  for (let k = 0; k < X.length; k++) if (predict(net, act, X[k]) > 0.5 === (y[k] === 1)) ok++;
  return ok / X.length;
};

/** Root-mean-square gradient of the loss for each weight matrix of the 6-hidden-layer stack, at the fixed start (before any training). */
export function deepGradients(actId: ActId): number[] {
  const { X, y } = makeData();
  const { gW } = lossAndGrads(initNet(DEEP_SIZES), actById(actId), X, y);
  return gW.map((m) => {
    let s = 0;
    let c = 0;
    for (const row of m) for (const v of row) { s += v * v; c++; }
    return Math.sqrt(s / c);
  });
}

/** Probability of class 1 on a (g+1) x (g+1) grid over the plane, row 0 at the top. */
export function probGrid(net: Net, actId: ActId, g: number): number[][] {
  const act = actById(actId);
  const out: number[][] = [];
  for (let r = 0; r <= g; r++) {
    const row: number[] = [];
    const yy = EXTENT - (2 * EXTENT * r) / g;
    for (let c = 0; c <= g; c++) row.push(predict(net, act, [-EXTENT + (2 * EXTENT * c) / g, yy]));
    out.push(row);
  }
  return out;
}

/** Line segments of the p = 0.5 contour (marching squares), in grid coordinates (column, row). */
export function contourSegments(P: number[][], level = 0.5): [number, number, number, number][] {
  const segs: [number, number, number, number][] = [];
  const lerp = (a: number, b: number) => (b === a ? 0.5 : (level - a) / (b - a));
  for (let r = 0; r < P.length - 1; r++) {
    for (let c = 0; c < P[0].length - 1; c++) {
      const tl = P[r][c], tr = P[r][c + 1], bl = P[r + 1][c], br = P[r + 1][c + 1];
      const pts: [number, number][] = [];
      if (tl > level !== tr > level) pts.push([c + lerp(tl, tr), r]);
      if (tr > level !== br > level) pts.push([c + 1, r + lerp(tr, br)]);
      if (bl > level !== br > level) pts.push([c + lerp(bl, br), r + 1]);
      if (tl > level !== bl > level) pts.push([c, r + lerp(tl, bl)]);
      if (pts.length === 2) segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
      else if (pts.length === 4) {
        segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
        segs.push([pts[2][0], pts[2][1], pts[3][0], pts[3][1]]);
      }
    }
  }
  return segs;
}

/** 1.2×10^-6 style text split into mantissa and exponent for display. */
export function sci(v: number): { m: string; e: number } | null {
  if (!(v > 0) || !Number.isFinite(v)) return null;
  const e = Math.floor(Math.log10(v));
  let m = v / 10 ** e;
  let ee = e;
  if (+m.toFixed(1) >= 10) { m = 1; ee = e + 1; }
  return { m: m.toFixed(1), e: ee };
}
