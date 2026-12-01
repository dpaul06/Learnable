<script lang="ts">
  // P1.F5: a stretched bowl seen from above. Plain gradient descent (blue), heavy-ball momentum (pink) and, optionally,
  // an RMSProp-style per-coordinate method (grey, dashed) all start from the same point.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks, clamp } from '../kit/math';
  import {
    KAPPAS, TOL, RANGE, RHO, EPS, bowl, gradAt, lossAt, runGD, runHB, runRMS, hbVelocities, type Vec,
  } from './momentumRavineFns';

  let { initialKappa = 100 }: { initialKappa?: number } = $props();

  let kappa = $state(initialKappa);
  let r = $state(0.95);        // step size as a multiple of 1/kappa, the plain-GD limit
  let beta = $state(0.7);
  let phiDeg = $state(0);
  let N = $state(100);
  let useRms = $state(false);
  let etaA = $state(0.05);
  let arrows = $state(false);
  let t = $state(100);         // how many steps are drawn
  let lite = $state(false);
  let reduced = $state(false);
  let W = $state(360);
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);

  const eta = $derived(r / kappa);
  const B = $derived(bowl(kappa, phiDeg));
  const gd = $derived(runGD(B, eta, N));
  const hb = $derived(runHB(B, eta, beta, N));
  const rms = $derived(runRMS(B, etaA, N));
  const vel = $derived(hbVelocities(B, beta, N, hb.path));
  const tg = $derived(Math.min(t, gd.path.length - 1));
  const th = $derived(Math.min(t, hb.path.length - 1));
  const tr = $derived(Math.min(t, rms.path.length - 1));
  const identical = $derived(beta === 0);

  function showAll() { clearInterval(timer); t = N; }
  function play() {
    clearInterval(timer);
    if (!animOK) { t = N; return; }
    t = 0;
    let frac = 0;
    timer = setInterval(() => {
      frac += 1 / 70;
      if (frac >= 1) { t = N; clearInterval(timer); } else t = Math.round(frac * N);
    }, 30);
  }
  function stepOnce() { clearInterval(timer); t = Math.min(N, t + 1); }
  function reset() { clearInterval(timer); t = 0; }
  const running = $derived(t < N);

  // ---------------------------------------------------------------- status text
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
  const fl = (v: number) => (v === 0 ? '0' : v < 0.001 ? v.toExponential(1).replace('-', '−') : fmt(v, 3));
  const etaTxt = $derived(fmt(eta, eta < 0.01 ? 4 : 3));
  const status = $derived.by(() => {
    const parts: string[] = [];
    let cls = 'ok';
    if (kappa === 1) parts.push('κ = 1 is a round bowl: the steepest and shallowest directions are the same, so there is no ravine to fix.');
    if (identical) parts.push('β = 0, so the momentum update is exactly plain gradient descent: the pink path lies exactly on the blue one.');
    // plain GD
    if (gd.diverged) {
      parts.push(`Plain GD diverges: η = ${etaTxt} is above its limit 1/κ = ${fmt(1 / kappa, 4)}, and the loss passes 10,000 after ${gd.divergedAt} steps.`);
    } else if (gd.settle !== null) {
      parts.push(`Plain GD (blue) gets below ${TOL} and stays there from step ${gd.settle}.`);
    } else {
      parts.push(`Plain GD (blue) is not below ${TOL} within ${N} steps; its loss is ${fl(gd.final)} at the end.${r > 1 + 1e-9 ? ' It is above its stable limit, so it would blow up if run longer.' : ''}${near(r, 1) ? ' η is exactly at the limit 1/κ: the steep direction neither shrinks nor grows.' : ''}`);
    }
    if (!identical) {
      const lim = 1 + beta;
      if (hb.diverged && r < lim - 1e-9) {
        parts.push(`Momentum's loss passes 10,000 after ${hb.divergedAt} steps, during its start-up swing. η is below its stable limit (1 + β)/κ = ${fmt(lim / kappa, 4)}, so in theory it would still settle, but the swing is too wild to draw, so the path stops.`);
      } else if (hb.diverged) {
        parts.push(`Momentum diverges: it is stable only for η below (1 + β)/κ = ${fmt(lim / kappa, 4)}, and the loss passes 10,000 after ${hb.divergedAt} steps.`);
      } else if (hb.settle !== null) {
        const cmp = gd.settle === null ? 'while plain GD has not' : hb.settle < gd.settle ? `against ${gd.settle} for plain GD` : hb.settle > gd.settle ? `later than plain GD (${gd.settle}): this β is too big for this η` : 'the same as plain GD';
        parts.push(`Momentum (pink) gets below ${TOL} and stays there from step ${hb.settle}, ${cmp}.`);
      } else {
        parts.push(`Momentum (pink) is not below ${TOL} within ${N} steps; its loss is ${fl(hb.final)} at the end.${r > lim + 1e-9 ? ' η is above its stable limit (1 + β)/κ, so it would blow up if run longer.' : ''}${near(r, lim) ? ' η is exactly at its limit (1 + β)/κ.' : ''}`);
      }
    }
    if (useRms) {
      if (rms.diverged) { parts.push('The RMSProp-style path diverged.'); }
      else if (rms.settle !== null) parts.push(`The RMSProp-style path (grey) gets below ${TOL} and stays there from step ${rms.settle}.`);
      else parts.push(`The RMSProp-style path (grey) ends at loss ${fl(rms.final)} after ${N} steps (lowest ${fl(rms.best)}): with a constant step size it hovers around the minimum at a distance set by its step size η instead of settling.`);
      if (phiDeg !== 0 && phiDeg !== 90) parts.push('The bowl is tilted: blue and pink follow exactly the same numbers as in the untilted bowl, only turned. The grey path is the one that changes.');
    }
    const bad = (!identical && hb.diverged) || (identical && gd.diverged) || (useRms && rms.diverged);
    if (bad) cls = 'bad';
    else if (gd.diverged) cls = 'warn';
    else if (!identical && hb.settle !== null && (gd.settle === null || hb.settle < gd.settle)) cls = 'good';
    return { cls, text: parts.join(' ') };
  });

  // ---------------------------------------------------------------- map drawing
  const padL = 30, padR = 10, padT = 10, padB = 38;
  const Wp = $derived(Math.min(W > 60 ? W : 360, 480));
  const side = $derived(Wp - padL - padR);
  const k = $derived(side / (2 * RANGE));
  const H2 = $derived(side + padT + padB);
  const px = (x: number) => padL + (x + RANGE) * k;
  const py = (y: number) => padT + (RANGE - y) * k;
  const ticks = niceTicks(-RANGE, RANGE, 5);
  const ellipses = $derived([1, 2, 3, 4, 5].map((j) => ({ rx: j * k, ry: (j / Math.sqrt(kappa)) * k })));
  const pts = (path: Vec[], n: number) => {
    const out: string[] = [];
    for (let i = 0; i <= n; i++) out.push(`${px(path[i][0]).toFixed(1)},${py(path[i][1]).toFixed(1)}`);
    return out.join(' ');
  };
  const inside = (p: Vec) => Math.abs(p[0]) < RANGE + 0.2 && Math.abs(p[1]) < RANGE + 0.2;
  const dots = (path: Vec[], n: number) => (N <= 150 ? path.slice(0, n + 1).filter(inside) : []);

  // arrows at the current step of the momentum path
  const arrow = $derived.by(() => {
    if (!arrows || th >= hb.path.length - 1) return null;
    const p = hb.path[th];
    const g = gradAt(B, p);
    const next = hb.path[th + 1];
    const step: Vec = [next[0] - p[0], next[1] - p[1]];
    const gstep: Vec = [-eta * g[0], -eta * g[1]];
    const first = g[0] * step[0] + g[1] * step[1];
    const gfirst = g[0] * gstep[0] + g[1] * gstep[1];
    const actual = lossAt(B, next) - lossAt(B, p);
    return { p, step, gstep, first, gfirst, actual };
  });
  const seg = (p: Vec, d: Vec) => ({ x1: px(p[0]), y1: py(p[1]), x2: px(p[0] + d[0]), y2: py(p[1] + d[1]) });

  // ---------------------------------------------------------------- chart (log scale)
  const ch = 176, cl = 52, cr = 12, ct = 10, cb = 44;
  const cbw = $derived(Wp - cl - cr);
  const LO = -4, HI = 3;
  const cx = (i: number) => cl + (i / Math.max(N, 1)) * cbw;
  const cy = (l: number) => ct + (1 - (clamp(Math.log10(Math.max(l, 1e-12)), LO, HI) - LO) / (HI - LO)) * (ch - ct - cb);
  const curve = (loss: number[], n: number) => {
    const out: string[] = [];
    for (let i = 0; i <= n; i++) out.push(`${cx(i).toFixed(1)},${cy(loss[i]).toFixed(1)}`);
    return out.join(' ');
  };
  const xTicks = $derived(niceTicks(0, N, 5).filter((v) => v <= N));
  const yTicks = [-4, -3, -2, -1, 0, 1, 2, 3];

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  const ariaMap = $derived(`Contour map of a stretched bowl with condition number ${kappa}, turned by ${phiDeg} degrees. After ${t} steps plain gradient descent has loss ${fl(gd.loss[tg])} and momentum has loss ${fl(hb.loss[th])}.`);
  const ariaChart = $derived(`Chart of the loss on a log scale against the step number. At step ${t}: plain gradient descent ${fl(gd.loss[tg])}, momentum ${fl(hb.loss[th])}${useRms ? `, RMSProp-style ${fl(rms.loss[tr])}` : ''}.`);
  const stepsTxt = (run: { settle: number | null; diverged: boolean; divergedAt: number }) =>
    run.diverged ? `diverged after ${run.divergedAt} steps` : run.settle !== null ? `step ${run.settle}` : `not within ${N} steps`;
</script>

<div class="widget mr-widget" data-kappa={kappa} data-lite={lite} data-anim={running ? 'running' : 'done'}>
  <div class="widget-row" role="group" aria-label="Condition number kappa">
    <span class="lab">Stretch <i>κ</i> (steep curvature ÷ shallow):</span>
    {#each KAPPAS as q (q)}
      <button type="button" class="btn btn-small" aria-pressed={kappa === q} class:active={kappa === q} data-testid={`mr-kappa-${q}`} onclick={() => { kappa = q; showAll(); }}>{q}</button>
    {/each}
  </div>

  <div class="stage" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${Wp} ${H2}`} width={Wp} height={H2} role="img" data-testid="mr-map" aria-label={ariaMap}>
      <defs>
        <clipPath id="mr-clip-map"><rect x={padL} y={padT} width={side} height={side} /></clipPath>
        <marker id="mr-head-g" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" class="ah-g" /></marker>
        <marker id="mr-head-m" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" class="ah-m" /></marker>
      </defs>
      <rect class="frame" x={padL} y={padT} width={side} height={side} />
      <g class="axes">
        {#each ticks as q (q)}
          <text x={px(q)} y={padT + side + 16} text-anchor="middle">{fmt(q)}</text>
          {#if q > -RANGE}<text x={padL - 5} y={py(q) + 4} text-anchor="end">{fmt(q)}</text>{/if}
        {/each}
        <text class="axis-label" x={padL + side} y={padT + side + 33} text-anchor="end">x</text>
        <text class="axis-label" x={4} y={padT + 10}>y</text>
      </g>
      <g clip-path="url(#mr-clip-map)">
        <g transform={`translate(${px(0)} ${py(0)}) rotate(${-phiDeg})`}>
          {#each ellipses as e, i (i)}<ellipse class="levels" cx="0" cy="0" rx={e.rx} ry={e.ry} />{/each}
        </g>
        {#if useRms}
          <polyline class="p-rms" fill="none" points={pts(rms.path, tr)} data-testid="mr-path-rms" />
          {#each dots(rms.path, tr) as p, i (i)}<path class="d-rms" d={`M${px(p[0])} ${py(p[1]) - 3.6}L${px(p[0]) + 3.6} ${py(p[1])}L${px(p[0])} ${py(p[1]) + 3.6}L${px(p[0]) - 3.6} ${py(p[1])}Z`} />{/each}
        {/if}
        <polyline class="p-gd" fill="none" points={pts(gd.path, tg)} data-testid="mr-path-gd" />
        {#each dots(gd.path, tg) as p, i (i)}<circle class="d-gd" cx={px(p[0])} cy={py(p[1])} r="2.8" />{/each}
        <polyline class="p-hb" fill="none" points={pts(hb.path, th)} data-testid="mr-path-hb" />
        {#each dots(hb.path, th) as p, i (i)}<rect class="d-hb" x={px(p[0]) - 2.8} y={py(p[1]) - 2.8} width="5.6" height="5.6" />{/each}
        {#if arrow}
          <line class="a-g" {...seg(arrow.p, arrow.gstep)} marker-end="url(#mr-head-g)" data-testid="mr-arrow-g" />
          <line class="a-m" {...seg(arrow.p, arrow.step)} marker-end="url(#mr-head-m)" data-testid="mr-arrow-m" />
        {/if}
      </g>
      <g class="start" data-testid="mr-start">
        <circle cx={px(B.start[0])} cy={py(B.start[1])} r="6.5" fill="none" stroke="var(--text)" stroke-width="2" />
      </g>
      <g class="star">
        <path d={`M${px(0)} ${py(0) - 7}L${px(0) + 7} ${py(0)}L${px(0)} ${py(0) + 7}L${px(0) - 7} ${py(0)}Z`} />
      </g>
    </svg>
  </div>
  <div class="legend">
    <span class="sw"><svg width="30" height="14" aria-hidden="true"><line x1="2" y1="7" x2="28" y2="7" class="p-gd" /><circle cx="15" cy="7" r="2.8" class="d-gd" /></svg> plain GD (dots)</span>
    <span class="sw"><svg width="30" height="14" aria-hidden="true"><line x1="2" y1="7" x2="28" y2="7" class="p-hb" /><rect x="12" y="4.2" width="5.6" height="5.6" class="d-hb" /></svg> momentum (squares)</span>
    {#if useRms}<span class="sw"><svg width="30" height="14" aria-hidden="true"><line x1="2" y1="7" x2="28" y2="7" class="p-rms" /><path d="M15 3.4L18.6 7L15 10.6L11.4 7Z" class="d-rms" /></svg> RMSProp-style (diamonds, dashed)</span>{/if}
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="var(--text)" stroke-width="2" /></svg> shared start</span>
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><path d="M7 1L13 7L7 13L1 7Z" class="star-sw" /></svg> minimum</span>
  </div>

  <p class={`status ${status.cls}`} aria-live="polite" data-testid="mr-status">{status.text}</p>

  <div class="widget-controls two">
    <Slider label="Step size η, as a multiple of 1/κ" bind:value={r} min={0.05} max={2.5} step={0.05} digits={2} format={(v) => `${fmt(v, 2)} → η = ${fmt(v / kappa, v / kappa < 0.01 ? 4 : 3)}`} oninput={showAll} />
    <Slider label="Momentum β" bind:value={beta} min={0} max={0.99} step={0.01} digits={2} oninput={showAll} />
    <Slider label="Tilt of the bowl (degrees)" bind:value={phiDeg} min={0} max={90} step={5} digits={0} oninput={showAll} />
    <Slider label="Number of steps" bind:value={N} min={10} max={300} step={10} digits={0} oninput={(v) => { N = v; showAll(); }} />
  </div>
  <div class="widget-row opts" role="group" aria-label="Options">
    <label class="chk"><input type="checkbox" bind:checked={useRms} data-testid="mr-rms" onchange={showAll} /> Add an RMSProp-style path</label>
    <label class="chk"><input type="checkbox" bind:checked={arrows} data-testid="mr-arrows" /> Show the steps at the step shown</label>
  </div>
  {#if useRms}
    <div class="widget-controls">
      <Slider label="RMSProp-style step size η (its own scale)" bind:value={etaA} min={0.01} max={0.3} step={0.01} digits={2} oninput={showAll} />
    </div>
  {/if}
  <div class="widget-row" aria-label="Playback">
    <button type="button" class="btn btn-small" data-testid="mr-play" onclick={play} disabled={!animOK}>Play</button>
    <button type="button" class="btn btn-small" data-testid="mr-step" onclick={stepOnce}>Step +1</button>
    <button type="button" class="btn btn-small" data-testid="mr-reset" onclick={reset}>Back to start</button>
    <button type="button" class="btn btn-small" data-testid="mr-all" onclick={showAll}>Show all</button>
  </div>
  <div class="widget-controls">
    <Slider label="Step shown" bind:value={t} min={0} max={N} step={1} digits={0} oninput={() => clearInterval(timer)} />
  </div>

  {#if arrow}
    <div class="arrow-note" data-testid="mr-arrow-note">
      <span class="c-grad">Orange</span>: the plain gradient step from here, with first-order change {fmt(arrow.gfirst, 3)} (negative means downhill). <span class="c-second">Pink</span>: the momentum step actually taken, with first-order change {fmt(arrow.first, 3)}{arrow.first < 0 ? ' (downhill)' : ' (uphill)'}; the real change in loss is {arrow.actual < 0 ? '' : '+'}{fmt(arrow.actual, 3)}.
    </div>
  {:else if arrows}
    <div class="arrow-note" data-testid="mr-arrow-note">No step to show here: this path has no further step at step {t}.</div>
  {/if}

  <div class="chart-box">
    <p class="chart-title">Loss 𝓛 against the step number, log scale (lower is better)</p>
    <svg viewBox={`0 0 ${Wp} ${ch}`} width={Wp} height={ch} role="img" aria-label={ariaChart} data-testid="mr-chart">
      <defs><clipPath id="mr-clip-chart"><rect x={cl} y={ct} width={cbw} height={ch - ct - cb} /></clipPath></defs>
      <rect class="frame" x={cl} y={ct} width={cbw} height={ch - ct - cb} />
      <g class="axes">
        {#each yTicks as p (p)}
          <line class="grid" x1={cl} x2={cl + cbw} y1={cy(10 ** p)} y2={cy(10 ** p)} />
          <text x={cl - 5} y={cy(10 ** p) + 4} text-anchor="end">{10 ** p}</text>
        {/each}
        {#each xTicks as v (v)}<text x={cx(v)} y={ch - cb + 16} text-anchor="middle">{fmt(v, 0)}</text>{/each}
        <text class="axis-label" x={cl + cbw} y={ch - 4} text-anchor="end">step</text>
      </g>
      <g clip-path="url(#mr-clip-chart)">
        {#if useRms}<polyline class="p-rms" fill="none" points={curve(rms.loss, tr)} />{/if}
        <polyline class="p-gd" fill="none" points={curve(gd.loss, tg)} />
        <polyline class="p-hb" fill="none" points={curve(hb.loss, th)} />
      </g>
    </svg>
    <p class="floor-note">Values below 0.0001 are drawn on the bottom line.</p>
  </div>

  <div class="readouts two" data-testid="mr-readouts">
    <div class="full c-value"><b>Plain gradient descent</b></div>
    <div>below {TOL} for good: <b data-testid="mr-g-settle">{stepsTxt(gd)}</b></div>
    <div>loss at step {tg}: <b data-testid="mr-g-loss">{fl(gd.loss[tg])}</b></div>
    <div>lowest loss reached: <b data-testid="mr-g-best">{fl(gd.best)}</b></div>
    <div>steps that raised the loss: <b data-testid="mr-g-up">{gd.uphill}</b></div>
    <div class="full c-second"><b>Momentum</b>, β = {fmt(beta, 2)}</div>
    <div>below {TOL} for good: <b data-testid="mr-h-settle">{stepsTxt(hb)}</b></div>
    <div>loss at step {th}: <b data-testid="mr-h-loss">{fl(hb.loss[th])}</b></div>
    <div>lowest loss reached: <b data-testid="mr-h-best">{fl(hb.best)}</b></div>
    <div>steps that raised the loss: <b data-testid="mr-h-up">{hb.uphill}</b></div>
    {#if useRms}
      <div class="full"><b>RMSProp-style</b>, η = {fmt(etaA, 2)}, averaging {RHO}, ε = {EPS}</div>
      <div>below {TOL} for good: <b data-testid="mr-r-settle">{stepsTxt(rms)}</b></div>
      <div>loss at step {tr}: <b data-testid="mr-r-loss">{fl(rms.loss[tr])}</b></div>
      <div>lowest loss reached: <b data-testid="mr-r-best">{fl(rms.best)}</b></div>
      <div>steps that raised the loss: <b data-testid="mr-r-up">{rms.uphill}</b></div>
    {/if}
    <div class="full">Loss 𝓛 = x′² + κ·y′², where (x′, y′) are the plot's coordinates turned by the tilt. Plain GD is stable for η below 1/κ and heavy-ball momentum for η below (1 + β)/κ. All paths start at the circle.</div>
  </div>
  <p class="widget-hint">A step counts as raising the loss when the loss is higher than at the step before. “Below {TOL} for good” means the loss is under {TOL} at that step and at every step after it, up to the last step you chose.{#if !animOK} Lite Mode or reduced motion is on, so the whole path appears at once.{/if}</p>
</div>

<style>
  .lab { font-size: 0.9rem; font-weight: 600; }
  .stage { max-width: 480px; margin: 0.4rem auto 0; }
  svg { font-family: var(--font-sans); }
  .stage svg, .chart-box svg { display: block; margin: 0 auto; max-width: 100%; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12.5px; }
  .axes .grid { stroke: var(--border); stroke-width: 1; }
  .levels { fill: none; stroke: var(--text); stroke-width: 1; opacity: 0.45; }
  .p-gd { stroke: var(--c-value); stroke-width: 2.2; fill: none; stroke-linejoin: round; }
  .p-hb { stroke: var(--c-second); stroke-width: 2.2; fill: none; stroke-linejoin: round; }
  .p-rms { stroke: var(--c-neutral); stroke-width: 2.2; fill: none; stroke-dasharray: 6 3; stroke-linejoin: round; }
  .d-gd { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 0.8; }
  .d-hb { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 0.8; }
  .d-rms { fill: var(--c-neutral); stroke: var(--bg-elev); stroke-width: 0.8; }
  .a-g { stroke: var(--c-grad); stroke-width: 2.6; }
  .a-m { stroke: var(--c-second); stroke-width: 2.6; }
  .ah-g { fill: var(--c-grad); }
  .ah-m { fill: var(--c-second); }
  .star path, .star-sw { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2; }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.4rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sw svg { flex: none; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .opts { gap: 0.4rem 1.2rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; min-height: 44px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent); }
  .arrow-note { margin: 0.5rem 0.25rem 0; font-size: 0.88rem; }
  .c-grad { color: var(--c-grad); font-weight: 700; }
  .c-second { color: var(--c-second); }
  .c-value { color: var(--c-value); }
  .chart-box { margin-top: 0.8rem; }
  .floor-note { margin: 0.2rem 0.25rem 0; font-size: 0.8rem; color: var(--text-muted); font-style: italic; }
  .chart-title { margin: 0.4rem 0.25rem 0.2rem; font-size: 0.85rem; color: var(--text-muted); }
  .readouts div { overflow-wrap: anywhere; }
</style>
