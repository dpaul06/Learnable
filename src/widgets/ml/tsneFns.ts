// P3.C4: helpers for the perplexity-slider widget. The layouts are precomputed (scikit-learn TSNE, random start,
// seeds 0 and 1, scaled so the largest coordinate is ±1000) and stored in tsneFixture.json.
export type Pt = [number, number];
export type TsneFixture = {
  perplexities: number[];
  seeds: number[];
  labels: number[];
  trueSpread: number[];
  trueCentreDist: number[];
  presets: Record<string, number[][][]>;
};

export function layout(f: TsneFixture, preset: string, pIndex: number, seedIndex: number): Pt[] {
  const flat = f.presets[preset][pIndex][seedIndex];
  const out: Pt[] = [];
  for (let i = 0; i < flat.length; i += 2) out.push([flat[i] / 1000, flat[i + 1] / 1000]);
  return out;
}

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Median distance from a point to its nearest neighbour. */
export function medianNN(y: Pt[]): number {
  const nn = y.map((p, i) => Math.min(...y.map((q, j) => (j === i ? Infinity : dist(p, q)))));
  nn.sort((a, b) => a - b);
  const m = nn.length >> 1;
  return nn.length % 2 ? nn[m] : (nn[m - 1] + nn[m]) / 2;
}

/** Number of groups of at least minSize points when points closer than mult × (median nearest-neighbour gap) are linked. */
export function countGroups(y: Pt[], mult = 4, minSize = 5): number {
  const r = mult * medianNN(y);
  const seen = new Array(y.length).fill(false);
  let groups = 0;
  for (let i = 0; i < y.length; i++) {
    if (seen[i]) continue;
    seen[i] = true;
    const stack = [i];
    let size = 0;
    while (stack.length) {
      const a = stack.pop()!;
      size++;
      for (let b = 0; b < y.length; b++) {
        if (!seen[b] && dist(y[a], y[b]) <= r) { seen[b] = true; stack.push(b); }
      }
    }
    if (size >= minSize) groups++;
  }
  return groups;
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
export const relative = (v: number[]) => { const m = mean(v); return v.map((x) => x / m); };

function centres(y: Pt[], labels: number[]): Pt[] {
  return [0, 1, 2].map((k) => {
    const pts = y.filter((_, i) => labels[i] === k);
    return [mean(pts.map((p) => p[0])), mean(pts.map((p) => p[1]))] as Pt;
  });
}

/** RMS distance of each cluster's points from its centre, in the map. */
export function clusterSpreads(y: Pt[], labels: number[]): number[] {
  const c = centres(y, labels);
  return [0, 1, 2].map((k) => Math.sqrt(mean(y.filter((_, i) => labels[i] === k).map((p) => (p[0] - c[k][0]) ** 2 + (p[1] - c[k][1]) ** 2))));
}

/** Distances between the centres of clusters A–B, A–C and B–C in the map. */
export function centreDists(y: Pt[], labels: number[]): number[] {
  const c = centres(y, labels);
  return [dist(c[0], c[1]), dist(c[0], c[2]), dist(c[1], c[2])];
}
