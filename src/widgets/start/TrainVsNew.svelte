<script lang="ts">
  // P0.2: a lower training loss is not always a better model. Fit curves of different flexibility to 6 training
  // points (pink dots) and compare the loss on the training points with the loss on 6 NEW points.
  import Plot from '../kit/Plot.svelte';
  import { fmt } from '../kit/math';

  const TRAIN: [number, number][] = [[0.5, 1.2], [1.5, 2.9], [2.5, 2.4], [3.5, 4.6], [4.5, 3.9], [5.5, 5.8]];
  const NEW: [number, number][] = [[1.0, 1.6], [2.0, 2.0], [3.0, 3.9], [4.0, 3.7], [5.0, 5.5], [5.8, 5.0]];
  const DEG = [
    { d: 1, name: 'Straight line', params: 2 },
    { d: 3, name: 'Gentle curve', params: 4 },
    { d: 5, name: 'Wiggly curve', params: 6 },
  ];
  let deg = $state(1);

  // Least-squares polynomial fit (normal equations, x rescaled for stability).
  function fit(d: number): (x: number) => number {
    const t = (x: number) => (x - 3) / 3;
    const m = d + 1;
    const A = Array.from({ length: m }, () => new Array(m + 1).fill(0));
    for (const [x, y] of TRAIN) {
      const u = t(x);
      for (let i = 0; i < m; i++) {
        for (let j = 0; j < m; j++) A[i][j] += u ** (i + j);
        A[i][m] += y * u ** i;
      }
    }
    for (let c = 0; c < m; c++) {
      let p = c;
      for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < m; r++) {
        if (r === c) continue;
        const f = A[r][c] / A[c][c];
        for (let k = c; k <= m; k++) A[r][k] -= f * A[c][k];
      }
    }
    const co = A.map((row, i) => row[m] / row[i]);
    return (x) => co.reduce((a, c, i) => a + c * t(x) ** i, 0);
  }
  const mse = (f: (x: number) => number, pts: [number, number][]) => pts.reduce((a, [x, y]) => a + (f(x) - y) ** 2, 0) / pts.length;

  const results = DEG.map((o) => { const f = fit(o.d); return { ...o, f, train: mse(f, TRAIN), fresh: mse(f, NEW) }; });
  const cur = $derived(results.find((r) => r.d === deg)!);
  const curve = $derived.by(() => {
    const out: [number, number][] = [];
    for (let i = 0; i <= 120; i++) { const x = (6 * i) / 120; out.push([x, cur.f(x)]); }
    return out;
  });
  const verdict = $derived(
    cur.d === 5
      ? 'The wiggly curve passes through every training point, so its training loss is about 0. But it swings wildly between them, and on the new points its loss is far larger. It memorised the quirks (noise) of these six examples.'
      : cur.d === 1
        ? 'The straight line misses every training point a little, yet it does about as well on new points as on the training points. It captures the trend, not the noise.'
        : 'The gentle curve fits the training points a little better than the line, but it is noticeably worse on the new points (about 0.53 against 0.29). Extra flexibility is already starting to chase noise.'
  );
</script>

<div class="widget">
  <div class="widget-row" role="radiogroup" aria-label="Model flexibility">
    {#each DEG as o (o.d)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={deg === o.d} class:active={deg === o.d} onclick={() => (deg = o.d)}>{o.name} ({o.params} numbers)</button>
    {/each}
  </div>

  <Plot x={[0, 6]} y={[0, 8]} aspect={0.7} minHeight={220} maxHeight={360} xLabel="x" yLabel="y"
    label={`${cur.name} fitted to 6 training points. Training loss ${fmt(cur.train, 2)}, loss on 6 new points ${fmt(cur.fresh, 2)}.`}>
    {#snippet children(s)}
      <polyline class="curve" points={curve.map(([x, y]) => `${s.sx(x)},${s.sy(Math.max(0, Math.min(8, y)))}`).join(' ')} />
      {#each TRAIN as [x, y], i (i)}
        <circle class="train" cx={s.sx(x)} cy={s.sy(y)} r="7" />
      {/each}
      {#each NEW as [x, y], i (i)}
        <rect class="fresh" x={s.sx(x) - 6} y={s.sy(y) - 6} width="12" height="12" />
      {/each}
    {/snippet}
  </Plot>
  <p class="widget-hint"><span class="c-second">Filled circles</span> are the training points the model learned from. <span class="c-good">Squares</span> are new points it never saw.</p>

  <div class="readouts two">
    <div class="c-second">loss on the training points: <b data-testid="train-loss">{fmt(cur.train, 2)}</b></div>
    <div class="c-good">loss on the new points: <b data-testid="new-loss">{fmt(cur.fresh, 2)}</b></div>
  </div>
  <p class="status" aria-live="polite">{verdict}</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linejoin: round; }
  .train { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .fresh { fill: var(--c-good); stroke: var(--bg-elev); stroke-width: 2; }
</style>
