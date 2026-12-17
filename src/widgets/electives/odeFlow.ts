// P11.9: maths of the "continuous flow of data" widget. A hand-set, time-dependent vector field in the plane,
//   dh/dt = f(h, t) = ( -w(t) y + (1 - r^2) x ,  w(t) x + (1 - r^2) y ),  w(t) = 1 + t,  r^2 = x^2 + y^2,
// a swirl that pulls points towards the unit circle. Nothing is trained: a trained network would give some such field.
// The spec compares every function with scripts/p11-9-reference.py (NumPy).

export type Vec = [number, number];
export type Method = 'euler' | 'rk4';

export const GRID = [-1.2, -0.4, 0.4, 1.2];
export const START: Vec[] = GRID.flatMap((y) => GRID.map((x) => [x, y] as Vec)); // 16 points, row by row
export const NS = [1, 2, 4, 8, 32];
export const RES = 32; // the time slider has 32 positions; every n in NS divides it
export const REF_STEPS = 512; // the reference ODE solve: RK4 with 512 steps (agrees with 4000 steps to 1e-11)

export function field(h: Vec, t: number): Vec {
  const [x, y] = h;
  const r2 = x * x + y * y;
  const w = 1 + t;
  return [-w * y + (1 - r2) * x, w * x + (1 - r2) * y];
}

function eulerStep(h: Vec, t: number, d: number): Vec {
  const k = field(h, t);
  return [h[0] + d * k[0], h[1] + d * k[1]];
}
function rk4Step(h: Vec, t: number, d: number): Vec {
  const k1 = field(h, t);
  const k2 = field([h[0] + (d / 2) * k1[0], h[1] + (d / 2) * k1[1]], t + d / 2);
  const k3 = field([h[0] + (d / 2) * k2[0], h[1] + (d / 2) * k2[1]], t + d / 2);
  const k4 = field([h[0] + d * k3[0], h[1] + d * k3[1]], t + d);
  return [h[0] + (d / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), h[1] + (d / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])];
}

/** The n+1 states h_0..h_n of n steps on [0,1]. Euler: h_{k+1} = h_k + (1/n) f(h_k, t_k), a residual net with f scaled by 1/n. */
export function path(p: Vec, n: number, method: Method): Vec[] {
  const d = 1 / n;
  const out: Vec[] = [[p[0], p[1]]];
  let h: Vec = [p[0], p[1]];
  for (let k = 0; k < n; k++) {
    h = method === 'euler' ? eulerStep(h, k * d, d) : rk4Step(h, k * d, d);
    out.push(h);
  }
  return out;
}

/** Number of evaluations of f for n steps. */
export const evalsPerStep = (m: Method) => (m === 'euler' ? 1 : 4);
export const nfe = (n: number, m: Method) => n * evalsPerStep(m);

const REF = START.map((p) => path(p, REF_STEPS, 'rk4'));
/** The ODE solution of point i at time j/RES (RK4 with REF_STEPS steps). */
export const refAt = (i: number, j: number): Vec => REF[i][(j * REF_STEPS) / RES];
export const refPath = (i: number): Vec[] => REF[i].filter((_, k) => k % 4 === 0);

const dist = (a: Vec, b: Vec) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Distance at t = 1 between the n-step net and the ODE, for every start point. */
export function endErrors(n: number, m: Method): number[] {
  return START.map((p, i) => dist(path(p, n, m)[n], refAt(i, RES)));
}
export const meanOf = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
export const maxOf = (a: number[]) => a.reduce((s, v) => Math.max(s, v), 0);

/** Completed layers at slider position j when the net has n layers. */
export const layerAt = (j: number, n: number) => Math.floor((j * n) / RES + 1e-9);
/** Slider positions of the layer boundaries, for the Step button. */
export const layerJ = (k: number, n: number) => Math.round((k * RES) / n);
