<script lang="ts">
  // P10.C2 signature widget: generation step by step, with a KV cache and without. One row per step, one column per
  // token position. Counters come from the model shape (kvCacheFns.ts); nothing here is measured.
  import { onMount, onDestroy } from 'svelte';
  import {
    SHAPES, runRows, cellKind, cacheBytes, linearPerToken, pairFlops, fmtFlops, fmtBytes, fmtInt, type KvShape,
  } from './kvCacheFns';

  const G = 12; // decode steps shown
  const LONG = [1024, 8192, 32768];

  let shapeId = $state('gpt2');
  let bytes = $state(2);
  let P = $state(4);
  let step = $state(0);
  let long = $state(1);
  let playing = $state(false);
  let calm = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const shape = $derived<KvShape>(SHAPES.find((s) => s.id === shapeId)!);
  const rows = $derived(runRows(shape, P, G, bytes));
  const cur = $derived(rows[step]);
  const T = $derived(P + G);
  const cell = $derived(Math.min(16, Math.floor(270 / T)));
  const x0 = 38;
  const rowH = 13;
  const W = 320;
  const H = (G + 1) * rowH + 14;

  const note = $derived.by(() => {
    if (step === 0) {
      return `Prefill. All ${P} prompt tokens go through the model in one pass. Every layer stores the ${P} keys and ${P} values it computed. The model then picks the first new token.`;
    }
    return `Decode step ${step}. The newest token (position ${cur.s}) gets its own query, key and value in every layer. Its key and value are appended to each layer's cache, which now holds ${cur.s} entries. Its query is compared with all ${cur.s} stored keys. ${
      step > 0 ? `Without a cache the model would run all ${cur.s} positions again.` : ''
    }`;
  });

  const lng = $derived.by(() => {
    const s = LONG[long];
    const w = linearPerToken(shape) + pairFlops(shape, 1, s);
    const n = linearPerToken(shape) * s + pairFlops(shape, s, s);
    return { s, w, n, c: cacheBytes(shape, s, bytes), ratio: n / w };
  });

  onMount(() => {
    const check = () => {
      calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.lite === 'true';
      if (calm) stop();
    };
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    return () => mo.disconnect();
  });
  onDestroy(() => clearInterval(timer));

  function stop() { playing = false; clearInterval(timer); }
  function go(k: number) { stop(); step = Math.max(0, Math.min(G, k)); }
  function play() {
    if (playing) { stop(); return; }
    if (calm) { step = G; return; }
    if (step >= G) step = 0;
    playing = true;
    timer = setInterval(() => {
      if (step >= G) { stop(); return; }
      step += 1;
      if (step >= G) stop();
    }, 900);
  }
  function setP(v: number) { stop(); P = v; }
  const kinds = ['cache', 'nocache'] as const;
</script>

<div class="kg" data-testid="kg-root" data-step={step} data-shape={shapeId}>
  <div class="kg-row" role="group" aria-label="Model shape">
    {#each SHAPES as s (s.id)}
      <button type="button" class="kg-pill" aria-pressed={shapeId === s.id} data-testid={`kg-shape-${s.id}`} onclick={() => { shapeId = s.id; }}>{s.label}</button>
    {/each}
    <span class="kg-gap"></span>
    <button type="button" class="kg-pill" aria-pressed={bytes === 2} data-testid="kg-bytes-2" onclick={() => { bytes = 2; }}>16-bit</button>
    <button type="button" class="kg-pill" aria-pressed={bytes === 4} data-testid="kg-bytes-4" onclick={() => { bytes = 4; }}>32-bit</button>
  </div>
  <p class="kg-src" data-testid="kg-source">{shape.source}.</p>

  <label class="kg-label">Prompt length: <b data-testid="kg-p">{P}</b> tokens
    <input type="range" min="1" max="6" step="1" value={P} data-testid="kg-prompt" oninput={(e) => setP(+(e.currentTarget as HTMLInputElement).value)} />
  </label>

  <div class="kg-row kg-nav">
    <button type="button" class="btn btn-small" data-testid="kg-back" aria-disabled={step === 0} onclick={() => { if (step > 0) go(step - 1); }}>← Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="kg-next" aria-disabled={step === G} onclick={() => { if (step < G) go(step + 1); }}>Next token →</button>
    <button type="button" class="btn btn-small" data-testid="kg-play" onclick={play}>{playing ? 'Pause' : calm ? 'Show the end' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="kg-reset" onclick={() => go(0)}>Reset</button>
  </div>
  <label class="kg-label">Step: <b data-testid="kg-step">{step === 0 ? 'prefill' : step}</b> of {G}
    <input type="range" min="0" max={G} step="1" value={step} data-testid="kg-slider" aria-valuetext={step === 0 ? 'prefill' : `decode step ${step}`} oninput={(e) => go(+(e.currentTarget as HTMLInputElement).value)} />
  </label>

  <p class="kg-note" data-testid="kg-note" aria-live="polite">{note}</p>

  {#each kinds as mode (mode)}
    <div class="kg-panel" data-testid={`kg-panel-${mode}`}>
      <p class="kg-title">{mode === 'cache' ? 'With a KV cache' : 'Without a cache'}</p>
      <svg viewBox={`0 0 ${W} ${H}`} class="kg-svg" role="img" aria-label={mode === 'cache'
        ? `Rows are steps, columns are token positions. In step ${step}, ${cur.newTokens} position${cur.newTokens === 1 ? ' is' : 's are'} computed and ${cur.s - cur.newTokens} are read from the cache.`
        : `Rows are steps, columns are token positions. In step ${step}, all ${cur.s} positions are computed, ${step === 0 ? 0 : cur.s - 1} of them again.`}>
        <defs>
          <pattern id={`kg-hatch-${mode}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="4" height="4" class="kg-hatch-bg" />
            <line x1="0" y1="0" x2="0" y2="4" class="kg-hatch-line" />
          </pattern>
        </defs>
        {#each Array.from({ length: G + 1 }, (_, r) => r) as r (r)}
          <text x={x0 - 6} y={r * rowH + 10} text-anchor="end" class="kg-axis" class:kg-cur-label={r === step}>{r === 0 ? 'pre' : r}</text>
          {#if r <= step}
            {#each Array.from({ length: T }, (_, i) => i + 1) as p (p)}
              {@const k = cellKind(mode, P, r, p)}
              {#if k !== 'none'}
                <rect x={x0 + (p - 1) * cell} y={r * rowH + 1} width={cell - 1.5} height={rowH - 2} rx="2"
                  class={`kg-c kg-${k}`} class:old={r < step} fill={k === 'repeat' ? `url(#kg-hatch-${mode})` : undefined} />
              {/if}
            {/each}
          {/if}
        {/each}
        <rect x="1" y={step * rowH} width={W - 2} height={rowH} rx="3" class="kg-ring" />
        <text x={x0} y={H - 3} class="kg-axis">position 1 … {T} →</text>
      </svg>
      {#if mode === 'cache'}
        <dl class="kg-dl">
          <dt>FLOPs this step</dt><dd data-testid="kg-flops-cache">{fmtFlops(cur.withCache)}</dd>
          <dt>FLOPs so far</dt><dd data-testid="kg-cum-cache">{fmtFlops(cur.cumWith)}</dd>
          <dt>Cache after this step</dt><dd data-testid="kg-cache-bytes">{fmtBytes(cur.cache)}</dd>
          <dt>Cache entries per layer</dt><dd data-testid="kg-cache-entries">{cur.s} keys + {cur.s} values</dd>
        </dl>
      {:else}
        <dl class="kg-dl">
          <dt>FLOPs this step</dt><dd data-testid="kg-flops-nocache">{fmtFlops(cur.noCache)}</dd>
          <dt>FLOPs so far</dt><dd data-testid="kg-cum-nocache">{fmtFlops(cur.cumNo)}</dd>
          <dt>Kept between steps</dt><dd>nothing</dd>
          <dt>Total so far vs the cache</dt><dd data-testid="kg-ratio">{(cur.cumNo / cur.cumWith).toFixed(1)}× more</dd>
        </dl>
      {/if}
    </div>
  {/each}

  <p class="kg-legend" data-testid="kg-legend">
    <span class="kg-key kg-new"></span> new work
    <span class="kg-key kg-reused"></span> read from the cache
    <span class="kg-key kg-repeat-key"></span> repeated work
  </p>

  <div class="kg-card">
    <p class="kg-title">A longer text, one decode step</p>
    <div class="kg-row" role="group" aria-label="Context length">
      {#each LONG as s, i (s)}
        <button type="button" class="kg-pill" aria-pressed={long === i} data-testid={`kg-long-${i}`} onclick={() => { long = i; }}>{fmtInt(s)} tokens</button>
      {/each}
    </div>
    <dl class="kg-dl">
      <dt>Without a cache</dt><dd data-testid="kg-long-no">{fmtFlops(lng.n)}</dd>
      <dt>With a cache</dt><dd data-testid="kg-long-with">{fmtFlops(lng.w)}</dd>
      <dt>Ratio</dt><dd data-testid="kg-long-ratio">{fmtInt(lng.ratio)}×</dd>
      <dt>Cache, one sequence</dt><dd data-testid="kg-long-cache">{fmtBytes(lng.c)}</dd>
    </dl>
  </div>
  <p class="kg-hint">Counts come from the shapes: matrix-product FLOPs of the blocks (output layer, softmax and norms left out). The grid shows a short run; the box uses the same formulas at long lengths.</p>
</div>

<style>
  .kg { max-width: 32rem; margin-inline: auto; }
  .kg button:focus-visible, .kg input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .kg-row { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; }
  .kg-gap { flex: 1 1 0.5rem; }
  .kg-pill { min-height: 44px; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .kg-pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .kg-src { margin: 0.3rem 0 0; font-size: 0.76rem; color: var(--text-muted); }
  .kg-label { display: block; margin-top: 0.5rem; font-size: 0.84rem; }
  .kg-label input { display: block; width: 100%; min-height: 44px; margin: 0; }
  .kg-nav { margin-top: 0.3rem; }
  .kg :global(.btn[aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
  .kg-note { margin: 0.5rem 0 0; font-size: 0.86rem; min-height: 4.6em; }
  .kg-panel, .kg-card { margin-top: 0.6rem; padding: 0.4rem 0.5rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .kg-title { margin: 0 0 0.2rem; font-size: 0.86rem; font-weight: 600; }
  .kg-svg { display: block; width: 100%; height: auto; }
  .kg-axis { font: 10px var(--font-mono, monospace); fill: var(--text-muted); }
  .kg-cur-label { fill: var(--text); font-weight: 700; }
  .kg-c.old { opacity: 0.55; }
  .kg-new { fill: var(--c-value); background: var(--c-value); }
  .kg-reused { fill: color-mix(in srgb, var(--c-value) 22%, transparent); stroke: var(--c-value); stroke-width: 1; background: color-mix(in srgb, var(--c-value) 22%, transparent); border: 1px solid var(--c-value); }
  .kg-hatch-bg { fill: color-mix(in srgb, var(--c-bad) 18%, transparent); }
  .kg-hatch-line { stroke: var(--c-bad); stroke-width: 1.6; }
  .kg-ring { fill: none; stroke: var(--text); stroke-width: 1.2; stroke-dasharray: 3 2; }
  .kg-dl { display: grid; grid-template-columns: 1fr auto; gap: 0.1rem 0.6rem; margin: 0.3rem 0 0; font-size: 0.82rem; }
  .kg-dl dt { color: var(--text-muted); }
  .kg-dl dd { margin: 0; text-align: right; font: 600 0.82rem var(--font-mono, monospace); font-variant-numeric: tabular-nums; }
  .kg-legend { margin: 0.5rem 0 0; font-size: 0.8rem; display: flex; flex-wrap: wrap; gap: 0.3rem 0.8rem; align-items: center; }
  .kg-key { display: inline-block; width: 14px; height: 12px; border-radius: 2px; vertical-align: middle; margin-right: 0.25rem; }
  .kg-key.kg-new { background: var(--c-value); }
  .kg-key.kg-repeat-key { background: repeating-linear-gradient(45deg, var(--c-bad) 0 2px, color-mix(in srgb, var(--c-bad) 18%, transparent) 2px 4px); }
  .kg-hint { margin: 0.5rem 0 0; font-size: 0.76rem; color: var(--text-muted); }
  :global(html[data-lite='true']) .kg * { transition: none; animation: none; }
</style>
