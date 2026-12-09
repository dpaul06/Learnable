// P10.E2: the toy induction mechanism (shared by the widget and its tests).
// A previous-token head writes, at every position, a note: "the token before me".
// An induction head at the last position asks: which positions have the note "the token before me is the
// current token"? It attends to them equally and copies the token found there.

export const MAX_TOKENS = 14;
export const MAX_LEN = 10;

export function parseTokens(text: string): string[] {
  return text
    .split(/\s+/)
    .filter((t) => t.length > 0)
    .map((t) => t.slice(0, MAX_LEN))
    .slice(0, MAX_TOKENS);
}

export interface Pred {
  token: string;
  p: number;
  from: number[]; // positions (0-based) that voted for this token
}

export interface Toy {
  tokens: string[];
  tags: (string | null)[]; // tags[i] = the token before position i (null at position 0)
  cur: string;
  matches: number[]; // positions whose tag equals the current token (the last position excluded)
  weights: number[]; // attention weight of every position from the last one (0 for non-matches)
  pred: Pred[]; // distribution over copied tokens, largest first; ties: the latest position first
}

export function toy(tokens: string[]): Toy {
  const n = tokens.length;
  const tags = tokens.map((_, i) => (i === 0 ? null : tokens[i - 1]));
  const cur = tokens[n - 1];
  const matches: number[] = [];
  for (let j = 1; j < n - 1; j++) if (tags[j] === cur) matches.push(j);
  const m = matches.length;
  const weights = tokens.map((_, j) => (matches.includes(j) ? 1 / m : 0));
  const by = new Map<string, Pred>();
  for (const j of matches) {
    const t = tokens[j];
    const e = by.get(t) ?? { token: t, p: 0, from: [] };
    e.p += 1 / m;
    e.from.push(j);
    by.set(t, e);
  }
  const pred = [...by.values()].sort((a, b) => b.p - a.p || Math.max(...b.from) - Math.max(...a.from));
  return { tokens, tags, cur, matches, weights, pred };
}

export const PRESETS: { id: string; name: string; text: string }[] = [
  { id: 'cat', name: 'A repeated phrase', text: 'the cat sat on the mat . the cat' },
  { id: 'codes', name: 'Made-up words', text: 'blorp snee wug zil blorp snee wug' },
  { id: 'two', name: 'Two earlier copies', text: 'red fox red owl red' },
  { id: 'none', name: 'No earlier copy', text: 'the cat sat on a mat' },
];

export const STEPS = [
  'Start. The model has read these tokens. The last one is the current token, and the model must say what comes next.',
  'Step 1. A previous-token head. At every position it copies the token before it, and writes it there as a note.',
  'Step 2. The current token asks a question: which positions have a note equal to me, that is, which token came right after an earlier copy of me?',
  'Step 3. The induction head attends to the positions whose note matches. Their weights add up to 100%.',
  'Step 4. The head copies the token at each position it attended to. Those tokens become the likely next tokens.',
];
