<script lang="ts">
  // P1.B8: the determinant as the signed area of the warped unit square. Edit the four entries (or drag the
  // two column tips). The unit square becomes the parallelogram of the columns; its colour says whether the
  // plane was flipped (det < 0) or squashed (det = 0). An optional grid of small squares shows that every
  // area is multiplied by the same factor.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  // The matrix is [[a, b], [c, d]]: column 1 is (a, c), column 2 is (b, d). Start: the matrix of the lesson.
  let a = $state(2);
  let b = $state(-1);
  let c = $state(1);
  let d = $state(2);
  let snapOn = $state(true);
  let showGrid = $state(false);

  const ELIM = 4; // matrix entries stay within -4..4

  const col1 = $derived<V>({ x: a, y: c });
  const col2 = $derived<V>({ x: b, y: d });
  const T = (p: V): V => ({ x: a * p.x + b * p.y, y: c * p.x + d * p.y });

  // The determinant, with a scale-aware test for "exactly zero": rounding noise is far below 1e-9 times the
  // size of the matrix, while a real determinant built from entries on a 0.01 grid is at least 1e-4.
  const n2 = $derived(a * a + b * b + c * c + d * d);
  const detRaw = $derived(a * d - b * c);
  const squashed = $derived(Math.abs(detRaw) <= 1e-9 * n2);
  const det = $derived(squashed ? 0 : detRaw);
  const len1 = $derived(Math.hypot(a, c));
  const len2 = $derived(Math.hypot(b, d));
  const kind = $derived<'zero' | 'pos' | 'neg'>(squashed ? 'zero' : det > 0 ? 'pos' : 'neg');
  // sine of the angle between the two columns: 0 when they lie on one line, 1 when perpendicular
  const sinAng = $derived(len1 * len2 > 0 ? Math.min(1, Math.abs(det) / (len1 * len2)) : 0);
  const degOff = $derived((Math.asin(sinAng) * 180) / Math.PI);

  // Zoom out in steps, only as far as needed to keep the column tips and the far corner inside.
  const STEPS = [2.5, 3.5, 5, 7, 9];
  const R = $derived.by(() => {
    const pts = [col1, col2, { x: a + b, y: c + d }];
    const m = Math.max(...pts.flatMap((v) => [Math.abs(v.x), Math.abs(v.y)]), 1);
    return STEPS.find((L) => m + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  });

  // a number with up to 4 significant digits, real minus sign
  const g = (v: number) => (v === 0 ? '0' : String(+v.toPrecision(4)).replace('-', '−'));
  const n = (v: number) => (v < 0 ? `(${fmt(v, 3)})` : fmt(v, 3));
  const pair = (p: V) => `(${fmt(p.x, 3)}, ${fmt(p.y, 3)})`;

  const status = $derived.by(() => {
    if (n2 < 1e-12) return 'Squashed (det = 0): both columns are (0, 0), so every point is sent to the origin. Every area becomes 0.';
    if (squashed) {
      if (len1 * len1 < 1e-12 || len2 * len2 < 1e-12)
        return 'Squashed (det = 0): one column is (0, 0), so the whole plane lands on the line along the other column. The unit square is flat, with area 0, and this cannot be undone.';
      return 'Squashed (det = 0): the two columns lie on one line through the origin, so the unit square is flat, with area 0, and the whole plane lands on that line. This cannot be undone.';
    }
    const area = g(Math.abs(det));
    if (sinAng < 0.05)
      return `Nearly squashed: the columns are within about ${fmt(degOff, 1)}° of lying on one line, so the unit square is a very thin sliver. Its area is ${area} (det = ${g(det)}, not 0), so the map can still be undone, but undoing it magnifies small errors.`;
    if (det > 0) {
      if (Math.abs(det - 1) < 1e-9) return 'Areas stay the same (det = 1), and the orientation is kept: the F is not mirrored.';
      return `Areas are multiplied by ${area} (they ${det > 1 ? 'grow' : 'shrink'}), and the orientation is kept (det is positive): the F is not mirrored.`;
    }
    if (Math.abs(det + 1) < 1e-9) return 'Flipped (det = −1): areas stay the same, but the plane is turned over, so the F comes out as a mirror image.';
    return `Flipped (det = ${g(det)}): the plane is turned over, so the F is mirrored. Areas are multiplied by ${area}, the size of det. An area itself is never negative.`;
  });

  const c30 = Math.cos(Math.PI / 6);
  const s30 = Math.sin(Math.PI / 6);
  const presets: Record<string, [number, number, number, number]> = {
    lesson: [2, -1, 1, 2],
    identity: [1, 0, 0, 1],
    scale: [2, 0, 0, 1.5],
    rotate: [c30, -s30, s30, c30],
    shear: [1, 1, 0, 1],
    reflect: [-1, 0, 0, 1],
    squash: [1, 2, 2, 4],
  };
  function preset(k: string) {
    [a, b, c, d] = presets[k];
  }
  function swapColumns() {
    [a, b, c, d] = [b, a, d, c];
  }

  const placeCol = (which: 1 | 2, px: number, py: number) => {
    const s = snapOn ? 0.25 : 0.01;
    const vx = clamp(snap(px, s), -ELIM, ELIM);
    const vy = clamp(snap(py, s), -ELIM, ELIM);
    if (which === 1) { a = vx; c = vy; } else { b = vx; d = vy; }
  };
  function keyMove(who: 'c1' | 'c2', e: KeyboardEvent) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const step = snapOn ? 0.25 : 0.05;
    const cur = who === 'c1' ? col1 : col2;
    const gr = (t: number) => (snapOn ? Math.round(t / step) * step : t);
    const nx = clamp(+gr(cur.x + m[0] * step).toFixed(3), -ELIM, ELIM);
    const ny = clamp(+gr(cur.y + m[1] * step).toFixed(3), -ELIM, ELIM);
    if (who === 'c1') { a = nx; c = ny; } else { b = nx; d = ny; }
  }

  const F: V[] = [
    { x: 0.15, y: 0 }, { x: 0.35, y: 0 }, { x: 0.35, y: 0.4 }, { x: 0.65, y: 0.4 }, { x: 0.65, y: 0.55 },
    { x: 0.35, y: 0.55 }, { x: 0.35, y: 0.8 }, { x: 0.8, y: 0.8 }, { x: 0.8, y: 1 }, { x: 0.15, y: 1 },
  ];
  const SQ: V[] = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];
  // 8 x 8 small squares of side 0.5 covering [-2, 2] x [-2, 2]
  const CELL = 0.5;
  const cells: V[][] = [];
  for (let i = -4; i < 4; i++)
    for (let j = -4; j < 4; j++)
      cells.push([{ x: i * CELL, y: j * CELL }, { x: (i + 1) * CELL, y: j * CELL }, { x: (i + 1) * CELL, y: (j + 1) * CELL }, { x: i * CELL, y: (j + 1) * CELL }]);
  const K = 16;
  const ks = Array.from({ length: 2 * K + 1 }, (_, i) => i - K);
</script>

<div class="widget dw-widget">
  <p class="widget-title">The determinant is the area of the warped unit square</p>
  <div class="square">
    <Plot x={[-R, R]} y={[-R, R]} aspect={1} maxHeight={520} axesAtZero grid={false} pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The matrix with first row ${fmt(a, 3)}, ${fmt(b, 3)} and second row ${fmt(c, 3)}, ${fmt(d, 3)} turns the unit square into the parallelogram with sides (${fmt(a, 3)}, ${fmt(c, 3)}) and (${fmt(b, 3)}, ${fmt(d, 3)}). Its area is ${g(Math.abs(det))} and the determinant is ${g(det)}.`}>
      {#snippet children(s)}
        {@const P = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
        {@const poly = (pts: V[]) => pts.map((p) => `${P(T(p)).x},${P(T(p)).y}`).join(' ')}
        {@const raw = (pts: V[]) => pts.map((p) => `${P(p).x},${P(p).y}`).join(' ')}
        {@const o = P({ x: 0, y: 0 })}
        {@const C1 = P(col1)}
        {@const C2 = P(col2)}
        {@const arrow = (p: V, q: V, head = 12) => arrowGeometry(p.x, p.y, q.x, q.y, head)}
        {@const dir = (p: V, q: V) => (Math.hypot(q.x - p.x, q.y - p.y) < 1 ? -Math.PI / 4 : Math.atan2(q.y - p.y, q.x - p.x))}

        <!-- the original grid, faint -->
        <g class="orig">
          {#each [-8, -7, -6, -5, -4, -3, -2, -1, 1, 2, 3, 4, 5, 6, 7, 8].filter((k) => Math.abs(k) < R) as k (k)}
            <line x1={s.sx(k)} x2={s.sx(k)} y1={s.box.top} y2={s.box.bottom} />
            <line y1={s.sy(k)} y2={s.sy(k)} x1={s.box.left} x2={s.box.right} />
          {/each}
        </g>
        <polygon points={raw(SQ)} class="sq-orig" />
        <polygon points={raw(F)} class="f-orig" />

        <!-- the warped grid lines -->
        <g class="warp" data-testid="dw-grid">
          {#each ks as k (k)}
            {@const v1 = P(T({ x: k, y: -K }))}
            {@const v2 = P(T({ x: k, y: K }))}
            {@const h1 = P(T({ x: -K, y: k }))}
            {@const h2 = P(T({ x: K, y: k }))}
            <line x1={v1.x} y1={v1.y} x2={v2.x} y2={v2.y} class:axis={k === 0} />
            <line x1={h1.x} y1={h1.y} x2={h2.x} y2={h2.y} class:axis={k === 0} />
          {/each}
        </g>

        {#if showGrid}
          <g class={`cells ${kind}`} data-testid="dw-cells">
            {#each cells as q, i (i)}
              <polygon points={poly(q)} />
            {/each}
          </g>
        {/if}

        <!-- the warped unit square: a parallelogram whose colour follows the sign of det -->
        <polygon points={poly(SQ)} class={`para ${kind}`} data-testid="dw-para" />
        <polygon points={poly(F)} class="f" data-testid="dw-f" />

        <!-- the turn from column 1 to column 2 -->
        {@const l1 = Math.hypot(C1.x - o.x, C1.y - o.y)}
        {@const l2 = Math.hypot(C2.x - o.x, C2.y - o.y)}
        {@const showArc = !squashed && Math.min(l1, l2) >= 36 && sinAng >= 0.15}
        {@const ar = clamp(0.35 * Math.min(l1, l2), 16, 30)}
        {@const th1 = Math.atan2(c, a)}
        {@const th2 = Math.atan2(d, b)}
        {#if showArc}
          {@const p1 = { x: o.x + ar * Math.cos(th1), y: o.y - ar * Math.sin(th1) }}
          {@const p2 = { x: o.x + ar * Math.cos(th2), y: o.y - ar * Math.sin(th2) }}
          {@const sg = det > 0 ? 1 : -1}
          {@const tx = -sg * Math.sin(th2)}
          {@const ty = -sg * Math.cos(th2)}
          <path class="turn" data-testid="dw-turn" data-turn={det > 0 ? 'counterclockwise' : 'clockwise'}
            d={`M ${p1.x} ${p1.y} A ${ar} ${ar} 0 0 ${det > 0 ? 0 : 1} ${p2.x} ${p2.y}`} />
          <polygon class="turn-head" points={`${p2.x + tx * 6},${p2.y + ty * 6} ${p2.x - tx * 2 - ty * 4},${p2.y - ty * 2 + tx * 4} ${p2.x - tx * 2 + ty * 4},${p2.y - ty * 2 - tx * 4}`} />
        {/if}

        <!-- the columns: where (1, 0) and (0, 1) land -->
        {@const g1c = arrow(o, C1, 13)}
        {@const g2c = arrow(o, C2, 13)}
        <line {...g1c.shaft} class="col" stroke="var(--c-value)" />
        <polygon points={g1c.head} fill="var(--c-value)" />
        <line {...g2c.shaft} class="col" stroke="var(--c-second)" />
        <polygon points={g2c.head} fill="var(--c-second)" />
        <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text)" />

        {#each [['c1', C1, col1], ['c2', C2, col2]] as [name, pt, val] (name)}
          {@const who = name as 'c1' | 'c2'}
          {@const p = pt as V}
          {@const v = val as V}
          <g class="handle" tabindex="0" role="button" data-testid={`dw-handle-${who}`}
            aria-label={`Column ${who === 'c1' ? 1 : 2}: where ${who === 'c1' ? '(1, 0)' : '(0, 1)'} lands, at (${fmt(v.x, 3)}, ${fmt(v.y, 3)}). Drag, or use the arrow keys.`}
            onkeydown={(e) => keyMove(who, e)}
            {@attach draggable(() => s, (px, py) => placeCol(who === 'c1' ? 1 : 2, px, py))}>
            <circle cx={p.x} cy={p.y} r="22" fill="transparent" />
            <circle class="handle-ring" cx={p.x} cy={p.y} r="8" fill="var(--bg-elev)"
              stroke={who === 'c1' ? 'var(--c-value)' : 'var(--c-second)'} stroke-width="2.5" />
          </g>
        {/each}

        {@const marks = [o, C1, C2].map((p) => ({ l: p.x - 11, r: p.x + 11, t: p.y - 11, b: p.y + 11 }))}
        {@const arcBox = showArc ? [{ l: o.x - ar - 6, r: o.x + ar + 6, t: o.y - ar - 6, b: o.y + ar + 6 }] : []}
        {@const sqPx = SQ.map((p) => P(T(p)))}
        {@const shapeBox = { l: Math.min(...sqPx.map((p) => p.x)), r: Math.max(...sqPx.map((p) => p.x)), t: Math.min(...sqPx.map((p) => p.y)), b: Math.max(...sqPx.map((p) => p.y)) }}
        <!-- every text label is drawn last, on top of all shapes -->
        {#each placeLabels([
          { text: 'col 1', x: C1.x, y: C1.y, ang: dir(o, C1), size: 17 },
          { text: 'col 2', x: C2.x, y: C2.y, ang: dir(o, C2), size: 17 },
        ], s, [...tickRects(s, [-R, R], [-R, R]), ...marks, ...arcBox], [shapeBox]) as l, i (i)}
          <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
          <text class={`lbl l${i}`} x={l.x} y={l.y} text-anchor="middle"
            fill={i === 0 ? 'var(--c-value)' : 'var(--c-second)'}
            data-testid={`dw-label-${i}`}>{l.text}</text>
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
    <button class="btn btn-small" type="button" data-testid="dw-lesson" onclick={() => preset('lesson')}>Lesson matrix</button>
    <button class="btn btn-small" type="button" data-testid="dw-identity" onclick={() => preset('identity')}>Identity</button>
    <button class="btn btn-small" type="button" data-testid="dw-scale" onclick={() => preset('scale')}>Stretch</button>
    <button class="btn btn-small" type="button" data-testid="dw-rotate" onclick={() => preset('rotate')}>Rotate 30°</button>
    <button class="btn btn-small" type="button" data-testid="dw-shear" onclick={() => preset('shear')}>Shear</button>
    <button class="btn btn-small" type="button" data-testid="dw-reflect" onclick={() => preset('reflect')}>Reflect</button>
    <button class="btn btn-small" type="button" data-testid="dw-squash" onclick={() => preset('squash')}>Squash</button>
    <button class="btn btn-small" type="button" data-testid="dw-swap" onclick={swapColumns}>Swap the columns</button>
  </div>

  <div class="readouts two">
    <div class="full mat" data-testid="dw-matrix" aria-label="The matrix">
      <span class="eq"><b>A</b> =</span>
      <span class="brk">
        <span class="c-value">{fmt(a, 3)}</span><span class="c-second">{fmt(b, 3)}</span>
        <span class="c-value">{fmt(c, 3)}</span><span class="c-second">{fmt(d, 3)}</span>
      </span>
      <span class="note">
        col 1 = <span class="c-value">{pair(col1)}</span>, col 2 = <span class="c-second">{pair(col2)}</span>
      </span>
    </div>
    <div class="full" data-testid="dw-det">det = A₁₁×A₂₂ − A₁₂×A₂₁ = {n(a)}×{n(d)} − {n(b)}×{n(c)} = <strong>{g(det)}</strong></div>
    <div class="full" data-testid="dw-area">area of the warped unit square = |det| = <strong>{g(Math.abs(det))}</strong> (the unit square had area 1)</div>
    {#if showGrid}
      <div class="full" data-testid="dw-small">one small square: area {fmt(CELL * CELL, 3)} before, {fmt(CELL * CELL, 3)} × |det| = {g(CELL * CELL * Math.abs(det))} after. All 64 small squares get the same factor.</div>
    {/if}
  </div>
  <p class="status" data-testid="dw-status" aria-live="polite">{status}</p>

  <div class="widget-row">
    <label class="chk"><input type="checkbox" bind:checked={showGrid} data-testid="dw-showgrid" /> Show a grid of small squares</label>
    <label class="chk"><input type="checkbox" bind:checked={snapOn} /> Snap to grid</label>
  </div>
  <p class="widget-hint">Grey outline: the original unit square and “F”. Filled shape: what the matrix turns them into, <span class="c-good">green</span> when det is positive, <span class="c-bad">red</span> when it is negative, grey when it is 0. The arc runs from col 1 to col 2: counterclockwise when det is positive, clockwise when it is negative. Drag the <span class="c-value">blue</span> and <span class="c-second">pink</span> tips to edit the matrix. Entries are shown rounded to 3 decimals.</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .orig line { stroke: var(--c-grid); stroke-width: 1; }
  .sq-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 4 3; }
  .f-orig { fill: none; stroke: var(--c-neutral); stroke-width: 1.25; }
  .warp line { stroke: var(--c-value); stroke-width: 1; opacity: 0.3; }
  .warp line.axis { stroke-width: 2; opacity: 0.6; }
  .cells polygon { fill-opacity: 0.16; stroke-width: 1; stroke-opacity: 0.7; stroke-linejoin: round; }
  .cells.pos polygon, .para.pos { fill: var(--c-good); stroke: var(--c-good); }
  .cells.neg polygon, .para.neg { fill: var(--c-bad); stroke: var(--c-bad); }
  .cells.zero polygon, .para.zero { fill: var(--c-neutral); stroke: var(--c-neutral); }
  .para { fill-opacity: 0.32; stroke-width: 2; stroke-linejoin: round; }
  .f { fill: var(--text); fill-opacity: 0.6; stroke: var(--text); stroke-width: 1; stroke-linejoin: round; }
  .turn { fill: none; stroke: var(--text); stroke-width: 2; stroke-linecap: round; }
  .turn-head { fill: var(--text); }
  .col { stroke-width: 3.5; stroke-linecap: round; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; word-spacing: 0.25em; font-size: 14px; }
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  .mat { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem 0.9rem; }
  .brk { display: inline-grid; grid-template-columns: repeat(2, minmax(3.2rem, auto)); gap: 0.1rem 0.9rem; padding: 0.2rem 0.7rem; border-left: 2px solid var(--text); border-right: 2px solid var(--text); border-radius: 6px; text-align: right; font-weight: 700; }
  .note { font-size: 0.82rem; color: var(--text-muted); }
  .c-value { color: var(--c-value); }
  .c-second { color: var(--c-second); }
  .c-good { color: var(--c-good); font-weight: 700; }
  .c-bad { color: var(--c-bad); font-weight: 700; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
