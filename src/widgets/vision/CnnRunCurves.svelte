<script lang="ts">
  // P5.7: pre-rendered training curves of the runs of the lesson notebook (logged numbers, no training in the browser).
  // Choose a run; the loss and the accuracy of the training batches and of the validation set are drawn per epoch.
  import Plot from '../kit/Plot.svelte';
  import RUN from './cnnRunData.json';

  type Hist = { train_loss: number[]; train_acc: number[]; val_loss: number[]; val_acc: number[] };
  type Run = { name: string; note: string; params: number; test_acc: number; hist: Hist };
  const runs = RUN.runs as Run[];
  let which = $state(0);
  const R = $derived(runs[which]);
  const E = $derived(R.hist.train_loss.length);

  const path = (v: number[], sx: (x: number) => number, sy: (y: number) => number) =>
    v.map((y, i) => `${i ? 'L' : 'M'}${sx(i + 1).toFixed(1)},${sy(y).toFixed(1)}`).join(' ');
  const pct = (v: number) => (100 * v).toFixed(1);
  const lossMax = $derived(Math.ceil(Math.max(...R.hist.train_loss, ...R.hist.val_loss) * 5) / 5);
  const best = $derived(R.hist.val_acc.indexOf(Math.max(...R.hist.val_acc)) + 1);
  const r1 = (v: number) => Math.round(1000 * v) / 10; // percent with one decimal, as printed
  const gap = $derived(r1(R.hist.train_acc[E - 1]) - r1(R.hist.val_acc[E - 1]));
</script>

<div class="widget rc" data-testid="rc-root" data-run={R.name} data-epochs={E} data-test={R.test_acc} data-final-val={R.hist.val_acc[E - 1]}>
  <div class="widget-row" role="group" aria-label="Choose a run">
    {#each runs as r, i (r.name)}
      <button type="button" class="btn btn-small" class:active={which === i} aria-pressed={which === i} data-testid="rc-run" onclick={() => (which = i)}>{r.name}</button>
    {/each}
  </div>
  <p class="note" data-testid="rc-note">{R.note}</p>

  <div class="cap">Loss (cross-entropy) per epoch</div>
  <Plot x={[1, E]} y={[0, lossMax]} aspect={0.5} minHeight={170} pad={{ top: 10, right: 12, bottom: 26, left: 36 }} xLabel="epoch"
    label={`Loss per epoch for the run ${R.name}. Training loss ends at ${R.hist.train_loss[E - 1].toFixed(2)} and validation loss at ${R.hist.val_loss[E - 1].toFixed(2)}.`}>
    {#snippet children({ sx, sy })}
      <path d={path(R.hist.train_loss, sx, sy)} class="train" />
      <path d={path(R.hist.val_loss, sx, sy)} class="val" />
      <circle cx={sx(E)} cy={sy(R.hist.train_loss[E - 1])} r="4" class="dtrain" />
      <rect x={sx(E) - 4} y={sy(R.hist.val_loss[E - 1]) - 4} width="8" height="8" class="dval" />
    {/snippet}
  </Plot>

  <div class="cap">Accuracy (%) per epoch</div>
  <Plot x={[1, E]} y={[0, 100]} aspect={0.5} minHeight={170} pad={{ top: 10, right: 12, bottom: 26, left: 36 }} xLabel="epoch"
    label={`Accuracy per epoch for the run ${R.name}. Training accuracy ends at ${pct(R.hist.train_acc[E - 1])} percent and validation accuracy at ${pct(R.hist.val_acc[E - 1])} percent.`}>
    {#snippet children({ sx, sy })}
      <path d={path(R.hist.train_acc.map((v) => 100 * v), sx, sy)} class="train" />
      <path d={path(R.hist.val_acc.map((v) => 100 * v), sx, sy)} class="val" />
      <circle cx={sx(E)} cy={sy(100 * R.hist.train_acc[E - 1])} r="4" class="dtrain" />
      <rect x={sx(E) - 4} y={sy(100 * R.hist.val_acc[E - 1]) - 4} width="8" height="8" class="dval" />
    {/snippet}
  </Plot>

  <ul class="legend">
    <li><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="24" y2="5" class="train" /><circle cx="24" cy="5" r="4" class="dtrain" /></svg> training batches</li>
    <li><svg width="30" height="10" aria-hidden="true"><line x1="0" y1="5" x2="24" y2="5" class="val" /><rect x="20" y="1" width="8" height="8" class="dval" /></svg> validation set</li>
  </ul>

  <p class="readout" data-testid="rc-readout">After {E} epochs: training accuracy <b>{pct(R.hist.train_acc[E - 1])}%</b>, validation accuracy <b>{pct(R.hist.val_acc[E - 1])}%</b> (best epoch {best}), a gap of <b>{gap.toFixed(1)}</b> points. Test accuracy <b>{pct(R.test_acc)}%</b>. Parameters: <b>{R.params.toLocaleString('en-US')}</b>.</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .note { margin: 0.4rem 0; font-size: 0.9rem; color: var(--text-muted); }
  .cap { font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-top: 0.5rem; }
  path { fill: none; stroke-width: 2.2; stroke-linejoin: round; }
  path.train, line.train { stroke: var(--c-value); stroke-width: 2.2; }
  path.val, line.val { stroke: var(--c-second); stroke-dasharray: 7 4; stroke-width: 2.2; }
  .dtrain { fill: var(--c-value); }
  .dval { fill: var(--c-second); }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 1.2rem; list-style: none; margin: 0.4rem 0; padding: 0; font-size: 0.85rem; }
  .legend li { display: flex; align-items: center; gap: 0.4rem; }
  .legend svg { overflow: visible; }
  .readout { margin: 0.4rem 0; font-size: 0.92rem; }
</style>
