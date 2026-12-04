// P6.8: one hand-set GRU unit (d = 3 inputs, d_h = 1) that remembers the first token of the echo task across the fillers.
// Equations as nn.GRU writes them (gate order r, z, n):
//   r = sigma(W_r x + U_r h + b_r),  z = sigma(W_z x + U_z h + b_z),
//   n = tanh(W_n x + r * (U_n h + b_n)),  h_t = (1 - z) * n + z * h_{t-1}.
// Hand-set weights: U_r = U_z = 0 (the two gates read only the current token), U_n = 1 (the candidate may read the old state through r).
// Input features: x = (sign, is_value, is_query); A = (+1, 1, 0), B = (-1, 1, 0), fillers a/b/c = (0, 0, 0), ? = (0, 0, 1).
// Because U_r = U_z = 0, dh_t/dh_{t-1} = z + (1 - z)(1 - n^2) U_n r is exact (the full Jacobian has no other term).

export type Tok = 'A' | 'B' | 'a' | 'b' | 'c' | '?';
export const FILLERS: Tok[] = ['a', 'c', 'b', 'b', 'c', 'a', 'b', 'a', 'c', 'b'];
export const READ_SCALE = 4; // y = 4 h at the ? step
export const READ_THRESHOLD = 1; // |y| above this counts as an answer
export const UN = 1; // recurrent weight of the candidate

export const W = {
  r: { w: [0, 0, 0], b: 0 },
  z: { w: [0, -10, 0], b: 5 },
  n: { w: [3, 0, 0] },
};

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
export const featOf = (t: Tok): number[] => (t === 'A' ? [1, 1, 0] : t === 'B' ? [-1, 1, 0] : t === '?' ? [0, 0, 1] : [0, 0, 0]);
const dot = (w: number[], x: number[]) => w.reduce((s, v, i) => s + v * x[i], 0);

export const Z_HOLD: (number | null)[] = [null, 1, 0.9, 0.5, 0];
export const R_HOLD: (number | null)[] = [null, 0, 1];

export function sequence(first: 'A' | 'B', fillers: number): Tok[] {
  return [first, ...FILLERS.slice(0, fillers), '?'];
}

export interface GruRun {
  tokens: Tok[];
  r: number[]; z: number[]; n: number[]; h: number[]; // index t-1 for step t
  a: number[]; // pre-activation of the candidate
  jac: number[]; // dh_t/dh_{t-1} at step t
  grad: number[]; // dh_T/dh_t: product of jac over steps t+1..T
  y: number; verdict: 'A' | 'B' | 'none';
}

/** Run the cell. zHold replaces the update gate by a constant from step 2 on (the first step keeps its own value); rHold replaces the reset gate at every step. */
export function run(tokens: Tok[], zHold: number | null, rHold: number | null): GruRun {
  const T = tokens.length;
  const out: GruRun = { tokens, r: [], z: [], n: [], h: [], a: [], jac: [], grad: [], y: 0, verdict: 'none' };
  let h = 0;
  tokens.forEach((tok, j) => {
    const x = featOf(tok);
    const r = rHold === null ? sigmoid(dot(W.r.w, x) + W.r.b) : rHold;
    const zOwn = sigmoid(dot(W.z.w, x) + W.z.b);
    const z = zHold === null || j === 0 ? zOwn : zHold;
    const a = dot(W.n.w, x) + r * UN * h;
    const n = Math.tanh(a);
    const hn = (1 - z) * n + z * h;
    out.r.push(r); out.z.push(z); out.a.push(a); out.n.push(n); out.h.push(hn);
    out.jac.push(z + (1 - z) * (1 - n * n) * UN * r);
    h = hn;
  });
  let p = 1;
  for (let t = T - 1; t >= 0; t--) { out.grad[t] = p; p *= out.jac[t]; }
  out.y = READ_SCALE * out.h[T - 1];
  out.verdict = out.y > READ_THRESHOLD ? 'A' : out.y < -READ_THRESHOLD ? 'B' : 'none';
  return out;
}

export const f2 = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2)).replace('-', '−');
export const f3 = (v: number) => (v === 0 ? '0' : Math.abs(v) < 0.0005 ? '<0.001' : v.toFixed(3)).replace('-', '−');
