// P10.E4: pure functions of the search widget. The data (embedSearchData.json) holds, for 22 prepared queries and 84 passages,
// the cosine scores of all-MiniLM-L6-v2 and of mean-pooled GPT-2, the BM25 scores, and a 2-D PCA map. Nothing is computed live
// from text: every score was computed by scripts/p10-e4/build.py. The widget and the tests use these functions.
import raw from './embedSearchData.json';

export interface Query { kind: 'paraphrase' | 'negation' | 'rare' | 'plain'; q: string; rel: number[] }
export interface SearchData {
  topics: string[];
  topic_of: number[];
  passages: string[];
  queries: Query[];
  mini: number[][];
  gpt2: number[][];
  bm25: number[][];
  pca: { passages: number[][]; queries: number[][]; var: [number, number] };
}
export const DATA = raw as unknown as SearchData;
export type Method = 'mini' | 'gpt2' | 'bm25' | 'hybrid';
export const RRF_K = 60;

/** Passage indices in the order of descending score; equal scores keep the lower index first (a stable sort). */
export function order(scores: number[]): number[] {
  return scores.map((_, i) => i).sort((a, b) => scores[b] - scores[a] || a - b);
}

/** Reciprocal rank fusion of the MiniLM ranking and the BM25 ranking: the sum over the two lists of 1/(k + rank), rank from 1.
 *  A passage with BM25 score 0 shares no word with the query and is not in the BM25 list, so it adds nothing from that list. */
export function rrf(mini: number[], bm25: number[], k = RRF_K): number[] {
  const out = new Array(mini.length).fill(0);
  order(mini).forEach((p, pos) => { out[p] += 1 / (k + pos + 1); });
  order(bm25).forEach((p, pos) => { if (bm25[p] > 0) out[p] += 1 / (k + pos + 1); });
  return out;
}

export function scoresOf(method: Method, qi: number, d: SearchData = DATA): number[] {
  if (method === 'hybrid') return rrf(d.mini[qi], d.bm25[qi]);
  return d[method][qi];
}

/** The ranked list a method returns: BM25 returns only passages that share a word with the query. */
export function ranking(method: Method, qi: number, d: SearchData = DATA): number[] {
  const s = scoresOf(method, qi, d);
  const o = order(s);
  return method === 'bm25' ? o.filter((p) => s[p] > 0) : o;
}

/** 1-based rank of the best-placed relevant passage, or null when the method does not return any of them. */
export function firstRelevantRank(method: Method, qi: number, d: SearchData = DATA): number | null {
  const r = ranking(method, qi, d);
  const pos = d.queries[qi].rel.map((p) => r.indexOf(p)).filter((i) => i >= 0);
  return pos.length ? Math.min(...pos) + 1 : null;
}

/** recall@k of one query: the share of its relevant passages that are among the top k. */
export function recallAt(method: Method, qi: number, k: number, d: SearchData = DATA): number {
  const top = new Set(ranking(method, qi, d).slice(0, k));
  const rel = d.queries[qi].rel;
  return rel.filter((p) => top.has(p)).length / rel.length;
}

export interface Summary { recall1: number; recall3: number; recall5: number; recall10: number; mrr: number; n: number }
/** Mean recall@k and mean reciprocal rank over all queries (optionally only one kind of query). */
export function summarise(method: Method, kind?: Query['kind'], d: SearchData = DATA): Summary {
  const idx = d.queries.map((q, i) => (kind === undefined || q.kind === kind ? i : -1)).filter((i) => i >= 0);
  const mean = (f: (i: number) => number) => idx.reduce((s, i) => s + f(i), 0) / idx.length;
  return {
    recall1: mean((i) => recallAt(method, i, 1, d)),
    recall3: mean((i) => recallAt(method, i, 3, d)),
    recall5: mean((i) => recallAt(method, i, 5, d)),
    recall10: mean((i) => recallAt(method, i, 10, d)),
    mrr: mean((i) => { const r = firstRelevantRank(method, i, d); return r === null ? 0 : 1 / r; }),
    n: idx.length,
  };
}

export const KIND_LABEL: Record<Query['kind'], string> = {
  paraphrase: 'paraphrase: few words in common with the answer',
  negation: 'negation: the query says what it does not want',
  rare: 'rare code, name or number',
  plain: 'plain: shares its key words with the answer',
};
export const METHOD_LABEL: Record<Method, string> = {
  mini: 'MiniLM cosine (a model trained for search)',
  gpt2: 'GPT-2, mean-pooled (not trained for search)',
  bm25: 'BM25 keywords',
  hybrid: 'Hybrid: MiniLM and BM25 rank lists fused',
};
export const fmtScore = (m: Method, x: number) => (m === 'gpt2' ? x.toFixed(4) : m === 'hybrid' ? x.toFixed(4) : x.toFixed(3));
