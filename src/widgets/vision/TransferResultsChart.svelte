<script lang="ts">
  // P5.10 results chart: test accuracy of each way of using a ResNet-18 on a small CIFAR-10 subset, three seeds each (dots), mean (bar).
  // The numbers are stored results of a real local run (see the lesson and notebooks/P5.10-...ipynb); nothing is computed here.
  import { RESULTS, KINDS, SETUP, mean, spread } from './transferResults';

  let per = $state<'10' | '50'>('50');
  const rows = $derived(KINDS.map((k) => {
    const r = RESULTS[per][k.id];
    return { ...k, accs: r.accs, mean: mean(r.accs), lo: Math.min(...r.accs), hi: Math.max(...r.accs), sd: spread(r.accs), trainable: r.trainable };
  }));
  const W = 320, LEFT = 4, BARH = 15, ROWH = 52, TOP = 22;
  const X0 = LEFT, X1 = W - 8;
  const x = (a: number) => X0 + a * (X1 - X0);
  const H = TOP + rows.length * ROWH + 8;
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const label = $derived(`Test accuracy for ${rows.length} ways of using a pretrained ResNet-18, with ${Number(per) * 10} training images: ` +
    rows.map((r) => `${r.name} ${(r.mean * 100).toFixed(1)} percent`).join(', ') + '.');
</script>

<div class="widget trc" data-testid="trc-root" data-per={per}>
  <div class="widget-row" role="group" aria-label="Training set size">
    {#each ['10', '50'] as p (p)}
      <button type="button" class="btn btn-small" class:active={per === p} aria-pressed={per === p} data-testid={`trc-per-${p}`}
        onclick={() => (per = p as '10' | '50')}>{Number(p) * 10} training images ({p} per class)</button>
    {/each}
  </div>
  <svg viewBox={`0 0 ${W} ${H}`} class="chart" role="img" aria-label={label}>
    {#each ticks as t (t)}
      <line x1={x(t)} x2={x(t)} y1={TOP - 4} y2={H - 6} class="grid" />
      <text x={x(t)} y={TOP - 8} text-anchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'} class="tick">{t * 100}%</text>
    {/each}
    <line x1={x(0.1)} x2={x(0.1)} y1={TOP - 4} y2={H - 6} class="chance" />
    {#each rows as r, i (r.id)}
      {@const y0 = TOP + i * ROWH}
      <text x={LEFT} y={y0 + 11} class="rname">{r.name}</text>
      <rect x={X0} y={y0 + 16} width={Math.max(1, x(r.mean) - X0)} height={BARH} class={`bar ${r.cls}`} />
      <line x1={x(r.lo)} x2={x(r.hi)} y1={y0 + 16 + BARH / 2} y2={y0 + 16 + BARH / 2} class="whisk" />
      {#each r.accs as a, j (j)}
        <circle cx={x(a)} cy={y0 + 16 + BARH / 2} r="3.4" class="dot" />
      {/each}
      <text x={Math.min(x(r.hi) + 6, W - 64)} y={y0 + 16 + BARH / 2 + 4} class="val" data-testid={`trc-val-${r.id}`}>{(r.mean * 100).toFixed(1)}%</text>
    {/each}
  </svg>
  <ul class="legend">
    <li><span class="sw bar-sw"></span> mean of 3 seeds</li>
    <li><span class="sw dot-sw"></span> one seed</li>
    <li><span class="sw chance-sw"></span> chance (10%)</li>
  </ul>
  <table class="tbl" data-testid="trc-table">
    <thead><tr><th>Setting</th><th>Mean ± SD</th><th>Trained parameters</th></tr></thead>
    <tbody>
      {#each rows as r (r.id)}
        <tr><td>{r.name}</td><td>{(r.mean * 100).toFixed(1)} ± {(r.sd * 100).toFixed(1)}%</td><td>{r.trainable.toLocaleString('en-US')}</td></tr>
      {/each}
    </tbody>
  </table>
  <p class="widget-hint">{SETUP}</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .chart { width: 100%; height: auto; display: block; margin-top: 0.4rem; }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .chance { stroke: var(--c-bad); stroke-width: 1; stroke-dasharray: 3 3; }
  .tick { font-size: 8px; fill: var(--text-muted); }
  .rname { font-size: 9.5px; font-weight: 700; fill: var(--text); }
  .val { font-size: 9.5px; font-weight: 700; fill: var(--text); font-variant-numeric: tabular-nums; }
  .bar { fill: var(--c-value); opacity: 0.35; }
  .bar.scratch { fill: var(--c-neutral); }
  .bar.second { fill: var(--c-second); }
  .bar.good { fill: var(--c-good); }
  .whisk { stroke: var(--text); stroke-width: 1.2; }
  .dot { fill: var(--bg); stroke: var(--text); stroke-width: 1.5; }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; padding: 0; margin: 0.3rem 0; font-size: 0.82rem; color: var(--text-muted); }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .sw { display: inline-block; width: 16px; height: 10px; }
  .bar-sw { background: var(--c-value); opacity: 0.45; }
  .dot-sw { width: 10px; height: 10px; border-radius: 50%; border: 1.5px solid var(--text); background: var(--bg); }
  .chance-sw { border-top: 2px dashed var(--c-bad); height: 0; }
  .tbl { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin: 0.4rem 0; }
  .tbl th, .tbl td { text-align: left; padding: 0.2rem 0.3rem; border-bottom: 1px solid var(--c-grid); overflow-wrap: anywhere; }
  .tbl td:nth-child(2), .tbl td:nth-child(3) { font-variant-numeric: tabular-nums; }
</style>
