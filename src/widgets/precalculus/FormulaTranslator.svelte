<script lang="ts">
  // P1.A4: tap each part of a formula to see what it is, its type, and how to read it.
  import { FORMULAS } from './notationData';

  let fid = $state('mse');
  let sel = $state(0);
  const F = $derived(FORMULAS.find((f) => f.id === fid)!);
  const T = $derived(F.tokens[Math.min(sel, F.tokens.length - 1)]);
  function choose(id: string) { fid = id; sel = 0; }
  function move(d: number) { sel = (sel + d + F.tokens.length) % F.tokens.length; }
</script>

<div class="widget ft">
  <p class="widget-title">Translate a formula</p>
  <div class="row" role="group" aria-label="Choose a formula">
    {#each FORMULAS as f}
      <button type="button" class="btn btn-small" aria-pressed={fid === f.id} onclick={() => choose(f.id)}>{f.name}</button>
    {/each}
  </div>

  <div class="formula" role="group" aria-label="Formula parts: tap one">
    {#each F.tokens as tk, i}
      <button type="button" class="tok" class:on={i === sel} aria-pressed={i === sel} onclick={() => (sel = i)} data-testid="tok">{tk.s}</button>
    {/each}
  </div>

  <div class="card" aria-live="polite">
    <p class="title" data-testid="ft-title">{T.title}</p>
    <p class="type">Type: {T.type}</p>
    <p data-testid="ft-body">{T.body}</p>
  </div>
  <div class="row nav">
    <button type="button" class="btn btn-small" onclick={() => move(-1)}>Previous part</button>
    <button type="button" class="btn btn-small btn-primary" onclick={() => move(1)}>Next part</button>
  </div>

  <p class="block"><strong>Read aloud:</strong> <span data-testid="ft-aloud">{F.aloud}</span></p>
  <p class="block"><strong>How to read it:</strong> {F.steps}</p>
</div>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0 0.25rem 0.5rem; }
  .row button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .formula { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; margin: 0.6rem 0.25rem; font-family: var(--font-mono); }
  .tok { font: inherit; font-size: 1.05rem; font-weight: 700; background: transparent; color: var(--c-value); border: 2px dashed var(--border); border-radius: var(--radius); padding: 0.4rem 0.55rem; min-height: 44px; min-width: 44px; cursor: pointer; white-space: pre; }
  .tok:hover { background: var(--bg-sunken); }
  .tok.on { border: 2px solid var(--c-value); background: var(--bg-sunken); }
  .card { border: 1px solid var(--border); border-radius: var(--radius); padding: 0.4rem 0.8rem; margin: 0.4rem 0.25rem; background: var(--bg-sunken); }
  .card p { margin: 0.3rem 0; font-size: 0.92rem; }
  .title { font-weight: 700; font-family: var(--font-mono); }
  .type { color: var(--text-muted); font-size: 0.82rem; }
  .nav { margin-top: 0.4rem; }
  .block { font-size: 0.9rem; margin: 0.4rem 0.25rem; }
</style>
