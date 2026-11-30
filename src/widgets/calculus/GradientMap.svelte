<script lang="ts">
  // P1.C5: a contour map of f(x, y) with a draggable point. The orange arrow is the gradient at the point: it points
  // uphill, crosses the contour line at a right angle, and its length is the steepest slope. Both axes use the same
  // pixels per unit, so right angles look like right angles.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import type { Scales } from '../kit/Plot.svelte';
  import { arrowGeometry, clamp, fmt, niceTicks } from '../kit/math';
  import { placeLabels, type LabelIn, type Rect } from '../linear-algebra/labels';
  import { MAPS, gridFor, contour, segPath, measureAngle } from './gradientFns';

  let { initial = 'loss' }: { initial?: string } = $props();

  const first = MAPS.find((m) => m.key === initial) ?? MAPS[0];
  let key = $state(first.key);
  let px = $state(first.x0);
  let py = $state(first.y0);
  let showNeg = $state(false);
  let showField = $state(false);
  let showStep = $state(false);
  let follow = $state(false);
  let canHover = $state(false);
  let eta = $state(first.eta);
  let trail = $state<{ x: number; y: number }[]>([]);
  let last = $state<{ f0: number; f1: number; eta: number } | null>(null);

  onMount(() => { canHover = typeof matchMedia === 'function' && matchMedia('(hover: hover) and (pointer: fine)').matches; });

  const M = $derived(MAPS.find((m) => m.key === key)!);
  const padL = 34, padR = 12, padT = 12, padB = 28;
  let W = $state(360);
  const plotW = $derived(Math.min(W > 60 ? W : 360, 620));
  const bw = $derived(plotW - padL - padR);
  const k = $derived(bw / (M.xr[1] - M.xr[0]));
  const bh = $derived(k * (M.yr[1] - M.yr[0]));
  const H = $derived(bh + padT + padB);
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
  let svgEl: SVGSVGElement | undefined = $state();

  // ---- the function at the point ----
  const f0 = $derived(M.f(px, py));
  const g = $derived(M.grad(px, py));
  const gn = $derived(Math.hypot(g[0], g[1]));
  const flat = $derived(gn < 1e-9);
  const nearFlat = $derived(!flat && gn < 0.03 * M.gref);

  // ---- contour lines (drawn in data coordinates; the group below maps them to pixels) ----
  const grid = $derived(gridFor(M));
  const levelsD = $derived(segPath(M.levels.flatMap((lv) => contour(grid, lv))));
  const throughD = $derived(segPath(contour(grid, f0)));
  const angle = $derived(measureAngle(M, px, py));

  // ---- arrows (pixel lengths) ----
  const unit = $derived(0.28 * Math.min(bw, bh));
  const maxLen = $derived(0.4 * Math.min(bw, bh));
  const rawLen = $derived((gn / M.gref) * unit);
  const len = $derived(Math.min(rawLen, maxLen));
  const capped = $derived(rawLen > maxLen + 0.5);
  const dir = $derived(flat ? { x: 0, y: 0 } : { x: g[0] / gn, y: -g[1] / gn }); // screen direction of the gradient
  const o = $derived({ x: S.sx(px), y: S.sy(py) });
  const tipU = $derived({ x: o.x + dir.x * len, y: o.y + dir.y * len });
  const tipD = $derived({ x: o.x - dir.x * len, y: o.y - dir.y * len });
  const arrowU = $derived(arrowGeometry(o.x, o.y, tipU.x, tipU.y, 13));
  const arrowD = $derived(arrowGeometry(o.x, o.y, tipD.x, tipD.y, 13));

  // ---- field of small arrows (direction only) ----
  const field = $derived.by(() => {
    const nx = 9;
    const ny = Math.max(3, Math.round((nx * (M.yr[1] - M.yr[0])) / (M.xr[1] - M.xr[0])));
    const out: { x: number; y: number; shaft: ReturnType<typeof arrowGeometry>['shaft']; head: string }[] = [];
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const x = M.xr[0] + ((i + 0.5) / nx) * (M.xr[1] - M.xr[0]);
        const y = M.yr[0] + ((j + 0.5) / ny) * (M.yr[1] - M.yr[0]);
        const [a, b] = M.grad(x, y);
        const n = Math.hypot(a, b);
        if (n < 1e-9) continue;
        const u = S.sx(x), v = S.sy(y);
        const L = 15;
        const a2 = arrowGeometry(u - ((a / n) * L) / 2, v + ((b / n) * L) / 2, u + ((a / n) * L) / 2, v - ((b / n) * L) / 2, 7);
        out.push({ x, y, shaft: a2.shaft, head: a2.head });
      }
    }
    return out;
  });

  // ---- one gradient-descent step ----
  const next = $derived({ x: px - eta * g[0], y: py - eta * g[1] });
  const nextIn = $derived(next.x >= M.xr[0] && next.x <= M.xr[1] && next.y >= M.yr[0] && next.y <= M.yr[1]);
  const fNext = $derived(M.f(next.x, next.y));

  function setPoint(x: number, y: number, user = true) {
    const nx = clamp(Math.round(x * 20) / 20, M.xr[0], M.xr[1]);
    const ny = clamp(Math.round(y * 20) / 20, M.yr[0], M.yr[1]);
    if (user) { trail = []; last = null; }
    px = +nx.toFixed(4);
    py = +ny.toFixed(4);
  }
  function choose(kk: string) {
    const m = MAPS.find((q) => q.key === kk)!;
    key = kk; px = m.x0; py = m.y0; eta = m.eta; trail = []; last = null;
  }
  function reset() { px = M.x0; py = M.y0; eta = M.eta; trail = []; last = null; }
  function goFlat() { if (M.flat) { px = M.flat[0]; py = M.flat[1]; trail = []; last = null; } }
  function step() {
    if (flat || !nextIn) return;
    trail = trail.length ? [...trail, { x: px, y: py }] : [{ x: px, y: py }];
    last = { f0, f1: fNext, eta };
    const nx = next.x, ny = next.y;
    px = +nx.toFixed(6);
    py = +ny.toFixed(6);
  }
  function keyMove(e: KeyboardEvent) {
    const d = e.shiftKey ? 0.5 : 0.05;
    const mv: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] };
    const m = mv[e.key];
    if (!m) return;
    e.preventDefault();
    setPoint(px + m[0], py + m[1]);
  }
  function onMove(e: PointerEvent) {
    if (!follow || e.pointerType !== 'mouse') return;
    const p = S.toData(e);
    if (p.x >= M.xr[0] && p.x <= M.xr[1] && p.y >= M.yr[0] && p.y <= M.yr[1]) setPoint(p.x, p.y);
  }
  function onTap(e: MouseEvent) {
    const p = S.toData(e);
    if (p.x >= M.xr[0] && p.x <= M.xr[1] && p.y >= M.yr[0] && p.y <= M.yr[1]) setPoint(p.x, p.y);
  }

  // ---- labels ----
  const dotRect = (x: number, y: number, h = 13): Rect => ({ l: x - h, r: x + h, t: y - h, b: y + h });
  const segRects = (a: { x: number; y: number }, c: { x: number; y: number }, half = 5): Rect[] => {
    const n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 8));
    return Array.from({ length: n + 1 }, (_, i) => ({ l: a.x + ((c.x - a.x) * i) / n - half, r: a.x + ((c.x - a.x) * i) / n + half, t: a.y + ((c.y - a.y) * i) / n - half, b: a.y + ((c.y - a.y) * i) / n + half }));
  };
  const labels = $derived.by(() => {
    const items: (LabelIn & { id: string })[] = [];
    const a0 = flat ? -Math.PI / 4 : Math.atan2(dir.y, dir.x);
    if (!flat) items.push({ id: 'grad', text: nm === 'ℒ' ? '∇ℒ' : '∇f', x: tipU.x, y: tipU.y, ang: a0, size: 18 });
    if (showNeg && !flat) items.push({ id: 'neg', text: nm === 'ℒ' ? '−∇ℒ' : '−∇f', x: tipD.x, y: tipD.y, ang: a0 + Math.PI, size: 18 });
    // the contour label sits beside the point, along the line (tangent direction)
    const tang = flat ? 0 : Math.atan2(dir.x, -dir.y);
    items.push({ id: 'level', text: `${M.vf} = ${fmt(f0, 2)}`, x: o.x, y: o.y, ang: tang, size: 14, alt: [{ x: o.x, y: o.y, ang: tang + Math.PI }] });
    const hard: Rect[] = [dotRect(o.x, o.y)];
    if (showStep && nextIn && !flat) hard.push(dotRect(S.sx(next.x), S.sy(next.y), 9));
    const soft: Rect[] = flat ? [] : [...segRects(o, tipU), ...(showNeg ? segRects(o, tipD) : [])];
    const placed = placeLabels(items, S, hard, soft);
    return placed.map((l, i) => ({ ...l, id: items[i].id }));
  });

  const xt = $derived(niceTicks(M.xr[0], M.xr[1], Math.max(3, Math.round(bw / 70))));
  const yt = $derived(niceTicks(M.yr[0], M.yr[1], Math.max(3, Math.round(bh / 45))));
  const nm = $derived(M.vf);
  const angleTxt = $derived(angle === null ? '—' : `${Math.round(angle)}°`);
  const gsym = $derived(nm === 'ℒ' ? '∇ℒ' : '∇f');

  const status = $derived.by(() => {
    if (last && trail.length) {
      const drop = last.f1 < last.f0 - 1e-12;
      const rise = last.f1 > last.f0 + 1e-12;
      const base = `${trail.length} step${trail.length > 1 ? 's' : ''} so far. The last one (η = ${fmt(last.eta, 3)}) took ${nm} from ${fmt(last.f0, 4)} to ${fmt(last.f1, 4)}`;
      if (drop) return { cls: 'good', text: `${base}: it went down.` };
      if (rise) return { cls: 'bad', text: `${base}: it went up. The step was too long for the straight-line (first-order) picture to hold.` };
      return { cls: '', text: `${base}: it did not change.` };
    }
    if (flat) return { cls: 'warn', text: `The gradient is exactly zero here, so there is no uphill direction to draw. A point like this can be a bottom, a top or a saddle${M.flat ? ` (this one is ${M.flatKind})` : ''}.` };
    if (nearFlat) return { cls: '', text: `The gradient is nearly zero here (length ${fmt(gn, 3)}): the ground is almost flat, so the arrow is very short.` };
    return { cls: '', text: `The orange arrow points uphill and crosses the contour line at a right angle. Its length, ‖${gsym}‖ = ${fmt(gn, 2)}, is the steepest slope at this point${capped ? ' (drawn shortened to fit)' : ''}.` };
  });
</script>

<div class="widget gm-widget" data-key={key}>
  <p class="widget-title">Drag the point over the contour map</p>
  <div class="widget-row" role="group" aria-label="Choose a function">
    {#each MAPS as m (m.key)}
      <button type="button" class="btn btn-small" aria-pressed={key === m.key} data-testid={`gm-${m.key}`} onclick={() => choose(m.key)}>{m.name}</button>
    {/each}
  </div>
  <p class="fn-label" data-testid="gm-label">{M.label}. {M.gradText}</p>

  <div class="map" bind:clientWidth={W}>
    <svg bind:this={svgEl} viewBox={`0 0 ${plotW} ${H}`} width={plotW} height={H} role="img" data-testid="gm-svg"
      onpointermove={onMove}
      aria-label={`Contour map of ${M.label}. The point is at (${fmt(px, 2)}, ${fmt(py, 2)}), where ${nm} is ${fmt(f0, 2)} and the gradient is (${fmt(g[0], 2)}, ${fmt(g[1], 2)}), of length ${fmt(gn, 2)}.`}>
      <defs><clipPath id={`gm-clip-${key}`}><rect x={padL} y={padT} width={bw} height={bh} /></clipPath></defs>
      <rect class="frame" x={padL} y={padT} width={bw} height={bh} />
      <g class="axes">
        {#each xt as t (t)}<text x={S.sx(t)} y={padT + bh + 16} text-anchor="middle">{fmt(t)}</text>{/each}
        {#each yt as t (t)}<text x={padL - 5} y={S.sy(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
        <text class="axis-label" x={padL + bw} y={padT + bh + 25} text-anchor="end">{M.vx}</text>
        <text class="axis-label" x={4} y={padT + 10}>{M.vy}</text>
      </g>
      <g clip-path={`url(#gm-clip-${key})`}>
        {#if M.xr[0] < 0 && M.xr[1] > 0}<line class="zero" x1={S.sx(0)} x2={S.sx(0)} y1={padT} y2={padT + bh} />{/if}
        {#if M.yr[0] < 0 && M.yr[1] > 0}<line class="zero" y1={S.sy(0)} y2={S.sy(0)} x1={padL} x2={padL + bw} />{/if}
        <g transform={`translate(${S.sx(0)} ${S.sy(0)}) scale(${k} ${-k})`}>
          <path class="levels" d={levelsD} data-testid="gm-levels" />
          <path class="through" d={throughD} data-testid="gm-through" />
        </g>
        {#if showField}
          <g class="field" data-testid="gm-field">
            {#each field as a (`${a.x},${a.y}`)}
              <line {...a.shaft} class="fshaft" /><polygon points={a.head} class="fhead" />
            {/each}
          </g>
        {/if}
        {#if trail.length}
          <polyline class="trail" points={[...trail, { x: px, y: py }].map((p) => `${S.sx(p.x)},${S.sy(p.y)}`).join(' ')} />
          {#each trail as p, i (i)}<circle class="trail-dot" cx={S.sx(p.x)} cy={S.sy(p.y)} r="3.5" />{/each}
        {/if}
        {#if showStep && !flat}
          <line class="ghost-line" x1={o.x} y1={o.y} x2={S.sx(next.x)} y2={S.sy(next.y)} />
          <circle class="ghost" cx={S.sx(next.x)} cy={S.sy(next.y)} r="6" data-testid="gm-ghost" />
        {/if}
        {#if showNeg && !flat}
          <line {...arrowD.shaft} class="shaft neg" data-testid="gm-neg" /><polygon points={arrowD.head} class="head" />
        {/if}
        {#if !flat}
          <line {...arrowU.shaft} class="shaft" data-testid="gm-arrow" /><polygon points={arrowU.head} class="head" />
        {/if}
      </g>
      <!-- tap anywhere on the map to move the point -->
      <rect class="tap" x={padL} y={padT} width={bw} height={bh} fill="transparent" onclick={onTap} role="presentation" data-testid="gm-tap" />
      {#each labels as l (l.id)}
        <text class={`lbl ${l.id}`} x={l.x} y={l.y} text-anchor="middle" data-testid={`gm-label-${l.id}`}>{l.text}</text>
      {/each}
      <g class="handle" tabindex="0" role="button" data-testid="gm-handle"
        aria-label={`The point (${fmt(px, 2)}, ${fmt(py, 2)}). Drag it, or use the arrow keys (hold Shift for bigger steps).`}
        onkeydown={keyMove}
        {@attach draggable(() => S, (x, y) => setPoint(x, y))}>
        <circle cx={o.x} cy={o.y} r="22" fill="transparent" />
        <circle class="handle-ring" cx={o.x} cy={o.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="3" />
      </g>
    </svg>
  </div>

  <div class="widget-row" role="group" aria-label="What to show">
    <label class="chk"><input type="checkbox" bind:checked={showNeg} data-testid="gm-showneg" /> Show −∇f</label>
    <label class="chk"><input type="checkbox" bind:checked={showField} data-testid="gm-showfield" /> Arrows everywhere</label>
    <label class="chk"><input type="checkbox" bind:checked={showStep} data-testid="gm-showstep" /> Preview a descent step</label>
    {#if canHover}<label class="chk"><input type="checkbox" bind:checked={follow} data-testid="gm-follow" /> Follow the mouse</label>{/if}
  </div>

  <div class="widget-controls two">
    <Slider label="Learning rate η" bind:value={eta} min={0.005} max={0.5} step={0.005} digits={3} oninput={(v) => (eta = +v.toFixed(3))} />
    <div class="widget-row nomt" role="group" aria-label="Gradient descent">
      <button type="button" class="btn btn-small" data-testid="gm-step" disabled={flat || !nextIn} onclick={step}>Take a step</button>
      <button type="button" class="btn btn-small" data-testid="gm-reset" onclick={reset}>Reset</button>
      {#if M.flat}<button type="button" class="btn btn-small" data-testid="gm-flat" onclick={goFlat}>Go to the flat spot</button>{/if}
    </div>
  </div>

  <div class="readouts two" data-testid="gm-readouts">
    <div><span class="c-value">point</span> ({M.vx}, {M.vy}) = <b data-testid="gm-point">({fmt(px, 2)}, {fmt(py, 2)})</b></div>
    <div>{nm}({M.vx}, {M.vy}) = <b data-testid="gm-f">{fmt(f0, 3)}</b></div>
    <div class="c-grad">∇{nm === 'ℒ' ? 'ℒ' : 'f'} = <b data-testid="gm-grad">({fmt(g[0], 3)}, {fmt(g[1], 3)})</b></div>
    <div class="c-grad">length ‖∇{nm === 'ℒ' ? 'ℒ' : 'f'}‖ = <b data-testid="gm-norm">{fmt(gn, 3)}</b></div>
    <div class="full">angle between the arrow and the contour line, measured on a short piece of the drawn line: <b data-testid="gm-angle">{angleTxt}</b>{#if angle === null} (no angle is measured where the gradient is zero or nearly zero){/if}</div>
    {#if showStep}
      <div class="full" data-testid="gm-next">
        {#if flat}no step: the gradient is zero here
        {:else if nextIn}one step with η = {fmt(eta, 3)} goes to ({fmt(next.x, 3)}, {fmt(next.y, 3)}), where {nm} = {fmt(fNext, 4)}
        {:else}one step with η = {fmt(eta, 3)} would land at ({fmt(next.x, 3)}, {fmt(next.y, 3)}), outside this map{/if}
      </div>
    {/if}
  </div>
  <p class={`status ${status.cls}`} aria-live="polite" data-testid="gm-status">{status.text}</p>
  <p class="widget-hint">Thin lines are contour lines at equally spaced values ({M.levelsText}); the thick line is the one through your point. The arrow length is drawn in proportion to ‖{gsym}‖ (the same scale everywhere on this map), so it is not a distance on the map. The dashed ring and the blue trail use true map distances.</p>
</div>

<style>
  .fn-label { margin: 0.1rem 0.25rem 0.4rem; font-size: 0.88rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .map { max-width: 620px; margin: 0 auto; }
  svg { display: block; margin: 0 auto; max-width: 100%; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 13px; }
  .zero { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 2 4; opacity: 0.5; }
  .levels { fill: none; stroke: var(--text-muted); stroke-width: 1; opacity: 0.7; vector-effect: non-scaling-stroke; }
  .levels, .through { vector-effect: non-scaling-stroke; }
  .through { fill: none; stroke: var(--text); stroke-width: 2.6; stroke-linecap: round; }
  .shaft { stroke: var(--c-grad); stroke-width: 4; stroke-linecap: round; }
  .shaft.neg { stroke-dasharray: 7 5; }
  .head { fill: var(--c-grad); }
  .fshaft { stroke: var(--c-grad); stroke-width: 1.6; opacity: 0.55; }
  .fhead { fill: var(--c-grad); opacity: 0.55; }
  .trail { fill: none; stroke: var(--c-value); stroke-width: 2; opacity: 0.8; }
  .trail-dot { fill: var(--c-value); }
  .ghost { fill: none; stroke: var(--c-value); stroke-width: 2; stroke-dasharray: 3 2; }
  .ghost-line { stroke: var(--c-value); stroke-width: 1.5; stroke-dasharray: 4 4; opacity: 0.8; }
  .tap { cursor: crosshair; }
  .lbl { pointer-events: none; }
  .lbl { font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; stroke-linejoin: round; }
  .lbl.grad, .lbl.neg { fill: var(--c-grad); font-size: 18px; }
  .lbl.level { fill: var(--text); font-size: 14px; font-style: normal; font-weight: 700; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .nomt { margin-top: 0; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .readouts div { overflow-wrap: anywhere; }
</style>
