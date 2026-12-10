<script lang="ts">
  // P10.E7: an image becomes tokens in a prompt. Pure arithmetic (no model): the page cuts a drawn scene into patches,
  // shows the shapes of LLaVA-1.5 (7B), places the image slots among 18 text tokens and compares with a context window.
  import {
    SIZES, PATCHES, POOLS, WINDOWS, TEXT_BEFORE, TEXT_AFTER, TEXT_TOKENS, D_VISION, D_LLM,
    gridSide, unusedPixels, patchNumbers, pooledSide, imageTokens, patchCount, seqLength, share, fits, scoreEntries, scoreRatio,
    pct, fmtInt, scene, patchMean,
  } from './multimodalTokenFns';

  const STEPS = ['The image', 'Cut into patches', 'Embed, merge, project', 'Placed in the prompt', 'One sequence'];

  let size = $state<number>(336);
  let patch = $state<number>(14);
  let pool = $state<number>(1);
  let win = $state<number>(4096);
  let step = $state(0);
  let showAll = $state(false);
  let row = $state(8);
  let col = $state(12);
  let canvas: HTMLCanvasElement | undefined = $state();

  const g = $derived(gridSide(size, patch));
  const unused = $derived(unusedPixels(size, patch));
  const nPatch = $derived(patchCount(size, patch));
  const gp = $derived(pooledSide(size, patch, pool));
  const n = $derived(imageTokens(size, patch, pool));
  const T = $derived(seqLength(n));
  const sh = $derived(share(n, win));
  const ok = $derived(fits(n, win));
  const imgShare = $derived(n / win);
  const r = $derived(Math.min(row, g - 1));
  const c = $derived(Math.min(col, g - 1));
  const mean = $derived(patchMean(r, c, patch, size));
  const D = $derived(patchNumbers(patch));
  const lines = $derived.by(() => {
    let d = '';
    for (let k = 1; k <= g; k++) d += `M${k * patch} 0V${size}M0 ${k * patch}H${size}`;
    return d;
  });
  const showStep = (k: number) => showAll || step === k;
  const gridOn = $derived(showAll || step >= 1);

  $effect(() => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const N = 168;
    const img = ctx.createImageData(N, N);
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const [rr, gg, bb] = scene((x + 0.5) / N, (y + 0.5) / N);
        const i = 4 * (y * N + x);
        img.data[i] = rr; img.data[i + 1] = gg; img.data[i + 2] = bb; img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  });

  const go = (d: number) => { step = Math.min(STEPS.length - 1, Math.max(0, step + d)); };
  const dots = $derived(Math.min(n, 12));
</script>

<div class="mt" data-testid="mt-root" data-step={step} data-n={n}>
  <div class="mt-ctl" role="group" aria-label="Image side in pixels">
    <span class="mt-l">Image side (pixels)</span>
    <div class="mt-row">
      {#each SIZES as s (s)}
        <button type="button" class="mt-pill" aria-pressed={size === s} data-testid={`mt-size-${s}`} onclick={() => { size = s; }}>{s}</button>
      {/each}
    </div>
  </div>
  <div class="mt-ctl" role="group" aria-label="Patch side in pixels">
    <span class="mt-l">Patch side (pixels)</span>
    <div class="mt-row">
      {#each PATCHES as p (p)}
        <button type="button" class="mt-pill" aria-pressed={patch === p} data-testid={`mt-patch-${p}`} onclick={() => { patch = p; }}>{p}</button>
      {/each}
    </div>
  </div>
  <div class="mt-ctl" role="group" aria-label="Merge n by n neighbouring features into one token">
    <span class="mt-l">Merge n by n features</span>
    <div class="mt-row">
      {#each POOLS as q (q)}
        <button type="button" class="mt-pill" aria-pressed={pool === q} data-testid={`mt-pool-${q}`} onclick={() => { pool = q; }}>{q === 1 ? 'none' : `${q} by ${q}`}</button>
      {/each}
    </div>
  </div>
  <div class="mt-ctl" role="group" aria-label="Context window in tokens">
    <span class="mt-l">Context window (tokens)</span>
    <div class="mt-row">
      {#each WINDOWS as w (w)}
        <button type="button" class="mt-pill" aria-pressed={win === w} data-testid={`mt-win-${w}`} onclick={() => { win = w; }}>{fmtInt(w)}</button>
      {/each}
    </div>
  </div>

  <div class="mt-nav">
    <button type="button" class="mt-pill" data-testid="mt-back" disabled={step === 0 || showAll} onclick={() => go(-1)}>Back</button>
    <button type="button" class="mt-pill mt-primary" data-testid="mt-next" disabled={step === STEPS.length - 1 || showAll} onclick={() => go(1)}>Next step</button>
    <button type="button" class="mt-pill" data-testid="mt-all" aria-pressed={showAll} onclick={() => { showAll = !showAll; }}>Show all steps</button>
  </div>
  <p class="mt-step" data-testid="mt-stepname" aria-live="polite">{showAll ? 'All steps' : `Step ${step + 1} of ${STEPS.length}: ${STEPS[step]}`}</p>

  <div class="mt-img">
    <div class="mt-frame">
      <canvas bind:this={canvas} width="168" height="168" aria-label="A drawn picture: a house, a sun and hills" role="img"></canvas>
      <svg viewBox={`0 0 ${size} ${size}`} aria-hidden="true" class="mt-over">
        {#if gridOn}
          <path d={lines} class="mt-grid" />
          {#if unused > 0}
            <rect x={g * patch} y="0" width={unused} height={size} class="mt-unused" />
            <rect x="0" y={g * patch} width={size} height={unused} class="mt-unused" />
          {/if}
          <rect x={c * patch} y={r * patch} width={patch} height={patch} class="mt-sel" />
        {/if}
      </svg>
    </div>
    <p class="mt-cap" data-testid="mt-imgcap">{size} by {size} pixels, 3 colour channels.</p>
  </div>

  {#if showStep(1)}
    <section class="mt-pan" data-testid="mt-p1">
      <p><b data-testid="mt-grid">{g} by {g} = {fmtInt(nPatch)} patches</b>, each {patch} by {patch} pixels, so one flattened patch is {patch}·{patch}·3 = <b data-testid="mt-d">{fmtInt(D)}</b> numbers.</p>
      {#if unused > 0}
        <p class="mt-warn" data-testid="mt-unused"><b aria-hidden="true">!</b> {size} is not a multiple of {patch}: {size}/{patch} = {(size / patch).toFixed(2)}, so the last {unused} pixel columns and rows (shaded) are not read.</p>
      {/if}
      <div class="mt-pick">
        <label for="mt-r">Patch row {r + 1}</label>
        <input id="mt-r" type="range" min="0" max={g - 1} step="1" value={r} data-testid="mt-row" oninput={(e) => { row = +(e.currentTarget as HTMLInputElement).value; }} />
        <label for="mt-c">Patch column {c + 1}</label>
        <input id="mt-c" type="range" min="0" max={g - 1} step="1" value={c} data-testid="mt-col" oninput={(e) => { col = +(e.currentTarget as HTMLInputElement).value; }} />
      </div>
      <p class="mt-sm" data-testid="mt-mean">
        <span class="mt-sw" style={`background: rgb(${mean[0]}, ${mean[1]}, ${mean[2]})`} aria-hidden="true"></span>
        Outlined patch ({r + 1}, {c + 1}): mean colour R {mean[0]}, G {mean[1]}, B {mean[2]} (of 255).
      </p>
    </section>
  {/if}

  {#if showStep(2)}
    <section class="mt-pan" data-testid="mt-p2">
      <ol class="mt-shapes">
        <li><span class="mt-k">Flatten</span> each patch: <code>({fmtInt(nPatch)}, {fmtInt(D)})</code></li>
        <li><span class="mt-k">Vision encoder</span> (a ViT, many layers): <code>({fmtInt(nPatch)}, {fmtInt(D_VISION)})</code></li>
        {#if pool > 1}
          <li><span class="mt-k">Merge</span> {pool} by {pool} neighbours: <code>({fmtInt(n)}, {fmtInt(D_VISION)})</code>{#if g % pool !== 0}{' '}(the last {g % pool} {g % pool === 1 ? 'row and column' : 'rows and columns'} of the {g} by {g} grid {g % pool === 1 ? 'is' : 'are'} dropped){/if}</li>
        {/if}
        <li><span class="mt-k">Projector</span> (MLP) to the LLM's width: <code data-testid="mt-shape">({fmtInt(n)}, {fmtInt(D_LLM)})</code></li>
      </ol>
      <p class="mt-sm">Widths 1,024 and 4,096 are those of LLaVA-1.5 7B (checked in the lesson). Merging is shown before the projector; where it happens is a design choice.</p>
    </section>
  {/if}

  {#if showStep(3)}
    <section class="mt-pan" data-testid="mt-p3">
      <p class="mt-sm">Prompt: <code>USER: &lt;image&gt;\nWhat is in this picture? ASSISTANT:</code> with the <code>&lt;image&gt;</code> slot expanded into <b data-testid="mt-tokens">{fmtInt(n)}</b> image {n === 1 ? 'slot' : 'slots'}.</p>
      <div class="mt-seq" role="img" aria-label={`The sequence: ${TEXT_BEFORE} text tokens, ${n} image tokens, ${TEXT_AFTER} text tokens`} data-testid="mt-seq">
        <div class="mt-chip mt-text" style={`flex: ${TEXT_BEFORE} 1 3.2rem`}><b>{TEXT_BEFORE}</b> text</div>
        <div class="mt-chip mt-image" style={`flex: ${Math.max(n, 40)} 1 5rem`}><b>{fmtInt(n)}</b> image{#if n > 60} <span class="mt-dots" aria-hidden="true">{'▪'.repeat(dots)} …</span>{/if}</div>
        <div class="mt-chip mt-text" style={`flex: ${TEXT_AFTER} 1 3.2rem`}><b>{TEXT_AFTER}</b> text</div>
      </div>
      <p class="mt-sm">Text tokens counted with the LLaVA-1.5 tokenizer: 5 before the image slots (<code>&lt;s&gt;</code> and “USER:”) and 13 after them.</p>
      <p class="mt-sm" data-testid="mt-bartitle">The window of {fmtInt(win)} tokens:</p>
      <div class="mt-bar" role="img" aria-label={`${pct(sh)} of the window is used`}>
        <div class="mt-fill-img" style={`width: ${Math.min(100, 100 * imgShare)}%`}></div>
        <div class="mt-fill-txt" style={`width: ${Math.max(0, Math.min(100 - 100 * Math.min(1, imgShare), (100 * TEXT_TOKENS) / win))}%`}></div>
      </div>
      <p class="mt-status" class:ok class:bad={!ok} data-testid="mt-fit">
        <b aria-hidden="true">{ok ? '✓' : '✗'}</b>
        {fmtInt(T)} of {fmtInt(win)} tokens ({pct(sh)}). {ok ? `Left for the answer and the rest of the chat: ${fmtInt(win - T)}.` : `Does not fit: ${fmtInt(T - win)} tokens too many.`}
      </p>
    </section>
  {/if}

  {#if showStep(4)}
    <section class="mt-pan" data-testid="mt-p4">
      <p>The language model reads <b data-testid="mt-T">{fmtInt(T)}</b> vectors of width {fmtInt(D_LLM)}: {fmtInt(n)} from the image and {TEXT_TOKENS} from the words. It cannot tell, from the sequence alone, which is which except by the vectors and the positions.</p>
      <p>One attention head in one layer scores every pair: <b data-testid="mt-scores">{fmtInt(scoreEntries(T))}</b> entries, which is <b data-testid="mt-ratio">{fmtInt(Math.round(scoreRatio(n)))}</b>× the {fmtInt(scoreEntries(TEXT_TOKENS))} of the words alone ({fmtInt(T)}/{TEXT_TOKENS} = {(T / TEXT_TOKENS).toFixed(1)}× as many tokens, squared).</p>
    </section>
  {/if}
</div>

<style>
  .mt { max-width: 36rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.45rem; font-size: 0.84rem; }
  .mt > * { min-width: 0; }
  .mt button:focus-visible, .mt input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .mt-ctl { display: grid; gap: 0.15rem; }
  .mt-l { font-weight: 600; font-size: 0.82rem; }
  .mt-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .mt-nav { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .mt-pill { min-height: 44px; min-width: 44px; padding: 0.2rem 0.6rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .mt-pill[aria-pressed='true'], .mt-primary { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .mt-pill:disabled { opacity: 0.5; cursor: default; }
  .mt-step { margin: 0; font-weight: 700; }
  .mt-img { display: grid; justify-items: center; gap: 0.2rem; }
  .mt-frame { position: relative; width: min(100%, 19rem); aspect-ratio: 1; border: 1px solid var(--border); }
  .mt-frame canvas { width: 100%; height: 100%; display: block; image-rendering: auto; }
  .mt-over { position: absolute; inset: 0; width: 100%; height: 100%; }
  .mt-grid { fill: none; stroke: rgba(20, 20, 30, 0.55); stroke-width: 1; vector-effect: non-scaling-stroke; }
  .mt-unused { fill: rgba(120, 120, 130, 0.65); }
  .mt-sel { fill: rgba(31, 111, 209, 0.25); stroke: var(--c-value); stroke-width: 3; vector-effect: non-scaling-stroke; }
  .mt-cap, .mt-sm { margin: 0; color: var(--text-muted); font-size: 0.78rem; overflow-wrap: anywhere; }
  .mt-pan { border: 1px solid var(--border); border-left: 4px solid var(--c-value); border-radius: var(--radius-sm); padding: 0.35rem 0.5rem; background: var(--bg-elev); display: grid; gap: 0.3rem; }
  .mt-pan p { margin: 0; overflow-wrap: anywhere; }
  .mt-pick { display: grid; gap: 0.1rem; }
  .mt-pick input { width: 100%; min-height: 36px; }
  .mt-warn { padding: 0.2rem 0.4rem; border-left: 4px solid var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .mt-warn b { color: var(--c-bad); }
  .mt-sw { display: inline-block; width: 1rem; height: 1rem; vertical-align: -0.2rem; border: 1px solid var(--border); margin-right: 0.3rem; }
  .mt-shapes { margin: 0; padding-left: 1.1rem; display: grid; gap: 0.25rem; }
  .mt-k { font-weight: 700; }
  .mt code { font-size: 0.78rem; overflow-wrap: anywhere; }
  .mt-seq { display: flex; gap: 0.25rem; align-items: stretch; }
  .mt-chip { min-width: 0; padding: 0.3rem 0.3rem; border: 1px solid var(--border); border-radius: var(--radius-sm); font-size: 0.76rem; text-align: center; overflow: hidden; }
  .mt-text { background: color-mix(in srgb, var(--c-neutral) 14%, var(--bg-elev)); border-left: 4px solid var(--c-neutral); }
  .mt-image { background: color-mix(in srgb, var(--c-value) 16%, var(--bg-elev)); border-left: 4px solid var(--c-value); }
  .mt-dots { color: var(--c-value); letter-spacing: 0; }
  .mt-bar { display: flex; height: 1.1rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); overflow: hidden; }
  .mt-fill-img { background: var(--c-value); min-width: 2px; }
  .mt-fill-txt { background: var(--c-neutral); min-width: 2px; }
  .mt-status { padding: 0.25rem 0.45rem; border-left: 4px solid var(--c-neutral); border-radius: var(--radius-sm); }
  .mt-status.ok { border-left-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 12%, var(--bg-elev)); }
  .mt-status.bad { border-left-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .mt-status.ok b { color: var(--c-good); }
  .mt-status.bad b { color: var(--c-bad); }
</style>
