// P1.C7: five maps from the plane to the plane, with exact Jacobians, for the "tiny square" widget.
// A map takes (a, b) to (u, v). jac returns [[du/da, du/db], [dv/da, dv/db]] as [j11, j12, j21, j22].
export type Pt = { x: number; y: number };
export type Mat = [number, number, number, number]; // [[a, b], [c, d]] row by row

export type JMap = {
  key: string;
  name: string;
  inNames: [string, string];
  outNames: [string, string];
  /** the formula, for the caption above the plots */
  label: string;
  f: (a: number, b: number) => [number, number];
  jac: (a: number, b: number) => Mat;
  /** the input plane shown on the left */
  xr: [number, number];
  yr: [number, number];
  /** where the square's lower-left corner may be (the square also stays inside the plot) */
  lo: [number, number];
  p0: [number, number];
  h0: number;
  hMax: number;
  /** a one-sentence "what to notice" for the preset */
  notice: string;
  linear?: boolean;
};

const sig = (z: number) => 1 / (1 + Math.exp(-z));

// The layer: y = sigmoid(W x + b) with W = [[2, -1], [1, 2]] (the matrix of P1.B8) and b = (0.5, -1).
const LW: Mat = [2, -1, 1, 2];
const LB: [number, number] = [0.5, -1];
// The swirl: rotate each point by the angle 0.15 * (its squared distance from the origin).
const SA = 0.15;
// The wobble: (x + 0.5 sin y, y + 0.5 sin x).
const WA = 0.5;

export const MAPS: JMap[] = [
  {
    key: 'polar',
    name: 'Polar to Cartesian',
    inNames: ['r', 'θ'],
    outNames: ['x', 'y'],
    label: '(r, θ) ↦ (x, y) = (r cos θ, r sin θ)',
    f: (r, t) => [r * Math.cos(t), r * Math.sin(t)],
    jac: (r, t) => [Math.cos(t), -r * Math.sin(t), Math.sin(t), r * Math.cos(t)],
    xr: [0, 3.5], yr: [0, 3.4], lo: [0, 0], p0: [2, Math.PI / 6], h0: 0.3, hMax: 1,
    notice: 'A square in the (r, θ) plane becomes a piece of a ring. The angle side is stretched by r, so det J = r.',
  },
  {
    key: 'swirl',
    name: 'Swirl',
    inNames: ['x', 'y'],
    outNames: ['u', 'v'],
    label: 'rotate each point by the angle 0.15 × (x² + y²)',
    f: (x, y) => {
      const p = SA * (x * x + y * y), c = Math.cos(p), s = Math.sin(p);
      return [x * c - y * s, x * s + y * c];
    },
    jac: (x, y) => {
      const p = SA * (x * x + y * y), c = Math.cos(p), s = Math.sin(p);
      const u = x * c - y * s, v = x * s + y * c;
      return [c - 2 * SA * x * v, -s - 2 * SA * y * v, s + 2 * SA * x * u, c + 2 * SA * y * u];
    },
    xr: [-2, 2], yr: [-2, 2], lo: [-2, -2], p0: [1, 0.5], h0: 0.3, hMax: 0.8,
    notice: 'The shape is sheared and turned, yet det J stays 1 everywhere: areas are kept, shapes are not.',
  },
  {
    key: 'wobble',
    name: 'Wobble',
    inNames: ['x', 'y'],
    outNames: ['u', 'v'],
    label: '(x, y) ↦ (x + 0.5 sin y, y + 0.5 sin x)',
    f: (x, y) => [x + WA * Math.sin(y), y + WA * Math.sin(x)],
    jac: (x, y) => [1, WA * Math.cos(y), WA * Math.cos(x), 1],
    xr: [-2, 2], yr: [-2, 2], lo: [-2, -2], p0: [0.3, 0.3], h0: 1, hMax: 1.5,
    notice: 'The sides bend, but at a small size the curved image settles onto a parallelogram.',
  },
  {
    key: 'layer',
    name: 'A layer',
    inNames: ['x₁', 'x₂'],
    outNames: ['y₁', 'y₂'],
    label: 'y = σ(Wx + b), W = [[2, −1], [1, 2]], b = (0.5, −1)',
    f: (x, y) => [sig(LW[0] * x + LW[1] * y + LB[0]), sig(LW[2] * x + LW[3] * y + LB[1])],
    jac: (x, y) => {
      const a = sig(LW[0] * x + LW[1] * y + LB[0]), b = sig(LW[2] * x + LW[3] * y + LB[1]);
      const da = a * (1 - a), db = b * (1 - b);
      return [da * LW[0], da * LW[1], db * LW[2], db * LW[3]];
    },
    xr: [-2, 2], yr: [-2, 2], lo: [-2, -2], p0: [0.5, 0.5], h0: 0.3, hMax: 1,
    notice: 'J = diag(σ′) W: the rows of W are scaled by the slopes of the sigmoid. Far from the middle the slopes are tiny and the square is nearly flattened.',
  },
  {
    key: 'linear',
    name: 'Linear map',
    inNames: ['x', 'y'],
    outNames: ['u', 'v'],
    label: '(x, y) ↦ A(x, y), A = [[2, −1], [1, 2]]',
    f: (x, y) => [LW[0] * x + LW[1] * y, LW[2] * x + LW[3] * y],
    jac: () => [LW[0], LW[1], LW[2], LW[3]],
    xr: [-2, 2], yr: [-2, 2], lo: [-2, -2], p0: [0.5, 0.5], h0: 1, hMax: 1.5,
    notice: 'For contrast: J = A at every point and every size, and the image is exactly the parallelogram.',
    linear: true,
  },
];

export const det2 = (m: Mat) => m[0] * m[3] - m[1] * m[2];

/** Central-difference Jacobian (column by column), the numerical check of the lesson. */
export function numJac(f: (a: number, b: number) => [number, number], a: number, b: number, h = 1e-5): Mat {
  const ca = f(a + h, b), cb = f(a - h, b), da = f(a, b + h), db = f(a, b - h);
  return [(ca[0] - cb[0]) / (2 * h), (da[0] - db[0]) / (2 * h), (ca[1] - cb[1]) / (2 * h), (da[1] - db[1]) / (2 * h)];
}

/** The boundary of the unit square, counterclockwise from the lower-left corner, n points per side. */
export function squareBoundary(n: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < n; i++) out.push({ x: i / n, y: 0 });
  for (let i = 0; i < n; i++) out.push({ x: 1, y: i / n });
  for (let i = 0; i < n; i++) out.push({ x: 1 - i / n, y: 1 });
  for (let i = 0; i < n; i++) out.push({ x: 0, y: 1 - i / n });
  return out;
}

/** (f(p + h s) − f(p)) / h for a point s of the unit square: the true image, magnified by 1/h. */
export function trueAt(m: JMap, p: Pt, h: number, s: Pt): Pt {
  const o = m.f(p.x, p.y), q = m.f(p.x + h * s.x, p.y + h * s.y);
  return { x: (q[0] - o[0]) / h, y: (q[1] - o[1]) / h };
}
/** J s: the same point according to the Jacobian (the parallelogram). */
export function linAt(J: Mat, s: Pt): Pt {
  return { x: J[0] * s.x + J[1] * s.y, y: J[2] * s.x + J[3] * s.y };
}

/** Unsigned area of a polygon (shoelace). */
export function polyArea(pts: Pt[]): number {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i], q = pts[(i + 1) % pts.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

export type Measure = {
  J: Mat;
  det: number;
  /** area of the true image divided by the area h² of the square */
  areaRatio: number;
  /** the largest distance between the true image and the Jacobian's picture of the same input point, in output units */
  gap: number;
  /** the same gap divided by h² */
  gapOverH2: number;
};

/** Everything the widget reports for the square with lower-left corner p and side h. */
export function measure(m: JMap, p: Pt, h: number, n = 48): Measure {
  const J = m.jac(p.x, p.y);
  const b = squareBoundary(n);
  let gapN = 0;
  const img = b.map((s) => {
    const t = trueAt(m, p, h, s), l = linAt(J, s);
    gapN = Math.max(gapN, Math.hypot(t.x - l.x, t.y - l.y));
    return t;
  });
  const gap = gapN * h;
  return { J, det: det2(J), areaRatio: polyArea(img), gap, gapOverH2: gap / (h * h) };
}
