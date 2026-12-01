<script lang="ts">
  // P3.A11: "Spot the leak" puzzles. Eight short scenarios; pick one of four answers; the answer locks and is explained.
  import { tick } from 'svelte';
  import { KINDS, SCENARIOS, type Kind } from './featuresLeakData';

  let index = $state(0);
  let picks = $state<(Kind | null)[]>(SCENARIOS.map(() => null));
  let heading: HTMLHeadingElement;

  const s = $derived(SCENARIOS[index]);
  const pick = $derived(picks[index]);
  const answered = $derived(picks.filter((p) => p !== null).length);
  const correct = $derived(picks.filter((p, i) => p === SCENARIOS[i].answer).length);
  const kindLabel = (k: Kind) => KINDS.find((x) => x.id === k)!.label;
  const shortLabel = (k: Kind) => kindLabel(k).split(':')[0];

  function choose(k: Kind) {
    if (picks[index] !== null) return;
    picks[index] = k;
  }
  async function go(i: number) {
    index = Math.max(0, Math.min(SCENARIOS.length - 1, i));
    await tick();
    heading?.focus();
  }
  function reset() {
    picks = SCENARIOS.map(() => null);
    go(0);
  }
</script>

<div class="widget slp-widget" data-testid="slp-widget">
  <p class="widget-title">Spot the leak</p>
  <p class="widget-hint" style="margin-top:0">Read the scenario, then pick the best description. Each answer is explained once you choose.</p>

  <ol class="chips" aria-label="Scenarios">
    {#each SCENARIOS as sc, i (sc.id)}
      <li>
        <button
          type="button"
          class="chip"
          class:cur={i === index}
          class:ok={picks[i] !== null && picks[i] === sc.answer}
          class:no={picks[i] !== null && picks[i] !== sc.answer}
          aria-current={i === index ? 'step' : undefined}
          aria-label={`Scenario ${i + 1}${picks[i] === null ? ', not answered' : picks[i] === sc.answer ? ', answered correctly' : ', answered wrongly'}`}
          data-testid={`slp-chip-${i}`}
          onclick={() => go(i)}
        >
          {i + 1}{picks[i] === null ? '' : picks[i] === sc.answer ? ' ✓' : ' ✗'}
        </button>
      </li>
    {/each}
  </ol>

  <h3 class="sc-title" tabindex="-1" bind:this={heading} data-testid="slp-title">Scenario {index + 1} of {SCENARIOS.length}</h3>
  <p class="scenario" data-testid="slp-text">{s.text}</p>

  <div role="group" aria-label="Your answer" class="opts">
    {#each KINDS as k (k.id)}
      <button
        type="button"
        class="opt"
        class:chosen={pick === k.id}
        class:right={pick !== null && k.id === s.answer}
        class:wrong={pick === k.id && k.id !== s.answer}
        aria-pressed={pick === k.id}
        aria-disabled={pick !== null}
        data-testid={`slp-opt-${k.id}`}
        onclick={() => choose(k.id)}
      >
        {k.label}
      </button>
    {/each}
  </div>

  <div class="result" role="status" aria-live="polite" data-testid="slp-result">
    {#if pick === null}
      <span class="muted">Choose an answer.</span>
    {:else if pick === s.answer}
      <p class="verdict c-good"><strong>Correct: {shortLabel(s.answer)}.</strong></p>
      <p>{s.explain}</p>
    {:else}
      <p class="verdict c-bad"><strong>Not quite. The answer is: {shortLabel(s.answer)}.</strong></p>
      <p>{s.explain}</p>
    {/if}
  </div>

  <div class="widget-row nav">
    <button type="button" class="btn btn-small" disabled={index === 0} onclick={() => go(index - 1)} data-testid="slp-prev">Previous</button>
    <button type="button" class="btn btn-small btn-primary" disabled={index === SCENARIOS.length - 1} onclick={() => go(index + 1)} data-testid="slp-next">Next</button>
    <button type="button" class="btn btn-small" onclick={reset} data-testid="slp-reset">Start over</button>
  </div>
  <p class="score" data-testid="slp-score">Answered {answered} of {SCENARIOS.length}. Correct: {correct}.</p>
</div>

<style>
  .chips { list-style: none; margin: 0.6rem 0 0.5rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .chip {
    min-width: 44px; min-height: 44px; padding: 0 0.4rem; font: inherit; font-weight: 700; font-size: 0.9rem;
    border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); cursor: pointer;
  }
  .chip.cur { box-shadow: inset 0 0 0 2px var(--c-value); }
  .chip.ok { border-color: var(--c-good); color: var(--c-good); }
  .chip.no { border-color: var(--c-bad); color: var(--c-bad); }
  .chip:focus-visible, .opt:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
  .sc-title { margin: 0.4rem 0.25rem 0.2rem; font-size: 0.95rem; outline: none; }
  .scenario { margin: 0.2rem 0.25rem 0.7rem; font-size: 0.97rem; line-height: 1.5; }
  .opts { display: grid; gap: 0.4rem; }
  .opt {
    text-align: left; min-height: 44px; padding: 0.5rem 0.7rem; font: inherit; font-size: 0.92rem; font-weight: 600; line-height: 1.35;
    border: 1px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); cursor: pointer;
  }
  .opt[aria-disabled='true'] { cursor: default; }
  .opt:not([aria-disabled='true']):hover { border-color: var(--accent); }
  .opt.right { border-color: var(--c-good); box-shadow: inset 0 0 0 1px var(--c-good); background: color-mix(in srgb, var(--c-good) 10%, var(--bg-elev)); }
  .opt.right::after { content: ' ✓ correct'; color: var(--c-good); font-weight: 800; }
  .opt.wrong { border-color: var(--c-bad); box-shadow: inset 0 0 0 1px var(--c-bad); background: color-mix(in srgb, var(--c-bad) 10%, var(--bg-elev)); }
  .opt.wrong::after { content: ' ✗ your answer'; color: var(--c-bad); font-weight: 800; }
  .result { margin-top: 0.7rem; padding: 0.55rem 0.8rem; border-radius: var(--radius-sm); background: var(--bg-sunken); font-size: 0.92rem; min-height: 3rem; }
  .result p { margin: 0 0 0.35rem; }
  .result p:last-child { margin-bottom: 0; }
  .nav { margin-top: 0.7rem; }
  .score { margin: 0.5rem 0.25rem 0; font-size: 0.88rem; color: var(--text-muted); font-family: var(--font-mono); }
</style>
