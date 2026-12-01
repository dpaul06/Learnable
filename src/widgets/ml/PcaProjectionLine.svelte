<script lang="ts">
  // P3.C3: rotate a line through the centred points. Blue dots are the projections; red segments are the perpendicular errors.
  // The variance of the projections and the squared perpendicular distances divided by N − 1 (the variance uses the same divisor) always add up to the total variance.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { fmt } from '../kit/math';
  import { PCA_PRESETS, prepare, pcaOf, projStats, halfRange } from './pcaFns';

  let preset = $state('elongated');
  let standardize = $state(false);
  let theta = $state(20);

  const pts = $derived(prepare(preset, standardize));
  const pc = $derived(pcaOf(pts));
  const H = $derived(halfRange(pts, standardize));
  const st = $derived(projStats(pts, theta));
  const pc2 = $derived((pc.angle + 90) % 180);
  const info = $derived(PCA_PRESETS[preset]);
  const unit = $derived(standardize ? 'z-score' : null);
  const xLab = $derived(`${info.xName} (${unit ?? (info.xUnit || 'raw')})`);
  const yLab = $derived(`${info.yName} (${unit ?? (info.yUnit || 'raw')})`);

  const wrap = (a: number) => ((a % 180) + 180) % 180;
  const rad = (d: number) => (d * Math.PI) / 180;
  const ux = $derived(Math.cos(rad(theta)));
  const uy = $derived(Math.sin(rad(theta)));
  const barP = $derived(st.total > 0 ? (100 * st.proj) / st.total : 0);
  const gapDeg = $derived(Math.min(Math.abs(theta - pc.angle), 180 - Math.abs(theta - pc.angle)));

  // variance as a function of the angle, for the small curve (every 3 degrees)
  const curve = $derived(Array.from({ length: 61 }, (_, i) => ({ a: i * 3, v: projStats(pts, i * 3).proj })));

  function setPreset(k: string) { preset = k; }
  function keyMove(ev: KeyboardEvent) {
    const k = ev.shiftKey ? 10 : 1;
    const d: Record<string, number> = { ArrowLeft: -k, ArrowDown: -k, ArrowRight: k, ArrowUp: k };
    if (!(ev.key in d)) return;
    ev.preventDefault();
    theta = wrap(theta + d[ev.key]);
  }
  const verdict = $derived.by(() => {
    if (pc.tie) return 'The spread is the same in every direction, so no direction is special.';
    if (gapDeg < 0.05) return 'The line is on PC1: the blue variance is as large as it can be, so the red error is as small as it can be.';
    if (Math.abs(gapDeg - 90) < 0.05) return 'The line is on PC2: the blue variance is as small as it can be, so the red error is as large as it can be.';
    return `PC1 would give ${fmt(pc.l1, 3)} blue and ${fmt(pc.l2, 3)} red. Rotate until the blue part is as large as it can get.`;
  });
  const plotLabel = $derived(`${pts.length} centred points. A line through the origin at ${fmt(theta, 1)} degrees. Variance of the projections ${fmt(st.proj, 3)}, squared perpendicular distances divided by N minus 1: ${fmt(st.perp, 3)}, total variance ${fmt(st.total, 3)}. PC1 is at ${fmt(pc.angle, 1)} degrees.`);
</script>

<div class="widget pca-widget" data-testid="pca-root">
  <p class="widget-title">Rotate a line, watch the variance</p>

  <div class="widget-row">
    {#each Object.entries(PCA_PRESETS) as [k, v] (k)}
      <button class="btn btn-small" class:on={preset === k} type="button" data-testid={`pca-preset-${k}`} aria-pressed={preset === k} onclick={() => setPreset(k)}>{v.label}</button>
    {/each}
    <label class="std"><input type="checkbox" bind:checked={standardize} data-testid="pca-std" /> Standardize first</label>
  </div>

  <div class="square">
    <Plot x={[-H, H]} y={[-H, H]} aspect={1} minHeight={240} maxHeight={440} pad={{ top: 12, right: 14, bottom: 34, left: 40 }} xLabel={xLab} yLabel={yLab} label={plotLabel}>
      {#snippet children(s)}
        {@const cx = s.sx(0)}
        {@const cy = s.sy(0)}
        <line class="axis0" x1={s.sx(-H)} y1={cy} x2={s.sx(H)} y2={cy} />
        <line class="axis0" x1={cx} y1={s.sy(-H)} x2={cx} y2={s.sy(H)} />
        {#each pts as p, i (i)}
          {@const t = p[0] * ux + p[1] * uy}
          <line class="err" data-testid="pca-err" x1={s.sx(p[0])} y1={s.sy(p[1])} x2={s.sx(t * ux)} y2={s.sy(t * uy)} />
        {/each}
        {@const L = H * 1.5}
        <line class="axisline" data-testid="pca-line" x1={s.sx(-L * ux)} y1={s.sy(-L * uy)} x2={s.sx(L * ux)} y2={s.sy(L * uy)} />
        {#each pts as p, i (i)}
          <circle class="pt" cx={s.sx(p[0])} cy={s.sy(p[1])} r="4.5" />
        {/each}
        {#each pts as p, i (i)}
          {@const t = p[0] * ux + p[1] * uy}
          <circle class="proj" data-testid="pca-proj-dot" cx={s.sx(t * ux)} cy={s.sy(t * uy)} r="3.5" />
        {/each}
        {#if !pc.tie}
          {#each [{ a: pc.angle, n: 'PC1' }, { a: pc2, n: 'PC2' }] as m (m.n)}
            {@const mx = s.sx(0.86 * H * Math.cos(rad(m.a)))}
            {@const my = s.sy(0.86 * H * Math.sin(rad(m.a)))}
            <g class="badge" data-testid={`pca-mark-${m.n.toLowerCase()}`}>
              <rect x={mx - 17} y={my - 9} width="34" height="18" rx="9" />
              <text x={mx} y={my + 4} text-anchor="middle">{m.n}</text>
            </g>
          {/each}
        {/if}
        <g class="handle" tabindex="0" role="slider" data-testid="pca-handle" aria-label="Line angle in degrees. Drag, or use the arrow keys; hold Shift for steps of 10 degrees."
          aria-valuemin="0" aria-valuemax="180" aria-valuenow={Math.round(theta * 10) / 10} aria-valuetext={`${fmt(theta, 1)} degrees`}
          onkeydown={keyMove}
          {@attach draggable(() => s, (x, y) => { theta = wrap((Math.atan2(y, x) * 180) / Math.PI); })}>
          <circle cx={s.sx(0.62 * H * ux)} cy={s.sy(0.62 * H * uy)} r="22" fill="transparent" />
          <circle class="knob" cx={s.sx(0.62 * H * ux)} cy={s.sy(0.62 * H * uy)} r="11" />
        </g>
      {/snippet}
    </Plot>
  </div>

  <div class="legend">
    <span><svg width="14" height="14" aria-hidden="true"><circle class="pt" cx="7" cy="7" r="4.5" /></svg> data point</span>
    <span><svg width="14" height="14" aria-hidden="true"><circle class="proj" cx="7" cy="7" r="3.5" /></svg> its projection</span>
    <span><svg width="26" height="10" aria-hidden="true"><line class="err" x1="1" y1="5" x2="25" y2="5" /></svg> perpendicular error</span>
  </div>

  <div class="cbox">
    <Slider label="Line angle" bind:value={theta} min={0} max={180} step={0.5} format={(v) => `${fmt(v, 1)}°`} />
  </div>
  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="pca-snap1" onclick={() => (theta = pc.angle)}>Snap to PC1</button>
    <button class="btn btn-small" type="button" data-testid="pca-snap2" onclick={() => (theta = pc2)}>Snap to PC2</button>
  </div>

  <div class="meter" role="img" aria-label={`Total variance ${fmt(st.total, 3)}: ${fmt(st.proj, 3)} kept by the projections and ${fmt(st.perp, 3)} lost as perpendicular error.`}>
    <div class="bar">
      <span class="kept" style={`width:${barP}%`}></span>
      <span class="lost" style={`width:${100 - barP}%`}></span>
      {#if !pc.tie}<i class="tick" style={`left:${(100 * pc.l1) / pc.total}%`}></i>{/if}
    </div>
  </div>
  <div class="readouts two">
    <div class="kept-t">Variance of the projections: <b data-testid="pca-proj">{fmt(st.proj, 3)}</b></div>
    <div class="lost-t">Squared perpendicular distances ÷ (N−1): <b data-testid="pca-perp">{fmt(st.perp, 3)}</b></div>
    <div class="full">Sum = total variance <b data-testid="pca-total">{fmt(st.total, 3)}</b> (the same at every angle). Share kept: <b data-testid="pca-share">{fmt(100 * (st.total > 0 ? st.proj / st.total : 0), 1)}%</b></div>
    <div>Line angle: <b data-testid="pca-theta">{fmt(theta, 1)}</b>°</div>
    <div>PC1 angle: <b data-testid="pca-pc1">{fmt(pc.angle, 1)}</b>°, PC2: <b data-testid="pca-pc2">{fmt(pc2, 1)}</b>°</div>
    <div>Eigenvalues: <b data-testid="pca-l1">{fmt(pc.l1, 3)}</b> and <b data-testid="pca-l2">{fmt(pc.l2, 3)}</b></div>
  </div>

  <div class="curve">
    <Plot x={[0, 180]} y={[0, pc.total * 1.08]} aspect={0.42} minHeight={120} maxHeight={170} pad={{ top: 10, right: 14, bottom: 24, left: 40 }} label={`Variance of the projections against the line angle: largest ${fmt(pc.l1, 2)} at ${fmt(pc.angle, 1)} degrees, smallest ${fmt(pc.l2, 2)} at ${fmt(pc2, 1)} degrees.`}>
      {#snippet children(s)}
        <polyline class="cv" points={curve.map((c) => `${s.sx(c.a)},${s.sy(c.v)}`).join(' ')} />
        {#if !pc.tie}
          <circle class="mx" cx={s.sx(pc.angle)} cy={s.sy(pc.l1)} r="5" />
          <circle class="mn" cx={s.sx(pc2)} cy={s.sy(pc.l2)} r="5" />
        {/if}
        <line class="cur" x1={s.sx(theta)} y1={s.sy(0)} x2={s.sx(theta)} y2={s.sy(pc.total * 1.08)} />
        <circle class="now" cx={s.sx(theta)} cy={s.sy(st.proj)} r="5" />
      {/snippet}
    </Plot>
  </div>
  <p class="curve-cap">Variance of the projections (up) against the line angle in degrees (across).</p>
  <p class="status" data-testid="pca-status" aria-live="polite">{verdict} {info.note}</p>
  <p class="widget-hint">Drag the round handle, use the slider, or Tab to the handle and press the arrow keys (Shift for 10°). Grey dots are the centred points. Each blue dot is a point projected onto the line; each red segment is the perpendicular distance to the line. The bar shows the total variance split into the blue part (kept) and the red part (lost); the tick on the bar marks the largest the blue part can be. On the curve, the dot at the top is PC1 and the dot at the bottom is PC2.</p>
</div>

<style>
  .square { max-width: 440px; margin: 0.4rem auto 0; }
  .axis0 { stroke: var(--text-muted); stroke-width: 1; opacity: 0.45; pointer-events: none; }
  .axisline { stroke: var(--text); stroke-width: 2.5; stroke-linecap: round; pointer-events: none; }
  .pt { fill: var(--c-neutral); stroke: var(--surface, transparent); stroke-width: 1; pointer-events: none; }
  .proj { fill: var(--c-value); pointer-events: none; }
  .err { stroke: var(--c-bad); stroke-width: 1.6; opacity: 0.55; pointer-events: none; }
  .badge rect { fill: var(--surface, #fff); stroke: var(--c-good); stroke-width: 2; }
  .badge text { fill: var(--text); font-size: 11px; font-weight: 700; }
  .badge { pointer-events: none; }
  .knob { fill: var(--accent); stroke: var(--text); stroke-width: 2; cursor: grab; }
  .handle:focus-visible .knob { stroke-width: 4; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 0.9rem; justify-content: center; font-size: 0.82rem; color: var(--text-muted); margin-top: 0.3rem; }
  .legend span { display: inline-flex; align-items: center; gap: 0.3rem; }
  .cbox { margin-top: 0.5rem; padding: 0 0.25rem; }
  .std { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; }
  .btn.on { outline: 2px solid var(--accent); outline-offset: 1px; }
  .meter { margin-top: 0.6rem; }
  .bar { position: relative; display: flex; height: 22px; border-radius: 4px; overflow: hidden; border: 1px solid var(--border, var(--text-muted)); }
  .kept { background: var(--c-value); }
  .lost { background: var(--c-bad); opacity: 0.7; }
  .tick { position: absolute; top: -2px; bottom: -2px; width: 3px; margin-left: -1.5px; background: var(--text); }
  .kept-t b { color: var(--c-value); }
  .lost-t b { color: var(--c-bad); }
  .readouts div { overflow-wrap: anywhere; }
  .curve { max-width: 440px; margin: 0.6rem auto 0; }
  .cv { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .mx { fill: var(--c-good); stroke: var(--text); stroke-width: 1.5; }
  .mn { fill: var(--c-bad); stroke: var(--text); stroke-width: 1.5; }
  .curve-cap { text-align: center; font-size: 0.82rem; color: var(--text-muted); margin: 0.1rem 0 0.5rem; }
  .cur { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .now { fill: var(--accent); stroke: var(--text); stroke-width: 1.5; }
</style>
