<script lang="ts">
  // P1.B11: fit a line y = c + m x to a few points. The best line makes the sum of squared vertical residuals as small as it
  // can be; try your own line with the two sliders and see that its sum is never below the best one.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt, snap } from '../kit/math';

  type Pt = { x: number; y: number };
  const START: Pt[] = [{ x: 0, y: 1 }, { x: 1, y: 3 }, { x: 2, y: 2 }];
  const NEXT: Pt[] = [{ x: 3, y: 4 }, { x: 4, y: 3 }, { x: 5, y: 5 }];
  const MIN_N = 2, MAX_N = 6, LIM = 6, STEP = 0.25;

  let pts = $state<Pt[]>(START.map((p) => ({ ...p })));
  let cMine = $state(1);
  let mMine = $state(1);
  let showMine = $state(true);

  const n = $derived(pts.length);
  const sx = $derived(pts.reduce((s, p) => s + p.x, 0));
  const sy = $derived(pts.reduce((s, p) => s + p.y, 0));
  const sxx = $derived(pts.reduce((s, p) => s + p.x * p.x, 0));
  const sxy = $derived(pts.reduce((s, p) => s + p.x * p.y, 0));
  const det = $derived(n * sxx - sx * sx); // determinant of AᵀA for A = [1, x]
  const degenerate = $derived(det < 1e-9);
  const ybar = $derived(sy / n);
  const xbar = $derived(sx / n);

  // normal equations  AᵀA w = Aᵀy  solved by hand (2 x 2). With all x equal there is no single best line.
  const m = $derived(degenerate ? 0 : (n * sxy - sx * sy) / det);
  const c = $derived(degenerate ? ybar : (sxx * sy - sx * sxy) / det);

  const fitted = $derived(pts.map((p) => c + m * p.x));
  const res = $derived(pts.map((p, i) => p.y - fitted[i]));
  const ssr = $derived(res.reduce((s, r) => s + r * r, 0));
  const sumRes = $derived(res.reduce((s, r) => s + r, 0));
  const sumXRes = $derived(res.reduce((s, r, i) => s + r * pts[i].x, 0));

  const resMine = $derived(pts.map((p) => p.y - (cMine + mMine * p.x)));
  const ssrMine = $derived(resMine.reduce((s, r) => s + r * r, 0));
  const gap = $derived(Math.max(0, ssrMine - ssr));
  // the same gap computed another way: the squared length of A (w_mine - w_best), the Pythagoras step
  const gapPyth = $derived(
    degenerate ? n * (cMine + mMine * pts[0].x - ybar) ** 2 : pts.reduce((s, p) => s + (cMine - c + (mMine - m) * p.x) ** 2, 0),
  );
  const isBest = $derived(gap < 1e-9);

  const status = $derived.by(() => {
    if (degenerate)
      return `All the points have the same x, so the columns 1 and x of A are parallel and AᵀA is singular. The slope is undefined: every line through (${fmt(pts[0].x)}, ${fmt(ybar, 3)}) is equally good, and the smallest possible sum of squares is ${fmt(ssr, 3)}.`;
    if (ssr < 1e-9)
      return n === 2
        ? 'Two points with different x: exactly one line passes through both, so every residual is 0 and the sum of squares is 0.'
        : 'These points lie exactly on one line, so every residual is 0 and the sum of squares is 0.';
    return 'The best line makes the sum of squared residuals as small as possible. Its residuals add up to 0 and are perpendicular to the x values: Aᵀe = 0.';
  });
  const mineStatus = $derived.by(() => {
    if (!showMine) return '';
    if (isBest) return degenerate ? 'Your line is one of the best lines: it passes through the same height at x as the others.' : 'Your line is the best line (up to the rounding of the sliders).';
    return `Your line is worse by ${fmt(gap, 3)}. That is exactly ‖A(w − ŵ)‖², the squared length of the step between your weights and the best ones.`;
  });

  const place = (v: number) => clamp(snap(v, STEP), 0, LIM);
  function keyMove(i: number, ev: KeyboardEvent) {
    const moves: Record<string, [number, number]> = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] };
    const mv = moves[ev.key];
    if (!mv) return;
    ev.preventDefault();
    pts[i] = { x: place(pts[i].x + mv[0]), y: place(pts[i].y + mv[1]) };
  }
  const add = () => { if (n < MAX_N) pts.push({ ...NEXT[n - 3 >= 0 ? n - 3 : 0] }); };
  const remove = () => { if (n > MIN_N) pts.pop(); };
  const reset = () => { pts = START.map((p) => ({ ...p })); cMine = 1; mMine = 1; };
  const sameX = () => { pts = [{ x: 2, y: 1 }, { x: 2, y: 3 }, { x: 2, y: 2 }]; };
  const twoPts = () => { pts = [{ x: 1, y: 1 }, { x: 4, y: 3 }]; };
  const copyBest = () => { cMine = clamp(snap(c, 0.05), -3, 7); mMine = clamp(snap(m, 0.05), -3, 3); };
  const vec = (v: number[]) => `(${v.map((x) => fmt(x, 3)).join(', ')})`;
</script>

<div class="widget lsq-widget">
  <p class="widget-title">Fit a line to the points</p>
  <div class="square">
    <Plot x={[-0.5, 6.5]} y={[-0.5, 6.5]} aspect={1} maxHeight={520} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      xLabel="x" yLabel="y"
      label={`${n} data points. ${degenerate ? 'All have the same x, so there is no single best line.' : `The best line is y = ${fmt(c, 3)} + ${fmt(m, 3)} x with a sum of squared residuals of ${fmt(ssr, 3)}.`}`}>
      {#snippet children(s)}
        {@const xl = s.ix(s.box.left)}
        {@const xr = s.ix(s.box.right)}
        {#if degenerate}
          {#each [-1, 0, 1] as slope (slope)}
            <line class="fan" x1={s.sx(xl)} y1={s.sy(ybar + slope * (xl - pts[0].x))} x2={s.sx(xr)} y2={s.sy(ybar + slope * (xr - pts[0].x))} data-testid="lsq-fan" />
          {/each}
        {:else}
          <line class="best" x1={s.sx(xl)} y1={s.sy(c + m * xl)} x2={s.sx(xr)} y2={s.sy(c + m * xr)} data-testid="lsq-best-line" />
        {/if}
        {#if showMine}
          <line class="mine" x1={s.sx(xl)} y1={s.sy(cMine + mMine * xl)} x2={s.sx(xr)} y2={s.sy(cMine + mMine * xr)} data-testid="lsq-mine-line" />
          {#each pts as p, i (i)}
            <line class="rmine" x1={s.sx(p.x) + 5} y1={s.sy(p.y)} x2={s.sx(p.x) + 5} y2={s.sy(cMine + mMine * p.x)} />
          {/each}
        {/if}
        {#each pts as p, i (i)}
          <line class="rbest" x1={s.sx(p.x)} y1={s.sy(p.y)} x2={s.sx(p.x)} y2={s.sy(fitted[i])} data-testid="lsq-residual" />
        {/each}
        {#each pts as p, i (i)}
          <g class="handle" tabindex="0" role="button" data-testid={`lsq-point-${i}`}
            aria-label={`Data point ${i + 1} at (${fmt(p.x)}, ${fmt(p.y)}). Drag, or use the arrow keys to move it.`}
            onkeydown={(ev) => keyMove(i, ev)}
            {@attach draggable(() => s, (x, y) => { pts[i] = { x: place(x), y: place(y) }; })}>
            <circle cx={s.sx(p.x)} cy={s.sy(p.y)} r="22" fill="transparent" />
            <circle class="pt" cx={s.sx(p.x)} cy={s.sy(p.y)} r="8" />
          </g>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="legend" aria-hidden="false">
    <span><svg width="34" height="10" aria-hidden="true"><line x1="1" y1="5" x2="33" y2="5" class="best" /></svg> best line</span>
    <span><svg width="34" height="10" aria-hidden="true"><line x1="1" y1="5" x2="33" y2="5" class="mine" /></svg> your line</span>
    <span><svg width="34" height="10" aria-hidden="true"><line x1="17" y1="1" x2="17" y2="9" class="rbest" /></svg> residuals of the best line</span>
  </div>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="lsq-add" onclick={add} disabled={n >= MAX_N}>Add a point</button>
    <button class="btn btn-small" type="button" data-testid="lsq-remove" onclick={remove} disabled={n <= MIN_N}>Remove the last point</button>
    <button class="btn btn-small" type="button" data-testid="lsq-samex" onclick={sameX}>All the same x</button>
    <button class="btn btn-small" type="button" data-testid="lsq-two" onclick={twoPts}>Two points</button>
    <button class="btn btn-small" type="button" data-testid="lsq-reset" onclick={reset}>Reset</button>
  </div>
  <div class="widget-row">
    <label class="chk"><input type="checkbox" data-testid="lsq-show-mine" bind:checked={showMine} /> Show my own line</label>
    <button class="btn btn-small" type="button" data-testid="lsq-copy" onclick={copyBest} disabled={!showMine}>Copy the best line into mine</button>
  </div>
  {#if showMine}
    <div class="sliders">
      <Slider label="My intercept c" bind:value={cMine} min={-3} max={7} step={0.05} />
      <Slider label="My slope m" bind:value={mMine} min={-3} max={3} step={0.05} />
    </div>
  {/if}

  <div class="readouts two">
    <div class="full" data-testid="lsq-best">
      {#if degenerate}Best line: not unique (any line through ({fmt(pts[0].x)}, {fmt(ybar, 3)})){:else}Best line: <b>y = {fmt(c, 3)} + {fmt(m, 3)} x</b>{/if}
    </div>
    <div class="full" data-testid="lsq-ssr">Smallest sum of squared residuals = {fmt(ssr, 3)}</div>
    {#if showMine}
      <div class="full" data-testid="lsq-mine">Your line y = {fmt(cMine)} + {fmt(mMine)} x: sum of squared residuals = <b>{fmt(ssrMine, 3)}</b> (best + {fmt(gap, 3)}; the formula ‖A(w − ŵ)‖² gives {fmt(gapPyth, 3)})</div>
    {/if}
    <div data-testid="lsq-sumres">Σ residuals = {fmt(sumRes, 3)}</div>
    <div data-testid="lsq-sumxres">Σ x · residual = {fmt(sumXRes, 3)}</div>
    <div class="full" data-testid="lsq-dataspace">
      In “data space” (one axis per point): x = {vec(pts.map((p) => p.x))}, y = {vec(pts.map((p) => p.y))}, fitted ŷ = {vec(fitted)}, residual e = {vec(res)}
    </div>
  </div>
  <p class="status" data-testid="lsq-status" aria-live="polite">{status}</p>
  {#if showMine}<p class="status" class:good={isBest} data-testid="lsq-mine-status" aria-live="polite">{mineStatus}</p>{/if}
  <p class="widget-hint">Drag a point (or Tab to it and use the arrow keys). The vertical segments are the residuals: how far each point is above or below the line. Least squares minimises the sum of their <em>squares</em>, not their perpendicular distances to the line. The centre of the points, ({fmt(xbar, 2)}, {fmt(ybar, 2)}), lies on the best line (when there is one).</p>
</div>

<style>
  .square { max-width: 520px; margin: 0 auto; }
  .best { stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; }
  .fan { stroke: var(--c-value); stroke-width: 2; opacity: 0.45; }
  .mine { stroke: var(--c-second); stroke-width: 2.5; stroke-dasharray: 7 5; }
  .rbest { stroke: var(--c-bad); stroke-width: 2.5; }
  .rmine { stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 3 3; }
  .pt { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2.5; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; justify-content: center; font-size: 0.82rem; color: var(--text-muted); margin-top: 0.3rem; }
  .legend span { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sliders { display: grid; gap: 0.2rem 1.25rem; margin-top: 0.4rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr; } }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .readouts div { overflow-wrap: anywhere; }
  button[disabled] { opacity: 0.5; cursor: not-allowed; }
</style>
