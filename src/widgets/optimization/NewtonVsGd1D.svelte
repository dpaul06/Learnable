<script lang="ts">
  // P1.F6: Newton's method against gradient descent on one-variable functions. Both start at the same x.
  // Newton (pink squares) jumps to the extreme point of the parabola that matches f, f' and f'' at its current x;
  // gradient descent (blue dots) steps by -eta f'. The error chart is |x - x*| on a log scale.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt } from '../kit/math';
  import {
    FNS, N_STEPS, TOL, ERR_FLOOR, ESCAPE, FLOOR_H, ARMIJO,
    runGD, runNewton, newtonStep, errAt, reach, uphill, bouncing, fx, fe, type Fn, type Run,
  } from './newtonVsGdFns';

  let { initial = 'exp' }: { initial?: string } = $props();

  const first = FNS.find((f) => f.key === initial) ?? FNS[1];
  let fnKey = $state(first.key);
  const F = $derived(FNS.find((f) => f.key === fnKey)!);
  let x0 = $state(first.start);
  let eta = $state(0.1);
  let damped = $state(false);
  let t = $state(N_STEPS);
  let lite = $state(false);
  let reduced = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);

  const gd = $derived(runGD(F, x0, eta));
  const nw = $derived(runNewton(F, x0, damped));
  const tg = $derived(Math.min(t, gd.xs.length - 1));
  const tn = $derived(Math.min(t, nw.xs.length - 1));
  const xg = $derived(gd.xs[tg]);
  const xn = $derived(nw.xs[tn]);
  const gdOut = $derived(gd.stop === 'escaped' && t >= gd.xs.length);
  const nwOut = $derived(nw.stop === 'escaped' && t >= nw.xs.length);
  const nwUndef = $derived(nw.stop === 'undefined' && t >= nw.xs.length);

  function showAll() { clearInterval(timer); t = N_STEPS; }
  function play() {
    clearInterval(timer);
    if (!animOK) { t = N_STEPS; return; }
    t = 0;
    timer = setInterval(() => {
      if (t >= N_STEPS) clearInterval(timer);
      else t += 1;
    }, 650);
  }
  function stepOnce() { clearInterval(timer); t = Math.min(N_STEPS, t + 1); }
  function reset() { clearInterval(timer); t = 0; }
  function chooseFn(key: string) {
    const f = FNS.find((g) => g.key === key)!;
    fnKey = key;
    x0 = f.start;
    showAll();
  }
  function setX0(v: number) {
    x0 = +clamp(v, F.x[0] + 0.1, F.x[1] - 0.1).toFixed(2);
    showAll();
  }
  const etaStarRounded = $derived(Math.round(F.etaStar * 200) / 200);

  // ------------------------------------------------------------------ one Newton step at the Newton point
  const gN = $derived(F.df(xn));
  const hN = $derived(F.d2(xn));
  const rawStep = $derived(hN === 0 ? NaN : -gN / hN);
  const nextN = $derived(newtonStep(F, xn, damped));
  const gG = $derived(F.df(xg));
  const hG = $derived(F.d2(xg));

  // ------------------------------------------------------------------ status text
  const stepSizeTxt = (v: number) => (Number.isFinite(v) ? fx(v) : 'undefined');
  const status = $derived.by(() => {
    const parts: string[] = [];
    let cls = '';
    // Newton
    if (nwOut) {
      parts.push(`Newton (pink): at step ${nw.stopAt} the jump took x past 1,000,000, so this path stops. Each jump landed farther from the minimum than the one before.`);
      cls = 'bad';
    } else if (nwUndef) {
      parts.push('Newton (pink): f″ = 0 here, so the parabola has no top or bottom and the step −f′/f″ is undefined.');
      cls = 'bad';
    } else if (Math.abs(gN) < 1e-7 && hN > 0) {
      parts.push(`Newton (pink) has reached a minimum at x = ${fx(xn)}: f′ = 0 and f″ = ${fx(hN)} is positive.`);
      cls = 'good';
    } else if (Math.abs(gN) < 1e-7 && hN < 0) {
      parts.push(`Newton (pink) has landed on a maximum at x = ${fx(xn)}: f′ = 0, but f″ = ${fx(hN)} is negative. Newton's method looks for f′ = 0 and cannot tell a maximum from a minimum.`);
      cls = 'warn';
    } else if (bouncing(nw, tn)) {
      parts.push(`Newton (pink) is bouncing back and forth, now at x = ${fx(xn)}, and does not settle.`);
      cls = 'bad';
    } else if (hN < 0) {
      parts.push(damped
        ? `Newton (pink), damped: f″ = ${fx(hN)} is negative, so the plain step would go to the top of the parabola. The damped rule uses |f″|, so the step goes downhill.`
        : `Newton (pink): f″ = ${fx(hN)} is negative here. The parabola opens downward, so Newton's step goes to its top, a maximum of the model and not a minimum.`);
      cls = damped ? '' : 'warn';
    } else if (hN === 0) {
      parts.push('Newton (pink): f″ = 0 here, so the parabola has no bottom and the step −f′/f″ is undefined.');
      cls = 'bad';
    } else if (Math.abs(rawStep) > 2 * (F.x[1] - F.x[0])) {
      parts.push(damped
        ? `Newton (pink), damped: f″ = ${fx(hN)} is tiny, so the plain step ${fx(rawStep)} would be enormous. The damped rule divides by at least ${FLOOR_H} and then shortens the step until f drops (here by a factor ${fx(nextN.t)}).`
        : `Newton (pink): f″ = ${fx(hN)} is tiny next to f′ = ${fx(gN)}, so the step −f′/f″ = ${fx(rawStep)} is enormous.`);
      cls = damped ? '' : 'warn';
    } else {
      parts.push(`Newton (pink), step ${tn}: x = ${fx(xn)}. The parabola's bottom is at x = ${fx(xn + rawStep)}${damped && nextN.t < 1 ? `; damped, the step is shortened by a factor ${fx(nextN.t)}` : ''}.`);
    }
    // Gradient descent
    if (gdOut) {
      parts.push(`Gradient descent (blue) diverged: at step ${gd.stopAt} x passed 1,000,000 and the path stops.`);
      cls = 'bad';
    } else if (errAt(F, xg) < TOL) {
      parts.push(`Gradient descent (blue) is within ${fe(TOL)} of the minimum at step ${tg}.`);
    } else if (hG > 0 && eta > 2 / hG) {
      parts.push(`Gradient descent (blue): η = ${fmt(eta, 3)} is above 2/f″ = ${fx(2 / hG)} at the blue point, so its steps overshoot by more each time here.`);
      if (cls !== 'bad') cls = 'warn';
    } else {
      parts.push(`Gradient descent (blue), step ${tg}: x = ${fx(xg)}, error ${fe(errAt(F, xg))}.`);
    }
    return { cls, text: parts.join(' ') };
  });

  // ------------------------------------------------------------------ plot drawing
  const curve = $derived.by(() => {
    const pts: [number, number][] = [];
    const n = 160;
    for (let i = 0; i <= n; i++) {
      const xv = F.x[0] + ((F.x[1] - F.x[0]) * i) / n;
      pts.push([xv, F.f(xv)]);
    }
    return pts;
  });
  const parabola = $derived.by(() => {
    const f0 = F.f(xn);
    const pts: [number, number][] = [];
    const n = 100;
    for (let i = 0; i <= n; i++) {
      const u = F.x[0] + ((F.x[1] - F.x[0]) * i) / n;
      const d = u - xn;
      pts.push([u, clamp(f0 + gN * d + 0.5 * hN * d * d, -1e4, 1e4)]);
    }
    return pts;
  });
  const vertex = $derived.by(() => {
    if (!(hN !== 0) || !Number.isFinite(rawStep)) return null;
    const u = xn + rawStep;
    return { u, v: F.f(xn) - (gN * gN) / (2 * hN), max: hN < 0 };
  });
  const inX = (v: number) => Number.isFinite(v) && v >= F.x[0] && v <= F.x[1];
  const inView = (v: number) => inX(v) && Number.isFinite(F.f(v)) && F.f(v) >= F.y[0] - 5 * (F.y[1] - F.y[0]) && F.f(v) <= F.y[1] + 5 * (F.y[1] - F.y[0]);
  const offNote = $derived.by(() => {
    const off = (r: Run, k: number) => r.xs.slice(0, k + 1).some((v) => !inX(v));
    return off(gd, tg) || off(nw, tn);
  });

  // ------------------------------------------------------------------ error chart
  const logErr = (v: number) => Math.log10(Math.max(errAt(F, v), ERR_FLOOR));
  const rows = $derived(Array.from({ length: t + 1 }, (_, k) => k));
  const cellX = (r: Run, k: number) => (k < r.xs.length ? fx(r.xs[k]) : k === r.stopAt && r.stop === 'escaped' ? 'huge' : k === r.stopAt ? 'undef.' : '—');
  const cellE = (r: Run, k: number) => (k < r.xs.length ? fe(errAt(F, r.xs[k])) : k === r.stopAt && r.stop === 'escaped' ? 'huge' : '—');

  const reachG = $derived(reach(F, gd));
  const reachN = $derived(reach(F, nw));
  const upG = $derived(uphill(F, gd));
  const upN = $derived(uphill(F, nw));
  const stepsTxt = (r: number | null, run: Run) => (r !== null ? `step ${r}` : run.stop === 'escaped' ? `diverged at step ${run.stopAt}` : `not within ${N_STEPS} steps`);

  const ariaPlot = $derived(`Plot of ${F.tex}. Gradient descent is at x = ${fx(xg)} and Newton's method at x = ${fx(xn)} after ${t} steps.`);
  const ariaChart = $derived(`Chart of log10 of the distance to the minimum against the step number. At step ${tg}: gradient descent ${fe(errAt(F, xg))}, Newton ${fe(errAt(F, xn))}.`);

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });
</script>

<div class="widget nd-widget" data-fn={fnKey} data-lite={lite} data-t={t}>
  <div class="widget-row" role="group" aria-label="Function to minimize">
    {#each FNS as f (f.key)}
      <button type="button" class="btn btn-small" aria-pressed={fnKey === f.key} class:active={fnKey === f.key} data-testid={`nd-fn-${f.key}`} onclick={() => chooseFn(f.key)}>{f.name}</button>
    {/each}
  </div>
  <p class="fn-note" data-testid="nd-note"><b>{F.tex}.</b> {F.note}</p>

  <Plot x={F.x} y={F.y} aspect={0.8} minHeight={250} maxHeight={380} xLabel="x" yLabel="f(x)" label={ariaPlot}>
    {#snippet children(s)}
      <polyline class="curve" points={curve.map(([a, b]) => `${s.sx(a).toFixed(1)},${s.sy(b).toFixed(1)}`).join(' ')} />

      <!-- Newton's parabola at the pink point -->
      <polyline class="parab" data-testid="nd-parabola" points={parabola.map(([a, b]) => `${s.sx(a).toFixed(1)},${s.sy(b).toFixed(1)}`).join(' ')} />
      {#if vertex && inX(vertex.u) && Number.isFinite(vertex.v)}
        <path class="vertex" data-testid="nd-vertex" d={`M${s.sx(vertex.u)} ${s.sy(vertex.v) - 7}L${s.sx(vertex.u) + 7} ${s.sy(vertex.v)}L${s.sx(vertex.u)} ${s.sy(vertex.v) + 7}L${s.sx(vertex.u) - 7} ${s.sy(vertex.v)}Z`} />
      {/if}

      <!-- paths -->
      {#each gd.xs.slice(0, tg + 1) as a, i (i)}
        {#if i > 0 && inView(gd.xs[i - 1]) && inView(a)}
          <line class="trail-g" x1={s.sx(gd.xs[i - 1])} y1={s.sy(F.f(gd.xs[i - 1]))} x2={s.sx(a)} y2={s.sy(F.f(a))} />
        {/if}
      {/each}
      {#each nw.xs.slice(0, tn + 1) as a, i (i)}
        {#if i > 0 && inView(nw.xs[i - 1]) && inView(a)}
          <line class="trail-n" x1={s.sx(nw.xs[i - 1])} y1={s.sy(F.f(nw.xs[i - 1]))} x2={s.sx(a)} y2={s.sy(F.f(a))} />
        {/if}
      {/each}
      {#each gd.xs.slice(0, tg + 1) as a, i (i)}
        {#if inView(a)}<circle class="d-g" cx={s.sx(a)} cy={s.sy(F.f(a))} r={i === tg ? 5.5 : 3.6} />{/if}
      {/each}
      {#each nw.xs.slice(0, tn + 1) as a, i (i)}
        {#if inView(a)}<rect class="d-n" x={s.sx(a) - (i === tn ? 5.5 : 3.6)} y={s.sy(F.f(a)) - (i === tn ? 5.5 : 3.6)} width={i === tn ? 11 : 7.2} height={i === tn ? 11 : 7.2} />{/if}
      {/each}

      <!-- GD's tangent (orange) and the two next steps drawn along the bottom edge -->
      {#if inView(xg) && Number.isFinite(gG) && !gdOut}
        {@const dx = (F.x[1] - F.x[0]) * 0.07}
        <line class="tangent" x1={s.sx(xg - dx)} y1={s.sy(F.f(xg) - gG * dx)} x2={s.sx(xg + dx)} y2={s.sy(F.f(xg) + gG * dx)} />
      {/if}
      {#if inX(xg) && !gdOut}
        {@const nx = clamp(xg - eta * gG, F.x[0], F.x[1])}
        {#if Math.abs(s.sx(nx) - s.sx(xg)) > 3}<line class="arr-g" data-testid="nd-arrow-g" x1={s.sx(xg)} x2={s.sx(nx)} y1={s.box.bottom - 24} y2={s.box.bottom - 24} marker-end="url(#nd-head-g)" />{/if}
      {/if}
      {#if inX(xn) && !nwOut && !nwUndef && Number.isFinite(nextN.next)}
        {@const nx = clamp(nextN.next, F.x[0], F.x[1])}
        {#if Math.abs(s.sx(nx) - s.sx(xn)) > 3}<line class="arr-n" data-testid="nd-arrow-n" x1={s.sx(xn)} x2={s.sx(nx)} y1={s.box.bottom - 10} y2={s.box.bottom - 10} marker-end="url(#nd-head-n)" />{/if}
      {/if}
      <defs>
        <marker id="nd-head-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" class="ah-g" /></marker>
        <marker id="nd-head-n" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" class="ah-n" /></marker>
      </defs>

      <!-- start handle -->
      {#if inX(x0)}
        <g class="handle" tabindex="0" role="slider" aria-label="Starting point x0. Drag along the curve, or use the left and right arrow keys."
          aria-valuemin={F.x[0]} aria-valuemax={F.x[1]} aria-valuenow={x0} data-testid="nd-handle"
          onkeydown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setX0(x0 + (e.key === 'ArrowLeft' ? -0.05 : 0.05)); } }}
          {@attach draggable(() => s, (px) => setX0(px))}>
          <circle cx={s.sx(x0)} cy={clamp(s.sy(F.f(x0)), s.box.top, s.box.bottom)} r="22" fill="transparent" />
          <circle class="start-ring" cx={s.sx(x0)} cy={clamp(s.sy(F.f(x0)), s.box.top, s.box.bottom)} r="10" />
        </g>
      {/if}
    {/snippet}
  </Plot>
  <div class="legend">
    <span class="sw"><svg width="30" height="14" aria-hidden="true"><line x1="2" y1="7" x2="28" y2="7" class="trail-g" /><circle cx="15" cy="7" r="3.6" class="d-g" /></svg> gradient descent (dots)</span>
    <span class="sw"><svg width="30" height="14" aria-hidden="true"><line x1="2" y1="7" x2="28" y2="7" class="trail-n" /><rect x="11.4" y="3.4" width="7.2" height="7.2" class="d-n" /></svg> Newton (squares)</span>
    <span class="sw"><svg width="30" height="14" aria-hidden="true"><line x1="1" y1="11" x2="29" y2="11" class="parab" /></svg> Newton's parabola at its square</span>
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><path d="M7 1L13 7L7 13L1 7Z" class="vertex" /></svg> its bottom (or top)</span>
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" class="start-ring" /></svg> start (drag it)</span>
  </div>
  <p class="widget-hint">Short arrows along the bottom edge: orange is the gradient step, pink the Newton step. Orange segment: the tangent at the blue dot.{#if offNote}{' '}Points outside the plot are not drawn; the table has them.{/if}</p>

  <p class={`status ${status.cls}`} aria-live="polite" data-testid="nd-status">{status.text}</p>

  <div class="widget-controls two">
    <Slider label="Start x₀" bind:value={x0} min={+(F.x[0] + 0.1).toFixed(2)} max={+(F.x[1] - 0.1).toFixed(2)} step={0.05} digits={2} oninput={showAll} />
    <Slider label="Gradient descent step size η" bind:value={eta} min={0.01} max={1.2} step={0.005} digits={3} oninput={showAll} />
  </div>
  <div class="widget-row opts" role="group" aria-label="Options">
    <button type="button" class="btn btn-small" data-testid="nd-eta-star" onclick={() => { eta = etaStarRounded; showAll(); }}>Set η ≈ 1/f″ at the minimum ({fmt(etaStarRounded, 3)})</button>
    <label class="chk"><input type="checkbox" bind:checked={damped} data-testid="nd-damped" onchange={showAll} /> Damped Newton (a fix)</label>
  </div>
  {#if damped}
    <p class="widget-hint" data-testid="nd-damped-note">Damped Newton: the direction is −f′/max(|f″|, {FLOOR_H}), so a negative f″ no longer flips it uphill and a tiny f″ does not blow it up. Then the step is halved, up to 30 times, until f drops by at least {ARMIJO}·(step)·|f′·direction|.</p>
  {/if}
  <div class="widget-row" aria-label="Playback">
    <button type="button" class="btn btn-small" data-testid="nd-play" onclick={play} disabled={!animOK}>Play</button>
    <button type="button" class="btn btn-small" data-testid="nd-step" onclick={stepOnce}>Step +1</button>
    <button type="button" class="btn btn-small" data-testid="nd-reset" onclick={reset}>Back to start</button>
    <button type="button" class="btn btn-small" data-testid="nd-all" onclick={showAll}>Show all</button>
  </div>
  <div class="widget-controls">
    <Slider label="Step shown" bind:value={t} min={0} max={N_STEPS} step={1} digits={0} oninput={() => clearInterval(timer)} />
  </div>

  <p class="chart-title" data-testid="nd-ytitle">Vertical axis: log₁₀ |x − x*|, the distance to the minimum on a log scale (lower is better)</p>
  <Plot x={[0, N_STEPS]} y={[-16.5, 2]} aspect={0.5} minHeight={150} maxHeight={220} label={ariaChart}
    pad={{ top: 14, right: 14, bottom: 30, left: 34 }}>
    {#snippet children(s)}
      <polyline class="trail-g" data-testid="nd-chart-g" points={gd.xs.slice(0, tg + 1).map((v, i) => `${s.sx(i)},${s.sy(clamp(logErr(v), -16.5, 2))}`).join(' ')} />
      <polyline class="trail-n" data-testid="nd-chart-n" points={nw.xs.slice(0, tn + 1).map((v, i) => `${s.sx(i)},${s.sy(clamp(logErr(v), -16.5, 2))}`).join(' ')} />
      {#each gd.xs.slice(0, tg + 1) as v, i (i)}<circle class="d-g" cx={s.sx(i)} cy={s.sy(clamp(logErr(v), -16.5, 2))} r="3" />{/each}
      {#each nw.xs.slice(0, tn + 1) as v, i (i)}<rect class="d-n" x={s.sx(i) - 3} y={s.sy(clamp(logErr(v), -16.5, 2)) - 3} width="6" height="6" />{/each}
    {/snippet}
  </Plot>
  <p class="xtitle" data-testid="nd-xtitle">step</p>
  <p class="widget-hint">Values below 10⁻¹⁶ are drawn on the bottom line. Where a path stops (it left the range of the chart), its line ends.</p>

  <div class="table-wrap">
    <table class="steps" data-testid="nd-table">
      <caption class="sr-only">Positions and errors of both methods at each step shown</caption>
      <thead><tr><th scope="col">step</th><th scope="col" class="c-gd">GD x</th><th scope="col" class="c-gd">GD err.</th><th scope="col" class="c-nw">Newt. x</th><th scope="col" class="c-nw">Newt. err.</th></tr></thead>
      <tbody>
        {#each rows as k (k)}
          <tr data-testid={`nd-row-${k}`}><th scope="row">{k}</th><td>{cellX(gd, k)}</td><td>{cellE(gd, k)}</td><td>{cellX(nw, k)}</td><td>{cellE(nw, k)}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>

  <div class="readouts two" data-testid="nd-readouts">
    <div class="full c-gd"><b>Gradient descent</b>, η = {fmt(eta, 3)}: next step −η·f′(x) = {Number.isFinite(gG) && !gdOut ? fx(-eta * gG) : '—'}</div>
    <div>within {fe(TOL)}: <b data-testid="nd-g-reach">{stepsTxt(reachG, gd)}</b></div>
    <div>steps that raised f: <b data-testid="nd-g-up">{upG}</b></div>
    <div class="full c-nw"><b>Newton{damped ? ', damped' : ''}</b>: f′ = {gdOut || nwOut || nwUndef ? '—' : fx(gN)}, f″ = {nwOut || nwUndef ? '—' : fx(hN)}, next step −f′/f″ = {nwOut || nwUndef ? '—' : stepSizeTxt(rawStep)}</div>
    <div>within {fe(TOL)}: <b data-testid="nd-n-reach">{stepsTxt(reachN, nw)}</b></div>
    <div>steps that raised f: <b data-testid="nd-n-up">{upN}</b></div>
    <div class="full">x* is the minimum the error is measured from: {fx(F.xStar)}. “Within” means the error is below {fe(TOL)} at that step, counted over all {N_STEPS} steps.</div>
  </div>
  <p class="widget-hint">{#if !animOK}Lite Mode or reduced motion is on, so Play shows all steps at once.{:else}Play shows one step every two thirds of a second.{/if}</p>
</div>

<style>
  .fn-note { margin: 0.6rem 0.25rem 0.4rem; font-size: 0.88rem; }
  svg { font-family: var(--font-sans); }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; }
  .parab { fill: none; stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 6 4; }
  .vertex { fill: var(--bg-elev); stroke: var(--c-second); stroke-width: 2.4; }
  .trail-g { stroke: var(--c-value); stroke-width: 2; fill: none; stroke-linejoin: round; }
  .trail-n { stroke: var(--c-second); stroke-width: 2; fill: none; stroke-linejoin: round; }
  .d-g { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; }
  .d-n { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1; }
  .tangent { stroke: var(--c-grad); stroke-width: 2.4; stroke-linecap: round; }
  .arr-g { stroke: var(--c-grad); stroke-width: 3; }
  .arr-n { stroke: var(--c-second); stroke-width: 3; }
  .ah-g { fill: var(--c-grad); }
  .ah-n { fill: var(--c-second); }
  .start-ring { fill: none; stroke: var(--text); stroke-width: 2; }
  .handle { cursor: grab; touch-action: none; }
  .handle:focus-visible .start-ring { stroke: var(--accent); stroke-width: 3.5; }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.4rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sw svg { flex: none; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .opts { gap: 0.4rem 1.2rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; min-height: 44px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent); }
  .xtitle { margin: 0 0.25rem 0; text-align: right; font-size: 0.8rem; font-style: italic; color: var(--text-muted); }
  .chart-title { margin: 0.8rem 0.25rem 0.2rem; font-size: 0.85rem; color: var(--text-muted); }
  .table-wrap { margin-top: 0.6rem; }
  table.steps { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 0.74rem; font-variant-numeric: tabular-nums; font-family: var(--font-mono); }
  table.steps th, table.steps td { padding: 0.15rem 0.2rem; text-align: right; border-bottom: 1px solid var(--border); white-space: nowrap; }
  table.steps thead th { font-family: var(--font-sans); font-size: 0.74rem; }
  table.steps thead th:first-child { width: 11%; }
  table.steps tbody th { font-weight: 600; text-align: center; }
  .c-gd { color: var(--c-value); }
  .c-nw { color: var(--c-second); }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .readouts div { overflow-wrap: anywhere; }
</style>
