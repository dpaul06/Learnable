// k-means helpers for the P3.C1 widget. The plane is [0, 10] x [0, 10]. Plain Lloyd's algorithm, kept apart from the
// Svelte file so a test can compare it with a NumPy reference.
import type { Pt, Start } from './kmeansPresets';

export const SIDE = 10;
export const MAX_K = 6;
export const MAX_ITER = 100;

export function d2(a: Pt, b: Pt): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  return dx * dx + dy * dy;
}

/** Random seeding: the first k points of the start's permutation. */
export function initRandom(pts: Pt[], k: number, s: Start): Pt[] {
  return s.perm.slice(0, k).map((i) => [pts[i][0], pts[i][1]] as Pt);
}

/**
 * k-means++ seeding. The first centre is point perm[0]. Centre j is the first point whose cumulative squared distance
 * to the nearest chosen centre exceeds u[j] times the total, so points far from all centres are more likely.
 */
export function initPlusPlus(pts: Pt[], k: number, s: Start): Pt[] {
  const C: Pt[] = [[pts[s.perm[0]][0], pts[s.perm[0]][1]]];
  for (let j = 1; j < k; j++) {
    const cum: number[] = [];
    const dd: number[] = [];
    let tot = 0;
    for (const p of pts) {
      let m = Infinity;
      for (const c of C) m = Math.min(m, d2(p, c));
      dd.push(m);
      tot += m;
      cum.push(tot);
    }
    const thr = s.u[j] * tot;
    let i = 0;
    while (i < pts.length - 1 && cum[i] <= thr) i++;
    while (dd[i] === 0 && i > 0) i--;
    C.push([pts[i][0], pts[i][1]]);
  }
  return C;
}

/** Index of the nearest centre for every point (ties go to the lowest index) and the sum of squared distances. */
export function assign(pts: Pt[], C: Pt[]): { a: number[]; wcss: number } {
  const a: number[] = [];
  let wcss = 0;
  for (const p of pts) {
    let best = 0;
    let bd = Infinity;
    for (let j = 0; j < C.length; j++) {
      const v = d2(p, C[j]);
      if (v < bd) {
        bd = v;
        best = j;
      }
    }
    a.push(best);
    wcss += bd;
  }
  return { a, wcss };
}

/** Move every centre to the mean of its points. A centre with no points stays where it is. */
export function update(pts: Pt[], C: Pt[], a: number[]): { C: Pt[]; empty: number } {
  const sx = new Array(C.length).fill(0);
  const sy = new Array(C.length).fill(0);
  const cnt = new Array(C.length).fill(0);
  pts.forEach((p, i) => {
    sx[a[i]] += p[0];
    sy[a[i]] += p[1];
    cnt[a[i]]++;
  });
  let empty = 0;
  const out = C.map((c, j) => {
    if (cnt[j] === 0) {
      empty++;
      return [c[0], c[1]] as Pt;
    }
    return [sx[j] / cnt[j], sy[j] / cnt[j]] as Pt;
  });
  return { C: out, empty };
}

export function wcssOf(pts: Pt[], C: Pt[], a: number[]): number {
  let s = 0;
  pts.forEach((p, i) => (s += d2(p, C[a[i]])));
  return s;
}

export type Run = {
  init: Pt[];
  C: Pt[];
  a: number[] | null; // null before the first Assign
  phase: 'start' | 'assigned' | 'updated';
  iter: number; // number of Assign steps done
  hist: { step: 'A' | 'U'; iter: number; wcss: number }[];
  trail: Pt[][]; // trail[j] = positions of centre j, initial one first
  converged: boolean;
  empty: number; // empty clusters met at the last Update
};

export function newRun(init: Pt[]): Run {
  return { init, C: init.map((c) => [c[0], c[1]] as Pt), a: null, phase: 'start', iter: 0, hist: [], trail: init.map((c) => [[c[0], c[1]] as Pt]), converged: false, empty: 0 };
}

/** Assign step. Returns a new Run. If no point changed group since the last Assign, the run has converged. */
export function stepAssign(pts: Pt[], r: Run): Run {
  if (r.converged || r.phase === 'assigned') return r;
  const { a, wcss } = assign(pts, r.C);
  const same = r.a !== null && r.a.every((v, i) => v === a[i]);
  const iter = r.iter + 1;
  return { ...r, a, phase: 'assigned', iter, converged: same, hist: [...r.hist, { step: 'A', iter, wcss }] };
}

/** Update step: only after an Assign that changed something. */
export function stepUpdate(pts: Pt[], r: Run): Run {
  if (r.converged || r.phase !== 'assigned' || r.a === null) return r;
  const { C, empty } = update(pts, r.C, r.a);
  const wcss = wcssOf(pts, C, r.a);
  return { ...r, C, phase: 'updated', empty, hist: [...r.hist, { step: 'U', iter: r.iter, wcss }], trail: r.trail.map((t, j) => [...t, C[j]]) };
}

/** Next step to run: assign, update, or done. */
export function nextStep(r: Run): 'assign' | 'update' | 'done' {
  if (r.converged || r.iter >= MAX_ITER) return 'done';
  return r.phase === 'assigned' ? 'update' : 'assign';
}

export function runToEnd(pts: Pt[], r: Run): Run {
  let cur = r;
  while (nextStep(cur) !== 'done') cur = nextStep(cur) === 'assign' ? stepAssign(pts, cur) : stepUpdate(pts, cur);
  return cur;
}

/** SVG path of a marker: 0 circle, 1 square, 2 triangle, 3 diamond, 4 inverted triangle, 5 plus. */
export function markerPath(shape: number, x: number, y: number, r: number): string {
  const f = (v: number) => v.toFixed(2);
  switch (shape % 6) {
    case 0:
      return `M${f(x - r)} ${f(y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
    case 1: {
      const h = r * 0.9;
      return `M${f(x - h)} ${f(y - h)}H${f(x + h)}V${f(y + h)}H${f(x - h)}Z`;
    }
    case 2:
      return `M${f(x)} ${f(y - r * 1.15)}L${f(x + r * 1.05)} ${f(y + r * 0.85)}L${f(x - r * 1.05)} ${f(y + r * 0.85)}Z`;
    case 3:
      return `M${f(x)} ${f(y - r * 1.2)}L${f(x + r * 1.2)} ${f(y)}L${f(x)} ${f(y + r * 1.2)}L${f(x - r * 1.2)} ${f(y)}Z`;
    case 4:
      return `M${f(x)} ${f(y + r * 1.15)}L${f(x + r * 1.05)} ${f(y - r * 0.85)}L${f(x - r * 1.05)} ${f(y - r * 0.85)}Z`;
    default: {
      const a = r * 1.1;
      const b = r * 0.4;
      return `M${f(x - b)} ${f(y - a)}H${f(x + b)}V${f(y - b)}H${f(x + a)}V${f(y + b)}H${f(x + b)}V${f(y + a)}H${f(x - b)}V${f(y + b)}H${f(x - a)}V${f(y - b)}H${f(x - b)}Z`;
    }
  }
}
