<script lang="ts">
  // P1.D12: add outliers and watch the mean move while the median stays put.
  // A small made-up data set is drawn as a dot plot (dots that would overlap are stacked) with the mean and the median marked,
  // and a box plot under it. Every point can be dragged, moved with the arrow keys, or moved with the buttons.
  // Quantiles use linear interpolation (the default of np.percentile); the standard deviation divides by n - 1.
  import { fmt, niceTicks, clamp } from '../kit/math';
  import { MAX_POINTS, MIN_POINTS, PRESETS, type Preset, stackRows, statusText, summarize } from './descStats';

  let { initialPreset = 'symmetric' }: { initialPreset?: Preset['key'] } = $props();

  type Pt = { id: number; v: number };
  let presetKey = $state<Preset['key']>(initialPreset);
  const preset = $derived(PRESETS.find((p) => p.key === presetKey)!);

  let nextId = 0;
  const fresh = (p: Preset): Pt[] => p.values.map((v) => ({ id: nextId++, v }));
  // svelte-ignore state_referenced_locally
  let points = $state<Pt[]>(fresh(PRESETS.find((p) => p.key === initialPreset)!));
  const maxPt = (ps: Pt[]) => ps.reduce((a, b) => (b.v > a.v ? b : a)).id;
  // svelte-ignore state_referenced_locally
  let selectedId = $state<number>(maxPt(points));
  let announce = $state('');

  const start = $derived(summarize(preset.values));
  const now = $derived(summarize(points.map((p) => p.v)));
  const touched = $derived(
    points.length !== preset.values.length || [...points.map((p) => p.v)].sort((a, b) => a - b).join() !== [...preset.values].sort((a, b) => a - b).join(),
  );
  const status = $derived(statusText(start, now, preset, touched));
  const outlierSet = $derived(new Set(now.outliers.map((v) => v)));
  const selected = $derived(points.find((p) => p.id === selectedId) ?? points[0]);
  const sortedPts = $derived([...points].sort((a, b) => a.v - b.v || a.id - b.id));
  const selIndex = $derived(sortedPts.findIndex((p) => p.id === selected.id));

  // ---- geometry (the SVG's coordinates are its rendered pixels)
  let w = $state(320);
  const padL = 16;
  const padR = 16;
  const H = 240;
  const dotTop = 38;
  const dotBottom = 138;
  const boxY = 162;
  const boxH = 26;
  const axisY = 192;
  const RAD = 5.5;
  const plotW = $derived(Math.max(40, w - padL - padR));
  const X = (v: number) => padL + ((v - preset.lo) / (preset.hi - preset.lo)) * plotW;
  const ticks = $derived(niceTicks(preset.lo, preset.hi, w < 340 ? 4 : 6));

  const xs = $derived(points.map((p) => X(p.v)));
  const rows = $derived(stackRows(xs, 2 * RAD + 1));
  const nRows = $derived(Math.max(...rows) + 1);
  const rowH = $derived(nRows > 1 ? Math.min(2 * RAD + 1, (dotBottom - dotTop - 2 * RAD) / (nRows - 1)) : 2 * RAD + 1);
  const dotY = (i: number) => dotBottom - RAD - rows[i] * rowH;

  // marker labels: kept inside the plot by switching the text anchor near the edges
  function labelPos(v: number, text: string) {
    const half = text.length * 3.4;
    const x = X(v);
    if (x - half < padL) return { x: padL, anchor: 'start' };
    if (x + half > w - padR) return { x: w - padR, anchor: 'end' };
    return { x, anchor: 'middle' };
  }
  const meanText = $derived(`mean ${fmt(now.mean, 1)}`);
  const medText = $derived(`median ${fmt(now.median, 1)}`);
  const meanLab = $derived(labelPos(now.mean, meanText));
  const medLab = $derived(labelPos(now.median, medText));

  // ---- editing
  const commit = () => (announce = status);
  const setValue = (id: number, v: number) => {
    const val = clamp(Math.round(v), preset.lo, preset.hi);
    points = points.map((p) => (p.id === id ? { ...p, v: val } : p));
  };
  function choosePreset(k: Preset['key']) {
    presetKey = k;
    reset();
  }
  function reset() {
    points = fresh(preset);
    selectedId = maxPt(points);
    announce = '';
  }
  function addOutlier() {
    if (points.length >= MAX_POINTS) return;
    const id = nextId++;
    points = [...points, { id, v: preset.outlierAt }];
    selectedId = id;
    commit();
  }
  function removeSelected() {
    if (points.length <= MIN_POINTS) return;
    const i = selIndex;
    const rest = sortedPts.filter((p) => p.id !== selected.id);
    selectedId = rest[Math.min(i, rest.length - 1)].id;
    points = points.filter((p) => p.id !== selected.id);
    commit();
  }
  const nudge = (d: number) => {
    setValue(selected.id, selected.v + d);
    commit();
  };
  const step = (d: number) => {
    const j = clamp(selIndex + d, 0, sortedPts.length - 1);
    selectedId = sortedPts[j].id;
  };

  function onKey(e: KeyboardEvent, id: number) {
    const p = points.find((q) => q.id === id)!;
    const big = 10;
    let v: number | null = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') v = p.v - 1;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') v = p.v + 1;
    else if (e.key === 'PageDown') v = p.v - big;
    else if (e.key === 'PageUp') v = p.v + big;
    else if (e.key === 'Home') v = preset.lo;
    else if (e.key === 'End') v = preset.hi;
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      selectedId = id;
      removeSelected();
      return;
    }
    if (v === null) return;
    e.preventDefault();
    selectedId = id;
    setValue(id, v);
    commit();
  }

  let svgEl: SVGSVGElement | undefined = $state();
  let dragId = $state<number | null>(null);
  function valueAtPointer(e: PointerEvent) {
    const r = svgEl!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * w;
    return preset.lo + ((px - padL) / plotW) * (preset.hi - preset.lo);
  }
  function down(e: PointerEvent, id: number) {
    dragId = id;
    selectedId = id;
    (e.currentTarget as SVGElement).setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function move(e: PointerEvent, id: number) {
    if (dragId !== id) return;
    setValue(id, valueAtPointer(e));
  }
  function up(e: PointerEvent, id: number) {
    if (dragId !== id) return;
    dragId = null;
    (e.currentTarget as SVGElement).releasePointerCapture?.(e.pointerId);
    commit();
  }

  const uid = Math.random().toString(36).slice(2, 8);
  const chartLabel = $derived(
    `Dot plot of ${now.n} ${preset.what}, with the mean ${fmt(now.mean, 2)} and the median ${fmt(now.median, 2)} marked, and a box plot below it with quartiles ${fmt(now.q1, 2)} and ${fmt(now.q3, 2)}. ${now.outliers.length} point${now.outliers.length === 1 ? ' is' : 's are'} beyond the whiskers.`,
  );
  const dotLabel = (p: Pt, i: number) => `Point ${i + 1} of ${points.length}, value ${p.v}${outlierSet.has(p.v) ? ', beyond the whiskers' : ''}. Arrow keys move it by 1, Page Up and Page Down by 10.`;
</script>

<div class="widget omm">
  <p class="widget-title">Add outliers: mean versus median</p>

  <p class="row-label" id={`pl-${uid}`}>Data set (all numbers are made up)</p>
  <div class="chips" role="group" aria-labelledby={`pl-${uid}`}>
    {#each PRESETS as p}
      <button type="button" class="btn btn-small" aria-pressed={presetKey === p.key} onclick={() => choosePreset(p.key)}>{p.name}</button>
    {/each}
  </div>

  <div class="chips">
    <button type="button" class="btn btn-small btn-primary" disabled={points.length >= MAX_POINTS} onclick={addOutlier} data-testid="add">Add an outlier ({preset.outlierAt})</button>
    <button type="button" class="btn btn-small" disabled={points.length <= MIN_POINTS} onclick={removeSelected} data-testid="remove">Remove selected point</button>
    <button type="button" class="btn btn-small" onclick={reset} data-testid="reset">Reset</button>
  </div>

  <div class="status" data-testid="status">{status}</div>
  <div class="sr-only" aria-live="polite">{announce}</div>

  <div class="chart" bind:clientWidth={w}>
    <svg bind:this={svgEl} viewBox={`0 0 ${w} ${H}`} width="100%" height={H} role="group" aria-label={chartLabel} data-testid="chart">
      <g class="grid">
        {#each ticks as t (t)}<line x1={X(t)} x2={X(t)} y1={dotTop} y2={axisY} />{/each}
      </g>
      <g class="axis">
        <line x1={padL} x2={w - padR} y1={axisY} y2={axisY} />
        {#each ticks as t (t)}<text x={X(t)} y={axisY + 17} text-anchor="middle">{fmt(t, 0)}</text>{/each}
        <text class="title" x={(padL + w - padR) / 2} y={H - 4} text-anchor="middle">{preset.unit}</text>
      </g>

      <!-- mean and median -->
      <line class="meanline" x1={X(now.mean)} x2={X(now.mean)} y1={20} y2={dotBottom} />
      <line class="medline" x1={X(now.median)} x2={X(now.median)} y1={36} y2={dotBottom} />
      <text class="lab mean" x={meanLab.x} y={14} text-anchor={meanLab.anchor} data-testid="meanlabel">{meanText}</text>
      <text class="lab med" x={medLab.x} y={31} text-anchor={medLab.anchor} data-testid="medlabel">{medText}</text>

      <!-- box plot -->
      <g class="box" data-testid="box">
        <line class="whisker" x1={X(now.whiskerLo)} x2={X(now.q1)} y1={boxY} y2={boxY} />
        <line class="whisker" x1={X(now.q3)} x2={X(now.whiskerHi)} y1={boxY} y2={boxY} />
        <line class="whisker" x1={X(now.whiskerLo)} x2={X(now.whiskerLo)} y1={boxY - 7} y2={boxY + 7} />
        <line class="whisker" x1={X(now.whiskerHi)} x2={X(now.whiskerHi)} y1={boxY - 7} y2={boxY + 7} />
        <rect class="boxrect" x={X(now.q1)} y={boxY - boxH / 2} width={Math.max(1, X(now.q3) - X(now.q1))} height={boxH} />
        <line class="boxmed" x1={X(now.median)} x2={X(now.median)} y1={boxY - boxH / 2} y2={boxY + boxH / 2} />
        <path class="boxmean" d={`M${X(now.mean)},${boxY - 6} l6,6 l-6,6 l-6,-6 z`} />
        {#each now.outliers as v}<circle class="boxout" cx={X(v)} cy={boxY} r="4.5" />{/each}
      </g>

      <!-- dots -->
      {#each points as p, i (p.id)}
        {@const out = outlierSet.has(p.v)}
        <g
          class="dot"
          class:sel={p.id === selected.id}
          role="slider"
          tabindex={p.id === selected.id ? 0 : -1}
          aria-label={dotLabel(p, i)}
          aria-valuemin={preset.lo}
          aria-valuemax={preset.hi}
          aria-valuenow={p.v}
          aria-valuetext={`${p.v}`}
          data-v={p.v}
          onpointerdown={(e) => down(e, p.id)}
          onpointermove={(e) => move(e, p.id)}
          onpointerup={(e) => up(e, p.id)}
          onpointercancel={(e) => up(e, p.id)}
          onkeydown={(e) => onKey(e, p.id)}
          onfocus={() => (selectedId = p.id)}
        >
          <circle class="hit" cx={xs[i]} cy={dotY(i)} r="12" />
          {#if p.id === selected.id}<circle class="halo" cx={xs[i]} cy={dotY(i)} r={RAD + 3.5} />{/if}
          <circle class="vis" class:out cx={xs[i]} cy={dotY(i)} r={RAD} />
        </g>
      {/each}
    </svg>
  </div>

  <p class="legend">
    <span class="lg"><span class="sw sw-mean"></span>mean</span>
    <span class="lg"><span class="sw sw-med"></span>median</span>
    <span class="lg"><span class="sw sw-dot"></span>value</span>
    <span class="lg"><span class="sw sw-out"></span>beyond the whiskers</span>
  </p>
  <p class="widget-hint">Box: the middle half of the values (Q1 to Q3), with the median as its bar and the mean as a diamond. Whiskers reach the farthest value within 1.5 × IQR of the box.</p>

  <p class="row-label" id={`sl-${uid}`}>Selected point: value <b data-testid="selval">{selected.v}</b> (number {selIndex + 1} of {points.length} from the left)</p>
  <div class="chips" role="group" aria-labelledby={`sl-${uid}`}>
    <button type="button" class="btn btn-small" onclick={() => nudge(-10)} aria-label="Move the selected point 10 to the left">−10</button>
    <button type="button" class="btn btn-small" onclick={() => nudge(-1)} aria-label="Move the selected point 1 to the left">−1</button>
    <button type="button" class="btn btn-small" onclick={() => nudge(1)} aria-label="Move the selected point 1 to the right">+1</button>
    <button type="button" class="btn btn-small" onclick={() => nudge(10)} aria-label="Move the selected point 10 to the right">+10</button>
    <button type="button" class="btn btn-small" disabled={selIndex <= 0} onclick={() => step(-1)}>Select the one to its left</button>
    <button type="button" class="btn btn-small" disabled={selIndex >= points.length - 1} onclick={() => step(1)}>Select the one to its right</button>
  </div>

  <div class="readouts two" data-testid="readouts">
    <span>n = <b data-testid="n">{now.n}</b></span>
    <span>mean − median = <b data-testid="gap">{fmt(now.mean - now.median, 2)}</b></span>
    <span>mean = <b data-testid="mean">{fmt(now.mean, 2)}</b> <i class="was">(start {fmt(start.mean, 2)})</i></span>
    <span>median = <b data-testid="median">{fmt(now.median, 2)}</b> <i class="was">(start {fmt(start.median, 2)})</i></span>
    <span>sd (n − 1) = <b data-testid="sd">{fmt(now.sd, 2)}</b> <i class="was">(start {fmt(start.sd, 2)})</i></span>
    <span>IQR = <b data-testid="iqr">{fmt(now.iqr, 2)}</b> <i class="was">(start {fmt(start.iqr, 2)})</i></span>
    <span>MAD = <b data-testid="mad">{fmt(now.mad, 2)}</b> <i class="was">(start {fmt(start.mad, 2)})</i></span>
    <span>Q1, Q3 = <b data-testid="q1">{fmt(now.q1, 2)}</b>, <b data-testid="q3">{fmt(now.q3, 2)}</b></span>
    <span>min, max = <b data-testid="min">{fmt(now.min, 0)}</b>, <b data-testid="max">{fmt(now.max, 0)}</b></span>
    <span>beyond the whiskers = <b data-testid="nout">{now.outliers.length}</b></span>
  </div>
  <p class="widget-hint">
    Data: {preset.what}. Quartiles use linear interpolation, the default of NumPy's <code>np.percentile</code>. sd divides by n&nbsp;−&nbsp;1. MAD is the median of the distances to the median, not rescaled.
    You can drag a dot, or focus it and use the arrow keys (Page Up and Page Down move by 10, Delete removes it). At most {MAX_POINTS} points.
  </p>
</div>

<style>
  .row-label { margin: 0.7rem 0.25rem 0; font-size: 0.9rem; font-weight: 600; }
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.4rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .chart { width: 100%; margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); touch-action: pan-y; }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .lab { font-size: 12px; font-weight: 700; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 3.5px; stroke-linejoin: round; }
  .lab.mean { fill: var(--c-value); }
  .lab.med { fill: var(--c-second); }
  .meanline { stroke: var(--c-value); stroke-width: 2; }
  .medline { stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 5 3; }
  .dot { cursor: grab; touch-action: none; outline: none; }
  .dot:active { cursor: grabbing; }
  .dot .hit { fill: transparent; }
  .dot .vis { fill: var(--c-neutral); stroke: var(--bg-elev); stroke-width: 1; }
  .dot .vis.out { fill: var(--bg-elev); stroke: var(--c-bad); stroke-width: 2.5; }
  .dot .halo { fill: none; stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 2 2; }
  .dot:focus-visible .halo { stroke: var(--focus); stroke-width: 3; stroke-dasharray: none; }
  .whisker { stroke: var(--text-muted); stroke-width: 1.75; }
  .boxrect { fill: color-mix(in srgb, var(--c-neutral) 22%, var(--bg-elev)); stroke: var(--text-muted); stroke-width: 1.75; }
  .boxmed { stroke: var(--c-second); stroke-width: 3; }
  .boxmean { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; }
  .boxout { fill: var(--bg-elev); stroke: var(--c-bad); stroke-width: 2.5; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 16px; margin-right: 0.3rem; vertical-align: middle; }
  .sw-mean { border-top: 3px solid var(--c-value); }
  .sw-med { border-top: 3px dashed var(--c-second); }
  .sw-dot { width: 10px; height: 10px; border-radius: 50%; background: var(--c-neutral); }
  .sw-out { width: 10px; height: 10px; border-radius: 50%; border: 2.5px solid var(--c-bad); box-sizing: border-box; }
  .readouts b { color: var(--c-value); }
  .was { color: var(--text-muted); font-style: normal; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
