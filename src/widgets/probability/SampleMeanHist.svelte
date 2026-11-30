<script lang="ts">
  // P1.D8: the sample-mean histogram. Draw 2000 samples of n values from a chosen population, take the mean of each sample,
  // and show a histogram of the 2000 means with the Gaussian N(mu, sigma^2 / n) that the central limit theorem predicts.
  // The random numbers come from a seeded mulberry32 generator; "Draw again" picks a new random seed.
  import { fmt, niceTicks } from '../kit/math';
  import { M, POPS, SIZES, type PopKey, bars, moments, normalPdf, quantile, sampleMeans } from './sampleMeans';

  let { initialPop = 'exponential', initialN = 1 }: { initialPop?: PopKey; initialN?: number } = $props();

  let popKey = $state<PopKey>(initialPop);
  let n = $state(initialN);
  let zoom = $state(true);
  let seed = $state(Math.floor(Math.random() * 2 ** 32));

  const pop = $derived(POPS[popKey]);
  const cauchy = $derived(pop.mu === null);
  const means = $derived(sampleMeans(pop, n, seed));
  const stats = $derived(moments(means));
  const sorted = $derived(Float64Array.from(means).sort());
  const q1 = $derived(quantile(sorted, 0.25));
  const q3 = $derived(quantile(sorted, 0.75));

  const mu = $derived(pop.mu ?? 0);
  const se = $derived(pop.sigma === null ? NaN : pop.sigma / Math.sqrt(n)); // sigma / sqrt(n)
  const predSkew = $derived(pop.skew === null ? NaN : pop.skew / Math.sqrt(n));
  const win = $derived.by<[number, number]>(() => (cauchy || !zoom ? pop.fixed : [mu - 4 * se, mu + 4 * se]));
  const B = $derived(bars(means, n, pop.lattice, win[0], win[1]));
  // the 0.95 prediction is a poor guide when the means take very few values
  const coarse = $derived(n <= 2 || (pop.lattice && n < 10));
  const within = $derived.by(() => {
    if (cauchy) return NaN;
    let k = 0;
    for (let i = 0; i < means.length; i++) if (Math.abs(means[i] - mu) <= 1.96 * se) k++;
    return k / means.length;
  });

  // curve: the Gaussian N(mu, se^2) (or, for Cauchy, the density of one draw)
  const NP = 160;
  const curveXs = $derived(Array.from({ length: NP + 1 }, (_, i) => win[0] + ((win[1] - win[0]) * i) / NP));
  const curveYs = $derived(curveXs.map((x) => (cauchy ? pop.density!(x) : normalPdf(x, mu, se))));
  const ymax = $derived.by(() => {
    const v = Math.max(...B.density, ...curveYs) * 1.08;
    const ticks = niceTicks(0, v, 4);
    const top = ticks[ticks.length - 1];
    return top >= v ? top : top + (ticks[1] - ticks[0]);
  });
  const yTicks = $derived(niceTicks(0, ymax, 4));
  const xTicks = $derived(niceTicks(win[0], win[1], 5));

  let w = $state(320);
  const H = 230;
  const pad = { top: 10, right: 12, bottom: 44, left: 44 };
  const x = (v: number) => pad.left + ((v - win[0]) / (win[1] - win[0])) * (w - pad.left - pad.right);
  const y = (v: number) => H - pad.bottom - (v / ymax) * (H - pad.top - pad.bottom);
  const curvePath = $derived(curveXs.map((xv, i) => `${i ? 'L' : 'M'}${x(xv).toFixed(1)},${y(curveYs[i]).toFixed(1)}`).join(' '));
  const uid = Math.random().toString(36).slice(2, 8);

  const leanText = $derived.by(() => {
    if (cauchy || n === 1) return '';
    if (predSkew >= 0.4) return ` They still lean to the right (predicted skewness ${fmt(predSkew, 2)}), so the Gaussian is only a rough fit. Try a larger n.`;
    if (predSkew >= 0.15) return ` A slight lean to the right remains (predicted skewness ${fmt(predSkew, 2)}).`;
    if (n <= 2) return ' With so few values in each mean the shape is only roughly a bell.';
    if (pop.key === 'bimodal' && n <= 10) return ' The humps are averaged only partly: the histogram is still lumpy, with several small peaks, so the Gaussian is a rough fit.';
    if (pop.lattice && n < 10) return ' The means take only a few values, so the bars are coarse, and the Gaussian is a rough guide.';
    return ' The Gaussian fits well.';
  });
  const status = $derived.by(() => {
    if (cauchy) {
      return `Cauchy, n = ${n}: the means follow the same wide curve as a single draw, however large n is. The middle half of the 2000 means runs from ${fmt(q1, 2)} to ${fmt(q3, 2)}. There is no mean and no standard deviation, so no Gaussian is drawn.`;
    }
    const base = `${pop.name}, n = ${n}: the means centre near μ = ${fmt(mu, 3)} with spread σ/√n = ${fmt(se, 3)} (measured ${fmt(stats.sd, 3)}).`;
    if (n === 1) return `${base} Each “mean” is one draw, so the histogram is the population itself, and the curve is the Gaussian with the same μ and σ.`;
    return base + leanText;
  });
  const chartLabel = $derived(
    cauchy
      ? `Histogram of ${M} means of ${n} Cauchy draws, next to the density of one Cauchy draw. The middle half of the means runs from ${fmt(q1, 2)} to ${fmt(q3, 2)}.`
      : `Histogram of ${M} means of ${n} draws from the ${pop.name} population, next to the Gaussian with mean ${fmt(mu, 3)} and standard deviation ${fmt(se, 3)}.`,
  );

  function choosePop(k: PopKey) {
    popKey = k;
  }
  const again = () => (seed = Math.floor(Math.random() * 2 ** 32));
</script>

<div class="widget smh">
  <p class="widget-title">Sample-mean histogram</p>

  <p class="row-label" id={`pl-${uid}`}>Population (where each draw comes from)</p>
  <div class="chips" role="group" aria-labelledby={`pl-${uid}`}>
    {#each Object.values(POPS) as p}
      <button type="button" class="btn btn-small" aria-pressed={popKey === p.key} onclick={() => choosePop(p.key)}>{p.name}</button>
    {/each}
  </div>

  <p class="row-label" id={`nl-${uid}`}>Sample size n (draws in each mean)</p>
  <div class="chips" role="group" aria-labelledby={`nl-${uid}`}>
    {#each SIZES as k}
      <button type="button" class="btn btn-small" aria-pressed={n === k} onclick={() => (n = k)}>{k}</button>
    {/each}
  </div>

  <div class="chips">
    <button type="button" class="btn btn-small" onclick={again}>Draw {M} new means</button>
    {#if !cauchy}
      <button type="button" class="btn btn-small" aria-pressed={zoom} onclick={() => (zoom = !zoom)}>{zoom ? 'Axis: zoomed to the means' : 'Axis: fixed range'}</button>
    {/if}
  </div>

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <div class="chart" bind:clientWidth={w}>
    <svg viewBox={`0 0 ${w} ${H}`} width="100%" height={H} role="img" aria-label={chartLabel}>
      <defs>
        <clipPath id={`clip-${uid}`}><rect x={pad.left} y={pad.top} width={Math.max(0, w - pad.left - pad.right)} height={H - pad.top - pad.bottom} /></clipPath>
      </defs>
      <g class="grid">
        {#each yTicks as t (t)}<line x1={pad.left} x2={w - pad.right} y1={y(t)} y2={y(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={pad.left} x2={w - pad.right} y1={y(0)} y2={y(0)} />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={y(0)} />
        {#each yTicks as t (t)}<text x={pad.left - 6} y={y(t) + 4} text-anchor="end">{fmt(t, 2)}</text>{/each}
        {#each xTicks as t (t)}<text x={x(t)} y={H - pad.bottom + 19} text-anchor="middle">{fmt(t, 3)}</text>{/each}
        <text class="title" x={(pad.left + w - pad.right) / 2} y={H - 6} text-anchor="middle">mean of {n} draw{n === 1 ? '' : 's'}</text>
      </g>
      <g clip-path={`url(#clip-${uid})`}>
        {#each B.density as d, i}
          <rect class="bar" x={x(B.centers[i] - B.width / 2) + 0.5} y={y(d)} width={Math.max(0.5, x(B.centers[i] + B.width / 2) - x(B.centers[i] - B.width / 2) - 1)} height={Math.max(0, y(0) - y(d))} />
        {/each}
        {#if !cauchy}<line class="mu" x1={x(mu)} x2={x(mu)} y1={pad.top} y2={y(0)} />{/if}
        <path d={curvePath} class="curve" class:single={cauchy} />
      </g>
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw bar-sw"></span>histogram of {M} means</span>
    {#if cauchy}
      <span class="lg"><span class="sw curve-sw"></span>density of one Cauchy draw (no Gaussian exists here)</span>
    {:else}
      <span class="lg"><span class="sw curve-sw"></span>Gaussian N(μ, σ²/n)</span>
      <span class="lg"><span class="sw mu-sw"></span>μ</span>
    {/if}
  </p>
  {#if B.outside > 0}<p class="widget-hint" data-testid="outside">{B.outside} of the {M} means fall outside the axis and are not drawn.</p>{/if}

  <div class="readouts two" data-testid="readouts">
    {#if cauchy}
      <span class="full">middle half of the means: <b data-testid="q1">{fmt(q1, 2)}</b> to <b data-testid="q3">{fmt(q3, 2)}</b> (one draw: −1 to 1)</span>
      <span class="full">mean and sd of the means: not meaningful, because no μ or σ exists</span>
    {:else}
      <span>mean of the means = <b data-testid="mean">{fmt(stats.mean, 3)}</b></span>
      <span>μ = <b data-testid="mu">{fmt(mu, 3)}</b></span>
      <span>sd of the means = <b data-testid="sd">{fmt(stats.sd, 3)}</b></span>
      <span>σ/√n = <b data-testid="se">{fmt(se, 3)}</b></span>
      <span>share within μ ± 1.96σ/√n = <b data-testid="within">{fmt(within, 3)}</b></span>
      <span data-testid="pred">{#if coarse}Gaussian says 0.95, a poor guide here (few values){:else}Gaussian predicts about <b>0.95</b>{/if}</span>
      <span>skewness of the means = <b data-testid="skew">{fmt(stats.skew, 2)}</b></span>
      <span>predicted skewness γ/√n = <b data-testid="pskew">{fmt(predSkew, 2)}</b></span>
    {/if}
  </div>
  <p class="widget-hint">Each draw uses a seeded pseudo-random generator. The measured numbers change a little with every new draw, the predicted ones do not. Skewness measures lean: 0 is symmetric, positive leans right.</p>
</div>

<style>
  .row-label { margin: 0.7rem 0.25rem 0; font-size: 0.9rem; font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.4rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .chart { width: 100%; margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .bar { fill: var(--c-value); opacity: 0.7; }
  .curve { fill: none; stroke: var(--c-second); stroke-width: 2.5; stroke-linejoin: round; }
  .curve.single { stroke-dasharray: 6 4; stroke-width: 2; }
  .mu { stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 3 3; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-right: 0.3rem; vertical-align: middle; }
  .bar-sw { background: var(--c-value); opacity: 0.7; }
  .curve-sw { height: 3px; background: var(--c-second); }
  .mu-sw { height: 0; border-top: 2px dashed var(--c-neutral); }
  .readouts b { color: var(--c-value); }
</style>
