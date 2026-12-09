<script lang="ts">
  // P10.C1 signature widget: the 2017 transformer block turned into a modern decoder block, one change per step.
  // The diagram is drawn from the flags of the current step; the counts are computed from the chosen width.
  import { onMount, onDestroy } from 'svelte';
  import { SHAPES, STEPS, blockCounts, finalNormParams, swigluHidden, fmtInt, signed, type Part } from './decoderDiffFns';

  let step = $state(0);
  let wi = $state(0);
  let playing = $state(false);
  let calm = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let stepBtns: HTMLButtonElement[] = $state([]);
  const n = STEPS.length;

  const shape = $derived(SHAPES[wi]);
  const cur = $derived(STEPS[step]);
  const counts = $derived(blockCounts(shape, cur.flags));
  const prev = $derived(step > 0 ? blockCounts(shape, STEPS[step - 1].flags) : null);
  const delta = $derived(prev ? counts.total - prev.total : 0);
  const outside = $derived(finalNormParams(shape, cur.flags));
  const f = $derived(cur.flags);

  type Item = { part: Part | 'add1' | 'add2'; y: number; h: number };
  const GAP = 10;
  const items = $derived.by(() => {
    const order: (Part | 'add1' | 'add2')[] = f.pre
      ? ['norm1', 'attn', 'add1', 'norm2', 'mlp', 'add2']
      : ['attn', 'add1', 'norm1', 'mlp', 'add2', 'norm2'];
    if (f.finalNorm) order.push('normF');
    const out: Item[] = [];
    let y = 22;
    for (const p of order) {
      const h = p === 'attn' || p === 'mlp' ? 40 : p.startsWith('add') ? 20 : 26;
      out.push({ part: p, y, h });
      y += h + GAP;
    }
    return out;
  });
  const height = $derived(items[items.length - 1].y + items[items.length - 1].h + 24);
  const at = (p: string) => items.find((i) => i.part === p)!;

  // The stream skips each sub-layer: from just above its first item to its addition circle.
  const skips = $derived.by(() => {
    const a1 = at('add1'), a2 = at('add2');
    const first1 = f.pre ? at('norm1') : at('attn');
    const first2 = f.pre ? at('norm2') : at('mlp');
    const mk = (first: Item, add: Item) => `M 190 ${first.y - 5} H 46 V ${add.y + add.h / 2} H 180`;
    return [mk(first1, a1), mk(first2, a2)];
  });

  const normName = $derived(f.rms ? 'RMSNorm' : 'LayerNorm');
  const attnTag = $derived(
    [f.rope ? 'RoPE' : '', f.gqa ? `${shape.kvHeads} K/V heads` : `${shape.heads} K/V heads`, f.bias ? 'biases' : 'no biases']
      .filter(Boolean).join(' · '),
  );
  const mlpTag = $derived(
    `${f.swiglu ? 'SiLU gate, 3 matrices' : 'ReLU, 2 matrices'} · ${f.bias ? 'biases' : 'no biases'}`,
  );
  const inTag = $derived(f.rope ? 'token embedding' : 'embedding + position');
  const changed = (p: Part) => cur.changed.includes(p);

  const bar = $derived.by(() => {
    const t = counts.total;
    return [
      { key: 'attn', label: 'attention weights', v: counts.attnW },
      { key: 'mlp', label: 'MLP weights', v: counts.mlpW },
      { key: 'bias', label: 'biases', v: counts.biases },
      { key: 'norm', label: 'norm gains and shifts', v: counts.norms },
    ].map((s) => ({ ...s, pct: (100 * s.v) / t }));
  });
  const pctText = (p: number) => (p < 0.1 && p > 0 ? '< 0.1' : p === 0 ? '0' : p.toFixed(1));

  onMount(() => {
    const check = () => { calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.lite === 'true'; };
    check();
    const mo = new MutationObserver(check);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-lite'] });
    return () => mo.disconnect();
  });
  onDestroy(() => clearInterval(timer));

  function stop() { playing = false; clearInterval(timer); }
  function go(k: number) { stop(); step = Math.max(0, Math.min(n - 1, k)); }
  function play() {
    if (playing) { stop(); return; }
    if (calm) { step = n - 1; return; }
    if (step >= n - 1) step = 0;
    playing = true;
    timer = setInterval(() => {
      if (step >= n - 1) { stop(); return; }
      step += 1;
      if (step >= n - 1) stop();
    }, 2200);
  }
  function onStepKey(e: KeyboardEvent) {
    const idx = stepBtns.indexOf(e.target as HTMLButtonElement);
    const from = idx >= 0 ? idx : step;
    let to = from;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(n - 1, from + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, from - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = n - 1;
    else return;
    e.preventDefault();
    go(to);
    stepBtns[to]?.focus();
  }
</script>

<div class="dd" data-testid="dd-root" data-step={step} data-width={shape.d}>
  <p class="dd-title">Width <span class="dd-sub">(numbers per token in the stream)</span></p>
  <div class="dd-row" role="group" aria-label="Choose a width">
    {#each SHAPES as s, i (s.d)}
      <button type="button" class="dd-pill" aria-pressed={wi === i} data-testid={`dd-width-${s.d}`} onclick={() => (wi = i)}>{s.d}</button>
    {/each}
  </div>
  <p class="dd-note">{shape.heads} heads of size {shape.headDim}; {shape.note}.</p>

  <p class="dd-title">{step === 0 ? 'Start' : 'Change'} <span class="dd-sub">({step === 0 ? cur.title : `${step} of ${n - 1}: ${cur.title}`})</span></p>
  <div class="dd-steps" role="group" aria-label="Changes, one at a time" onkeydown={onStepKey}>
    {#each STEPS as s, k (k)}
      <button type="button" class="dd-step" class:done={k < step} aria-pressed={k === step} aria-label={k === 0 ? `Start, ${s.title}` : `Change ${k}, ${s.title}`}
        data-testid={`dd-step-${k}`} bind:this={stepBtns[k]} onclick={() => go(k)}>{k} {s.short}</button>
    {/each}
  </div>
  <div class="dd-row dd-nav">
    <button type="button" class="btn btn-small" data-testid="dd-back" aria-disabled={step === 0} onclick={() => { if (step > 0) go(step - 1); }}>← Back</button>
    <button type="button" class="btn btn-small" data-testid="dd-next" aria-disabled={step === n - 1} onclick={() => { if (step < n - 1) go(step + 1); }}>Next →</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="dd-play" onclick={play}>{playing ? 'Pause' : calm ? 'Show the last step' : 'Play'}</button>
  </div>

  <svg class="dd-svg" viewBox={`0 0 320 ${height}`} role="img" data-testid="dd-diagram"
    aria-label={`One block after ${step === 0 ? 'the start' : `change ${step}`}: ${f.pre ? 'pre-norm' : 'post-norm'}, ${normName}, ${f.swiglu ? 'SwiGLU' : 'ReLU'} MLP, ${f.rope ? 'rotary positions' : 'positions added at the input'}, ${f.bias ? 'with' : 'without'} biases, ${f.gqa ? 'grouped' : 'full'} key and value heads${f.finalNorm ? ', and a final norm' : ''}.`}>
    <defs>
      <marker id="dd-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0,0 L8,4 L0,8 z" class="dd-head" /></marker>
    </defs>
    <text x="190" y="12" text-anchor="middle" class="dd-t dd-dim">{inTag}</text>
    {#each skips as d, i (i)}
      <path {d} class="dd-skip" marker-end="url(#dd-arrow)" />
    {/each}
    <text x="4" y={(at('add1').y + at('add2').y) / 2 + 10} class="dd-t dd-dim">skip</text>
    {#each items as it, i (it.part + i)}
      {#if i > 0}
        <line x1="190" x2="190" y1={items[i - 1].y + items[i - 1].h} y2={it.y} class="dd-link" />
      {/if}
      {#if it.part === 'add1' || it.part === 'add2'}
        <circle cx="190" cy={it.y + it.h / 2} r="10" class="dd-add" />
        <text x="190" y={it.y + it.h / 2 + 4} text-anchor="middle" class="dd-t">+</text>
      {:else if it.part === 'attn'}
        <rect x="80" y={it.y} width="220" height={it.h} rx="6" class="dd-box" class:chg={changed('attn')} data-testid="dd-attn" />
        <text x="190" y={it.y + 17} text-anchor="middle" class="dd-t dd-b">Attention</text>
        <text x="190" y={it.y + 32} text-anchor="middle" class="dd-t dd-small" data-testid="dd-attn-tag">{attnTag}</text>
      {:else if it.part === 'mlp'}
        <rect x="80" y={it.y} width="220" height={it.h} rx="6" class="dd-box" class:chg={changed('mlp')} data-testid="dd-mlp" />
        <text x="190" y={it.y + 17} text-anchor="middle" class="dd-t dd-b">{f.swiglu ? 'SwiGLU MLP' : 'ReLU MLP'}</text>
        <text x="190" y={it.y + 32} text-anchor="middle" class="dd-t dd-small" data-testid="dd-mlp-tag">{mlpTag}</text>
      {:else}
        <rect x="110" y={it.y} width="160" height={it.h} rx="6" class="dd-box dd-norm" class:chg={changed(it.part)} data-testid={`dd-${it.part}`} />
        <text x="190" y={it.y + 17} text-anchor="middle" class="dd-t">{normName}{it.part === 'normF' ? ' (final)' : ''}</text>
      {/if}
    {/each}
    <text x="190" y={height - 6} text-anchor="middle" class="dd-t dd-dim">{f.finalNorm ? '↓ unembedding' : '↓ next block'}</text>
  </svg>

  <div class="dd-card">
    <p class="dd-why" data-testid="dd-why" aria-live="polite"><b>{step === 0 ? 'Start' : `Change ${step}`}, {cur.title}.</b> {cur.why}</p>
    <p class="dd-src" data-testid="dd-src">Source: {cur.source}</p>
  </div>

  <div class="dd-card" data-testid="dd-counts">
    <p class="dd-line"><b>One block now</b> <span class="dd-num" data-testid="dd-total">{fmtInt(counts.total)}</span></p>
    <p class="dd-line">Change from the step before <span class="dd-num" class:up={delta > 0} class:down={delta < 0} data-testid="dd-delta">{step === 0 ? '—' : signed(delta)}</span></p>
    <p class="dd-line">Outside the blocks: final norm <span class="dd-num" data-testid="dd-outside">{fmtInt(outside)}</span></p>
    <p class="dd-line">MLP hidden size <span class="dd-num" data-testid="dd-hidden">{fmtInt(counts.hidden)}</span></p>
    {#if f.swiglu}
      <p class="dd-small2">2/3 of 4d is {fmtInt(Math.floor((8 * shape.d) / 3 * 100) / 100)}; rounded up to a multiple of 256 it is {fmtInt(swigluHidden(shape.d))}.</p>
    {/if}
    <div class="dd-bar" role="img" aria-label={`Share of the block: ${bar.map((b) => `${b.label} ${pctText(b.pct)} percent`).join(', ')}`}>
      {#each bar as b (b.key)}
        <span class={`dd-seg dd-seg-${b.key}`} style={`flex-grow: ${Math.max(b.v, 1)}`}></span>
      {/each}
    </div>
    <ul class="dd-legend">
      {#each bar as b (b.key)}
        <li><span class={`dd-sw dd-seg-${b.key}`} aria-hidden="true"></span>{b.label}: {fmtInt(b.v)} ({pctText(b.pct)}%)</li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .dd { max-width: 32rem; margin-inline: auto; }
  .dd button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .dd-title { margin: 0.7rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .dd-sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .dd-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .dd-pill, .dd-step { min-height: 44px; min-width: 0; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .dd-pill[aria-pressed='true'], .dd-step[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .dd-step.done { border-color: var(--c-value); }
  .dd-steps { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .dd-nav { margin-top: 0.4rem; }
  .dd :global(.btn[aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
  .dd-note { margin: 0.3rem 0 0; font-size: 0.78rem; color: var(--text-muted); }
  .dd-svg { display: block; width: 100%; max-width: 22rem; margin: 0.6rem auto 0; height: auto; }
  .dd-box { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 1.5; }
  .dd-norm { stroke: var(--c-neutral); }
  .dd-box.chg { stroke: var(--c-second); stroke-width: 3.5; fill: color-mix(in srgb, var(--c-second) 14%, var(--bg-elev)); }
  .dd-add { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 1.5; }
  .dd-link { stroke: var(--c-value); stroke-width: 1.5; }
  .dd-skip { fill: none; stroke: var(--c-value); stroke-width: 1.5; stroke-dasharray: 4 3; }
  .dd-head { fill: var(--c-value); }
  .dd-t { font: 12px var(--font-mono, monospace); fill: var(--text); }
  .dd-t.dd-b { font-weight: 700; }
  .dd-t.dd-small { font-size: 10.5px; fill: var(--text-muted); }
  .dd-t.dd-dim { fill: var(--text-muted); }
  .dd-card { margin-top: 0.6rem; padding: 0.4rem 0.6rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .dd-why { margin: 0.2rem 0; font-size: 0.88rem; }
  .dd-src { margin: 0.3rem 0 0.2rem; font-size: 0.76rem; color: var(--text-muted); }
  .dd-line { display: flex; justify-content: space-between; gap: 0.5rem; margin: 0.25rem 0; font-size: 0.86rem; }
  .dd-num { font: 600 0.86rem var(--font-mono); font-variant-numeric: tabular-nums; }
  .dd-num.up { color: var(--c-good); }
  .dd-num.down { color: var(--c-bad); }
  .dd-small2 { margin: 0.1rem 0 0.3rem; font-size: 0.76rem; color: var(--text-muted); }
  .dd-bar { display: flex; height: 16px; margin-top: 0.5rem; border-radius: 4px; overflow: hidden; border: 1px solid var(--border); }
  .dd-seg { display: block; min-width: 2px; }
  .dd-seg-attn { background: var(--c-value); }
  .dd-seg-mlp { background: var(--c-second); }
  .dd-seg-bias { background: var(--c-good); }
  .dd-seg-norm { background: var(--c-neutral); }
  .dd-legend { list-style: none; margin: 0.4rem 0 0; padding: 0; font-size: 0.78rem; display: grid; gap: 0.15rem; }
  .dd-sw { display: inline-block; width: 10px; height: 10px; margin-right: 0.4rem; border-radius: 2px; }
</style>
