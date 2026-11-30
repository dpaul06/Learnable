// P1.D9: the model behind the darts-at-a-square widget, kept apart from the Svelte file so tests can check it.
// A dart lands at (x, y) with both coordinates uniform on [0, 1). It is a "hit" when x^2 + y^2 < 1 (inside the quarter
// circle of radius 1), which has probability p = pi/4. So 4 * hits / n estimates pi.

export const MAX_DARTS = 100000;
export const P_HIT = Math.PI / 4;

/** Standard deviation of the estimate 4 * hits / n when the hit probability is p = pi/4: 4 * sqrt(p (1 - p) / n). */
export function sdPi(n: number): number {
  return 4 * Math.sqrt((P_HIT * (1 - P_HIT)) / n);
}

/** The values of n at which the running estimate is drawn: every n up to 100, then about 3% steps, and always n itself. */
export function seriesIndices(n: number): number[] {
  const out: number[] = [];
  let k = 1;
  while (k <= n) {
    out.push(k);
    k = k < 100 ? k + 1 : Math.max(k + 1, Math.round(k * 1.03));
  }
  if (n > 0 && out[out.length - 1] !== n) out.push(n);
  return out;
}

/** The runs of darts: positions and the running count of hits, from a seeded generator. */
export class Darts {
  xs = new Float64Array(MAX_DARTS);
  ys = new Float64Array(MAX_DARTS);
  cum = new Int32Array(MAX_DARTS + 1); // cum[k] = number of hits among the first k darts
  n = 0;
  constructor(private rng: () => number) {}
  throw(k: number): number {
    const m = Math.min(k, MAX_DARTS - this.n);
    for (let i = 0; i < m; i++) {
      const x = this.rng();
      const y = this.rng();
      const j = this.n + i;
      this.xs[j] = x;
      this.ys[j] = y;
      this.cum[j + 1] = this.cum[j] + (x * x + y * y < 1 ? 1 : 0);
    }
    this.n += m;
    return m;
  }
  get hits(): number {
    return this.cum[this.n];
  }
  isHit(j: number): boolean {
    return this.xs[j] * this.xs[j] + this.ys[j] * this.ys[j] < 1;
  }
}
