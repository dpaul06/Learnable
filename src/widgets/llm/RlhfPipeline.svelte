<script lang="ts">
  // P10.D2 signature visual: the RLHF pipeline as a stepper. Static; the only motion is a short colour fade,
  // switched off in Lite Mode. Data and sources: RlhfFns.ts.
  import { STAGES, MODEL_KEYS, MODEL_LABEL, type ModelState } from './RlhfFns';

  let step = $state(0);
  const st = $derived(STAGES[step]);
  const inUse = $derived(MODEL_KEYS.filter((k) => st.models[k] !== 'off').length);
  const stateText: Record<ModelState, string> = { train: 'trained', frozen: 'frozen', kept: 'the result, kept', off: 'not in memory' };
  const stateMark: Record<ModelState, string> = { train: '●', frozen: '◇', kept: '★', off: '–' };

  function go(i: number) {
    step = Math.max(0, Math.min(STAGES.length - 1, i));
  }
  let btns: HTMLButtonElement[] = [];
  let backBtn: HTMLButtonElement | undefined;
  let nextBtn: HTMLButtonElement | undefined;
  /** Back and Next: when the pressed button becomes disabled, focus moves to the other one. */
  function move(d: number) {
    go(step + d);
    if (step === 0 && d < 0) nextBtn?.focus();
    if (step === STAGES.length - 1 && d > 0) backBtn?.focus();
  }
  function onKey(e: KeyboardEvent) {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    go(step + d);
    btns[step]?.focus();
  }
</script>

<div class="widget rp" data-testid="rp-root" data-step={step}>
  <p class="widget-title">The RLHF pipeline, one stage at a time</p>

  <div class="steps" role="group" aria-label="Stages of the pipeline" onkeydown={onKey}>
    {#each STAGES as s, i (s.key)}
      <button type="button" class="btn btn-small" class:active={i === step} aria-pressed={i === step}
        bind:this={btns[i]} data-testid={`rp-step-${i}`} onclick={() => go(i)}>{s.short}</button>
    {/each}
  </div>

  <div class="card" data-testid="rp-card">
    <h4 class="ttl" data-testid="rp-title">{st.title}</h4>
    <dl class="io">
      <dt>Takes in</dt><dd data-testid="rp-takes">{st.takes}</dd>
      <dt>Puts out</dt><dd data-testid="rp-gives">{st.gives}</dd>
    </dl>
    <p class="note" data-testid="rp-note">{st.note}</p>

    <p class="rack-h" data-testid="rp-count" aria-live="polite">
      Models in memory in this stage: <b>{inUse}</b>.
    </p>
    <ul class="rack" data-testid="rp-rack" aria-label="The four models of RLHF and their state in this stage">
      {#each MODEL_KEYS as k (k)}
        {@const s = st.models[k]}
        <li class="chip" class:train={s === 'train'} class:frozen={s === 'frozen'} class:kept={s === 'kept'} class:off={s === 'off'}
          data-testid={`rp-model-${k}`} data-state={s}>
          <span class="nm">{MODEL_LABEL[k]}</span>
          <span class="state"><span aria-hidden="true">{stateMark[s]}</span> {stateText[s]}</span>
        </li>
      {/each}
    </ul>
    <p class="paper" data-testid="rp-paper">{st.paper}</p>
  </div>

  <div class="nav">
    <button type="button" class="btn btn-small" bind:this={backBtn} data-testid="rp-back" disabled={step === 0} onclick={() => move(-1)}>Back</button>
    <span class="pos" aria-hidden="true">{step + 1} of {STAGES.length}</span>
    <button type="button" class="btn btn-small" bind:this={nextBtn} data-testid="rp-next" disabled={step === STAGES.length - 1} onclick={() => move(1)}>Next</button>
  </div>
  <p class="widget-hint">
    Solid box: trained. Dashed box: frozen (it does not change but still runs). Faint box: not needed.
    Use the stage buttons, Back and Next, or the arrow keys. Counts: InstructGPT (Ouyang et al., 2022).
  </p>
</div>

<style>
  .steps { display: flex; flex-wrap: wrap; gap: 0.35rem; margin: 0.3rem 0 0.6rem; }
  .steps .btn.active { background: color-mix(in srgb, var(--c-value) 24%, var(--bg-elev)); border-color: var(--c-value); color: var(--text); font-weight: 700; }
  .card { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.6rem 0.7rem; background: var(--bg-elev); }
  .ttl { margin: 0 0 0.4rem; font-size: 1rem; }
  .io { display: grid; grid-template-columns: 5.2rem 1fr; gap: 0.25rem 0.5rem; margin: 0; font-size: 0.92rem; }
  .io dt { font-weight: 700; color: var(--text-muted); }
  .io dd { margin: 0; }
  .note { margin: 0.5rem 0 0.3rem; font-size: 0.9rem; }
  .rack-h { margin: 0.5rem 0 0.3rem; font-size: 0.9rem; }
  .rack { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 0.4rem; }
  .chip { border: 2px solid var(--c-value); border-radius: var(--radius-sm); padding: 0.3rem 0.4rem; display: flex; flex-direction: column; gap: 0.1rem;
    background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); transition: background 0.2s, border-color 0.2s; }
  .chip.frozen { border: 2px dashed var(--c-value); background: var(--bg-elev); }
  .chip.kept { border: 2px solid var(--c-good); background: color-mix(in srgb, var(--c-good) 14%, var(--bg-elev)); }
  .chip.off { border: 1px dashed var(--border-strong); background: var(--bg-sunken); color: var(--text-muted); opacity: 0.8; }
  .nm { font-weight: 700; font-size: 0.85rem; }
  .state { font-size: 0.8rem; color: var(--text-muted); }
  .chip.train .state { color: var(--text); }
  .paper { margin: 0.5rem 0 0; font-size: 0.82rem; color: var(--text-muted); }
  .nav { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; margin-top: 0.6rem; }
  .pos { font-size: 0.85rem; color: var(--text-muted); }
  :global(html[data-lite='true']) .rp * { transition: none; animation: none; }
</style>
