// P6.6: the gradient of a recurrent network as it travels back in time, and truncated backpropagation through time.
//
// Gradient by distance: h_t = tanh(s Q h_{t-1} + u x_t), h_0 = 0, with a fixed orthogonal 8 x 8 matrix Q (so every singular value
// of W_hh = sQ is exactly s) and fixed random inputs x_t (bpttFixed.json, made with NumPy). The network reads T = 40 steps and the
// gradient dL/dh_T is a fixed vector of length 1. Going back one step multiplies by the transpose of the Jacobian
// J_j = diag(1 - h_j^2) W_hh, so the vector at distance k is v_k = J_{T-k+1}^T v_{k-1}. Its length is returned for k = 0..30.
import fixed from './bpttFixed.json';

export const D = 8;
export const T_TOTAL = 40;
export const K_MAX = 30;
const Q: number[][] = fixed.Q;
const X: number[][] = fixed.X;
const G0: number[] = fixed.g;

export interface GradRun {
  grad: number[]; // grad[k] = length of dL/dh_{T-k}, k = 0..K_MAX
  lin: number[]; // lin[k] = s^k, the same without tanh (a linear network)
  slope: number; // mean of 1 - h^2 over the last K_MAX steps and all units
}

export function gradientByDistance(s: number, u: number): GradRun {
  // forward
  const hs: number[][] = [new Array(D).fill(0)];
  for (let t = 0; t < T_TOTAL; t++) {
    const prev = hs[t];
    const h = new Array(D);
    for (let i = 0; i < D; i++) {
      let a = u * X[t][i];
      for (let j = 0; j < D; j++) a += s * Q[i][j] * prev[j];
      h[i] = Math.tanh(a);
    }
    hs.push(h);
  }
  // backward: v <- (sQ)^T (diag(1-h_j^2) v)
  let v = G0.slice();
  const grad = [1];
  const lin = [1];
  let sl = 0;
  for (let k = 1; k <= K_MAX; k++) {
    const hj = hs[T_TOTAL - k + 1];
    const w = v.map((vi, i) => (1 - hj[i] * hj[i]) * vi);
    sl += hj.reduce((a, b) => a + (1 - b * b), 0) / D;
    const nv = new Array(D).fill(0);
    for (let i = 0; i < D; i++) for (let j = 0; j < D; j++) nv[j] += s * Q[i][j] * w[i];
    v = nv;
    grad.push(Math.hypot(...v));
    lin.push(Math.pow(s, k));
  }
  return { grad, lin, slope: sl / K_MAX };
}

// ---------- truncated BPTT ----------
export const T_MAP = 16;

/** Does a loss at step i send a gradient to the state at step j (j <= i) when the sequence is cut into chunks of k steps? */
export const reaches = (i: number, j: number, k: number) => j <= i && Math.floor(i / k) === Math.floor(j / k);

export function truncStats(k: number, d: number) {
  let pairs = 0;
  let atD = 0;
  for (let i = 0; i < T_MAP; i++) {
    for (let j = 0; j <= i; j++) if (reaches(i, j, k)) pairs++;
    if (i - d >= 0 && reaches(i, i - d, k)) atD++;
  }
  return { pairs, total: (T_MAP * (T_MAP + 1)) / 2, atD, kept: Math.min(k, T_MAP), longest: Math.min(k, T_MAP) - 1 };
}
