<script lang="ts">
  // P2.7: the annotated training-loop diagram. The left side is the loop drawn as nested frames (epochs around
  // batches, then an evaluation frame); the right side (below it on phones) is the same loop as code. Pick a step
  // (or use Previous / Next) and its line of code is highlighted, with a short explanation and what it does to the
  // numbers. Colours follow the style guide: forward values blue, gradients orange, the update green. A kind label
  // is always shown too, so colour is never the only signal. No animation (nothing to turn off in Lite Mode).
  import { STEPS, CODE, kindLabel } from './trainingLoopFns';

  let sel = $state(0);
  const step = $derived(STEPS[sel]);
  const go = (d: number) => (sel = (sel + d + STEPS.length) % STEPS.length);

</script>

<div class="tld" data-testid="tld">
  <div class="flow" role="group" aria-label="The training loop, step by step. Pick a step to highlight its line of code.">
    {#snippet btn(id: number)}
      {@const s = STEPS[id]}
      <button type="button" class="stepbtn k-{s.kind}" aria-pressed={sel === id} onclick={() => (sel = id)} data-testid="tld-step-{id}">
        <span class="num">{id + 1}</span>
        <span class="nm">{s.name}</span>
        <span class="kd">{kindLabel(s.kind)}</span>
      </button>
    {/snippet}
    <section class="frame" aria-label="Epoch loop">
      <p class="ftitle"><b>Epoch loop</b> <span>one epoch = one full pass over the training data</span></p>
      {@render btn(0)}
      {@render btn(1)}
      <section class="frame" aria-label="Batch loop">
        <p class="ftitle"><b>Batch loop</b> <span>one optimizer step per batch, until the loader runs out</span></p>
        {#each [2, 3, 4, 5, 6, 7] as id (id)}{@render btn(id)}{/each}
        <p class="repeat">Next batch: back to step 3.</p>
      </section>
      <section class="frame" aria-label="Evaluation">
        <p class="ftitle"><b>Evaluation</b> <span>once per epoch, on validation data, with no learning</span></p>
        {#each [8, 9, 10] as id (id)}{@render btn(id)}{/each}
      </section>
      <p class="repeat">Next epoch: back to step 1.</p>
    </section>
  </div>

  <div class="side">
    <pre class="code" aria-label="The same loop as Python code" data-testid="tld-code">{#each CODE as line, i (i)}<span class="ln" class:on={line.step === sel} class:k-forward={STEPS[line.step].kind === 'forward'} class:k-gradient={STEPS[line.step].kind === 'gradient'} class:k-update={STEPS[line.step].kind === 'update'} data-testid="tld-line-{i}" data-step={line.step}>{line.text}</span>{/each}</pre>

    <div class="detail k-{step.kind}" aria-live="polite" data-testid="tld-detail">
      <p class="dh"><b>Step {sel + 1} of {STEPS.length}: {step.name}</b> <span class="kd">{kindLabel(step.kind)}</span></p>
      <p class="dl"><code>{step.code}</code></p>
      <p>{step.text}</p>
    </div>

    <div class="nav">
      <button type="button" class="btn btn-small" onclick={() => go(-1)} data-testid="tld-prev">Previous</button>
      <button type="button" class="btn btn-small" onclick={() => go(1)} data-testid="tld-next">Next</button>
    </div>
  </div>
</div>

<style>
  .tld { display: grid; gap: 0.9rem; margin: 0.5rem 0.25rem 0; }
  @media (min-width: 760px) { .tld { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: start; } }

  .flow { display: grid; gap: 0.5rem; }
  .frame { display: grid; gap: 0.3rem; }
  .frame { border: 2px dashed var(--border-strong); border-radius: 10px; padding: 0.35rem 0.5rem 0.5rem; background: var(--bg-elev); }
  .ftitle { margin: 0; font-size: 0.85rem; line-height: 1.3; }
  .ftitle span { color: var(--text-muted); }
  .repeat { margin: 0; font-size: 0.82rem; color: var(--text-muted); }

  .stepbtn {
    display: grid; grid-template-columns: 1.7rem 1fr auto; align-items: center; gap: 0.4rem;
    width: 100%; min-height: 2.75rem; text-align: left; font: inherit; font-size: 0.92rem; cursor: pointer;
    border: 1px solid var(--border-strong); border-left-width: 5px; border-radius: 8px;
    background: var(--bg); color: var(--text); padding: 0.25rem 0.5rem;
  }
  .stepbtn .num { font-family: var(--font-mono); font-weight: 700; }
  .stepbtn .kd { font-size: 0.74rem; color: var(--text-muted); }
  .stepbtn[aria-pressed='true'] { background: var(--bg-sunken); outline: 2px solid var(--text); outline-offset: 1px; }
  .stepbtn:focus-visible { outline: 3px solid var(--c-value); outline-offset: 2px; }

  .k-forward { border-left-color: var(--c-value); }
  .k-gradient { border-left-color: var(--c-grad); }
  .k-update { border-left-color: var(--c-good); }
  .k-mode, .k-loop, .k-data { border-left-color: var(--c-neutral); }

  .side { display: grid; gap: 0.6rem; min-width: 0; }
  .code {
    margin: 0; padding: 0.5rem 0; font-family: var(--font-mono); font-size: 0.72rem; line-height: 1.55;
    background: var(--bg-sunken); border: 1px solid var(--border); border-radius: 8px; overflow-x: auto; white-space: pre;
  }
  .ln { display: block; padding: 0 0.5rem; border-left: 5px solid transparent; }
  .ln.on { background: var(--bg-elev); font-weight: 700; border-left-color: var(--c-neutral); }
  .ln.on.k-forward { border-left-color: var(--c-value); }
  .ln.on.k-gradient { border-left-color: var(--c-grad); }
  .ln.on.k-update { border-left-color: var(--c-good); }

  .detail { border: 1px solid var(--border); border-left-width: 5px; border-radius: 8px; background: var(--bg-elev); padding: 0.4rem 0.7rem; font-size: 0.92rem; }
  .detail p { margin: 0.25rem 0; }
  .detail .kd { font-size: 0.78rem; color: var(--text-muted); }
  .detail .dl code { font-size: 0.85rem; overflow-wrap: anywhere; }
  .nav { display: flex; gap: 0.5rem; }
</style>
