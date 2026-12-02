// P4.12: a deep stack of layers, run forward and backward with a chosen activation and a chosen way of drawing the starting weights.
// Kept apart from the Svelte file so tests can compare it with a NumPy reference (tests/data/P4.12-reference.py).
import { mulberry32 } from '../probability/dice';

export const WIDTH = 64; // units per layer (fan_in = fan_out = 64)
export const LAYERS = 10;
export const BATCH = 128;
export const BINS = 20;

export type ActId = 'tanh' | 'relu' | 'sigmoid';
export type InitId = 'zero' | 'small' | 'large' | 'lecun' | 'xavier' | 'he' | 'torch' | 'orth1' | 'orth2';

export const ACTS: { id: ActId; name: string }[] = [
  { id: 'tanh', name: 'tanh' },
  { id: 'relu', name: 'ReLU' },
  { id: 'sigmoid', name: 'Sigmoid' },
];

export const INITS: { id: InitId; name: string; rule: string }[] = [
  { id: 'zero', name: 'All zero', rule: 'every weight is 0' },
  { id: 'small', name: 'Small', rule: 'normal, standard deviation 0.01' },
  { id: 'large', name: 'Large', rule: 'normal, standard deviation 1' },
  { id: 'lecun', name: 'LeCun', rule: 'normal, variance 1/fan_in (std 0.125)' },
  { id: 'xavier', name: 'Xavier', rule: 'uniform on [−a, a], a = √(6/(fan_in+fan_out)) = 0.2165' },
  { id: 'he', name: 'He', rule: 'normal, variance 2/fan_in (std 0.177)' },
  { id: 'torch', name: 'PyTorch default', rule: 'uniform on [−1/√fan_in, 1/√fan_in] = [−0.125, 0.125]' },
  { id: 'orth1', name: 'Orthogonal ×1', rule: 'orthogonal matrix, gain 1' },
  { id: 'orth2', name: 'Orthogonal ×√2', rule: 'orthogonal matrix, gain √2' },
];

/** Histogram ranges: bounded activations use their range; ReLU is cut at 4 (the last bin collects everything above). */
export function histRange(act: ActId): [number, number] {
  return act === 'tanh' ? [-1, 1] : act === 'sigmoid' ? [0, 1] : [0, 4];
}

function normals(rnd: () => number, n: number): Float64Array {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const u1 = 1 - rnd();
    const u2 = rnd();
    out[i] = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  }
  return out;
}

/** Orthonormal columns by modified Gram-Schmidt (matrix stored row-major, n by n). */
function orthonormalColumns(A: Float64Array, n: number): Float64Array {
  const Q = Float64Array.from(A);
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < j; k++) {
      let dot = 0;
      for (let i = 0; i < n; i++) dot += Q[i * n + k] * Q[i * n + j];
      for (let i = 0; i < n; i++) Q[i * n + j] -= dot * Q[i * n + k];
    }
    let nrm = 0;
    for (let i = 0; i < n; i++) nrm += Q[i * n + j] ** 2;
    nrm = Math.sqrt(nrm);
    for (let i = 0; i < n; i++) Q[i * n + j] /= nrm;
  }
  return Q;
}

/** Weights of layer l (1-based) as a row-major matrix W[out][in] of size WIDTH by WIDTH. */
export function makeWeights(init: InitId, seed: number, l: number): Float64Array {
  const n = WIDTH;
  const rnd = mulberry32(seed * 1000 + l);
  const gaussian = (std: number) => {
    const g = normals(rnd, n * n);
    for (let i = 0; i < g.length; i++) g[i] *= std;
    return g;
  };
  const uniform = (a: number) => {
    const u = new Float64Array(n * n);
    for (let i = 0; i < u.length; i++) u[i] = (2 * rnd() - 1) * a;
    return u;
  };
  switch (init) {
    case 'zero': return new Float64Array(n * n);
    case 'small': return gaussian(0.01);
    case 'large': return gaussian(1);
    case 'lecun': return gaussian(Math.sqrt(1 / n));
    case 'he': return gaussian(Math.sqrt(2 / n));
    case 'xavier': return uniform(Math.sqrt(6 / (2 * n)));
    case 'torch': return uniform(1 / Math.sqrt(n));
    default: {
      const gain = init === 'orth1' ? 1 : Math.SQRT2;
      const Q = orthonormalColumns(normals(rnd, n * n), n);
      for (let i = 0; i < Q.length; i++) Q[i] *= gain;
      return Q;
    }
  }
}

export type StackResult = {
  /** standard deviation of the activations of the input and of each layer (index 0 = input, 1..LAYERS = layers) */
  actStd: number[];
  /** standard deviation of the gradient with respect to each layer's pre-activation (index 0 = layer 1) */
  gradStd: number[];
  /** histogram counts per layer (index 0 = layer 1), BINS bins over histRange */
  hist: number[][];
};

const std = (v: Float64Array) => {
  let m = 0;
  for (let i = 0; i < v.length; i++) m += v[i];
  m /= v.length;
  let s = 0;
  for (let i = 0; i < v.length; i++) s += (v[i] - m) ** 2;
  return Math.sqrt(s / v.length);
};

const weightCache = new Map<string, Float64Array[]>();
function weightsFor(init: InitId, seed: number): Float64Array[] {
  const key = `${init}:${seed}`;
  let w = weightCache.get(key);
  if (!w) {
    w = [];
    for (let l = 1; l <= LAYERS; l++) w.push(makeWeights(init, seed, l));
    if (weightCache.size > 12) weightCache.clear();
    weightCache.set(key, w);
  }
  return w;
}

export function runStack(act: ActId, init: InitId, seed: number): StackResult {
  const n = WIDTH, B = BATCH;
  const Ws = weightsFor(init, seed);
  const x = normals(mulberry32(seed * 1000 + 500), B * n);
  const as: Float64Array[] = [];
  const zs: Float64Array[] = [];
  let a = x;
  for (let l = 0; l < LAYERS; l++) {
    const W = Ws[l];
    const z = new Float64Array(B * n);
    for (let b = 0; b < B; b++) {
      for (let o = 0; o < n; o++) {
        let s = 0;
        const wo = o * n, ab = b * n;
        for (let i = 0; i < n; i++) s += W[wo + i] * a[ab + i];
        z[b * n + o] = s;
      }
    }
    const out = new Float64Array(B * n);
    for (let i = 0; i < out.length; i++) {
      const v = z[i];
      out[i] = act === 'tanh' ? Math.tanh(v) : act === 'relu' ? (v > 0 ? v : 0) : 1 / (1 + Math.exp(-v));
    }
    zs.push(z);
    as.push(out);
    a = out;
  }
  // backward: a made-up gradient N(0, 1) arrives at the last activation; no weight gradients are needed here
  let g = normals(mulberry32(seed * 1000 + 700), B * n);
  const gradStd: number[] = new Array(LAYERS);
  for (let l = LAYERS - 1; l >= 0; l--) {
    const gz = new Float64Array(B * n);
    const al = as[l], zl = zs[l];
    for (let i = 0; i < gz.length; i++) {
      const slope = act === 'tanh' ? 1 - al[i] * al[i] : act === 'relu' ? (zl[i] > 0 ? 1 : 0) : al[i] * (1 - al[i]);
      gz[i] = g[i] * slope;
    }
    gradStd[l] = std(gz);
    if (l > 0) {
      const W = Ws[l];
      const gp = new Float64Array(B * n);
      for (let b = 0; b < B; b++) {
        for (let o = 0; o < n; o++) {
          const v = gz[b * n + o];
          if (v === 0) continue;
          const wo = o * n, pb = b * n;
          for (let i = 0; i < n; i++) gp[pb + i] += v * W[wo + i];
        }
      }
      g = gp;
    }
  }
  const [lo, hi] = histRange(act);
  const hist = as.map((v) => {
    const h = new Array(BINS).fill(0);
    for (let i = 0; i < v.length; i++) {
      let k = Math.floor(((v[i] - lo) / (hi - lo)) * BINS);
      if (k < 0) k = 0;
      if (k >= BINS) k = BINS - 1;
      h[k]++;
    }
    return h;
  });
  return { actStd: [std(x), ...as.map(std)], gradStd, hist };
}
