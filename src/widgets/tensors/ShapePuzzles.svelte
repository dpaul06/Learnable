<script lang="ts">
  // P1.B14: shape puzzles. Each question shows a line of NumPy and asks for the shape of the result (or an error).
  // The list is fixed; every answer was computed with NumPy (see lesson-plans/P1.B14.md).
  import puzzles from './puzzles.json';

  type Puzzle = { setup: string; expr: string; answer: string; options: string[]; why: string };
  const list = puzzles as Puzzle[];
  let i = $state(0);
  let picked = $state<number | null>(null);
  let score = $state(0);
  let done = $state(false);

  const q = $derived(list[i]);
  const correct = $derived(picked !== null && q.options[picked] === q.answer);

  function pick(k: number) {
    if (picked !== null) return;
    picked = k;
    if (q.options[k] === q.answer) score += 1;
  }
  function next() {
    if (i + 1 >= list.length) { done = true; return; }
    i += 1;
    picked = null;
  }
  function restart() { i = 0; picked = null; score = 0; done = false; }
</script>

<div class="widget sp-widget" data-testid="sp-root" data-index={i} data-score={score} data-done={done ? '1' : '0'}>
  <p class="widget-title">Shape puzzles: what is the shape of the result?</p>
  {#if !done}
    <p class="meta" data-testid="sp-count">Question {i + 1} of {list.length} · score {score}</p>
    <pre class="code" data-testid="sp-code"><code>import numpy as np
{q.setup}
result = {q.expr}</code></pre>
    <p class="ask">What is <code>result.shape</code>, or does NumPy raise an error?</p>
    <div class="opts" role="group" aria-label="Answers">
      {#each q.options as o, k (k)}
        <button type="button" class={`opt ${picked !== null && o === q.answer ? 'right' : ''} ${picked === k && o !== q.answer ? 'wrong' : ''}`} data-testid={`sp-opt-${k}`} disabled={picked !== null && picked !== k && o !== q.answer} aria-pressed={picked === k} onclick={() => pick(k)}>{o === 'error' ? 'an error' : o}</button>
      {/each}
    </div>
    <div aria-live="polite">
      {#if picked !== null}
        <p class={`status ${correct ? 'good' : 'bad'}`} data-testid="sp-feedback">{correct ? '✓ Correct. ' : `✗ Not quite. The answer is ${q.answer === 'error' ? 'an error' : q.answer}. `}{q.why}</p>
        <div class="widget-row"><button type="button" class="btn btn-primary" data-testid="sp-next" onclick={next}>{i + 1 >= list.length ? 'See my score' : 'Next question'}</button></div>
      {/if}
    </div>
  {:else}
    <p class="status good" data-testid="sp-final">You got {score} of {list.length} right on the first try.</p>
    <div class="widget-row"><button type="button" class="btn btn-primary" data-testid="sp-restart" onclick={restart}>Start again</button></div>
  {/if}
</div>

<style>
  .meta { margin: 0 0.25rem 0.4rem; font-size: 0.85rem; color: var(--text-muted); font-weight: 600; }
  .code { margin: 0; padding: 0.7rem 0.8rem; background: var(--bg-sunken); border: 1px solid var(--border); border-radius: var(--radius-sm); overflow-x: auto; font-size: 0.9rem; line-height: 1.5; }
  .code code { background: none; padding: 0; }
  .ask { margin: 0.7rem 0.25rem 0.4rem; font-size: 0.92rem; }
  .opts { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; }
  .opt { min-height: 48px; padding: 0.4rem 0.6rem; border: 2px solid var(--border); border-radius: 10px; background: var(--bg-elev); color: var(--text); font: inherit; font-family: var(--font-mono, monospace); font-weight: 700; cursor: pointer; }
  .opt:hover:not(:disabled) { border-color: var(--accent); }
  .opt:focus-visible { outline: 3px solid var(--focus, var(--accent)); outline-offset: 1px; }
  .opt:disabled { cursor: default; opacity: 0.55; }
  .opt.right { border-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 14%, var(--bg-elev)); opacity: 1; }
  .opt.wrong { border-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); opacity: 1; }
</style>
