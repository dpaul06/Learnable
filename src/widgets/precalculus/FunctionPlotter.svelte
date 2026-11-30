<script lang="ts">
  // P1.A1: function plotter. Pick a family, move the coefficient sliders, drag the input marker.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { clamp, fmt, snap } from '../kit/math';
  import { curvePath, paren, signed } from './curve';

  type Family = 'linear' | 'quad' | 'exp' | 'abs' | 'step';
  const FAMILIES: { id: Family; name: string }[] = [
    { id: 'linear', name: 'Line' },
    { id: 'quad', name: 'Parabola' },
    { id: 'exp', name: 'Exponential' },
    { id: 'abs', name: 'Absolute value' },
    { id: 'step', name: 'Step' },
  ];

  let family = $state<Family>('linear');
  // one set of coefficients per family, so switching back keeps your settings
  let lin = $state({ m: 2, b: 1 });
  let quad = $state({ a: 1, h: 2, k: 1 });
  let exp = $state({ a: 1, b: 2 });
  let abs = $state({ a: 1, h: 0, k: 0 });
  let step = $state({ t: 0, low: 0, high: 1 });
  let xm = $state(1);
  let snapOn = $state(true);

  const VIEW = 6;
  const MARK = 5.5;

  const f = $derived.by((): ((x: number) => number) => {
    if (family === 'linear') { const { m, b } = lin; return (x) => m * x + b; }
    if (family === 'quad') { const { a, h, k } = quad; return (x) => a * (x - h) ** 2 + k; }
    if (family === 'exp') { const { a, b } = exp; return (x) => a * b ** x; }
    if (family === 'abs') { const { a, h, k } = abs; return (x) => a * Math.abs(x - h) + k; }
    const { t, low, high } = step;
    return (x) => (x < t ? low : high);
  });

  const y = $derived(f(xm));
  const off = $derived(Math.abs(y) > MARK);
  const yShown = $derived(clamp(y, -MARK, MARK));

  const coef = (a: number) => (a === 1 ? '' : a === -1 ? '−' : fmt(a));
  const xs = $derived(fmt(xm));
  const Y = $derived(fmt(y, 3));

  const text = $derived.by(() => {
    if (family === 'linear') {
      const { m, b } = lin;
      const formula = m === 0 ? `f(x) = ${fmt(b)}` : `f(x) = ${coef(m)}x${b === 0 ? '' : signed(fmt(b))}`;
      return { formula, calc: `f(${xs}) = ${paren(fmt(m))} × ${paren(xs)}${signed(fmt(b))} = ${Y}` };
    }
    if (family === 'quad') {
      const { a, h, k } = quad;
      const sq = h === 0 ? 'x²' : `(x${signed(fmt(-h))})²`;
      return {
        formula: `f(x) = ${coef(a)}${sq}${k === 0 ? '' : signed(fmt(k))}`,
        calc: `f(${xs}) = ${paren(fmt(a))} × (${xs}${signed(fmt(-h))})²${signed(fmt(k))} = ${Y}`,
      };
    }
    if (family === 'exp') {
      const { a, b } = exp;
      return {
        formula: `f(x) = ${a === 1 ? '' : fmt(a) + ' · '}${fmt(b)}^x`,
        calc: `f(${xs}) = ${fmt(a)} × ${fmt(b)}^${paren(xs)} = ${Y}`,
      };
    }
    if (family === 'abs') {
      const { a, h, k } = abs;
      return {
        formula: `f(x) = ${coef(a)}|x${h === 0 ? '' : signed(fmt(-h))}|${k === 0 ? '' : signed(fmt(k))}`,
        calc: `f(${xs}) = ${paren(fmt(a))} × |${xs}${signed(fmt(-h))}|${signed(fmt(k))} = ${Y}`,
      };
    }
    const { t, low, high } = step;
    return {
      formula: `f(x) = ${fmt(low)} if x < ${fmt(t)}, otherwise ${fmt(high)}`,
      calc: `${xs} is ${xm < t ? 'less than' : 'at least'} ${fmt(t)}, so f(${xs}) = ${Y}`,
    };
  });

  const facts = $derived.by(() => {
    if (family === 'linear') {
      const { m, b } = lin;
      const slope = m > 0 ? `Slope ${fmt(m)} (positive): increasing. Every +1 in x adds ${fmt(m)} to the output.`
        : m < 0 ? `Slope ${fmt(m)} (negative): decreasing. Every +1 in x changes the output by ${fmt(m)}.`
        : 'Slope 0: the output never changes (a constant function).';
      return { text: `${slope} The line crosses the vertical axis at ${fmt(b)}, because f(0) = ${fmt(b)}.`, range: m === 0 ? `only the number ${fmt(b)}` : 'all numbers' };
    }
    if (family === 'quad') {
      const { a, h, k } = quad;
      if (a === 0) return { text: `With a = 0 the squared part disappears: a flat line at height ${fmt(k)}.`, range: `only the number ${fmt(k)}` };
      return a > 0
        ? { text: `Opens upward. The lowest point (the minimum) is the vertex (${fmt(h)}, ${fmt(k)}). Decreasing to the left of x = ${fmt(h)}, increasing to the right. Mirror-symmetric about x = ${fmt(h)}.`, range: `all numbers ≥ ${fmt(k)}` }
        : { text: `Opens downward. The highest point (the maximum) is the vertex (${fmt(h)}, ${fmt(k)}). Increasing to the left of x = ${fmt(h)}, decreasing to the right.`, range: `all numbers ≤ ${fmt(k)}` };
    }
    if (family === 'exp') {
      const { a, b } = exp;
      if (Math.abs(b - 1) < 1e-9) return { text: `Base 1: 1 to any power is 1, so the output is the constant ${fmt(a)}.`, range: `only the number ${fmt(a)}` };
      return b > 1
        ? { text: `Growth: every +1 in x multiplies the output by ${fmt(b)}. The output at x = 0 is ${fmt(a)}. It is always positive.`, range: 'all numbers above 0 (never reaches 0)' }
        : { text: `Decay: every +1 in x multiplies the output by ${fmt(b)}, so it shrinks toward 0 but never reaches it. The output at x = 0 is ${fmt(a)}.`, range: 'all numbers above 0 (never reaches 0)' };
    }
    if (family === 'abs') {
      const { a, h, k } = abs;
      if (a === 0) return { text: `With a = 0 the V disappears: a flat line at height ${fmt(k)}.`, range: `only the number ${fmt(k)}` };
      return a > 0
        ? { text: `A V shape with its lowest point (the minimum) at (${fmt(h)}, ${fmt(k)}). It has a sharp corner there.`, range: `all numbers ≥ ${fmt(k)}` }
        : { text: `An upside-down V with its highest point (the maximum) at (${fmt(h)}, ${fmt(k)}).`, range: `all numbers ≤ ${fmt(k)}` };
    }
    const { t, low, high } = step;
    return low === high
      ? { text: 'Low and high are equal, so the output never changes.', range: `only the number ${fmt(low)}` }
      : { text: `The output jumps from ${fmt(low)} to ${fmt(high)} at x = ${fmt(t)} and is flat everywhere else. The filled dot marks the value at x = ${fmt(t)} itself; the open dot marks the value it skips.`, range: `only the two numbers ${fmt(low)} and ${fmt(high)}` };
  });

  function keyMove(e: KeyboardEvent) {
    const d = snapOn ? 0.5 : 0.1;
    const dir = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : 0;
    if (!dir) return;
    e.preventDefault();
    xm = clamp(+(xm + dir * d).toFixed(2), -MARK, MARK);
  }
  const drag = (x: number) => { xm = clamp(snap(x, snapOn ? 0.5 : 0.05), -MARK, MARK); };

  const label = $derived(`Graph of ${text.formula}. The input marker is at x = ${xs}, where the output is ${Y}.`);
</script>

<div class="widget plotter">
  <p class="widget-title">Function plotter</p>
  <div class="tabs" role="group" aria-label="Choose a family of functions">
    {#each FAMILIES as fam (fam.id)}
      <button type="button" class="btn btn-small" aria-pressed={family === fam.id} onclick={() => (family = fam.id)}>{fam.name}</button>
    {/each}
  </div>

  <p class="formula" data-testid="formula" aria-live="polite">{text.formula}</p>

  <div class="square">
    <Plot x={[-VIEW, VIEW]} y={[-VIEW, VIEW]} aspect={1} maxHeight={460} axesAtZero xLabel="x (input)" yLabel="f(x) (output)"
      pad={{ top: 10, right: 10, bottom: 10, left: 10 }} {label}>
      {#snippet children(s)}
        {#if family === 'step'}
          {@const { t, low, high } = step}
          <path d={curvePath(() => low, -VIEW, t, s.sx, s.sy, 2)} class="curve" />
          <path d={curvePath(() => high, t, VIEW, s.sx, s.sy, 2)} class="curve" />
          <circle cx={s.sx(t)} cy={s.sy(high)} r="5" fill="var(--c-value)" />
          <circle cx={s.sx(t)} cy={s.sy(low)} r="5" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="2" />
        {:else}
          <path d={curvePath(f, -VIEW, VIEW, s.sx, s.sy)} class="curve" />
        {/if}

        <!-- x → f(x) guide lines -->
        <line x1={s.sx(xm)} y1={s.sy(0)} x2={s.sx(xm)} y2={s.sy(yShown)} class="guide" />
        <line x1={s.sx(0)} y1={s.sy(yShown)} x2={s.sx(xm)} y2={s.sy(yShown)} class="guide" />
        <circle cx={s.sx(xm)} cy={s.sy(0)} r="4" fill="var(--c-value)" />
        <circle cx={s.sx(0)} cy={s.sy(yShown)} r="4" fill="var(--c-grad)" />

        <g class="handle" tabindex="0" role="slider" aria-label="Input x"
          aria-valuemin={-MARK} aria-valuemax={MARK} aria-valuenow={xm} aria-valuetext={`x = ${xs}, f(x) = ${Y}`}
          onkeydown={keyMove}
          {@attach draggable(() => s, (px) => drag(px))}>
          <circle cx={s.sx(xm)} cy={s.sy(yShown)} r="22" fill="transparent" />
          <circle class="handle-ring" cx={s.sx(xm)} cy={s.sy(yShown)} r="8" fill="var(--bg-elev)" stroke="var(--c-second)" stroke-width="3" />
        </g>
      {/snippet}
    </Plot>
  </div>

  <div class="readouts">
    <div class="full"><strong>Input</strong> x = <span class="c-value">{xs}</span> &nbsp;→&nbsp; <strong>output</strong> f({xs}) = <span class="c-grad">{Y}</span>{#if off} <span class="muted">(off the top or bottom of the graph)</span>{/if}</div>
    <div class="full calc" data-testid="calc">{text.calc}</div>
  </div>

  <div class="sliders">
    {#if family === 'linear'}
      <Slider label="m (slope)" bind:value={lin.m} min={-4} max={4} step={0.25} />
      <Slider label="b (intercept)" bind:value={lin.b} min={-5} max={5} step={0.5} />
    {:else if family === 'quad'}
      <Slider label="a (opening)" bind:value={quad.a} min={-3} max={3} step={0.25} />
      <Slider label="h (vertex x)" bind:value={quad.h} min={-4} max={4} step={0.5} />
      <Slider label="k (vertex height)" bind:value={quad.k} min={-4} max={4} step={0.5} />
    {:else if family === 'exp'}
      <Slider label="a (start value, at x = 0)" bind:value={exp.a} min={0.25} max={3} step={0.25} />
      <Slider label="b (growth factor)" bind:value={exp.b} min={0.2} max={3} step={0.1} digits={1} />
    {:else if family === 'abs'}
      <Slider label="a (steepness)" bind:value={abs.a} min={-3} max={3} step={0.25} />
      <Slider label="h (corner x)" bind:value={abs.h} min={-4} max={4} step={0.5} />
      <Slider label="k (corner height)" bind:value={abs.k} min={-4} max={4} step={0.5} />
    {:else}
      <Slider label="t (threshold)" bind:value={step.t} min={-4} max={4} step={0.5} />
      <Slider label="low (output below t)" bind:value={step.low} min={-4} max={4} step={0.5} />
      <Slider label="high (output at or above t)" bind:value={step.high} min={-4} max={4} step={0.5} />
    {/if}
  </div>

  <p class="status" aria-live="polite">{facts.text}</p>
  <p class="widget-hint"><strong>Domain:</strong> all real numbers (every x works). <strong>Range</strong> (outputs you can get): {facts.range}.</p>
  <div class="widget-row">
    <label class="snap"><input type="checkbox" bind:checked={snapOn} /> Snap x to 0.5</label>
  </div>
  <p class="widget-hint">Drag the <span class="c-second">pink</span> marker along the curve, or focus it and use the arrow keys. The <span class="c-value">blue</span> dot is the input, the <span class="c-grad">orange</span> dot the output.</p>
</div>

<style>
  .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.5rem; }
  .tabs button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .formula { font-family: var(--font-mono); font-weight: 700; font-size: 1.05rem; margin: 0.2rem 0.25rem 0.5rem; overflow-wrap: anywhere; }
  .square { max-width: 460px; margin: 0 auto; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  .guide { stroke: var(--text-muted); stroke-width: 1.25; stroke-dasharray: 4 4; }
  .calc { font-family: var(--font-mono); font-size: 0.9rem; overflow-wrap: anywhere; }
  .muted { color: var(--text-muted); font-weight: 400; }
  .sliders { display: grid; gap: 0.35rem; margin-top: 0.6rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr; column-gap: 1.25rem; } }
  .snap { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .snap input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
</style>
