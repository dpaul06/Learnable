<script lang="ts">
  // P10.D5 signature visual: accuracy against the thinking budget, in a SIMULATION with invented problems.
  // Numbers come from thinkingBudgetData.json (scripts/p10-d5-thinking-budget-sim.py); nothing here is a real model.
  import Slider from '../kit/Slider.svelte';
  import data from './thinkingBudgetData.json';
  import { TOKENS_PER_SAMPLE, MIX_NAMES, SPREAD_NAMES, METHODS, gainText, tokensText, type MixKey, type SpreadKey } from './thinkingBudgetFns';

  const ks: number[] = data.ks;
  let mix = $state<MixKey>('mixed');
  let spread = $state<SpreadKey>('scattered');
  let ki = $state(5); // index into ks: starts at k = 8

  const k = $derived(ks[ki]);
  const curves = $derived((data.mixes as any)[mix].curves[spread] as Record<string, number[]>);
  const at = (name: string) => curves[name][ki];
  const pct = (v: number) => (v * 100).toFixed(1) + '%';

  let cw = $state(320);
  const CH = 250;
  const P = { l: 44, r: 14, t: 14, b: 44 };
  const X = (kk: number) => P.l + (Math.log2(kk) / 6) * (cw - P.l - P.r);
  const Y = (v: number) => P.t + (1 - v) * (CH - P.t - P.b);
  const line = (name: string) => ks.map((kk, i) => `${X(kk).toFixed(1)},${Y(curves[name][i]).toFixed(1)}`).join(' ');
  const xTicks = [1, 2, 4, 8, 16, 32, 64];
  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  const summary = $derived(
    `Simulated accuracy against the number of samples k, for ${MIX_NAMES[mix].toLowerCase()} problems with ${SPREAD_NAMES[spread].toLowerCase()} wrong answers. At k = ${k}: pass at k ${pct(at('pass'))}, majority vote ${pct(at('vote'))}, best of k with a verifier ${pct(at('verifier'))}.`
  );
  const gain = $derived(gainText(ks, ki, curves, spread));
</script>

<div class="widget tb" data-testid="tb-root" data-mix={mix} data-spread={spread} data-k={k}
  data-pass={at('pass')} data-vote={at('vote')} data-verifier={at('verifier')}>
  <p class="widget-title">Accuracy against thinking budget</p>
  <p class="sim" data-testid="tb-sim"><b>Simulated.</b> The problems and the samples are invented. No language model was run.</p>

  <div class="widget-row" role="group" aria-label="Mix of problems">
    {#each Object.keys(MIX_NAMES) as m (m)}
      <button type="button" class="btn btn-small" class:active={mix === m} aria-pressed={mix === m} data-testid={`tb-mix-${m}`} onclick={() => (mix = m as MixKey)}>{MIX_NAMES[m as MixKey]}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="What the wrong answers look like">
    {#each Object.keys(SPREAD_NAMES) as s (s)}
      <button type="button" class="btn btn-small" class:active={spread === s} aria-pressed={spread === s} data-testid={`tb-spread-${s}`} onclick={() => (spread = s as SpreadKey)}>{SPREAD_NAMES[s as SpreadKey]}</button>
    {/each}
  </div>

  <div class="chart" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${cw} ${CH}`} width="100%" height={CH} role="img" aria-label={summary}>
      <g class="grid">
        {#each xTicks as t (t)}<line x1={X(t)} x2={X(t)} y1={P.t} y2={CH - P.b} />{/each}
        {#each yTicks as v (v)}<line x1={P.l} x2={cw - P.r} y1={Y(v)} y2={Y(v)} />{/each}
      </g>
      <g class="axes">
        {#each xTicks as t (t)}<text x={X(t)} y={CH - P.b + 16} text-anchor="middle">{t}</text>{/each}
        {#each yTicks as v (v)}<text x={P.l - 6} y={Y(v) + 4} text-anchor="end">{Math.round(v * 100)}</text>{/each}
        <text class="axis-label" x={(cw + P.l - P.r) / 2} y={CH - 6} text-anchor="middle">samples k (log scale)</text>
        <text class="axis-label" x={P.l} y={P.t - 3}>accuracy (%)</text>
      </g>
      <line class="axisline" x1={P.l} x2={cw - P.r} y1={CH - P.b} y2={CH - P.b} />
      <line class="axisline" x1={P.l} x2={P.l} y1={P.t} y2={CH - P.b} />
      <line class="drop" x1={X(k)} x2={X(k)} y1={P.t} y2={CH - P.b} />
      <polyline class="curve pass" points={line('pass')} />
      <polyline class="curve vote" points={line('vote')} />
      <polyline class="curve ver" points={line('verifier')} />
      <circle class="dot pass" cx={X(k)} cy={Y(at('pass'))} r="6" />
      <rect class="dot vote" x={X(k) - 5.5} y={Y(at('vote')) - 5.5} width="11" height="11" />
      <path class="dot ver" d={`M ${X(k)} ${Y(at('verifier')) - 7} L ${X(k) + 6.5} ${Y(at('verifier')) + 5} L ${X(k) - 6.5} ${Y(at('verifier')) + 5} Z`} />
    </svg>
  </div>

  <ul class="legend" aria-label="Legend">
    <li><svg width="34" height="12" aria-hidden="true"><line x1="1" x2="33" y1="6" y2="6" class="curve pass" /><circle cx="17" cy="6" r="4" class="dot pass" /></svg> pass at k</li>
    <li><svg width="34" height="12" aria-hidden="true"><line x1="1" x2="33" y1="6" y2="6" class="curve vote" /><rect x="12" y="1" width="10" height="10" class="dot vote" /></svg> majority vote</li>
    <li><svg width="34" height="12" aria-hidden="true"><line x1="1" x2="33" y1="6" y2="6" class="curve ver" /><path d="M 17 0.5 L 23 11 L 11 11 Z" class="dot ver" /></svg> best of k, verifier</li>
  </ul>

  <Slider label="Samples k" value={ki} min={0} max={ks.length - 1} step={1} digits={0} format={() => `k = ${k}`} oninput={(v) => (ki = v)} />

  <table class="readout" data-testid="tb-table">
    <thead><tr><th scope="col">Method at k = {k}</th><th scope="col">Accuracy</th></tr></thead>
    <tbody>
      {#each METHODS as m (m.key)}
        <tr><th scope="row">{m.name}</th><td class="num" data-testid={`tb-${m.key}`}>{pct(at(m.key))}</td></tr>
      {/each}
    </tbody>
  </table>
  <p class="cost" data-testid="tb-cost">Cost: {k} {k === 1 ? 'sample' : 'samples'} × {TOKENS_PER_SAMPLE} tokens = <b>{tokensText(k)}</b> tokens (the {TOKENS_PER_SAMPLE} is an assumed length, the same for every sample).</p>
  <p class="status" data-testid="tb-status" aria-live="polite">{gain}</p>
  <p class="widget-hint">Simulation: {data.nproblems.toLocaleString('en-US')} invented problems per mix, seed {data.seed}. A sample is right with a chance p that differs by problem ({MIX_NAMES[mix]}: mean p = {(data.mixes as any)[mix].mean_p}). A wrong sample gives one of {data.nwrong} wrong answers. Vote ties are broken at random. The verifier accepts {Math.round(data.tpr * 100)}% of right and {Math.round(data.fpr * 100)}% of wrong samples.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .sim { margin: 0 0 0.5rem; padding: 0.25rem 0.5rem; border: 1px solid var(--border); border-left: 4px solid var(--text-muted); background: var(--bg-elev); color: var(--text); font-size: 0.88rem; }
  .chart { margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axes .axis-label { font-style: italic; font-weight: 600; font-size: 12.5px; }
  .axisline { stroke: var(--c-axis); stroke-width: 1.25; }
  .drop { stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 4 3; }
  .curve { fill: none; stroke-width: 2.5; stroke-linejoin: round; }
  .curve.pass { stroke: var(--c-value); }
  .curve.vote { stroke: var(--c-second); stroke-dasharray: 7 4; }
  .curve.ver { stroke: var(--text); stroke-dasharray: 2 4; stroke-linecap: round; }
  .dot { stroke-width: 2.5; }
  .dot.pass { fill: var(--bg-elev); stroke: var(--c-value); }
  .dot.vote { fill: var(--bg-elev); stroke: var(--c-second); }
  .dot.ver { fill: var(--bg-elev); stroke: var(--text); }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; margin: 0.3rem 0 0.4rem; padding: 0; font-size: 0.85rem; }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .readout { width: 100%; border-collapse: collapse; font-size: 0.85rem; margin-top: 0.5rem; }
  .readout th, .readout td { border: 1px solid var(--border); padding: 0.25rem 0.4rem; text-align: left; vertical-align: top; }
  .readout thead th { background: var(--bg-elev); }
  .readout .num { font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-weight: 700; white-space: nowrap; }
  .cost, .status { font-size: 0.88rem; margin: 0.4rem 0; }
</style>
