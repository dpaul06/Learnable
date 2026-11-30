<script lang="ts" module>
  // cos and sin of an angle in degrees; exact 0 and ±1 at multiples of 90° so the matrices look clean
  export function trig(deg: number): [number, number] {
    const k = ((deg % 360) + 360) % 360;
    if (k % 90 === 0) return [[1, 0], [0, 1], [-1, 0], [0, -1]][k / 90] as [number, number];
    const r = (k * Math.PI) / 180;
    return [Math.cos(r), Math.sin(r)];
  }
</script>

<script lang="ts">
  // P1.B10: rotations and reflections are orthogonal matrices Q (Q^T Q = I). They keep lengths, angles and dot products.
  // A second mode takes any 2x2 matrix A for contrast: the circle becomes an ellipse and lengths change.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  let mode = $state<'orth' | 'general'>('orth');
  let angle = $state(30);
  let reflect = $state(false);
  // general matrix [[ga, gb], [gc, gd]]; start: a stretch that is not orthogonal
  let ga = $state(1.2);
  let gb = $state(0.5);
  let gc = $state(-0.3);
  let gd = $state(0.8);
  let ux = $state(3);
  let uy = $state(1);
  let vx = $state(1);
  let vy = $state(2);
  let snapOn = $state(true);

  const PMAX = 3;
  const EMAX = 2;

  const M = $derived.by(() => {
    if (mode === 'general') return { a: ga, b: gb, c: gc, d: gd };
    const [c, s] = trig(angle);
    return reflect ? { a: c, b: s, c: s, d: -c } : { a: c, b: -s, c: s, d: c };
  });
  const nm = $derived(mode === 'orth' ? 'Q' : 'A');

  // M^T M = [[p, q], [q, r]]: its entries are the dot products of the columns of M.
  const p = $derived(M.a * M.a + M.c * M.c);
  const q = $derived(M.a * M.b + M.c * M.d);
  const r = $derived(M.b * M.b + M.d * M.d);
  const det = $derived(M.a * M.d - M.b * M.c);
  const dev = $derived(Math.max(Math.abs(p - 1), Math.abs(q), Math.abs(r - 1)));
  const orthogonal = $derived(dev <= 1e-9);
  const zeroMatrix = $derived(p + r < 1e-12);
  // longest and shortest stretch (square roots of the eigenvalues of M^T M)
  const sig = $derived.by(() => {
    const t = (p + r) / 2;
    const disc = Math.sqrt(((p - r) / 2) ** 2 + q * q);
    return { hi: Math.sqrt(t + disc), lo: Math.sqrt(Math.max(0, t - disc)) };
  });
  const squashed = $derived(!zeroMatrix && sig.lo <= 1e-9 * sig.hi);
  const scaledOrth = $derived(!orthogonal && !zeroMatrix && Math.abs(q) <= 1e-9 * (p + r) && Math.abs(p - r) <= 1e-9 * (p + r));

  const T = (pt: V): V => ({ x: M.a * pt.x + M.b * pt.y, y: M.c * pt.x + M.d * pt.y });
  const U = $derived<V>({ x: ux, y: uy });
  const W = $derived<V>({ x: vx, y: vy });
  const MU = $derived(T(U));
  const MW = $derived(T(W));
  const len = (v: V) => Math.hypot(v.x, v.y);
  const dot = (a: V, b: V) => a.x * b.x + a.y * b.y;
  const angDeg = (a: V, b: V) => {
    const la = len(a);
    const lb = len(b);
    if (la < 1e-9 || lb < 1e-9) return null;
    return (Math.acos(clamp(dot(a, b) / (la * lb), -1, 1)) * 180) / Math.PI;
  };

  const F: V[] = [
    { x: 0.15, y: 0 }, { x: 0.35, y: 0 }, { x: 0.35, y: 0.4 }, { x: 0.65, y: 0.4 }, { x: 0.65, y: 0.55 },
    { x: 0.35, y: 0.55 }, { x: 0.35, y: 0.8 }, { x: 0.8, y: 0.8 }, { x: 0.8, y: 1 }, { x: 0.15, y: 1 },
  ];
  const NSEG = 72;
  const ru = $derived(len(U));
  const circle = $derived(Array.from({ length: NSEG }, (_, i) => ({ x: ru * Math.cos((2 * Math.PI * i) / NSEG), y: ru * Math.sin((2 * Math.PI * i) / NSEG) })));

  const STEPS = [2.5, 3.5, 5, 7, 9, 13, 18];
  const R = $derived.by(() => {
    const pts: V[] = [U, W, MU, MW, ...F.map(T), { x: ru * Math.hypot(M.a, M.b), y: ru * Math.hypot(M.c, M.d) }, { x: ru, y: ru }];
    const m = Math.max(...pts.flatMap((v) => [Math.abs(v.x), Math.abs(v.y)]), 1);
    return STEPS.find((L) => m + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  });

  const g = (v: number) => fmt(Math.abs(v) < 5e-10 ? 0 : v, 3);
  const pair = (pt: V) => `(${g(pt.x)}, ${g(pt.y)})`;
  // 3 decimals, but never a rounded 0 or 1 for a number that is not exactly 0 or 1
  const f3 = (x: number) => (x !== 0 && fmt(x, 3) === '0' ? x.toExponential(1) : x !== 1 && fmt(x, 3) === '1' ? String(+x.toPrecision(7)) : fmt(x, 3));
  const deg = (v: number | null) => (v === null ? 'undefined' : `${fmt(v, 2)}°`);
  const mtm = $derived([p, q, q, r]);

  const status = $derived.by(() => {
    if (mode === 'orth') {
      if (reflect)
        return `Reflection in the line at ${fmt(angle / 2, 1)}° (half of ${angle}°). The F comes out mirrored (det = −1). Points on the mirror line stay put. Lengths and the angle between u and v do not change.`;
      if (angle % 360 === 0) return `A turn of ${angle}° leaves everything where it is: Q = I (det = 1). Q still satisfies QᵀQ = I.`;
      if (angle % 360 === 180) return 'A half turn: Q = −I. Every vector is sent to its opposite (det = 1, not a flip). Lengths and angles do not change.';
      return `Rotation by ${angle}° (det = 1): the F is turned, not mirrored. Lengths and the angle between u and v do not change.`;
    }
    if (zeroMatrix) return 'Not orthogonal. This matrix sends every vector to (0, 0).';
    if (orthogonal)
      return `Orthogonal: AᵀA = I, so the circle stays a circle and lengths and angles do not change. det = ${det > 0 ? '+1: a rotation' : '−1: a reflection'}.`;
    if (squashed) return 'Not orthogonal. A squashes the whole plane onto a line (det = 0): the circle collapses and lengths shrink to 0 in one direction.';
    if (scaledOrth) {
      const k = Math.sqrt(p);
      if (Math.abs(k - 1) < 0.05)
        return `Almost orthogonal, but not exactly: the columns are perpendicular, yet each has length ${f3(k)} instead of 1. Every length is multiplied by ${f3(k)}, so lengths drift a little. Angles are kept.`;
      return `Not orthogonal, although the columns are perpendicular: each column has length ${f3(k)}, not 1. Every length is multiplied by ${f3(k)}, and angles are kept.`;
    }
    const lens = sig.hi - sig.lo < 5e-4 ? `by about ${f3(sig.hi)}` : `by factors between ${f3(sig.lo)} and ${f3(sig.hi)}`;
    if (Math.max(Math.abs(sig.hi - 1), Math.abs(sig.lo - 1)) < 0.05)
      return `Almost orthogonal, but not exactly (AᵀA differs from I by up to ${f3(dev)}). Lengths are multiplied ${lens}, so they drift a little. The circle is a very slightly squashed ellipse.`;
    return `Not orthogonal: AᵀA is not I. Lengths are multiplied ${lens}, and the circle becomes an ellipse. The angle between u and v changes too, unless the matrix only scales and turns.`;
  });
  const statusClass = $derived(mode === 'orth' || orthogonal ? 'good' : zeroMatrix || squashed ? 'bad' : 'warn');

  const place = (which: 'u' | 'v', x: number, y: number) => {
    const st = snapOn ? 0.25 : 0.01;
    const nx = clamp(snap(x, st), -PMAX, PMAX);
    const ny = clamp(snap(y, st), -PMAX, PMAX);
    if (which === 'u') [ux, uy] = [nx, ny];
    else [vx, vy] = [nx, ny];
  };
  function keyMove(which: 'u' | 'v') {
    return (e: KeyboardEvent) => {
      const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
      const m = moves[e.key];
      if (!m) return;
      e.preventDefault();
      const step = snapOn ? 0.25 : 0.05;
      const cx = which === 'u' ? ux : vx;
      const cy = which === 'u' ? uy : vy;
      const gr = (t: number) => (snapOn ? Math.round(t / step) * step : t);
      const nx = clamp(+gr(cx + m[0] * step).toFixed(3), -PMAX, PMAX);
      const ny = clamp(+gr(cy + m[1] * step).toFixed(3), -PMAX, PMAX);
      if (which === 'u') [ux, uy] = [nx, ny];
      else [vx, vy] = [nx, ny];
    };
  }

  const presets: Record<string, [number, number, number, number]> = {
    stretch: [2, 0, 0, 0.5],
    shear: [1, 1, 0, 1],
    perp: [1, -1, 1, 1],
    rounded: [0.87, -0.5, 0.5, 0.87],
  };
  function general(k: string) {
    mode = 'general';
    [ga, gb, gc, gd] = presets[k];
  }
  function copyQ() {
    const c = { ...M };
    mode = 'general';
    // keep entries within the sliders' range and round to the slider's step
    [ga, gb, gc, gd] = [c.a, c.b, c.c, c.d].map((x) => clamp(+x.toFixed(2), -EMAX, EMAX)) as [number, number, number, number];
  }
  function orthPreset(a: number) {
    mode = 'orth';
    angle = a;
  }

  // arc between two vectors (pixel space), the short way round
  const arcPath = (o: V, a: V, b: V, rad: number) => {
    const a1 = Math.atan2(a.y - o.y, a.x - o.x);
    const a2 = Math.atan2(b.y - o.y, b.x - o.x);
    let d = a2 - a1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d <= -Math.PI) d += 2 * Math.PI;
    if (Math.abs(d) < 0.02) return '';
    return `M ${o.x + rad * Math.cos(a1)} ${o.y + rad * Math.sin(a1)} A ${rad} ${rad} 0 0 ${d > 0 ? 1 : 0} ${o.x + rad * Math.cos(a2)} ${o.y + rad * Math.sin(a2)}`;
  };
</script>

<div class="ow-widget widget">
  <p class="widget-title">Rotation and reflection keep lengths and angles</p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The ${mode === 'orth' ? (reflect ? 'reflection' : 'rotation') : 'general matrix'} with first row ${g(M.a)}, ${g(M.b)} and second row ${g(M.c)}, ${g(M.d)} applied to the vectors u = ${pair(U)} and v = ${pair(W)}. They land at ${pair(MU)} and ${pair(MW)}. Length of u: ${g(len(U))} before, ${g(len(MU))} after.`}>
      {#snippet children(s2)}
        {@const Pp = (v: V) => ({ x: s2.sx(v.x), y: s2.sy(v.y) })}
        {@const poly = (pts: V[], f: (v: V) => V) => pts.map((pt) => `${Pp(f(pt)).x},${Pp(f(pt)).y}`).join(' ')}
        {@const o = Pp({ x: 0, y: 0 })}
        {@const u0 = Pp(U)}
        {@const v0 = Pp(W)}
        {@const u1 = Pp(MU)}
        {@const v1 = Pp(MW)}

        <polygon points={poly(circle, (v) => v)} class="circ-orig" />
        <polygon points={poly(F, (v) => v)} class="f-orig" />
        <polygon points={poly(circle, T)} class="circ" data-testid="ow-circle" />
        <polygon points={poly(F, T)} class="f" data-testid="ow-f" />
        <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text)" />

        <!-- the angle between the two vectors: before (dashed) and after (solid) -->
        {#if arcPath(o, u0, v0, 30)}<path d={arcPath(o, u0, v0, 30)} class="arc-orig" />{/if}
        {#if len(MU) > 1e-9 && len(MW) > 1e-9 && arcPath(o, u1, v1, 38)}<path d={arcPath(o, u1, v1, 38)} class="arc" data-testid="ow-arc" />{/if}

        <!-- inputs: dashed; outputs: solid -->
        {@const gu0 = arrowGeometry(o.x, o.y, u0.x, u0.y, 10)}
        {@const gv0 = arrowGeometry(o.x, o.y, v0.x, v0.y, 10)}
        {@const gu1 = arrowGeometry(o.x, o.y, u1.x, u1.y, 12)}
        {@const gv1 = arrowGeometry(o.x, o.y, v1.x, v1.y, 12)}
        <line x1={gu0.shaft.x1} y1={gu0.shaft.y1} x2={gu0.shaft.x2} y2={gu0.shaft.y2} class="in u" />
        <line x1={gv0.shaft.x1} y1={gv0.shaft.y1} x2={gv0.shaft.x2} y2={gv0.shaft.y2} class="in v" />
        <line x1={gu1.shaft.x1} y1={gu1.shaft.y1} x2={gu1.shaft.x2} y2={gu1.shaft.y2} class="out u" data-testid="ow-out-u" />
        <polygon points={gu1.head} class="head u" />
        <line x1={gv1.shaft.x1} y1={gv1.shaft.y1} x2={gv1.shaft.x2} y2={gv1.shaft.y2} class="out v" data-testid="ow-out-v" />
        <polygon points={gv1.head} class="head v" />

        <g class="handle" tabindex="0" role="button" data-testid="ow-handle-u"
          aria-label={`The vector u, now at (${fmt(ux, 3)}, ${fmt(uy, 3)}). Drag, or use the arrow keys.`}
          onkeydown={keyMove('u')}
          {@attach draggable(() => s2, (x, y) => place('u', x, y))}>
          <circle cx={u0.x} cy={u0.y} r="22" fill="transparent" />
          <circle class="ring u" cx={u0.x} cy={u0.y} r="9" />
        </g>
        <g class="handle" tabindex="0" role="button" data-testid="ow-handle-v"
          aria-label={`The vector v, now at (${fmt(vx, 3)}, ${fmt(vy, 3)}). Drag, or use the arrow keys.`}
          onkeydown={keyMove('v')}
          {@attach draggable(() => s2, (x, y) => place('v', x, y))}>
          <circle cx={v0.x} cy={v0.y} r="22" fill="transparent" />
          <circle class="ring v" cx={v0.x} cy={v0.y} r="9" />
        </g>

        {@const marks = [o, u0, v0, u1, v1].map((pt) => ({ l: pt.x - 12, r: pt.x + 12, t: pt.y - 12, b: pt.y + 12 }))}
        {@const items = [
          { text: 'u', x: u0.x, y: u0.y, ang: -Math.PI / 4, size: 17 },
          { text: 'v', x: v0.x, y: v0.y, ang: -Math.PI / 4, size: 17 },
          { text: `${nm}u`, x: u1.x, y: u1.y, ang: Math.PI / 4, size: 17 },
          { text: `${nm}v`, x: v1.x, y: v1.y, ang: Math.PI / 4, size: 17 },
        ]}
        <!-- every text label is drawn last, on top of all shapes -->
        {#each placeLabels(items, s2, [...tickRects(s2, [-R, R], [-R, R]), ...marks]) as l, i (i)}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class="lbl" x={l.x} y={l.y} text-anchor="middle" fill={l.text.endsWith('v') ? 'var(--c-second)' : 'var(--c-value)'} data-testid={`ow-label-${l.text}`}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="widget-row" role="group" aria-label="Which matrix">
    <button class="btn btn-small" type="button" data-testid="ow-mode-orth" aria-pressed={mode === 'orth'} class:btn-primary={mode === 'orth'} onclick={() => (mode = 'orth')}>Rotation or reflection</button>
    <button class="btn btn-small" type="button" data-testid="ow-mode-general" aria-pressed={mode === 'general'} class:btn-primary={mode === 'general'} onclick={() => (mode = 'general')}>Any matrix (for contrast)</button>
  </div>

  {#if mode === 'orth'}
    <div class="ctl">
      <Slider label="Angle θ" bind:value={angle} min={0} max={360} step={1} format={(v) => `${v}°`} />
      <div class="widget-row">
        <label class="chk"><input type="checkbox" data-testid="ow-reflect" bind:checked={reflect} /> Reflect (flip the y-axis first)</label>
      </div>
      <div class="widget-row">
        <button class="btn btn-small" type="button" data-testid="ow-p0" onclick={() => orthPreset(0)}>0°</button>
        <button class="btn btn-small" type="button" data-testid="ow-p30" onclick={() => orthPreset(30)}>30°</button>
        <button class="btn btn-small" type="button" data-testid="ow-p90" onclick={() => orthPreset(90)}>90°</button>
        <button class="btn btn-small" type="button" data-testid="ow-p180" onclick={() => orthPreset(180)}>180°</button>
        <button class="btn btn-small" type="button" data-testid="ow-p360" onclick={() => orthPreset(360)}>360°</button>
      </div>
    </div>
  {:else}
    <div class="sliders">
      <Slider label="A₁₁" bind:value={ga} min={-EMAX} max={EMAX} step={0.01} digits={2} />
      <Slider label="A₁₂" bind:value={gb} min={-EMAX} max={EMAX} step={0.01} digits={2} />
      <Slider label="A₂₁" bind:value={gc} min={-EMAX} max={EMAX} step={0.01} digits={2} />
      <Slider label="A₂₂" bind:value={gd} min={-EMAX} max={EMAX} step={0.01} digits={2} />
    </div>
    <div class="widget-row">
      <button class="btn btn-small" type="button" data-testid="ow-g-stretch" onclick={() => general('stretch')}>Stretch</button>
      <button class="btn btn-small" type="button" data-testid="ow-g-shear" onclick={() => general('shear')}>Shear</button>
      <button class="btn btn-small" type="button" data-testid="ow-g-perp" onclick={() => general('perp')}>Perpendicular columns, length √2</button>
      <button class="btn btn-small" type="button" data-testid="ow-g-rounded" onclick={() => general('rounded')}>Rotation with rounded entries</button>
    </div>
  {/if}

  <p class="status {statusClass}" data-testid="ow-status" aria-live="polite">{status}</p>

  <div class="mats">
    <div class="mat" data-testid="ow-matrix" aria-label={`The matrix ${nm}`}>
      <span class="eq"><b>{nm}</b> =</span>
      <span class="brk"><span class="c-value">{g(M.a)}</span><span class="c-second">{g(M.b)}</span><span class="c-value">{g(M.c)}</span><span class="c-second">{g(M.d)}</span></span>
    </div>
    <div class="mat" data-testid="ow-transpose" aria-label={`The transpose of ${nm}`}>
      <span class="eq"><b>{nm}</b>ᵀ =</span>
      <span class="brk"><span class="c-value">{g(M.a)}</span><span class="c-value">{g(M.c)}</span><span class="c-second">{g(M.b)}</span><span class="c-second">{g(M.d)}</span></span>
    </div>
    <div class="mat" data-testid="ow-product" aria-label={`${nm} transpose times ${nm}`}>
      <span class="eq"><b>{nm}</b>ᵀ<b>{nm}</b> =</span>
      <span class="brk">{#each mtm as e, i (i)}<span>{g(e)}</span>{/each}</span>
    </div>
  </div>
  <p class="line" data-testid="ow-isI">{nm}ᵀ{nm} {orthogonal ? 'equals I (the identity): the columns are perpendicular and have length 1.' : 'is not I: the columns are not both perpendicular and of length 1.'} det {nm} = <strong>{g(det)}</strong></p>

  <div class="readouts">
    <div class="full" data-testid="ow-lengths">Lengths: ‖u‖ = <strong>{g(len(U))}</strong> → ‖{nm}u‖ = <strong>{g(len(MU))}</strong>; ‖v‖ = <strong>{g(len(W))}</strong> → ‖{nm}v‖ = <strong>{g(len(MW))}</strong></div>
    <div class="full" data-testid="ow-angle">Angle between the two vectors: <strong>{deg(angDeg(U, W))}</strong> before → <strong>{deg(angDeg(MU, MW))}</strong> after</div>
    <div class="full" data-testid="ow-dots">Dot product: u·v = <strong>{g(dot(U, W))}</strong> → {nm}u·{nm}v = <strong>{g(dot(MU, MW))}</strong></div>
  </div>

  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
    {#if mode === 'orth'}<button class="btn btn-small" type="button" data-testid="ow-copy" onclick={copyQ}>Copy Q into “any matrix”</button>{/if}
  </div>
  <p class="widget-hint">Dashed: the original vectors <span class="c-value">u</span> and <span class="c-second">v</span> (drag their rings), the circle through u and the “F”. Solid: where the matrix puts them. In “any matrix” mode the entries are limited to −2…2 and shown rounded to 3 decimals.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .circ-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 4 3; }
  .f-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.25; }
  .circ { fill: var(--c-value); fill-opacity: 0.1; stroke: var(--c-value); stroke-width: 2; stroke-linejoin: round; }
  .f { fill: var(--text); fill-opacity: 0.6; stroke: var(--text); stroke-width: 1; stroke-linejoin: round; }
  .in { stroke-width: 2; stroke-dasharray: 5 4; opacity: 0.75; }
  .out { stroke-width: 3; stroke-linecap: round; }
  .u { stroke: var(--c-value); }
  .v { stroke: var(--c-second); }
  .head.u { fill: var(--c-value); }
  .head.v { fill: var(--c-second); }
  .ring { fill: none; stroke-width: 2.5; }
  .ring.u { stroke: var(--c-value); }
  .ring.v { stroke: var(--c-second); }
  .arc-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 3 3; }
  .arc { fill: none; stroke: var(--text); stroke-width: 1.75; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; font-size: 14px; }
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  .ctl { margin-top: 0.4rem; }
  .mats { display: flex; flex-wrap: wrap; gap: 0.6rem 1.2rem; margin-top: 0.6rem; }
  .mat { display: flex; align-items: center; gap: 0.4rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(2.6rem, auto)); gap: 0.1rem 0.6rem; padding: 0.2rem 0.6rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
  .line { margin: 0.5rem 0 0; font-size: 0.92rem; }
  .c-value { color: var(--c-value); }
  .c-second { color: var(--c-second); }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
