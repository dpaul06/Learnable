<script lang="ts">
  // P3.A9: slide a decision threshold through made-up scores and watch the confusion matrix, the metrics,
  // the ROC curve (with its area) and the precision-recall curve (with its average precision). A control sets
  // how many negatives there are per positive: the ROC curve and AUC stay put, precision and the PR curve move.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import {
    POS, NEG, RATIOS, N_NEG_POOL, N_POS, counts, metrics, rocPoints, prPoints, auc, averagePrecision, positiveRate,
  } from './thresholdMetricsFns';

  let t = $state(0.5);
  let ri = $state(0); // index into RATIOS
  let tab = $state<'roc' | 'pr'>('roc');

  const r = $derived(RATIOS[ri]);
  const c = $derived(counts(t, r));
  const m = $derived(metrics(c));
  const prev = $derived(positiveRate(r));

  const roc = rocPoints();
  const AUC = auc();
  const rocPath = roc.map((p) => [p.fpr, p.tpr] as [number, number]);
  const pr = $derived(prPoints(r));
  const AP = $derived(averagePrecision(r));
  const marker = $derived({ x: m.fpr, y: m.recall });
  const prMarker = $derived(m.precision === null ? null : { x: m.recall, y: m.precision });

  // Histogram: 20 bins of width 0.05; each bar is the share of its own class (so both classes are comparable).
  const BINS = 20;
  const hist = (a: number[]) => {
    const h = new Array(BINS).fill(0);
    for (const v of a) h[Math.min(BINS - 1, Math.floor(v * BINS))] += 1;
    return h.map((k) => k / a.length);
  };
  const hp = hist(POS);
  const hn = hist(NEG);
  const hmax = Math.ceil(Math.max(...hp, ...hn) * 20) / 20;

  const f3 = (v: number | null) => (v === null ? 'undefined' : fmt(v, 3));
  const pct = (v: number) => `${fmt(v * 100, v < 0.01 ? 1 : 0)}%`;
  const total = $derived(c.tp + c.fn + c.fp + c.tn);

  function onTabKey(e: KeyboardEvent) {
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      e.preventDefault();
      const next = e.key === 'Home' ? 'roc' : e.key === 'End' ? 'pr' : tab === 'roc' ? 'pr' : 'roc';
      tab = next;
      (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
    }
  }

  const poly = (pts: [number, number][], s: { sx: (v: number) => number; sy: (v: number) => number }) =>
    pts.map(([a, b]) => `${s.sx(a).toFixed(1)},${s.sy(b).toFixed(1)}`).join(' ');
</script>

<div class="widget tr-widget" data-testid="tr-widget">
  <p class="widget-title">Move the threshold through the scores</p>
  <p class="widget-hint">Made-up scores from a classifier: 100 positives and {N_NEG_POOL} negatives; the ratio below repeats every negative that many times in the counts, ROC and PR curves (not in the histogram). An example is called positive when its score is at least the threshold.</p>

  <p class="chart-title">Scores, as a share of each class</p>
  <Plot x={[0, 1]} y={[0, hmax]} aspect={0.42} minHeight={130} maxHeight={200} pad={{ top: 10, right: 12, bottom: 26, left: 34 }}
    label={`Two overlapping histograms of the scores, positives in blue and negatives in pink, with a vertical line at the threshold ${fmt(t, 2)}.`}>
    {#snippet children(s)}
      {#each hn as v, i (i)}
        {#if v > 0}<rect class="bar-n" x={s.sx(i / BINS) + 1} y={s.sy(v)} width={Math.max(1, s.sx(1 / BINS) - s.sx(0) - 2)} height={s.sy(0) - s.sy(v)} />{/if}
      {/each}
      {#each hp as v, i (i)}
        {#if v > 0}<rect class="bar-p" x={s.sx(i / BINS) + 1} y={s.sy(v)} width={Math.max(1, s.sx(1 / BINS) - s.sx(0) - 2)} height={s.sy(0) - s.sy(v)} />{/if}
      {/each}
      <line class="thr" data-testid="tr-thr-line" x1={s.sx(t)} x2={s.sx(t)} y1={s.box.top} y2={s.box.bottom} />
    {/snippet}
  </Plot>
  <p class="legend"><span class="sw sw-p" aria-hidden="true"></span>positives (blue) <span class="sw sw-n" aria-hidden="true"></span>negatives (pink) <span class="sw sw-t" aria-hidden="true"></span>threshold</p>

  <div class="controls">
    <Slider label="Threshold" bind:value={t} min={0} max={1} step={0.01} digits={2} />
    <fieldset class="ratio">
      <legend>Negatives per positive</legend>
      <div class="seg">
        {#each RATIOS as v, i (v)}
          <label class:on={ri === i}>
            <input type="radio" name="tr-ratio" value={i} checked={ri === i} onchange={() => (ri = i)} data-testid={`tr-ratio-${v}`} />
            <span>{v}:1<small>{pct(positiveRate(v))} positive</small></span>
          </label>
        {/each}
      </div>
    </fieldset>
  </div>

  <div class="cols">
    <div>
      <table class="cm" data-testid="tr-cm" aria-label="Confusion matrix">
        <colgroup><col class="c0" /><col /><col /></colgroup>
        <thead>
          <tr><td class="corner"></td><th scope="col">predicted positive</th><th scope="col">predicted negative</th></tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">actually positive</th>
            <td class="ok"><span class="tag">TP</span><b data-testid="tr-tp">{c.tp}</b></td>
            <td class="err"><span class="tag">FN</span><b data-testid="tr-fn">{c.fn}</b></td>
          </tr>
          <tr>
            <th scope="row">actually negative</th>
            <td class="err"><span class="tag">FP</span><b data-testid="tr-fp">{c.fp}</b></td>
            <td class="ok"><span class="tag">TN</span><b data-testid="tr-tn">{c.tn}</b></td>
          </tr>
        </tbody>
      </table>
      <p class="small">{total} examples; {pct(prev)} are positive.</p>
    </div>
    <dl class="metrics" data-testid="tr-metrics">
      <dt>Accuracy</dt><dd data-testid="tr-accuracy">{f3(m.accuracy)}</dd>
      <dt>Always say negative</dt><dd data-testid="tr-baseline">{f3(1 - prev)}</dd>
      <dt>Precision</dt><dd data-testid="tr-precision">{f3(m.precision)}</dd>
      <dt>Recall (TPR)</dt><dd data-testid="tr-recall">{f3(m.recall)}</dd>
      <dt>Specificity</dt><dd data-testid="tr-specificity">{f3(m.specificity)}</dd>
      <dt>FPR</dt><dd data-testid="tr-fpr">{f3(m.fpr)}</dd>
      <dt>F1</dt><dd data-testid="tr-f1">{f3(m.f1)}</dd>
    </dl>
  </div>

  <div class="tabs" role="tablist" aria-label="Curve" tabindex="-1" onkeydown={onTabKey}>
    <button role="tab" type="button" data-tab="roc" data-testid="tr-tab-roc" aria-selected={tab === 'roc'} tabindex={tab === 'roc' ? 0 : -1} class:on={tab === 'roc'} onclick={() => (tab = 'roc')}>ROC curve</button>
    <button role="tab" type="button" data-tab="pr" data-testid="tr-tab-pr" aria-selected={tab === 'pr'} tabindex={tab === 'pr' ? 0 : -1} class:on={tab === 'pr'} onclick={() => (tab = 'pr')}>Precision-recall curve</button>
  </div>

  {#if tab === 'roc'}
    <p class="chart-title">Vertical: recall (TPR). Horizontal: false positive rate (FPR).</p>
    <Plot x={[-0.02, 1.02]} y={[-0.02, 1.03]} aspect={0.8} minHeight={240} maxHeight={380} pad={{ top: 12, right: 14, bottom: 28, left: 36 }}
      label={`ROC curve with the area ${fmt(AUC, 3)} under it. The current point is at FPR ${f3(m.fpr)} and recall ${f3(m.recall)}.`}>
      {#snippet children(s)}
        <polygon class="area" points={`${s.sx(0)},${s.sy(0)} ${poly(rocPath, s)} ${s.sx(1)},${s.sy(0)}`} />
        <line class="diag" x1={s.sx(0)} y1={s.sy(0)} x2={s.sx(1)} y2={s.sy(1)} />
        <polyline class="curve" data-testid="tr-roc-curve" points={poly(rocPath, s)} />
        <circle class="ring" cx={s.sx(marker.x)} cy={s.sy(marker.y)} r="9" />
        <circle class="dot" data-testid="tr-roc-marker" cx={s.sx(marker.x)} cy={s.sy(marker.y)} r="5" />
      {/snippet}
    </Plot>
    <p class="readline" data-testid="tr-auc">AUC (blue area) = <b>{fmt(AUC, 3)}</b> for every ratio. The dashed line is random guessing, area 0.5.</p>
  {:else}
    <p class="chart-title">Vertical: precision. Horizontal: recall.</p>
    <Plot x={[-0.02, 1.02]} y={[-0.02, 1.03]} aspect={0.8} minHeight={240} maxHeight={380} pad={{ top: 12, right: 14, bottom: 28, left: 36 }}
      label={`Precision-recall curve for ${r} negatives per positive. The dashed line is the positive rate ${fmt(prev, 3)}. The average precision is ${fmt(AP, 3)}.`}>
      {#snippet children(s)}
        <line class="diag" x1={s.sx(0)} y1={s.sy(prev)} x2={s.sx(1)} y2={s.sy(prev)} />
        <polyline class="curve" data-testid="tr-pr-curve" points={poly(pr.map((p) => [p.recall, p.precision] as [number, number]), s)} />
        {#if prMarker}
          <circle class="ring" cx={s.sx(prMarker.x)} cy={s.sy(prMarker.y)} r="9" />
          <circle class="dot" data-testid="tr-pr-marker" cx={s.sx(prMarker.x)} cy={s.sy(prMarker.y)} r="5" />
        {/if}
      {/snippet}
    </Plot>
    <p class="readline" data-testid="tr-ap">Average precision = <b>{fmt(AP, 3)}</b>. The dashed line is the no-skill level, the positive rate {fmt(prev, 3)}.
      {#if !prMarker}No example is called positive at this threshold, so precision is undefined and there is no point to mark.{/if}</p>
  {/if}
</div>

<style>
  .chart-title { margin: 0.7rem 0.25rem 0.1rem; font-size: 0.85rem; color: var(--text-muted); }
  .bar-p { fill: color-mix(in srgb, var(--c-value) 55%, transparent); stroke: var(--c-value); stroke-width: 1.2; }
  .bar-n { fill: color-mix(in srgb, var(--c-second) 40%, transparent); stroke: var(--c-second); stroke-width: 1.2; }
  .thr { stroke: var(--text); stroke-width: 2.5; stroke-dasharray: 6 3; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.85rem; color: var(--text-muted); display: flex; flex-wrap: wrap; align-items: center; gap: 0.2rem 0.4rem; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-left: 0.4rem; border-radius: 2px; }
  .sw:first-child { margin-left: 0; }
  .sw-p { background: color-mix(in srgb, var(--c-value) 55%, transparent); border: 1.5px solid var(--c-value); }
  .sw-n { background: color-mix(in srgb, var(--c-second) 40%, transparent); border: 1.5px solid var(--c-second); }
  .sw-t { height: 0; width: 18px; border-top: 2.5px dashed var(--text); border-radius: 0; }
  .controls { display: grid; gap: 0.6rem; margin-top: 0.7rem; padding: 0 0.25rem; }
  fieldset.ratio { border: 0; margin: 0; padding: 0; min-width: 0; }
  .ratio legend { font-size: 0.9rem; font-weight: 600; padding: 0; margin-bottom: 0.2rem; }
  .seg { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.35rem; }
  .seg label { display: block; cursor: pointer; position: relative; }
  .seg input { position: absolute; opacity: 0; width: 1px; height: 1px; }
  .seg span { display: grid; place-items: center; text-align: center; min-height: 46px; padding: 0.2rem 0.15rem; border: 1.5px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-elev); font-weight: 700; font-size: 0.92rem; line-height: 1.2; }
  .seg small { display: block; font-weight: 500; font-size: 0.7rem; color: var(--text-muted); }
  .seg label.on span { border-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 15%, var(--bg-elev)); }
  .seg input:focus-visible + span { outline: 3px solid var(--text); outline-offset: 2px; }
  .cols { display: grid; gap: 0.8rem; margin-top: 0.8rem; padding: 0 0.25rem; align-items: start; }
  @media (min-width: 36rem) { .cols { grid-template-columns: 1.3fr 1fr; } }
  table.cm { border-collapse: separate; border-spacing: 4px; width: 100%; table-layout: fixed; }
  .cm th { font-size: 0.76rem; font-weight: 700; color: var(--text-muted); text-align: center; padding: 0.15rem; line-height: 1.2; }
  .cm tbody th { text-align: left; }
  .cm col.c0 { width: 27%; }
  .cm td.corner { border: 0; background: none; padding: 0; }
  .cm td { text-align: center; padding: 0.35rem 0.2rem; border-radius: var(--radius-sm); border: 1.5px solid; font-variant-numeric: tabular-nums; }
  .cm td.ok { border-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 14%, var(--bg-elev)); }
  .cm td.err { border-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .cm .tag { display: block; font-size: 0.72rem; font-weight: 700; color: var(--text-muted); }
  .cm b { font-size: 1.05rem; }
  .small { margin: 0.3rem 0 0; font-size: 0.82rem; color: var(--text-muted); }
  dl.metrics { margin: 0; display: grid; grid-template-columns: 1fr auto; gap: 0.1rem 0.8rem; padding: 0.55rem 0.75rem; background: var(--bg-sunken); border-radius: var(--radius-sm); font-size: 0.9rem; }
  dl.metrics dt { font-weight: 600; }
  dl.metrics dd { margin: 0; text-align: right; font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-weight: 600; }
  .tabs { display: flex; gap: 0.35rem; margin-top: 0.9rem; flex-wrap: wrap; }
  .tabs button { min-height: 44px; padding: 0.3rem 0.8rem; border: 1.5px solid var(--border-strong); border-radius: var(--radius-sm); background: var(--bg-elev); color: var(--text); font: inherit; font-weight: 700; font-size: 0.9rem; cursor: pointer; }
  .tabs button.on { border-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 15%, var(--bg-elev)); }
  .tabs button:focus-visible { outline: 3px solid var(--text); outline-offset: 2px; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 2.5; stroke-linejoin: round; }
  .area { fill: color-mix(in srgb, var(--c-value) 16%, transparent); stroke: none; }
  .diag { stroke: var(--c-neutral); stroke-width: 1.8; stroke-dasharray: 6 4; }
  .ring { fill: none; stroke: var(--text); stroke-width: 2; }
  .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .readline { margin: 0.3rem 0.25rem 0; font-size: 0.9rem; }
</style>
