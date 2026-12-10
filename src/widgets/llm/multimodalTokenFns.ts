// P10.E7: arithmetic of the image-token stepper. Everything is plain integer arithmetic, so the page computes it
// and the lesson's numbers (256, 576, 729, 594, 1,089) can be checked in the spec.

/** Text tokens of the lesson's prompt "USER: <image>\nWhat is in this picture? ASSISTANT:" with the LLaVA-1.5 tokenizer,
 *  not counting the image slots: 5 before the image and 13 after (checked with the real tokenizer and processor). */
export const TEXT_BEFORE = 5;
export const TEXT_AFTER = 13;
export const TEXT_TOKENS = TEXT_BEFORE + TEXT_AFTER; // 18

/** Widths used for the shapes: LLaVA-1.5 7B (CLIP ViT-L/14-336 width 1024, Vicuna-7B width 4096). */
export const D_VISION = 1024;
export const D_LLM = 4096;

export const SIZES = [224, 336, 448, 672] as const;
export const PATCHES = [14, 16, 32] as const;
export const POOLS = [1, 2, 4] as const;
export const WINDOWS = [2048, 4096, 8192] as const;

/** Patches along one side: a strided convolution with no padding drops what does not fit. */
export const gridSide = (size: number, patch: number) => Math.floor(size / patch);
export const unusedPixels = (size: number, patch: number) => size - gridSide(size, patch) * patch;
export const patchNumbers = (patch: number) => patch * patch * 3;

/** Side of the grid after merging q by q neighbouring features (the remainder is dropped). */
export const pooledSide = (size: number, patch: number, pool: number) => Math.floor(gridSide(size, patch) / pool);
export const imageTokens = (size: number, patch: number, pool: number) => pooledSide(size, patch, pool) ** 2;
export const patchCount = (size: number, patch: number) => gridSide(size, patch) ** 2;
export const seqLength = (n: number) => n + TEXT_TOKENS;
export const share = (n: number, window: number) => seqLength(n) / window;
export const fits = (n: number, window: number) => seqLength(n) <= window;
/** Entries in the attention score table of one head in one layer. */
export const scoreEntries = (t: number) => t * t;
export const scoreRatio = (n: number) => scoreEntries(seqLength(n)) / scoreEntries(TEXT_TOKENS);

export const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
export const fmtInt = (n: number) => n.toLocaleString('en-US');

/** A small drawn scene (no photograph): colour at (u, v) in [0, 1]^2, v downwards. Returns [r, g, b] in 0..255. */
export function scene(u: number, v: number): [number, number, number] {
  // sun
  if ((u - 0.78) ** 2 + (v - 0.2) ** 2 < 0.012) return [255, 214, 64];
  // house walls, door, window, roof
  if (u > 0.3 && u < 0.62 && v > 0.52 && v < 0.82) {
    if (u > 0.4 && u < 0.5 && v > 0.62) return [96, 60, 30];
    if (u > 0.52 && u < 0.58 && v > 0.58 && v < 0.66) return [170, 215, 255];
    return [214, 120, 90];
  }
  if (v > 0.34 && v < 0.52 && Math.abs(u - 0.46) < ((v - 0.34) / 0.18) * 0.2) return [90, 50, 50];
  // ground
  if (v > 0.82) return [92, 150, 80];
  // distant hills
  if (v > 0.7 + 0.04 * Math.sin(u * 9)) return [120, 170, 100];
  // sky
  return [120 + Math.round(60 * v), 175 + Math.round(40 * v), 235];
}

/** Mean colour of one patch of `patch` pixels in an image of `size` pixels, sampled on a 5 by 5 lattice. */
export function patchMean(row: number, col: number, patch: number, size: number): [number, number, number] {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) {
      const c = scene((col * patch + ((j + 0.5) / 5) * patch) / size, (row * patch + ((i + 0.5) / 5) * patch) / size);
      r += c[0]; g += c[1]; b += c[2]; n++;
    }
  }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}
