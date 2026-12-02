<script lang="ts">
  // P4.24 signature widget: minimum-norm regression on p cosine features, 10 noisy training points, p = 1..50.
  // Shows the fitted curve for the chosen p and the train and test error of every p on a log scale.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { N, P_MAX, X, XT, TRUTH, NOISE_LEVELS, RIDGE, factorAll, sweep, curveOf, targets } from './doubleDescentFns';

  const factors = factorAll();
  const NAMES = ['none', 'low (0.15)', 'high (0.30)'];
  let noiseIdx = $state(2);
  let ridgeOn = $state(false);
  let p = $state(6);

  const sigma = $derived(NOISE_LEVELS[noiseIdx]);
  const lam = $derived(ridgeOn ? RIDGE : 0);
  const fits = $derived(sweep(factors, sigma, lam));
  const cur = $derived(fits[p - 1]);
  const y = $derived(targets(sigma));
  const curve = $derived(curveOf(cur.w, XT));
  const YLIM = 2;
  const reach = $derived(Math.max(...curve.map(Math.abs)));
  const bestClassic = $derived.by(() => {
    let b = 0;
    for (let i = 1; i < N - 1; i++) if (fits[i].test < fits[b].test) b = i;
    return fits[b];
  });
  const peak = $derived(fits[N - 1]);

  const fmtErr = (v: number) => (v < 5e-4 ? '< 0.001' : v >= 1000 ? v.toExponential(1) : v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(3));
  const fmtTrain = (v: number) => (v < 1e-9 ? '< 1e-9' : fmtErr(v));
  const fmtNorm = (v: number) => (v >= 100 ? v.toFixed(0) : v.toFixed(2));

  const status = $derived.by(() => {
    if (p < N) return `Fewer weights than points (${p} < ${N}): the fit cannot reach every training point, the classical regime.`;
    if (ridgeOn) return `${p === N ? 'Exactly as many weights as points' : `More weights than points (${p} > ${N})`}: with the penalty the curve stays close to the training points but no longer hits them exactly, and the weights stay small.`;
    if (p === N) return `Exactly as many weights as points: the curve passes through every training point, and only one weight vector does it.`;
    return `More weights than points (${p} > ${N}): many curves pass through every training point, and the minimum-norm solution picks the one with the smallest weights.`;
  });

  // Error chart with a logarithmic vertical axis.
  let cw = $state(320);
  const CH = 232;
  const P = { l: 40, r: 12, t: 30, b: 44 };
  const LO = 0.001;
  const HI = 1000;
  const lg = (v: number) => Math.log10(Math.min(HI, Math.max(LO, v)));
  const cx = (k: number) => P.l + ((k - 1) / (P_MAX - 1)) * (cw - P.l - P.r);
  const cy = (v: number) => P.t + ((lg(HI) - lg(v)) / (lg(HI) - lg(LO))) * (CH - P.t - P.b);
  const yTicks = [0.001, 0.01, 0.1, 1, 10, 100, 1000];
  const xTicks = [1, 10, 20, 30, 40, 50];
  const line = (key: 'train' | 'test') => fits.map((f) => `${cx(f.p)},${cy(f[key])}`).join(' ');
  function pick(e: PointerEvent) {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * cw;
    p = Math.max(1, Math.min(P_MAX, Math.round(1 + ((px - P.l) / (cw - P.l - P.r)) * (P_MAX - 1))));
  }
</script>

<div class="widget dd" data-testid="dd-root" data-p={p} data-train={cur.train} data-test={cur.test} data-norm={cur.norm}
  data-noise={sigma} data-lam={lam} data-tests={JSON.stringify(fits.map((f) => f.test))} data-trains={JSON.stringify(fits.map((f) => f.train))}
  data-norms={JSON.stringify(fits.map((f) => f.norm))} data-w={JSON.stringify(cur.w)}>
  <div class="widget-row" role="group" aria-label="Noise in the training labels">
    <span class="lab">Noise</span>
    {#each NAMES as n, i (i)}
      <button type="button" class="btn btn-small" class:active={noiseIdx === i} aria-pressed={noiseIdx === i} data-testid={`dd-noise-${i}`} onclick={() => (noiseIdx = i)}>{n}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Ridge penalty">
    <span class="lab">Penalty</span>
    <button type="button" class="btn btn-small" class:active={!ridgeOn} aria-pressed={!ridgeOn} data-testid="dd-ridge-off" onclick={() => (ridgeOn = false)}>none (minimum norm)</button>
    <button type="button" class="btn btn-small" class:active={ridgeOn} aria-pressed={ridgeOn} data-testid="dd-ridge-on" onclick={() => (ridgeOn = true)}>small ridge, &lambda; = {RIDGE}</button>
  </div>

  <Plot x={[0, 1]} y={[-YLIM, YLIM]} aspect={0.62} minHeight={210} maxHeight={340} xLabel="x" yLabel="y"
    label={`Fit with ${p} features to ${N} training points, noise ${NAMES[noiseIdx]}. Training error ${fmtTrain(cur.train)}, test error ${fmtErr(cur.test)}.`}>
    {#snippet children(s)}
      <polyline class="truth" points={XT.map((x, i) => `${s.sx(x)},${s.sy(TRUTH[i])}`).join(' ')} />
      <polyline class="curve" data-testid="dd-curve" points={XT.map((x, i) => `${s.sx(x)},${s.sy(curve[i])}`).join(' ')} />
      {#each X as x, i (i)}
        <circle class="train" cx={s.sx(x)} cy={s.sy(y[i])} r="5.5" />
      {/each}
    {/snippet}
  </Plot>
  <p class="widget-hint">
    <span class="c-second">● training points</span> (made up: a sine plus noise), <span class="c-value">— fitted curve</span>, <span class="muted">- - true curve</span>.
    {#if reach > YLIM}<b data-testid="dd-offchart">The curve reaches ±{reach >= 100 ? reach.toFixed(0) : reach.toFixed(1)}; the chart cuts it off at ±{YLIM}.</b>{/if}
  </p>

  <div class="sl"><Slider label="Number of features p (weights)" bind:value={p} min={1} max={P_MAX} step={1} digits={0} /></div>

  <div class="readouts two">
    <div>p and N: <b data-testid="dd-ratio">{p} and {N}</b></div>
    <div class="c-second">training error: <b data-testid="dd-train">{fmtTrain(cur.train)}</b></div>
    <div class="c-good">test error: <b data-testid="dd-test">{fmtErr(cur.test)}</b></div>
    <div>weight norm: <b data-testid="dd-norm">{fmtNorm(cur.norm)}</b></div>
  </div>
  <p class="status" data-testid="dd-status" aria-live="polite">{status}</p>

  <div class="chart" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${cw} ${CH}`} width="100%" height={CH} role="img" aria-label={`Training and test error for p from 1 to ${P_MAX}, log scale. Lowest test error before p = ${N} is ${fmtErr(bestClassic.test)} at p = ${bestClassic.p}. At p = ${N} it is ${fmtErr(peak.test)}. At p = ${P_MAX} it is ${fmtErr(fits[P_MAX - 1].test)}. Current p = ${p}.`}>
      <g class="grid">
        {#each yTicks as t (t)}<line x1={P.l} x2={cw - P.r} y1={cy(t)} y2={cy(t)} />{/each}
      </g>
      <g class="axes">
        {#each yTicks as t (t)}<text x={P.l - 6} y={cy(t) + 4} text-anchor="end">{t}</text>{/each}
        {#each xTicks as k (k)}<text x={cx(k)} y={CH - P.b + 16} text-anchor="middle">{k}</text>{/each}
        <text class="axis-label" x={(cw + P.l - P.r) / 2} y={CH - 4} text-anchor="middle">number of features p</text>
        <text class="axis-label" x={P.l} y={P.t - 16}>error (log scale)</text>
      </g>
      <line class="thr" x1={cx(N)} x2={cx(N)} y1={P.t} y2={CH - P.b} />
      <text class="thr-label" x={cx(N) + 5} y={P.t + 11}>p = N = {N}</text>
      <line class="now" x1={cx(p)} x2={cx(p)} y1={P.t} y2={CH - P.b} />
      <polyline class="l-train" points={line('train')} />
      <polyline class="l-test" points={line('test')} />
      <circle class="m-train" cx={cx(p)} cy={cy(cur.train)} r="5" />
      <rect class="m-test" x={cx(p) - 4.5} y={cy(cur.test) - 4.5} width="9" height="9" />
      <rect class="hit" x={P.l} y={P.t} width={Math.max(0, cw - P.l - P.r)} height={CH - P.t - P.b} role="presentation" onpointerdown={pick} />
    </svg>
  </div>
  <p class="widget-hint">
    <span class="c-second">- - ● training error</span>, <span class="c-good">&mdash; ■ test error</span>, dotted line: p = N, blue line: current p. Tap the chart to pick p. Errors below 0.001 are drawn on the bottom line. Test error is the average squared miss from the true curve plus the noise variance ({(sigma * sigma).toFixed(4)}).
  </p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); font-weight: 700; }
  .lab { font-size: 0.85rem; font-weight: 600; min-width: 3.9rem; align-self: center; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; }
  .truth { fill: none; stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 6 5; }
  .train { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .sl { margin-top: 0.6rem; }
  .muted { color: var(--text-muted); }
  .chart { width: 100%; }
  .chart svg { display: block; touch-action: manipulation; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axes .axis-label { font-style: italic; font-weight: 600; font-size: 12px; }
  .thr { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 2 4; }
  .thr-label { fill: var(--text-muted); font-size: 11.5px; }
  .now { stroke: var(--c-value); stroke-width: 2; opacity: 0.7; }
  .l-train { fill: none; stroke: var(--c-second); stroke-width: 2.25; stroke-dasharray: 6 4; }
  .l-test { fill: none; stroke: var(--c-good); stroke-width: 2.5; }
  .m-train { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .m-test { fill: var(--c-good); stroke: var(--bg-elev); stroke-width: 1.5; }
  .hit { fill: transparent; cursor: pointer; }
  :global(html[data-lite='true']) .dd * { transition: none; animation: none; }
</style>
