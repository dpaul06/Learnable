// P11.9: why a flow cannot map x to -x in one dimension, and what a residual net or an extra dimension changes.
// One-dimensional field f(h) = -a h (hand-set). The ODE solution is x e^{-a t}. A net of n Euler steps (a residual net
// whose branch is f/n) gives x (1 - a/n)^k after k layers. The augmented flow adds a second coordinate z, starting at 0,
// and turns the pair (h, z) by half a turn: dh/dt = -pi z, dz/dt = pi h, so (h, z) = (x cos(pi t), x sin(pi t)).

export const XS = [-1, -0.5, 0, 0.5, 1];
export const RES = 48; // time slider positions; every n in NSTEPS divides it
export const NSTEPS = [1, 2, 3, 4, 6, 8];
export const A_VALUES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4];

export const odeH = (x: number, a: number, t: number) => x * Math.exp(-a * t);
export const eulerFactor = (a: number, n: number) => 1 - a / n;
/** The n+1 states of n Euler steps of dh/dt = -a h on [0,1] from x. */
export function eulerPath(x: number, a: number, n: number): number[] {
  const out = [x];
  for (let k = 0; k < n; k++) out.push(out[k] * eulerFactor(a, n));
  return out;
}
export const eulerEnd = (x: number, a: number, n: number) => x * Math.pow(eulerFactor(a, n), n);

export const augField = (h: number, z: number): [number, number] => [-Math.PI * z, Math.PI * h];
export const augState = (x: number, t: number): [number, number] => [x * Math.cos(Math.PI * t), x * Math.sin(Math.PI * t)];

/** Completed layers at slider position j for n layers. */
export const layerAt = (j: number, n: number) => Math.floor((j * n) / RES + 1e-9);
export const layerJ = (k: number, n: number) => Math.round((k * RES) / n);
