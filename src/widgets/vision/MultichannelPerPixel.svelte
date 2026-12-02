<script lang="ts">
  // P5.5 second widget: a 1x1 convolution is the same small matrix W (with bias b) applied to the vector of channel values
  // at every pixel. Pick a pixel: see its channel vector, the product W x + b, and the matching output maps.
  import { PX_IMAGE, PX_W, PX_B, perPixel } from './multichannelFns';
  import { fmt } from '../kit/math';

  const H = PX_IMAGE[0].length;
  const Wd = PX_IMAGE[0][0].length;
  const CIN = PX_IMAGE.length;
  let pos = $state(0);
  const pi = $derived(Math.floor(pos / Wd));
  const pj = $derived(pos % Wd);
  const vec = $derived(PX_IMAGE.map((ch) => ch[pi][pj]));
  const res = $derived(perPixel(PX_IMAGE, PX_W, PX_B, pi, pj));
  const maps = $derived(PX_W.map((_, o) => PX_IMAGE[0].map((r, i) => r.map((_v, j) => perPixel(PX_IMAGE, PX_W, PX_B, i, j)[o]))));
  const rowText = (o: number) => PX_W[o].map((w, c) => `${fmt(w)}·${fmt(vec[c])}`).join(' + ');
</script>

<div class="widget px" data-testid="px-root" data-pos={pos} data-result={JSON.stringify(res)} data-maps={JSON.stringify(maps)}>
  <div class="cap">Input: {CIN} channels of {H}&times;{Wd}. Choose a pixel:</div>
  <div class="widget-row">
    {#each Array.from({ length: H * Wd }, (_, p) => p) as p (p)}
      <button type="button" class="btn btn-small" class:active={pos === p} aria-pressed={pos === p} data-testid={`px-pix-${p}`} onclick={() => (pos = p)}>row {Math.floor(p / Wd)}, col {p % Wd}</button>
    {/each}
  </div>

  <div class="eq" role="group" aria-label="The same matrix times the channel vector of the selected pixel, plus the bias, gives the output vector">
    <div class="mat" style={`grid-template-columns: repeat(${CIN}, 2.4rem);`}>
      {#each PX_W as r, o (o)}{#each r as w, c (c)}<span class="m">{fmt(w)}</span>{/each}{/each}
    </div>
    <span class="op">&times;</span>
    <div class="vec" data-testid="px-vec">{#each vec as v, c (c)}<span class="m x">{fmt(v)}</span>{/each}</div>
    <span class="op">+</span>
    <div class="vec">{#each PX_B as b, o (o)}<span class="m">{fmt(b)}</span>{/each}</div>
  </div>
  <div class="eq" role="group" aria-label="The output vector of the selected pixel">
    <span class="op">=</span>
    <div class="vec" data-testid="px-res">{#each res as v, o (o)}<span class="m y">{fmt(v)}</span>{/each}</div>
  </div>
  <p class="readout" data-testid="px-readout" aria-live="polite">
    Pixel (row {pi}, column {pj}) has channel values ({vec.map((v) => fmt(v)).join(', ')}). Output 0 = {rowText(0)} + {fmt(PX_B[0])} = <b class="val">{fmt(res[0])}</b>. Output 1 = {rowText(1)} + {fmt(PX_B[1])} = <b class="val">{fmt(res[1])}</b>.
  </p>

  <div class="cap">Output maps, same {H}&times;{Wd} size as the input. The selected pixel is outlined.</div>
  <div class="maps">
    {#each maps as m, o (o)}
      <div>
        <div class="cap">Output {o}</div>
        <div class="og" style={`grid-template-columns: repeat(${Wd}, 2.6rem);`}>
          {#each m as r, i (i)}{#each r as v, j (j)}<span class="oc" class:sel={i === pi && j === pj}>{fmt(v)}</span>{/each}{/each}
        </div>
      </div>
    {/each}
  </div>
  <p class="widget-hint">Every pixel uses the same {PX_W.length}&times;{CIN} matrix. No pixel looks at its neighbours.</p>
</div>

<style>
  .px .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin: 0.5rem 0 0.25rem; }
  .eq { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0.4rem 0; }
  .mat, .vec { display: grid; gap: 3px; }
  .m { display: grid; place-items: center; min-width: 2.4rem; height: 2rem; border: 1px solid var(--c-grid); border-radius: 6px; background: var(--bg-elev); font-variant-numeric: tabular-nums; font-size: 0.9rem; }
  .m.x, .m.y { color: var(--c-value); font-weight: 700; }
  .op { font-size: 1.1rem; color: var(--text-muted); }
  .maps { display: flex; flex-wrap: wrap; gap: 0.3rem 1.2rem; }
  .og { display: grid; gap: 3px; width: max-content; }
  .oc { display: grid; place-items: center; height: 2.4rem; border: 1.5px solid var(--c-grid); border-radius: 6px; font-variant-numeric: tabular-nums; font-size: 0.9rem; background: var(--bg-elev); }
  .oc.sel { border: 3px solid var(--c-value); font-weight: 700; }
  .readout { font-size: 0.9rem; margin: 0.4rem 0; overflow-wrap: anywhere; }
  .val { color: var(--c-value); }
  .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  :global(html[data-lite='true']) .px * { transition: none; animation: none; }
</style>
