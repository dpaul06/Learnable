// P10.A2: byte-pair encoding in plain TypeScript. Training is Algorithm 1 of Sennrich et al. (2016): count the adjacent
// symbol pairs of every word, merge the most frequent pair everywhere, repeat. Ties go to the pair seen first, which is
// what the paper's Python code does. Encoding applies the learned merges in the order they were learned.
// Checked against tests/data/P10.A2-reference.py (tests/P10.A2.spec.ts).

export type Marker = 'start' | 'end'; // where the "a space is next to this word" symbol goes
export type Base = 'chars' | 'bytes'; // what the starting symbols are
export type Merge = { a: string; b: string; count: number; rank: number };
export type Model = {
  marker: Marker;
  base: Base;
  alphabet: string[]; // the starting symbols, in order of first appearance
  merges: Merge[]; // learned merges, rank = position
  runs: number[]; // for each piece of the text, in text order, the index of its type
  types: string[][]; // the distinct pieces of the text as starting symbols
  counts: number[]; // how often each type occurs
  tokens: number[]; // tokens[k] = number of tokens in the training text after k merges
};

export const END = '</w>';
export const UNK = '<unk>';
export const MAX_CHARS = 800;
export const MAX_MERGES = 400;
const SPACE_CHAR = '▁'; // the lower one-eighth block SentencePiece uses for a space

// GPT-2's table from byte values to printable characters (encoder.py: bytes_to_unicode). The space byte 32 becomes "Ġ".
const B2U: string[] = (() => {
  const keep: number[] = [];
  for (let b = 33; b <= 126; b++) keep.push(b);
  for (let b = 161; b <= 172; b++) keep.push(b);
  for (let b = 174; b <= 255; b++) keep.push(b);
  const table: string[] = new Array(256);
  let extra = 0;
  for (let b = 0; b < 256; b++) table[b] = keep.includes(b) ? String.fromCharCode(b) : String.fromCharCode(256 + extra++);
  return table;
})();
const enc = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;

export const spaceSymbol = (base: Base) => (base === 'bytes' ? B2U[32] : SPACE_CHAR);
export const markerSymbol = (marker: Marker, base: Base) => (marker === 'start' ? spaceSymbol(base) : END);

/** Whitespace and control characters become single spaces; the text is cut at MAX_CHARS characters. */
export function normalise(text: string): string {
  const t = Array.from(text).slice(0, MAX_CHARS).join('');
  return t.replace(/[\u0000-\u001f\u007f]/g, ' ').split(/\s+/).filter(Boolean).join(' ');
}

const cat = (ch: string) => (/[\p{L}\p{M}]/u.test(ch) ? 'L' : /\p{N}/u.test(ch) ? 'N' : 'O');

/** A word is cut into runs of letters, runs of digits and runs of other characters (as GPT-2's pattern does). */
function runsOf(chunk: string): string[] {
  const out: string[] = [];
  let cur = '';
  let cc = '';
  for (const ch of chunk) {
    const k = cat(ch);
    if (cur && k !== cc) { out.push(cur); cur = ''; }
    cur += ch;
    cc = k;
  }
  if (cur) out.push(cur);
  return out;
}

function baseSymbols(run: string, base: Base): string[] {
  if (base === 'bytes' && enc) return Array.from(enc.encode(run), (b) => B2U[b]);
  return Array.from(run);
}

/** The pieces of the text as lists of starting symbols, with the space marker added. */
export function pretokenize(text: string, marker: Marker, base: Base): string[][] {
  const out: string[][] = [];
  const chunks = normalise(text).split(' ').filter(Boolean);
  chunks.forEach((chunk, ci) => {
    const rs = runsOf(chunk);
    rs.forEach((r, ri) => {
      let syms = baseSymbols(r, base);
      if (marker === 'start' && ri === 0 && ci > 0) syms = [spaceSymbol(base), ...syms];
      if (marker === 'end' && ri === rs.length - 1) syms = [...syms, END];
      out.push(syms);
    });
  });
  return out;
}

const SEP = '\u0000';

function mergeWord(syms: string[], a: string, b: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < syms.length; i++) {
    if (i < syms.length - 1 && syms[i] === a && syms[i + 1] === b) { out.push(a + b); i++; } else out.push(syms[i]);
  }
  return out;
}

export function train(text: string, marker: Marker, base: Base, maxMerges = MAX_MERGES): Model {
  const runs = pretokenize(text, marker, base);
  const index = new Map<string, number>();
  const types: string[][] = [];
  const counts: number[] = [];
  const runIdx: number[] = [];
  for (const r of runs) {
    const key = r.join(SEP);
    let t = index.get(key);
    if (t === undefined) { t = types.length; index.set(key, t); types.push(r); counts.push(0); }
    counts[t]++;
    runIdx.push(t);
  }
  const alphabet: string[] = [];
  const seen = new Set<string>();
  for (const r of types) for (const s of r) if (!seen.has(s)) { seen.add(s); alphabet.push(s); }
  if (base === 'bytes') for (const s of B2U) if (!seen.has(s)) { seen.add(s); alphabet.push(s); } // all 256 bytes start in the vocabulary
  const mk = markerSymbol(marker, base);
  if (!seen.has(mk)) alphabet.push(mk);

  let cur = types.map((t) => t.slice());
  const total = () => cur.reduce((n, t, i) => n + t.length * counts[i], 0);
  const tokens = [total()];
  const merges: Merge[] = [];
  for (let m = 0; m < maxMerges; m++) {
    const stats = new Map<string, number>(); // a Map keeps first-seen order
    cur.forEach((syms, ti) => {
      for (let i = 0; i < syms.length - 1; i++) {
        const key = syms[i] + SEP + syms[i + 1];
        stats.set(key, (stats.get(key) ?? 0) + counts[ti]);
      }
    });
    if (!stats.size) break;
    let best = '';
    let bc = -1;
    for (const [key, c] of stats) if (c > bc) { best = key; bc = c; }
    const [a, b] = best.split(SEP);
    merges.push({ a, b, count: bc, rank: m });
    cur = cur.map((syms) => mergeWord(syms, a, b));
    tokens.push(total());
  }
  return { marker, base, alphabet, merges, runs: runIdx, types, counts, tokens };
}

/** Apply the first k merges to one piece: always the lowest-ranked merge that is possible, until none is. */
export function encodePiece(syms: string[], model: Model, k: number, rank?: Map<string, number>): string[] {
  const r = rank ?? rankMap(model);
  let cur = syms;
  for (;;) {
    let best = -1;
    let ba = '';
    let bb = '';
    for (let i = 0; i < cur.length - 1; i++) {
      const rk = r.get(cur[i] + SEP + cur[i + 1]);
      if (rk !== undefined && rk < k && (best < 0 || rk < best)) { best = rk; ba = cur[i]; bb = cur[i + 1]; }
    }
    if (best < 0) return cur;
    cur = mergeWord(cur, ba, bb);
  }
}

export function rankMap(model: Model): Map<string, number> {
  const m = new Map<string, number>();
  model.merges.forEach((mg) => { const key = mg.a + SEP + mg.b; if (!m.has(key)) m.set(key, mg.rank); });
  return m;
}

/** The training text as tokens after k merges: one list per piece, in text order. */
export function segmentation(model: Model, k: number): string[][] {
  const rank = rankMap(model);
  const byType = model.types.map((t) => encodePiece(t, model, k, rank));
  return model.runs.map((t) => byType[t]);
}

/** New text with the first k merges. A character the training text never had becomes UNK (characters mode only). */
export function encodeText(text: string, model: Model, k: number): string[][] {
  const known = new Set(model.alphabet);
  const rank = rankMap(model);
  return pretokenize(text, model.marker, model.base).map((syms) => encodePiece(syms.map((s) => (known.has(s) ? s : UNK)), model, k, rank));
}

/** The text of a token for display: the end marker stays as written. */
export const vocabularySize = (model: Model, k: number) => model.alphabet.length + Math.min(k, model.merges.length);

/** Join tokens back into text (the inverse of pretokenize for single-spaced text). */
export function detokenize(pieces: string[][], marker: Marker, base: Base): string {
  const s = pieces.flat().join('');
  if (base === 'bytes') {
    const inv = new Map(B2U.map((c, b) => [c, b] as const));
    const bytes = Array.from(s.replaceAll(END, '\u0000'), (c) => (c === '\u0000' ? 32 : inv.get(c) ?? 63));
    return new TextDecoder().decode(new Uint8Array(bytes)).trim();
  }
  return s.replaceAll(marker === 'start' ? SPACE_CHAR : END, ' ').trim();
}
