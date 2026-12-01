<script lang="ts">
  // P3.A3 signature widget: a degree slider. A made-up data set (true curve sin(2πx) plus noise) is fitted with a
  // polynomial of the chosen degree by least squares. The chart shows the training and test error at every degree.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { SIGMA, N_FEW, N_POOL, makeDataset, polyfit, mse, predict, clipCurve, trueCurve } from './polyfitFns';

  const FIRST_SEED = 6; // a typical sample: 300 resamples are summarised in the lesson
  let seed = $state(FIRST_SEED);
  let many = $state(false);
  let degree = $state(3);
  let showTrue = $state(true);

  const data = $derived(makeDataset(seed));
  const train = $derived(many ? data.train.slice(0, N_POOL) : data.train.slice(0, N_FEW));
  const maxDeg = $derived(many ? 12 : N_FEW - 1);
  const d = $derived(Math.min(degree, maxDeg));
  const fits = $derived(
    Array.from({ length: maxDeg + 1 }, (_, k) => {
      const w = polyfit(train, k);
      return { k, w, tr: mse(w, train), te: mse(w, data.test) };
    })
  );
  const cur = $derived(fits[d]);
  const best = $derived(fits.reduce((a, f) => (f.te < a.te ? f : a), fits[0]));
  const noise = SIGMA * SIGMA;

  const YLIM = 2;
  const xsGrid = Array.from({ length: 241 }, (_, i) => i / 240);
  const ys = $derived(xsGrid.map((x) => predict(cur.w, x)));
  const pieces = $derived(clipCurve(xsGrid, ys, -YLIM, YLIM));
  const reach = $derived(Math.max(...ys.map((v) => Math.abs(v))));
  const truth = xsGrid.map((x) => trueCurve(x));

  /** Errors: tiny values are shown as 0, large ones as m × 10^e. */
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  function fmtErr(v: number): string {
    if (v < 0.0005) return '0';
    if (v < 10) return v.toFixed(3);
    if (v < 1000) return v.toFixed(1);
    const e = Math.floor(Math.log10(v));
    const m = v / 10 ** e;
    return `${m.toFixed(1)} × 10${String(e).split('').map((c) => SUP[+c]).join('')}`;
  }
  const fmtReach = (v: number) => (v < 100 ? fmt(v, 1) : fmtErr(v));

  const status = $derived.by(() => {
    const interp = cur.k === train.length - 1;
    if (cur.k === best.k) {
      return `Lowest test error of all degrees on this sample (${fmtErr(cur.te)}). The training error is ${fmtErr(cur.tr)}. The noise level is about ${fmt(noise, 2)}, the best any model can do on noisy points.`;
    }
    if (cur.k < best.k && cur.te <= 1.15 * best.te) {
      return `Close to the best degree (${best.k}): test error ${fmtErr(cur.te)} against ${fmtErr(best.te)}. The difference is within sampling noise.`;
    }
    if (cur.k < best.k) {
      return `Underfitting: the curve is too simple for this pattern. Both errors (training ${fmtErr(cur.tr)}, test ${fmtErr(cur.te)}) are above what degree ${best.k} reaches on the test points (${fmtErr(best.te)}).`;
    }
    if (cur.te > 1.5 * best.te) {
      return interp
        ? `Overfitting: ${train.length} weights for ${train.length} points, so the curve passes through every training point (training error ${fmtErr(cur.tr)}). Test error is ${fmtErr(cur.te)}, against ${fmtErr(best.te)} at degree ${best.k}.`
        : `Overfitting: training error (${fmtErr(cur.tr)}) is lower than at degree ${best.k}, but test error (${fmtErr(cur.te)}) is higher than the ${fmtErr(best.te)} it reaches there.`;
    }
    return `Past the best degree (${best.k}) but not much worse: training error ${fmtErr(cur.tr)}, test error ${fmtErr(cur.te)} against ${fmtErr(best.te)}. More flexibility is not paying off here.`;
  });

  // Error chart (own SVG so that the vertical axis can be logarithmic).
  let cw = $state(320);
  const CH = 206;
  const P = { l: 44, r: 14, t: 10, b: 46 };
  const LO = 0.01;
  const HI = 1000;
  const lg = (v: number) => Math.log10(Math.min(HI, Math.max(LO, v)));
  const cx = (k: number) => P.l + (k / maxDeg) * (cw - P.l - P.r);
  const cy = (v: number) => P.t + ((lg(HI) - lg(v)) / (lg(HI) - lg(LO))) * (CH - P.t - P.b);
  const yTicks = [0.01, 0.1, 1, 10, 100, 1000];
  const xTicks = $derived(Array.from({ length: maxDeg + 1 }, (_, k) => k).filter((k) => (maxDeg > 9 ? k % 2 === 0 : true)));
  const line = (key: 'tr' | 'te') => fits.map((f) => `${cx(f.k)},${cy(f[key])}`).join(' ');
  function pickDegree(e: PointerEvent) {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * cw;
    degree = Math.max(0, Math.min(maxDeg, Math.round(((px - P.l) / (cw - P.l - P.r)) * maxDeg)));
  }
  const rTrain = $derived(many ? 3.6 : 6);
  const rTest = $derived(many ? 3.4 : 4.5);
</script>

<div class="widget" data-testid="pf-root" data-train={JSON.stringify(train)} data-test={JSON.stringify(data.test)}>
  <div class="widget-row" role="radiogroup" aria-label="Number of training points">
    <button type="button" class="btn btn-small" role="radio" aria-checked={!many} class:active={!many} data-testid="pf-few" onclick={() => (many = false)}>10 training points</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={many} class:active={many} data-testid="pf-many" onclick={() => (many = true)}>40 training points</button>
    <button type="button" class="btn btn-small" data-testid="pf-new" onclick={() => (seed += 1)}>New sample</button>
    <label class="chk"><input type="checkbox" bind:checked={showTrue} data-testid="pf-true" /> show true curve</label>
  </div>

  <Plot x={[0, 1]} y={[-YLIM, YLIM]} aspect={0.68} minHeight={230} maxHeight={380} xLabel="x" yLabel="y"
    label={`Polynomial of degree ${cur.k} fitted to ${train.length} training points. Training error ${fmtErr(cur.tr)}, test error ${fmtErr(cur.te)}.`}>
    {#snippet children(s)}
      {#if showTrue}
        <polyline class="truth" points={xsGrid.map((x, i) => `${s.sx(x)},${s.sy(truth[i])}`).join(' ')} />
      {/if}
      {#each pieces as pc, i (i)}
        <polyline class="curve" data-testid="pf-curve" points={pc.map(([x, y]) => `${s.sx(x)},${s.sy(y)}`).join(' ')} />
      {/each}
      {#each data.test as [x, y], i (i)}
        <rect class="test" x={s.sx(x) - rTest} y={s.sy(y) - rTest} width={2 * rTest} height={2 * rTest} />
      {/each}
      {#each train as [x, y], i (i)}
        <circle class="train" cx={s.sx(x)} cy={s.sy(y)} r={rTrain} />
      {/each}
    {/snippet}
  </Plot>
  <p class="widget-hint">
    <span class="c-second">● training points</span> (the model learns from these),
    <span class="c-good">■ test points</span> (held out, used only to measure),
    <span class="c-value">— fitted curve</span>{#if showTrue}, <span class="muted">- - true curve</span> (the model never sees it){/if}.
    {#if reach > YLIM}<b data-testid="pf-offchart">The curve goes as far as ±{fmtReach(reach)} between points; the chart cuts it off at ±{YLIM}.</b>{/if}
  </p>

  <Slider label="Polynomial degree" bind:value={degree} min={0} max={maxDeg} step={1} digits={0} />
  {#if !many}<p class="widget-hint">With 10 points, degree 9 is the highest degree with a single best fit.</p>{/if}

  <div class="readouts">
    <div>weights: <b data-testid="pf-params">{cur.k + 1}</b></div>
    <div class="c-second">training error: <b data-testid="pf-train">{fmtErr(cur.tr)}</b></div>
    <div class="c-good">test error: <b data-testid="pf-test">{fmtErr(cur.te)}</b></div>
  </div>
  <p class="status" data-testid="pf-status" aria-live="polite">{status}</p>

  <div class="chart" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${cw} ${CH}`} width="100%" height={CH} role="img" aria-label={`Training and test error at each degree from 0 to ${maxDeg}, on a log scale. Current degree ${cur.k}. Lowest test error at degree ${best.k}.`}>
      <g class="grid">
        {#each yTicks as t (t)}<line x1={P.l} x2={cw - P.r} y1={cy(t)} y2={cy(t)} />{/each}
      </g>
      <g class="axes">
        {#each yTicks as t (t)}<text x={P.l - 6} y={cy(t) + 4} text-anchor="end">{t}</text>{/each}
        {#each xTicks as k (k)}<text x={cx(k)} y={CH - P.b + 16} text-anchor="middle">{k}</text>{/each}
        <text class="axis-label" x={(cw + P.l - P.r) / 2} y={CH - 4} text-anchor="middle">degree</text>
        <text class="axis-label" x={P.l + 4} y={P.t + 10}>error (log scale)</text>
      </g>
      <line class="floor" x1={P.l} x2={cw - P.r} y1={cy(noise)} y2={cy(noise)} />
      <line class="now" x1={cx(cur.k)} x2={cx(cur.k)} y1={P.t} y2={CH - P.b} />
      <polyline class="l-train" points={line('tr')} />
      <polyline class="l-test" points={line('te')} />
      {#each fits as f (f.k)}
        <circle class="m-train" cx={cx(f.k)} cy={cy(f.tr)} r="3.5" />
        <rect class="m-test" x={cx(f.k) - 3.2} y={cy(f.te) - 3.2} width="6.4" height="6.4" />
      {/each}
      <circle class="best" cx={cx(best.k)} cy={cy(best.te)} r="7.5" />
      <rect class="hit" x={P.l} y={P.t} width={Math.max(0, cw - P.l - P.r)} height={CH - P.t - P.b} role="presentation" onpointerdown={pickDegree} />
    </svg>
  </div>
  <p class="widget-hint">
    <span class="c-second">● training error</span>, <span class="c-good">■ test error</span>, dashed line: noise level {fmt(noise, 2)}, blue line: current degree, green ring: lowest test error (degree <b data-testid="pf-best">{best.k}</b>). Tap the chart to pick a degree. Errors below 0.01 are drawn on the bottom line.
  </p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .chk { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.9rem; min-height: 36px; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; }
  .truth { fill: none; stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 6 5; }
  .train { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .test { fill: var(--c-good); stroke: var(--bg-elev); stroke-width: 1.5; }
  .muted { color: var(--text-muted); }
  .chart { width: 100%; }
  .chart svg { display: block; touch-action: manipulation; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axes .axis-label { font-style: italic; font-weight: 600; font-size: 12px; }
  .floor { stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .now { stroke: var(--c-value); stroke-width: 2; opacity: 0.7; }
  .l-train { fill: none; stroke: var(--c-second); stroke-width: 2.25; }
  .l-test { fill: none; stroke: var(--c-good); stroke-width: 2.25; }
  .m-train { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1; }
  .m-test { fill: var(--c-good); stroke: var(--bg-elev); stroke-width: 1; }
  .best { fill: none; stroke: var(--c-good); stroke-width: 2; }
  .hit { fill: transparent; cursor: pointer; }
</style>
