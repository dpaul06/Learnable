// P3.B3: a small greedy decision-tree builder for the "plane cut into rectangles" widget.
// Two features on a 0 to 10 scale, two classes, impurity Gini or entropy, splits at midpoints between sorted values.
// Splits are listed breadth-first (level by level), so a smaller maximum depth gives a prefix of the same list.

export type Criterion = 'gini' | 'entropy';

// 40 made-up points: class B (1) when x1 + x2 > 10, except that 2 labels were flipped at random (seeded NumPy, seed 9).
export const X: [number, number][] = [
  [8.5, 3.0], [6.0, 7.6], [7.0, 8.9], [8.4, 8.9], [0.5, 4.4], [4.9, 0.9], [0.4, 8.1], [9.5, 7.7], [3.3, 6.9], [3.1, 7.3],
  [2.9, 7.7], [9.6, 9.6], [8.6, 8.9], [7.0, 5.5], [9.0, 1.1], [3.8, 6.0], [4.8, 7.8], [2.1, 0.9], [1.5, 9.4], [1.5, 2.4],
  [3.8, 6.2], [7.7, 1.0], [9.1, 7.5], [3.3, 2.1], [5.9, 5.9], [2.8, 1.9], [7.5, 6.6], [7.8, 2.4], [7.1, 1.0], [0.4, 2.0],
  [7.7, 5.4], [6.1, 5.9], [6.3, 3.3], [7.1, 0.4], [3.8, 0.8], [1.5, 8.8], [6.0, 7.7], [6.0, 5.7], [7.8, 6.2], [5.1, 5.5],
];
export const Y: number[] = [
  1, 1, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 1, 1, 1, 1, 1,
];
export const N = X.length;
export const MAX_DEPTH = 5;
export const NAMES = ['A', 'B'] as const; // class 0 = A (circle), class 1 = B (triangle)

export function impurity(a: number, b: number, crit: Criterion): number {
  const n = a + b;
  if (n === 0) return 0;
  const p = a / n, q = b / n;
  if (crit === 'gini') return 1 - p * p - q * q;
  let h = 0;
  if (p > 0) h -= p * Math.log2(p);
  if (q > 0) h -= q * Math.log2(q);
  return h;
}

export interface TNode {
  id: number;
  depth: number;
  idx: number[];
  a: number; // class A count
  b: number; // class B count
  imp: number;
  bounds: [number, number, number, number]; // x1 from, x1 to, x2 from, x2 to
  // set when the node is split:
  f?: number; // 0 for x1, 1 for x2
  t?: number;
  left?: number;
  right?: number;
  weighted?: number; // weighted child impurity
  gain?: number;
  order?: number; // 1-based position in the list of splits
}

export interface Tree { nodes: TNode[]; splits: number[] }

function mk(id: number, depth: number, idx: number[], bounds: TNode['bounds'], crit: Criterion): TNode {
  let a = 0;
  for (const i of idx) if (Y[i] === 0) a++;
  const b = idx.length - a;
  return { id, depth, idx, a, b, imp: impurity(a, b, crit), bounds };
}

/** Grow the tree breadth-first up to maxDepth; the same rule as scikit-learn's CART for these data. */
export function growTree(maxDepth: number, crit: Criterion): Tree {
  const nodes: TNode[] = [mk(0, 0, Array.from({ length: N }, (_, i) => i), [0, 10, 0, 10], crit)];
  const splits: number[] = [];
  const queue = [0];
  while (queue.length) {
    const id = queue.shift()!;
    const nd = nodes[id];
    if (nd.depth >= maxDepth || nd.a === 0 || nd.b === 0) continue;
    let best: { w: number; f: number; t: number } | null = null;
    for (let f = 0; f < 2; f++) {
      const vals = [...new Set(nd.idx.map((i) => X[i][f]))].sort((u, v) => u - v);
      for (let k = 0; k + 1 < vals.length; k++) {
        const t = (vals[k] + vals[k + 1]) / 2;
        let la = 0, lb = 0, ra = 0, rb = 0;
        for (const i of nd.idx) {
          if (X[i][f] <= t) { if (Y[i] === 0) la++; else lb++; } else if (Y[i] === 0) ra++; else rb++;
        }
        const w = ((la + lb) * impurity(la, lb, crit) + (ra + rb) * impurity(ra, rb, crit)) / nd.idx.length;
        if (best === null || w < best.w - 1e-12) best = { w, f, t };
      }
    }
    if (best === null) continue;
    const { f, t, w } = best;
    const li = nd.idx.filter((i) => X[i][f] <= t), ri = nd.idx.filter((i) => X[i][f] > t);
    const [x0, x1, y0, y1] = nd.bounds;
    const lb: TNode['bounds'] = f === 0 ? [x0, t, y0, y1] : [x0, x1, y0, t];
    const rb: TNode['bounds'] = f === 0 ? [t, x1, y0, y1] : [x0, x1, t, y1];
    const left = mk(nodes.length, nd.depth + 1, li, lb, crit);
    const right = mk(nodes.length + 1, nd.depth + 1, ri, rb, crit);
    nodes.push(left, right);
    nd.f = f; nd.t = t; nd.left = left.id; nd.right = right.id;
    nd.weighted = w; nd.gain = nd.imp - w;
    splits.push(id);
    nd.order = splits.length;
    queue.push(left.id, right.id);
  }
  return { nodes, splits };
}

/** The tree after its first `k` splits: which nodes exist, and which of them are leaves. */
export function partial(tree: Tree, k: number) {
  const done = new Set(tree.splits.slice(0, k));
  const exists: number[] = [];
  const walk = (id: number) => {
    exists.push(id);
    const nd = tree.nodes[id];
    if (done.has(id)) { walk(nd.left!); walk(nd.right!); }
  };
  walk(0);
  const leaves = exists.filter((id) => !done.has(id));
  const correct = leaves.reduce((s, id) => s + Math.max(tree.nodes[id].a, tree.nodes[id].b), 0);
  return { done, exists, leaves, correct, accuracy: correct / N };
}

/** Majority class of a node (a tie goes to class A, as in the lesson's NumPy code). */
export const majority = (nd: TNode) => (nd.b > nd.a ? 1 : 0);

/** Row layout for the sideways tree diagram: leaves take consecutive rows, a parent sits between its children. */
export function layout(tree: Tree, k: number) {
  const p = partial(tree, k);
  const row = new Map<number, number>();
  let next = 0;
  const walk = (id: number): number => {
    const nd = tree.nodes[id];
    if (!p.done.has(id)) { row.set(id, next++); return row.get(id)!; }
    const r1 = walk(nd.left!), r2 = walk(nd.right!);
    row.set(id, (r1 + r2) / 2);
    return row.get(id)!;
  };
  walk(0);
  return { row, rows: next, p };
}

export function splitText(nd: TNode): string {
  return `x${nd.f === 0 ? '1' : '2'} <= ${nd.t!.toFixed(2)}`;
}
