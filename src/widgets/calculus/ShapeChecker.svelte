<script lang="ts">
  // P1.C11: a shape checker for the matrix-calculus cheat sheet. Pick an expression, set small sizes, see the shape of
  // every quantity, the gradient formula with its shape arithmetic, and a live check: the formula against a central
  // difference on the same numbers. A toggle swaps in one common mistake (a missing transpose, a lost factor of 2...).
  import { fmt } from '../kit/math';
  import { EXPRS, makeModel, evaluate, shape, type Mat, type SizeKey } from './matcalc';

  let key = $state('wx_x');
  let sizes = $state<Record<SizeKey, number>>({ n: 3, m: 2, N: 2, d: 2 });
  let seed = $state(1);
  let useLesson = $state(true);
  let bugOn = $state(false);
  let sym = $state(false);
  let avg = $state(false);

  const expr = $derived(EXPRS.find((e) => e.key === key)!);
  const isLesson = $derived(useLesson && expr.sizes.every((s) => sizes[s.key] === expr.lesson[s.key]));
  const model = $derived(makeModel(expr, sizes, seed, { lesson: isLesson, sym, avg }));
  const v = $derived(evaluate(model, bugOn));
  const needShape = $derived(shape(model.wrt));

  function pick(k: string) {
    key = k;
    const e = EXPRS.find((x) => x.key === k)!;
    for (const s of e.sizes) sizes[s.key] = e.lesson[s.key] ?? sizes[s.key];
    useLesson = true;
    sym = false;
    avg = false;
  }
  function step(k: SizeKey, delta: number, min: number, max: number) {
    sizes[k] = Math.min(max, Math.max(min, sizes[k] + delta));
    useLesson = false;
  }
  function lessonNumbers() {
    for (const s of expr.sizes) sizes[s.key] = expr.lesson[s.key] ?? sizes[s.key];
    useLesson = true;
  }
  function fresh() {
    seed += 1;
    useLesson = false;
  }
  const f = (x: number) => fmt(Math.abs(x) < 1e-9 ? 0 : x, 3);
  const rows = (m: Mat) => Array.from({ length: m.r }, (_, i) => m.d.slice(i * m.c, i * m.c + m.c));
  const text = (m: Mat) => (m.c === 1 ? `(${m.d.map(f).join(', ')})` : `[${rows(m).map((r) => `[${r.map(f).join(', ')}]`).join(', ')}]`);
</script>

<div class="widget sc-widget" data-testid="sc-widget" data-expr={key} data-state={v.state} data-bug={bugOn}>
  <p class="widget-title">Shape checker: gradient formula, its shape, and a numeric check</p>

  <div class="sel">
    <label for="sc-select">Expression</label>
    <select id="sc-select" data-testid="sc-select" value={key} onchange={(e) => pick(e.currentTarget.value)}>
      {#each EXPRS as e (e.key)}<option value={e.key}>{e.label}</option>{/each}
    </select>
  </div>
  <p class="loss" data-testid="sc-loss">{model.lossText}</p>

  <div class="steppers" role="group" aria-label="Sizes">
    {#each expr.sizes as s (s.key)}
      <div class="stepper">
        <span class="slabel" id={`sc-l-${s.key}`}>{s.label}</span>
        <button type="button" class="btn btn-small sbtn" aria-label={`Smaller: ${s.label}`} data-testid={`sc-${s.key}-minus`} disabled={sizes[s.key] <= s.min} onclick={() => step(s.key, -1, s.min, s.max)}>−</button>
        <b class="sval" data-testid={`sc-${s.key}`} aria-labelledby={`sc-l-${s.key}`}>{sizes[s.key]}</b>
        <button type="button" class="btn btn-small sbtn" aria-label={`Larger: ${s.label}`} data-testid={`sc-${s.key}-plus`} disabled={sizes[s.key] >= s.max} onclick={() => step(s.key, 1, s.min, s.max)}>+</button>
      </div>
    {/each}
  </div>

  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="sc-lesson" onclick={lessonNumbers}>Lesson numbers</button>
    <button type="button" class="btn btn-small" data-testid="sc-new" onclick={fresh}>New random numbers</button>
    {#if expr.extra === 'sym'}
      <label class="chk"><input type="checkbox" data-testid="sc-sym" bind:checked={sym} /> Make A symmetric</label>
    {/if}
    {#if expr.extra === 'avg'}
      <label class="chk"><input type="checkbox" data-testid="sc-avg" bind:checked={avg} /> Average over N (divide by N)</label>
    {/if}
    <button type="button" class="btn btn-small bug" aria-pressed={bugOn} data-testid="sc-bug" onclick={() => (bugOn = !bugOn)}>Show a common mistake</button>
  </div>

  <ul class="qty" data-testid="sc-shapes" aria-label="Shape of every quantity">
    {#each model.vars as q (q.name)}
      <li><b class="c-value">{q.name}</b> <span class="shp">{shape(q.mat)}</span> <span class="role">{q.role}{q.wrt ? ' (the gradient is taken for this one)' : ''}</span></li>
    {/each}
    <li><b>L</b> <span class="shp">1×1</span> <span class="role">a single number (scalar)</span></li>
  </ul>
  <p class="need c-grad" data-testid="sc-need">The gradient must be <b>{needShape}</b>, the shape of {model.wrtName}.</p>

  <div class="formula" data-testid="sc-formula-box" data-bug={bugOn}>
    <div class="fname">{bugOn ? 'Mistaken formula' : 'Formula'}</div>
    <div class="ftext c-grad" data-testid="sc-formula">{bugOn ? model.formula.split('=')[0] + '= ' + v.formula : v.formula}</div>
    <div class="fshape" data-testid="sc-shapetext">Shapes: {v.shapeText}</div>
  </div>

  <div class="grids">
    <div class="g">
      <div class="gt">{bugOn ? 'Mistaken formula gives' : 'Formula gives'}</div>
      {#if v.shown}
        <div class="mat" data-testid="sc-formula-grid" style={`grid-template-columns: repeat(${v.shown.c}, minmax(2.6rem, auto))`}>
          {#each v.shown.d as x, i (i)}<span class="c-grad">{f(x)}</span>{/each}
        </div>
      {:else}
        <div class="none" data-testid="sc-formula-grid">no result: the product is not defined</div>
      {/if}
    </div>
    <div class="g">
      <div class="gt">Central difference gives</div>
      <div class="mat" data-testid="sc-numeric-grid" style={`grid-template-columns: repeat(${v.numeric.c}, minmax(2.6rem, auto))`}>
        {#each v.numeric.d as x, i (i)}<span>{f(x)}</span>{/each}
      </div>
    </div>
  </div>

  <p class="status" class:good={v.state === 'ok' || v.state === 'bug-harmless'} class:bad={v.state === 'bug-shape' || v.state === 'bug-numbers' || v.state === 'fail'} data-testid="sc-status" data-state={v.state} aria-live="polite">{v.text}</p>

  <details class="vals">
    <summary>Show the numbers used</summary>
    <ul data-testid="sc-values">
      {#each model.vars as q (q.name)}<li>{q.name} = {text(q.mat)}</li>{/each}
    </ul>
  </details>
  <p class="widget-hint">Start with the lesson numbers, then switch the mistake on for each expression. With square sizes (for example n = m) some mistakes keep the right shape, and only the numbers give them away. The central difference nudges each entry by 0.00001 up and down on the same numbers.</p>
</div>

<style>
  .sel { display: grid; gap: 0.25rem; margin: 0 0.25rem; }
  .sel label { font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  select { min-height: 44px; font: inherit; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 0.3rem 0.5rem; width: 100%; max-width: 100%; }
  .loss { margin: 0.5rem 0.25rem 0; font-weight: 700; font-size: 0.95rem; overflow-wrap: anywhere; }
  .steppers { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; margin: 0.6rem 0.25rem 0; }
  .stepper { display: flex; align-items: center; gap: 0.4rem; }
  .slabel { font-size: 0.85rem; color: var(--text-muted); }
  .sbtn { min-width: 44px; min-height: 44px; padding: 0; font-size: 1.1rem; }
  .sval { min-width: 1.4rem; text-align: center; font-variant-numeric: tabular-nums; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  button[aria-pressed='true'] { border-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .qty { list-style: none; margin: 0.7rem 0.25rem 0; padding: 0; font-size: 0.9rem; }
  .qty li { display: flex; flex-wrap: wrap; gap: 0.1rem 0.6rem; padding: 0.2rem 0; border-bottom: 1px solid var(--border); }
  .shp { font-variant-numeric: tabular-nums; font-weight: 700; }
  .role { color: var(--text-muted); overflow-wrap: anywhere; }
  .need { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; }
  .formula { margin: 0.6rem 0.25rem 0; padding: 0.5rem 0.7rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-sunken); }
  .formula[data-bug='true'] { border-color: var(--c-bad); }
  .fname { font-size: 0.78rem; font-weight: 700; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.03em; }
  .ftext { font-weight: 800; font-size: 1.05rem; overflow-wrap: anywhere; }
  .fshape { font-size: 0.85rem; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .grids { display: flex; flex-wrap: wrap; gap: 0.6rem 1.2rem; margin: 0.6rem 0.25rem 0; }
  .g { min-width: 0; }
  .gt { font-size: 0.8rem; font-weight: 600; color: var(--text-muted); margin-bottom: 0.2rem; }
  .mat { display: inline-grid; gap: 0.1rem 0.7rem; padding: 0.2rem 0.6rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
  .none { font-size: 0.85rem; color: var(--c-bad); font-weight: 600; max-width: 14rem; }
  .vals { margin: 0.6rem 0.25rem 0; font-size: 0.88rem; }
  .vals summary { cursor: pointer; min-height: 36px; display: flex; align-items: center; gap: 0.4rem; list-style: none; }
  .vals summary::-webkit-details-marker { display: none; }
  .vals summary::before { content: '▸'; color: var(--text-muted); }
  .vals[open] summary::before { content: '▾'; }
  .vals ul { margin: 0.2rem 0 0; padding-left: 1.1rem; }
  .vals li { overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }
</style>
