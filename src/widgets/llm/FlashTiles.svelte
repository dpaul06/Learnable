<script lang="ts">
  // P10.C4 signature widget: tiled attention with an online softmax, stepped block by block, with a counter of
  // the numbers that cross the HBM boundary for the plain code and for the tiled code. Computed, not guessed.
  import { onDestroy } from 'svelte';
  import { T, D, BYTES, buildSteps, stateAt, tiledElements, standardElements, plainAttention } from './FlashTilesFns';

  let b = $state(2);
  let causal = $state(false);
  let done = $state(0);
  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | null = null;
  let isLite = $state(false);
  $effect(() => { isLite = document.documentElement.dataset.lite === 'true'; });

  const steps = $derived(buildSteps(b, causal));
  const total = $derived(steps.length);
  const st = $derived(stateAt(b, causal, done));
  const tiled = $derived(tiledElements(b, causal, done));
  const tiledAll = $derived(tiledElements(b, causal, total));
  const plain = standardElements();
  const finished = $derived(done >= total);
  const cur = $derived(st.cur);
  const blockRows = $derived(cur ? Array.from({ length: b }, (_, r) => cur.i * b + r) : []);
  const diff = $derived.by(() => {
    if (!finished) return null;
    const ref = plainAttention(causal);
    let m = 0;
    for (let i = 0; i < T; i++) for (let c = 0; c < D; c++) m = Math.max(m, Math.abs(st.out[i][c] - ref[i][c]));
    return m;
  });

  const f2 = (x: number) => (Math.abs(x) < 0.005 ? '0.00' : x.toFixed(2)).replace('-', '−');
  const fm = (x: number) => (x === -Infinity ? '−∞' : String(x).replace('-', '−'));
  const fi = (n: number) => n.toLocaleString('en-US');

  function stop() { playing = false; if (timer) { clearInterval(timer); timer = null; } }
  function step() { if (done < total) done += 1; if (done >= total) stop(); }
  function back() { stop(); if (done > 0) done -= 1; }
  function reset() { stop(); done = 0; }
  function toEnd() { stop(); done = total; }
  function play() {
    if (playing) { stop(); return; }
    if (done >= total) done = 0;
    playing = true;
    timer = setInterval(step, 900);
  }
  function setB(v: number) { stop(); b = v; done = 0; }
  function setCausal(v: boolean) { stop(); causal = v; done = 0; }
  onDestroy(stop);

  const X0 = 26, Y0 = 20, C = 34;
  type Cell = 'todo' | 'done' | 'cur' | 'skip';
  function cellKind(i: number, j: number): Cell {
    const idx = steps.findIndex((s) => s.i === i && s.j === j);
    if (idx < 0) return 'skip';
    if (idx < done - 1) return 'done';
    if (idx === done - 1) return 'cur';
    return 'todo';
  }

  const desc = $derived.by(() => {
    if (done === 0) return `Start. Nothing has moved yet. The plain code moves ${fi(plain)} numbers (${fi(plain * BYTES)} bytes) for this example. Press Step to run the tiled code.`;
    const c = cur!;
    const first = steps.findIndex((s) => s.i === c.i) === done - 1;
    const last = done === total || steps[done].i !== c.i;
    const parts = [`Step ${done} of ${total}.`];
    if (first) parts.push(`Load query block ${c.i + 1} (rows ${c.i * b} to ${c.i * b + b - 1}) into SRAM.`);
    parts.push(`Load key and value block ${c.j + 1} (tokens ${c.j * b} to ${c.j * b + b - 1}). The ${b}×${b} scores exist only on chip.`);
    const rescaled = blockRows.some((r) => st.rows[r].alpha !== null && (st.rows[r].alpha as number) < 1);
    parts.push(rescaled ? 'Where a new maximum appeared, the old sum and output are shrunk by the rescale factor.' : (first ? 'First block for these rows: the maximum starts here, nothing to shrink.' : 'No row found a new maximum, so nothing is shrunk.'));
    if (last) parts.push('Divide by the sum and write the output rows to HBM once.');
    return parts.join(' ');
  });
  const aria = $derived(`Tiled attention for ${T} tokens in blocks of ${b}${causal ? ' with a causal mask' : ''}. ${desc} Numbers moved so far: tiled ${fi(tiled)} of ${fi(tiledAll)}; plain code ${fi(plain)}.`);
  const barW = (n: number) => Math.max(2, (300 * n) / plain);
</script>

<div class="ft" data-testid="ft-root" data-b={b} data-causal={causal} data-done={done} data-total={total} data-tiled={tiled} data-plain={plain}>
  <div class="title">Block size <span class="sub">(tokens per block) and mask</span></div>
  <div class="row">
    <button type="button" class="pill" aria-pressed={b === 2} data-testid="ft-b2" onclick={() => setB(2)}>2</button>
    <button type="button" class="pill" aria-pressed={b === 4} data-testid="ft-b4" onclick={() => setB(4)}>4</button>
    <button type="button" class="pill wide" aria-pressed={!causal} data-testid="ft-full" onclick={() => setCausal(false)}>All pairs</button>
    <button type="button" class="pill wide" aria-pressed={causal} data-testid="ft-causal" onclick={() => setCausal(true)}>Causal mask</button>
  </div>

  <div class="row ctl">
    <button type="button" class="pill wide" disabled={done === 0} data-testid="ft-back" onclick={back}>Back</button>
    <button type="button" class="pill wide primary" disabled={finished} data-testid="ft-step" onclick={step}>Step</button>
    {#if !isLite}
      <button type="button" class="pill wide" data-testid="ft-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
    <button type="button" class="pill wide" disabled={finished} data-testid="ft-end" onclick={toEnd}>To the end</button>
    <button type="button" class="pill wide" disabled={done === 0} data-testid="ft-reset" onclick={reset}>Reset</button>
  </div>

  <svg class="plot" viewBox="0 0 320 {Y0 + T * C + 6}" role="img" aria-label={aria} data-testid="ft-plot">
    <text x={X0 + (T * C) / 2} y="11" class="t dim" text-anchor="middle">keys and values: tokens 0 to {T - 1}</text>
    {#each Array(T) as _, r}
      <text x={X0 - 5} y={Y0 + r * C + C / 2 + 4} class="t dim" text-anchor="end">q{r}</text>
    {/each}
    {#each Array(T) as _, r}
      {#each Array(T) as __, k}
        {@const bi = Math.floor(r / b)}
        {@const bj = Math.floor(k / b)}
        {@const kind = cellKind(bi, bj)}
        <rect x={X0 + k * C} y={Y0 + r * C} width={C} height={C} class={`cell ${kind}`} data-kind={r === bi * b && k === bj * b ? kind : undefined} data-testid={r === bi * b && k === bj * b ? `ft-cell-${bi}-${bj}` : undefined} />
        {#if kind === 'cur'}
          <text x={X0 + k * C + C / 2} y={Y0 + r * C + C / 2 + 4} class="t num" text-anchor="middle">{st.s[r - bi * b]?.[k - bj * b] == null ? '–' : fm(st.s[r - bi * b][k - bj * b] as number)}</text>
        {:else if kind === 'skip'}
          <text x={X0 + k * C + C / 2} y={Y0 + r * C + C / 2 + 4} class="t dim" text-anchor="middle">×</text>
        {/if}
      {/each}
    {/each}
    {#each Array(T / b + 1) as _, g}
      <line x1={X0 + g * b * C} y1={Y0} x2={X0 + g * b * C} y2={Y0 + T * C} class="grid" />
      <line x1={X0} y1={Y0 + g * b * C} x2={X0 + T * C} y2={Y0 + g * b * C} class="grid" />
    {/each}
  </svg>
  <p class="legend">Muted blue: block already processed. Solid blue with numbers: the scores of the current block, which exist only on chip. Grey: not yet. ×: skipped, not even loaded.{causal ? ' A dash is a masked score.' : ''}</p>

  <p class="desc" data-testid="ft-desc" aria-live="polite">{desc}</p>

  {#if cur}
    <div class="tw">
      <table class="tbl" data-testid="ft-table">
        <thead><tr><th>row</th><th>max</th><th>rescale</th><th>sum</th><th>output so far</th></tr></thead>
        <tbody>
          {#each blockRows as r}
            {@const x = st.rows[r]}
            <tr data-testid={`ft-row-${r}`}>
              <td>q{r}</td>
              <td>{fm(x.m)}</td>
              <td data-testid={`ft-alpha-${r}`}>{x.alpha === null ? 'start' : `×${f2(x.alpha)}`}</td>
              <td>{f2(x.l)}</td>
              <td>{f2(x.o[0])}, {f2(x.o[1])}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="note">rescale: exp(old max − new max). output so far: weighted sum of value rows, not yet divided by the sum.</p>
  {/if}

  <div class="meter" data-testid="ft-meter">
    <p class="verdict">Numbers moved between HBM and SRAM ({BYTES} bytes each)</p>
    <svg viewBox="0 0 320 70" class="bars" role="img" aria-label={`Plain code: ${fi(plain)} numbers. Tiled code so far: ${fi(tiled)} numbers.`}>
      <text x="0" y="11" class="t dim">plain: {fi(plain)} numbers = {fi(plain * BYTES)} bytes</text>
      <rect x="0" y="16" width="300" height="12" class="bplain" />
      <text x="0" y="46" class="t dim">tiled so far: {fi(tiled)} = {fi(tiled * BYTES)} bytes</text>
      <rect x="0" y="51" width={barW(tiled)} height="12" class="btiled" />
    </svg>
    <dl class="stats">
      <div class="st"><dt>Plain code, all</dt><dd data-testid="ft-plain">{fi(plain)}</dd></div>
      <div class="st"><dt>Tiled code, all steps</dt><dd data-testid="ft-tiledall">{fi(tiledAll)}</dd></div>
      <div class="st"><dt>Plain ÷ tiled</dt><dd data-testid="ft-ratio">{(plain / tiledAll).toFixed(2)}×</dd></div>
    </dl>
    <p class="note">Plain: Q, K, V in and O out ({4 * T * D}), the scores and the probabilities out and in ({4 * T * T}). Tiled: Q once, K and V once per processed block pair, O once, and {T} statistics. Scale, mask and dropout are not counted.</p>
  </div>

  {#if finished}
    <p class="verdict" data-testid="ft-done">Finished. Largest difference from plain attention: <b data-testid="ft-diff">{diff === 0 ? '0' : diff!.toExponential(1)}</b>. Equal up to rounding.</p>
  {/if}
</div>

<style>
  .ft { max-width: 32rem; margin-inline: auto; }
  .ft button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .title { margin: 0.6rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .row.ctl { margin-top: 0.5rem; }
  .pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .pill[disabled] { opacity: 0.45; cursor: not-allowed; }
  .pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .pill.primary { border-color: var(--c-value); }
  .plot { display: block; width: 100%; height: auto; margin-top: 0.5rem; }
  .t { font: 10.5px var(--font-mono, monospace); fill: var(--text); }
  .t.dim { fill: var(--text-muted); }
  .t.num { font-weight: 700; fill: var(--bg); }
  .cell { stroke: none; }
  .cell.todo { fill: color-mix(in srgb, var(--c-neutral) 12%, transparent); }
  .cell.done { fill: color-mix(in srgb, var(--c-value) 30%, transparent); }
  .cell.cur { fill: var(--c-value); }
  .cell.skip { fill: color-mix(in srgb, var(--c-neutral) 32%, transparent); }
  .grid { stroke: var(--c-neutral); stroke-width: 1; }
  .legend { margin: 0.2rem 0; font-size: 0.78rem; color: var(--text-muted); }
  .desc { margin: 0.3rem 0; font-size: 0.9rem; }
  .tw { overflow-x: auto; }
  .tbl { border-collapse: collapse; width: 100%; font: 0.78rem var(--font-mono, monospace); font-variant-numeric: tabular-nums; }
  .tbl th, .tbl td { border-bottom: 1px solid var(--border); padding: 0.2rem 0.25rem; text-align: left; white-space: nowrap; }
  .tbl th { font-weight: 600; color: var(--text-muted); }
  .meter { margin-top: 0.4rem; }
  .verdict { margin: 0.4rem 0 0.1rem; font-size: 0.9rem; }
  .bars { display: block; width: 100%; height: auto; }
  .bplain { fill: none; stroke: var(--c-neutral); }
  .btiled { fill: var(--c-value); }
  .stats { display: grid; grid-template-columns: 1fr; gap: 0.1rem; margin: 0.3rem 0; }
  .st { display: flex; justify-content: space-between; gap: 0.5rem; border-bottom: 1px solid var(--border); padding: 0.15rem 0; }
  dt { font-size: 0.82rem; }
  dd { margin: 0; font: 0.85rem var(--font-mono); font-variant-numeric: tabular-nums; }
  .note { margin: 0.3rem 0 0; font-size: 0.78rem; color: var(--text-muted); overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .ft * { transition: none; animation: none; }
</style>
