<script lang="ts">
  // P3.A5: many polynomial fits to resampled training sets, drawn on top of each other, with bias², variance and noise
  // read out at a chosen x0 and averaged over x, plus a chart of the exact bias², variance and total against the degree.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt } from '../kit/math';
  import {
    DEGREES, N_CHOICES, G, XG, f, noiseTable, fitsFor, statsFor, trainingSet, exactByDegree,
  } from './biasVarianceFns';

  let { initialDegree = 3 }: { initialDegree?: number } = $props();

  let degree = $state(initialDegree);
  let N = $state(30);
  let n = $state(15);
  let sigma = $state(0.3);
  let seed = $state(1);
  let gi = $state(50);           // x0 = gi / 100
  let showSet = $state(true);

  const x0 = $derived(XG[gi]);
  const Z = $derived(noiseTable(seed));
  const setup = $derived({ n, N, sigma, seed });
  const fits = $derived(fitsFor(setup, degree, Z));
  const st = $derived(statsFor(setup, degree, Z, fits));
  const ex = $derived(exactByDegree(n, sigma));
  const set1 = $derived(trainingSet(setup, 0, Z));

  const noise = $derived(sigma * sigma);
  const fx0 = $derived(f(x0));
  const meanX0 = $derived(st.meanFit[gi]);
  const rows = $derived({
    x0: { est: [st.biasEst[gi], st.varEst[gi]], exact: [st.biasEx[gi], st.varEx[gi]] },
    avg: { est: [st.avg.biasEst, st.avg.varEst], exact: [st.avg.biasEx, st.avg.varEx] },
  });
  const sum = (r: number[]) => r[0] + r[1] + noise;
  const d3 = (v: number) => (Math.abs(v) < 0.0005 && v !== 0 ? '< 0.001' : fmt(v, 3));

  // ----------------------------------------------------------------- main plot
  const Y: [number, number] = [-2, 2];
  const curve = (arr: ArrayLike<number>, off: number, sc: { sx: (x: number) => number; sy: (y: number) => number }) => {
    let s = '';
    for (let g = 0; g < G; g++) s += `${g ? 'L' : 'M'}${sc.sx(XG[g]).toFixed(1)} ${sc.sy(clamp(arr[off + g], -3, 3)).toFixed(1)}`;
    return s;
  };
  const fitOpacity = $derived(N <= 5 ? 0.55 : N <= 12 ? 0.35 : N <= 25 ? 0.22 : 0.14);
  const valsAtX0 = $derived(Array.from({ length: N }, (_, k) => fits[k * G + gi]));

  function setX(x: number) { gi = clamp(Math.round(x * 100), 1, 99); }
  function key(e: KeyboardEvent) {
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); gi = clamp(gi - step, 1, 99); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); gi = clamp(gi + step, 1, 99); }
  }

  // ----------------------------------------------------------------- degree chart
  let W = $state(360);
  const cw = $derived(Math.min(W > 60 ? W : 360, 560));
  const ch = 190, cl = 44, cr = 12, ct = 12, cb = 40;
  const YMAX = 0.7;
  const bw = $derived(cw - cl - cr);
  const bh = ch - ct - cb;
  const cx = (d: number) => cl + (d / 9) * bw;
  const cyv = (v: number) => ct + (1 - clamp(v, 0, YMAX) / YMAX) * bh;
  const total = $derived(ex.bias.map((b, i) => b + ex.variance[i] + noise));
  const poly = (arr: number[]) => arr.map((v, d) => `${cx(d).toFixed(1)},${cyv(v).toFixed(1)}`).join(' ');
  const off = $derived(total.some((v) => v > YMAX) || ex.variance.some((v) => v > YMAX));
  const best = $derived(total.indexOf(Math.min(...total)));
  const yTicks = [0, 0.2, 0.4, 0.6];
</script>

<div class="widget bv-widget" data-degree={degree} data-n={n}>
  <Plot x={[0, 1]} y={Y} aspect={0.74} minHeight={230} maxHeight={380} pad={{ top: 10, right: 12, bottom: 28, left: 34 }} xLabel="x" yLabel="y"
    label={`The true curve in black, ${N} fitted polynomials of degree ${degree} in blue, and their mean in pink. At x equal to ${fmt(x0, 2)} the true value is ${fmt(fx0, 2)} and the mean of the fits is ${fmt(meanX0, 2)}.`}>
    {#snippet children(sc)}
      <g class="fits" opacity={fitOpacity} data-testid="bv-fits">
        {#each Array.from({ length: N }, (_, k) => k) as k (k)}
          <path class="fit" d={curve(fits, k * G, sc)} />
        {/each}
      </g>
      {#if showSet}
        <path class="fit one" d={curve(fits, 0, sc)} data-testid="bv-fit-one" />
        {#each set1.x as xi, i (i)}<circle class="pt" cx={sc.sx(xi)} cy={sc.sy(clamp(set1.y[i], -2.1, 2.1))} r="3.2" />{/each}
      {/if}
      <path class="truth" d={curve(XG.map(f), 0, sc)} />
      <path class="meanfit" d={curve(st.meanFit, 0, sc)} data-testid="bv-mean" />
      <line class="x0" x1={sc.sx(x0)} x2={sc.sx(x0)} y1={sc.box.top} y2={sc.box.bottom} />
      {#each valsAtX0 as v, k (k)}<circle class="spread" cx={sc.sx(x0)} cy={sc.sy(clamp(v, -2.1, 2.1))} r="2.2" />{/each}
      <line class="biasbar" x1={sc.sx(x0) + 6} x2={sc.sx(x0) + 6} y1={sc.sy(clamp(fx0, -2.1, 2.1))} y2={sc.sy(clamp(meanX0, -2.1, 2.1))} />
      <circle class="dot-true" cx={sc.sx(x0)} cy={sc.sy(fx0)} r="5" />
      <rect class="dot-mean" x={sc.sx(x0) - 4.5} y={sc.sy(clamp(meanX0, -2.1, 2.1)) - 4.5} width="9" height="9" />
      <g class="handle" tabindex="0" role="slider" aria-label="Position x0 where bias and variance are read out. Arrow keys move it; Shift moves it by ten steps."
        aria-valuemin="0.01" aria-valuemax="0.99" aria-valuenow={x0} aria-valuetext={`x0 = ${fmt(x0, 2)}`} data-testid="bv-handle"
        onkeydown={key} {@attach draggable(() => sc, (x) => setX(x))}>
        <rect x={sc.sx(x0) - 22} y={sc.box.top} width="44" height="26" fill="transparent" />
        <path class="grip" d={`M${sc.sx(x0) - 9} ${sc.box.top + 1}h18v12l-9 8l-9 -8z`} />
      </g>
    {/snippet}
  </Plot>
  <div class="legend">
    <span class="sw"><svg width="30" height="12" aria-hidden="true"><line x1="2" y1="6" x2="28" y2="6" class="truth" /></svg> true curve f</span>
    <span class="sw"><svg width="30" height="12" aria-hidden="true"><line x1="2" y1="6" x2="28" y2="6" class="fit sw-fit" /></svg> one fit per training set</span>
    <span class="sw"><svg width="30" height="12" aria-hidden="true"><line x1="2" y1="6" x2="28" y2="6" class="meanfit" stroke-dasharray="5 3" /></svg> mean of the fits</span>
    <span class="sw"><svg width="14" height="12" aria-hidden="true"><circle cx="7" cy="6" r="4.5" class="dot-true" /></svg> f(x₀)</span>
    <span class="sw"><svg width="14" height="12" aria-hidden="true"><rect x="2.5" y="1.5" width="9" height="9" class="dot-mean" /></svg> mean fit at x₀</span>
    <span class="sw"><svg width="14" height="12" aria-hidden="true"><circle cx="7" cy="6" r="3" class="spread" /></svg> each fit at x₀</span>
  </div>

  <div class="widget-controls two">
    <Slider label="Polynomial degree" bind:value={degree} min={0} max={9} step={1} digits={0} />
    <Slider label="Training sets drawn (N)" bind:value={N} min={1} max={50} step={1} digits={0} />
    <Slider label="Noise level σ" bind:value={sigma} min={0.1} max={0.6} step={0.05} digits={2} />
    <Slider label="Position x₀" value={x0} min={0.01} max={0.99} step={0.01} digits={2} oninput={(v) => setX(v)} />
  </div>
  <div class="widget-row" role="radiogroup" aria-label="Points per training set">
    <span class="lab">Points per set <i>n</i>:</span>
    {#each N_CHOICES as c (c)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={n === c} class:active={n === c} data-testid={`bv-n-${c}`} onclick={() => (n = c)}>{c}</button>
    {/each}
    <button type="button" class="btn btn-small" data-testid="bv-redraw" onclick={() => (seed = seed + 1)}>Draw new sets (seed {seed})</button>
  </div>
  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={showSet} data-testid="bv-showset" /> Show the points of training set 1 and its fit</label>
  </div>

  <div class="readouts" data-testid="bv-readouts">
    <div class="full">At x₀ = <b data-testid="bv-x0">{fmt(x0, 2)}</b>: true f(x₀) = <b data-testid="bv-f">{fmt(fx0, 3)}</b>; mean of the {N} fits = <b data-testid="bv-meanfit">{fmt(meanX0, 3)}</b>.</div>
    <table class="tbl" aria-label="Bias squared, variance and noise at x0 and averaged over x">
      <thead><tr><th></th><th>from the {N} sets</th><th>exact</th></tr></thead>
      <tbody>
        <tr class="grp"><th colspan="3">At the chosen x₀</th></tr>
        <tr><th>bias²</th><td data-testid="bv-b-est">{d3(rows.x0.est[0])}</td><td data-testid="bv-b-ex">{d3(rows.x0.exact[0])}</td></tr>
        <tr><th>variance</th><td data-testid="bv-v-est">{d3(rows.x0.est[1])}</td><td data-testid="bv-v-ex">{d3(rows.x0.exact[1])}</td></tr>
        <tr><th>noise σ²</th><td>{d3(noise)}</td><td data-testid="bv-noise">{d3(noise)}</td></tr>
        <tr class="sum"><th>sum</th><td data-testid="bv-s-est">{d3(sum(rows.x0.est))}</td><td data-testid="bv-s-ex">{d3(sum(rows.x0.exact))}</td></tr>
        <tr class="grp"><th colspan="3">Averaged over x (101 values from 0 to 1)</th></tr>
        <tr><th>bias²</th><td data-testid="bv-ab-est">{d3(rows.avg.est[0])}</td><td data-testid="bv-ab-ex">{d3(rows.avg.exact[0])}</td></tr>
        <tr><th>variance</th><td data-testid="bv-av-est">{d3(rows.avg.est[1])}</td><td data-testid="bv-av-ex">{d3(rows.avg.exact[1])}</td></tr>
        <tr><th>noise σ²</th><td>{d3(noise)}</td><td>{d3(noise)}</td></tr>
        <tr class="sum"><th>sum = expected test MSE</th><td data-testid="bv-as-est">{d3(sum(rows.avg.est))}</td><td data-testid="bv-as-ex">{d3(sum(rows.avg.exact))}</td></tr>
      </tbody>
    </table>
  </div>

  <div class="chart-box" bind:clientWidth={W}>
    <p class="chart-title">Averaged over x, exact values for each degree (the limit of very many training sets)</p>
    <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} role="img" data-testid="bv-chart"
      aria-label={`Chart against the degree. At degree ${degree}: bias squared ${fmt(ex.bias[degree], 3)}, variance ${fmt(ex.variance[degree], 3)}, total ${fmt(total[degree], 3)}. The lowest total is at degree ${best}.`}>
      <rect class="frame" x={cl} y={ct} width={bw} height={bh} />
      <g class="axes">
        {#each yTicks as t (t)}
          <line class="grid" x1={cl} x2={cl + bw} y1={cyv(t)} y2={cyv(t)} />
          <text x={cl - 5} y={cyv(t) + 4} text-anchor="end">{fmt(t, 1)}</text>
        {/each}
        {#each DEGREES as d (d)}<text x={cx(d)} y={ct + bh + 15} text-anchor="middle">{d}</text>{/each}
        <text class="axis-label" x={cl + bw} y={ch - 4} text-anchor="end">degree</text>
      </g>
      <rect class="band" x={cx(degree) - bw / 18} y={ct} width={bw / 9} height={bh} />
      <line class="noiseline" x1={cl} x2={cl + bw} y1={cyv(noise)} y2={cyv(noise)} />
      <polyline class="l-bias" points={poly(ex.bias)} fill="none" />
      <polyline class="l-var" points={poly(ex.variance)} fill="none" />
      <polyline class="l-tot" points={poly(total)} fill="none" />
      {#each DEGREES as d (d)}
        <rect class="m-bias" x={cx(d) - 3.5} y={cyv(ex.bias[d]) - 3.5} width="7" height="7" />
        <circle class="m-var" cx={cx(d)} cy={cyv(ex.variance[d])} r="3.6" />
        <path class="m-tot" d={`M${cx(d)} ${cyv(total[d]) - 5}l5 9h-10z`} />
      {/each}
    </svg>
    <div class="legend">
      <span class="sw"><svg width="26" height="12" aria-hidden="true"><line x1="1" y1="6" x2="25" y2="6" class="l-bias" /><rect x="9.5" y="2.5" width="7" height="7" class="m-bias" /></svg> bias²</span>
      <span class="sw"><svg width="26" height="12" aria-hidden="true"><line x1="1" y1="6" x2="25" y2="6" class="l-var" /><circle cx="13" cy="6" r="3.6" class="m-var" /></svg> variance</span>
      <span class="sw"><svg width="26" height="12" aria-hidden="true"><line x1="1" y1="6" x2="25" y2="6" class="l-tot" /><path d="M13 1l5 9h-10z" class="m-tot" /></svg> bias² + variance + noise</span>
      <span class="sw"><svg width="26" height="12" aria-hidden="true"><line x1="1" y1="6" x2="25" y2="6" class="noiseline" /></svg> noise σ²</span>
    </div>
    {#if off}<p class="floor-note" data-testid="bv-off">Values above {YMAX} are drawn at the top edge of the chart.</p>{/if}
    <p class="chart-note" data-testid="bv-best">Lowest total here: degree <b>{best}</b>, at <b>{fmt(total[best], 3)}</b>.</p>
  </div>
  <p class="widget-hint">The true curve is made up: f(x) = sin(2.4πx + 0.5). The {n} training inputs are fixed and equally spaced; each training set has fresh random noise. The first column is measured from the {N} sets drawn (bias² of their mean fit, variance of their fits); the second is the exact value that very many sets would give.</p>
</div>

<style>
  .lab { font-size: 0.9rem; font-weight: 600; }
  .fit { fill: none; stroke: var(--c-value); stroke-width: 1.4; }
  .fit.one { stroke-width: 2.2; opacity: 1; }
  .sw-fit { stroke-width: 2; }
  .pt { fill: var(--bg-elev); stroke: var(--text-muted); stroke-width: 1.6; }
  .truth { fill: none; stroke: var(--text); stroke-width: 2.6; }
  .meanfit { fill: none; stroke: var(--c-second); stroke-width: 3; stroke-dasharray: 7 4; }
  .x0 { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 3 3; }
  .spread { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 0.8; }
  .biasbar { stroke: var(--c-second); stroke-width: 3; }
  .dot-true { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2.6; }
  .dot-mean { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .handle { cursor: ew-resize; touch-action: none; }
  .grip { fill: var(--accent); stroke: var(--bg-elev); stroke-width: 1.5; }
  .handle:focus-visible .grip { stroke: var(--text); stroke-width: 2.5; }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.4rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sw svg { flex: none; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .chk { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; min-height: 44px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent); }
  .tbl { width: 100%; border-collapse: collapse; font-size: 0.88rem; margin-top: 0.4rem; grid-column: 1 / -1; }
  .tbl th, .tbl td { padding: 0.25rem 0.4rem; border-bottom: 1px solid var(--border); text-align: right; font-variant-numeric: tabular-nums; }
  .tbl th:first-child { text-align: left; font-weight: 600; }
  .tbl thead th { color: var(--text-muted); font-weight: 600; font-size: 0.8rem; }
  .tbl .grp th { text-align: left; background: var(--bg-sunken); color: var(--text-muted); font-size: 0.8rem; }
  .tbl .sum th, .tbl .sum td { border-top: 2px solid var(--border-strong, var(--border)); font-weight: 700; }
  .chart-box { margin-top: 0.8rem; }
  .chart-box svg { display: block; margin: 0 auto; max-width: 100%; font-family: var(--font-sans); }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12.5px; }
  .axes .grid { stroke: var(--border); stroke-width: 1; }
  .band { fill: var(--accent-soft); stroke: var(--accent); stroke-width: 1.2; }
  .l-bias { stroke: var(--c-second); stroke-width: 2.2; fill: none; }
  .l-var { stroke: var(--c-value); stroke-width: 2.2; fill: none; }
  .l-tot { stroke: var(--text); stroke-width: 2.6; fill: none; }
  .noiseline { stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 5 4; fill: none; }
  .m-bias { fill: var(--c-second); }
  .m-var { fill: var(--c-value); }
  .m-tot { fill: var(--text); }
  .chart-title { margin: 0.4rem 0.25rem 0.2rem; font-size: 0.85rem; color: var(--text-muted); }
  .chart-note { margin: 0.2rem 0.25rem 0; font-size: 0.9rem; }
  .floor-note { margin: 0.2rem 0.25rem 0; font-size: 0.8rem; color: var(--text-muted); font-style: italic; }
</style>
