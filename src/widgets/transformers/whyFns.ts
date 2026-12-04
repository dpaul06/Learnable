// P7.1 "Why transformers?": the counting behind the signature widget. Pure functions, so tests can import them.
// Counting convention (the one of Vaswani et al. 2017, Table 1): the layer reads a sentence of n tokens, and one
// "step" is one round of computation that has to wait for the one before it.

export const WORDS = ['The', 'dog', 'that', 'we', 'met', 'was', 'tired'];

/** Number of sequential steps a recurrent layer needs to finish n tokens: token t waits for token t - 1. */
export function rnnSteps(n: number): number {
  return n;
}

/** A self-attention layer computes every position in the same step. */
export function attnSteps(n: number): number {
  return n > 0 ? 1 : 0;
}

/** Tokens a recurrent layer has finished after `step` steps (the token at step s is computed in step s). */
export function rnnDone(step: number, n: number): number {
  return Math.max(0, Math.min(step, n));
}

/** Tokens a self-attention layer has finished after `step` steps: all of them from step 1 on. */
export function attnDone(step: number, n: number): number {
  return step >= 1 ? n : 0;
}

/** Hops the information of token a needs to reach token b through a recurrent chain: one hop per word in between. */
export function rnnHops(a: number, b: number): number {
  return Math.abs(a - b);
}

/** Hops in one self-attention layer: every pair is joined directly, a word with itself needs none. */
export function attnHops(a: number, b: number): number {
  return a === b ? 0 : 1;
}

/** Order the pair so the earlier word comes first (a recurrent net reads left to right). */
export function ordered(a: number, b: number): [number, number] {
  return a <= b ? [a, b] : [b, a];
}

/** Pairs of tokens joined directly inside one self-attention layer, counting each ordered pair (including a word with itself). */
export function attnPairs(n: number): number {
  return n * n;
}

/** State of recurrent node t (1-based) at a given step: 'done' before the step, 'now' on it, 'wait' after. */
export function rnnState(t: number, step: number): 'done' | 'now' | 'wait' {
  if (t < step) return 'done';
  if (t === step) return 'now';
  return 'wait';
}
