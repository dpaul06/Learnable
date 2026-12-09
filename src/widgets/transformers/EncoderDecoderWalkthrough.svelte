<script lang="ts">
  // P7.9 signature widget: step through the 2017 encoder-decoder Transformer, in training or in generation.
  // Shapes and rules only (a 4-token source, a 3-token target, base-model sizes); nothing is computed from a trained model.
  import { onMount, onDestroy } from 'svelte';
  import { allSteps, counter, PARTS, type Mode, type Part } from './encdecFns';

  let mode = $state<Mode>('train');
  let round = $state(1);
  let step = $state(0);
  let playing = $state(false);
  let calm = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const steps = $derived(allSteps(mode, round));
  const n = $derived(steps.length);
  const cur = $derived(steps[Math.min(step, n - 1)]);
  const idx = $derived(Object.fromEntries(steps.map((s, k) => [s.part, k])) as Record<Part, number>);
  const enc = PARTS.filter((p) => p.side === 'enc');
  const dec = PARTS.filter((p) => p.side === 'dec');

  let stepBtns: HTMLButtonElement[] = $state([]);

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
    }, 1800);
  }
  function setMode(m: Mode) { stop(); mode = m; round = 1; step = 0; }
  function setRound(r: number) { stop(); round = r; }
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
  const boxState = (p: Part) => (cur.part === p ? 'now' : cur.also === p ? 'also' : idx[p] < step ? 'done' : 'todo');
  const allowed = (kind: 'full' | 'causal', i: number, j: number) => kind === 'full' || j <= i;
</script>

{#snippet column(parts: typeof PARTS, title: string, id: string)}
  <div class="ed-col" data-testid={`ed-col-${id}`}>
    <p class="ed-coltitle">{title}</p>
    <ol class="ed-list">
      {#each parts as p (p.part)}
        {@const st = boxState(p.part)}
        <li class={`ed-box ${st}`} data-testid={`ed-box-${p.part}`} data-state={st} aria-current={st === 'now' ? 'step' : undefined}>
          <span class="ed-lab">{p.label}</span>
          {#if p.tag}<span class="ed-tag">{p.tag}</span>{/if}
          {#if st === 'also'}<span class="ed-tag also">read here</span>{/if}
        </li>
      {/each}
    </ol>
  </div>
{/snippet}

<div class="ed" data-testid="ed-root" data-mode={mode} data-round={round} data-step={step}>
  <p class="ed-title">Mode</p>
  <div class="ed-row" role="group" aria-label="Training or generation">
    <button type="button" class="ed-pill" aria-pressed={mode === 'train'} data-testid="ed-train" onclick={() => setMode('train')}>Training (all positions)</button>
    <button type="button" class="ed-pill" aria-pressed={mode === 'gen'} data-testid="ed-gen" onclick={() => setMode('gen')}>Generation (one token)</button>
  </div>

  {#if mode === 'gen'}
    <p class="ed-title">Round <span class="ed-sub">(a decoder pass for each token written)</span></p>
    <div class="ed-row" role="group" aria-label="Generation round">
      {#each [1, 2, 3] as r (r)}
        <button type="button" class="ed-pill ed-round" aria-pressed={round === r} data-testid={`ed-round-${r}`} onclick={() => setRound(r)}>Round {r}</button>
      {/each}
    </div>
  {/if}

  <p class="ed-title">Step <span class="ed-sub">({step + 1} of {n}: {cur.title})</span></p>
  <div class="ed-steps" role="group" aria-label="Steps" onkeydown={onStepKey}>
    {#each steps as s, k (s.id)}
      <button type="button" class="ed-step" class:done={k < step} aria-pressed={k === step} aria-label={`Step ${k + 1}, ${s.title}`} data-testid={`ed-step-${k}`} bind:this={stepBtns[k]} onclick={() => go(k)}>{k + 1}</button>
    {/each}
  </div>
  <div class="ed-row ed-nav">
    <button type="button" class="btn btn-small" data-testid="ed-back" aria-disabled={step === 0} onclick={() => { if (step > 0) go(step - 1); }}>← Back</button>
    <button type="button" class="btn btn-small" data-testid="ed-next" aria-disabled={step === n - 1} onclick={() => { if (step < n - 1) go(step + 1); }}>Next →</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="ed-play" onclick={play}>{playing ? 'Pause' : calm ? 'Show last step' : 'Play'}</button>
  </div>

  <div class="ed-card" data-testid="ed-card">
    <p class="ed-note" data-testid="ed-note" aria-live="polite"><b>Step {step + 1}, {cur.title}.</b> {cur.note}</p>
    <p class="ed-shape" data-testid="ed-shape"><span class="ed-lab2">shape</span> {cur.shape}</p>
    {#if cur.grid}
      {@const g = cur.grid}
      <div class="ed-gridwrap" data-testid="ed-grid" data-rows={g.rows} data-cols={g.cols}>
        <div class="ed-grid" style={`grid-template-columns: repeat(${g.cols}, 1.5rem)`} role="img" aria-label={`Table of ${g.rows} rows (${g.rowName}s) by ${g.cols} columns (${g.colName}s). ${g.kind === 'causal' ? 'Cells above the diagonal are blocked.' : 'Every cell is allowed.'}`}>
          {#each Array.from({ length: g.rows }) as _, i (i)}
            {#each Array.from({ length: g.cols }) as __, j (j)}
              <span class="ed-cell" class:blocked={!allowed(g.kind, i, j)}></span>
            {/each}
          {/each}
        </div>
        <p class="ed-gridcap">{g.rows} rows ({g.rowName}s, the queries) by {g.cols} columns ({g.colName}s, the keys). Filled: may be read. Hatched: blocked.</p>
      </div>
    {/if}
    <p class="ed-count" data-testid="ed-count">{counter(mode, round)}</p>
  </div>

  <div class="ed-diagram" data-testid="ed-diagram">
    {@render column(enc, 'Encoder (reads the source)', 'enc')}
    <p class="ed-arrow" aria-hidden="true">M ↓ into every decoder block</p>
    {@render column(dec, 'Decoder (writes the target)', 'dec')}
  </div>
  <p class="ed-hint">Shapes use the base model: 512 numbers per token, 8 heads of 64, 6 blocks per side, a shared vocabulary of about 37,000. Rows are tokens. Blue marks the part of the step; a dashed border marks the memory it reads. In Lite Mode, Play jumps to the last step.</p>
</div>

<style>
  .ed { max-width: 36rem; margin-inline: auto; }
  .ed button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .ed-title { margin: 0.7rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .ed-sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .ed-row { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  .ed-pill, .ed-step { min-height: 44px; min-width: 0; padding: 0.2rem 0.6rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .ed-step { min-width: 44px; padding: 0.2rem 0; }
  .ed-pill[aria-pressed='true'], .ed-step[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .ed-steps { display: flex; flex-wrap: wrap; gap: 0.3rem; }
  .ed-step.done { border-color: var(--c-value); }
  .ed-nav { margin-top: 0.4rem; }
  .ed :global(.btn[aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
  .ed-card { margin-top: 0.6rem; padding: 0.5rem 0.6rem; border: 1px solid var(--c-value); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .ed-note { margin: 0; font-size: 0.88rem; }
  .ed-shape { margin: 0.4rem 0 0; font-family: var(--font-mono); font-size: 0.76rem; overflow-wrap: anywhere; }
  .ed-lab2 { color: var(--text-muted); }
  .ed-gridwrap { margin-top: 0.5rem; }
  .ed-grid { display: grid; gap: 2px; width: max-content; max-width: 100%; }
  .ed-cell { width: 1.5rem; height: 1.5rem; border-radius: 2px; background: var(--c-value); }
  .ed-cell.blocked { background: repeating-linear-gradient(135deg, var(--c-value) 0 2px, transparent 2px 5px); outline: 1px solid var(--c-value); outline-offset: -1px; opacity: 0.55; }
  .ed-gridcap, .ed-count { margin: 0.3rem 0 0; font-size: 0.76rem; color: var(--text-muted); }
  .ed-diagram { margin-top: 0.7rem; display: grid; gap: 0.3rem; }
  .ed-coltitle { margin: 0 0 0.25rem; font-size: 0.82rem; font-weight: 600; }
  .ed-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.25rem; }
  .ed-box { display: flex; flex-wrap: wrap; align-items: baseline; gap: 0.1rem 0.4rem; padding: 0.3rem 0.5rem; font-size: 0.8rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text-muted); }
  .ed-box.done { color: var(--text); }
  .ed-box.now { background: var(--c-value); border-color: var(--c-value); color: var(--bg); font-weight: 600; }
  .ed-box.also { border: 2px dashed var(--c-value); color: var(--text); }
  .ed-tag { font: 0.7rem var(--font-mono); opacity: 0.85; }
  .ed-arrow { margin: 0.1rem 0; text-align: center; font: 600 0.78rem var(--font-mono); color: var(--c-value); }
  .ed-hint { margin: 0.5rem 0 0; font-size: 0.78rem; color: var(--text-muted); }
  @media (min-width: 40rem) {
    .ed-diagram { grid-template-columns: 1fr auto 1fr; align-items: start; }
    .ed-arrow { align-self: center; max-width: 4.5rem; }
  }
  :global(html[data-lite='true']) .ed * { transition: none; animation: none; }
</style>
