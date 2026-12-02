// Logic for the "draw a digit" widget of P4.10. No DOM here, so tests can import it.
// The drawing is a 32x32 black-and-white bitmap. Like the UCI digits data, each 4x4 block of the bitmap
// is counted (number of ON pixels, 0 to 16), which gives an 8x8 image of counts; the network sees counts / 16.
import model from './mlpDigitsModel.json' with { type: 'json' };

export const BITMAP = 32;
export const GRID = 8;
export const BLOCK = 4;

export type Model = {
  W1: number[][]; b1: number[]; W2: number[][]; b2: number[];
  testAccuracy: number; testCorrect: number; split: { train: number; val: number; test: number };
  history: number[][]; confusion: number[][];
  presets: { digit: number; index: number; pixels: number[] }[];
};
export const MODEL = model as unknown as Model;

/** Count the ON pixels in every 4x4 block: 64 numbers between 0 and 16, row by row. */
export function blockCounts(bits: ArrayLike<number>): number[] {
  const out = new Array(GRID * GRID).fill(0);
  for (let y = 0; y < BITMAP; y++) {
    for (let x = 0; x < BITMAP; x++) {
      if (bits[y * BITMAP + x]) out[Math.floor(y / BLOCK) * GRID + Math.floor(x / BLOCK)]++;
    }
  }
  return out;
}

/** The forward pass of the lesson: X (1 x 64) -> ReLU(X W1^T + b1) -> H W2^T + b2 -> softmax. */
export function predict(counts: number[], m: Pick<Model, 'W1' | 'b1' | 'W2' | 'b2'> = MODEL) {
  const x = counts.map((c) => c / 16);
  const h = m.W1.map((row, j) => {
    let s = m.b1[j];
    for (let i = 0; i < row.length; i++) s += row[i] * x[i];
    return Math.max(0, s);
  });
  const z = m.W2.map((row, k) => {
    let s = m.b2[k];
    for (let j = 0; j < row.length; j++) s += row[j] * h[j];
    return s;
  });
  const mx = Math.max(...z);
  const e = z.map((v) => Math.exp(v - mx));
  const sum = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / sum);
}

// The order in which the pixels of a 4x4 block are switched on (a dither pattern), so a block with count v
// shows v pixels spread over the block and counts back to exactly v.
const DITHER = [0, 10, 2, 8, 12, 6, 14, 4, 3, 9, 1, 11, 15, 5, 13, 7];
const RANK: number[] = new Array(16);
DITHER.forEach((cell, rank) => { RANK[cell] = rank; });

/** Turn an 8x8 image of counts (0 to 16) into a 32x32 bitmap whose block counts are the same numbers. */
export function bitsFromCounts(counts: number[]): Uint8Array {
  const bits = new Uint8Array(BITMAP * BITMAP);
  for (let by = 0; by < GRID; by++) {
    for (let bx = 0; bx < GRID; bx++) {
      const v = Math.max(0, Math.min(16, Math.round(counts[by * GRID + bx])));
      for (let k = 0; k < 16; k++) {
        if (RANK[k] < v) bits[(by * BLOCK + Math.floor(k / 4)) * BITMAP + bx * BLOCK + (k % 4)] = 1;
      }
    }
  }
  return bits;
}

/** Switch a whole 4x4 block fully on or fully off. */
export function setBlock(bits: Uint8Array, by: number, bx: number, on: boolean): Uint8Array {
  const next = bits.slice();
  for (let y = 0; y < BLOCK; y++) for (let x = 0; x < BLOCK; x++) next[(by * BLOCK + y) * BITMAP + bx * BLOCK + x] = on ? 1 : 0;
  return next;
}

/** Draw a round-ish brush (a plus shape, 5 pixels) along the line from (x0, y0) to (x1, y1), in bitmap pixels. */
export function paintLine(bits: Uint8Array, x0: number, y0: number, x1: number, y1: number): Uint8Array {
  const next = bits.slice();
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let s = 0; s <= steps; s++) {
    const x = Math.floor(x0 + ((x1 - x0) * s) / steps);
    const y = Math.floor(y0 + ((y1 - y0) * s) / steps);
    for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const px = x + dx, py = y + dy;
      if (px >= 0 && px < BITMAP && py >= 0 && py < BITMAP) next[py * BITMAP + px] = 1;
    }
  }
  return next;
}
