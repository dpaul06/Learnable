// P3.B2: the multinomial naive Bayes spam filter on the eight emails of P0.1 (pure functions, also used by the tests).
export const SPAM = ['win free prize now', 'free money now', 'claim your free prize', 'win cash prize now'];
export const HAM = ['meeting at noon', 'lunch now with team', 'are you free for lunch', 'project meeting notes'];

const words = (s: string) => s.toLowerCase().match(/[a-z']+/g) ?? [];

function count(emails: string[]) {
  const c = new Map<string, number>();
  for (const e of emails) for (const w of words(e)) c.set(w, (c.get(w) ?? 0) + 1);
  return c;
}
export const SPAM_COUNT = count(SPAM);
export const HAM_COUNT = count(HAM);
export const VOCAB = [...new Set([...SPAM_COUNT.keys(), ...HAM_COUNT.keys()])].sort();
export const V = VOCAB.length; // 19
export const SPAM_TOTAL = [...SPAM_COUNT.values()].reduce((a, b) => a + b, 0); // 15
export const HAM_TOTAL = [...HAM_COUNT.values()].reduce((a, b) => a + b, 0); // 15

export const tokenize = words;

/** Log likelihood ratio ln P(w | spam) - ln P(w | ham) with add-alpha smoothing, or null if w is not in the vocabulary. */
export function llr(w: string, alpha: number): number | null {
  if (!VOCAB.includes(w)) return null;
  const ps = ((SPAM_COUNT.get(w) ?? 0) + alpha) / (SPAM_TOTAL + alpha * V);
  const ph = ((HAM_COUNT.get(w) ?? 0) + alpha) / (HAM_TOTAL + alpha * V);
  return Math.log(ps) - Math.log(ph);
}

export const logit = (p: number) => Math.log(p / (1 - p));
export const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

export interface Row {
  word: string;
  n: number;
  spamCount: number;
  hamCount: number;
  llr: number | null;
  contribution: number;
}

/** Score a sentence: one row per distinct word (n = how many times it occurs), prior log odds, total log odds, P(spam). */
export function score(text: string, alpha: number, priorSpam: number) {
  const tally = new Map<string, number>();
  for (const w of tokenize(text)) tally.set(w, (tally.get(w) ?? 0) + 1);
  const rows: Row[] = [...tally].map(([word, n]) => {
    const l = llr(word, alpha);
    return { word, n, spamCount: SPAM_COUNT.get(word) ?? 0, hamCount: HAM_COUNT.get(word) ?? 0, llr: l, contribution: l === null ? 0 : n * l };
  });
  const prior = logit(priorSpam);
  const total = prior + rows.reduce((s, r) => s + r.contribution, 0);
  return { rows, prior, total, pSpam: sigmoid(total), label: Math.abs(total) < 1e-9 ? 'tie' : total > 0 ? 'spam' : 'ham' };
}
