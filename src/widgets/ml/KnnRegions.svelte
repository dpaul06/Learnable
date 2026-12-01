<script lang="ts">
  // P3.B1 signature widget: a 2-D plane of labelled points. The decision regions are what k-nearest neighbours
  // would predict at every spot, redrawn when k, the distance or the points change. All data are made up.
  import Slider from '../kit/Slider.svelte';
  import { PRESETS, type Pt } from './knnPresets';
  import { G, SIDE, nearest, vote, predictGrid, accuracy, runsOfRow, type Metric } from './knnFns';

  const NAMES = ['blue circles', 'pink squares', 'amber triangles'];
  const GLYPH = ['●', '■', '▲'];
  const MAX_ADDED = 60;

  let presetId = $state('blobs2');
  let added = $state<Pt[]>([]);
  let k = $state(1);
  let allMode = $state(false); // k = number of points
  let metric = $state<Metric>('l2');
  let cls = $state(0);
  let mode = $state<'add' | 'probe'>('add');
  let showTest = $state(true);
  let qx = $state(5);
  let qy = $state(5);
  let cw = $state(340);

  const preset = $derived(PRESETS.find((p) => p.id === presetId));
  const base = $derived<Pt[]>(preset ? preset.train : []);
  const test = $derived<Pt[]>(preset ? preset.test : []);
  const pts = $derived<Pt[]>([...base, ...added]);
  const n = $derived(pts.length);
  const kEff = $derived(allMode ? n : Math.min(k, Math.max(n, 1)));
  const maxOdd = $derived(Math.max(1, n % 2 === 1 ? n : n - 1));
  const sliderMax = $derived(Math.max(1, Math.min(maxOdd, 41)));

  const grid = $derived(predictGrid(pts, kEff, metric));
  const gridStr = $derived(Array.from(grid).join(''));
  const trainAcc = $derived(accuracy(pts, pts, kEff, metric));
  const testAcc = $derived(test.length ? accuracy(pts, test, kEff, metric) : null);

  const S = $derived(Math.max(240, Math.min(cw, 480)));
  const cell = $derived(S / G);
  const px = (x: number) => (x / SIDE) * S;
  const py = (y: number) => S - (y / SIDE) * S;
  const rows = $derived(Array.from({ length: G }, (_, r) => runsOfRow(grid, r)));

  // The probe (query) point and its neighbours
  const qnn = $derived(n ? nearest(pts, qx, qy, kEff, metric) : []);
  const qcls = $derived(n ? vote(pts, qnn) : -1);
  const qvotes = $derived([0, 1, 2].map((c) => qnn.filter((i) => pts[i][2] === c).length));
  const showLines = $derived(qnn.length <= 15);

  function choosePreset(id: string) {
    presetId = id;
    added = [];
    allMode = false;
  }
  function setK(v: number) {
    allMode = false;
    k = v;
  }
  function clamp(v: number) {
    return Math.min(SIDE - 0.05, Math.max(0.05, v));
  }
  function addAt(x: number, y: number) {
    if (added.length >= MAX_ADDED) return;
    added = [...added, [Math.round(x * 100) / 100, Math.round(y * 100) / 100, cls]];
  }
  function toData(e: PointerEvent, el: SVGSVGElement) {
    const r = el.getBoundingClientRect();
    return { x: clamp(((e.clientX - r.left) / r.width) * SIDE), y: clamp(SIDE - ((e.clientY - r.top) / r.height) * SIDE) };
  }
  let down: { x: number; y: number; t: number } | null = null;
  function onDown(e: PointerEvent) {
    const el = e.currentTarget as SVGSVGElement;
    down = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (mode === 'probe') {
      el.setPointerCapture(e.pointerId);
      const p = toData(e, el);
      qx = p.x;
      qy = p.y;
    }
  }
  function onMove(e: PointerEvent) {
    if (mode === 'probe' && down && e.buttons) {
      const p = toData(e, e.currentTarget as SVGSVGElement);
      qx = p.x;
      qy = p.y;
    }
  }
  function onUp(e: PointerEvent) {
    if (mode === 'add' && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 8) {
      const p = toData(e, e.currentTarget as SVGSVGElement);
      qx = p.x;
      qy = p.y;
      addAt(p.x, p.y);
    }
    down = null;
  }
  function onKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 1 : 0.25;
    if (e.key === 'ArrowLeft') qx = clamp(qx - step);
    else if (e.key === 'ArrowRight') qx = clamp(qx + step);
    else if (e.key === 'ArrowUp') qy = clamp(qy + step);
    else if (e.key === 'ArrowDown') qy = clamp(qy - step);
    else if ((e.key === 'Enter' || e.key === ' ') && mode === 'add') addAt(qx, qy);
    else return;
    e.preventDefault();
  }

  const pct = (a: { right: number; total: number }) => `${Math.round((100 * a.right) / a.total)}%`;
  const status = $derived.by(() => {
    if (n === 0) return 'No points yet. Add some points of each class, then raise k.';
    if (allMode || kEff >= n) {
      return `k is the number of points (${n}): every point votes for every spot, so the whole plane gets the class with the most points (if classes tie, the nearest tied point decides). Training accuracy is the share of that class.`;
    }
    if (kEff === 1) {
      return 'k = 1: each spot copies its single nearest point, so every training point is right about itself (training accuracy 100%, unless two points sit on the same spot with different classes). The boundary is jagged.';
    }
    if (kEff <= 5) return `k = ${kEff}: small neighbourhoods. Boundaries still follow single points; compare training and test accuracy.`;
    return `k = ${kEff}: each spot averages ${kEff} neighbours, so the boundary is smoother. Watch both accuracies as k grows.`;
  });
  const probeText = $derived(
    n === 0
      ? 'No points to compare with.'
      : `Cursor (${qx.toFixed(1)}, ${qy.toFixed(1)}): ${qnn.length === 1 ? 'the nearest point votes' : `the ${qnn.length} nearest points vote`} ${[0, 1, 2].filter((c) => qvotes[c] > 0).map((c) => `${GLYPH[c]} ${qvotes[c]}`).join(', ')}, so the prediction is ${GLYPH[qcls]} (${NAMES[qcls]}).`
  );
</script>

<div class="widget knn" data-testid="knn-root" data-grid={gridStr} data-train={JSON.stringify(pts)} data-test={JSON.stringify(test)} data-k={kEff} data-metric={metric}>
  <div class="widget-row" role="radiogroup" aria-label="Data set">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={presetId === p.id} class:active={presetId === p.id} data-testid={`knn-preset-${p.id}`} onclick={() => choosePreset(p.id)}>{p.name}</button>
    {/each}
    <button type="button" class="btn btn-small" role="radio" aria-checked={presetId === 'empty'} class:active={presetId === 'empty'} data-testid="knn-preset-empty" onclick={() => choosePreset('empty')}>Empty</button>
  </div>

  <div class="widget-row" role="radiogroup" aria-label="Class of the next point you add">
    <span class="lbl">Add class:</span>
    {#each [0, 1, 2] as c (c)}
      <button type="button" class="btn btn-small cl" role="radio" aria-checked={cls === c} class:active={cls === c} data-testid={`knn-class-${c}`} onclick={() => (cls = c)}><span class={`m${c}`} aria-hidden="true">{GLYPH[c]}</span> {NAMES[c].split(' ')[0]}<span class="sr"> {NAMES[c].split(' ')[1]}</span></button>
    {/each}
  </div>
  <div class="widget-row" role="radiogroup" aria-label="What a tap does">
    <button type="button" class="btn btn-small" role="radio" aria-checked={mode === 'add'} class:active={mode === 'add'} data-testid="knn-mode-add" onclick={() => (mode = 'add')}>Tap adds a point</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={mode === 'probe'} class:active={mode === 'probe'} data-testid="knn-mode-probe" onclick={() => (mode = 'probe')}>Tap moves the cursor</button>
  </div>

  <div class="plane" bind:clientWidth={cw}>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <svg
      viewBox={`0 0 ${S} ${S}`}
      width={S}
      height={S}
      tabindex="0"
      role="application"
      aria-label={`Plane with ${n} training points. Arrow keys move the cursor, Shift makes bigger steps${mode === 'add' ? ', Enter or Space adds a point of the chosen class at the cursor' : ''}. ${probeText}`}
      class:probe={mode === 'probe'}
      data-testid="knn-plane"
      onpointerdown={onDown}
      onpointermove={onMove}
      onpointerup={onUp}
      onkeydown={onKey}
    >
      {#each [0, 1, 2] as rc (rc)}
        <g class={`reg r${rc}`} shape-rendering="crispEdges">
          {#each rows as runs, r (r)}
            {#each runs as [c0, len, c] (c0)}
              {#if c === rc}<rect x={c0 * cell} y={S - (r + 1) * cell - 0.5} width={len * cell + 0.5} height={cell + 1} />{/if}
            {/each}
          {/each}
        </g>
      {/each}
      <rect class="frame" x="0.5" y="0.5" width={S - 1} height={S - 1} />
      {#if showLines}
        {#each qnn as i (i)}
          <line class="nn" x1={px(qx)} y1={py(qy)} x2={px(pts[i][0])} y2={py(pts[i][1])} />
        {/each}
      {/if}
      {#if showTest}
        {#each test as t, i (i)}
          {#if t[2] === 0}<circle class={`pt t0`} cx={px(t[0])} cy={py(t[1])} r="3.6" />
          {:else if t[2] === 1}<rect class={`pt t1`} x={px(t[0]) - 3.4} y={py(t[1]) - 3.4} width="6.8" height="6.8" />
          {:else}<path class={`pt t2`} d={`M${px(t[0])} ${py(t[1]) - 4.4} L${px(t[0]) + 4} ${py(t[1]) + 3} L${px(t[0]) - 4} ${py(t[1]) + 3} Z`} />{/if}
        {/each}
      {/if}
      {#each pts as p, i (i)}
        {#if p[2] === 0}<circle class="pt f0" cx={px(p[0])} cy={py(p[1])} r="5" />
        {:else if p[2] === 1}<rect class="pt f1" x={px(p[0]) - 4.6} y={py(p[1]) - 4.6} width="9.2" height="9.2" />
        {:else}<path class="pt f2" d={`M${px(p[0])} ${py(p[1]) - 6.4} L${px(p[0]) + 5.8} ${py(p[1]) + 4.4} L${px(p[0]) - 5.8} ${py(p[1]) + 4.4} Z`} />{/if}
      {/each}
      <g class="cursor" data-testid="knn-cursor">
        <circle cx={px(qx)} cy={py(qy)} r="9" />
        <line x1={px(qx) - 14} y1={py(qy)} x2={px(qx) + 14} y2={py(qy)} />
        <line x1={px(qx)} y1={py(qy) - 14} x2={px(qx)} y2={py(qy) + 14} />
      </g>
    </svg>
  </div>
  <Slider label="k (odd values)" value={allMode ? maxOdd : Math.min(k, sliderMax)} min={1} max={sliderMax} step={2} digits={0} oninput={setK} />
  <div class="widget-row">
    <button type="button" class="btn btn-small" class:active={allMode} aria-pressed={allMode} data-testid="knn-all" onclick={() => (allMode = !allMode)}>k = all {n} points</button>
    <span class="lbl">Distance:</span>
    <span role="radiogroup" aria-label="Distance" class="seg">
      <button type="button" class="btn btn-small" role="radio" aria-checked={metric === 'l2'} class:active={metric === 'l2'} data-testid="knn-l2" onclick={() => (metric = 'l2')}>L2 (straight line)</button>
      <button type="button" class="btn btn-small" role="radio" aria-checked={metric === 'l1'} class:active={metric === 'l1'} data-testid="knn-l1" onclick={() => (metric = 'l1')}>L1 (blocks)</button>
    </span>
  </div>
  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={showTest} data-testid="knn-showtest" /> show test points</label>
    <button type="button" class="btn btn-small" data-testid="knn-undo" disabled={added.length === 0} onclick={() => (added = added.slice(0, -1))}>Undo last added</button>
    <button type="button" class="btn btn-small" data-testid="knn-reset" disabled={added.length === 0} onclick={() => (added = [])}>Remove added points</button>
  </div>

  <div class="readouts two">
    <div class="c-value">k used: <b data-testid="knn-k">{kEff}</b> of <b data-testid="knn-n">{n}</b> points</div>
    <div>training accuracy: <b data-testid="knn-train-acc">{n ? pct(trainAcc) : 'none'}</b></div>
    <div class="full">held-out test accuracy: <b data-testid="knn-test-acc">{testAcc && n ? pct(testAcc) : 'no test set'}</b>{#if testAcc && n} &nbsp;({testAcc.right} of {testAcc.total}){/if}</div>
  </div>
  <p class="status" data-testid="knn-status" aria-live="polite">{status}</p>
  <p class="widget-hint" data-testid="knn-probe" aria-live="polite">{probeText}</p>
  <p class="widget-hint">
    Shaded areas: what k-NN predicts there. Filled marks: training points (k-NN stores these). Hollow marks: held-out test points, never used for voting.
    {#if showLines}Lines join the cursor to its neighbours.{:else}The cursor lines are drawn only for k up to 15.{/if}
    Marks are shaped as well as coloured. Tap the plane, or focus it and use the arrow keys (Shift for bigger steps).
  </p>

  <p class="widget-hint">Rules used: each point's distance to the spot is measured; the k nearest vote; if classes tie, the class of the nearest of the tied points wins; equal distances are ordered by the point's position in the list. With fewer than k points, all of them vote. Training accuracy counts each training point as its own nearest neighbour.</p>
</div>

<style>
  .knn { --k0: var(--c-value); --k1: var(--c-second); --k2: #9a6b00; }
  :global([data-theme='dark']) .knn { --k2: #e8c547; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-small[disabled] { opacity: 0.5; cursor: not-allowed; }
  .lbl { font-size: 0.875rem; color: var(--text-muted); }
  .seg { display: inline-flex; flex-wrap: wrap; gap: 0.5rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.9rem; min-height: 36px; }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .m0 { color: var(--k0); }
  .m1 { color: var(--k1); }
  .m2 { color: var(--k2); }
  .plane { width: 100%; display: flex; justify-content: center; margin-top: 0.6rem; }
  svg { display: block; touch-action: manipulation; max-width: 100%; height: auto; cursor: crosshair; border-radius: 4px; }
  svg.probe { touch-action: none; }
  svg:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
  .r0 { fill: var(--k0); opacity: 0.22; }
  .r1 { fill: var(--k1); opacity: 0.22; }
  .r2 { fill: var(--k2); opacity: 0.26; }
  .frame { fill: none; stroke: var(--c-axis); stroke-width: 1; }
  .f0 { fill: var(--k0); stroke: var(--bg-elev); stroke-width: 1.5; }
  .f1 { fill: var(--k1); stroke: var(--bg-elev); stroke-width: 1.5; }
  .f2 { fill: var(--k2); stroke: var(--bg-elev); stroke-width: 1.5; stroke-linejoin: round; }
  .t0 { fill: var(--bg-elev); stroke: var(--k0); stroke-width: 2; }
  .t1 { fill: var(--bg-elev); stroke: var(--k1); stroke-width: 2; }
  .t2 { fill: var(--bg-elev); stroke: var(--k2); stroke-width: 2; stroke-linejoin: round; }
  .cursor circle { fill: none; stroke: var(--text); stroke-width: 2; }
  .cursor line { stroke: var(--text); stroke-width: 1.5; }
  .nn { stroke: var(--text); stroke-width: 1.5; stroke-dasharray: 3 3; opacity: 0.75; }
</style>
