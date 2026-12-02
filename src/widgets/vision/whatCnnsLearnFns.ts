// P5.8: pure functions for the "what do CNNs learn" widgets. The data come from scripts/p5-8-what-cnns-learn.py
// (a small CNN trained on code-made 16x16 pictures). Arrays are base64 uint8, scaled by a stored maximum.
import raw from './whatCnnsLearnData.json' with { type: 'json' };

export const S = 16;
export const CLASSES: string[] = raw.classes;
export const LAYERS = [
  { id: 1, channels: 8, size: 16, rf: 5, kernel: '5×5×1' },
  { id: 2, channels: 16, size: 8, rf: 7, kernel: '3×3×8' },
  { id: 3, channels: 32, size: 4, rf: 11, kernel: '3×3×16' },
] as const;
export const OCC = 14; // 3x3 occluder at stride 1 on 16x16

export type Item = {
  cls: number; pred: number; probs: number[]; probsRandom: number[];
  box: number[]; dis: number[];
  img: Uint8Array;
  maps: Uint8Array[][]; mapMax: number[][];
  sal: Uint8Array[]; salMax: number[]; salR: Uint8Array[]; salRMax: number[];
  cam: Uint8Array[]; camMax: number[]; camR: Uint8Array[]; camRMax: number[];
  alpha: number[][]; occ: Uint8Array[];
};

export function decode(b: string): Uint8Array {
  const s = atob(b);
  const a = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i);
  return a;
}
const split = (a: Uint8Array, n: number) => Array.from({ length: a.length / n }, (_, i) => a.slice(i * n, (i + 1) * n));

export const ITEMS: Item[] = (raw.inputs as any[]).map((r) => ({
  cls: r.cls, pred: r.pred, probs: r.probs, probsRandom: r.probsRandom, box: r.box, dis: r.dis,
  img: decode(r.img),
  maps: [split(decode(r.l1), 256), split(decode(r.l2), 64), split(decode(r.l3), 16)],
  mapMax: [r.l1max, r.l2max, r.l3max],
  sal: split(decode(r.sal), 256), salMax: r.salmax, salR: split(decode(r.salR), 256), salRMax: r.salRmax,
  cam: split(decode(r.cam), 16), camMax: r.cammax, camR: split(decode(r.camR), 16), camRMax: r.camRmax,
  alpha: r.alpha, occ: split(decode(r.occ), OCC * OCC),
}));
export const KERNELS: number[][] = raw.kernels;
export const BIASES: number[] = raw.biases;
export const OPTIMISED = (raw.optimised as any[]).map((o) => ({ img: decode(o.img), logits: o.logits as number[], probs: o.probs as number[] }));
export const ACCURACY: number = raw.accuracy;

export const sum = (a: ArrayLike<number>) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s; };

/** Bilinear upsampling of an h x h map to size x size, the same rule as PyTorch's align_corners=False. */
export function upsample(src: ArrayLike<number>, h: number, size: number): number[] {
  const out = new Array<number>(size * size).fill(0);
  const scale = h / size;
  for (let y = 0; y < size; y++) {
    const fy = Math.max((y + 0.5) * scale - 0.5, 0);
    const y0 = Math.min(Math.floor(fy), h - 1), y1 = Math.min(y0 + 1, h - 1), wy = fy - y0;
    for (let x = 0; x < size; x++) {
      const fx = Math.max((x + 0.5) * scale - 0.5, 0);
      const x0 = Math.min(Math.floor(fx), h - 1), x1 = Math.min(x0 + 1, h - 1), wx = fx - x0;
      out[y * size + x] = (1 - wy) * ((1 - wx) * src[y0 * h + x0] + wx * src[y0 * h + x1]) + wy * ((1 - wx) * src[y1 * h + x0] + wx * src[y1 * h + x1]);
    }
  }
  return out;
}

/** Grad-CAM from the layer-3 maps (stored as uint8 times a per-map maximum) and the weights alpha: ReLU(sum_k alpha_k A_k), 4x4. */
export function gradcamFromAlpha(it: Item, alpha: number[]): number[] {
  const out = new Array<number>(16).fill(0);
  for (let k = 0; k < 32; k++) {
    const mx = it.mapMax[2][k] / 255;
    for (let i = 0; i < 16; i++) out[i] += alpha[k] * it.maps[2][k][i] * mx;
  }
  return out.map((v) => Math.max(0, v));
}

export type Method = 'saliency' | 'gradcam' | 'occlusion';

/** The heat map (16x16, values 0..1, each map scaled by its own largest value) for a method, model and class. */
export function heatMap(it: Item, method: Method, random: boolean, cls: number): number[] {
  if (method === 'saliency') return Array.from((random ? it.salR : it.sal)[cls], (v) => v / 255);
  if (method === 'gradcam') return upsample(Array.from((random ? it.camR : it.cam)[cls], (v) => v / 255), 4, S);
  const out = new Array<number>(S * S).fill(0); // occlusion: a 14x14 map placed at the centres of the 3x3 squares
  const o = it.occ[cls];
  for (let r = 0; r < OCC; r++) for (let c = 0; c < OCC; c++) out[(r + 1) * S + c + 1] = o[r * OCC + c] / 255;
  return out;
}

/** The part of a map's total that lies inside a box [r0, c0, r1, c1). */
export function shareIn(map: ArrayLike<number>, box: number[]): number {
  const [r0, c0, r1, c1] = box;
  let inside = 0, all = 0;
  for (let r = 0; r < S; r++) for (let c = 0; c < S; c++) {
    const v = map[r * S + c];
    all += v;
    if (r >= r0 && r < r1 && c >= c0 && c < c1) inside += v;
  }
  return all > 0 ? inside / all : 0;
}

export const boxShare = (box: number[]) => ((box[2] - box[0]) * (box[3] - box[1])) / (S * S);

/** Orange (gradients, STYLE_GUIDE) or blue (values) ramp: t in 0..1 to rgb. */
export function ramp(t: number, kind: 'orange' | 'blue'): [number, number, number] {
  const u = Math.max(0, Math.min(1, t));
  const hi = kind === 'orange' ? [255, 150, 30] : [70, 150, 255];
  return [Math.round(hi[0] * u), Math.round(hi[1] * u), Math.round(hi[2] * u)];
}
