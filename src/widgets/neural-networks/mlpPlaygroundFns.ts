// P4.3: a tiny fully connected network trained by full-batch gradient descent, for the "hidden layers warp the plane" playground.
// Sizes: 2 inputs -> hidden layers -> 1 output. Hidden activation tanh, ReLU or none; output sigmoid; loss = mean binary cross-entropy.
// The data are made up (seeded), never real. The same code is mirrored in NumPy by tests/data/P4.3-reference.py.
import { mulberry32 } from '../probability/dice';

export type Preset = 'xor' | 'circles' | 'moons' | 'linear';
export type Act = 'tanh' | 'relu' | 'linear';
export type Arch = 'one' | 'two';
export type Data = { X: number[][]; y: number[] };
export type Layer = { nin: number; nout: number; W: number[]; b: number[] };   // W row-major: out x in

export const PRESETS: Preset[] = ['xor', 'circles', 'moons', 'linear'];
export const ARCH: Record<Arch, number[]> = { one: [2, 2, 1], two: [2, 4, 2, 1] };
export const LRS = [0.1, 0.5, 2];
export const MAX_STEPS = 2000;
export const NSEEDS = 6;
export const DATA_SEED = 7;

const gauss = (rng: () => number) => {
  const u1 = rng() || 1e-12;
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
};

/** Made-up 2-D data with labels 0 and 1. Inputs lie roughly in [-2, 2]. */
export function makeData(preset: Preset): Data {
  const rng = mulberry32(DATA_SEED);
  const X: number[][] = [];
  const y: number[] = [];
  if (preset === 'xor') {
    // four blobs of 20 points around (1, 1) and (-1, -1) [class 0], (1, -1) and (-1, 1) [class 1]
    const centres = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
    for (let i = 0; i < 80; i++) {
      const q = Math.floor(i / 20);
      const gx = gauss(rng), gy = gauss(rng);
      X.push([centres[q][0] + 0.35 * gx, centres[q][1] + 0.35 * gy]);
      y.push(q < 2 ? 0 : 1);
    }
  } else if (preset === 'circles') {
    for (let i = 0; i < 80; i++) {
      const cls = i < 40 ? 1 : 0;   // inner ring = class 1
      const ang = rng() * 2 * Math.PI;
      const r = (cls === 1 ? 0.6 : 1.4) + 0.1 * gauss(rng);
      X.push([r * Math.cos(ang), r * Math.sin(ang)]);
      y.push(cls);
    }
  } else if (preset === 'moons') {
    for (let i = 0; i < 80; i++) {
      const cls = i < 40 ? 0 : 1;
      const t = rng() * Math.PI;
      const px = cls === 0 ? Math.cos(t) : 1 - Math.cos(t);
      const py = cls === 0 ? Math.sin(t) : 0.5 - Math.sin(t);
      X.push([(px - 0.5) * 1.5 + 0.1 * gauss(rng), (py - 0.25) * 1.5 + 0.1 * gauss(rng)]);
      y.push(cls);
    }
  } else {
    for (let i = 0; i < 80; i++) {
      const cls = i < 40 ? 0 : 1;
      const s = cls === 1 ? 1 : -1;
      X.push([s * 0.9 + 0.3 * gauss(rng), s * 0.7 + 0.3 * gauss(rng)]);
      y.push(cls);
    }
  }
  return { X, y };
}

/** Random starting weights: every weight is 0.8 times a standard normal number, biases start at 0. */
export function initNet(arch: Arch, seed: number): Layer[] {
  const rng = mulberry32(1000 + seed);
  const sizes = ARCH[arch];
  const layers: Layer[] = [];
  for (let l = 0; l < sizes.length - 1; l++) {
    const nin = sizes[l], nout = sizes[l + 1];
    const W: number[] = [];
    for (let i = 0; i < nin * nout; i++) W.push(0.8 * gauss(rng));
    layers.push({ nin, nout, W, b: new Array(nout).fill(0) });
  }
  return layers;
}

export const cloneNet = (net: Layer[]): Layer[] => net.map((L) => ({ ...L, W: [...L.W], b: [...L.b] }));
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
function act(a: Act, z: number): number {
  return a === 'tanh' ? Math.tanh(z) : a === 'relu' ? (z > 0 ? z : 0) : z;
}
/** Derivative of the activation, written with the unit's output o = act(z). */
function dact(a: Act, o: number): number {
  return a === 'tanh' ? 1 - o * o : a === 'relu' ? (o > 0 ? 1 : 0) : 1;
}

/** Outputs of every layer for one input: result[0] is the input, result[l] the output of layer l (the last one is the sigmoid probability). */
export function forward(net: Layer[], a: Act, x: number[]): number[][] {
  const outs: number[][] = [x];
  let cur = x;
  for (let l = 0; l < net.length; l++) {
    const { nin, nout, W, b } = net[l];
    const next = new Array(nout);
    for (let j = 0; j < nout; j++) {
      let z = b[j];
      for (let i = 0; i < nin; i++) z += W[j * nin + i] * cur[i];
      next[j] = l === net.length - 1 ? sigmoid(z) : act(a, z);
    }
    outs.push(next);
    cur = next;
  }
  return outs;
}

/** Probability of class 1 for one input. */
export const predict = (net: Layer[], a: Act, x: number[]) => forward(net, a, x)[net.length][0];

/** The output of the last hidden layer (two numbers): the plane in which the output unit draws a straight line. */
export function hiddenOf(net: Layer[], a: Act, x: number[]): number[] {
  return forward(net, a, x)[net.length - 1];
}

export function lossAcc(net: Layer[], a: Act, d: Data): { loss: number; acc: number } {
  let s = 0, ok = 0;
  for (let n = 0; n < d.X.length; n++) {
    const p = predict(net, a, d.X[n]);
    const q = Math.min(Math.max(p, 1e-12), 1 - 1e-12);
    s += d.y[n] === 1 ? -Math.log(q) : -Math.log(1 - q);
    if ((p > 0.5 ? 1 : 0) === d.y[n]) ok++;
  }
  return { loss: s / d.X.length, acc: ok / d.X.length };
}

/** One step of full-batch gradient descent on the mean cross-entropy (backprop written out; P4.8 explains it). */
export function step(net: Layer[], a: Act, d: Data, eta: number): void {
  const n = d.X.length, nl = net.length;
  const gW = net.map((L) => new Array(L.W.length).fill(0));
  const gb = net.map((L) => new Array(L.nout).fill(0));
  for (let k = 0; k < n; k++) {
    const outs = forward(net, a, d.X[k]);
    let delta = [outs[nl][0] - d.y[k]];          // d loss / d z at the output (sigmoid + cross-entropy)
    for (let l = nl - 1; l >= 0; l--) {
      const { nin, nout, W } = net[l];
      const inp = outs[l];
      for (let j = 0; j < nout; j++) {
        gb[l][j] += delta[j];
        for (let i = 0; i < nin; i++) gW[l][j * nin + i] += delta[j] * inp[i];
      }
      if (l > 0) {
        const prev = new Array(nin).fill(0);
        for (let i = 0; i < nin; i++) {
          let s = 0;
          for (let j = 0; j < nout; j++) s += W[j * nin + i] * delta[j];
          prev[i] = s * dact(a, inp[i]);
        }
        delta = prev;
      }
    }
  }
  for (let l = 0; l < nl; l++) {
    for (let i = 0; i < net[l].W.length; i++) net[l].W[i] -= (eta * gW[l][i]) / n;
    for (let j = 0; j < net[l].nout; j++) net[l].b[j] -= (eta * gb[l][j]) / n;
  }
}

/** Marching squares: line segments where the grid values cross `level`. v is (m+1) x (m+1), row-major, point (i, j) at x = x0 + i h, y = y0 + j h. */
export function contourSegments(v: number[], m: number, level: number, x0: number, y0: number, h: number): number[][] {
  const segs: number[][] = [];
  const at = (i: number, j: number) => v[j * (m + 1) + i];
  const cross = (p: number, q: number) => (level - p) / (q - p);
  for (let j = 0; j < m; j++) {
    for (let i = 0; i < m; i++) {
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), dd = at(i, j + 1);
      const pts: number[][] = [];
      if ((a < level) !== (b < level)) pts.push([x0 + (i + cross(a, b)) * h, y0 + j * h]);
      if ((b < level) !== (c < level)) pts.push([x0 + (i + 1) * h, y0 + (j + cross(b, c)) * h]);
      if ((dd < level) !== (c < level)) pts.push([x0 + (i + cross(dd, c)) * h, y0 + (j + 1) * h]);
      if ((a < level) !== (dd < level)) pts.push([x0 + i * h, y0 + (j + cross(a, dd)) * h]);
      if (pts.length === 2) segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]);
      else if (pts.length === 4) { segs.push([pts[0][0], pts[0][1], pts[1][0], pts[1][1]]); segs.push([pts[2][0], pts[2][1], pts[3][0], pts[3][1]]); }
    }
  }
  return segs;
}
