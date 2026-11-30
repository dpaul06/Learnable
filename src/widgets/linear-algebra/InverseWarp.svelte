<script lang="ts" module>
  // true when a point is inside the square view [-R, R] x [-R, R]
  const inBoxR = (p: { x: number; y: number }, R: number) => Math.abs(p.x) <= R && Math.abs(p.y) <= R;
</script>

<script lang="ts">
  // P1.B9: apply a matrix A to the plane, then undo it with A^-1. One slider runs from "original" (0)
  // through "after A" (1) to "after A, then A^-1" (2). If A squashes the plane (det = 0) the way back does
  // not exist: the widget shows two different points that land on the same point instead.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  // The matrix is [[a, b], [c, d]]: column 1 is (a, c), column 2 is (b, d). Start: the matrix of the lesson.
  let a = $state(2);
  let b = $state(-1);
  let c = $state(1);
  let d = $state(2);
  let s = $state(0); // 0 original, 1 after A, 2 after A and then A^-1
  let px = $state(1);
  let py = $state(1);
  let snapOn = $state(true);

  const ELIM = 4; // matrix entries stay within -4..4
  const PMAX = 3; // the test point stays within -3..3

  // Scale-aware test for "exactly singular" (same rule as the determinant widget of P1.B8).
  const n2 = $derived(a * a + b * b + c * c + d * d);
  const detRaw = $derived(a * d - b * c);
  const squashed = $derived(Math.abs(detRaw) <= 1e-9 * n2);
  const zeroMatrix = $derived(n2 < 1e-12);
  const det = $derived(squashed ? 0 : detRaw);

  // The inverse (only when it exists), and the condition number: largest stretch divided by smallest stretch.
  const inv = $derived(squashed ? null : { a: d / det, b: -b / det, c: -c / det, d: a / det });
  const cond = $derived.by(() => {
    if (squashed) return Infinity;
    const disc = Math.sqrt(Math.max(0, n2 * n2 - 4 * det * det));
    const s1sq = (n2 + disc) / 2; // largest squared stretch
    return s1sq / Math.abs(det);
  });
  const illConditioned = $derived(!squashed && cond > 100);

  // The slider cannot go past "after A" when there is no way back.
  $effect(() => {
    if (squashed && s > 1) s = 1;
  });
  const sEff = $derived(squashed ? Math.min(s, 1) : s);

  // The map that is drawn: I -> A for the first half, A -> I for the second half. The second half is exactly
  // "A^-1 applied gradually to the warped picture", because (1-u)A + uI is where A^-1 A = I ends.
  const M = $derived.by(() => {
    if (sEff <= 1) {
      const u = sEff;
      return { a: 1 + u * (a - 1), b: u * b, c: u * c, d: 1 + u * (d - 1) };
    }
    const u = sEff - 1;
    return { a: (1 - u) * a + u, b: (1 - u) * b, c: (1 - u) * c, d: (1 - u) * d + u };
  });
  const T = (p: V): V => ({ x: M.a * p.x + M.b * p.y, y: M.c * p.x + M.d * p.y });
  const TA = (p: V): V => ({ x: a * p.x + b * p.y, y: c * p.x + d * p.y });

  const P = $derived<V>({ x: px, y: py });
  const AP = $derived(TA(P));
  const backP = $derived<V | null>(inv ? { x: inv.a * AP.x + inv.b * AP.y, y: inv.c * AP.x + inv.d * AP.y } : null);

  // A null vector (A n = 0, length 1) when A squashes: perpendicular to a non-zero row.
  const nullDir = $derived.by<V>(() => {
    if (!squashed || zeroMatrix) return { x: 1, y: 0 };
    const r1 = Math.hypot(a, b);
    const r2 = Math.hypot(c, d);
    const [rx, ry] = r1 >= r2 ? [a, b] : [c, d];
    const l = Math.hypot(rx, ry);
    return { x: -ry / l, y: rx / l };
  });
  // Where the second test point q starts: a different point that A sends to the same place as p.
  const Q = $derived<V>({ x: px + 1.5 * nullDir.x, y: py + 1.5 * nullDir.y });
  const showQ = $derived(squashed);

  // Zoom out in steps, only as far as needed to keep the interesting points inside.
  const STEPS = [2.5, 3.5, 5, 7, 9];
  const R = $derived.by(() => {
    const corners = [{ x: 1, y: 1 }, { x: 1, y: 0 }, { x: 0, y: 1 }].map(TA);
    const pts: V[] = [...corners, P, AP];
    if (showQ) pts.push(Q);
    const m = Math.max(...pts.flatMap((v) => [Math.abs(v.x), Math.abs(v.y)]), 1);
    return STEPS.find((L) => m + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  });

  const g = (v: number) => (v === 0 ? '0' : String(+v.toPrecision(4)).replace('-', '−'));
  const pair = (p: V) => `(${fmt(p.x, 3)}, ${fmt(p.y, 3)})`;
  // matrix product of the inverse and A, for the "check" line (rounded for display)
  const prod = $derived(inv ? { a: inv.a * a + inv.b * c, b: inv.a * b + inv.b * d, c: inv.c * a + inv.d * c, d: inv.c * b + inv.d * d } : null);
  const z = (v: number) => (Math.abs(v) < 5e-10 ? 0 : v);

  const status = $derived.by(() => {
    if (zeroMatrix)
      return 'No inverse (det = 0). This matrix sends every point to (0, 0), so p and q land on the same point and nothing about where they started survives. The slider stops at “after A”.';
    if (squashed)
      return `No inverse (det = 0). A squashes the whole plane onto a line. The two different points p and q both land on ${pair(AP)}. An inverse would have to send that one point back to both p and q, and a map cannot do that. The slider stops at “after A”.`;
    const warn = illConditioned
      ? ` The inverse exists, but the condition number is ${fmt(cond, 3)}: the plane was nearly squashed, so undoing it magnifies tiny errors by up to that factor.`
      : '';
    const flip = det < 0 ? ' A flipped the plane over (det is negative), so A⁻¹ flips it back.' : '';
    if (sEff === 0) return `Original position. Slide right to apply A.${warn}`;
    if (sEff < 1) return `Applying A: the grid and the F are being warped.${warn}`;
    if (sEff === 1) return `After A: p = ${pair(P)} has landed at A p = ${pair(AP)}.${flip} Slide on to apply A⁻¹.${warn}`;
    if (sEff < 2) return `Undoing: A⁻¹ is carrying the warped picture back.${warn}`;
    return `Back where we started: A⁻¹(A p) = ${pair(backP!)} = p, and every grid line and the F are exactly where they began.${warn}`;
  });

  const stepText = (v: number) => (v === 0 ? 'original' : v === 1 ? 'after A' : v === 2 ? 'undone' : v < 1 ? `A: ${Math.round(v * 100)}%` : `A⁻¹: ${Math.round((v - 1) * 100)}%`);

  const c30 = Math.cos(Math.PI / 6);
  const s30 = Math.sin(Math.PI / 6);
  const presets: Record<string, [number, number, number, number]> = {
    lesson: [2, -1, 1, 2],
    rotate: [c30, -s30, s30, c30],
    stretch: [2, 0, 0, 0.5],
    shear: [1, 1, 0, 1],
    reflect: [-1, 0, 0, 1],
    squash: [1, 2, 2, 4],
    project: [0.5, 0.5, 0.5, 0.5],
    near: [1, 1, 1, 1.02],
  };
  function preset(k: string) {
    [a, b, c, d] = presets[k];
  }

  const placeP = (x: number, y: number) => {
    const st = snapOn ? 0.25 : 0.01;
    px = clamp(snap(x, st), -PMAX, PMAX);
    py = clamp(snap(y, st), -PMAX, PMAX);
  };
  function keyMove(e: KeyboardEvent) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const step = snapOn ? 0.25 : 0.05;
    const gr = (t: number) => (snapOn ? Math.round(t / step) * step : t);
    px = clamp(+gr(px + m[0] * step).toFixed(3), -PMAX, PMAX);
    py = clamp(+gr(py + m[1] * step).toFixed(3), -PMAX, PMAX);
  }

  const F: V[] = [
    { x: 0.15, y: 0 }, { x: 0.35, y: 0 }, { x: 0.35, y: 0.4 }, { x: 0.65, y: 0.4 }, { x: 0.65, y: 0.55 },
    { x: 0.35, y: 0.55 }, { x: 0.35, y: 0.8 }, { x: 0.8, y: 0.8 }, { x: 0.8, y: 1 }, { x: 0.15, y: 1 },
  ];
  const SQ: V[] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  const K = 16;
  const ks = Array.from({ length: 2 * K + 1 }, (_, i) => i - K);
</script>

<div class="iw-widget widget">
  <p class="widget-title">Warp the plane with A, then undo it with A⁻¹</p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The matrix with first row ${fmt(a, 3)}, ${fmt(b, 3)} and second row ${fmt(c, 3)}, ${fmt(d, 3)}. The picture is at step ${fmt(sEff, 2)} of 2: 0 is the original grid, 1 is after the matrix, 2 is after the matrix and its inverse. ${squashed ? 'The matrix has no inverse, so the picture cannot go past step 1.' : 'At step 2 the grid is back where it started.'}`}>
      {#snippet children(s2)}
        {@const Pp = (v: V) => ({ x: s2.sx(v.x), y: s2.sy(v.y) })}
        {@const poly = (pts: V[]) => pts.map((p) => `${Pp(T(p)).x},${Pp(T(p)).y}`).join(' ')}
        {@const raw = (pts: V[]) => pts.map((p) => `${Pp(p).x},${Pp(p).y}`).join(' ')}
        {@const o = Pp({ x: 0, y: 0 })}

        <!-- the original grid, faint -->
        <g class="orig">
          {#each [-8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8].filter((k) => Math.abs(k) < R) as k (k)}
            <line x1={s2.sx(k)} x2={s2.sx(k)} y1={s2.box.top} y2={s2.box.bottom} />
            <line y1={s2.sy(k)} y2={s2.sy(k)} x1={s2.box.left} x2={s2.box.right} />
          {/each}
        </g>
        <polygon points={raw(SQ)} class="sq-orig" />
        <polygon points={raw(F)} class="f-orig" />

        <!-- the warped grid lines -->
        <g class="warp" data-testid="iw-grid">
          {#each ks as k (k)}
            {@const v1 = Pp(T({ x: k, y: -K }))}
            {@const v2 = Pp(T({ x: k, y: K }))}
            {@const h1 = Pp(T({ x: -K, y: k }))}
            {@const h2 = Pp(T({ x: K, y: k }))}
            <line x1={v1.x} y1={v1.y} x2={v2.x} y2={v2.y} class:axis={k === 0} />
            <line x1={h1.x} y1={h1.y} x2={h2.x} y2={h2.y} class:axis={k === 0} />
          {/each}
        </g>

        <polygon points={poly(SQ)} class="para" data-testid="iw-para" />
        <polygon points={poly(F)} class="f" data-testid="iw-f" />
        <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text)" />

        <!-- test points: the hollow ring is where the point starts, the filled dot is where it is now -->
        {@const Tp = Pp(T(P))}
        {@const Tq = Pp(T(Q))}
        {@const p0 = Pp(P)}
        {@const q0 = Pp(Q)}
        {@const inBox = (pt: V) => pt.x >= s2.box.left + 3 && pt.x <= s2.box.right - 3 && pt.y >= s2.box.top + 3 && pt.y <= s2.box.bottom - 3}
        {#if showQ}
          <line class="link" x1={p0.x} y1={p0.y} x2={q0.x} y2={q0.y} />
          <circle class="ring q" cx={q0.x} cy={q0.y} r="7" data-testid="iw-q-start" />
          <circle class="dot q" cx={Tq.x} cy={Tq.y} r="5" data-testid="iw-q-now" />
        {/if}
        <circle class="ring" cx={p0.x} cy={p0.y} r="7" />
        <circle class="dot" cx={Tp.x} cy={Tp.y} r="5" data-testid="iw-p-now" />
        <g class="handle" tabindex="0" role="button" data-testid="iw-handle-p"
          aria-label={`The test point p, starting at (${fmt(px, 3)}, ${fmt(py, 3)}). Drag, or use the arrow keys.`}
          onkeydown={keyMove}
          {@attach draggable(() => s2, (x, y) => placeP(x, y))}>
          <circle cx={p0.x} cy={p0.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={p0.x} cy={p0.y} r="9" fill="none" stroke="var(--c-value)" stroke-width="2.5" />
        </g>

        {@const marks = [o, p0, Tp, ...(showQ ? [q0, Tq] : [])].map((p) => ({ l: p.x - 12, r: p.x + 12, t: p.y - 12, b: p.y + 12 }))}
        {@const items = [
          { text: 'p', x: p0.x, y: p0.y, ang: -Math.PI / 4, size: 17 },
          ...(showQ ? [{ text: 'q', x: q0.x, y: q0.y, ang: -Math.PI / 4, size: 17 }] : []),
          ...(sEff === 1 && inBox(Tp) ? [{ text: showQ ? 'Ap = Aq' : 'Ap', x: Tp.x, y: Tp.y, ang: Math.PI / 4, size: 17 }] : []),
        ]}
        <!-- every text label is drawn last, on top of all shapes -->
        {#each placeLabels(items, s2, [...tickRects(s2, [-R, R], [-R, R]), ...marks]) as l, i (i)}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class="lbl" x={l.x} y={l.y} text-anchor="middle" fill={l.text === 'q' ? 'var(--c-second)' : 'var(--c-value)'} data-testid={`iw-label-${l.text === 'p' ? 'p' : l.text === 'q' ? 'q' : 'ap'}`}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="steps">
    <Slider label="Step" bind:value={s} min={0} max={squashed ? 1 : 2} step={0.01} format={stepText} />
    <div class="widget-row">
      <button class="btn btn-small" type="button" data-testid="iw-orig" onclick={() => (s = 0)}>Original</button>
      <button class="btn btn-small" type="button" data-testid="iw-after" onclick={() => (s = 1)}>Apply A</button>
      <button class="btn btn-small" type="button" data-testid="iw-undo" disabled={squashed} onclick={() => (s = 2)}>Undo with A⁻¹</button>
    </div>
  </div>
  <p class="status" data-testid="iw-status" aria-live="polite">{status}</p>

  <div class="sliders">
    <Slider label="A₁₁" bind:value={a} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₁₂" bind:value={b} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₁" bind:value={c} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₂" bind:value={d} min={-ELIM} max={ELIM} step={0.01} digits={3} />
  </div>
  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="iw-lesson" onclick={() => preset('lesson')}>Lesson matrix</button>
    <button class="btn btn-small" type="button" data-testid="iw-rotate" onclick={() => preset('rotate')}>Rotate 30°</button>
    <button class="btn btn-small" type="button" data-testid="iw-stretch" onclick={() => preset('stretch')}>Stretch</button>
    <button class="btn btn-small" type="button" data-testid="iw-shear" onclick={() => preset('shear')}>Shear</button>
    <button class="btn btn-small" type="button" data-testid="iw-reflect" onclick={() => preset('reflect')}>Reflect</button>
    <button class="btn btn-small" type="button" data-testid="iw-squash" onclick={() => preset('squash')}>Squash</button>
    <button class="btn btn-small" type="button" data-testid="iw-project" onclick={() => preset('project')}>Projection</button>
    <button class="btn btn-small" type="button" data-testid="iw-near" onclick={() => preset('near')}>Nearly squashed</button>
  </div>

  <div class="readouts two">
    <div class="mat" data-testid="iw-matrix" aria-label="The matrix A">
      <span class="eq"><b>A</b> =</span>
      <span class="brk">
        <span class="c-value">{fmt(a, 3)}</span><span class="c-second">{fmt(b, 3)}</span>
        <span class="c-value">{fmt(c, 3)}</span><span class="c-second">{fmt(d, 3)}</span>
      </span>
    </div>
    <div class="mat" data-testid="iw-inverse" aria-label="The inverse of A">
      <span class="eq"><b>A</b>⁻¹ =</span>
      {#if inv}
        <span class="brk">
          <span>{fmt(inv.a, 3)}</span><span>{fmt(inv.b, 3)}</span>
          <span>{fmt(inv.c, 3)}</span><span>{fmt(inv.d, 3)}</span>
        </span>
      {:else}
        <span class="none">does not exist</span>
      {/if}
    </div>
    <div class="full" data-testid="iw-formula">
      {#if inv}
        det = A₁₁×A₂₂ − A₁₂×A₂₁ = <strong>{g(det)}</strong>, and A⁻¹ = (1/{g(det)}) × the matrix with {fmt(d, 3)}, {fmt(-b, 3)} on top and {fmt(-c, 3)}, {fmt(a, 3)} below.
      {:else}
        det = A₁₁×A₂₂ − A₁₂×A₂₁ = <strong>0</strong>, so 1/det would be a division by zero: no inverse.
      {/if}
    </div>
    <div class="full" data-testid="iw-check">
      {#if prod}
        Check: A⁻¹A = ({fmt(z(prod.a), 3)}, {fmt(z(prod.b), 3)}; {fmt(z(prod.c), 3)}, {fmt(z(prod.d), 3)}), the identity.
      {:else}
        Check: nothing to multiply, because A⁻¹ does not exist.
      {/if}
    </div>
    <div class="full" data-testid="iw-point">
      p = {pair(P)} → A p = {pair(AP)}{#if backP}{' '}→ A⁻¹(A p) = {pair(backP)}{:else}; also A q = {pair(TA(Q))} for q = {pair(Q)}{/if}
      {#if !inBoxR(AP, R)} (A p is outside the picture){/if}
    </div>
    <div class="full" data-testid="iw-cond">
      Condition number (largest stretch ÷ smallest stretch): <strong>{squashed ? '∞' : fmt(cond, 3)}</strong>
    </div>
  </div>

  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
  </div>
  <p class="widget-hint">Grey: the original grid, unit square and “F”. <span class="c-value">Blue</span>: where the slider has moved them. The ring is where the test point <span class="c-value">p</span> starts (drag it) and the filled dot is where it is now. When A squashes the plane, a second point <span class="c-second">q</span> appears that lands on the same spot. Entries are shown rounded to 3 decimals.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .orig line { stroke: var(--c-grid); stroke-width: 1; }
  .sq-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 4 3; }
  .f-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.25; }
  .warp line { stroke: var(--c-value); stroke-width: 1; opacity: 0.3; }
  .warp line.axis { stroke-width: 2; opacity: 0.6; }
  .para { fill: var(--c-value); fill-opacity: 0.18; stroke: var(--c-value); stroke-width: 2; stroke-linejoin: round; }
  .f { fill: var(--text); fill-opacity: 0.6; stroke: var(--text); stroke-width: 1; stroke-linejoin: round; }
  .ring { fill: none; stroke: var(--c-value); stroke-width: 2; stroke-dasharray: 3 2; }
  .ring.q { stroke: var(--c-second); }
  .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .dot.q { fill: var(--c-second); }
  .link { stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 5 4; opacity: 0.8; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; word-spacing: 0.25em; font-size: 14px; }
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  .steps { margin-top: 0.4rem; }
  .mat { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(3.2rem, auto)); gap: 0.1rem 0.9rem; padding: 0.2rem 0.7rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; }
  .none { font-weight: 700; color: var(--c-bad); }
  .c-value { color: var(--c-value); }
  .c-second { color: var(--c-second); }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  button:disabled { opacity: 0.45; cursor: not-allowed; }
</style>
