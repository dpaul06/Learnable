<script lang="ts">
  // Learning curves of the lesson's 64 -> 32 -> 10 network (30 epochs, from the same run as the stored weights).
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { MODEL } from './mlpDigitsFns';

  const H = MODEL.history; // per epoch: [train loss, validation loss, train accuracy, validation accuracy]
  let what = $state<'loss' | 'acc'>('loss');
  let epoch = $state(30);

  const col = $derived(what === 'loss' ? [0, 1] : [2, 3]);
  const yr = $derived<[number, number]>(what === 'loss' ? [0, 1.1] : [0.7, 1]);
  const path = (c: number) => (s: (x: number) => number, sy: (y: number) => number) =>
    H.map((row, i) => `${i ? 'L' : 'M'}${s(i + 1).toFixed(1)} ${sy(Math.min(Math.max(row[c], yr[0]), yr[1])).toFixed(1)}`).join('');
  const train = $derived(H[epoch - 1][col[0]]);
  const val = $derived(H[epoch - 1][col[1]]);
  const f = (v: number) => (what === 'loss' ? v.toFixed(3) : (v * 100).toFixed(1) + '%');
</script>

<div class="widget lc" data-testid="lc-widget" data-epoch={epoch} data-what={what}>
  <div class="row" role="group" aria-label="What to plot">
    <button type="button" class="btn btn-small tog" aria-pressed={what === 'loss'} onclick={() => (what = 'loss')} data-testid="lc-loss">Loss</button>
    <button type="button" class="btn btn-small tog" aria-pressed={what === 'acc'} onclick={() => (what = 'acc')} data-testid="lc-acc">Accuracy</button>
  </div>
  <Plot x={[0, 30]} y={yr} aspect={0.6} minHeight={210} label={`Learning curves: training and validation ${what === 'loss' ? 'loss' : 'accuracy'} over 30 epochs`}>
    {#snippet children({ sx, sy, box })}
      <line x1={sx(epoch)} x2={sx(epoch)} y1={box.top} y2={box.bottom} class="now" />
      <path d={path(col[0])(sx, sy)} class="train" />
      <path d={path(col[1])(sx, sy)} class="val" />
      <circle cx={sx(epoch)} cy={sy(Math.min(Math.max(train, yr[0]), yr[1]))} r="5" class="dot train-dot" />
      <rect x={sx(epoch) - 4.5} y={sy(Math.min(Math.max(val, yr[0]), yr[1])) - 4.5} width="9" height="9" class="dot val-dot" />
    {/snippet}
  </Plot>
  <p class="legend">
    <span class="k"><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="30" y2="5" class="train" /></svg> training set</span>
    <span class="k"><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="30" y2="5" class="val" /></svg> validation set</span>
    <span class="k">horizontal axis: epoch</span>
  </p>
  <Slider label="Epoch" bind:value={epoch} min={1} max={30} step={1} digits={0} />
  <p class="read" data-testid="lc-read">After epoch {epoch}: training {what === 'loss' ? 'loss' : 'accuracy'} <b class="tv">{f(train)}</b>, validation <b class="vv">{f(val)}</b>.</p>
</div>

<style>
  .lc { font-size: 0.9rem; }
  .row { display: flex; gap: 0.4rem; margin: 0 0 0.4rem; }
  .tog { min-width: 4.5rem; }
  .tog[aria-pressed='true'] { background: var(--accent-soft); border-color: var(--accent); font-weight: 700; }
  path { fill: none; stroke-width: 2.4; stroke-linejoin: round; }
  path.train, line.train { stroke: var(--c-value); fill: none; stroke-width: 2.4; }
  path.val, line.val { stroke: var(--c-second); stroke-dasharray: 7 4; fill: none; stroke-width: 2.4; }
  .now { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 2 3; }
  .train-dot { fill: var(--c-value); }
  .val-dot { fill: var(--c-second); }
  .legend { display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; margin: 0.3rem 0 0.5rem; font-size: 0.8rem; color: var(--text-muted); }
  .k { display: inline-flex; align-items: center; gap: 0.4rem; }
  .read { margin: 0.4rem 0 0; font-size: 0.85rem; }
  .tv { color: var(--c-value); }
  .vv { color: var(--c-second); }
</style>
