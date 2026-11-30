<script lang="ts" module>
  export type Scales = {
    /** data → pixel */
    sx: (x: number) => number;
    sy: (y: number) => number;
    /** pixel → data */
    ix: (px: number) => number;
    iy: (py: number) => number;
    /** pointer event → data coordinates */
    toData: (e: PointerEvent | MouseEvent) => { x: number; y: number };
    width: number;
    height: number;
    box: { left: number; right: number; top: number; bottom: number };
  };
</script>

<script lang="ts">
  // Responsive 2D plot. The SVG's coordinate system always equals its rendered size in CSS pixels,
  // so text and touch targets stay the same physical size on a phone and on a desktop.
  import type { Snippet } from 'svelte';
  import { niceTicks, fmt } from './math';

  let {
    x = [-5, 5],
    y = [-5, 5],
    aspect = 0.62,            // height / width
    minHeight = 200,
    maxHeight = 560,
    pad = { top: 14, right: 14, bottom: 30, left: 38 },
    axesAtZero = false,       // draw axes through the origin (math style) instead of at the edges
    grid = true,
    xLabel = '',
    yLabel = '',
    label,                    // accessible description of the whole plot
    children,
    under,                    // optional HTML slot under the plot
  }: {
    x?: [number, number];
    y?: [number, number];
    aspect?: number;
    minHeight?: number;
    maxHeight?: number;
    pad?: { top: number; right: number; bottom: number; left: number };
    axesAtZero?: boolean;
    grid?: boolean;
    xLabel?: string;
    yLabel?: string;
    label: string;
    children: Snippet<[Scales]>;
    under?: Snippet;
  } = $props();

  let width = $state(600); // server-render guess; replaced by the measured width
  let svg: SVGSVGElement | undefined = $state();
  const height = $derived(Math.round(Math.min(maxHeight, Math.max(minHeight, width * aspect))));

  const box = $derived({ left: pad.left, right: width - pad.right, top: pad.top, bottom: height - pad.bottom });

  const scales: Scales = $derived.by(() => {
    const { left, right, top, bottom } = box;
    const kx = (right - left) / (x[1] - x[0]);
    const ky = (bottom - top) / (y[1] - y[0]);
    return {
      sx: (v) => left + (v - x[0]) * kx,
      sy: (v) => bottom - (v - y[0]) * ky,
      ix: (px) => x[0] + (px - left) / kx,
      iy: (py) => y[0] + (bottom - py) / ky,
      toData: (e) => {
        const r = svg!.getBoundingClientRect();
        const px = ((e.clientX - r.left) / r.width) * width;
        const py = ((e.clientY - r.top) / r.height) * height;
        return { x: x[0] + (px - left) / kx, y: y[0] + (bottom - py) / ky };
      },
      width,
      height,
      box,
    };
  });

  const xt = $derived(niceTicks(x[0], x[1], Math.max(3, Math.round(width / 70))));
  const yt = $derived(niceTicks(y[0], y[1], Math.max(3, Math.round(height / 55))));
  const ax = $derived(axesAtZero && x[0] < 0 && x[1] > 0 ? scales.sx(0) : box.left);
  const ay = $derived(axesAtZero && y[0] < 0 && y[1] > 0 ? scales.sy(0) : box.bottom);
</script>

<div class="plot" bind:clientWidth={width}>
  <svg bind:this={svg} viewBox={`0 0 ${width} ${height}`} width="100%" {height} role="img" aria-label={label}>
    <defs>
      <clipPath id={`clip-${width}-${height}`}><rect x={box.left} y={box.top} width={Math.max(0, box.right - box.left)} height={Math.max(0, box.bottom - box.top)} /></clipPath>
    </defs>
    {#if grid}
      <g class="grid">
        {#each xt as t (t)}<line x1={scales.sx(t)} x2={scales.sx(t)} y1={box.top} y2={box.bottom} />{/each}
        {#each yt as t (t)}<line y1={scales.sy(t)} y2={scales.sy(t)} x1={box.left} x2={box.right} />{/each}
      </g>
    {/if}
    <g class="axes">
      <line x1={box.left} x2={box.right} y1={ay} y2={ay} />
      <line y1={box.top} y2={box.bottom} x1={ax} x2={ax} />
      {#each xt as t (t)}
        {#if !(axesAtZero && t === 0)}
          <text x={scales.sx(t)} y={Math.min(ay + 16, height - 4)} text-anchor="middle">{fmt(t)}</text>
        {/if}
      {/each}
      {#each yt as t (t)}
        {#if !(axesAtZero && t === 0)}
          <text x={Math.max(ax - 6, 12)} y={scales.sy(t) + 4} text-anchor="end">{fmt(t)}</text>
        {/if}
      {/each}
      {#if xLabel}<text class="axis-label" x={box.right} y={Math.min(ay - 6, height - 4)} text-anchor="end">{xLabel}</text>{/if}
      {#if yLabel}<text class="axis-label" x={ax + 6} y={box.top + 12}>{yLabel}</text>{/if}
    </g>
    <g clip-path={`url(#clip-${width}-${height})`}>
      {@render children(scales)}
    </g>
  </svg>
  {#if under}{@render under()}{/if}
</div>

<style>
  .plot { width: 100%; position: relative; }
  svg { display: block; overflow: visible; touch-action: none; user-select: none; -webkit-user-select: none; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis-label { font-style: italic; font-weight: 600; font-size: 13px !important; }
</style>
