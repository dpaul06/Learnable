<script lang="ts">
  // P5.11 widget: two boxes on a 100 x 100 picture (y points down). Drag a box, drag its corner dots, or use the arrow keys and the
  // buttons. The readout shows the intersection, the union and the IoU with the arithmetic put in.
  import { iouParts, type Box } from './detectionFns';

  const V = 100;
  const MIN = 4;
  const VB_X = -10, VB_Y = -6, VB = 116;
  type Which = 'A' | 'B';
  let A = $state<Box>([10, 10, 50, 50]);
  let B = $state<Box>([30, 10, 70, 50]);
  let sel = $state<Which>('A');
  let mode = $state<'move' | 'resize'>('move');
  let svgEl: SVGSVGElement | undefined = $state();
  let drag = $state<null | { which: Which; corner: number; ox: number; oy: number; orig: Box }>(null);

  const P = $derived(iouParts(A, B));
  const get = (w: Which) => (w === 'A' ? A : B);
  const set = (w: Which, b: Box) => { if (w === 'A') A = b; else B = b; };
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const r3 = (v: number) => (Math.round(v * 1000) / 1000).toString();

  const PRESETS: { name: string; a: Box; b: Box }[] = [
    { name: 'Partial overlap', a: [10, 10, 50, 50], b: [30, 10, 70, 50] },
    { name: 'No overlap', a: [10, 10, 50, 50], b: [60, 60, 90, 90] },
    { name: 'Touching edges', a: [10, 10, 50, 50], b: [50, 10, 80, 50] },
    { name: 'One inside the other', a: [10, 10, 50, 50], b: [20, 20, 40, 40] },
    { name: 'Identical', a: [10, 10, 50, 50], b: [10, 10, 50, 50] },
    { name: 'Shifted by a third', a: [10, 10, 58, 58], b: [26, 10, 74, 58] },
  ];
  let preset = $state('Partial overlap');
  function usePreset(p: (typeof PRESETS)[number]) { A = [...p.a] as Box; B = [...p.b] as Box; preset = p.name; }

  function pt(e: PointerEvent) {
    const r = svgEl!.getBoundingClientRect();
    // the viewBox is (-10, -6, 116, 116): the picture 0..100 sits inside a margin for the tick labels
    return { x: VB_X + ((e.clientX - r.left) / r.width) * VB, y: VB_Y + ((e.clientY - r.top) / r.height) * VB };
  }
  function down(e: PointerEvent, which: Which, corner: number) {
    e.preventDefault();
    svgEl!.setPointerCapture(e.pointerId);
    const p = pt(e);
    sel = which;
    drag = { which, corner, ox: p.x, oy: p.y, orig: [...get(which)] as Box };
    preset = '';
  }
  function move(e: PointerEvent) {
    if (!drag) return;
    const p = pt(e);
    const [x1, y1, x2, y2] = drag.orig;
    if (drag.corner < 0) {
      const w = x2 - x1, h = y2 - y1;
      const nx = clamp(Math.round(x1 + p.x - drag.ox), 0, V - w);
      const ny = clamp(Math.round(y1 + p.y - drag.oy), 0, V - h);
      set(drag.which, [nx, ny, nx + w, ny + h]);
    } else {
      // corners: 0 top-left, 1 top-right, 2 bottom-left, 3 bottom-right
      const px = clamp(Math.round(p.x), 0, V), py = clamp(Math.round(p.y), 0, V);
      let nx1 = x1, ny1 = y1, nx2 = x2, ny2 = y2;
      if (drag.corner % 2 === 0) nx1 = Math.min(px, x2 - MIN); else nx2 = Math.max(px, x1 + MIN);
      if (drag.corner < 2) ny1 = Math.min(py, y2 - MIN); else ny2 = Math.max(py, y1 + MIN);
      set(drag.which, [nx1, ny1, nx2, ny2]);
    }
  }
  function up() { drag = null; }

  function nudge(dx: number, dy: number) {
    const [x1, y1, x2, y2] = get(sel);
    preset = '';
    if (mode === 'move') {
      const w = x2 - x1, h = y2 - y1;
      const nx = clamp(x1 + dx, 0, V - w), ny = clamp(y1 + dy, 0, V - h);
      set(sel, [nx, ny, nx + w, ny + h]);
    } else {
      set(sel, [x1, y1, clamp(x2 + dx, x1 + MIN, V), clamp(y2 + dy, y1 + MIN, V)]);
    }
  }
  function key(e: KeyboardEvent) {
    const s = e.shiftKey ? 5 : 1;
    const m: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] };
    if (e.key in m) { e.preventDefault(); nudge(...m[e.key]); }
    else if (e.key === 'a' || e.key === 'A') sel = 'A';
    else if (e.key === 'b' || e.key === 'B') sel = 'B';
  }

  const ticks = [0, 20, 40, 60, 80, 100];
  const fmt = (b: Box) => `(${b.join(', ')})`;
  const a = $derived(A), b = $derived(B);
  const iw = $derived(Math.min(a[2], b[2]) - Math.max(a[0], b[0]));
  const ih = $derived(Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
  const ix1 = $derived(Math.max(a[0], b[0]));
  const iy1 = $derived(Math.max(a[1], b[1]));
  const label = $derived(`Box A ${fmt(A)}, box B ${fmt(B)}. Intersection ${P.inter}, union ${P.union}, IoU ${r3(P.iou)}.`);
  const handles = (bx: Box) => [[bx[0], bx[1]], [bx[2], bx[1]], [bx[0], bx[3]], [bx[2], bx[3]]];
</script>

<div class="widget iouc" data-testid="iou-root" data-a={JSON.stringify(A)} data-b={JSON.stringify(B)} data-iou={r3(P.iou)} data-inter={P.inter} data-union={P.union} data-sel={sel} role="group" aria-label="IoU calculator">
  <div class="widget-row" role="group" aria-label="Presets">
    {#each PRESETS as p (p.name)}
      <button type="button" class="btn btn-small" class:active={preset === p.name} aria-pressed={preset === p.name} data-testid={`iou-preset-${p.name.replace(/\W+/g, '-').toLowerCase()}`} onclick={() => usePreset(p)}>{p.name}</button>
    {/each}
  </div>

  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <svg bind:this={svgEl} viewBox={`${VB_X} ${VB_Y} ${VB} ${VB}`} class="pic" role="group" tabindex="0" aria-label={`${label} Focus here and use the arrow keys to ${mode} box ${sel}; Shift makes steps of 5.`}
    data-testid="iou-svg" onkeydown={key} onpointermove={move} onpointerup={up} onpointercancel={up}>
    <rect x="0" y="0" width={V} height={V} class="frame" />
    {#each ticks as t (t)}
      <line x1={t} y1="0" x2={t} y2={V} class="gl" /><line x1="0" y1={t} x2={V} y2={t} class="gl" />
      <text x={t} y="-1.6" class="tk" text-anchor="middle">{t}</text>
      <text x="-1.8" y={t + 1.4} class="tk" text-anchor="end">{t}</text>
    {/each}

    {#each sel === 'A' ? (['B', 'A'] as Which[]) : (['A', 'B'] as Which[]) as w (w)}
      {@const bx = get(w)}
      <rect x={bx[0]} y={bx[1]} width={bx[2] - bx[0]} height={bx[3] - bx[1]} class={`bx ${w === 'A' ? 'ba' : 'bb'}`} class:sel={sel === w} role="presentation"
        data-testid={`iou-box-${w}`} onpointerdown={(e) => down(e, w, -1)} />
    {/each}
    {#if P.hasOverlap}
      <rect x={ix1} y={iy1} width={iw} height={ih} class="inter" data-testid="iou-inter" />
    {/if}
    <text x={A[0] + 1.5} y={A[1] + 6} class="bl la">A</text>
    <text x={B[2] - 1.5} y={B[1] + 6} class="bl lb" text-anchor="end">B</text>
    {#each handles(get(sel)) as h, i (i)}
      <circle cx={h[0]} cy={h[1]} r="2.6" class={`dot ${sel === 'A' ? 'da' : 'db'}`} />
      <circle cx={h[0]} cy={h[1]} r="7" class="hit" role="presentation" data-testid={`iou-handle-${i}`} onpointerdown={(e) => down(e, sel, i)} />
    {/each}
  </svg>

  <div class="widget-row" role="group" aria-label="Which box and what the arrows do">
    <button type="button" class="btn btn-small" class:active={sel === 'A'} aria-pressed={sel === 'A'} data-testid="iou-sel-A" onclick={() => (sel = 'A')}>Box A</button>
    <button type="button" class="btn btn-small" class:active={sel === 'B'} aria-pressed={sel === 'B'} data-testid="iou-sel-B" onclick={() => (sel = 'B')}>Box B</button>
    <button type="button" class="btn btn-small" class:active={mode === 'move'} aria-pressed={mode === 'move'} data-testid="iou-mode-move" onclick={() => (mode = 'move')}>Move</button>
    <button type="button" class="btn btn-small" class:active={mode === 'resize'} aria-pressed={mode === 'resize'} data-testid="iou-mode-resize" onclick={() => (mode = 'resize')}>Resize</button>
  </div>
  <div class="widget-row pad" role="group" aria-label={`Arrow buttons: ${mode} box ${sel}`}>
    <button type="button" class="btn" aria-label={mode === 'move' ? 'Move left' : 'Narrower'} data-testid="iou-left" onclick={() => nudge(-1, 0)}>◀</button>
    <button type="button" class="btn" aria-label={mode === 'move' ? 'Move up' : 'Shorter'} data-testid="iou-up" onclick={() => nudge(0, -1)}>▲</button>
    <button type="button" class="btn" aria-label={mode === 'move' ? 'Move down' : 'Taller'} data-testid="iou-down" onclick={() => nudge(0, 1)}>▼</button>
    <button type="button" class="btn" aria-label={mode === 'move' ? 'Move right' : 'Wider'} data-testid="iou-right" onclick={() => nudge(1, 0)}>▶</button>
  </div>
  <p class="widget-hint">{mode === 'move' ? 'Move' : 'Resize (right and bottom edges)'} box {sel}: drag it, drag a corner dot, or use the arrows (on the keyboard, Shift makes steps of 5; the keys A and B pick the box). The x axis points right and the y axis points down.</p>

  <ul class="calc" role="status" data-testid="iou-readout">
    <li><span class="ca">A</span> = {fmt(A)}, area = {A[2] - A[0]} × {A[3] - A[1]} = <b>{P.areaA}</b></li>
    <li><span class="cb">B</span> = {fmt(B)}, area = {B[2] - B[0]} × {B[3] - B[1]} = <b>{P.areaB}</b></li>
    {#if P.hasOverlap}
      <li>Intersection: width = min({A[2]}, {B[2]}) − max({A[0]}, {B[0]}) = {iw}, height = min({A[3]}, {B[3]}) − max({A[1]}, {B[1]}) = {ih}, so area = {iw} × {ih} = <b>{P.inter}</b></li>
    {:else}
      <li>Intersection: width = min({A[2]}, {B[2]}) − max({A[0]}, {B[0]}) = {iw}, height = min({A[3]}, {B[3]}) − max({A[1]}, {B[1]}) = {ih}. {iw <= 0 && ih <= 0 ? 'Both are' : 'One of them is'} not above 0, so the boxes share no area: intersection = <b>0</b></li>
    {/if}
    <li>Union = {P.areaA} + {P.areaB} − {P.inter} = <b>{P.union}</b></li>
    <li>IoU = {P.inter} / {P.union} = <b data-testid="iou-value">{r3(P.iou)}</b>{P.iou >= 0.5 ? ' (0.5 or more: a match at the common threshold)' : ' (below 0.5: not a match at the common threshold)'}</li>
  </ul>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .pic { display: block; width: 100%; max-width: 420px; height: auto; margin: 0.4rem auto; outline-offset: 3px; user-select: none; -webkit-user-select: none; }
  .frame { fill: var(--bg-elev); stroke: var(--c-axis); stroke-width: 0.5; }
  .gl { stroke: var(--c-grid); stroke-width: 0.35; }
  .tk { font-size: 4px; fill: var(--text-muted); }
  .axl { font-size: 4.2px; fill: var(--text-muted); font-style: italic; }
  .bx { stroke-width: 1; touch-action: none; cursor: grab; }
  .bx.sel { stroke-width: 1.6; }
  .ba { fill: color-mix(in srgb, var(--c-value) 14%, transparent); stroke: var(--c-value); }
  .bb { fill: color-mix(in srgb, var(--c-second) 14%, transparent); stroke: var(--c-second); stroke-dasharray: 3 1.6; }
  .inter { fill: color-mix(in srgb, var(--c-good) 38%, transparent); stroke: var(--c-good); stroke-width: 0.6; pointer-events: none; }
  .bl { font-size: 6px; font-weight: 700; pointer-events: none; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 1.2px; }
  .la { fill: var(--c-value); }
  .lb { fill: var(--c-second); }
  .dot { stroke: var(--bg-elev); stroke-width: 0.8; pointer-events: none; }
  .da { fill: var(--c-value); }
  .db { fill: var(--c-second); }
  .hit { fill: transparent; touch-action: none; cursor: nwse-resize; }
  .pad { gap: 0.5rem; }
  .pad .btn { min-width: 52px; }
  .calc { list-style: none; padding: 0.5rem 0.7rem; margin: 0.4rem 0 0; background: var(--bg-sunken); border-radius: var(--radius-sm); font-size: 0.9rem; display: grid; gap: 0.3rem; overflow-wrap: anywhere; }
  .ca { color: var(--c-value); font-weight: 700; }
  .cb { color: var(--c-second); font-weight: 700; }
  :global(html[data-lite='true']) .iouc * { transition: none; animation: none; }
</style>
