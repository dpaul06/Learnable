// P11.1: message passing on a ten-node graph, with no learned weights.
// Every round replaces each node's vector by a weighted sum of its own vector and its neighbours' vectors.
// The four rules differ only in the weights: sum (all 1), mean (1 / degree), GCN (Kipf and Welling, Eq. 2:
// 1 / sqrt(d_i d_j) with self-loops) and attention (GAT, Eq. 3, with a hand-set vector a and W = identity).

export type Mode = 'sum' | 'mean' | 'gcn' | 'att';
export const MODES: Mode[] = ['sum', 'mean', 'gcn', 'att'];
export const N = 10;

export const EDGES: [number, number][] = [
  [0, 1], [0, 2], [1, 2], [1, 3], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [6, 8], [7, 8], [7, 9], [8, 9],
];

/** Two features per node: the first is large on the left side (nodes 0 to 4), the second on the right (nodes 5 to 9). */
export const FEATURES: number[][] = [
  [1, 0], [0.9, 0.1], [1, 0], [0.8, 0.2], [0.9, 0.1],
  [0.1, 0.9], [0, 1], [0.2, 0.8], [0, 1], [0.1, 0.9],
];

/** Hand-set attention vector a = [a_i (2 numbers), a_j (2 numbers)]: the score of the pair (i, j) is LeakyReLU(a . [h_i, h_j]). */
export const ATT_A = [3, -3, 3, -3];
export const LEAKY_SLOPE = 0.2;
export const MAX_ROUNDS = 30;

/** neighbours[i] lists i itself first, then its neighbours in increasing order (the self-loop of GCN and GAT). */
export const NEIGHBOURS: number[][] = (() => {
  const nb: number[][] = Array.from({ length: N }, (_, i) => [i]);
  for (const [i, j] of EDGES) { nb[i].push(j); nb[j].push(i); }
  return nb.map((l) => [l[0], ...l.slice(1).sort((a, b) => a - b)]);
})();

/** d~_i = 1 + degree of i (degree counting the self-loop). */
export const DEG_TILDE: number[] = NEIGHBOURS.map((l) => l.length);

const leaky = (x: number) => (x > 0 ? x : LEAKY_SLOPE * x);

/** Weights w[i][t] of the message from NEIGHBOURS[i][t] into node i, for vectors h. They are the same numbers the update uses. */
export function weights(mode: Mode, h: number[][]): number[][] {
  return NEIGHBOURS.map((nb, i) => {
    if (mode === 'sum') return nb.map(() => 1);
    if (mode === 'mean') return nb.map(() => 1 / nb.length);
    if (mode === 'gcn') return nb.map((j) => 1 / Math.sqrt(DEG_TILDE[i] * DEG_TILDE[j]));
    const e = nb.map((j) => leaky(ATT_A[0] * h[i][0] + ATT_A[1] * h[i][1] + ATT_A[2] * h[j][0] + ATT_A[3] * h[j][1]));
    const m = Math.max(...e);
    const ex = e.map((v) => Math.exp(v - m));
    const s = ex.reduce((a, b) => a + b, 0);
    return ex.map((v) => v / s);
  });
}

/** One round: h'_i = sum over j in {i} + neighbours of w_ij h_j. */
export function step(mode: Mode, h: number[][]): number[][] {
  const w = weights(mode, h);
  return NEIGHBOURS.map((nb, i) => {
    const out = [0, 0];
    nb.forEach((j, t) => { out[0] += w[i][t] * h[j][0]; out[1] += w[i][t] * h[j][1]; });
    return out;
  });
}

/** All vectors after 0, 1, ..., rounds rounds (index 0 is the input features). */
export function run(mode: Mode, rounds: number = MAX_ROUNDS): number[][][] {
  const out = [FEATURES.map((r) => [...r])];
  for (let k = 0; k < rounds; k++) out.push(step(mode, out[k]));
  return out;
}

/** Hop distance from every node to every other (breadth-first search; the graph is connected). */
export const HOPS: number[][] = (() => {
  const adj = NEIGHBOURS.map((l) => l.slice(1));
  return Array.from({ length: N }, (_, s) => {
    const d = Array(N).fill(-1);
    d[s] = 0;
    const q = [s];
    while (q.length) { const u = q.shift()!; for (const v of adj[u]) if (d[v] < 0) { d[v] = d[u] + 1; q.push(v); } }
    return d;
  });
})();

/** Nodes whose input features can have reached `node` after k rounds: all nodes within k hops. */
export function seen(node: number, k: number): number[] {
  return HOPS[node].map((d, j) => (d <= k ? j : -1)).filter((j) => j >= 0);
}

/** The "left share" of a vector: first entry over the sum of both (between 0 and 1, whatever the scale). */
export const share = (v: number[]) => v[0] / (v[0] + v[1]);

/** Spread across nodes: standard deviation of the left shares. 0 means every node has the same share. */
export function spread(h: number[][]): number {
  const s = h.map(share);
  const m = s.reduce((a, b) => a + b, 0) / s.length;
  return Math.sqrt(s.reduce((a, b) => a + (b - m) * (b - m), 0) / s.length);
}

export const maxEntry = (h: number[][]) => Math.max(...h.flat());
