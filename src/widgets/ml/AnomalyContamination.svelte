<script lang="ts">
  // P3.C5 signature widget: a contamination slider. Made-up 2-D data (192 normal points in two clouds and 8 planted
  // anomalies). Three scores (Mahalanobis, k-NN distance, isolation forest) are computed in the browser; the slider
  // decides what share of the 200 points is flagged, which sets the threshold. The map shades every cell by how
  // unusual a point there would be (the share of the 200 scores that are lower).
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { DATA_X, DATA_Y, GRID } from './anomalyData';
  import { dataScores, gridScores, flagTop, K, type Method } from './anomalyFns';

  let method = $state<Method>('maha');
  let c = $state(4);

  const names: Record<Method, string> = { maha: 'Gaussian (Mahalanobis)', knn: 'k-NN distance', iso: 'Isolation forest' };
  const dScores = $derived(dataScores(method));
  const gScores = $derived(gridScores(method));
  const sorted = $derived([...dScores].sort((a, b) => a - b));
  const flags = $derived(flagTop(dScores, c / 100));
  const planted = DATA_Y.reduce((a, b) => a + b, 0);

  const LEVELS = 5;
  // Level of a cell: how many of the 200 data scores are below it, in five bands.
  const levelOf = (s: number) => {
    let lo = 0, hi = sorted.length;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (sorted[m] < s) lo = m + 1; else hi = m;
    }
    const frac = lo / sorted.length;
    return frac < 0.5 ? 0 : frac < 0.8 ? 1 : frac < 0.9 ? 2 : frac < 0.95 ? 3 : 4;
  };
  const { nx, ny, x0, dx, y0, dy } = GRID;
  const levels = $derived(Uint8Array.from(gScores, levelOf));
  const above = $derived(Uint8Array.from(gScores, (s) => (s >= flags.threshold ? 1 : 0)));

  // One path per level (runs of equal level merged), so neighbouring rectangles never blend twice.
  const shade = $derived.by(() => {
    const per: { x: number; y: number; w: number }[][] = Array.from({ length: LEVELS }, () => []);
    for (let j = 0; j < ny; j++) {
      let i = 0;
      while (i < nx) {
        const lv = levels[j * nx + i];
        let e = i + 1;
        while (e < nx && levels[j * nx + e] === lv) e += 1;
        per[lv].push({ x: x0 + dx * i, y: y0 + dy * j, w: dx * (e - i) });
        i = e;
      }
    }
    return per;
  });
  const alpha = [0.04, 0.12, 0.22, 0.34, 0.5];
  type S = { sx: (v: number) => number; sy: (v: number) => number };
  const rects = (list: { x: number; y: number; w: number }[], s: S) =>
    list
      .map((r) => {
        const x1 = s.sx(r.x), x2 = s.sx(r.x + r.w), y2 = s.sy(r.y), y1 = s.sy(r.y + dy);
        return `M${x1.toFixed(2)} ${y1.toFixed(2)}H${(x2 + 0.5).toFixed(2)}V${(y2 + 0.5).toFixed(2)}H${x1.toFixed(2)}Z`;
      })
      .join('');
  // Outline of the alarm region: every cell edge with "flagged" on one side and "not flagged" on the other.
  const outline = (s: S) => {
    const seg: string[] = [];
    const a = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= ny ? 0 : above[j * nx + i]);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const v = a(i, j);
        const X1 = s.sx(x0 + dx * i), X2 = s.sx(x0 + dx * (i + 1)), Y1 = s.sy(y0 + dy * j), Y2 = s.sy(y0 + dy * (j + 1));
        if (v !== a(i + 1, j)) seg.push(`M${X2.toFixed(1)} ${Y1.toFixed(1)}V${Y2.toFixed(1)}`);
        if (v !== a(i, j + 1)) seg.push(`M${X1.toFixed(1)} ${Y2.toFixed(1)}H${X2.toFixed(1)}`);
      }
    return seg.join('');
  };

  const xDom: [number, number] = [x0, x0 + dx * nx];
  const yDom: [number, number] = [y0, y0 + dy * ny];
  const tri = (cx: number, cy: number, r: number) => `${cx},${cy - r} ${cx - 0.9 * r},${cy + 0.7 * r} ${cx + 0.9 * r},${cy + 0.7 * r}`;
  const dia = (cx: number, cy: number, r: number) => `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`;
  const pc = (v: number) => `${Math.round(100 * v)}%`;
  const num = (v: number) => (Number.isFinite(v) ? String(Number(v.toPrecision(3))) : 'n/a');
  const scoreName = $derived(method === 'maha' ? 'squared Mahalanobis distance' : method === 'knn' ? `distance to the ${K}th nearest other point` : 'isolation score s');

  const status = $derived(
    `${names[method]} with ${c}% flagged: ${flags.n} points flagged, ${flags.caught} of ${planted} planted anomalies caught, ${flags.normalFlagged} normal points flagged. Alarm threshold: ${scoreName} at least ${num(flags.threshold)}.`
  );
</script>

<div class="widget" data-testid="ac-root" data-scores={dScores.map((v) => v.toFixed(6)).join(',')}>
  <div class="widget-row" role="radiogroup" aria-label="Scoring method">
    {#each Object.keys(names) as m (m)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={method === m} class:active={method === m} data-testid={`ac-${m}`} onclick={() => (method = m as Method)}>{names[m as Method]}</button>
    {/each}
  </div>

  <Plot x={xDom} y={yDom} aspect={ny / nx} minHeight={230} maxHeight={440} grid={false} xLabel="feature 1" yLabel="feature 2"
    pad={{ top: 12, right: 12, bottom: 30, left: 34 }}
    label={`Scatter plot of 200 points, 8 of them planted anomalies, shaded by the ${names[method]} score. ${flags.n} points flagged, ${flags.caught} of the planted anomalies among them.`}>
    {#snippet children(s)}
      <g>
        {#each shade as list, lv (lv)}
          <path d={rects(list, s)} class="shade" fill-opacity={alpha[lv]} />
        {/each}
        <path d={outline(s)} class="edge" />
      </g>
      {#each DATA_X as [x, y], i (i)}
        {#if DATA_Y[i] === 0}
          <circle class="n0" cx={s.sx(x)} cy={s.sy(y)} r="3.4" />
        {:else}
          <polygon class="n1" points={tri(s.sx(x), s.sy(y), 5.4)} />
        {/if}
        {#if flags.flagged[i]}
          <polygon class="flag" points={dia(s.sx(x), s.sy(y), 8)} />
        {/if}
      {/each}
    {/snippet}
  </Plot>
  <p class="widget-hint">
    <span class="c-value">● normal</span> (made up), <span class="c-second">▲ planted anomaly</span>, <span class="key">◇ flagged</span>. Stronger background shade = a point there would be more unusual than more of the 200 points. The line is the alarm threshold.
  </p>

  <div class="widget-controls">
    <Slider label="Contamination (share flagged)" bind:value={c} min={0.5} max={20} step={0.5} digits={1} format={(v) => `${v}%`} />
  </div>

  <div class="readouts two">
    <div>flagged: <b data-testid="ac-n">{flags.n}</b> of {DATA_X.length}</div>
    <div>planted caught: <b data-testid="ac-caught">{flags.caught}</b> of {planted}</div>
    <div>normal flagged: <b data-testid="ac-normal">{flags.normalFlagged}</b></div>
    <div>precision: <b data-testid="ac-prec">{pc(flags.precision)}</b> · recall: <b data-testid="ac-rec">{pc(flags.recall)}</b></div>
  </div>
  <p class="status" data-testid="ac-status" aria-live="polite">{status}</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .shade { fill: var(--text-muted); }
  .edge { fill: none; stroke: var(--text); stroke-width: 1.6; stroke-linecap: square; }
  .n0 { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; }
  .n1 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1; stroke-linejoin: round; }
  .flag { fill: none; stroke: var(--text); stroke-width: 2; stroke-linejoin: round; }
  .key { font-weight: 700; color: var(--text); }
</style>
