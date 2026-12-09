<script lang="ts">
  // P7.3 signature widget: the whole computation of one attention layer, one matrix at a time, with every shape shown.
  // X (tokens as rows) -> Q, K, V -> scores R = Q K^T -> S = R / sqrt(d_k) -> A (softmax of each row) -> Z = A V.
  // The student picks a query token, picks a key (in the scores step) and edits the 12 numbers of W_Q, W_K, W_V.
  // The matrices W are invented for the lesson (nothing is trained); everything else is computed here.
  import { QKV_PRESETS, DEFAULT_W, STEPS, xOf, qkv, type Mat } from './qkvStepFns';
  import { fmt } from '../kit/math';

  let pi = $state(0);
  let step = $state(0);
  let sel = $state(1); // the query token (a row)
  let selJ = $state(1); // the key token (a column), used in the scores step
  let wsel = $state(0); // selected entry of W: 0..11 = matrix (Q, K, V) x row x column
  let W = $state({ Q: DEFAULT_W.Q.map((r) => [...r]), K: DEFAULT_W.K.map((r) => [...r]), V: DEFAULT_W.V.map((r) => [...r]) });

  let tokBtns: HTMLButtonElement[] = $state([]);
  let stepBtns: HTMLButtonElement[] = $state([]);
  let wBtns: HTMLButtonElement[] = $state([]);

  const words = $derived(QKV_PRESETS[pi].words);
  const T = $derived(words.length);
  const res = $derived(qkv(xOf(words), W));
  const dk = $derived(res.dk);
  const MATS = ['Q', 'K', 'V'] as const;
  const wm = $derived(Math.floor(wsel / 4));
  const wr = $derived(Math.floor((wsel % 4) / 2));
  const wc = $derived(wsel % 2);
  const wval = $derived(W[MATS[wm]][wr][wc]);
  const changed = $derived(MATS.some((m) => W[m].some((row, r) => row.some((v, c) => v !== DEFAULT_W[m][r][c]))));

  const sub = (a: number[]) => `(${a.map((v) => fmt(v, 2)).join(', ')})`;
  const p = (v: number) => (v < 0 ? `(${fmt(v, 2)})` : fmt(v, 2));
  /** the arithmetic of one row times a matrix: (a, b) W = (a*w00 + b*w10, a*w01 + b*w11) */
  const rowTimes = (x: number[], M: Mat) => `(${M[0].map((_, c) => x.map((v, k) => `${p(v)}·${p(M[k][c])}`).join(' + ')).join(',  ')})`;

  function setW(delta: number) {
    const m = MATS[wm];
    const next = Math.min(3, Math.max(-3, Math.round((W[m][wr][wc] + delta) * 2) / 2));
    W[m][wr][wc] = next;
  }
  function resetW() {
    W = { Q: DEFAULT_W.Q.map((r) => [...r]), K: DEFAULT_W.K.map((r) => [...r]), V: DEFAULT_W.V.map((r) => [...r]) };
  }
  function choosePreset(k: number) {
    pi = k;
    sel = 1;
    selJ = 1;
  }
  function onTokKey(e: KeyboardEvent) {
    const at = tokBtns.indexOf(e.target as HTMLButtonElement);
    const from = at >= 0 ? at : sel;
    let to = from;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(T - 1, from + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, from - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = T - 1;
    else return;
    e.preventDefault();
    sel = to;
    tokBtns[to]?.focus();
  }
  function onStepKey(e: KeyboardEvent) {
    const at = stepBtns.indexOf(e.target as HTMLButtonElement);
    const from = at >= 0 ? at : step;
    let to = from;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(STEPS.length - 1, from + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, from - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = STEPS.length - 1;
    else return;
    e.preventDefault();
    step = to;
    stepBtns[to]?.focus();
  }
  function onWKey(e: KeyboardEvent) {
    const at = wBtns.indexOf(e.target as HTMLButtonElement);
    const from = at >= 0 ? at : wsel;
    let to = from;
    if (e.key === 'ArrowRight') to = Math.min(11, from + 1);
    else if (e.key === 'ArrowLeft') to = Math.max(0, from - 1);
    else if (e.key === 'ArrowDown') to = Math.min(11, from + 2);
    else if (e.key === 'ArrowUp') to = Math.max(0, from - 2);
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); wsel = from; setW(0.5); return; }
    else if (e.key === '-') { e.preventDefault(); wsel = from; setW(-0.5); return; }
    else return;
    e.preventDefault();
    wsel = to;
    wBtns[to]?.focus();
  }
  function onJKey(e: KeyboardEvent, id: string) {
    let to = selJ;
    if (e.key === 'ArrowRight') to = Math.min(T - 1, selJ + 1);
    else if (e.key === 'ArrowLeft') to = Math.max(0, selJ - 1);
    else return;
    e.preventDefault();
    selJ = to;
    (e.currentTarget as HTMLElement).parentElement?.querySelector<HTMLButtonElement>(`[data-j="${to}"]`)?.focus();
    void id;
  }

  const aria = (h: string) => h.replace(/<[^>]+>/g, '');
  const heat = (v: number) => `background-color: color-mix(in srgb, var(--c-value) ${Math.round(Math.min(1, Math.max(0, v)) * 55)}%, transparent)`;
  const rowSum = (r: number[]) => r.reduce((a, b) => a + b, 0);
  const topOf = (r: number[]) => r.reduce((b, v, j) => (v > r[b] ? j : b), 0);
  const stepNote = [
    'X has one row per token (the vectors of P7.2). The three matrices W above are what a trained model would have learned; here they are made up.',
    'Every token vector is multiplied by each of the three matrices. The same token now has three different vectors.',
    'Each query (a row) is compared with the key of every token (a column), one dot product per pair (QKᵀ), then divided by √d<sub>k</sub> to give U.',
    'Each row of U becomes weights that are positive and add up to 1.',
    'Each row of weights takes a weighted average of the rows of V. That is the new vector of the token.',
  ];
</script>

{#snippet mat(id: string, name: string, shape: string, M: Mat, rowLab: string[] | null, colLab: string[] | null, hlRow: number, isHeat: boolean)}
  <div class="qs-mat" data-testid={`qs-mat-${id}`}>
    <div class="qs-cap"><b>{@html name}</b> <span>{@html shape}</span></div>
    <div class="qs-grid" style={`grid-template-columns: ${rowLab ? '3.1rem ' : ''}repeat(${M[0].length}, 3.1rem)`} role="table" aria-label={`${aria(name)}, shape ${aria(shape)}`}>
      {#if colLab}
        {#if rowLab}<span class="qs-corner"></span>{/if}
        {#each colLab as c, j (j)}<span class="qs-colh" class:on={j === selJ && step === 2}>{c}</span>{/each}
      {/if}
      {#each M as row, i (i)}
        {#if rowLab}<span class="qs-rowh" class:on={i === hlRow}>{rowLab[i]}</span>{/if}
        {#each row as v, j (j)}
          <span class="qs-cell" class:on={i === hlRow} data-testid={`qs-${id}-${i}-${j}`} style={isHeat ? heat(v) : ''}>{fmt(v, 2)}</span>
        {/each}
      {/each}
    </div>
  </div>
{/snippet}

<div class="widget qs" data-testid="qs-root" data-preset={QKV_PRESETS[pi].id} data-step={step} data-sel={sel} data-selj={selJ} data-wsel={wsel}
  data-a={res.A[sel].map((v) => v.toFixed(3)).join(',')} data-z={res.Z[sel].map((v) => v.toFixed(3)).join(',')}>
  <div class="widget-row" role="group" aria-label="Choose a phrase">
    {#each QKV_PRESETS as pr, k (pr.id)}
      <button type="button" class="btn btn-small" data-testid={`qs-preset-${pr.id}`} aria-pressed={pi === k} onclick={() => choosePreset(k)}>{pr.label}</button>
    {/each}
  </div>

  <p class="qs-title">The three learned matrices <span class="qs-sub">(made up here). Tap a number, then − or +.</span></p>
  <div class="qs-ws" role="group" aria-label="Numbers of the matrices W_Q, W_K and W_V" onkeydown={onWKey}>
    {#each MATS as m, mi (m)}
      <div class="qs-w">
        <div class="qs-cap"><b>W<sub>{m}</sub></b> <span>(d<sub>model</sub>, d<sub>{m === 'V' ? 'v' : 'k'}</sub>)</span></div>
        <div class="qs-wgrid">
          {#each W[m] as row, r (r)}
            {#each row as v, c (c)}
              <button type="button" class="qs-wb" class:edited={v !== DEFAULT_W[m][r][c]} aria-pressed={wsel === mi * 4 + r * 2 + c}
                data-testid={`qs-w-${m}-${r}-${c}`} bind:this={wBtns[mi * 4 + r * 2 + c]}
                aria-label={`W ${m}, row ${r + 1}, column ${c + 1}, value ${fmt(v, 2)}`} onclick={() => { wsel = mi * 4 + r * 2 + c; }}>{fmt(v, 2)}</button>
            {/each}
          {/each}
        </div>
      </div>
    {/each}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="qs-minus" aria-label="Decrease the selected number by 0.5" onclick={() => setW(-0.5)}>− 0.5</button>
    <button type="button" class="btn btn-small" data-testid="qs-plus" aria-label="Increase the selected number by 0.5" onclick={() => setW(0.5)}>+ 0.5</button>
    <span class="qs-selinfo" data-testid="qs-selinfo">W<sub>{MATS[wm]}</sub>[{wr + 1}, {wc + 1}] = <b>{fmt(wval, 2)}</b></span>
    <button type="button" class="btn btn-small" data-testid="qs-reset" onclick={resetW} aria-disabled={!changed}>Reset W</button>
  </div>

  <p class="qs-title">Query token <span class="qs-sub">(the row that is followed through every step)</span></p>
  <div class="qs-toks" role="group" aria-label="Choose the query token" style={`grid-template-columns: repeat(${T}, 1fr)`} onkeydown={onTokKey}>
    {#each words as w, i (i)}
      <button type="button" class="qs-tok" class:on={i === sel} aria-pressed={i === sel} data-testid={`qs-tok-${i}`} bind:this={tokBtns[i]} onclick={() => { sel = i; }}>{w}</button>
    {/each}
  </div>

  <div role="group" aria-label="Steps" onkeydown={onStepKey}>
    <div class="qs-steps">
      {#each STEPS as s, k (s.id)}
        <button type="button" class="qs-step" class:on={k === step} aria-pressed={k === step} aria-label={`Step ${k + 1}, ${s.label}`} data-testid={`qs-step-${k}`} bind:this={stepBtns[k]} onclick={() => { step = k; }}>{k + 1}<span class="qs-steplab"> {s.label}</span></button>
      {/each}
    </div>
    <div class="qs-nav">
      <button type="button" class="btn btn-small" data-testid="qs-back" aria-disabled={step === 0} onclick={() => { if (step > 0) step -= 1; }}>← Back</button>
      <button type="button" class="btn btn-small" data-testid="qs-next" aria-disabled={step === STEPS.length - 1} onclick={() => { if (step < STEPS.length - 1) step += 1; }}>Next →</button>
    </div>
  </div>
  <p class="qs-note" data-testid="qs-note" aria-live="polite"><b>Step {step + 1}, {STEPS[step].label}.</b> {@html stepNote[step]}</p>

  <div class="qs-panel" data-testid="qs-panel">
    {#if step === 0}
      <div class="qs-mats">
        {@render mat('X', 'X', `(T, d<sub>model</sub>) = (${T}, 2)`, res.X, words, null, sel, false)}
      </div>
      <p class="qs-detail">The row of “{words[sel]}” is x = {sub(res.X[sel])}. Every row is a token; every column is one of the d<sub>model</sub> numbers of its vector.</p>
    {:else if step === 1}
      <div class="qs-mats">
        {@render mat('X', 'X', `(${T}, 2)`, res.X, words, null, sel, false)}
        {@render mat('Q', 'Q = X W<sub>Q</sub>', `(${T}, ${dk})`, res.Q, words, null, sel, false)}
        {@render mat('K', 'K = X W<sub>K</sub>', `(${T}, ${dk})`, res.K, words, null, sel, false)}
        {@render mat('V', 'V = X W<sub>V</sub>', `(${T}, ${res.V[0].length})`, res.V, words, null, sel, false)}
      </div>
      <ul class="qs-detail list" data-testid="qs-detail">
        <li><b>query</b> of “{words[sel]}”: x W<sub>Q</sub> = {rowTimes(res.X[sel], W.Q)} = <b>{sub(res.Q[sel])}</b></li>
        <li><b>key</b>: x W<sub>K</sub> = {rowTimes(res.X[sel], W.K)} = <b>{sub(res.K[sel])}</b></li>
        <li><b>value</b>: x W<sub>V</sub> = {rowTimes(res.X[sel], W.V)} = <b>{sub(res.V[sel])}</b></li>
      </ul>
    {:else if step === 2}
      <div class="qs-mats">
        {@render mat('Q', 'Q', `(${T}, ${dk})`, res.Q, words, null, sel, false)}
        {@render mat('K', 'K', `(${T}, ${dk})`, res.K, words, null, -1, false)}
      </div>
      <div class="qs-mats">
        <div class="qs-mat" data-testid="qs-mat-R">
          <div class="qs-cap"><b>Q K<sup>⊤</sup></b> <span>({T}, {T})</span></div>
          <div class="qs-grid" style={`grid-template-columns: 3.1rem repeat(${T}, 3.1rem)`} role="table" aria-label={`QK transpose, shape ${T} by ${T}. Rows are query tokens, columns are key tokens.`}>
            <span class="qs-corner"></span>
            {#each words as c, j (j)}<span class="qs-colh" class:on={j === selJ}>{c}</span>{/each}
            {#each res.R as row, i (i)}
              <span class="qs-rowh" class:on={i === sel}>{words[i]}</span>
              {#each row as v, j (j)}
                <span class="qs-cell" class:on={i === sel} class:pick={i === sel && j === selJ} data-testid={`qs-R-${i}-${j}`}>{fmt(v, 2)}</span>
              {/each}
            {/each}
          </div>
        </div>
        {@render mat('S', 'U = QKᵀ / √d<sub>k</sub>', `(${T}, ${T})`, res.S, words, words, sel, false)}
      </div>
      <div class="qs-keys" role="group" aria-label="Choose the key token to expand">
        <span class="qs-sub">Key to expand:</span>
        {#each words as w, j (j)}
          <button type="button" class="qs-tok small" class:on={j === selJ} aria-pressed={j === selJ} data-j={j} data-testid={`qs-key-${j}`} onclick={() => { selJ = j; }} onkeydown={(e) => onJKey(e, 'k')}>{w}</button>
        {/each}
      </div>
      <ul class="qs-detail list" data-testid="qs-detail">
        <li>(QK<sup>⊤</sup>)[{words[sel]}, {words[selJ]}] = q · k = {sub(res.Q[sel])} · {sub(res.K[selJ])} = <b>{fmt(res.R[sel][selJ], 2)}</b></li>
        <li>U[{words[sel]}, {words[selJ]}] = {fmt(res.R[sel][selJ], 2)} / √{dk} = <b>{fmt(res.S[sel][selJ], 2)}</b></li>
        {#if selJ !== sel}
          <li>The same pair the other way round: (QK<sup>⊤</sup>)[{words[selJ]}, {words[sel]}] = <b>{fmt(res.R[selJ][sel], 2)}</b>. {res.R[selJ][sel] === res.R[sel][selJ] ? 'Equal here.' : 'Different: the score is not symmetric.'}</li>
        {/if}
      </ul>
    {:else if step === 3}
      <div class="qs-mats">
        {@render mat('S', 'U', `(${T}, ${T})`, res.S, words, words, sel, false)}
        <div class="qs-mat" data-testid="qs-mat-A">
          <div class="qs-cap"><b>A = softmax(U)</b> <span>({T}, {T})</span></div>
          <div class="qs-grid" style={`grid-template-columns: 3.1rem repeat(${T}, 3.1rem) 3.1rem`} role="table" aria-label={`A, shape ${T} by ${T}. Each row adds up to 1.`}>
            <span class="qs-corner"></span>
            {#each words as c, j (j)}<span class="qs-colh">{c}</span>{/each}
            <span class="qs-colh sum">row sum</span>
            {#each res.A as row, i (i)}
              <span class="qs-rowh" class:on={i === sel}>{words[i]}</span>
              {#each row as v, j (j)}
                <span class="qs-cell" class:on={i === sel} data-testid={`qs-A-${i}-${j}`} style={heat(v)}>{fmt(v, 2)}</span>
              {/each}
              <span class="qs-cell sum" class:on={i === sel} data-testid={`qs-sum-${i}`}>{fmt(rowSum(row), 2)}</span>
            {/each}
          </div>
        </div>
      </div>
      <ul class="qs-detail list" data-testid="qs-detail">
        <li>Row “{words[sel]}”: weights = softmax of {sub(res.S[sel])} = <b>{sub(res.A[sel])}</b>. The largest is on “{words[topOf(res.A[sel])]}”.</li>
        <li>With the raw vectors of P7.2 the same row would be {sub(res.raw[sel])}, with the largest on “{words[topOf(res.raw[sel])]}”.</li>
      </ul>
    {:else}
      <div class="qs-mats">
        {@render mat('A', 'A', `(${T}, ${T})`, res.A, words, words, sel, true)}
        {@render mat('V', 'V', `(${T}, ${res.V[0].length})`, res.V, words, null, sel, false)}
        {@render mat('Z', 'Z = A V', `(${T}, ${res.V[0].length})`, res.Z, words, null, sel, false)}
      </div>
      <ul class="qs-detail list" data-testid="qs-detail">
        <li>z of “{words[sel]}” = {res.A[sel].map((a, j) => `${fmt(a, 2)}·${sub(res.V[j])}`).join(' + ')} = <b>{sub(res.Z[sel])}</b></li>
        <li>Its input vector was x = {sub(res.X[sel])}. Each row of Z is a weighted average of the rows of V.</li>
      </ul>
    {/if}
  </div>
</div>

<style>
  .qs { max-width: 32rem; margin-inline: auto; }
  .qs button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .qs-title { margin: 0.7rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .qs-sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .qs-ws { display: flex; flex-wrap: wrap; gap: 0.6rem 0.8rem; }
  .qs-cap { font-size: 0.78rem; margin-bottom: 0.15rem; }
  .qs-cap span { color: var(--text-muted); font-family: var(--font-mono); font-size: 0.72rem; }
  .qs-wgrid { display: grid; grid-template-columns: repeat(2, 2.9rem); gap: 2px; }
  .qs-wb { min-height: 44px; min-width: 0; padding: 0; font: 600 0.85rem var(--font-mono); font-variant-numeric: tabular-nums; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .qs-wb[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .qs-wb.edited { border-style: dashed; border-color: var(--c-second); border-width: 2px; }
  .qs-wb.edited[aria-pressed='true'] { border-color: var(--c-value); }
  .qs-selinfo { font-size: 0.85rem; font-family: var(--font-mono); }
  .qs-toks { display: grid; gap: 2px; }
  .qs-tok { min-height: 44px; min-width: 0; padding: 0.2rem 0; font: 600 0.85rem var(--font-mono); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; overflow: hidden; }
  .qs-tok.small { min-height: 36px; padding: 0.2rem 0.7rem; }
  .qs-tok.on { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .qs-keys { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; margin-top: 0.6rem; }
  .qs-steps { display: grid; grid-template-columns: repeat(5, 1fr); gap: 2px; margin-top: 0.8rem; }
  .qs-nav { display: flex; gap: 0.5rem; margin-top: 0.4rem; }
  .qs-step { min-height: 44px; min-width: 0; padding: 0 0.1rem; font: 600 0.82rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; }
  .qs-step.on { background: var(--c-value); border-color: var(--c-value); color: var(--bg); }
  .qs-steplab { display: none; margin-left: 0.25em; }
  .qs :global(.btn[aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
  .qs-note { margin: 0.6rem 0 0; font-size: 0.88rem; }
  .qs-panel { margin-top: 0.6rem; padding: 0.6rem 0.5rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .qs-mats { display: flex; flex-wrap: wrap; gap: 0.7rem 1rem; align-items: flex-start; margin-bottom: 0.6rem; }
  .qs-grid { display: grid; gap: 2px; font-family: var(--font-mono); font-size: 0.8rem; }
  .qs-cell { padding: 0.35rem 0.1rem; text-align: center; border: 1px solid var(--c-grid); border-radius: 3px; font-variant-numeric: tabular-nums; color: var(--text); }
  .qs-cell.on { border-color: var(--c-value); font-weight: 700; box-shadow: inset 0 0 0 1px var(--c-value); }
  .qs-cell.pick { outline: 2px solid var(--c-second); outline-offset: 1px; }
  .qs-cell.sum { border-style: dashed; color: var(--text-muted); }
  .qs-rowh, .qs-colh { font-size: 0.72rem; color: var(--text-muted); display: flex; align-items: center; justify-content: center; overflow: hidden; }
  .qs-rowh { justify-content: flex-end; padding-right: 0.25rem; }
  .qs-rowh.on, .qs-colh.on { color: var(--c-value); font-weight: 800; }
  .qs-colh.sum { font-size: 0.64rem; }
  .qs-detail { margin: 0.4rem 0 0; font-size: 0.84rem; overflow-wrap: anywhere; }
  .qs-detail.list { padding-left: 1.1rem; display: grid; gap: 0.3rem; }
  @media (min-width: 30rem) { .qs-steplab { display: inline; } }
  :global(html[data-lite='true']) .qs * { transition: none; animation: none; }
</style>
