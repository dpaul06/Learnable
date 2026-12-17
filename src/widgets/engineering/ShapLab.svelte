<script lang="ts">
  // P12.6: the SHAP waterfall. Exact Shapley values of a made-up loan toy, computed here by enumerating all subsets
  // of features (see shapLab.ts). Choose an applicant, the background, and whether the model uses a copy of income.
  // A second view shows a LIME-style local straight line with a kernel width and a random draw.
  import { EXAMPLES, WIDTHS, DRAWS, N_LIME, BG_KINDS, LABELS, model, shapley, limeFit, withCopy, valueText, fmt, signed, background, type BgKind } from './shapLab';

  const BG_NAMES: Record<BgKind, string> = { all: 'All 200 applicants', low: 'Below-median income', typical: 'One typical applicant' };
  let ex = $state(0);
  let mode = $state<'shap' | 'lime'>('shap');
  let bg = $state<BgKind>('all');
  let copy = $state(false);
  let wi = $state(2);
  let draw = $state(0);

  const x = $derived(EXAMPLES[ex].x);
  const xm = $derived(copy ? withCopy(x) : x);
  const m = $derived(xm.length);
  const sh = $derived(shapley(x, bg, copy));
  const order = $derived([...Array(m).keys()].sort((a, b) => Math.abs(sh.phi[b]) - Math.abs(sh.phi[a])));
  // running totals down the waterfall
  const steps = $derived.by(() => {
    let cur = sh.base;
    return order.map((j) => {
      const a = cur;
      cur += sh.phi[j];
      return { j, a, b: cur };
    });
  });
  const lo = $derived(Math.min(sh.base, sh.fx, ...steps.flatMap((s) => [s.a, s.b])));
  const hi = $derived(Math.max(sh.base, sh.fx, ...steps.flatMap((s) => [s.a, s.b])));
  const pad = $derived((hi - lo) * 0.06 + 1e-9);
  const pos = (v: number) => ((v - (lo - pad)) / (hi - lo + 2 * pad)) * 100;
  const total = $derived(sh.phi.reduce((a, b) => a + b, 0));

  const lime = $derived(limeFit(copy, ex, wi, draw));
  const limeOrder = $derived([...Array(m).keys()].sort((a, b) => Math.abs(lime.coef[b]) - Math.abs(lime.coef[a])));
  const SCALE = 0.4;
  const shapAll = $derived(shapley(x, 'all', copy));
  const shapTop = $derived([...Array(m).keys()].sort((a, b) => Math.abs(shapAll.phi[b]) - Math.abs(shapAll.phi[a]))[0]);
  const nRows = $derived(background(bg).length);
</script>

<div class="widget sl" data-testid="sl-root" data-mode={mode} data-ex={ex} data-bg={bg} data-copy={copy} data-base={sh.base} data-fx={sh.fx} data-sum={total} data-evals={sh.evals}>
  <div class="grp" role="group" aria-label="Applicant">
    <span class="lbl">Applicant</span>
    <div class="row4">
      {#each EXAMPLES as e, k (e.name)}
        <button type="button" class="btn ch" class:active={ex === k} aria-pressed={ex === k} data-testid={`sl-ex-${k}`} onclick={() => (ex = k)}>
          <span class="nm">{e.name}</span><span class="sub">{fmt(model(e.x, false), 2)}</span>
        </button>
      {/each}
    </div>
  </div>
  <p class="facts" data-testid="sl-facts">{EXAMPLES[ex].name}: income {valueText(0, x)} a year, debt {valueText(1, x)} of income, {valueText(2, x)} of credit history, savings {valueText(3, x)}, {x[4]} late {x[4] === 1 ? 'payment' : 'payments'} in 2 years.</p>

  <div class="grp" role="group" aria-label="Explanation method">
    <span class="lbl">Explanation</span>
    <div class="row2">
      <button type="button" class="btn ch" class:active={mode === 'shap'} aria-pressed={mode === 'shap'} data-testid="sl-mode-shap" onclick={() => (mode = 'shap')}>SHAP (exact)</button>
      <button type="button" class="btn ch" class:active={mode === 'lime'} aria-pressed={mode === 'lime'} data-testid="sl-mode-lime" onclick={() => (mode = 'lime')}>LIME-style line</button>
    </div>
  </div>

  {#if mode === 'shap'}
    <div class="grp" role="group" aria-label="Compare with">
      <span class="lbl">Compare with</span>
      <div class="row3">
        {#each BG_KINDS as k (k)}
          <button type="button" class="btn ch" class:active={bg === k} aria-pressed={bg === k} data-testid={`sl-bg-${k}`} onclick={() => (bg = k)}>{BG_NAMES[k]}</button>
        {/each}
      </div>
    </div>
  {:else}
    <div class="grp" role="group" aria-label="Kernel width">
      <span class="lbl">Kernel width</span>
      <div class="row4">
        {#each WIDTHS as w, i (w)}
          <button type="button" class="btn ch" class:active={wi === i} aria-pressed={wi === i} data-testid={`sl-w-${i}`} onclick={() => (wi = i)}>{w}</button>
        {/each}
      </div>
    </div>
    <div class="grp" role="group" aria-label="Random draw of perturbed points">
      <span class="lbl">Random draw</span>
      <div class="row5">
        {#each Array(DRAWS) as _, d (d)}
          <button type="button" class="btn ch" class:active={draw === d} aria-pressed={draw === d} data-testid={`sl-draw-${d}`} onclick={() => (draw = d)}>{d + 1}</button>
        {/each}
      </div>
    </div>
  {/if}

  <div class="grp" role="group" aria-label="Which model">
    <span class="lbl">Model</span>
    <div class="row2">
      <button type="button" class="btn ch" class:active={!copy} aria-pressed={!copy} data-testid="sl-model-0" onclick={() => (copy = false)}>Five features</button>
      <button type="button" class="btn ch" class:active={copy} aria-pressed={copy} data-testid="sl-model-1" onclick={() => (copy = true)}>With income copy</button>
    </div>
  </div>

  {#if mode === 'shap'}
    <ol class="wf" aria-label="Waterfall from the average prediction to this applicant’s prediction" data-testid="sl-waterfall">
      <li class="r end">
        <span class="t">Average prediction</span>
        <span class="track"><i class="mark" style={`left:${pos(sh.base)}%`}></i></span>
        <span class="v" data-testid="sl-base">{fmt(sh.base)}</span>
      </li>
      {#each steps as s (s.j)}
        <li class="r" data-testid={`sl-row-${s.j}`} data-phi={sh.phi[s.j]}>
          <span class="t">{LABELS[s.j]} = {valueText(s.j, xm)}</span>
          <span class="track">
            <i class="bar" class:neg={sh.phi[s.j] < 0} style={`left:${pos(Math.min(s.a, s.b))}%;width:max(${Math.abs(pos(s.b) - pos(s.a))}%,3px)`}></i>
          </span>
          <span class="v" class:neg={sh.phi[s.j] < 0}><span aria-hidden="true">{sh.phi[s.j] < 0 ? '\u25bc' : '\u25b2'}</span> {signed(sh.phi[s.j])}</span>
        </li>
      {/each}
      <li class="r end">
        <span class="t">This applicant</span>
        <span class="track"><i class="mark" style={`left:${pos(sh.fx)}%`}></i></span>
        <span class="v" data-testid="sl-fx">{fmt(sh.fx)}</span>
      </li>
    </ol>
    <p class="status" data-testid="sl-status" aria-live="polite">
      The average prediction is {fmt(sh.base)} and this applicant’s is {fmt(sh.fx)}. The contributions add up to {signed(total)}, exactly the prediction minus the average, where the average is over {nRows === 1 ? 'the one comparison applicant' : `the ${nRows} comparison applicants`}.
    </p>
    <p class="cap" data-testid="sl-evals">Computed in your browser: {sh.subsets} subsets of the {m} features, each averaged over {nRows} {nRows === 1 ? 'row' : 'rows'}: {sh.evals.toLocaleString('en-US')} model evaluations. The axis of the bars runs from {fmt(lo - pad, 2)} to {fmt(hi + pad, 2)}.</p>
    {#if copy}
      <p class="cap" data-testid="sl-copy-note">The second model reads income twice, half through each copy. The model’s answers on real applicants are the same as before, but the credit for income is shared between the two copies: {signed(sh.phi[0])} and {signed(sh.phi[5])}.</p>
    {/if}
  {:else}
    <p class="lead">A straight line fitted to {N_LIME} perturbed points around {EXAMPLES[ex].name}, weighted by closeness (kernel width {WIDTHS[wi]}). Each bar is the change in the chance of repaying when the feature goes up by one standard deviation.</p>
    <ol class="wf lm" aria-label="Slopes of the local straight line" data-testid="sl-lime">
      {#each limeOrder as j (j)}
        <li class="r" data-testid={`sl-lrow-${j}`} data-coef={lime.coef[j]}>
          <span class="t">{LABELS[j]}</span>
          <span class="track c">
            <i class="axis"></i>
            <i class="bar" class:neg={lime.coef[j] < 0} style={`left:${lime.coef[j] < 0 ? 50 - Math.min(50, (Math.abs(lime.coef[j]) / SCALE) * 50) : 50}%;width:max(${Math.min(50, (Math.abs(lime.coef[j]) / SCALE) * 50)}%,3px)`}></i>
          </span>
          <span class="v" class:neg={lime.coef[j] < 0}><span aria-hidden="true">{lime.coef[j] < 0 ? '\u25bc' : '\u25b2'}</span> {signed(lime.coef[j])}</span>
        </li>
      {/each}
    </ol>
    <p class="status" data-testid="sl-lstatus" aria-live="polite">
      Largest slope: {LABELS[limeOrder[0]]}. Effective number of points: {lime.ess < 10 ? lime.ess.toFixed(1) : Math.round(lime.ess)} of {N_LIME}. How well the line fits near the point (weighted R²): {fmt(lime.r2, 2)}. SHAP’s largest contribution (all 200 applicants) is {LABELS[shapTop]}.
    </p>
    <p class="cap">One standard deviation is 15k of income, 10 points of debt, 4 years of history, 9k of savings and 0.85 late payments. These bars are slopes of a line and SHAP bars are contributions to this one prediction, so they answer different questions. The bar axis runs from −0.4 to +0.4.</p>
  {/if}
</div>

<style>
  .sl .btn { min-height: 44px; }
  .grp { margin-top: 0.5rem; }
  .lbl { display: block; font-size: 0.8rem; font-weight: 700; color: var(--text-muted); margin: 0 0.1rem 0.2rem; }
  .row2, .row3, .row4, .row5 { display: grid; gap: 0.35rem; }
  .row2 { grid-template-columns: 1fr 1fr; }
  .row3 { grid-template-columns: 1fr 1fr 1fr; }
  .row4 { grid-template-columns: repeat(4, 1fr); }
  .row5 { grid-template-columns: repeat(5, 1fr); }
  .ch { display: flex; flex-direction: column; align-items: center; justify-content: center; font-size: 0.82rem; padding: 0.25rem 0.3rem; line-height: 1.2; text-align: center; overflow-wrap: anywhere; }
  .ch.active { border-color: var(--accent); background: var(--accent-soft); font-weight: 700; }
  .nm { font-weight: 700; }
  .sub { font-size: 0.75rem; color: var(--text-muted); }
  .facts, .lead { font-size: 0.85rem; margin: 0.4rem 0.1rem 0; }
  .wf { list-style: none; margin: 0.7rem 0 0; padding: 0; display: grid; gap: 0.25rem; }
  .r { display: grid; grid-template-columns: 6.2rem 1fr 4.4rem; gap: 0.4rem; align-items: center; min-height: 1.9rem; font-size: 0.82rem; }
  .t { overflow-wrap: anywhere; line-height: 1.2; }
  .r.end .t { font-weight: 700; }
  .track { position: relative; height: 1.1rem; background: var(--border); border-radius: 3px; }
  .bar { position: absolute; top: 0.1rem; bottom: 0.1rem; background: var(--c-value); border-radius: 2px; }
  .bar.neg { background: var(--c-second); }
  .mark { position: absolute; top: 0; bottom: 0; width: 4px; margin-left: -2px; background: var(--text); border-radius: 2px; }
  .axis { position: absolute; left: 50%; top: 0; bottom: 0; width: 1px; background: var(--text-muted); }
  .v { text-align: right; font-variant-numeric: tabular-nums; font-weight: 700; color: var(--c-value); white-space: nowrap; }
  .v.neg { color: var(--c-second); }
  .r.end .v { color: var(--text); }
  .status { margin: 0.6rem 0.1rem 0.2rem; font-size: 0.88rem; font-weight: 600; overflow-wrap: anywhere; }
  .cap { margin: 0.2rem 0.1rem; font-size: 0.78rem; color: var(--text-muted); overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .sl * { transition: none; animation: none; }
</style>
