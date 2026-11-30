<script lang="ts">
  // P1.C1: zoom into a curve until it looks straight. A secant through a and a + h turns into the tangent as h shrinks;
  // at a corner, a jump or a vertical tangent the curve never straightens and there is no derivative.
  import Slider from '../kit/Slider.svelte';
  import type { Scales } from '../kit/Plot.svelte';
  import { clamp } from '../kit/math';
  import { placeLabels, type LabelIn, type Rect } from '../linear-algebra/labels';
  import { PRESETS, H_LIST, zoomOf, type Preset } from './fns';
  import { g, fixed } from './numfmt';

  let { initial = 'sq' }: { initial?: string } = $props();

  const uid = Math.random().toString(36).slice(2, 8);
  const first = PRESETS.find((p) => p.key === initial) ?? PRESETS[0];

  let key = $state(first.key);
  let a = $state(first.a0);
  let zoomExp = $state(0); // log10 of the zoom factor
  let hIdx = $state(first.h0);
  let side = $state<1 | -1>(1);
  let width = $state(330);

  const P = $derived(PRESETS.find((p) => p.key === key)!);
  const height = $derived(Math.round(clamp(width * 0.75, 220, 420)));
  const zoom = $derived(zoomOf(zoomExp));
  const W = $derived(P.w0 / zoom);
  const h = $derived(side * H_LIST[hIdx]);

  const aMax = $derived(P.aMax ?? 3);
  const fa = $derived(P.f(a));
  const atKink = $derived(P.kinkAt !== undefined && a === P.kinkAt);
  const left = $derived(atKink ? P.left! : P.df(a));
  const right = $derived(atKink ? P.right! : P.df(a));
  const hasDeriv = $derived(!atKink);
  const m = $derived(P.df(a)); // slope of the tangent (only when hasDeriv)

  const fh = $derived(P.f(a + h));
  const secant = $derived((fh - fa) / h);
  const diff = $derived(secant - m);

  // ----- view (equal scale on both axes, so slopes look like slopes) -----
  const box = $derived({ left: 1, right: width - 1, top: 1, bottom: height - 1 });
  const k = $derived(Math.max(1, box.right - box.left) / (2 * W)); // pixels per data unit
  const halfH = $derived((box.bottom - box.top) / (2 * k));
  const sx = (x: number) => box.left + (x - (a - W)) * k;
  const sy = (y: number) => box.bottom - (y - (fa - halfH)) * k;

  // ----- the curve, in one or two pieces when it jumps -----
  const pieces = $derived.by(() => {
    const n = 240;
    const xs: number[] = [];
    for (let i = 0; i <= n; i++) xs.push(a - W + (2 * W * i) / n);
    const jump = P.jump;
    const at = P.kinkAt;
    if (!jump || at === undefined || !(at > a - W && at < a + W)) {
      return [xs.map((x) => [sx(x), sy(P.f(x))])];
    }
    const l = xs.filter((x) => x < at).map((x) => [sx(x), sy(P.f(x))]);
    const r = xs.filter((x) => x >= at).map((x) => [sx(x), sy(P.f(x))]);
    l.push([sx(at), sy(jump[0])]);
    r.unshift([sx(at), sy(jump[1])]);
    return [l, r];
  });

  // ----- how far is the curve from its tangent in this view? (in pixels) -----
  const gap = $derived.by(() => {
    if (!hasDeriv) return NaN;
    let worst = 0;
    const n = 200;
    for (let i = 0; i <= n; i++) {
      const x = a - W + (2 * W * i) / n;
      worst = Math.max(worst, Math.abs(P.f(x) - (fa + m * (x - a))) * k);
    }
    return worst;
  });
  const kinkInView = $derived(P.kinkAt !== undefined && Math.abs(P.kinkAt - a) < W);
  const kindWord = $derived(P.kind === 'corner' ? 'corner' : P.kind === 'jump' ? 'jump' : 'vertical tangent');

  const status = $derived.by(() => {
    if (!hasDeriv) {
      if (P.kind === 'corner') return { state: 'nodiff', cls: 'bad', text: `At x = ${P.kinkAt} the curve has a corner. Zoom in as far as you like: it stays a corner and never straightens. The slope from the right is ${g(right)} and from the left is ${g(left)}. They disagree, so there is no single slope: the derivative does not exist here.` };
      if (P.kind === 'jump') return { state: 'nodiff', cls: 'bad', text: `At x = ${P.kinkAt} the function jumps. Zoom in as far as you like: it is still a jump. The slope from the right is ${g(right)}, but from the left the secant slope 1 / h grows without limit as h shrinks. There is no derivative here.` };
      return { state: 'nodiff', cls: 'bad', text: `At x = ${P.kinkAt} the tangent is vertical. Zoom in and the curve gets steeper, not flatter. The secant slope grows without limit as h shrinks (it is ${g(secant, 3)} for the current h). The slope is infinite, so there is no derivative here.` };
    }
    const extra = kinkInView ? ` The ${kindWord} at x = ${P.kinkAt} is inside this view.` : '';
    if (gap < 1) return { state: 'straight', cls: 'good', text: `Looks straight: in this view the curve stays within 1 pixel of its tangent line, so the two are hard to tell apart.${extra}` };
    return { state: 'curved', cls: 'warn', text: `Still visibly curved: in this view the curve is up to ${g(gap, 2)} pixels away from its tangent line. Zoom in more.${extra}` };
  });

  // ----- lines clipped to the picture -----
  type Seg = { x1: number; y1: number; x2: number; y2: number } | null;
  function clip(px: number, py: number, dx: number, dy: number, both: boolean): Seg {
    // the part of the line (or ray, when both is false) through (px,py) with direction (dx,dy) that is inside the box
    const r = { l: box.left - 4, r: box.right + 4, t: box.top - 4, b: box.bottom + 4 };
    let t0 = both ? -Infinity : 0;
    let t1 = Infinity;
    const slab = (p: number, d: number, lo: number, hi: number) => {
      if (d === 0) return p >= lo && p <= hi;
      let u = (lo - p) / d, v = (hi - p) / d;
      if (u > v) [u, v] = [v, u];
      t0 = Math.max(t0, u);
      t1 = Math.min(t1, v);
      return t0 <= t1;
    };
    if (!slab(px, dx, r.l, r.r) || !slab(py, dy, r.t, r.b)) return null;
    if (!(t0 <= t1) || !Number.isFinite(t0) || !Number.isFinite(t1)) return null;
    return { x1: px + dx * t0, y1: py + dy * t0, x2: px + dx * t1, y2: py + dy * t1 };
  }
  // direction in pixels of a line with data slope s (equal scales): (1, -s); vertical for infinite s
  const dir = (s: number): [number, number] => (Number.isFinite(s) ? [1, -s] : [0, -1]);

  const px0 = $derived(sx(a));
  const py0 = $derived(sy(fa));
  const tangentSeg = $derived.by((): Seg => {
    if (!hasDeriv) return null;
    const [dx, dy] = dir(m);
    return clip(px0, py0, dx, dy, true);
  });
  // at a non-differentiable point: the one-sided slopes, as half-lines
  const halves = $derived.by(() => {
    if (hasDeriv) return [] as { seg: Seg; text: string; side: 'left' | 'right'; slope: number }[];
    const mk = (slope: number, dirX: number, text: string, sd: 'left' | 'right') => {
      const [dx, dy] = Number.isFinite(slope) ? [dirX, -slope * dirX] : [0, -dirX * 1];
      // for an infinite slope going right the line goes up; going left it goes down
      return { seg: clip(px0, py0, dx, dy, false), text, side: sd, slope };
    };
    return [mk(left, -1, 'from the left', 'left'), mk(right, 1, 'from the right', 'right')];
  });
  const secantSeg = $derived.by((): Seg => {
    const [dx, dy] = dir(secant);
    return clip(px0, py0, dx, dy, true);
  });
  const p2 = $derived({ x: sx(a + h), y: sy(fh) });
  const p2In = $derived(p2.x > box.left + 3 && p2.x < box.right - 3 && p2.y > box.top + 3 && p2.y < box.bottom - 3);

  // ----- axis numbers: the two edges and the middle, with enough decimals to tell them apart -----
  const decimals = $derived(Math.min(12, Math.max(0, Math.ceil(-Math.log10(W)) + 2)));
  const ticks = $derived.by(() => {
    const dec = decimals;
    const items = [
      { text: fixed(a - W, dec), x: box.left + 5, y: box.bottom - 6, anchor: 'start' as const },
      { text: fixed(a, dec), x: px0, y: box.bottom - 6, anchor: 'middle' as const },
      { text: fixed(a + W, dec), x: box.right - 5, y: box.bottom - 6, anchor: 'end' as const },
      { text: fixed(fa + halfH, dec), x: box.left + 5, y: box.top + 14, anchor: 'start' as const },
      { text: fixed(fa, dec), x: box.left + 5, y: clamp(py0 - 5, box.top + 30, box.bottom - 40), anchor: 'start' as const },
      { text: fixed(fa - halfH, dec), x: box.left + 5, y: box.bottom - 24, anchor: 'start' as const },
    ];
    return items.map((t) => {
      const w = t.text.length * 6.7 + 6;
      const l = t.anchor === 'start' ? t.x - 3 : t.anchor === 'end' ? t.x - w + 3 : t.x - w / 2;
      return { ...t, w, rect: { l, r: l + w, t: t.y - 12, b: t.y + 4 } as Rect, bx: l };
    });
  });

  // ----- grid: lines every W/2 (so each square is W/2 wide) -----
  const grid = $derived.by(() => {
    const xsL: number[] = [], ysL: number[] = [];
    const step = W / 2;
    for (let j = -2; j <= 2; j++) xsL.push(sx(a + j * step));
    const rows = Math.floor(halfH / step);
    for (let j = -rows; j <= rows; j++) ysL.push(sy(fa + j * step));
    return { xsL, ysL };
  });

  // ----- labels, placed so they stay inside and never cover each other or the axis numbers -----
  const scales: Scales = $derived({
    sx, sy, ix: (p) => a - W + (p - box.left) / k, iy: (p) => fa - halfH + (box.bottom - p) / k,
    toData: () => ({ x: a, y: fa }), width, height, box,
  });
  const alongSeg = (s: Seg, t: number) => (s ? { x: s.x1 + (s.x2 - s.x1) * t, y: s.y1 + (s.y2 - s.y1) * t } : null);
  const labels = $derived.by(() => {
    const items: (LabelIn & { color: string; id: string })[] = [];
    const up = -Math.PI / 2;
    items.push({ id: 'a', text: 'a', x: px0, y: py0, ang: up, size: 15, color: 'var(--c-value)' });
    if (p2In) items.push({ id: 'ah', text: 'a + h', x: p2.x, y: p2.y, ang: up, size: 15, color: 'var(--c-second)' });
    // the end of a segment that is farther to the right (or higher up, if vertical)
    const endOf = (s: Seg, frac: number) => {
      if (!s) return null;
      const rightIsEnd2 = s.x2 > s.x1 || (s.x2 === s.x1 && s.y2 < s.y1);
      return rightIsEnd2 ? alongSeg(s, 1 - frac) : alongSeg(s, frac);
    };
    const tp = endOf(tangentSeg, 0.2);
    if (tp) items.push({ id: 'tangent', text: 'tangent', x: tp.x, y: tp.y, ang: up, size: 15, color: 'var(--c-grad)', alt: [{ ...(endOf(tangentSeg, 0.8) ?? tp), ang: up }] });
    const sp = endOf(secantSeg, 0.25);
    if (sp) items.push({ id: 'secant', text: 'secant', x: sp.x, y: sp.y, ang: -up, size: 15, color: 'var(--c-second)', alt: [{ ...(endOf(secantSeg, 0.7) ?? sp), ang: up }] });
    for (const hf of halves) {
      const e = alongSeg(hf.seg, 0.7);
      if (e) items.push({ id: `half-${hf.side}`, text: hf.side === 'left' ? 'left slope' : 'right slope', x: e.x, y: e.y, ang: up, size: 14, color: 'var(--c-grad)',
        alt: [0.4, 0.95, 0.2].map((t) => ({ ...(alongSeg(hf.seg, t) ?? e), ang: t > 0.9 ? -up : up })) });
    }
    const avoid: Rect[] = [
      ...ticks.map((t) => t.rect),
      { l: px0 - 11, r: px0 + 11, t: py0 - 11, b: py0 + 11 },
      ...(p2In ? [{ l: p2.x - 9, r: p2.x + 9, t: p2.y - 9, b: p2.y + 9 }] : []),
    ];
    const placed = placeLabels(items, scales, avoid);
    return placed.map((p, i) => ({ ...p, color: items[i].color, id: items[i].id }));
  });

  function choose(kk: string) {
    const p = PRESETS.find((q) => q.key === kk)!;
    key = kk;
    a = p.a0;
    hIdx = p.h0;
    side = 1;
  }
  function reset() { choose(key); zoomExp = 0; }

  const zoomLabel = (v: number) => `×${g(zoomOf(v), 3)}`;
  const hLabel = (i: number) => g(H_LIST[i], 3);
  const cid = `zt-clip-${uid}`;
  const num = (v: number) => (v < 0 ? `(${g(v)})` : g(v));
</script>

<div class="widget zt-widget" data-preset={key} data-zoom={String(zoom)} data-state={status.state} data-a={String(a)}>
  <p class="widget-title">Zoom into a curve: secant, tangent and derivative</p>

  <div class="widget-row zt-presets" aria-label="Function">
    {#each PRESETS as p (p.key)}
      <button type="button" class="btn btn-small" class:active={key === p.key} aria-pressed={key === p.key}
        data-testid={`zt-p-${p.key}`} onclick={() => choose(p.key)}>{p.name}</button>
    {/each}
  </div>
  <p class="zt-fn" data-testid="zt-fn">{P.label}</p>

  <div class="zt-plot" bind:clientWidth={width}>
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" {height} role="img"
      aria-label={`${P.label}, point a = ${g(a)}, zoom ${zoomLabel(zoomExp)}. ${status.text}`}>
      <defs><clipPath id={cid}><rect x={box.left} y={box.top} width={Math.max(0, box.right - box.left)} height={Math.max(0, box.bottom - box.top)} /></clipPath></defs>
      <g clip-path={`url(#${cid})`}>
        <g class="grid">
          {#each grid.xsL as xx, i (i)}<line x1={xx} x2={xx} y1={box.top} y2={box.bottom} class:mid={i === 2} />{/each}
          {#each grid.ysL as yy, i (i)}<line y1={yy} y2={yy} x1={box.left} x2={box.right} class:mid={Math.abs(yy - py0) < 0.5} />{/each}
        </g>

        {#if tangentSeg}<line class="tangent" data-testid="zt-tangent" x1={tangentSeg.x1} y1={tangentSeg.y1} x2={tangentSeg.x2} y2={tangentSeg.y2} />{/if}
        {#each halves as hf (hf.side)}
          {#if hf.seg}<line class="half" data-testid={`zt-half-${hf.side}`} x1={hf.seg.x1} y1={hf.seg.y1} x2={hf.seg.x2} y2={hf.seg.y2} />{/if}
        {/each}

        {#each pieces as pts, i (i)}
          <polyline class="curve" data-testid="zt-curve" points={pts.map((q) => `${q[0]},${q[1]}`).join(' ')} />
        {/each}
        {#if P.jump && P.kinkAt !== undefined}
          <circle class="open" cx={sx(P.kinkAt)} cy={sy(P.jump[0])} r="4.5" />
        {/if}

        {#if secantSeg}<line class="secant" data-testid="zt-secant-line" x1={secantSeg.x1} y1={secantSeg.y1} x2={secantSeg.x2} y2={secantSeg.y2} />{/if}
        {#if p2In}
          <line class="leg" x1={px0} y1={py0} x2={p2.x} y2={py0} />
          <line class="leg" x1={p2.x} y1={py0} x2={p2.x} y2={p2.y} />
          <circle class="dot2" cx={p2.x} cy={p2.y} r="5.5" />
        {/if}
        <circle class="dot" cx={px0} cy={py0} r="6.5" />
      </g>

      <g class="axes">
        {#each ticks as t, i (i)}
          <rect class="lbl-bg" x={t.bx} y={t.rect.t} width={t.w} height={t.rect.b - t.rect.t} rx="3" />
          <text x={t.x} y={t.y} text-anchor={t.anchor}>{t.text}</text>
        {/each}
      </g>
      {#each labels as l (l.id)}
        <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
        <text class="lbl" x={(l.rect.l + l.rect.r) / 2} y={l.y} text-anchor="middle" fill={l.color} data-testid="zt-label">{l.text}</text>
      {/each}
    </svg>
  </div>

  <p class={`status ${status.cls}`} data-testid="zt-status" data-state={status.state} aria-live="polite">{status.text}</p>

  <div class="widget-controls two">
    <Slider label="Point a" bind:value={a} min={-aMax} max={aMax} step={0.05} digits={2} oninput={(v) => (a = +v.toFixed(2))} />
    <Slider label="Zoom" bind:value={zoomExp} min={0} max={6} step={0.25} format={zoomLabel} />
    <Slider label="Step h (the gap between the two points)" value={hIdx} min={0} max={H_LIST.length - 1} step={1} format={(v) => hLabel(Math.round(v))} oninput={(v) => (hIdx = Math.round(v))} />
    <div class="widget-row sides" aria-label="Which side of a">
      <button type="button" class="btn btn-small" class:active={side === 1} aria-pressed={side === 1} data-testid="zt-right" onclick={() => (side = 1)}>second point on the right (h &gt; 0)</button>
      <button type="button" class="btn btn-small" class:active={side === -1} aria-pressed={side === -1} data-testid="zt-left" onclick={() => (side = -1)}>on the left (h &lt; 0)</button>
    </div>
  </div>
  <div class="widget-row"><button type="button" class="btn btn-small" data-testid="zt-reset" onclick={reset}>Reset</button></div>

  <div class="readouts" data-testid="zt-readouts">
    <div data-testid="zt-point">a = {g(a)}, f(a) = {g(fa)}; second point: a + h = {g(a + h)}, f(a + h) = {g(fh, 8)}</div>
    <div class="c-second" data-testid="zt-secant">secant slope = (f(a + h) − f(a)) / h = ({g(fh, 8)} − {num(fa)}) / {num(h)} = <b>{g(secant, 8)}</b></div>
    <div class="c-grad" data-testid="zt-deriv">
      {#if hasDeriv}derivative f′(a) = <b>{g(m, 8)}</b>{:else}derivative f′(a): <b>does not exist</b> (slope from the right {g(right)}, from the left {g(left)}){/if}
    </div>
    <div data-testid="zt-diff">
      {#if hasDeriv}secant slope − derivative = <b>{g(diff, 5)}</b>{:else}secant slope − derivative: not defined (there is no derivative){/if}
    </div>
    <div data-testid="zt-view">view: x from {ticks[0].text} to {ticks[2].text}, zoom {zoomLabel(zoomExp)}</div>
    <div data-testid="zt-gap">{#if hasDeriv}largest gap between the curve and its tangent in this view: <b>{g(gap, 2)}</b> pixels{:else}no tangent line, so no gap to measure{/if}</div>
  </div>
  <p class="widget-hint">The dark curve is the function; the blue dot is the point a. The pink line is the secant through a and a + h (pink dot). The orange band is the tangent: the line with slope f′(a). The grid squares are a quarter of the view width wide, and the numbers on the edges show the x and y range. Both axes use the same scale, so a slope of 1 always looks like 45°.</p>
</div>

<style>
  .zt-presets { margin: 0 0 0.3rem; }
  .zt-presets .active, .sides .active { border-color: var(--accent); background: var(--accent-soft); }
  .zt-fn { margin: 0.2rem 0.25rem 0.5rem; font-family: var(--font-mono); font-size: 0.9rem; color: var(--text-muted); }
  .zt-plot { width: 100%; max-width: 560px; margin: 0 auto; border: 1px solid var(--border); border-radius: var(--radius-sm); overflow: hidden; background: var(--bg); }
  svg { display: block; touch-action: pan-y; user-select: none; -webkit-user-select: none; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .grid line.mid { stroke: var(--c-axis); stroke-width: 1.25; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .tangent { stroke: var(--c-grad); stroke-width: 6; opacity: 0.55; stroke-linecap: round; }
  .half { stroke: var(--c-grad); stroke-width: 3; stroke-dasharray: 7 5; stroke-linecap: round; }
  .secant { stroke: var(--c-second); stroke-width: 2.5; }
  .leg { stroke: var(--c-second); stroke-width: 1.25; stroke-dasharray: 3 4; opacity: 0.8; }
  .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .dot2 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2.5; }
  .open { fill: var(--bg); stroke: var(--text); stroke-width: 2; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .lbl { font-size: 15px; font-weight: 700; font-style: italic; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.85; }
  .sides { margin-top: 0; }
  .readouts div { overflow-wrap: anywhere; }
</style>
