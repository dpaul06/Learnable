// P3.A11: scaling helpers for the "Which neighbour is nearest?" widget (pure functions, tested against NumPy).
export type Kind = 'raw' | 'standard' | 'minmax' | 'robust';
export type Person = { name: string; age: number; income: number };

export const QUERY: Person = { name: 'Alice', age: 25, income: 50000 };
export const TRAIN: Person[] = [
  { name: 'Bob', age: 60, income: 50500 },
  { name: 'Carol', age: 26, income: 60000 },
  { name: 'Dan', age: 45, income: 80000 },
  { name: 'Eva', age: 33, income: 30000 },
  { name: 'Finn', age: 52, income: 120000 },
];

/** NumPy's default percentile (linear interpolation between order statistics). */
export function percentile(values: number[], p: number): number {
  const v = [...values].sort((a, b) => a - b);
  const pos = ((v.length - 1) * p) / 100;
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, v.length - 1);
  return v[lo] + (v[hi] - v[lo]) * (pos - lo);
}

export type Params = { center: [number, number]; scale: [number, number] };

/** The two numbers per feature that a scaler learns from the TRAINING rows (population standard deviation, like scikit-learn). */
export function fitScaler(kind: Kind, rows: Person[]): Params {
  const cols = [rows.map((r) => r.age), rows.map((r) => r.income)];
  if (kind === 'raw') return { center: [0, 0], scale: [1, 1] };
  const center: number[] = [];
  const scale: number[] = [];
  for (const c of cols) {
    if (kind === 'standard') {
      const m = c.reduce((a, b) => a + b, 0) / c.length;
      const sd = Math.sqrt(c.reduce((a, b) => a + (b - m) ** 2, 0) / c.length);
      center.push(m);
      scale.push(sd);
    } else if (kind === 'minmax') {
      const lo = Math.min(...c);
      center.push(lo);
      scale.push(Math.max(...c) - lo);
    } else {
      center.push(percentile(c, 50));
      scale.push(percentile(c, 75) - percentile(c, 25));
    }
  }
  return { center: [center[0], center[1]], scale: [scale[0], scale[1]] };
}

export function transform(p: Person, par: Params): [number, number] {
  return [(p.age - par.center[0]) / par.scale[0], (p.income - par.center[1]) / par.scale[1]];
}

export function distance(a: [number, number], b: [number, number]): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export type Row = { name: string; point: [number, number]; d: number };

export function compute(kind: Kind) {
  const par = fitScaler(kind, TRAIN);
  const q = transform(QUERY, par);
  const rows: Row[] = TRAIN.map((r) => {
    const point = transform(r, par);
    return { name: r.name, point, d: distance(point, q) };
  });
  const nearest = rows.reduce((a, b) => (b.d < a.d ? b : a));
  return { par, query: q, rows, nearest };
}
