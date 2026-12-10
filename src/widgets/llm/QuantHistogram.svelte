<script lang="ts">
  // P10.F1: a real slice of a weight matrix, a bit-width slider, a granularity toggle and the grid of levels.
  // Symmetric absmax quantization is simulated in the browser on the stored slice (24 x 256 values);
  // the perplexity shown comes from the real run on the whole model (quantRun.json).
  import slice from './quantSlice.json';
  import run from './quantRun.json';
  import { bf16ToFloat, quantizeSlice, histogram, levelsOf, fmtNum, CLIP_SIGMAS, type Gran } from './quantFns';

  const ROWS = slice.rows, COLS = slice.cols, OUT = slice.outlierRow, TYP = slice.typicalRow;
  const w = bf16ToFloat(slice.bits);
  type Res = { name: string; method: string; bits: number; granularity: string; bits_per_weight: number; ppl: number };
  const results = run.results as Res[];
  const base = results.find((r) => r.method === 'none')!;
  const find = (bits: number, g: Gran) => results.find((r) => r.method === 'rtn_sym' && r.bits === bits && r.granularity === g);
  const overhead = (g: Gran) => { const r = find(8, g)!; return r.bits_per_weight - 8; };

  let bits = $state(4);
  let gran = $state<Gran>('tensor');
  let zoom = $state(false);
  let showOutlierGrid = $state(false);
  let clip = $state(false);

  const q = $derived(quantizeSlice(w, ROWS, COLS, bits, gran, clip, OUT));
  const lim = $derived(zoom ? 1.5 : 10);
  const NB = 60;
  const h = $derived(histogram(w, q.deq, ROWS, COLS, OUT, lim, NB));
  const gridRow = $derived(showOutlierGrid ? OUT : TYP);
  const gridScale = $derived(q.unitScale(gridRow, 0));
  const gridLevels = $derived(levelsOf(gridScale, q.qmax));
  const inView = $derived(gridLevels.filter((v) => Math.abs(v) <= lim));
  const measured = $derived(find(bits, gran));
  const bpw = $derived(bits + overhead(gran));
  const fmtPpl = (p: number) => (p >= 1e5 ? p.toExponential(1).replace('e+', 'e') : p.toFixed(2));

  const W = 320, H = 196, L = 6, R = 6, T = 8, B = 46;
  const X = (v: number) => L + ((v + lim) / (2 * lim)) * (W - L - R);
  const ymaxCount = $derived(Math.max(1, ...h.typical, ...h.outlier, ...h.quant));
  const Y = (c: number) => H - B - (Math.sqrt(c) / Math.sqrt(ymaxCount)) * (H - B - T);
  const bw = $derived((W - L - R) / NB);
  const xTicks = $derived(zoom ? [-1, -0.5, 0, 0.5, 1] : [-8, -4, 0, 4, 8]);
  const quantPath = $derived(h.quant.map((c, i) => `${i ? 'L' : 'M'}${(L + (i + 0.5) * bw).toFixed(1)},${Y(c).toFixed(1)}`).join(' '));
  const pxStep = $derived(gridScale * ((W - L - R) / (2 * lim)));
  const dense = $derived(pxStep < 2.2);
  const showLines = $derived(!dense);
  const relErr = $derived(q.mse / q.power);
</script>

<div class="qh" data-testid="qh-root" data-bits={bits} data-gran={gran}>
  <div class="qh-sl">
    <label for="qh-bits"><span>Bits per weight (before scale overhead)</span><output for="qh-bits" data-testid="qh-bits">{bits}</output></label>
    <input id="qh-bits" type="range" min="2" max="8" step="1" bind:value={bits} data-testid="qh-slider" aria-valuetext={`${bits} bits`} />
  </div>

  <div class="qh-row" role="group" aria-label="One scale for">
    {#each [['tensor', 'Per tensor'], ['channel', 'Per row'], ['group', 'Per 128 weights']] as [g, label] (g)}
      <button type="button" class="qh-pill" aria-pressed={gran === g} data-testid={`qh-g-${g}`} onclick={() => (gran = g as Gran)}>{label}</button>
    {/each}
  </div>
  <div class="qh-row" role="group" aria-label="View options">
    <button type="button" class="qh-pill" aria-pressed={zoom} data-testid="qh-zoom" onclick={() => (zoom = !zoom)}>Zoom in</button>
    <button type="button" class="qh-pill" aria-pressed={showOutlierGrid} data-testid="qh-outgrid" onclick={() => (showOutlierGrid = !showOutlierGrid)}>Outlier row's grid</button>
    <button type="button" class="qh-pill" aria-pressed={clip} data-testid="qh-clip" onclick={() => (clip = !clip)}>Clip at {CLIP_SIGMAS} std</button>
  </div>

  <svg class="qh-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Histogram of ${ROWS * COLS} weights from a real matrix with the quantization grid of ${q.levels} levels. ${bits} bits, ${gran} scale.`}>
    {#each h.typical as c, i (i)}
      {#if c > 0}<rect x={L + i * bw + 0.3} y={Y(c)} width={Math.max(0.5, bw - 0.6)} height={H - B - Y(c)} class="qh-typ" />{/if}
    {/each}
    {#each h.outlier as c, i (i)}
      {#if c > 0}<rect x={L + i * bw + 0.3} y={Y(c)} width={Math.max(0.5, bw - 0.6)} height={H - B - Y(c)} class="qh-out" />{/if}
    {/each}
    <path d={quantPath} class="qh-quant" fill="none" />
    <line x1={L} x2={W - R} y1={H - B} y2={H - B} class="qh-axis" />
    {#each xTicks as t (t)}
      <line x1={X(t)} x2={X(t)} y1={H - B} y2={H - B + 3} class="qh-axis" />
      <text x={X(t)} y={H - B + 13} class="qh-tick" text-anchor="middle">{t}</text>
    {/each}
    {#if showLines}
      {#each inView as v, i (i)}
        <line x1={X(v)} x2={X(v)} y1={H - B + 18} y2={H - B + 32} class="qh-level" />
        <line x1={X(v)} x2={X(v)} y1={T} y2={H - B} class="qh-levelfaint" />
      {/each}
    {:else}
      <rect x={X(-gridScale * q.qmax < -lim ? -lim : -gridScale * q.qmax)} y={H - B + 18} width={Math.max(1, X(Math.min(lim, gridScale * q.qmax)) - X(Math.max(-lim, -gridScale * q.qmax)))} height="14" class="qh-dense" />
    {/if}
    <text x={L} y={H - 3} class="qh-tick">grid of the {showOutlierGrid ? 'outlier' : 'typical'} row: {q.levels} levels{dense ? ' (too close to draw as lines)' : ''}</text>
  </svg>
  <ul class="qh-key" aria-label="Key">
    <li><span class="qh-sw qh-sw-typ"></span>23 ordinary rows</li>
    <li><span class="qh-sw qh-sw-out"></span>outlier row</li>
    <li><span class="qh-sw qh-sw-q"></span>after rounding</li>
  </ul>

  <dl class="qh-read" data-testid="qh-read">
    <div><dt>Levels</dt><dd data-testid="qh-levels">{q.levels} ({gran === 'tensor' ? '1 scale' : gran === 'channel' ? `${ROWS} scales in this slice` : `${q.scales.length} scales in this slice`})</dd></div>
    <div><dt>Step of the shown grid</dt><dd data-testid="qh-step">{fmtNum(gridScale)}</dd></div>
    <div><dt>Mean squared error, ordinary rows</dt><dd data-testid="qh-mse-typ">{fmtNum(q.mseTypical)}</dd></div>
    <div><dt>Mean squared error, outlier row</dt><dd data-testid="qh-mse-out">{fmtNum(q.mseOutlier)}</dd></div>
    <div><dt>Error power over the weights' own power</dt><dd data-testid="qh-rel">{(relErr * 100).toFixed(relErr < 0.001 ? 3 : relErr < 0.1 ? 2 : 1)}%</dd></div>
    <div><dt>Weights clipped</dt><dd data-testid="qh-clipped">{q.clipped} of {ROWS * COLS}</dd></div>
    <div><dt>Bits per weight, scales counted (whole model)</dt><dd data-testid="qh-bpw">{bpw.toFixed(bpw < 8.2 ? 3 : 2)}</dd></div>
    <div><dt>Measured perplexity (whole model, absmax)</dt><dd data-testid="qh-ppl">{measured ? fmtPpl(measured.ppl) : 'not measured for this bit width'}<span class="qh-base"> (16-bit: {base.ppl.toFixed(2)})</span></dd></div>
  </dl>
  {#if clip}<p class="qh-note" data-testid="qh-clipnote">Clipping is shown on the slice only. The measured perplexity above is for absmax scales, with no clipping.</p>{/if}
</div>

<style>
  .qh { max-width: 34rem; margin-inline: auto; display: grid; gap: 0.45rem; min-width: 0; }
  .qh button:focus-visible, .qh input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .qh-sl { display: grid; gap: 0.1rem; }
  .qh-sl label { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.88rem; font-weight: 600; }
  .qh-sl output { font-family: var(--font-mono); color: var(--accent); }
  .qh-sl input { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); touch-action: pan-y; }
  .qh-row { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .qh-pill { min-height: 44px; padding: 0.2rem 0.6rem; font: 600 0.8rem var(--font-body, inherit); color: var(--text); background: var(--bg-elevated, var(--bg)); border: 1px solid var(--border); border-radius: 999px; cursor: pointer; }
  .qh-pill[aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  .qh-svg { width: 100%; height: auto; }
  .qh-typ { fill: var(--c-value); opacity: 0.55; }
  .qh-out { fill: var(--c-second); opacity: 0.9; }
  .qh-quant { stroke: var(--text); stroke-width: 1.3; stroke-linejoin: round; }
  .qh-axis { stroke: var(--text-muted); stroke-width: 1; }
  .qh-tick { font-size: 9px; fill: var(--text-muted); }
  .qh-level { stroke: var(--text); stroke-width: 0.9; }
  .qh-levelfaint { stroke: var(--text-muted); stroke-width: 0.4; opacity: 0.35; }
  .qh-dense { fill: var(--text-muted); opacity: 0.55; }
  .qh-key { display: flex; flex-wrap: wrap; gap: 0.2rem 0.9rem; margin: 0; padding: 0; list-style: none; font-size: 0.78rem; }
  .qh-key li { display: inline-flex; align-items: center; gap: 0.3rem; }
  .qh-sw { display: inline-block; width: 14px; height: 10px; border-radius: 2px; }
  .qh-sw-typ { background: var(--c-value); opacity: 0.55; }
  .qh-sw-out { background: var(--c-second); }
  .qh-sw-q { height: 0; border-top: 2px solid var(--text); border-radius: 0; }
  .qh-read { margin: 0; display: grid; gap: 0.15rem; font-size: 0.85rem; }
  .qh-read div { display: flex; justify-content: space-between; gap: 0.6rem; border-bottom: 1px dotted var(--border); padding: 0.1rem 0; }
  .qh-read dt { color: var(--text-muted); min-width: 0; }
  .qh-read dd { margin: 0; font-family: var(--font-mono); font-weight: 600; text-align: right; min-width: 0; }
  .qh-base { display: block; color: var(--text-muted); font-weight: 400; }
  .qh-note { margin: 0; font-size: 0.8rem; color: var(--text-muted); }
</style>
