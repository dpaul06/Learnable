// P1.C8: functions with exact derivatives of every order at any centre, for the "Taylor terms one at a time" widget.
export type TFn = {
  key: string;
  name: string;                 // button label
  label: string;                // f(x) = ...
  f: (x: number) => number;
  /** the k-th derivative at the centre a */
  deriv: (a: number, k: number) => number;
  /** radius of convergence of the Taylor series at the centre a (Infinity when there is none) */
  radius: (a: number) => number;
  xr: [number, number];         // the plot window
  yr: [number, number];
  ar: [number, number];         // allowed centres
  xs: [number, number];         // allowed x
  a0: number; x0: number; n0: number;
  trouble: string;              // where the series meets trouble, in words
  edge: string;                 // what happens exactly at distance R from the centre
  note: string;                 // one line shown with the function
};

const fact = (k: number) => { let r = 1; for (let i = 2; i <= k; i++) r *= i; return r; };

// sigmoid: every derivative is a polynomial in s = sigma(a); d/dx p(s) = p'(s) s (1 - s).
const sigPolys: number[][] = [[0, 1]];
function sigPoly(k: number): number[] {
  while (sigPolys.length <= k) {
    const p = sigPolys[sigPolys.length - 1];
    const dp = p.map((c, i) => c * i).slice(1);           // p'(s)
    const q = [0, 1, -1];                                  // s - s^2
    const out = new Array(dp.length + 2).fill(0);
    dp.forEach((c, i) => q.forEach((d, j) => { out[i + j] += c * d; }));
    sigPolys.push(out);
  }
  return sigPolys[k];
}
const sig = (x: number) => 1 / (1 + Math.exp(-x));

export const TFNS: TFn[] = [
  {
    key: 'exp', name: 'eˣ', label: 'f(x) = eˣ', f: Math.exp,
    deriv: (a) => Math.exp(a), radius: () => Infinity,
    xr: [-3, 3], yr: [-2, 10], ar: [-2, 2], xs: [-3, 3], a0: 0, x0: 1, n0: 2,
    trouble: 'none', edge: '', note: 'Every derivative of eˣ is eˣ, so at the centre a every coefficient is eᵃ/k!.',
  },
  {
    key: 'sin', name: 'sin x', label: 'f(x) = sin x', f: Math.sin,
    deriv: (a, k) => Math.sin(a + (k * Math.PI) / 2), radius: () => Infinity,
    xr: [-7, 7], yr: [-3, 3], ar: [-3, 3], xs: [-7, 7], a0: 0, x0: 2, n0: 3,
    trouble: 'none', edge: '', note: 'The derivatives cycle through sin, cos, −sin, −cos, so at the centre 0 only odd powers appear.',
  },
  {
    key: 'ln', name: 'ln(1+x)', label: 'f(x) = ln(1 + x), defined for x > −1', f: (x) => Math.log(1 + x),
    deriv: (a, k) => (k === 0 ? Math.log(1 + a) : (((k - 1) % 2 === 0 ? 1 : -1) * fact(k - 1)) / (1 + a) ** k),
    radius: (a) => Math.abs(1 + a),
    xr: [-1.5, 4], yr: [-4, 3], ar: [-0.9, 3], xs: [-0.95, 4], a0: 0, x0: 0.5, n0: 3,
    trouble: 'x = −1, where ln(1 + x) is not defined', edge: 'at the right-hand edge ln(1 + x) still converges, very slowly (at the left-hand edge x = −1 the function itself is not defined)',
    note: 'Not defined at or left of x = −1, and the series behaves badly long before that.',
  },
  {
    key: 'sigmoid', name: 'sigmoid σ(x)', label: 'f(x) = σ(x) = 1/(1 + e⁻ˣ)', f: sig,
    deriv: (a, k) => { const s = sig(a); return sigPoly(k).reduce((acc, c, i) => acc + c * s ** i, 0); },
    radius: (a) => Math.hypot(a, Math.PI),
    xr: [-6, 6], yr: [-1.5, 2.5], ar: [-4, 4], xs: [-6, 6], a0: 0, x0: 2, n0: 3,
    trouble: 'the complex numbers x = ±iπ, where e⁻ˣ = −1 (they are off the real line, but still limit the series)', edge: 'exactly at the edge convergence is delicate',
    note: 'The curve is smooth everywhere, yet the series at 0 only works within a distance π of the centre.',
  },
  {
    key: 'geo', name: '1/(1−x)', label: 'f(x) = 1/(1 − x), not defined at x = 1', f: (x) => 1 / (1 - x),
    deriv: (a, k) => fact(k) / (1 - a) ** (k + 1), radius: (a) => Math.abs(1 - a),
    xr: [-3, 3], yr: [-4, 6], ar: [-2.5, 0.9], xs: [-3, 3], a0: 0, x0: 0.5, n0: 3,
    trouble: 'x = 1, where 1/(1 − x) blows up', edge: 'at the edge the terms do not shrink, so the partial sums do not settle',
    note: 'At the centre 0 the polynomial is the geometric sum 1 + x + x² + … + xⁿ.',
  },
];

/** The Taylor coefficients c_k = f^(k)(a) / k! for k = 0 … n. */
export function coeffs(fn: TFn, a: number, n: number): number[] {
  return Array.from({ length: n + 1 }, (_, k) => { const c = fn.deriv(a, k) / fact(k); return Math.abs(c) < 1e-12 ? 0 : c; });
}

/** The degree-n Taylor polynomial at the centre a, evaluated at x (Horner's rule). */
export function poly(c: number[], a: number, x: number): number {
  const h = x - a;
  let r = 0;
  for (let k = c.length - 1; k >= 0; k--) r = r * h + c[k];
  return r;
}

export type Zone = 'centre' | 'inside' | 'edge' | 'outside' | 'unlimited';
/** Where x sits relative to the radius of convergence at the centre a. */
export function zone(fn: TFn, a: number, x: number): Zone {
  const R = fn.radius(a);
  const h = Math.abs(x - a);
  if (h < 1e-12) return 'centre';
  if (!Number.isFinite(R)) return 'unlimited';
  if (Math.abs(h - R) < 1e-9) return 'edge';
  return h < R ? 'inside' : 'outside';
}

export const factorial = fact;
