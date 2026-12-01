// P3.C6: agglomerative clustering (single, complete, average, Ward) and DBSCAN on tiny made-up 2-D data.
// Written for clarity, not speed: the data have at most 22 points, so the plain O(n^3) merge loop is instant.

export type Pt = [number, number];
export type Linkage = 'single' | 'complete' | 'average' | 'ward';

export type Merge = {
  a: number;            // id of the first cluster merged (ids 0..n-1 are single points, n + step is the cluster made at that step)
  b: number;
  h: number;            // merge height, the same convention as SciPy's linkage
  size: number;
  members: number[];    // sorted point indices of the new cluster
  pair: [number, number] | null;   // the two points that realise the distance (single and complete only)
};

export const PRESETS: Record<string, { label: string; note: string; pts: Pt[]; eps: number; minPts: number }> = {
  blobs: {
    label: 'Blobs + 2 outliers',
    note: 'Three separated blobs and two far-away points.',
    eps: 1.2, minPts: 3,
    pts: [[2.33, 2.9], [2.62, 2.01], [1.13, 3.0], [3.12, 1.67], [3.4, 2.26], [8.95, 3.13], [7.32, 3.48], [7.56, 2.87], [7.54, 2.71], [7.85, 3.25], [5.2, 8.5], [4.25, 7.25], [5.45, 6.85], [5.86, 7.89], [4.9, 7.79], [9.3, 8.8], [0.7, 8.3]],
  },
  chain: {
    label: 'Chain between blobs',
    note: 'Two blobs joined by a bridge of closely spaced points.',
    eps: 0.8, minPts: 3,
    pts: [[2.21, 4.61], [1.97, 4.13], [1.98, 4.95], [2.11, 5.66], [0.72, 5.45], [1.68, 5.48], [2.1, 4.38], [8.52, 4.56], [8.31, 4.64], [7.71, 5.07], [9.14, 5.42], [7.99, 6.0], [8.02, 4.82], [7.42, 5.1], [3.51, 5.06], [4.14, 4.89], [5.01, 5.08], [5.69, 4.84], [6.47, 5.18]],
  },
  moons: {
    label: 'Two moons',
    note: 'Two curved clusters that wrap around each other.',
    eps: 1.5, minPts: 3,
    pts: [[6.35, 3.74], [6.33, 5.1], [5.85, 5.99], [4.99, 6.69], [4.31, 7.31], [3.56, 7.4], [2.45, 7.38], [1.68, 6.63], [1.14, 5.9], [0.56, 4.89], [0.5, 4.01], [3.4, 5.72], [3.54, 4.83], [4.14, 3.52], [4.71, 2.9], [5.52, 2.22], [6.39, 2.2], [7.36, 2.21], [8.19, 2.69], [8.61, 3.61], [9.31, 4.63], [9.5, 5.86]],
  },
};

export const dist = (p: Pt, q: Pt) => Math.hypot(p[0] - q[0], p[1] - q[1]);

/** Agglomerative clustering: start with every point alone, merge the two closest clusters, n - 1 times. Ties go to the first pair found. */
export function agglomerate(pts: Pt[], method: Linkage): Merge[] {
  const n = pts.length;
  let live: { id: number; mem: number[] }[] = pts.map((_, i) => ({ id: i, mem: [i] }));
  const out: Merge[] = [];
  const centre = (m: number[]): Pt => [m.reduce((s, i) => s + pts[i][0], 0) / m.length, m.reduce((s, i) => s + pts[i][1], 0) / m.length];
  const d = (A: number[], B: number[]): { h: number; pair: [number, number] | null } => {
    if (method === 'ward') {
      const f = (2 * A.length * B.length) / (A.length + B.length);
      return { h: Math.sqrt(f) * dist(centre(A), centre(B)), pair: null };
    }
    let best = method === 'single' ? Infinity : -Infinity;
    let pair: [number, number] | null = null;
    let sum = 0;
    for (const i of A) for (const j of B) {
      const x = dist(pts[i], pts[j]);
      sum += x;
      if ((method === 'single' && x < best) || (method === 'complete' && x > best)) { best = x; pair = [i, j]; }
    }
    return { h: method === 'average' ? sum / (A.length * B.length) : best, pair };
  };
  for (let step = 0; step < n - 1; step++) {
    let bi = 0, bj = 1, bd = Infinity;
    let bp: [number, number] | null = null;
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const r = d(live[i].mem, live[j].mem);
      if (r.h < bd - 1e-12) { bd = r.h; bi = i; bj = j; bp = r.pair; }
    }
    const mem = [...live[bi].mem, ...live[bj].mem].sort((x, y) => x - y);
    out.push({ a: live[bi].id, b: live[bj].id, h: bd, size: mem.length, members: mem, pair: bp });
    live = live.filter((_, k) => k !== bi && k !== bj);
    live.push({ id: n + step, mem });
  }
  return out;
}

/** The cluster of every point after the first `done` merges, named by its smallest member index. */
export function labelsAfter(n: number, merges: Merge[], done: number): number[] {
  const lab = Array.from({ length: n }, (_, i) => i);
  for (let s = 0; s < done; s++) {
    const m = merges[s].members;
    for (const i of m) lab[i] = m[0];
  }
  return lab;
}

/** Number of merges with height at most h (heights never decrease for these four linkages). */
export const mergesBelow = (merges: Merge[], h: number) => merges.filter((m) => m.h <= h + 1e-12).length;

/** Dendrogram layout: leaf order read from the root, and the x position of every node (leaves are 0..n-1 in that order). */
export function layout(n: number, merges: Merge[]) {
  const kids = new Map<number, [number, number]>();
  merges.forEach((m, s) => kids.set(n + s, [m.a, m.b]));
  const order: number[] = [];
  const walk = (id: number) => {
    const k = kids.get(id);
    if (!k) order.push(id); else { walk(k[0]); walk(k[1]); }
  };
  walk(n + merges.length - 1);
  const x = new Map<number, number>();
  order.forEach((id, i) => x.set(id, i));
  merges.forEach((m, s) => x.set(n + s, ((x.get(m.a) as number) + (x.get(m.b) as number)) / 2));
  return { order, x };
}

export type DbKind = 'core' | 'border' | 'noise';
/** DBSCAN as in scikit-learn: a neighbourhood counts the point itself and uses distance at most eps; points are visited in index order. */
export function dbscan(pts: Pt[], eps: number, minPts: number) {
  const n = pts.length;
  const nb = pts.map((p) => pts.flatMap((q, j) => (dist(p, q) <= eps + 1e-12 ? [j] : [])));
  const core = nb.map((l) => l.length >= minPts);
  const labels = Array(n).fill(-1) as number[];
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (labels[i] !== -1 || !core[i]) continue;
    labels[i] = c;
    const stack = [i];
    while (stack.length) {
      const p = stack.pop() as number;
      if (!core[p]) continue;
      for (const q of nb[p]) if (labels[q] === -1) { labels[q] = c; stack.push(q); }
    }
    c++;
  }
  const kind: DbKind[] = labels.map((l, i) => (core[i] ? 'core' : l >= 0 ? 'border' : 'noise'));
  return { labels, kind, counts: nb.map((l) => l.length), nb, clusters: c };
}
