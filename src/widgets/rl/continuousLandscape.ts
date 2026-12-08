// P9.9: the Q(s, a) landscape of the signature widget, for one fixed state and a one-dimensional action in [-1, 1].
// "True Q" has two hills (a taller one at a = -0.55 and a lower one at a = 0.5). Critic 1 and critic 2 are the true Q plus an error
// that we placed by hand: a narrow bump (critic 1 at 0.8, critic 2 at -0.1) and a small wiggle. The "twin" critic is their minimum.
// tests/data/P9.9-reference.py has the same functions in NumPy; tests/P9.9.spec.ts compares the two.

export type Mode = 'exact' | 'single' | 'twin';

const g = (a: number, m: number, s: number) => Math.exp(-((a - m) ** 2) / (2 * s * s));

export const qTrue = (a: number) => 1.0 * g(a, -0.55, 0.25) + 0.7 * g(a, 0.5, 0.25);
export const q1 = (a: number) => qTrue(a) + 0.9 * g(a, 0.8, 0.12) + 0.08 * Math.sin(4 * a + 1);
export const q2 = (a: number) => qTrue(a) + 0.9 * g(a, -0.1, 0.12) + 0.08 * Math.sin(4 * a + 4);
export const qMin = (a: number) => Math.min(q1(a), q2(a));

export const critic = (mode: Mode): ((a: number) => number) => (mode === 'exact' ? qTrue : mode === 'single' ? q1 : qMin);

const H = 1e-4;
/** dQ/da by a central difference (the actor's gradient signal). */
export const gradient = (f: (a: number) => number, a: number) => (f(a + H) - f(a - H)) / (2 * H);

/** One actor step: a <- clip(a + eta dQ/da, -1, 1). */
export function actorStep(f: (a: number) => number, a: number, eta: number): number {
  return Math.min(1, Math.max(-1, a + eta * gradient(f, a)));
}

export function climb(mode: Mode, a0: number, eta: number, steps: number): number[] {
  const f = critic(mode);
  const path = [a0];
  let a = a0;
  for (let i = 0; i < steps; i++) {
    a = actorStep(f, a, eta);
    path.push(a);
  }
  return path;
}
