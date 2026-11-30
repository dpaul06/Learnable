// P1.C9: the functions, rules and sums used by the integral widgets.
export type Rule = 'L' | 'R' | 'M' | 'T';

export const RULES: { key: Rule; name: string; long: string }[] = [
  { key: 'L', name: 'left', long: 'left rule (height at the left end of each strip)' },
  { key: 'R', name: 'right', long: 'right rule (height at the right end of each strip)' },
  { key: 'M', name: 'midpoint', long: 'midpoint rule (height in the middle of each strip)' },
  { key: 'T', name: 'trapezoid', long: 'trapezoid rule (a slanted top joins the two ends)' },
];

/** The numbers of rectangles the slider offers (a roughly logarithmic list). */
export const N_LIST = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 300];

export type IntPreset = {
  key: string;
  name: string;                    // button label
  label: string;                   // f(x) = ...
  f: (x: number) => number;
  F: (x: number) => number;        // an antiderivative: F' = f on the allowed range
  unit: number;                    // a and b move in steps of this size
  lo: number;                      // smallest allowed a
  steps: number;                   // a and b are lo + i * unit, i = 0 .. steps
  a0: number;                      // starting index of a
  b0: number;                      // starting index of b
  piUnits?: boolean;               // write the numbers as multiples of pi
  note: string;                    // one line about this preset
};

export const IPRESETS: IntPreset[] = [
  { key: 'sq', name: 'x²', label: 'f(x) = x²', f: (x) => x * x, F: (x) => (x * x * x) / 3,
    unit: 0.25, lo: 0, steps: 12, a0: 0, b0: 4,
    note: 'On [0, 1] the exact area is 1/3.' },
  { key: 'speed', name: 'speed 2t', label: 'f(x) = 2x (the toy car’s speed, distance x² from P1.C1)', f: (x) => 2 * x, F: (x) => x * x,
    unit: 0.25, lo: 0, steps: 16, a0: 0, b0: 12,
    note: 'On [0, 3] the exact area is 9: the car’s distance, 3² metres.' },
  { key: 'sin', name: 'sin x', label: 'f(x) = sin x', f: Math.sin, F: (x) => -Math.cos(x),
    unit: Math.PI / 4, lo: 0, steps: 8, a0: 0, b0: 4, piUnits: true,
    note: 'On [0, π] the exact area is 2. Make b = 2π and the part below the axis cancels the part above.' },
  { key: 'cross', name: 'x² − 1', label: 'f(x) = x² − 1', f: (x) => x * x - 1, F: (x) => (x * x * x) / 3 - x,
    unit: 0.25, lo: 0, steps: 12, a0: 0, b0: 8,
    note: 'f is below the axis on [0, 1] and above it on [1, 2]. The exact signed area on [0, 2] is 2/3.' },
  { key: 'exp', name: 'e⁻ˣ', label: 'f(x) = e⁻ˣ (a density, P1.D2)', f: (x) => Math.exp(-x), F: (x) => -Math.exp(-x),
    unit: 0.5, lo: 0, steps: 16, a0: 0, b0: 6,
    note: 'The area from 0 to b is 1 − e⁻ᵇ. It creeps up towards 1 but never passes it.' },
  { key: 'inv', name: '1/x', label: 'f(x) = 1/x (x > 0)', f: (x) => 1 / x, F: (x) => Math.log(x),
    unit: 0.5, lo: 0.5, steps: 11, a0: 1, b0: 7,
    note: 'The exact area from a to b is ln b − ln a. From 1 to 4 it is ln 4 = 1.386.' },
];

export type Shape = { pts: [number, number][]; sign: 1 | -1; sx?: number; sy?: number };

/** The shapes (rectangles, or trapezoids split at a sign change) of a Riemann sum, and their signed areas. */
export function riemann(f: (x: number) => number, a: number, b: number, n: number, rule: Rule) {
  const dx = (b - a) / n;
  const shapes: Shape[] = [];
  let pos = 0;
  let neg = 0;
  const add = (area: number) => { if (area >= 0) pos += area; else neg += -area; };
  for (let i = 0; i < n; i++) {
    const x0 = a + i * dx;
    const x1 = i === n - 1 ? b : a + (i + 1) * dx;
    if (rule === 'T') {
      const y0 = f(x0), y1 = f(x1);
      if (y0 * y1 < 0) {
        const xc = x0 + (dx * y0) / (y0 - y1);
        shapes.push({ pts: [[x0, 0], [xc, 0], [x0, y0]], sign: y0 > 0 ? 1 : -1 });
        shapes.push({ pts: [[xc, 0], [x1, 0], [x1, y1]], sign: y1 > 0 ? 1 : -1 });
        add((y0 * (xc - x0)) / 2);
        add((y1 * (x1 - xc)) / 2);
      } else {
        const area = ((y0 + y1) / 2) * dx;
        shapes.push({ pts: [[x0, 0], [x1, 0], [x1, y1], [x0, y0]], sign: y0 + y1 >= 0 ? 1 : -1 });
        add(area);
      }
    } else {
      const xs = rule === 'L' ? x0 : rule === 'R' ? x1 : (x0 + x1) / 2;
      const h = f(xs);
      shapes.push({ pts: [[x0, 0], [x1, 0], [x1, h], [x0, h]], sign: h >= 0 ? 1 : -1, sx: xs, sy: h });
      add(h * dx);
    }
  }
  return { dx, shapes, pos, neg, total: pos - neg };
}
