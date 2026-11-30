<script lang="ts">
  // P1.D11: prior x likelihood -> posterior for a coin's heads probability theta.
  // Prior Beta(a, b); data k heads in N flips; posterior Beta(a + k, b + N - k).
  // The likelihood is drawn scaled to area 1 so that all three curves share one vertical axis.
  import { fmt, niceTicks } from '../kit/math';
  import Slider from '../kit/Slider.svelte';
  import { betaPdf, betaMode, betaMean, betaSd, mapEstimate, posteriorMean, posterior, scaledLikelihood, verdict } from './priorPosterior';

  let a = $state(2);
  let b = $state(2);
  let N = $state(10);
  let k = $state(8);

  const priors = [
    { name: 'Flat', a: 1, b: 1 },
    { name: 'Weak', a: 2, b: 2 },
    { name: 'Strong fair', a: 20, b: 20 },
    { name: 'Wrong, strong', a: 2, b: 20 },
  ];
  const datas = [
    { name: 'No data', k: 0, N: 0 },
    { name: '3 of 3', k: 3, N: 3 },
    { name: '8 of 10', k: 8, N: 10 },
    { name: '80 of 100', k: 80, N: 100 },
  ];
  function setN(v: number) {
    if (k > v) k = v;
  }

  const post = $derived(posterior(a, b, k, N));
  const mle = $derived(N > 0 ? k / N : null);
  const mapv = $derived(mapEstimate(a, b, k, N));
  const meanv = $derived(posteriorMean(a, b, k, N));
  const priorMode = $derived(betaMode(a, b));
  const v = $derived(verdict(a, b, k, N));

  // ---- chart
  let wC = $state(320);
  const H = 270;
  const pad = { top: 46, right: 14, bottom: 40, left: 38 };
  const M = 400;
  const thetas = Array.from({ length: M + 1 }, (_, i) => i / M);
  const curves = $derived({
    prior: thetas.map((t) => betaPdf(t, a, b)),
    like: thetas.map((t) => scaledLikelihood(t, k, N)),
    post: thetas.map((t) => betaPdf(t, post.A, post.B)),
  });
  const ymax = $derived(Math.max(1.2, ...curves.prior, ...curves.like, ...curves.post) * 1.06);
  const sx = (t: number) => pad.left + t * (wC - pad.left - pad.right);
  const sy = (d: number) => H - pad.bottom - (d / ymax) * (H - pad.top - pad.bottom);
  const path = (ys: number[]) => ys.map((d, i) => `${i ? 'L' : 'M'}${sx(thetas[i]).toFixed(1)},${sy(d).toFixed(1)}`).join('');
  const yTicks = $derived(niceTicks(0, ymax, 4));
  const xTicks = [0, 0.25, 0.5, 0.75, 1];
  const rowY = { mle: 10, map: 22, mean: 34 };

  const chartLabel = $derived(
    `Three curves over the heads probability from 0 to 1: the prior Beta(${a}, ${b}), the likelihood for ${k} heads in ${N} flips scaled to area 1, and the posterior Beta(${post.A}, ${post.B}). ` +
      `Markers: maximum likelihood ${mle === null ? 'not defined without data' : fmt(mle, 3)}, MAP ${mapv === null ? 'undefined' : fmt(mapv, 3)}, posterior mean ${fmt(meanv, 3)}.`,
  );
</script>

<div class="widget ppc">
  <p class="widget-title">Prior × likelihood → posterior for a coin</p>

  <div class="chips" role="group" aria-label="Prior presets">
    <span class="chip-label">Prior</span>
    {#each priors as p}
      <button type="button" class="btn btn-small" aria-pressed={a === p.a && b === p.b} onclick={() => { a = p.a; b = p.b; }}>{p.name} <span class="nowrap">Beta({p.a}, {p.b})</span></button>
    {/each}
  </div>
  <div class="widget-controls two">
    <Slider label="Prior parameter a (a − 1 imagined heads)" bind:value={a} min={1} max={40} step={1} digits={0} />
    <Slider label="Prior parameter b (b − 1 imagined tails)" bind:value={b} min={1} max={40} step={1} digits={0} />
  </div>

  <div class="chips" role="group" aria-label="Data presets">
    <span class="chip-label">Data</span>
    {#each datas as d}
      <button type="button" class="btn btn-small" aria-pressed={k === d.k && N === d.N} onclick={() => { N = d.N; k = d.k; }}>{d.name}</button>
    {/each}
  </div>
  <div class="widget-controls two">
    <Slider label="Flips N" bind:value={N} min={0} max={200} step={1} digits={0} oninput={setN} />
    <Slider label="Heads k" bind:value={k} min={0} max={N} step={1} digits={0} />
  </div>

  <div class="status {v.kind}" aria-live="polite" data-testid="status">{v.text}</div>

  <div class="chart" bind:clientWidth={wC}>
    <svg viewBox={`0 0 ${wC} ${H}`} width="100%" height={H} role="img" aria-label={chartLabel}>
      <g class="grid">
        {#each yTicks as t (t)}<line x1={pad.left} x2={wC - pad.right} y1={sy(t)} y2={sy(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={pad.left} x2={wC - pad.right} y1={sy(0)} y2={sy(0)} />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={sy(0)} />
        {#each yTicks as t (t)}<text x={pad.left - 6} y={sy(t) + 4} text-anchor="end">{fmt(t, 1)}</text>{/each}
        {#each xTicks as t}<text x={sx(t)} y={sy(0) + 15} text-anchor="middle">{fmt(t, 2)}</text>{/each}
        <text class="title" x={(pad.left + wC - pad.right) / 2} y={H - 6} text-anchor="middle">heads probability θ</text>
      </g>
      <path d={path(curves.prior)} class="c-prior" />
      <path d={path(curves.like)} class="c-like" />
      <path d={path(curves.post)} class="c-post" />
      {#if mle !== null}
        <line class="drop mle" x1={sx(mle)} x2={sx(mle)} y1={rowY.mle} y2={sy(0)} />
        <path class="mk mle" d={`M${sx(mle)},${rowY.mle - 6}L${sx(mle) + 6},${rowY.mle}L${sx(mle)},${rowY.mle + 6}L${sx(mle) - 6},${rowY.mle}Z`} />
      {/if}
      {#if mapv !== null}
        <line class="drop map" x1={sx(mapv)} x2={sx(mapv)} y1={rowY.map} y2={sy(0)} />
        <circle class="mk map" cx={sx(mapv)} cy={rowY.map} r="5.5" />
      {/if}
      <line class="drop mean" x1={sx(meanv)} x2={sx(meanv)} y1={rowY.mean} y2={sy(0)} />
      <rect class="mk mean" x={sx(meanv) - 5} y={rowY.mean - 5} width="10" height="10" />
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw prior-sw"></span>prior</span>
    <span class="lg"><span class="sw like-sw"></span>likelihood, scaled to area 1</span>
    <span class="lg"><span class="sw post-sw"></span>posterior</span>
  </p>
  <p class="legend">
    <span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><path class="mk mle" d="M6,0L12,6L6,12L0,6Z" /></svg>MLE <i>k</i>/<i>N</i></span>
    <span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><circle class="mk map" cx="6" cy="6" r="5" /></svg>MAP (posterior mode)</span>
    <span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><rect class="mk mean" x="1" y="1" width="10" height="10" /></svg>posterior mean</span>
  </p>

  <div class="readouts two" data-testid="readouts">
    <span>prior = Beta({a}, {b}), mode <b data-testid="prior-mode">{priorMode === null ? 'none (flat)' : fmt(priorMode, 4)}</b>, mean {fmt(betaMean(a, b), 4)}</span>
    <span>data: <b data-testid="data">{k} heads in {N}</b>, MLE <b data-testid="mle">{mle === null ? '—' : fmt(mle, 4)}</b></span>
    <span>posterior = <b data-testid="post">Beta({post.A}, {post.B})</b></span>
    <span>MAP = <b data-testid="map">{mapv === null ? 'undefined' : fmt(mapv, 4)}</b></span>
    <span>posterior mean = <b data-testid="mean">{fmt(meanv, 4)}</b></span>
    <span>posterior sd = <b data-testid="sd">{fmt(betaSd(post.A, post.B), 3)}</b></span>
  </div>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0.6rem 0.25rem 0; }
  .chip-label { font-size: 0.85rem; font-weight: 700; color: var(--text-muted); min-width: 2.6rem; }
  .nowrap { white-space: nowrap; }
  button[aria-pressed='true'] { background: var(--accent); color: var(--bg); border-color: var(--accent); }
  .chart { width: 100%; margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  svg.key { display: inline-block; width: 12px; height: 12px; vertical-align: -1px; margin-right: 0.3rem; overflow: visible; }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-weight: 600; font-size: 12px; }
  .c-prior { fill: none; stroke: var(--c-second); stroke-width: 2.2; }
  .c-like { fill: none; stroke: var(--c-value); stroke-width: 2.2; stroke-dasharray: 6 4; }
  .c-post { fill: none; stroke: var(--c-good); stroke-width: 3; }
  .drop { stroke-width: 1.4; stroke-dasharray: 3 3; opacity: 0.8; }
  .drop.mle { stroke: var(--c-value); }
  .drop.map { stroke: var(--c-good); }
  .drop.mean { stroke: var(--text); }
  .mk { stroke: var(--bg-elev); stroke-width: 1.5; }
  .mk.mle { fill: var(--c-value); }
  .mk.map { fill: var(--c-good); }
  .mk.mean { fill: var(--text); }
  .legend { margin: 0.25rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 16px; height: 0; margin-right: 0.3rem; vertical-align: middle; border-top: 3px solid; }
  .prior-sw { border-color: var(--c-second); }
  .like-sw { border-color: var(--c-value); border-top-style: dashed; }
  .post-sw { border-color: var(--c-good); border-top-width: 4px; }
  .readouts b { color: var(--c-value); }
</style>
