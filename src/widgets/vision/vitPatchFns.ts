// P5.15: pure helpers for the patch-sequence widget (tested in tests/P5.15.spec.ts).
import { mulberry32 } from '../probability/dice';

export const IMG = 224; // the picture is 224 x 224 pixels, 3 channels
export const CHANNELS = 3;
export const PATCH_SIZES = [8, 16, 32, 56] as const;
export type PatchSize = (typeof PATCH_SIZES)[number];

export type PatchInfo = {
  side: number; // patches per side
  n: number; // number of patches N
  tokens: number; // N + 1 with the [CLS] token
  perPatch: number; // numbers in one flattened patch, P * P * 3
  scores: number; // attention scores for one head in one layer, (N + 1)^2
};

export function patchInfo(p: number): PatchInfo {
  const side = IMG / p;
  const n = side * side;
  return { side, n, tokens: n + 1, perPatch: p * p * CHANNELS, scores: (n + 1) * (n + 1) };
}

/** A fixed shuffle of 0..n-1 (Fisher-Yates with a seeded generator), never the identity for n > 1. */
export function shuffled(n: number, seed = 2021): number[] {
  const rnd = mulberry32(seed);
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  if (n > 1 && a.every((v, i) => v === i)) [a[0], a[1]] = [a[1], a[0]];
  return a;
}

export const fmtInt = (x: number): string => x.toLocaleString('en-US');
