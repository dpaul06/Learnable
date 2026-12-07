<script lang="ts">
  // P7.13 signature widget: attention patterns as T x T tables of allowed cells (rows = queries, columns = keys).
  // Hatched cells are blocked. Controls: pattern, causal or not, T, window, dilation gap, stride, global tokens, random
  // keys and seed. Counter: allowed cells against the full table. "Reach": pick a query (arrow keys or tap) and see which
  // tokens it can draw on after 1..4 layers, computed by composing the pattern (efficientFns.ts). Nothing is trained.
  import Slider from '../kit/Slider.svelte';
  import {
    PATTERNS, usesParam, allowedMatrix, countCells, fullCells, rowCount, reachByLayer, countTrue, type Pattern,
  } from './efficientFns';

  let pattern = $state<Pattern>('window');
  let causal = $state(true);
  let T = $state(16);
  let w = $state(4);
  let s = $state(2);
  let l = $state(4);
  let g = $state(1);
  let r = $state(2);
  let seed = $state(0);
  let layers = $state(3);
  let q = $state(15);

  const params = $derived({ T, causal, w, s, l, g, r, seed });
  const A = $derived(allowedMatrix(pattern, params));
  const cells = $derived(countCells(A));
  const full = $derived(fullCells(T, causal));
  const reach = $derived(reachByLayer(A, q, 4));
  const counts = $derived(reach.map(countTrue));
  const own = $derived(rowCount(A, q));
  const sizeLabel = $derived(PATTERNS.find((p) => p.id === pattern)?.label ?? '');

  const W = 330;
  const LEFT = 40;
  const TOP = 16;
  const cell = $derived(Math.floor((W - LEFT - 4) / T));
  const side = $derived(cell * T);
  const STRIP = 11;
  const GAP = 3;
  const H = $derived(TOP + side + 8 + 4 * (STRIP + GAP) + 2);
  const tick = (i: number) => i % 4 === 0 || i === T - 1;

  function setT(n: number) {
    T = n;
    w = Math.min(w, n);
    l = Math.min(l, Math.floor(n / 2));
    q = Math.min(q, n - 1);
  }
  function setPattern(p: Pattern) {
    pattern = p;
  }
  function move(d: number) {
    q = Math.max(0, Math.min(T - 1, q + d));
  }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') move(-1);
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') move(1);
    else if (e.key === 'Home') q = 0;
    else if (e.key === 'End') q = T - 1;
    else return;
    e.preventDefault();
  }
  function onPointer(e: PointerEvent) {
    const svg = e.currentTarget as SVGSVGElement;
    const box = svg.getBoundingClientRect();
    const y = ((e.clientY - box.top) / box.height) * H;
    const i = Math.floor((y - TOP) / cell);
    if (i >= 0 && i < T) q = i;
  }
  const idx = $derived(Array.from({ length: T }, (_, i) => i));
</script>

<div class="widget ap" data-testid="ap-root" data-pattern={pattern} data-causal={causal} data-t={T} data-cells={cells} data-full={full} data-query={q} data-layers={layers} data-reach={counts.join(',')}>
  <div class="ap-group" role="group" aria-label="Attention pattern">
    <div class="widget-row">
      {#each PATTERNS as p (p.id)}
        <button type="button" class="btn btn-small" aria-pressed={pattern === p.id} data-testid={`ap-pat-${p.id}`} onclick={() => setPattern(p.id)}>{p.label}</button>
      {/each}
    </div>
  </div>
  <div class="ap-group" role="group" aria-label="Mask direction and length">
    <div class="widget-row">
      <button type="button" class="btn btn-small" aria-pressed={causal} data-testid="ap-causal" onclick={() => { causal = !causal; }}>Causal: {causal ? 'on' : 'off'}</button>
      {#each [16, 24, 32] as n (n)}
        <button type="button" class="btn btn-small" aria-pressed={T === n} data-testid={`ap-T-${n}`} onclick={() => setT(n)}>T = {n}</button>
      {/each}
    </div>
  </div>

  <div class="ap-sliders">
    {#if usesParam(pattern, 'w')}
      <Slider label={causal ? 'Window w (keys per query)' : 'Window w (w + 1 keys if w is even)'} bind:value={w} min={1} max={T} step={1} digits={0} />
    {/if}
    {#if usesParam(pattern, 's')}
      <Slider label="Gap between keys" bind:value={s} min={1} max={6} step={1} digits={0} />
    {/if}
    {#if usesParam(pattern, 'l')}
      <Slider label="Stride l" bind:value={l} min={2} max={Math.floor(T / 2)} step={1} digits={0} />
    {/if}
    {#if usesParam(pattern, 'g')}
      <Slider label="Global tokens g" bind:value={g} min={0} max={4} step={1} digits={0} />
    {/if}
    {#if usesParam(pattern, 'r')}
      <Slider label="Random keys, up to r" bind:value={r} min={0} max={6} step={1} digits={0} />
      <Slider label="Seed" bind:value={seed} min={0} max={99} step={1} digits={0} />
    {/if}
    <Slider label="Layers to follow" bind:value={layers} min={1} max={4} step={1} digits={0} />
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="ap-board" role="group" tabindex="0" aria-label={`${sizeLabel} pattern, ${T} by ${T}. Rows are queries, columns are keys. Arrow keys move the selected query.`} onkeydown={onKey} data-testid="ap-board">
    <svg class="ap-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Table of allowed cells. Hatched cells are blocked. Query ${q} is selected.`} onpointerdown={onPointer}>
      <defs>
        <pattern id="ap-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" class="ap-hbg" />
          <line x1="0" y1="0" x2="0" y2="5" class="ap-hline" />
        </pattern>
      </defs>
      <text class="ap-ax" x={LEFT - 4} y="10" text-anchor="end">query ↓</text>
      <text class="ap-ax" x={LEFT + 2} y="10">key →</text>
      {#each idx as i (i)}
        {#if tick(i)}
          <text class="ap-tk" class:on={i === q} x={LEFT - 4} y={TOP + cell * i + cell / 2 + 3} text-anchor="end">{i}</text>
        {/if}
        {#each A[i] as ok, j (j)}
          {#if ok}
            <rect x={LEFT + cell * j} y={TOP + cell * i} width={cell} height={cell} class="ap-c" class:sel={i === q} data-testid={`ap-cell-${i}-${j}`} data-blocked="false" />
          {:else}
            <rect x={LEFT + cell * j} y={TOP + cell * i} width={cell} height={cell} class="ap-c ap-blk" data-testid={`ap-cell-${i}-${j}`} data-blocked="true" />
          {/if}
        {/each}
      {/each}
      {#each idx as j (j)}
        {#if tick(j)}
          <text class="ap-tk" x={LEFT + cell * j + cell / 2} y={TOP + side + 8} text-anchor="middle" dy="0">{j}</text>
        {/if}
      {/each}
      <rect x={LEFT - 0.5} y={TOP + cell * q - 0.5} width={side + 1} height={cell + 1} class="ap-sel" />
      {#each [0, 1, 2, 3] as k (k)}
        {#if k < layers}
          <text class="ap-tk" x={LEFT - 4} y={TOP + side + 20 + k * (STRIP + GAP) + STRIP - 2} text-anchor="end">L = {k + 1}</text>
          {#each reach[k] as ok, j (j)}
            <rect x={LEFT + cell * j} y={TOP + side + 20 + k * (STRIP + GAP)} width={cell} height={STRIP} class="ap-c" class:ap-on={ok} class:ap-blk={!ok} data-testid={`ap-reach-${k}-${j}`} data-reached={ok} />
          {/each}
          <rect x={LEFT + cell * q} y={TOP + side + 20 + k * (STRIP + GAP)} width={cell} height={STRIP} class="ap-self" />
        {/if}
      {/each}
    </svg>
  </div>

  <div class="widget-row ap-move">
    <button type="button" class="btn btn-small" data-testid="ap-up" aria-label="Previous query" onclick={() => move(-1)}>Query ▲</button>
    <button type="button" class="btn btn-small" data-testid="ap-down" aria-label="Next query" onclick={() => move(1)}>Query ▼</button>
  </div>

  <p class="ap-status" data-testid="ap-status" aria-live="polite">
    <b>{cells} of {T * T} cells computed</b> ({((100 * cells) / (T * T)).toFixed(0)}% of the square). The full {causal ? 'causal ' : ''}table has {full}, so this pattern computes <b>{((100 * cells) / full).toFixed(0)}%</b> of it.
    Query {q} reads {own} keys in one layer; after {layers} layer{layers === 1 ? '' : 's'} it can draw on <b>{counts[layers - 1]} of {T}</b> tokens.
  </p>
  <p class="ap-note">Hatched cells are blocked: that query does not read that key. The lower strips show, for the selected query (outlined), the tokens its output can depend on after 1, 2, … layers, computed by composing the pattern layer by layer. A hatched strip cell is a token it cannot reach. Positions are numbered from 0, as in the code cells. Click or tap a row, or use the arrow keys.</p>
  {#if pattern === 'strided' || pattern === 'fixed'}
    <p class="ap-note">Strided and Fixed draw the union of the two parts of the Sparse Transformer pattern (a merged head). The fixed pattern uses one summary position per block.</p>
  {/if}
</div>

<style>
  .ap { --on: #ffffff; --hl: #8d929d; }
  :global([data-theme='dark']) .ap { --on: #0b1020; }
  .ap-group { margin-bottom: 0.3rem; }
  .ap .widget-row { margin-top: 0.25rem; }
  .ap .btn[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--on); }
  .ap button:focus-visible, .ap-board:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .ap-sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); gap: 0.1rem 1rem; margin-top: 0.4rem; }
  .ap-board { margin-top: 0.4rem; }
  .ap-svg { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0 auto; touch-action: manipulation; cursor: pointer; }
  .ap-c { stroke: var(--c-grid); stroke-width: 0.5; fill: color-mix(in srgb, var(--c-value) 50%, var(--bg-elev)); }
  .ap-c.sel { fill: var(--c-value); }
  .ap-c.ap-on { fill: var(--c-value); }
  .ap-c.ap-blk { fill: url(#ap-hatch); }
  .ap-hbg { fill: var(--bg-elev); }
  .ap-hline { stroke: var(--hl); stroke-width: 1.2; }
  .ap-sel { fill: none; stroke: var(--text); stroke-width: 1.6; }
  .ap-self { fill: none; stroke: var(--text); stroke-width: 1.8; }
  .ap-ax { font-size: 9px; fill: var(--text-muted); }
  .ap-tk { font-size: 9px; fill: var(--text-muted); font-family: var(--font-mono); }
  .ap-tk.on { fill: var(--text); font-weight: 700; }
  .ap-move { margin-top: 0.3rem; }
  .ap-status { margin: 0.5rem 0 0; padding: 0.2rem 0 0.2rem 0.6rem; border-left: 4px solid var(--c-value); font-size: 0.88rem; }
  .ap-note { margin: 0.4rem 0 0; font-size: 0.8rem; color: var(--text-muted); }
  :global(html[data-lite='true']) .ap * { transition: none; animation: none; }
</style>
