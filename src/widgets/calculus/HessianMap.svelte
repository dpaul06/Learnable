<script lang="ts">
  // P1.C8: a contour map with a draggable point. At the point the widget shows the Hessian, its eigenvalues (the principal
  // curvatures) with their two perpendicular axes, the curvature along a direction you choose, and, if you ask, the contour
  // lines of the quadratic model f + gradient·d + ½ dᵀHd. Both axes use the same pixels per unit.
  import { onMount } from 'svelte';
  import { draggable } from '../kit/drag';
  import type { Scales } from '../kit/Plot.svelte';
  import { arrowGeometry, clamp, fmt, niceTicks } from '../kit/math';
  import { placeLabels, type LabelIn, type Rect } from '../linear-algebra/labels';
  import { makeGrid, contour, segPath } from './gradientFns';
  import { HMAPS, eig2, curvKind, curvAlong, model, hgridFor } from './hessianFns';

  let { initial = 'loss' }: { initial?: string } = $props();

  const first = HMAPS.find((m) => m.key === initial) ?? HMAPS[0];
  let key = $state(first.key);
  let px = $state(first.x0);
  let py = $state(first.y0);
  let showAxes = $state(true);
  let showModel = $state(false);
  let phi = $state(53.1301); // the angle of the direction u, in degrees
  let follow = $state(false);
  let canHover = $state(false);
  onMount(() => { canHover = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches; });

  const M = $derived(HMAPS.find((m) => m.key === key)!);
  const padL = 34, padR = 12, padT = 12, padB = 28;
  let W = $state(360);
  const plotW = $derived(Math.min(W > 60 ? W : 360, 620));
  const bw = $derived(plotW - padL - padR);
  const k = $derived(bw / (M.xr[1] - M.xr[0]));
  const bh = $derived(k * (M.yr[1] - M.yr[0]));
  const H = $derived(bh + padT + padB);
  let svgEl: SVGSVGElement | undefined = $state();
  const S = $derived<Scales>({
    sx: (x) => padL + (x - M.xr[0]) * k,
    sy: (y) => padT + bh - (y - M.yr[0]) * k,
    ix: (u) => M.xr[0] + (u - padL) / k,
    iy: (v) => M.yr[0] + (padT + bh - v) / k,
    toData: (e) => {
      const r = svgEl!.getBoundingClientRect();
      const u = ((e.clientX - r.left) / r.width) * plotW;
      const v = ((e.clientY - r.top) / r.height) * H;
      return { x: M.xr[0] + (u - padL) / k, y: M.yr[0] + (padT + bh - v) / k };
    },
    width: plotW, height: H, box: { left: padL, right: padL + bw, top: padT, bottom: padT + bh },
  });

  // ---- the function at the point ----
  const f0 = $derived(M.f(px, py));
  const g = $derived(M.grad(px, py));
  const gn = $derived(Math.hypot(g[0], g[1]));
  const crit = $derived(gn < 1e-9);
  const h = $derived(M.hess(px, py));
  const E = $derived(eig2(h[0], h[1], h[2]));
  const kind = $derived(curvKind(E.l1, E.l2));
  const ux = $derived(Math.cos((phi * Math.PI) / 180));
  const uy = $derived(Math.sin((phi * Math.PI) / 180));
  const kappa = $derived(curvAlong(h, ux, uy));
  const cond = $derived(kind === 'bowl' ? E.l1 / E.l2 : null);

  // ---- contour lines ----
  const grid = $derived(hgridFor(M));
  const levelsD = $derived(segPath(M.levels.flatMap((lv) => contour(grid, lv))));
  const throughD = $derived(segPath(contour(grid, f0)));
  const modelD = $derived.by(() => {
    if (!showModel) return '';
    const q = model(M, px, py);
    const gq = makeGrid(q, M.xr, M.yr, 100);
    return segPath(M.levels.flatMap((lv) => contour(gq, lv)));
  });

  // ---- arrows and axes (pixel lengths) ----
  const o = $derived({ x: S.sx(px), y: S.sy(py) });
  const axisLen = $derived(0.2 * Math.min(bw, bh));
  const uLen = $derived(0.3 * Math.min(bw, bh));
  const scr = (vx: number, vy: number, L: number) => ({ x: o.x + vx * L, y: o.y - vy * L });
  const p1 = $derived(scr(E.v1[0], E.v1[1], axisLen)), m1 = $derived(scr(E.v1[0], E.v1[1], -axisLen));
  const p2 = $derived(scr(E.v2[0], E.v2[1], axisLen)), m2 = $derived(scr(E.v2[0], E.v2[1], -axisLen));
  const tipU = $derived(scr(ux, uy, uLen));
  const arrowU = $derived(arrowGeometry(o.x, o.y, tipU.x, tipU.y, 12));
  const axesOn = $derived(showAxes && !E.round);

  function setPoint(x: number, y: number) {
    const nx = clamp(Math.round(x * 20) / 20, M.xr[0], M.xr[1]);
    const ny = clamp(Math.round(y * 20) / 20, M.yr[0], M.yr[1]);
    px = +nx.toFixed(4);
    py = +ny.toFixed(4);
  }
  function choose(kk: string) {
    const m = HMAPS.find((q) => q.key === kk)!;
    key = kk; px = m.x0; py = m.y0;
  }
  const reset = () => { px = M.x0; py = M.y0; };
  const goFlat = () => { if (M.flat) { px = M.flat[0]; py = M.flat[1]; } };
  const deg = (vx: number, vy: number) => (((Math.atan2(vy, vx) * 180) / Math.PI) % 180 + 180) % 180;
  function keyMove(e: KeyboardEvent) {
    const d = e.shiftKey ? 0.5 : 0.05;
    const mv: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
    const m = mv[e.key];
    if (!m) return;
    e.preventDefault();
    setPoint(px + m[0], py + m[1]);
  }
  const inside = (p: { x: number; y: number }) => p.x >= M.xr[0] && p.x <= M.xr[1] && p.y >= M.yr[0] && p.y <= M.yr[1];
  function onMove(e: PointerEvent) {
    if (!follow || e.pointerType !== 'mouse') return;
    const p = S.toData(e);
    if (inside(p)) setPoint(p.x, p.y);
  }
  function onTap(e: MouseEvent) {
    const p = S.toData(e);
    if (inside(p)) setPoint(p.x, p.y);
  }

  // ---- labels ----
  const dotRect = (x: number, y: number, r = 13): Rect => ({ l: x - r, r: x + r, t: y - r, b: y + r });
  const segRects = (a: { x: number; y: number }, c: { x: number; y: number }, half = 5): Rect[] => {
    const n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 8));
    return Array.from({ length: n + 1 }, (_, i) => ({ l: a.x + ((c.x - a.x) * i) / n - half, r: a.x + ((c.x - a.x) * i) / n + half, t: a.y + ((c.y - a.y) * i) / n - half, b: a.y + ((c.y - a.y) * i) / n + half }));
  };
  const labels = $derived.by(() => {
    const items: (LabelIn & { id: string })[] = [];
    const ang = (a: { x: number; y: number }) => Math.atan2(a.y - o.y, a.x - o.x);
    if (axesOn) {
      items.push({ id: 'l1', text: 'λ₁', x: p1.x, y: p1.y, ang: ang(p1), size: 21, alt: [{ x: m1.x, y: m1.y, ang: ang(m1) }] });
      items.push({ id: 'l2', text: 'λ₂', x: p2.x, y: p2.y, ang: ang(p2), size: 21, alt: [{ x: m2.x, y: m2.y, ang: ang(m2) }] });
    }
    items.push({ id: 'u', text: 'u', x: tipU.x, y: tipU.y, ang: ang(tipU), size: 21 });
    const hard: Rect[] = [dotRect(o.x, o.y)];
    const soft: Rect[] = [...segRects(o, tipU), ...(axesOn ? [...segRects(m1, p1), ...segRects(m2, p2)] : [])];
    const placed = placeLabels(items, S, hard, soft);
    return placed.map((l, i) => ({ ...l, id: items[i].id }));
  });

  const xt = $derived(niceTicks(M.xr[0], M.xr[1], Math.max(3, Math.round(bw / 70))));
  const yt = $derived(niceTicks(M.yr[0], M.yr[1], Math.max(3, Math.round(bh / 45))));
  const nm = $derived(M.vf);

  const kindWord = $derived({ bowl: 'bowl-shaped (both eigenvalues positive)', hill: 'hill-shaped (both negative)', saddle: 'saddle-shaped (one positive, one negative)', zero: 'flat along one axis to second order (an eigenvalue is 0)' }[kind]);
  const status = $derived.by(() => {
    let cls = '';
    let t: string;
    if (crit) {
      if (kind === 'bowl') { t = 'The gradient is zero here and both eigenvalues are positive: this flat point is a bowl, a local minimum.'; cls = 'good'; }
      else if (kind === 'hill') { t = 'The gradient is zero here and both eigenvalues are negative: this flat point is a hill, a local maximum.'; cls = 'good'; }
      else if (kind === 'saddle') { t = 'The gradient is zero here, one eigenvalue is positive and one is negative: this flat point is a saddle, neither a minimum nor a maximum. The ground curves up along the λ₁ axis and down along the λ₂ axis.'; cls = 'warn'; }
      else { t = M.zeroNote ?? 'The gradient is zero here but an eigenvalue is 0, so the Hessian alone cannot decide.'; cls = 'warn'; }
    } else {
      t = `The gradient is not zero here (length ${fmt(gn, 2)}), so this is not a flat point and the Hessian does not name a minimum, maximum or saddle. It still says how the ground bends: ${kindWord}.`;
    }
    if (E.round && kind !== 'zero') t += ' The two eigenvalues are equal, so the ground bends the same in every direction and no special axes are drawn.';
    if (showModel) {
      t += M.quadratic
        ? ' The dashed lines of the quadratic model lie exactly on the true contour lines, because the Hessian is the same everywhere for this function.'
        : ' The dashed lines are the contour lines of the quadratic model built at this point: they follow the true lines near the point and drift away farther out, where the Hessian changes.';
      if (kind === 'zero') t += ' The model is flat along the axis of the zero eigenvalue, while the true function can still rise or fall there.';
    }
    return { cls, text: t };
  });
  const ariaMap = $derived(`Contour map of ${M.label}. The point is at (${fmt(px, 2)}, ${fmt(py, 2)}), where ${nm} is ${fmt(f0, 2)}, the Hessian eigenvalues are ${fmt(E.l1, 3)} and ${fmt(E.l2, 3)}, and the curvature along the chosen direction is ${fmt(kappa, 3)}.`);
</script>

<div class="widget hm-widget" data-key={key}>
  <p class="widget-title">Drag the point and read the Hessian</p>
  <div class="widget-row" role="group" aria-label="Choose a function">
    {#each HMAPS as m (m.key)}
      <button type="button" class="btn btn-small" aria-pressed={key === m.key} data-testid={`hm-${m.key}`} onclick={() => choose(m.key)}>{m.name}</button>
    {/each}
  </div>
  <p class="fn-label" data-testid="hm-label">{M.label}. {M.hessText}</p>

  <div class="map" bind:clientWidth={W}>
    <svg bind:this={svgEl} viewBox={`0 0 ${plotW} ${H}`} width={plotW} height={H} role="img" data-testid="hm-svg" onpointermove={onMove} aria-label={ariaMap}>
      <defs><clipPath id={`hm-clip-${key}`}><rect x={padL} y={padT} width={bw} height={bh} /></clipPath></defs>
      <rect class="frame" x={padL} y={padT} width={bw} height={bh} data-testid="hm-frame" />
      <g class="axes">
        {#each xt as t (t)}<text x={S.sx(t)} y={padT + bh + 16} text-anchor="middle">{fmt(t)}</text>{/each}
        {#each yt as t (t)}<text x={padL - 5} y={S.sy(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
        <text class="axis-label" x={padL + bw} y={padT + bh + 25} text-anchor="end">{M.vx}</text>
        <text class="axis-label" x={4} y={padT + 10}>{M.vy}</text>
      </g>
      <g clip-path={`url(#hm-clip-${key})`}>
        {#if M.xr[0] < 0 && M.xr[1] > 0}<line class="zero" x1={S.sx(0)} x2={S.sx(0)} y1={padT} y2={padT + bh} />{/if}
        {#if M.yr[0] < 0 && M.yr[1] > 0}<line class="zero" y1={S.sy(0)} y2={S.sy(0)} x1={padL} x2={padL + bw} />{/if}
        <g transform={`translate(${S.sx(0)} ${S.sy(0)}) scale(${k} ${-k})`}>
          <path class="levels" d={levelsD} data-testid="hm-levels" />
          {#if showModel}<path class="model" d={modelD} data-testid="hm-model" />{/if}
          <path class="through" d={throughD} data-testid="hm-through" />
        </g>
        {#if axesOn}
          <line class="ax1" x1={m1.x} y1={m1.y} x2={p1.x} y2={p1.y} data-testid="hm-ax1" />
          <line class="ax2" x1={m2.x} y1={m2.y} x2={p2.x} y2={p2.y} data-testid="hm-ax2" />
        {/if}
        <line {...arrowU.shaft} class="ushaft" data-testid="hm-u" /><polygon points={arrowU.head} class="uhead" />
      </g>
      <rect class="tap" x={padL} y={padT} width={bw} height={bh} fill="transparent" onclick={onTap} role="presentation" data-testid="hm-tap" />
      {#each labels as l (l.id)}
        <text class={`lbl ${l.id}`} x={l.x} y={l.y} text-anchor="middle" data-testid={`hm-label-${l.id}`}>{l.text}</text>
      {/each}
      <g class="handle" tabindex="0" role="button" data-testid="hm-handle"
        aria-label={`The point (${fmt(px, 2)}, ${fmt(py, 2)}). Drag it, or use the arrow keys (hold Shift for bigger steps).`}
        onkeydown={keyMove}
        {@attach draggable(() => S, (x, y) => setPoint(x, y))}>
        <circle cx={o.x} cy={o.y} r="22" fill="transparent" />
        <circle class="handle-ring" cx={o.x} cy={o.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="3" />
      </g>
    </svg>
  </div>

  <div class="widget-row" role="group" aria-label="What to show">
    <label class="chk"><input type="checkbox" bind:checked={showAxes} data-testid="hm-showaxes" /> Eigen-directions</label>
    <label class="chk"><input type="checkbox" bind:checked={showModel} data-testid="hm-showmodel" /> Quadratic model (dashed)</label>
    {#if canHover}<label class="chk"><input type="checkbox" bind:checked={follow} data-testid="hm-follow" /> Follow the mouse</label>{/if}
  </div>

  <div class="widget-controls two">
    <div class="slider">
      <label for="hm-phi"><span>Direction u (angle in degrees)</span><output for="hm-phi">{fmt(phi, 2)}</output></label>
      <input id="hm-phi" type="range" min="0" max="180" step="0.5" value={phi} aria-valuetext={`${fmt(phi, 2)} degrees`} data-testid="hm-phi"
        oninput={(e) => { phi = +(e.currentTarget as HTMLInputElement).value; }} />
    </div>
    <div class="widget-row nomt" role="group" aria-label="Set the direction and the point">
      <button type="button" class="btn btn-small" data-testid="hm-u-06" onclick={() => (phi = 53.1301)}>u = (0.6, 0.8)</button>
      <button type="button" class="btn btn-small" data-testid="hm-u-v1" onclick={() => (phi = E.round ? 0 : deg(E.v1[0], E.v1[1]))}>along λ₁</button>
      <button type="button" class="btn btn-small" data-testid="hm-u-v2" onclick={() => (phi = E.round ? 90 : deg(E.v2[0], E.v2[1]))}>along λ₂</button>
      <button type="button" class="btn btn-small" data-testid="hm-reset" onclick={reset}>Reset</button>
      {#if M.flat}<button type="button" class="btn btn-small" data-testid="hm-flat" onclick={goFlat}>Go to the flat spot</button>{/if}
    </div>
  </div>

  <div class="readouts two" data-testid="hm-readouts">
    <div><span class="c-value">point</span> ({M.vx}, {M.vy}) = <b data-testid="hm-point">({fmt(px, 2)}, {fmt(py, 2)})</b></div>
    <div>{nm} = <b data-testid="hm-f">{fmt(f0, 3)}</b></div>
    <div class="c-grad">gradient = <b data-testid="hm-grad">({fmt(g[0], 3)}, {fmt(g[1], 3)})</b></div>
    <div class="c-grad">length ‖gradient‖ = <b data-testid="hm-gnorm">{fmt(gn, 3)}</b></div>
    <div class="full hmat">
      <span>Hessian</span>
      <span class="mat" data-testid="hm-h">
        <b data-testid="hm-h00">{fmt(h[0], 3)}</b><b data-testid="hm-h01">{fmt(h[1], 3)}</b>
        <b data-testid="hm-h10">{fmt(h[1], 3)}</b><b data-testid="hm-h11">{fmt(h[2], 3)}</b>
      </span>
    </div>
    <div>eigenvalue λ₁ (largest) = <b data-testid="hm-l1">{fmt(E.l1, 3)}</b></div>
    <div>eigenvalue λ₂ (smallest) = <b data-testid="hm-l2">{fmt(E.l2, 3)}</b></div>
    <div>direction of λ₁ = <b data-testid="hm-v1">({fmt(E.v1[0], 3)}, {fmt(E.v1[1], 3)})</b></div>
    <div>direction of λ₂ = <b data-testid="hm-v2">({fmt(E.v2[0], 3)}, {fmt(E.v2[1], 3)})</b></div>
    <div class="full">curvature type: <b data-testid="hm-type">{kind === 'zero' ? 'an eigenvalue is 0' : kind}</b>{#if cond !== null} · condition number λ₁/λ₂ = <b data-testid="hm-cond">{fmt(cond, 2)}</b>{/if}</div>
    <div class="full c-second">curvature along u = ({fmt(ux, 3)}, {fmt(uy, 3)}): uᵀHu = <b data-testid="hm-curv">{fmt(kappa, 3)}</b></div>
  </div>
  <p class={`status ${status.cls}`} aria-live="polite" data-testid="hm-status">{status.text}</p>
  <p class="widget-hint">Thin lines are contour lines ({M.levelsText}); the thick line passes through your point. λ₁ ≥ λ₂ are the eigenvalues of the Hessian at the point: the solid blue line is the direction in which the ground bends most upward, the dashed blue line the perpendicular direction. The pink arrow u is the direction whose curvature uᵀHu is read out; that curvature always lies between λ₂ and λ₁.</p>
</div>

<style>
  .fn-label { margin: 0.1rem 0.25rem 0.4rem; font-size: 0.88rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .map { max-width: 620px; margin: 0 auto; }
  svg { display: block; margin: 0 auto; max-width: 100%; touch-action: manipulation; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 13px; }
  .zero { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 2 4; opacity: 0.5; }
  .levels, .model, .through { vector-effect: non-scaling-stroke; fill: none; }
  .levels { stroke: var(--text-muted); stroke-width: 1; opacity: 0.7; }
  .model { stroke: var(--c-second); stroke-width: 1.8; stroke-dasharray: 6 4; }
  .through { stroke: var(--text); stroke-width: 2.2; stroke-linecap: round; }
  .ax1 { stroke: var(--c-value); stroke-width: 3.5; stroke-linecap: round; }
  .ax2 { stroke: var(--c-value); stroke-width: 3.5; stroke-linecap: round; stroke-dasharray: 8 6; }
  .ushaft { stroke: var(--c-second); stroke-width: 3.5; stroke-linecap: round; }
  .uhead { fill: var(--c-second); }
  .tap { cursor: crosshair; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; stroke-linejoin: round; font-size: 17px; }
  .lbl.l1, .lbl.l2 { fill: var(--c-value); }
  .lbl.u { fill: var(--c-second); }
  .slider { display: grid; gap: 0.15rem; min-width: 0; }
  .slider label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .slider output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 600; color: var(--accent); }
  .slider input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .nomt { margin-top: 0; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .readouts div { overflow-wrap: anywhere; }
  .c-second { color: var(--c-second); }
  .hmat { display: flex; align-items: center; gap: 0.6rem; }
  .mat { display: inline-grid; grid-template-columns: repeat(2, minmax(3.2rem, auto)); gap: 0.1rem 0.9rem; padding: 0.15rem 0.6rem; border-left: 2px solid var(--text-muted); border-right: 2px solid var(--text-muted); border-radius: 6px; text-align: center; font-variant-numeric: tabular-nums; }
</style>
