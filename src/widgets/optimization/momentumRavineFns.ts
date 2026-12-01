// P1.F5: plain gradient descent, heavy-ball momentum and an RMSProp-style per-coordinate method on a stretched quadratic bowl.
// Loss L(p) = 1/2 p^T H p with H = R diag(2, 2 kappa) R^T, so L = u^2 + kappa w^2 in the bowl's own coordinates (u, w),
// which are the plot's coordinates turned by the angle phi. kappa = lambda_max / lambda_min is the condition number.
export type Vec = [number, number];

export const KAPPAS = [1, 3, 10, 30, 100, 300];
export const START0: Vec = [-3.5, 1];          // the starting point of P1.F3's animation, in the bowl's own coordinates
export const TOL = 0.01;                        // "reached" means the loss is below this and stays below
export const DIVERGED_LOSS = 1e4;
export const RHO = 0.9;                         // RMSProp-style averaging constant
export const EPS = 1e-8;
export const RANGE = 4;                         // the plot shows -4..4 in both directions

export type Bowl = { kappa: number; phi: number; h11: number; h12: number; h22: number; start: Vec };

export function bowl(kappa: number, phiDeg: number): Bowl {
  const phi = (phiDeg * Math.PI) / 180;
  const c = Math.cos(phi), s = Math.sin(phi);
  const h11 = 2 * c * c + 2 * kappa * s * s;
  const h22 = 2 * s * s + 2 * kappa * c * c;
  const h12 = (2 - 2 * kappa) * c * s;
  const start: Vec = [c * START0[0] - s * START0[1], s * START0[0] + c * START0[1]];
  return { kappa, phi, h11, h12, h22, start };
}

export const lossAt = (b: Bowl, p: Vec) => 0.5 * (b.h11 * p[0] * p[0] + 2 * b.h12 * p[0] * p[1] + b.h22 * p[1] * p[1]);
export const gradAt = (b: Bowl, p: Vec): Vec => [b.h11 * p[0] + b.h12 * p[1], b.h12 * p[0] + b.h22 * p[1]];

export type Run = {
  path: Vec[];            // positions after 0, 1, 2, ... steps (cut when the loss passes DIVERGED_LOSS)
  loss: number[];
  diverged: boolean;
  divergedAt: number;     // number of steps taken when the loss passed the limit (0 if it did not)
  settle: number | null;  // first step after which the loss stays below TOL until the last step; null if it never does
  best: number;           // lowest loss reached
  uphill: number;         // steps that raised the loss (rounding noise below 1e-10 is ignored)
  final: number;          // loss after the last step
};

function finish(path: Vec[], loss: number[], diverged: boolean, requested: number): Run {
  let settle: number | null = null;
  if (!diverged && loss[loss.length - 1] < TOL) {
    let k = loss.length - 1;
    while (k > 0 && loss[k - 1] < TOL) k--;
    settle = k;
  }
  let best = Infinity, uphill = 0;
  for (let i = 0; i < loss.length; i++) {
    if (loss[i] < best) best = loss[i];
    if (i > 0 && loss[i - 1] > 1e-10 && loss[i] > loss[i - 1] * (1 + 1e-12)) uphill++;
  }
  return { path, loss, diverged, divergedAt: diverged ? loss.length : 0, settle, best, uphill, final: loss[loss.length - 1] };
}

/** A generic loop: `next` maps (position, state) to the new position and state; stops early if the loss blows up. */
function simulate(b: Bowl, steps: number, next: (p: Vec, g: Vec) => Vec): Run {
  let p: Vec = [b.start[0], b.start[1]];
  const path: Vec[] = [p];
  const loss: number[] = [lossAt(b, p)];
  let diverged = false;
  for (let t = 0; t < steps; t++) {
    p = next(p, gradAt(b, p));
    const l = lossAt(b, p);
    if (!Number.isFinite(l) || l > DIVERGED_LOSS) { diverged = true; break; }
    path.push(p);
    loss.push(l);
  }
  const r = finish(path, loss, diverged, steps);
  if (diverged) r.divergedAt = path.length;   // the step that blew up is step number `path.length`
  return r;
}

export function runGD(b: Bowl, eta: number, steps: number): Run {
  return simulate(b, steps, (p, g) => [p[0] - eta * g[0], p[1] - eta * g[1]]);
}

/** Heavy ball: v <- beta v + g, theta <- theta - eta v. With beta = 0 this is exactly runGD. */
export function runHB(b: Bowl, eta: number, beta: number, steps: number): Run {
  let v: Vec = [0, 0];
  return simulate(b, steps, (p, g) => {
    v = [beta * v[0] + g[0], beta * v[1] + g[1]];
    return [p[0] - eta * v[0], p[1] - eta * v[1]];
  });
}

/** RMSProp-style: s <- rho s + (1 - rho) g^2 (per coordinate), theta <- theta - eta g / (sqrt(s) + eps). */
export function runRMS(b: Bowl, eta: number, steps: number): Run {
  let s: Vec = [0, 0];
  return simulate(b, steps, (p, g) => {
    s = [RHO * s[0] + (1 - RHO) * g[0] * g[0], RHO * s[1] + (1 - RHO) * g[1] * g[1]];
    return [p[0] - (eta * g[0]) / (Math.sqrt(s[0]) + EPS), p[1] - (eta * g[1]) / (Math.sqrt(s[1]) + EPS)];
  });
}

/** Heavy-ball velocity after each step (needed for the arrows at the current step). */
export function hbVelocities(b: Bowl, beta: number, steps: number, path: Vec[]): Vec[] {
  const out: Vec[] = [[0, 0]];
  let v: Vec = [0, 0];
  for (let t = 0; t < Math.min(steps, path.length - 1); t++) {
    const g = gradAt(b, path[t]);
    v = [beta * v[0] + g[0], beta * v[1] + g[1]];
    out.push(v);
  }
  return out;   // out[t] is the velocity used for step t -> t + 1 (out[0] is a placeholder)
}

/** Largest step size for which each method is stable on this bowl, as a multiple r = eta * kappa (plain GD: r < 1). */
export const gdLimit = () => 1;
export const hbLimit = (beta: number) => 1 + beta;
