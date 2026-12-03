// P6.1 widget maths for the vocabulary cut-off. The counts come from "Alice's Adventures in Wonderland" (Lewis Carroll,
// 1865, public domain; text from Project Gutenberg, licence header and footer removed, underscores that mark italics removed), tokenized with the rule
// \w+|[^\w\s] after lowercasing. The first 80% of the tokens are the "training text" that builds the vocabulary, the
// last 20% is the "new text". Only the counts are shipped, not the text. Checked in tests/P6.1.spec.ts.
import data from './textAliceCounts.json';

export const TRAIN: number[] = data.train; // count of each training type, largest first
export const TEST: number[] = data.test; // count of the same type in the new text
export const TEST_ONLY: number = data.testOnly; // new-text tokens whose type never occurs in the training text
export const N_TRAIN: number = data.nTrain;
export const N_TEST: number = data.nTest;
export const TOP: string[] = data.top;
export const TYPES = TRAIN.length;
// Zipf guide: count = C / rank, with C fitted in log space over ranks 1 to 1000 (slope fixed at -1).
export const ZIPF_C = 2971;
export const MAX_MIN = 50;

export type Cut = { V: number; covered: number; unkNew: number; unkTrain: number };

// Keep the training types seen at least m times. V counts them only (the specials <pad> and <unk> add 2).
export function cut(m: number): Cut {
  let V = 0;
  let cov = 0;
  let unkNewTokens = TEST_ONLY;
  for (let i = 0; i < TRAIN.length; i++) {
    if (TRAIN[i] >= m) {
      V += 1;
      cov += TRAIN[i];
    } else unkNewTokens += TEST[i];
  }
  return { V, covered: cov / N_TRAIN, unkTrain: 1 - cov / N_TRAIN, unkNew: unkNewTokens / N_TEST };
}
