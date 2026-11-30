// P1.C11: the models behind the "shape checker" widget. Pure functions (no DOM), so tests can import them.
// Every model is a scalar loss L of one matrix or vector ("wrt"), a correct gradient formula, and one common mistake.

export type Mat = { r: number; c: number; d: number[] }; // row-major; vectors are columns (c = 1)
export type SizeKey = 'n' | 'm' | 'N' | 'd';

export const M = (r: number, c: number, d: number[]): Mat => ({ r, c, d });
export const col = (d: number[]): Mat => M(d.length, 1, d);
export const T = (a: Mat): Mat => {
  const d: number[] = [];
  for (let j = 0; j < a.c; j++) for (let i = 0; i < a.r; i++) d.push(a.d[i * a.c + j]);
  return M(a.c, a.r, d);
};
/** Matrix product, or null when the inner sizes differ. */
export const mul = (a: Mat, b: Mat): Mat | null => {
  if (a.c !== b.r) return null;
  const d: number[] = [];
  for (let i = 0; i < a.r; i++)
    for (let j = 0; j < b.c; j++) {
      let s = 0;
      for (let k = 0; k < a.c; k++) s += a.d[i * a.c + k] * b.d[k * b.c + j];
      d.push(s);
    }
  return M(a.r, b.c, d);
};
const must = (a: Mat | null): Mat => {
  if (!a) throw new Error('shape');
  return a;
};
const sub = (a: Mat, b: Mat): Mat => M(a.r, a.c, a.d.map((v, i) => v - b.d[i]));
const scale = (a: Mat, s: number): Mat => M(a.r, a.c, a.d.map((v) => v * s));
const had = (a: Mat, b: Mat): Mat => M(a.r, a.c, a.d.map((v, i) => v * b.d[i]));
const sumAll = (a: Mat) => a.d.reduce((s, v) => s + v, 0);
const dot = (a: Mat, b: Mat) => a.d.reduce((s, v, i) => s + v * b.d[i], 0);
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
export const shape = (a: Mat) => `${a.r}×${a.c}`;

export function rng(seed: number) {
  let a = (seed * 2654435761 + 12345) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = (g: () => number, r: number, c: number): Mat => M(r, c, Array.from({ length: r * c }, () => Math.round((g() * 4 - 2) * 10) / 10 + 0));

export type SizeSpec = { key: SizeKey; label: string; min: number; max: number };
export type Var = { name: string; mat: Mat; wrt?: boolean; role: string };
export type Bug = { harmless?: string; formula: string; result: Mat | null; shapeText: string; reason: string };
export type Model = {
  lossText: string;
  vars: Var[];
  wrt: Mat;
  wrtName: string;
  f: (w: Mat) => number;
  formula: string;
  shapeText: string;
  grad: Mat;
  bug: Bug;
};
export type Opts = { lesson: boolean; sym: boolean; avg: boolean };
export type Expr = {
  key: string;
  label: string;
  sizes: SizeSpec[];
  lesson: Partial<Record<SizeKey, number>>;
  extra?: 'sym' | 'avg';
  make: (sz: Record<SizeKey, number>, seed: number, o: Opts) => Model;
};

/** "(3×2) · (2×1) → 3×1", or "… → not defined" when an inner size differs. */
export function chain(ms: Mat[]): { text: string; res: Mat | null } {
  let acc: Mat | null = ms[0];
  for (let i = 1; i < ms.length && acc; i++) acc = mul(acc, ms[i]);
  const parts = ms.map(shape).join(' · ');
  return { text: `${parts} → ${acc ? shape(acc) : 'not defined'}`, res: acc };
}

const nSize = (label = 'inputs n', min = 1, max = 4): SizeSpec => ({ key: 'n', label, min, max });
const mSize = (label = 'outputs m', min = 1, max = 4): SizeSpec => ({ key: 'm', label, min, max });
const NSize = (label = 'examples N', min = 1, max = 4): SizeSpec => ({ key: 'N', label, min, max });

const LW = M(2, 3, [1, 2, 3, 4, 5, 6]);
const LX = col([1, 0, -1]);
const LG = col([2, -1]);

function wxModel(sz: Record<SizeKey, number>, seed: number, o: Opts, which: 'x' | 'W'): Model {
  const { n, m } = sz;
  const g0 = rng(seed);
  const lesson = o.lesson;
  const W = lesson ? LW : rand(g0, m, n);
  const x = lesson ? LX : rand(g0, n, 1);
  const g = lesson ? LG : rand(g0, m, 1);
  const vars: Var[] = [
    { name: 'W', mat: W, wrt: which === 'W', role: 'weights' },
    { name: 'x', mat: x, wrt: which === 'x', role: 'input' },
    { name: 'g', mat: g, role: 'gradient from above, ∂L/∂y' },
  ];
  if (which === 'x') {
    const grad = must(mul(T(W), g));
    const b = chain([W, g]);
    return {
      lossText: 'L = gᵀ(Wx)', vars, wrt: x, wrtName: 'x',
      f: (xx) => dot(g, must(mul(W, xx))),
      formula: '∂L/∂x = Wᵀ g', shapeText: chain([T(W), g]).text, grad,
      bug: { formula: 'W g (no transpose)', result: b.res, shapeText: b.text, reason: `W is ${shape(W)} and g is ${shape(g)}, and the inner sizes ${W.c} and ${g.r} differ` },
    };
  }
  const grad = must(mul(g, T(x)));
  const b = chain([x, T(g)]);
  return {
    lossText: 'L = gᵀ(Wx)', vars, wrt: W, wrtName: 'W',
    f: (WW) => dot(g, must(mul(WW, x))),
    formula: '∂L/∂W = g xᵀ', shapeText: chain([g, T(x)]).text, grad,
    bug: { formula: 'x gᵀ (wrong order)', result: b.res, shapeText: b.text, reason: '' },
  };
}

function batchModel(sz: Record<SizeKey, number>, seed: number, o: Opts, which: 'W' | 'X' | 'b'): Model {
  const { n, m, N } = sz;
  const g0 = rng(seed + 7);
  const lesson = o.lesson;
  const W = lesson ? LW : rand(g0, m, n);
  const X = lesson ? M(2, 3, [1, 0, -1, 2, 1, 0]) : rand(g0, N, n);
  const G = lesson ? M(2, 2, [2, -1, 0, 1]) : rand(g0, N, m);
  const b = lesson ? col([10, 20]) : rand(g0, m, 1);
  const vars: Var[] = [
    { name: 'X', mat: X, wrt: which === 'X', role: 'inputs, one example per row' },
    { name: 'W', mat: W, wrt: which === 'W', role: 'weights' },
    { name: 'b', mat: b, wrt: which === 'b', role: 'bias' },
    { name: 'G', mat: G, role: 'gradient from above, ∂L/∂Y' },
  ];
  const Y = (X_: Mat, W_: Mat, b_: Mat): Mat => {
    const p = must(mul(X_, T(W_)));
    return M(p.r, p.c, p.d.map((v, i) => v + b_.d[i % p.c]));
  };
  const lossText = 'L = sum of G ⊙ (X Wᵀ + b)';
  if (which === 'W') {
    const bug = chain([T(X), G]);
    return {
      lossText, vars, wrt: W, wrtName: 'W', f: (WW) => sumAll(had(G, Y(X, WW, b))),
      formula: '∂L/∂W = Gᵀ X', shapeText: chain([T(G), X]).text, grad: must(mul(T(G), X)),
      bug: { formula: 'Xᵀ G (wrong order)', result: bug.res, shapeText: bug.text, reason: '' },
    };
  }
  if (which === 'X') {
    const bug = chain([G, T(W)]);
    return {
      lossText, vars, wrt: X, wrtName: 'X', f: (XX) => sumAll(had(G, Y(XX, W, b))),
      formula: '∂L/∂X = G W', shapeText: chain([G, W]).text, grad: must(mul(G, W)),
      bug: { formula: 'G Wᵀ (extra transpose)', result: bug.res, shapeText: bug.text, reason: `G is ${shape(G)} and Wᵀ is ${shape(T(W))}, and the inner sizes ${G.c} and ${W.c} differ` },
    };
  }
  const colSum = col(Array.from({ length: m }, (_, j) => G.d.filter((_, i) => i % m === j).reduce((s, v) => s + v, 0)));
  const rowSum = col(Array.from({ length: N }, (_, i) => G.d.slice(i * m, i * m + m).reduce((s, v) => s + v, 0)));
  return {
    lossText, vars, wrt: b, wrtName: 'b', f: (bb) => sumAll(had(G, Y(X, W, bb))),
    formula: '∂L/∂b = add up the N rows of G (the column sums)', shapeText: `${N} rows of ${m} numbers, added up → ${m}×1`, grad: colSum,
    bug: { formula: 'sum along the other axis', result: rowSum, shapeText: `${m} numbers in each of ${N} rows, added within each row → ${N}×1`, reason: '' },
  };
}

export const EXPRS: Expr[] = [
  {
    key: 'wx_x', label: 'Wx: gradient for x', sizes: [nSize(), mSize()], lesson: { n: 3, m: 2 },
    make: (sz, seed, o) => wxModel(sz, seed, o, 'x'),
  },
  {
    key: 'wx_w', label: 'Wx: gradient for W', sizes: [nSize(), mSize()], lesson: { n: 3, m: 2 },
    make: (sz, seed, o) => wxModel(sz, seed, o, 'W'),
  },
  {
    key: 'bw', label: 'Batch XWᵀ+b: gradient for W', sizes: [NSize(), nSize(), mSize()], lesson: { N: 2, n: 3, m: 2 },
    make: (sz, seed, o) => batchModel(sz, seed, o, 'W'),
  },
  {
    key: 'bx', label: 'Batch XWᵀ+b: gradient for X', sizes: [NSize(), nSize(), mSize()], lesson: { N: 2, n: 3, m: 2 },
    make: (sz, seed, o) => batchModel(sz, seed, o, 'X'),
  },
  {
    key: 'bb', label: 'Batch XWᵀ+b: gradient for b', sizes: [NSize(), nSize(), mSize()], lesson: { N: 2, n: 3, m: 2 },
    make: (sz, seed, o) => batchModel(sz, seed, o, 'b'),
  },
  {
    key: 'lin', label: 'aᵀx', sizes: [nSize()], lesson: { n: 3 },
    make: (sz, seed, o) => {
      const g = rng(seed + 1);
      const a = o.lesson ? col([2, -1, 3]) : rand(g, sz.n, 1);
      const x = o.lesson ? col([1, 0, -1]) : rand(g, sz.n, 1);
      const bugRes = T(a);
      return {
        lossText: 'L = aᵀx', vars: [{ name: 'a', mat: a, role: 'constants' }, { name: 'x', mat: x, wrt: true, role: 'input' }], wrt: x, wrtName: 'x',
        f: (xx) => dot(a, xx), formula: '∂L/∂x = a', shapeText: `${shape(a)}`, grad: a,
        bug: { formula: 'aᵀ (a row, not a column)', result: bugRes, shapeText: shape(bugRes), reason: '' },
      };
    },
  },
  {
    key: 'sq', label: '‖x‖² = xᵀx', sizes: [nSize()], lesson: { n: 2 },
    make: (sz, seed, o) => {
      const x = o.lesson ? col([3, 4]) : rand(rng(seed + 2), sz.n, 1);
      return {
        lossText: 'L = xᵀx = ‖x‖²', vars: [{ name: 'x', mat: x, wrt: true, role: 'input' }], wrt: x, wrtName: 'x',
        f: (xx) => dot(xx, xx), formula: '∂L/∂x = 2x', shapeText: `2 · ${shape(x)} → ${shape(x)}`, grad: scale(x, 2),
        bug: { formula: 'x (the 2 is lost)', result: x, shapeText: shape(x), reason: '' },
      };
    },
  },
  {
    key: 'norm', label: '‖x‖ (not squared)', sizes: [nSize()], lesson: { n: 2 },
    make: (sz, seed, o) => {
      let x = o.lesson ? col([3, 4]) : rand(rng(seed + 3), sz.n, 1);
      if (dot(x, x) < 0.05) x = col(x.d.map((v, i) => (i === 0 ? 1 : v)));
      const len = Math.sqrt(dot(x, x));
      return {
        lossText: 'L = ‖x‖ = √(xᵀx)', vars: [{ name: 'x', mat: x, wrt: true, role: 'input, not the zero vector' }], wrt: x, wrtName: 'x',
        f: (xx) => Math.sqrt(dot(xx, xx)), formula: '∂L/∂x = x / ‖x‖', shapeText: `${shape(x)} ÷ one number → ${shape(x)}`, grad: scale(x, 1 / len),
        bug: { formula: '2x / ‖x‖ (rule for ‖x‖² mixed in)', result: scale(x, 2 / len), shapeText: shape(x), reason: '' },
      };
    },
  },
  {
    key: 'quad', label: 'xᵀAx', sizes: [nSize()], lesson: { n: 2 }, extra: 'sym',
    make: (sz, seed, o) => {
      const g = rng(seed + 4);
      let A = o.lesson ? M(2, 2, [2, 1, 0, 3]) : rand(g, sz.n, sz.n);
      const x = o.lesson ? col([1, 2]) : rand(g, sz.n, 1);
      if (o.sym) A = scale(M(A.r, A.c, A.d.map((v, i) => v + T(A).d[i])), 0.5);
      const f = (xx: Mat) => dot(xx, must(mul(A, xx)));
      const sumAAT = M(A.r, A.c, A.d.map((v, i) => v + T(A).d[i]));
      return {
        lossText: 'L = xᵀAx', vars: [{ name: 'A', mat: A, role: o.sym ? 'constants, symmetric' : 'constants, not symmetric in general' }, { name: 'x', mat: x, wrt: true, role: 'input' }], wrt: x, wrtName: 'x',
        f, formula: '∂L/∂x = (A + Aᵀ) x', shapeText: chain([sumAAT, x]).text, grad: must(mul(sumAAT, x)),
        bug: { harmless: o.sym ? 'Here A is symmetric, so 2Ax equals (A + Aᵀ)x. Untick “Make A symmetric” and the mistake shows.' : sz.n === 1 ? 'With n = 1, A is a single number, so it is symmetric. Make n larger and the mistake shows.' : undefined, formula: '2A x (right only if A is symmetric)', result: scale(must(mul(A, x)), 2), shapeText: chain([A, x]).text, reason: '' },
      };
    },
  },
  {
    key: 'ls', label: '‖Xw − y‖² (least squares)', sizes: [NSize(), { key: 'd', label: 'features d', min: 1, max: 4 }], lesson: { N: 3, d: 2 }, extra: 'avg',
    make: (sz, seed, o) => {
      const { N, d } = sz;
      const g = rng(seed + 5);
      const X = o.lesson ? M(3, 2, [1, 1, 2, 1, 3, 1]) : rand(g, N, d);
      const y = o.lesson ? col([2, 3, 7]) : rand(g, N, 1);
      const w = o.lesson ? col([1, 0]) : rand(g, d, 1);
      const k = o.avg ? 1 / N : 1;
      const res = sub(must(mul(X, w)), y);
      const bug = chain([X, res]);
      return {
        lossText: o.avg ? 'L = (1/N) ‖Xw − y‖²' : 'L = ‖Xw − y‖²',
        vars: [{ name: 'X', mat: X, role: 'data, one example per row' }, { name: 'y', mat: y, role: 'targets' }, { name: 'w', mat: w, wrt: true, role: 'weights' }], wrt: w, wrtName: 'w',
        f: (ww) => { const r = sub(must(mul(X, ww)), y); return k * dot(r, r); },
        formula: o.avg ? '∂L/∂w = (2/N) Xᵀ (Xw − y)' : '∂L/∂w = 2 Xᵀ (Xw − y)', shapeText: chain([T(X), res]).text, grad: scale(must(mul(T(X), res)), 2 * k),
        bug: { formula: o.avg ? '(2/N) X (Xw − y) (no transpose)' : '2 X (Xw − y) (no transpose)', result: bug.res ? scale(bug.res, 2 * k) : null, shapeText: bug.text, reason: `X is ${shape(X)} and Xw − y is ${shape(res)}, and the inner sizes ${X.c} and ${res.r} differ` },
      };
    },
  },
  {
    key: 'sm', label: 'Softmax + cross-entropy', sizes: [nSize('classes K', 2, 5)], lesson: { n: 3 },
    make: (sz, seed, o) => {
      const K = sz.n;
      const z = o.lesson ? col([1, 2, 3]) : rand(rng(seed + 6), K, 1);
      const k = K - 1;
      const soft = (zz: Mat) => { const mx = Math.max(...zz.d); const e = zz.d.map((v) => Math.exp(v - mx)); const s = e.reduce((a, b) => a + b, 0); return e.map((v) => v / s); };
      const p = soft(z);
      const e = p.map((_, i) => (i === k ? 1 : 0));
      return {
        lossText: `L = −ln p${K} (class ${K} is correct)`, vars: [{ name: 'z', mat: z, wrt: true, role: 'scores (logits)' }], wrt: z, wrtName: 'z',
        f: (zz) => -Math.log(soft(zz)[k]), formula: '∂L/∂z = p − y', shapeText: `${shape(z)} − ${shape(z)} → ${shape(z)}  (y is the one-hot target)`,
        grad: col(p.map((v, i) => v - e[i])),
        bug: { formula: 'y − p (sign flipped)', result: col(p.map((v, i) => e[i] - v)), shapeText: shape(z), reason: '' },
      };
    },
  },
  {
    key: 'elem', label: 'Elementwise sigmoid: gᵀσ(z)', sizes: [nSize()], lesson: { n: 2 },
    make: (sz, seed, o) => {
      const gg = rng(seed + 8);
      const z = o.lesson ? col([1, 0.5]) : rand(gg, sz.n, 1);
      const g = o.lesson ? col([1, -1]) : rand(gg, sz.n, 1);
      const s = z.d.map(sigmoid);
      const sp = s.map((v) => v * (1 - v));
      return {
        lossText: 'L = gᵀσ(z)', vars: [{ name: 'z', mat: z, wrt: true, role: 'pre-activations' }, { name: 'g', mat: g, role: 'gradient from above, ∂L/∂a' }], wrt: z, wrtName: 'z',
        f: (zz) => dot(g, M(zz.r, 1, zz.d.map(sigmoid))), formula: '∂L/∂z = g ⊙ σ′(z)', shapeText: `${shape(g)} ⊙ ${shape(z)} → ${shape(z)}  (entry by entry)`,
        grad: col(g.d.map((v, i) => v * sp[i])),
        bug: { formula: 'g ⊙ σ(z) (σ instead of σ′)', result: col(g.d.map((v, i) => v * s[i])), shapeText: `${shape(g)} ⊙ ${shape(z)} → ${shape(z)}`, reason: '' },
      };
    },
  },
];

export function numericGrad(f: (w: Mat) => number, w: Mat, h = 1e-5): Mat {
  const d = w.d.map((_, i) => {
    const up = M(w.r, w.c, w.d.slice());
    const dn = M(w.r, w.c, w.d.slice());
    up.d[i] += h;
    dn.d[i] -= h;
    return (f(up) - f(dn)) / (2 * h);
  });
  return M(w.r, w.c, d);
}
export const maxDiff = (a: Mat, b: Mat) => a.d.reduce((m, v, i) => Math.max(m, Math.abs(v - b.d[i])), 0);
export const sci = (v: number) => (v === 0 ? '0' : v < 1e-3 ? v.toExponential(1) : String(+v.toFixed(3)));

export type Verdict = {
  state: 'ok' | 'fail' | 'bug-shape' | 'bug-numbers' | 'bug-harmless';
  text: string;
  formula: string;
  shapeText: string;
  shown: Mat | null;
  numeric: Mat;
  maxErr: number | null;
};

export function evaluate(model: Model, bugOn: boolean): Verdict {
  const numeric = numericGrad(model.f, model.wrt);
  const need = `${model.wrt.r}×${model.wrt.c}`;
  if (!bugOn) {
    const err = maxDiff(model.grad, numeric);
    const good = err < 1e-4 && model.grad.r === model.wrt.r && model.grad.c === model.wrt.c;
    return {
      state: good ? 'ok' : 'fail',
      text: good
        ? `Shape ${shape(model.grad)} matches ${model.wrtName}. The formula agrees with the central difference: the largest difference is ${sci(err)}.`
        : `The formula and the central difference disagree (largest difference ${sci(err)}).`,
      formula: model.formula, shapeText: model.shapeText, shown: model.grad, numeric, maxErr: err,
    };
  }
  const b = model.bug;
  const base = { formula: b.formula, shapeText: b.shapeText, numeric };
  if (!b.result) {
    return { ...base, state: 'bug-shape', shown: null, maxErr: null, text: `Not defined: ${b.reason}. The shape check stops this mistake before any number is computed.` };
  }
  if (b.result.r !== model.wrt.r || b.result.c !== model.wrt.c) {
    return { ...base, state: 'bug-shape', shown: b.result, maxErr: null, text: `The result is ${shape(b.result)}, but ${model.wrtName} is ${need}. A gradient must have the shape of what it belongs to, so this cannot be the gradient.` };
  }
  const err = maxDiff(b.result, numeric);
  if (err < 1e-4) {
    return { ...base, state: 'bug-harmless', shown: b.result, maxErr: err, text: `Harmless here: with these sizes and numbers the mistaken formula gives the same result as the right one (largest difference ${sci(err)}). ${b.harmless ?? 'Make a size larger, or press New random numbers, and the mistake shows.'}` };
  }
  return { ...base, state: 'bug-numbers', shown: b.result, maxErr: err, text: `The shape ${shape(b.result)} fits, so a shape check passes, but the numbers are wrong: the largest difference from the central difference is ${sci(err)}. Only the numeric check catches this one.` };
}

export function makeModel(e: Expr, sz: Record<SizeKey, number>, seed: number, o: Opts): Model {
  return e.make(sz, seed, o);
}
