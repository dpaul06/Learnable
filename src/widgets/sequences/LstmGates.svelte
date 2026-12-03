<script lang="ts">
  // P6.7 signature widget: one hand-set LSTM cell reads the echo task (first token A or B, fillers, then ?).
  // The table has one row per step: the forget, input and output gates, the candidate g, the cell state c, the output h
  // and (orange) how much of a change in c_t would reach c at the last step if the gates were held fixed.
  // The reader steps through the sequence and can hold the forget gate at a fixed value.
  import { onMount } from 'svelte';
  import { run, sequence, OVERRIDES, f2, f3, READ_SCALE, type Tok } from './lstmFns';

  let first = $state<'A' | 'B'>('A');
  let fillers = $state(5);
  let ov = $state(0); // index into OVERRIDES
  let t = $state(0);
  let lite = $state(false);
  let stepBtn: HTMLButtonElement | undefined = $state();

  const tokens = $derived(sequence(first, fillers));
  const T = $derived(tokens.length);
  const override = $derived(OVERRIDES[ov]);
  const r = $derived(run(tokens, override));
  const tc = $derived(Math.min(t, T));
  const sub = (n: number) => String(n).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d]);
  const shade = (v: number) => `${Math.round(Math.min(1, Math.abs(v)) * 55)}%`;
  const ovLabel = (v: number | null) => (v === null ? 'Own value' : `Held at ${v}`);
  const cur = $derived(tc > 0 ? tc - 1 : -1);
  const done = $derived(tc >= T);

  function back() { if (t > 0) t -= 1; }
  function next() { if (t < T) t += 1; }
  function reset() { t = 0; }
  function setFirst(v: 'A' | 'B') { first = v; if (!lite) t = 0; }
  function setFillers(n: number) { fillers = n; t = lite ? n + 2 : 0; }
  function setOv(i: number) { ov = i; stepBtn?.focus(); }

  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) t = T; };
    lite = document.documentElement.dataset.lite === 'true';
    if (lite) t = T;
    window.addEventListener('lml-lite-change', sync);
    return () => window.removeEventListener('lml-lite-change', sync);
  });

  const verdictText = $derived(r.verdict === 'none' ? 'no answer (the score is too close to 0)' : `the first token was ${r.verdict}`);
</script>

<div class="widget lg" data-testid="lg-root" data-first={first} data-fillers={fillers} data-ov={override === null ? 'own' : override} data-t={tc} data-n={T}
  data-c={JSON.stringify(r.c)} data-h={JSON.stringify(r.h)} data-f={JSON.stringify(r.f)} data-grad={JSON.stringify(r.grad)} data-y={r.y} data-verdict={r.verdict}>
  <div class="widget-row" role="group" aria-label="First token of the sequence">
    {#each ['A', 'B'] as s (s)}
      <button type="button" class="btn btn-small" class:active={first === s} aria-pressed={first === s} data-testid={`lg-first-${s}`} onclick={() => setFirst(s as 'A' | 'B')}>Starts with {s}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Number of filler tokens">
    {#each [5, 10] as n (n)}
      <button type="button" class="btn btn-small" class:active={fillers === n} aria-pressed={fillers === n} data-testid={`lg-fill-${n}`} onclick={() => setFillers(n)}>{n} fillers</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Forget gate">
    <span class="lab">Forget gate:</span>
    {#each OVERRIDES as v, i (i)}
      <button type="button" class="btn btn-small" class:active={ov === i} aria-pressed={ov === i} data-testid={`lg-ov-${i}`} onclick={() => setOv(i)}>{ovLabel(v)}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Playback">
    <button type="button" class="btn btn-small" data-testid="lg-reset" onclick={reset}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="lg-back" onclick={back}>◀ Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="lg-step" bind:this={stepBtn} onclick={next}>Step ▶</button>
  </div>

  <table class="lgrid" data-testid="lg-grid" aria-label="Gates, cell state and output at every step of the sequence">
    <thead>
      <tr>
        <th scope="col">step</th><th scope="col" title="forget gate">f</th><th scope="col" title="input gate">i</th><th scope="col" title="candidate">g</th>
        <th scope="col" title="output gate">o</th><th scope="col" class="cc">c</th><th scope="col" class="cc">h</th><th scope="col" class="gr" title="gradient reaching c at the last step, gates held fixed">∂c<sub>{T}</sub>/∂c<sub>t</sub></th>
      </tr>
    </thead>
    <tbody>
      {#each tokens as tok, j (j)}
        {@const show = j < tc}
        <tr class:cur={j === cur} data-testid="lg-row" data-j={j + 1}>
          <th scope="row"><span class="tn">{j + 1}</span> <b>{tok}</b></th>
          <td class="v" style={show ? `--m:${shade(r.f[j])}` : ''} data-testid="lg-f">{show ? f2(r.f[j]) : '·'}</td>
          <td class="v" style={show ? `--m:${shade(r.i[j])}` : ''} data-testid="lg-i">{show ? f2(r.i[j]) : '·'}</td>
          <td class="v" class:neg={show && r.g[j] < 0} style={show ? `--m:${shade(r.g[j])}` : ''} data-testid="lg-g">{show ? f2(r.g[j]) : '·'}</td>
          <td class="v" style={show ? `--m:${shade(r.o[j])}` : ''} data-testid="lg-o">{show ? f2(r.o[j]) : '·'}</td>
          <td class="v cc" class:neg={show && r.c[j] < 0} style={show ? `--m:${shade(r.c[j])}` : ''} data-testid="lg-c">{show ? f2(r.c[j]) : '·'}</td>
          <td class="v cc" class:neg={show && r.h[j] < 0} style={show ? `--m:${shade(r.h[j])}` : ''} data-testid="lg-h">{show ? f2(r.h[j]) : '·'}</td>
          <td class="gr" data-testid="lg-grad">{done ? f3(r.grad[j]) : '·'}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="rlegend">Blue is positive, pink negative, darker is larger. f, i and o are gates between 0 and 1; g is the candidate between −1 and 1. The orange column appears at the end: the share of a change in c<sub>t</sub> that reaches c<sub>{T}</sub> along the cell state alone, the product of the forget gates after step t (gates held fixed).</p>

  <div class="rpanel" data-testid="lg-panel" aria-live="polite">
    {#if tc === 0}
      <p><b>Before step 1.</b> The cell state and the output are both 0. Press <b>Step</b> to read the first token.</p>
    {:else}
      <p><b>Step {tc}, token “{tokens[cur]}”.</b> The new cell state is c<sub>{tc}</sub> = f · c<sub>{tc - 1}</sub> + i · g = {f2(r.f[cur])} × {tc > 1 ? f2(r.c[cur - 1]) : '0.00'} + {f2(r.i[cur])} × {f2(r.g[cur])} = <b class="blue" data-testid="lg-cnow">{f2(r.c[cur])}</b>.</p>
      <p>The output is h<sub>{tc}</sub> = o · tanh(c<sub>{tc}</sub>) = {f2(r.o[cur])} × {f2(Math.tanh(r.c[cur]))} = <b class="blue" data-testid="lg-hnow">{f2(r.h[cur])}</b>.</p>
      {#if tc === T}
        <p data-testid="lg-final"><b>At “?”</b> the readout is y = {READ_SCALE} · h = <b class="blue">{f2(r.y)}</b>: {verdictText}.</p>
      {/if}
    {/if}
  </div>
  {#if lite}<p class="widget-hint">Lite Mode is on, so the whole sequence is shown at once.</p>{/if}
</div>

<style>
  .lg .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .lg button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .lab { font-size: 0.85rem; font-weight: 600; align-self: center; }
  .lg table.lgrid { display: table; overflow: visible; width: 100%; table-layout: fixed; border-collapse: collapse; margin: 0.5rem 0 0.25rem; font-family: var(--font-mono); font-size: 0.66rem; }
  .lgrid th, .lgrid td { padding: 0.1rem 0; text-align: center; border: 1px solid var(--border); min-width: 0; overflow: hidden; }
  .lgrid thead th { font-weight: 700; color: var(--text); }
  .lgrid thead th.gr, .lgrid td.gr { color: var(--c-grad); font-weight: 700; }
  .lgrid th:first-child { width: 2.6rem; text-align: left; padding-left: 0.2rem; white-space: nowrap; }
  .lgrid th:last-child, .lgrid td:last-child { width: 3.1rem; }
  .lgrid .tn { color: var(--text-muted); font-weight: 400; }
  .lgrid td { height: 1.55rem; font-variant-numeric: tabular-nums; }
  .lgrid td.v { background: color-mix(in srgb, var(--c-value) var(--m, 0%), transparent); }
  .lgrid td.v.neg { background: color-mix(in srgb, var(--c-second) var(--m, 0%), transparent); }
  .lgrid td.cc { border-left: 2px solid var(--text-muted); }
  .lgrid td.cc ~ td.cc { border-left: 1px solid var(--border); }
  .lgrid tr.cur th, .lgrid tr.cur td { box-shadow: inset 0 0 0 1.5px var(--accent); }
  .rlegend { margin: 0.4rem 0; color: var(--text-muted); font-size: 0.8rem; overflow-wrap: anywhere; }
  .rpanel { padding: 0.35rem 0.6rem; border: 1px solid var(--border); border-radius: 8px; margin-top: 0.5rem; }
  .rpanel p { margin: 0.35rem 0; font-size: 0.88rem; overflow-wrap: anywhere; }
  .blue { color: var(--c-value); }
  :global(html[data-lite='true']) .lg * { transition: none; animation: none; }
</style>
