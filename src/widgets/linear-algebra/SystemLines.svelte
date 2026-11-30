<script lang="ts">
  // P1.B9: a 2 x 2 system A x = b seen two ways. Left: the row view, each equation is a line and a solution
  // is a point on both lines. Right: the column view, b must be a combination of the two columns of A.
  // The status says whether there is one solution, none, or infinitely many, and why.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { arrowGeometry, fmt } from '../kit/math';
  import { placeLabels, tickRects } from './labels';

  type V = { x: number; y: number };
  // A = [[a, b], [c, d]], right-hand side (p, q). Start: the lesson's system, solution (1, 1).
  let a = $state(2);
  let b = $state(-1);
  let c = $state(1);
  let d = $state(2);
  let p = $state(1);
  let q = $state(3);

  const ELIM = 4;
  const BMAX = 6;

  // ---- ranks, with scale-aware tolerances (entries are multiples of 0.01, so real minors are >= 1e-4) ----
  const nA2 = $derived(a * a + b * b + c * c + d * d);
  const nAll2 = $derived(nA2 + p * p + q * q);
  const detRaw = $derived(a * d - b * c);
  const rankA = $derived<0 | 1 | 2>(nA2 < 1e-12 ? 0 : Math.abs(detRaw) <= 1e-9 * nA2 ? 1 : 2);
  const rankAb = $derived.by<0 | 1 | 2>(() => {
    if (nAll2 < 1e-12) return 0;
    if (rankA === 2) return 2;
    const m1 = a * q - p * c; // columns 1 and b
    const m2 = b * q - p * d; // columns 2 and b
    return Math.abs(m1) > 1e-9 * nAll2 || Math.abs(m2) > 1e-9 * nAll2 ? 2 : 1;
  });
  const det = $derived(rankA === 2 ? detRaw : 0);
  const kind = $derived<'one' | 'none' | 'many'>(rankA === 2 ? 'one' : rankA < rankAb ? 'none' : 'many');

  const zeroRow1 = $derived(a * a + b * b < 1e-12);
  const zeroRow2 = $derived(c * c + d * d < 1e-12);

  // condition number: largest stretch / smallest stretch of A
  const cond = $derived.by(() => {
    if (rankA < 2) return Infinity;
    const disc = Math.sqrt(Math.max(0, nA2 * nA2 - 4 * detRaw * detRaw));
    return (nA2 + disc) / 2 / Math.abs(detRaw);
  });
  const illConditioned = $derived(rankA === 2 && cond > 100);

  // ---- the solution (one point), or one particular solution and the direction of all the others ----
  const sol = $derived.by<V | null>(() => {
    if (kind === 'one') return { x: (d * p - b * q) / det, y: (a * q - c * p) / det };
    if (kind === 'none') return null;
    if (rankA === 0) return { x: 0, y: 0 };
    // a non-zero row r with r . x = rhs: the point on that line nearest the origin
    const useFirst = a * a + b * b >= c * c + d * d;
    const [ra, rb, rr] = useFirst ? [a, b, p] : [c, d, q];
    const l2 = ra * ra + rb * rb;
    return { x: (rr * ra) / l2, y: (rr * rb) / l2 };
  });
  const nullDir = $derived.by<V>(() => {
    if (rankA !== 1) return { x: 1, y: 0 };
    const useFirst = a * a + b * b >= c * c + d * d;
    const [ra, rb] = useFirst ? [a, b] : [c, d];
    const l = Math.hypot(ra, rb);
    return { x: -rb / l, y: ra / l };
  });

  const col1 = $derived<V>({ x: a, y: c });
  const col2 = $derived<V>({ x: b, y: d });
  const target = $derived<V>({ x: p, y: q });

  const STEPS = [3.5, 5, 7, 9];
  const fit = (m: number) => STEPS.find((L) => m + 0.5 <= L) ?? STEPS[STEPS.length - 1];
  const Rrow = $derived(fit(sol && kind === 'one' ? Math.max(Math.abs(sol.x), Math.abs(sol.y), 3) : 3));
  const Rcol = $derived.by(() => {
    const pts: V[] = [col1, col2, target];
    return fit(Math.max(...pts.flatMap((v) => [Math.abs(v.x), Math.abs(v.y)]), 3));
  });

  // the first step of the column-view path: x1 times column 1
  const part = $derived<V | null>(sol ? { x: sol.x * a, y: sol.x * c } : null);
  const pathVisible = $derived(!!sol && !!part && Math.max(Math.abs(part.x), Math.abs(part.y)) <= Rcol - 0.2);
  const solInRow = $derived(!!sol && Math.max(Math.abs(sol.x), Math.abs(sol.y)) <= Rrow - 0.1);

  // ---- text ----
  const g = (v: number) => (v === 0 ? '0' : String(+v.toPrecision(4)).replace('-', '−'));
  const co = (v: number) => (v === 1 ? '' : v === -1 ? '−' : fmt(v, 3));
  const eq = (u: number, w: number, r: number) =>
    `${co(u)}x₁ ${w < 0 ? '−' : '+'} ${Math.abs(w) === 1 ? '' : fmt(Math.abs(w), 3)}x₂ = ${fmt(r, 3)}`;
  const pair = (v: V) => `(${fmt(v.x, 3)}, ${fmt(v.y, 3)})`;

  const status = $derived.by(() => {
    if (kind === 'one')
      return `One solution: x₁ = ${g(sol!.x)}, x₂ = ${g(sol!.y)}. The two lines cross at exactly one point, and exactly one combination of the columns gives b (det = ${g(det)}, so A can be undone).${
        illConditioned ? ` The lines are almost parallel (condition number ${fmt(cond, 3)}): a small change in b or in A moves the crossing point a lot.` : ''
      }`;
    if (kind === 'none') {
      if (rankA === 0) return 'No solution: A is all zeros, so every x gives A x = (0, 0) and b ≠ (0, 0) is never reached. Both equations read 0 = something that is not 0.';
      if (zeroRow1 || zeroRow2)
        return 'No solution: one equation has all-zero coefficients but a right-hand side that is not 0, so it reads 0 = c with c ≠ 0. That is never true, whatever x is.';
      return 'No solution: the two lines are parallel and never meet. The two columns lie on one line through the origin, and b is not on that line, so no combination of the columns gives b.';
    }
    if (rankA === 0) return 'Infinitely many solutions: A is all zeros and b = (0, 0), so every x satisfies A x = b (every point of the plane is a solution).';
    if (zeroRow1 || zeroRow2)
      return 'Infinitely many solutions: one equation reads 0 = 0, which says nothing, so only one line of conditions is left and every point on that line is a solution.';
    return 'Infinitely many solutions: the two equations describe the same line, so every point on it is a solution. b lies on the line of the columns, so there are many ways to reach it (add any multiple of the null vector).';
  });

  const presets: Record<string, [number, number, number, number, number, number]> = {
    one: [2, -1, 1, 2, 1, 3],
    none: [1, 2, 2, 4, 1, 0],
    many: [1, 2, 2, 4, 3, 6],
    near: [1, 1, 1, 1.02, 2, 2.02],
    zerorow: [1, 1, 0, 0, 2, 1],
  };
  function preset(k: string) {
    [a, b, c, d, p, q] = presets[k];
  }

  // The part of the line  u x + w y = r  inside the square [-R, R]^2, as two data points (or null).
  function lineInBox(u: number, w: number, r: number, R: number): [V, V] | null {
    const l2 = u * u + w * w;
    if (l2 < 1e-12) return null;
    const p0 = { x: (r * u) / l2, y: (r * w) / l2 };
    const dir = { x: -w, y: u };
    let t0 = -Infinity;
    let t1 = Infinity;
    for (const [pp, dd] of [[p0.x, dir.x], [p0.y, dir.y]] as const) {
      if (Math.abs(dd) < 1e-12) {
        if (Math.abs(pp) > R) return null;
      } else {
        const ta = (-R - pp) / dd;
        const tb = (R - pp) / dd;
        t0 = Math.max(t0, Math.min(ta, tb));
        t1 = Math.min(t1, Math.max(ta, tb));
      }
    }
    if (!(t0 < t1)) return null;
    return [{ x: p0.x + t0 * dir.x, y: p0.y + t0 * dir.y }, { x: p0.x + t1 * dir.x, y: p0.y + t1 * dir.y }];
  }
</script>

<div class="sl-widget widget">
  <p class="widget-title">One system, two pictures: lines that cross, columns that add up to b</p>
  <div class="pair">
    <div>
      <p class="sub">Row view: each equation is a line</p>
      <Plot x={[-Rrow, Rrow]} y={[-Rrow, Rrow]} aspect={1} maxHeight={400} axesAtZero grid xLabel="x₁" yLabel="x₂" pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
        label={`Row view. Line 1: ${eq(a, b, p)}. Line 2: ${eq(c, d, q)}. ${kind === 'one' ? `They cross at (${g(sol!.x)}, ${g(sol!.y)}).` : kind === 'none' ? 'There is no point on both lines.' : 'Every solution is a point on the line.'}`}>
        {#snippet children(s)}
          {@const L1 = lineInBox(a, b, p, Rrow)}
          {@const L2 = lineInBox(c, d, q, Rrow)}
          {@const Pp = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
          {#if L2}
            <line class="ln l2" data-testid="sl-line2" x1={Pp(L2[0]).x} y1={Pp(L2[0]).y} x2={Pp(L2[1]).x} y2={Pp(L2[1]).y} />
          {/if}
          {#if L1}
            <line class="ln l1" data-testid="sl-line1" x1={Pp(L1[0]).x} y1={Pp(L1[0]).y} x2={Pp(L1[1]).x} y2={Pp(L1[1]).y} />
          {/if}
          {#if sol && solInRow && kind === 'one'}
            <circle class="sol" data-testid="sl-solution" cx={s.sx(sol.x)} cy={s.sy(sol.y)} r="6.5" />
          {/if}
          {@const items = [
            ...(L1 ? [{ text: 'row 1', x: Pp({ x: L1[0].x * 0.25 + L1[1].x * 0.75, y: L1[0].y * 0.25 + L1[1].y * 0.75 }).x, y: Pp({ x: L1[0].x * 0.25 + L1[1].x * 0.75, y: L1[0].y * 0.25 + L1[1].y * 0.75 }).y, ang: -Math.PI / 4, size: 15 }] : []),
            ...(L2 ? [{ text: 'row 2', x: Pp({ x: L2[0].x * 0.7 + L2[1].x * 0.3, y: L2[0].y * 0.7 + L2[1].y * 0.3 }).x, y: Pp({ x: L2[0].x * 0.7 + L2[1].x * 0.3, y: L2[0].y * 0.7 + L2[1].y * 0.3 }).y, ang: Math.PI / 4, size: 15 }] : []),
            ...(sol && solInRow && kind === 'one' ? [{ text: 'solution', x: s.sx(sol.x), y: s.sy(sol.y), ang: Math.PI / 2, size: 15 }] : []),
          ]}
          {@const avoid = [...tickRects(s, [-Rrow, Rrow], [-Rrow, Rrow]), ...(sol && solInRow && kind === 'one' ? [{ l: s.sx(sol.x) - 10, r: s.sx(sol.x) + 10, t: s.sy(sol.y) - 10, b: s.sy(sol.y) + 10 }] : [])]}
          {#each placeLabels(items, s, avoid) as l, i (i)}
            <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
            <text class="lbl" x={l.x} y={l.y} text-anchor="middle"
              fill={l.text === 'row 1' ? 'var(--c-value)' : l.text === 'row 2' ? 'var(--c-second)' : 'var(--c-good)'}
              data-testid={`sl-rlabel-${i}`}>{l.text}</text>
          {/each}
        {/snippet}
      </Plot>
    </div>
    <div>
      <p class="sub">Column view: b as a combination of the columns</p>
      <Plot x={[-Rcol, Rcol]} y={[-Rcol, Rcol]} aspect={1} maxHeight={400} axesAtZero grid pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
        label={`Column view. Column 1 is (${fmt(a, 3)}, ${fmt(c, 3)}), column 2 is (${fmt(b, 3)}, ${fmt(d, 3)}), and b is (${fmt(p, 3)}, ${fmt(q, 3)}). ${kind === 'none' ? 'b is not reachable.' : 'b can be reached.'}`}>
        {#snippet children(s)}
          {@const Pp = (v: V) => ({ x: s.sx(v.x), y: s.sy(v.y) })}
          {@const o = Pp({ x: 0, y: 0 })}
          {@const C1 = Pp(col1)}
          {@const C2 = Pp(col2)}
          {@const B = Pp(target)}
          <!-- when the columns lie on one line, that line is everything A x can reach -->
          {#if rankA === 1}
            {@const big = Rcol * 20}
            {@const useFirst = a * a + c * c >= b * b + d * d}
            {@const cv = useFirst ? col1 : col2}
            {@const cl = Math.hypot(cv.x, cv.y)}
            <line class="reach" data-testid="sl-reach" x1={Pp({ x: (-big * cv.x) / cl, y: (-big * cv.y) / cl }).x} y1={Pp({ x: (-big * cv.x) / cl, y: (-big * cv.y) / cl }).y}
              x2={Pp({ x: (big * cv.x) / cl, y: (big * cv.y) / cl }).x} y2={Pp({ x: (big * cv.x) / cl, y: (big * cv.y) / cl }).y} />
          {/if}
          {#if pathVisible && sol && part}
            {@const Mid = Pp(part)}
            {@const w1 = arrowGeometry(o.x, o.y, Mid.x, Mid.y, 10)}
            {@const w2 = arrowGeometry(Mid.x, Mid.y, B.x, B.y, 10)}
            <g data-testid="sl-path">
              <line {...w1.shaft} class="path" stroke="var(--c-value)" />
              <polygon points={w1.head} fill="var(--c-value)" opacity="0.7" />
              <line {...w2.shaft} class="path" stroke="var(--c-second)" />
              <polygon points={w2.head} fill="var(--c-second)" opacity="0.7" />
            </g>
          {/if}
          {@const g1 = arrowGeometry(o.x, o.y, C1.x, C1.y, 13)}
          {@const g2 = arrowGeometry(o.x, o.y, C2.x, C2.y, 13)}
          <line {...g1.shaft} class="col" stroke="var(--c-value)" />
          <polygon points={g1.head} fill="var(--c-value)" />
          <line {...g2.shaft} class="col" stroke="var(--c-second)" />
          <polygon points={g2.head} fill="var(--c-second)" />
          <circle class="bpt" data-testid="sl-b" cx={B.x} cy={B.y} r="7" />
          <circle cx={o.x} cy={o.y} r="3.5" fill="var(--text)" />
          {@const dirOf = (pt: V) => (Math.hypot(pt.x - o.x, pt.y - o.y) < 1 ? -Math.PI / 4 : Math.atan2(pt.y - o.y, pt.x - o.x))}
          {@const marks = [o, C1, C2, B].map((pt) => ({ l: pt.x - 12, r: pt.x + 12, t: pt.y - 12, b: pt.y + 12 }))}
          {#each placeLabels([
            { text: 'col 1', x: C1.x, y: C1.y, ang: dirOf(C1), size: 15 },
            { text: 'col 2', x: C2.x, y: C2.y, ang: dirOf(C2), size: 15 },
            { text: 'b', x: B.x, y: B.y, ang: dirOf(B), size: 17 },
          ], s, [...tickRects(s, [-Rcol, Rcol], [-Rcol, Rcol]), ...marks]) as l, i (i)}
            <rect class="lbl-bg" x={l.rect.l + 1} y={l.rect.t + 2} width={l.rect.r - l.rect.l - 2} height={l.rect.b - l.rect.t - 4} rx="4" />
            <text class="lbl" x={l.x} y={l.y} text-anchor="middle"
              fill={i === 0 ? 'var(--c-value)' : i === 1 ? 'var(--c-second)' : 'var(--text)'}
              data-testid={`sl-clabel-${i}`}>{l.text}</text>
          {/each}
        {/snippet}
      </Plot>
    </div>
  </div>

  <div class="sliders">
    <Slider label="A₁₁" bind:value={a} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₁₂" bind:value={b} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₁" bind:value={c} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="A₂₂" bind:value={d} min={-ELIM} max={ELIM} step={0.01} digits={3} />
    <Slider label="b₁" bind:value={p} min={-BMAX} max={BMAX} step={0.01} digits={3} />
    <Slider label="b₂" bind:value={q} min={-BMAX} max={BMAX} step={0.01} digits={3} />
  </div>
  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="sl-one" onclick={() => preset('one')}>Lesson system</button>
    <button class="btn btn-small" type="button" data-testid="sl-none" onclick={() => preset('none')}>Parallel lines</button>
    <button class="btn btn-small" type="button" data-testid="sl-many" onclick={() => preset('many')}>Same line</button>
    <button class="btn btn-small" type="button" data-testid="sl-near" onclick={() => preset('near')}>Nearly parallel</button>
    <button class="btn btn-small" type="button" data-testid="sl-zerorow" onclick={() => preset('zerorow')}>A row of zeros</button>
  </div>

  <div class="readouts two">
    <div class="full" data-testid="sl-eqs">
      <span class="c-value">{eq(a, b, p)}</span> and <span class="c-second">{eq(c, d, q)}</span>
    </div>
    <div data-testid="sl-det">det A = <strong>{g(det)}</strong></div>
    <div data-testid="sl-rank">rank A = <strong>{rankA}</strong>, rank of [A | b] = <strong>{rankAb}</strong></div>
    <div class="full" data-testid="sl-solution-text">
      {#if kind === 'one'}
        Solution: x = <strong>{pair(sol!)}</strong>
      {:else if kind === 'none'}
        Solution: <strong>none</strong>
      {:else if rankA === 0}
        Solutions: <strong>every x</strong>
      {:else}
        Solutions: x = {pair(sol!)} + t × {pair(nullDir)}, for any number t (one line of solutions)
      {/if}
      {#if kind !== 'none' && sol && !(pathVisible)} (the path of the combination does not fit in the column picture){/if}
    </div>
    <div class="full" data-testid="sl-cond">
      Condition number of A (largest stretch ÷ smallest stretch): <strong>{rankA < 2 ? '∞' : fmt(cond, 3)}</strong>
    </div>
  </div>
  <p class="status" data-testid="sl-status" aria-live="polite">{status}</p>
  <p class="widget-hint">Row view: line 1 is <span class="c-value">blue</span>, line 2 is <span class="c-second">pink</span>, and the green dot is the solution. When both lines are the same, the pink line is drawn under the blue one. Column view: the arrows are <span class="c-value">column 1</span> and <span class="c-second">column 2</span> of A, the ring is the target b, and the thin arrows show the combination x₁ × column 1, then x₂ × column 2, that arrives at b. When the columns lie on one line, the dashed line is everything A x can reach. Entries are shown rounded to 3 decimals.</p>
</div>

<style>
  .pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 290px), 1fr)); gap: 0.6rem 1rem; }
  .sub { margin: 0 0 0.2rem; font-size: 0.85rem; font-weight: 700; color: var(--text-muted); }
  .ln { stroke-linecap: round; }
  .l1 { stroke: var(--c-value); stroke-width: 2.5; }
  .l2 { stroke: var(--c-second); stroke-width: 5; opacity: 0.85; }
  .sol { fill: var(--c-good); stroke: var(--bg-elev); stroke-width: 2; }
  .col { stroke-width: 3.5; stroke-linecap: round; }
  .path { stroke-width: 2; stroke-dasharray: 5 4; opacity: 0.7; stroke-linecap: round; }
  .reach { stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 6 4; }
  .bpt { fill: none; stroke: var(--text); stroke-width: 2.5; }
  .lbl-bg { fill: var(--bg-elev); opacity: 0.8; pointer-events: none; }
  .lbl { pointer-events: none; font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 5px; stroke-linejoin: round; word-spacing: 0.25em; font-size: 14px; }
  .sliders { display: grid; grid-template-columns: 1fr 1fr; gap: 0.2rem 1rem; margin-top: 0.6rem; }
  .c-value { color: var(--c-value); }
  .c-second { color: var(--c-second); }
</style>
