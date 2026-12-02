<script lang="ts">
  // P5.16 second widget: masking for a masked autoencoder. A code-drawn 224x224 scene is cut into a 14x14 grid of 16x16 patches (196 patches,
  // the grid of a ViT-B/16 at 224 pixels). Random patches are hidden. The encoder would see only the visible ones.
  import { mulberry32 } from '../probability/dice';

  const G = 14;
  const TOTAL = G * G;
  let ratio = $state(75);
  let seed = $state(1);

  // a random priority per patch: raising the ratio hides patches in this fixed order, like a random shuffle cut at a point
  const order = $derived.by(() => {
    const r = mulberry32(seed * 7919 + 13);
    return Array.from({ length: TOTAL }, (_, i) => [r(), i] as [number, number]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  });
  const masked = $derived(Math.round((TOTAL * ratio) / 100));
  const hidden = $derived(new Set(order.slice(0, masked)));
  const visible = $derived(TOTAL - masked);

  // scene colour of patch (row, col), in 0..1 RGB: sky, hill, sun and a house
  function colour(r: number, c: number): string {
    const y = (r + 0.5) / G, x = (c + 0.5) / G;
    let rgb = [0.45 + 0.3 * y, 0.7 + 0.15 * y, 0.95];
    if (Math.hypot(x - 0.75, y - 0.2) < 0.13) rgb = [0.98, 0.85, 0.3];
    if (y > 0.62 + 0.08 * Math.sin(x * 6)) rgb = [0.25, 0.6 - 0.1 * y, 0.3];
    if (x > 0.2 && x < 0.45 && y > 0.5 && y < 0.78) rgb = [0.75, 0.3, 0.25];
    if (y > 0.34 && y < 0.5 && Math.abs(x - 0.325) < (y - 0.34) * 1.3) rgb = [0.45, 0.2, 0.15];
    return `rgb(${rgb.map((v) => Math.round(v * 255)).join(',')})`;
  }
  const cells = Array.from({ length: TOTAL }, (_, i) => colour(Math.floor(i / G), i % G));
  const cell = 20;
  const label = $derived(`Image of 196 patches with ${masked} masked (${ratio}%) and ${visible} visible.`);
</script>

<div class="widget mg" data-testid="mg-root" data-ratio={ratio} data-masked={masked} data-visible={visible} role="group" aria-label={label}>
  <label class="sl" for="mg-ratio"><span>Masking ratio</span><output for="mg-ratio" data-testid="mg-ratio-out">{ratio}%</output></label>
  <input id="mg-ratio" type="range" min="5" max="95" step="1" bind:value={ratio} aria-valuetext={`${ratio} percent`} data-testid="mg-slider" />
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="mg-bert" onclick={() => (ratio = 15)}>15% (the usual BERT text setting)</button>
    <button type="button" class="btn btn-small" data-testid="mg-mae" onclick={() => (ratio = 75)}>75% (MAE default)</button>
    <button type="button" class="btn btn-small" data-testid="mg-new" onclick={() => (seed += 1)}>New random mask</button>
  </div>
  <svg viewBox={`0 0 ${G * cell} ${G * cell}`} class="grid" role="img" aria-label={label}>
    {#each cells as col, i (i)}
      {@const r = Math.floor(i / G)}
      {@const c = i % G}
      {#if hidden.has(i)}
        <rect x={c * cell} y={r * cell} width={cell} height={cell} class="m" />
        <path d={`M${c * cell + 5} ${r * cell + 5}L${c * cell + cell - 5} ${r * cell + cell - 5}`} class="x" />
      {:else}
        <rect x={c * cell} y={r * cell} width={cell} height={cell} fill={col} />
      {/if}
    {/each}
  </svg>
  <div class="stats" role="status" data-testid="mg-readout">
    <div class="stat"><span class="sl2">Masked patches</span><b data-testid="mg-masked">{masked} of {TOTAL}</b></div>
    <div class="stat"><span class="sl2">Visible patches the encoder reads</span><b data-testid="mg-visible">{visible}</b></div>
    <div class="stat"><span class="sl2">Encoder input length vs the full image</span><b data-testid="mg-share">{((visible / TOTAL) * 100).toFixed(0)}%</b></div>
  </div>
  <p class="widget-hint">A made-up 224&times;224 scene as 14&times;14 patches of 16&times;16 pixels (P5.15). Crossed grey squares are masked; the MAE encoder reads only the rest.</p>
</div>

<style>
  .sl { display: flex; justify-content: space-between; font-size: 0.9rem; font-weight: 600; }
  .sl output { font-family: var(--font-mono); color: var(--accent); }
  input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .grid { width: 100%; max-width: 336px; display: block; margin: 0.4rem auto; border: 1px solid var(--border-strong); }
  .m { fill: var(--c-neutral); fill-opacity: 0.35; stroke: var(--bg-elev); stroke-width: 1; }
  .x { stroke: var(--text-muted); stroke-width: 1.5; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 0.4rem; }
  .stat { border: 1px solid var(--c-grid); border-radius: 8px; padding: 0.35rem 0.5rem; display: grid; background: var(--bg-elev); }
  .sl2 { font-size: 0.78rem; color: var(--text-muted); }
  .stat b { font-size: 1.15rem; font-variant-numeric: tabular-nums; color: var(--c-value); }
</style>
