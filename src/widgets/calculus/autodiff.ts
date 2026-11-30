// P1.C10: the graph for f(x, y) = (x + y) * sin(x), used by the step-through widget (GraphStepper).
//
//   x ---> a = x + y ---> f = a * s
//   y --/                  ^
//   x ---> s = sin x ------/
//
// x is used twice (in a and in s): the fan-out. Everything here is a pure function so it can be tested without the browser.

export type NodeId = 'x' | 'y' | 'a' | 's' | 'f';
export type Mode = 'reverse' | 'forward';
export type Seed = 'x' | 'y';
export type Values = Record<NodeId, number>;

export const NODES: NodeId[] = ['x', 'y', 'a', 's', 'f'];
/** Edges point in the direction of the forward pass. */
export const EDGES: { key: string; from: NodeId; to: NodeId }[] = [
  { key: 'xs', from: 'x', to: 's' },
  { key: 'xa', from: 'x', to: 'a' },
  { key: 'ya', from: 'y', to: 'a' },
  { key: 'af', from: 'a', to: 'f' },
  { key: 'sf', from: 's', to: 'f' },
];
export const FWD_STEPS = 4; // inputs, a, s, f
export const BWD_STEPS = 5; // seed, f sends to a and s, s sends to x, a sends to x, a sends to y

export function values(x: number, y: number): Values {
  const a = x + y;
  const s = Math.sin(x);
  return { x, y, a, s, f: a * s };
}

/** Local derivative of an edge: the derivative of the edge's end node with respect to its start node, at the forward values. */
export function local(v: Values, key: string): number {
  switch (key) {
    case 'xs': return Math.cos(v.x); // s = sin x
    case 'xa': return 1; // a = x + y
    case 'ya': return 1;
    case 'af': return v.s; // f = a * s: the other factor
    case 'sf': return v.a;
    default: return NaN;
  }
}

/** The exact partial derivatives of f, from the formula f_x = sin x + (x + y) cos x and f_y = sin x. */
export function formulaGrads(x: number, y: number) {
  return { dx: Math.sin(x) + (x + y) * Math.cos(x), dy: Math.sin(x) };
}

/** Central differences of f (no rules used). */
export function centralGrads(x: number, y: number, h = 1e-5) {
  const F = (p: number, q: number) => (p + q) * Math.sin(p);
  return { dx: (F(x + h, y) - F(x - h, y)) / (2 * h), dy: (F(x, y + h) - F(x, y - h)) / (2 * h) };
}

/** Which nodes have a forward value after k forward steps. */
export function computed(k: number): Set<NodeId> {
  const s = new Set<NodeId>();
  if (k >= 1) { s.add('x'); s.add('y'); }
  if (k >= 2) s.add('a');
  if (k >= 3) s.add('s');
  if (k >= 4) s.add('f');
  return s;
}

export type Reverse = {
  grad: Partial<Record<NodeId, number>>; // gradient of f with respect to the node, as far as it is known
  final: Set<NodeId>; // nodes whose gradient has received every contribution
  xParts: number[]; // contributions to x so far (one per use)
};

/** Reverse mode after k backward steps (0 to 5). Needs the forward values. */
export function reverseAfter(v: Values, k: number): Reverse {
  const grad: Partial<Record<NodeId, number>> = {};
  const final = new Set<NodeId>();
  const xParts: number[] = [];
  if (k >= 1) { grad.f = 1; final.add('f'); }
  if (k >= 2) {
    grad.a = grad.f! * local(v, 'af');
    grad.s = grad.f! * local(v, 'sf');
    final.add('a'); final.add('s');
  }
  if (k >= 3) { xParts.push(grad.s! * local(v, 'xs')); grad.x = xParts[0]; }
  if (k >= 4) { xParts.push(grad.a! * local(v, 'xa')); grad.x = xParts[0] + xParts[1]; final.add('x'); }
  if (k >= 5) { grad.y = grad.a! * local(v, 'ya'); final.add('y'); }
  return { grad, final, xParts };
}

/** Forward mode with a seed: the derivative of every computed node with respect to the seeded input, after k forward steps. */
export function forwardAfter(v: Values, seed: Seed, k: number): Partial<Record<NodeId, number>> {
  const t: Partial<Record<NodeId, number>> = {};
  if (k >= 1) { t.x = seed === 'x' ? 1 : 0; t.y = seed === 'y' ? 1 : 0; }
  if (k >= 2) t.a = t.x! * local(v, 'xa') + t.y! * local(v, 'ya');
  if (k >= 3) t.s = t.x! * local(v, 'xs');
  if (k >= 4) t.f = t.a! * local(v, 'af') + t.s! * local(v, 'sf');
  return t;
}

/** Edges used in a step (for highlighting). */
export function activeEdges(mode: Mode, fwd: number, bwd: number): string[] {
  if (mode === 'forward' || bwd === 0) {
    return fwd === 2 ? ['xa', 'ya'] : fwd === 3 ? ['xs'] : fwd === 4 ? ['af', 'sf'] : [];
  }
  return bwd === 2 ? ['af', 'sf'] : bwd === 3 ? ['xs'] : bwd === 4 ? ['xa'] : bwd === 5 ? ['ya'] : [];
}

/** Nodes just filled in by the current step (for highlighting). */
export function activeNodes(mode: Mode, fwd: number, bwd: number): NodeId[] {
  if (mode === 'forward' || bwd === 0) {
    return fwd === 1 ? ['x', 'y'] : fwd === 2 ? ['a'] : fwd === 3 ? ['s'] : fwd === 4 ? ['f'] : [];
  }
  return bwd === 1 ? ['f'] : bwd === 2 ? ['a', 's'] : bwd === 3 || bwd === 4 ? ['x'] : bwd === 5 ? ['y'] : [];
}

// ---------- the cost widget ----------
export const SIZES = [1, 2, 3, 5, 10, 100, 1000, 10000, 100000, 1000000, 10000000];

export type Passes = { forward: number; reverse: number; finite: number; winner: 'reverse' | 'forward' | 'tie' };
/** Passes needed for the full Jacobian of a function with n inputs and m outputs. Finite differences: two evaluations per input. */
export function passes(n: number, m: number): Passes {
  return { forward: n, reverse: m, finite: 2 * n, winner: m < n ? 'reverse' : n < m ? 'forward' : 'tie' };
}
