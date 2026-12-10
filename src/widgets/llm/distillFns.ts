// P10.F2: helpers for the distillation widgets (pure functions, tested in tests/P10.F2.spec.ts).
export const ALPHAS = [0, 0.25, 0.5, 0.75, 1];

export type DistillRow = {
  T: number;
  p: number[];
  q: number[];
  p_rest: number;
  q_rest: number;
  entropy: number;
  kl: number;
  student_entropy: number;
};
export type DistillPos = { rows: DistillRow[]; hard_loss: number };

/** A token as shown on the page: a leading space is a dot, a new line is an arrow. */
export function distillShow(tok: string): string {
  return tok.replace(/\n/g, '↵').replace(/^ /, '·').replace(/ /g, '·');
}

export function distillRow(pos: DistillPos, tIdx: number): DistillRow {
  return pos.rows[Math.max(0, Math.min(pos.rows.length - 1, tIdx))];
}

/** Soft loss T^2 KL(p_T || q_T) (whole vocabulary), hard loss -ln q(true token) at T = 1, and their mix. */
export function distillLosses(pos: DistillPos, tIdx: number, alpha: number) {
  const r = distillRow(pos, tIdx);
  const soft = r.T * r.T * r.kl;
  const hard = pos.hard_loss;
  return { soft, hard, total: alpha * soft + (1 - alpha) * hard };
}
