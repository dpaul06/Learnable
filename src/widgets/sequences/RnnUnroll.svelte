<script lang="ts">
  // P6.5 signature widget: a recurrent cell unrolled across a sequence.
  // task "words": hand-set weights, 3 hidden units that can be read off (negation seen, article now, article just before).
  // task "parity": 8 hidden units with weights trained by PyTorch to report the parity of the bits read so far.
  // Step, play or drag t: the grid shows every h_t as one column; the panel shows the arithmetic of one chosen unit.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import {
    forward, wordWeights, wordVec, SENTENCES, WORD_DEFAULT_LOOP, WORD_UNITS, WORD_OUTS, WORD_X,
    PARITY, PARITY_OUTS, PARITY_X, parityVec, PARITY_PRESETS, PARITY_MAX, sgn, type RnnWeights,
  } from './rnnFns';

  let { task = 'words' }: { task?: 'words' | 'parity' } = $props();

  const isWords = task === 'words';
  let sentIdx = $state(0);
  let bits = $state<string[]>(['1', '0', '1', '1']);
  let loop = $state(WORD_DEFAULT_LOOP);
  let t = $state(0);
  let unit = $state(0);
  let playing = $state(false);
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let stepBtn: HTMLButtonElement | undefined = $state();

  const tokens = $derived(isWords ? SENTENCES[sentIdx] : bits);
  const T = $derived(tokens.length);
  const W: RnnWeights = $derived(isWords ? wordWeights(loop) : PARITY);
  const X = $derived(tokens.map((tok) => (isWords ? wordVec(tok) : parityVec(tok))));
  const run = $derived(forward(W, X));
  const nh = $derived(W.bh.length);
  const outNames = isWords ? WORD_OUTS : PARITY_OUTS;
  const xNames = isWords ? WORD_X : PARITY_X;
  const tc = $derived(Math.min(t, T));
  const hNow = $derived(run.h[tc]);
  const yNow = $derived(tc > 0 ? run.y[tc - 1] : null);
  const unitSafe = $derived(Math.min(unit, nh - 1));

  const f1 = (v: number) => sgn(v, 1);
  const f2 = (v: number) => sgn(v, 2);
  const f3 = (v: number) => sgn(v, 3);
  const sub = (i: number) => String(i + 1).replace(/\d/g, (d) => '₀₁₂₃₄₅₆₇₈₉'[+d]);
  const heat = (v: number) => `${Math.round(Math.min(1, Math.abs(v)) * 60)}%`;
  const vecText = (v: number[], dec = false) => '(' + v.map((z) => (!dec && Number.isInteger(z) ? String(z) : f2(z))).join(', ') + ')';

  function stop() { playing = false; if (timer) { clearInterval(timer); timer = undefined; } }
  function reset() { stop(); t = 0; }
  function back() { stop(); if (t > 0) t -= 1; }
  function next() { stop(); if (t < T) t += 1; }
  function setT(v: number) { stop(); t = Math.round(v); }
  function play() {
    if (playing) { stop(); return; }
    if (t >= T) t = 0;
    playing = true;
    timer = setInterval(() => {
      if (t < T) t += 1;
      if (t >= T) stop();
    }, 850);
  }
  function show(newT: number) { stop(); t = lite ? newT : 0; }
  function pickSentence(i: number) { sentIdx = i; show(SENTENCES[i].length); }
  function addBit(b: string) { if (bits.length < PARITY_MAX) { stop(); bits = [...bits, b]; t = bits.length; } stepBtn?.focus(); }
  function undo() { if (bits.length > 1) { stop(); bits = bits.slice(0, -1); t = Math.min(t, bits.length); } }
  function preset(s: string) { bits = s.split(''); show(bits.length); }
  function setLoop(v: number) { loop = v; }

  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) { stop(); t = T; } };
    lite = document.documentElement.dataset.lite === 'true';
    if (lite) t = T;
    window.addEventListener('lml-lite-change', sync);
    return () => { stop(); window.removeEventListener('lml-lite-change', sync); };
  });

  const yesText = (v: number) => (v > 0 ? 'yes' : 'no');
</script>

<div class="widget rn" data-testid="rn-root" data-task={task} data-t={tc} data-n={T} data-loop={loop} data-unit={unitSafe} data-h={JSON.stringify(hNow)} data-y={JSON.stringify(yNow)} data-tokens={tokens.join(' ')} data-lite={lite}>
  {#if isWords}
    <div class="widget-row" role="group" aria-label="Sentence to read">
      {#each SENTENCES as s, i (i)}
        <button type="button" class="btn btn-small" class:active={sentIdx === i} aria-pressed={sentIdx === i} data-testid={`rn-s-${i}`} onclick={() => pickSentence(i)}>Sentence {i + 1}</button>
      {/each}
    </div>
  {:else}
    <div class="widget-row" role="group" aria-label="Bits to read">
      <button type="button" class="btn btn-small" data-testid="rn-add0" disabled={bits.length >= PARITY_MAX} onclick={() => addBit('0')}>Add 0</button>
      <button type="button" class="btn btn-small" data-testid="rn-add1" disabled={bits.length >= PARITY_MAX} onclick={() => addBit('1')}>Add 1</button>
      <button type="button" class="btn btn-small" data-testid="rn-undo" disabled={bits.length <= 1} onclick={undo}>Undo</button>
      {#each PARITY_PRESETS as p, i (i)}
        <button type="button" class="btn btn-small" data-testid={`rn-p-${i}`} onclick={() => preset(p)}>{p}</button>
      {/each}
    </div>
  {/if}

  <div class="widget-row" role="group" aria-label="Playback">
    <button type="button" class="btn btn-small" data-testid="rn-reset" onclick={reset}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="rn-back" onclick={back}>◀ Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="rn-step" bind:this={stepBtn} onclick={next}>Step ▶</button>
    {#if !lite}
      <button type="button" class="btn btn-small" data-testid="rn-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
  </div>
  <Slider label="Time step t" value={tc} min={0} max={T} step={1} digits={0} format={(v) => `${Math.round(v)} of ${T}`} oninput={setT} />

  <table class="rgrid" data-testid="rn-grid" aria-label="Hidden state at every time step. Each column is one step; each row is one hidden unit.">
    <thead>
      <tr>
        <th scope="col" class="corner">t</th>
        {#each [0, ...tokens.map((_, i) => i + 1)] as j (j)}
          <th scope="col" class:cur={j === tc}>
            <button type="button" class="rcol" class:cur={j === tc} aria-pressed={j === tc} aria-label={j === 0 ? 'Time step 0, before any token' : `Time step ${j}, token ${tokens[j - 1]}`} data-testid="rn-col" data-j={j} onclick={() => { stop(); t = j; }}>
              <span class="tn">{j}</span><span class="tk">{j === 0 ? 'start' : tokens[j - 1]}</span>
            </button>
          </th>
        {/each}
      </tr>
    </thead>
    <tbody>
      {#each hNow as _, i (i)}
        <tr class:sel={i === unitSafe}>
          <th scope="row"><button type="button" class="rowb" aria-pressed={i === unitSafe} aria-label={`Show the arithmetic of hidden unit ${i + 1}${isWords ? `, ${WORD_UNITS[i]}` : ''}`} data-testid="rn-row" onclick={() => (unit = i)}>h{sub(i)}</button></th>
          {#each run.h as hv, j (j)}
            <td class:cur={j === tc} class:off={j > tc} data-testid="rn-cell" data-i={i} data-j={j} data-v={j > tc ? '' : hv[i]} style={j <= tc ? `--m:${heat(hv[i])}` : ''} class:neg={hv[i] < 0}>{j > tc ? '·' : f1(hv[i])}</td>
          {/each}
        </tr>
      {/each}
      {#each outNames as _, k (k)}
        <tr class="outrow">
          <th scope="row"><span class="rowb">y{outNames.length > 1 ? sub(k) : ''}</span></th>
          {#each run.h as _h, j (j)}
            <td class:cur={j === tc} class:off={j > tc || j === 0} data-testid="rn-ycell" data-k={k} data-j={j}>{#if j > tc || j === 0}·{:else}{run.y[j - 1][k] > 0 ? '●' : '○'}{/if}</td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="rlegend">Blue is positive, pink negative, darker is larger (one decimal). y rows: ● yes (score above 0), ○ no. {#if isWords}Units: <b>h₁</b> {WORD_UNITS[0]}; <b>h₂</b> {WORD_UNITS[1]}; <b>h₃</b> {WORD_UNITS[2]}. Output y₁: {outNames[0]} y₂: {outNames[1]}{:else}The output y asks: {outNames[0]}{/if}</p>

  <div class="rpanel" data-testid="rn-panel" aria-live="polite">
    {#if tc === 0}
      <p><b>t = 0.</b> Nothing has been read, so the state is h<sub>0</sub>: every unit is 0. Press <b>Step</b> to read the first token.</p>
    {:else}
      <p class="rhead"><b>t = {tc}</b>, token <b>“{tokens[tc - 1]}”</b>. The input is <b>x</b> = {vecText(X[tc - 1])}{isWords ? ` (${xNames.join(', ')})` : ''}.</p>
      <p class="runit">Unit <b>h{sub(unitSafe)}</b>{isWords ? ` (${WORD_UNITS[unitSafe]})` : ''} (change it with the row labels):</p>
      <dl class="rcalc" data-testid="rn-calc">
        <dt>W<sub>xh</sub> x</dt><dd data-testid="rn-wx">{f3(run.wx[tc - 1][unitSafe])}</dd>
        <dt>W<sub>hh</sub> h<sub>t−1</sub></dt><dd data-testid="rn-wh">{f3(run.wh[tc - 1][unitSafe])}</dd>
        <dt>b<sub>h</sub></dt><dd>{f3(W.bh[unitSafe])}</dd>
        <dt>sum a</dt><dd data-testid="rn-a">{f3(run.a[tc - 1][unitSafe])}</dd>
        <dt>h<sub>t</sub> = tanh(a)</dt><dd class="hv" data-testid="rn-hval">{f3(run.h[tc][unitSafe])}</dd>
      </dl>
      <p class="rout" data-testid="rn-out">Output <b>y</b> = {vecText(run.y[tc - 1], true)}: {outNames.map((n, k) => `${n} ${yesText(run.y[tc - 1][k])}`).join('; ')}.</p>
    {/if}
  </div>

  <div class="rwbox" data-testid="rn-weights">
    <p class="rwt"><b>Weights used at every step</b> (the same numbers at step 1 and at step {T}){#if !isWords}: {nh} × {W.Wxh[0].length} for W<sub>xh</sub>, {nh} × {nh} for W<sub>hh</sub>, {nh} for b<sub>h</sub>, {W.Why.length} × {nh} for W<sub>hy</sub> and {W.by.length} for b<sub>y</sub>, {nh * W.Wxh[0].length + nh * nh + nh + W.Why.length * nh + W.by.length} numbers in all.{/if}</p>
    {#if isWords}
      <div class="rmats">
        <div>
          <span class="rml">W<sub>xh</sub></span>
          <table class="rmat">
            <tbody>
              {#each W.Wxh as row, i (i)}
                <tr class:sel={i === unitSafe}>{#each row as v, c (c)}<td>{f1(v)}</td>{/each}</tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div>
          <span class="rml">W<sub>hh</sub></span>
          <table class="rmat">
            <tbody>
              {#each W.Whh as row, i (i)}
                <tr class:sel={i === unitSafe}>{#each row as v, c (c)}<td class:chg={i === 0 && c === 0 && loop !== WORD_DEFAULT_LOOP}>{f1(v)}</td>{/each}</tr>
              {/each}
            </tbody>
          </table>
        </div>
        <div>
          <span class="rml">W<sub>hy</sub></span>
          <table class="rmat">
            <tbody>
              {#each W.Why as row, i (i)}
                <tr>{#each row as v, c (c)}<td>{f1(v)}</td>{/each}</tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
      <p class="rwn">Biases: b<sub>h</sub> = 0, b<sub>y</sub> = (−2, −2). The highlighted row is the chosen unit; h₁ listens to itself, h₃ to h₂.</p>
      <Slider label="Self-loop of h₁ (its weight to itself)" value={loop} min={0} max={4} step={0.5} digits={1} oninput={setLoop} />
      
    {/if}
  </div>
  {#if lite}<p class="widget-hint">Lite Mode is on, so the whole unrolled grid is shown at once.</p>{/if}
</div>

<style>
  .rn .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .rn .btn:focus-visible, .rn button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .rn table.rgrid { display: table; overflow: visible; width: 100%; table-layout: fixed; border-collapse: collapse; margin: 0.5rem 0 0.25rem; font-family: var(--font-mono); font-size: 0.62rem; }
  .rgrid th:first-child, .rgrid td:first-child { width: 1.9rem; }
  .rgrid th, .rgrid td { padding: 0; text-align: center; border: 1px solid var(--border); min-width: 0; }
  .rgrid td { height: 1.45rem; font-variant-numeric: tabular-nums; background: color-mix(in srgb, var(--c-value) var(--m, 0%), transparent); overflow: hidden; }
  .rgrid td.neg { background: color-mix(in srgb, var(--c-second) var(--m, 0%), transparent); }
  .rgrid td.off { color: var(--text-muted); background: transparent; }
  .rgrid td.cur, .rgrid th.cur { box-shadow: inset 0 0 0 2px var(--accent); }
  .corner { font-size: 0.62rem; color: var(--text-muted); font-weight: 500; }
  .rcol { display: grid; width: 100%; min-height: 2.6rem; padding: 0; font: inherit; color: var(--text); background: transparent; border: 0; cursor: pointer; line-height: 1.15; place-content: center; }
  .rcol .tn { color: var(--text-muted); }
  .rcol .tk { font-weight: 700; overflow: hidden; text-overflow: clip; white-space: nowrap; }
  .rcol.cur { background: var(--accent-soft); }
  .rowb { display: block; width: 100%; min-height: 1.45rem; padding: 0; font: inherit; font-weight: 700; color: var(--text); background: transparent; border: 0; cursor: pointer; }
  tr.sel .rowb { background: var(--accent-soft); }
  .outrow td { font-size: 0.8rem; }
  .rlegend, .rwn, .rwt, .rout, .rhead, .runit, .rpanel p { margin: 0.4rem 0; font-size: 0.85rem; overflow-wrap: anywhere; }
  .rlegend { color: var(--text-muted); font-size: 0.8rem; }
  .rpanel { padding: 0.35rem 0.6rem; border: 1px solid var(--border); border-radius: 8px; margin-top: 0.5rem; }
  .rcalc { display: grid; grid-template-columns: 1fr auto; gap: 0.15rem 0.75rem; margin: 0.3rem 0; max-width: 17rem; font-size: 0.88rem; }
  .rcalc dt { margin: 0; }
  .rcalc dd { margin: 0; text-align: right; font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
  .rcalc .hv { font-weight: 700; color: var(--c-value); border-top: 1px solid var(--border); }
  .rwbox { margin-top: 0.5rem; padding: 0.35rem 0.6rem; border: 1px dashed var(--border); border-radius: 8px; }
  .rmats { display: flex; flex-wrap: wrap; gap: 0.75rem 1rem; align-items: flex-start; }
  .rml { display: block; font-size: 0.8rem; font-weight: 600; margin-bottom: 0.15rem; }
  .rmat { border-collapse: collapse; font-family: var(--font-mono); font-size: 0.8rem; }
  .rmat td { padding: 0.1rem 0.4rem; text-align: right; border-left: 2px solid var(--text-muted); border-right: 0; }
  .rmat td ~ td { border-left: 0; }
  .rmat td:last-child { border-right: 2px solid var(--text-muted); }
  .rmat tr.sel td { background: var(--accent-soft); }
  .rmat td.chg { color: var(--c-second); font-weight: 700; text-decoration: underline; }
  :global(html[data-lite='true']) .rn * { transition: none; animation: none; }
</style>
