<script lang="ts">
  // P0.4: a tiny model of a Jupyter notebook. Cells share one hidden state (the variable x); the ORDER you run them in matters.
  // Real notebooks behave this way. (Cells on this site do NOT share state: each run starts fresh.)
  type Cell = { code: string; run: (x: number | null) => { x: number | null; out: string; err?: string } };
  const cells: Cell[] = [
    { code: 'x = 2', run: () => ({ x: 2, out: '' }) },
    {
      code: 'x = x * 10',
      run: (x) => x === null ? { x, out: '', err: "NameError: name 'x' is not defined" } : { x: x * 10, out: '' },
    },
    {
      code: 'print(x)',
      run: (x) => x === null ? { x, out: '', err: "NameError: name 'x' is not defined" } : { x, out: String(x) },
    },
  ];

  let x = $state<number | null>(null);
  let count = $state(0);
  let log = $state<{ n: number | null; out: string; err?: string }[]>([null, null, null].map(() => ({ n: null, out: '' })));
  let history = $state<number[]>([]);

  function runCell(i: number) {
    const r = cells[i].run(x);
    count += 1;
    x = r.x;
    log[i] = { n: count, out: r.out, err: r.err };
    history = [...history, i + 1];
  }
  function restart() { x = null; count = 0; log = cells.map(() => ({ n: null, out: '' })); history = []; }
  function runAll() { restart(); for (let i = 0; i < cells.length; i++) runCell(i); }
</script>

<div class="widget nb-widget">
  <p class="widget-title">A notebook remembers: run the cells in any order</p>
  {#each cells as c, i (i)}
    <div class="cell">
      <div class="cellrow">
        <span class="prompt" data-testid={`prompt-${i + 1}`}>In [{log[i].n ?? ' '}]:</span>
        <code>{c.code}</code>
        <button type="button" class="btn btn-small" onclick={() => runCell(i)} aria-label={`Run cell ${i + 1}: ${c.code}`}>▶ Run</button>
      </div>
      {#if log[i].err}<pre class="out err" data-testid={`out-${i + 1}`}>{log[i].err}</pre>
      {:else if log[i].out}<pre class="out" data-testid={`out-${i + 1}`}>{log[i].out}</pre>{/if}
    </div>
  {/each}
  <p class="mem" aria-live="polite">Memory (the "kernel"): <strong data-testid="x">{x === null ? 'x does not exist yet' : `x = ${x}`}</strong></p>
  <p class="mem">Order you ran cells: <span data-testid="history">{history.length ? history.join(', ') : 'none yet'}</span></p>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="restart" onclick={restart}>Restart kernel</button>
    <button type="button" class="btn btn-small" data-testid="runall" onclick={runAll}>Restart and run all</button>
  </div>
  <p class="widget-hint">Try: run cell 3 first. Then 1, then 2, then 2 again, then 3. Then restart and run all.</p>
</div>

<style>
  .cell { border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-elev); margin-bottom: 0.5rem; overflow: hidden; }
  .cellrow { display: flex; align-items: center; gap: 0.6rem; padding: 0.4rem 0.6rem; flex-wrap: wrap; }
  .prompt { font-family: var(--font-mono); font-size: 0.8rem; color: var(--c-value); min-width: 4.5rem; }
  code { font-family: var(--font-mono); flex: 1; }
  .cellrow .btn { min-height: 44px; }
  .out { margin: 0; padding: 0.4rem 0.8rem; border-top: 1px dashed var(--border); background: var(--bg-sunken); font-size: 0.85rem; white-space: pre-wrap; }
  .out.err { color: var(--c-bad); }
  .mem { margin: 0.3rem 0.25rem; font-size: 0.9rem; }
</style>
