// P11.6: MAML on a one-dimensional family of regression tasks, with every quantity in closed form.
// Model f(x) = theta * x. Task i has targets y = a_i * x and inputs with mean square h_i, so its loss is
// L_i(theta) = (h_i / 2) * (theta - a_i)^2. One inner step: theta' = theta - alpha * L_i'(theta) = theta - alpha * h_i * (theta - a_i).
// The spec compares these functions with scripts/p11-6-reference.py.

export const TASK_A = [-2, -1, 1.5, 3]; // the best parameter of each task
export const TASK_H = [1, 1, 0.1, 0.1]; // the curvature of each task (mean square of its inputs)
export const TASK_NAMES = ['T1', 'T2', 'T3', 'T4'];
export const ALPHA_MAX = 1;

const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;

/** One inner step on every task. */
export const adapt = (theta: number, alpha: number) => TASK_A.map((a, i) => theta - alpha * TASK_H[i] * (theta - a));
/** Loss of every task at the shared parameter, before adapting. */
export const lossBefore = (theta: number) => TASK_A.map((a, i) => 0.5 * TASK_H[i] * (theta - a) ** 2);
/** Loss of every task after its own inner step. */
export const lossAfter = (theta: number, alpha: number) => {
  const t = adapt(theta, alpha);
  return TASK_A.map((a, i) => 0.5 * TASK_H[i] * (t[i] - a) ** 2);
};
export const metaLossBefore = (theta: number) => mean(lossBefore(theta));
export const metaLossAfter = (theta: number, alpha: number) => mean(lossAfter(theta, alpha));

/** Where plain training on all tasks at once ("pretraining") ends: the h-weighted mean of the best parameters. */
export const thetaPretrained = () => weighted(TASK_H);
/** Where the meta-objective is smallest (full MAML), or where first-order MAML stops (its gradient is zero). */
export function thetaMaml(alpha: number, firstOrder = false) {
  return weighted(TASK_H.map((h) => h * (1 - alpha * h) * (firstOrder ? 1 : 1 - alpha * h)));
}
function weighted(w: number[]) {
  let num = 0, den = 0;
  w.forEach((x, i) => { num += x * TASK_A[i]; den += x; });
  return num / den;
}

/** Gradient of the mean post-step loss with respect to theta. The factor (1 - alpha h) is the second-order term; first-order MAML drops it. */
export function metaGradient(theta: number, alpha: number, firstOrder = false) {
  const t = adapt(theta, alpha);
  return mean(TASK_A.map((a, i) => TASK_H[i] * (t[i] - a) * (firstOrder ? 1 : 1 - alpha * TASK_H[i])));
}
