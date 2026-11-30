<script lang="ts">
  // P1.D9: inverse-CDF sampling for the exponential distribution with rate lambda. F(x) = 1 - exp(-lambda x), so
  // x = F^{-1}(u) = -ln(1 - u) / lambda. Move u along the vertical axis and read x off the curve; then draw many u at random
  // and see that the resulting x follow the exponential density.
  import { fmt, niceTicks } from '../kit/math';
  import Slider from '../kit/Slider.svelte';
  import { mulberry32 } from './dice';

  const MAX_SAMPLES = 10000;
  const BINS = 20;
  let lambda = $state(1);
  let u = $state(0.5);
  let n = $state(0);
  let xs: number[] = [];
  let rng = mulberry32(1 + Math.floor(Math.random() * 999998));

  const inv = (uu: number, lam: number) => -Math.log(1 - uu) / lam;
  const xAt = $derived(inv(u, lambda));
  const xmax = $derived(5 / lambda); // the plotted range: the exponential has only e^-5 = 0.7% of its mass beyond it
  const lastDots = $derived.by(() => {
    void n;
    return xs.slice(-30).map((x) => [x, 1 - Math.exp(-lambda * x)] as const);
  });
  const mean = $derived.by(() => {
    void n;
    return n ? xs.reduce((s, v) => s + v, 0) / n : 0;
  });
  const shareBelow = $derived.by(() => {
    void n;
    return n ? xs.filter((x) => x <= 1 / lambda).length / n : 0;
  });
  const beyond = $derived.by(() => {
    void n;
    return xs.filter((x) => x >= xmax).length;
  });
  const hist = $derived.by(() => {
    void n;
    const w = xmax / BINS;
    const c = new Array(BINS).fill(0);
    for (const x of xs) if (x < xmax) c[Math.floor(x / w)]++;
    return c.map((k) => (n ? k / (n * w) : 0));
  });

  const status = $derived(
    n === 0
      ? `With u = ${fmt(u, 2)} and rate λ = ${fmt(lambda, 1)}, the formula gives x = −ln(1 − ${fmt(u, 2)}) / ${fmt(lambda, 1)} = ${fmt(xAt, 3)}. Going back, F(${fmt(xAt, 3)}) = 1 − e^(−${fmt(lambda, 1)} × ${fmt(xAt, 3)}) = ${fmt(1 - Math.exp(-lambda * xAt), 2)}, which is u.`
      : `${n.toLocaleString('en-US')} random u values gave ${n.toLocaleString('en-US')} numbers x. Their average is ${fmt(mean, 3)} (the exponential's mean 1/λ is ${fmt(1 / lambda, 3)}) and ${fmt(100 * shareBelow, 1)}% of them are at most 1/λ (the exact share is ${fmt(100 * (1 - Math.exp(-1)), 1)}%).`,
  );

  function draw(k: number) {
    const m = Math.min(k, MAX_SAMPLES - n);
    for (let i = 0; i < m; i++) xs.push(inv(rng(), lambda));
    n = xs.length;
  }
  function clear() {
    xs = [];
    n = 0;
    rng = mulberry32(1 + Math.floor(Math.random() * 999998));
  }
  function setLambda(v: number) {
    lambda = v;
    clear(); // the stored x values belong to the old rate
  }

  // ---- charts
  let wC = $state(320);
  const H1 = 250;
  const H2 = 200;
  const pad = { top: 10, right: 12, bottom: 44, left: 40 };
  const sx = (x: number) => pad.left + (x / xmax) * (wC - pad.left - pad.right);
  const sy = (v: number) => H1 - pad.bottom - v * (H1 - pad.top - pad.bottom);
  const xTicks = $derived(niceTicks(0, xmax, 5));
  const cdfPath = $derived(
    Array.from({ length: 61 }, (_, i) => {
      const x = (i / 60) * xmax;
      return `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(1 - Math.exp(-lambda * x)).toFixed(1)}`;
    }).join(''),
  );
  const ymax2 = $derived(Math.max(lambda, ...hist) * 1.1);
  const sy2 = (v: number) => H2 - pad.bottom - (v / ymax2) * (H2 - pad.top - pad.bottom);
  const yTicks2 = $derived(niceTicks(0, ymax2, 4));
  const densPath = $derived(
    Array.from({ length: 61 }, (_, i) => {
      const x = (i / 60) * xmax;
      return `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy2(lambda * Math.exp(-lambda * x)).toFixed(1)}`;
    }).join(''),
  );
  const binW = $derived(((wC - pad.left - pad.right) / BINS) * 0.9);

  const cdfLabel = $derived(`Graph of the exponential CDF with rate ${fmt(lambda, 1)}. A horizontal line at height u = ${fmt(u, 2)} meets the curve at x = ${fmt(xAt, 3)}.`);
  const histLabel = $derived(`Histogram of ${n} numbers made by the formula, next to the exponential density curve.`);
</script>

<div class="widget icdf">
  <p class="widget-title">Inverse-CDF sampling: the exponential</p>
  <div class="widget-controls">
    <Slider label="Uniform number u" bind:value={u} min={0.01} max={0.99} step={0.01} digits={2} />
    <Slider label="Rate λ" bind:value={lambda} min={0.5} max={3} step={0.5} digits={1} oninput={setLambda} />
  </div>
  <div class="chips" role="group" aria-label="Draw random numbers">
    {#each [10, 1000] as k}
      <button type="button" class="btn btn-small" disabled={n >= MAX_SAMPLES} aria-label={`Draw ${k} random numbers`} onclick={() => draw(k)}>Draw {k.toLocaleString('en-US')}</button>
    {/each}
    <button type="button" class="btn btn-small" onclick={clear}>Clear</button>
  </div>

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <p class="chart-title">The CDF <i>F</i>(<i>x</i>) and its inverse</p>
  <div class="chart" bind:clientWidth={wC}>
    <svg viewBox={`0 0 ${wC} ${H1}`} width="100%" height={H1} role="img" aria-label={cdfLabel}>
      <g class="grid">
        {#each [0, 0.25, 0.5, 0.75, 1] as t}<line x1={pad.left} x2={wC - pad.right} y1={sy(t)} y2={sy(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={pad.left} x2={wC - pad.right} y1={sy(0)} y2={sy(0)} />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={sy(0)} />
        {#each [0, 0.25, 0.5, 0.75, 1] as t}<text x={pad.left - 6} y={sy(t) + 4} text-anchor="end">{fmt(t, 2)}</text>{/each}
        {#each xTicks as t}<text x={sx(t)} y={sy(0) + 15} text-anchor="middle">{fmt(t, 1)}</text>{/each}
        <text class="title" x={(pad.left + wC - pad.right) / 2} y={H1 - 6} text-anchor="middle">x</text>
      </g>
      <path d={cdfPath} class="cdf" />
      {#each lastDots as [x, v]}<circle cx={sx(x)} cy={sy(v)} r="2.6" class="sdot" />{/each}
      <line class="guide" x1={pad.left} x2={sx(xAt)} y1={sy(u)} y2={sy(u)} />
      <line class="guide" x1={sx(xAt)} x2={sx(xAt)} y1={sy(u)} y2={sy(0)} />
      <circle cx={pad.left} cy={sy(u)} r="4.5" class="udot" />
      <rect x={sx(xAt) - 4.5} y={sy(0) - 4.5} width="9" height="9" class="xdot" />
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="4" class="udot" /></svg>the chosen <i>u</i> on the vertical axis</span>
    <span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="2" width="8" height="8" class="xdot" /></svg>its <i>x</i> on the horizontal axis</span>
    {#if n > 0}<span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="3" class="sdot" /></svg>the latest {Math.min(n, 30)} drawn points (<i>x</i>, <i>F</i>(<i>x</i>))</span>{/if}
  </p>

  <p class="chart-title">The drawn numbers against the exponential density</p>
  <div class="chart">
    <svg viewBox={`0 0 ${wC} ${H2}`} width="100%" height={H2} role="img" aria-label={histLabel}>
      <g class="grid">
        {#each yTicks2 as t (t)}<line x1={pad.left} x2={wC - pad.right} y1={sy2(t)} y2={sy2(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={pad.left} x2={wC - pad.right} y1={sy2(0)} y2={sy2(0)} />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={sy2(0)} />
        {#each yTicks2 as t (t)}<text x={pad.left - 6} y={sy2(t) + 4} text-anchor="end">{fmt(t, 1)}</text>{/each}
        {#each xTicks as t}<text x={sx(t)} y={sy2(0) + 15} text-anchor="middle">{fmt(t, 1)}</text>{/each}
        <text class="title" x={(pad.left + wC - pad.right) / 2} y={H2 - 6} text-anchor="middle">x</text>
      </g>
      {#each hist as h, i}
        <rect x={pad.left + (i + 0.5) * ((wC - pad.left - pad.right) / BINS) - binW / 2} y={sy2(h)} width={binW} height={Math.max(0, sy2(0) - sy2(h))} class="bar" />
      {/each}
      <path d={densPath} class="dens" />
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw bar-sw"></span>share of the drawn numbers per unit of <i>x</i></span>
    <span class="lg"><span class="sw dens-sw"></span>density λ e<sup>−λx</sup></span>
  </p>
  {#if beyond > 0}<p class="widget-hint">{beyond} of the {n} numbers are beyond the plotted range (x at least 5/λ = {fmt(xmax, 1)}). They count in the average but have no bar.</p>{/if}

  <div class="readouts two" data-testid="readouts">
    <span><i>u</i> = <b data-testid="u">{fmt(u, 2)}</b></span>
    <span><i>x</i> = −ln(1 − <i>u</i>)/λ = <b data-testid="x">{fmt(xAt, 3)}</b></span>
    <span>numbers drawn = <b data-testid="n">{n}</b></span>
    <span>their average = <b data-testid="mean">{n ? fmt(mean, 3) : '—'}</b> (1/λ = {fmt(1 / lambda, 3)})</span>
  </div>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0.5rem 0.25rem 0; }
  .chart-title { margin: 1rem 0.25rem 0.1rem; font-weight: 600; font-size: 0.9rem; }
  .chart { width: 100%; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  svg.key { display: inline-block; width: 12px; height: 12px; vertical-align: -1px; margin-right: 0.3rem; }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .cdf { fill: none; stroke: var(--c-value); stroke-width: 2.2; }
  .guide { stroke: var(--c-second); stroke-width: 1.8; stroke-dasharray: 5 4; }
  .udot { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .xdot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .sdot { fill: var(--c-value); opacity: 0.5; }
  .bar { fill: var(--c-value); opacity: 0.55; }
  .dens { fill: none; stroke: var(--c-second); stroke-width: 2.2; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-right: 0.3rem; vertical-align: middle; }
  .bar-sw { background: var(--c-value); opacity: 0.8; }
  .dens-sw { height: 3px; background: var(--c-second); }
  .readouts b { color: var(--c-value); }
</style>
