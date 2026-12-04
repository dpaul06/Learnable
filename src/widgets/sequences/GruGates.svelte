<script lang="ts">
  // P6.8 widget: one hand-set GRU unit reads the echo task (first token A or B, fillers, then ?).
  // The table has one row per step: the reset gate r, the update gate z, the candidate n and the state h
  // and (orange) how much of a change in h_t reaches h at the last step (gates fixed; exact for this cell).
  // The reader steps through the sequence and can hold z (from step 2) and r at fixed values.
  import { onMount } from 'svelte';
  import { run, sequence, Z_HOLD, R_HOLD, f2, f3, READ_SCALE } from './gruFns';

  let first = $state<'A' | 'B'>('A');
  let fillers = $state(5);
  let zi = $state(0); // index into Z_HOLD
  let ri = $state(0); // index into R_HOLD
  let t = $state(0);
  let lite = $state(false);
  let stepBtn: HTMLButtonElement | undefined = $state();

  const tokens = $derived(sequence(first, fillers));
  const T = $derived(tokens.length);
  const zOv = $derived(Z_HOLD[zi]);
  const rOv = $derived(R_HOLD[ri]);
  const r = $derived(run(tokens, zOv, rOv));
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
  function setZ(i: number) { zi = i; stepBtn?.focus(); }
  function setR(i: number) { ri = i; stepBtn?.focus(); }

  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) t = T; };
    lite = document.documentElement.dataset.lite === 'true';
    if (lite) t = T;
    window.addEventListener('lml-lite-change', sync);
    return () => window.removeEventListener('lml-lite-change', sync);
  });

  const verdictText = $derived(r.verdict === 'none' ? 'no answer (the score is too close to 0)' : `the first token was ${r.verdict}`);
</script>

<div class="widget lg" data-testid="gr-root" data-first={first} data-fillers={fillers} data-z={zOv === null ? 'own' : zOv} data-r={rOv === null ? 'own' : rOv} data-t={tc} data-n={T}
  data-h={JSON.stringify(r.h)} data-zs={JSON.stringify(r.z)} data-rs={JSON.stringify(r.r)} data-ns={JSON.stringify(r.n)} data-grad={JSON.stringify(r.grad)} data-y={r.y} data-verdict={r.verdict}>
  <div class="widget-row" role="group" aria-label="First token of the sequence">
    {#each ['A', 'B'] as s (s)}
      <button type="button" class="btn btn-small" class:active={first === s} aria-pressed={first === s} data-testid={`gr-first-${s}`} onclick={() => setFirst(s as 'A' | 'B')}>Starts with {s}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Number of filler tokens">
    {#each [5, 10] as n (n)}
      <button type="button" class="btn btn-small" class:active={fillers === n} aria-pressed={fillers === n} data-testid={`gr-fill-${n}`} onclick={() => setFillers(n)}>{n} fillers</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Update gate z">
    <span class="lab">Update gate z:</span>
    {#each Z_HOLD as v, i (i)}
      <button type="button" class="btn btn-small" class:active={zi === i} aria-pressed={zi === i} data-testid={`gr-z-${i}`} onclick={() => setZ(i)}>{ovLabel(v)}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Reset gate r">
    <span class="lab">Reset gate r:</span>
    {#each R_HOLD as v, i (i)}
      <button type="button" class="btn btn-small" class:active={ri === i} aria-pressed={ri === i} data-testid={`gr-r-${i}`} onclick={() => setR(i)}>{ovLabel(v)}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Playback">
    <button type="button" class="btn btn-small" data-testid="gr-reset" onclick={reset}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="gr-back" onclick={back}>◀ Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="gr-step" bind:this={stepBtn} onclick={next}>Step ▶</button>
  </div>

  <table class="lgrid" data-testid="gr-grid" aria-label="Gates, candidate and state at every step of the sequence">
    <thead>
      <tr>
        <th scope="col">step</th><th scope="col" title="reset gate">r</th><th scope="col" title="update gate">z</th><th scope="col" title="candidate">n</th>
        <th scope="col" class="cc" title="hidden state">h</th><th scope="col" class="gr" title="gradient reaching h at the last step, gates held fixed">∂h<sub>{T}</sub>/∂h<sub>t</sub></th>
      </tr>
    </thead>
    <tbody>
      {#each tokens as tok, j (j)}
        {@const show = j < tc}
        <tr class:cur={j === cur} data-testid="gr-row" data-j={j + 1}>
          <th scope="row"><span class="tn">{j + 1}</span> <b>{tok}</b></th>
          <td class="v" style={show ? `--m:${shade(r.r[j])}` : ''} data-testid="gr-r">{show ? f2(r.r[j]) : '·'}</td>
          <td class="v" style={show ? `--m:${shade(r.z[j])}` : ''} data-testid="gr-z">{show ? f2(r.z[j]) : '·'}</td>
          <td class="v" class:neg={show && r.n[j] < 0} style={show ? `--m:${shade(r.n[j])}` : ''} data-testid="gr-n">{show ? f2(r.n[j]) : '·'}</td>
          <td class="v cc" class:neg={show && r.h[j] < 0} style={show ? `--m:${shade(r.h[j])}` : ''} data-testid="gr-h">{show ? f2(r.h[j]) : '·'}</td>
          <td class="gr" data-testid="gr-grad">{done ? f3(r.grad[j]) : '·'}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="rlegend">Blue is positive, pink negative, darker is larger. The orange column appears at the end: how much of a change in h<sub>t</sub> reaches h<sub>{T}</sub> through the later steps, with the gates held fixed (exact for this cell). A held z applies from step 2 on, a held r at every step.</p>

  <div class="rpanel" data-testid="gr-panel" aria-live="polite">
    {#if tc === 0}
      <p><b>Before step 1.</b> The state is 0. Press <b>Step</b> to read the first token.</p>
    {:else}
      {@const hp = tc > 1 ? r.h[cur - 1] : 0}
      <p><b>Step {tc}, token “{tokens[cur]}”.</b> The candidate is n = tanh(3·s + r · h<sub>{tc - 1}</sub>) = tanh({f2(r.a[cur])}) = <b class="blue" data-testid="gr-nnow">{f2(r.n[cur])}</b>, where s is the sign of the token (+1 for A, −1 for B, 0 otherwise).</p>
      <p>The new state is h<sub>{tc}</sub> = (1 − z) · n + z · h<sub>{tc - 1}</sub> = {f2(1 - r.z[cur])} × {f2(r.n[cur])} + {f2(r.z[cur])} × {f2(hp)} = <b class="blue" data-testid="gr-hnow">{f2(r.h[cur])}</b>.</p>
      {#if tc === T}
        <p data-testid="gr-final"><b>At “?”</b> the readout is y = {READ_SCALE} · h = <b class="blue">{f2(r.y)}</b>: {verdictText}.</p>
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
