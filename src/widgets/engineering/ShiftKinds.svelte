<script lang="ts">
  // P12.5: data drift against concept drift. A fixed model (predict 1 when x is above the cut) meets four made-up situations.
  // Numbers come from driftData.json (scripts/p12-5-drift.py, seed 1251).
  import D from './driftData.json';

  const C = D.concept;
  const SC = C.scenarios;
  const THR = 0.1;
  let k = $state(1);
  const s = $derived(SC[k]);
  const alarm = $derived(s.psi >= THR);
  const dropped = $derived(s.acc < C.train_acc - 0.05);
  const verdict = $derived(
    !alarm && !dropped ? 'No alarm and accuracy is as before.'
      : alarm && !dropped ? 'The input alarm fires, but accuracy is fine: the data moved with no harm to accuracy.'
      : alarm && dropped ? 'The input alarm fires and accuracy fell: the alarm was right.'
      : 'No input alarm, yet accuracy fell: only labels reveal it.');

  const W = 326, H = 150, L = 8, R = 8, T0 = 8, B = 38;
  const E = C.b_edges as number[];
  const NB = E.length - 1;
  const xs = (x: number) => L + ((x - E[0]) / (E[NB] - E[0])) * (W - L - R);
  const bw = (W - L - R) / NB;
  const ymax = 0.5;
  const yy = (v: number) => H - B - (Math.min(v, ymax) / ymax) * (H - B - T0);
  const pct = (v: number) => `${(100 * v).toFixed(1)}%`;
</script>

<div class="widget sk" data-testid="sk-root" data-k={k} data-psi={s.psi} data-acc={s.acc} data-alarm={alarm} data-dropped={dropped}>
  <div class="widget-row" role="group" aria-label="Situation">
    {#each SC as c, i (c.key)}
      <button type="button" class="btn" class:active={k === i} aria-pressed={k === i} data-testid={`sk-${c.key}`} onclick={() => (k = i)}>{c.title}</button>
    {/each}
  </div>
  <svg viewBox={`0 0 ${W} ${H}`} role="img" data-testid="sk-plot"
    aria-label={`Histogram of the input x. The true rule says label 1 for x between ${s.rule[0]} and ${s.rule[1]}. The model says 1 for x above ${C.cut.toFixed(2)}.`}>
    {#each s.hist as v, i (i)}
      <rect class="live" x={L + i * bw + 1} y={yy(v)} width={bw - 2} height={H - B - yy(v)} />
    {/each}
    <polyline class="ref" points={C.ref_hist.map((v, i) => `${(L + i * bw + 1).toFixed(1)},${yy(v).toFixed(1)} ${(L + (i + 1) * bw - 1).toFixed(1)},${yy(v).toFixed(1)}`).join(' ')} />
    <line class="axis" x1={L} x2={W - R} y1={H - B} y2={H - B} />
    {#each [-2, 0, 2, 4] as t (t)}<text class="tk" x={xs(t)} y={H - B + 12} text-anchor="middle">{t}</text>{/each}
    <rect class="rule" x={xs(s.rule[0])} y={H - B + 17} width={xs(Math.min(s.rule[1], 5)) - xs(s.rule[0])} height="6" />
    <text class="tk" x={L} y={H - B + 21} >truth: 1</text>
    <rect class="model" x={xs(C.cut)} y={H - B + 27} width={xs(5) - xs(C.cut)} height="6" />
    <text class="tk" x={L} y={H - B + 33}>model: 1</text>
    <text class="tk" x={W - R} y={T0 + 8} text-anchor="end">outline: training inputs</text>
    <text class="tkv" x={W - R} y={T0 + 20} text-anchor="end">blue bars: inputs now</text>
  </svg>
  <dl class="read" data-testid="sk-read">
    <dt>Input alarm (PSI at least {THR.toFixed(1)})</dt><dd data-testid="sk-psi"><strong>{s.psi.toFixed(3)}</strong>: {alarm ? 'alarm ▲' : 'quiet'}</dd>
    <dt>Share the model calls 1</dt><dd data-testid="sk-pred">{pct(C.train_pred_pos)} before, {pct(s.pred_pos)} now</dd>
    <dt>Share that is truly 1</dt><dd data-testid="sk-true">{pct(C.train_true_pos)} before, {pct(s.true_pos)} now</dd>
    <dt>Accuracy</dt><dd data-testid="sk-acc"><strong>{pct(s.acc)}</strong> now, {pct(C.train_acc)} on training-like data</dd>
  </dl>
  <p class="verdict" data-testid="sk-verdict">{verdict}</p>
</div>

<style>
  svg { display: block; width: 100%; max-width: 360px; height: auto; margin: 0.3rem auto; background: var(--bg-sunken); border-radius: var(--radius-sm); }
  .live { fill: var(--c-value); opacity: 0.75; }
  .ref { fill: none; stroke: var(--text); stroke-width: 1.5; }
  .axis { stroke: var(--border-strong); }
  .rule { fill: none; stroke: var(--text); stroke-width: 2; }
  .btn.active { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .model { fill: var(--c-second); }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .tkv { font-size: 10.5px; fill: var(--c-value); font-weight: 600; }
  .read { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr); gap: 0.2rem 0.7rem; margin: 0.3rem 0 0; font-size: 0.9rem; }
  .read dt { font-weight: 700; color: var(--text-muted); }
  .read dd { margin: 0; font-variant-numeric: tabular-nums; }
  .verdict { margin: 0.4rem 0 0; font-weight: 600; }
</style>
