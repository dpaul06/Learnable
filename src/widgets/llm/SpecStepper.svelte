<script lang="ts">
  // P10.F3: step through real speculative-decoding traces (draft SmolLM2-135M-Instruct, target SmolLM2-360M-Instruct, CPU).
  // The page only looks the trace up (specTraces.json from scripts/p10-f3/make_trace.py); nothing is simulated here.
  import { DATA, KS, trace, stepsOf, current, committed, totals, accepted, verdictText, show, type Mode } from './specFns';

  let mode = $state<Mode>('greedy');
  let k = $state(4);
  let s = $state(0);

  const tr = $derived(trace(mode, k));
  const last = $derived(stepsOf(tr));
  const cur = $derived(current(tr, s));
  const tot = $derived(totals(tr, s));
  const text = $derived(committed(tr, s).join(''));
  const firstBad = $derived(cur ? cur.r.d.findIndex((x) => !x.ok) : -1);
  const f2 = (x: number) => x.toFixed(2);
  const f3 = (x: number) => (x > 0 && x < 0.0005 ? '<0.001' : x.toFixed(3));

  const setMode = (m: Mode) => { mode = m; s = 0; };
  const next = () => { s = s >= last ? 0 : s + 1; };
  const back = () => { s = Math.max(0, s - 1); };
  const say = $derived.by(() => {
    if (!cur) return 'Start: no token has been written yet. Press Next step.';
    const a = accepted(cur.r);
    const n = cur.r.d.length;
    if (cur.phase === 'draft') return `Pass ${cur.i + 1}. The draft model proposes ${n} token${n === 1 ? '' : 's'}, one after the other.`;
    return `The target model checks all ${n} in one pass: ${a} accepted. It adds one more token, so this pass writes ${a + 1}.`;
  });
</script>

<div class="ss" data-testid="ss-root" data-step={s} data-k={k} data-mode={mode}>
  <div class="ss-row" role="group" aria-label="How the target checks the draft">
    <button type="button" class="ss-pill" aria-pressed={mode === 'greedy'} data-testid="ss-mode-greedy" onclick={() => setMode('greedy')}>Greedy check</button>
    <button type="button" class="ss-pill" aria-pressed={mode === 'sample'} data-testid="ss-mode-sample" onclick={() => setMode('sample')}>Sampling rule, T = 1</button>
  </div>
  <div class="ss-sl">
    <label for="ss-k"><span>Tokens proposed per pass, <em>k</em></span><output for="ss-k" data-testid="ss-k">{k}</output></label>
    <input id="ss-k" type="range" min={KS[0]} max={KS[KS.length - 1]} step="1" bind:value={k} oninput={() => { s = 0; }} data-testid="ss-k-slider" aria-valuetext={`k equals ${k}`} />
  </div>
  <p class="ss-q"><span class="ss-m">Prompt:</span> {DATA.prompt}</p>

  <div class="ss-text" data-testid="ss-text" aria-label="Text written so far"><span class="ss-m">Written so far:</span> <span class="ss-pre">{text || '(nothing yet)'}</span></div>

  <ol class="ss-list" data-testid="ss-list" aria-label="Tokens of this pass">
    {#if cur}
      {#each cur.r.d as x, i (i)}
        <li class="ss-d" class:ok={cur.phase === 'check' && x.ok} class:bad={cur.phase === 'check' && !x.ok} data-testid={`ss-d-${i}`} data-ok={cur.phase === 'check' ? (x.ok ? 'yes' : 'no') : 'unchecked'}>
          <span class="ss-tok">{show(x.t)}</span>
          <span class="ss-num">draft prob. {f3(x.q)}</span>
          {#if cur.phase === 'check'}
            <span class="ss-num">target prob. {f3(x.p)}</span>
            <span class="ss-v"><b aria-hidden="true">{x.ok ? '✓' : '✗'}</b> {x.ok ? 'accepted' : 'rejected'}: {verdictText(mode, x)}</span>
          {:else}
            <span class="ss-num ss-wait">waiting for the target</span>
          {/if}
        </li>
      {/each}
      {#each cur.r.rest as t, i (i)}
        <li class="ss-d ss-skip" data-testid={`ss-rest-${i}`}>
          <span class="ss-tok">{show(t)}</span>
          <span class="ss-num">{cur.phase === 'check' ? 'not used: it follows a rejected token' : 'draft'}</span>
        </li>
      {/each}
      {#if cur.phase === 'check'}
        <li class="ss-x" data-testid="ss-extra">
          <span class="ss-tok">{show(cur.r.x)}</span>
          <span class="ss-num">{cur.r.kind === 'fix' ? (mode === 'greedy' ? 'correction: the target’s likeliest token at the rejected position' : 'correction: drawn from the leftover distribution at the rejected position') : 'extra token: all were accepted, so the target adds one from its last output'}</span>
        </li>
      {/if}
    {:else}
      <li class="ss-empty">Press Next step to see the draft model propose tokens.</li>
    {/if}
  </ol>

  <p class="ss-say" data-testid="ss-say" aria-live="polite">{say}</p>

  <dl class="ss-read">
    <div><dt>Target passes so far</dt><dd data-testid="ss-passes">{tot.passes}</dd></div>
    <div><dt>Tokens written so far</dt><dd data-testid="ss-tokens">{tot.tokens}</dd></div>
    <div><dt>Tokens per target pass</dt><dd data-testid="ss-ratio">{tot.passes ? f2(tot.ratio) : '–'}</dd></div>
  </dl>
  <p class="ss-note" data-testid="ss-note">Plain decoding writes 1 token per target pass. This trace, in full: {tr.tokens} tokens in {tr.passes} passes, {f2(tr.tokens / tr.passes)} per pass (the last pass can overshoot the {DATA.n_new} requested).</p>

  <div class="ss-nav">
    <button type="button" class="ss-pill" data-testid="ss-back" disabled={s <= 0} onclick={back}>Back</button>
    <button type="button" class="ss-pill" data-testid="ss-end" disabled={s >= last} onclick={() => { s = last; }}>Show all</button>
    <button type="button" class="ss-pill ss-primary" data-testid="ss-next" onclick={next}>{s >= last ? 'Restart' : 'Next step'}</button>
  </div>
  <p class="ss-note" data-testid="ss-count">Step {s} of {last}.</p>
</div>

<style>
  .ss { max-width: 36rem; margin-inline: auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.45rem; font-size: 0.84rem; }
  .ss > * { min-width: 0; }
  .ss button:focus-visible, .ss input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .ss-row, .ss-nav { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .ss-nav { justify-content: space-between; }
  .ss-pill { min-height: 44px; padding: 0.2rem 0.65rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .ss-pill[aria-pressed='true'], .ss-primary { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .ss-pill:disabled { opacity: 0.5; cursor: default; }
  .ss-sl { display: grid; gap: 0.1rem; }
  .ss-sl label { display: flex; justify-content: space-between; gap: 0.5rem; font-weight: 600; font-size: 0.88rem; }
  .ss-sl output { font-family: var(--font-mono); color: var(--accent); }
  .ss-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .ss-q, .ss-text { margin: 0; overflow-wrap: anywhere; }
  .ss-m { color: var(--text-muted); }
  .ss-pre { white-space: pre-line; overflow-wrap: anywhere; font-family: var(--font-mono); font-size: 0.78rem; }
  .ss-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.3rem; }
  .ss-d, .ss-x, .ss-empty { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 0.1rem 0.5rem; padding: 0.25rem 0.45rem; border: 1px solid var(--border); border-left: 4px solid var(--c-neutral); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .ss-d.ok { border-left-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 12%, var(--bg-elev)); }
  .ss-d.bad { border-left-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .ss-d.ok .ss-v b { color: var(--c-good); }
  .ss-d.bad .ss-v b { color: var(--c-bad); }
  .ss-x { border-left-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 10%, var(--bg-elev)); }
  .ss-skip { opacity: 0.65; }
  .ss-skip .ss-tok { text-decoration: line-through; }
  .ss-empty { display: block; color: var(--text-muted); }
  .ss-tok { font-family: var(--font-mono); font-weight: 700; overflow-wrap: anywhere; grid-column: 1 / -1; }
  .ss-num { color: var(--text-muted); font-size: 0.76rem; }
  .ss-v { grid-column: 1 / -1; font-size: 0.8rem; overflow-wrap: anywhere; }
  .ss-x .ss-num { grid-column: 1 / -1; }
  .ss-say { margin: 0; font-weight: 600; }
  .ss-read { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.35rem; margin: 0; }
  .ss-read div { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.25rem 0.4rem; background: var(--bg-elev); }
  .ss-read dt { font-size: 0.72rem; color: var(--text-muted); }
  .ss-read dd { margin: 0; font: 700 1rem var(--font-mono); }
  .ss-note { margin: 0; color: var(--text-muted); font-size: 0.78rem; }
</style>
