// P6.1 widget maths: a tiny corpus written for the lesson, a rule-based word tokenizer, a character tokenizer, a
// vocabulary built from counts with a cut-off, integer ids, one-hot rows and a bag of words. Checked against Python in
// tests/P6.1.spec.ts (tests/data/P6.1-expected.json).

export const CORPUS = [
  'the cat sat on the mat.',
  'the dog sat on the rug.',
  'the cat saw the dog.',
  'a dog saw a cat.',
  'the cat and the dog ran.',
  'a cat sat on a mat.',
  'the dog ran to the mat.',
  'a dog sat on the mat.',
];

export const SPECIALS = ['<pad>', '<unk>', '<bos>', '<eos>'];
export const PAD = 0;
export const UNK = 1;
export const BOS = 2;
export const EOS = 3;
export const MIN_COUNT = 2; // words seen fewer times than this in the corpus become <unk>
export const MAX_CHARS = 120; // longest input the widget reads
export const MAX_ROWS = 12; // most token rows drawn

export type Mode = 'words' | 'chars';

// Rule: a token is a run of letters, digits or the underscore, or one other single non-space character.
const WORD_RE = /[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]/gu;

export function normalise(text: string, lower: boolean): string {
  const t = text.normalize('NFC');
  return lower ? t.toLowerCase() : t;
}

export function tokenize(text: string, mode: Mode, lower: boolean): string[] {
  const t = normalise(text, lower);
  if (mode === 'chars') return Array.from(t, (ch) => (/\s/u.test(ch) ? ' ' : ch));
  return t.match(WORD_RE) ?? [];
}

export type Vocab = { tokens: string[]; counts: number[]; index: Map<string, number> };

// Special tokens first (ids 0 to 3), then corpus tokens by count (largest first, ties alphabetical).
// Words seen fewer than MIN_COUNT times are left out; characters are all kept.
export function buildVocab(mode: Mode): Vocab {
  const c = new Map<string, number>();
  for (const s of CORPUS) for (const t of tokenize(s, mode, true)) c.set(t, (c.get(t) ?? 0) + 1);
  const keep = [...c.entries()].filter(([, n]) => mode === 'chars' || n >= MIN_COUNT);
  keep.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const tokens = [...SPECIALS, ...keep.map(([t]) => t)];
  const counts = [0, 0, 0, 0, ...keep.map(([, n]) => n)];
  return { tokens, counts, index: new Map(tokens.map((t, i) => [t, i])) };
}

export const VOCABS: Record<Mode, Vocab> = { words: buildVocab('words'), chars: buildVocab('chars') };

export type Encoded = {
  tokens: string[]; // what the tokenizer produced (with <bos> and <eos> when asked)
  ids: number[];
  unk: boolean[]; // true where the token is not in the vocabulary
  clipped: boolean; // input was longer than MAX_CHARS
};

export function encode(text: string, mode: Mode, lower: boolean, bosEos: boolean): Encoded {
  const clipped = Array.from(text).length > MAX_CHARS;
  const used = clipped ? Array.from(text).slice(0, MAX_CHARS).join('') : text;
  const v = VOCABS[mode];
  let tokens = tokenize(used, mode, lower);
  if (bosEos) tokens = ['<bos>', ...tokens, '<eos>'];
  const ids: number[] = [];
  const unk: boolean[] = [];
  tokens.forEach((t, k) => {
    const special = bosEos && (k === 0 || k === tokens.length - 1);
    const id = special ? v.index.get(t)! : (v.index.get(t) ?? UNK);
    ids.push(id);
    unk.push(!special && !v.index.has(t));
  });
  return { tokens, ids, unk, clipped };
}

export function oneHot(ids: number[], V: number): number[][] {
  return ids.map((i) => Array.from({ length: V }, (_, k) => (k === i ? 1 : 0)));
}

// Bag of words: add up the one-hot rows. The order of the tokens is lost.
export function bag(ids: number[], V: number): number[] {
  const b = new Array<number>(V).fill(0);
  for (const i of ids) b[i] += 1;
  return b;
}

// How a token is written in a label: space becomes a visible mark.
export const show = (t: string) => (t === ' ' ? '␣' : t);
