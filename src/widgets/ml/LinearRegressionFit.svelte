<script lang="ts">
  // P3.A2: drag the points; the least-squares line, the residuals, w, b, MSE and R² update live.
  // Optional: squares on the residuals, and gradient descent walking towards the same line from (w, b) = (1, 0).
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt, snap } from '../kit/math';
  import {
    P02_POINTS, CLEAN_POINTS, OUTLIER_POINTS, GD_START,
    fitLine, mse, r2, residuals, gradient, gdStep, lambdaMax, type Pt,
  } from './linearRegressionFns';

  const XR: [number, number] = [0, 6];
  const YR: [number, number] = [-1, 9];
  const STEP = 0.25, MIN_N = 2, MAX_N = 8;
  const EXTRA: Pt[] = [{ x: 4, y: 5 }, { x: 5, y: 6 }, { x: 0.5, y: 1 }, { x: 5.5, y: 7 }, { x: 2.5, y: 2 }];

  let pts = $state<Pt[]>(P02_POINTS.map((p) => ({ ...p })));
  let squares = $state(false);
  let gdOn = $state(false);
  let eta = $state(0.05);
  let gw = $state(GD_START.w);
  let gb = $state(GD_START.b);
  let steps = $state(0);

  const n = $derived(pts.length);
  const fit = $derived(fitLine(pts));
  const res = $derived(fit.ok ? residuals(pts, fit.w, fit.b) : []);
  const bestMse = $derived(fit.ok ? mse(pts, fit.w, fit.b) : mse(pts, 0, fit.b));
  const bestR2 = $derived(fit.ok ? r2(pts, fit.w, fit.b) : null);
  const gdMse = $derived(mse(pts, gw, gb));
  const gdR2 = $derived(r2(pts, gw, gb));
  const grad = $derived(gradient(pts, gw, gb));
  const lmax = $derived(lambdaMax(pts));
  const etaLimit = $derived(2 / lmax);
  const diverged = $derived(!Number.isFinite(gdMse) || gdMse > 1e6);
  const gdShown = $derived(gdOn && !diverged);

  const place = (v: number, r: [number, number]) => clamp(snap(v, STEP), r[0], r[1]);
  function keyMove(i: number, ev: KeyboardEvent) {
    const k = ev.shiftKey ? 4 * STEP : STEP;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-k, 0], ArrowRight: [k, 0], ArrowUp: [0, k], ArrowDown: [0, -k] };
    const mv = moves[ev.key];
    if (!mv) return;
    ev.preventDefault();
    pts[i] = { x: place(pts[i].x + mv[0], XR), y: place(pts[i].y + mv[1], YR) };
  }
  const resetGd = () => { gw = GD_START.w; gb = GD_START.b; steps = 0; };
  function doSteps(k: number) {
    for (let i = 0; i < k; i++) {
      const [w2, b2] = gdStep(pts, gw, gb, eta);
      gw = w2; gb = b2; steps += 1;
      if (!Number.isFinite(w2 + b2) || mse(pts, w2, b2) > 1e6) break;
    }
  }
  const setPts = (p: Pt[]) => { pts = p.map((q) => ({ ...q })); resetGd(); };
  const add = () => { if (n < MAX_N) pts.push({ ...EXTRA[(n - 3 + EXTRA.length * 2) % EXTRA.length] }); };
  const remove = () => { if (n > MIN_N) pts.pop(); };

  const ptsText = $derived(pts.map((p) => `(${fmt(p.x)}, ${fmt(p.y)})`).join(', '));
  const status = $derived.by(() => {
    if (!fit.ok) return 'All the points have the same x, so no single slope is best: every line through their mean height fits equally well. Move a point sideways.';
    if (bestMse < 1e-9) return 'The points lie on one line, so every residual is 0 and the MSE is 0.';
    return `Best line: ŷ = ${fmt(fit.w, 3)} x ${fit.b < 0 ? '−' : '+'} ${fmt(Math.abs(fit.b), 3)}, with MSE ${fmt(bestMse, 3)}${bestR2 === null ? '' : ` and R² ${fmt(bestR2, 3)}`}.`;
  });
  const gdStatus = $derived.by(() => {
    if (!gdOn) return '';
    if (diverged) return `The loss has blown up (η = ${fmt(eta)} is above the stable limit ${fmt(etaLimit, 3)} for these points). Press Restart, or lower η.`;
    if (!fit.ok) return 'Gradient descent still moves, but with all x equal there is no single best line to reach.';
    const d = Math.hypot(gw - fit.w, gb - fit.b);
    if (d < 0.005) return `After ${steps} steps gradient descent is within 0.005 of the least-squares weights.`;
    return `After ${steps} step${steps === 1 ? '' : 's'}, gradient descent is ${fmt(d, 3)} away from the least-squares weights (w, b).`;
  });
  const plotLabel = $derived(`${n} data points ${ptsText}. ${fit.ok ? `The least-squares line is y = ${fmt(fit.w, 3)} x + ${fmt(fit.b, 3)}, MSE ${fmt(bestMse, 3)}.` : 'All x are equal, so there is no single best line.'}`);
  const px = (v: number) => clamp(v, -1e4, 1e4);
</script>

<div class="widget lrf-widget" data-testid="lrf-root">
  <p class="widget-title">Fit a line: drag the points</p>
  <div class="square">
    <Plot x={XR} y={YR} aspect={0.95} maxHeight={460} axesAtZero pad={{ top: 10, right: 12, bottom: 10, left: 10 }} xLabel="x" yLabel="y" label={plotLabel}>
      {#snippet children(s)}
        {@const xl = s.ix(s.box.left)}
        {@const xr = s.ix(s.box.right)}
        {#if fit.ok && squares}
          {#each pts as p, i (i)}
            {@const side = Math.abs(res[i]) * Math.abs(s.sy(1) - s.sy(0))}
            <rect class="sq" x={p.x > 3 ? s.sx(p.x) - side : s.sx(p.x)} y={s.sy(Math.max(p.y, p.y - res[i]))} width={side} height={side} data-testid="lrf-square" />
          {/each}
        {/if}
        {#if fit.ok}
          <line class="best" x1={s.sx(xl)} y1={px(s.sy(fit.w * xl + fit.b))} x2={s.sx(xr)} y2={px(s.sy(fit.w * xr + fit.b))} data-testid="lrf-best-line" />
          {#each pts as p, i (i)}
            <line class="resid" x1={s.sx(p.x)} y1={s.sy(p.y)} x2={s.sx(p.x)} y2={s.sy(p.y - res[i])} data-testid="lrf-residual" />
          {/each}
        {:else}
          <line class="best flat" x1={s.sx(xl)} y1={s.sy(fit.b)} x2={s.sx(xr)} y2={s.sy(fit.b)} />
        {/if}
        {#if gdShown}
          <line class="gdline" x1={s.sx(xl)} y1={px(s.sy(gw * xl + gb))} x2={s.sx(xr)} y2={px(s.sy(gw * xr + gb))} data-testid="lrf-gd-line" />
        {/if}
        {#each pts as p, i (i)}
          <g class="handle" tabindex="0" role="button" data-testid={`lrf-point-${i}`}
            aria-label={`Data point ${i + 1} at (${fmt(p.x)}, ${fmt(p.y)}). Drag, or use the arrow keys to move it; hold Shift for bigger steps.`}
            onkeydown={(ev) => keyMove(i, ev)}
            {@attach draggable(() => s, (x, y) => { pts[i] = { x: place(x, XR), y: place(y, YR) }; })}>
            <circle cx={s.sx(p.x)} cy={s.sy(p.y)} r="22" fill="transparent" />
            <circle class="pt" cx={s.sx(p.x)} cy={s.sy(p.y)} r="8" />
          </g>
        {/each}
      {/snippet}
    </Plot>
  </div>

  <div class="legend">
    <span><svg width="34" height="10" aria-hidden="true"><line x1="1" y1="5" x2="33" y2="5" class="best" /></svg> least-squares line</span>
    <span><svg width="34" height="10" aria-hidden="true"><line x1="17" y1="1" x2="17" y2="9" class="resid" /></svg> residuals</span>
    {#if gdShown}<span><svg width="34" height="10" aria-hidden="true"><line x1="1" y1="5" x2="33" y2="5" class="gdline" /></svg> gradient descent line</span>{/if}
  </div>

  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="lrf-add" onclick={add} disabled={n >= MAX_N}>Add point</button>
    <button class="btn btn-small" type="button" data-testid="lrf-remove" onclick={remove} disabled={n <= MIN_N}>Remove point</button>
    <button class="btn btn-small" type="button" data-testid="lrf-reset" onclick={() => setPts(P02_POINTS)}>P0.2 points</button>
  </div>
  <div class="widget-row">
    <button class="btn btn-small" type="button" data-testid="lrf-clean" onclick={() => setPts(CLEAN_POINTS)}>6 near a line</button>
    <button class="btn btn-small" type="button" data-testid="lrf-outlier" onclick={() => setPts(OUTLIER_POINTS)}>Last one moved</button>
    <label class="chk"><input type="checkbox" data-testid="lrf-squares" bind:checked={squares} /> Show the squares</label>
    <label class="chk"><input type="checkbox" data-testid="lrf-gd" bind:checked={gdOn} /> Gradient descent</label>
  </div>

  {#if gdOn}
    <div class="gdbox">
      <Slider label="Learning rate η" bind:value={eta} min={0.01} max={0.25} step={0.01} />
      <div class="widget-row">
        <button class="btn btn-small" type="button" data-testid="lrf-step1" onclick={() => doSteps(1)} disabled={diverged}>1 step</button>
        <button class="btn btn-small" type="button" data-testid="lrf-step10" onclick={() => doSteps(10)} disabled={diverged}>10 steps</button>
        <button class="btn btn-small" type="button" data-testid="lrf-step200" onclick={() => doSteps(200)} disabled={diverged}>200 steps</button>
        <button class="btn btn-small" type="button" data-testid="lrf-restart" onclick={resetGd}>Restart at w = 1, b = 0</button>
      </div>
    </div>
  {/if}

  <div class="readouts two">
    <div class="full c-value">Least squares: w = <b data-testid="lrf-w">{fit.ok ? fmt(fit.w, 3) : '—'}</b>, b = <b data-testid="lrf-b">{fmt(fit.b, 3)}</b></div>
    <div>MSE = <b data-testid="lrf-mse">{fmt(bestMse, 3)}</b></div>
    <div>R² = <b data-testid="lrf-r2">{bestR2 === null || !fit.ok ? '—' : fmt(bestR2, 3)}</b></div>
    {#if gdOn}
      <div class="full c-second">Gradient descent: w = <b data-testid="lrf-gd-w">{diverged ? '—' : fmt(gw, 3)}</b>, b = <b data-testid="lrf-gd-b">{diverged ? '—' : fmt(gb, 3)}</b>, step <b data-testid="lrf-gd-steps">{steps}</b></div>
      <div>MSE = <b data-testid="lrf-gd-mse">{diverged ? '—' : fmt(gdMse, 3)}</b></div>
      <div>R² = <b data-testid="lrf-gd-r2">{diverged || gdR2 === null ? '—' : fmt(gdR2, 3)}</b></div>
      <div class="full c-grad">Gradient = (<span data-testid="lrf-grad">{diverged ? '—' : `${fmt(grad[0], 3)}, ${fmt(grad[1], 3)}`}</span>); stable only for η below <span data-testid="lrf-limit">{fmt(etaLimit, 3)}</span></div>
    {/if}
  </div>
  <p class="status" data-testid="lrf-status" aria-live="polite">{status}</p>
  {#if gdOn}<p class="status" class:good={!diverged && fit.ok && Math.hypot(gw - fit.w, gb - fit.b) < 0.005} class:bad={diverged} data-testid="lrf-gd-status" aria-live="polite">{gdStatus}</p>{/if}
  <p class="widget-hint">Drag a point, or Tab to it and use the arrow keys (Shift for larger steps). Red segments are the residuals (vertical gaps between each point and the line). With “Show the squares” on, each residual gets a square of the same side: the MSE is the average area of the squares.</p>
</div>

<style>
  .square { max-width: 560px; margin: 0 auto; }
  .best { stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; }
  .best.flat { opacity: 0.35; stroke-dasharray: 6 5; }
  .gdline { stroke: var(--c-second); stroke-width: 2.5; stroke-dasharray: 7 5; }
  .resid { stroke: var(--c-bad); stroke-width: 2.5; }
  .sq { fill: var(--c-bad); fill-opacity: 0.16; stroke: var(--c-bad); stroke-width: 1; stroke-opacity: 0.6; pointer-events: none; }
  .pt { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2.5; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; justify-content: center; font-size: 0.82rem; color: var(--text-muted); margin-top: 0.3rem; }
  .legend span { display: inline-flex; align-items: center; gap: 0.35rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .gdbox { margin-top: 0.5rem; padding: 0 0.25rem; }
  .readouts div { overflow-wrap: anywhere; }
</style>
