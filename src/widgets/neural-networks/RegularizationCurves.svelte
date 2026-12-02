<script lang="ts">
  // P4.17: training and validation loss of the lesson's noisy-label task (seed 0 of the NumPy cell), for no regularization, weight decay and dropout.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import data from './regularizationCurves.json';

  type Key = 'none' | 'wd' | 'drop';
  const NAMES: Record<Key, string> = { none: 'None', wd: 'Weight decay 0.1', drop: 'Dropout 0.5' };
  const KEYS: Key[] = ['none', 'wd', 'drop'];
  const EVERY = 20;
  let which = $state<Key>('none');
  let step = $state(1000);
  let early = $state(false);

  const D = $derived(data[which]);
  const idx = $derived(Math.round(step / EVERY));
  const best = $derived(D.val.indexOf(Math.min(...D.val)));
  const path = (v: number[]) => (sx: (x: number) => number, sy: (y: number) => number) =>
    v.map((y, i) => `${i ? 'L' : 'M'}${sx(i * EVERY).toFixed(1)} ${sy(Math.min(y, 1.2)).toFixed(1)}`).join('');
</script>

<div class="widget rc" data-testid="rc-root" data-which={which} data-step={step} data-best={best * EVERY}>
  <div class="row" role="group" aria-label="Regularization used">
    {#each KEYS as k}
      <button type="button" class="btn btn-small tog" aria-pressed={which === k} data-testid={`rc-${k}`} onclick={() => (which = k)}>{NAMES[k]}</button>
    {/each}
    <button type="button" class="btn btn-small tog" aria-pressed={early} data-testid="rc-early" onclick={() => (early = !early)}>Mark the early-stopping step</button>
  </div>
  <Plot x={[0, 1000]} y={[0, 1.2]} aspect={0.62} minHeight={220} label={`Training and validation loss over 1000 steps, ${NAMES[which]}. Training loss ends at ${D.train[50]} and validation loss at ${D.val[50]}. The lowest validation loss, ${D.val[best]}, is at step ${best * EVERY}.`}>
    {#snippet children({ sx, sy, box })}
      {#if early}
        <line x1={sx(best * EVERY)} x2={sx(best * EVERY)} y1={box.top} y2={box.bottom} class="best" />
      {/if}
      <line x1={sx(step)} x2={sx(step)} y1={box.top} y2={box.bottom} class="now" />
      <path d={path(D.train)(sx, sy)} class="train" />
      <path d={path(D.val)(sx, sy)} class="val" />
      <circle cx={sx(step)} cy={sy(Math.min(D.train[idx], 1.2))} r="5" class="dot train-dot" />
      <rect x={sx(step) - 4.5} y={sy(Math.min(D.val[idx], 1.2)) - 4.5} width="9" height="9" class="dot val-dot" />
    {/snippet}
  </Plot>
  <p class="legend">
    <span class="k"><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="30" y2="5" class="train" /></svg> training loss</span>
    <span class="k"><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="30" y2="5" class="val" /></svg> validation loss</span>
    {#if early}<span class="k"><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="30" y2="5" class="best" /></svg> lowest validation loss</span>{/if}
    <span class="k">horizontal axis: training step</span>
  </p>
  <Slider label="Training step" bind:value={step} min={0} max={1000} step={EVERY} digits={0} />
  <p class="read" data-testid="rc-read">At step {step}: training loss <b class="tv">{D.train[idx].toFixed(3)}</b>, validation loss <b class="vv">{D.val[idx].toFixed(3)}</b>.{#if early}{" "}The lowest validation loss, {D.val[best].toFixed(3)}, is at step {best * EVERY}.{/if}</p>
</div>

<style>
  .rc { font-size: 0.9rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0 0 0.4rem; }
  .tog[aria-pressed='true'] { background: var(--accent-soft); border-color: var(--accent); font-weight: 700; }
  path { fill: none; stroke-width: 2.4; stroke-linejoin: round; }
  path.train, line.train { stroke: var(--c-value); fill: none; stroke-width: 2.4; }
  path.val, line.val { stroke: var(--c-second); stroke-dasharray: 7 4; fill: none; stroke-width: 2.4; }
  .now { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 2 3; }
  line.best { stroke: var(--c-good); stroke-width: 2; stroke-dasharray: 10 3 2 3; }
  .train-dot { fill: var(--c-value); }
  .val-dot { fill: var(--c-second); }
  .legend { display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; margin: 0.3rem 0 0.5rem; font-size: 0.8rem; color: var(--text-muted); }
  .k { display: inline-flex; align-items: center; gap: 0.4rem; }
  .read { margin: 0.4rem 0 0; font-size: 0.85rem; }
  .tv { color: var(--c-value); }
  .vv { color: var(--c-second); }
</style>
