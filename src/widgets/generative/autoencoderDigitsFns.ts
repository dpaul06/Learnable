// Logic for the "latent space: hover to decode" widget of P8.2. No DOM here, so tests can import it.
// The decoder is a small network trained in PyTorch (see lesson-plans/P8.2.md): 2 -> 64 -> 64 -> 64, ReLU, ReLU, sigmoid.
import model from './autoencoderDigitsModel.json' with { type: 'json' };

export type Layer = { W: number[][]; b: number[] };
export type Model = {
  sizes: number[];
  activations: string[];
  layers: Layer[];
  codes: number[][];
  labels: number[];
  gapDistance: number;
  mse: number;
  reference: { z: number[]; out: number[] }[];
};
export const MODEL = model as unknown as Model;

export const N = MODEL.codes.length;
export const DIGIT_COLORS = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'];

/** The decoder g: a code z (2 numbers) to 64 pixel values between 0 and 1. Same maths as the PyTorch decoder. */
export function decode(z: number[], m: Model = MODEL): number[] {
  let a = z;
  m.layers.forEach((L, li) => {
    const out = new Array<number>(L.b.length);
    for (let j = 0; j < out.length; j++) {
      const row = L.W[j];
      let s = L.b[j];
      for (let i = 0; i < row.length; i++) s += row[i] * a[i];
      out[j] = li < m.layers.length - 1 ? Math.max(0, s) : 1 / (1 + Math.exp(-s));
    }
    a = out;
  });
  return a;
}

/** The real digit whose code is nearest to z, and the distance to it (in code units). */
export function nearestCode(z: number[], m: Model = MODEL): { index: number; dist: number } {
  let best = 0, bd = Infinity;
  for (let i = 0; i < m.codes.length; i++) {
    const dx = m.codes[i][0] - z[0], dy = m.codes[i][1] - z[1];
    const d = dx * dx + dy * dy;
    if (d < bd) { bd = d; best = i; }
  }
  return { index: best, dist: Math.sqrt(bd) };
}

/** Points on the straight line from a to b in the plane: n points, including both ends. */
export function lineBetween(a: number[], b: number[], n: number): number[][] {
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0 : i / (n - 1);
    return [(1 - t) * a[0] + t * b[0], (1 - t) * a[1] + t * b[1]];
  });
}

/** The data file has one digit per line: the label, then 64 characters in base 17 (counts 0 to 16). Returns pixels / 16. */
export function parseDigits(text: string): number[][] {
  return text.split('\n').filter((l) => l.trim()).map((l) => {
    const t = l.trim();
    return Array.from(t.slice(1), (c) => parseInt(c, 17) / 16);
  });
}

export function mseBetween(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2;
  return s / a.length;
}

/** Of the real digits of class c, the one whose code is closest to the middle (median) of that class. */
export function classAnchor(c: number, m: Model = MODEL): number {
  const idx = m.labels.map((l, i) => (l === c ? i : -1)).filter((i) => i >= 0);
  const med = (v: number[]) => { const s = [...v].sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
  const mx = med(idx.map((i) => m.codes[i][0])), my = med(idx.map((i) => m.codes[i][1]));
  let best = idx[0], bd = Infinity;
  for (const i of idx) {
    const d = (m.codes[i][0] - mx) ** 2 + (m.codes[i][1] - my) ** 2;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

/** The median code of class c (used to place the digit label on the plane). */
export function classMedian(c: number, m: Model = MODEL): [number, number] {
  const idx = m.labels.map((l, i) => (l === c ? i : -1)).filter((i) => i >= 0);
  const med = (v: number[]) => { const s = [...v].sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
  return [med(idx.map((i) => m.codes[i][0])), med(idx.map((i) => m.codes[i][1]))];
}

export const VIEW = { x: [-11, 19] as [number, number], y: [-23, 16] as [number, number] };

/** Share of the most common digit among the 7 codes nearest to z (1 means all seven agree). */
export function neighbourAgreement(z: number[], m: Model = MODEL): number {
  const d = m.codes.map((c, i) => ({ i, d: (c[0] - z[0]) ** 2 + (c[1] - z[1]) ** 2 }));
  d.sort((a, b) => a.d - b.d);
  const count: Record<number, number> = {};
  for (const { i } of d.slice(0, 7)) count[m.labels[i]] = (count[m.labels[i]] ?? 0) + 1;
  return Math.max(...Object.values(count)) / 7;
}

/** Colour of the digit written on a label disc: black on the light colours, white on the dark ones. */
export const LABEL_INK = ['#fff', '#000', '#fff', '#fff', '#fff', '#fff', '#000', '#fff', '#000', '#000'];
