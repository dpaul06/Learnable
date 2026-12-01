<script lang="ts">
  // P1.D13: "how often are you fooled". Model A has true accuracy 0.80 and model B has 0.80 + delta. Each study makes k comparisons,
  // each on two independent test sets of n examples, and counts how often the pooled z-test calls the gap significant (|z| > 1.96).
  // 1000 studies per run; the random numbers come from a seeded mulberry32 generator and nothing animates.
  import { fmt, niceTicks } from '../kit/math';
  import { BASE, DELTA_STEPS, K_CHOICES, K_MAX, M, N_STEPS, ZCUT, deltaOf, gapHistogram, normalPdf, plotHalf, seDiff, seNull, simulate, theoryAny, theoryReject } from './fooledModel';

  let { initialN = 1000, initialK = 1, initialDelta = 0 }: { initialN?: number; initialK?: number; initialDelta?: number } = $props();

  let nIdx = $state(Math.max(0, N_STEPS.indexOf(initialN)));
  let k = $state(initialK);
  let dIdx = $state(Math.round(initialDelta / 0.005));
  let seed = $state(7);

  const n = $derived(N_STEPS[nIdx]);
  const delta = $derived(deltaOf(dIdx));
  const pB = $derived(BASE + delta);
  const sim = $derived(simulate(seed, n, k, delta));
  const theta = $derived(theoryReject(n, delta));
  const anyTheory = $derived(theoryAny(theta, k));
  const se0 = $derived(seNull(n, BASE + delta / 2));
  const se1 = $derived(seDiff(n, BASE, pB));
  const half = $derived(plotHalf(n, delta));
  const H = $derived(gapHistogram(sim, half));
  const same = $derived(dIdx === 0);

  const pct = (v: number) => `${fmt(100 * v, 1)}%`;
  const pts = (v: number) => fmt(100 * v, 1);

  // ---- histogram geometry
  let w = $state(320);
  const HT = 230;
  const pad = { top: 12, right: 12, bottom: 50, left: 40 };
  const xmin = $derived(-H.half);
  const xmax = $derived(H.half);
  const x = (v: number) => pad.left + ((v - xmin) / (xmax - xmin)) * (w - pad.left - pad.right);
  const tops = $derived(H.plain.map((p, i) => p + H.flagged[i]));
  const curve = $derived.by(() => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 120; i++) {
      const v = xmin + ((xmax - xmin) * i) / 120;
      pts.push([v, M * H.width * normalPdf(v, delta, se1)]);
    }
    return pts;
  });
  const ymax = $derived.by(() => {
    const v = Math.max(...tops, ...curve.map((c) => c[1])) * 1.1;
    const ticks = niceTicks(0, v, 4);
    const top = ticks[ticks.length - 1];
    return top >= v ? top : top + (ticks[1] - ticks[0]);
  });
  const yTicks = $derived(niceTicks(0, ymax, 4));
  const y = (v: number) => HT - pad.bottom - (v / ymax) * (HT - pad.top - pad.bottom);
  const xTicks = $derived.by(() => {
    const t = niceTicks(xmin * 100, xmax * 100, 5).map((v) => v / 100);
    return t.filter((v) => v >= xmin && v <= xmax);
  });
  const curvePath = $derived(curve.map(([v, c], i) => `${i ? 'L' : 'M'}${x(v).toFixed(1)},${y(c).toFixed(1)}`).join(' '));
  const bandL = $derived(x(-ZCUT * se0));
  const bandR = $derived(x(ZCUT * se0));
  const uid = Math.random().toString(36).slice(2, 8);

  // ---- strip of the first 50 studies
  const STUDIES = 50;
  const COLS = 10;
  const cs = $derived(Math.max(18, Math.min(30, Math.floor((w - 24) / COLS) - 4)));
  const stripHit = $derived(
    Array.from({ length: STUDIES }, (_, s) => {
      for (let c = 0; c < k; c++) if (sim.sig[s * K_MAX + c]) return true;
      return false;
    }),
  );
  const stripCount = $derived(stripHit.filter(Boolean).length);

  const status = $derived.by(() => {
    if (same) {
      return `Same true accuracy ${fmt(BASE, 2)} for both models, so every significant result is a false alarm. Of ${M} studies of ${k} comparison${k === 1 ? '' : 's'} on ${n} test examples each, ${pct(sim.anyStudy)} had at least one false alarm (theory ${pct(anyTheory)}).`;
    }
    return `B is truly ${pts(delta)} points better (${fmt(pB, 3)} against ${fmt(BASE, 2)}). One comparison on ${n} test examples catches it ${pct(sim.perComparison)} of the time (theory ${pct(theta)}); the other ${pct(1 - sim.perComparison)} are misses (type II errors). ${k > 1 ? `With ${k} comparisons per study, ${pct(sim.anyStudy)} of studies catch it at least once (theory ${pct(anyTheory)}).` : ''}`;
  });
  const chartLabel = $derived(
    `Histogram of the observed accuracy gap, B minus A, in ${M} studies with ${n} test examples per model and a true gap of ${pts(delta)} points. The dashed band marks plus and minus 1.96 standard errors, ${pts(ZCUT * se0)} points. ${fmt(100 * (H.flagged.reduce((a, b) => a + b, 0) / M), 1)} percent of the first comparisons look significant.`,
  );

  const newSeed = () => (seed = seed + 1);
  function reset() {
    nIdx = Math.max(0, N_STEPS.indexOf(initialN));
    k = initialK;
    dIdx = Math.round(initialDelta / 0.005);
    seed = 7;
  }
</script>

<div class="widget fool">
  <p class="widget-title">How often are you fooled?</p>

  <div class="slider">
    <label for={`n-${uid}`}><span>Test examples per model, n</span><output for={`n-${uid}`} data-testid="n">{n}</output></label>
    <input id={`n-${uid}`} type="range" min="0" max={N_STEPS.length - 1} step="1" bind:value={nIdx} aria-valuetext={`${n} test examples per model`} data-testid="n-slider" />
    <div class="ends"><span>{N_STEPS[0]}</span><span>{N_STEPS[N_STEPS.length - 1].toLocaleString('en-US')}</span></div>
  </div>
  <div class="slider">
    <label for={`d-${uid}`}><span>True gap, B minus A</span><output for={`d-${uid}`} data-testid="delta">{same ? '0 (same models)' : `+${pts(delta)} points`}</output></label>
    <input id={`d-${uid}`} type="range" min="0" max={DELTA_STEPS - 1} step="1" bind:value={dIdx} aria-valuetext={same ? 'no true difference, both models 80 percent' : `B better by ${pts(delta)} points`} data-testid="delta-slider" />
    <div class="ends"><span>0: same models</span><span>+5 points</span></div>
  </div>

  <p class="row-label" id={`k-${uid}`}>Comparisons per study, k</p>
  <div class="chips" role="group" aria-labelledby={`k-${uid}`}>
    {#each K_CHOICES as c (c)}
      <button type="button" class="btn btn-small" aria-pressed={k === c} onclick={() => (k = c)}>{c}</button>
    {/each}
    <button type="button" class="btn btn-small" onclick={newSeed} data-testid="new-seed">New seed</button>
    <button type="button" class="btn btn-small" onclick={reset} data-testid="reset">Reset</button>
  </div>

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <div class="chart" bind:clientWidth={w}>
    <svg viewBox={`0 0 ${w} ${HT}`} width="100%" height={HT} role="img" aria-label={chartLabel} data-testid="chart">
      <defs>
        <pattern id={`hatch-${uid}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="5" height="5" style="fill: var(--c-second)" />
          <line x1="0" y1="0" x2="0" y2="5" style="stroke: var(--bg); stroke-width: 1.6" />
        </pattern>
      </defs>
      <g class="grid">
        {#each yTicks as t (t)}<line x1={pad.left} x2={w - pad.right} y1={y(t)} y2={y(t)} />{/each}
      </g>
      <rect class="band" x={bandL} y={pad.top} width={bandR - bandL} height={y(0) - pad.top} />
      <g class="axis">
        <line x1={pad.left} x2={w - pad.right} y1={y(0)} y2={y(0)} />
        <line x1={pad.left} x2={pad.left} y1={pad.top} y2={y(0)} />
        {#each yTicks as t (t)}<text x={pad.left - 6} y={y(t) + 4} text-anchor="end">{fmt(t, 0)}</text>{/each}
        {#each xTicks as t (t)}<text x={x(t)} y={y(0) + 21} text-anchor="middle">{fmt(100 * t, 1)}</text>{/each}
        <text class="title" x={(pad.left + w - pad.right) / 2} y={HT - 5} text-anchor="middle">observed gap, B minus A (accuracy points)</text>
      </g>
      {#each H.centers as c, i}
        {@const x0 = x(c - H.width / 2) + 0.5}
        {@const bw = Math.max(0.5, x(c + H.width / 2) - x(c - H.width / 2) - 1)}
        {#if H.plain[i] > 0}<rect class="bar" x={x0} y={y(H.plain[i])} width={bw} height={y(0) - y(H.plain[i])} />{/if}
        {#if H.flagged[i] > 0}<rect class="flag" x={x0} y={y(H.plain[i] + H.flagged[i])} width={bw} height={y(H.plain[i]) - y(H.plain[i] + H.flagged[i])} fill={`url(#hatch-${uid})`} />{/if}
      {/each}
      <line class="edge" x1={bandL} x2={bandL} y1={pad.top} y2={y(0)} />
      <line class="edge" x1={bandR} x2={bandR} y1={pad.top} y2={y(0)} />
      <line class="truth" x1={x(delta)} x2={x(delta)} y1={pad.top} y2={y(0)} />
      <path d={curvePath} class="curve" />
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw bar-sw"></span>looks the same</span>
    <span class="lg"><span class="sw flag-sw"></span>looks significant</span>
    <span class="lg"><span class="sw edge-sw"></span>±1.96 standard errors ({fmt(100 * ZCUT * se0, 1)} points)</span>
    <span class="lg"><span class="sw truth-sw"></span>true gap</span>
    <span class="lg"><span class="sw curve-sw"></span>Gaussian prediction</span>
  </p>
  {#if H.outside > 0}<p class="widget-hint" data-testid="outside">{H.outside} of the {M} gaps fall outside the picture and are not drawn.</p>{/if}

  <p class="row-label">The first {STUDIES} studies (each square is one study of {k} comparison{k === 1 ? '' : 's'})</p>
  <svg class="strip" viewBox={`0 0 ${COLS * (cs + 4) + 4} ${(STUDIES / COLS) * (cs + 4) + 4}`} width={COLS * (cs + 4) + 4} height={(STUDIES / COLS) * (cs + 4) + 4} role="img" aria-label={`${stripCount} of the first ${STUDIES} studies contain at least one significant comparison.`} data-testid="strip">
    {#each stripHit as hit, s}
      {@const cx = 4 + (s % COLS) * (cs + 4)}
      {@const cy = 4 + Math.floor(s / COLS) * (cs + 4)}
      {#if hit}
        <rect class="cell hit" x={cx} y={cy} width={cs} height={cs} rx="3" />
        <path class="cross" d={`M${cx + cs * 0.28},${cy + cs * 0.28} L${cx + cs * 0.72},${cy + cs * 0.72} M${cx + cs * 0.72},${cy + cs * 0.28} L${cx + cs * 0.28},${cy + cs * 0.72}`} />
      {:else}
        <rect class="cell miss" x={cx} y={cy} width={cs} height={cs} rx="3" />
      {/if}
    {/each}
  </svg>
  <p class="legend"><span class="lg">✕ filled: at least one significant result in the study. Empty: none. Here <b data-testid="strip-count">{stripCount}</b> of {STUDIES}.</span></p>

  <div class="readouts two" data-testid="readouts">
    <span>comparisons that look significant, simulated = <b data-testid="per-sim">{pct(sim.perComparison)}</b></span>
    <span>theory ({same ? 'the 5% level' : 'power'}) = <b data-testid="per-theory">{pct(theta)}</b></span>
    <span>studies with at least one, simulated = <b data-testid="any-sim">{pct(sim.anyStudy)}</b></span>
    <span>theory 1 − (1 − {fmt(theta, 3)})<sup>{k}</sup> = <b data-testid="any-theory">{pct(anyTheory)}</b></span>
    <span>average per study, simulated = <b data-testid="mean-sim">{fmt(sim.meanCount, 2)}</b></span>
    <span>theory k × {fmt(theta, 3)} = <b data-testid="mean-theory">{fmt(k * theta, 2)}</b></span>
    <span>gap needed to look significant = <b data-testid="cut">±{fmt(100 * ZCUT * se0, 1)}</b> points</span>
    <span>seed = <b data-testid="seed">{seed}</b></span>
  </div>
  <p class="widget-hint">Each comparison draws two independent test sets, one per model, and calls a gap significant when the pooled z-test gives |z| above 1.96. The k comparisons in a study are independent. Simulated shares come from {M} studies and wobble by up to about 3 points from one seed to the next; the theory values use the Gaussian approximation and do not change.</p>
</div>

<style>
  .slider { display: grid; gap: 0.15rem; min-width: 0; margin: 0.4rem 0.25rem 0; }
  label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 600; color: var(--accent); text-align: right; }
  input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .ends { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.8rem; color: var(--text-muted); }
  .row-label { margin: 0.7rem 0.25rem 0; font-size: 0.9rem; font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.4rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .chart { width: 100%; margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); max-width: 100%; }
  svg.strip { margin: 0.4rem 0.25rem 0; overflow: hidden; }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .band { fill: var(--c-value); opacity: 0.08; }
  .bar { fill: var(--c-value); opacity: 0.75; }
  .edge { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 5 3; }
  .truth { stroke: var(--c-good); stroke-width: 1.75; stroke-dasharray: 1 3; stroke-linecap: round; }
  .curve { fill: none; stroke: var(--text); stroke-width: 1.75; stroke-linejoin: round; }
  .cell.miss { fill: none; stroke: var(--c-neutral); stroke-width: 1.5; }
  .cell.hit { fill: var(--c-second); }
  .cross { stroke: var(--bg); stroke-width: 2.2; stroke-linecap: round; fill: none; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-right: 0.3rem; vertical-align: middle; }
  .bar-sw { background: var(--c-value); opacity: 0.75; }
  .flag-sw { background: repeating-linear-gradient(45deg, var(--c-second) 0 2px, var(--bg) 2px 4px); outline: 1px solid var(--c-second); }
  .edge-sw { height: 0; border-top: 2px dashed var(--text-muted); }
  .truth-sw { height: 0; border-top: 2px dotted var(--c-good); }
  .curve-sw { height: 2px; background: var(--text); }
  .readouts b { color: var(--c-value); }
</style>
