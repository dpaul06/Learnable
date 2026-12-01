<script lang="ts">
  // P3.C6: "Dendrogram building up". Tab 1: agglomerative clustering one merge at a time on made-up 2-D points; the scatter shows the
  // current clusters (colour AND marker shape) and the last merge, the dendrogram below grows to the merge height, and a cut line on
  // the dendrogram (drag it, or focus it and use the arrow keys) sets how many merges are done. Tab 2: DBSCAN with eps and min_samples.
  // Lite Mode or reduced motion removes Play; every control changes the picture at once.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { fmt, clamp, niceTicks } from '../kit/math';
  import { PRESETS, agglomerate, labelsAfter, mergesBelow, layout, dbscan, type Linkage, type Pt } from './clusteringFns';

  let { initialTab = 'hier' }: { initialTab?: 'hier' | 'db' } = $props();

  let tab = $state<'hier' | 'db'>(initialTab);
  let preset = $state('blobs');
  let method = $state<Linkage>('single');
  let done = $state(0);
  let dragH = $state<number | null>(null);
  let eps = $state(PRESETS.blobs.eps);
  let minPts = $state(PRESETS.blobs.minPts);
  let probe = $state(0);
  let lite = $state(false);
  let reduced = $state(false);
  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);

  const pts = $derived(PRESETS[preset].pts);
  const n = $derived(pts.length);
  const merges = $derived(agglomerate(pts, method));
  const lay = $derived(layout(n, merges));
  const hmax = $derived(merges[merges.length - 1].h);
  const lab = $derived(labelsAfter(n, merges, done));
  const size = $derived(lab.map((l) => lab.filter((m) => m === l).length));
  const k = $derived(n - done);
  const cutH = $derived(dragH ?? (done > 0 ? merges[done - 1].h : 0));
  const last = $derived(done > 0 ? merges[done - 1] : null);
  const kids = (id: number) => (id < n ? [id] : merges[id - n].members);

  // marker identity: colour (number mod 7) and shape (number mod 5) both come from the cluster's number, so the first 7 clusters differ in both
  const PAL = ['#2f8fe0', '#e69f00', '#00a878', '#cc79a7', '#e8553a', '#a07be0', '#c9b800'];
  const slot = (r: number) => ({ c: PAL[r % PAL.length], s: r % 5 });
  // clusters with at least 2 points are numbered 0, 1, 2, ... in order of their smallest member; that number picks the colour and the shape
  const rank = $derived.by(() => {
    const m = new Map<number, number>();
    [...new Set(lab)].filter((l) => size[l] > 1).sort((a, b) => a - b).forEach((l, i) => m.set(l, i));
    return m;
  });
  const slotOf = (l: number) => slot(rank.get(l) ?? 0);

  function stop() { clearInterval(timer); timer = undefined; playing = false; }
  function setDone(d: number) { done = clamp(d, 0, n - 1); dragH = null; }
  function step() { stop(); setDone(done >= n - 1 ? 0 : done + 1); }
  function back() { stop(); setDone(done - 1); }
  function reset() { stop(); setDone(0); }
  function play() {
    if (!animOK) return;
    if (playing) { stop(); return; }
    if (done >= n - 1) setDone(0);
    playing = true;
    timer = setInterval(() => { if (done >= n - 1) { stop(); return; } setDone(done + 1); }, 650);
  }
  function pickPreset(p: string) {
    stop(); preset = p; done = 0; dragH = null; probe = 0;
    eps = PRESETS[p].eps; minPts = PRESETS[p].minPts;
  }
  function pickMethod(m: Linkage) { stop(); method = m; dragH = null; }
  function dragTo(h: number) { stop(); const v = clamp(h, 0, hmax * 1.04); dragH = v; done = mergesBelow(merges, v); }
  function cutKey(ev: KeyboardEvent) {
    const m: Record<string, () => void> = {
      ArrowUp: () => setDone(done + 1), ArrowRight: () => setDone(done + 1),
      ArrowDown: () => setDone(done - 1), ArrowLeft: () => setDone(done - 1),
      PageUp: () => setDone(done + 3), PageDown: () => setDone(done - 3),
      Home: () => setDone(0), End: () => setDone(n - 1),
    };
    if (ev.key in m) { ev.preventDefault(); stop(); m[ev.key](); }
  }
  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  // ---- DBSCAN
  const db = $derived(dbscan(pts, Math.round(eps * 100) / 100, minPts));
  const nCore = $derived(db.kind.filter((x) => x === 'core').length);
  const nBorder = $derived(db.kind.filter((x) => x === 'border').length);
  const nNoise = $derived(db.kind.filter((x) => x === 'noise').length);
  const pk = $derived(Math.min(probe, n - 1));

  const segs = $derived.by(() => {
    if (!last) return null;
    if (last.pair) return { a: pts[last.pair[0]], b: pts[last.pair[1]] };
    const cen = (ids: number[]): Pt => [ids.reduce((s, i) => s + pts[i][0], 0) / ids.length, ids.reduce((s, i) => s + pts[i][1], 0) / ids.length];
    return { a: cen(kids(last.a)), b: cen(kids(last.b)) };
  });
  const lastText = $derived.by(() => {
    if (!last) return 'Every point is its own cluster. Press Step to merge the two closest clusters.';
    const sa = kids(last.a).length, sb = kids(last.b).length;
    const how = method === 'single' ? 'nearest pair' : method === 'complete' ? 'farthest pair' : method === 'average' ? 'average of all pairs' : 'Ward distance';
    return `Merge ${done} of ${n - 1}: clusters of ${sa} and ${sb} points joined at height ${fmt(last.h, 2)} (${how}). Now ${k} cluster${k === 1 ? '' : 's'}.`;
  });
  // dendrogram geometry (own SVG: the shared Plot clips everything to its box, which would cut off the cut-line handle and the leaf markers)
  let DW = $state(360);
  let dsvg: SVGSVGElement | undefined = $state();
  const dw = $derived(Math.min(DW > 60 ? DW : 360, 440));
  const DH = 270, ML = 40, MT = 12, MB = 30, MR = 36;
  const pw = $derived(dw - ML - MR);
  const ph = DH - MT - MB;
  const yMax = $derived(hmax * 1.08);
  const dy = (h: number) => MT + ph - (h / yMax) * ph;
  const dx = (i: number) => ML + ((i + 0.5) / n) * pw;
  const yTicks = $derived(niceTicks(0, yMax, 5));
  const scaleObj = $derived({
    toData: (e: PointerEvent | MouseEvent) => {
      const r = (dsvg as SVGSVGElement).getBoundingClientRect();
      const py = ((e.clientY - r.top) / r.height) * DH;
      return { x: 0, y: ((MT + ph - py) / ph) * yMax };
    },
  });
  const MARK = ['circle', 'square', 'tri', 'diamond', 'plus'];
</script>

{#snippet glyph(cx: number, cy: number, s: number, col: string, r: number, hollow: boolean, cls: string)}
  {#if s === 0}<circle class={cls} {cx} {cy} r={r} fill={hollow ? 'none' : col} stroke={col} />
  {:else if s === 1}<rect class={cls} x={cx - r * 0.9} y={cy - r * 0.9} width={r * 1.8} height={r * 1.8} fill={hollow ? 'none' : col} stroke={col} />
  {:else if s === 2}<path class={cls} d={`M${cx} ${cy - r * 1.15}L${cx + r * 1.05} ${cy + r * 0.8}L${cx - r * 1.05} ${cy + r * 0.8}Z`} fill={hollow ? 'none' : col} stroke={col} />
  {:else if s === 3}<path class={cls} d={`M${cx} ${cy - r * 1.25}L${cx + r * 1.1} ${cy}L${cx} ${cy + r * 1.25}L${cx - r * 1.1} ${cy}Z`} fill={hollow ? 'none' : col} stroke={col} />
  {:else}<path class={cls} d={`M${cx - r} ${cy}H${cx + r}M${cx} ${cy - r}V${cy + r}`} fill="none" stroke={col} stroke-width="3.2" />{/if}
{/snippet}

<div class="widget ch-widget" data-testid="ch-root" data-tab={tab} data-done={done} data-method={method} data-preset={preset} data-clusters={k} data-lite={lite}
  data-labels={JSON.stringify(lab)} data-heights={JSON.stringify(merges.map((m) => +m.h.toFixed(6)))}>
  <p class="widget-title">{tab === 'hier' ? 'Dendrogram building up' : 'DBSCAN: core, border and noise'}</p>

  <div class="widget-row" role="group" aria-label="Method">
    <button type="button" class="btn btn-small" class:active={tab === 'hier'} aria-pressed={tab === 'hier'} data-testid="ch-tab-hier" onclick={() => { stop(); tab = 'hier'; }}>Hierarchical</button>
    <button type="button" class="btn btn-small" class:active={tab === 'db'} aria-pressed={tab === 'db'} data-testid="ch-tab-db" onclick={() => { stop(); tab = 'db'; }}>DBSCAN</button>
  </div>
  <div class="widget-row" role="group" aria-label="Data set">
    {#each Object.entries(PRESETS) as [key, v] (key)}
      <button type="button" class="btn btn-small" class:active={preset === key} aria-pressed={preset === key} data-testid={`ch-preset-${key}`} onclick={() => pickPreset(key)}>{v.label}</button>
    {/each}
  </div>
  {#if tab === 'hier'}
    <div class="widget-row" role="group" aria-label="Linkage">
      <span class="lab">Linkage:</span>
      {#each ['single', 'complete', 'average', 'ward'] as m (m)}
        <button type="button" class="btn btn-small" class:active={method === m} aria-pressed={method === m} data-testid={`ch-link-${m}`} onclick={() => pickMethod(m as Linkage)}>{m === 'ward' ? 'Ward' : m}</button>
      {/each}
    </div>
  {/if}

  <div class="square">
    <Plot x={[0, 10]} y={[0, 10]} aspect={1} minHeight={250} maxHeight={380} pad={{ top: 10, right: 12, bottom: 30, left: 34 }} xLabel="feature 1" yLabel="feature 2"
      label={tab === 'hier' ? `${n} made-up points in the plane, drawn as ${k} clusters after ${done} merges with ${method} linkage.` : `${n} made-up points, DBSCAN with epsilon ${fmt(eps, 1)} and min_samples ${minPts}: ${db.clusters} clusters, ${nNoise} noise points.`}>
      {#snippet children(s)}
        {#if tab === 'hier'}
          {#if segs}<line class="merge-seg" data-testid="ch-merge-seg" x1={s.sx(segs.a[0])} y1={s.sy(segs.a[1])} x2={s.sx(segs.b[0])} y2={s.sy(segs.b[1])} />{/if}
          {#each pts as p, i (i)}
            {@const solo = size[i] === 1}
            {@const sl = slotOf(lab[i])}
            <g data-testid="ch-pt" data-cluster={lab[i]} data-shape={solo ? 'alone' : MARK[sl.s]}>
              {@render glyph(s.sx(p[0]), s.sy(p[1]), solo ? 0 : sl.s, solo ? 'var(--text-muted)' : sl.c, 6, solo, 'mk')}
            </g>
          {/each}
        {:else}
          {@const rpx = Math.abs(s.sx(Math.round(eps * 100) / 100) - s.sx(0))}
          <circle class="eps" data-testid="ch-eps-circle" cx={s.sx(pts[pk][0])} cy={s.sy(pts[pk][1])} r={rpx} />
          {#each pts as p, i (i)}
            {@const kd = db.kind[i]}
            {@const sl = slot(Math.max(db.labels[i], 0))}
            <g data-testid="ch-pt" data-kind={kd} data-cluster={db.labels[i]}>
              {#if kd === 'noise'}
                <path class="noise" d={`M${s.sx(p[0]) - 5} ${s.sy(p[1]) - 5}L${s.sx(p[0]) + 5} ${s.sy(p[1]) + 5}M${s.sx(p[0]) + 5} ${s.sy(p[1]) - 5}L${s.sx(p[0]) - 5} ${s.sy(p[1]) + 5}`} />
              {:else}
                {@render glyph(s.sx(p[0]), s.sy(p[1]), sl.s, sl.c, kd === 'core' ? 6.5 : 4.5, kd === 'border', 'mk')}
              {/if}
            </g>
          {/each}
          <circle class="ring" cx={s.sx(pts[pk][0])} cy={s.sy(pts[pk][1])} r="11" />
        {/if}
      {/snippet}
    </Plot>
  </div>

  {#if tab === 'hier'}
    <p class="status" aria-live="polite" data-testid="ch-status">{lastText}</p>
    <div class="widget-row" role="group" aria-label="Merge controls">
      <button type="button" class="btn btn-small" data-testid="ch-step" onclick={step}>{done >= n - 1 ? 'Start again' : 'Step: one merge'}</button>
      <button type="button" class="btn btn-small" data-testid="ch-back" onclick={back} disabled={done === 0}>Back</button>
      {#if animOK}<button type="button" class="btn btn-small" data-testid="ch-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>{/if}
      <button type="button" class="btn btn-small" data-testid="ch-reset" onclick={reset} disabled={done === 0}>Reset</button>
    </div>

    <div class="dendro" bind:clientWidth={DW}>
      <svg bind:this={dsvg} viewBox={`0 0 ${dw} ${DH}`} width={dw} height={DH} role="img" data-testid="ch-dendro"
        aria-label={`Dendrogram of ${n} points with ${method} linkage. ${done} of ${n - 1} merges drawn. The cut line is at height ${fmt(cutH, 2)} and gives ${k} clusters.`}>
        <line class="axis" x1={ML} x2={ML} y1={MT} y2={MT + ph} />
        {#each yTicks as tk (tk)}
          <line class="tick" x1={ML - 4} x2={ML} y1={dy(tk)} y2={dy(tk)} />
          <text class="tl" x={ML - 7} y={dy(tk) + 4} text-anchor="end">{fmt(tk, 1)}</text>
        {/each}
        <text class="tl" x={ML + 4} y={MT + 4}>merge height</text>
        {#each merges as m, i (i)}
          {@const xa = dx(lay.x.get(m.a) as number)}
          {@const xb = dx(lay.x.get(m.b) as number)}
          {@const ya = m.a < n ? 0 : merges[m.a - n].h}
          {@const yb = m.b < n ? 0 : merges[m.b - n].h}
          {@const isDone = i < done}
          <path class={`link ${isDone ? 'done' : 'todo'} ${i === done - 1 ? 'newest' : ''}`} data-testid="ch-link" data-done={isDone} data-h={m.h.toFixed(6)}
            d={`M${xa} ${dy(ya)}V${dy(m.h)}H${xb}V${dy(yb)}`} style={isDone ? `stroke:${slotOf(lab[m.members[0]]).c}` : ''} />
        {/each}
        {#each lay.order as id, i (id)}
          {@const sl = slotOf(lab[id])}
          {@render glyph(dx(i), dy(0) + 12, size[id] === 1 ? 0 : sl.s, size[id] === 1 ? 'var(--text-muted)' : sl.c, 3.8, size[id] === 1, 'mk')}
        {/each}
        <line class="cut" data-testid="ch-cut-line" x1={ML} x2={ML + pw} y1={dy(cutH)} y2={dy(cutH)} />
        <g class="handle" tabindex="0" role="slider" data-testid="ch-cut" aria-label="Cut line. Drag it up or down, or press the arrow keys to add or remove one merge."
          aria-orientation="vertical" aria-valuemin="1" aria-valuemax={n} aria-valuenow={k} aria-valuetext={`${k} clusters, cut at height ${fmt(cutH, 2)}`}
          onkeydown={cutKey}
          {@attach draggable(() => scaleObj as never, (_x, y) => dragTo(y), () => { dragH = null; })}>
          <circle cx={ML + pw + 14} cy={dy(cutH)} r="22" fill="transparent" />
          <circle class="knob" cx={ML + pw + 14} cy={dy(cutH)} r="9" />
        </g>
      </svg>
    </div>
    <p class="cap">Leaves (bottom) are the points, with the same colour and shape as in the scatter. Solid lines are merges done; dotted lines are merges still to come.</p>
    <div class="readouts two">
      <div>Merges done: <b data-testid="ch-done">{done}</b> of {n - 1}</div>
      <div>Clusters now: <b data-testid="ch-k">{k}</b></div>
      <div>Cut height: <b data-testid="ch-cuth">{fmt(cutH, 2)}</b></div>
      <div>Sizes: <b data-testid="ch-sizes">{[...new Set(lab)].map((l) => lab.filter((m) => m === l).length).sort((a, b) => b - a).join(', ')}</b></div>
    </div>
  {:else}
    <div class="widget-controls two">
      <Slider label="Radius ε" bind:value={eps} min={0.2} max={3} step={0.1} digits={1} />
      <Slider label="min_samples" bind:value={minPts} min={2} max={8} step={1} digits={0} />
      <Slider label="Probe point (circled)" bind:value={probe} min={0} max={n - 1} step={1} digits={0} format={(v) => `#${Math.round(v) + 1}`} />
    </div>
    <p class="status" aria-live="polite" data-testid="ch-db-status">Point #{pk + 1} has <b>{db.counts[pk]}</b> point{db.counts[pk] === 1 ? '' : 's'} within ε (counting itself), so it is {db.kind[pk] === 'core' ? 'a core point (at least ' + minPts + ')' : db.kind[pk] === 'border' ? 'a border point: fewer than ' + minPts + ', but within ε of a core point' : 'noise: fewer than ' + minPts + ' and no core point within ε'}.</p>
    <div class="readouts two">
      <div>Clusters: <b data-testid="ch-db-clusters">{db.clusters}</b></div>
      <div>Noise points: <b data-testid="ch-db-noise">{nNoise}</b></div>
      <div>Core points: <b data-testid="ch-db-core">{nCore}</b></div>
      <div>Border points: <b data-testid="ch-db-border">{nBorder}</b></div>
    </div>
    <div class="legend">
      <span><svg width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="6.5" fill="var(--c-value)" stroke="var(--c-value)" /></svg> core (large, filled)</span>
      <span><svg width="16" height="16" aria-hidden="true"><circle cx="8" cy="8" r="4.5" fill="none" stroke="var(--c-value)" stroke-width="1.5" /></svg> border (small, hollow)</span>
      <span><svg width="16" height="16" aria-hidden="true"><path class="noise" d="M3 3L13 13M13 3L3 13" /></svg> noise (cross)</span>
    </div>
  {/if}
  {#if !animOK && tab === 'hier'}<p class="widget-hint" data-testid="ch-lite-note">Lite Mode or reduced motion is on, so there is no Play button: Step changes the picture at once.</p>{/if}
  <p class="widget-hint">The points are made up. Clusters are told apart by colour and by marker shape, and a point that is alone is a hollow grey circle. {tab === 'hier' ? 'Merge heights use the SciPy convention (for Ward, the square root of twice the increase in within-cluster sum of squares).' : 'The dotted circle has radius ε around the circled probe point.'}</p>
</div>

<style>
  .square { max-width: 400px; margin: 0.5rem auto 0; }
  .dendro { max-width: 440px; margin: 0.6rem auto 0; }
  .lab { font-size: 0.9rem; font-weight: 600; }
  .btn.active { outline: 2px solid var(--accent); outline-offset: 1px; }
  :global(.ch-widget .mk) { stroke-width: 1.5; stroke-linejoin: round; }
  .merge-seg { stroke: var(--text); stroke-width: 2.2; stroke-dasharray: 5 4; opacity: 0.85; pointer-events: none; }
  .link { fill: none; stroke-linejoin: round; }
  .link.todo { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 2 4; opacity: 0.55; }
  .link.done { stroke-width: 2.4; }
  .link.newest { stroke-width: 4; }
  .cut { stroke: var(--c-grad); stroke-width: 1.8; stroke-dasharray: 6 4; pointer-events: none; }
  .knob { fill: var(--accent); stroke: var(--text); stroke-width: 2; cursor: grab; }
  .handle { outline: none; touch-action: none; }
  .handle:focus-visible .knob { stroke-width: 4; }
  .axis { stroke: var(--c-axis, var(--text-muted)); stroke-width: 1.25; }
  .tick { stroke: var(--c-axis, var(--text-muted)); stroke-width: 1.25; }
  .tl { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .dendro svg { display: block; margin: 0 auto; user-select: none; touch-action: none; font-family: var(--font-sans); }
  .cap { text-align: center; font-size: 0.82rem; color: var(--text-muted); margin: 0.1rem 0 0.4rem; }
  .eps { fill: color-mix(in srgb, var(--text-muted) 12%, transparent); stroke: var(--text-muted); stroke-width: 1.4; stroke-dasharray: 3 4; pointer-events: none; }
  .ring { fill: none; stroke: var(--text); stroke-width: 1.6; pointer-events: none; }
  .noise { fill: none; stroke: var(--text); stroke-width: 2; stroke-linecap: round; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 0.9rem; justify-content: center; font-size: 0.82rem; color: var(--text-muted); margin-top: 0.4rem; }
  .legend span { display: inline-flex; align-items: center; gap: 0.3rem; }
</style>
