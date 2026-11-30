// P1.B14: NumPy's broadcasting rule for two shapes, written out so a widget (and its tests) can use it.
// Align the shapes from the right. A missing leading axis counts as size 1. Two sizes are compatible when
// they are equal or one of them is 1; the result takes the other one (the larger one).

export type AxisKind = 'equal' | 'stretchA' | 'stretchB' | 'both1' | 'bad';
export type AxisInfo = {
  /** Axis number counted from the right (-1 is the last axis). */
  neg: number;
  /** Size in A and B, or null where that array has no such axis (counted as 1). */
  a: number | null;
  b: number | null;
  kind: AxisKind;
  /** Size in the result, or null when the axis is incompatible. */
  size: number | null;
};
export type Broadcast = { ok: boolean; shape: number[] | null; axes: AxisInfo[] };

export function broadcast(a: number[], b: number[]): Broadcast {
  const n = Math.max(a.length, b.length);
  const axes: AxisInfo[] = [];
  let ok = true;
  for (let k = 0; k < n; k++) {
    const ia = k - (n - a.length);
    const ib = k - (n - b.length);
    const x = ia >= 0 ? a[ia] : null;
    const y = ib >= 0 ? b[ib] : null;
    const ex = x ?? 1;
    const ey = y ?? 1;
    let kind: AxisKind;
    let size: number | null;
    if (ex === ey) { kind = ex === 1 ? 'both1' : 'equal'; size = ex; }
    else if (ex === 1) { kind = 'stretchA'; size = ey; }
    else if (ey === 1) { kind = 'stretchB'; size = ex; }
    else { kind = 'bad'; size = null; ok = false; }
    axes.push({ neg: k - n, a: x, b: y, kind, size });
  }
  return { ok, shape: ok ? axes.map((t) => t.size as number) : null, axes };
}

/** "(3, 4)", "(4,)", "()" */
export function fmtShape(s: number[]): string {
  if (s.length === 0) return '()';
  if (s.length === 1) return `(${s[0]},)`;
  return `(${s.join(', ')})`;
}
/** The way NumPy writes shapes inside its error message: "(3,4)", "(4,)", "()". */
export function npShape(s: number[]): string {
  if (s.length === 0) return '()';
  if (s.length === 1) return `(${s[0]},)`;
  return `(${s.join(',')})`;
}

export const size = (s: number[]) => s.reduce((p, q) => p * q, 1);

/** Pad a shape of at most 2 axes to (rows, columns). */
export function pad2(s: number[]): [number, number] {
  if (s.length === 0) return [1, 1];
  if (s.length === 1) return [1, s[0]];
  return [s[0], s[1]];
}

export type Cell = { v: number; ghost: boolean };
/** The cells of an array (shape of at most 2 axes) stretched into a 2-D target. Real entries come first; copies are ghosts. */
export function stretched(shape: number[], target: [number, number], base: number[]): Cell[] {
  const [pr, pc] = pad2(shape);
  const out: Cell[] = [];
  for (let i = 0; i < target[0]; i++) {
    for (let j = 0; j < target[1]; j++) {
      const ii = pr === 1 ? 0 : i;
      const jj = pc === 1 ? 0 : j;
      out.push({ v: base[ii * pc + jj], ghost: i >= pr || j >= pc });
    }
  }
  return out;
}

/** Entries of array A are 1, 2, 3, ... and of array B are 10, 20, 30, ... in reading order. */
export const baseA = (shape: number[]) => Array.from({ length: size(shape) }, (_, i) => i + 1);
export const baseB = (shape: number[]) => Array.from({ length: size(shape) }, (_, i) => 10 * (i + 1));
