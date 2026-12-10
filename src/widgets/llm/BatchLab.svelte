<script lang="ts">
  // P10.F3: static against continuous batching, and reserved against paged KV memory, on made-up request lengths (a picture, not a benchmark).
  import { LENGTHS, SLOTS, MEM, staticSchedule, continuousSchedule, memory } from './batchFns';

  type View = 'static' | 'continuous' | 'memory';
  let view = $state<View>('static');
  let t = $state(100); // iterations shown; clamped to the length of the run, so the whole run shows first

  const grids = { static: staticSchedule(LENGTHS, SLOTS), continuous: continuousSchedule(LENGTHS, SLOTS) };
  const mem = memory(MEM.lengths, MEM.reserve, MEM.block);
  const maxIts = Math.max(grids.static.its, grids.continuous.its);
  const g = $derived(view === 'memory' ? null : grids[view]);
  const tt = $derived(g ? Math.min(t, g.its) : 0);
  const usedNow = $derived(g ? g.cells.reduce((a, row) => a + row.slice(0, tt).filter((c) => c >= 0).length, 0) : 0);
  const doneNow = $derived(g ? g.finish.filter((f) => f <= tt).length : 0);
  const pct = (x: number) => (100 * x).toFixed(1);

  const CW = 12.4, X0 = 18, RH = 22;
  const setView = (v: View) => { view = v; if (v !== 'memory') t = Math.max(1, Math.min(t, maxIts)); };
  // a request's first cell in a slot gets its number
  const starts = (row: number[]) => row.map((c, i) => c >= 0 && (i === 0 || row[i - 1] !== c));
</script>

<div class="bl" data-testid="bl-root" data-view={view}>
  <div class="bl-row" role="group" aria-label="What to show">
    <button type="button" class="bl-pill" aria-pressed={view === 'static'} data-testid="bl-static" onclick={() => setView('static')}>Static batches</button>
    <button type="button" class="bl-pill" aria-pressed={view === 'continuous'} data-testid="bl-continuous" onclick={() => setView('continuous')}>Continuous</button>
    <button type="button" class="bl-pill" aria-pressed={view === 'memory'} data-testid="bl-memory" onclick={() => setView('memory')}>Memory</button>
  </div>

  {#if g}
    <p class="bl-cap">{LENGTHS.length} requests wait. Their outputs are {LENGTHS.join(', ')} tokens long. The server has {SLOTS} slots. Each column is one iteration, in which every running request writes one token. The number marks where a request starts.</p>
    <svg class="bl-svg" viewBox={`0 0 ${X0 + maxIts * CW + 4} ${SLOTS * RH + 16}`} role="img" aria-label={`Schedule of ${SLOTS} slots over ${g.its} iterations. ${view === 'static' ? 'Slots of short requests wait idle until the longest request of their batch ends.' : 'A slot takes the next waiting request as soon as it is free.'}`} data-testid="bl-svg">
      {#each g.cells as row, j (j)}
        <text x="0" y={j * RH + 14} class="bl-lab">S{j + 1}</text>
        {#each row as c, i (i)}
          {#if c >= 0}
            <rect x={X0 + i * CW} y={j * RH + 3} width={CW - 1} height={RH - 6} class="bl-c" class:alt={c % 2 === 1} class:dim={i >= tt} data-req={c} data-testid={`bl-cell-${j}-${i}`} />
            {#if starts(row)[i]}<text x={X0 + i * CW + 2} y={j * RH + 15} class="bl-num" class:dim={i >= tt}>{c + 1}</text>{/if}
          {:else}
            <rect x={X0 + i * CW} y={j * RH + 3} width={CW - 1} height={RH - 6} class="bl-idle" class:dim={i >= tt} data-testid={`bl-idle-${j}-${i}`} />
          {/if}
        {/each}
      {/each}
      <line x1={X0 + tt * CW - 0.5} x2={X0 + tt * CW - 0.5} y1="0" y2={SLOTS * RH} class="bl-now" />
      <text x={X0} y={SLOTS * RH + 12} class="bl-lab">time, in iterations: 0 to {maxIts}</text>
    </svg>
    <div class="bl-sl">
      <label for="bl-t"><span>Iterations shown</span><output for="bl-t" data-testid="bl-t">{tt} of {g.its}</output></label>
      <input id="bl-t" type="range" min="1" max={g.its} step="1" value={tt} oninput={(e) => { t = +(e.currentTarget as HTMLInputElement).value; }} data-testid="bl-t-slider" aria-valuetext={`${tt} iterations of ${g.its}`} />
    </div>
    <dl class="bl-read">
      <div><dt>Requests finished</dt><dd data-testid="bl-done">{doneNow} of {LENGTHS.length}</dd></div>
      <div><dt>Slot-iterations used</dt><dd data-testid="bl-used">{usedNow} of {tt * SLOTS}</dd></div>
      <div><dt>Whole run</dt><dd data-testid="bl-total">{g.its} iterations, {pct(g.used / (g.its * SLOTS))}% used</dd></div>
    </dl>
    <p class="bl-cap" data-testid="bl-note">
      {#if view === 'static'}A batch returns only when its longest request has finished: request 1 needs 6 iterations but waits for request 3 (9). Grey cells are idle slots.
      {:else}A free slot takes the next request at once, so no slot waits for a longer neighbour. The same {g.used} tokens take {g.its} iterations instead of {grids.static.its}.{/if}
    </p>
  {:else}
    <p class="bl-cap">Four requests hold {MEM.lengths.join(', ')} tokens now. Each square is room for one token. Filled squares hold a token.</p>
    <svg class="bl-svg" viewBox="0 0 334 205" role="img" aria-label={`Memory for four requests. Reserving ${MEM.reserve} tokens each allocates ${mem.contSlots} slots for ${mem.used} tokens. Blocks of ${MEM.block} allocate ${mem.pagedSlots} slots.`} data-testid="bl-mem-svg">
      <text x="0" y="10" class="bl-title">Reserve room for {MEM.reserve} tokens per request</text>
      {#each MEM.lengths as n, r (r)}
        {#each Array(MEM.reserve) as _, i (i)}
          <rect x={14 + i * 9.9} y={16 + r * 14} width="8.6" height="11" class={i < n ? 'bl-fill' : 'bl-empty'} />
        {/each}
        <text x="0" y={25 + r * 14} class="bl-lab">{r + 1}</text>
      {/each}
      <text x="0" y="104" class="bl-title">Paged: blocks of {MEM.block} tokens, taken as needed</text>
      {#each MEM.lengths as n, r (r)}
        {#each Array(mem.blocks[r] * MEM.block) as _, i (i)}
          <rect x={14 + i * 9.9 + Math.floor(i / MEM.block) * 2} y={110 + r * 14} width="8.6" height="11" class={i < n ? 'bl-fill' : 'bl-empty'} />
        {/each}
        <text x="0" y={119 + r * 14} class="bl-lab">{r + 1}</text>
      {/each}
      <text x="0" y="182" class="bl-lab">Squares with a frame and no fill are reserved or allocated but empty.</text>
    </svg>
    <dl class="bl-read">
      <div><dt>Tokens held</dt><dd data-testid="bl-mem-used">{mem.used}</dd></div>
      <div><dt>Reserved: slots, share used</dt><dd data-testid="bl-mem-cont">{mem.contSlots}, {pct(mem.contShare)}%</dd></div>
      <div><dt>Paged: slots, share used</dt><dd data-testid="bl-mem-paged">{mem.pagedSlots}, {pct(mem.pagedShare)}%</dd></div>
    </dl>
    <p class="bl-cap">Paging wastes at most {MEM.block - 1} slots in the last block of each request. Reserving for the longest possible text wastes what each request does not grow into.</p>
  {/if}
</div>

<style>
  .bl { max-width: 36rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.45rem; font-size: 0.84rem; }
  .bl > * { min-width: 0; }
  .bl button:focus-visible, .bl input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .bl-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .bl-pill { min-height: 44px; padding: 0.2rem 0.65rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .bl-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .bl-cap { margin: 0; color: var(--text-muted); font-size: 0.8rem; }
  .bl-svg { width: 100%; height: auto; }
  .bl-lab { font-size: 8.5px; fill: var(--text-muted); }
  .bl-title { font-size: 9.5px; font-weight: 700; fill: var(--text); }
  .bl-num { font-size: 8px; font-weight: 700; fill: var(--text); pointer-events: none; }
  .bl-c { fill: color-mix(in srgb, var(--c-value) 18%, var(--bg)); stroke: var(--c-value); stroke-width: 0.8; }
  .bl-c.alt { fill: color-mix(in srgb, var(--c-value) 34%, var(--bg)); }
  .bl-idle { fill: none; stroke: var(--c-neutral); stroke-width: 0.6; stroke-dasharray: 2 1.5; }
  .bl-c.dim, .bl-idle.dim, .bl-num.dim { opacity: 0.3; }
  .bl-now { stroke: var(--text); stroke-width: 1.2; }
  .bl-fill { fill: color-mix(in srgb, var(--c-value) 40%, var(--bg)); stroke: var(--c-value); stroke-width: 0.8; }
  .bl-empty { fill: none; stroke: var(--c-neutral); stroke-width: 0.7; }
  .bl-sl { display: grid; gap: 0.1rem; }
  .bl-sl label { display: flex; justify-content: space-between; gap: 0.5rem; font-weight: 600; font-size: 0.88rem; }
  .bl-sl output { font-family: var(--font-mono); color: var(--accent); }
  .bl-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .bl-read { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.35rem; margin: 0; }
  .bl-read div { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.25rem 0.4rem; background: var(--bg-elev); }
  .bl-read dt { font-size: 0.72rem; color: var(--text-muted); }
  .bl-read dd { margin: 0; font: 700 0.86rem var(--font-mono); overflow-wrap: anywhere; }
</style>
