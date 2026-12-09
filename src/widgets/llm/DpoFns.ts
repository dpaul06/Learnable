// P10.D3: arithmetic of the DPO toy widget (DpoToyPolicy). Three possible answers to one prompt: the chosen
// answer, the rejected answer and "everything else". The policy is the reference with logit shifts:
// pi(y) is proportional to pi_ref(y) * exp(shift(y)), and the shift of "everything else" is 0.
// Checked against NumPy in lesson-plans/P10.D3.md (toy.py).

export const REF = { chosen: 0.2, rejected: 0.3, rest: 0.5 } as const;
export const BETAS = [0.05, 0.1, 0.2, 0.5, 1] as const;
export const LN2 = Math.log(2);

export type Toy = {
  p: { chosen: number; rejected: number; rest: number };
  a: number; // log(pi/pi_ref) of the chosen answer
  b: number; // the same for the rejected answer
  rw: number; // implicit reward beta * a
  rl: number; // implicit reward beta * b
  margin: number; // rw - rl
  loss: number; // DPO loss, -log sigmoid(margin)
  weight: number; // gradient weight, sigmoid(rl - rw)
  gap: number; // a - b
  target: number; // IPO target 1 / (2 beta)
  ipo: number; // (gap - target)^2
  state: 'worse' | 'same' | 'better';
};

export function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-z));
}
/** -log sigmoid(m) without overflow. */
export function softplusNeg(m: number): number {
  return m >= 0 ? Math.log1p(Math.exp(-m)) : -m + Math.log1p(Math.exp(m));
}

export function toy(sw: number, sl: number, beta: number): Toy {
  const w = REF.chosen * Math.exp(sw);
  const l = REF.rejected * Math.exp(sl);
  const r = REF.rest;
  const z = w + l + r;
  const p = { chosen: w / z, rejected: l / z, rest: r / z };
  const a = Math.log(p.chosen / REF.chosen);
  const b = Math.log(p.rejected / REF.rejected);
  const rw = beta * a;
  const rl = beta * b;
  const margin = rw - rl;
  const loss = softplusNeg(margin);
  const gap = a - b;
  const target = 1 / (2 * beta);
  const eps = 1e-9;
  return {
    p, a, b, rw, rl, margin, loss,
    weight: sigmoid(-margin),
    gap, target, ipo: (gap - target) ** 2,
    state: loss < LN2 - eps ? 'better' : loss > LN2 + eps ? 'worse' : 'same',
  };
}

/** Curves of the loss against the reward margin m = beta * (a - b), each divided by its value at m = 0. */
export const dpoCurve = (m: number) => softplusNeg(m) / LN2;
export const ipoCurve = (m: number) => (2 * m - 1) ** 2;

export const f3 = (x: number) => (Math.abs(x) < 0.0005 ? '0.000' : x.toFixed(3)).replace('-', '−');
export const f2 = (x: number) => (Math.abs(x) < 0.005 ? '0.00' : x.toFixed(2)).replace('-', '−');
export const sgn = (x: number) => (x > 0 ? '+' : '') + x.toFixed(1).replace('-', '−');

export const PRESETS = [
  { key: 'start', label: 'Start: policy = reference', sw: 0, sl: 0 },
  { key: 'updown', label: 'Chosen up, rejected down', sw: 1, sl: -2 },
  { key: 'bothfall', label: 'Both go down', sw: -1, sl: -4 },
  { key: 'extreme', label: 'Rejected pushed to nearly zero', sw: 0, sl: -6 },
] as const;
