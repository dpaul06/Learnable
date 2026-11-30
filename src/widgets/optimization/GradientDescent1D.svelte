<script lang="ts">
  // P1.F3: a ball rolling downhill one gradient step at a time. Change the learning rate,
  // drag the starting point, and watch convergence, zig-zagging or divergence.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt } from '../kit/math';

  type Fn = {
    key: string;
    name: string;
    f: (x: number) => number;
    df: (x: number) => number;
    x: [number, number];
    y: [number, number];
    start: number;
    lrMax: number;
    lrPresets: { small: number; good: number; big: number };
  };

  const FNS: Fn[] = [
    {
      key: 'bowl', name: 'Bowl: f(x) = x²',
      f: (x) => x * x, df: (x) => 2 * x,
      x: [-3.2, 3.2], y: [-0.6, 10], start: 3, lrMax: 1.1,
      lrPresets: { small: 0.02, good: 0.1, big: 1.05 },
    },
    {
      key: 'valleys', name: 'Two valleys: f(x) = x⁴/4 − x² + 0.4x',
      f: (x) => x ** 4 / 4 - x * x + 0.4 * x, df: (x) => x ** 3 - 2 * x + 0.4,
      x: [-2.4, 2.4], y: [-2, 4], start: 2, lrMax: 0.5,
      lrPresets: { small: 0.01, good: 0.1, big: 0.45 },
    },
  ];

  let { initial = 'bowl' }: { initial?: 'bowl' | 'valleys' } = $props();

  let fnKey = $state(initial);
  const F = $derived(FNS.find((f) => f.key === fnKey)!);
  let lr = $state(0.1);
  let start = $state(FNS.find((f) => f.key === initial)!.start);
  let history = $state<number[]>([FNS.find((f) => f.key === initial)!.start]);
  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const MAX_STEPS = 60;
  const x = $derived(history[history.length - 1]);
  const slope = $derived(F.df(x));
  const stepSize = $derived(-lr * slope);
  const exploded = $derived(!Number.isFinite(x) || Math.abs(x) > 50);
  const converged = $derived(history.length > 1 && Math.abs(stepSize) < 1e-4);

  const status = $derived.by(() => {
    const n = history.length - 1;
    if (exploded) return { cls: 'bad', text: `Diverged after ${n} step${n === 1 ? '' : 's'}. The learning rate is too big: every step overshoots further than the last.` };
    if (converged) return { cls: 'good', text: `Converged after ${n} step${n === 1 ? '' : 's'}, at x ≈ ${fmt(x, 3)}. The slope there is ≈ 0, so the steps have shrunk to nothing.` };
    if (n >= 3) {
      const d = history.slice(-4).map((v) => F.df(v));
      const flips = d.slice(1).every((v, i) => Math.sign(v) !== Math.sign(d[i]));
      const growing = Math.abs(d[d.length - 1]) > Math.abs(d[d.length - 2]) * 1.0001;
      if (flips && growing) return { cls: 'bad', text: 'Diverging: each step jumps past the bottom and lands higher up the other side.' };
      if (flips && Math.abs(Math.abs(d[d.length - 1]) - Math.abs(d[d.length - 2])) < 1e-6)
        return { cls: 'warn', text: 'Stuck bouncing between the same two points forever: the step exactly overshoots.' };
      if (flips) return { cls: 'warn', text: 'Zig-zagging: each step overshoots the bottom, but by less each time.' };
    }
    if (n >= MAX_STEPS) return { cls: 'warn', text: `Still not there after ${n} steps: the learning rate is very small, so progress is slow.` };
    if (n === 0) return { cls: '', text: 'Press Step to take one gradient-descent step, or Play to keep going.' };
    return { cls: '', text: `Step ${n}: moving downhill.` };
  });

  const finished = $derived(exploded || converged || history.length - 1 >= MAX_STEPS);

  function step() {
    if (finished) return;
    history = [...history, x - lr * F.df(x)];
  }
  function stop() { playing = false; clearInterval(timer); }
  function play() {
    if (finished) reset();
    playing = true;
    timer = setInterval(() => { step(); if (finished) stop(); }, 420);
  }
  function reset() { stop(); history = [start]; }
  function chooseFn(key: string) {
    stop();
    fnKey = key as typeof fnKey;
    const f = FNS.find((g) => g.key === key)!;
    lr = Math.min(lr, f.lrMax);
    start = f.start;
    history = [start];
  }
  function setStart(v: number) {
    stop();
    start = +clamp(v, F.x[0] + 0.05, F.x[1] - 0.05).toFixed(2);
    history = [start];
  }

  // Curve sampled once per function.
  const curve = $derived.by(() => {
    const pts: [number, number][] = [];
    const n = 160;
    for (let i = 0; i <= n; i++) {
      const xv = F.x[0] + ((F.x[1] - F.x[0]) * i) / n;
      pts.push([xv, F.f(xv)]);
    }
    return pts;
  });

  const losses = $derived(history.map((v) => (Number.isFinite(F.f(v)) ? F.f(v) : NaN)));
  const lossMax = $derived(Math.max(F.y[1] * 0.6, ...losses.filter((v) => Number.isFinite(v) && v < F.y[1] * 3)));
</script>

<div class="widget">
  <div class="widget-row fn-row" role="radiogroup" aria-label="Function to minimize">
    {#each FNS as f (f.key)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={fnKey === f.key} class:active={fnKey === f.key} onclick={() => chooseFn(f.key)}>{f.name}</button>
    {/each}
  </div>

  <Plot x={F.x} y={F.y} aspect={0.6} maxHeight={380} xLabel="x" yLabel="f(x)"
    label={`Plot of ${F.name}. The ball is at x = ${fmt(x)}, where f(x) = ${fmt(F.f(x))} and the slope is ${fmt(slope)}.`}>
    {#snippet children(s)}
      {@const inView = Number.isFinite(x) && x >= F.x[0] && x <= F.x[1]}
      <polyline class="curve" points={curve.map(([a, b]) => `${s.sx(a)},${s.sy(b)}`).join(' ')} />

      <!-- path taken so far -->
      {#each history.slice(0, -1) as h, i (i)}
        {@const nx = history[i + 1]}
        {#if Number.isFinite(nx)}
          <line class="trail" x1={s.sx(h)} y1={s.sy(F.f(h))} x2={s.sx(nx)} y2={s.sy(F.f(nx))} opacity={0.25 + 0.75 * ((i + 1) / history.length)} />
        {/if}
        <circle cx={s.sx(h)} cy={s.sy(F.f(h))} r="4" class="past" opacity={0.25 + 0.75 * ((i + 1) / history.length)} />
      {/each}

      {#if inView && !finished}
        <!-- tangent line: the gradient (always orange) -->
        {@const dx = 0.7}
        <line class="tangent" x1={s.sx(x - dx)} y1={s.sy(F.f(x) - slope * dx)} x2={s.sx(x + dx)} y2={s.sy(F.f(x) + slope * dx)} />
        <!-- the step that will be taken next, drawn along the x-axis -->
        {@const g = arrowGeometry(s.sx(x), s.box.bottom - 10, s.sx(clamp(x + stepSize, F.x[0], F.x[1])), s.box.bottom - 10, 9)}
        <line class="step-guide" x1={s.sx(x)} y1={s.sy(F.f(x))} x2={s.sx(x)} y2={s.box.bottom - 10} />
        <line {...g.shaft} class="step-arrow" />
        <polygon points={g.head} fill="var(--c-grad)" />
      {/if}

      {#if inView}
        <g class="handle" tabindex="0" role="slider" aria-label="Starting point. Drag along the curve, or use arrow keys."
          aria-valuemin={F.x[0]} aria-valuemax={F.x[1]} aria-valuenow={start}
          onkeydown={(e) => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); setStart(start + (e.key === 'ArrowLeft' ? -0.1 : 0.1)); } }}
          {@attach draggable(() => s, (px) => setStart(px))}>
          <circle cx={s.sx(x)} cy={s.sy(F.f(x))} r="22" fill="transparent" />
          <circle class="handle-ring ball" cx={s.sx(x)} cy={s.sy(F.f(x))} r="9" />
        </g>
      {:else}
        <text class="offchart" x={x > 0 ? s.box.right - 6 : s.box.left + 6} y={s.box.top + 18} text-anchor={x > 0 ? 'end' : 'start'}>
          {x > 0 ? 'ball flew off the chart →' : '← ball flew off the chart'}
        </text>
      {/if}
    {/snippet}
  </Plot>

  <p class={`status ${status.cls}`} aria-live="polite">{status.text}</p>

  <div class="widget-row">
    <button class="btn btn-primary btn-small" type="button" onclick={step} disabled={finished || playing}>Step</button>
    {#if playing}
      <button class="btn btn-small" type="button" onclick={stop}>❚❚ Pause</button>
    {:else}
      <button class="btn btn-small" type="button" onclick={play}>▶ Play</button>
    {/if}
    <button class="btn btn-small" type="button" onclick={reset}>Reset</button>
  </div>

  <div class="widget-controls">
    <Slider label="Learning rate η" bind:value={lr} min={0.005} max={F.lrMax} step={0.005} digits={3} oninput={reset} />
    <div class="widget-row lr-presets">
      <span class="muted">Try:</span>
      <button class="btn btn-small" type="button" onclick={() => { lr = F.lrPresets.small; reset(); }}>too small ({F.lrPresets.small})</button>
      <button class="btn btn-small" type="button" onclick={() => { lr = F.lrPresets.good; reset(); }}>about right ({F.lrPresets.good})</button>
      <button class="btn btn-small" type="button" onclick={() => { lr = F.lrPresets.big; reset(); }}>too big ({F.lrPresets.big})</button>
    </div>
  </div>

  <div class="readouts two">
    <div>step {history.length - 1}</div>
    <div>x = {fmt(x, 3)}</div>
    <div>f(x) = {fmt(F.f(x), 3)}</div>
    <div><span class="c-grad">slope f′(x) = {fmt(slope, 3)}</span></div>
    <div class="full">next step = −η·f′(x) = −{fmt(lr, 3)} × {fmt(slope, 3)} = <span class="c-grad">{fmt(stepSize, 3)}</span></div>
  </div>

  <div class="loss-plot">
    <p class="widget-title">Loss curve: f(x) after each step</p>
    <Plot x={[0, Math.max(10, history.length)]} y={[Math.min(F.y[0], 0), lossMax * 1.1]} aspect={0.28} minHeight={120} maxHeight={170} xLabel="step"
      label={`Loss after each step: ${losses.slice(-6).map((v) => fmt(v)).join(', ')}`}>
      {#snippet children(s)}
        <polyline class="loss-line" points={losses.map((v, i) => (Number.isFinite(v) ? `${s.sx(i)},${s.sy(Math.min(v, lossMax * 2))}` : '')).join(' ')} />
        {#each losses as v, i (i)}
          {#if Number.isFinite(v)}<circle cx={s.sx(i)} cy={s.sy(Math.min(v, lossMax * 2))} r="2.5" class="loss-dot" />{/if}
        {/each}
      {/snippet}
    </Plot>
  </div>
  <p class="widget-hint">Drag the ball to choose a different starting point.</p>
</div>

<style>
  .fn-row { margin: 0 0 0.6rem; }
  .fn-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; }
  .trail { stroke: var(--c-value); stroke-width: 2; }
  .past { fill: var(--c-value); }
  .tangent { stroke: var(--c-grad); stroke-width: 2.5; stroke-linecap: round; }
  .step-guide { stroke: var(--c-grad); stroke-width: 1; stroke-dasharray: 3 4; opacity: 0.7; }
  .step-arrow { stroke: var(--c-grad); stroke-width: 3; }
  .ball { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 3; }
  .offchart { fill: var(--c-bad); font-weight: 700; font-size: 13px; }
  .lr-presets { margin-top: 0; font-size: 0.875rem; }
  .loss-plot { margin-top: 1rem; }
  .loss-line { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .loss-dot { fill: var(--c-value); }
</style>
