// P10.G1: the arithmetic of the "benchmark anatomy" widget. Plain functions, so the tests can call them too.
// Everything here only reads numbers that a real run stored (log-probabilities and generated text); nothing is invented.

export type Item = { id: string; q: string; c: string[]; a: number };
export type Fmt = 'cloze' | 'letters';
export type Rule = 'sum' | 'token' | 'char' | 'logit' | 'strict' | 'lenient';
export type Cfg = { fmt: Fmt; shots: 0 | 5; rev: boolean; rule: Rule };

export const LETTERS = ['A', 'B', 'C', 'D'];

export const RULES: Record<Fmt, { id: Rule; label: string; note: string }[]> = {
  cloze: [
    { id: 'sum', label: 'Total log-probability', note: 'Add the log-probabilities of the answer’s tokens; the highest total wins. Short answers have an edge.' },
    { id: 'token', label: 'Per token', note: 'Divide the total by the number of tokens in the answer.' },
    { id: 'char', label: 'Per character', note: 'Divide the total by the number of characters in the answer (the rule the lm-evaluation-harness calls acc_norm).' },
  ],
  letters: [
    { id: 'logit', label: 'Compare A to D', note: 'Read the model’s log-probability of the next token for each letter; the highest letter wins. The model is never allowed to say anything else.' },
    { id: 'strict', label: 'Generate, strict', note: 'Let the model write up to 8 tokens (greedy). The answer counts only if the text starts with a letter A to D on its own.' },
    { id: 'lenient', label: 'Generate, lenient', note: 'The same text, but the answer is the first A to D that stands alone anywhere in it.' },
  ],
};

export function shown(item: Item, rev: boolean): { c: string[]; key: number } {
  return rev ? { c: [...item.c].reverse(), key: 3 - item.a } : { c: item.c, key: item.a };
}

export function questionBlock(q: string, c: string[], fmt: Fmt, answer?: number): string {
  if (fmt === 'cloze') return `Question: ${q}\nAnswer:` + (answer === undefined ? '' : ` ${c[answer]}\n\n`);
  return `Question: ${q}\n` + c.map((t, j) => `${LETTERS[j]}. ${t}\n`).join('') + 'Answer:' + (answer === undefined ? '' : ` ${LETTERS[answer]}\n\n`);
}

export function prefix(shots: Item[], fmt: Fmt, k: number): string {
  return shots.slice(0, k).map((s) => questionBlock(s.q, s.c, fmt, s.a)).join('');
}

const isAlnum = (ch: string | undefined) => ch !== undefined && /[A-Za-z0-9]/.test(ch);

/** Strict: after leading spaces the text starts with A-D, and the next character is not a letter or digit. -1 if none. */
export function strictLetter(s: string): number {
  const t = s.replace(/^\s+/, '');
  const i = LETTERS.indexOf(t[0] ?? '');
  return i >= 0 && !isAlnum(t[1]) ? i : -1;
}

/** Lenient: the first A-D anywhere that has no letter or digit on either side. -1 if none. */
export function lenientLetter(s: string): number {
  for (let p = 0; p < s.length; p++) {
    const i = LETTERS.indexOf(s[p]);
    if (i >= 0 && !isAlnum(s[p - 1]) && !isAlnum(s[p + 1])) return i;
  }
  return -1;
}

export function argmax(v: number[]): number {
  let b = 0;
  for (let i = 1; i < v.length; i++) if (v[i] > v[b]) b = i;
  return b;
}

/** One cloze row: [lp0..lp3, tok0..tok3]. The score of each answer under a rule. */
export function clozeScores(row: number[], c: string[], rule: Rule): number[] {
  return [0, 1, 2, 3].map((j) => (rule === 'sum' ? row[j] : rule === 'token' ? row[j] / row[4 + j] : row[j] / c[j].length));
}

/** The position the model picks (0 to 3), or -1 if nothing could be read. */
export function pick(row: number[] | string, c: string[], cfg: Cfg): number {
  if (typeof row === 'string') return cfg.rule === 'strict' ? strictLetter(row) : lenientLetter(row);
  if (cfg.fmt === 'cloze') return argmax(clozeScores(row, c, cfg.rule));
  return argmax(row);
}

export function wilson(k: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 1];
  const p = k / n;
  const d = 1 + (z * z) / n;
  const centre = (p + (z * z) / (2 * n)) / d;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, centre - half), Math.min(1, centre + half)];
}

export const pct = (x: number, d = 1) => (x * 100).toFixed(d);

export function cfgKey(c: Cfg): string {
  return `${c.fmt}-${c.shots}-${c.rev ? 'r' : 'o'}-${c.rule}`;
}

/** Every setting the widget offers, as configurations (generated rules exist for the original order only). */
export function allCfgs(): Cfg[] {
  const out: Cfg[] = [];
  for (const shots of [0, 5] as const) {
    for (const r of RULES.cloze) out.push({ fmt: 'cloze', shots, rev: false, rule: r.id });
    for (const rev of [false, true]) out.push({ fmt: 'letters', shots, rev, rule: 'logit' });
    for (const r of ['strict', 'lenient'] as Rule[]) out.push({ fmt: 'letters', shots, rev: false, rule: r });
  }
  return out;
}
