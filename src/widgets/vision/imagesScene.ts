// P5.1: a small synthetic colour picture made by code (no photo, no licence issue).
// Layout: row index first, origin at the top-left, values are uint8 (0 to 255).

export const SIZE = 32;
export type Rgb = [number, number, number];

/** BT.601 luma weights (the ones Pillow and OpenCV use for greyscale). */
export const LUMA: Rgb = [0.299, 0.587, 0.114];

export const gray = (p: Rgb): number => Math.round(LUMA[0] * p[0] + LUMA[1] * p[1] + LUMA[2] * p[2]);

/** The picture as SIZE rows, each with SIZE pixels [R, G, B]. */
export function makeScene(): Rgb[][] {
  const img: Rgb[][] = [];
  for (let r = 0; r < SIZE; r++) {
    const row: Rgb[] = [];
    for (let c = 0; c < SIZE; c++) {
      let p: Rgb;
      if (r < 22) {
        // sky: a vertical gradient from deep blue (top) to pale blue (horizon)
        const t = r / 21;
        p = [Math.round(60 + 110 * t), Math.round(130 + 80 * t), Math.round(220 + 30 * t)];
      } else {
        p = [60, 160, 70]; // grass
      }
      if ((r - 7) ** 2 + (c - 24) ** 2 <= 16) p = [255, 220, 40]; // sun
      if (r >= 10 && r <= 13 && c >= 8 - (r - 10) && c <= 13 + (r - 10)) p = [90, 50, 40]; // roof
      if (r >= 14 && r <= 21 && c >= 6 && c <= 15) p = [200, 60, 50]; // wall
      if (r >= 17 && r <= 21 && c >= 9 && c <= 11) p = [60, 40, 30]; // door
      if (r >= 16 && r <= 17 && c >= 13 && c <= 14) p = [250, 240, 200]; // window
      row.push(p);
    }
    img.push(row);
  }
  return img;
}
