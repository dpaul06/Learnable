<script lang="ts">
  // P10.B7: one chart of recorded curves, failing run (red, dashed) and fixed run (green), shared by the gallery and the lab.
  import { finite, yRange, niceTicks, logTicks, pathFor, fmtNum, type Scenario } from './StabilityFns';

  let {
    scenario,
    metric = 'loss',
    showFix = true,
    steps,
    bin,
    height = 150,
    id = 'sc',
  }: { scenario: Scenario; metric?: 'loss' | 'diag' | 'gnorm'; showFix?: boolean; steps: number; bin: number; height?: number; id?: string } = $props();

  let cw = $state(320);
  const P = $derived({ l: metric === 'loss' ? 30 : 38, r: 8, t: 8, b: 36 });
  const useLog = $derived(metric === 'diag' ? scenario.diagLog : metric === 'gnorm');
  const pick = (r: Scenario['fail']) => (metric === 'loss' ? r.series.loss : metric === 'diag' ? r.series.diag : r.series.gnorm);
  const failV = $derived(pick(scenario.fail));
  const fixV = $derived(pick(scenario.fixed));
  const range = $derived(yRange(showFix ? [...failV, ...fixV] : failV, useLog));
  const n = $derived(failV.length);
  const sx = (i: number) => P.l + (i / Math.max(1, n - 1)) * (cw - P.l - P.r);
  const sy = $derived((v: number) => {
    const [lo, hi] = range;
    const f = useLog ? (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo)) : (v - lo) / (hi - lo);
    return P.t + (1 - Math.min(1, Math.max(0, f))) * (height - P.t - P.b);
  });
  const yt = $derived(useLog ? logTicks(range[0], range[1]) : niceTicks(range[0], range[1], 4));
  const xt = $derived(niceTicks(0, steps, 3));
  const label = $derived(metric === 'loss' ? 'loss' : metric === 'diag' ? scenario.diagLabel : 'gradient norm (largest in each bin)');
  const lastFinite = (v: (number | null)[]) => {
    for (let i = v.length - 1; i >= 0; i--) if (finite(v[i])) return i;
    return -1;
  };
  const failEnd = $derived(lastFinite(failV));
  const stopped = $derived(scenario.fail.stoppedAt !== null);
  const desc = $derived(
    `${label} against training step. ${stopped ? 'Failing run stops: the loss became NaN.' : `Failing run ends at ${fmtNum(scenario.fail.finalLoss)} loss.`}` +
      (showFix ? ` Fixed run ends at ${fmtNum(scenario.fixed.finalLoss)} loss.` : ''),
  );
</script>

<div class="chart" bind:clientWidth={cw}>
  <svg viewBox={`0 0 ${cw} ${height}`} width="100%" {height} role="img" aria-label={desc} data-testid={`${id}-svg`}>
    <g class="grid">
      {#each yt as v (v)}<line x1={P.l} x2={cw - P.r} y1={sy(v)} y2={sy(v)} />{/each}
    </g>
    <g class="axes">
      {#each yt as v (v)}<text x={P.l - 4} y={sy(v) + 4} text-anchor="end">{fmtNum(v)}</text>{/each}
      {#each xt as v (v)}<text x={P.l + (v / steps) * (cw - P.l - P.r)} y={height - 20} text-anchor={v === steps ? 'end' : 'middle'}>{v}</text>{/each}
      <text class="axis-label" x={(cw + P.l - P.r) / 2} y={height - 4} text-anchor="middle">training step</text>
    </g>
    <path class="fail" d={pathFor(failV, sx, sy)} data-testid={`${id}-fail`} />
    {#if showFix}<path class="fixed" d={pathFor(fixV, sx, sy)} data-testid={`${id}-fixed`} />{/if}
    {#if stopped && failEnd >= 0}
      <g class="stop" data-testid={`${id}-stop`}>
        <line x1={sx(failEnd)} x2={sx(failEnd)} y1={P.t} y2={height - P.b} />
        <text x={Math.min(sx(failEnd) + 4, cw - 40)} y={P.t + 11}>NaN</text>
      </g>
    {/if}
  </svg>
</div>

<style>
  .chart { width: 100%; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes text { fill: var(--text-muted); font-size: 11px; font-variant-numeric: tabular-nums; }
  .axes .axis-label { font-style: italic; }
  .fail { fill: none; stroke: var(--c-bad); stroke-width: 2; stroke-dasharray: 6 3; stroke-linejoin: round; }
  .fixed { fill: none; stroke: var(--c-good); stroke-width: 2.4; stroke-linejoin: round; }
  .stop line { stroke: var(--c-bad); stroke-width: 1.2; }
  .stop text { fill: var(--c-bad); font-size: 11px; font-weight: 700; }
</style>
