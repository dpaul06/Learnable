// P1.D11: one weight w. The data alone prefer w = z (the maximum-likelihood weight). Measured in units of the data's own
// uncertainty, the negative log-likelihood is (w - z)^2 / 2.
//   Gaussian prior N(0, tau^2):  penalty w^2 / (2 tau^2),   MAP = z * tau^2 / (tau^2 + 1)   (L2, lambda = 1 / tau^2)
//   Laplace prior, scale β:      penalty |w| / β,           MAP = sign(z) * max(|z| - 1/β, 0)  (L1, lambda_1 = 1 / β)
// Minimizing (w - z)^2 / 2 + penalty(w) gives these closed forms.
import { fmt } from '../kit/math';

export type PriorKind = 'gaussian' | 'laplace';

export const dataTerm = (w: number, z: number) => (w - z) ** 2 / 2;
export const penalty = (w: number, kind: PriorKind, s: number) => (kind === 'gaussian' ? w * w / (2 * s * s) : Math.abs(w) / s);
export const mapWeight = (z: number, kind: PriorKind, s: number) =>
  kind === 'gaussian' ? (z * s * s) / (s * s + 1) : Math.sign(z) * Math.max(Math.abs(z) - 1 / s, 0);
/** The penalty strength lambda in "(w - z)^2 / 2 + lambda * (w^2 / 2 or |w|)". */
export const strength = (kind: PriorKind, s: number) => (kind === 'gaussian' ? 1 / (s * s) : 1 / s);

export function weightVerdict(z: number, kind: PriorKind, s: number): { kind: 'good' | 'warn' | ''; text: string } {
  const w = mapWeight(z, kind, s);
  const lam = strength(kind, s);
  if (z === 0) return { kind: '', text: `The data alone prefer a weight of 0, so the prior has nothing to pull: the MAP weight is 0 for every prior strength.` };
  if (kind === 'gaussian') {
    return {
      kind: '',
      text: `Gaussian prior (L2 penalty, λ = 1/τ² = ${fmt(lam, 2)}): MAP = ${fmt(z, 2)} × τ²/(τ² + 1) = ${fmt(w, 3)}, which is ${fmt(100 * (w / z), 0)}% of the data's weight. It shrinks the weight, but it is not exactly 0 for any finite τ.`,
    };
  }
  if (w === 0)
    return { kind: 'warn', text: `Laplace prior (L1 penalty, λ = 1/β = ${fmt(lam, 2)}): the data's pull (${fmt(Math.abs(z), 2)}) is no bigger than the penalty's slope ${fmt(lam, 2)}, so the MAP is exactly 0. The prior has switched this weight off.` };
  return { kind: '', text: `Laplace prior (L1 penalty, λ = 1/β = ${fmt(lam, 2)}): the MAP moves ${fmt(lam, 2)} toward 0, from ${fmt(z, 2)} to ${fmt(w, 2)}. If the data's weight were within ${fmt(lam, 2)} of 0, it would be exactly 0.` };
}
