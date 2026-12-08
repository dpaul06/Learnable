<script lang="ts">
  // P10.B3: one power law drawn on linear axes and on log-log axes. The three laws are the fits of Kaplan et al. 2020 (Eq. 1.1 to 1.3).
  import Slider from '../kit/Slider.svelte';
  import { niceTicks } from '../kit/math';
  import { KAPLAN, PF_DAY, kaplanLossN, kaplanLossD, kaplanLossC, sci } from './ScalingLawsMath';

  type Law = {
    key: string; name: string; sym: string; alpha: number; f: (x: number) => number;
    lo: number; hi: number; // domain as log10 of x, from the range the paper's figures cover
    unit: string; scale: number; // linear axis shows x / scale, in these units
    xName: string; sci: (x: number) => string;
  };
  const laws: Law[] = [
    { key: 'n', name: 'Parameters N', sym: 'N', alpha: KAPLAN.alphaN, f: kaplanLossN, lo: 3, hi: 9, unit: 'millions of parameters', scale: 1e6, xName: 'parameters N', sci: (x) => sci(x, 1) },
    { key: 'd', name: 'Data D', sym: 'D', alpha: KAPLAN.alphaD, f: kaplanLossD, lo: 7, hi: 10.4, unit: 'billions of tokens', scale: 1e9, xName: 'tokens D', sci: (x) => sci(x, 1) },
    { key: 'c', name: 'Compute C', sym: 'C', alpha: KAPLAN.alphaC, f: (x) => kaplanLossC(x * PF_DAY), lo: -9, hi: 1, unit: 'PF-days', scale: 1, xName: 'compute (PF-days)', sci: (x) => sci(x, 1) },
  ];

  let li = $state(0);
  let loglog = $state(false);
  let pos = $state(6); // slider: log10 of x
  const law = $derived(laws[li]);
  const p = $derived(Math.min(law.hi, Math.max(law.lo, pos)));
  const x0 = $derived(Math.pow(10, p));
  const y0 = $derived(law.f(x0));

  function pick(i: number) {
    li = i;
    pos = Math.round((laws[i].lo + laws[i].hi) / 2);
  }

  // sampled curve, geometric spacing so that both axis types draw it accurately
  const pts = $derived(Array.from({ length: 241 }, (_, i) => {
    const e = law.lo + ((law.hi - law.lo) * i) / 240;
    const x = Math.pow(10, e);
    return { e, x, y: law.f(x) };
  }));
  const ymaxData = $derived(Math.max(...pts.map((q) => q.y)));
  const yminData = $derived(Math.min(...pts.map((q) => q.y)));

  let cw = $state(320);
  const CH = 250;
  const P = { l: 46, r: 14, t: 20, b: 44 };
  const yLinMax = $derived(Math.ceil(ymaxData + 0.01));
  const xLinMax = $derived(Math.pow(10, law.hi) / law.scale);
  const lyLo = $derived(Math.floor(Math.log10(yminData) * 10) / 10 - 0.02);
  const lyHi = $derived(Math.ceil(Math.log10(ymaxData) * 10) / 10 + 0.02);
  const px = (q: { e: number; x: number }) => loglog
    ? P.l + ((q.e - law.lo) / (law.hi - law.lo)) * (cw - P.l - P.r)
    : P.l + (q.x / law.scale / xLinMax) * (cw - P.l - P.r);
  const py = (y: number) => loglog
    ? P.t + ((lyHi - Math.log10(y)) / (lyHi - lyLo)) * (CH - P.t - P.b)
    : P.t + ((yLinMax - y) / yLinMax) * (CH - P.t - P.b);
  const here = $derived({ e: p, x: x0 });
  const xTicksLog = $derived(Array.from({ length: Math.floor(law.hi) - Math.ceil(law.lo) + 1 }, (_, i) => Math.ceil(law.lo) + i)
    .filter((e) => (law.hi - law.lo > 8 ? (e - Math.ceil(law.lo)) % 2 === 0 : true)));
  const xTicksLin = $derived(niceTicks(0, xLinMax, 4));
  const yTicksLog = $derived([1.5, 2, 3, 4, 5, 6, 8].filter((v) => Math.log10(v) > lyLo + 0.03 && Math.log10(v) < lyHi - 0.03));
  const yTicksLin = $derived(Array.from({ length: yLinMax + 1 }, (_, i) => i));
  const line = $derived(pts.map((q) => `${px(q).toFixed(1)},${py(q.y).toFixed(1)}`).join(' '));
  const fmtL = (v: number) => v.toFixed(2);
</script>

<div class="widget spl" data-testid="spl-root" data-law={law.key} data-loglog={loglog} data-x={x0} data-y={y0}>
  <p class="widget-title">One power law, two kinds of axes</p>
  <div class="widget-row" role="group" aria-label="Which law">
    {#each laws as l, i (l.key)}
      <button type="button" class="btn btn-small" class:active={li === i} aria-pressed={li === i} data-testid={`spl-law-${l.key}`} onclick={() => pick(i)}>{l.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Axes">
    <button type="button" class="btn btn-small" class:active={!loglog} aria-pressed={!loglog} data-testid="spl-linear" onclick={() => (loglog = false)}>Linear axes</button>
    <button type="button" class="btn btn-small" class:active={loglog} aria-pressed={loglog} data-testid="spl-loglog" onclick={() => (loglog = true)}>Log-log axes</button>
  </div>

  <div class="chart" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${cw} ${CH}`} width="100%" height={CH} role="img"
      aria-label={`Test loss against ${law.xName}, Kaplan et al. fit, on ${loglog ? 'log-log' : 'linear'} axes. At ${law.sym} = ${sci(x0, 1)} the loss is ${fmtL(y0)}.`}>
      <g class="grid">
        {#if loglog}
          {#each xTicksLog as e (e)}<line y1={P.t} y2={CH - P.b} x1={px({ e, x: 0 })} x2={px({ e, x: 0 })} />{/each}
          {#each yTicksLog as v (v)}<line x1={P.l} x2={cw - P.r} y1={py(v)} y2={py(v)} />{/each}
        {:else}
          {#each xTicksLin as t (t)}<line y1={P.t} y2={CH - P.b} x1={px({ e: 0, x: t * law.scale })} x2={px({ e: 0, x: t * law.scale })} />{/each}
          {#each yTicksLin as v (v)}<line x1={P.l} x2={cw - P.r} y1={py(v)} y2={py(v)} />{/each}
        {/if}
      </g>
      <g class="axes">
        {#if loglog}
          {#each xTicksLog as e (e)}<text x={px({ e, x: 0 })} y={CH - P.b + 16} text-anchor="middle">1e{e}</text>{/each}
          {#each yTicksLog as v (v)}<text x={P.l - 6} y={py(v) + 4} text-anchor="end">{v}</text>{/each}
        {:else}
          {#each xTicksLin as t (t)}<text x={px({ e: 0, x: t * law.scale })} y={CH - P.b + 16} text-anchor="middle">{t}</text>{/each}
          {#each yTicksLin as v (v)}<text x={P.l - 6} y={py(v) + 4} text-anchor="end">{v}</text>{/each}
        {/if}
        <text class="axis-label" x={(cw + P.l - P.r) / 2} y={CH - 4} text-anchor="middle">{loglog ? law.xName : law.unit} {loglog ? '(log scale)' : ''}</text>
        <text class="axis-label" x={P.l} y={P.t - 6}>test loss{loglog ? ' (log scale)' : ''}</text>
      </g>
      <line class="axisline" x1={P.l} x2={cw - P.r} y1={CH - P.b} y2={CH - P.b} />
      <line class="axisline" x1={P.l} x2={P.l} y1={P.t} y2={CH - P.b} />
      <polyline class="curve" points={line} data-testid="spl-curve" />
      <line class="drop" x1={px(here)} x2={px(here)} y1={py(y0)} y2={CH - P.b} />
      <circle class="now" cx={px(here)} cy={py(y0)} r="6.5" />
    </svg>
  </div>

  <Slider label={`Position on the ${law.sym} axis`} value={p} min={law.lo} max={law.hi} step={0.1} digits={1}
    format={() => `${law.sym} = ${sci(x0, 1)}${law.key === 'c' ? ' PF-days' : ''}`} oninput={(v) => (pos = v)} />

  <div class="readouts">
    <div>loss <b data-testid="spl-loss">{fmtL(y0)}</b> nats per token</div>
    <div>doubling {law.sym}: loss times <b data-testid="spl-x2">{Math.pow(2, -law.alpha).toFixed(3)}</b></div>
    <div>10 times more {law.sym}: loss times <b data-testid="spl-x10">{Math.pow(10, -law.alpha).toFixed(3)}</b></div>
    <div>slope of the log-log line: <b data-testid="spl-slope">{(-law.alpha).toFixed(3)}</b></div>
  </div>
  <p class="status" data-testid="spl-status" aria-live="polite">
    {#if loglog}
      On log-log axes the law is a straight line. Its slope is the exponent, minus {law.alpha}: every factor of 10 in {law.sym} multiplies the loss by the same number, {Math.pow(10, -law.alpha).toFixed(3)}, wherever you are on the line.
    {:else}
      On linear axes the same law is a curve that bends hard at the left and then looks almost flat. You cannot read the exponent from it, and the small values of {law.sym} are squeezed against the axis.
    {/if}
  </p>
  <p class="widget-hint">Kaplan et al. (2020), Eq. 1.1 to 1.3: their data and tokenizer, loss in nats per token, N without embeddings, compute in PF-days (8.64e19 FLOPs). Drawn over the range of their figures.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .chart { margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axes .axis-label { font-style: italic; font-weight: 600; font-size: 12.5px; }
  .axisline { stroke: var(--c-axis); stroke-width: 1.25; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2.5; stroke-linejoin: round; }
  .drop { stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 4 3; }
  .now { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 3; }
  .readouts b { color: var(--c-value); }
</style>
