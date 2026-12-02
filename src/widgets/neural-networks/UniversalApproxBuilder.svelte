<script lang="ts">
  // P4.11 signature widget: pick a target curve, choose the number of hidden ReLU units, and see the network's piecewise-linear
  // curve (blue, solid) against the target (dashed). Mode "connect the dots" sets the output weights so the network passes through
  // the target at the knots; mode "least squares" keeps the same knots and fits the output weights to the grid. Optional faint hats.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { TARGETS, targetById, knotValues, errors, evalPL, gridX, GRID, type TargetId, type Mode } from './universalFns';

  let target = $state<TargetId>('sine');
  let n = $state(4);
  let mode = $state<Mode>('interp');
  let hats = $state(false);

  const tg = $derived(targetById(target));
  const v = $derived(knotValues(tg.f, n, mode));
  const err = $derived(errors(tg.f, v));
  const yr = $derived.by(() => {
    let lo = 0, hi = 0;
    for (let j = 0; j < GRID; j += 4) { const y = tg.f(gridX(j)); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    const r = hi - lo;
    return [lo - 0.12 * r, hi + 0.12 * r] as [number, number];
  });

  function curve(f: (x: number) => number) {
    return (sx: (x: number) => number, sy: (y: number) => number) => {
      let d = '';
      for (let j = 0; j < GRID; j += 4) d += `${j ? 'L' : 'M'}${sx(gridX(j)).toFixed(1)} ${sy(f(gridX(j))).toFixed(1)}`;
      return d + `L${sx(1).toFixed(1)} ${sy(f(1)).toFixed(1)}`;
    };
  }
  function netPath(sx: (x: number) => number, sy: (y: number) => number) {
    return v.map((y, i) => `${i ? 'L' : 'M'}${sx(i / n).toFixed(1)} ${sy(y).toFixed(1)}`).join('');
  }
  function hatPath(i: number, sx: (x: number) => number, sy: (y: number) => number) {
    const x0 = Math.max(0, (i - 1) / n), x2 = Math.min(1, (i + 1) / n);
    return `M${sx(x0)} ${sy(0)}L${sx(i / n)} ${sy(v[i])}L${sx(x2)} ${sy(0)}`;
  }
  const midErr = $derived(Math.abs(evalPL(v, 0.5) - tg.f(0.5)));
</script>

<div class="widget ua" data-testid="ua-root" data-target={target} data-n={n} data-mode={mode} data-max={err.max} data-mean={err.mean} data-values={JSON.stringify(v)}>
  <div class="widget-row" role="group" aria-label="Target curve">
    {#each TARGETS as t (t.id)}
      <button type="button" class="btn btn-small" class:active={target === t.id} aria-pressed={target === t.id} data-testid={`ua-target-${t.id}`} onclick={() => (target = t.id)}>{t.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="How the output weights are chosen">
    <button type="button" class="btn btn-small" class:active={mode === 'interp'} aria-pressed={mode === 'interp'} data-testid="ua-mode-interp" onclick={() => (mode = 'interp')}>Connect the dots</button>
    <button type="button" class="btn btn-small" class:active={mode === 'ls'} aria-pressed={mode === 'ls'} data-testid="ua-mode-ls" onclick={() => (mode = 'ls')}>Least squares</button>
    <button type="button" class="btn btn-small" class:active={hats} aria-pressed={hats} data-testid="ua-hats" onclick={() => (hats = !hats)}>Show hats</button>
  </div>

  <Plot x={[0, 1]} y={yr} aspect={0.7} minHeight={230} xLabel="x" label={`Target ${tg.formula} on 0 to 1 (dashed) and the network with ${n} hidden ReLU units (solid blue). Maximum error ${fmt(err.max, 4)}, mean error ${fmt(err.mean, 4)}.`} axesAtZero={true}>
    {#snippet children(s)}
      {#if hats}
        {#each v as _, i (i)}
          <path class="hat" d={hatPath(i, s.sx, s.sy)} />
        {/each}
      {/if}
      <path class="tgt" d={curve(tg.f)(s.sx, s.sy)} />
      <path class="net" d={netPath(s.sx, s.sy)} />
      {#if n <= 16}
        {#each v as y, i (i)}
          <circle class="knot" cx={s.sx(i / n)} cy={s.sy(y)} r="3.5" />
        {/each}
      {/if}
    {/snippet}
  </Plot>

  <Slider label="Hidden ReLU units (= straight pieces)" value={n} min={1} max={32} step={1} digits={0} oninput={(x) => (n = x)} />

  <ul class="legend" aria-label="Readouts">
    <li><svg width="46" height="12" aria-hidden="true"><line class="tgt" x1="2" x2="44" y1="6" y2="6" /></svg><span>Target (dashed): {tg.formula}</span></li>
    <li><svg width="46" height="12" aria-hidden="true"><line class="net" x1="2" x2="44" y1="6" y2="6" /><circle class="knot" cx="23" cy="6" r="3.5" /></svg><span>Network, {n} {n === 1 ? 'unit' : 'units'} (solid, circles at the knots when 16 or fewer)</span></li>
    {#if hats}<li><svg width="46" height="12" aria-hidden="true"><path class="hat" d="M2 11L23 2L44 11" /></svg><span>The {n + 1} hats, each scaled to the height of the network at its knot</span></li>{/if}
  </ul>
  <p class="read">
    <span>Largest error: <b data-testid="ua-max">{fmt(err.max, 4)}</b></span>
    <span>Mean error: <b data-testid="ua-mean">{fmt(err.mean, 4)}</b></span>
    <span>Error at x = 0.5: <b>{fmt(midErr, 4)}</b></span>
  </p>
  <p class="widget-hint">The knots are the equally spaced points {'0, 1/' + n + ', …, 1'}. {mode === 'interp' ? 'Connect the dots sets the output weights so the network passes exactly through the target at every knot.' : 'Least squares keeps the same knots and the same hidden units and fits only the output weights, to make the average squared error on 801 points as small as possible. That often lowers the average error, but it minimises squared error only, so neither the mean nor the largest error is guaranteed to drop.'} Errors are measured on 801 equally spaced points. The steep and bumpy curves are made up.</p>
</div>

<style>
  .ua { --fc: var(--c-value); }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .net { fill: none; stroke: var(--fc); stroke-width: 2.8; }
  .tgt { fill: none; stroke: var(--text); stroke-width: 2; stroke-dasharray: 7 4; }
  .hat { fill: none; stroke: var(--fc); stroke-width: 1.2; opacity: 0.45; }
  .knot { fill: var(--bg-elev); stroke: var(--fc); stroke-width: 2; }
  .legend { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.3rem; font-size: 0.9rem; }
  .legend li { display: flex; gap: 0.5rem; align-items: center; }
  .legend svg { flex: none; }
  .read { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; margin: 0.5rem 0 0; font-variant-numeric: tabular-nums; }
  .read b { color: var(--c-value); }
</style>
