<script lang="ts">
  // P5.2 signature widget: a small image, an editable kernel, and a window that steps over the image in reading order.
  // For the selected position it shows the k*k products and their sum; the feature map (valid mode, stride 1) is shown
  // next to it. The mode button switches between cross-correlation (what nn.Conv2d computes) and true convolution
  // (the kernel is rotated by 180 degrees before it slides). Image pixels are made-up integers 0..9.
  import { tick } from 'svelte';
  import { IMAGES, KERNELS, flip, windowProducts, sumGrid, crossCorrelate, outSize, clone, type Grid } from './convolutionFns';
  import { fmt, clamp } from '../kit/math';

  const N = 5;
  let imgIdx = $state(0);
  let k = $state(3);
  let kernels = $state<Record<number, Grid>>({ 3: clone(KERNELS[3][0].k), 2: clone(KERNELS[2][0].k) });
  let bias = $state(0);
  let flipped = $state(false);
  let pos = $state(0);

  const img = $derived(IMAGES[imgIdx].pixels);
  const M = $derived(outSize(N, k));
  const K = $derived(kernels[k]);
  const eff = $derived(flipped ? flip(K) : K);
  const out = $derived(crossCorrelate(img, eff, bias));
  const sel = $derived(Math.min(pos, M * M - 1));
  const si = $derived(Math.floor(sel / M));
  const sj = $derived(sel % M);
  const prods = $derived(windowProducts(img, eff, si, sj));
  const total = $derived(sumGrid(prods));
  const maxAbs = $derived(Math.max(1, ...out.flat().map((v) => Math.abs(v))));
  const cellPx = 40;

  let outBtns: HTMLButtonElement[] = [];

  const pixStyle = (v: number) => {
    const g = Math.round((clamp(v, 0, 9) / 9) * 235 + 10);
    return `background: rgb(${g},${g},${g}); color: ${g > 130 ? '#111' : '#fff'};`;
  };
  const outStyle = (v: number) => {
    const pct = Math.min(Math.abs(v) / maxAbs, 1) * 45;
    const col = v >= 0 ? 'var(--c-value)' : 'var(--c-neutral)';
    return `background: color-mix(in srgb, ${col} ${pct.toFixed(0)}%, var(--bg-elev));`;
  };

  function setKernel(a: number, c: number, e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = parseFloat(el.value);
    if (Number.isFinite(v)) {
      const cv = clamp(v, -9, 9);
      kernels[k][a][c] = cv;
      if (cv !== v) el.value = String(cv);
    }
  }
  function setBias(e: Event) {
    const el = e.currentTarget as HTMLInputElement;
    const v = parseFloat(el.value);
    if (Number.isFinite(v)) {
      bias = clamp(v, -9, 9);
      if (bias !== v) el.value = String(bias);
    }
  }
  function preset(id: string) {
    const p = KERNELS[k].find((q) => q.id === id);
    if (p) kernels[k] = clone(p.k);
  }
  const next = () => (pos = (sel + 1) % (M * M));
  const prev = () => (pos = (sel - 1 + M * M) % (M * M));
  async function moveTo(i: number, j: number) {
    pos = clamp(i, 0, M - 1) * M + clamp(j, 0, M - 1);
    await tick();
    outBtns[pos]?.focus();
  }
  function onKey(e: KeyboardEvent) {
    const d: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] };
    const m = d[e.key];
    if (!m) return;
    e.preventDefault();
    moveTo(si + m[0], sj + m[1]);
  }

  const sumText = $derived(
    prods.flat().map((p) => (p < 0 ? `(${fmt(p)})` : fmt(p))).join(' + ') + (bias !== 0 ? ` + bias ${fmt(bias)}` : ''),
  );
</script>

<div class="widget cv" data-testid="cv-root" data-k={k} data-pos={sel} data-flipped={flipped} data-bias={bias}
  data-img={IMAGES[imgIdx].id} data-out={JSON.stringify(out)} data-kernel={JSON.stringify(K)} data-eff={JSON.stringify(eff)}
  data-total={total + bias} style={`--cell:${cellPx}px; --k:${k};`}>
  <div class="widget-row" role="group" aria-label="Image">
    {#each IMAGES as im, n (im.id)}
      <button type="button" class="btn btn-small" class:active={imgIdx === n} aria-pressed={imgIdx === n} data-testid={`cv-img-${im.id}`} onclick={() => (imgIdx = n)}>{im.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Kernel size and mode">
    <button type="button" class="btn btn-small" class:active={k === 3} aria-pressed={k === 3} data-testid="cv-k3" onclick={() => { k = 3; pos = 0; }}>Kernel 3&times;3</button>
    <button type="button" class="btn btn-small" class:active={k === 2} aria-pressed={k === 2} data-testid="cv-k2" onclick={() => { k = 2; pos = 0; }}>Kernel 2&times;2</button>
    <button type="button" class="btn btn-small" class:active={!flipped} aria-pressed={!flipped} data-testid="cv-xcorr" onclick={() => (flipped = false)}>No flip (as in PyTorch)</button>
    <button type="button" class="btn btn-small" class:active={flipped} aria-pressed={flipped} data-testid="cv-conv" onclick={() => (flipped = true)}>Flip the kernel</button>
  </div>

  <div class="cap">Image, {N}&times;{N}, values 0 to 9 (dark to bright). The blue frame is the window at the selected position.</div>
  <div class="img" style={`width:${N * cellPx}px; height:${N * cellPx}px;`} role="group"
    aria-label={`Image of ${N} by ${N} pixels. Window of ${k} by ${k} pixels with top-left corner at row ${si}, column ${sj}.`}>
    {#each img as r, i (i)}
      {#each r as v, j (j)}<span class="pix" style={pixStyle(v)} data-testid={`cv-pix-${i}-${j}`}>{v}</span>{/each}
    {/each}
    <div class="win" data-testid="cv-win" style={`left:${sj * cellPx}px; top:${si * cellPx}px; width:${k * cellPx}px; height:${k * cellPx}px;`}></div>
  </div>

  <div class="kp">
    <div>
      <div class="cap">Kernel (edit the numbers)</div>
      <div class="kgrid" style={`grid-template-columns: repeat(${k}, 3.4rem);`} role="group" aria-label="Kernel values">
        {#each K as r, a (a)}
          {#each r as v, c (c)}
            <input type="number" class="kin" step="0.5" min="-9" max="9" inputmode="decimal" value={v} data-testid={`cv-kin-${a}-${c}`}
              aria-label={`Kernel row ${a}, column ${c}`} oninput={(e) => setKernel(a, c, e)} />
          {/each}
        {/each}
      </div>
    </div>
    <div>
      <div class="cap">Products at the window (pixel &times; weight{flipped ? ', flipped kernel' : ''})</div>
      <div class="kgrid" style={`grid-template-columns: repeat(${k}, 3.4rem);`} data-testid="cv-prods" role="group" aria-label="Products of window and kernel">
        {#each prods as r, a (a)}
          {#each r as p, c (c)}
            <span class="prod" title={`${img[si + a][sj + c]} times ${eff[a][c]} is ${p}`}><i>{img[si + a][sj + c]}&times;{fmt(eff[a][c])}</i><b>{fmt(p)}</b></span>
          {/each}
        {/each}
      </div>
    </div>
  </div>

  <div class="widget-row">
    <label class="blab">Bias <input type="number" class="kin bias" step="0.5" min="-9" max="9" inputmode="decimal" value={bias} data-testid="cv-bias" onchange={setBias} oninput={setBias} /></label>
    <button type="button" class="btn btn-small" data-testid="cv-prev" onclick={prev}>&larr; Previous position</button>
    <button type="button" class="btn btn-small" data-testid="cv-next" onclick={next}>Next position &rarr;</button>
  </div>

  <p class="readout" data-testid="cv-readout" aria-live="polite">
    Position {sel + 1} of {M * M}: row {si}, column {sj}. Sum = {sumText} = <b class="val">{fmt(total + bias)}</b>.
  </p>

  <div class="cap">Feature map, {M}&times;{M} (= {N} &minus; {k} + 1 in each direction). Tap a cell, or use the arrow keys, to move the window.</div>
  <div class="ogrid" style={`grid-template-columns: repeat(${M}, 3.4rem);`} role="group" aria-label="Feature map" tabindex="-1" onkeydown={onKey} data-testid="cv-out">
    {#each out as r, i (i)}
      {#each r as v, j (j)}
        <button type="button" class="ocell" class:sel={i === si && j === sj} style={outStyle(v)} bind:this={outBtns[i * M + j]}
          tabindex={i === si && j === sj ? 0 : -1} aria-pressed={i === si && j === sj} data-testid={`cv-out-${i}-${j}`}
          aria-label={`Feature map row ${i}, column ${j}, value ${v}`} onclick={() => (pos = i * M + j)}>{fmt(v)}</button>
      {/each}
    {/each}
  </div>

  <div class="widget-row">
    <span class="cap inline">Kernel presets:</span>
    {#each KERNELS[k] as p (p.id)}
      <button type="button" class="btn btn-small" data-testid={`cv-preset-${p.id}`} onclick={() => preset(p.id)}>{p.name}</button>
    {/each}
  </div>
  <p class="widget-hint">The window moves one pixel at a time and never leaves the image, so the map is smaller than the image. Blue cells are positive, grey cells negative; the number is always shown.</p>
</div>

<style>
  .cv .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin: 0.5rem 0 0.25rem; }
  .cap.inline { margin: 0; align-self: center; }
  .img { position: relative; display: grid; grid-template-columns: repeat(5, var(--cell)); margin: 0.25rem 0; }
  .pix { display: grid; place-items: center; height: var(--cell); font-size: 0.85rem; font-variant-numeric: tabular-nums; border: 1px solid rgba(128, 128, 128, 0.45); box-sizing: border-box; }
  .win { position: absolute; border: 3px solid var(--c-value); box-sizing: border-box; border-radius: 3px; pointer-events: none; box-shadow: 0 0 0 1px #fff; }
  .kp { display: flex; flex-wrap: wrap; gap: 0.5rem 1.2rem; }
  .kgrid, .ogrid { display: grid; gap: 3px; width: max-content; }
  .kin { font: inherit; font-size: 0.9rem; width: 3.4rem; height: 2.5rem; box-sizing: border-box; padding: 0 2px; text-align: center; background: var(--bg-elev); color: var(--text); border: 1.5px solid var(--c-grid); border-radius: 6px; }
  .kin.bias { width: 4rem; margin-left: 4px; }
  .kin:focus-visible, .ocell:focus-visible, .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .prod { display: grid; place-items: center; height: 2.5rem; border: 1px solid var(--c-grid); border-radius: 6px; line-height: 1.05; background: var(--bg-elev); }
  .prod i { font-style: normal; font-size: 0.62rem; color: var(--text-muted); }
  .prod b { font-size: 0.9rem; color: var(--c-value); font-variant-numeric: tabular-nums; }
  .ocell { font: inherit; font-size: 0.95rem; font-weight: 600; font-variant-numeric: tabular-nums; height: 2.75rem; min-width: 44px; border: 1.5px solid var(--c-grid); border-radius: 6px; color: var(--text); cursor: pointer; }
  .ocell.sel { border: 3px solid var(--c-value); }
  .readout { font-size: 0.9rem; margin: 0.4rem 0; overflow-wrap: anywhere; }
  .val { color: var(--c-value); }
  .blab { font-size: 0.85rem; display: inline-flex; align-items: center; }
  :global(html[data-lite='true']) .cv * { transition: none; animation: none; }
</style>
