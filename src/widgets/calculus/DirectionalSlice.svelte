<script lang="ts">
  // P1.C6: the directional derivative as a limit. A direction u (or a vector v) at a point p defines a line p + t v.
  // Along that line f is a function of one number, g(t) = f(p + t v). The directional derivative is the slope of g at t = 0:
  // the limit of the secant slopes (g(h) - g(0)) / h. The widget compares it with the formula "gradient dot v".
  import Slider from '../kit/Slider.svelte';
  import Plot from '../kit/Plot.svelte';
  import { draggable } from '../kit/drag';
  import type { Scales } from '../kit/Plot.svelte';
  import { arrowGeometry, fmt, niceTicks } from '../kit/math';
  import { placeLabels, type LabelIn, type Rect } from '../linear-algebra/labels';
  import { makeGrid, contour, segPath, type Grid } from './gradientFns';
  import { lossP02, lossW, lossB } from './surfaces';

  type Preset = {
    key: string;
    name: string;
    label: string;
    f: (x: number, y: number) => number;
    grad: (x: number, y: number) => [number, number];   // from the partial derivatives
    p: [number, number];
    deg0: number;
    levels?: number[];
    vf: string;
  };

  const cusp = (x: number, y: number) => (x === 0 && y === 0 ? 0 : (x * x * y) / (x ** 4 + y * y));
  const PRESETS: Preset[] = [
    { key: 'loss', name: 'P0.2 loss at (1, 0)', label: 'ℒ(w, b) = the mean squared error of P0.2, at (w, b) = (1, 0)', f: lossP02, grad: (w, b) => [lossW(w, b), lossB(w, b)], p: [1, 0], deg0: (Math.atan2(0.8, 0.6) * 180) / Math.PI, vf: 'ℒ' },
    { key: 'stretched', name: 'stretched bowl at (1, 1)', label: 'f(x, y) = x² + 10y², at (1, 1)', f: (x, y) => x * x + 10 * y * y, grad: (x, y) => [2 * x, 20 * y], p: [1, 1], deg0: 180, vf: 'f' },
    { key: 'saddle', name: 'saddle at (1, 1)', label: 'f(x, y) = x² − y², at (1, 1)', f: (x, y) => x * x - y * y, grad: (x, y) => [2 * x, -2 * y], p: [1, 1], deg0: 0, vf: 'f' },
    { key: 'cusp', name: 'x²y/(x⁴+y²) at (0, 0)', label: 'f(x, y) = x²y / (x⁴ + y²), with f(0, 0) = 0, at (0, 0)', f: cusp, grad: () => [0, 0], p: [0, 0], deg0: (Math.atan2(0.8, 0.6) * 180) / Math.PI, levels: [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4], vf: 'f' },
  ];

  const R = 2.5;          // the map shows p ± R on both axes
  const T = 2;            // the slice shows t from -T to T
  const H_LIST = [1, 0.5, 0.25, 0.1, 0.01, 0.001];
  const rad = (d: number) => (d * Math.PI) / 180;
  const z = (v: number, tol = 5e-4) => (Math.abs(v) < tol ? 0 : v);

  let key = $state('loss');
  let deg = $state(PRESETS[0].deg0);
  let hIdx = $state(1);
  let useV = $state(false);
  let scale = $state(2);

  const P = $derived(PRESETS.find((q) => q.key === key)!);
  const nm = $derived(P.vf);
  const gsym = $derived(P.vf === 'ℒ' ? '∇ℒ' : '∇f');
  const px = $derived(P.p[0]);
  const py = $derived(P.p[1]);
  const s = $derived(useV ? scale : 1);
  const h = $derived(H_LIST[hIdx]);

  const u = $derived({ x: Math.cos(rad(deg)), y: Math.sin(rad(deg)) });
  const v = $derived({ x: s * u.x, y: s * u.y });
  const g = $derived(P.grad(px, py));
  const gn = $derived(Math.hypot(g[0], g[1]));
  const noGrad = $derived(gn < 1e-9);
  const gdeg = $derived(((Math.atan2(g[1], g[0]) * 180) / Math.PI + 360) % 360);
  const f0 = $derived(P.f(px, py));

  // the slice: g(t) = f(p + t v)
  const slice = (t: number) => P.f(px + t * v.x, py + t * v.y);
  const g0 = $derived(slice(0));
  const formula = $derived(g[0] * v.x + g[1] * v.y);                       // gradient dot v
  const measured = $derived.by(() => {                                    // slope of g at 0, by a tiny step each way
    const e = 1e-5;
    return (slice(e) - slice(-e)) / (2 * e);
  });
  const secant = $derived((slice(h) - g0) / h);
  const perDistFormula = $derived(formula / s);
  const perDistMeasured = $derived(measured / s);
  const agree = $derived(Math.abs(formula - measured) <= 0.002 * (1 + Math.abs(measured)));

  // curves for the slope against the direction (unit vectors)
  const waveNum = $derived.by(() => {
    const out: [number, number][] = [];
    const e = 1e-5;
    for (let a = 0; a <= 360; a += 1) {
      const ux = Math.cos(rad(a)), uy = Math.sin(rad(a));
      out.push([a, (P.f(px + e * ux, py + e * uy) - P.f(px - e * ux, py - e * uy)) / (2 * e)]);
    }
    return out;
  });
  const waveF = $derived(Array.from({ length: 361 }, (_, a) => [a, g[0] * Math.cos(rad(a)) + g[1] * Math.sin(rad(a))] as [number, number]));
  const waveLim = $derived(P.key === 'cusp' ? 3 : Math.max(gn, 1e-9));
  const clampW = (q: number) => Math.max(-waveLim * 1.3, Math.min(waveLim * 1.3, q));
  const uSlope = $derived(formula / s);          // D_u f from the formula, for the marker on the wave plot
  const uSlopeNum = $derived(perDistMeasured);

  // ---- the slice plot range ----
  const sliceVals = $derived(Array.from({ length: 161 }, (_, i) => slice(-T + (i * 2 * T) / 160)));
  const yr = $derived.by((): [number, number] => {
    let lo = Math.min(...sliceVals, g0), hi = Math.max(...sliceVals, g0);
    if (hi - lo < 1e-9) { lo -= 1; hi += 1; }
    const pad = 0.08 * (hi - lo);
    return [lo - pad, hi + pad];
  });

  // ---- the map ----
  const padL = 34, padR = 12, padT = 12, padB = 28;
  let W = $state(360);
  const plotW = $derived(Math.min(W > 60 ? W : 360, 380));
  const bw = $derived(plotW - padL - padR);
  const k = $derived(bw / (2 * R));
  const bh = $derived(bw);
  const Hh = $derived(bh + padT + padB);
  const xr = $derived<[number, number]>([px - R, px + R]);
  const yrm = $derived<[number, number]>([py - R, py + R]);
  const S = $derived<Scales>({
    sx: (x) => padL + (x - xr[0]) * k,
    sy: (y) => padT + bh - (y - yrm[0]) * k,
    ix: (q) => xr[0] + (q - padL) / k,
    iy: (q) => yrm[0] + (padT + bh - q) / k,
    toData: (e) => {
      const r = svgEl!.getBoundingClientRect();
      const a = ((e.clientX - r.left) / r.width) * plotW;
      const b = ((e.clientY - r.top) / r.height) * Hh;
      return { x: xr[0] + (a - padL) / k, y: yrm[0] + (padT + bh - b) / k };
    },
    width: plotW, height: Hh, box: { left: padL, right: padL + bw, top: padT, bottom: padT + bh },
  });
  let svgEl: SVGSVGElement | undefined = $state();

  const gridCache = new Map<string, Grid>();
  const grid = $derived.by(() => {
    let q = gridCache.get(key);
    if (!q) { q = makeGrid(P.f, [P.p[0] - R, P.p[0] + R], [P.p[1] - R, P.p[1] + R], 120); gridCache.set(key, q); }
    return q;
  });
  const niceStep = (raw: number) => {
    const e = Math.pow(10, Math.floor(Math.log10(raw)));
    const m = raw / e;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * e;
  };
  const levels = $derived.by(() => {
    if (P.levels) return P.levels;
    const vals = Array.from(grid.v).sort((a, b) => a - b);
    const lo = vals[0], hi = vals[Math.floor(vals.length * 0.85)];
    const st = niceStep((hi - lo) / 9);
    const out: number[] = [];
    for (let l = Math.ceil(lo / st) * st; l <= hi; l += st) out.push(+l.toFixed(8));
    return out;
  });
  const levelsD = $derived(segPath(levels.flatMap((lv) => contour(grid, lv))));
  const throughD = $derived(segPath(contour(grid, f0)));

  const o = $derived({ x: S.sx(px), y: S.sy(py) });
  const tip = $derived({ x: S.sx(px + v.x), y: S.sy(py + v.y) });
  const hp = $derived({ x: S.sx(px + h * v.x), y: S.sy(py + h * v.y) });
  const arrowV = $derived(arrowGeometry(o.x, o.y, tip.x, tip.y, 12));
  const gLen = 1.3;
  const gtip = $derived({ x: S.sx(px + (noGrad ? 0 : (g[0] / gn) * gLen)), y: S.sy(py + (noGrad ? 0 : (g[1] / gn) * gLen)) });
  const arrowG = $derived(arrowGeometry(o.x, o.y, gtip.x, gtip.y, 14));
  const lineEnds = $derived({ a: { x: S.sx(px - 3 * R * u.x), y: S.sy(py - 3 * R * u.y) }, b: { x: S.sx(px + 3 * R * u.x), y: S.sy(py + 3 * R * u.y) } });

  const dotRect = (x: number, y: number, hh = 13): Rect => ({ l: x - hh, r: x + hh, t: y - hh, b: y + hh });
  const segRects = (a: { x: number; y: number }, c: { x: number; y: number }, half = 5): Rect[] => {
    const n = Math.max(1, Math.ceil(Math.hypot(c.x - a.x, c.y - a.y) / 8));
    return Array.from({ length: n + 1 }, (_, i) => ({ l: a.x + ((c.x - a.x) * i) / n - half, r: a.x + ((c.x - a.x) * i) / n + half, t: a.y + ((c.y - a.y) * i) / n - half, b: a.y + ((c.y - a.y) * i) / n + half }));
  };
  const vName = $derived(useV ? 'v' : 'u');
  const labels = $derived.by(() => {
    const items: (LabelIn & { id: string })[] = [];
    const av = Math.atan2(-v.y, v.x);
    items.push({ id: 'v', text: vName, x: tip.x, y: tip.y, ang: av, size: 18 });
    if (!noGrad) items.push({ id: 'grad', text: gsym, x: gtip.x, y: gtip.y, ang: Math.atan2(-g[1], g[0]), size: 18 });
    items.push({ id: 'p', text: 'p', x: o.x, y: o.y, ang: av + Math.PI, size: 16, alt: [{ x: o.x, y: o.y, ang: av + Math.PI / 2 }] });
    const hard: Rect[] = [dotRect(o.x, o.y), dotRect(tip.x, tip.y, 11)];
    const soft: Rect[] = [...segRects(o, tip), ...(noGrad ? [] : segRects(o, gtip))];
    const placed = placeLabels(items, S, hard, soft);
    return placed.map((l, i) => ({ ...l, id: items[i].id }));
  });
  const xt = $derived(niceTicks(xr[0], xr[1], 5));
  const yt = $derived(niceTicks(yrm[0], yrm[1], 5));

  function choose(kk: string) { const q = PRESETS.find((r) => r.key === kk)!; key = kk; deg = q.deg0; }
  const norm = (d: number) => ((d % 360) + 360) % 360;
  function setDeg(d: number) { deg = Math.round(norm(d) * 10) / 10; }
  function setExact(d: number) { deg = norm(d); }
  const pathOf = (pts: [number, number][], sc: Scales) => {
    let out = '', pen = false;
    for (const [a, q] of pts) {
      if (Math.abs(q) > waveLim * 1.3) { pen = false; continue; }
      out += `${pen ? 'L' : 'M'}${sc.sx(a).toFixed(1)} ${sc.sy(q).toFixed(1)}`;
      pen = true;
    }
    return out;
  };
  function keyRotate(e: KeyboardEvent) {
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setDeg(deg - step); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setDeg(deg + step); }
  }
  function dragTo(x: number, y: number) { setDeg(Math.round((Math.atan2(y - py, x - px) * 180) / Math.PI)); }

  const status = $derived.by(() => {
    const r = noGrad ? 0 : formula / (gn * s);
    if (P.key === 'cusp') {
      if (agree) return { cls: '', text: `Along this direction the slope is ${fmt(z(measured), 3)} and the formula ${gsym}·${vName} = ${fmt(z(formula), 3)} agrees. It must on the two axis directions, since both partial derivatives are 0 and f is flat along both axes.` };
      return { cls: 'bad', text: `The two numbers disagree. Both partial derivatives at (0, 0) are 0, so the formula ${gsym}·${vName} says 0 for every direction, yet the slice has a slope of ${fmt(measured, 3)} here. The formula needs a differentiable f, and this f is not (it is not even continuous at the origin).` };
    }
    if (Math.abs(r) < 0.0025) return { cls: '', text: `${vName} runs along the contour line (at a right angle to ${gsym}): the slope of the slice is 0 at t = 0. The slice may still curve away on either side, so the slope of 0 is a statement about t = 0 only.` };
    if (r > 0.999999) return { cls: 'good', text: `${vName} points along ${gsym}: this is the steepest uphill direction, and the slope per unit distance is ${fmt(gn, 2)}, the length of ${gsym}.` };
    if (r < -0.999999) return { cls: 'bad', text: `${vName} points against ${gsym}: this is the steepest downhill direction, and the slope per unit distance is ${fmt(-gn, 2)}.` };
    if (r > 0.9995) return { cls: 'good', text: `${vName} points almost along ${gsym}, about ${fmt((Math.acos(Math.min(1, r)) * 180) / Math.PI, 2)}° away. The slope per unit distance is almost the largest possible, which is ${fmt(gn, 2)}, the length of ${gsym}.` };
    if (r < -0.9995) return { cls: 'bad', text: `${vName} points almost against ${gsym}, about ${fmt((Math.acos(Math.min(1, -r)) * 180) / Math.PI, 2)}° away. The slope per unit distance is almost the most negative possible, which is ${fmt(-gn, 2)}.` };
    return r > 0
      ? { cls: 'good', text: `The slope is positive: ${nm} rises along this line, less steeply than the best direction (${fmt(gn, 2)} per unit distance).` }
      : { cls: 'bad', text: `The slope is negative: ${nm} falls along this line, less steeply than the best direction (${fmt(gn, 2)} per unit distance).` };
  });
  const secStatus = $derived.by(() => {
    const d = secant - measured;
    if (Math.abs(d) < 0.0005) return `With h = ${fmt(h, 3)}, the secant slope ${fmt(z(secant), 3)} equals the slope of the slice, to three decimals.`;
    return `With h = ${fmt(h, 3)}, the secant slope is ${fmt(secant, 3)}, which is ${fmt(Math.abs(d), 3)} ${d > 0 ? 'above' : 'below'} the slope of the slice, ${fmt(measured, 3)}. A smaller h brings it closer.`;
  });
  const scaleStatus = $derived(useV && Math.abs(s - 1) > 1e-9 ? `v = ${fmt(s, 2)}·u is ${s > 1 ? 'longer' : 'shorter'} than a unit vector, so one unit of t moves ${fmt(s, 2)} units of distance and the slope per unit of t is ${fmt(s, 2)} times the slope per unit distance.` : '');
</script>

<div class="widget ds-widget" data-key={key}>
  <p class="widget-title">Cut the surface along a line and read its slope</p>
  <div class="widget-row" role="group" aria-label="Choose a function and point">
    {#each PRESETS as q (q.key)}
      <button type="button" class="btn btn-small" aria-pressed={key === q.key} data-testid={`ds-${q.key}`} onclick={() => choose(q.key)}>{q.name}</button>
    {/each}
  </div>
  <p class="fn-label" data-testid="ds-label">{P.label}</p>

  <div class="widget-controls">
    <Slider label={`Direction ${vName}, angle from the first axis`} value={deg} min={0} max={360} step={1} digits={1} format={(q) => `${fmt(q, 1)}°`} oninput={(q) => setDeg(q)} />
  </div>
  <div class="widget-row" role="group" aria-label="Jump to a direction">
    <button type="button" class="btn btn-small" data-testid="ds-axis1" onclick={() => setDeg(0)}>First axis</button>
    <button type="button" class="btn btn-small" data-testid="ds-axis2" onclick={() => setDeg(90)}>Second axis</button>
    <button type="button" class="btn btn-small" data-testid="ds-up" disabled={noGrad} onclick={() => setExact(gdeg)}>Along {gsym}</button>
    <button type="button" class="btn btn-small" data-testid="ds-down" disabled={noGrad} onclick={() => setExact(gdeg + 180)}>Along −{gsym}</button>
    <button type="button" class="btn btn-small" data-testid="ds-flat" disabled={noGrad} onclick={() => setExact(gdeg + 90)}>Along the contour line</button>
  </div>
  <div class="widget-controls two">
    <Slider label="Step h along the line (in units of t)" value={hIdx} min={0} max={H_LIST.length - 1} step={1} format={() => fmt(h, 3)} oninput={(q) => (hIdx = Math.round(q))} />
    <div class="vbox">
      <label class="chk"><input type="checkbox" bind:checked={useV} data-testid="ds-usev" /> Use a vector v that is not a unit vector</label>
      {#if useV}
        <Slider label="Length of v" bind:value={scale} min={0.25} max={2} step={0.25} digits={2} oninput={(q) => (scale = q)} />
      {/if}
    </div>
  </div>

  <div class="pair">
    <div class="map" bind:clientWidth={W}>
      <svg bind:this={svgEl} viewBox={`0 0 ${plotW} ${Hh}`} width={plotW} height={Hh} role="img" data-testid="ds-map"
        aria-label={`Contour map around the point (${fmt(px, 1)}, ${fmt(py, 1)}). The pink arrow ${vName} points at ${fmt(deg, 1)} degrees and has length ${fmt(s, 2)}. The orange arrow shows the direction of the gradient.`}>
        <defs><clipPath id="ds-clip"><rect x={padL} y={padT} width={bw} height={bh} /></clipPath></defs>
        <rect class="frame" x={padL} y={padT} width={bw} height={bh} />
        <g class="axes">
          {#each xt as t (t)}<text x={S.sx(t)} y={padT + bh + 16} text-anchor="middle">{fmt(t)}</text>{/each}
          {#each yt as t (t)}<text x={padL - 5} y={S.sy(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
        </g>
        <g clip-path="url(#ds-clip)">
          <g transform={`translate(${S.sx(0)} ${S.sy(0)}) scale(${k} ${-k})`}>
            <path class="levels" d={levelsD} />
            <path class="through" d={throughD} />
          </g>
          <line class="theline" x1={lineEnds.a.x} y1={lineEnds.a.y} x2={lineEnds.b.x} y2={lineEnds.b.y} data-testid="ds-line" />
          {#if !noGrad}<line {...arrowG.shaft} class="gshaft" data-testid="ds-garrow" /><polygon points={arrowG.head} class="ghead" />{/if}
          <line {...arrowV.shaft} class="vshaft" data-testid="ds-varrow" /><polygon points={arrowV.head} class="vhead" />
          <circle class="hmark" cx={hp.x} cy={hp.y} r="5" data-testid="ds-hmark" />
          <circle cx={o.x} cy={o.y} r="5" fill="var(--c-value)" />
        </g>
        {#each labels as l (l.id)}
          <text class={`lbl ${l.id}`} x={l.x} y={l.y} text-anchor="middle" data-testid={`ds-label-${l.id}`}>{l.text}</text>
        {/each}
        <g class="handle" tabindex="0" role="slider" aria-label={`Direction ${vName}`} aria-valuemin="0" aria-valuemax="360" aria-valuenow={Math.round(deg)} aria-valuetext={`${fmt(deg, 1)} degrees`}
          data-testid="ds-handle" onkeydown={keyRotate}
          {@attach draggable(() => S, (x, y) => dragTo(x, y))}>
          <circle cx={tip.x} cy={tip.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={tip.x} cy={tip.y} r="8" fill="var(--bg-elev)" stroke="var(--c-second)" stroke-width="3" />
        </g>
      </svg>
    </div>

    <div class="right">
      <p class="sub">The slice: <i>g</i>(<i>t</i>) = {nm}(<b>p</b> + <i>t</i> <b>{vName}</b>)</p>
      <Plot x={[-T, T]} y={yr} aspect={0.66} minHeight={190} maxHeight={260} xLabel="t"
        pad={{ top: 12, right: 14, bottom: 28, left: 44 }}
        label={`The values of ${nm} along the line, as a function of t. The tangent at t = 0 has slope ${fmt(measured, 3)} and the secant for h = ${fmt(h, 3)} has slope ${fmt(secant, 3)}.`}>
        {#snippet children(sc)}
          <polyline class="gcurve" points={sliceVals.map((q, i) => `${sc.sx(-T + (i * 2 * T) / 160)},${sc.sy(q)}`).join(' ')} data-testid="ds-curve" />
          <line class="secant" x1={sc.sx(-T)} y1={sc.sy(g0 - T * secant)} x2={sc.sx(T)} y2={sc.sy(g0 + T * secant)} data-testid="ds-secant" />
          <line class="tangent" x1={sc.sx(-T)} y1={sc.sy(g0 - T * measured)} x2={sc.sx(T)} y2={sc.sy(g0 + T * measured)} data-testid="ds-tangent" />
          <circle class="hdot" cx={sc.sx(h)} cy={sc.sy(slice(h))} r="5" />
          <circle cx={sc.sx(0)} cy={sc.sy(g0)} r="5.5" fill="var(--c-value)" />
        {/snippet}
      </Plot>
      <p class="legend"><span class="sw tan"></span>tangent at <i>t</i> = 0 (the slope we want) <span class="sw sec gap"></span>secant from <i>t</i> = 0 to <i>t</i> = <i>h</i></p>
      <p class="sub">Slope for every direction of <b>u</b> (the angle of <b>u</b>, in degrees, runs along the bottom)</p>
      <Plot x={[0, 360]} y={[-waveLim * 1.3, waveLim * 1.3]} aspect={0.5} minHeight={140} maxHeight={190}
        pad={{ top: 10, right: 14, bottom: 26, left: 44 }}
        label={`The slope of ${nm} per unit distance for every direction of the unit vector u, from 0 to 360 degrees. At ${fmt(deg, 1)} degrees it is ${fmt(uSlopeNum, 3)}.`}>
        {#snippet children(sc)}
          <line class="zeroline" x1={sc.box.left} x2={sc.box.right} y1={sc.sy(0)} y2={sc.sy(0)} />
          <path class="wavef" d={pathOf(waveF, sc)} data-testid="ds-wave-formula" />
          <path class="wavenum" d={pathOf(waveNum, sc)} data-testid="ds-wave-measured" />
          <line class="mark" x1={sc.sx(norm(deg))} x2={sc.sx(norm(deg))} y1={sc.sy(0)} y2={sc.sy(clampW(uSlopeNum))} />
          <circle class="dot" cx={sc.sx(norm(deg))} cy={sc.sy(clampW(uSlopeNum))} r="5.5" />
        {/snippet}
      </Plot>
      <p class="legend"><span class="sw wf"></span>formula {gsym}·<b>u</b> <span class="sw wn gap"></span>measured on the slice{#if P.key === 'cusp'} (not drawn where it grows very large){/if}</p>
    </div>
  </div>

  <div class="readouts two" data-testid="ds-readouts">
    <div><span class="c-second">{vName}</span> = <b data-testid="ds-v">({fmt(v.x, 3)}, {fmt(v.y, 3)})</b>{#if useV}, length <b data-testid="ds-vlen">{fmt(s, 2)}</b>{/if}</div>
    <div class="c-grad">{gsym} = <b data-testid="ds-grad">({fmt(g[0], 3)}, {fmt(g[1], 3)})</b>, from the partial derivatives</div>
    <div>formula {gsym}·{vName} = <b data-testid="ds-formula">{fmt(z(formula), 3)}</b></div>
    <div>measured: slope of <i>g</i> at 0 = <b data-testid="ds-measured">{fmt(z(measured), 3)}</b></div>
    <div class="full">secant slope (<i>g</i>(<i>h</i>) − <i>g</i>(0)) / <i>h</i> with <i>h</i> = {fmt(h, 3)}: <b data-testid="ds-secant-val">{fmt(z(secant), 3)}</b></div>
    {#if useV}
      <div class="full" data-testid="ds-perdist">per unit distance: slope ÷ ‖v‖ = {fmt(z(measured), 3)} ÷ {fmt(s, 2)} = <b data-testid="ds-perdist-val">{fmt(z(perDistMeasured), 3)}</b>, which is the slope along the unit vector u</div>
    {/if}
  </div>
  <p class={`status ${status.cls}`} aria-live="polite" data-testid="ds-status">{status.text}</p>
  <p class="status" data-testid="ds-secant-status">{secStatus}</p>
  {#if scaleStatus}<p class="status" data-testid="ds-scale-status">{scaleStatus}</p>{/if}
  <p class="widget-hint">The thin lines are contour lines and the thick one passes through <b>p</b> (blue). The pink arrow is {useV ? 'the vector v' : 'the unit vector u'}; drag its tip, use the slider, or press the arrow keys on the tip (Shift for bigger steps). The dashed pink line is the line along which the slice is taken, and the hollow dot on it is the point <b>p</b> + <i>h</i><b>{vName}</b>. The orange arrow shows only the direction of {gsym}; its length is not drawn to scale.</p>
</div>

<style>
  .fn-label { margin: 0.1rem 0.25rem 0.4rem; font-size: 0.88rem; color: var(--text-muted); overflow-wrap: anywhere; }
  .pair { display: grid; gap: 0.75rem; margin-top: 0.75rem; }
  @media (min-width: 52rem) { .pair { grid-template-columns: minmax(0, 380px) minmax(0, 1fr); align-items: start; } }
  .map { max-width: 380px; width: 100%; margin: 0 auto; }
  .right { min-width: 0; }
  svg { display: block; margin: 0 auto; max-width: 100%; touch-action: none; user-select: none; -webkit-user-select: none; }
  .sub { margin: 0.2rem 0.25rem; font-size: 0.88rem; font-weight: 600; }
  .legend { margin: 0.1rem 0.25rem 0.5rem; font-size: 0.82rem; color: var(--text-muted); line-height: 1.7; }
  .legend .sw + * { }
  .legend .gap { margin-left: 0.9rem; }
  .sw { display: inline-block; width: 1.6rem; height: 0; border-top: 3px solid; margin-right: 0.3rem; vertical-align: middle; }
  .sw.tan { border-color: var(--c-grad); }
  .sw.sec { border-color: var(--text-muted); border-top-style: dashed; }
  .sw.wf { border-color: var(--c-grad); border-top-style: dashed; }
  .sw.wn { border-color: var(--c-second); }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .levels { fill: none; stroke: var(--text-muted); stroke-width: 1; opacity: 0.7; vector-effect: non-scaling-stroke; }
  .through { fill: none; stroke: var(--text); stroke-width: 2.6; stroke-linecap: round; vector-effect: non-scaling-stroke; }
  .theline { stroke: var(--c-second); stroke-width: 1.4; stroke-dasharray: 5 5; opacity: 0.8; }
  .gshaft { stroke: var(--c-grad); stroke-width: 5; stroke-linecap: round; opacity: 0.85; }
  .ghead { fill: var(--c-grad); opacity: 0.85; }
  .vshaft { stroke: var(--c-second); stroke-width: 3; stroke-linecap: round; }
  .vhead { fill: var(--c-second); }
  .hmark { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; stroke-linejoin: round; }
  .lbl.v { fill: var(--c-second); font-size: 18px; }
  .lbl.grad { fill: var(--c-grad); font-size: 18px; }
  .lbl.p { fill: var(--c-value); font-size: 16px; }
  .handle { cursor: grab; outline: none; }
  .handle:focus-visible .handle-ring { stroke-width: 5; }
  .gcurve { fill: none; stroke: var(--c-value); stroke-width: 2.6; }
  .tangent { stroke: var(--c-grad); stroke-width: 2.4; }
  .secant { stroke: var(--text-muted); stroke-width: 2; stroke-dasharray: 6 4; }
  .hdot { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2; }
  .zeroline { stroke: var(--text-muted); stroke-width: 1; }
  .wavef { fill: none; stroke: var(--c-grad); stroke-width: 2.4; stroke-dasharray: 6 4; }
  .wavenum { fill: none; stroke: var(--c-second); stroke-width: 2; }
  .mark { stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 3 3; }
  .dot { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .vbox { display: grid; gap: 0.2rem; min-width: 0; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
  .readouts div { overflow-wrap: anywhere; }
</style>
