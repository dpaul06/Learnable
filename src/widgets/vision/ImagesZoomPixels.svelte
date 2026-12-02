<script lang="ts">
  // P5.1: zoom into a code-made picture until each pixel shows its numbers.
  import { makeScene, gray, SIZE } from './imagesScene';

  type Mode = 'rgb' | 'gray' | 'r' | 'g' | 'b';
  const img = makeScene();
  const zooms = [1, 2, 4, 8];
  const modes: { id: Mode; label: string }[] = [
    { id: 'rgb', label: 'Colour' },
    { id: 'gray', label: 'Gray' },
    { id: 'r', label: 'Red' },
    { id: 'g', label: 'Green' },
    { id: 'b', label: 'Blue' },
  ];
  const VIEW = 320;

  let zoom = $state(1);
  let mode = $state<Mode>('rgb');
  let asFloat = $state(false);
  let selR = $state(14);
  let selC = $state(9);
  let r0 = $state(0);
  let c0 = $state(0);

  const n = $derived(SIZE / zoom); // cells across the window
  const cell = $derived(VIEW / n);
  const showNumbers = $derived(zoom >= 4);

  const values = (r: number, c: number): number[] => {
    const p = img[r][c];
    if (mode === 'rgb') return [p[0], p[1], p[2]];
    if (mode === 'gray') return [gray(p)];
    return [p[mode === 'r' ? 0 : mode === 'g' ? 1 : 2]];
  };
  const fill = (r: number, c: number) => {
    const p = img[r][c];
    if (mode === 'rgb') return `rgb(${p[0]},${p[1]},${p[2]})`;
    if (mode === 'gray') { const g = gray(p); return `rgb(${g},${g},${g})`; }
    const v = p[mode === 'r' ? 0 : mode === 'g' ? 1 : 2];
    return mode === 'r' ? `rgb(${v},0,0)` : mode === 'g' ? `rgb(0,${v},0)` : `rgb(0,0,${v})`;
  };
  const show = (v: number) => (asFloat ? (v / 255).toFixed(3) : String(v));

  const clampWindow = () => {
    r0 = Math.max(0, Math.min(SIZE - n, r0));
    c0 = Math.max(0, Math.min(SIZE - n, c0));
  };
  const follow = () => {
    if (selR < r0) r0 = selR;
    if (selR >= r0 + n) r0 = selR - n + 1;
    if (selC < c0) c0 = selC;
    if (selC >= c0 + n) c0 = selC - n + 1;
    clampWindow();
  };
  const setZoom = (z: number) => {
    zoom = z;
    const m = SIZE / z;
    r0 = selR - Math.floor(m / 2);
    c0 = selC - Math.floor(m / 2);
    clampWindow();
  };
  const move = (dr: number, dc: number) => {
    selR = Math.max(0, Math.min(SIZE - 1, selR + dr));
    selC = Math.max(0, Math.min(SIZE - 1, selC + dc));
    follow();
  };
  const onKey = (e: KeyboardEvent) => {
    const k: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    if (k[e.key]) { e.preventDefault(); move(k[e.key][0], k[e.key][1]); }
  };
  const onPick = (e: MouseEvent) => {
    const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * VIEW;
    const y = ((e.clientY - box.top) / box.height) * VIEW;
    selC = Math.max(0, Math.min(SIZE - 1, c0 + Math.floor(x / cell)));
    selR = Math.max(0, Math.min(SIZE - 1, r0 + Math.floor(y / cell)));
  };

  const idx = $derived(Array.from({ length: n }, (_, i) => i));
  const sel = $derived(values(selR, selC));
  const hwc = $derived(mode === 'rgb' ? `(${SIZE}, ${SIZE}, 3)` : `(${SIZE}, ${SIZE})`);
  const chw = $derived(mode === 'rgb' ? `(3, ${SIZE}, ${SIZE})` : `(1, ${SIZE}, ${SIZE})`);
  const dtype = $derived(asFloat ? 'float32' : 'uint8');
  const bytes = $derived(SIZE * SIZE * (mode === 'rgb' ? 3 : 1) * (asFloat ? 4 : 1));
  const code = $derived(
    mode === 'rgb'
      ? `img[${selR}, ${selC}] = [${sel.map(show).join(', ')}]`
      : mode === 'gray'
        ? `gray[${selR}, ${selC}] = ${show(sel[0])}`
        : `img[${selR}, ${selC}, ${mode === 'r' ? 0 : mode === 'g' ? 1 : 2}] = ${show(sel[0])}`,
  );
  const tcode = $derived(
    mode === 'rgb'
      ? `t[:, ${selR}, ${selC}] = [${sel.map(show).join(', ')}]`
      : mode === 'gray'
        ? `t[0, ${selR}, ${selC}] = ${show(sel[0])}`
        : `t[${mode === 'r' ? 0 : mode === 'g' ? 1 : 2}, ${selR}, ${selC}] = ${show(sel[0])}`,
  );
  const lineH = $derived(zoom === 8 ? 24 : 13);
  const fs = $derived(zoom === 8 ? 17 : asFloat ? 12 : 11);
</script>

<div class="widget zp-widget">
  <p class="widget-title">Zoom in until the numbers appear</p>
  <div class="row" role="group" aria-label="Zoom">
    <span class="lbl">Zoom</span>
    {#each zooms as z (z)}
      <button type="button" class="btn btn-small" class:active={zoom === z} aria-pressed={zoom === z} data-testid={`zp-zoom-${z}`} onclick={() => setZoom(z)}>{z}×</button>
    {/each}
  </div>
  <div class="row" role="group" aria-label="What to show">
    <span class="lbl">Show</span>
    {#each modes as m (m.id)}
      <button type="button" class="btn btn-small" class:active={mode === m.id} aria-pressed={mode === m.id} data-testid={`zp-mode-${m.id}`} onclick={() => (mode = m.id)}>{m.label}</button>
    {/each}
  </div>
  <div class="row" role="group" aria-label="Number type">
    <span class="lbl">Values</span>
    <button type="button" class="btn btn-small" class:active={!asFloat} aria-pressed={!asFloat} data-testid="zp-uint8" onclick={() => (asFloat = false)}>uint8, 0 to 255</button>
    <button type="button" class="btn btn-small" class:active={asFloat} aria-pressed={asFloat} data-testid="zp-float" onclick={() => (asFloat = true)}>float, 0 to 1</button>
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex a11y_no_noninteractive_element_interactions -->
  <div class="view" tabindex="0" role="group" aria-label="The picture. Arrow keys move the selected pixel." onkeydown={onKey} data-testid="zp-view">
    <svg viewBox={`0 0 ${VIEW} ${VIEW}`} role="img" aria-label={`A ${SIZE} by ${SIZE} picture, zoomed ${zoom} times. Selected pixel: row ${selR}, column ${selC}.`} onclick={onPick} shape-rendering="crispEdges">
      {#each idx as i (i)}
        {#each idx as j (j)}
          <rect x={j * cell} y={i * cell} width={cell + 0.5} height={cell + 0.5} fill={fill(r0 + i, c0 + j)} />
        {/each}
      {/each}
      {#if showNumbers}
        {#each idx as i (i)}
          {#each idx as j (j)}
            {@const v = values(r0 + i, c0 + j)}
            {#each v as x, k (k)}
              <text class="num" x={j * cell + cell / 2} y={i * cell + cell / 2 + (k - (v.length - 1) / 2) * lineH + fs * 0.35} text-anchor="middle" font-size={fs} data-testid="zp-num">{show(x)}</text>
            {/each}
          {/each}
        {/each}
      {/if}
      {#if selR >= r0 && selR < r0 + n && selC >= c0 && selC < c0 + n}
        <rect class="ring-out" x={(selC - c0) * cell} y={(selR - r0) * cell} width={cell} height={cell} />
        <rect class="ring-in" x={(selC - c0) * cell + 2} y={(selR - r0) * cell + 2} width={cell - 4} height={cell - 4} />
      {/if}
    </svg>
  </div>

  <div class="row pad" role="group" aria-label="Move the selected pixel">
    <button type="button" class="btn btn-small" aria-label="Up one row" data-testid="zp-up" onclick={() => move(-1, 0)}>▲</button>
    <button type="button" class="btn btn-small" aria-label="Down one row" data-testid="zp-down" onclick={() => move(1, 0)}>▼</button>
    <button type="button" class="btn btn-small" aria-label="Left one column" data-testid="zp-left" onclick={() => move(0, -1)}>◀</button>
    <button type="button" class="btn btn-small" aria-label="Right one column" data-testid="zp-right" onclick={() => move(0, 1)}>▶</button>
    <span class="lbl">or click a pixel</span>
  </div>

  <div class="out" aria-live="polite">
    <p data-testid="zp-pos">Selected: <b>row {selR}</b>, <b>column {selC}</b> (row first, origin top-left)</p>
    <p class="mono" data-testid="zp-code">NumPy: {code}</p>
    <p class="mono" data-testid="zp-tcode">PyTorch: {tcode}</p>
    <p class="mono" data-testid="zp-shape">Shape (H, W{mode === 'rgb' ? ', C' : ''}) = {hwc}</p>
    <p class="mono" data-testid="zp-shape2">Shape (C, H, W) = {chw}</p>
    <p class="mono" data-testid="zp-mem">{dtype}: {bytes.toLocaleString('en-US')} bytes</p>
  </div>
  <p class="widget-hint">The picture is made by code, row by row; the numbers are what the computer stores. In Gray, each pixel is round(0.299 R + 0.587 G + 0.114 B). Red, Green and Blue show one channel as a shade of that colour. At 4× and 8× the numbers are written in the cells (8× has the larger print, handy on a phone); with Colour they read top to bottom as R, G, B.</p>
</div>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin: 0.35rem 0; }
  .row.pad { margin-top: 0.5rem; }
  .lbl { font-size: 0.85rem; color: var(--text-muted); min-width: 3.2rem; }
  .view { margin: 0.6rem auto 0; width: 100%; max-width: 320px; border: 1px solid var(--border); border-radius: 6px; overflow: hidden; line-height: 0; }
  .view:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  svg { width: 100%; height: auto; display: block; cursor: crosshair; touch-action: manipulation; }
  .num { fill: #fff; stroke: #000; stroke-width: 3px; paint-order: stroke; stroke-linejoin: round; font-weight: 700; font-variant-numeric: tabular-nums; pointer-events: none; }
  .ring-out { fill: none; stroke: #000; stroke-width: 2px; pointer-events: none; }
  .ring-in { fill: none; stroke: #fff; stroke-width: 2px; pointer-events: none; }
  .out p { margin: 0.2rem 0; font-size: 0.9rem; }
  .mono { font-family: var(--font-mono); font-size: 0.82rem; overflow-wrap: anywhere; }
</style>
