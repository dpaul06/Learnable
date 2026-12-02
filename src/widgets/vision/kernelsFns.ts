// P5.3: classic kernels applied to a small grey image. Pure functions, kept apart from the Svelte file so tests can check them.
// Images are 80x80 arrays of integers 0-255 (row-major, height first). Outputs are floats in the same units and can be negative or above 255.
// "Valid" mode only (P5.2): a 3x3 kernel on 80x80 gives 78x78. Padding is P5.4.
import { mulberry32 } from '../probability/dice';

export const N = 80;
export const OUT = N - 2;

export type Preset = {
  id: string;
  name: string;
  /** one 3x3 integer kernel, or two (x then y) for the gradient magnitude */
  kernels: number[][];
  /** every entry is multiplied by this (1/9 for the box blur) */
  factor: number;
  factorLabel: string;
  magnitude?: boolean;
  /** what a student should notice */
  note: string;
};

export const PRESETS: Preset[] = [
  { id: 'identity', name: 'Identity', kernels: [[0, 0, 0, 0, 1, 0, 0, 0, 0]], factor: 1, factorLabel: '', note: 'Copies the centre pixel. The output is the input without its 1-pixel border.' },
  { id: 'box', name: 'Box blur', kernels: [[1, 1, 1, 1, 1, 1, 1, 1, 1]], factor: 1 / 9, factorLabel: '1/9', note: 'Replaces each pixel by the average of its 3 by 3 patch. The weights sum to 1.' },
  { id: 'gauss', name: 'Gaussian blur', kernels: [[1, 2, 1, 2, 4, 2, 1, 2, 1]], factor: 1 / 16, factorLabel: '1/16', note: 'A weighted average: the centre counts most. The weights sum to 1.' },
  { id: 'sharpen', name: 'Sharpen', kernels: [[0, -1, 0, -1, 5, -1, 0, -1, 0]], factor: 1, factorLabel: '', note: 'The centre pixel plus how much it differs from its four neighbours. The weights sum to 1.' },
  { id: 'sobelx', name: 'Sobel x', kernels: [[-1, 0, 1, -2, 0, 2, -1, 0, 1]], factor: 1, factorLabel: '', note: 'Right column minus left column, middle row counted twice. Positive where brightness rises to the right. The weights sum to 0.' },
  { id: 'sobely', name: 'Sobel y', kernels: [[-1, -2, -1, 0, 0, 0, 1, 2, 1]], factor: 1, factorLabel: '', note: 'Bottom row minus top row. Positive where brightness rises going down. The weights sum to 0.' },
  { id: 'prewittx', name: 'Prewitt x', kernels: [[-1, 0, 1, -1, 0, 1, -1, 0, 1]], factor: 1, factorLabel: '', note: 'Like Sobel x with all three rows counted equally. The weights sum to 0.' },
  { id: 'prewitty', name: 'Prewitt y', kernels: [[-1, -1, -1, 0, 0, 0, 1, 1, 1]], factor: 1, factorLabel: '', note: 'Like Sobel y with all three columns counted equally. The weights sum to 0.' },
  { id: 'laplacian', name: 'Laplacian', kernels: [[0, 1, 0, 1, -4, 1, 0, 1, 0]], factor: 1, factorLabel: '', note: 'Sum of the four neighbours minus four times the centre. It reacts to a change of the slope, so a step edge gives a pair of opposite signs. The weights sum to 0.' },
  {
    id: 'magnitude', name: 'Sobel magnitude', kernels: [[-1, 0, 1, -2, 0, 2, -1, 0, 1], [-1, -2, -1, 0, 0, 0, 1, 2, 1]], factor: 1, factorLabel: '', magnitude: true,
    note: 'The length of the pair (Sobel x, Sobel y): how strong the brightness change is, in any direction. Never negative.',
  },
];

export type Dim = 'single' | 'magnitude';

// ---- the test scene -------------------------------------------------------

/** Standard normal numbers from a seeded generator (Box-Muller). */
export function gaussianField(seed: number, n: number): number[] {
  const r = mulberry32(seed);
  const out: number[] = [];
  while (out.length < n) {
    const u = Math.max(r(), 1e-12), v = r();
    const m = Math.sqrt(-2 * Math.log(u));
    out.push(m * Math.cos(2 * Math.PI * v), m * Math.sin(2 * Math.PI * v));
  }
  return out.slice(0, n);
}

/** The built-in scene before noise: a left-to-right gradient, a bright disc, a dark rectangle, a bright diagonal line and two letter-like dark strokes (E and L). */
export function sceneClean(): number[] {
  const img = new Array<number>(N * N).fill(0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) img[y * N + x] = 50 + (x / (N - 1)) * 80; // 50 .. 130
  const set = (x: number, y: number, v: number) => { if (x >= 0 && x < N && y >= 0 && y < N) img[y * N + x] = v; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if ((x - 24) ** 2 + (y - 26) ** 2 <= 14 * 14) set(x, y, 230); // disc
    if (x >= 46 && x < 70 && y >= 12 && y < 34) set(x, y, 15); // dark rectangle
    if (Math.abs(x - 8 - (70 - y) * 1.0) <= 1.6 && y >= 44 && y <= 70) set(x, y, 240); // diagonal line, about 3 px wide
  }
  const rect = (x0: number, y0: number, x1: number, y1: number, v: number) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) set(x, y, v); };
  // letter E (x 46..58, y 46..70), strokes 3 px wide
  rect(46, 46, 49, 70, 20); rect(46, 46, 58, 49, 20); rect(46, 57, 56, 60, 20); rect(46, 67, 58, 70, 20);
  // letter L (x 64..74, y 46..70)
  rect(64, 46, 67, 70, 20); rect(64, 67, 74, 70, 20);
  return img;
}

/** Scene plus Gaussian noise of standard deviation sigma (in 0-255 units), rounded and clipped to 0-255. */
export function scene(sigma: number): number[] {
  const base = sceneClean();
  if (sigma <= 0) return base.map(Math.round);
  const z = gaussianField(7, N * N);
  return base.map((v, i) => Math.round(Math.min(255, Math.max(0, v + sigma * z[i]))));
}

/** Add noise to any picture (used for the reader's photo too). */
export function withNoise(base: number[], sigma: number): number[] {
  if (sigma <= 0) return base.slice();
  const z = gaussianField(7, N * N);
  return base.map((v, i) => Math.round(Math.min(255, Math.max(0, v + sigma * z[i]))));
}

// ---- filtering -------------------------------------------------------------

/** Output at one position (r, c) = top-left of the patch: sum of patch times the integer kernel (no factor). */
export function patchOf(img: number[], r: number, c: number): number[] {
  const p: number[] = [];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) p.push(img[(r + i) * N + (c + j)]);
  return p;
}
export const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

/** Valid-mode cross-correlation with a 3x3 kernel (row-major, length 9); result is 78x78. */
export function correlate3(img: number[], k: number[], factor = 1): Float64Array {
  const out = new Float64Array(OUT * OUT);
  for (let r = 0; r < OUT; r++) for (let c = 0; c < OUT; c++) {
    let s = 0;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s += img[(r + i) * N + c + j] * k[i * 3 + j];
    out[r * OUT + c] = s * factor;
  }
  return out;
}

export function filter(img: number[], p: Preset): Float64Array {
  if (!p.magnitude) return correlate3(img, p.kernels[0], p.factor);
  const gx = correlate3(img, p.kernels[0]), gy = correlate3(img, p.kernels[1]);
  const out = new Float64Array(OUT * OUT);
  for (let i = 0; i < out.length; i++) out[i] = Math.hypot(gx[i], gy[i]);
  return out;
}

export const kernelSum = (p: Preset) => p.kernels[0].reduce((s, v) => s + v, 0) * p.factor;

export function range(a: Float64Array): { min: number; max: number } {
  let min = Infinity, max = -Infinity;
  for (const v of a) { if (v < min) min = v; if (v > max) max = v; }
  return { min, max };
}

// ---- display ---------------------------------------------------------------

export type Display = 'auto' | 'clip' | 'rescale' | 'abs' | 'signed';
export type Resolved = Exclude<Display, 'auto'>;

export function resolveDisplay(d: Display, p: Preset): Resolved {
  if (d !== 'auto') return d;
  if (p.magnitude) return 'abs';
  return Math.abs(kernelSum(p)) < 1e-9 ? 'signed' : 'clip';
}

const NEG = [194, 48, 122], MID = [238, 238, 238], POS = [31, 111, 209];
/** Diverging colour for t in [-1, 1]: pink for negative, light grey for 0, blue for positive. */
export function diverging(t: number): [number, number, number] {
  const u = Math.max(-1, Math.min(1, t));
  const a = u < 0 ? NEG : POS, w = Math.abs(u);
  return [0, 1, 2].map((i) => Math.round(MID[i] + (a[i] - MID[i]) * w)) as [number, number, number];
}
export const SIGNED_CSS = `linear-gradient(to right, rgb(${NEG}), rgb(${MID}), rgb(${POS}))`;

/** RGB bytes (length 3*78*78) for an output under a display rule. `lim` is the value shown as the end of the scale. */
export function colourise(out: Float64Array, mode: Resolved): { rgb: Uint8ClampedArray; lo: number; hi: number } {
  const { min, max } = range(out);
  const big = Math.max(Math.abs(min), Math.abs(max)) || 1;
  const rgb = new Uint8ClampedArray(out.length * 3);
  let lo = 0, hi = 255;
  if (mode === 'rescale') { lo = min; hi = max; }
  else if (mode === 'abs') { lo = 0; hi = big; }
  else if (mode === 'signed') { lo = -big; hi = big; }
  for (let i = 0; i < out.length; i++) {
    const v = out[i];
    let c: number[];
    if (mode === 'signed') c = diverging(v / big);
    else {
      let g: number;
      if (mode === 'clip') g = Math.min(255, Math.max(0, v));
      else if (mode === 'abs') g = (Math.abs(v) / big) * 255;
      else g = max > min ? ((v - min) / (max - min)) * 255 : 128;
      c = [g, g, g];
    }
    rgb[3 * i] = c[0]; rgb[3 * i + 1] = c[1]; rgb[3 * i + 2] = c[2];
  }
  return { rgb, lo, hi };
}

/** Gradient (gx, gy), magnitude and angle in degrees at one position. The angle uses image coordinates: x to the right, y DOWN, so 90 degrees points down. */
export function gradientAt(img: number[], r: number, c: number) {
  const p = patchOf(img, r, c);
  const mag = PRESETS[PRESETS.length - 1].kernels;
  const gx = dot(p, mag[0]), gy = dot(p, mag[1]);
  return { gx, gy, mag: Math.hypot(gx, gy), angle: (Math.atan2(gy, gx) * 180) / Math.PI };
}
