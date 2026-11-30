<script lang="ts">
  // P1.A3: a sum written with Σ, unrolled into a row of additions, added up one term at a time.
  import Slider from '../kit/Slider.svelte';

  const DATA = [2, 5, 3, 6, 4]; // x₁ … x₅
  const XBAR = DATA.reduce((s, v) => s + v, 0) / DATA.length; // 4
  const SUB = '₀₁₂₃₄₅₆₇₈₉';
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const sub = (n: number) => String(n).split('').map((c) => SUB[+c]).join('');
  const sup = (n: number) => String(n).split('').map((c) => SUP[+c]).join('');
  const minus = (s: string | number) => String(s).replace('-', '−');

  type Expr = { id: string; name: string; data: boolean; formula: string; text: (i: number) => string; val: (i: number) => number };
  const EXPRS: Expr[] = [
    { id: 'i', name: 'i', data: false, formula: 'i', text: (i) => `${i}`, val: (i) => i },
    { id: 'sq', name: 'i²', data: false, formula: 'i²', text: (i) => `${i}²`, val: (i) => i * i },
    { id: 'lin', name: '2i + 1', data: false, formula: '2i + 1', text: (i) => `2·${i} + 1`, val: (i) => 2 * i + 1 },
    { id: 'x', name: 'xᵢ (data)', data: true, formula: 'xᵢ', text: (i) => `x${sub(i)}`, val: (i) => DATA[i - 1] },
    { id: 'dev', name: '(xᵢ − x̄)²', data: true, formula: '(xᵢ − x̄)²', text: (i) => `(${DATA[i - 1]} − ${XBAR})²`, val: (i) => (DATA[i - 1] - XBAR) ** 2 },
  ];

  let exprId = $state('sq');
  let a = $state(1);
  let b = $state(4);
  let step = $state(0);
  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const E = $derived(EXPRS.find((e) => e.id === exprId)!);
  // Data expressions use x₁…x₅, so their index runs 1 to 5; the others allow 0 to 8.
  const minIdx = $derived(E.data ? 1 : 0);
  const maxIdx = $derived(E.data ? DATA.length : 8);
  const lo = $derived(Math.min(Math.max(a, minIdx), maxIdx));
  const hi = $derived(Math.min(b, maxIdx));
  const idx = $derived(Array.from({ length: Math.max(0, hi - lo + 1) }, (_, k) => lo + k));
  const n = $derived(idx.length);
  const vals = $derived(idx.map((i) => E.val(i)));
  const total = $derived(vals.reduce((s, v) => s + v, 0));
  const partial = $derived(vals.slice(0, step).reduce((s, v) => s + v, 0));
  const done = $derived(step >= n);

  function stop() { playing = false; if (timer) clearInterval(timer); timer = undefined; }
  function reset() { stop(); step = 0; }
  function next() { if (step < n) step += 1; else stop(); }
  function back() { stop(); if (step > 0) step -= 1; }
  function play() {
    if (playing) { stop(); return; }
    if (step >= n) step = 0;
    playing = true;
    timer = setInterval(() => { if (step < n) step += 1; if (step >= n) stop(); }, 700);
  }
  function changed() { reset(); }
  function choose(id: string) {
    exprId = id;
    const e = EXPRS.find((x) => x.id === id)!;
    const mn = e.data ? 1 : 0, mx = e.data ? DATA.length : 8;
    // Keep the slider values inside the new range, so the readouts always match the sum shown.
    a = Math.min(Math.max(a, mn), mx);
    b = Math.min(Math.max(b, mn - 1 < 0 ? 0 : mn - 1), mx);
    changed();
  }
  $effect(() => () => { if (timer) clearInterval(timer); });

  const lowerText = $derived(`i = ${lo}`);
  const aloud = $derived(`the sum of ${E.formula}, for i from ${lo} to ${hi}`);
  const running = $derived(step === 0 ? '0 (nothing added yet)' : vals.slice(0, step).map((v) => minus(v)).join(' + ') + ` = ${minus(partial)}`);
</script>

<div class="widget su">
  <p class="widget-title">Unroll a sum, one term at a time</p>
  <div class="row" role="group" aria-label="Choose the expression">
    {#each EXPRS as e}
      <button type="button" class="btn btn-small" aria-pressed={exprId === e.id} onclick={() => choose(e.id)}>{e.name}</button>
    {/each}
  </div>
  {#if E.data}
    <p class="widget-hint">Data: x₁ = 2, x₂ = 5, x₃ = 3, x₄ = 6, x₅ = 4, so x̄ = {XBAR}. Only i = 1 to 5 exist.</p>
  {/if}
  <div class="widget-controls two">
    <Slider label="Lower limit (start i at)" bind:value={a} min={minIdx} max={maxIdx} step={1} digits={0} oninput={changed} />
    <Slider label="Upper limit (stop at)" bind:value={b} min={0} max={maxIdx} step={1} digits={0} oninput={changed} />
  </div>

  <div class="formula" aria-hidden="true">
    <span class="sigma"><span class="lim">{hi}</span><span class="S">Σ</span><span class="lim">{lowerText}</span></span>
    <span class="body">{E.formula}</span>
  </div>
  <p class="read" data-testid="aloud">Read aloud: {aloud}.</p>

  {#if n === 0}
    <p class="empty" data-testid="unrolled">Nothing to add: the upper limit {hi} is below the lower limit {lo}. This is an <strong>empty sum</strong> and it equals 0.</p>
  {:else}
    <p class="small">Unrolled: {n} {n === 1 ? 'term' : 'terms'} ({hi} − {lo} + 1 = {n}).</p>
    <ol class="terms" data-testid="unrolled" aria-label="The terms of the sum">
      {#each idx as i, k}
        <li class="term" class:cur={k === step - 1} class:added={k < step - 1} class:todo={k >= step} aria-current={k === step - 1 ? 'step' : undefined}>
          <span class="ti">i = {i}</span>
          <span class="tv">{E.text(i)}{E.id === 'i' ? '' : ` = ${minus(vals[k])}`}</span>
        </li>
        {#if k < n - 1}<li class="plus" aria-hidden="true">+</li>{/if}
      {/each}
    </ol>
  {/if}

  <div class="row ctl">
    <button type="button" class="btn btn-small" onclick={back} disabled={step === 0}>Back</button>
    <button type="button" class="btn btn-small btn-primary" onclick={next} disabled={n === 0 || done}>Step</button>
    <button type="button" class="btn btn-small" onclick={play} disabled={n === 0}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" onclick={reset}>Reset</button>
  </div>
  <p class="calc" data-testid="running" aria-live="polite">Running total: {running}</p>
  <p class="calc result" data-testid="total" aria-live="polite">{#if done}Σ = {minus(total)}{:else}Σ = ? (finish the steps)  {/if}</p>
</div>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0 0.25rem; }
  .row button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .ctl { margin-top: 0.7rem; }
  .formula { display: flex; align-items: center; justify-content: center; gap: 0.5rem; margin: 0.8rem 0 0.2rem; font-size: 1.15rem; }
  .sigma { display: inline-flex; flex-direction: column; align-items: center; line-height: 1.1; }
  .S { font-size: 2.2rem; line-height: 1; }
  .lim { font-size: 0.8rem; font-family: var(--font-mono); }
  .body { font-family: var(--font-mono); font-weight: 700; color: var(--c-value); }
  .read, .small, .empty { font-size: 0.88rem; margin: 0.3rem 0.25rem; }
  .read { color: var(--text-muted); text-align: center; }
  .terms { list-style: none; display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; padding: 0; margin: 0.4rem 0.25rem; }
  .term { display: flex; flex-direction: column; align-items: center; border: 2px solid var(--border); border-radius: var(--radius); padding: 0.25rem 0.5rem; min-width: 3.2rem; }
  .ti { font-size: 0.7rem; color: var(--text-muted); }
  .tv { font-family: var(--font-mono); font-size: 0.95rem; font-weight: 600; }
  .term.todo { opacity: 0.45; border-style: dashed; }
  .term.added { border-color: var(--c-good); }
  .term.cur { border-color: var(--c-value); background: var(--bg-sunken); }
  .plus { font-weight: 700; }
  .calc { font-size: 0.9rem; margin: 0.4rem 0.25rem 0; font-family: var(--font-mono); overflow-wrap: anywhere; }
  .result { font-weight: 700; color: var(--c-value); }
</style>
