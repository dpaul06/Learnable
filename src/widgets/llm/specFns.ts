// P10.F3: helpers for the speculative-decoding stepper. The trace (specTraces.json) was recorded by scripts/p10-f3/make_trace.py
// with a real draft (SmolLM2-135M-Instruct) and target (SmolLM2-360M-Instruct); nothing here simulates a model.
import raw from './specTraces.json';

export type Draft = { t: string; q: number; p: number; ok: boolean; top?: string; u?: number; r?: number };
export type Round = { d: Draft[]; rest: string[]; x: string; kind: 'fix' | 'bonus' };
export type Trace = { seed: number; rounds: Round[]; text: string; tokens: number; passes: number };
export type Mode = 'greedy' | 'sample';

export const DATA = raw as unknown as { prompt: string; n_new: number; modes: Record<Mode, Record<string, Trace>> };
export const KS = [1, 2, 3, 4, 5, 6];

export const trace = (mode: Mode, k: number): Trace => DATA.modes[mode][String(k)];

/** A step number s runs 0..2R. Step 2r+1 shows round r's drafts (not yet checked), step 2r+2 shows the target's verdicts. */
export const stepsOf = (tr: Trace) => 2 * tr.rounds.length;

export function accepted(r: Round) {
  return r.d.filter((x) => x.ok).length;
}

/** Tokens committed (written for good) after step s, as a list of strings. */
export function committed(tr: Trace, s: number): string[] {
  const done = Math.floor(s / 2);
  const out: string[] = [];
  for (let i = 0; i < done; i++) {
    const r = tr.rounds[i];
    for (const x of r.d) if (x.ok) out.push(x.t);
    out.push(r.x);
  }
  return out;
}

/** The round being shown at step s (null at step 0), and its phase: 'draft' or 'check'. */
export function current(tr: Trace, s: number): { r: Round; i: number; phase: 'draft' | 'check' } | null {
  if (s <= 0) return null;
  const i = Math.floor((s - 1) / 2);
  return { r: tr.rounds[i], i, phase: s % 2 === 1 ? 'draft' : 'check' };
}

/** Totals after step s: tokens written and target passes used (a pass is used when a round has been checked). */
export function totals(tr: Trace, s: number) {
  const done = Math.floor(s / 2);
  let tokens = 0;
  for (let i = 0; i < done; i++) tokens += accepted(tr.rounds[i]) + 1;
  return { tokens, passes: done, ratio: done ? tokens / done : 0 };
}

/** What the rule says for one draft, in words (used on screen and in the tests). */
export function verdictText(mode: Mode, x: Draft): string {
  if (mode === 'greedy') return x.ok ? 'the target’s likeliest token' : `target’s likeliest: ${show(x.top ?? '')}`;
  return `u = ${x.u!.toFixed(3)} ${x.ok ? '<' : '≥'} ${x.r!.toFixed(3)}, the smaller of 1 and target ÷ draft`;
}

/** Show a token with visible spaces and new lines. */
export function show(t: string): string {
  return t.replace(/ /g, '·').replace(/\n/g, '↵') || '∅';
}
