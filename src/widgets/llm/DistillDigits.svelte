<script lang="ts">
  // P10.F2: test accuracy of a small student trained in different ways on the digits data, from the real run (30 seeds).
  import runs from './distillDigits.json';

  type Cfg = { acc_mean: number; acc_std: number; agree_mean: number; diff_mean: number; wins: number; ties: number; losses: number };
  const keys = ['A', 'B'] as const;
  type Key = (typeof keys)[number];
  const rows: { id: string; label: string; shape: 'sq' | 'ci' | 'tr' | 'di' }[] = [
    { id: 'teacher', label: 'teacher (large)', shape: 'di' },
    { id: 'hard labels', label: 'hard labels', shape: 'sq' },
    { id: 'label smoothing 0.1', label: 'label smoothing', shape: 'tr' },
    { id: 'soft T=1', label: 'soft, T = 1', shape: 'ci' },
    { id: 'soft T=2', label: 'soft, T = 2', shape: 'ci' },
    { id: 'soft T=4', label: 'soft, T = 4', shape: 'ci' },
    { id: 'soft T=8', label: 'soft, T = 8', shape: 'ci' },
    { id: 'soft T=20', label: 'soft, T = 20', shape: 'ci' },
    { id: 'hard + soft T=4 (alpha 0.5)', label: 'hard + soft, T = 4', shape: 'ci' },
    { id: 'hard + soft T=2 (alpha 0.5)', label: 'hard + soft, T = 2', shape: 'ci' },
    { id: 'logit matching', label: 'logit matching', shape: 'tr' },
  ];
  let key = $state<Key>('A');
  let showList = $state(false);
  const run = $derived(runs[key]);
  const cfg = (id: string) => (run.configs as Record<string, Cfg>)[id];

  const W = 320, L = 112, R = 10, T0 = 6, ROW = 21;
  const H = T0 + rows.length * ROW + 30;
  const lo = $derived(Math.floor(Math.min(...rows.map((r) => cfg(r.id).acc_mean * 100 - cfg(r.id).acc_std * 100)) - 0.5));
  const hi = $derived(Math.ceil(Math.max(...rows.map((r) => cfg(r.id).acc_mean * 100 + cfg(r.id).acc_std * 100)) + 0.5));
  const X = (a: number) => L + ((a - lo) / (hi - lo)) * (W - L - R);
  const ticks = $derived(Array.from({ length: Math.floor((hi - lo) / 2) + 1 }, (_, i) => lo + i * 2).filter((t) => t <= hi));
  const pct = (x: number, d = 2) => (x * 100).toFixed(d);
  const sign = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x * 100).toFixed(2);
</script>

<div class="dd" data-testid="dd-root">
  <div class="dd-row" role="group" aria-label="Training set size">
    {#each keys as k (k)}
      <button type="button" class="dd-pill" aria-pressed={key === k} data-testid={`dd-set-${k}`} onclick={() => (key = k)}>
        {runs[k].n_train} training images, student with {runs[k].hidden} hidden units
      </button>
    {/each}
  </div>

  <svg class="dd-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Test accuracy of the student for each way of training it, as a dot with a bar of one standard deviation over the seeds.">
    {#each ticks as t (t)}
      <line x1={X(t)} x2={X(t)} y1={T0} y2={T0 + rows.length * ROW} class="dd-grid" />
      <text x={X(t)} y={T0 + rows.length * ROW + 12} class="dd-tick" text-anchor="middle">{t}</text>
    {/each}
    <text x={(L + W - R) / 2} y={H - 4} class="dd-tick" text-anchor="middle">test accuracy, %</text>
    {#each rows as r, i (r.id)}
      {@const c = cfg(r.id)}
      {@const y = T0 + i * ROW + ROW / 2}
      {@const x = X(c.acc_mean * 100)}
      <text x={L - 6} y={y + 3.5} class={`dd-lab ${r.id === 'hard labels' ? 'dd-bold' : ''}`} text-anchor="end">{r.label}</text>
      <line x1={X((c.acc_mean - c.acc_std) * 100)} x2={X((c.acc_mean + c.acc_std) * 100)} y1={y} y2={y} class="dd-err" />
      {#if r.shape === 'sq'}<rect x={x - 4} y={y - 4} width="8" height="8" class="dd-m dd-hard" />
      {:else if r.shape === 'ci'}<circle cx={x} cy={y} r="4.5" class="dd-m dd-soft" />
      {:else if r.shape === 'tr'}<path d={`M${x} ${y - 5} L${x + 5} ${y + 4} L${x - 5} ${y + 4} Z`} class="dd-m dd-other" />
      {:else}<path d={`M${x} ${y - 5.5} L${x + 5.5} ${y} L${x} ${y + 5.5} L${x - 5.5} ${y} Z`} class="dd-m dd-teach" />{/if}
    {/each}
  </svg>
  <p class="dd-cap" data-testid="dd-cap">
    Mean over {run.seeds} seeds; the bar is one standard deviation across seeds. Every seed uses a new split of the data and the same starting weights for every student. Test set: {run.n_test} images.
  </p>

  <button type="button" class="dd-pill" aria-pressed={showList} data-testid="dd-list-btn" onclick={() => (showList = !showList)}>{showList ? 'Hide' : 'Show'} the numbers</button>
  {#if showList}
    <table class="dd-table" data-testid="dd-table">
      <thead><tr><th>Student trained with</th><th>Accuracy %</th><th>Agrees with teacher %</th><th>Against hard labels</th></tr></thead>
      <tbody>
        {#each rows as r (r.id)}
          {@const c = cfg(r.id)}
          <tr data-testid={`dd-tr-${r.id}`}>
            <td>{r.label}</td>
            <td>{pct(c.acc_mean)} ± {pct(c.acc_std)}</td>
            <td>{r.id === 'teacher' ? '100' : pct(c.agree_mean)}</td>
            <td>{#if r.id === 'hard labels'}reference{:else}{sign(c.diff_mean)} ({c.wins}/{c.ties}/{c.losses}){/if}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="dd-cap">The last column is the mean change in accuracy, in points, and the number of seeds where the student was better, equal and worse than the same student trained with hard labels.</p>
  {/if}
</div>

<style>
  .dd { max-width: 34rem; margin-inline: auto; display: grid; gap: 0.4rem; min-width: 0; }
  .dd button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .dd-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .dd-pill { min-height: 44px; padding: 0.2rem 0.7rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elevated, var(--bg)); border: 1px solid var(--border); border-radius: 999px; cursor: pointer; justify-self: start; text-align: left; }
  .dd-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .dd-svg { width: 100%; height: auto; }
  .dd-grid { stroke: var(--border); stroke-width: 0.6; }
  .dd-tick { font-size: 9px; fill: var(--text-muted); }
  .dd-lab { font-size: 9.5px; fill: var(--text); }
  .dd-bold { font-weight: 700; }
  .dd-err { stroke: var(--text-muted); stroke-width: 1.6; }
  .dd-hard { fill: var(--c-neutral); stroke: var(--text); stroke-width: 1; }
  .dd-soft { fill: var(--c-value); }
  .dd-other { fill: var(--c-second); }
  .dd-teach { fill: var(--text); }
  .dd-cap { margin: 0; font-size: 0.78rem; color: var(--text-muted); }
  .dd-table { width: 100%; border-collapse: collapse; font-size: 0.74rem; }
  .dd-table th, .dd-table td { text-align: left; padding: 0.15rem 0.25rem; border-bottom: 1px solid var(--border); vertical-align: top; }
  .dd-table td:nth-child(n + 2), .dd-table th:nth-child(n + 2) { text-align: right; font-variant-numeric: tabular-nums; }
</style>
