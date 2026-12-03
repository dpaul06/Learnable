<script lang="ts">
  // P6.6: truncated BPTT. A sequence of 16 steps is cut into chunks of k steps and the hidden state is carried between chunks but
  // detached. The grid shows, for a loss at step i (row), which earlier steps j (column) still receive a gradient from it.
  import Slider from '../kit/Slider.svelte';
  import { T_MAP, reaches, truncStats } from './bpttFns';

  let k = $state(4);
  let d = $state(6);
  const st = $derived(truncStats(k, d));
  const rows = Array.from({ length: T_MAP }, (_, i) => i);
  const CELL = 17;
  const LEFT = 26;
  const TOP = 6;
  const W = LEFT + T_MAP * CELL + 2;
  const H = TOP + T_MAP * CELL + 22;
  const atDOk = $derived(st.atD > 0);
</script>

<div class="widget tm" data-testid="tm-root" data-k={k} data-d={d} data-pairs={st.pairs} data-atd={st.atD}>
  <div class="widget-controls two">
    <Slider label="Chunk length k (steps kept)" bind:value={k} min={1} max={T_MAP} step={1} digits={0} format={(v) => String(Math.round(v))} />
    <Slider label="Distance d between a loss and the input it depends on" bind:value={d} min={1} max={T_MAP - 1} step={1} digits={0} format={(v) => String(Math.round(v))} />
  </div>

  <svg class="map" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Grid of 16 by 16 cells. A filled cell at row i and column j means that a loss at step i sends a gradient to step j. With chunks of ${k} steps, ${st.pairs} of ${st.total} cells are filled. Cells at distance ${d} are marked with a dot: ${st.atD} of them are filled.`}>
    {#each rows as i (i)}
      <text class="lab" x={LEFT - 4} y={TOP + i * CELL + 12} text-anchor="end">{i + 1}</text>
      {#each rows as j (j)}
        {#if j <= i}
          <rect class="cell" class:on={reaches(i, j, k)} x={LEFT + j * CELL} y={TOP + i * CELL} width={CELL - 1} height={CELL - 1} />
          {#if i - j === d}<circle class="dot" class:ok={reaches(i, j, k)} cx={LEFT + j * CELL + (CELL - 1) / 2} cy={TOP + i * CELL + (CELL - 1) / 2} r="2.6" />{/if}
        {/if}
      {/each}
    {/each}
    {#each rows as j (j)}
      {#if j % 5 === 0 || j === T_MAP - 1}<text class="lab" x={LEFT + j * CELL + CELL / 2} y={TOP + T_MAP * CELL + 12} text-anchor="middle">{j + 1}</text>{/if}
    {/each}
    <text class="lab" x={LEFT + (T_MAP * CELL) / 2} y={H - 1} text-anchor="middle">earlier step j</text>
  </svg>
  <p class="widget-hint">Rows: the step i where a loss is computed. Columns: the earlier step j. Filled orange cell: the gradient of the loss at i reaches step j. Empty cell: it was cut. A dot marks the cells at distance d (dark dot: reached, open dot: cut).</p>

  <ul class="readouts">
    <li><span>Hidden states kept for the backward pass</span><b data-testid="tm-kept">{st.kept} of {T_MAP}</b></li>
    <li><span>Longest distance that gets a gradient</span><b data-testid="tm-long">{st.longest} steps</b></li>
    <li><span>Cells reached</span><b data-testid="tm-pairs">{st.pairs} of {st.total}</b></li>
    <li><span>Losses that can reach back {d} steps</span><b data-testid="tm-atd">{st.atD} of {T_MAP - d}</b></li>
  </ul>
  <p class="status" data-testid="tm-verdict" aria-live="polite">{atDOk ? (st.atD === T_MAP - d ? `Every loss that has an input ${d} steps back can learn from it.` : `Only some losses (${st.atD} of ${T_MAP - d}) can learn from an input ${d} steps back: the others sit too near the start of their chunk.`) : `No loss can learn from an input ${d} steps back: the chunk of ${k} steps is too short.`}</p>
</div>

<style>
  .tm .map { display: block; width: 100%; max-width: 22rem; height: auto; margin: 0.5rem auto 0; }
  .cell { fill: none; stroke: var(--c-grid); stroke-width: 1; }
  .cell.on { fill: var(--c-grad); fill-opacity: 0.75; stroke: none; }
  .dot { fill: var(--bg-elev); stroke: var(--text); stroke-width: 1.3; }
  .dot.ok { fill: var(--text); }
  .lab { font-size: 9px; fill: var(--text-muted); font-family: var(--font-mono); }
  .readouts { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
</style>
