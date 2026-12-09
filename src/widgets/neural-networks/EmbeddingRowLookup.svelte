<script lang="ts">
  // P4.21 signature widget: an embedding table (8 tokens x 4 numbers, made up, not trained) and a token sequence the
  // user builds. Lookup mode stacks the used rows into the output matrix (T, d) and can show the equal one-hot product;
  // Training step mode shows which rows of the table receive gradient (repeated tokens add up); Similarity mode shows
  // the rows as points (first two numbers) with the cosine similarity of a chosen pair.
  import { NAMES, V, D, MAX_T, TABLE, UPSTREAM, lookup, oneHot, matmul, gradTable, counts, cosine, fmt } from './embeddingLookupFns';

  type Mode = 'lookup' | 'train' | 'sim';
  let mode = $state<Mode>('lookup');
  let ids = $state<number[]>([0, 1, 3, 7, 0, 5]);
  let showOneHot = $state(false);
  let a = $state(1);
  let b = $state(2);

  const T = $derived(ids.length);
  const out = $derived(lookup(ids));
  const S = $derived(oneHot(ids));
  const viaMatmul = $derived(T ? matmul(S, TABLE) : []);
  const maxDiff = $derived(out.reduce((m, r, i) => Math.max(m, ...r.map((v, j) => Math.abs(v - viaMatmul[i][j]))), 0));
  const cnt = $derived(counts(ids));
  const grad = $derived(gradTable(ids));
  const usedRows = $derived(cnt.filter((c) => c > 0).length);
  const cos = $derived(cosine(TABLE[a], TABLE[b]));
  const dot = $derived(TABLE[a].reduce((s, v, i) => s + v * TABLE[b][i], 0));

  function add(i: number) { if (ids.length < MAX_T) ids = [...ids, i]; }
  function removeAt(t: number) { ids = ids.filter((_, k) => k !== t); }
  function undo() { ids = ids.slice(0, -1); }
  function clear() { ids = []; }

  const cellStyle = (v: number, grad = false) => {
    const pct = Math.min(Math.abs(v), 1) * 45;
    const col = grad ? 'var(--c-grad)' : v >= 0 ? 'var(--c-value)' : 'var(--c-neutral)';
    return `background: color-mix(in srgb, ${col} ${pct.toFixed(0)}%, var(--bg-elev));`;
  };

  // scatter: first two numbers of each row
  const SC = 90, CX = 150, CY = 115;
  const px = (v: number) => CX + v * SC;
  const py = (v: number) => CY - v * SC;
  const label = $derived(`Embedding table of ${V} tokens by ${D} numbers. Sequence: ${ids.map((i) => NAMES[i]).join(', ') || 'empty'}.`);
</script>

<div class="widget el" data-testid="el-root" data-mode={mode} data-seq={JSON.stringify(ids)} data-out={JSON.stringify(out)}
  data-onehot-out={JSON.stringify(viaMatmul)} data-grad={JSON.stringify(grad)} data-used={usedRows} data-cos={cos} data-dot={dot}
  data-maxdiff={maxDiff} data-pair={JSON.stringify([a, b])}>
  <p class="widget-hint">Tap tokens to build a sequence of up to {MAX_T} (each is a number, its id). Tap a token in the sequence to remove it.</p>
  <div class="widget-row" role="group" aria-label="Add a token to the sequence">
    {#each NAMES as n, i (i)}
      <button type="button" class="btn btn-small" data-testid={`el-add-${i}`} aria-label={`Add ${n}, id ${i}`} disabled={T >= MAX_T} onclick={() => add(i)}>{n} <span class="id">{i}</span></button>
    {/each}
  </div>
  <div class="seq" data-testid="el-seq" role="group" aria-label="Current sequence of ids">
    {#each ids as i, t (t)}
      <button type="button" class="chip" data-testid={`el-chip-${t}`} aria-label={`Remove ${NAMES[i]}, id ${i}, position ${t}`} onclick={() => removeAt(t)}>t={t} {NAMES[i]} &times;</button>
    {/each}
    {#if T === 0}<span class="empty">empty: add a token above</span>{/if}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="el-undo" disabled={T === 0} onclick={undo}>Remove last</button>
    <button type="button" class="btn btn-small" data-testid="el-clear" disabled={T === 0} onclick={clear}>Clear</button>
  </div>

  <div class="widget-row" role="group" aria-label="View">
    <button type="button" class="btn btn-small" class:active={mode === 'lookup'} aria-pressed={mode === 'lookup'} data-testid="el-mode-lookup" onclick={() => (mode = 'lookup')}>Lookup</button>
    <button type="button" class="btn btn-small" class:active={mode === 'train'} aria-pressed={mode === 'train'} data-testid="el-mode-train" onclick={() => (mode = 'train')}>Training step</button>
    <button type="button" class="btn btn-small" class:active={mode === 'sim'} aria-pressed={mode === 'sim'} data-testid="el-mode-sim" onclick={() => (mode = 'sim')}>Similarity</button>
  </div>

  <div class="cap" id="el-table-cap">Embedding table <b>E</b>, shape (V, d) = ({V}, {D}). Row = id. Blue = positive, grey = negative, the number is always shown.</div>
  <div class="grid tbl" role="table" aria-label={label}>
    {#each NAMES as n, i (i)}
      <div class="rowwrap" class:used={cnt[i] > 0} role="row" data-testid={`el-row-${i}`} data-used={cnt[i]}>
        <span class="rname" role="rowheader"><b>{i}</b> {n}</span>
        {#each TABLE[i] as v, j (j)}<span class="c" role="cell" style={cellStyle(v)}>{fmt(v)}</span>{/each}
        <span class="badge" aria-label={cnt[i] > 0 ? `used ${cnt[i]} times` : 'not used'}>{cnt[i] > 0 ? `×${cnt[i]}` : '–'}</span>
      </div>
    {/each}
  </div>

  {#if mode === 'lookup'}
    <div class="panel">
      <div class="widget-row">
        <button type="button" class="btn btn-small" class:active={showOneHot} aria-pressed={showOneHot} data-testid="el-onehot" onclick={() => (showOneHot = !showOneHot)}>Show one-hot &times; E</button>
      </div>
      {#if T === 0}
        <p class="widget-hint">No tokens yet: the output would have shape (0, {D}).</p>
      {:else}
        {#if showOneHot}
          <div class="cap">One-hot matrix <b>S</b>, shape (T, V) = ({T}, {V}). Each row has a single 1 at the id.</div>
          <div class="grid oh" data-testid="el-oh">
            {#each S as row, t (t)}
              <div class="orow"><span class="rname">t={t}</span>{#each row as v, k (k)}<span class="o" class:one={v === 1}>{v}</span>{/each}</div>
            {/each}
          </div>
        {/if}
        <div class="cap">Output, shape (T, d) = ({T}, {D}): row t is the row of E picked by the id at position t.{showOneHot ? ` S @ E gives exactly the same numbers (largest difference ${fmt(maxDiff, 1)}).` : ' Indexing copies the rows; nothing is multiplied.'}</div>
        <div class="grid outg" data-testid="el-output">
          {#each out as r, t (t)}
            <div class="orow"><span class="rname">t={t} {NAMES[ids[t]]}</span>{#each r as v, j (j)}<span class="c" style={cellStyle(v)}>{fmt(v)}</span>{/each}</div>
          {/each}
        </div>
      {/if}
    </div>
  {:else if mode === 'train'}
    <div class="panel">
      {#if T === 0}
        <p class="widget-hint">Add tokens to see which rows would receive gradient.</p>
      {:else}
        <div class="cap">Gradient arriving at each output row, <b>G</b>, shape (T, d) (made up; in a network it comes from the layers above).</div>
        <div class="grid outg" data-testid="el-upstream">
          {#each ids as id, t (t)}
            <div class="orow"><span class="rname">t={t} {NAMES[id]}</span>{#each UPSTREAM[t] as v, j (j)}<span class="c g" style={cellStyle(v, true)}>{fmt(v)}</span>{/each}</div>
          {/each}
        </div>
        <div class="cap">Gradient of the table, <b>S&#7511;G</b>, shape ({V}, {D}): each position adds its row of G to the row it used. <b>{usedRows}</b> of {V} rows get a gradient.</div>
        <div class="grid tbl" data-testid="el-grad">
          {#each NAMES as n, i (i)}
            <div class="rowwrap" class:used={cnt[i] > 0} data-testid={`el-grad-${i}`}>
              <span class="rname"><b>{i}</b> {n}</span>
              {#each grad[i] as v, j (j)}<span class="c g" class:zero={cnt[i] === 0} style={cellStyle(v, true)}>{fmt(v)}</span>{/each}
              <span class="badge">{cnt[i] === 0 ? 'none' : cnt[i] > 1 ? `sum of ${cnt[i]}` : 'one'}</span>
            </div>
          {/each}
        </div>
        <p class="widget-hint">A plain gradient step changes only the rows with a gradient. A repeated token gets the sum of its positions' gradients.</p>
      {/if}
    </div>
  {:else}
    <div class="panel">
      <div class="widget-row">
        <label class="sel">A (circle) <select data-testid="el-a" bind:value={a}>{#each NAMES as n, i (i)}<option value={i}>{n}</option>{/each}</select></label>
        <label class="sel">B (diamond) <select data-testid="el-b" bind:value={b}>{#each NAMES as n, i (i)}<option value={i}>{n}</option>{/each}</select></label>
      </div>
      <svg viewBox="0 0 300 230" class="sc" role="img" aria-label={`Rows of the table as points, using the first two numbers. Pair: ${NAMES[a]} and ${NAMES[b]}, cosine similarity ${fmt(cos, 2)}.`}>
        <line class="axis" x1="10" y1={CY} x2="290" y2={CY} />
        <line class="axis" x1={CX} y1="6" x2={CX} y2="224" />
        <line class="pair" x1={px(TABLE[a][0])} y1={py(TABLE[a][1])} x2={px(TABLE[b][0])} y2={py(TABLE[b][1])} />
        {#each TABLE as r, i (i)}
          {#if i === a && i === b}
            <circle class="pt A" cx={px(r[0])} cy={py(r[1])} r="7" />
            <rect class="pt B" x={px(r[0]) - 5} y={py(r[1]) - 5} width="10" height="10" transform={`rotate(45 ${px(r[0])} ${py(r[1])})`} />
          {:else if i === a}
            <circle class="pt A" cx={px(r[0])} cy={py(r[1])} r="7" />
          {:else if i === b}
            <rect class="pt B" x={px(r[0]) - 6} y={py(r[1]) - 6} width="12" height="12" transform={`rotate(45 ${px(r[0])} ${py(r[1])})`} />
          {:else}
            <circle class="pt" cx={px(r[0])} cy={py(r[1])} r="4" />
          {/if}
          <text class="lab" x={px(r[0]) + 10} y={py(r[1]) + 4}>{NAMES[i]}</text>
        {/each}
        <text class="ax" x="294" y="226" text-anchor="end">number 0 &rarr;</text>
        <text class="ax" x="4" y="12">number 1 &uarr;</text>
      </svg>
      <p class="readout" data-testid="el-cos">Cosine similarity of <b>{NAMES[a]}</b> and <b>{NAMES[b]}</b> (all {D} numbers): <b>{fmt(cos, 2)}</b>. Dot product: {fmt(dot, 2)}.</p>
      <p class="widget-hint">The picture shows only the first two of the {D} numbers, so it can differ a little from the cosine. These values were made up to form groups; a real table gets its groups from training.</p>
    </div>
  {/if}
</div>

<style>
  .el .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .id { font-size: 0.7rem; color: var(--text-muted); margin-left: 2px; }
  .seq { display: flex; flex-wrap: wrap; gap: 4px; margin: 0.35rem 0; min-height: 2rem; }
  .chip { font: inherit; font-size: 0.8rem; padding: 3px 8px; border-radius: 999px; border: 1.5px solid var(--c-value); background: var(--bg-elev); color: var(--text); cursor: pointer; }
  .chip:focus-visible, .btn:focus-visible, select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .empty { font-size: 0.85rem; color: var(--text-muted); align-self: center; }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin: 0.5rem 0 0.25rem; }
  .grid { display: flex; flex-direction: column; gap: 2px; }
  .rowwrap, .orow { display: grid; grid-template-columns: 4.4rem repeat(4, minmax(0, 1fr)); gap: 2px; align-items: center; }
  .rowwrap { grid-template-columns: 4.4rem repeat(4, minmax(0, 1fr)) 4.2rem; }
  .oh .orow { grid-template-columns: 2.4rem repeat(8, minmax(0, 1fr)); }
  .rname { font-size: 0.78rem; white-space: nowrap; overflow: hidden; text-overflow: clip; }
  .c { font-size: 0.78rem; font-variant-numeric: tabular-nums; text-align: center; padding: 3px 0; border-radius: 3px; border: 1px solid var(--c-grid); }
  .c.g { color: var(--c-grad); font-weight: 600; }
  .c.zero { opacity: 0.55; font-weight: 400; }
  .rowwrap.used .rname { font-weight: 700; }
  .rowwrap.used .c { border-color: var(--c-value); border-width: 2px; padding: 2px 0; }
  .rowwrap.used .c.g { border-color: var(--c-grad); }
  .badge { font-size: 0.72rem; color: var(--text-muted); text-align: center; white-space: nowrap; }
  .rowwrap.used .badge { color: var(--text); font-weight: 700; }
  .o { font-size: 0.7rem; text-align: center; padding: 2px 0; border: 1px solid var(--c-grid); border-radius: 3px; color: var(--text-muted); }
  .o.one { background: var(--c-value); color: var(--bg); font-weight: 700; border-color: var(--c-value); }
  .panel { margin-top: 0.4rem; }
  .sel { font-size: 0.85rem; display: inline-flex; gap: 6px; align-items: center; }
  select { font: inherit; font-size: 0.85rem; padding: 3px 4px; background: var(--bg-elev); color: var(--text); border: 1px solid var(--c-grid); border-radius: 6px; }
  .sc { display: block; width: 100%; max-width: 420px; height: auto; margin: 0.3rem auto; }
  .axis { stroke: var(--c-grid); stroke-width: 1; }
  .pair { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 4 3; }
  .pt { fill: var(--c-neutral); }
  .pt.A { fill: var(--c-value); stroke: var(--text); stroke-width: 1.5; }
  .pt.B { fill: var(--c-second); stroke: var(--text); stroke-width: 1.5; }
  .lab { font-size: 12px; fill: var(--text); }
  .ax { font-size: 11px; fill: var(--text-muted); }
  .readout { font-size: 0.92rem; margin: 0.2rem 0; }
  :global(html[data-lite='true']) .el * { transition: none; animation: none; }
</style>
