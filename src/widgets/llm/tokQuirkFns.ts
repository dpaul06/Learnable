// P10.A3: helpers for the two tokenizer widgets (TokCompareLanguages and TokQuirkExamples).
// The data (tokQuirkData.json) was produced by tests/data/P10.A3-tokenize.py with real tokenizers.
import data from './tokQuirkData.json';

/** A token is a string, or {b: hex} when its bytes are only part of a UTF-8 character. */
export type Tok = string | { b: string };
export type Tokenization = { t: Tok[]; i?: number[] };

export type TokenizerInfo = { id: string; label: string; source: string; vocab: number };
export type Language = {
  code: string; name: string; script: string; text: string; chars: number; bytes: number;
  tok: Record<string, Tokenization>;
};
export type QuirkItem = { text: string; tok: Record<string, Tokenization> };
export type QuirkGroup = { id: string; title: string; items: QuirkItem[] };

export const TOKENIZERS = data.tokenizers as TokenizerInfo[];
export const LANGUAGES = data.languages as Language[];
export const QUIRKS = data.quirks as QuirkGroup[];

/** Longer names shown under the tokenizer buttons. */
export const TOKENIZER_NOTE: Record<string, string> = {
  gpt2: 'GPT-2 (2019), the tiktoken encoding gpt2 (also called r50k_base). Byte-level BPE.',
  cl100k: 'The tiktoken encoding cl100k_base, published by OpenAI for GPT-3.5 and GPT-4. Byte-level BPE.',
  o200k: 'The tiktoken encoding o200k_base, published by OpenAI for GPT-4o. Byte-level BPE.',
  mistral: 'The tokenizer of the open-weight Mistral-7B-v0.1 (Apache-2.0). A SentencePiece-style BPE with byte fallback; it adds a ▁ marker at the start of any text (drawn as ▁, not as the space dot).',
  qwen: 'The tokenizer of the open-weight Qwen2.5 models (Apache-2.0). Byte-level BPE.',
};

export const fmtInt = (n: number) => n.toLocaleString('en-US');

export type Shown = { text: string; partial: boolean };

/** What to print inside a token box. Spaces, newlines and tabs get visible symbols; a token that is only part of a
 *  character shows its raw bytes in hex. */
export function show(t: Tok, startMarker = false): Shown {
  if (typeof t !== 'string') {
    const bytes = t.b.match(/../g) ?? [];
    return { text: bytes.join(' '), partial: true };
  }
  let s = '';
  for (const ch of t) {
    if (startMarker && s === '' && ch === ' ') { s += '\u2581'; continue; }
    if (ch === ' ') s += '·';
    else if (ch === '\n') s += '↵';
    else if (ch === '\t') s += '⇥';
    else if (ch === '‍') s += 'ZWJ';
    else s += ch;
  }
  // A combining mark alone needs a base to sit on.
  if (/^\p{M}/u.test(s)) s = '◌' + s;
  return { text: s, partial: false };
}

/** The raw text with the same visible symbols. */
export function showText(t: string): string {
  return show(t).text;
}

/** Index of English in LANGUAGES. */
export const EN = LANGUAGES.findIndex((l) => l.code === 'en');

/** Token count of a language under a tokenizer. */
export const count = (l: Language, tid: string) => l.tok[tid].t.length;

/** Largest token count and byte count over everything the bar chart shows (a fixed scale across tokenizers). */
export const MAX_SCALE = Math.max(
  ...LANGUAGES.flatMap((l) => [l.bytes, ...TOKENIZERS.map((k) => count(l, k.id))]),
);

/** Ratio of a language's token count to English's, for the same tokenizer. */
export const ratio = (l: Language, tid: string) => count(l, tid) / count(LANGUAGES[EN], tid);
