<script lang="ts">
  // P5.3: apply classic 3x3 kernels to a code-generated scene (or the reader's own photo, processed only in this page).
  // Nothing animates, so Lite Mode needs no special case. Select an output pixel (tap, click or arrow keys) to see the patch, the kernel and the dot product.
  import { fmt } from '../kit/math';
  import { N, OUT, PRESETS, scene, withNoise, filter, kernelSum, range, resolveDisplay, colourise, patchOf, dot, SIGNED_CSS, type Display } from './kernelsFns';

  let presetId = $state('sobelx');
  let display = $state<Display>('auto');
  let noise = $state(0);
  let source = $state<'scene' | 'photo'>('scene');
  let photo = $state<number[] | null>(null);
  let photoNote = $state('');
  let sel = $state({ r: 35, c: 33 });
  let fileEl: HTMLInputElement | undefined = $state();

  const P = $derived(PRESETS.find((p) => p.id === presetId)!);
  const img = $derived(source === 'photo' && photo ? withNoise(photo, noise) : scene(noise));
  const out = $derived(filter(img, P));
  const rg = $derived(range(out));
  const mode = $derived(resolveDisplay(display, P));
  const col = $derived(colourise(out, mode));
  const ksum = $derived(kernelSum(P));

  // inspector
  const patch = $derived(patchOf(img, sel.r, sel.c));
  const k1 = $derived(P.kernels[0]);
  const prods = $derived(patch.map((v, i) => v * k1[i]));
  const s1 = $derived(prods.reduce((a, b) => a + b, 0));
  const s2 = $derived(P.magnitude ? dot(patch, P.kernels[1]) : 0);
  const outVal = $derived(P.magnitude ? Math.hypot(s1, s2) : s1 * P.factor);
  const angle = $derived((Math.atan2(s2, s1) * 180) / Math.PI);
  const arrow = $derived.by(() => {
    if (!P.magnitude || Math.hypot(s1, s2) < 1e-9) return null;
    const cx = sel.c + 1.5, cy = sel.r + 1.5, a = Math.atan2(s2, s1);
    return { x1: cx, y1: cy, x2: cx + 7 * Math.cos(a), y2: cy + 7 * Math.sin(a) };
  });

  let inCv: HTMLCanvasElement | undefined = $state();
  let outCv: HTMLCanvasElement | undefined = $state();
  $effect(() => {
    if (!inCv) return;
    const ctx = inCv.getContext('2d');
    if (!ctx) return;
    const im = ctx.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const g = img[i]; im.data[4 * i] = g; im.data[4 * i + 1] = g; im.data[4 * i + 2] = g; im.data[4 * i + 3] = 255; }
    ctx.putImageData(im, 0, 0);
  });
  $effect(() => {
    if (!outCv) return;
    const ctx = outCv.getContext('2d');
    if (!ctx) return;
    const im = ctx.createImageData(N, N); // the 1-pixel border stays transparent: valid mode has no output there
    const rgb = col.rgb;
    for (let r = 0; r < OUT; r++) for (let c = 0; c < OUT; c++) {
      const o = 4 * ((r + 1) * N + c + 1), s = 3 * (r * OUT + c);
      im.data[o] = rgb[s]; im.data[o + 1] = rgb[s + 1]; im.data[o + 2] = rgb[s + 2]; im.data[o + 3] = 255;
    }
    ctx.putImageData(im, 0, 0);
  });

  const clamp = (v: number) => Math.max(0, Math.min(OUT - 1, v));
  function pick(e: PointerEvent) {
    const el = e.currentTarget as HTMLElement;
    const b = el.getBoundingClientRect();
    const x = ((e.clientX - b.left) / b.width) * N, y = ((e.clientY - b.top) / b.height) * N;
    sel = { r: clamp(Math.floor(y) - 1), c: clamp(Math.floor(x) - 1) };
  }
  function down(e: PointerEvent) { pick(e); (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId); }
  function move(e: PointerEvent) { if (e.buttons) pick(e); }
  function key(e: KeyboardEvent) {
    const step = e.shiftKey ? 5 : 1;
    let { r, c } = sel;
    if (e.key === 'ArrowLeft') c -= step; else if (e.key === 'ArrowRight') c += step;
    else if (e.key === 'ArrowUp') r -= step; else if (e.key === 'ArrowDown') r += step;
    else return;
    e.preventDefault();
    sel = { r: clamp(r), c: clamp(c) };
  }

  function loadPhoto(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      // downscale to 80 x 80 in one step (centre crop), then grey = 0.299 R + 0.587 G + 0.114 B
      const cv = document.createElement('canvas');
      cv.width = N; cv.height = N;
      const ctx = cv.getContext('2d', { willReadFrequently: true })!;
      const s = Math.min(im.naturalWidth, im.naturalHeight);
      ctx.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, N, N);
      const d = ctx.getImageData(0, 0, N, N).data;
      const g: number[] = [];
      for (let i = 0; i < N * N; i++) g.push(Math.round(0.299 * d[4 * i] + 0.587 * d[4 * i + 1] + 0.114 * d[4 * i + 2]));
      photo = g; source = 'photo'; photoNote = 'Your photo, cropped to a square and shrunk to 80 by 80 grey pixels.';
      URL.revokeObjectURL(url);
    };
    im.onerror = () => { photoNote = 'That file could not be read as a picture.'; URL.revokeObjectURL(url); };
    im.src = url;
  }

  const DISPLAYS: { id: Display; label: string }[] = [
    { id: 'auto', label: 'Auto' }, { id: 'clip', label: 'Clip to 0–255' }, { id: 'rescale', label: 'Rescale min–max' },
    { id: 'abs', label: 'Absolute value' }, { id: 'signed', label: 'Signed colours' },
  ];
  const MODE_NAME: Record<string, string> = { clip: 'clip to 0–255', rescale: 'rescale min–max', abs: 'absolute value', signed: 'signed colours' };
  const fk = (v: number) => fmt(v, 0);
  const big = $derived(Math.max(Math.abs(rg.min), Math.abs(rg.max)));
</script>

<div class="widget kfl" data-testid="kfl-root" data-preset={presetId} data-mode={mode} data-sum={fmt(ksum, 4)} data-min={fmt(rg.min, 2)} data-max={fmt(rg.max, 2)} data-sel={`${sel.r},${sel.c}`} data-out={fmt(outVal, 2)}>
  <div class="widget-title">Picture</div>
  <div class="widget-row" role="group" aria-label="Which picture">
    <button type="button" class="btn btn-small" class:active={source === 'scene'} aria-pressed={source === 'scene'} data-testid="kfl-scene" onclick={() => (source = 'scene')}>Test scene</button>
    <button type="button" class="btn btn-small" class:active={source === 'photo'} aria-pressed={source === 'photo'} disabled={!photo} data-testid="kfl-photo-btn" onclick={() => (source = 'photo')}>My photo</button>
    <button type="button" class="btn btn-small" data-testid="kfl-upload" onclick={() => fileEl?.click()}>Choose a photo…</button>
    <input bind:this={fileEl} class="file" type="file" tabindex="-1" accept="image/*" data-testid="kfl-file" aria-label="Choose a photo from your device" onchange={loadPhoto} />
  </div>
  <div class="widget-row" role="group" aria-label="Noise added to the picture">
    <span class="lab">Noise</span>
    {#each [[0, 'None'], [12, 'Some'], [25, 'More']] as [v, name] (v)}
      <button type="button" class="btn btn-small" class:active={noise === v} aria-pressed={noise === v} data-testid={`kfl-noise-${v}`} onclick={() => (noise = v as number)}>{name}{v ? ` (σ ${v})` : ''}</button>
    {/each}
  </div>
  <p class="small note">{source === 'photo' && photo ? photoNote : 'Built-in scene made by code: a left-to-right brightness ramp, a disc, a dark rectangle, a diagonal line and two letter-like strokes.'} Noise is random and fixed (the same dots every time), in 0–255 units.</p>

  <div class="widget-title">Kernel</div>
  <div class="widget-row" role="group" aria-label="Choose a kernel">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={presetId === p.id} aria-pressed={presetId === p.id} data-testid={`kfl-k-${p.id}`} onclick={() => (presetId = p.id)}>{p.name}</button>
    {/each}
  </div>

  <div class="kernels" data-testid="kfl-kernel">
    {#each P.kernels as k, ki (ki)}
      <div class="kgrid-wrap">
        {#if P.magnitude}<span class="kcap">{ki === 0 ? 'x kernel' : 'y kernel'}</span>{/if}
        {#if P.factorLabel}<span class="factor">{P.factorLabel} ×</span>{/if}
        <div class="kgrid" role="img" aria-label={`3 by 3 kernel: ${k.join(', ')}${P.factorLabel ? `, times ${P.factorLabel}` : ''}`}>
          {#each k as v, i (i)}<span class:neg={v < 0} class:pos={v > 0}>{fk(v)}</span>{/each}
        </div>
      </div>
    {/each}
    <div class="ksum"><span>Sum of weights</span><strong data-testid="kfl-ksum">{fmt(ksum, 3)}</strong></div>
  </div>
  <p class="small note" data-testid="kfl-note">{P.note}</p>

  <div class="widget-row" role="group" aria-label="How to show the output">
    <span class="lab">Show output as</span>
    {#each DISPLAYS as d (d.id)}
      <button type="button" class="btn btn-small" class:active={display === d.id} aria-pressed={display === d.id} data-testid={`kfl-d-${d.id}`} onclick={() => (display = d.id)}>{d.label}</button>
    {/each}
  </div>
  <p class="small note">Auto: signed colours if the weights sum to 0, absolute value for the magnitude, otherwise clip.</p>

  <div class="pair">
    <figure>
      <figcaption>Input ({N}×{N}, values 0–255)</figcaption>
      <div class="frame" role="group" tabindex="0" aria-label="Input picture. Arrow keys move the selected 3 by 3 patch. Shift plus arrow moves 5 pixels." data-testid="kfl-in" onpointerdown={down} onpointermove={move} onkeydown={key}>
        <canvas bind:this={inCv} width={N} height={N} aria-hidden="true"></canvas>
        <svg viewBox="0 0 {N} {N}" aria-hidden="true">
          <rect x={sel.c} y={sel.r} width="3" height="3" class="halo" /><rect x={sel.c} y={sel.r} width="3" height="3" class="ring" />
        </svg>
      </div>
    </figure>
    <figure>
      <figcaption>Output ({OUT}×{OUT}, {MODE_NAME[mode]})</figcaption>
      <div class="frame" role="group" tabindex="0" aria-label="Output picture. Arrow keys move the selected pixel. Shift plus arrow moves 5 pixels." data-testid="kfl-out" onpointerdown={down} onpointermove={move} onkeydown={key}>
        <canvas bind:this={outCv} width={N} height={N} aria-hidden="true"></canvas>
        <svg viewBox="0 0 {N} {N}" aria-hidden="true">
          <rect x={sel.c} y={sel.r} width="3" height="3" class="halo" /><rect x={sel.c} y={sel.r} width="3" height="3" class="ring" />
          {#if arrow}<line x1={arrow.x1} y1={arrow.y1} x2={arrow.x2} y2={arrow.y2} class="arrowhalo" /><line x1={arrow.x1} y1={arrow.y1} x2={arrow.x2} y2={arrow.y2} class="arrow" />{/if}
        </svg>
      </div>
    </figure>
  </div>
  <div class="legend" data-testid="kfl-legend">
    {#if mode === 'signed'}
      <div class="bar" style:background={SIGNED_CSS}></div>
      <div class="ticks"><span>−{fmt(big, 0)} (negative)</span><span>0</span><span>+{fmt(big, 0)} (positive)</span></div>
    {:else if mode === 'clip'}
      <div class="bar" style:background="linear-gradient(to right,#000,#fff)"></div>
      <div class="ticks"><span>0 or less</span><span></span><span>255 or more</span></div>
    {:else if mode === 'abs'}
      <div class="bar" style:background="linear-gradient(to right,#000,#fff)"></div>
      <div class="ticks"><span>0</span><span></span><span>{fmt(big, 0)} (largest size)</span></div>
    {:else}
      <div class="bar" style:background="linear-gradient(to right,#000,#fff)"></div>
      <div class="ticks"><span>{fmt(rg.min, 0)} (smallest)</span><span></span><span>{fmt(rg.max, 0)} (largest)</span></div>
    {/if}
  </div>
  <p class="small">Output values run from <strong data-testid="kfl-min">{fmt(rg.min, 1)}</strong> to <strong data-testid="kfl-max">{fmt(rg.max, 1)}</strong>. Input values are in 0–255.</p>

  <div class="widget-title">One output pixel (row {sel.r}, column {sel.c} of the output)</div>
  <div class="trio" data-testid="kfl-inspect">
    <div><span class="kcap">Patch (input)</span>
      <div class="kgrid" role="img" aria-label={`Patch values: ${patch.join(', ')}`}>{#each patch as v, i (i)}<span>{v}</span>{/each}</div></div>
    <span class="op">×</span>
    <div><span class="kcap">{P.magnitude ? 'x kernel' : 'Kernel'}</span>
      <div class="kgrid" role="img" aria-label={`Kernel weights: ${k1.join(', ')}`}>{#each k1 as v, i (i)}<span>{fk(v)}</span>{/each}</div></div>
    <span class="op">=</span>
    <div><span class="kcap">Products</span>
      <div class="kgrid" role="img" aria-label={`Products: ${prods.join(', ')}`}>{#each prods as v, i (i)}<span class:neg={v < 0}>{fk(v)}</span>{/each}</div></div>
  </div>
  <p class="calc" data-testid="kfl-calc" aria-live="polite">
    {#if P.magnitude}
      Sobel x = <strong>{fk(s1)}</strong>, Sobel y = <strong>{fk(s2)}</strong>. Magnitude = √(x² + y²) = <strong data-testid="kfl-result">{fmt(outVal, 1)}</strong>. Direction = <strong data-testid="kfl-angle">{fmt(angle, 1)}°</strong> (y points down; the arrow points toward brighter pixels).
    {:else if P.factorLabel}
      Sum of products = <strong>{fk(s1)}</strong>, times {P.factorLabel} = <strong data-testid="kfl-result">{fmt(outVal, 1)}</strong>.
    {:else}
      Sum of products = <strong data-testid="kfl-result">{fk(outVal)}</strong>.
    {/if}
  </p>
  <p class="small note">The output border is blank: valid mode drops one pixel on each side (P5.4 covers padding).</p>
</div>

<style>
  .kfl { display: grid; gap: 0.55rem; }
  .lab { font-size: 0.85rem; opacity: 0.8; align-self: center; }
  .note { margin: 0; opacity: 0.85; }
  .file { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  .kernels { display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; align-items: flex-end; }
  .kgrid-wrap { display: flex; align-items: center; gap: 0.35rem; position: relative; }
  .kcap { display: block; font-size: 0.75rem; opacity: 0.8; margin-bottom: 0.15rem; }
  .kgrid-wrap .kcap { position: absolute; top: -1.1rem; left: 0; margin: 0; }
  .kernels { padding-top: 0.9rem; }
  .factor { font-weight: 600; white-space: nowrap; }
  .kgrid { display: grid; grid-template-columns: repeat(3, minmax(1.9rem, 1fr)); gap: 2px; font-variant-numeric: tabular-nums; }
  .kgrid span { text-align: center; padding: 0.15rem 0; background: color-mix(in srgb, var(--border) 45%, transparent); border-radius: 3px; font-size: 0.82rem; min-width: 0; }
  .kgrid span.pos { color: var(--c-value); font-weight: 600; }
  .kgrid span.neg { color: var(--c-second); font-weight: 600; }
  .ksum { display: flex; flex-direction: column; font-size: 0.8rem; }
  .ksum strong { font-size: 1.1rem; }
  .pair { display: grid; grid-template-columns: repeat(2, minmax(0, 300px)); gap: 0.6rem; justify-content: center; }
  .pair figure { margin: 0; min-width: 0; }
  .pair figcaption { font-size: 0.75rem; margin-bottom: 0.2rem; }
  .frame { position: relative; line-height: 0; border: 1px solid var(--border); border-radius: 4px; touch-action: none; cursor: crosshair; }
  .frame canvas { width: 100%; aspect-ratio: 1; display: block; image-rendering: pixelated; }
  .frame svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .frame:focus-visible { outline: 3px solid var(--c-value); outline-offset: 2px; }
  .halo { fill: none; stroke: #fff; stroke-width: 1.7; }
  .ring { fill: none; stroke: #1f6fd1; stroke-width: 0.9; }
  .arrowhalo { stroke: #fff; stroke-width: 1.5; stroke-linecap: round; }
  .arrow { stroke: #c2307a; stroke-width: 0.8; stroke-linecap: round; }
  .legend { max-width: 620px; margin: 0 auto; width: 100%; }
  .bar { height: 10px; border: 1px solid var(--border); border-radius: 3px; }
  .ticks { display: flex; justify-content: space-between; font-size: 0.72rem; gap: 0.4rem; }
  .trio { display: flex; align-items: flex-end; gap: 0.2rem; flex-wrap: nowrap; }
  .trio > div { flex: 1 1 0; min-width: 0; }
  .trio .kgrid { grid-template-columns: repeat(3, 1fr); }
  .trio .kgrid span { font-size: 0.64rem; font-weight: 400; padding: 0.15rem 0; letter-spacing: -0.02em; }
  .trio .kgrid span.neg { font-weight: 400; }
  .op { padding-bottom: 0.4rem; font-weight: 700; }
  .calc { margin: 0; overflow-wrap: anywhere; }
  .small { font-size: 0.85rem; margin: 0; }
</style>
