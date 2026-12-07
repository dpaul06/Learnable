// P8.10: the pre-generated guidance grids and their measurements. Everything comes from scripts/p8-10-guidance.py: a small
// class-conditional denoiser (8x8 digits, same family as P8.7) sampled with eps_null + s (eps_y - eps_null) for ten digits and
// six scales, with the SAME start noise and noise lists at every scale. Nothing here is computed in the browser except decoding.
import data from './guidanceGrids.json' with { type: 'json' };

export const SCALES: number[] = data.scales;
export const NSHOW: number = data.nshow;
export const NMEAS: number = data.nmeas;
export const N_CLASSES = 10;

function decodeBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const BYTES = decodeBase64(data.b64);

/** Pixel bytes (0 to 255, 255 = ink) of sample k for a digit class and a scale index. */
export function samplePixels(c: number, si: number, k: number): number[] {
  const off = ((c * SCALES.length + si) * NSHOW + k) * 64;
  return Array.from(BYTES.subarray(off, off + 64));
}

export type Measure = { agree: number; conf: number; div: number };
const ACC = data.acc as number[][], CONF = data.conf as number[][], DIV = data.div as number[][];

/** Measurements over the NMEAS samples of one digit at one scale (a logistic-regression classifier trained on the 1,437 training digits). */
export function measure(c: number, si: number): Measure {
  return { agree: ACC[si][c], conf: CONF[si][c], div: DIV[si][c] };
}
const mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
/** The same three numbers averaged over the ten digits. */
export function measureAll(si: number): Measure {
  return { agree: mean(ACC[si]), conf: mean(CONF[si]), div: mean(DIV[si]) };
}
/** Diversity of the real training digits of a class (same measure). */
export function realDiversity(c: number): number {
  return (data.realDiv as number[])[c];
}
export const realDiversityAll = mean(data.realDiv as number[]);

/** Ho and Salimans' w for a scale s in the form eps_null + s (eps_y - eps_null). */
export const wFromS = (s: number) => s - 1;
