<script lang="ts">
  // P1.F7: contours of f touching a constraint curve g(x, y) = c. The blue point slides along the curve; the orange
  // arrow is ∇f, the pink arrow is ∇g. Where the contour of f touches the curve the two arrows line up (∇f = λ∇g).
  // Inequality mode shades the region g <= c and minimises f over it. No animation anywhere (nothing to turn off in Lite Mode).
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import type { Scales } from '../kit/Plot.svelte';
  import { arrowGeometry, clamp, fmt, niceTicks } from '../kit/math';
  import { placeLabels, type LabelIn, type Rect } from '../linear-algebra/labels';
  import { contour, segPath } from '../calculus/gradientFns';
  import { OBJS, CONS, XR, YR, solve, best, solveIneq, ratio, angleBetween, gridOf, type V2 } from './lagrangeTouchFns';

  let oKey = $state('bowl');
  let cKey = $state('line');
  let mode = $state<'eq' | 'ineq'>('eq');
  let goal = $state<'min' | 'max'>('min');
  let cVal = $state(CONS[0].c0);
  let s = $state(CONS[0].s0);

  const O = $derived(OBJS.find((o) => o.key === oKey)!);
  const C = $derived(CONS.find((k) => k.key === cKey)!);
  const rng = $derived(C.sRange(cVal));
  const DC = 0.05; // the c step used for the finite-difference rate dV/dc
  const PARTOL = 1.5; // degrees

  // ---------------------------------------------------------------- plot geometry (equal pixels per unit on both axes)
  const padL = 34, padR = 12, padT = 12, padB = 28;
  let W = $state(360);
  const plotW = $derived(Math.min(W > 60 ? W : 360, 620));
  const bw = $derived(plotW - padL - padR);
  const k = $derived(bw / (XR[1] - XR[0]));
  const bh = $derived(k * (YR[1] - YR[0]));
  const H = $derived(bh + padT + padB);
  let svgEl: SVGSVGElement | undefined = $state();
  const S = $derived<Scales>({
    sx: (x) => padL + (x - XR[0]) * k,
    sy: (y) => padT + bh - (y - YR[0]) * k,
    ix: (u) => XR[0] + (u - padL) / k,
    iy: (v) => YR[0] + (padT + bh - v) / k,
    toData: (e) => {
      const r = svgEl!.getBoundingClientRect();
      const u = ((e.clientX - r.left) / r.width) * plotW;
      const v = ((e.clientY - r.top) / r.height) * H;
      return { x: XR[0] + (u - padL) / k, y: YR[0] + (padT + bh - v) / k };
    },
    width: plotW, height: H, box: { left: padL, right: padL + bw, top: padT, bottom: padT + bh },
  });

  // ---------------------------------------------------------------- the numbers
  const P = $derived(C.point(s, cVal));
  const f0 = $derived(O.f(P[0], P[1]));
  const gF = $derived<V2>(O.grad(P[0], P[1]));
  const gG = $derived<V2>(C.grad(P[0], P[1]));
  const nF = $derived(Math.hypot(gF[0], gF[1]));
  const nG = $derived(Math.hypot(gG[0], gG[1]));
  const ang = $derived(angleBetween(gF, gG));
  const par = $derived(ang !== null && (ang < PARTOL || ang > 180 - PARTOL));
  const lam = $derived(ratio(gF, gG));
  const tan = $derived.by<V2>(() => { const d = C.dpds(s, cVal); const n = Math.hypot(d[0], d[1]); return [d[0] / n, d[1] / n]; });
  const slope = $derived(gF[0] * tan[0] + gF[1] * tan[1]);

  const sol = $derived(solve(O, C, cVal));
  const B = $derived(best(sol, goal));
  const eqRate = $derived.by(() => {
    if (!B) return null;
    const up = best(solve(O, C, cVal + DC), goal), dn = best(solve(O, C, cVal - DC), goal);
    if (!up || !dn) return null;
    return { fd: (up.f - dn.f) / (2 * DC), lam: ratio(O.grad(B.x, B.y), C.grad(B.x, B.y)) };
  });
  const iq = $derived(solveIneq(O, C, cVal));
  const iqRate = $derived.by(() => {
    if (iq.kind === 'unbounded') return null;
    const up = solveIneq(O, C, cVal + DC), dn = solveIneq(O, C, cVal - DC);
    if (up.kind === 'unbounded' || dn.kind === 'unbounded') return null;
    return { q: (up.V - dn.V) / (2 * DC), straddle: up.kind !== dn.kind };
  });
  const nearest = $derived.by(() => {
    let b: (typeof sol.pts)[number] | null = null, bd = Infinity;
    for (const p of sol.pts) {
      let d = Math.abs(p.s - s);
      if (C.closed) d = Math.min(d, 360 - d);
      if (d < bd) { bd = d; b = p; }
    }
    return b;
  });

  // ---------------------------------------------------------------- drawing data
  const grid = $derived(gridOf(O));
  const levelsD = $derived(segPath(O.levels.flatMap((lv) => contour(grid, lv))));
  const throughD = $derived(segPath(contour(grid, f0)));
  const curvePx = $derived.by(() => {
    if (!C.closed) {
      const a = C.point(-40, cVal), b = C.point(40, cVal);
      return [{ x: S.sx(a[0]), y: S.sy(a[1]) }, { x: S.sx(b[0]), y: S.sy(b[1]) }];
    }
    return Array.from({ length: 241 }, (_, i) => { const p = C.point(i * 1.5, cVal); return { x: S.sx(p[0]), y: S.sy(p[1]) }; });
  });
  const curveD = $derived('M' + curvePx.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('L') + (C.closed ? 'Z' : ''));
  const regionD = $derived.by(() => {
    if (C.closed) return curveD;
    const a = C.point(-40, cVal), b = C.point(40, cVal);
    const nx = -1 / Math.SQRT2 * 40, ny = -1 / Math.SQRT2 * 40; // toward smaller x + y
    return `M${S.sx(a[0])} ${S.sy(a[1])}L${S.sx(b[0])} ${S.sy(b[1])}L${S.sx(b[0] + nx)} ${S.sy(b[1] + ny)}L${S.sx(a[0] + nx)} ${S.sy(a[1] + ny)}Z`;
  });
  const o = $derived({ x: S.sx(P[0]), y: S.sy(P[1]) });
  const unit = $derived(Math.min(bw, bh));
  const dirF = $derived(nF < 1e-9 ? null : { x: gF[0] / nF, y: -gF[1] / nF });
  const dirG = $derived(nG < 1e-9 ? null : { x: gG[0] / nG, y: -gG[1] / nG });
  // arrow lengths: fixed fractions of the plot, shortened so the tip stays inside the frame
  const room = (d: { x: number; y: number } | null) => {
    if (!d) return 0;
    const lim = (pos: number, dir: number, lo: number, hi: number) => (dir > 1e-9 ? (hi - pos) / dir : dir < -1e-9 ? (lo - pos) / dir : Infinity);
    return Math.max(16, Math.min(lim(o.x, d.x, padL, padL + bw), lim(o.y, d.y, padT, padT + bh)) - 8);
  };
  const lenF = $derived(Math.min(0.2 * unit, room(dirF))), lenG = $derived(Math.min(0.3 * unit, room(dirG)));
  const tipF = $derived(dirF ? { x: o.x + dirF.x * lenF, y: o.y + dirF.y * lenF } : o);
  const tipG = $derived(dirG ? { x: o.x + dirG.x * lenG, y: o.y + dirG.y * lenG } : o);
  const arrF = $derived(arrowGeometry(o.x, o.y, tipF.x, tipF.y, 13));
  const arrG = $derived(arrowGeometry(o.x, o.y, tipG.x, tipG.y, 13));
  const tanSeg = $derived({ x1: o.x - tan[0] * 34, y1: o.y + tan[1] * 34, x2: o.x + tan[0] * 34, y2: o.y - tan[1] * 34 });
  const diamond = (x: number, y: number, r = 7) => `${x},${y - r} ${x + r},${y} ${x},${y + r} ${x - r},${y}`;
  const marks = $derived(sol.pts.map((p, i) => ({ id: i, px: S.sx(p.x), py: S.sy(p.y), good: mode === 'eq' ? !!B && p.kind === goal && Math.abs(p.f - B.f) < 1e-9 : iq.kind === 'active' && Math.hypot(p.x - iq.x, p.y - iq.y) < 1e-6 })));
  const uInBox = $derived(!!O.umin && O.umin[0] >= XR[0] && O.umin[0] <= XR[1] && O.umin[1] >= YR[0] && O.umin[1] <= YR[1]);
  const uFeasible = $derived(!!O.umin && C.g(O.umin[0], O.umin[1]) <= cVal + 1e-12);

  const dotRect = (x: number, y: number, h = 13): Rect => ({ l: x - h, r: x + h, t: y - h, b: y + h });
  const segRects = (a: { x: number; y: number }, c: { x: number; y: number }, half = 5): Rect[] => {
    const n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 8));
    return Array.from({ length: n + 1 }, (_, i) => ({ l: a.x + ((c.x - a.x) * i) / n - half, r: a.x + ((c.x - a.x) * i) / n + half, t: a.y + ((c.y - a.y) * i) / n - half, b: a.y + ((c.y - a.y) * i) / n + half }));
  };
  const labels = $derived.by(() => {
    const items: (LabelIn & { id: string })[] = [];
    if (dirG) items.push({ id: 'g', text: '∇g', x: tipG.x, y: tipG.y, ang: Math.atan2(dirG.y, dirG.x), size: 18 });
    if (dirF) items.push({ id: 'f', text: '∇f', x: tipF.x, y: tipF.y, ang: Math.atan2(dirF.y, dirF.x), size: 18 });
    const hard: Rect[] = [dotRect(o.x, o.y)];
    const soft: Rect[] = [...(dirG ? segRects(o, tipG) : []), ...(dirF ? segRects(o, tipF) : [])];
    const placed = placeLabels(items, S, hard, soft);
    return placed.map((l, i) => ({ ...l, id: items[i].id }));
  });
  const xt = $derived(niceTicks(XR[0], XR[1], Math.max(3, Math.round(bw / 70))));
  const yt = $derived(niceTicks(YR[0], YR[1], Math.max(3, Math.round(bh / 45))));

  // ---------------------------------------------------------------- the small chart of f along the curve
  const CH = 130, cpL = 40, cpR = 12, cpT = 20, cpB = 36;
  const cbw = $derived(Math.max(60, plotW - cpL - cpR));
  const cbh = CH - cpT - cpB;
  const profile = $derived.by(() => {
    const n = 240, [lo, hi] = rng;
    const ss: number[] = [], ff: number[] = [];
    for (let i = 0; i <= n; i++) { const t = lo + ((hi - lo) * i) / n; const p = C.point(t, cVal); ss.push(t); ff.push(O.f(p[0], p[1])); }
    let a = Math.min(...ff), b = Math.max(...ff);
    if (b - a < 1e-9) { a -= 1; b += 1; }
    const pad = (b - a) * 0.08;
    return { ss, ff, a: a - pad, b: b + pad };
  });
  const cx = (t: number) => cpL + ((t - rng[0]) / (rng[1] - rng[0])) * cbw;
  const cy = (v: number) => cpT + cbh - ((v - profile.a) / (profile.b - profile.a)) * cbh;
  const profD = $derived('M' + profile.ss.map((t, i) => `${cx(t).toFixed(1)} ${cy(profile.ff[i]).toFixed(1)}`).join('L'));
  const cxt = $derived(C.closed ? [0, 90, 180, 270, 360] : niceTicks(rng[0], rng[1], 5));
  const cyt = $derived(niceTicks(profile.a, profile.b, 3));

  // ---------------------------------------------------------------- moving the point
  function setS(v: number) { s = C.closed ? ((v % 360) + 360) % 360 : clamp(v, rng[0], rng[1]); }
  function onDrag(x: number, y: number) { setS(Math.round(C.project(x, y, cVal) * 10) / 10); }
  function keyMove(e: KeyboardEvent) {
    const d = (C.closed ? 1 : 0.1) * (e.shiftKey ? 5 : 1);
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    setS(s + dir * d);
  }
  function chooseO(key: string) { oKey = key; }
  function chooseC(key: string) {
    const kk = CONS.find((q) => q.key === key)!;
    cKey = key; cVal = kk.c0; s = kk.s0;
  }
  function setC(v: number) { cVal = +v.toFixed(2); if (!C.closed) setS(s); }
  function jump(p: { s: number } | null) { if (p) setS(p.s); }
  const jumpTarget = $derived(mode === 'eq' ? B : iq.kind === 'active' && !iq.tie ? { s: iq.s } : null);

  // ---------------------------------------------------------------- words
  const sgn = (v: number, d = 3) => fmt(v, d);
  const unitWord = $derived(C.closed ? 'curve' : 'line');
  const status = $derived.by(() => {
    if (nG < 1e-9) return { cls: 'warn', text: `∇g is zero at this point, so the condition ∇f = λ∇g cannot be used here (the method needs ∇g ≠ 0).` };
    if (sol.flat) return { cls: 'warn', text: `f has the same value at every point of this ${unitWord} (the contours of f are the ${unitWord} itself). The slope along it is zero everywhere and ∇f is parallel to ∇g everywhere, so every point is a Lagrange point and a tie.` };
    if (nF < 1e-9) return { cls: 'good', text: `∇f = 0 here: this point is the ${O.uKind || 'flat point'} of f itself, and it also lies on the ${unitWord}. ∇f = λ∇g holds with λ = 0.` };
    if (mode === 'ineq') {
      if (par && lam !== null) {
        if (lam < 0) return { cls: 'good', text: `∇f points opposite to ∇g (μ = −λ = ${sgn(-lam)} is at least 0): moving inward would raise f, so this wall point is a candidate minimum (KKT point).` };
        return { cls: 'bad', text: `∇f points the same way as ∇g (the multiplier would be μ = ${sgn(-lam)}, below 0): f is lower on the inside, so this wall point is not a minimum of the region. Dual feasibility fails.` };
      }
      return { cls: '', text: `The contour of f crosses the wall here (slope of f along the wall: ${sgn(slope)}), so this is not a Lagrange point. Slide along the wall to where ∇f lines up with ∇g.` };
    }
    if (par && lam !== null) {
      const kind = nearest ? (nearest.kind === 'min' ? 'a minimum' : 'a maximum') : 'a stationary point';
      return { cls: 'good', text: `The contour of f touches the ${unitWord} here: ∇f = λ∇g with λ = ${sgn(lam)}. The slope of f along the ${unitWord} is about zero, and this point is ${kind} of f on it.` };
    }
    return { cls: '', text: `The contour of f crosses the ${unitWord} here, so the slope of f along it (${sgn(slope)}) is not zero: moving one way lowers f and the other way raises it. Slide toward where ∇f and ∇g line up.` };
  });
  const optText = $derived.by(() => {
    if (mode === 'eq') {
      if (sol.flat) return { cls: 'warn', text: 'No single best point: f is constant on this curve.' };
      if (!B) {
        if (!C.closed) return { cls: 'warn', text: `There is no ${goal === 'min' ? 'minimum' : 'maximum'} on this line: along it f ${sol.pts.length ? 'keeps going' : 'changes in one direction without any turning point, and keeps going'} ${goal === 'min' ? 'down' : 'up'} without bound, so no point has the zero slope that a ${goal === 'min' ? 'minimum' : 'maximum'} needs.` };
        return { cls: 'warn', text: 'No Lagrange point found.' };
      }
      return { cls: 'good', text: `Best ${goal === 'min' ? 'minimum' : 'maximum'} of f on the ${unitWord}: V(c) = ${sgn(B.f)} at (${fmt(B.x, 3)}, ${fmt(B.y, 3)}).` };
    }
    if (iq.kind === 'unbounded') return { cls: 'warn', text: 'There is no minimum: inside this region f falls without bound.' };
    if (iq.kind === 'inactive') return { cls: 'good', text: `The unconstrained minimum (${fmt(iq.x, 3)}, ${fmt(iq.y, 3)}) lies inside the region, so the constraint is inactive: μ = 0 and the best value is ${sgn(iq.V)}.` };
    if (iq.tie) return { cls: 'warn', text: 'The constraint is active but every wall point ties (f is constant on the wall).' };
    return { cls: 'good', text: `The unconstrained ${O.umin ? 'minimum lies outside' : 'problem has no minimum, so the minimum is on the wall'}: the constraint is active, the best value is ${sgn(iq.V)} at (${fmt(iq.x, 3)}, ${fmt(iq.y, 3)}) and μ = ${sgn(iq.mu)}.` };
  });
  const gExpr = $derived(C.label.split(' = ')[0]);
  const angTxt = $derived(ang === null ? '—' : `${fmt(ang, 1)}°`);
</script>

<div class="widget lt-widget">
  <p class="widget-title">Slide the point along the constraint</p>
  <div class="widget-row" role="group" aria-label="Choose the function f">
    {#each OBJS as q (q.key)}
      <button type="button" class="btn btn-small" aria-pressed={oKey === q.key} data-testid={`lt-obj-${q.key}`} onclick={() => chooseO(q.key)}>{q.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Choose the constraint">
    {#each CONS as q (q.key)}
      <button type="button" class="btn btn-small" aria-pressed={cKey === q.key} data-testid={`lt-con-${q.key}`} onclick={() => chooseC(q.key)}>{q.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Equality or inequality constraint">
    <button type="button" class="btn btn-small" aria-pressed={mode === 'eq'} data-testid="lt-mode-eq" onclick={() => (mode = 'eq')}>g = c</button>
    <button type="button" class="btn btn-small" aria-pressed={mode === 'ineq'} data-testid="lt-mode-ineq" onclick={() => (mode = 'ineq')}>g ≤ c</button>
  </div>
  <p class="fn-label" data-testid="lt-label">{O.label}, {O.gradText}. Constraint: g(x, y) = {gExpr} {mode === 'eq' ? '=' : '≤'} c, with ∇g = {C.key === 'line' ? '(1, 1)' : C.key === 'circle' ? '(2x, 2y)' : '(x/2, 2y)'}.</p>

  <div class="map" bind:clientWidth={W}>
    <svg bind:this={svgEl} viewBox={`0 0 ${plotW} ${H}`} width={plotW} height={H} role="img" data-testid="lt-svg"
      aria-label={`Contour map of ${O.label} with the constraint ${gExpr} ${mode === 'eq' ? '=' : '≤'} ${fmt(cVal, 2)}. The point is at (${fmt(P[0], 2)}, ${fmt(P[1], 2)}) where f is ${fmt(f0, 2)}.`}>
      <defs><clipPath id="lt-clip"><rect x={padL} y={padT} width={bw} height={bh} /></clipPath></defs>
      <rect class="frame" x={padL} y={padT} width={bw} height={bh} />
      <g class="axes">
        {#each xt as t (t)}<text x={S.sx(t)} y={padT + bh + 16} text-anchor="middle">{fmt(t)}</text>{/each}
        {#each yt as t (t)}<text x={padL - 5} y={S.sy(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
        <text class="axis-label" x={padL + bw} y={padT + bh + 25} text-anchor="end">x</text>
        <text class="axis-label" x={4} y={padT + 10}>y</text>
      </g>
      <g clip-path="url(#lt-clip)">
        <g transform={`translate(${S.sx(0)} ${S.sy(0)}) scale(${k} ${-k})`}>
          <path class="levels" d={levelsD} data-testid="lt-levels" />
          <path class="through" d={throughD} data-testid="lt-through" />
        </g>
        {#if mode === 'ineq'}<path class="region" d={regionD} data-testid="lt-region" />{/if}
        <path class="curve" d={curveD} data-testid="lt-curve" />
        <line class="tang" x1={tanSeg.x1} y1={tanSeg.y1} x2={tanSeg.x2} y2={tanSeg.y2} />
        {#if mode === 'ineq' && O.umin && uInBox}
          <rect class={`umin ${uFeasible ? 'ok' : ''}`} x={S.sx(O.umin[0]) - 6} y={S.sy(O.umin[1]) - 6} width="12" height="12" data-testid="lt-umin" />
        {/if}
        {#each marks as m (m.id)}
          <polygon class={`lag ${m.good ? 'good' : ''}`} points={diamond(m.px, m.py)} data-testid="lt-lag" />
        {/each}
        {#if dirG}<line {...arrG.shaft} class="shaft g" data-testid="lt-arrow-g" /><polygon points={arrG.head} class="head g" />{/if}
        {#if dirF}<line {...arrF.shaft} class="shaft f" data-testid="lt-arrow-f" /><polygon points={arrF.head} class="head f" />{/if}
      </g>
      {#each labels as l (l.id)}
        <text class={`lbl ${l.id}`} x={l.x} y={l.y} text-anchor="middle" data-testid={`lt-label-${l.id}`}>{l.text}</text>
      {/each}
      <g class="handle" tabindex="0" role="slider" aria-orientation="horizontal" aria-valuemin={rng[0]} aria-valuemax={rng[1]} aria-valuenow={+s.toFixed(2)}
        aria-valuetext={`at (${fmt(P[0], 2)}, ${fmt(P[1], 2)}), f = ${fmt(f0, 2)}`} data-testid="lt-handle"
        aria-label="The point on the constraint. Arrow keys move it along the curve; hold Shift for bigger steps."
        onkeydown={keyMove}
        {@attach draggable(() => S, onDrag)}>
        <circle cx={o.x} cy={o.y} r="22" fill="transparent" />
        <circle class="handle-ring" cx={o.x} cy={o.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="3" />
      </g>
    </svg>
  </div>

  <div class="widget-controls two">
    <Slider label={C.closed ? 'Position on the curve (angle)' : 'Position along the line'} bind:value={s} min={rng[0]} max={rng[1]} step={C.closed ? 0.5 : 0.1} digits={1}
      format={(v) => (C.closed ? `${fmt(v, 1)}°` : fmt(v, 1))} oninput={(v) => setS(v)} />
    <Slider label={`The level c in g ${mode === 'eq' ? '=' : '≤'} c`} bind:value={cVal} min={C.cMin} max={C.cMax} step={C.cStep} digits={2} oninput={(v) => setC(v)} />
  </div>
  <div class="widget-row" role="group" aria-label="Jump to a point">
    {#if mode === 'eq'}
      <button type="button" class="btn btn-small" aria-pressed={goal === 'min'} data-testid="lt-goal-min" onclick={() => (goal = 'min')}>Goal: minimum</button>
      <button type="button" class="btn btn-small" aria-pressed={goal === 'max'} data-testid="lt-goal-max" onclick={() => (goal = 'max')}>Goal: maximum</button>
      <button type="button" class="btn btn-small" data-testid="lt-jump" disabled={!jumpTarget} onclick={() => jump(jumpTarget)}>Jump to it</button>
    {:else}
      <span class="note">The goal is a minimum of f inside the shaded region.</span>
      <button type="button" class="btn btn-small" data-testid="lt-jump" disabled={!jumpTarget} onclick={() => jump(jumpTarget)}>Jump to the best wall point</button>
    {/if}
  </div>

  <svg class="chart" viewBox={`0 0 ${plotW} ${CH}`} width={plotW} height={CH} role="img" data-testid="lt-chart"
    aria-label={`Chart of f along the ${unitWord}. The current point has f = ${fmt(f0, 2)}.`}>
    <rect class="frame" x={cpL} y={cpT} width={cbw} height={cbh} />
    <g class="axes">
      {#each cxt as t (t)}<text x={cx(t)} y={cpT + cbh + 14} text-anchor="middle">{fmt(t, 1)}</text>{/each}
      {#each cyt as t (t)}<text x={cpL - 5} y={cy(t) + 4} text-anchor="end">{fmt(t, 1)}</text>{/each}
      <text class="axis-label" x={cpL} y={11}>f along the {unitWord}</text>
      <text class="axis-label" x={cpL + cbw} y={CH - 4} text-anchor="end">{C.closed ? 'angle around the curve (degrees)' : 'distance along the line'}</text>
    </g>
    <g clip-path="url(#lt-clip2)">
      <path class="prof" d={profD} data-testid="lt-prof" />
    </g>
    <defs><clipPath id="lt-clip2"><rect x={cpL} y={cpT} width={cbw} height={cbh} /></clipPath></defs>
    {#each sol.pts as p, i (i)}
      <polygon class={`lag ${marks[i]?.good ? 'good' : ''}`} points={diamond(cx(p.s), cy(p.f), 6)} />
    {/each}
    <circle class="cur" cx={cx(s)} cy={cy(f0)} r="5" data-testid="lt-chart-dot" />
  </svg>

  <div class="readouts two" data-testid="lt-readouts">
    <div><span class="c-value">point</span> = <b data-testid="lt-point">({fmt(P[0], 2)}, {fmt(P[1], 2)})</b></div>
    <div>f = <b data-testid="lt-f">{fmt(f0, 3)}</b></div>
    <div class="c-grad">∇f = <b data-testid="lt-gf">({fmt(gF[0], 3)}, {fmt(gF[1], 3)})</b></div>
    <div class="c-con">∇g = <b data-testid="lt-gg">({fmt(gG[0], 3)}, {fmt(gG[1], 3)})</b></div>
    <div>angle between ∇f and ∇g: <b data-testid="lt-angle">{angTxt}</b></div>
    <div>slope of f along the {unitWord}: <b data-testid="lt-slope">{fmt(slope, 3)}</b></div>
    <div class="full">{#if mode === 'eq'}λ (∇f = λ∇g):&nbsp;{:else}μ = −λ:&nbsp;{/if}<b data-testid="lt-lambda">{#if par && lam !== null}{fmt(mode === 'eq' ? lam : -lam, 3)}{:else if nF < 1e-9 && lam !== null}{fmt(0, 3)}{:else}— (the arrows are not parallel){/if}</b></div>
  </div>
  <p class={`status ${status.cls}`} aria-live="polite" data-testid="lt-status">{status.text}</p>

  <div class="readouts" data-testid="lt-opt">
    <div class="full"><b>The best value as c changes</b></div>
    <div class="full" data-testid="lt-opt-text">{optText.text}</div>
    {#if mode === 'eq' && B && eqRate && !sol.flat}
      <div class="full" data-testid="lt-rate">V(c + {DC}) − V(c − {DC}), divided by {2 * DC}, is <b>{fmt(eqRate.fd, 3)}</b>; the multiplier at the best point is λ = <b>{eqRate.lam === null ? '—' : fmt(eqRate.lam, 3)}</b>.</div>
    {:else if mode === 'ineq' && iqRate !== null && iq.kind !== 'unbounded'}
      <div class="full" data-testid="lt-rate">The same difference quotient of the best value is <b>{fmt(iqRate.q, 3)}</b>; −μ at the best point is <b>{fmt(iq.mu === 0 ? 0 : -iq.mu, 3)}</b>.{#if iqRate.straddle}&nbsp;Here c − {DC} and c + {DC} fall on different sides of the point where the constraint switches between inactive and active, so the two numbers can differ a little.{/if}</div>
    {/if}
  </div>
  <p class="widget-hint">Thin grey lines are contour lines of f ({O.levelsText}); the thick dark one passes through your point. The pink curve is the constraint{mode === 'ineq' ? ' and the pink wash is the allowed region' : ''}; the dashed segment is its tangent at your point. Arrows show direction only (their lengths are not to scale). Green diamonds are the best Lagrange points{mode === 'ineq' ? '; the green square is the unconstrained minimum of f when it exists (hollow when it is outside the region)' : ''}; hollow diamonds are the other Lagrange points.</p>
</div>

<style>
  .fn-label { margin: 0.4rem 0.25rem 0.4rem; font-size: 0.88rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .map { max-width: 620px; margin: 0 auto; }
  svg { display: block; margin: 0 auto; max-width: 100%; }
  .chart { margin-top: 0.6rem; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12px; }
  .levels, .through { fill: none; vector-effect: non-scaling-stroke; }
  .levels { stroke: var(--text-muted); stroke-width: 1; opacity: 0.6; }
  .through { stroke: var(--text); stroke-width: 2.4; stroke-linecap: round; }
  .curve { fill: none; stroke: var(--c-second); stroke-width: 3.2; stroke-linejoin: round; }
  .region { fill: color-mix(in srgb, var(--c-second) 16%, transparent); stroke: none; }
  .tang { stroke: var(--text-muted); stroke-width: 1.6; stroke-dasharray: 4 3; }
  .shaft { stroke-width: 4; stroke-linecap: round; }
  .shaft.f { stroke: var(--c-grad); }
  .shaft.g { stroke: var(--c-second); }
  .head.f { fill: var(--c-grad); }
  .head.g { fill: var(--c-second); }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; font-size: 18px; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; stroke-linejoin: round; }
  .lbl.f { fill: var(--c-grad); }
  .lbl.g { fill: var(--c-second); }
  .lag { fill: var(--bg-elev); stroke: var(--text-muted); stroke-width: 2; }
  .lag.good { fill: var(--c-good); stroke: var(--c-good); }
  .umin { fill: var(--bg-elev); stroke: var(--text-muted); stroke-width: 2; }
  .umin.ok { fill: var(--c-good); stroke: var(--c-good); }
  .prof { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .cur { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 3; }
  .handle { cursor: grab; }
  .handle:focus-visible .handle-ring { stroke-width: 5; }
  .sep { width: 0.5rem; }
  .note { font-size: 0.88rem; color: var(--text-muted); }
  .c-con { color: var(--c-second); }
  .readouts div { overflow-wrap: anywhere; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
</style>
