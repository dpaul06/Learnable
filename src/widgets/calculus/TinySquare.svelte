<script lang="ts">
  // P1.C7: the Jacobian as the local picture of a map. Left: the input plane with a small square (lower-left corner
  // at the draggable point p, side h). Right: what the map does to that square, magnified by 1/h so it always fills
  // the panel. Blue: the true, curved image. Orange: the parallelogram the Jacobian predicts, whose sides are the
  // columns of J. Shrink h and the two agree; the largest gap falls about four times each time h is halved.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt } from '../kit/math';
  import { placeLabels, tickRects, type LabelIn, type Rect } from '../linear-algebra/labels';
  import { MAPS, measure, squareBoundary, trueAt, type Pt, type Mat } from './jacobianFns';

  let { initial = 'polar' }: { initial?: string } = $props();
  const first = MAPS.find((m) => m.key === initial) ?? MAPS[0];

  let key = $state(first.key);
  let px = $state(first.p0[0]);
  let py = $state(first.p0[1]);
  let h = $state(first.h0);
  let showInner = $state(true);
  let showPar = $state(true);

  const M = $derived(MAPS.find((m) => m.key === key)!);
  const HMIN = 0.01;

  // The square always stays inside the input plane.
  const P = $derived<Pt>({
    x: clamp(px, M.lo[0], M.xr[1] - h - 0.02),
    y: clamp(py, M.lo[1], M.yr[1] - h - 0.02),
  });

  function choose(k: string) {
    const m = MAPS.find((q) => q.key === k)!;
    key = k; px = m.p0[0]; py = m.p0[1]; h = m.h0;
  }
  function reset() { px = M.p0[0]; py = M.p0[1]; h = M.h0; }
  function halve() { h = Math.max(HMIN, +(h / 2).toFixed(4)); }
  const setP = (x: number, y: number) => { px = x; py = y; };
  function keyMove(e: KeyboardEvent) {
    const mv: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const d = mv[e.key];
    if (!d) return;
    e.preventDefault();
    const st = e.shiftKey ? 0.5 : 0.1;
    px = +(P.x + d[0] * st).toFixed(3); py = +(P.y + d[1] * st).toFixed(3);
  }

  // ---- numbers ----
  const N = 48;
  const ms = $derived(measure(M, P, h, N));
  const out0 = $derived(M.f(P.x, P.y));
  const bnd = $derived(squareBoundary(N));
  const trueB = $derived(bnd.map((s) => trueAt(M, P, h, s)));
  const J = $derived<Mat>(ms.J);
  const col1 = $derived<Pt>({ x: J[0], y: J[2] });
  const col2 = $derived<Pt>({ x: J[1], y: J[3] });
  const l1 = $derived(Math.hypot(col1.x, col1.y));
  const l2 = $derived(Math.hypot(col2.x, col2.y));
  const sinAng = $derived(l1 * l2 > 0 ? Math.abs(ms.det) / (l1 * l2) : 0);
  const singular = $derived(Math.abs(ms.det) <= 1e-9 * (1 + l1 * l1 + l2 * l2));
  const relGap = $derived(Math.max(l1, l2) > 0 ? ms.gap / h / Math.max(l1, l2) : 0);

  type St = 'linear' | 'singular' | 'sliver' | 'big' | 'ok';
  const state = $derived<St>(M.linear ? 'linear' : singular ? 'singular' : sinAng < 0.05 ? 'sliver' : relGap > 0.1 ? 'big' : 'ok');
  const g = (v: number) => (Math.abs(v) < 5e-10 ? '0' : String(+v.toPrecision(4)).replace('-', '−'));
  const status = $derived.by(() => {
    switch (state) {
      case 'linear':
        return 'This map is linear, so J is the same matrix at every point, and the image is exactly the parallelogram at every size (the gap is 0, up to rounding). A curved map only behaves like this when the square is tiny.';
      case 'singular':
        return `det J = 0 here: the two columns lie on one line, so the tiny square is flattened onto a segment and its area becomes 0. The straight-line picture still holds, but this map cannot be undone locally at this point.`;
      case 'sliver':
        return `The two columns almost lie on one line (the sine of the angle between them is ${fmt(sinAng, 3)}), so the tiny square is squeezed into a thin sliver. |det J| = ${g(Math.abs(ms.det))}: this map is nearly flattening here.`;
      case 'big':
        return `At this size the blue image is visibly curved and differs from the orange parallelogram: the largest gap is ${g(ms.gap)}. Use “Halve the size” and watch the blue shape settle onto the parallelogram.`;
      default:
        return `At this size the blue image hugs the orange parallelogram: the largest gap is ${g(ms.gap)}, which is ${g(ms.gapOverH2)} × h². Halve the size and the gap falls roughly four times, because it shrinks like h².`;
    }
  });
  const statusCls = $derived(state === 'ok' || state === 'linear' ? 'good' : '');

  // ---- left plot ----
  const PAD = { top: 12, right: 12, bottom: 28, left: 34 };
  let LW = $state(340);
  let RW = $state(340);
  const aspectL = $derived(((((M.yr[1] - M.yr[0]) / (M.xr[1] - M.xr[0])) * (LW - PAD.left - PAD.right)) + PAD.top + PAD.bottom) / LW);

  // ---- right plot: equal scale, a few fixed sizes so it does not jitter while dragging ----
  const STEPS = [0.2, 0.3, 0.5, 0.7, 1, 1.5, 2, 3, 4, 5, 7, 10, 15];
  const parCorners = $derived<Pt[]>([{ x: 0, y: 0 }, col1, { x: col1.x + col2.x, y: col1.y + col2.y }, col2]);
  const view = $derived.by(() => {
    const pts = [...trueB, ...parCorners];
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const span = Math.max(x1 - x0, y1 - y0, 0.05) * 1.45;
    const S = STEPS.find((s) => s >= span) ?? span;
    const q = S / 8;
    const cx = Math.round((x0 + x1) / 2 / q) * q, cy = Math.round((y0 + y1) / 2 / q) * q;
    return { x: [+(cx - S / 2).toFixed(6), +(cx + S / 2).toFixed(6)] as [number, number], y: [+(cy - S / 2).toFixed(6), +(cy + S / 2).toFixed(6)] as [number, number], S };
  });
  const aspectR = $derived((RW - PAD.left - PAD.right + PAD.top + PAD.bottom) / RW);

  const zoom = $derived.by(() => {
    // how much larger the image is drawn than it would be at the left plot's scale
    const kL = (LW - PAD.left - PAD.right) / (M.xr[1] - M.xr[0]);
    const kR = (RW - PAD.left - PAD.right) / view.S;
    return kR / (h * kL);
  });

  const side = (f: (s: number) => Pt, n = 24) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const ptsStr = (s: { sx: (v: number) => number; sy: (v: number) => number }, pts: Pt[]) => pts.map((p) => `${s.sx(p.x)},${s.sy(p.y)}`).join(' ');
  const trueSide = (A: Pt, B: Pt) => side((u) => trueAt(M, P, h, { x: A.x + (B.x - A.x) * u, y: A.y + (B.y - A.y) * u }), 24);

  const dotRect = (x: number, y: number, r = 12): Rect => ({ l: x - r, r: x + r, t: y - r, b: y + r });
  const dirOf = (a: { x: number; y: number }, b: { x: number; y: number }) => (Math.hypot(b.x - a.x, b.y - a.y) < 1 ? -Math.PI / 4 : Math.atan2(b.y - a.y, b.x - a.x));
  const n = (v: number) => (v < 0 ? `(${fmt(v, 3)})` : fmt(v, 3));
</script>

<div class="widget ts-widget" data-key={key} data-testid="ts-widget">
  <p class="widget-title">Zoom in on a map until it looks linear</p>
  <div class="widget-row" role="group" aria-label="Choose a map">
    {#each MAPS as m (m.key)}
      <button type="button" class="btn btn-small" aria-pressed={key === m.key} data-testid={`ts-${m.key}`} onclick={() => choose(m.key)}>{m.name}</button>
    {/each}
  </div>
  <p class="fn-label" data-testid="ts-label">{M.label}</p>

  <div class="panels">
    <div class="panel" bind:clientWidth={LW}>
      <p class="ptitle">Input plane: a small square at <span class="c-value">p</span></p>
      <Plot x={M.xr} y={M.yr} aspect={aspectL} pad={PAD} xLabel={M.inNames[0]} yLabel={M.inNames[1]}
        label={`The input plane. A small square with side ${fmt(h, 3)} has its lower-left corner at (${fmt(P.x, 3)}, ${fmt(P.y, 3)}). Drag the point, or use the arrow keys.`}>
        {#snippet children(s)}
          {@const sq = [{ x: P.x, y: P.y }, { x: P.x + h, y: P.y }, { x: P.x + h, y: P.y + h }, { x: P.x, y: P.y + h }]}
          {@const o = { x: s.sx(P.x), y: s.sy(P.y) }}
          <polygon class="sq" points={ptsStr(s, sq)} data-testid="ts-square" />
          <line class="side1" x1={s.sx(P.x)} y1={s.sy(P.y)} x2={s.sx(P.x + h)} y2={s.sy(P.y)} />
          <line class="side2" x1={s.sx(P.x)} y1={s.sy(P.y)} x2={s.sx(P.x)} y2={s.sy(P.y + h)} />
          {@const items = [{ text: 'p', x: o.x, y: o.y, ang: Math.PI * 0.75, size: 17 }] as LabelIn[]}
          {#each placeLabels(items, s, [...tickRects(s, M.xr, M.yr), dotRect(o.x, o.y, 13)]) as l, i (i)}
            <text class="lbl value" x={l.x} y={l.y} text-anchor="middle" data-testid="ts-label-p">{l.text}</text>
          {/each}
          <g class="handle" tabindex="0" role="button" data-testid="ts-handle"
            aria-label={`The point p, the lower-left corner of the square, at (${fmt(P.x, 2)}, ${fmt(P.y, 2)}). Drag it, or use the arrow keys (hold Shift for bigger steps).`}
            onkeydown={keyMove}
            {@attach draggable(() => s, setP)}>
            <circle cx={o.x} cy={o.y} r="22" fill="transparent" />
            <circle class="handle-ring" cx={o.x} cy={o.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="3" />
          </g>
        {/snippet}
      </Plot>
    </div>

    <div class="panel" bind:clientWidth={RW}>
      <p class="ptitle">Output near <span class="c-value">f(p)</span>, {zoom >= 1.05 ? `magnified ${fmt(zoom, 2)}×` : `drawn at ${fmt(zoom, 2)}× the size`}</p>
      <Plot x={view.x} y={view.y} aspect={aspectR} pad={PAD} axesAtZero grid={false} xLabel={`Δ${M.outNames[0]}/h`} yLabel={`Δ${M.outNames[1]}/h`}
        label={`The output plane around f(p), magnified. The blue shape is the true image of the square. The orange parallelogram has sides equal to the columns of J: (${fmt(col1.x, 3)}, ${fmt(col1.y, 3)}) and (${fmt(col2.x, 3)}, ${fmt(col2.y, 3)}). The largest gap between them is ${g(ms.gap)}.`}>
        {#snippet children(s)}
          {@const O = { x: s.sx(0), y: s.sy(0) }}
          {@const C1 = { x: s.sx(col1.x), y: s.sy(col1.y) }}
          {@const C2 = { x: s.sx(col2.x), y: s.sy(col2.y) }}
          <polygon class="true" points={ptsStr(s, trueB)} data-testid="ts-true" />
          {#if showInner}
            <g class="inner" data-testid="ts-inner">
              {#each [0.25, 0.5, 0.75] as c (c)}
                <polyline points={ptsStr(s, trueSide(({ x: c, y: 0 }), ({ x: c, y: 1 })))} />
                <polyline points={ptsStr(s, trueSide(({ x: 0, y: c }), ({ x: 1, y: c })))} />
              {/each}
            </g>
          {/if}
          <polyline class="tside1" points={ptsStr(s, trueSide({ x: 0, y: 0 }, { x: 1, y: 0 }))} />
          <polyline class="tside2" points={ptsStr(s, trueSide({ x: 0, y: 0 }, { x: 0, y: 1 }))} />
          {#if showPar}
            <polygon class="par" points={ptsStr(s, parCorners)} data-testid="ts-par" />
            {@const a1 = arrowGeometry(O.x, O.y, C1.x, C1.y, 12)}
            {@const a2 = arrowGeometry(O.x, O.y, C2.x, C2.y, 12)}
            <line {...a1.shaft} class="col" /><polygon points={a1.head} class="colhead" />
            <line {...a2.shaft} class="col" /><polygon points={a2.head} class="colhead" />
          {/if}
          <circle cx={O.x} cy={O.y} r="4" fill="var(--c-value)" />
          {@const items = [
            ...(showPar ? [
              { text: 'col 1', x: C1.x, y: C1.y, ang: dirOf(O, C1), size: 15 },
              { text: 'col 2', x: C2.x, y: C2.y, ang: dirOf(O, C2), size: 15 },
            ] : []),
            { text: 'f(p)', x: O.x, y: O.y, ang: Math.PI * 0.75, size: 15 },
          ] as LabelIn[]}
          {@const shape = (() => { const q = [...trueB, ...parCorners].map((p) => ({ x: s.sx(p.x), y: s.sy(p.y) })); return { l: Math.min(...q.map((p) => p.x)), r: Math.max(...q.map((p) => p.x)), t: Math.min(...q.map((p) => p.y)), b: Math.max(...q.map((p) => p.y)) }; })()}
          {#each placeLabels(items, s, [...tickRects(s, view.x, view.y), dotRect(O.x, O.y, 8), dotRect(C1.x, C1.y, 9), dotRect(C2.x, C2.y, 9)], [shape]) as l, i (i)}
            <text class={`lbl ${l.text === 'f(p)' ? 'value' : 'grad'}`} x={l.x} y={l.y} text-anchor="middle" data-testid={`ts-label-${l.text.replace(/[^a-z0-9]/gi, '')}`}>{l.text}</text>
          {/each}
        {/snippet}
      </Plot>
    </div>
  </div>

  <div class="widget-controls two">
    <Slider label="Side of the square, h" bind:value={h} min={HMIN} max={M.hMax} step={0.01} digits={2} />
    <div class="widget-row nomt" role="group" aria-label="Size and reset">
      <button type="button" class="btn btn-small" data-testid="ts-halve" disabled={h <= HMIN + 1e-9} onclick={halve}>Halve the size</button>
      <button type="button" class="btn btn-small" data-testid="ts-reset" onclick={reset}>Reset</button>
    </div>
  </div>

  <div class="readouts two" data-testid="ts-readouts">
    <div><span class="c-value">p</span> = ({M.inNames[0]}, {M.inNames[1]}) = <b data-testid="ts-point">({fmt(P.x, 3)}, {fmt(P.y, 3)})</b></div>
    <div><span class="c-value">f(p)</span> = ({M.outNames[0]}, {M.outNames[1]}) = <b data-testid="ts-fp">({fmt(out0[0], 3)}, {fmt(out0[1], 3)})</b></div>
    <div class="full mat" data-testid="ts-matrix" aria-label="The Jacobian matrix">
      <span class="eq"><b>J</b> =</span>
      <span class="brk">
        <span data-testid="ts-j11">{fmt(J[0], 3)}</span><span data-testid="ts-j12">{fmt(J[1], 3)}</span>
        <span data-testid="ts-j21">{fmt(J[2], 3)}</span><span data-testid="ts-j22">{fmt(J[3], 3)}</span>
      </span>
      <span class="note">col 1 = ({fmt(col1.x, 3)}, {fmt(col1.y, 3)}), col 2 = ({fmt(col2.x, 3)}, {fmt(col2.y, 3)})</span>
    </div>
    <div class="full c-grad" data-testid="ts-det">det J = {n(J[0])}×{n(J[3])} − {n(J[1])}×{n(J[2])} = <b>{g(ms.det)}</b></div>
    <div class="full" data-testid="ts-area">area of the true image ÷ area of the square (h²) = <b>{g(ms.areaRatio)}</b>; |det J| = <b>{g(Math.abs(ms.det))}</b></div>
    <div class="full" data-testid="ts-gap">largest gap between the blue image and the orange parallelogram = <b>{g(ms.gap)}</b>; gap ÷ h² = <b>{g(ms.gapOverH2)}</b></div>
  </div>
  <p class={`status ${statusCls}`} data-testid="ts-status" data-state={state} aria-live="polite">{status}</p>

  <div class="widget-row" role="group" aria-label="What to show">
    <label class="chk"><input type="checkbox" bind:checked={showPar} data-testid="ts-showpar" /> Show the parallelogram of J</label>
    <label class="chk"><input type="checkbox" bind:checked={showInner} data-testid="ts-showinner" /> Show the inner grid</label>
  </div>
  <p class="widget-hint">Left: the square, with its bottom side in blue and its left side in pink. Right: the same square after the map, magnified by 1 ÷ h, and measured from f(p) (so the axis numbers are changes in the output per unit of h). The blue shape is the true image, with its bottom and left sides in the same colours. The <span class="c-grad">orange</span> dashed parallelogram is what J predicts: its sides are the columns of J, and the arrows are labelled col 1 and col 2. Drag the point p, or focus it and use the arrow keys.</p>
</div>

<style>
  .fn-label { margin: 0.1rem 0.25rem 0.4rem; font-size: 0.88rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .panels { display: grid; gap: 0.6rem; grid-template-columns: minmax(0, 1fr); }
  @media (min-width: 46rem) { .panels { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } }
  .panel { min-width: 0; max-width: 460px; width: 100%; margin: 0 auto; }
  .ptitle { margin: 0.2rem 0.25rem 0.1rem; font-size: 0.88rem; font-weight: 600; }
  .sq { fill: var(--c-value); fill-opacity: 0.28; stroke: var(--c-value); stroke-width: 1.25; }
  .side1 { stroke: var(--c-value); stroke-width: 3.5; stroke-linecap: round; }
  .side2 { stroke: var(--c-second); stroke-width: 3.5; stroke-linecap: round; }
  .true { fill: var(--c-value); fill-opacity: 0.24; stroke: var(--c-value); stroke-width: 1.5; stroke-linejoin: round; }
  .inner polyline { fill: none; stroke: var(--c-value); stroke-width: 1; opacity: 0.45; }
  .tside1 { fill: none; stroke: var(--c-value); stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; }
  .tside2 { fill: none; stroke: var(--c-second); stroke-width: 3.5; stroke-linecap: round; stroke-linejoin: round; }
  .par { fill: var(--c-grad); fill-opacity: 0.12; stroke: var(--c-grad); stroke-width: 2.5; stroke-dasharray: 7 5; stroke-linejoin: round; }
  .col { stroke: var(--c-grad); stroke-width: 2.5; stroke-linecap: round; }
  .colhead { fill: var(--c-grad); }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; stroke-linejoin: round; }
  .lbl.value { fill: var(--c-value); font-size: 15px; }
  .lbl.grad { fill: var(--c-grad); font-size: 15px; }
  .mat { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(3.2rem, auto)); gap: 0.1rem 0.9rem; padding: 0.2rem 0.7rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; }
  .note { font-size: 0.82rem; color: var(--text-muted); }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .nomt { margin-top: 0; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .readouts div { overflow-wrap: anywhere; }
</style>
