<script lang="ts">
  // P1.B6: row times column. Pick an entry of the product AB (or step through all of them) and see
  // the row of A and the column of B that make it, with the multiply-add written out term by term.
  import { onMount } from 'svelte';
  import { fmt } from '../kit/math';

  type Mat = number[][];
  const EXAMPLES: { key: string; name: string; A: Mat; B: Mat }[] = [
    { key: '23x32', name: '2×3 times 3×2', A: [[1, 2, 3], [4, 5, 6]], B: [[7, 8], [9, 10], [11, 12]] },
    { key: '32x23', name: '3×2 times 2×3', A: [[1, 2], [3, 4], [5, 6]], B: [[1, 0, 2], [0, 1, 3]] },
    { key: '22x22', name: '2×2 times 2×2', A: [[1, 2], [3, 4]], B: [[2, 0], [1, 3]] },
    { key: '32x21', name: '3×2 times 2×1 (a vector)', A: [[1, 2], [3, 4], [5, 6]], B: [[2], [3]] },
  ];

  let which = $state(0);
  let idx = $state(2); // 0 .. m*p*n - 1: entry number * n + (terms shown - 1)
  let playing = $state(false);
  let canPlay = $state(true);
  let timer: ReturnType<typeof setInterval> | undefined;

  const ex = $derived(EXAMPLES[which]);
  const A = $derived(ex.A);
  const B = $derived(ex.B);
  const m = $derived(A.length);
  const n = $derived(A[0].length);
  const p = $derived(B[0].length);
  const C = $derived(A.map((row) => B[0].map((_, j) => row.reduce((s, v, k) => s + v * B[k][j], 0))));
  const total = $derived(m * p * n);

  const entry = $derived(Math.floor(idx / n));
  const t = $derived(idx % n); // terms shown: 0..t
  const i = $derived(Math.floor(entry / p));
  const j = $derived(entry % p);

  const neg = (v: number) => (v < 0 ? `(${fmt(v, 3)})` : fmt(v, 3));
  const terms = $derived(Array.from({ length: n }, (_, k) => ({ a: A[i][k], b: B[k][j], prod: A[i][k] * B[k][j] })));
  const shown = $derived(terms.slice(0, t + 1));
  const partial = $derived(shown.reduce((s, x) => s + x.prod, 0));
  const finished = $derived(t === n - 1);
  const line1 = $derived(terms.map((x, k) => (k <= t ? `${neg(x.a)}×${neg(x.b)}` : '…')).join(' + '));
  const line2 = $derived(
    finished
      ? `${terms.map((x) => neg(x.prod)).join(' + ')} = ${fmt(C[i][j], 3)}`
      : `${shown.map((x) => neg(x.prod)).join(' + ')} + … (so far ${fmt(partial, 3)})`,
  );

  function select(e: number) {
    idx = e * n + (n - 1);
  }
  const step = () => (idx = (idx + 1) % total);
  const entryStep = (d: number) => {
    const count = m * p;
    idx = ((((entry + d) % count) + count) % count) * n + (n - 1);
  };
  function pick(k: number) {
    stop();
    which = k;
    idx = EXAMPLES[k].A[0].length - 1;
  }
  function stop() {
    playing = false;
    if (timer) clearInterval(timer);
    timer = undefined;
  }
  function togglePlay() {
    if (playing) return stop();
    playing = true;
    if (idx === total - 1) idx = -1;
    idx = idx + 1;
    timer = setInterval(() => {
      if (idx >= total - 1) return stop();
      idx = idx + 1;
    }, 850);
  }
  onMount(() => {
    canPlay = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    return stop;
  });

  const cell = 40;
  const status = $derived(
    `Entry in row ${i + 1}, column ${j + 1} of AB = row ${i + 1} of A · column ${j + 1} of B. Row ${i + 1} of A has ${n} number${n === 1 ? '' : 's'} and column ${j + 1} of B has ${n}, so they can be paired off.`,
  );
</script>

<div class="widget ms-widget" data-testid="ms-root">
  <p class="widget-title">Slide a row of A across a column of B</p>

  <div class="widget-row examples" role="group" aria-label="Choose an example">
    {#each EXAMPLES as e, k (e.key)}
      <button class="btn btn-small" type="button" aria-pressed={which === k} class:on={which === k} data-testid={`ms-ex-${e.key}`} onclick={() => pick(k)}>{e.name}</button>
    {/each}
  </div>

  <div class="falk-wrap">
    <div class="falk" role="group" aria-label={`A is ${m} by ${n}, B is ${n} by ${p}, AB is ${m} by ${p}`}
      style={`--cell:${cell}px; grid-template-columns: repeat(${n + p}, ${cell}px); grid-template-rows: repeat(${n + m}, ${cell}px);`}>
      <div class="legend" style={`grid-column: 1 / ${n + 1}; grid-row: 1 / ${n + 1};`}>
        <span class="lg a">row of A</span>
        <span class="lg b">column of B</span>
        <span class="lg c">entry of AB</span>
      </div>

      <!-- B: top right -->
      <div class="bracket" style={`grid-column: ${n + 1} / ${n + p + 1}; grid-row: 1 / ${n + 1};`}></div>
      {#each B as row, r (r)}
        {#each row as v, c (c)}
          <div class="cell b" class:hi={c === j} class:done={c === j && r < t} class:now={c === j && r === t} data-testid={`ms-b-${r}-${c}`}
            style={`grid-column: ${n + 1 + c}; grid-row: ${1 + r};`}>{fmt(v, 3)}</div>
        {/each}
      {/each}

      <!-- A: bottom left -->
      <div class="bracket" style={`grid-column: 1 / ${n + 1}; grid-row: ${n + 1} / ${n + m + 1};`}></div>
      {#each A as row, r (r)}
        {#each row as v, c (c)}
          <div class="cell a" class:hi={r === i} class:done={r === i && c < t} class:now={r === i && c === t} data-testid={`ms-a-${r}-${c}`}
            style={`grid-column: ${1 + c}; grid-row: ${n + 1 + r};`}>{fmt(v, 3)}</div>
        {/each}
      {/each}

      <!-- C = AB: bottom right -->
      <div class="bracket" style={`grid-column: ${n + 1} / ${n + p + 1}; grid-row: ${n + 1} / ${n + m + 1};`}></div>
      {#each C as row, r (r)}
        {#each row as v, c (c)}
          <button type="button" class="cell c" class:sel={r === i && c === j} aria-pressed={r === i && c === j} data-testid={`ms-c-${r}-${c}`}
            aria-label={`Entry in row ${r + 1}, column ${c + 1} of AB is ${fmt(v, 3)}. Show how it is computed.`}
            style={`grid-column: ${n + 1 + c}; grid-row: ${n + 1 + r};`} onclick={() => { stop(); select(r * p + c); }}>{fmt(v, 3)}</button>
        {/each}
      {/each}
    </div>
  </div>

  <div class="calc" data-testid="ms-calc-box">
    <p class="head" data-testid="ms-head">(<b>AB</b>)<sub>{i + 1}{j + 1}</sub> = <span class="c-value">row {i + 1} of A</span> · <span class="c-second">column {j + 1} of B</span></p>
    <p class="terms" data-testid="ms-calc">{line1} = {line2}</p>
  </div>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="ms-prev" onclick={() => { stop(); entryStep(-1); }}>Previous entry</button>
    <button class="btn btn-small" type="button" data-testid="ms-next" onclick={() => { stop(); entryStep(1); }}>Next entry</button>
    <button class="btn btn-small" type="button" data-testid="ms-step" onclick={() => { stop(); step(); }}>Step one product</button>
    {#if canPlay}
      <button class="btn btn-small" type="button" data-testid="ms-play" onclick={togglePlay}>{playing ? 'Pause' : 'Play all entries'}</button>
    {/if}
  </div>
  <p class="status" data-testid="ms-status" aria-live="polite">{status}</p>
  <p class="widget-hint">
    Click an entry of <b>AB</b> to see its row and column. “Step one product” adds one term at a time: the strong
    <span class="c-value">blue</span> and <span class="c-second">pink</span> cells are the pair being multiplied now. Shapes: A is {m}×{n}, B is {n}×{p}, so AB is {m}×{p}.
    {#if !canPlay}(Your device asks for less motion, so there is no autoplay; use the buttons.){/if}
  </p>
</div>

<style>
  .examples .btn.on { background: var(--accent); color: var(--bg); border-color: var(--accent); }
  .falk-wrap { display: flex; justify-content: center; margin: 0.8rem 0 0.4rem; overflow-x: auto; }
  .falk { display: grid; gap: 0; position: relative; }
  .legend { display: flex; flex-direction: column; justify-content: center; gap: 0.15rem; padding: 0 0.4rem; font-size: 0.72rem; font-weight: 700; line-height: 1.15; }
  .lg.a { color: var(--c-value); }
  .lg.b { color: var(--c-second); }
  .lg.c { color: var(--text); }
  .bracket { border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; pointer-events: none; margin: 2px 0; }
  .cell { display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 0.95rem; font-variant-numeric: tabular-nums; margin: 2px; border-radius: 6px; border: 2px solid transparent; background: transparent; color: var(--text); padding: 0; }
  .cell.a.hi { background: color-mix(in srgb, var(--c-value) 14%, transparent); }
  .cell.b.hi { background: color-mix(in srgb, var(--c-second) 14%, transparent); }
  .cell.a.done { background: color-mix(in srgb, var(--c-value) 28%, transparent); }
  .cell.b.done { background: color-mix(in srgb, var(--c-second) 28%, transparent); }
  .cell.a.now { background: color-mix(in srgb, var(--c-value) 50%, transparent); border-color: var(--c-value); }
  .cell.b.now { background: color-mix(in srgb, var(--c-second) 50%, transparent); border-color: var(--c-second); }
  .cell.c { cursor: pointer; font-family: inherit; background: var(--bg-sunken); }
  .cell.c:hover { border-color: var(--text-muted); }
  .cell.c:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .cell.c.sel { border-color: var(--text); background: color-mix(in srgb, var(--text) 14%, var(--bg-elev)); }
  .calc { margin: 0.6rem 0.25rem 0; padding: 0.6rem 0.8rem; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .calc p { margin: 0.1rem 0; }
  .terms { font-weight: 700; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .c-value { color: var(--c-value); font-weight: 700; }
  .c-second { color: var(--c-second); font-weight: 700; }
</style>
