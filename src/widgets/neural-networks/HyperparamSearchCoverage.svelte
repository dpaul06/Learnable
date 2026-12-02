<script lang="ts">
  // P4.23: grid search against random search (or coarse-to-fine) on a made-up accuracy map over two hyperparameters.
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import {
    BUDGETS, REPS, ACC_LO, ACC_HI, US, VS, objective, gridPoints, randomPoints, coarseFinePoints, bestOf, repeatStats, distinct,
    type MapKind, type Pt,
  } from './hyperparamSearchFns';

  let kind = $state<MapKind>('one');
  let method = $state<'random' | 'cf'>('random');
  let idx = $state(1);
  let seed = $state(1);

  const n = $derived(BUDGETS[idx]);
  const k = $derived(Math.round(Math.sqrt(n)));
  const gridPts = $derived(gridPoints(n));
  const otherPts = $derived(method === 'random' ? randomPoints(n, seed) : coarseFinePoints(kind, n, seed));
  const gBest = $derived(bestOf(kind, gridPts));
  const oBest = $derived(bestOf(kind, otherPts));
  const stats = $derived(repeatStats(kind, n));
  const otherName = $derived(method === 'random' ? 'Random' : 'Coarse to fine');
  const otherAvg = $derived(method === 'random' ? stats.random : stats.cf);
  const otherBeat = $derived(method === 'random' ? stats.randBeatsGrid : stats.cfBeatsGrid);

  // heat map: viridis in 28 x 28 cells, drawn once per map kind
  const CELLS = 28;
  const STOPS = [[68, 1, 84], [59, 82, 139], [33, 144, 141], [93, 200, 99], [253, 231, 37]];
  function colour(a: number): string {
    const t = Math.min(1, Math.max(0, (a - ACC_LO) / (ACC_HI - ACC_LO))) * (STOPS.length - 1);
    const i = Math.min(STOPS.length - 2, Math.floor(t)); const f = t - i;
    const c = STOPS[i].map((x, j) => Math.round(x + (STOPS[i + 1][j] - x) * f));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }
  const heat = $derived.by(() => {
    const out: { x: number; y: number; fill: string }[] = [];
    for (let i = 0; i < CELLS; i++) for (let j = 0; j < CELLS; j++) out.push({ x: i, y: CELLS - 1 - j, fill: colour(objective(kind, (i + 0.5) / CELLS, (j + 0.5) / CELLS)) });
    return out;
  });

  // panel geometry (viewBox units)
  const PX = 38, PY = 6, PS = 160, VBW = 204, VBH = 210;
  const cell = PS / CELLS;
  const sx = (u: number) => PX + u * PS;
  const sy = (v: number) => PY + (1 - v) * PS;
  const R = 3.6;
  const dia = (p: Pt) => `M${sx(p.u)} ${sy(p.v) - 7}l7 7l-7 7l-7 -7Z`;

  function describe(name: string, pts: Pt[], b: { value: number; index: number }) {
    const p = pts[b.index];
    return `${name} search, ${pts.length} points: ${distinct(pts, 'u')} different values of the learning rate and ${distinct(pts, 'v')} of the weight decay. Best accuracy ${b.value.toFixed(3)} at learning-rate position ${fmt(p.u, 2)} and weight-decay position ${fmt(p.v, 2)} on a 0 to 1 scale.`;
  }
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const status = $derived(
    `${n} runs each. Grid: best accuracy ${gBest.value.toFixed(3)}, from ${k} values of each setting. ${otherName} (seed ${seed}): best ${oBest.value.toFixed(3)}, from ${distinct(otherPts, 'u')} different learning rates. Over ${REPS} reseeds, ${otherName.toLowerCase()} search averages ${otherAvg.toFixed(3)} and beats this grid in ${pct(otherBeat)} of them.`,
  );
</script>

<div class="widget hp-widget" data-testid="hp-root" data-kind={kind} data-method={method} data-n={n}>
  <div class="widget-row" role="group" aria-label="Which settings matter">
    <button type="button" class="btn btn-small" class:active={kind === 'one'} aria-pressed={kind === 'one'} data-testid="hp-kind-one" onclick={() => { kind = 'one'; }}>Learning rate matters most</button>
    <button type="button" class="btn btn-small" class:active={kind === 'both'} aria-pressed={kind === 'both'} data-testid="hp-kind-both" onclick={() => { kind = 'both'; }}>Both matter</button>
  </div>
  <div class="widget-row" role="group" aria-label="Method on the right">
    <button type="button" class="btn btn-small" class:active={method === 'random'} aria-pressed={method === 'random'} data-testid="hp-method-random" onclick={() => { method = 'random'; }}>Right: random</button>
    <button type="button" class="btn btn-small" class:active={method === 'cf'} aria-pressed={method === 'cf'} data-testid="hp-method-cf" onclick={() => { method = 'cf'; }}>Right: coarse to fine</button>
  </div>
  <div class="widget-controls two">
    <Slider label="Runs per method" bind:value={idx} min={0} max={BUDGETS.length - 1} step={1} digits={0} format={(v) => String(BUDGETS[v])} />
    <div class="seedbox">
      <button type="button" class="btn btn-small" data-testid="hp-reseed" onclick={() => { seed += 1; }}>Reseed the random points</button>
      <span class="seedtxt">seed <b data-testid="hp-seed">{seed}</b></span>
    </div>
  </div>

  <p class="status" aria-live="polite" data-testid="hp-status">{status}</p>

  <div class="panels">
    {#each [{ id: 'grid', name: `Grid, ${n} runs`, pts: gridPts, b: gBest }, { id: 'other', name: `${otherName}, ${n} runs`, pts: otherPts, b: oBest }] as P (P.id)}
      <figure class="panel" data-testid={`hp-panel-${P.id}`}>
        <figcaption>{P.name}</figcaption>
        <svg viewBox={`0 0 ${VBW} ${VBH}`} role="img" aria-label={describe(P.id === 'grid' ? 'Grid' : otherName, P.pts, P.b)}>
          <g shape-rendering="crispEdges">
            {#each heat as c (`${c.x}-${c.y}`)}<rect x={PX + c.x * cell} y={PY + c.y * cell} width={cell + 0.4} height={cell + 0.4} fill={c.fill} />{/each}
          </g>
          <rect class="frame" x={PX} y={PY} width={PS} height={PS} />
          <g class="proj">
            {#each P.pts as p, i (i)}
              <line x1={sx(p.u)} x2={sx(p.u)} y1={PY + PS + 2} y2={PY + PS + 9} />
              <line x1={PX - 9} x2={PX - 2} y1={sy(p.v)} y2={sy(p.v)} />
            {/each}
          </g>
          {#each P.pts as p, i (i)}
            {#if p.round === 2}
              <rect class="pt" x={sx(p.u) - R} y={sy(p.v) - R} width={2 * R} height={2 * R} />
            {:else}
              <circle class="pt" cx={sx(p.u)} cy={sy(p.v)} r={R} />
            {/if}
          {/each}
          <path class="best" d={dia(P.pts[P.b.index])} />
          <text class="lab" x={PX + PS / 2} y={VBH - 20} text-anchor="middle">learning rate (log scale) →</text>
          <text class="lab" x={PX + PS / 2} y={VBH - 6} text-anchor="middle">{distinct(P.pts, 'u')} values tried</text>
          <text class="lab" transform={`translate(9 ${PY + PS / 2}) rotate(-90)`} text-anchor="middle">weight decay →</text>
          <text class="lab" transform={`translate(21 ${PY + PS / 2}) rotate(-90)`} text-anchor="middle">{distinct(P.pts, 'v')} values</text>
        </svg>
        <p class="best-line">Best: <b data-testid={`hp-best-${P.id}`}>{P.b.value.toFixed(3)}</b> <span class="muted">(<span data-testid={`hp-distinct-${P.id}`}>{distinct(P.pts, 'u')}</span> learning rates)</span></p>
      </figure>
    {/each}
  </div>

  <div class="legend" aria-label="Colour scale for validation accuracy">
    <span class="lg-end">{ACC_LO.toFixed(2)}</span>
    <span class="bar" aria-hidden="true"></span>
    <span class="lg-end">{ACC_HI.toFixed(2)}</span>
    <span class="lg-txt">validation accuracy of the made-up model</span>
  </div>
  <p class="legend2"><span aria-hidden="true">○</span> grid or random run <span aria-hidden="true">□</span> coarse-to-fine second round <span aria-hidden="true">◆</span> best run. Ticks outside the frame show the values each method tried.</p>

  <dl class="readout" data-testid="hp-readout">
    <div><dt>Grid best</dt><dd data-testid="hp-stat-grid">{stats.grid.toFixed(3)}</dd></div>
    <div><dt>Random, mean of {REPS}</dt><dd data-testid="hp-stat-random">{stats.random.toFixed(3)}</dd></div>
    <div><dt>Coarse to fine, mean of {REPS}</dt><dd data-testid="hp-stat-cf">{stats.cf.toFixed(3)}</dd></div>
    <div><dt>Random beats grid</dt><dd data-testid="hp-stat-rbeat">{pct(stats.randBeatsGrid)}</dd></div>
  </dl>

  <p class="widget-hint">The accuracy map is made up and fixed: its peak is at {fmt(US, 2)} on the learning-rate axis and {fmt(VS, 2)} on the weight-decay axis (each axis scaled to 0 to 1). The grid always puts its points at the centres of equal cells, so the result depends on where the peak falls between grid lines. The random points come from a seeded generator, so a seed always gives the same points. Coarse to fine spends half the runs at random, then the other half at random inside a box of half-width {fmt(0.15, 2)} around the best point so far.</p>
</div>

<style>
  .panels { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 0.6rem; margin-top: 0.4rem; }
  .panel { margin: 0; min-width: 0; }
  figcaption { font-size: 0.82rem; font-weight: 600; text-align: center; color: var(--text); margin-bottom: 0.1rem; }
  svg { display: block; width: 100%; max-width: 340px; margin: 0 auto; height: auto; font-family: var(--font-sans); }
  .frame { fill: none; stroke: var(--text-muted); stroke-width: 1; }
  .proj line { stroke: var(--text); stroke-width: 1.4; opacity: 0.85; }
  .pt { fill: #fff; stroke: #111; stroke-width: 1.4; }
  .best { fill: #111; stroke: #fff; stroke-width: 1.6; stroke-linejoin: round; }
  .lab { fill: var(--text-muted); font-size: 9.5px; }
  .best-line { margin: 0.1rem 0 0; font-size: 0.82rem; text-align: center; }
  .best-line b { font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  .muted { color: var(--text-muted); }
  .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem 0.5rem; margin: 0.4rem 0.25rem 0; font-size: 0.8rem; color: var(--text-muted); }
  .lg-end { font-family: var(--font-mono); }
  .bar { display: inline-block; width: 110px; height: 10px; border-radius: 2px; border: 1px solid var(--border); background: linear-gradient(to right, rgb(68, 1, 84), rgb(59, 82, 139), rgb(33, 144, 141), rgb(93, 200, 99), rgb(253, 231, 37)); }
  .legend2 { margin: 0.2rem 0.25rem; font-size: 0.8rem; color: var(--text-muted); }
  .readout { display: grid; grid-template-columns: 1fr 1fr; gap: 0.3rem 0.8rem; margin: 0.4rem 0.25rem 0; }
  .readout div { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.82rem; }
  .readout dt { color: var(--text-muted); }
  .readout dd { margin: 0; font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-weight: 600; }
  .seedbox { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; }
  .seedtxt { font-size: 0.85rem; color: var(--text-muted); }
  .active { border-color: var(--accent); background: var(--accent-soft); }
</style>
