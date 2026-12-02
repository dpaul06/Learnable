// P4.18: logic for the augmentation preview. No DOM here, so tests can import it and compare it with NumPy.
// An image is H x W x C numbers between 0 (black) and 1 (full brightness), stored row by row, channels last.
import { mulberry32 } from '../probability/dice';
import digitRows from './augmentDigits.json' with { type: 'json' };

export type Sample = { id: string; name: string; w: number; h: number; c: number; data: number[]; cls: string; digit: number | null };

/** The ten example digits (one per class) from the 8x8 digits file of P4.10: counts 0..16 divided by 16. */
const DIGITS: Sample[] = (digitRows as { digit: number; index: number; counts: number[] }[]).map((r) => ({
  id: `d${r.digit}`, name: `Digit ${r.digit}`, w: 8, h: 8, c: 1, data: r.counts.map((v) => v / 16), cls: String(r.digit), digit: r.digit,
}));

/** A made-up 16 x 16 colour picture so colour changes are visible. Drawn by rules, no random numbers. */
function picture(id: string, name: string, cls: string, sky: number[], sun: number[], sunAt: [number, number], hill: number[], hillAt: number): Sample {
  const w = 16, h = 16, data: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = y / (h - 1);
      let px = sky.map((v) => Math.min(1, Math.max(0, v * (1.1 - 0.25 * t))));
      if ((x - sunAt[0]) ** 2 + (y - sunAt[1]) ** 2 <= 7) px = sun;
      const edge = 11 + Math.round(2 * Math.sin((x + hillAt) / 3));
      if (y >= edge) px = hill;
      data.push(...px);
    }
  }
  return { id, name, w, h, c: 3, data, cls, digit: null };
}
const DAY = picture('day', 'Picture: day', 'day', [0.45, 0.7, 0.95], [1, 0.85, 0.2], [11, 4], [0.2, 0.65, 0.25], 0);
const NIGHT = picture('night', 'Picture: night', 'night', [0.05, 0.07, 0.25], [0.95, 0.95, 0.85], [4, 4], [0.05, 0.25, 0.15], 2);
export const SAMPLES: Sample[] = [...DIGITS, DAY, NIGHT];

export type Params = {
  flip: boolean;
  angle: number;       // degrees, positive = counter-clockwise on the screen
  dx: number;          // shift right in pixels
  dy: number;          // shift down in pixels
  saturation: number;  // 1 = unchanged (colour pictures only)
  contrast: number;    // 1 = unchanged
  brightness: number;  // added to every value, 0 = unchanged
  sigma: number;       // size of the noise, 0 = none
  cutSize: number;     // side of the erased square in pixels, 0 = none
  cutRow: number;      // top-left corner of the square
  cutCol: number;
  lambda: number;      // mixup: 0 = only the first image, 1 = only the second
};
export const NEUTRAL: Params = { flip: false, angle: 0, dx: 0, dy: 0, saturation: 1, contrast: 1, brightness: 0, sigma: 0, cutSize: 0, cutRow: 0, cutCol: 0, lambda: 0 };

const clip01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const near = (v: number) => Math.floor(v + 0.5 + 1e-9);   // round half up, so JS and NumPy agree on ties

/** Mirror left to right. */
export function flipH(d: number[], w: number, h: number, c: number): number[] {
  const out = new Array(d.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < c; k++) out[(y * w + x) * c + k] = d[(y * w + (w - 1 - x)) * c + k];
  return out;
}

/** Rotate about the centre of the picture by `deg` degrees (counter-clockwise on the screen), nearest pixel, black outside. */
export function rotate(d: number[], w: number, h: number, c: number, deg: number): number[] {
  const th = (deg * Math.PI) / 180, cs = Math.cos(th), sn = Math.sin(th), cx = (w - 1) / 2, cy = (h - 1) / 2;
  const out = new Array(d.length).fill(0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ux = x - cx, uy = y - cy;
      const sx = near(cx + ux * cs - uy * sn), sy = near(cy + ux * sn + uy * cs);
      if (sx < 0 || sx >= w || sy < 0 || sy >= h) continue;
      for (let k = 0; k < c; k++) out[(y * w + x) * c + k] = d[(sy * w + sx) * c + k];
    }
  }
  return out;
}

/** Move the picture dx pixels right and dy pixels down; the empty edge is black. */
export function shiftXY(d: number[], w: number, h: number, c: number, dx: number, dy: number): number[] {
  const out = new Array(d.length).fill(0);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sx = x - dx, sy = y - dy;
      if (sx < 0 || sx >= w || sy < 0 || sy >= h) continue;
      for (let k = 0; k < c; k++) out[(y * w + x) * c + k] = d[(sy * w + sx) * c + k];
    }
  }
  return out;
}

export const sum = (d: number[]) => d.reduce((a, b) => a + b, 0);

export type Result = {
  data: number[];
  labels: { cls: string; weight: number }[];
  inkAfterGeometry: number;   // sum of values after flip, rotate and shift
  inkErased: number;          // sum of values removed by the cutout
};

/**
 * Apply every step in a fixed order: flip, rotate, shift, saturation, contrast, brightness (clip to 0..1),
 * noise z times sigma (clip), cutout, then mixup with the plain image b.
 * z is the fixed noise pattern (standard normal numbers, same length as the picture).
 */
export function apply(a: Sample, b: Sample | null, p: Params, z: number[] | null): Result {
  const { w, h, c } = a;
  let d = a.data.slice();
  if (p.flip) d = flipH(d, w, h, c);
  if (p.angle !== 0) d = rotate(d, w, h, c, p.angle);
  if (p.dx !== 0 || p.dy !== 0) d = shiftXY(d, w, h, c, p.dx, p.dy);
  const afterGeo = sum(d);
  if (c === 3 && p.saturation !== 1) {
    for (let i = 0; i < w * h; i++) {
      const g = 0.299 * d[3 * i] + 0.587 * d[3 * i + 1] + 0.114 * d[3 * i + 2];
      for (let k = 0; k < 3; k++) d[3 * i + k] = g + p.saturation * (d[3 * i + k] - g);
    }
  }
  d = d.map((v) => clip01((v - 0.5) * p.contrast + 0.5 + p.brightness));
  return finish(a, b, p, z, d, afterGeo);
}
function finish(a: Sample, b: Sample | null, p: Params, z: number[] | null, d: number[], afterGeo: number): Result {
  const { w, h, c } = a;
  if (p.sigma > 0 && z) d = d.map((v, i) => clip01(v + p.sigma * z[i]));
  let erased = 0;
  if (p.cutSize > 0) {
    for (let y = p.cutRow; y < Math.min(h, p.cutRow + p.cutSize); y++) {
      for (let x = p.cutCol; x < Math.min(w, p.cutCol + p.cutSize); x++) {
        for (let k = 0; k < c; k++) { erased += d[(y * w + x) * c + k]; d[(y * w + x) * c + k] = 0; }
      }
    }
  }
  let labels = [{ cls: a.cls, weight: 1 }];
  if (b && p.lambda > 0) {
    d = d.map((v, i) => (1 - p.lambda) * v + p.lambda * b.data[i]);
    labels = a.cls === b.cls ? [{ cls: a.cls, weight: 1 }] : [{ cls: a.cls, weight: 1 - p.lambda }, { cls: b.cls, weight: p.lambda }];
  }
  return { data: d, labels, inkAfterGeometry: afterGeo, inkErased: erased };
}

/** Standard normal numbers (Box-Muller) from a seeded generator: the same seed always gives the same noise picture. */
export function noiseField(seed: number, n: number): number[] {
  const r = mulberry32(seed * 7919 + 13);
  const out: number[] = [];
  while (out.length < n) {
    const u = Math.max(r(), 1e-12), v = r();
    const m = Math.sqrt(-2 * Math.log(u));
    out.push(m * Math.cos(2 * Math.PI * v), m * Math.sin(2 * Math.PI * v));
  }
  return out.slice(0, n);
}

function gauss(r: () => number): number {
  const u = Math.max(r(), 1e-12), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
/** Gamma(shape, 1) by Marsaglia and Tsang, with the usual boost for shape below 1. */
function gamma(r: () => number, shape: number): number {
  if (shape < 1) return gamma(r, shape + 1) * Math.pow(Math.max(r(), 1e-12), 1 / shape);
  const dd = shape - 1 / 3, cc = 1 / Math.sqrt(9 * dd);
  for (;;) {
    const x = gauss(r);
    let v = 1 + cc * x;
    if (v <= 0) continue;
    v = v * v * v;
    const u = r();
    if (Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + dd - dd * v + dd * Math.log(v)) return dd * v;
  }
}
/** A draw from Beta(alpha, alpha), the distribution of lambda in mixup. */
export function betaSym(r: () => number, alpha: number): number {
  const a = gamma(r, alpha), b = gamma(r, alpha);
  return a / (a + b);
}

export type Policy = { flip: boolean; rotate: boolean; shift: boolean; colour: boolean; noise: boolean; cutout: boolean; mixup: boolean };
export const ALPHA = 0.4;

/** Draw one random combination of the allowed transformations. Ranges are in the page text. */
export function drawParams(r: () => number, policy: Policy, a: Sample): Params {
  const p: Params = { ...NEUTRAL };
  const reach = Math.round(a.w / 8);   // 1 pixel for the 8x8 digits, 2 for the 16x16 picture
  const ui = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const uf = (lo: number, hi: number) => lo + r() * (hi - lo);
  if (policy.flip) p.flip = r() < 0.5;
  if (policy.rotate) p.angle = Math.round(uf(-15, 15));
  if (policy.shift) { p.dx = ui(-reach, reach); p.dy = ui(-reach, reach); }
  if (policy.colour) {
    p.brightness = Math.round(uf(-0.2, 0.2) * 100) / 100;
    p.contrast = Math.round(uf(0.7, 1.3) * 100) / 100;
    p.saturation = a.c === 3 ? Math.round(uf(0.6, 1.4) * 100) / 100 : 1;
  }
  if (policy.noise) p.sigma = Math.round(uf(0, 0.15) * 100) / 100;
  if (policy.cutout) {
    p.cutSize = ui(Math.round(a.w * 0.2), Math.round(a.w * 0.4));
    p.cutRow = ui(0, a.h - p.cutSize);
    p.cutCol = ui(0, a.w - p.cutSize);
  }
  if (policy.mixup) p.lambda = Math.round(betaSym(r, ALPHA) * 100) / 100;
  return p;
}

/** Warnings for transformations that can change what the label should be, or hide what the label depends on. */
export function warnings(a: Sample, b: Sample | null, p: Params, res: Result): string[] {
  const out: string[] = [];
  const d = a.digit;
  if (p.flip && d !== null && ![0, 1, 8].includes(d)) out.push(`A mirrored ${d} is not how anyone writes a ${d}. The label may no longer fit.`);
  const ang = ((p.angle % 360) + 360) % 360;
  const turned = Math.min(ang, 360 - ang);
  if (d !== null && turned >= 135 && (d === 6 || d === 9)) out.push(`Turned about 180 degrees, a ${d} looks like a ${d === 6 ? 9 : 6}. The label is wrong.`);
  else if (turned > 30) out.push('A rotation of more than about 30 degrees is not a small tilt. The label may no longer fit.');
  const base = a.data.reduce((s, v) => s + v, 0);
  if (base > 0 && res.inkAfterGeometry < base * 0.9) out.push(`The flip, rotation or shift pushed ${Math.round((1 - res.inkAfterGeometry / base) * 100)}% of the picture out of the frame.`);
  if (base > 0 && res.inkErased > base * 0.3) out.push(`The cutout erased ${Math.round((res.inkErased / base) * 100)}% of the picture.`);
  return out;
}
