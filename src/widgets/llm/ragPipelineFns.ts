// P10.E5: pure functions of the RAG pipeline widget. The data (ragPipelineData.json) was produced by
// scripts/p10-e5/build.py from one real run (scripts/p10-e5/run_rag.py): retrieval with all-MiniLM-L6-v2, a yes/no reranker
// and the answers of SmolLM2-360M-Instruct (greedy). The page computes nothing live: it shows stored results and
// rebuilds each prompt from the stored chunk ids with the same template as the run.
import raw from './ragPipelineData.json';

export interface Cond { ids: number[]; ans: string; ok: boolean; gold: boolean; tok: number }
/** top: ids of the ten best chunks by cosine; judge: the reranker's score for each of them; cand: id -> [cosine, 1 if the chunk holds the evidence sentence]. */
export interface Row { top: number[]; judge: number[]; cand: Record<string, [number | null, number]>; conds: Record<string, Cond> }
export interface RagData {
  info: { nChunks: number } & Record<string, unknown>;
  sys: { rag: string; closed: string };
  questions: { q: string; a: string }[];
  chunks: Record<string, string>;
  rows: Row[];
}
export const DATA = raw as unknown as RagData;

export type CtxKey = 'closed' | 'retrieved' | 'reranked' | 'distractors' | 'pos1' | 'pos3' | 'pos5';
export const CTX_LABEL: Record<CtxKey, string> = {
  closed: 'Closed book (no context)',
  retrieved: 'Retrieved top-k',
  reranked: 'Reranked top-3',
  distractors: 'Distractors only (right chunk removed)',
  pos1: 'Right chunk first of 5',
  pos3: 'Right chunk third of 5',
  pos5: 'Right chunk last of 5',
};

/** The key of the stored condition for a context choice and k. */
export function condKey(ctx: CtxKey, k: number): string {
  if (ctx === 'retrieved') return `top${k}`;
  if (ctx === 'reranked') return 'rerank3';
  if (ctx === 'distractors') return 'miss3';
  return ctx;
}

/** The prompt of the run: a system message and a user message. */
export function buildPrompt(question: string, ids: number[] | null): { system: string; user: string } {
  if (ids === null || ids.length === 0) return { system: DATA.sys.closed, user: `Question: ${question}` };
  const ctx = ids.map((id, i) => `[${i + 1}] ${DATA.chunks[String(id)]}`).join('\n');
  return { system: DATA.sys.rag, user: `Context:\n${ctx}\n\nQuestion: ${question}` };
}

export type Verdict = 'right-grounded' | 'right-lucky' | 'generation-error' | 'retrieval-miss' | 'rerank-miss' | 'closed-right' | 'closed-wrong';

/** Where did this answer go right or wrong? ok: the answer holds an accepted string; gold: the prompt held the evidence sentence. */
export function verdict(ctx: CtxKey, c: Cond, searchHadIt = false): Verdict {
  if (ctx === 'closed') return c.ok ? 'closed-right' : 'closed-wrong';
  if (ctx === 'reranked' && !c.gold && searchHadIt) return c.ok ? 'right-lucky' : 'rerank-miss';
  if (c.gold) return c.ok ? 'right-grounded' : 'generation-error';
  return c.ok ? 'right-lucky' : 'retrieval-miss';
}

export const VERDICT_TEXT: Record<Verdict, string> = {
  'right-grounded': 'Right. The prompt held the evidence sentence and the answer is correct.',
  'right-lucky': 'Right, but the prompt did not hold the evidence sentence. Check the answer against the text: it may be luck or a guess that happened to match.',
  'generation-error': 'Wrong, and the prompt did hold the evidence sentence. The failure is in generation, not in retrieval.',
  'rerank-miss': 'Wrong. The search found the evidence, but the reranker pushed it out of the first three: the failure is in the ranking.',
  'retrieval-miss': 'Wrong, and the prompt did not hold the evidence sentence. The failure is in retrieval (or chunking): the model never saw the answer.',
  'closed-right': 'Right with no context at all. The model knew it or guessed it.',
  'closed-wrong': 'Wrong with no context. The facts are invented, so the model could not know them.',
};

/** Number of questions answered correctly in a stored condition. */
export function countCorrect(key: string): number {
  return DATA.rows.filter((r) => r.conds[key]?.ok).length;
}

export const f3 = (x: number) => x.toFixed(3);

export interface Cand { id: number; cos: number | null; judge: number; rel: boolean; rank: number }
/** The ten best chunks as objects, in the order of the search. */
export function candidates(r: Row): Cand[] {
  return r.top.map((id, i) => ({ id, cos: r.cand[String(id)][0], judge: r.judge[i], rel: r.cand[String(id)][1] === 1, rank: i + 1 }));
}
/** The same ten, ordered by the reranker's score (stable: ties keep the search order). */
export function reranked(r: Row): Cand[] {
  return candidates(r).sort((a, b) => b.judge - a.judge || a.rank - b.rank);
}

/** Did the plain search's top three (the first three of the ten) hold the evidence sentence? */
export function searchTop3HadIt(r: Row): boolean {
  return r.top.slice(0, 3).some((id) => r.cand[String(id)][1] === 1);
}
