<script lang="ts">
  // P3.A6: contours of a loss (ellipses around its unconstrained minimum) meeting an L2 disc and an L1 diamond of the same size t.
  // The two constrained optima are computed exactly (see regularizationGeometryFns.ts). No animation anywhere.
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import type { Scales } from '../kit/Plot.svelte';
  import { clamp, fmt } from '../kit/math';
  import { SHAPES, matrixOf, loss, solveL1, solveL2, contourPoints, type V2 } from './regularizationGeometryFns';

  const R = 3.2; // the plot shows −R … R on both axes
  let shapeKey = $state('tall');
  let c = $state<V2>([2, 1.5]);
  let t = $state(1.5);

  const shape = $derived(SHAPES.find((s) => s.key === shapeKey)!);
  const A = $derived(matrixOf(shape));
  const s2 = $derived(solveL2(A, c, t));
  const s1 = $derived(solveL1(A, c, t));
  const l2 = $derived(loss(A, c, s2.w));
  const l1 = $derived(loss(A, c, s1.w));
  const zero = (v: number) => Math.abs(v) < 1e-9;
  const sparse1 = $derived(s1.active && (zero(s1.w[0]) || zero(s1.w[1])));
  const sparse2 = $derived(s2.active && (zero(s2.w[0]) || zero(s2.w[1])));

  // ---------------------------------------------------------------- geometry (equal pixels per unit on both axes)
  const padL = 30, padR = 12, padT = 24, padB = 28;
  let W = $state(360);
  const plotW = $derived(Math.min(W > 60 ? W : 360, 480));
  const bw = $derived(plotW - padL - padR);
  const k = $derived(bw / (2 * R));
  const H = $derived(bw + padT + padB);
  let svgEl: SVGSVGElement | undefined = $state();
  const S = $derived<Scales>({
    sx: (x) => padL + (x + R) * k,
    sy: (y) => padT + bw - (y + R) * k,
    ix: (u) => (u - padL) / k - R,
    iy: (v) => (padT + bw - v) / k - R,
    toData: (e) => {
      const r = svgEl!.getBoundingClientRect();
      const u = ((e.clientX - r.left) / r.width) * plotW;
      const v = ((e.clientY - r.top) / r.height) * H;
      return { x: (u - padL) / k - R, y: (padT + bw - v) / k - R };
    },
    width: plotW, height: H, box: { left: padL, right: padL + bw, top: padT, bottom: padT + bw },
  });
  const px = (p: V2) => `${S.sx(p[0]).toFixed(1)} ${S.sy(p[1]).toFixed(1)}`;
  const path = (pts: V2[]) => 'M' + pts.map(px).join('L');

  // contour levels: a ladder, so there are a few rings near c and sparser ones outside
  const LEVELS = [0.05, 0.15, 0.35, 0.7, 1.2, 2, 3.2, 5, 8, 12, 18, 26];
  const levelsD = $derived(LEVELS.map((lv) => path(contourPoints(A, c, lv))).join(' '));
  const through2 = $derived(s2.active && l2 > 1e-9 ? path(contourPoints(A, c, l2)) : '');
  const through1 = $derived(s1.active && l1 > 1e-9 ? path(contourPoints(A, c, l1)) : '');
  const circleD = $derived(`M${px([-t, 0])}` + [...Array(73).keys()].map((i) => `L${px([t * Math.cos((i * Math.PI) / 36), t * Math.sin((i * Math.PI) / 36)])}`).join('') + 'Z');
  const diamondD = $derived(`M${px([t, 0])}L${px([0, t])}L${px([-t, 0])}L${px([0, -t])}Z`);
  const ticks = [-3, -2, -1, 0, 1, 2, 3];
  const diamondMark = (p: V2, r = 8) => { const x = S.sx(p[0]), y = S.sy(p[1]); return `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`; };

  // ---------------------------------------------------------------- moving the minimum
  const lim = 2.9;
  function setC(x: number, y: number) { c = [clamp(Math.round(x * 20) / 20, -lim, lim), clamp(Math.round(y * 20) / 20, -lim, lim)]; }
  function onDrag(x: number, y: number) { setC(x, y); }
  function keyMove(e: KeyboardEvent) {
    const d = 0.05 * (e.shiftKey ? 10 : 2);
    let dx = 0, dy = 0;
    if (e.key === 'ArrowLeft') dx = -d; else if (e.key === 'ArrowRight') dx = d; else if (e.key === 'ArrowUp') dy = d; else if (e.key === 'ArrowDown') dy = -d; else return;
    e.preventDefault();
    setC(c[0] + dx, c[1] + dy);
  }
  const PRESETS: { name: string; v: V2 }[] = [
    { name: 'Near the w₁ axis', v: [2.2, 0.5] },
    { name: 'On the diagonal', v: [1.8, 1.8] },
    { name: 'Far from both axes', v: [-1.5, 2.2] },
  ];

  const nz = (v: number) => (zero(v) ? '0' : fmt(v, 3));
  const wTxt = (w: V2) => `(${nz(w[0])}, ${nz(w[1])})`;
  const status1 = $derived.by(() => {
    if (!s1.active) return { cls: '', text: 'The unconstrained minimum is inside the diamond, so the L1 constraint does nothing here.' };
    if (sparse1) return { cls: 'good', text: `The L1 solution is on the ${zero(s1.w[1]) ? 'w₁' : 'w₂'} axis: ${zero(s1.w[1]) ? 'w₂' : 'w₁'} is exactly 0. The loss contour touches the diamond at a corner.` };
    return { cls: '', text: 'The L1 solution is on a side of the diamond, not at a corner, so both weights are non-zero for this t.' };
  });
  const status2 = $derived.by(() => {
    if (!s2.active) return { cls: '', text: 'The unconstrained minimum is inside the disc, so the L2 constraint does nothing here.' };
    if (sparse2) return { cls: '', text: 'The L2 solution happens to lie on an axis here.' };
    return { cls: '', text: 'The L2 solution is a smooth touching point: both weights are non-zero.' };
  });
</script>

<div class="widget rg-widget">
  <p class="widget-title">Loss contours against the L2 disc and the L1 diamond</p>
  <div class="widget-row" role="group" aria-label="Shape of the loss contours">
    {#each SHAPES as q (q.key)}
      <button type="button" class="btn btn-small" aria-pressed={shapeKey === q.key} data-testid={`rg-shape-${q.key}`} onclick={() => (shapeKey = q.key)}>{q.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Place the unconstrained minimum">
    {#each PRESETS as q (q.name)}
      <button type="button" class="btn btn-small" data-testid={`rg-preset-${q.v[0]}`} onclick={() => (c = [q.v[0], q.v[1]])}>{q.name}</button>
    {/each}
  </div>
  <p class="fn-label" data-testid="rg-shape-text">Loss L(w) = ½ (w − w*)ᵀ A (w − w*): {shape.text}.</p>

  <div class="map" bind:clientWidth={W}>
    <svg bind:this={svgEl} viewBox={`0 0 ${plotW} ${H}`} width={plotW} height={H} role="img" data-testid="rg-svg"
      aria-label={`The weight plane. The loss has its lowest point at (${fmt(c[0], 2)}, ${fmt(c[1], 2)}). With size t = ${fmt(t, 2)}, the L2 solution is ${wTxt(s2.w)} and the L1 solution is ${wTxt(s1.w)}.`}>
      <defs><clipPath id="rg-clip"><rect x={padL} y={padT} width={bw} height={bw} /></clipPath></defs>
      <rect class="frame" x={padL} y={padT} width={bw} height={bw} />
      <g class="axes">
        {#each ticks as v (v)}
          <text x={S.sx(v)} y={padT + bw + 16} text-anchor="middle">{v}</text>
          {#if v !== 0}<text x={padL - 5} y={S.sy(v) + 4} text-anchor="end">{v}</text>{/if}
        {/each}
        <text class="axis-label" x={padL + bw} y={padT + bw + 26} text-anchor="end">w₁</text>
        <text class="axis-label" x={padL} y={padT - 8}>w₂</text>
      </g>
      <g clip-path="url(#rg-clip)">
        <line class="axis0" x1={padL} x2={padL + bw} y1={S.sy(0)} y2={S.sy(0)} />
        <line class="axis0" y1={padT} y2={padT + bw} x1={S.sx(0)} x2={S.sx(0)} />
        <path class="levels" d={levelsD} data-testid="rg-levels" />
        <path class="disc" d={circleD} data-testid="rg-disc" />
        <path class="dia" d={diamondD} data-testid="rg-diamond" />
        {#if through2}<path class="touch l2" d={through2} />{/if}
        {#if through1}<path class="touch l1" d={through1} />{/if}
        {#if sparse1}<circle class="halo" cx={S.sx(s1.w[0])} cy={S.sy(s1.w[1])} r="14" data-testid="rg-halo" />{/if}
        <circle class="mark l2" cx={S.sx(s2.w[0])} cy={S.sy(s2.w[1])} r="6.5" data-testid="rg-mark-l2" />
        <polygon class="mark l1" points={diamondMark(s1.w)} data-testid="rg-mark-l1" />
      </g>
      <g class="handle" tabindex="0" role="slider" aria-orientation="horizontal" aria-valuemin={-lim} aria-valuemax={lim} aria-valuenow={c[0]}
        aria-valuetext={`unconstrained minimum at (${fmt(c[0], 2)}, ${fmt(c[1], 2)})`} data-testid="rg-handle"
        aria-label="The unconstrained minimum of the loss. Arrow keys move it; hold Shift for bigger steps."
        onkeydown={keyMove}
        {@attach draggable(() => S, onDrag)}>
        <circle cx={S.sx(c[0])} cy={S.sy(c[1])} r="22" fill="transparent" />
        <circle class="handle-ring" cx={S.sx(c[0])} cy={S.sy(c[1])} r="8" fill="var(--bg-elev)" stroke="var(--text)" stroke-width="3" />
        <circle cx={S.sx(c[0])} cy={S.sy(c[1])} r="2.5" fill="var(--text)" />
      </g>
    </svg>
  </div>

  <ul class="legend" aria-label="Legend">
    <li><span class="sw handle-sw"></span> unconstrained minimum w* (drag me)</li>
    <li><span class="sw l2-sw"></span> L2 disc and its best point</li>
    <li><span class="sw l1-sw"></span> L1 diamond and its best point</li>
  </ul>

  <div class="widget-controls two">
    <Slider label="Size t (disc radius and diamond corner)" bind:value={t} min={0.1} max={3.5} step={0.05} digits={2} />
    <Slider label="Unconstrained minimum, w₁*" value={c[0]} min={-lim} max={lim} step={0.05} digits={2} oninput={(v) => setC(v, c[1])} />
    <Slider label="Unconstrained minimum, w₂*" value={c[1]} min={-lim} max={lim} step={0.05} digits={2} oninput={(v) => setC(c[0], v)} />
  </div>

  <div class="readouts" data-testid="rg-readouts">
    <div class="full">unconstrained best w* = <b data-testid="rg-wstar">({fmt(c[0], 2)}, {fmt(c[1], 2)})</b></div>
    <div class="full c-l2">L2 disc: w = <b data-testid="rg-w2">{wTxt(s2.w)}</b>, loss <b data-testid="rg-loss2">{fmt(l2, 3)}</b>, matching penalty μ = <b data-testid="rg-lam2">{fmt(s2.lambda, 3)}</b></div>
    <div class="full c-l1">L1 diamond: w = <b data-testid="rg-w1">{wTxt(s1.w)}</b>, loss <b data-testid="rg-loss1">{fmt(l1, 3)}</b>, matching penalty λ = <b data-testid="rg-lam1">{fmt(s1.lambda, 3)}</b></div>
  </div>
  <p class={`status ${status1.cls}`} aria-live="polite" data-testid="rg-status1">{status1.text}</p>
  <p class="status" aria-live="polite" data-testid="rg-status2">{status2.text}</p>
  <p class="widget-hint">Grey ovals are contours of the loss (lower toward the centre dot w*). The dashed ovals pass through each best point: they touch the shape there. The disc has radius t and the diamond has corners at distance t on the axes. The matching penalty is the strength μ (for L2, in L + μ/2·‖w‖²) or λ (for L1, in L + λ‖w‖₁) that gives the same point as the constraint, with L(w) = ½(w − w*)ᵀA(w − w*).</p>
</div>

<style>
  .fn-label { margin: 0.4rem 0.25rem 0.4rem; font-size: 0.88rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .map { max-width: 480px; margin: 0 auto; }
  svg { display: block; margin: 0 auto; max-width: 100%; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 13px; }
  .axis0 { stroke: var(--border); stroke-width: 1.2; }
  .levels { fill: none; stroke: var(--text-muted); stroke-width: 1; opacity: 0.55; }
  .disc { fill: color-mix(in srgb, var(--c-value) 10%, transparent); stroke: var(--c-value); stroke-width: 2.6; }
  .dia { fill: color-mix(in srgb, var(--c-second) 12%, transparent); stroke: var(--c-second); stroke-width: 2.6; stroke-linejoin: miter; }
  .touch { fill: none; stroke-width: 1.8; stroke-dasharray: 5 3; }
  .touch.l2 { stroke: var(--c-value); }
  .touch.l1 { stroke: var(--c-second); }
  .mark.l2 { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; }
  .mark.l1 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .halo { fill: none; stroke: var(--c-good); stroke-width: 3; }
  .handle { cursor: grab; }
  .handle:focus-visible .handle-ring { stroke-width: 5; }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; margin: 0.5rem 0.25rem; padding: 0; font-size: 0.85rem; color: var(--text-muted); }
  .sw { display: inline-block; width: 12px; height: 12px; margin-right: 0.35rem; vertical-align: -1px; }
  .handle-sw { border: 3px solid var(--text); border-radius: 50%; width: 14px; height: 14px; box-sizing: border-box; }
  .l2-sw { background: var(--c-value); border-radius: 50%; }
  .l1-sw { background: var(--c-second); transform: rotate(45deg) scale(0.85); }
  .c-l2 { color: var(--c-value); }
  .c-l1 { color: var(--c-second); }
  .readouts div { overflow-wrap: anywhere; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
</style>
