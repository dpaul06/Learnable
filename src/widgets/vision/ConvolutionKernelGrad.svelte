<script lang="ts">
  // P5.2 gradient widget: the layer y = x cross-correlated with K (+ b) on the 5x5 worked-example image. The upstream
  // gradient G = dL/dy is made up (the layers above would send it). Select a kernel entry (a, c): its gradient is the sum
  // over all output positions of G[i][j] * x[i+a][j+c], which is one entry of the cross-correlation of x with G.
  // Gradients are orange (style guide), forward values blue.
  import { IMAGES, GRAD_UPSTREAM, kernelGradient, gradTerms, biasGradient, sumGrid } from './convolutionFns';
  import { fmt } from '../kit/math';

  const x = IMAGES[0].pixels;
  const G = GRAD_UPSTREAM;
  const dK = kernelGradient(x, G);
  const db = biasGradient(G);
  let a = $state(0);
  let c = $state(0);
  const terms = $derived(gradTerms(x, G, a, c));
  const total = $derived(sumGrid(terms));
  const cellPx = 36;
</script>

<div class="widget kg" data-testid="kg-root" data-a={a} data-c={c} data-total={total} data-dk={JSON.stringify(dK)} data-db={db}>
  <p class="widget-hint">Pick a kernel entry. Its gradient adds up one term for every place where that entry was used.</p>
  <div class="cap">Gradient of the 3&times;3 kernel, orange (tap an entry)</div>
  <div class="kgrid" role="group" aria-label="Gradient of the kernel; choose an entry">
    {#each dK as row, i (i)}
      {#each row as v, j (j)}
        <button type="button" class="gcell" class:on={i === a && j === c} aria-pressed={i === a && j === c} data-testid={`kg-sel-${i}-${j}`}
          aria-label={`Kernel row ${i}, column ${j}, gradient ${v}`} onclick={() => { a = i; c = j; }}>{fmt(v)}</button>
      {/each}
    {/each}
  </div>

  <div class="cap">Image (blue frame: the 3&times;3 block of pixels that sits under this kernel entry, one pixel per output position)</div>
  <div class="img" style={`width:${5 * cellPx}px;height:${5 * cellPx}px;`} role="img" aria-label={`Image with a 3 by 3 block starting at row ${a}, column ${c}.`}>
    {#each x as row, i (i)}
      {#each row as v, j (j)}<span class="pix" style={`width:${cellPx}px;height:${cellPx}px;`}>{v}</span>{/each}
    {/each}
    <div class="win" style={`left:${c * cellPx}px;top:${a * cellPx}px;width:${3 * cellPx}px;height:${3 * cellPx}px;`}></div>
  </div>

  <div class="cap">Upstream gradient G (orange) times that block of pixels (blue), term by term</div>
  <div class="tgrid" data-testid="kg-terms" role="group" aria-label="Terms of the sum">
    {#each terms as row, i (i)}
      {#each row as t, j (j)}
        <span class="term" aria-label={`${G[i][j]} times ${x[i + a][j + c]} is ${t}`}><i><span class="g">{fmt(G[i][j])}</span>&times;<span class="v">{x[i + a][j + c]}</span></i><b>{fmt(t)}</b></span>
      {/each}
    {/each}
  </div>
  <p class="readout" data-testid="kg-readout" aria-live="polite">
    Gradient of kernel entry ({a}, {c}) = sum of the nine terms = <b class="g">{fmt(total)}</b>. The bias gradient is the sum of G = <b class="g">{fmt(db)}</b>.
  </p>
  <p class="widget-hint">G is made up for the demonstration. The same numbers fill the gradient grid at the top: it is the image cross-correlated with G.</p>
</div>

<style>
  .cap { font-size: 0.8rem; color: var(--text-muted); margin: 0.5rem 0 0.25rem; }
  .kgrid, .tgrid { display: grid; grid-template-columns: repeat(3, 3.4rem); gap: 3px; width: max-content; }
  .gcell { font: inherit; font-size: 0.95rem; font-weight: 700; height: 2.75rem; min-width: 44px; border: 1.5px solid var(--c-grid); border-radius: 6px; cursor: pointer; background: color-mix(in srgb, var(--c-grad) 14%, var(--bg-elev)); color: var(--c-grad); }
  .gcell.on { border: 3px solid var(--c-grad); }
  .gcell:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .img { position: relative; display: grid; grid-template-columns: repeat(5, 1fr); margin: 0.25rem 0; }
  .pix { display: grid; place-items: center; font-size: 0.85rem; border: 1px solid rgba(128, 128, 128, 0.45); box-sizing: border-box; background: var(--bg-elev); color: var(--c-value); font-weight: 600; }
  .win { position: absolute; border: 3px solid var(--c-value); box-sizing: border-box; border-radius: 3px; pointer-events: none; }
  .term { display: grid; place-items: center; height: 2.5rem; border: 1px solid var(--c-grid); border-radius: 6px; line-height: 1.05; background: var(--bg-elev); }
  .term i { font-style: normal; font-size: 0.64rem; color: var(--text-muted); }
  .term b { font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .g { color: var(--c-grad); }
  .v { color: var(--c-value); }
  .readout { font-size: 0.9rem; margin: 0.4rem 0; }
</style>
