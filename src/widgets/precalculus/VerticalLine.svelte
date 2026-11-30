<script lang="ts">
  // P1.A1: the vertical line test. Slide a vertical line across a curve and count crossings.
  import Plot from '../kit/Plot.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt, snap } from '../kit/math';
  import { curvePath } from './curve';

  type Shape = { id: string; name: string; eq: string; branches: ((x: number) => number)[] };
  const root = (v: number) => (v >= -1e-9 ? Math.sqrt(Math.max(0, v)) : NaN);
  const SHAPES: Shape[] = [
    { id: 'line', name: 'Line', eq: 'y = x/2 + 1', branches: [(x) => x / 2 + 1] },
    { id: 'parab', name: 'Parabola', eq: 'y = x²/3 − 2', branches: [(x) => (x * x) / 3 - 2] },
    { id: 'circle', name: 'Circle', eq: 'x² + y² = 9', branches: [(x) => root(9 - x * x), (x) => -root(9 - x * x)] },
    { id: 'side', name: 'Sideways parabola', eq: 'x = y²/2 − 3', branches: [(x) => root(2 * (x + 3)), (x) => -root(2 * (x + 3))] },
  ];

  let shapeId = $state('parab');
  let x0 = $state(1.5);
  const VIEW = 6;
  const shape = $derived(SHAPES.find((s) => s.id === shapeId)!);

  const hits = $derived.by(() => {
    const ys: number[] = [];
    for (const b of shape.branches) {
      const y = b(x0);
      if (Number.isFinite(y) && !ys.some((q) => Math.abs(q - y) < 1e-6)) ys.push(y);
    }
    return ys;
  });

  function keyMove(e: KeyboardEvent) {
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    x0 = clamp(+(x0 + dir * 0.5).toFixed(2), -5.5, 5.5);
  }
</script>

<div class="widget vline">
  <p class="widget-title">Vertical line test</p>
  <div class="tabs" role="group" aria-label="Choose a curve">
    {#each SHAPES as s (s.id)}
      <button type="button" class="btn btn-small" aria-pressed={shapeId === s.id} onclick={() => (shapeId = s.id)}>{s.name}</button>
    {/each}
  </div>
  <p class="formula">{shape.eq}</p>

  <div class="square">
    <Plot x={[-VIEW, VIEW]} y={[-VIEW, VIEW]} aspect={1} maxHeight={420} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The curve ${shape.eq} with a vertical line at x = ${fmt(x0)}. The line crosses the curve ${hits.length} time${hits.length === 1 ? '' : 's'}.`}>
      {#snippet children(s)}
        {#each shape.branches as b, i (i)}
          <path d={curvePath(b, -VIEW, VIEW, s.sx, s.sy, 480)} class="curve" />
        {/each}
        <line x1={s.sx(x0)} x2={s.sx(x0)} y1={s.box.top} y2={s.box.bottom} class="vl" />
        {#each hits as y (y)}
          <circle cx={s.sx(x0)} cy={s.sy(y)} r="6" fill="var(--c-grad)" stroke="var(--bg-elev)" stroke-width="2" />
        {/each}
        <g class="handle" tabindex="0" role="slider" aria-label="Vertical line position x"
          aria-valuemin={-5.5} aria-valuemax={5.5} aria-valuenow={x0} aria-valuetext={`x = ${fmt(x0)}, ${hits.length} crossings`}
          onkeydown={keyMove}
          {@attach draggable(() => s, (px) => { x0 = clamp(snap(px, 0.5), -5.5, 5.5); })}>
          <circle cx={s.sx(x0)} cy={s.sy(0)} r="22" fill="transparent" />
          <circle class="handle-ring" cx={s.sx(x0)} cy={s.sy(0)} r="8" fill="var(--bg-elev)" stroke="var(--c-second)" stroke-width="3" />
        </g>
      {/snippet}
    </Plot>
  </div>

  <p class={`status ${hits.length >= 2 ? 'bad' : hits.length === 1 ? 'good' : ''}`} aria-live="polite" data-testid="vl-status">
    {#if hits.length >= 2}
      At x = {fmt(x0)} the line crosses {hits.length} times (outputs {hits.map((h) => fmt(h)).join(' and ')}). One input with two outputs breaks the rule, so this curve is NOT the graph of a function.
    {:else if hits.length === 1}
      At x = {fmt(x0)} the line crosses once: one output, {fmt(hits[0])}. That is fine so far. A curve passes only if EVERY vertical line crosses at most once, so keep sliding.
    {:else}
      At x = {fmt(x0)} the line misses the curve: this x has no output, so it is outside the domain. That does not break the rule (zero outputs is allowed for an x outside the domain).
    {/if}
  </p>
  <p class="widget-hint">Drag the pink handle on the horizontal axis, or focus it and use the arrow keys.</p>
</div>

<style>
  .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.5rem; }
  .tabs button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .formula { font-family: var(--font-mono); font-weight: 700; margin: 0.2rem 0.25rem 0.5rem; }
  .square { max-width: 420px; margin: 0 auto; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; }
  .vl { stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 6 4; }
</style>
