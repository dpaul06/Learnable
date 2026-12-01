<script lang="ts">
  // P1.F4: full-batch gradient descent and mini-batch SGD, started from the same point on the same loss, with the same number of
  // examples processed. The map shows both paths; the chart shows the loss on ALL the data against examples processed (or steps).
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import type { Scales } from '../kit/Plot.svelte';
  import { clamp, fmt, niceTicks } from '../kit/math';
  import { makeGrid, contour, segPath } from '../calculus/gradientFns';
  import {
    N, BATCHES, STAR, L_MIN, ETA_STABLE, LAM_MAX, XR, YR, LEVELS, loss, dist, etaAt,
    runFull, runSgd, lastEpochDist, seedSpread,
  } from './sgdVsFullBatchFns';

  let { initialB = 4 }: { initialB?: number } = $props();

  let B = $state(initialB);
  let eta = $state(0.06);
  let epochs = $state(20);
  let seed = $state(1);
  let decay = $state(false);
  let replace = $state(false);
  let sx = $state(0.2);
  let sy = $state(3.0);
  let show = $state<'both' | 'full' | 'sgd'>('both');
  let xAxis = $state<'examples' | 'steps'>('examples');
  let lite = $state(false);
  let reduced = $state(false);
  let W = $state(360);
  let frac = $state(1);
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);
  const r4 = (v: number) => Math.round(v * 10000) / 10000;

  // ---------------------------------------------------------------- the runs
  const start = $derived<[number, number]>([sx, sy]);
  const full = $derived(runFull(start, eta, epochs, decay));
  const sgd = $derived(runSgd(start, B, eta, epochs, decay, seed, replace));
  const spread = $derived(B < N || replace ? seedSpread(start, B, eta, epochs, decay, replace) : null);
  const budget = $derived(epochs * N);
  const same = $derived(B === N && !replace);

  const endF = $derived(full.path[full.path.length - 1]);
  const endS = $derived(sgd.path[sgd.path.length - 1]);
  const lossF = $derived(loss(endF[0], endF[1]));
  const lossS = $derived(loss(endS[0], endS[1]));
  const distF = $derived(dist(endF));
  const distS = $derived(dist(endS));
  const lastS = $derived(lastEpochDist(sgd));

  function replay() {
    clearInterval(timer);
    if (!animOK) { frac = 1; return; }
    frac = 0;
    timer = setInterval(() => {
      frac += 1 / 45;
      if (frac >= 1) { frac = 1; clearInterval(timer); }
    }, 30);
  }
  const running = $derived(frac < 1);
  /** How many points of a run are drawn at the current animation progress. */
  const cut = (ex: number[]) => {
    if (frac >= 1) return ex.length;
    let k = 0;
    while (k < ex.length && ex[k] <= frac * budget) k++;
    return Math.max(1, k);
  };
  const nF = $derived(cut(full.examples));
  const nS = $derived(cut(sgd.examples));

  function setStart(x: number, y: number) {
    sx = r4(clamp(x, XR[0], XR[1]));
    sy = r4(clamp(y, YR[0], YR[1]));
    replay();
  }
  function startKey(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.25 : 0.05;
    const mv: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = mv[e.key];
    if (!m) return;
    e.preventDefault();
    setStart(sx + m[0], sy + m[1]);
  }
  function pickB(v: number) { B = v; replay(); }

  // ---------------------------------------------------------------- status
  const ex = (n: number) => `${n} example${n === 1 ? '' : 's'}`;
  const status = $derived.by(() => {
    const stable = fmt(ETA_STABLE, 3);
    if (full.diverged && same) {
      return { cls: 'bad', text: `η = ${fmt(eta, 3)} is too big: with B = ${N}, SGD is full-batch gradient descent, and it diverges after ${full.steps} steps (the loss shoots up). On this loss, full-batch gradient descent is stable only below 2/λmax = ${stable}.` };
    }
    if (full.diverged || sgd.diverged) {
      const who = full.diverged && sgd.diverged ? 'both runs diverge' : full.diverged ? 'full-batch gradient descent diverges' : 'SGD diverges';
      const when = full.diverged ? `full-batch after ${full.steps} steps` : `SGD after ${sgd.steps} steps`;
      return { cls: 'bad', text: `η = ${fmt(eta, 3)} is too big: ${who} (${when}; the loss shoots up). Full-batch gradient descent on this loss is stable only below 2/λmax = ${stable}. With small batches the noise can make SGD blow up at a smaller η, so lower η or raise B.` };
    }
    if (same) {
      return { cls: 'good', text: `B = N = ${N}: every batch is the whole data set, so SGD takes exactly the same steps as full-batch gradient descent. The two paths are identical (the pink one is drawn on top of the blue one).` };
    }
    const tail = decay
      ? ` The step size (shrunk for both methods) has fallen to ${fmt(sgd.etaEnd, 4)}: smaller steps wobble less but also make less progress, so decaying too early makes slow progress and the run may not arrive by the end of training.`
      : (lastS.max - lastS.min < 0.15 * lastS.mean
        ? ' SGD is still travelling along the valley, so it has not reached the minimum yet. Once it arrives, a constant η keeps it wobbling around the minimum instead of settling on it.'
        : ' Once SGD has arrived, a constant η keeps it wobbling around the minimum instead of settling on it.');
    const cmp = distS < distF ? 'SGD is closer to the minimum' : 'Full-batch is closer to the minimum';
    return {
      cls: 'ok',
      text: `Same budget, ${ex(budget)}: full-batch made ${full.steps} steps and ended ${fmt(distF, 3)} from the minimum; SGD (B = ${B}) made ${sgd.steps} steps and ended ${fmt(distS, 3)} away. ${cmp} for this seed. In SGD's last epoch its distance stayed between ${fmt(lastS.min, 3)} and ${fmt(lastS.max, 3)}.${tail}`,
    };
  });
  const sampling = $derived(replace ? 'B independent draws per step (with replacement)' : 'shuffle every epoch, then cut into batches');

  // ---------------------------------------------------------------- map drawing
  const padL = 34, padR = 12, padT = 12, padB = 28;
  const Wp = $derived(Math.min(W > 60 ? W : 360, 560));
  const bw = $derived(Wp - padL - padR);
  const kk = $derived(bw / (XR[1] - XR[0]));
  const bh = $derived(kk * (YR[1] - YR[0]));
  const H2 = $derived(bh + padT + padB);
  let svgEl: SVGSVGElement | undefined = $state();
  const S2 = $derived<Scales>({
    sx: (x) => padL + (x - XR[0]) * kk,
    sy: (y) => padT + bh - (y - YR[0]) * kk,
    ix: (u) => XR[0] + (u - padL) / kk,
    iy: (v) => YR[0] + (padT + bh - v) / kk,
    toData: (e) => {
      const r = svgEl!.getBoundingClientRect();
      const u = ((e.clientX - r.left) / r.width) * Wp;
      const v = ((e.clientY - r.top) / r.height) * H2;
      return { x: XR[0] + (u - padL) / kk, y: YR[0] + (padT + bh - v) / kk };
    },
    width: Wp, height: H2, box: { left: padL, right: padL + bw, top: padT, bottom: padT + bh },
  });
  let levels = '';
  const levelsD = () => { if (!levels) levels = segPath(LEVELS.flatMap((lv) => contour(makeGrid(loss, XR, YR, 110), lv))); return levels; };
  const xt = niceTicks(XR[0], XR[1], 6), yt = niceTicks(YR[0], YR[1], 5);
  const pts = (path: [number, number][], n: number) => {
    const out: string[] = [];
    for (let i = 0; i < n; i++) out.push(`${S2.sx(path[i][0]).toFixed(1)},${S2.sy(path[i][1]).toFixed(1)}`);
    return out.join(' ');
  };
  const inside = (p: [number, number]) => p[0] > XR[0] - 0.3 && p[0] < XR[1] + 0.3 && p[1] > YR[0] - 0.3 && p[1] < YR[1] + 0.3;
  const dotsF = $derived(full.path.slice(0, nF).filter(inside));
  const tipF = $derived(full.path[nF - 1]);
  const tipS = $derived(sgd.path[nS - 1]);

  // ---------------------------------------------------------------- chart drawing (log scale)
  const cw = $derived(Wp);
  const cl = 40, cr = 12, ct = 10, cb = 38;
  const ch = 180;
  const cbw = $derived(cw - cl - cr);
  const LO = -3, HI = 2;   // the chart shows 10^-3 .. 10^2
  const maxX = $derived(xAxis === 'examples' ? budget : Math.max(full.steps, sgd.steps, 1));
  const cx = (v: number) => cl + (v / maxX) * cbw;
  const cy = (e: number) => ct + (1 - (clamp(Math.log10(Math.max(e, 1e-12)), LO, HI) - LO) / (HI - LO)) * (ch - ct - cb);
  const xv = (r: typeof full, i: number) => (xAxis === 'examples' ? r.examples[i] : i);
  const line = (r: typeof full, n: number) => {
    const out: string[] = [];
    const k = Math.max(1, Math.ceil(n / 400));
    for (let i = 0; i < n; i += k) out.push(`${cx(xv(r, i)).toFixed(1)},${cy(r.excess[i]).toFixed(1)}`);
    if ((n - 1) % k !== 0) out.push(`${cx(xv(r, n - 1)).toFixed(1)},${cy(r.excess[n - 1]).toFixed(1)}`);
    return out.join(' ');
  };
  const xTicks = $derived(niceTicks(0, maxX, 5).filter((t) => t <= maxX));
  const yTicks = [-3, -2, -1, 0, 1, 2];
  const floorHit = $derived((show !== 'sgd' && full.excess.slice(0, nF).some((v) => v < 10 ** LO)) || (show !== 'full' && sgd.excess.slice(0, nS).some((v) => v < 10 ** LO)));

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  const ariaMap = $derived(`Contour map of the loss over w and b. Both runs start at w = ${fmt(sx, 2)}, b = ${fmt(sy, 2)}. Full-batch ends ${fmt(distF, 2)} from the exact minimum and SGD with batch size ${B} ends ${fmt(distS, 2)} from it.`);
  const ariaChart = $derived(`Chart of the excess loss on a log scale. Full-batch ends at ${fmt(lossF - L_MIN, 3)} and SGD at ${fmt(lossS - L_MIN, 3)}.`);
</script>

<div class="widget sgd-widget" data-b={B} data-lite={lite} data-anim={running ? 'running' : 'done'}>
  <div class="widget-row" role="radiogroup" aria-label="Batch size B">
    <span class="lab">Batch size <i>B</i>:</span>
    {#each BATCHES as b (b)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={B === b} class:active={B === b} data-testid={`sgd-b-${b}`} onclick={() => pickB(b)}>{b === N ? `${b} (all)` : b}</button>
    {/each}
  </div>

  <div class="stage" bind:clientWidth={W}>
    <svg bind:this={svgEl} viewBox={`0 0 ${Wp} ${H2}`} width={Wp} height={H2} role="img" data-testid="sgd-map" aria-label={ariaMap}>
      <defs><clipPath id="sgd-clip-map"><rect x={padL} y={padT} width={bw} height={bh} /></clipPath></defs>
      <rect class="frame" x={padL} y={padT} width={bw} height={bh} />
      <g class="axes">
        {#each xt as t (t)}<text x={S2.sx(t)} y={padT + bh + 16} text-anchor="middle">{fmt(t)}</text>{/each}
        {#each yt as t (t)}<text x={padL - 5} y={S2.sy(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
        <text class="axis-label" x={padL + bw} y={padT + bh + 25} text-anchor="end">w</text>
        <text class="axis-label" x={4} y={padT + 10}>b</text>
      </g>
      <g clip-path="url(#sgd-clip-map)">
        <g transform={`translate(${S2.sx(0)} ${S2.sy(0)}) scale(${kk} ${-kk})`}><path class="levels" d={levelsD()} /></g>
        {#if show !== 'sgd'}
          <polyline class="p-full" fill="none" points={pts(full.path, nF)} data-testid="sgd-path-full" />
          {#each dotsF as p, i (i)}<circle class="d-full" cx={S2.sx(p[0])} cy={S2.sy(p[1])} r="3.2" />{/each}
        {/if}
        {#if show !== 'full'}
          <polyline class="p-sgd" fill="none" points={pts(sgd.path, nS)} data-testid="sgd-path-sgd" />
        {/if}
        {#if show !== 'sgd' && inside(tipF)}<circle class="end-full" cx={S2.sx(tipF[0])} cy={S2.sy(tipF[1])} r="6" />{/if}
        {#if show !== 'full' && inside(tipS)}<rect class="end-sgd" x={S2.sx(tipS[0]) - 5} y={S2.sy(tipS[1]) - 5} width="10" height="10" />{/if}
      </g>
      <g class="star" data-testid="sgd-star">
        <path d={`M${S2.sx(STAR[0])} ${S2.sy(STAR[1]) - 8}L${S2.sx(STAR[0]) + 8} ${S2.sy(STAR[1])}L${S2.sx(STAR[0])} ${S2.sy(STAR[1]) + 8}L${S2.sx(STAR[0]) - 8} ${S2.sy(STAR[1])}Z`} />
        <text x={S2.sx(STAR[0]) + 12} y={S2.sy(STAR[1]) + 4}>min</text>
      </g>
      <rect class="tap" x={padL} y={padT} width={bw} height={bh} fill="transparent" role="presentation" data-testid="sgd-tap"
        onclick={(e) => { const p = S2.toData(e); setStart(p.x, p.y); }} />
      <g class="handle" tabindex="0" role="button" data-testid="sgd-handle"
        aria-label={`Start of both runs, w = ${fmt(sx, 2)}, b = ${fmt(sy, 2)}. Drag it, or use the arrow keys (hold Shift for bigger steps).`}
        onkeydown={startKey} {@attach draggable(() => S2, (x, y) => setStart(x, y))}>
        <circle cx={S2.sx(sx)} cy={S2.sy(sy)} r="22" fill="transparent" />
        <circle class="handle-ring" cx={S2.sx(sx)} cy={S2.sy(sy)} r="10" fill="none" stroke="var(--c-value)" stroke-width="3" />
      </g>
    </svg>
  </div>
  <div class="legend">
    <span class="sw"><svg width="30" height="14" aria-hidden="true"><line x1="2" y1="7" x2="28" y2="7" class="p-full" /><circle cx="15" cy="7" r="3.2" class="d-full" /></svg> full-batch (one dot per step)</span>
    <span class="sw"><svg width="30" height="14" aria-hidden="true"><polyline points="2,10 8,4 14,11 20,5 28,8" class="p-sgd" fill="none" /></svg> SGD (one kink per step)</span>
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><path d="M7 1L13 7L7 13L1 7Z" class="star-sw" /></svg> exact minimum</span>
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="5" fill="none" stroke="var(--c-value)" stroke-width="2.5" /></svg> shared start (drag it)</span>
  </div>

  <p class={`status ${status.cls}`} aria-live="polite" data-testid="sgd-status">{status.text}</p>

  <div class="widget-controls two">
    <Slider label="Step size η" bind:value={eta} min={0.005} max={0.2} step={0.005} digits={3} oninput={(v) => { eta = v; replay(); }} />
    <Slider label="Epochs (passes through the data)" bind:value={epochs} min={5} max={40} step={1} digits={0} oninput={(v) => { epochs = v; replay(); }} />
    <Slider label="Seed (which random batches)" bind:value={seed} min={1} max={20} step={1} digits={0} oninput={(v) => { seed = v; replay(); }} />
  </div>
  <div class="widget-row opts" role="group" aria-label="Options">
    <label class="chk"><input type="checkbox" bind:checked={decay} data-testid="sgd-decay" onchange={replay} /> Decay the step size: η/(1 + epochs/4)</label>
    <label class="chk"><input type="checkbox" bind:checked={replace} data-testid="sgd-replace" onchange={replay} /> Draw with replacement</label>
  </div>
  <div class="widget-row" role="radiogroup" aria-label="Which paths to show">
    <span class="lab">Show:</span>
    {#each [['both', 'both'], ['full', 'full-batch'], ['sgd', 'SGD']] as [k, name] (k)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={show === k} class:active={show === k} data-testid={`sgd-show-${k}`} onclick={() => (show = k as typeof show)}>{name}</button>
    {/each}
    <button type="button" class="btn btn-small" data-testid="sgd-replay" onclick={replay} disabled={!animOK}>Replay</button>
  </div>

  <div class="chart-box">
    <div class="widget-row" role="radiogroup" aria-label="Horizontal axis of the loss chart">
      <span class="lab">Loss chart against:</span>
      {#each [['examples', 'examples processed'], ['steps', 'steps']] as [k, name] (k)}
        <button type="button" class="btn btn-small" role="radio" aria-checked={xAxis === k} class:active={xAxis === k} data-testid={`sgd-x-${k}`} onclick={() => (xAxis = k as typeof xAxis)}>{name}</button>
      {/each}
    </div>
    <p class="chart-title">Excess loss 𝓛 − 𝓛<sub>min</sub> on all {N} examples, log scale (lower is better)</p>
    <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} role="img" aria-label={ariaChart} data-testid="sgd-chart">
      <defs><clipPath id="sgd-clip-chart"><rect x={cl} y={ct} width={cbw} height={ch - ct - cb} /></clipPath></defs>
      <rect class="frame" x={cl} y={ct} width={cbw} height={ch - ct - cb} />
      <g class="axes">
        {#each yTicks as p (p)}
          <line class="grid" x1={cl} x2={cl + cbw} y1={cy(10 ** p)} y2={cy(10 ** p)} />
          <text x={cl - 5} y={cy(10 ** p) + 4} text-anchor="end">{10 ** p}</text>
        {/each}
        {#each xTicks as t (t)}<text x={cx(t)} y={ch - cb + 16} text-anchor="middle">{fmt(t, 0)}</text>{/each}
        <text class="axis-label" x={cl + cbw} y={ch - 4} text-anchor="end">{xAxis === 'examples' ? 'examples processed' : 'steps'}</text>
      </g>
      <g clip-path="url(#sgd-clip-chart)">
        {#if show !== 'sgd'}<polyline class="p-full" fill="none" points={line(full, nF)} data-testid="sgd-curve-full" />{/if}
        {#if show !== 'full'}<polyline class="p-sgd" fill="none" points={line(sgd, nS)} data-testid="sgd-curve-sgd" />{/if}
      </g>
    </svg>
    {#if floorHit}<p class="floor-note" data-testid="sgd-floor-note">Some points are below 0.001 (the bottom of the chart), so they are drawn on the bottom line.</p>{/if}
  </div>

  <div class="readouts two" data-testid="sgd-readouts">
    <div class="full c-value"><b>Full-batch gradient descent</b>, {ex(N)} per step</div>
    <div>steps = <b data-testid="sgd-f-steps">{full.steps}</b></div>
    <div>examples processed = <b data-testid="sgd-f-ex">{full.examples[full.steps]}</b></div>
    <div>final loss 𝓛 = <b data-testid="sgd-f-loss">{fmt(lossF, 3)}</b></div>
    <div>distance to the minimum = <b data-testid="sgd-f-dist">{fmt(distF, 3)}</b></div>
    <div class="full c-second"><b>SGD</b>, B = {B} per step ({sampling})</div>
    <div>steps = <b data-testid="sgd-s-steps">{sgd.steps}</b></div>
    <div>examples processed = <b data-testid="sgd-s-ex">{sgd.examples[sgd.steps]}</b></div>
    <div>final loss 𝓛 = <b data-testid="sgd-s-loss">{fmt(lossS, 3)}</b></div>
    <div>distance to the minimum = <b data-testid="sgd-s-dist">{fmt(distS, 3)}</b></div>
    <div class="full">The exact minimum is at (w, b) = ({fmt(STAR[0], 3)}, {fmt(STAR[1], 3)}), where 𝓛<sub>min</sub> = {fmt(L_MIN, 3)}. The largest curvature is λ<sub>max</sub> = {fmt(LAM_MAX, 1)}.</div>
    {#if spread}
      <div class="full" data-testid="sgd-spread">{#if spread.bad === spread.n}Seeds 1 to {spread.n}, same settings: all {spread.n} runs diverged.{:else}Seeds 1 to {spread.n}, same settings: SGD's final distance to the minimum has median <b>{fmt(spread.median, 3)}</b>, from {fmt(spread.lo, 3)} to {fmt(spread.hi, 3)}{spread.bad ? `; ${spread.bad} of the ${spread.n} runs diverged` : ''}.{/if}</div>
    {/if}
  </div>
  <p class="widget-hint">The data are 32 made-up points; the model is ŷ = w·x + b with squared error. Pink SGD and blue full-batch start at the same point and are given the same number of examples to process.{#if !animOK} Lite Mode or reduced motion is on, so the whole path appears at once.{/if}</p>
</div>

<style>
  .lab { font-size: 0.9rem; font-weight: 600; }
  .stage { max-width: 560px; margin: 0.4rem auto 0; }
  svg { font-family: var(--font-sans); }
  .stage svg, .chart-box svg { display: block; margin: 0 auto; max-width: 100%; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12.5px; }
  .axes .grid { stroke: var(--border); stroke-width: 1; }
  .levels { fill: none; stroke: var(--text); stroke-width: 1; opacity: 0.5; vector-effect: non-scaling-stroke; }
  .p-full { stroke: var(--c-value); stroke-width: 2.4; fill: none; stroke-linejoin: round; }
  .p-sgd { stroke: var(--c-second); stroke-width: 1.7; fill: none; stroke-linejoin: round; }
  .d-full { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; }
  .end-full { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.2; }
  .end-sgd { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 2; }
  .star path, .star-sw { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2; }
  .star text { font-size: 12px; font-weight: 800; fill: var(--text); paint-order: stroke; stroke: var(--bg-sunken); stroke-width: 3px; }
  .tap { cursor: crosshair; }
  .handle { cursor: grab; touch-action: none; }
  .handle:focus-visible .handle-ring { stroke: var(--accent); stroke-width: 4.5; }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin-top: 0.4rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sw svg { flex: none; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .opts { gap: 0.4rem 1.2rem; }
  .chk { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; min-height: 44px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent); }
  .chart-box { margin-top: 0.8rem; }
  .floor-note { margin: 0.2rem 0.25rem 0; font-size: 0.8rem; color: var(--text-muted); font-style: italic; }
  .chart-title { margin: 0.4rem 0.25rem 0.2rem; font-size: 0.85rem; color: var(--text-muted); }
  .readouts div { overflow-wrap: anywhere; }
</style>
