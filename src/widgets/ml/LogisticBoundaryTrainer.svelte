<script lang="ts">
  // P3.A7: a logistic regression that trains live on 2-D points. Blue circles are class 1, pink squares are class 0.
  // The shading is the model's probability of class 1, the thick line is the decision boundary (p = 0.5, i.e. z = 0).
  // Full-batch gradient descent on mean binary cross-entropy + (lambda/2)|w|^2. Lite Mode and reduced motion: no animation,
  // the "Train to the end" button jumps to the result.
  import { onMount, tick } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import type { Scales } from '../kit/Plot.svelte';
  import { arrowGeometry, clamp, fmt } from '../kit/math';
  import { PRESETS, RANGE, MAX_POINTS, stats, train, lipschitz, lineInBox, sigmoid, type Pt, type Params } from './logisticRegressionFns';

  const clone = (a: Pt[]) => a.map((p) => ({ ...p }));
  let presetKey = $state('ov');
  let pts = $state<Pt[]>(clone(PRESETS[0].pts));
  let prm = $state<Params>({ w1: 0, w2: 0, b: 0 });
  let eta = $state(1);
  let lambda = $state(0);
  let spf = $state(10);
  let steps = $state(0);
  let playing = $state(false);
  let mode = $state<'drag' | 'add1' | 'add0'>('drag');
  let sel = $state<number | null>(null);
  let hist = $state<{ t: number; loss: number; w: number }[]>([{ t: 0, loss: Math.LN2, w: 0 }]);
  let lite = $state(false);
  let reduced = $state(false);
  let themeTick = $state(0);
  let ranToCap = $state(false);

  const fmtLoss = (v: number) => (v < 0.001 && v > 0 ? v.toExponential(1).replace('e-', 'e−') : fmt(v, 4));
  const noAnim = $derived(lite || reduced);
  const S0 = $derived(stats(pts, prm, lambda));
  const L = $derived(lipschitz(pts, lambda));
  const n1 = $derived(pts.filter((p) => p.c === 1).length);
  const wrong = $derived(pts.map((p) => (p.c === 1 ? !(prm.w1 * p.x + prm.w2 * p.y + prm.b > 0) : prm.w1 * p.x + prm.w2 * p.y + prm.b > 0)));

  // ---------------------------------------------------------------- plot geometry: a square, equal scale on both axes
  const padL = 30, padR = 10, padT = 10, padB = 26;
  let W = $state(280);
  const side = $derived(Math.min(W > 60 ? W : 280, 520));
  const bw = $derived(side - padL - padR);
  const bh = $derived(bw);
  const H = $derived(bh + padT + padB);
  let svgEl: SVGSVGElement | undefined = $state();
  let canvas: HTMLCanvasElement | undefined = $state();
  let root: HTMLDivElement | undefined = $state();
  const k = $derived(bw / (2 * RANGE));
  const sx = (x: number) => padL + (x + RANGE) * k;
  const sy = (y: number) => padT + bh - (y + RANGE) * k;
  const S = $derived<Scales>({
    sx, sy,
    ix: (u) => (u - padL) / k - RANGE,
    iy: (v) => (padT + bh - v) / k - RANGE,
    toData: (e) => {
      const r = svgEl!.getBoundingClientRect();
      const u = ((e.clientX - r.left) / r.width) * side;
      const v = ((e.clientY - r.top) / r.height) * H;
      return { x: (u - padL) / k - RANGE, y: (padT + bh - v) / k - RANGE };
    },
    width: side, height: H, box: { left: padL, right: padL + bw, top: padT, bottom: padT + bh },
  });
  const ticks = [-3, -2, -1, 0, 1, 2, 3];

  // ---------------------------------------------------------------- shading (canvas, low resolution, scaled by the browser)
  function colorOf(name: string, fallback: string) {
    const v = root ? getComputedStyle(root).getPropertyValue(name).trim() : '';
    return v || fallback;
  }
  $effect(() => {
    void themeTick; void side;
    const p = prm;
    if (!canvas) return;
    const cell = 6;
    const nx = Math.ceil(bw / cell), ny = Math.ceil(bh / cell);
    canvas.width = nx; canvas.height = ny;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const c1 = colorOf('--c-value', '#2563eb'), c0 = colorOf('--c-second', '#db2777');
    ctx.clearRect(0, 0, nx, ny);
    for (let j = 0; j < ny; j++) {
      const y = RANGE - ((j + 0.5) / ny) * 2 * RANGE;
      for (let i = 0; i < nx; i++) {
        const x = -RANGE + ((i + 0.5) / nx) * 2 * RANGE;
        const pr = sigmoid(p.w1 * x + p.w2 * y + p.b);
        ctx.globalAlpha = 0.5 * Math.abs(2 * pr - 1);
        ctx.fillStyle = pr > 0.5 ? c1 : c0;
        ctx.fillRect(i, j, 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  });

  const T = Math.log(3); // z at p = 0.75
  const line50 = $derived(lineInBox(prm, 0));
  const lineHi = $derived(lineInBox(prm, T));
  const lineLo = $derived(lineInBox(prm, -T));
  const wArrow = $derived.by(() => {
    const n2 = prm.w1 * prm.w1 + prm.w2 * prm.w2;
    if (n2 < 1e-10) return null;
    const ox = (-prm.b * prm.w1) / n2, oy = (-prm.b * prm.w2) / n2; // the boundary point nearest the origin
    if (Math.abs(ox) > RANGE - 0.5 || Math.abs(oy) > RANGE - 0.5) return null;
    const nrm = Math.sqrt(n2), len = 0.7;
    return arrowGeometry(sx(ox), sy(oy), sx(ox + (prm.w1 / nrm) * len), sy(oy + (prm.w2 / nrm) * len), 9);
  });

  // ---------------------------------------------------------------- training
  function checkpoint(t: number) { return t < 10 ? t + 1 : Math.max(t + 1, Math.ceil(t * 1.1)); }
  function record() { hist = [...hist, { t: steps, loss: stats(pts, prm, lambda).loss, w: Math.hypot(prm.w1, prm.w2) }]; }
  function run(count: number) {
    let left = count;
    while (left > 0) {
      const next = checkpoint(hist[hist.length - 1].t);
      const chunk = Math.min(left, next - steps);
      if (chunk <= 0) { record(); continue; }
      prm = train(pts, prm, eta, lambda, chunk);
      steps += chunk; left -= chunk;
      if (steps >= next) record();
    }
  }
  function toEnd() {
    // up to 20 000 steps, stop early when the gradient is tiny
    ranToCap = false;
    let done = 0;
    while (done < 20000) {
      run(500); done += 500;
      if (stats(pts, prm, lambda).gnorm < 1e-6) return;
    }
    ranToCap = true;
  }
  function resetWeights() { playing = false; prm = { w1: 0, w2: 0, b: 0 }; steps = 0; ranToCap = false; hist = [{ t: 0, loss: stats(pts, prm, lambda).loss, w: 0 }]; }
  function loadPreset(key: string) {
    presetKey = key; pts = clone(PRESETS.find((q) => q.key === key)!.pts); sel = null; resetWeights();
  }

  $effect(() => {
    if (!playing || noAnim) return;
    let raf = 0;
    const frame = () => {
      run(spf);
      const s = stats(pts, prm, lambda);
      if (s.gnorm < 1e-7 || steps >= 200000) { playing = false; return; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  });
  $effect(() => { if (noAnim) playing = false; });

  // ---------------------------------------------------------------- editing points
  function addPoint(x: number, y: number, c: 0 | 1) {
    if (pts.length >= MAX_POINTS) return;
    pts = [...pts, { x: clamp(Math.round(x * 10) / 10, -RANGE + 0.1, RANGE - 0.1), y: clamp(Math.round(y * 10) / 10, -RANGE + 0.1, RANGE - 0.1), c }];
    sel = pts.length - 1;
  }
  function bgClick(e: MouseEvent) {
    if (mode === 'drag') { sel = null; return; }
    const p = S.toData(e);
    addPoint(p.x, p.y, mode === 'add1' ? 1 : 0);
  }
  function removeSel() { if (sel === null) return; const i = sel; pts = pts.filter((_, j) => j !== i); sel = pts.length ? Math.min(i, pts.length - 1) : null; }
  function flipSel() { if (sel === null) return; pts[sel].c = pts[sel].c === 1 ? 0 : 1; }
  function nextSel(d: number) { if (!pts.length) return; sel = sel === null ? 0 : (sel + d + pts.length) % pts.length; }
  async function focusPoint(i: number | null) { await tick(); if (i !== null) (svgEl?.querySelector(`[data-pi="${i}"]`) as SVGElement | null)?.focus(); }
  function pointKey(e: KeyboardEvent, i: number) {
    const step = e.shiftKey ? 0.5 : 0.1;
    const mv = (dx: number, dy: number) => { pts[i].x = clamp(Math.round((pts[i].x + dx) * 10) / 10, -RANGE + 0.05, RANGE - 0.05); pts[i].y = clamp(Math.round((pts[i].y + dy) * 10) / 10, -RANGE + 0.05, RANGE - 0.05); sel = i; e.preventDefault(); };
    if (e.key === 'ArrowLeft') mv(-step, 0);
    else if (e.key === 'ArrowRight') mv(step, 0);
    else if (e.key === 'ArrowUp') mv(0, step);
    else if (e.key === 'ArrowDown') mv(0, -step);
    else if (e.key === 'Delete' || e.key === 'Backspace') { sel = i; removeSel(); focusPoint(sel); e.preventDefault(); }
    else if (e.key === 'c' || e.key === 'C') { sel = i; flipSel(); e.preventDefault(); }
    else if (e.key === 'PageDown' || e.key === ']') { sel = i; nextSel(1); focusPoint(sel); e.preventDefault(); }
    else if (e.key === 'PageUp' || e.key === '[') { sel = i; nextSel(-1); focusPoint(sel); e.preventDefault(); }
  }
  const rovingIndex = $derived(sel !== null && sel < pts.length ? sel : 0);

  // ---------------------------------------------------------------- status text
  const status = $derived.by(() => {
    const s = S0;
    if (pts.length === 0) return { cls: '', text: 'There are no points. Add some with the buttons or by tapping the plot in an Add mode.' };
    if (n1 === 0 || n1 === pts.length) return { cls: 'warn', text: 'Only one class is present, so there is nothing to tell apart. The loss can be pushed toward 0 by making every score large with the same sign.' };
    if (s.sep && lambda === 0) return { cls: 'warn', text: `Every point is on its correct side, so a separating line exists. With λ = 0 the loss can always be lowered by making the weights larger: they keep growing (‖w‖ = ${fmt(s.wnorm, 2)} now) and training never reaches a best line.` };
    if (s.sep) return { cls: 'good', text: `The classes can be separated, but the penalty λ keeps the weights finite${s.gnorm < 1e-4 ? ': the line has settled' : ''}.` };
    if (s.gnorm < 1e-4) return { cls: 'good', text: `Converged: the gradient is nearly 0, so this is the best line for this objective (the loss is convex, so there is no other valley). It still puts ${pts.length - s.correct} of ${pts.length} points on the wrong side.` };
    if (steps === 0) return { cls: '', text: 'The weights are all 0, so every probability is 0.5. Press Play, or step by hand.' };
    return { cls: '', text: `Step ${steps}: ${s.correct} of ${pts.length} points on the correct side. Keep training until the gradient is near 0.` };
  });
  const etaWarn = $derived(eta > 2 / L);

  // ---------------------------------------------------------------- history charts (log-scaled steps)
  const CW = $derived(side), CHt = 96, cl = 38, cr = 10, ct = 14, cb = 22;
  const maxT = $derived(Math.max(100, hist[hist.length - 1].t));
  const xr = $derived(Math.log10(maxT));
  const cx = (t: number) => cl + (Math.log10(t + 1) / Math.log10(maxT + 1)) * (CW - cl - cr);
  const yMax = (key: 'loss' | 'w') => { const m = Math.max(...hist.map((h) => h[key])); return m <= 0 ? 1 : m * 1.08; };
  function pathOf(key: 'loss' | 'w') {
    const m = yMax(key);
    return hist.map((h, i) => `${i ? 'L' : 'M'}${cx(h.t).toFixed(1)} ${(ct + (CHt - ct - cb) * (1 - h[key] / m)).toFixed(1)}`).join(' ');
  }
  const xTicks = $derived([0, 1, 10, 100, 1000, 10000, 100000].filter((t) => t <= maxT));
  const lossMax = $derived(yMax('loss'));
  const wMax = $derived(yMax('w'));
  const lastH = $derived(hist[hist.length - 1]);

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    const mo = new MutationObserver(() => { themeTick++; });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });
    const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
    const onMq = () => { themeTick++; };
    mq?.addEventListener('change', onMq);
    return () => { window.removeEventListener('lml-lite-change', readLite); mo.disconnect(); mq?.removeEventListener('change', onMq); };
  });

  const ariaPlot = $derived(`Scatter plot of ${pts.length} points, ${n1} of class 1 (blue circles) and ${pts.length - n1} of class 0 (pink squares). Weights w1 = ${fmt(prm.w1, 2)}, w2 = ${fmt(prm.w2, 2)}, bias ${fmt(prm.b, 2)}. ${S0.correct} points are on the correct side of the decision boundary.`);
</script>

<div class="widget lr-widget" bind:this={root} data-testid="lr-widget" data-lite={lite}>
  <p class="widget-title">Train a logistic regression on 2-D points</p>
  <div class="widget-row" role="group" aria-label="Choose a data set">
    {#each PRESETS as q (q.key)}
      <button type="button" class="btn btn-small" aria-pressed={presetKey === q.key} data-testid={`lr-preset-${q.key}`} onclick={() => loadPreset(q.key)}>{q.name}</button>
    {/each}
  </div>
  <p class="note" data-testid="lr-note">{PRESETS.find((q) => q.key === presetKey)?.note} These points are made up.</p>

  <div class="map" bind:clientWidth={W}>
    <div class="stack" style={`width:${side}px;height:${H}px`}>
      <canvas bind:this={canvas} class="shade" style={`left:${padL}px;top:${padT}px;width:${bw}px;height:${bh}px`} aria-hidden="true"></canvas>
      <svg bind:this={svgEl} viewBox={`0 0 ${side} ${H}`} width={side} height={H} role="group" aria-label={ariaPlot} data-testid="lr-svg">
        <rect class="frame" x={padL} y={padT} width={bw} height={bh} onclick={bgClick} role="presentation" data-testid="lr-bg" style:cursor={mode === 'drag' ? 'default' : 'crosshair'} />
        <g class="axes" aria-hidden="true">
          {#each ticks as t (t)}
            <text x={sx(t)} y={padT + bh + 15} text-anchor="middle">{t}</text>
            <text x={padL - 5} y={sy(t) + 4} text-anchor="end">{t}</text>
          {/each}
          <text class="axis-label" x={padL + bw} y={padT + bh + 24} text-anchor="end">x₁</text>
          <text class="axis-label" x={3} y={padT + 10}>x₂</text>
        </g>
        <svg x={padL} y={padT} width={bw} height={bh} viewBox={`${padL} ${padT} ${bw} ${bh}`} style="pointer-events:none; overflow:hidden">
          {#if lineLo}<line class="iso" x1={sx(lineLo[0])} y1={sy(lineLo[1])} x2={sx(lineLo[2])} y2={sy(lineLo[3])} data-testid="lr-iso-lo" />{/if}
          {#if lineHi}<line class="iso" x1={sx(lineHi[0])} y1={sy(lineHi[1])} x2={sx(lineHi[2])} y2={sy(lineHi[3])} data-testid="lr-iso-hi" />{/if}
          {#if line50}<line class="boundary" x1={sx(line50[0])} y1={sy(line50[1])} x2={sx(line50[2])} y2={sy(line50[3])} data-testid="lr-boundary" />{/if}
          {#if wArrow}<line {...wArrow.shaft} class="warrow" /><polygon points={wArrow.head} class="whead" />{/if}
        </svg>
        {#each pts as q, i (i)}
          <g class="pt" class:sel={sel === i} class:wrong={wrong[i]} tabindex={i === rovingIndex ? 0 : -1} role="button" data-pi={i} data-testid={`lr-pt-${i}`}
            aria-label={`Class ${q.c} point ${i + 1} of ${pts.length} at (${fmt(q.x, 1)}, ${fmt(q.y, 1)})${wrong[i] ? ', on the wrong side' : ''}. Arrow keys move it, C flips its class, Delete removes it, Page Up and Page Down choose another point.`}
            onkeydown={(e) => pointKey(e, i)} onfocus={() => { sel = i; }}
            {@attach draggable(() => S, (x, y) => { if (mode === 'drag') { pts[i].x = clamp(x, -RANGE + 0.05, RANGE - 0.05); pts[i].y = clamp(y, -RANGE + 0.05, RANGE - 0.05); } })}
            onpointerdown={() => { if (mode === 'drag') sel = i; }}>
            <circle cx={sx(q.x)} cy={sy(q.y)} r="17" fill="transparent" />
            {#if wrong[i]}<circle cx={sx(q.x)} cy={sy(q.y)} r="11" class="ring" />{/if}
            {#if sel === i}<circle cx={sx(q.x)} cy={sy(q.y)} r="14" class="selring" />{/if}
            {#if q.c === 1}
              <circle cx={sx(q.x)} cy={sy(q.y)} r="6.5" class="p1" />
            {:else}
              <rect x={sx(q.x) - 6} y={sy(q.y) - 6} width="12" height="12" class="p0" />
            {/if}
          </g>
        {/each}
      </svg>
    </div>
  </div>
  <p class="legend"><span class="lg c1">●</span> class 1 &nbsp; <span class="lg c0">■</span> class 0 &nbsp; thick line: <b>p = 0.5</b> (z = 0); thin lines: p = 0.25 and 0.75; red ring: wrong side; arrow: direction of w.</p>

  <div class="widget-row" role="group" aria-label="What a tap on the plot does">
    <button type="button" class="btn btn-small" aria-pressed={mode === 'drag'} data-testid="lr-mode-drag" onclick={() => (mode = 'drag')}>Drag points</button>
    <button type="button" class="btn btn-small" aria-pressed={mode === 'add1'} data-testid="lr-mode-add1" onclick={() => (mode = 'add1')}>Tap adds class 1</button>
    <button type="button" class="btn btn-small" aria-pressed={mode === 'add0'} data-testid="lr-mode-add0" onclick={() => (mode = 'add0')}>Tap adds class 0</button>
  </div>
  <div class="widget-row" role="group" aria-label="Edit the selected point">
    <button type="button" class="btn btn-small" data-testid="lr-prev" onclick={() => { nextSel(-1); focusPoint(sel); }}>◀ Point</button>
    <button type="button" class="btn btn-small" data-testid="lr-next" onclick={() => { nextSel(1); focusPoint(sel); }}>Point ▶</button>
    <button type="button" class="btn btn-small" data-testid="lr-flip" disabled={sel === null} onclick={flipSel}>Flip class</button>
    <button type="button" class="btn btn-small" data-testid="lr-remove" disabled={sel === null} onclick={removeSel}>Remove</button>
    <button type="button" class="btn btn-small" data-testid="lr-add1" disabled={pts.length >= MAX_POINTS} onclick={() => addPoint(0, 0, 1)}>Add class 1 at centre</button>
    <button type="button" class="btn btn-small" data-testid="lr-add0" disabled={pts.length >= MAX_POINTS} onclick={() => addPoint(0, 0, 0)}>Add class 0 at centre</button>
  </div>

  <div class="widget-controls two">
    <Slider label="Step size η" bind:value={eta} min={0.05} max={3} step={0.05} digits={2} />
    <Slider label="Penalty λ (L2)" bind:value={lambda} min={0} max={0.5} step={0.01} digits={2} />
    {#if !noAnim}<Slider label="Steps per frame" bind:value={spf} min={1} max={50} step={1} digits={0} />{/if}
  </div>
  <p class="note small">Safe step size from the curvature bound: 1/L = <b data-testid="lr-safe">{fmt(1 / L, 2)}</b>.{#if etaWarn} <span class="warn">η is above 2/L, so steps can overshoot and the loss may bounce.</span>{/if}</p>

  <div class="widget-row" role="group" aria-label="Training">
    {#if noAnim}
      <button type="button" class="btn btn-primary btn-small" data-testid="lr-toend" onclick={toEnd}>Train to the end</button>
    {:else}
      <button type="button" class="btn btn-primary btn-small" data-testid="lr-play" aria-pressed={playing} onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
    <button type="button" class="btn btn-small" data-testid="lr-step1" onclick={() => run(1)}>+1 step</button>
    <button type="button" class="btn btn-small" data-testid="lr-step100" onclick={() => run(100)}>+100</button>
    <button type="button" class="btn btn-small" data-testid="lr-step10000" onclick={() => run(10000)}>+10 000</button>
    <button type="button" class="btn btn-small" data-testid="lr-reset" onclick={resetWeights}>Reset weights</button>
  </div>

  <div class="readouts two" data-testid="lr-readouts">
    <div>step <b data-testid="lr-steps">{steps}</b></div>
    <div>accuracy <b data-testid="lr-acc">{S0.correct}/{pts.length}</b></div>
    <div><span class="c-value">w₁</span> = <b data-testid="lr-w1">{fmt(prm.w1, 3)}</b></div>
    <div><span class="c-value">w₂</span> = <b data-testid="lr-w2">{fmt(prm.w2, 3)}</b></div>
    <div><span class="c-value">b</span> = <b data-testid="lr-b">{fmt(prm.b, 3)}</b></div>
    <div>‖w‖ = <b data-testid="lr-wnorm">{fmt(S0.wnorm, 3)}</b></div>
    <div>BCE loss = <b data-testid="lr-loss">{fmtLoss(S0.loss)}</b></div>
    <div class="c-grad">‖gradient‖ {S0.gnorm < 1e-4 ? '' : '= '}<b data-testid="lr-gnorm">{S0.gnorm < 1e-4 ? '< 0.0001' : fmt(S0.gnorm, 4)}</b></div>
    {#if lambda > 0}<div class="full">penalty (λ/2)‖w‖² = <b data-testid="lr-pen">{fmt(S0.penalty, 4)}</b>; objective = <b data-testid="lr-obj">{fmt(S0.objective, 4)}</b></div>{/if}
  </div>
  <p class={`status ${status.cls}`} aria-live="polite" data-testid="lr-status">{status.text}{#if ranToCap} The run stopped at the 20 000-step limit.{/if}</p>

  <svg class="chart" viewBox={`0 0 ${CW} ${CHt}`} width={CW} height={CHt} role="img" data-testid="lr-chart-loss" aria-label={`Loss against steps on a log scale. Now ${fmt(lastH.loss, 4)}.`}>
    <rect class="frame" x={cl} y={ct} width={CW - cl - cr} height={CHt - ct - cb} />
    <g class="axes">
      <text x={cl - 4} y={ct + 8} text-anchor="end">{fmt(lossMax, 2)}</text>
      <text x={cl - 4} y={CHt - cb} text-anchor="end">0</text>
      <text class="axis-label" x={cl} y={10}>BCE loss</text>
      <text class="axis-label" x={CW - cr} y={10} text-anchor="end">steps, log scale</text>
      {#each xTicks as t (t)}<text x={cx(t)} y={CHt - 8} text-anchor="middle">{t >= 1000 ? `${t / 1000}k` : t}</text>{/each}
    </g>
    <path class="curve loss" d={pathOf('loss')} />
  </svg>
  <svg class="chart" viewBox={`0 0 ${CW} ${CHt}`} width={CW} height={CHt} role="img" data-testid="lr-chart-w" aria-label={`Weight length against steps on a log scale. Now ${fmt(lastH.w, 3)}.`}>
    <rect class="frame" x={cl} y={ct} width={CW - cl - cr} height={CHt - ct - cb} />
    <g class="axes">
      <text x={cl - 4} y={ct + 8} text-anchor="end">{fmt(wMax, 1)}</text>
      <text x={cl - 4} y={CHt - cb} text-anchor="end">0</text>
      <text class="axis-label" x={cl} y={10}>‖w‖</text>
      {#each xTicks as t (t)}<text x={cx(t)} y={CHt - 8} text-anchor="middle">{t >= 1000 ? `${t / 1000}k` : t}</text>{/each}
      <text class="axis-label" x={CW - cr} y={10} text-anchor="end">steps, log scale</text>
    </g>
    <path class="curve wn" d={pathOf('w')} />
  </svg>

  <p class="widget-hint">The objective is the mean binary cross-entropy plus (λ/2)‖w‖², and the bias b is not penalised. The shading is σ(w₁x₁ + w₂x₂ + b): darker means more sure. Keyboard: Tab to a point, arrow keys move it (Shift for bigger steps), C flips its class, Delete removes it, Page Up and Page Down choose another point.</p>
</div>

<style>
  .note { margin: 0.4rem 0.25rem; font-size: 0.88rem; color: var(--text-muted); }
  .note.small { font-size: 0.85rem; margin-top: 0.2rem; }
  .warn { color: var(--c-bad); }
  .map { max-width: 520px; margin: 0.5rem auto 0; overflow: hidden; }
  .stack { position: relative; margin: 0 auto; max-width: 100%; }
  .shade { position: absolute; image-rendering: auto; pointer-events: none; }
  svg { display: block; margin: 0 auto; max-width: 100%; }
  .stack > svg { position: absolute; left: 0; top: 0; }
  .frame { fill: transparent; stroke: var(--border); }
  .chart .frame { fill: var(--bg-sunken); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12px; }
  .boundary { stroke: var(--text); stroke-width: 3; stroke-linecap: round; }
  .iso { stroke: var(--text-muted); stroke-width: 1.4; stroke-dasharray: 5 4; }
  .warrow { stroke: var(--text); stroke-width: 2.4; stroke-linecap: round; }
  .whead { fill: var(--text); }
  .pt { cursor: grab; touch-action: none; outline: none; }
  .p1 { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .p0 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .ring { fill: none; stroke: var(--c-bad); stroke-width: 2.2; }
  .selring { fill: none; stroke: var(--text); stroke-width: 1.6; stroke-dasharray: 3 2; }
  .pt:focus-visible .selring { stroke-width: 2.6; }
  .pt:focus-visible .p1, .pt:focus-visible .p0 { stroke: var(--text); stroke-width: 2.5; }
  .legend { margin: 0.4rem 0.25rem; font-size: 0.82rem; color: var(--text-muted); }
  .lg.c1 { color: var(--c-value); } .lg.c0 { color: var(--c-second); }
  .chart { margin-top: 0.5rem; }
  .curve { fill: none; stroke-width: 2.2; stroke-linejoin: round; }
  .curve.loss { stroke: var(--c-value); }
  .curve.wn { stroke: var(--c-good); }
  .c-grad { color: var(--c-grad); }
  .readouts div { overflow-wrap: anywhere; }
  button[aria-pressed='true'] { border-color: var(--accent); background: color-mix(in srgb, var(--accent) 14%, var(--bg-elev)); }
</style>
