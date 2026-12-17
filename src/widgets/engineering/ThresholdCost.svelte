<script lang="ts">
  // P12.1: choosing the alert threshold from the cost of each error.
  // Counts are Model 2's confusion table on the 4,000 validation orders of the made-up case, one per threshold (lifecycleData.json).
  // Cost per 1,000 orders = (alerts that were right + needless alerts) * 1 + missed late orders * r, with r chosen by the buttons.
  import D from './lifecycleData.json';
  import Slider from '../kit/Slider.svelte';

  const TS = Object.keys(D.v2.grid_val).map(Number).sort((a, b) => a - b);
  const N = 4000;
  const RATIOS = [2, 4, 8, 16];
  let r = $state(8);
  let t = $state(0.5);

  const key = (x: number) => String(Math.round(x * 100) / 100);
  const row = (x: number) => (D.v2.grid_val as Record<string, number[]>)[key(x)];
  const cost = (x: number, ratio: number) => { const [tp, fp, fn] = row(x); return (1000 * (tp + fp + ratio * fn)) / N; };
  const costs = $derived(TS.map((x) => cost(x, r)));
  const bestIdx = $derived(costs.indexOf(Math.min(...costs)));
  const best = $derived(TS[bestIdx]);
  const cur = $derived(row(t));
  const here = $derived(cost(t, r));
  const positives = $derived(row(TS[0])[0] + row(TS[0])[2]);
  const none = $derived((1000 * r * positives) / N);
  const f0 = (x: number) => Math.round(x).toLocaleString('en-US');

  const W = 326, H = 150, L = 38, Rr = 10, T0 = 10, B = 28;
  const yMax = $derived(Math.max(...costs, none, 1000) * 1.05);
  const X = (x: number) => L + ((x - TS[0]) / (TS[TS.length - 1] - TS[0])) * (W - L - Rr);
  const Y = (v: number) => H - B - (v / yMax) * (H - B - T0);
  const path = $derived(TS.map((x, i) => `${X(x).toFixed(1)},${Y(costs[i]).toFixed(1)}`).join(' '));
  const ticks = $derived([0, 500, 1000, 1500].filter((v) => v <= yMax));
</script>

<div class="widget tc" data-testid="tc-root" data-r={r} data-t={t} data-cost={here} data-best={best} data-best-cost={costs[bestIdx]} data-none={none}>
  <div class="widget-row" role="group" aria-label="Cost of a missed late order, in units of one alert">
    <span class="lbl">A missed late order costs</span>
    {#each RATIOS as v (v)}
      <button type="button" class="btn" class:active={r === v} aria-pressed={r === v} data-testid={`tc-r-${v}`} onclick={() => (r = v)}>{v}</button>
    {/each}
  </div>
  <Slider label="Alert when the score is at least" bind:value={t} min={TS[0]} max={TS[TS.length - 1]} step={0.05} digits={2} />

  <svg viewBox={`0 0 ${W} ${H}`} role="img" data-testid="tc-plot"
    aria-label={`Cost per 1,000 orders against the threshold. At threshold ${t.toFixed(2)} the cost is ${f0(here)}. The lowest cost, ${f0(costs[bestIdx])}, is at ${best.toFixed(2)}.`}>
    <rect class="frame" x={L} y={T0} width={W - L - Rr} height={H - B - T0} />
    {#each ticks as v (v)}
      <line class="grid" x1={L} x2={W - Rr} y1={Y(v)} y2={Y(v)} />
      <text class="tk" x={L - 4} y={Y(v) + 3} text-anchor="end">{f0(v)}</text>
    {/each}
    {#each [0.1, 0.3, 0.5, 0.7] as v (v)}<text class="tk" x={X(v)} y={H - B + 13} text-anchor="middle">{v.toFixed(1)}</text>{/each}
    <text class="tk" x={(L + W - Rr) / 2} y={H - 2} text-anchor="middle">threshold</text>
    <line class="none" x1={L} x2={W - Rr} y1={Y(none)} y2={Y(none)} />
    <text class="nonet" x={W - Rr - 2} y={Y(none) - 3} text-anchor="end">no alerts</text>
    <polyline class="curve" points={path} />
    <circle class="best" cx={X(best)} cy={Y(costs[bestIdx])} r="7" />
    <circle class="cur" cx={X(t)} cy={Y(here)} r="4.5" />
  </svg>

  <dl class="read" data-testid="tc-read">
    <dt>Alerts sent</dt><dd data-testid="tc-flagged">{f0((1000 * (cur[0] + cur[1])) / N)} per 1,000</dd>
    <dt>Late orders caught</dt><dd data-testid="tc-recall">{cur[0]} of {cur[0] + cur[2]}</dd>
    <dt>Cost per 1,000 orders</dt><dd data-testid="tc-cost"><strong>{f0(here)}</strong> (no alerts: {f0(none)}, alert on all: 1,000)</dd>
    <dt>Lowest cost</dt><dd data-testid="tc-best">{f0(costs[bestIdx])} at threshold {best.toFixed(2)}</dd>
  </dl>
</div>

<style>
  .lbl { flex-basis: 100%; font-size: 0.9rem; font-weight: 600; }
  svg { display: block; width: 100%; max-width: 360px; height: auto; margin: 0.3rem auto; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .frame { fill: none; stroke: var(--border-strong); }
  .grid { stroke: var(--border); stroke-dasharray: 3 3; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2.5; }
  .none { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 6 4; }
  .nonet { font-size: 10.5px; fill: var(--text-muted); }
  .best { fill: none; stroke: var(--text); stroke-width: 2.5; }
  .cur { fill: var(--c-second); stroke: var(--bg); stroke-width: 1.5; }
  .read { display: grid; grid-template-columns: max-content 1fr; gap: 0.2rem 0.7rem; margin: 0.3rem 0 0; font-size: 0.92rem; }
  .read dt { font-weight: 700; color: var(--text-muted); }
  .read dd { margin: 0; font-variant-numeric: tabular-nums; }
</style>
