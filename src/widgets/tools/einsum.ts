// P2.3: a tiny einsum for the Einsum visualizer. It follows NumPy's rules for the cases the lesson teaches:
// lowercase letters, up to 3 operands, up to 3 axes each, explicit ("ik,kj->ij") or implicit ("ik,kj") output,
// repeated letters inside one operand ("ii" is the diagonal). Ellipsis and capital letters are not supported here.

export type Parsed =
  | { ok: true; inputs: string[][]; out: string[]; letters: string[]; summed: string[]; implicit: boolean; explicit: string }
  | { ok: false; error: string };

export const MAX_OPERANDS = 3;
export const MAX_AXES = 3;
export const MAX_SIZE = 4;

export function parseSpec(raw: string): Parsed {
  const spec = raw.replace(/\s+/g, '');
  if (spec === '') return { ok: false, error: 'Type a spec such as ik,kj->ij: letters name the axes of each input, a comma separates the inputs, and the letters after -> name the axes of the result.' };
  if (spec.includes('.')) return { ok: false, error: 'This visualizer does not support "..." (ellipsis). NumPy does: it stands for any leading axes.' };
  const bad = spec.match(/[^a-z,\->]/);
  if (bad) return { ok: false, error: `The character "${bad[0]}" is not allowed. Use lowercase letters a to z, commas, and "->".` };
  const arrows = spec.split('->').length - 1;
  if (arrows > 1) return { ok: false, error: 'Only one "->" is allowed.' };
  const leftover = spec.replace('->', '');
  if (/[->]/.test(leftover)) return { ok: false, error: 'A "-" or ">" appears on its own. The arrow is written "->".' };
  const [lhs, rhs] = spec.split('->');
  const parts = lhs.split(',');
  if (parts.length > MAX_OPERANDS) return { ok: false, error: `This visualizer takes at most ${MAX_OPERANDS} inputs (NumPy allows more).` };
  for (let k = 0; k < parts.length; k++) {
    if (parts[k] === '') return { ok: false, error: `Input ${k + 1} has no letters. Every input needs at least one axis letter here.` };
    if (parts[k].length > MAX_AXES) return { ok: false, error: `Input ${k + 1} (${parts[k]}) has ${parts[k].length} axes. This visualizer shows at most ${MAX_AXES} per array.` };
  }
  const inputs = parts.map((p) => p.split(''));
  const letters: string[] = [];
  const count: Record<string, number> = {};
  for (const inp of inputs) for (const c of inp) {
    if (!letters.includes(c)) letters.push(c);
    count[c] = (count[c] ?? 0) + 1;
  }
  let out: string[];
  const implicit = rhs === undefined;
  if (implicit) {
    out = letters.filter((c) => count[c] === 1).sort();
  } else {
    out = rhs.split('').filter((c) => c !== '');
    if (/[^a-z]/.test(rhs)) return { ok: false, error: 'Only letters may follow ->. Remove the comma or other symbol after the arrow (inputs are separated by commas before the arrow).' };
    for (let k = 0; k < out.length; k++) {
      if (!letters.includes(out[k])) return { ok: false, error: `The output letter "${out[k]}" never appears in an input, so it has no size. Every letter after -> must be named on the left.` };
      if (out.indexOf(out[k]) !== k) return { ok: false, error: `The output letter "${out[k]}" appears twice after ->. Each letter can be kept only once.` };
    }
  }
  if (out.length > MAX_AXES) return { ok: false, error: `The result would have ${out.length} axes. This visualizer shows at most ${MAX_AXES}.` };
  const summed = letters.filter((c) => !out.includes(c));
  const explicit = `${inputs.map((x) => x.join('')).join(',')}->${out.join('')}`;
  return { ok: true, inputs, out, letters, summed, implicit, explicit };
}

/** Deterministic small integers: operand 0 is 1, 2, 3, ...; later operands cycle through 1..5 in a different pattern. */
export function entry(k: number, t: number): number {
  return k === 0 ? t + 1 : ((t * 3 + k) % 5) + 1;
}

export type Arr = { letters: string[]; shape: number[]; data: number[] };

const strides = (shape: number[]) => shape.map((_, a) => shape.slice(a + 1).reduce((x, y) => x * y, 1));
const total = (shape: number[]) => shape.reduce((x, y) => x * y, 1);

export function makeOperands(p: Extract<Parsed, { ok: true }>, sizes: Record<string, number>): Arr[] {
  return p.inputs.map((letters, k) => {
    const shape = letters.map((c) => sizes[c]);
    return { letters, shape, data: Array.from({ length: total(shape) }, (_, t) => entry(k, t)) };
  });
}

function offset(letters: string[], shape: number[], assign: Record<string, number>): number {
  const st = strides(shape);
  let o = 0;
  for (let a = 0; a < letters.length; a++) o += assign[letters[a]] * st[a];
  return o;
}

function* combos(letters: string[], sizes: Record<string, number>): Generator<Record<string, number>> {
  const idx: Record<string, number> = {};
  const rec = function* (d: number): Generator<Record<string, number>> {
    if (d === letters.length) { yield idx; return; }
    for (let v = 0; v < sizes[letters[d]]; v++) { idx[letters[d]] = v; yield* rec(d + 1); }
  };
  yield* rec(0);
}

export type Result = { shape: number[]; data: number[] };

export function evaluate(p: Extract<Parsed, { ok: true }>, sizes: Record<string, number>, ops?: Arr[]): Result {
  const operands = ops ?? makeOperands(p, sizes);
  const shape = p.out.map((c) => sizes[c]);
  const data = new Array<number>(total(shape)).fill(0);
  for (const a of combos(p.letters, sizes)) {
    let prod = 1;
    for (const op of operands) prod *= op.data[offset(op.letters, op.shape, a)];
    data[offset(p.out, shape, a)] += prod;
  }
  return { shape, data };
}

export type Term = { cells: number[]; factors: number[]; assign: Record<string, number>; value: number };

/** All terms that add up to the output cell with the given indices (one index per output letter). */
export function termsFor(p: Extract<Parsed, { ok: true }>, sizes: Record<string, number>, ops: Arr[], outIdx: number[]): Term[] {
  const fixed: Record<string, number> = {};
  p.out.forEach((c, a) => { fixed[c] = outIdx[a]; });
  const terms: Term[] = [];
  for (const a of combos(p.summed, sizes)) {
    const assign = { ...fixed, ...a };
    const cells = ops.map((op) => offset(op.letters, op.shape, assign));
    const factors = ops.map((op, k) => op.data[cells[k]]);
    terms.push({ cells, factors, assign, value: factors.reduce((x, y) => x * y, 1) });
  }
  return terms;
}

/** Row-major unravel of a flat index into one index per axis. */
export function unravel(flat: number, shape: number[]): number[] {
  const st = strides(shape);
  return shape.map((s, a) => Math.floor(flat / st[a]) % s);
}
