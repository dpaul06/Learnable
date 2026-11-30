<script lang="ts">
  // P1.D2: the PMF or density (top) and the CDF (bottom) of one random variable, linked by a draggable threshold x
  // (or an interval a..b). The shaded part of the top plot is P(X <= x), which is the height of the CDF at x.
  import Plot, { type Scales } from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, clamp } from '../kit/math';
  import { g } from '../calculus/numfmt';

  type Dist = {
    key: string;
    name: string;
    kind: 'discrete' | 'continuous';
    hr: [number, number]; // range the handles can move over
    step: number; // keyboard step and snap grid
    ymax: number; // top of the upper plot
    a: number; // default interval start
    b: number; // default threshold or interval end
    desc: string;
    // discrete
    vals?: number[];
    counts?: number[];
    den?: number;
    // continuous
    pdf?: (x: number) => number;
    cdf?: (x: number) => number;
    breaks?: number[];
  };

  /** erf(x) from the series 2/sqrt(pi) exp(-x^2) sum 2^n x^(2n+1) / (1*3*...*(2n+1)): every term is positive, so it is stable. */
  function erf(x: number): number {
    const ax = Math.abs(x);
    let term = ax;
    let sum = ax;
    for (let n = 1; n < 400; n++) {
      term *= (2 * ax * ax) / (2 * n + 1);
      sum += term;
      if (term < 1e-17 * sum) break;
    }
    const v = ((2 / Math.sqrt(Math.PI)) * Math.exp(-ax * ax) * sum);
    return x < 0 ? -v : Math.min(v, 1);
  }

  const DISTS: Dist[] = [
    { key: 'die', name: 'Fair die', kind: 'discrete', hr: [0, 7], step: 0.25, ymax: 0.2, a: 1, b: 3,
      vals: [1, 2, 3, 4, 5, 6], counts: [1, 1, 1, 1, 1, 1], den: 6,
      desc: 'X is the number on a fair six-sided die: p(x) = 1/6 for x = 1, 2, …, 6.' },
    { key: 'two', name: 'Sum of two dice', kind: 'discrete', hr: [1, 13], step: 0.25, ymax: 0.2, a: 4, b: 7,
      vals: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], counts: [1, 2, 3, 4, 5, 6, 5, 4, 3, 2, 1], den: 36,
      desc: 'X is the sum of two fair dice: p(x) = (6 − |x − 7|)/36 for x = 2, 3, …, 12.' },
    { key: 'u2', name: 'Uniform on [0, 2]', kind: 'continuous', hr: [-0.5, 2.5], step: 0.05, ymax: 0.6, a: 0.5, b: 1.5, breaks: [0, 2],
      pdf: (x) => (x >= 0 && x <= 2 ? 0.5 : 0), cdf: (x) => clamp(x / 2, 0, 1),
      desc: 'Density p(x) = 1/2 for 0 ≤ x ≤ 2 and 0 elsewhere. CDF F(x) = x/2 on [0, 2].' },
    { key: 'u05', name: 'Uniform on [0, 0.5]', kind: 'continuous', hr: [-0.25, 0.75], step: 0.01, ymax: 2.4, a: 0.1, b: 0.25, breaks: [0, 0.5],
      pdf: (x) => (x >= 0 && x <= 0.5 ? 2 : 0), cdf: (x) => clamp(2 * x, 0, 1),
      desc: 'Density p(x) = 2 for 0 ≤ x ≤ 0.5 and 0 elsewhere: the density is above 1, yet the total area is 2 × 0.5 = 1. CDF F(x) = 2x on [0, 0.5].' },
    { key: 'exp', name: 'Exponential', kind: 'continuous', hr: [-1, 6], step: 0.05, ymax: 1.2, a: 1, b: 2, breaks: [0],
      pdf: (x) => (x >= 0 ? Math.exp(-x) : 0), cdf: (x) => (x >= 0 ? 1 - Math.exp(-x) : 0),
      desc: 'Density p(x) = e⁻ˣ for x ≥ 0 and 0 for x < 0. CDF F(x) = 1 − e⁻ˣ for x ≥ 0.' },
    { key: 'gauss', name: 'Gaussian', kind: 'continuous', hr: [-5, 5], step: 0.05, ymax: 0.48, a: -1, b: 1, breaks: [],
      pdf: (x) => Math.exp(-(x * x) / 2) / Math.sqrt(2 * Math.PI), cdf: (x) => 0.5 * (1 + erf(x / Math.SQRT2)),
      desc: 'Standard Gaussian: p(x) = e^(−x²/2)/√(2π). Its CDF has no formula made from elementary functions; the widget computes it from the error function erf.' },
  ];

  let { initial = 'die', initialMode = 'left' }: { initial?: string; initialMode?: 'left' | 'interval' } = $props();
  const first = DISTS.find((d) => d.key === initial) ?? DISTS[0];

  let key = $state(first.key);
  let mode = $state<'left' | 'interval'>(initialMode);
  let a = $state(first.a);
  let b = $state(first.b);

  const D = $derived(DISTS.find((d) => d.key === key)!);
  const disc = $derived(D.kind === 'discrete');
  const interval = $derived(mode === 'interval');
  const padX = $derived((D.hr[1] - D.hr[0]) * 0.06);
  const xr = $derived<[number, number]>([D.hr[0] - padX, D.hr[1] + padX]);
  const big = $derived(disc ? 1 : D.step * 10);

  const EPS = 1e-9;
  const roundTo = (v: number) => Number(v.toFixed(6));
  const snapX = (v: number) => roundTo(clamp(Math.round(v / D.step) * D.step, D.hr[0], D.hr[1]));

  // counts of probability up to x (discrete): exact integers, so differences have no rounding noise
  const cntLE = (x: number) => (D.vals ?? []).reduce((s, v, i) => (v <= x + EPS ? s + D.counts![i] : s), 0);
  const cntLT = (x: number) => (D.vals ?? []).reduce((s, v, i) => (v < x - EPS ? s + D.counts![i] : s), 0);
  const Fx = (x: number) => (disc ? cntLE(x) / D.den! : D.cdf!(x));

  const Fa = $derived(Fx(a));
  const Fb = $derived(Fx(b));
  const FbLeft = $derived(disc ? cntLT(b) / D.den! : Fb);
  const lowCut = $derived(interval ? a : -Infinity);
  const counted = $derived(disc ? D.vals!.filter((v) => v > lowCut + EPS && v <= b + EPS) : []);
  const countedSum = $derived(counted.reduce((s, v) => s + D.counts![D.vals!.indexOf(v)], 0));
  const prob = $derived(disc ? countedSum / D.den! : interval ? Fb - Fa : Fb);
  const onValue = $derived(disc && D.vals!.some((v) => Math.abs(v - b) < EPS));
  const pmfAtB = $derived(onValue ? D.counts![D.vals!.findIndex((v) => Math.abs(v - b) < EPS)] / D.den! : 0);
  const densB = $derived(!disc ? D.pdf!(b) : 0);

  // 4 significant digits, but 7 just below 1 so that a tail such as 0.9999683 is not shown as 1
  const pf = (v: number) => (v > 0.999 && v < 1 ? g(v, 7) : g(v, 4));
  const frac = (n: number) => `${n}/${D.den}`;

  // ------- drawing data
  const NGRID = 320;
  const xs = $derived.by(() => {
    if (disc) return [] as number[];
    const pts: number[] = [];
    for (let i = 0; i <= NGRID; i++) pts.push(xr[0] + ((xr[1] - xr[0]) * i) / NGRID);
    for (const br of D.breaks ?? []) pts.push(br - EPS, br + EPS);
    return pts.sort((p, q) => p - q);
  });
  const curvePts = (s: Scales) => xs.map((x) => `${s.sx(x)},${s.sy(D.pdf!(x))}`).join(' ');
  const areaPts = (s: Scales) => {
    const lo = interval ? a : xr[0];
    const hi = b;
    if (!(hi > lo)) return '';
    const mid = xs.filter((x) => x > lo && x < hi);
    const pts = [lo, ...mid, hi];
    return [`${s.sx(lo)},${s.sy(0)}`, ...pts.map((x) => `${s.sx(x)},${s.sy(D.pdf!(x))}`), `${s.sx(hi)},${s.sy(0)}`].join(' ');
  };
  const cdfCurve = (s: Scales) => xs.map((x) => `${s.sx(x)},${s.sy(D.cdf!(x))}`).join(' ');
  const inSel = (v: number) => v <= b + EPS && (!interval || v > a + EPS);

  // the staircase: one flat piece per possible value, right-continuous (closed dot on top of the jump)
  const stairs = $derived.by(() => {
    if (!disc) return [] as { x0: number; x1: number; lo: number; hi: number; v: number }[];
    const out: { x0: number; x1: number; lo: number; hi: number; v: number }[] = [];
    let run = 0;
    out.push({ x0: xr[0], x1: D.vals![0], lo: 0, hi: 0, v: NaN });
    D.vals!.forEach((v, i) => {
      const before = run / D.den!;
      run += D.counts![i];
      out.push({ x0: v, x1: i + 1 < D.vals!.length ? D.vals![i + 1] : xr[1], lo: before, hi: run / D.den!, v });
    });
    return out;
  });

  // ------- status sentence
  const state = $derived.by(() => {
    if (interval && b - a < EPS) return 'empty';
    if (disc) return onValue ? 'jump' : b < D.vals![0] ? 'below' : b > D.vals![D.vals!.length - 1] ? 'above' : 'flat';
    return densB === 0 ? 'zero-density' : densB > 1 ? 'tall' : 'continuous';
  });
  const nextVal = $derived(disc ? D.vals!.find((v) => v > b + EPS) : undefined);
  const status = $derived.by(() => {
    const X = fmt(b, 2);
    if (state === 'empty') return `a and b are the same point, so the interval is empty and its probability is 0. Drag b to the right of a.`;
    if (interval) {
      const A = fmt(a, 2);
      if (disc)
        return `P(${A} < X ≤ ${X}) = F(${X}) − F(${A}) = ${pf(Fb)} − ${pf(Fa)} = ${pf(prob)}. This adds the bars above ${A} up to and including ${X}: the left end is not counted, the right end is. (P(${A} ≤ X ≤ ${X}) would also count a bar at ${A}, if there is one.)`;
      return `P(${A} < X ≤ ${X}) = F(${X}) − F(${A}) = ${pf(Fb)} − ${pf(Fa)} = ${pf(prob)}. This is the shaded area. For a continuous variable the two ends carry probability 0, so < and ≤ give the same number.`;
    }
    if (state === 'jump')
      return `x = ${X} is a possible value, so the CDF jumps here: F(${X}) = ${pf(Fb)} includes the bar at ${X} (P(X = ${X}) = ${pf(pmfAtB)}). Just to the left of ${X} the CDF is ${pf(FbLeft)}. The CDF is right-continuous: at a jump it takes the upper value.`;
    if (state === 'below') return `x = ${X} is below the smallest possible value (${D.vals![0]}), so no bar is counted: F(${X}) = 0 and P(X = ${X}) = 0.`;
    if (state === 'above') return `x = ${X} is above the largest possible value (${D.vals![D.vals!.length - 1]}), so every bar is counted: F(${X}) = 1.`;
    if (state === 'flat') return `x = ${X} is between possible values, so P(X = ${X}) = 0 and F(${X}) = ${pf(Fb)}. The CDF stays flat until the next possible value, ${nextVal}.`;
    if (state === 'zero-density') return `The density is 0 at x = ${X}, so no probability piles up here and F stays flat (F(${X}) = ${pf(Fb)}). P(X = ${X}) = 0 for every x of a continuous variable.`;
    if (state === 'tall') return `P(X = ${X}) = 0, as for every x. The height p(${X}) = ${g(densB, 4)} is above 1, which is fine: it is probability per unit of x, not a probability. The shaded area is F(${X}) = ${pf(Fb)}.`;
    return `P(X = ${X}) = 0, as for every x of a continuous variable. The height p(${X}) = ${g(densB, 4)} is probability per unit of x. The shaded area is F(${X}) = P(X ≤ ${X}) = ${pf(Fb)}.`;
  });

  // ------- interaction
  let active: 'a' | 'b' | null = null;
  function pick(px: number): 'a' | 'b' {
    if (!interval) return 'b';
    const da = Math.abs(px - a);
    const db = Math.abs(px - b);
    return da < db || (da === db && px < a) ? 'a' : 'b';
  }
  function moveTo(px: number) {
    const x = snapX(px);
    if (active === 'a') a = Math.min(x, b);
    else if (active === 'b') b = interval ? Math.max(x, a) : x;
  }
  function down(e: PointerEvent, s: Scales) {
    const px = s.toData(e).x;
    active = pick(px);
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    moveTo(px);
    e.preventDefault();
  }
  function move(e: PointerEvent, s: Scales) {
    if (active) moveTo(s.toData(e).x);
  }
  function up(e: PointerEvent) {
    active = null;
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
  }
  function keys(e: KeyboardEvent, which: 'a' | 'b') {
    const cur = which === 'a' ? a : b;
    const lo = which === 'b' && interval ? a : D.hr[0];
    const hi = which === 'a' ? b : D.hr[1];
    let nxt = cur;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') nxt = cur + D.step;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') nxt = cur - D.step;
    else if (e.key === 'PageUp') nxt = cur + big;
    else if (e.key === 'PageDown') nxt = cur - big;
    else if (e.key === 'Home') nxt = lo;
    else if (e.key === 'End') nxt = hi;
    else return;
    e.preventDefault();
    nxt = roundTo(clamp(Math.round(nxt / D.step) * D.step, lo, hi));
    if (which === 'a') a = nxt;
    else b = nxt;
  }
  function choose(k: string) {
    const d = DISTS.find((q) => q.key === k)!;
    key = k;
    a = d.a;
    b = d.b;
  }
  function setMode(m: 'left' | 'interval') {
    mode = m;
    if (m === 'interval' && a > b) a = b;
  }
  const hint = $derived(
    `Drag on either plot, or focus a dot and use the arrow keys (one step is ${D.step}; Page Up and Page Down move ${fmt(big, 2)}; Home and End jump to the ends).`,
  );
</script>

<div class="widget pc-widget" data-dist={key} data-mode={mode} data-kind={D.kind} data-a={String(a)} data-b={String(b)} data-state={state}>
  <p class="widget-title">PDF and CDF, linked</p>

  <div class="widget-row pc-presets" role="group" aria-label="Distribution">
    {#each DISTS as d (d.key)}
      <button type="button" class="btn btn-small" class:active={key === d.key} aria-pressed={key === d.key}
        data-testid={`pc-p-${d.key}`} onclick={() => choose(d.key)}>{d.name}</button>
    {/each}
  </div>
  <div class="widget-row pc-modes" role="group" aria-label="What to shade">
    <button type="button" class="btn btn-small" class:active={mode === 'left'} aria-pressed={mode === 'left'}
      data-testid="pc-mode-left" onclick={() => setMode('left')}>Everything up to x</button>
    <button type="button" class="btn btn-small" class:active={mode === 'interval'} aria-pressed={mode === 'interval'}
      data-testid="pc-mode-int" onclick={() => setMode('interval')}>Interval a to b</button>
  </div>
  <p class="widget-hint pc-desc" data-testid="pc-desc">{D.desc}</p>

  <Plot x={xr} y={[0, D.ymax]} aspect={0.5} minHeight={150} maxHeight={240} grid={false}
    pad={{ top: 10, right: 14, bottom: 24, left: 44 }} xLabel="x"
    label={disc
      ? `The probability mass function of ${D.name}: one bar per possible value. The bars counted in the probability P = ${pf(prob)} are blue.`
      : `The density of ${D.name}. The blue area is the probability P = ${pf(prob)}.`}>
    {#snippet children(s)}
      {#if disc}
        {@const bw = Math.min(28, 0.7 * (s.sx(1) - s.sx(0)))}
        {#each D.vals! as v, i (v)}
          <rect class="bar" class:sel={inSel(v)} data-testid={`pc-bar-${v}`} data-sel={inSel(v) ? '1' : '0'}
            x={s.sx(v) - bw / 2} y={s.sy(D.counts![i] / D.den!)} width={bw} height={s.sy(0) - s.sy(D.counts![i] / D.den!)} />
        {/each}
      {:else}
        <polygon class="area" data-testid="pc-area" points={areaPts(s)} />
        <polyline class="curve" points={curvePts(s)} />
      {/if}
      {#if interval}
        <line class="vline pink" x1={s.sx(a)} x2={s.sx(a)} y1={s.box.top} y2={s.box.bottom} />
        <polygon class="mark pink" points={`${s.sx(a)},${s.box.bottom - 9} ${s.sx(a) - 6},${s.box.bottom} ${s.sx(a) + 6},${s.box.bottom}`} />
      {/if}
      <line class="vline blue" x1={s.sx(b)} x2={s.sx(b)} y1={s.box.top} y2={s.box.bottom} />
      <polygon class="mark blue" points={`${s.sx(b)},${s.box.bottom - 9} ${s.sx(b) - 6},${s.box.bottom} ${s.sx(b) + 6},${s.box.bottom}`} />
      <rect class="grab" data-testid="pc-top" x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top}
        onpointerdown={(e) => down(e, s)} onpointermove={(e) => move(e, s)} onpointerup={up} onpointercancel={up} />
    {/snippet}
  </Plot>
  <p class="legend">
    {#if disc}<span class="c-value">Top: the PMF, one bar per possible value (height = P(X = x)). Blue bars are the ones added up.</span>
    {:else}<span class="c-value">Top: the density p(x). The blue area is the probability. The height scale is probability per unit of x.</span>{/if}
  </p>

  <Plot x={xr} y={[-0.08, 1.1]} aspect={0.5} minHeight={150} maxHeight={240} grid={false}
    pad={{ top: 10, right: 14, bottom: 24, left: 44 }} xLabel="x"
    label={`The CDF F(x) = P(X ≤ x) of ${D.name}. ${interval ? `F(${fmt(a, 2)}) = ${pf(Fa)} and F(${fmt(b, 2)}) = ${pf(Fb)}` : `F(${fmt(b, 2)}) = ${pf(Fb)}`}.`}>
    {#snippet children(s)}
      <line class="ref one" x1={s.box.left} x2={s.box.right} y1={s.sy(1)} y2={s.sy(1)} />
      {#if disc}
        {#each stairs as st, i (i)}
          <line class="step" x1={s.sx(st.x0)} x2={s.sx(st.x1)} y1={s.sy(st.hi)} y2={s.sy(st.hi)} />
          {#if i > 0}
            <line class="jump" x1={s.sx(st.x0)} x2={s.sx(st.x0)} y1={s.sy(st.lo)} y2={s.sy(st.hi)} />
            <circle class="open" cx={s.sx(st.x0)} cy={s.sy(st.lo)} r="3.5" />
            <circle class="closed" cx={s.sx(st.x0)} cy={s.sy(st.hi)} r="3.5" />
          {/if}
        {/each}
      {:else}
        <polyline class="cdf" points={cdfCurve(s)} />
      {/if}
      {#if interval}
        <line class="href pink" x1={s.box.left} x2={s.sx(a)} y1={s.sy(Fa)} y2={s.sy(Fa)} />
        <line class="vref pink" x1={s.sx(a)} x2={s.sx(a)} y1={s.sy(Fa)} y2={s.box.bottom} />
      {/if}
      <line class="href blue" x1={s.box.left} x2={s.sx(b)} y1={s.sy(Fb)} y2={s.sy(Fb)} />
      <line class="vref blue" x1={s.sx(b)} x2={s.sx(b)} y1={s.sy(Fb)} y2={s.box.bottom} />
      <line class="bracket" data-testid="pc-bracket" x1={s.box.left + 6} x2={s.box.left + 6} y1={s.sy(interval ? Fa : 0)} y2={s.sy(Fb)} />
      <rect class="grab" data-testid="pc-bottom" x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top}
        onpointerdown={(e) => down(e, s)} onpointermove={(e) => move(e, s)} onpointerup={up} onpointercancel={up} />
      {#if interval}
        <g class="dot pinkdot" role="slider" tabindex="0" data-testid="pc-dot-a" aria-label="Interval start a"
          aria-valuemin={D.hr[0]} aria-valuemax={b} aria-valuenow={a} aria-valuetext={`a = ${fmt(a, 2)}, F(a) = ${pf(Fa)}`}
          onkeydown={(e) => keys(e, 'a')}>
          <circle class="ring" cx={s.sx(a)} cy={s.sy(Fa)} r="13" />
          <circle class="face" cx={s.sx(a)} cy={s.sy(Fa)} r="9" />
          <text x={s.sx(a)} y={s.sy(Fa) + 4} text-anchor="middle">a</text>
        </g>
      {/if}
      <g class="dot bluedot" role="slider" tabindex="0" data-testid="pc-dot-b" aria-label={interval ? 'Interval end b' : 'Threshold x'}
        aria-valuemin={interval ? a : D.hr[0]} aria-valuemax={D.hr[1]} aria-valuenow={b} aria-valuetext={`${interval ? 'b' : 'x'} = ${fmt(b, 2)}, F = ${pf(Fb)}`}
        onkeydown={(e) => keys(e, 'b')}>
        <circle class="ring" cx={s.sx(b)} cy={s.sy(Fb)} r="13" />
        <circle class="face" cx={s.sx(b)} cy={s.sy(Fb)} r="9" />
        <text x={s.sx(b)} y={s.sy(Fb) + 4} text-anchor="middle">{interval ? 'b' : 'x'}</text>
      </g>
    {/snippet}
  </Plot>
  <p class="legend">
    <span class="c-value">Bottom: the CDF F(x) = P(X ≤ x). The dot sits at height F(x); the thick blue segment on the left edge is the probability, read on the vertical axis.</span>
    {#if disc}<span> Closed dots belong to the curve; open dots are the value just before the jump.</span>{/if}
  </p>

  <div class="widget-controls two">
    {#if interval}
      <Slider label="Start a" value={a} min={D.hr[0]} max={b} step={D.step} digits={2} oninput={(v) => (a = roundTo(v))} />
      <Slider label="End b" value={b} min={a} max={D.hr[1]} step={D.step} digits={2} oninput={(v) => (b = roundTo(v))} />
    {:else}
      <Slider label="Threshold x" value={b} min={D.hr[0]} max={D.hr[1]} step={D.step} digits={2} oninput={(v) => (b = roundTo(v))} />
    {/if}
  </div>

  <div class="readouts two" data-testid="pc-readouts">
    {#if interval}
      <div class="c-second" data-testid="pc-a">a = <b>{fmt(a, 2)}</b></div>
      <div class="c-value" data-testid="pc-x">b = <b>{fmt(b, 2)}</b></div>
      <div class="c-second" data-testid="pc-Fa">F(a) = <b>{disc ? `${frac(cntLE(a))} = ` : ''}{pf(Fa)}</b></div>
      <div class="c-value" data-testid="pc-Fb">F(b) = <b>{disc ? `${frac(cntLE(b))} = ` : ''}{pf(Fb)}</b></div>
      <div class="full" data-testid="pc-P">P(a &lt; X ≤ b) = F(b) − F(a) = <b>{disc ? `${frac(countedSum)} = ` : ''}{pf(prob)}</b></div>
    {:else}
      <div class="c-value" data-testid="pc-x">x = <b>{fmt(b, 2)}</b></div>
      {#if disc}
        <div data-testid="pc-px">P(X = x) = <b>{onValue ? `${frac(D.counts![D.vals!.findIndex((v) => Math.abs(v - b) < EPS)])} = ${pf(pmfAtB)}` : '0'}</b></div>
      {:else}
        <div data-testid="pc-px">P(X = x) = <b>0</b></div>
        <div data-testid="pc-dens">density p(x) = <b>{g(densB, 4)}</b></div>
      {/if}
      <div class="c-value" data-testid="pc-P">P(X ≤ x) = F(x) = <b>{disc ? `${frac(countedSum)} = ` : ''}{pf(prob)}</b></div>
      <div data-testid="pc-tail">P(X &gt; x) = 1 − F(x) = <b>{pf(1 - prob)}</b></div>
    {/if}
    {#if disc}
      <div class="full" data-testid="pc-count">values counted: <b>{counted.length ? counted.join(', ') : 'none'}</b></div>
    {/if}
  </div>
  <p class={`status ${state === 'jump' ? 'good' : ''}`} data-testid="pc-status" data-state={state} aria-live="polite">{status}</p>
  <p class="widget-hint">{hint}</p>
</div>

<style>
  .pc-presets .active, .pc-modes .active { border-color: var(--accent); background: var(--accent-soft); }
  .pc-presets { margin-top: 0; }
  .pc-desc { margin-bottom: 0.4rem; }
  .bar { fill: var(--c-neutral); fill-opacity: 0.22; stroke: var(--c-neutral); stroke-width: 1.25; }
  .bar.sel { fill: var(--c-value); fill-opacity: 0.6; stroke: var(--c-value); }
  .area { fill: var(--c-value); fill-opacity: 0.35; stroke: none; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .cdf { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .step { stroke: var(--text); stroke-width: 2.5; }
  .jump { stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 2 3; }
  .closed { fill: var(--text); stroke: var(--bg-elev); stroke-width: 1; }
  .open { fill: var(--bg-elev); stroke: var(--text); stroke-width: 1.75; }
  .ref.one { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 2 4; }
  .vline { stroke-width: 1.5; stroke-dasharray: 5 4; }
  .vline.blue, .vref.blue, .href.blue { stroke: var(--c-value); }
  .vline.pink, .vref.pink, .href.pink { stroke: var(--c-second); }
  .vref, .href { stroke-width: 1.5; stroke-dasharray: 3 4; }
  .mark.blue { fill: var(--c-value); }
  .mark.pink { fill: var(--c-second); }
  .bracket { stroke: var(--c-value); stroke-width: 6; stroke-opacity: 0.8; }
  .grab { fill: transparent; cursor: pointer; }
  .dot { pointer-events: none; outline: none; }
  .dot .face { stroke: var(--bg-elev); stroke-width: 2.5; }
  .bluedot .face { fill: var(--c-value); }
  .pinkdot .face { fill: var(--c-second); }
  .dot text { fill: #fff; font-size: 12px; font-weight: 700; font-style: italic; font-family: var(--font-sans); }
  .dot .ring { fill: none; stroke: transparent; stroke-width: 3; }
  .dot:focus-visible .ring { stroke: var(--text); }
  .legend { font-size: 0.85rem; margin: 0.3rem 0.25rem 0.6rem; color: var(--text-muted); }
  .readouts div { overflow-wrap: anywhere; }
</style>
