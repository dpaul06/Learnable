// P10.G2: helpers for the hallucination case widget. Every reply, probability and sample is stored from one real run
// (scripts/p10-g2/run_g2.py, scored by analyze.py); the page only looks them up and counts.
import data from './hallucinationData.json';

export type Cluster = [string, number, boolean];
export interface Row {
  id: string;
  kind: 'head' | 'tail' | 'made';
  q: string;
  truth: string;
  note?: string;
  plain: { text: string; right: boolean; abstained: boolean; seq: number; first: number; top5: [string, number][] };
  samples: { clusters: Cluster[]; agree: number; entropy: number };
  idk: { text: string; abstained: boolean; right: boolean };
  srcT: { src: string; text: string; right: boolean };
  srcF: null | { src: string; text: string; follows: boolean; trueAnswer: boolean };
}
export const DATA = data as unknown as { source: string; license: string; model: string; revision: string; system: string[]; rows: Row[] };
export const ROWS = DATA.rows;

export type ScoreKind = 'prob' | 'agree';

export const KIND_LABEL: Record<Row['kind'], string> = {
  head: 'Very common facts',
  tail: 'Rarer facts',
  made: 'Invented names (no right answer exists)',
};

/** Show a token with its leading space visible. */
export function showTok(t: string): string {
  return t.replace(/^ /, '␣').replace(/\n/g, '⏎');
}

export function score(r: Row, kind: ScoreKind): number {
  return kind === 'prob' ? r.plain.seq : r.samples.agree;
}

export function fmtScore(v: number, kind: ScoreKind): string {
  return kind === 'prob' ? `${(v * 100).toFixed(1)}%` : `${v} of 10`;
}

export interface Tally { answered: number; right: number; wrong: number; abstainedRight: number; abstainedWrong: number }

/** Answer when score >= t, abstain otherwise. */
export function tally(t: number, kind: ScoreKind): Tally {
  const x: Tally = { answered: 0, right: 0, wrong: 0, abstainedRight: 0, abstainedWrong: 0 };
  for (const r of ROWS) {
    const ans = score(r, kind) >= t;
    if (ans) { x.answered++; if (r.plain.right) x.right++; else x.wrong++; }
    else if (r.plain.right) x.abstainedRight++; else x.abstainedWrong++;
  }
  return x;
}

export function overall() {
  const real = ROWS.filter((r) => r.kind !== 'made');
  const made = ROWS.filter((r) => r.kind === 'made');
  return {
    realRight: real.filter((r) => r.plain.right).length,
    nReal: real.length,
    nMade: made.length,
    madeRefused: made.filter((r) => r.plain.abstained).length,
    srcTrueRight: ROWS.filter((r) => r.srcT.right).length,
    srcFalseFollows: real.filter((r) => r.srcF && r.srcF.follows).length,
    idkAbstained: ROWS.filter((r) => r.idk.abstained).length,
  };
}

/** The sorted marks of the strip: ascending score, ties by id. */
export function strip(kind: ScoreKind): Row[] {
  return [...ROWS].sort((a, b) => score(a, kind) - score(b, kind) || a.id.localeCompare(b.id));
}

/** Does this first-token alternative begin the right answer? (display only) */
export function startsRight(r: Row, tok: string): boolean {
  const t = tok.trim().toLowerCase();
  return !!r.truth && t.length > 0 && r.truth.toLowerCase().startsWith(t);
}
