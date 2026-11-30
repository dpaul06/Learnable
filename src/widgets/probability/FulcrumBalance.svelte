<script lang="ts">
  // P1.D4: "Balance the histogram". A probability mass function on the values 0..10 whose bars the student drags
  // (the other bars rescale so the total stays 1). A seesaw under the bars is balanced by a fulcrum at the mean, or at a
  // position the student chooses (then it tips by mean minus fulcrum). Readouts: E[X], E[X^2], Var, sd, and optionally
  // E[(X - c)^2] for the chosen fulcrum c. A toggle adds Y = aX + b, drawn as a second histogram with its own mean and sd.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks, clamp } from '../kit/math';

  const N = 11; // values 0..10
  const XS = Array.from({ length: N }, (_, i) => i);

  type Preset = { key: string; label: string; p: number[] };
  const fromMap = (m: Record<number, number>) => XS.map((x) => m[x] ?? 0);
  const PRESETS: Preset[] = [
    { key: 'die', label: 'Fair die', p: fromMap({ 1: 1 / 6, 2: 1 / 6, 3: 1 / 6, 4: 1 / 6, 5: 1 / 6, 6: 1 / 6 }) },
    { key: 'skew', label: 'Skewed', p: fromMap({ 0: 0.35, 1: 0.25, 2: 0.17, 3: 0.11, 4: 0.07, 5: 0.03, 6: 0.02 }) },
    { key: 'two', label: 'Two humps', p: fromMap({ 1: 0.2, 2: 0.3, 8: 0.3, 9: 0.2 }) },
    { key: 'one', label: 'One bar', p: fromMap({ 4: 1 }) },
    { key: 'flat', label: 'Flat 0 to 10', p: XS.map(() => 1 / N) },
  ];

  let { initial = 'die' }: { initial?: string } = $props();
  const first = PRESETS.find((q) => q.key === initial) ?? PRESETS[0];

  let p = $state<number[]>(first.p.slice());
  let presetKey = $state<string | null>(first.key);
  let touched = $state<number | null>(null);
  let free = $state(false); // true: the fulcrum is where the student put it
  let c = $state(3.5);
  let tf = $state(false); // show Y = aX + b
  let a = $state(2);
  let b = $state(1);
  let lite = $state(false);
  let W = $state(320);

  // ---- statistics (computed from the definitions) ----
  const mu = $derived(p.reduce((s, q, i) => s + XS[i] * q, 0));
  const ex2 = $derived(p.reduce((s, q, i) => s + XS[i] * XS[i] * q, 0));
  const variance = $derived(Math.max(0, p.reduce((s, q, i) => s + (XS[i] - mu) ** 2 * q, 0)));
  const sd = $derived(Math.sqrt(variance));
  const fc = $derived(free ? c : mu); // fulcrum position
  const pull = $derived(mu - fc); // net pull of the weights: positive tips the right side down
  const msq = $derived(p.reduce((s, q, i) => s + (XS[i] - fc) ** 2 * q, 0)); // E[(X - c)^2]
  const mad = $derived(p.reduce((s, q, i) => s + Math.abs(XS[i] - fc) * q, 0)); // E|X - c|
  const onValue = $derived(XS.some((x, i) => p[i] > 1e-9 && Math.abs(x - mu) < 1e-9));
  const tilt = $derived(Math.abs(pull) < 0.005 ? 0 : clamp(pull * 2, -6, 6)); // degrees, clockwise positive

  // Y = aX + b: by the rules, and directly from the Y values
  const muYrule = $derived(a * mu + b);
  const sdYrule = $derived(Math.abs(a) * sd);
  const ys = $derived(XS.map((x) => a * x + b));
  const muYdirect = $derived(p.reduce((s, q, i) => s + ys[i] * q, 0));
  const varYdirect = $derived(Math.max(0, p.reduce((s, q, i) => s + (ys[i] - muYdirect) ** 2 * q, 0)));
  // merge equal Y values (for a = 0 they all coincide)
  const yBars = $derived.by(() => {
    const m = new Map<number, number>();
    ys.forEach((y, i) => { if (p[i] > 1e-12) m.set(+y.toFixed(6), (m.get(+y.toFixed(6)) ?? 0) + p[i]); });
    return [...m.entries()].map(([x, q]) => ({ x, q }));
  });
  const yLo = $derived(Math.min(b, 10 * a + b) - Math.max(0.5, Math.abs(a) * 0.5));
  const yHi = $derived(Math.max(b, 10 * a + b) + Math.max(0.5, Math.abs(a) * 0.5));

  // ---- changing the bars ----
  function setBar(i: number, q: number) {
    q = clamp(q, 0, 1);
    const rest = 1 - p[i];
    const next = p.slice();
    if (rest < 1e-12) {
      for (let j = 0; j < N; j++) next[j] = j === i ? q : (1 - q) / (N - 1);
    } else {
      const k = (1 - q) / rest;
      for (let j = 0; j < N; j++) next[j] = j === i ? q : p[j] * k;
    }
    p = next;
    presetKey = null;
    touched = i;
  }
  function choose(pr: Preset) {
    p = pr.p.slice();
    presetKey = pr.key;
    touched = null;
  }

  // ---- layout (pixels) ----
  const padL = 36;
  const padR = 10;
  const innerW = $derived(Math.max(100, W - padL - padR));
  const TOP = 32; // top of the bars area (above it: the sd bracket and its label)
  const PH = 150; // bars area height, probability 0..1
  const AX = TOP + PH; // y of the axis
  const BEAM = AX + 78;
  const H = BEAM + 48;
  const sxX = (x: number) => padL + ((x + 0.5) / N) * innerW; // X chart: x from -0.5 to 10.5
  const py = (q: number) => AX - q * PH;
  const band = $derived(innerW / N);

  // second chart
  const TOP2 = 32;
  const PH2 = 90;
  const AX2 = TOP2 + PH2;
  const H2 = AX2 + 74;
  const sxY = (y: number) => padL + ((y - yLo) / (yHi - yLo)) * innerW;
  const yTicks = $derived(niceTicks(yLo, yHi, Math.max(3, Math.floor(innerW / 48))));
  const unitY = $derived(innerW / (yHi - yLo)); // pixels per unit of Y

  const clampX = (x: number, half: number) => clamp(x, padL + half, padL + innerW - half);
  const barTicks = [0, 0.25, 0.5, 0.75, 1];

  function drag(e: PointerEvent, i: number) {
    const el = e.currentTarget as SVGRectElement;
    el.setPointerCapture(e.pointerId);
    touched = i;
    move(e, i);
    e.preventDefault();
  }
  function move(e: PointerEvent, i: number) {
    const el = e.currentTarget as SVGRectElement;
    if (!el.hasPointerCapture(e.pointerId)) return;
    const svg = el.ownerSVGElement!;
    const r = svg.getBoundingClientRect();
    const y = ((e.clientY - r.top) / r.height) * H;
    setBar(i, Math.round(((AX - y) / PH) * 200) / 200);
  }
  function key(e: KeyboardEvent, i: number) {
    const big = e.shiftKey ? 0.05 : 0.01;
    let d = 0;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') d = big;
    else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') d = -big;
    else if (e.key === 'PageUp') d = 0.1;
    else if (e.key === 'PageDown') d = -0.1;
    else if (e.key === 'Home') return (setBar(i, 0), e.preventDefault());
    else return;
    e.preventDefault();
    setBar(i, Math.round((p[i] + d) * 1000) / 1000);
  }

  const status = $derived.by(() => {
    const parts: string[] = [];
    if (sd < 1e-9) parts.push(`All the probability sits on one value, so there is no spread: the standard deviation is 0 and the mean is ${fmt(mu, 2)}.`);
    else parts.push(`The mean is ${fmt(mu, 2)} and the standard deviation (the typical distance from the mean) is ${fmt(sd, 2)}.`);
    if (free) {
      if (Math.abs(pull) < 0.005) parts.unshift(`Balanced: your fulcrum at ${fmt(c, 2)} is at the mean.`);
      else parts.unshift(`Not balanced: the fulcrum is at ${fmt(c, 2)}, ${fmt(Math.abs(pull), 2)} ${pull > 0 ? 'left' : 'right'} of the mean, so the beam tips to the ${pull > 0 ? 'right' : 'left'}.`);
    } else parts.unshift('Balanced: the fulcrum is at the mean.');
    if (!onValue && sd >= 1e-9) parts.push(`No bar stands at ${fmt(mu, 2)}: the mean does not have to be a value X can take.`);
    return parts.join(' ');
  });

  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => window.removeEventListener('lml-lite-change', sync);
  });

  const labelX = $derived(`Bar chart of a probability mass function on the values 0 to 10. Mean ${fmt(mu, 2)}, standard deviation ${fmt(sd, 2)}.`);
  const sign = (v: number) => (v < 0 ? '−' : '') + fmt(Math.abs(v), 2);
</script>

<div class="widget fulcrum">
  <p class="widget-title">Balance the histogram</p>

  <div class="chips" role="group" aria-label="Choose a starting distribution">
    {#each PRESETS as pr}
      <button type="button" class="btn btn-small" aria-pressed={presetKey === pr.key} onclick={() => choose(pr)}>{pr.label}</button>
    {/each}
  </div>
  <p class="widget-hint">Drag a bar up or down, or focus it and press the arrow keys (Shift for bigger steps). The other bars shrink or grow together so the total stays 1.</p>

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <div class="chart" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} role="group" aria-label={labelX}>
      <!-- grid and axes -->
      <g class="grid">
        {#each barTicks as t (t)}<line x1={padL} x2={padL + innerW} y1={py(t)} y2={py(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={padL} x2={padL + innerW} y1={AX} y2={AX} />
        <line x1={padL} x2={padL} y1={TOP} y2={AX} />
        {#each barTicks as t (t)}<text x={padL - 6} y={py(t) + 4} text-anchor="end">{fmt(t)}</text>{/each}
        {#each XS as x}<text x={sxX(x)} y={AX + 15} text-anchor="middle">{x}</text>{/each}
      </g>

      <!-- bars (each has a full-height hit area that is also a keyboard slider) -->
      {#each XS as x, i}
        <rect class="bar" class:sel={touched === i} x={sxX(x) - band * 0.36} y={py(p[i])} width={band * 0.72} height={Math.max(0, AX - py(p[i]))} />
        <rect
          class="hit"
          x={sxX(x) - band / 2}
          y={TOP - 4}
          width={band}
          height={PH + 4}
          role="slider"
          tabindex="0"
          aria-label={`Probability that X equals ${x}`}
          aria-orientation="vertical"
          aria-valuemin="0"
          aria-valuemax="100"
          aria-valuenow={Math.round(p[i] * 100)}
          aria-valuetext={`${fmt(p[i], 3)}`}
          data-testid={`bar-${x}`}
          onpointerdown={(e) => drag(e, i)}
          onpointermove={(e) => move(e, i)}
          onkeydown={(e) => key(e, i)}
          onfocus={() => (touched = i)}
        />
      {/each}

      <!-- mean line and one-sd bracket (cut at the plot edges) -->
      <line class="meanline" x1={sxX(mu)} x2={sxX(mu)} y1={TOP - 4} y2={AX} />
      {#if sd > 1e-9}
        {@const l = Math.max(padL, sxX(mu - sd))}
        {@const r = Math.min(padL + innerW, sxX(mu + sd))}
        <path class="bracket" d={`M${l},${TOP - 14} V${TOP - 6} M${l},${TOP - 10} H${r} M${r},${TOP - 14} V${TOP - 6}`} />
      {/if}
      <text class="blabel" x={clampX(sxX(mu), 62)} y="11" text-anchor="middle">{sd > 1e-9 ? `mean ${fmt(mu, 2)} ± sd ${fmt(sd, 2)}` : `mean ${fmt(mu, 2)}, sd 0`}</text>

      <!-- seesaw: weights on a beam that tips about the fulcrum -->
      <g class="beam" style:transform={`rotate(${tilt}deg)`} style:transform-origin={`${sxX(fc)}px ${BEAM}px`} class:still={lite}>
        <line class="plank" x1={sxX(-0.5)} x2={sxX(10.5)} y1={BEAM} y2={BEAM} />
        {#each XS as x, i}
          {#if p[i] > 0.001}<circle class="wt" cx={sxX(x)} cy={BEAM - 2 - (2 + 10 * Math.sqrt(p[i]))} r={2 + 10 * Math.sqrt(p[i])} />{/if}
        {/each}
      </g>
      <path class="fulcrum" d={`M${sxX(fc)},${BEAM + 1} L${sxX(fc) - 11},${BEAM + 22} L${sxX(fc) + 11},${BEAM + 22} Z`} />
      <text class="flabel" x={clampX(sxX(fc), 46)} y={BEAM + 40} text-anchor="middle">{free ? `fulcrum ${fmt(c, 2)}` : `fulcrum = mean`}</text>
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw bar-sw"></span>probability of each value</span>
    <span class="lg"><span class="sw mean-sw"></span>mean, with a bracket of one standard deviation each side (cut off at the edge of the plot)</span>
  </p>

  <div class="chips">
    <button type="button" class="btn btn-small" aria-pressed={free} onclick={() => { free = !free; if (free) c = Math.round(mu * 10) / 10; }}>{free ? 'Fulcrum: moved by me' : 'Move the fulcrum myself'}</button>
    <button type="button" class="btn btn-small" aria-pressed={tf} onclick={() => (tf = !tf)}>{tf ? 'Hide Y = aX + b' : 'Show Y = aX + b'}</button>
  </div>

  {#if free}
    <div class="widget-controls">
      <Slider label="Fulcrum position c" bind:value={c} min={0} max={10} step={0.1} digits={1} />
    </div>
    <div class="chips">
      <button type="button" class="btn btn-small" data-testid="to-mean" onclick={() => (c = mu)}>Put the fulcrum at the mean</button>
    </div>
  {/if}

  <div class="readouts two" data-testid="readouts">
    <span>mean 𝔼[X] = Σ x·p(x) = <b data-testid="mean">{fmt(mu, 3)}</b></span>
    <span>𝔼[X²] = Σ x²·p(x) = <b data-testid="ex2">{fmt(ex2, 3)}</b></span>
    <span>Var(X) = 𝔼[(X − mean)²] = <b data-testid="var">{fmt(variance, 3)}</b></span>
    <span>standard deviation = <b data-testid="sd">{fmt(sd, 3)}</b></span>
    <span class="full">check: 𝔼[X²] − 𝔼[X]² = <b data-testid="shortcut">{fmt(ex2 - mu * mu, 3)}</b></span>
    {#if free}
      <span class="full">net pull, mean − c = <b data-testid="pull">{sign(pull)}</b></span>
      <span class="full">average squared distance to the fulcrum, 𝔼[(X − c)²] = <b data-testid="msq">{fmt(msq, 3)}</b> (the smallest it can be is Var(X) = {fmt(variance, 3)}, at c = mean)</span>
      <span class="full">average absolute distance, 𝔼|X − c| = <b data-testid="mad">{fmt(mad, 3)}</b></span>
    {/if}
  </div>

  {#if tf}
    <div class="widget-controls two">
      <Slider label="Multiply by a" bind:value={a} min={-2} max={2} step={0.5} digits={1} />
      <Slider label="Then add b" bind:value={b} min={-5} max={5} step={1} digits={0} />
    </div>
    <p class="chart-title">The new variable Y = {fmt(a, 1)}·X {b < 0 ? '−' : '+'} {fmt(Math.abs(b), 0)}</p>
    <div class="chart">
      <svg viewBox={`0 0 ${W} ${H2}`} width="100%" height={H2} role="group" aria-label={`Bar chart of Y = ${a}X ${b < 0 ? '−' : '+'} ${Math.abs(b)}. Mean ${fmt(muYdirect, 2)}, standard deviation ${fmt(Math.sqrt(varYdirect), 2)}.`}>
        <g class="grid">
          {#each [0, 0.5, 1] as t (t)}<line x1={padL} x2={padL + innerW} y1={AX2 - t * PH2} y2={AX2 - t * PH2} />{/each}
        </g>
        <g class="axis">
          <line x1={padL} x2={padL + innerW} y1={AX2} y2={AX2} />
          <line x1={padL} x2={padL} y1={TOP2} y2={AX2} />
          {#each [0, 0.5, 1] as t (t)}<text x={padL - 6} y={AX2 - t * PH2 + 4} text-anchor="end">{fmt(t)}</text>{/each}
          {#each yTicks as t (t)}<text x={sxY(t)} y={AX2 + 24} text-anchor="middle">{fmt(t, 1)}</text>{/each}
        </g>
        {#each yBars as bar (bar.x)}
          {@const w = Math.max(4, Math.min(band * 0.72, unitY * Math.max(0.15, Math.min(1, Math.abs(a))) * 0.72))}
          <rect class="bar y" x={sxY(bar.x) - w / 2} y={AX2 - bar.q * PH2} width={w} height={Math.max(0, bar.q * PH2)} />
        {/each}
        <line class="meanline" x1={sxY(muYdirect)} x2={sxY(muYdirect)} y1={TOP2 - 4} y2={AX2} />
        {#if varYdirect > 1e-12}
          {@const sY = Math.sqrt(varYdirect)}
          {@const l = Math.max(padL, sxY(muYdirect - sY))}
          {@const r = Math.min(padL + innerW, sxY(muYdirect + sY))}
          <path class="bracket" d={`M${l},${TOP2 - 14} V${TOP2 - 6} M${l},${TOP2 - 10} H${r} M${r},${TOP2 - 14} V${TOP2 - 6}`} />
        {/if}
        <text class="blabel" x={clampX(sxY(muYdirect), 62)} y="11" text-anchor="middle">{varYdirect > 1e-12 ? `mean ${fmt(muYdirect, 2)} ± sd ${fmt(Math.sqrt(varYdirect), 2)}` : `mean ${fmt(muYdirect, 2)}, sd 0`}</text>
        <path class="fulcrum y" d={`M${sxY(muYdirect)},${AX2 + 33} L${sxY(muYdirect) - 11},${AX2 + 54} L${sxY(muYdirect) + 11},${AX2 + 54} Z`} />
        <text class="flabel" x={clampX(sxY(muYdirect), 46)} y={AX2 + 68} text-anchor="middle">balance point</text>
      </svg>
    </div>
    <div class="readouts two" data-testid="readouts-y">
      <span>by the rules: 𝔼[Y] = a·𝔼[X] + b = <b data-testid="y-mean-rule">{fmt(muYrule, 3)}</b></span>
      <span>from the Y bars: 𝔼[Y] = <b data-testid="y-mean-direct">{fmt(muYdirect, 3)}</b></span>
      <span>by the rules: sd(Y) = |a|·sd(X) = <b data-testid="y-sd-rule">{fmt(sdYrule, 3)}</b></span>
      <span>from the Y bars: sd(Y) = <b data-testid="y-sd-direct">{fmt(Math.sqrt(varYdirect), 3)}</b></span>
      <span class="full">Var(Y) = a²·Var(X) = <b data-testid="y-var-rule">{fmt(a * a * variance, 3)}</b>: adding b moved the bars but changed no spread; multiplying by a stretched the spread by |a|.</span>
    </div>
  {/if}

  <details class="tbl">
    <summary>All the probabilities</summary>
    <table aria-label="Probability of each value from 0 to 10">
      <thead><tr><th scope="col">x</th><th scope="col">p(x)</th></tr></thead>
      <tbody>
        {#each XS as x, i}<tr><th scope="row">{x}</th><td data-testid="p-{x}">{fmt(p[i], 3)}</td></tr>{/each}
      </tbody>
    </table>
  </details>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.5rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .chart { width: 100%; margin-top: 0.6rem; }
  .chart-title { margin: 1rem 0.25rem 0; font-weight: 600; font-size: 0.9rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .bar { fill: var(--c-value); opacity: 0.75; pointer-events: none; }
  .bar.sel { opacity: 1; }
  .bar.y { fill: var(--c-second); opacity: 0.85; }
  .hit { fill: transparent; cursor: ns-resize; touch-action: none; }
  .hit:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; fill: color-mix(in srgb, var(--accent) 10%, transparent); }
  .meanline { stroke: var(--text); stroke-width: 1.5; stroke-dasharray: 5 3; pointer-events: none; }
  .bracket { stroke: var(--text); stroke-width: 1.75; fill: none; pointer-events: none; }
  .blabel, .flabel { fill: var(--text); font-size: 11.5px; font-weight: 600; pointer-events: none; }
  .plank { stroke: var(--text-muted); stroke-width: 3; stroke-linecap: round; }
  .wt { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; opacity: 0.9; }
  .fulcrum { fill: var(--c-neutral); stroke: var(--text-muted); stroke-width: 1; }
  .fulcrum.y { fill: var(--c-second); }
  .beam { transition: transform 0.35s ease; }
  .beam.still { transition: none; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-right: 0.3rem; vertical-align: middle; }
  .bar-sw { background: var(--c-value); opacity: 0.8; }
  .mean-sw { height: 3px; background: repeating-linear-gradient(90deg, var(--text) 0 5px, transparent 5px 8px); }
  .readouts b { color: var(--c-value); }
  .tbl { margin: 0.7rem 0.25rem 0; font-size: 0.85rem; }
  .tbl summary { cursor: pointer; font-weight: 600; min-height: 32px; }
  .tbl table { border-collapse: collapse; font-family: var(--font-mono); font-size: 0.8rem; margin-top: 0.4rem; }
  .tbl th, .tbl td { border: 1px solid var(--border); padding: 0.2rem 0.6rem; text-align: right; }
  .tbl thead th { text-align: center; font-family: var(--font-sans); }
  .tbl tbody th { text-align: center; color: var(--c-value); }
</style>
