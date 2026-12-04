<script lang="ts">
  // P7.4 signature widget: one random query and six random keys (entries from a standard normal, seeded), a slider for
  // d_k (the number of entries in a query) and a switch for the division by sqrt(d_k). It shows the scores, the softmax
  // weights, the size of the softmax Jacobian, and (once, for 300 seeded draws) the average largest weight at every d_k.
  // The numbers come from scaledAttnFns.ts. Nothing here is trained: the vectors are random on purpose.
  import { fmt } from '../kit/math';
  import {
    T_KEYS, D_VALUES, makeDraw, scores, softmax, jacobianSize, jacobianMax, largest, averages,
  } from './scaledAttnFns';

  const AX = 68; // half-width of the score axis: about 3 times sqrt(512)
  const dsAll = D_VALUES;
  const avgOff = averages(dsAll, false);
  const avgOn = averages(dsAll, true);

  let idx = $state(5); // d_k = 64
  let scaled = $state(false);
  let seed = $state(3);

  const d = $derived(dsAll[idx]);
  const draw = $derived(makeDraw(seed));
  const u = $derived(scores(draw, d, scaled));
  const a = $derived(softmax(u));
  const top = $derived(a.indexOf(largest(a)));
  const jac = $derived(jacobianSize(a));
  const jmax = jacobianMax(T_KEYS);
  const lo = $derived(Math.min(...u));
  const hi = $derived(Math.max(...u));
  const typical = $derived(scaled ? 1 : Math.sqrt(d));
  const pct = (v: number) => (v >= 0.9995 ? '100' : fmt(v * 100, 1));
  const num = (v: number) => (Math.abs(v) < 0.0005 ? '0' : fmt(v, 2));
  const wfmt = (v: number) => (v < 0.0005 ? '< 0.001' : v > 0.9995 ? '> 0.999' : v.toFixed(3));
  const jfmt = (v: number) => (v < 0.0005 ? '< 0.001' : v.toFixed(3));
  const sat = $derived(largest(a) >= 0.9);
  const flat = $derived(largest(a) <= 0.25);

  const statusLabel = $derived(sat ? 'Saturated.' : flat ? 'Flat.' : 'In between.');
  const status = $derived(
    sat
      ? `Key ${top + 1} gets ${pct(largest(a))}\u00a0% of the weight. The softmax is almost a hard maximum, so changing a score hardly changes any weight.`
      : flat
        ? `The largest weight is only ${pct(largest(a))}\u00a0%, not far from the equal share of ${pct(1 / T_KEYS)}\u00a0%.`
        : `Key ${top + 1} leads with ${pct(largest(a))}\u00a0%, and the other keys still get weight, so a change in a score still changes the weights.`,
  );

  // the line chart of average largest weight against d_k (x on a log scale)
  const CW = 320;
  const CH = 170;
  const L = 46;
  const R = 12;
  const TP = 10;
  const BT = 36;
  const xs = (i: number) => L + ((CW - L - R) * i) / (dsAll.length - 1);
  const ys = (v: number) => TP + (CH - TP - BT) * (1 - v);
  const line = (rows: { maxWeight: number }[]) => rows.map((r, i) => `${xs(i).toFixed(1)},${ys(r.maxWeight).toFixed(1)}`).join(' ');

  const bar = (v: number) => Math.max(-1, Math.min(1, v / AX));
  const newDraw = () => { seed += 1; };
</script>

<div class="widget sat" data-testid="sat-root" data-d={d} data-scaled={scaled} data-seed={seed} data-maxw={largest(a).toFixed(6)} data-jac={jac.toFixed(6)}>
  <div class="sat-controls">
    <label class="sat-slider">
      <span class="sat-lab"><span>Entries in a query, <i>d<sub>k</sub></i></span><output data-testid="sat-dk">{d}</output></span>
      <input type="range" min="0" max={dsAll.length - 1} step="1" bind:value={idx} data-testid="sat-slider" aria-valuetext={`d k equals ${d}`} />
    </label>
    <div class="widget-row" role="group" aria-label="Division of the scores by the square root of d k">
      <button type="button" class="btn btn-small" aria-pressed={!scaled} data-testid="sat-off" onclick={() => { scaled = false; }}>No scaling</button>
      <button type="button" class="btn btn-small" aria-pressed={scaled} data-testid="sat-on" onclick={() => { scaled = true; }}>Divide by √d<sub>k</sub></button>
      <button type="button" class="btn btn-small" data-testid="sat-new" onclick={newDraw}>New random draw</button>
    </div>
    <p class="sat-hint">Draw {seed}: one query and {T_KEYS} keys whose entries are random numbers with mean 0 and variance 1. Moving the slider only adds more entries to the same vectors.</p>
  </div>

  <ul class="sat-rows" aria-label="Scores and weights of the six keys">
    <li class="sat-head" aria-hidden="true"><span></span><span>score <small>(axis ±{AX})</small></span><span>softmax weight</span></li>
    {#each u as s, j (j)}
      <li class:top={j === top} data-testid={`sat-row-${j}`}>
        <span class="sat-k">key {j + 1}</span>
        <span class="sat-cell sb" aria-hidden="true">
          <span class="sat-scorebar"><span class="sat-zero"></span><span class="sat-fill" style={`left: ${s >= 0 ? 50 : 50 + bar(s) * 50}%; width: ${Math.abs(bar(s)) * 50}%`}></span></span>
        </span>
        <span class="sat-cell wb" aria-hidden="true"><span class="sat-wbar"><span class="sat-wfill" style={`width: ${a[j] * 100}%`}></span></span></span>
        <span class="sat-num" data-testid={`sat-score-${j}`}>{s >= 0 ? '+' : '−'}{fmt(Math.abs(s), 2)}</span>
        <span class="sat-num w" data-testid={`sat-w-${j}`}>{wfmt(a[j])}{j === top ? ' ▲' : ''}</span>
      </li>
    {/each}
  </ul>

  <ul class="readouts" aria-live="polite">
    <li><span>Typical size of a score</span><b data-testid="sat-typical">{scaled ? '1' : `√${d} = ${fmt(Math.sqrt(d), 2)}`}</b></li>
    <li><span>Scores in this draw</span><b data-testid="sat-range">{num(lo)} to {num(hi)}</b></li>
    <li><span>Largest weight</span><b data-testid="sat-maxw">{wfmt(largest(a))}</b></li>
    <li class="grad"><span>Size of the softmax gradient</span><b data-testid="sat-jac">{jfmt(jac)}</b></li>
  </ul>
  <p class="sat-hint">The gradient size is the sum of the absolute values of all {T_KEYS * T_KEYS} entries of the softmax Jacobian, <i>2(1 − Σ α²)</i>. It is {fmt(jmax, 2)} when all weights are equal, and 0 for a one-hot weight vector.</p>
  <p class="sat-status" data-testid="sat-status" aria-live="polite" class:warn={sat}><b>{statusLabel}</b> {status}</p>

  <p class="sat-title">Average over 300 random draws, for every <i>d<sub>k</sub></i></p>
  <svg viewBox={`0 0 ${CW} ${CH}`} class="sat-svg" role="img" data-testid="sat-chart"
    aria-label={`Average largest weight over 300 draws of ${T_KEYS} keys. Without scaling it rises from ${fmt(avgOff[0].maxWeight, 2)} at d k 2 to ${fmt(avgOff[avgOff.length - 1].maxWeight, 2)} at d k 512. With the division by the square root of d k it stays near ${fmt(avgOn[5].maxWeight, 2)}. Equal weights would be ${fmt(1 / T_KEYS, 2)}. The current d k is ${d}.`}>
    {#each [0, 0.25, 0.5, 0.75, 1] as g (g)}
      <line class="grid" x1={L} x2={CW - R} y1={ys(g)} y2={ys(g)} />
      <text class="tick" x={L - 5} y={ys(g) + 3} text-anchor="end">{g}</text>
    {/each}
    <line class="eq" x1={L} x2={CW - R} y1={ys(1 / T_KEYS)} y2={ys(1 / T_KEYS)} />
    <text class="eqlab" x={L + 4} y={ys(1 / T_KEYS) + 11}>equal weights {fmt(1 / T_KEYS, 2)}</text>
    {#each dsAll as dv, i (dv)}
      <text class="tick" x={xs(i)} y={CH - BT + 13} text-anchor="middle">{i % 2 === 0 ? dv : ''}</text>
    {/each}
    <text class="axis" x={(L + CW - R) / 2} y={CH - 6} text-anchor="middle">d<tspan dy="2.5" font-size="7.5">k</tspan><tspan dy="-2.5">&#160;(log scale)</tspan></text>
    <text class="axis" x="9" y={TP + 62} transform={`rotate(-90 9 ${TP + 62})`} text-anchor="middle">largest weight</text>
    <line class="now" x1={xs(idx)} x2={xs(idx)} y1={TP} y2={CH - BT} />
    <polyline class="ln off" points={line(avgOff)} />
    <polyline class="ln on" points={line(avgOn)} />
    {#each avgOff as r, i (r.d)}<rect class="mk off" x={xs(i) - 3.5} y={ys(r.maxWeight) - 3.5} width="7" height="7" />{/each}
    {#each avgOn as r, i (r.d)}<circle class="mk on" cx={xs(i)} cy={ys(r.maxWeight)} r="3.8" />{/each}
    <text class="lab off" x={CW - R} y={ys(0.74)} text-anchor="end">no scaling (squares)</text>
    <text class="lab on" x={CW - R} y={ys(0.3)} text-anchor="end">divided by √d<tspan dy="2.5" font-size="7.5">k</tspan><tspan dy="-2.5">&#160;(circles)</tspan></text>
  </svg>
  <p class="sat-hint">Dashed vertical line: the d<sub>k</sub> chosen above. Averages for the 6 keys of each draw: no scaling gives a largest weight of {fmt(avgOff[5].maxWeight, 2)} at d<sub>k</sub> = 64, scaling gives {fmt(avgOn[5].maxWeight, 2)}.</p>
</div>

<style>
  .sat-slider { display: grid; gap: 0.15rem; }
  .sat-lab { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .sat-lab output { font-family: var(--font-mono); color: var(--accent); font-variant-numeric: tabular-nums; }
  .sat-slider input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .sat-controls .widget-row { margin-top: 0.3rem; }
  .sat-hint { margin: 0.4rem 0 0; font-size: 0.82rem; color: var(--text-muted); }
  .sat button:focus-visible, .sat input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .sat-rows { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.15rem; }
  .sat-rows li { display: grid; grid-template-columns: 2.9rem minmax(0, 1fr) minmax(0, 1fr); grid-template-areas: 'k sb wb' '. sn wn'; column-gap: 0.4rem; row-gap: 0; align-items: center; padding: 0.2rem 0.25rem; border-radius: var(--radius-sm); }
  .sat-rows li.top { background: color-mix(in srgb, var(--c-value) 10%, transparent); }
  .sat-rows li.sat-head { grid-template-areas: 'k sb wb'; font-size: 0.74rem; color: var(--text-muted); }
  .sat-head small { font-size: 0.7rem; }
  .sat-k { grid-area: k; font-family: var(--font-mono); font-size: 0.8rem; }
  .sat-cell.sb { grid-area: sb; }
  .sat-cell.wb { grid-area: wb; }
  .sat-cell { display: block; min-width: 0; }
  .sat-scorebar, .sat-wbar { position: relative; display: block; height: 14px; background: var(--c-grid); border-radius: 3px; }
  .sat-zero { position: absolute; left: 50%; top: -2px; bottom: -2px; width: 1px; background: var(--c-axis); }
  .sat-fill { position: absolute; top: 0; bottom: 0; background: var(--c-value); border-radius: 2px; min-width: 2px; }
  .sat-wfill { position: absolute; left: 0; top: 0; bottom: 0; background: var(--c-value); border-radius: 3px; min-width: 2px; }
  .sat-num { font-family: var(--font-mono); font-size: 0.78rem; font-variant-numeric: tabular-nums; grid-area: sn; }
  .sat-num.w { grid-area: wn; font-weight: 700; }
  .readouts { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .readouts li.grad b { color: var(--c-grad); }
  .sat-status { margin: 0.5rem 0 0; padding: 0.15rem 0 0.15rem 0.6rem; border-left: 4px solid var(--c-neutral); font-size: 0.88rem; color: var(--text); }
  .sat-status.warn { border-left-color: var(--c-bad); }
  .sat-title { margin: 0.8rem 0 0; font-size: 0.88rem; font-weight: 600; }
  .sat-svg { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0 auto; }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .tick { font-size: 10px; fill: var(--text-muted); font-family: var(--font-mono); }
  .axis { font-size: 10px; fill: var(--text-muted); }
  .eq { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 2 3; }
  .eqlab { font-size: 9.5px; fill: var(--text-muted); }
  .now { stroke: var(--c-axis); stroke-width: 1.5; stroke-dasharray: 4 3; }
  .ln { fill: none; stroke-width: 2; }
  .ln.off { stroke: var(--c-second); }
  .ln.on { stroke: var(--c-value); }
  .mk.off { fill: var(--c-second); }
  .mk.on { fill: var(--c-value); }
  .lab { font-size: 10px; font-weight: 600; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 3px; stroke-linejoin: round; }
  .lab.off { fill: var(--c-second); }
  .lab.on { fill: var(--c-value); }
  :global(html[data-lite='true']) .sat * { transition: none; animation: none; }
</style>
