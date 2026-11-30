<script lang="ts">
  // P1.D12: the same 60 made-up values drawn with different bin widths. Bars count the values in [edge, edge + width).
  import { fmt, niceTicks } from '../kit/math';
  import { HIST_DATA, HIST_HI, HIST_LO, HIST_WIDTHS, histCounts, histFacts, histStatus } from './descStats';

  let idx = $state(3); // width 5
  const wBin = $derived(HIST_WIDTHS[idx]);
  const counts = $derived(histCounts(HIST_DATA, wBin));
  const facts = $derived(histFacts(counts));
  const status = $derived(histStatus(wBin, facts, HIST_DATA.length));
  const ymax = $derived.by(() => {
    const ticks = niceTicks(0, facts.tallest * 1.05, 4);
    const top = ticks[ticks.length - 1];
    return top >= facts.tallest ? top : top + (ticks[1] - ticks[0]);
  });
  const yTicks = $derived(niceTicks(0, ymax, 4));
  const xTicks = $derived(niceTicks(HIST_LO, HIST_HI, 8));

  let w = $state(320);
  const H = 230;
  const pad = { top: 10, right: 12, bottom: 56, left: 36 };
  const x = (v: number) => pad.left + ((v - HIST_LO) / (HIST_HI - HIST_LO)) * (w - pad.left - pad.right);
  const y = (v: number) => H - pad.bottom - (v / ymax) * (H - pad.top - pad.bottom);
  const rugY = H - pad.bottom + 28;
  const chartLabel = $derived(
    `Histogram of 60 made-up values with bins of width ${wBin}: ${facts.bins} bars, tallest bar ${facts.tallest}.`,
  );
  const uid = Math.random().toString(36).slice(2, 8);
</script>

<div class="widget binw">
  <p class="widget-title">Histogram: the same 60 values, different bin widths</p>

  <div class="slider">
    <label for={`bw-${uid}`}><span>Bin width</span><output for={`bw-${uid}`} data-testid="width">{wBin}</output></label>
    <input id={`bw-${uid}`} type="range" min="0" max={HIST_WIDTHS.length - 1} step="1" bind:value={idx} aria-valuetext={`bin width ${wBin}, ${facts.bins} bars`} data-testid="slider" />
    <div class="ends"><span>narrow bins ({HIST_WIDTHS[0]})</span><span>wide bins ({HIST_WIDTHS[HIST_WIDTHS.length - 1]})</span></div>
  </div>

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <div class="chart" bind:clientWidth={w}>
    <svg viewBox={`0 0 ${w} ${H}`} width="100%" height={H} role="img" aria-label={chartLabel} data-testid="chart">
      <g class="grid">
        {#each yTicks as t (t)}<line x1={pad.left} x2={w - pad.right} y1={y(t)} y2={y(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={pad.left} x2={w - pad.right} y1={y(0)} y2={y(0)} />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={y(0)} />
        {#each yTicks as t (t)}<text x={pad.left - 6} y={y(t) + 4} text-anchor="end">{fmt(t, 0)}</text>{/each}
        {#each xTicks as t (t)}<text x={x(t)} y={y(0) + 17} text-anchor="middle">{fmt(t, 0)}</text>{/each}
        <text class="title" x={(pad.left + w - pad.right) / 2} y={H - 4} text-anchor="middle">value (made up)</text>
      </g>
      {#each counts as c, i}
        {#if c > 0}
          <rect class="bar" x={x(HIST_LO + i * wBin) + 0.5} y={y(c)} width={Math.max(0.5, x(HIST_LO + (i + 1) * wBin) - x(HIST_LO + i * wBin) - 1)} height={y(0) - y(c)} />
        {/if}
      {/each}
      <!-- rug: one tick per value, under the axis labels -->
      <g class="rug">
        {#each HIST_DATA as v}<line x1={x(v)} x2={x(v)} y1={rugY - 6} y2={rugY + 2} />{/each}
      </g>
    </svg>
  </div>
  <p class="legend"><span class="lg"><span class="sw bar-sw"></span>bar: number of values in the bin</span><span class="lg"><span class="sw tick-sw"></span>each value (rug)</span></p>

  <div class="readouts two" data-testid="readouts">
    <span>bin width = <b data-testid="rw">{wBin}</b></span>
    <span>bars = <b data-testid="bars">{facts.bins}</b></span>
    <span>tallest bar = <b data-testid="tallest">{facts.tallest}</b></span>
    <span>empty bars = <b data-testid="empty">{facts.empty}</b></span>
  </div>
  <p class="widget-hint">The bins start at 0, a value on an edge goes into the bin to its right, and the counts always add up to 60. Only the width of the bins changes between pictures.</p>
</div>

<style>
  .slider { display: grid; gap: 0.15rem; min-width: 0; margin: 0 0.25rem; }
  label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 600; color: var(--accent); }
  input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .ends { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.8rem; color: var(--text-muted); }
  .chart { width: 100%; margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .bar { fill: var(--c-value); opacity: 0.75; }
  .rug line { stroke: var(--text-muted); stroke-width: 1; opacity: 0.8; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; margin-right: 0.3rem; vertical-align: middle; }
  .bar-sw { width: 14px; height: 10px; background: var(--c-value); opacity: 0.75; }
  .tick-sw { width: 1px; height: 10px; background: var(--text-muted); }
  .readouts b { color: var(--c-value); }
</style>
