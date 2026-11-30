// The functions used by the calculus widgets, with their exact derivatives.
export type KinkKind = 'corner' | 'jump' | 'vertical';

export type Preset = {
  key: string;
  name: string;      // button label
  label: string;     // f(x) = ...
  f: (x: number) => number;
  df: (x: number) => number;           // exact derivative where it exists
  kinkAt?: number;                      // the one point where the derivative does not exist
  kind?: KinkKind;
  left?: number;                        // slope from the left at kinkAt (may be Infinity)
  right?: number;                       // slope from the right at kinkAt
  jump?: [number, number];              // limits from the left and from the right at kinkAt (for drawing)
  a0: number;                           // starting point
  aMax?: number;                        // the point a can move in [-aMax, aMax] (default 3)
  w0: number;                           // half-width of the view at zoom ×1
  h0: number;                           // starting index in H_LIST
};

export const H_LIST = [2, 1, 0.5, 0.2, 0.1, 0.05, 0.01, 0.001, 1e-4, 1e-5, 1e-6];

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

export const PRESETS: Preset[] = [
  { key: 'sq', name: 'x²', label: 'f(x) = x²', f: (x) => x * x, df: (x) => 2 * x, a0: 1, w0: 4.5, h0: 1 },
  { key: 'sin', name: 'sin x', label: 'f(x) = sin x', f: Math.sin, df: Math.cos, a0: 1, w0: 4.5, h0: 1 },
  { key: 'exp', name: 'eˣ', label: 'f(x) = eˣ', f: Math.exp, df: Math.exp, a0: 1, w0: 4.5, h0: 2 },
  { key: 'sig', name: 'sigmoid', label: 'f(x) = σ(x) = 1 / (1 + e⁻ˣ)', f: sigmoid, df: (x) => sigmoid(x) * (1 - sigmoid(x)), a0: 2, aMax: 6, w0: 2.5, h0: 1 },
  { key: 'abs', name: '|x|', label: 'f(x) = |x|', f: Math.abs, df: (x) => Math.sign(x), kinkAt: 0, kind: 'corner', left: -1, right: 1, a0: 0, w0: 3, h0: 1 },
  { key: 'relu', name: 'ReLU', label: 'f(x) = ReLU(x) = max(0, x)', f: (x) => Math.max(0, x), df: (x) => (x > 0 ? 1 : 0), kinkAt: 0, kind: 'corner', left: 0, right: 1, a0: 0, w0: 3, h0: 1 },
  { key: 'cbrt', name: 'cube root', label: 'f(x) = ∛x', f: Math.cbrt, df: (x) => 1 / (3 * Math.cbrt(x * x)), kinkAt: 0, kind: 'vertical', left: Infinity, right: Infinity, a0: 0, w0: 3, h0: 1 },
  { key: 'step', name: 'step', label: 'f(x) = 0 for x < 0, 1 for x ≥ 0', f: (x) => (x < 0 ? 0 : 1), df: () => 0, kinkAt: 0, kind: 'jump', left: Infinity, right: 0, jump: [0, 1], a0: 0, w0: 3, h0: 1 },
];

/** Round-off friendly zoom factor for a slider value v = log10(zoom). */
export const zoomOf = (v: number) => (Number.isInteger(v) ? Number(`1e${v}`) : 10 ** v);

// ---------- finite-difference explorer ----------
export type FdFn = {
  key: string;
  name: string;
  label: string;
  x: number;
  f: (x: number) => number;
  df: (x: number) => number;     // the true derivative at x
  f2: number;                     // f''(x), used only for the size of the truncation error
  f3: number;                     // f'''(x)
};

export const FD_FNS: FdFn[] = [
  { key: 'cube', name: 'x³ at x = 1', label: 'f(x) = x³, x = 1', x: 1, f: (x) => x * x * x, df: () => 3, f2: 6, f3: 6 },
  { key: 'exp', name: 'eˣ at x = 1', label: 'f(x) = eˣ, x = 1', x: 1, f: Math.exp, df: () => Math.exp(1), f2: Math.exp(1), f3: Math.exp(1) },
  { key: 'sin', name: 'sin x at x = 1', label: 'f(x) = sin x, x = 1', x: 1, f: Math.sin, df: () => Math.cos(1), f2: -Math.sin(1), f3: -Math.cos(1) },
  // x = 1, not 0: at 0 the sigmoid is symmetric (f'' = 0), so its forward and central differences coincide there.
  { key: 'sig', name: 'sigmoid at x = 1', label: 'f(x) = σ(x), x = 1', x: 1, f: (x) => 1 / (1 + Math.exp(-x)), df: (x) => { const s = 1 / (1 + Math.exp(-x)); return s * (1 - s); }, f2: -0.09085774767294842, f3: -0.03532558051623569 },
];

export type FdPoint = { h: number; fw: number; ce: number; ef: number; ec: number; tf: number; tc: number; ro: number };

export function fdAt(F: FdFn, h: number): FdPoint {
  const x = F.x;
  const fx = F.f(x);
  const fp = F.f(x + h);
  const fm = F.f(x - h);
  const d = F.df(x);
  const fw = (fp - fx) / h;
  const ce = (fp - fm) / (2 * h);
  return {
    h, fw, ce,
    ef: Math.abs(fw - d),
    ec: Math.abs(ce - d),
    // rough size of the two error sources (see the lesson): the curve bending, and rounding of the values
    tf: Math.abs(F.f2) * h / 2 + Math.abs(F.f3) * h * h / 6,
    tc: Math.abs(F.f3) * h * h / 6,
    ro: 1.1e-16 * Math.max(Math.abs(fx), 1e-300) / h,
  };
}
