<script lang="ts">
  // P10.D3 signature visual: the DPO derivation, one step revealed per tap, each with a one-line reason.
  // Formulas and reasons are KaTeX output made ahead of time by scripts/p10-d3-derivation-html.mjs.
  // Nothing animates (Lite Mode safe).
  import { DERIVE_STEPS as STEPS } from './dpoDeriveData';

  let shown = $state(1);
  const N = STEPS.length;
  const done = $derived(shown >= N);

  let revealBtn: HTMLButtonElement | undefined = $state();
  let hideBtn: HTMLButtonElement | undefined = $state();

  function reveal() {
    shown = Math.min(N, shown + 1);
    // The reveal button disappears after the last step: move focus to a control that is still there.
    if (shown >= N) queueMicrotask(() => hideBtn?.focus());
  }
  function hide() {
    shown = Math.max(1, shown - 1);
    if (shown <= 1) queueMicrotask(() => revealBtn?.focus());
  }
  function showAll() {
    shown = N;
    queueMicrotask(() => hideBtn?.focus());
  }
  function reset() {
    shown = 1;
    queueMicrotask(() => revealBtn?.focus());
  }
</script>

<div class="widget dd" data-testid="dd-root" data-shown={shown}>
  <p class="widget-title">From the KL-penalised goal to the DPO loss</p>

  <ol class="steps" data-testid="dd-steps" aria-label="Steps of the derivation">
    {#each STEPS.slice(0, shown) as s, i (s.key)}
      <li class="step" class:last={i === shown - 1} data-testid={`dd-step-${s.n}`}>
        <p class="head"><span class="num" aria-hidden="true">{s.n}</span> <b>{s.title}</b>{#if s.tag}<span class="tag"> ({s.tag})</span>{/if}</p>
        <div class="eq" data-testid={`dd-eq-${s.n}`}>{@html s.formula}</div>
        <p class="why" data-testid={`dd-why-${s.n}`}><span class="lead">Why:</span> {@html s.reason}</p>
      </li>
    {/each}
  </ol>

  {#if !done}
    <button type="button" class="reveal" bind:this={revealBtn} data-testid="dd-reveal" onclick={reveal}>
      Tap to reveal step {shown + 1} of {N}: {STEPS[shown].title}
    </button>
  {:else}
    <p class="end" data-testid="dd-end">All {N} steps shown. The last formula is the DPO loss.</p>
  {/if}

  <p class="count" data-testid="dd-count" aria-live="polite">Showing {shown} of {N} steps.</p>
  <div class="nav">
    <button type="button" class="btn btn-small" bind:this={hideBtn} data-testid="dd-hide" disabled={shown <= 1} onclick={hide}>Hide last step</button>
    <button type="button" class="btn btn-small" data-testid="dd-all" disabled={done} onclick={showAll}>Show all</button>
    <button type="button" class="btn btn-small" data-testid="dd-reset" disabled={shown <= 1} onclick={reset}>Start again</button>
  </div>
  <p class="widget-hint">
    The pink term in steps 4 and 6 is the one that cancels. Steps 1, 2, 4, 7 and 8 follow Equations 3, 4, 5, 6 and 7 of Rafailov et al. (2023).
  </p>
</div>

<style>
  .steps { list-style: none; margin: 0.3rem 0 0.6rem; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.5rem; }
  .step { min-width: 0; border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.45rem 0.6rem; background: var(--bg-elev); }
  .step.last { border-color: var(--c-value); }
  .head { margin: 0 0 0.1rem; font-size: 0.92rem; }
  .num { display: inline-block; min-width: 1.4rem; height: 1.4rem; line-height: 1.4rem; text-align: center; border-radius: 50%; border: 1.5px solid var(--c-value); font-size: 0.8rem; font-weight: 700; margin-right: 0.2rem; }
  .tag { color: var(--text-muted); font-size: 0.82rem; margin-left: 0.3rem; }
  .eq { overflow-x: auto; max-width: 100%; }
  .eq :global(.katex-display) { margin: 0.35rem 0; }
  .eq :global(.katex) { font-size: 0.95em; }
  .eq :global(.z) { color: var(--c-second); }
  .why { margin: 0; font-size: 0.9rem; }
  .lead { font-weight: 700; color: var(--text-muted); }
  .why :global(.nb) { white-space: nowrap; }
  .reveal { display: block; width: 100%; min-height: 44px; text-align: left; border: 2px dashed var(--c-value); border-radius: var(--radius-sm); background: color-mix(in srgb, var(--c-value) 8%, var(--bg-elev)); color: var(--text); padding: 0.5rem 0.7rem; font: inherit; font-weight: 700; cursor: pointer; }
  .reveal:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .end { margin: 0; font-weight: 700; }
  .count { margin: 0.5rem 0 0.3rem; font-size: 0.85rem; color: var(--text-muted); }
  .nav { display: flex; flex-wrap: wrap; gap: 0.4rem; }
</style>
