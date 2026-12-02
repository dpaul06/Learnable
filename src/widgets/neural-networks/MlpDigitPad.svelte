<script lang="ts">
  // "Draw a digit, see the prediction" (P4.10). A 32x32 drawing pad, pooled in 4x4 blocks to the 8x8 counts the
  // data set uses, then the lesson's 64 -> 32 -> 10 forward pass with weights trained offline (same code as the lesson).
  import { onMount } from 'svelte';
  import { BITMAP, GRID, BLOCK, MODEL, blockCounts, predict, bitsFromCounts, setBlock, paintLine } from './mlpDigitsFns';

  let bits = $state<Uint8Array>(new Uint8Array(BITMAP * BITMAP));
  let cur = $state({ r: 3, c: 3 });
  let focused = $state(false);
  let drawing = false;
  let last: { x: number; y: number } | null = null;
  let svg: SVGSVGElement | undefined = $state();
  let root: HTMLElement | undefined = $state();

  const counts = $derived(blockCounts(bits));
  const ink = $derived(counts.reduce((a, b) => a + b, 0));
  const probs = $derived(predict(counts));
  const top = $derived(probs.indexOf(Math.max(...probs)));
  const empty = $derived(ink === 0);

  const inkPath = $derived.by(() => {
    let d = '';
    for (let y = 0; y < BITMAP; y++) for (let x = 0; x < BITMAP; x++) if (bits[y * BITMAP + x]) d += `M${x} ${y}h1v1h-1z`;
    return d;
  });
  const gridPath = (() => {
    let d = '';
    for (let k = 1; k < GRID; k++) d += `M${k * BLOCK} 0V${BITMAP}M0 ${k * BLOCK}H${BITMAP}`;
    return d;
  })();

  function pos(e: PointerEvent) {
    const r = svg!.getBoundingClientRect();
    return {
      x: Math.min(BITMAP - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * BITMAP))),
      y: Math.min(BITMAP - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * BITMAP))),
    };
  }
  function down(e: PointerEvent) {
    e.preventDefault();
    svg!.setPointerCapture(e.pointerId);
    drawing = true;
    const p = pos(e);
    last = p;
    bits = paintLine(bits, p.x, p.y, p.x, p.y);
  }
  function move(e: PointerEvent) {
    if (!drawing || !last) return;
    const p = pos(e);
    bits = paintLine(bits, last.x, last.y, p.x, p.y);
    last = p;
  }
  function up() { drawing = false; last = null; }

  function key(e: KeyboardEvent) {
    const k = e.key;
    if (k === 'ArrowLeft') cur.c = Math.max(0, cur.c - 1);
    else if (k === 'ArrowRight') cur.c = Math.min(GRID - 1, cur.c + 1);
    else if (k === 'ArrowUp') cur.r = Math.max(0, cur.r - 1);
    else if (k === 'ArrowDown') cur.r = Math.min(GRID - 1, cur.r + 1);
    else if (k === ' ' || k === 'Enter') bits = setBlock(bits, cur.r, cur.c, counts[cur.r * GRID + cur.c] < 16);
    else if (k === 'Backspace' || k === 'Delete') bits = setBlock(bits, cur.r, cur.c, false);
    else return;
    e.preventDefault();
  }

  let which = $state<number | null>(null);
  function loadPreset(i: number) { which = i; bits = bitsFromCounts(MODEL.presets[i].pixels); }
  function clear() { which = null; bits = new Uint8Array(BITMAP * BITMAP); }

  onMount(() => {
    // Test hook: dispatch a "dp-load" event with {detail: <64 counts>} to load any 8x8 image.
    const h = (e: Event) => { which = null; bits = bitsFromCounts((e as CustomEvent<number[]>).detail); };
    root?.addEventListener('dp-load', h);
    return () => root?.removeEventListener('dp-load', h);
  });

  const pct = (p: number) => (p < 0.0005 ? '0%' : p >= 0.9995 ? '100%' : p < 0.01 ? '<1%' : `${Math.round(p * 100)}%`);
  const acc = (MODEL.testAccuracy * 100).toFixed(1);
</script>

<div class="widget dp" bind:this={root} data-testid="dp-widget" data-top={empty ? '' : top} data-ink={ink} data-counts={counts.join(',')} data-probs={probs.map((p) => p.toFixed(8)).join(',')}>
  <div class="pads">
    <div class="padcol">
      <svg
        bind:this={svg}
        class="pad"
        viewBox={`0 0 ${BITMAP} ${BITMAP}`}
        role="group"
        tabindex="0"
        aria-label="Drawing pad, 8 by 8 blocks. Draw with a finger or mouse. With the keyboard, move between blocks with the arrow keys and press Space to fill or empty a block."
        data-testid="dp-pad"
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
        onkeydown={key}
        onfocus={() => (focused = true)}
        onblur={() => (focused = false)}
      >
        <rect width={BITMAP} height={BITMAP} class="paper" />
        <path d={gridPath} class="gridlines" />
        <path d={inkPath} class="ink" />
        {#if focused}
          <rect x={cur.c * BLOCK} y={cur.r * BLOCK} width={BLOCK} height={BLOCK} class="cursor" />
        {/if}
      </svg>
      <p class="cap">Draw here ({BITMAP}×{BITMAP} dots)</p>
    </div>
    <div class="padcol small">
      <svg class="seen" viewBox={`0 0 ${GRID} ${GRID}`} role="img" aria-label="The 8 by 8 image of counts that the network receives" data-testid="dp-seen">
        {#each counts as c, i (i)}
          <rect x={i % GRID} y={Math.floor(i / GRID)} width="1" height="1" class="seenpx" style={`--a:${c / 16}`} />
        {/each}
      </svg>
      <p class="cap">What the network gets: 8×8 counts, 0 to 16</p>
    </div>
  </div>

  <div class="row" role="group" aria-label="Load a test image">
    <span class="lab">Test images</span>
    {#each MODEL.presets as p, i (i)}
      <button type="button" class="btn btn-small tog" aria-pressed={which === i} onclick={() => loadPreset(i)} data-testid={`dp-preset-${i}`} aria-label={`Load a held-out test image of the digit ${p.digit}`}>{p.digit}</button>
    {/each}
    <button type="button" class="btn btn-small" onclick={clear} data-testid="dp-clear">Clear</button>
  </div>

  <p class="verdict" aria-live="polite" data-testid="dp-verdict">
    {#if empty}
      Nothing drawn yet. Draw a digit, or load a test image.
    {:else}
      Best guess: <b>{top}</b> with {pct(probs[top])}
    {/if}
  </p>

  <ol class="bars" aria-label="Probability of each digit">
    {#each probs as p, k (k)}
      <li class="bar" class:best={!empty && k === top}>
        <span class="d">{k}</span>
        <span class="track"><span class="fill" style={`width:${(p * 100).toFixed(2)}%`}></span></span>
        <span class="v">{pct(p)}</span>
      </li>
    {/each}
  </ol>

  <p class="widget-hint">
    This network (64 → 32 → 10, trained for the lesson) got {MODEL.testCorrect} of {MODEL.split.test} held-out test images right ({acc}%).
    Your drawing can be different from the training images, so a wrong answer here is normal. Empty pad: the numbers are shown but mean nothing.
  </p>
</div>

<style>
  .dp { font-size: 0.9rem; }
  .pads { display: flex; flex-wrap: wrap; gap: 0.8rem 1.1rem; align-items: flex-start; margin-bottom: 0.6rem; }
  .padcol { display: grid; gap: 0.25rem; width: min(100%, 15rem); }
  .padcol.small { width: min(100%, 8.5rem); }
  .pad { display: block; width: 100%; aspect-ratio: 1; touch-action: none; cursor: crosshair; border: 2px solid var(--border-strong); border-radius: 4px; background: var(--bg); user-select: none; -webkit-user-select: none; }
  .pad:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .paper { fill: var(--bg-elev); }
  .gridlines { stroke: var(--border); stroke-width: 0.08; fill: none; }
  .ink { fill: var(--text); }
  .cursor { fill: none; stroke: var(--c-second); stroke-width: 0.35; }
  .seen { display: block; width: 100%; aspect-ratio: 1; border: 1px solid var(--border-strong); border-radius: 3px; background: var(--bg-elev); }
  .seenpx { fill: var(--c-value); opacity: var(--a); }
  .cap { margin: 0; font-size: 0.74rem; color: var(--text-muted); line-height: 1.35; }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0 0 0.5rem; }
  .lab { font-size: 0.8rem; font-weight: 700; color: var(--text-muted); min-width: 5.4rem; }
  .tog { min-width: 2.4rem; }
  .verdict { margin: 0.4rem 0 0.4rem; font-size: 1rem; }
  .bars { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.25rem; }
  .bar { display: grid; grid-template-columns: 1.4rem minmax(0, 1fr) 3rem; align-items: center; gap: 0.5rem; min-height: 1.35rem; }
  .d { font-family: var(--font-mono); font-weight: 700; text-align: center; }
  .v { font-family: var(--font-mono); font-size: 0.8rem; text-align: right; font-variant-numeric: tabular-nums; }
  .track { display: block; height: 0.9rem; background: var(--bg-sunken); border-radius: 3px; overflow: hidden; }
  .fill { display: block; height: 100%; background: color-mix(in srgb, var(--c-value) 55%, transparent); }
  .best .fill { background: var(--c-value); }
  .best .track { outline: 2px solid var(--c-value); outline-offset: 1px; }
  .best .d { color: var(--c-value); text-decoration: underline; }
  .widget-hint { margin: 0.7rem 0 0; font-size: 0.8rem; color: var(--text-muted); line-height: 1.5; }
</style>
