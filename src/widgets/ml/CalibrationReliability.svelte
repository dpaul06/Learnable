<script lang="ts">
  // P3.A10 signature widget: a reliability diagram on made-up data. A model with a chosen sharpness k reports
  // sigmoid(k z) where z is the true log-odds of each case; the diagram bins the predictions and compares the mean
  // prediction in each bin with the share of positive outcomes. A fix (temperature or Platt scaling) is fitted on a
  // separate calibration set and the diagram, ECE, Brier score and log loss are measured on the test set.
  import Slider from '../kit/Slider.svelte';
  import {
    N_SET, makeSets, sigmoid, reliability, ece, signedGap, brier, logLoss, auc, fitTemperature, fitPlatt, meanY,
  } from './calibrationFns';

  const FIRST_SEED = 1;
  const PRESETS = { well: 1, over: 2.5, under: 0.45 } as const;
  const OK_ECE = 0.06; // with 1,000 cases an honest model's ECE stays below this in nearly every sample (lesson)

  let seed = $state(FIRST_SEED);
  let mode = $state<'model' | 'const'>('model');
  let k = $state(PRESETS.over);
  let B = $state(10);
  let fix = $state<'none' | 'temp' | 'platt'>('none');
  let selRaw = $state(9);

  const sets = $derived(makeSets(seed));
  const yCal = $derived(sets.cal.map((r) => r.y));
  const yTe = $derived(sets.test.map((r) => r.y));
  const base = $derived(meanY(sets.cal));
  const sCal = $derived(sets.cal.map((r) => k * r.z));
  const sTe = $derived(sets.test.map((r) => k * r.z));
  const T = $derived(fitTemperature(sCal, yCal));
  const platt = $derived(fitPlatt(sCal, yCal));
  const fixOn = $derived(mode === 'model' ? fix : 'none');

  const rawP = $derived(mode === 'const' ? sTe.map(() => base) : sTe.map((s) => sigmoid(s)));
  const p = $derived(
    fixOn === 'temp' ? sTe.map((s) => sigmoid(s / T)) : fixOn === 'platt' ? sTe.map((s) => sigmoid(platt.a * s + platt.b)) : rawP
  );

  const bins = $derived(reliability(p, yTe, B));
  const binsRaw = $derived(reliability(rawP, yTe, B));
  const E = $derived(ece(bins));
  const E0 = $derived(ece(binsRaw));
  const BR = $derived(brier(p, yTe));
  const BR0 = $derived(brier(rawP, yTe));
  const LL = $derived(logLoss(p, yTe));
  const LL0 = $derived(logLoss(rawP, yTe));
  const AUC = $derived(mode === 'const' ? 0.5 : auc(p, yTe));
  const gap = $derived(signedGap(bins));
  const maxCount = $derived(Math.max(...bins.count));
  const sel = $derived(Math.min(Math.max(1, selRaw), B));
  const si = $derived(sel - 1);

  const preset = $derived(
    mode === 'const' ? 'base' : k === PRESETS.well ? 'well' : k === PRESETS.over ? 'over' : k === PRESETS.under ? 'under' : 'custom'
  );
  function pick(name: 'well' | 'over' | 'under' | 'base') {
    if (name === 'base') {
      mode = 'const';
      fix = 'none';
    } else {
      mode = 'model';
      k = PRESETS[name];
    }
  }

  const f2 = (v: number) => v.toFixed(2).replace('-', '−');
  const f3 = (v: number) => v.toFixed(3).replace('-', '−');
  const binRange = (b: number) => `${f2(b / B)} to ${f2((b + 1) / B)}`;

  const status = $derived.by(() => {
    if (mode === 'const') {
      return `One number for every case, so there is a single dot, near the diagonal because the number is the base rate (${f2(base)}). The model is calibrated and still useless for telling cases apart: AUC is 0.50.`;
    }
    const lead = fixOn === 'none' ? '' : `After ${fixOn === 'temp' ? 'temperature' : 'Platt'} scaling (fitted on the calibration set): `;
    if (E < OK_ECE) {
      return `${lead}Close to the diagonal. Gaps this small are about what chance alone produces with ${N_SET.toLocaleString('en-US')} test cases.`;
    }
    return gap > 0
      ? `${lead}Over-confident: the dots lie below the diagonal on the right and above it on the left. Predictions are farther from 0.5 than the outcomes are.`
      : `${lead}Under-confident: the dots lie above the diagonal on the right and below it on the left. Predictions are closer to 0.5 than the outcomes are.`;
  });

  const selInfo = $derived.by(() => {
    const c = bins.count[si];
    if (!c) return `Bin ${sel} of ${B} (${binRange(si)}): no cases.`;
    const pos = Math.round(bins.obs[si] * c);
    return `Bin ${sel} of ${B} (${binRange(si)}): ${c} cases, mean prediction ${f2(bins.meanP[si])}, ${pos} positive (${f2(bins.obs[si])}), gap ${f2(Math.abs(bins.obs[si] - bins.meanP[si]))}.`;
  });

  // Geometry (own SVG: the plot and the count strip share one probability axis).
  let cw = $state(320);
  const P = { l: 46, r: 12, t: 8 };
  const PW = $derived(Math.max(120, cw - P.l - P.r));
  const DH = $derived(Math.min(300, Math.max(190, PW * 0.9)));
  const GAP = 10;
  const HH = 64;
  const CH = $derived(P.t + DH + GAP + HH + 44);
  const x = (v: number) => P.l + v * PW;
  const y = (v: number) => P.t + (1 - v) * DH;
  const hy0 = $derived(P.t + DH + GAP + HH);
  const hh = (c: number) => (maxCount ? (c / maxCount) * (HH - 16) : 0);
  const rad = (c: number) => 4 + 8 * Math.sqrt(c / Math.max(1, maxCount));
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const shown = $derived(bins.count.map((c, b) => ({ b, c, mp: bins.meanP[b], ob: bins.obs[b] })).filter((r) => r.c > 0));
</script>

<div class="widget" data-testid="cr-root" data-bins={JSON.stringify({ count: bins.count, meanP: bins.meanP.map((v) => (Number.isNaN(v) ? null : v)), obs: bins.obs.map((v) => (Number.isNaN(v) ? null : v)) })}>
  <div class="widget-row" role="radiogroup" aria-label="Model">
    <button type="button" class="btn btn-small" role="radio" aria-checked={preset === 'well'} class:active={preset === 'well'} data-testid="cr-well" onclick={() => pick('well')}>Well calibrated</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={preset === 'over'} class:active={preset === 'over'} data-testid="cr-over" onclick={() => pick('over')}>Over-confident</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={preset === 'under'} class:active={preset === 'under'} data-testid="cr-under" onclick={() => pick('under')}>Under-confident</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={preset === 'base'} class:active={preset === 'base'} data-testid="cr-base" onclick={() => pick('base')}>Base rate only</button>
  </div>

  <div class="sliders">
    {#if mode === 'model'}
      <Slider label="Confidence multiplier k (1 is honest)" bind:value={k} min={0.2} max={3.5} step={0.05} digits={2} oninput={() => (mode = 'model')} />
    {/if}
    <Slider label="Number of bins" bind:value={B} min={2} max={20} step={1} digits={0} />
  </div>

  <div class="widget-row" role="radiogroup" aria-label="Fix fitted on the calibration set">
    <span class="lbl">Fix:</span>
    <button type="button" class="btn btn-small" role="radio" aria-checked={fixOn === 'none'} class:active={fixOn === 'none'} data-testid="cr-fix-none" onclick={() => (fix = 'none')}>None</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={fixOn === 'temp'} class:active={fixOn === 'temp'} disabled={mode === 'const'} data-testid="cr-fix-temp" onclick={() => (fix = 'temp')}>Temperature</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={fixOn === 'platt'} class:active={fixOn === 'platt'} disabled={mode === 'const'} data-testid="cr-fix-platt" onclick={() => (fix = 'platt')}>Platt</button>
    <button type="button" class="btn btn-small" data-testid="cr-new" onclick={() => (seed += 1)}>New sample</button>
  </div>

  <div class="chart" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${cw} ${CH}`} width="100%" height={CH} role="img" data-testid="cr-svg"
      aria-label={`Reliability diagram with ${B} equal-width bins. Horizontal axis: mean predicted probability in the bin. Vertical axis: share of positive cases in the bin. ${shown.length} bins contain cases. Expected calibration error ${f3(E)}.`}>
      <g class="grid">
        {#each ticks as t (t)}
          <line x1={x(t)} x2={x(t)} y1={y(0)} y2={y(1)} />
          <line x1={x(0)} x2={x(1)} y1={y(t)} y2={y(t)} />
        {/each}
      </g>
      <g class="axes">
        {#each ticks as t (t)}
          <text x={P.l - 6} y={y(t) + 4} text-anchor="end">{t}</text>
          <text x={x(t)} y={hy0 + 16} text-anchor="middle">{t}</text>
        {/each}
        <text class="axis-label" x={P.l + PW / 2} y={hy0 + 36} text-anchor="middle">mean predicted probability in the bin</text>
        <text class="axis-label" transform={`translate(11 ${P.t + DH / 2}) rotate(-90)`} text-anchor="middle">share positive</text>
        <text class="axis-label" transform={`translate(11 ${P.t + DH + GAP + HH / 2}) rotate(-90)`} text-anchor="middle">cases</text>
      </g>
      <line class="diag" x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} />
      {#each shown as r (r.b)}
        <line class="gaps" x1={x(r.mp)} x2={x(r.mp)} y1={y(r.mp)} y2={y(r.ob)} />
      {/each}
      {#if shown.length > 1}
        <polyline class="curve" points={shown.map((r) => `${x(r.mp)},${y(r.ob)}`).join(' ')} />
      {/if}
      {#each shown as r (r.b)}
        <circle class="mark" class:sel={r.b === si} data-testid="cr-mark" cx={x(r.mp)} cy={y(r.ob)} r={rad(r.c)} role="presentation" onpointerdown={() => (selRaw = r.b + 1)} />
      {/each}
      {#each bins.count as c, b (b)}
        <rect class="bar" class:sel={b === si} x={x(b / B) + 1} y={hy0 - hh(c)} width={Math.max(1, PW / B - 2)} height={hh(c)} />
        <rect class="hit" x={x(b / B)} y={P.t + DH + GAP} width={PW / B} height={HH} role="presentation" onpointerdown={() => (selRaw = b + 1)} />
      {/each}
      <line class="base" x1={x(0)} x2={x(1)} y1={hy0} y2={hy0} />
      {#if bins.count[si]}
        <text class="count" x={x((si + 0.5) / B)} y={hy0 - hh(bins.count[si]) - 4} text-anchor={si === 0 ? 'start' : si === B - 1 ? 'end' : 'middle'}>{bins.count[si]}</text>
      {/if}
    </svg>
  </div>
  <p class="widget-hint">
    <span class="c-value">● bin: mean prediction against share positive</span> (bigger dot = more cases),
    <span class="c-bad">| gap to the diagonal</span>, <span class="muted">- - perfect calibration</span>. Bars below: cases per bin (tallest {maxCount}). Tap a dot or bar to inspect a bin.
  </p>

  <Slider label="Inspect bin" bind:value={selRaw} min={1} max={B} step={1} digits={0} format={() => String(sel)} />
  <p class="info" data-testid="cr-sel" aria-live="polite">{selInfo}</p>

  <div class="readouts two">
    <div>ECE: <b data-testid="cr-ece">{f3(E)}</b></div>
    <div>Brier score: <b data-testid="cr-brier">{f3(BR)}</b></div>
    <div>log loss: <b data-testid="cr-ll">{f3(LL)}</b></div>
    <div>AUC: <b data-testid="cr-auc">{f3(AUC)}</b></div>
    {#if fixOn === 'temp'}<div class="full">Fitted on the calibration set: T = <b data-testid="cr-T">{f2(T)}</b> (divide the logits by it).</div>{/if}
    {#if fixOn === 'platt'}<div class="full">Fitted on the calibration set: a = <b data-testid="cr-a">{f2(platt.a)}</b>, b = <b data-testid="cr-b">{f2(platt.b)}</b> (probability = σ(a·logit + b)).</div>{/if}
    {#if fixOn !== 'none'}<div class="full muted" data-testid="cr-before">Before the fix: ECE {f3(E0)}, Brier {f3(BR0)}, log loss {f3(LL0)}.</div>{/if}
  </div>
  <p class="status" data-testid="cr-status" aria-live="polite">{status}</p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .widget-row .btn:disabled { opacity: 0.45; cursor: not-allowed; }
  .lbl { font-size: 0.9rem; font-weight: 600; }
  .sliders { display: grid; gap: 0.4rem; margin-top: 0.6rem; }
  .chart { width: 100%; margin-top: 0.4rem; }
  .chart svg { display: block; touch-action: manipulation; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axes .axis-label { font-style: italic; font-weight: 600; font-size: 12px; }
  .diag { stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 6 5; }
  .gaps { stroke: var(--c-bad); stroke-width: 2; opacity: 0.75; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2; opacity: 0.8; }
  .mark { fill: var(--c-value); fill-opacity: 0.75; stroke: var(--bg-elev); stroke-width: 1.5; cursor: pointer; }
  .mark.sel { stroke: var(--text); stroke-width: 2.5; fill-opacity: 1; }
  .bar { fill: var(--c-value); fill-opacity: 0.3; }
  .bar.sel { fill-opacity: 0.8; }
  .hit { fill: transparent; cursor: pointer; }
  .base { stroke: var(--c-neutral); stroke-width: 1; }
  .count { fill: var(--text); font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .info { margin: 0.2rem 0.25rem 0; font-size: 0.9rem; }
  .muted { color: var(--text-muted); }
</style>
