<script lang="ts">
  // P1.D13: 100 confidence intervals for an accuracy. Each row is one test set of n examples drawn from a model whose true accuracy is p;
  // the interval is phat +- 1.96 sqrt(phat (1 - phat) / n). Intervals that miss p are drawn thick with a diamond.
  // Seeded (mulberry32), nothing animates.
  import { fmt, niceTicks } from '../kit/math';
  import { CI_ROWS, coverageExact, drawIntervals } from './fooledModel';

  let { initialP = 0.8, initialN = 200 }: { initialP?: number; initialN?: number } = $props();

  const P_CHOICES = [0.5, 0.8, 0.95];
  const N_CHOICES = [20, 50, 200, 1000];
  let p = $state(initialP);
  let n = $state(initialN);
  let seed = $state(1);

  const rows = $derived(drawIntervals(seed, p, n));
  const hits = $derived(rows.filter((r) => r.covers).length);
  const misses = $derived(CI_ROWS - hits);
  const exact = $derived(coverageExact(p, n));
  const above1 = $derived(rows.filter((r) => r.hi > 1).length);
  const zeroWidth = $derived(rows.filter((r) => r.k === n).length);

  let w = $state(320);
  const rowH = 3.8;
  const pad = { top: 8, right: 12, bottom: 40, left: 12 };
  const HT = $derived(pad.top + CI_ROWS * rowH + pad.bottom);
  const se = $derived(Math.sqrt((p * (1 - p)) / n));
  const lo = $derived(p - 4.2 * se);
  const hi = $derived(Math.max(p + 4.2 * se, p <= 0.95 ? 1.02 : 1.0));
  const x = (v: number) => pad.left + ((Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo)) * (w - pad.left - pad.right);
  const xTicks = $derived(niceTicks(lo, hi, 5).filter((v) => v >= lo && v <= hi));
  const y = (i: number) => pad.top + i * rowH + rowH / 2;
  const uid = Math.random().toString(36).slice(2, 8);

  const status = $derived(
    `True accuracy ${fmt(p, 2)}, ${n} test examples: ${hits} of ${CI_ROWS} intervals cover it, ${misses} miss. In the long run the share that cover is ${fmt(100 * exact, 1)}%${exact >= 0.935 ? ', close to the 95% the recipe promises' : ', noticeably below the 95% the recipe promises, because the Gaussian approximation is poor here'}.`,
  );
  const chartLabel = $derived(
    `${CI_ROWS} confidence intervals for an accuracy with true value ${fmt(p, 2)}, from test sets of ${n} examples. ${hits} cover the true value and ${misses} do not; the missing ones are drawn thick with a diamond.`,
  );
  const newSeed = () => (seed = seed + 1);
</script>

<div class="widget cov">
  <p class="widget-title">One hundred confidence intervals</p>

  <p class="row-label" id={`p-${uid}`}>True accuracy of the model, p</p>
  <div class="chips" role="group" aria-labelledby={`p-${uid}`}>
    {#each P_CHOICES as c (c)}
      <button type="button" class="btn btn-small" aria-pressed={p === c} onclick={() => (p = c)}>{c}</button>
    {/each}
  </div>
  <p class="row-label" id={`n-${uid}`}>Test examples, n</p>
  <div class="chips" role="group" aria-labelledby={`n-${uid}`}>
    {#each N_CHOICES as c (c)}
      <button type="button" class="btn btn-small" aria-pressed={n === c} onclick={() => (n = c)}>{c}</button>
    {/each}
    <button type="button" class="btn btn-small" onclick={newSeed} data-testid="draw">Draw 100 new intervals</button>
  </div>

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <div class="chart" bind:clientWidth={w}>
    <svg viewBox={`0 0 ${w} ${HT}`} width="100%" height={HT} role="img" aria-label={chartLabel} data-testid="chart">
      <g class="axis">
        <line x1={pad.left} x2={w - pad.right} y1={HT - pad.bottom + 2} y2={HT - pad.bottom + 2} />
        {#each xTicks as t (t)}<text x={x(t)} y={HT - pad.bottom + 17} text-anchor="middle">{fmt(t, 2)}</text>{/each}
        <text class="title" x={w / 2} y={HT - 4} text-anchor="middle">measured accuracy (one test set per row)</text>
      </g>
      {#if hi > 1}<line class="one" x1={x(1)} x2={x(1)} y1={pad.top} y2={HT - pad.bottom + 2} />{/if}
      <line class="truth" x1={x(p)} x2={x(p)} y1={pad.top} y2={HT - pad.bottom + 2} />
      {#each rows as r, i}
        {#if r.covers}
          <line class="seg" x1={x(r.lo)} x2={x(r.hi)} y1={y(i)} y2={y(i)} />
          <circle class="dot" cx={x(r.phat)} cy={y(i)} r="1.4" />
        {:else}
          <line class="seg miss" x1={x(r.lo)} x2={x(r.hi)} y1={y(i)} y2={y(i)} />
          <path class="diamond" d={`M${x(r.phat)},${y(i) - 3.2} l3.2,3.2 l-3.2,3.2 l-3.2,-3.2 Z`} />
        {/if}
      {/each}
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw hit-sw"></span>interval covers p</span>
    <span class="lg"><span class="sw miss-sw"></span>◆ interval misses p</span>
    <span class="lg"><span class="sw truth-sw"></span>true accuracy p</span>
    {#if hi > 1}<span class="lg"><span class="sw one-sw"></span>accuracy 1, the largest possible</span>{/if}
  </p>

  <div class="readouts two" data-testid="readouts">
    <span>intervals that cover p = <b data-testid="hits">{hits}</b> of {CI_ROWS}</span>
    <span>intervals that miss p = <b data-testid="misses">{misses}</b></span>
    <span>long-run share that cover (exact) = <b data-testid="exact">{fmt(100 * exact, 1)}%</b></span>
    <span>intervals reaching above 1 = <b data-testid="above1">{above1}</b></span>
    <span class="full">test sets with every example right (a zero-width interval at 1) = <b data-testid="zero">{zeroWidth}</b></span>
  </div>
  <p class="widget-hint">Each row is a fresh test set of n independent examples. The exact long-run share adds up the binomial probabilities of the counts whose interval covers p. The count of 100 changes from one draw to the next; the exact share does not. Segments are cut at the edge of the picture.</p>
</div>

<style>
  .row-label { margin: 0.7rem 0.25rem 0; font-size: 0.9rem; font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.4rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .chart { width: 100%; margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); max-width: 100%; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .truth { stroke: var(--c-good); stroke-width: 1.75; }
  .one { stroke: var(--text-muted); stroke-width: 1.25; stroke-dasharray: 2 3; }
  .seg { stroke: var(--c-value); stroke-width: 1.5; opacity: 0.8; }
  .seg.miss { stroke: var(--c-bad); stroke-width: 2.6; opacity: 1; }
  .dot { fill: var(--c-value); }
  .diamond { fill: var(--c-bad); stroke: var(--bg); stroke-width: 0.8; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 14px; margin-right: 0.3rem; vertical-align: middle; }
  .hit-sw { height: 2px; background: var(--c-value); }
  .miss-sw { height: 3px; background: var(--c-bad); }
  .truth-sw { height: 2px; background: var(--c-good); }
  .one-sw { height: 0; border-top: 2px dotted var(--text-muted); }
  .readouts b { color: var(--c-value); }
</style>
