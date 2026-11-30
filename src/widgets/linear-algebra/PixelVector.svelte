<script lang="ts">
  // P1.B1: a tiny 3x3 image becomes a vector with 9 entries, read row by row.
  import { fmt } from '../kit/math';

  const levels = [0, 0.5, 1];
  const plus = [0, 1, 0, 1, 1, 1, 0, 1, 0];
  let px = $state<number[]>([...plus]);

  const bump = (i: number) => {
    const k = levels.indexOf(px[i]);
    px[i] = levels[(k + 1) % levels.length];
  };
  const pick = (kind: string) => {
    if (kind === 'plus') px = [...plus];
    if (kind === 'diag') px = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    if (kind === 'clear') px = Array(9).fill(0);
  };
  const shade = (n: number) => `color-mix(in srgb, var(--c-value) ${Math.round(n * 100)}%, var(--bg-elev))`;
</script>

<div class="widget pix-widget">
  <p class="widget-title">Click a pixel to change its ink (0, 0.5 or 1)</p>
  <div class="layout">
    <div class="grid" role="group" aria-label="A 3 by 3 image. Each button is one pixel.">
      {#each px as n, i (i)}
        <button type="button" class="cell" data-testid="pix-cell" style:background={shade(n)} style:color={n > 0.5 ? 'var(--bg-elev)' : 'var(--text)'}
          aria-label={`Pixel ${i} (row ${Math.floor(i / 3)}, column ${i % 3}) has ink ${fmt(n)}. Press to change.`}
          onclick={() => bump(i)}>
          <span class="idx">{i}</span>
          <span class="val">{fmt(n)}</span>
        </button>
      {/each}
    </div>
    <div class="out">
      <p class="lbl">Read row by row, the image is the vector</p>
      <p class="vec" data-testid="pix-list"><span class="c-value"><b><i>x</i></b></span> = ({px.map((n) => fmt(n)).join(', ')})</p>
      <p class="lbl" data-testid="pix-dim">9 entries, so <span class="c-value"><b><i>x</i></b></span> is a point in ℝ⁹. The small corner numbers are NumPy positions: they start at 0.</p>
    </div>
  </div>
  <div class="widget-row">
    <button class="btn btn-small" type="button" onclick={() => pick('plus')}>Plus sign</button>
    <button class="btn btn-small" type="button" onclick={() => pick('diag')}>Diagonal</button>
    <button class="btn btn-small" type="button" onclick={() => pick('clear')}>Clear</button>
  </div>
  <p class="widget-hint">Here the numbers are just "how much ink". A 28 × 28 image works the same way, with 784 entries.</p>
</div>

<style>
  .layout { display: grid; gap: 1rem; align-items: center; }
  @media (min-width: 40rem) { .layout { grid-template-columns: auto 1fr; } }
  .grid { display: grid; grid-template-columns: repeat(3, 76px); gap: 4px; justify-content: center; }
  .cell { position: relative; width: 76px; height: 76px; border: 1px solid var(--border); border-radius: 6px; cursor: pointer; font: inherit; font-weight: 700; font-size: 1.05rem; font-variant-numeric: tabular-nums; }
  .cell:focus-visible { outline: 3px solid var(--accent); outline-offset: 1px; }
  .idx { position: absolute; top: 3px; left: 6px; font-size: 0.72rem; font-weight: 600; opacity: 0.8; }
  .lbl { margin: 0.2rem 0; font-size: 0.9rem; color: var(--text-muted); }
  .vec { margin: 0.3rem 0; font-family: var(--font-mono); font-size: 0.95rem; overflow-wrap: anywhere; }
</style>
