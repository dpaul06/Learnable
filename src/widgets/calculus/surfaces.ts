// Surfaces z = f(x, y) for the P1.C4 widgets, with their exact partial derivatives.
// The "loss" surface is the mean squared error of the P0.2 model  y-hat = w x + b  on the data (1,2), (2,3), (3,7).
export type Surface = {
  key: string;
  name: string;            // button label
  label: string;           // f(x, y) = ...
  vx: string;              // name of the first input
  vy: string;              // name of the second input
  vz: string;              // name of the output
  f: (x: number, y: number) => number;
  fx: (x: number, y: number) => number;   // exact partial derivative with respect to the first input
  fy: (x: number, y: number) => number;   // ... with respect to the second input
  fxText: string;          // the partial derivatives as formulas
  fyText: string;
  xr: [number, number];
  yr: [number, number];
  zr: [number, number];    // the height range shown (the surface stays inside it on the whole domain)
  x0: number;
  y0: number;
};

const DX = [1, 2, 3];
const DY = [2, 3, 7];
export const lossP02 = (w: number, b: number) => DX.reduce((s, x, i) => s + (w * x + b - DY[i]) ** 2, 0) / 3;
// The loss expands to (14 w² + 12 w b + 3 b² − 58 w − 24 b + 62) / 3, so its partial derivatives are:
export const lossW = (w: number, b: number) => (28 * w + 12 * b - 58) / 3;
export const lossB = (w: number, b: number) => (12 * w + 6 * b - 24) / 3;

export const SURFACES: Surface[] = [
  {
    key: 'bowl', name: 'bowl', label: 'f(x, y) = x² + y²', vx: 'x', vy: 'y', vz: 'f',
    f: (x, y) => x * x + y * y, fx: (x) => 2 * x, fy: (_x, y) => 2 * y, fxText: '2x', fyText: '2y',
    xr: [-2, 2], yr: [-2, 2], zr: [0, 8], x0: 1, y0: 0.5,
  },
  {
    key: 'saddle', name: 'saddle', label: 'f(x, y) = x² − y²', vx: 'x', vy: 'y', vz: 'f',
    f: (x, y) => x * x - y * y, fx: (x) => 2 * x, fy: (_x, y) => -2 * y, fxText: '2x', fyText: '−2y',
    xr: [-2, 2], yr: [-2, 2], zr: [-4, 4], x0: 1, y0: 1,
  },
  {
    key: 'plane', name: 'tilted plane', label: 'f(x, y) = x − y/2', vx: 'x', vy: 'y', vz: 'f',
    f: (x, y) => x - y / 2, fx: () => 1, fy: () => -0.5, fxText: '1', fyText: '−1/2',
    xr: [-2, 2], yr: [-2, 2], zr: [-3, 3], x0: 0.5, y0: 0.5,
  },
  {
    key: 'loss', name: 'loss L(w, b)', label: 'L(w, b) = mean squared error of ŷ = w·x + b', vx: 'w', vy: 'b', vz: 'L',
    f: lossP02, fx: lossW, fy: lossB, fxText: '(28w + 12b − 58)/3', fyText: '(12w + 6b − 24)/3',
    xr: [0, 4], yr: [-2, 2], zr: [0, 42], x0: 1, y0: 0,
  },
];
