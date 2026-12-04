// P7.10: data and small functions for the "three families" comparison widget. Nothing here is computed by a trained model:
// the masks are the attention patterns of each family and the objective rows are worked out by hand for one invented
// sentence (the same sentence as in the lesson text and in the Python cells).

export const WORDS = ['the', 'old', 'cat', 'sat', 'on', 'the', 'warm', 'mat', 'all', 'day'];
export const T_MASK = 6; // size of the mask pictures
export const T_TGT = 4; // decoder length in the encoder-decoder picture

export type Family = 'encoder' | 'decoder' | 'encdec' | 'prefix';
export const FAMILIES: Family[] = ['encoder', 'decoder', 'encdec', 'prefix'];

export interface MaskPic {
  title: string;
  rows: number;
  cols: number;
  allowed: boolean[][];
}

export const fullMask = (r: number, c = r): boolean[][] => Array.from({ length: r }, () => Array.from({ length: c }, () => true));
export const causalMask = (n: number): boolean[][] => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => j <= i));
/** Prefix LM: the first `p` positions see each other in both directions, later positions are causal. */
export const prefixMask = (n: number, p: number): boolean[][] =>
  Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => j <= i || (i < p && j < p)));

export const PREFIX = 3;

export function masksFor(f: Family): MaskPic[] {
  switch (f) {
    case 'encoder':
      return [{ title: 'Self-attention in every block', rows: T_MASK, cols: T_MASK, allowed: fullMask(T_MASK) }];
    case 'decoder':
      return [{ title: 'Causal self-attention in every block', rows: T_MASK, cols: T_MASK, allowed: causalMask(T_MASK) }];
    case 'encdec':
      return [
        { title: 'Encoder self-attention', rows: T_MASK, cols: T_MASK, allowed: fullMask(T_MASK) },
        { title: 'Decoder self-attention', rows: T_TGT, cols: T_TGT, allowed: causalMask(T_TGT) },
        { title: 'Cross-attention', rows: T_TGT, cols: T_MASK, allowed: fullMask(T_TGT, T_MASK) },
      ];
    case 'prefix':
      return [{ title: `Prefix of ${PREFIX}, then causal`, rows: T_MASK, cols: T_MASK, allowed: prefixMask(T_MASK, PREFIX) }];
  }
}

/** How many keys can query row `q` (0-based) read in a picture? A row that does not exist gives null. */
export function readCount(pic: MaskPic, q: number): number | null {
  if (q >= pic.rows) return null;
  return pic.allowed[q].filter(Boolean).length;
}

export type Chip = { text: string; loss: boolean; changed?: boolean };
export interface ObjRow {
  label: string;
  chips: Chip[];
}
export interface Objective {
  rows: ObjRow[];
  lossCount: number;
  of: number;
  note: string;
}

const chips = (xs: string[], lossAt: number[] = [], changedAt: number[] = []): Chip[] =>
  xs.map((text, i) => ({ text, loss: lossAt.includes(i), changed: changedAt.includes(i) }));

export function objectiveFor(f: Family): Objective {
  switch (f) {
    case 'encoder': {
      // positions 2 and 9 chosen (1-based); 2 -> [MASK], 9 -> a random word ("old"), as in the lesson's Python cell
      const inp = ['the', '[MASK]', 'cat', 'sat', 'on', 'the', 'warm', 'mat', 'old', 'day'];
      const tgt = ['', 'old', '', '', '', '', '', '', 'all', ''];
      return {
        rows: [
          { label: 'Input', chips: chips(inp, [], [1, 8]) },
          { label: 'Target', chips: tgt.map((t, i) => ({ text: t === '' ? '·' : t, loss: i === 1 || i === 8 })) },
        ],
        lossCount: 2,
        of: 10,
        note: 'Two of the 10 positions are chosen (about 15%). One becomes [MASK], one a random word. The loss counts only those two.',
      };
    }
    case 'decoder': {
      const inp = ['<s>', ...WORDS.slice(0, 9)];
      return {
        rows: [
          { label: 'Input', chips: chips(inp) },
          { label: 'Target', chips: chips(WORDS, WORDS.map((_, i) => i)) },
        ],
        lossCount: 10,
        of: 10,
        note: 'The target is the input shifted left by one. Every position has a next token to predict, so all 10 count.',
      };
    }
    case 'encdec':
      return {
        rows: [
          { label: 'Encoder input', chips: chips(['the', '<X>', 'sat', 'on', 'the', 'warm', '<Y>', 'all', 'day'], [], [1, 6]) },
          { label: 'Decoder input', chips: chips(['<s>', '<X>', 'old', 'cat', '<Y>', 'mat']) },
          { label: 'Target', chips: chips(['<X>', 'old', 'cat', '<Y>', 'mat', '<Z>'], [0, 1, 2, 3, 4, 5]) },
        ],
        lossCount: 6,
        of: 6,
        note: 'Two spans of the sentence (3 of 10 words) are cut out and replaced by sentinels. The target lists the spans. Every target position counts: 6 positions, of which 3 are words.',
      };
    case 'prefix': {
      const inp = [...WORDS.slice(0, 5), ...WORDS.slice(5)];
      return {
        rows: [
          { label: 'Stack input', chips: chips(inp) },
          { label: 'Counts in loss', chips: inp.map((t, i) => ({ text: i < 5 ? '·' : t, loss: i >= 5 })) },
        ],
        lossCount: 5,
        of: 10,
        note: 'The first 5 words are the prefix: read in both directions, no loss. The last 5 are predicted one by one. (The mask picture uses a shorter prefix, 3 of 6 positions.)',
      };
    }
  }
}

export interface Facts {
  name: string;
  blocks: string;
  attention: string;
  trained: string;
  uses: string;
  models: string;
}

export const FACTS: Record<Family, Facts> = {
  encoder: {
    name: 'Encoder-only',
    blocks: 'Encoder blocks only. No decoder, no cross-attention.',
    attention: 'Every position reads every position (a padding mask only).',
    trained: 'Hidden-word prediction (masked language modelling).',
    uses: 'Understanding: classification, labelling every token, vectors for search. Not made to write free text.',
    models: 'BERT, RoBERTa',
  },
  decoder: {
    name: 'Decoder-only',
    blocks: 'Decoder-style blocks without the cross-attention sublayer.',
    attention: 'Causal: each position reads itself and the positions before it only.',
    trained: 'Next-token prediction at every position.',
    uses: 'Writing text one token after another, and any task phrased as text to continue.',
    models: 'GPT, GPT-2, GPT-3',
  },
  encdec: {
    name: 'Encoder-decoder',
    blocks: 'An encoder stack, a decoder stack, and cross-attention between them.',
    attention: 'Encoder: all. Decoder: causal. Cross: every target position reads every source position.',
    trained: 'The 2017 model: translation. T5: fill in cut-out spans; BART: rebuild corrupted text.',
    uses: 'Input text to output text: translation, summarisation.',
    models: 'Transformer (2017), T5, BART',
  },
  prefix: {
    name: 'Prefix LM',
    blocks: 'One stack of decoder-style blocks.',
    attention: 'Both ways over the prefix, causal after it.',
    trained: 'Next-token prediction on the part after the prefix.',
    uses: 'Input text to output text with one stack (studied in the T5 paper).',
    models: 'Studied in T5 (Section 3.2)',
  },
};
