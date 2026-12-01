// P1.F1: the loss surfaces of the "Loss landscape" widget, with exact gradients, the lowest points and the other flat points.
// Only the first one (the P0.2 loss) comes from real data. The others are small made-up functions, labelled as such.
import { lossP02, lossW, lossB } from '../calculus/surfaces';

export type FlatKind = 'local' | 'saddle';
export type Flat = { x: number; y: number; kind: FlatKind; name: string };

export type Landscape = {
  key: string;
  name: string;                 // button label
  label: string;                // the formula, in words and symbols
  origin: string;               // where the function comes from (honest labelling)
  vx: string;                   // input names
  vy: string;
  vz: string;                   // output name
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => [number, number];
  xr: [number, number];
  yr: [number, number];
  levels: number[];             // contour levels
  levelsText: string;
  x0: number;                   // starting point of the draggable point
  y0: number;
  yaw: number;                  // starting view (degrees)
  tilt: number;
  lowPoints: [number, number][];     // the lowest points inside the box (single points)
  lowCurves: [number, number][][];   // ... or whole curves of equally low points
  lowKind: 'unique' | 'edge' | 'curve';
  lowText: string;              // what the lowest points are, for the readout
  lowJump: [number, number];    // where the "go to the lowest point" button leads
  flats: Flat[];                // flat points that are not the lowest
  gref: number;                 // typical gradient length (for the "nearly flat" wording)
};

/** Newton's method for a root of g (g' given). Used only to polish the flat points of the two-valley surface. */
function newton(g: (t: number) => number, dg: (t: number) => number, t0: number): number {
  let t = t0;
  for (let i = 0; i < 60; i++) t -= g(t) / dg(t);
  return t;
}
const twoG = (t: number) => 4 * t * t * t - 4 * t + 0.3;           // d/dx of (x^2 - 1)^2 + 0.3 x
const twoDG = (t: number) => 12 * t * t - 4;
export const TWO_LEFT = newton(twoG, twoDG, -1);   // global minimum, about -1.0356
export const TWO_RIGHT = newton(twoG, twoDG, 1);   // local minimum, about 0.9601
export const TWO_HILL = newton(twoG, twoDG, 0.07); // the pass between them, about 0.0754

const curve = (a: number, b: number, n: number, y: (x: number) => number): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => { const x = a + ((b - a) * i) / n; return [x, y(x)] as [number, number]; });

export const LANDSCAPES: Landscape[] = [
  {
    key: 'p02', name: 'P0.2 loss ℒ(w, b)',
    label: 'ℒ(w, b) = ((w + b − 2)² + (2w + b − 3)² + (3w + b − 7)²) / 3',
    origin: 'the mean squared error of the line ŷ = w·x + b on the three points of P0.2',
    vx: 'w', vy: 'b', vz: 'ℒ',
    f: lossP02, grad: (w, b) => [lossW(w, b), lossB(w, b)],
    xr: [0, 4], yr: [-2, 2], levels: [2, 6, 10, 14, 18, 22, 26, 30, 34, 38], levelsText: 'ℒ = 2, 6, 10, …, 38',
    x0: 1, y0: 0, yaw: -35, tilt: 38,
    lowPoints: [[2.5, -1]], lowCurves: [], lowJump: [2.5, -1], lowKind: 'unique', lowText: 'one lowest point, w = 2.5 and b = −1',
    flats: [], gref: Math.hypot(10, 4),
  },
  {
    key: 'stretched', name: 'Stretched bowl',
    label: 'f(x, y) = x² + 10y²',
    origin: 'the bowl of P1.F3, ten times steeper along y than along x',
    vx: 'x', vy: 'y', vz: 'f',
    f: (x, y) => x * x + 10 * y * y, grad: (x, y) => [2 * x, 20 * y],
    xr: [-3.5, 3.5], yr: [-1.5, 1.5], levels: [2, 4, 8, 12, 16, 20, 24, 28, 32], levelsText: 'f = 2, 4, 8, 12, …, 32',
    x0: 2, y0: 0.6, yaw: -30, tilt: 34,
    lowPoints: [[0, 0]], lowCurves: [], lowJump: [0, 0], lowKind: 'unique', lowText: 'one lowest point, (0, 0), where f = 0',
    flats: [], gref: Math.hypot(7, 30),
  },
  {
    key: 'twomin', name: 'Two valleys (made up)',
    label: 'f(x, y) = (x² − 1)² + 0.3x + y²',
    origin: 'a function made up for this lesson, to show a local and a global minimum',
    vx: 'x', vy: 'y', vz: 'f',
    f: (x, y) => (x * x - 1) ** 2 + 0.3 * x + y * y, grad: (x, y) => [4 * x * (x * x - 1) + 0.3, 2 * y],
    xr: [-1.8, 1.8], yr: [-1.5, 1.5], levels: [0, 0.5, 1, 2, 3, 4, 5, 6, 7], levelsText: 'f = 0, 0.5, 1, 2, 3, …, 7',
    x0: 1.4, y0: 0.8, yaw: -50, tilt: 36,
    lowPoints: [[TWO_LEFT, 0]], lowCurves: [], lowJump: [TWO_LEFT, 0], lowKind: 'unique', lowText: 'the left valley floor, the global minimum',
    flats: [
      { x: TWO_RIGHT, y: 0, kind: 'local', name: 'local min' },
      { x: TWO_HILL, y: 0, kind: 'saddle', name: 'pass' },
    ],
    gref: Math.hypot(7, 3),
  },
  {
    key: 'saddle', name: 'Saddle',
    label: 'f(x, y) = x² − y²',
    origin: 'the saddle of P1.C5 and P1.C8',
    vx: 'x', vy: 'y', vz: 'f',
    f: (x, y) => x * x - y * y, grad: (x, y) => [2 * x, -2 * y],
    xr: [-2, 2], yr: [-2, 2], levels: [-3, -2, -1, 0, 1, 2, 3], levelsText: 'f = −3, −2, …, 3',
    x0: 1, y0: 0.5, yaw: -40, tilt: 32,
    lowPoints: [[0, -2], [0, 2]], lowCurves: [], lowJump: [0, 2], lowKind: 'edge', lowText: 'no lowest point exists: the surface keeps falling past the edge of the box (f = −4 at the two edge points marked)',
    flats: [{ x: 0, y: 0, kind: 'saddle', name: 'saddle' }], gref: Math.hypot(4, 4),
  },
  {
    key: 'product', name: 'Two multiplied weights',
    label: 'ℒ(w₁, w₂) = (w₁·w₂ − 2)²',
    origin: 'the squared error of the tiny model ŷ = w₁·w₂·x on one example, x = 1 and y = 2',
    vx: 'w₁', vy: 'w₂', vz: 'ℒ',
    f: (a, b) => (a * b - 2) ** 2, grad: (a, b) => [2 * (a * b - 2) * b, 2 * (a * b - 2) * a],
    xr: [-2.5, 2.5], yr: [-2.5, 2.5], levels: [0.5, 2, 4, 8, 16, 32, 64], levelsText: 'ℒ = 0.5, 2, 4, 8, 16, 32, 64',
    x0: 2.5, y0: -1, yaw: -40, tilt: 40,
    lowPoints: [], lowCurves: [curve(0.8, 2.5, 40, (x) => 2 / x), curve(-2.5, -0.8, 40, (x) => 2 / x)], lowJump: [2, 1], lowKind: 'curve',
    lowText: 'a whole curve of lowest points, every (w₁, w₂) with w₁·w₂ = 2, where ℒ = 0',
    flats: [{ x: 0, y: 0, kind: 'saddle', name: 'saddle' }], gref: Math.hypot(20, 20),
  },
];

// ---- the mesh for the 3-D view -------------------------------------------------------------------------------
export const MESH_N = 18; // quads per side: 324 quads, light enough for a phone
export type Mesh = { n: number; zlo: number; zhi: number; z: Float64Array; xs: number[]; ys: number[] };
const cache = new Map<string, Mesh>();
export function meshFor(L: Landscape): Mesh {
  let m = cache.get(L.key);
  if (m) return m;
  const n = MESH_N;
  const xs = Array.from({ length: n + 1 }, (_, i) => L.xr[0] + ((L.xr[1] - L.xr[0]) * i) / n);
  const ys = Array.from({ length: n + 1 }, (_, j) => L.yr[0] + ((L.yr[1] - L.yr[0]) * j) / n);
  const z = new Float64Array((n + 1) * (n + 1));
  let zlo = Infinity, zhi = -Infinity;
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const v = L.f(xs[i], ys[j]);
    z[j * (n + 1) + i] = v;
    if (v < zlo) zlo = v;
    if (v > zhi) zhi = v;
  }
  // the lowest and highest values of the whole box (the mesh corners and edges are exact; the minimum may lie between nodes)
  for (const p of L.lowPoints) zlo = Math.min(zlo, L.f(p[0], p[1]));
  for (const c of L.lowCurves) for (const p of c) zlo = Math.min(zlo, L.f(p[0], p[1]));
  m = { n, zlo, zhi, z, xs, ys };
  cache.set(L.key, m);
  return m;
}
