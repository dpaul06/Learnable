// P4.7: the small two-layer network of the "Blame flowing backward" widget.
//   z1 = w11·x1 + w12·x2,  h1 = σ(z1)      z2 = w21·x1 + w22·x2,  h2 = σ(z2)
//   ŷ = v1·h1 + v2·h2,     L = (ŷ − y)²
// Pure functions, so the page test can compare them with a NumPy reference.

export type Params = { x1: number; x2: number; y: number; w11: number; w12: number; w21: number; w22: number; v1: number; v2: number };
export const WEIGHTS = ['w11', 'w12', 'w21', 'w22', 'v1', 'v2'] as const;
export type WeightName = (typeof WEIGHTS)[number];

export const DEFAULT: Params = { x1: 1, x2: 2, y: 1, w11: 0.5, w12: -0.3, w21: 0.8, w22: 0.2, v1: 1, v2: -1.5 };

export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export function forward(p: Params) {
  const z1 = p.w11 * p.x1 + p.w12 * p.x2;
  const z2 = p.w21 * p.x1 + p.w22 * p.x2;
  const h1 = sigmoid(z1);
  const h2 = sigmoid(z2);
  const yhat = p.v1 * h1 + p.v2 * h2;
  const L = (yhat - p.y) ** 2;
  return { z1, z2, h1, h2, yhat, L };
}

/** The backward pass: every ∂L/∂(value), starting from ∂L/∂L = 1. */
export function backward(p: Params) {
  const f = forward(p);
  const gyhat = 2 * (f.yhat - p.y); // square rule: slope 2e
  const gv1 = gyhat * f.h1; // multiply swaps: the other input is h1
  const gv2 = gyhat * f.h2;
  const gh1 = gyhat * p.v1; // multiply swaps: the other input is v1
  const gh2 = gyhat * p.v2;
  const gz1 = gh1 * f.h1 * (1 - f.h1); // nonlinearity: scale by its slope
  const gz2 = gh2 * f.h2 * (1 - f.h2);
  return {
    ...f, gL: 1, gyhat, gv1, gv2, gh1, gh2, gz1, gz2,
    gw11: gz1 * p.x1, gw12: gz1 * p.x2, gw21: gz2 * p.x1, gw22: gz2 * p.x2,
    gx1: p.w11 * gz1 + p.w21 * gz2, // x1 is used twice: the two blames add
    gx2: p.w12 * gz1 + p.w22 * gz2,
  };
}
export type Grads = ReturnType<typeof backward>;

export const gradOf = (g: Grads, name: WeightName): number => g[`g${name}` as 'gw11'];

/** Nudge one weight by eps and re-run the forward pass: the slow way to get one gradient. */
export function nudge(p: Params, name: WeightName, eps: number) {
  const before = forward(p).L;
  const after = forward({ ...p, [name]: p[name] + eps }).L;
  const g = gradOf(backward(p), name);
  return { before, after, delta: after - before, predicted: g * eps, grad: g };
}
