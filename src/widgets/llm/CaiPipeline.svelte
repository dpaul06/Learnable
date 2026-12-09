<script lang="ts">
  // P10.D4 signature visual: the two stages of Constitutional AI, one step per tap, with what goes in and what comes out.
  // Nothing animates (Lite Mode safe). Everything is reachable by keyboard.
  import { STAGES } from './CaiPipelineData';

  let stageIdx = $state(0);
  let stepIdx = $state(0);

  const stage = $derived(STAGES[stageIdx]);
  const step = $derived(stage.steps[stepIdx]);
  const total = STAGES.reduce((s, g) => s + g.steps.length, 0);
  const position = $derived(STAGES.slice(0, stageIdx).reduce((s, g) => s + g.steps.length, 0) + stepIdx + 1);
  const atStart = $derived(position === 1);
  const atEnd = $derived(position === total);

  let prevBtn: HTMLButtonElement | undefined = $state();
  let nextBtn: HTMLButtonElement | undefined = $state();

  function setStage(i: number) {
    stageIdx = i;
    stepIdx = 0;
  }
  function next() {
    if (atEnd) return;
    if (stepIdx < stage.steps.length - 1) stepIdx += 1;
    else {
      stageIdx += 1;
      stepIdx = 0;
    }
    if (atEnd) queueMicrotask(() => prevBtn?.focus());
  }
  function prev() {
    if (atStart) return;
    if (stepIdx > 0) stepIdx -= 1;
    else {
      stageIdx -= 1;
      stepIdx = STAGES[stageIdx].steps.length - 1;
    }
    if (atStart) queueMicrotask(() => nextBtn?.focus());
  }
  const kindLabel = (k: string) => (k === 'paper' ? 'printed in the paper' : k === 'illustrative' ? 'illustrative, written for this lesson' : 'description of the data');
  const whoMark = (w: string) => (w === 'Human' ? '●' : w === 'AI model' ? '◆' : '■');
</script>

<div class="widget cp" data-testid="cp-root" data-stage={stage.key} data-step={step.n}>
  <p class="widget-title">Constitutional AI, step by step</p>

  <div class="stages" role="group" aria-label="Stage">
    {#each STAGES as g, i (g.key)}
      <button type="button" class="stage" data-testid={`cp-stage-${g.key}`} aria-pressed={i === stageIdx} onclick={() => setStage(i)}>{g.label}</button>
    {/each}
  </div>
  <p class="blurb" data-testid="cp-blurb">{stage.blurb}</p>

  <ol class="chips" aria-label="Steps of this stage">
    {#each stage.steps as s, i (s.key)}
      <li>
        <button type="button" class="chip" data-testid={`cp-step-${s.n}`} aria-pressed={i === stepIdx} aria-label={`Step ${s.n}: ${s.title}`} onclick={() => (stepIdx = i)}>
          <span class="num" aria-hidden="true">{s.n}</span><span class="ct">{s.title}</span>
        </button>
      </li>
    {/each}
  </ol>

  <div class="panel" data-testid="cp-panel">
    <p class="ptitle" data-testid="cp-title"><b>Step {step.n} of {stage.steps.length}: {step.title}</b></p>
    <p class="who" data-testid="cp-who"><span class="mark" aria-hidden="true">{whoMark(step.who)}</span> <b>{step.who}.</b> {step.whoNote}</p>
    <div class="io">
      <div class="box in">
        <p class="lab">Goes in <span class="kind">({kindLabel(step.inputKind)})</span></p>
        <p class="txt" data-testid="cp-in">{step.input}</p>
      </div>
      <div class="arrow" aria-hidden="true">↓</div>
      <div class="box out">
        <p class="lab">Comes out <span class="kind">({kindLabel(step.outputKind)})</span></p>
        <p class="txt" data-testid="cp-out">{step.output}</p>
      </div>
    </div>
    <p class="note" data-testid="cp-note">{step.note}</p>
    <p class="src" data-testid="cp-src">Source: {step.source}.</p>
  </div>

  <p class="humans" data-testid="cp-humans"><b>What people supplied.</b> {stage.humans}</p>

  <div class="nav">
    <button type="button" class="btn btn-small" bind:this={prevBtn} data-testid="cp-prev" disabled={atStart} onclick={prev}>Previous step</button>
    <button type="button" class="btn btn-small" bind:this={nextBtn} data-testid="cp-next" disabled={atEnd} onclick={next}>Next step</button>
    <span class="count" data-testid="cp-count" aria-live="polite">Step {position} of {total}</span>
  </div>
  <p class="widget-hint">● a person does it, ◆ an AI model does it, ■ ordinary training. Both stages follow Bai et al. (2022).</p>
</div>

<style>
  .stages { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .stage { flex: 1 1 10rem; min-height: 44px; border: 1.5px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); font: inherit; font-weight: 700; padding: 0.3rem 0.5rem; cursor: pointer; }
  .stage[aria-pressed='true'] { border-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); }
  .blurb { margin: 0.5rem 0; font-size: 0.9rem; }
  .chips { list-style: none; margin: 0 0 0.6rem; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.3rem; }
  .chip { display: flex; align-items: center; gap: 0.5rem; width: 100%; min-height: 44px; text-align: left; border: 1.5px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); font: inherit; font-size: 0.9rem; padding: 0.2rem 0.5rem; cursor: pointer; }
  .chip[aria-pressed='true'] { border-color: var(--c-value); border-width: 2.5px; font-weight: 700; }
  .num { flex: none; width: 1.5rem; height: 1.5rem; line-height: 1.35rem; text-align: center; border-radius: 50%; border: 1.5px solid var(--c-value); font-size: 0.8rem; font-weight: 700; }
  .ct { min-width: 0; }
  .stage:focus-visible, .chip:focus-visible { outline: 3px solid var(--accent); outline-offset: 2px; }
  .panel { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.5rem 0.6rem; background: var(--bg-elev); }
  .panel p { margin: 0 0 0.35rem; overflow-wrap: anywhere; }
  .ptitle { font-size: 1rem; }
  .who { font-size: 0.88rem; }
  .mark { color: var(--c-value); }
  .io { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.2rem; margin: 0.3rem 0; }
  .box { border: 1px solid var(--border); border-left-width: 5px; border-radius: var(--radius-sm); padding: 0.3rem 0.5rem; }
  .box.in { border-left-color: var(--c-neutral); }
  .box.out { border-left-color: var(--c-value); }
  .lab { font-size: 0.8rem; font-weight: 700; color: var(--text-muted); margin: 0 0 0.15rem; }
  .kind { font-weight: 400; }
  .txt { font-size: 0.9rem; white-space: pre-line; margin: 0; }
  .arrow { text-align: center; color: var(--text-muted); line-height: 1; }
  .note { font-size: 0.88rem; }
  .src { font-size: 0.8rem; color: var(--text-muted); margin-bottom: 0; }
  .humans { margin: 0.5rem 0; font-size: 0.88rem; }
  .nav { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
  .count { font-size: 0.85rem; color: var(--text-muted); }
</style>
