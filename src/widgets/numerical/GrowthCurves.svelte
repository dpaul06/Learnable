<script lang="ts">
  // P1.G4: growth curves n, n log2 n, n^2, n^3 and 2^n against the input size n, on a linear or a log10 y-axis.
  // The table under the chart doubles as the legend (colour, dash pattern and name) and lists the cost at n and the
  // factor by which it grows when n is multiplied by 2, 4 or 10. Nothing moves by itself, so there is nothing to
  // turn off in Lite Mode or for reduced motion.
  import Slider from '../kit/Slider.svelte';
  import { niceTicks } from '../kit/math';
  import { CURVES, log10Cost, nOf, ratioLog10, showLog10, sup, tickLabel, withCommas } from './growthCurvesFns';

  let p = $state(20); // slider position: n = 10^(p/10)
  let scale = $state<'linear' | 'log'>('linear');
  let m = $state(2); // "multiply n by"

  const n = $derived(nOf(p));

  // ---------------------------------------------------------------- plot geometry
  const padL = 46, padR = 14, padT = 10, padB = 40;
  let W = $state(360);
  const plotW = $derived(Math.min(W > 60 ? W : 360, 640));
  const H = $derived(Math.round(Math.min(360, Math.max(250, plotW * 0.74))));
  const bw = $derived(plotW - padL - padR);
  const bh = $derived(H - padT - padB);

  // Linear axis: from 0 to 2·n·log2(n), so that n and n log n fit and n², n³ and 2ⁿ leave the top.
  // Log axis: from 1 to 10^E, with E the exponent of n³ rounded up (2ⁿ usually leaves the top).
  const yMaxLin = $derived(2 * n * Math.log2(n));
  const E = $derived(Math.max(1, Math.ceil(3 * Math.log10(n) - 1e-9)));
  const x0 = 1;
  const sx = (x: number) => padL + ((x - x0) / Math.max(1e-9, n - x0)) * bw;
  const sy = (L: number) => {
    // L is log10 of the cost
    const f = scale === 'log' ? L / E : 10 ** Math.min(L - Math.log10(yMaxLin), 5);
    return padT + bh - Math.min(Math.max(f, -0.2), 40) * bh;
  };

  const N_PTS = 120;
  const paths = $derived(
    CURVES.map((c) => {
      let d = '';
      for (let i = 0; i <= N_PTS; i++) {
        const x = x0 + ((n - x0) * i) / N_PTS;
        d += `${i === 0 ? 'M' : 'L'}${sx(x).toFixed(1)} ${sy(log10Cost(c.key, x)).toFixed(1)}`;
      }
      return { ...c, d };
    }),
  );
  const ends = $derived(
    CURVES.map((c) => {
      const L = log10Cost(c.key, n);
      const inside = scale === 'log' ? L <= E + 1e-9 : L <= Math.log10(yMaxLin) + 1e-9;
      return { ...c, L, inside, y: sy(L) };
    }),
  );
  const offTop = $derived(ends.filter((e) => !e.inside).map((e) => e.name));

  const xt = $derived(niceTicks(x0, n, Math.max(3, Math.round(bw / 80))).filter((t) => t >= x0 && t <= n));
  const yTicksLin = $derived(niceTicks(0, yMaxLin, 4));
  const yTicksLog = $derived.by(() => {
    const step = Math.max(1, Math.ceil(E / 5));
    const out: number[] = [];
    for (let k = 0; k <= E; k += step) out.push(k);
    return out;
  });

  // ---------------------------------------------------------------- readouts
  const rows = $derived(
    CURVES.map((c) => ({
      ...c,
      value: showLog10(log10Cost(c.key, n)),
      ratio: showLog10(ratioLog10(c.key, n, m)),
    })),
  );
  const attn = $derived({ a: n, b: n * m, qa: withCommas(n * n), qb: withCommas(n * m * (n * m)), r: m * m });
  const status = $derived(
    offTop.length
      ? `At n = ${withCommas(n)}, ${offTop.join(", ")} ${offTop.length > 1 ? "leave" : "leaves"} the top of the chart (the ${offTop.length > 1 ? "curves keep" : "curve keeps"} rising above the frame).`
      : `At n = ${withCommas(n)} every curve fits inside the chart.`,
  );
  const chartLabel = $derived(
    `Growth curves for input sizes 1 to ${withCommas(n)} on a ${scale === 'log' ? 'logarithmic' : 'linear'} vertical axis. At n = ${withCommas(n)}: ` +
      CURVES.map((c) => `${c.plain} is ${showLog10(log10Cost(c.key, n))}`).join('; ') + '.',
  );

  function preset(nn: number, mm: number, sc: 'linear' | 'log') {
    p = Math.round(10 * Math.log10(nn));
    m = mm;
    scale = sc;
  }
</script>

<div class="widget gc-widget">
  <p class="widget-title">Five growth curves: how the cost of a job grows with its size n</p>
  <div class="widget-row" role="group" aria-label="Presets">
    <button type="button" class="btn btn-small" data-testid="gc-p10" onclick={() => preset(10, 2, 'linear')}>n = 10</button>
    <button type="button" class="btn btn-small" data-testid="gc-p1k" onclick={() => preset(1000, 2, 'log')}>n = 1,000</button>
    <button type="button" class="btn btn-small" data-testid="gc-p1m" onclick={() => preset(1000000, 2, 'log')}>n = 1,000,000</button>
    <button type="button" class="btn btn-small" data-testid="gc-attn" onclick={() => preset(1000, 4, 'log')}>Attention: 1,000 to 4,000 tokens</button>
  </div>

  <div class="gc-chart" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${plotW} ${H}`} width={plotW} height={H} role="img" aria-label={chartLabel} data-testid="gc-svg">
      <defs><clipPath id="gc-clip"><rect x={padL} y={padT} width={bw} height={bh} /></clipPath></defs>
      <rect class="frame" x={padL} y={padT} width={bw} height={bh} />
      <g class="axes">
        {#each xt as t (t)}
          <line class="grid" x1={sx(t)} x2={sx(t)} y1={padT} y2={padT + bh} />
          <text x={sx(t)} y={padT + bh + 16} text-anchor="middle">{tickLabel(t)}</text>
        {/each}
        {#if scale === 'linear'}
          {#each yTicksLin as t (t)}
            <line class="grid" x1={padL} x2={padL + bw} y1={sy(Math.log10(Math.max(t, 1e-9)))} y2={sy(Math.log10(Math.max(t, 1e-9)))} />
            <text x={padL - 5} y={sy(Math.log10(Math.max(t, 1e-9))) + 4} text-anchor="end">{tickLabel(t)}</text>
          {/each}
        {:else}
          {#each yTicksLog as k (k)}
            <line class="grid" x1={padL} x2={padL + bw} y1={sy(k)} y2={sy(k)} />
            <text x={padL - 5} y={sy(k) + 4} text-anchor="end">{k === 0 ? '1' : k === 1 ? '10' : `10${sup(k)}`}</text>
          {/each}
        {/if}
        <text class="axis-label" x={padL + bw} y={H - 4} text-anchor="end">input size n</text>
        <text class="axis-label" x={padL + 4} y={padT + 12}>cost{scale === 'log' ? ' (log scale)' : ''}</text>
      </g>
      <g clip-path="url(#gc-clip)">
        {#each paths as c (c.key)}
          <path class={`curve ${c.cls}`} d={c.d} stroke-dasharray={c.dash} data-testid={`gc-curve-${c.key}`} />
        {/each}
      </g>
      {#each ends as e (e.key)}
        {#if e.inside && e.y <= padT + bh + 1}
          <circle class={`dot ${e.cls}`} cx={padL + bw} cy={Math.max(e.y, padT)} r="4" />
        {/if}
      {/each}
    </svg>
  </div>

  <div class="widget-controls two">
    <Slider label="Input size n" bind:value={p} min={3} max={60} step={1} format={(v) => withCommas(nOf(v))} />
    <div class="gc-toggles">
      <div class="widget-row" role="group" aria-label="Vertical axis">
        <button type="button" class="btn btn-small" aria-pressed={scale === 'linear'} data-testid="gc-linear" onclick={() => (scale = 'linear')}>Linear axis</button>
        <button type="button" class="btn btn-small" aria-pressed={scale === 'log'} data-testid="gc-log" onclick={() => (scale = 'log')}>Log axis</button>
      </div>
      <div class="widget-row" role="group" aria-label="Multiply n by">
        <span class="note">Multiply n by</span>
        {#each [2, 4, 10] as k (k)}
          <button type="button" class="btn btn-small" aria-pressed={m === k} data-testid={`gc-m${k}`} onclick={() => (m = k)}>{k}</button>
        {/each}
      </div>
    </div>
  </div>

  <table class="gc-table" data-testid="gc-table">
    <caption class="sr-only">Cost at n = {withCommas(n)} and the factor by which it grows when n is multiplied by {m}</caption>
    <thead><tr><th scope="col">Curve</th><th scope="col">Cost at n = {withCommas(n)}</th><th scope="col">Cost grows ×, when n × {m}</th></tr></thead>
    <tbody>
      {#each rows as r (r.key)}
        <tr data-testid={`gc-row-${r.key}`}>
          <th scope="row">
            <svg class="swatch" width="20" height="10" viewBox="0 0 20 10" aria-hidden="true"><line class={`curve ${r.cls}`} x1="1" x2="19" y1="5" y2="5" stroke-dasharray={r.dash} /></svg>
            <span>{r.name}</span>
          </th>
          <td data-testid={`gc-val-${r.key}`}>{r.value}</td>
          <td data-testid={`gc-ratio-${r.key}`}>×{r.ratio}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="status" aria-live="polite" data-testid="gc-status">{status}</p>
  <p class="gc-attn" data-testid="gc-attn-text"><b>Attention preview.</b> A sequence of {withCommas(attn.a)} tokens has {attn.qa} token pairs (n²). With {withCommas(attn.b)} tokens there are {attn.qb} pairs: ×{attn.r}.</p>
  <p class="widget-hint">The chart ends at your n; dots mark where each curve ends when it is still inside the chart. Cost means a count of basic steps. The linear axis runs from 0 to 2·n·log₂ n, so the steeper curves leave the top quickly; the log axis gives each power of 10 the same height. 2ⁿ is computed from its logarithm, so it never overflows.</p>
</div>

<style>
  .gc-chart { max-width: 640px; margin: 0 auto; }
  svg { display: block; margin: 0 auto; max-width: 100%; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12px; }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .curve { fill: none; stroke-width: 2.6; stroke-linejoin: round; }
  .dot { fill: var(--bg-elev); stroke-width: 2.4; }
  .k-n { stroke: var(--c-value); }
  .k-nlogn { stroke: var(--c-good); }
  .k-n2 { stroke: var(--c-second); }
  .k-n3 { stroke: var(--text); }
  .k-2n { stroke: var(--c-bad); }
  .gc-toggles { display: grid; gap: 0.4rem; }
  .gc-toggles .widget-row { margin-top: 0; }
  .note { font-size: 0.88rem; color: var(--text-muted); }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .gc-table { width: 100%; border-collapse: collapse; margin-top: 0.8rem; font-size: 0.86rem; table-layout: fixed; }
  .gc-table th, .gc-table td { padding: 0.3rem 0.3rem; border-bottom: 1px solid var(--border); text-align: left; overflow-wrap: anywhere; vertical-align: middle; }
  .gc-table thead th { font-size: 0.78rem; color: var(--text-muted); font-weight: 600; vertical-align: bottom; }
  .gc-table th[scope='row'] { font-weight: 600; font-size: 0.82rem; }
  .gc-table th:nth-child(1) { width: 28%; }
  .gc-table th:nth-child(2) { width: 34%; }
  .gc-table th:nth-child(3) { width: 38%; }
  .gc-table td { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-size: 0.8rem; overflow-wrap: anywhere; }
  .swatch { display: inline-block; vertical-align: middle; margin-right: 0.2rem; width: 20px; }
  .gc-attn { margin: 0.6rem 0.25rem 0; font-size: 0.92rem; overflow-wrap: anywhere; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
