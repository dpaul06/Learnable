// P6.7: one hand-set LSTM cell (d = 3 inputs, d_h = 1 unit) that remembers the first token of the echo task across the fillers.
// Same equations as PyTorch nn.LSTM (gate order i, f, g, o):
//   i = sigma(W_i x + U_i h + b_i), f = sigma(W_f x + ...), g = tanh(W_g x + ...), o = sigma(W_o x + ...),
//   c_t = f * c_{t-1} + i * g,  h_t = o * tanh(c_t).
// Here every recurrent weight U is 0, so each gate reads only the current token.
// Input features: x = (sign, is_value, is_query); A = (+1, 1, 0), B = (-1, 1, 0), fillers a/b/c = (0, 0, 0), ? = (0, 0, 1).

export type Tok = 'A' | 'B' | 'a' | 'b' | 'c' | '?';
export const FILLERS: Tok[] = ['a', 'c', 'b', 'b', 'c', 'a', 'b', 'a', 'c', 'b'];
export const READ_SCALE = 4; // y = 4 h at the ? step
export const READ_THRESHOLD = 1; // |y| above this counts as an answer

export const W = {
  i: { w: [0, 10, 0], b: -5 },
  f: { w: [0, 0, 0], b: 5 },
  g: { w: [3, 0, 0], b: 0 },
  o: { w: [0, 0, 10], b: -5 },
};

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
export const featOf = (t: Tok): number[] => (t === 'A' ? [1, 1, 0] : t === 'B' ? [-1, 1, 0] : t === '?' ? [0, 0, 1] : [0, 0, 0]);
const dot = (w: number[], x: number[]) => w.reduce((s, v, i) => s + v * x[i], 0);

export const OVERRIDES: (number | null)[] = [null, 1, 0.9, 0.5, 0];

export function sequence(first: 'A' | 'B', fillers: number): Tok[] {
  return [first, ...FILLERS.slice(0, fillers), '?'];
}

export interface LstmRun {
  tokens: Tok[];
  i: number[]; f: number[]; fOwn: number[]; g: number[]; o: number[];
  c: number[]; h: number[]; // index t-1 for step t
  grad: number[]; // d c_T / d c_t with the gates held fixed: product of f_{t+1..T}
  ig: number[]; fc: number[];
  y: number; verdict: 'A' | 'B' | 'none';
}

/** Run the cell. `override` replaces the forget gate by a constant (null keeps the gate's own value). */
export function run(tokens: Tok[], override: number | null): LstmRun {
  const T = tokens.length;
  const out: LstmRun = { tokens, i: [], f: [], fOwn: [], g: [], o: [], c: [], h: [], grad: [], ig: [], fc: [], y: 0, verdict: 'none' };
  let c = 0;
  for (const tok of tokens) {
    const x = featOf(tok);
    const i = sigmoid(dot(W.i.w, x) + W.i.b);
    const fOwn = sigmoid(dot(W.f.w, x) + W.f.b);
    const f = override === null ? fOwn : override;
    const g = Math.tanh(dot(W.g.w, x) + W.g.b);
    const o = sigmoid(dot(W.o.w, x) + W.o.b);
    const fc = f * c;
    c = fc + i * g;
    out.i.push(i); out.f.push(f); out.fOwn.push(fOwn); out.g.push(g); out.o.push(o);
    out.fc.push(fc); out.ig.push(i * g);
    out.c.push(c); out.h.push(o * Math.tanh(c));
  }
  let p = 1;
  for (let t = T - 1; t >= 0; t--) { out.grad[t] = p; p *= out.f[t]; }
  out.y = READ_SCALE * out.h[T - 1];
  out.verdict = out.y > READ_THRESHOLD ? 'A' : out.y < -READ_THRESHOLD ? 'B' : 'none';
  return out;
}

export const f2 = (v: number) => (Math.abs(v) < 0.005 ? '0.00' : v.toFixed(2)).replace('-', '−');
export const f3 = (v: number) => (v === 0 ? '0' : Math.abs(v) < 0.0005 ? '<0.001' : v.toFixed(3)).replace('-', '−');
