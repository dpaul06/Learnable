<script lang="ts">
  // P1.C4: the P0.2 model  y-hat = w x + b  on the points (1,2), (2,3), (3,7). Nudge one parameter by a small step,
  // keep the other fixed, and see the loss change: change in loss / step is an estimate of that partial derivative.
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { lossP02, lossW, lossB } from './surfaces';

  const XS = [1, 2, 3];
  const YS = [2, 3, 7];
  const STEPS = [0.1, 0.01, 0.001, 0.0001];

  let w = $state(1);
  let b = $state(0);
  let which = $state<'w' | 'b'>('w');
  let stepIdx = $state(1);
  let sign = $state<1 | -1>(1);

  const h = $derived(sign * STEPS[stepIdx]);
  const w1 = $derived(which === 'w' ? w + h : w);
  const b1 = $derived(which === 'b' ? b + h : b);
  const L0 = $derived(lossP02(w, b));
  const L1 = $derived(lossP02(w1, b1));
  const est = $derived((L1 - L0) / h);
  const exactW = $derived(lossW(w, b));
  const exactB = $derived(lossB(w, b));
  const exact = $derived(which === 'w' ? exactW : exactB);
  const rows = $derived(XS.map((x, i) => ({ x, y: YS[i], p0: w * x + b, p1: w1 * x + b1 })));

  const z = (v: number) => (Math.abs(v) < 1e-9 ? 0 : v);
  const f = (v: number, d = 4) => fmt(z(v), d);
  const hTxt = $derived(`${sign > 0 ? '+' : '−'}${STEPS[stepIdx]}`);
  const verdict = $derived.by(() => {
    const word = which === 'w' ? 'w' : 'b';
    if (Math.abs(exact) < 1e-9) return `Nudging ${word} barely changes the loss to first order: its partial derivative is 0 here. The loss may still change a little, because of the bend (try a larger step).`;
    const dir = L1 < L0 - 1e-12 ? 'fell' : L1 > L0 + 1e-12 ? 'rose' : 'stayed the same';
    return `Nudging ${word} by ${hTxt} (with ${which === 'w' ? 'b' : 'w'} held fixed): the loss ${dir}, from ${f(L0)} to ${f(L1)}.`;
  });
</script>

<div class="widget nw-widget" data-which={which}>
  <p class="widget-title">Nudge one parameter: the partial derivatives of the P0.2 loss</p>
  <div class="widget-controls two">
    <Slider label="Weight w" bind:value={w} min={0} max={4} step={0.1} digits={1} oninput={(v) => (w = +v.toFixed(2))} />
    <Slider label="Bias b" bind:value={b} min={-2} max={2} step={0.1} digits={1} oninput={(v) => (b = +v.toFixed(2))} />
  </div>
  <div class="widget-row" role="group" aria-label="Which parameter to nudge">
    <button type="button" class="btn btn-small" aria-pressed={which === 'w'} data-testid="nw-w" onclick={() => (which = 'w')}>Nudge w (b stays fixed)</button>
    <button type="button" class="btn btn-small" aria-pressed={which === 'b'} data-testid="nw-b" onclick={() => (which = 'b')}>Nudge b (w stays fixed)</button>
    <button type="button" class="btn btn-small" aria-pressed={sign === 1} data-testid="nw-up" onclick={() => (sign = 1)}>up (+)</button>
    <button type="button" class="btn btn-small" aria-pressed={sign === -1} data-testid="nw-down" onclick={() => (sign = -1)}>down (−)</button>
  </div>
  <div class="widget-controls">
    <Slider label="Size of the nudge" value={stepIdx} min={0} max={STEPS.length - 1} step={1} format={(v) => String(STEPS[Math.round(v)])} oninput={(v) => (stepIdx = Math.round(v))} />
  </div>

  <div class="table" role="table" aria-label="Predictions before and after the nudge">
    <div class="tr th" role="row"><span role="columnheader">x</span><span role="columnheader">target y</span><span role="columnheader">prediction now</span><span role="columnheader">after the nudge</span></div>
    {#each rows as r (r.x)}
      <div class="tr" role="row"><span role="cell">{r.x}</span><span role="cell">{r.y}</span><span role="cell">{f(r.p0, 3)}</span><span role="cell">{f(r.p1, 3)}</span></div>
    {/each}
  </div>

  <div class="readouts" data-testid="nw-readouts">
    <div data-testid="nw-loss">loss now: ℒ({fmt(w)}, {fmt(b)}) = <b>{f(L0)}</b></div>
    <div data-testid="nw-loss-new">loss after the nudge: ℒ({fmt(w1, 4)}, {fmt(b1, 4)}) = <b>{f(L1)}</b></div>
    <div data-testid="nw-change">change in loss = {f(L1 - L0, 5)}</div>
    <div class="c-grad" data-testid="nw-estimate">estimate of ∂ℒ/∂{which}: change ÷ nudge = <b>{f(est, 4)}</b></div>
    <div class="c-grad" data-testid="nw-exact">exact (from the formulas): ∂ℒ/∂w = <b>{f(exactW)}</b> and ∂ℒ/∂b = <b>{f(exactB)}</b></div>
  </div>
  <p class="status" data-testid="nw-status" aria-live="polite">{verdict}</p>
  <p class="widget-hint">Both parameters start at the P0.2 values, w = 1 and b = 0, where the loss is 6. Nudge w up by 0.01: the loss falls to about 5.9005 and the estimate is about −9.95. Shrink the nudge and the estimate closes in on the exact slope, −10. Nudge b instead and you get −4. The list of both exact slopes is what gradient descent uses (P1.F3).</p>
</div>

<style>
  .table { margin: 0.6rem 0.25rem 0; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .tr { display: grid; grid-template-columns: 0.6fr 1fr 1.2fr 1.2fr; gap: 0.4rem; padding: 0.2rem 0.3rem; border-bottom: 1px solid var(--border); }
  .th { font-weight: 700; color: var(--text-muted); font-size: 0.8rem; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .readouts div { overflow-wrap: anywhere; }
</style>
