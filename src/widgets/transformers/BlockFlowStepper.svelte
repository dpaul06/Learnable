<script lang="ts">
  // P7.7 signature widget: one token vector flowing through one transformer block, step by step.
  // Post-LN (the 2017 paper) or pre-LN (GPT-2) order; the toy block of the lesson (invented numbers, nothing trained).
  // The trail shows the vector after every step reached so far: its numbers as small bars, its shape, mean and variance.
  import { onMount, onDestroy } from 'svelte';
  import { flowSteps, mean, variance, X, type Variant } from './blockFlowFns';
  import { fmt } from '../kit/math';

  let variant = $state<Variant>('post');
  let tok = $state(0);
  let step = $state(0);
  let playing = $state(false);
  let calm = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const steps = $derived(flowSteps(variant, tok));
  const n = $derived(steps.length);
  const cur = $derived(steps[Math.min(step, n - 1)]);
  const shown = $derived(steps.slice(0, Math.min(step, n - 1) + 1));

  let stepBtns: HTMLButtonElement[] = $state([]);
  let tokBtns: HTMLButtonElement[] = $state([]);

  const MAXV = 2.6;
  const barH = (v: number, half: number) => Math.min(half, (Math.abs(v) / MAXV) * half);
  const sub = (a: number[]) => `(${a.map((v) => fmt(v, 2)).join(', ')})`;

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
    }, 1300);
  }
  function setVariant(v: Variant) { stop(); variant = v; step = 0; }
  function setTok(i: number) { tok = i; }
  function onStepKey(e: KeyboardEvent) {
    const at = stepBtns.indexOf(e.target as HTMLButtonElement);
    const from = at >= 0 ? at : step;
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
  function onTokKey(e: KeyboardEvent) {
    const at = tokBtns.indexOf(e.target as HTMLButtonElement);
    const from = at >= 0 ? at : tok;
    let to = from;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(2, from + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, from - 1);
    else return;
    e.preventDefault();
    tok = to;
    tokBtns[to]?.focus();
  }
</script>

{#snippet bars(v: number[], half: number, cls: string)}
  <div class={`bf-cells ${cls}`} style={`grid-template-columns: repeat(${v.length}, 1fr)`}>
    {#each v as x, j (j)}
      <div class="bf-cell">
        <div class="bf-bar" style={`height: ${half * 2}px`} aria-hidden="true">
          <span class="bf-zero"></span>
          <span class="bf-fill" class:neg={x < 0} style={`height: ${barH(x, half)}px; ${x < 0 ? 'top' : 'bottom'}: 50%`}></span>
        </div>
        <span class="bf-num">{fmt(x, 2)}</span>
      </div>
    {/each}
  </div>
{/snippet}

<div class="bf" data-testid="bf-root" data-variant={variant} data-tok={tok} data-step={step}>
  <p class="bf-title">Order of the block <span class="bf-sub">(the same pieces, placed differently)</span></p>
  <div class="bf-row" role="group" aria-label="Order of the layer normalisation">
    <button type="button" class="bf-pill" aria-pressed={variant === 'post'} data-testid="bf-post" onclick={() => setVariant('post')}>Post-LN (2017 paper)</button>
    <button type="button" class="bf-pill" aria-pressed={variant === 'pre'} data-testid="bf-pre" onclick={() => setVariant('pre')}>Pre-LN (GPT-2)</button>
  </div>

  <p class="bf-title">Token to follow <span class="bf-sub">(a row of the 3 × 4 input)</span></p>
  <div class="bf-toks" role="group" aria-label="Choose the token" onkeydown={onTokKey}>
    {#each X as r, i (i)}
      <button type="button" class="bf-pill" aria-pressed={tok === i} data-testid={`bf-tok-${i}`} bind:this={tokBtns[i]} onclick={() => setTok(i)}>Token {i + 1}<span class="bf-vec"> {sub(r)}</span></button>
    {/each}
  </div>

  <p class="bf-title">Step <span class="bf-sub">({step + 1} of {n}: {cur.title})</span></p>
  <div class="bf-steps" role="group" aria-label="Steps of the block" onkeydown={onStepKey}>
    {#each steps as s, k (s.id)}
      <button type="button" class="bf-step" class:done={k < step} aria-pressed={k === step} aria-label={`Step ${k + 1}, ${s.title}`} data-testid={`bf-step-${k}`} bind:this={stepBtns[k]} onclick={() => go(k)}>{k + 1} {s.label}</button>
    {/each}
  </div>
  <div class="bf-row bf-nav">
    <button type="button" class="btn btn-small" data-testid="bf-back" aria-disabled={step === 0} onclick={() => { if (step > 0) go(step - 1); }}>← Back</button>
    <button type="button" class="btn btn-small" data-testid="bf-next" aria-disabled={step === n - 1} onclick={() => { if (step < n - 1) go(step + 1); }}>Next →</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="bf-play" onclick={play}>{playing ? 'Pause' : calm ? 'Show all steps' : 'Play'}</button>
  </div>

  <p class="bf-note" data-testid="bf-note" aria-live="polite"><b>Step {step + 1}, {cur.title}.</b> {cur.note}</p>

  <div class="bf-trail" data-testid="bf-trail">
    {#each shown as s, k (s.id)}
      <div class="bf-card" class:now={k === step} data-testid={`bf-card-${k}`}>
        <div class="bf-head">
          <b>{k + 1}. {s.title}</b>
          <span class="bf-shape">row {tok + 1} of {s.shape}</span>
        </div>
        {#if s.hidden}
          <div class="bf-lab">hidden after ReLU, shape (3, 8)</div>
          {@render bars(s.hidden, k === step ? 22 : 14, 'eight')}
          <div class="bf-lab">output F, shape (3, 4)</div>
        {/if}
        {@render bars(s.vec, k === step ? 22 : 14, 'four')}
        <div class="bf-stat" data-testid={`bf-stat-${k}`}>mean {fmt(mean(s.vec), 2)}, variance {fmt(variance(s.vec), 2)}{s.skip ? ' · sum of the skip path and the branch' : ''}</div>
      </div>
    {/each}
  </div>
  <p class="bf-hint">Numbers are invented and nothing is trained. Bars above the line are positive, bars below are negative; blue is a forward value. In Lite Mode, Play shows every step at once.</p>
</div>

<style>
  .bf { max-width: 32rem; margin-inline: auto; }
  .bf button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .bf-title { margin: 0.7rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .bf-sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .bf-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .bf-toks { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.3rem; }
  .bf-pill, .bf-step { min-height: 44px; min-width: 0; padding: 0.2rem 0.5rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .bf-pill[aria-pressed='true'], .bf-step[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .bf-vec { display: none; font-family: var(--font-mono); font-weight: 400; font-size: 0.72rem; }
  .bf-steps { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .bf-step.done { border-color: var(--c-value); }
  .bf-nav { margin-top: 0.4rem; }
  .bf :global(.btn[aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
  .bf-note { margin: 0.6rem 0 0; font-size: 0.88rem; }
  .bf-trail { margin-top: 0.6rem; display: grid; gap: 0.4rem; }
  .bf-card { padding: 0.4rem 0.5rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .bf-card.now { border-color: var(--c-value); box-shadow: inset 0 0 0 1px var(--c-value); }
  .bf-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.1rem 0.6rem; font-size: 0.84rem; }
  .bf-shape, .bf-lab { color: var(--text-muted); font-family: var(--font-mono); font-size: 0.7rem; }
  .bf-lab { margin-top: 0.2rem; }
  .bf-cells { display: grid; gap: 2px; margin-top: 0.2rem; }
  .bf-cell { display: flex; flex-direction: column; align-items: center; min-width: 0; }
  .bf-bar { position: relative; width: 100%; }
  .bf-zero { position: absolute; left: 0; right: 0; top: 50%; border-top: 1px solid var(--c-grid); }
  .bf-fill { position: absolute; left: 22%; right: 22%; background: var(--c-value); border-radius: 2px; transition: height 0.35s ease; }
  .bf-fill.neg { background: repeating-linear-gradient(135deg, var(--c-value) 0 3px, transparent 3px 5px); outline: 1px solid var(--c-value); outline-offset: -1px; }
  .bf-num { font: 0.68rem var(--font-mono); font-variant-numeric: tabular-nums; color: var(--text); }
  .bf-stat { margin-top: 0.15rem; font-size: 0.72rem; color: var(--text-muted); }
  .bf-hint { margin: 0.5rem 0 0; font-size: 0.78rem; color: var(--text-muted); }
  @media (min-width: 30rem) { .bf-vec { display: inline; } }
  :global(html[data-lite='true']) .bf * { transition: none; animation: none; }
  @media (prefers-reduced-motion: reduce) { .bf-fill { transition: none; } }
</style>
