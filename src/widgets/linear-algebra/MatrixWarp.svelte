<script lang="ts">
  // P1.B5: a 2x2 matrix warps the plane. Edit the four entries (or drag the images of (1,0) and (0,1)),
  // and watch the grid, a unit square and an "F" move. A draggable x shows A x computed two ways.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  // The matrix is [[a, b], [c, d]]: column 1 is (a, c), column 2 is (b, d).
  let a = $state(1);
  let b = $state(0);
  let c = $state(0);
  let d = $state(1);
  let x = $state<V>({ x: 2, y: 1 });
  let snapOn = $state(true);
  let showCombo = $state(false);

  const ELIM = 4; // matrix entries stay within -4..4
  const XLIM = 4;

  const col1 = $derived<V>({ x: a, y: c });
  const col2 = $derived<V>({ x: b, y: d });
  const T = (p: V): V => ({ x: a * p.x + b * p.y, y: c * p.x + d * p.y });
  const Ax = $derived(T(x));
  const det = $derived(a * d - b * c);

  // The plot zooms out in steps, only as far as needed to keep the column tips, x, Ax and the warped
  // unit square (which contains the F) inside, with a margin of 0.5 for the labels.
  const STEPS = [2.5, 3.5, 5];
  const R = $derived.by(() => {
    const pts = [col1, col2, x, Ax, { x: a + b, y: c + d }];
    const m = Math.max(...pts.flatMap((v) => [Math.abs(v.x), Math.abs(v.y)]), 1);
    return STEPS.find((L) => m + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  });

  const n = (v: number) => (v < 0 ? `(${fmt(v, 3)})` : fmt(v, 3));
  const pair = (p: V) => `(${fmt(p.x, 3)}, ${fmt(p.y, 3)})`;

  const near = (u: number, v: number, tol = 0.012) => Math.abs(u - v) < tol;
  const status = $derived.by(() => {
    const zero = (u: number) => Math.abs(u) < 0.012;
    const n2 = a * a + b * b + c * c + d * d; // ‖col 1‖² + ‖col 2‖²: the scale of the matrix
    if (n2 < 1e-6) return 'All four entries are 0, so every point is sent to the origin. The whole plane is squashed to one point.';
    // a scale-aware test, so a small but invertible matrix (such as 0.1 times the identity) is not called squashed
    if (Math.abs(det) < 1e-3 * n2) return 'Squashed: det = 0, so the whole plane lands on one line through the origin (look at the thin grid). Different inputs now give the same output, so this cannot be undone.';
    if (near(a, 1) && near(b, 0) && near(c, 0) && near(d, 1)) return 'Identity: nothing moves. The columns are (1, 0) and (0, 1) themselves.';
    const len1 = Math.hypot(a, c);
    const len2 = Math.hypot(b, d);
    const perp = Math.abs(a * b + c * d);
    if (near(len1, 1, 0.01) && near(len2, 1, 0.01) && perp < 0.02) {
      if (det > 0) {
        const deg = Math.round((Math.atan2(c, a) * 180) / Math.PI * 10) / 10;
        return `Rotation by ${fmt(deg, 1)}°: the columns stay length 1 and perpendicular, so lengths and angles are kept and the F just turns.`;
      }
      return 'Reflection: the columns stay length 1 and perpendicular, but det is negative, so the F comes out as a mirror image.';
    }
    if (zero(b) && zero(c)) {
      const how = (k: number) => (Math.abs(k) > 1 ? 'stretches' : Math.abs(k) < 1 ? 'shrinks' : 'keeps the length of');
      if (a > 0 && d > 0) return `Scaling: scales x by ${fmt(a, 3)} (${how(a)} the x-axis) and y by ${fmt(d, 3)} (${how(d)} the y-axis).`;
      if (a < 0 && d < 0) return `Scaling with a half turn: both axes reverse (x is scaled by ${fmt(a, 3)}, y by ${fmt(d, 3)}), so the F is upside down but not mirrored.`;
      return 'Scaling with a flip: one negative diagonal entry turns that direction around and det is negative, so the F is mirrored.';
    }
    if (near(a, 1) && near(d, 1) && (zero(b) !== zero(c))) return 'Shear: one axis stays put and the other slides sideways. The square becomes a parallelogram and its area stays the same.';
    if (det < 0) return 'det is negative: the plane is flipped over, so the F comes out as a mirror image.';
    return 'A general linear map: grid lines stay straight, parallel and evenly spaced, and the origin stays where it is.';
  });

  const presets: Record<string, [number, number, number, number]> = {
    identity: [1, 0, 0, 1],
    scale: [2, 0, 0, 0.5],
    rotate: [0.866, -0.5, 0.5, 0.866],
    shear: [1, 1, 0, 1],
    reflect: [-1, 0, 0, 1],
    project: [0.5, 0.5, 0.5, 0.5],
  };
  function preset(k: string) {
    [a, b, c, d] = presets[k];
  }

  const placeCol = (which: 1 | 2, px: number, py: number) => {
    const s = snapOn ? 0.25 : 0.01;
    const vx = clamp(snap(px, s), -ELIM, ELIM);
    const vy = clamp(snap(py, s), -ELIM, ELIM);
    if (which === 1) { a = vx; c = vy; } else { b = vx; d = vy; }
  };
  const placeX = (px: number, py: number) => {
    const s = snapOn ? 0.5 : 0.01;
    x = { x: clamp(snap(px, s), -XLIM, XLIM), y: clamp(snap(py, s), -XLIM, XLIM) };
  };

  function keyMove(who: 'c1' | 'c2' | 'x', e: KeyboardEvent) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const step = who === 'x' ? (snapOn ? 0.5 : 0.1) : snapOn ? 0.25 : 0.05;
    const lim = who === 'x' ? XLIM : ELIM;
    const cur = who === 'x' ? x : who === 'c1' ? col1 : col2;
    const g = (t: number) => (snapOn ? Math.round(t / step) * step : t);
    const nx = clamp(+g(cur.x + m[0] * step).toFixed(3), -lim, lim);
    const ny = clamp(+g(cur.y + m[1] * step).toFixed(3), -lim, lim);
    if (who === 'x') x = { x: nx, y: ny };
    else if (who === 'c1') { a = nx; c = ny; }
    else { b = nx; d = ny; }
  }

  // The F lives inside the unit square so that its image is easy to read.
  const F: V[] = [
    { x: 0.15, y: 0 }, { x: 0.35, y: 0 }, { x: 0.35, y: 0.4 }, { x: 0.65, y: 0.4 }, { x: 0.65, y: 0.55 },
    { x: 0.35, y: 0.55 }, { x: 0.35, y: 0.8 }, { x: 0.8, y: 0.8 }, { x: 0.8, y: 1 }, { x: 0.15, y: 1 },
  ];
  const SQ: V[] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  const K = 16; // grid lines at every integer from -K to K
  const ks = Array.from({ length: 2 * K + 1 }, (_, i) => i - K);
</script>

<div class="widget mw-widget">
  <p class="widget-title">Edit the matrix and watch the plane move</p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The matrix with first row ${fmt(a, 3)}, ${fmt(b, 3)} and second row ${fmt(c, 3)}, ${fmt(d, 3)} sends (1, 0) to (${fmt(a, 3)}, ${fmt(c, 3)}) and (0, 1) to (${fmt(b, 3)}, ${fmt(d, 3)}). The point x = (${fmt(x.x)}, ${fmt(x.y)}) goes to (${fmt(Ax.x, 3)}, ${fmt(Ax.y, 3)}).`}>
      {#snippet children(s)}
        {@const P = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
        {@const poly = (pts: V[]) => pts.map((p) => `${P(T(p)).x},${P(T(p)).y}`).join(' ')}
        {@const raw = (pts: V[]) => pts.map((p) => `${P(p).x},${P(p).y}`).join(' ')}
        {@const o = P({ x: 0, y: 0 })}
        {@const C1 = P(col1)}
        {@const C2 = P(col2)}
        {@const X = P(x)}
        {@const AX = P(Ax)}
        {@const arrow = (p: V, q: V, head = 12) => arrowGeometry(p.x, p.y, q.x, q.y, head)}
        {@const dir = (p: V, q: V) => (Math.hypot(q.x - p.x, q.y - p.y) < 1 ? -Math.PI / 4 : Math.atan2(q.y - p.y, q.x - p.x))}

        <!-- the original grid, faint -->
        <g class="orig">
          {#each [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].filter((k) => Math.abs(k) < R) as k (k)}
            <line x1={s.sx(k)} x2={s.sx(k)} y1={s.box.top} y2={s.box.bottom} />
            <line y1={s.sy(k)} y2={s.sy(k)} x1={s.box.left} x2={s.box.right} />
          {/each}
        </g>
        <polygon points={raw(SQ)} class="sq-orig" />
        <polygon points={raw(F)} class="f-orig" />

        <!-- the warped grid: the image of every grid line -->
        <g class="warp" data-testid="mw-grid">
          {#each ks as k (k)}
            {@const v1 = P(T({ x: k, y: -K }))}
            {@const v2 = P(T({ x: k, y: K }))}
            {@const h1 = P(T({ x: -K, y: k }))}
            {@const h2 = P(T({ x: K, y: k }))}
            <line x1={v1.x} y1={v1.y} x2={v2.x} y2={v2.y} class:axis={k === 0} />
            <line x1={h1.x} y1={h1.y} x2={h2.x} y2={h2.y} class:axis={k === 0} />
          {/each}
        </g>

        <polygon points={poly(SQ)} class="sq" />
        <polygon points={poly(F)} class="f" data-testid="mw-f" />

        {#if showCombo}
          {@const part = P({ x: x.x * col1.x, y: x.x * col1.y })}
          {@const g1 = arrow(o, part, 10)}
          {@const g2 = arrow(part, AX, 10)}
          <line {...g1.shaft} class="combo" stroke="var(--c-value)" />
          <polygon points={g1.head} class="combo-head" fill="var(--c-value)" />
          <line {...g2.shaft} class="combo" stroke="var(--c-second)" />
          <polygon points={g2.head} class="combo-head" fill="var(--c-second)" />
        {/if}

        <!-- x (dashed) and A x (solid) -->
        {@const gx = arrow(o, X, 10)}
        {@const gax = arrow(o, AX, 13)}
        <line {...gx.shaft} class="xarrow" />
        <line {...gax.shaft} class="axarrow" />
        <polygon points={gax.head} fill="var(--text)" />
        <circle cx={AX.x} cy={AX.y} r="4.5" fill="var(--text)" />

        <!-- the columns: where (1, 0) and (0, 1) land -->
        {@const g1c = arrow(o, C1, 13)}
        {@const g2c = arrow(o, C2, 13)}
        <line {...g1c.shaft} class="col" stroke="var(--c-value)" />
        <polygon points={g1c.head} fill="var(--c-value)" />
        <line {...g2c.shaft} class="col" stroke="var(--c-second)" />
        <polygon points={g2c.head} fill="var(--c-second)" />
        <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text)" />


        {#each [['c1', C1, col1], ['c2', C2, col2], ['x', X, x]] as [name, pt, val] (name)}
          {@const who = name as 'c1' | 'c2' | 'x'}
          {@const p = pt as V}
          {@const v = val as V}
          <g class="handle" tabindex="0" role="button" data-testid={`mw-handle-${who}`}
            aria-label={who === 'x'
              ? `The input point x at (${fmt(v.x)}, ${fmt(v.y)}). Drag, or use the arrow keys.`
              : `Column ${who === 'c1' ? 1 : 2}: where ${who === 'c1' ? '(1, 0)' : '(0, 1)'} lands, at (${fmt(v.x, 3)}, ${fmt(v.y, 3)}). Drag, or use the arrow keys.`}
            onkeydown={(e) => keyMove(who, e)}
            {@attach draggable(() => s, (px, py) => { if (who === 'x') placeX(px, py); else placeCol(who === 'c1' ? 1 : 2, px, py); })}>
            <circle cx={p.x} cy={p.y} r="22" fill="transparent" />
            <circle class="handle-ring" cx={p.x} cy={p.y} r="8" fill="var(--bg-elev)"
              stroke={who === 'c1' ? 'var(--c-value)' : who === 'c2' ? 'var(--c-second)' : 'var(--text)'}
              stroke-width="2.5" stroke-dasharray={who === 'x' ? '3 2.5' : undefined} />
          </g>
        {/each}
        {@const onPlot = (p: V) => p.x > s.box.left + 14 && p.x < s.box.right - 14 && p.y > s.box.top + 14 && p.y < s.box.bottom - 14}
        {@const marks = [o, C1, C2, X, ...(onPlot(AX) ? [AX] : [])].map((p) => ({ l: p.x - 11, r: p.x + 11, t: p.y - 11, b: p.y + 11 }))}
        {@const sqPx = SQ.map((p) => P(T(p)))}
        {@const shapeBox = { l: Math.min(...sqPx.map((p) => p.x)), r: Math.max(...sqPx.map((p) => p.x)), t: Math.min(...sqPx.map((p) => p.y)), b: Math.max(...sqPx.map((p) => p.y)) }}
        <!-- every text label is drawn last, on top of all shapes -->
        {#each placeLabels([
          { text: 'col 1', x: C1.x, y: C1.y, ang: dir(o, C1), size: 17 },
          { text: 'col 2', x: C2.x, y: C2.y, ang: dir(o, C2), size: 17 },
          { text: 'x', x: X.x, y: X.y, ang: dir(o, X), size: 21 },
          ...(onPlot(AX) ? [{ text: 'Ax', x: AX.x, y: AX.y, ang: dir(o, AX), size: 21 }] : []),
        ], s, [...tickRects(s, [-R, R], [-R, R]), ...marks], [shapeBox]) as l, i (i)}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class={`lbl l${i}`} x={l.x} y={l.y} text-anchor="middle"
            fill={i === 0 ? 'var(--c-value)' : i === 1 ? 'var(--c-second)' : 'var(--text)'}
            data-testid={`mw-label-${i}`}>{l.text}</text>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="sliders">
    <Slider label="A₁₁" bind:value={a} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₁₂" bind:value={b} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₁" bind:value={c} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₂" bind:value={d} min={-ELIM} max={ELIM} step={0.01} digits={3} />
  </div>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="mw-identity" onclick={() => preset('identity')}>Identity</button>
    <button class="btn btn-small" type="button" data-testid="mw-scale" onclick={() => preset('scale')}>Scale</button>
    <button class="btn btn-small" type="button" data-testid="mw-rotate" onclick={() => preset('rotate')}>Rotate 30°</button>
    <button class="btn btn-small" type="button" data-testid="mw-shear" onclick={() => preset('shear')}>Shear</button>
    <button class="btn btn-small" type="button" data-testid="mw-reflect" onclick={() => preset('reflect')}>Reflect</button>
    <button class="btn btn-small" type="button" data-testid="mw-project" onclick={() => preset('project')}>Project</button>
  </div>

  <div class="readouts two">
    <div class="full mat" data-testid="mw-matrix" aria-label="The matrix">
      <span class="eq"><b>A</b> =</span>
      <span class="brk">
        <span class="c-value">{fmt(a, 3)}</span><span class="c-second">{fmt(b, 3)}</span>
        <span class="c-value">{fmt(c, 3)}</span><span class="c-second">{fmt(d, 3)}</span>
      </span>
      <span class="note">
        col 1 = <span class="c-value">{pair(col1)}</span> (where (1, 0) lands), col 2 = <span class="c-second">{pair(col2)}</span> (where (0, 1) lands)
      </span>
    </div>
    <div class="full"><b>x</b> = ({fmt(x.x)}, {fmt(x.y)})</div>
    <div class="full" data-testid="mw-row1">row 1 · x: {n(a)}×{n(x.x)} + {n(b)}×{n(x.y)} = {fmt(Ax.x, 3)}</div>
    <div class="full" data-testid="mw-row2">row 2 · x: {n(c)}×{n(x.x)} + {n(d)}×{n(x.y)} = {fmt(Ax.y, 3)}</div>
    <div class="full" data-testid="mw-combo">columns: {n(x.x)}×<span class="c-value">{pair(col1)}</span> + {n(x.y)}×<span class="c-second">{pair(col2)}</span> = {pair(Ax)}</div>
    <div class="full" data-testid="mw-result"><strong><b>Ax</b> = {pair(Ax)}</strong></div>
    <div class="full" data-testid="mw-det">area of the unit square after the warp: |det| = |{n(a)}×{n(d)} − {n(b)}×{n(c)}| = {fmt(Math.abs(det), 3)}</div>
  </div>
  <p class="status" data-testid="mw-status" aria-live="polite">{status}</p>

  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={showCombo} data-testid="mw-showcombo" /> Show Ax as col 1 and col 2 added tip to tail</label>
    <label class="chk"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
  </div>
  <p class="widget-hint">Dashed circle: the input <b>x</b>. Black arrow: the output <b>Ax</b>. Thin grey lines: the original grid and unit square. The solid shape is the same square and the same "F" after the warp. Drag the <span class="c-value">blue</span> and <span class="c-second">pink</span> tips (the two columns) to edit the matrix directly.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .orig line { stroke: var(--c-grid); stroke-width: 1; }
  .sq-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 4 3; }
  .f-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.25; }
  .warp line { stroke: var(--c-value); stroke-width: 1; opacity: 0.4; }
  .warp line.axis { stroke-width: 2; opacity: 0.75; }
  .sq { fill: var(--c-neutral); fill-opacity: 0.2; stroke: var(--c-neutral); stroke-width: 1.5; }
  .f { fill: var(--text); fill-opacity: 0.6; stroke: var(--text); stroke-width: 1; stroke-linejoin: round; }
  .col { stroke-width: 3.5; stroke-linecap: round; }
  .xarrow { stroke: var(--text-muted); stroke-width: 2; stroke-dasharray: 5 4; stroke-linecap: round; }
  .axarrow { stroke: var(--text); stroke-width: 3; stroke-linecap: round; }
  .combo { stroke-width: 4; stroke-linecap: round; opacity: 0.5; }
  .combo-head { opacity: 0.5; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; word-spacing: 0.25em; font-size: 14px; }
  .l2, .l3 { font-size: 16px; }
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  .mat { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(3.2rem, auto)); gap: 0.1rem 0.9rem; padding: 0.2rem 0.7rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; }
  .note { font-size: 0.82rem; color: var(--text-muted); }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
