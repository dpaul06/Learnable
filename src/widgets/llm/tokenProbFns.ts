// P10.A1: helpers for the token probability viewer. The data file holds, for six prompts, the top 8 next-token
// probabilities of GPT-2 small (openai-community/gpt2) at every node of a tree (4 best tokens per node, 4 levels)
// and along the greedy path (16 tokens). Produced by scripts/p10-a1-gpt2-viewer.py.

export interface TpNode {
  i: number[]; // token ids, best first
  p: number[]; // their probabilities
  h: number; // entropy of the whole distribution, in nats
}
export interface TpPrompt {
  id: string;
  text: string;
  ids: number[];
  nodes: Record<string, TpNode>;
}
export interface TpData {
  model: string;
  vocabSize: number;
  topk: number;
  depth: number;
  branch: number;
  spine: number;
  vocab: Record<string, string>;
  prompts: TpPrompt[];
}

export const VOCAB_SIZE = 50257;

let cached: Promise<TpData> | null = null;
export function loadTokenProbData(): Promise<TpData> {
  cached ??= import('./tokenProbData.json').then((m) => (m.default ?? m) as unknown as TpData);
  return cached;
}

export const keyOf = (path: number[]) => path.join(',');

export function nodeAt(prompt: TpPrompt, path: number[]): TpNode | null {
  return prompt.nodes[keyOf(path)] ?? null;
}

/** Probability that the whole top list leaves out: all the other tokens together. */
export function restMass(node: TpNode): number {
  return Math.max(0, 1 - node.p.reduce((s, v) => s + v, 0));
}

/** Show whitespace so that a token that is only a space or a line break can be seen. */
export function showTok(s: string): string {
  return s.replace(/ /g, '␣').replace(/\n/g, '↵');
}
export function sayTok(s: string): string {
  if (s === '') return 'empty';
  const t = s.replace(/\n/g, ' new line ').replace(/^ /, 'space ').trim();
  return t || 'space';
}

export function fmtP(p: number): string {
  if (p <= 0) return '0';
  if (p < 0.001) return '<0.001';
  return p.toFixed(3);
}
export function fmtPct(p: number): string {
  return `${(p * 100).toFixed(1)}%`;
}
