<script lang="ts">
  // P1.D9: darts thrown at a unit square with an inscribed quarter circle. The share of darts inside the quarter circle
  // estimates pi/4, so 4 * hits / n estimates pi. A second chart shows the running estimate on a log axis with a
  // +-1.96 sd band (sd = 4 sqrt(p (1 - p) / n), p = pi/4). Darts come from a seeded mulberry32 generator: "Restart" replays
  // the same seed, "New seed" starts a different run.
  import { onMount } from 'svelte';
  import { fmt, niceTicks } from '../kit/math';
  import { mulberry32, tickLabel } from './dice';
  import { Darts, MAX_DARTS, sdPi, seriesIndices } from './dartsPi';

  const newSeed = () => 1 + Math.floor(Math.random() * 999998);
  let seed = $state(newSeed());
  let darts = new Darts(mulberry32(seed));
  let n = $state(0); // darts thrown so far; also tells Svelte that the arrays changed
  let zoom = $state(false);
  let autoOn = $state(false);
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const SHOWN = 3000; // only the latest darts are drawn in the square; the counts include every dart
  const hits = $derived.by(() => {
    void n;
    return darts.hits;
  });
  const est = $derived(n > 0 ? (4 * hits) / n : 0);
  const err = $derived(est - Math.PI);
  const band = $derived(n > 0 ? 1.96 * sdPi(n) : 0);
  const phat = $derived(n > 0 ? hits / n : 0);
  const seHat = $derived(n > 0 ? 4 * Math.sqrt((phat * (1 - phat)) / n) : 0);
  const inside = $derived(n > 0 && Math.abs(err) <= band);
  const full = $derived(n >= MAX_DARTS);
  const sgn = (v: number) => (v >= 0 ? '+' : '−');

  const summary = $derived(
    n === 0
      ? 'No darts thrown yet. Press one of the throw buttons.'
      : `After ${n.toLocaleString('en-US')} dart${n === 1 ? '' : 's'}, ${hits.toLocaleString('en-US')} landed inside the quarter circle: estimate of π is 4 × ${hits.toLocaleString('en-US')}/${n.toLocaleString('en-US')} = ${fmt(est, 4)}, which is ${fmt(Math.abs(err), 4)} ${err >= 0 ? 'above' : 'below'} π. The ±1.96 sd band is ±${fmt(band, 4)}, so the estimate is ${inside ? 'inside' : 'outside'} the band${n < 30 ? ' (with few darts the band is only a rough guide)' : ''}.`,
  );

  // ---- the square
  let wArena = $state(320);
  const side = $derived(Math.max(120, Math.min(wArena - 48, 400)));
  const ox = $derived(Math.max(36, (wArena - side) / 2));
  const HA = $derived(side + 58);
  const oy = $derived(side + 10);
  const px = (x: number) => ox + x * side;
  const py = (y: number) => oy - y * side;
  const arena = $derived.by(() => {
    void n;
    const from = Math.max(0, n - SHOWN);
    let h = '';
    let m = '';
    for (let j = from; j < n; j++) {
      const X = px(darts.xs[j]).toFixed(1);
      const Y = py(darts.ys[j]).toFixed(1);
      if (darts.isHit(j)) h += `M${X} ${Y}h0`;
      else m += `M${(+X - 2.6).toFixed(1)} ${(+Y - 2.6).toFixed(1)}l5.2 5.2M${(+X + 2.6).toFixed(1)} ${(+Y - 2.6).toFixed(1)}l-5.2 5.2`;
    }
    return { hits: h, misses: m, shown: n - from };
  });
  const quarter = $derived(`M${px(0)} ${py(0)}L${px(1)} ${py(0)}A${side} ${side} 0 0 0 ${px(0)} ${py(1)}Z`);
  const arc = $derived(`M${px(1)} ${py(0)}A${side} ${side} 0 0 0 ${px(0)} ${py(1)}`);

  // ---- the running estimate
  let wLine = $state(320);
  const HL = 260;
  const padL = { top: 10, right: 12, bottom: 44, left: 40 };
  const nmax = $derived(Math.max(10, 10 ** Math.ceil(Math.log10(Math.max(n, 10)))));
  const yRange = $derived<[number, number]>(zoom ? [Math.PI - 0.6, Math.PI + 0.6] : [0, 4]);
  const lx = (k: number) => padL.left + (Math.log10(k) / Math.log10(nmax)) * (wLine - padL.left - padL.right);
  const ly = (v: number) => HL - padL.bottom - ((v - yRange[0]) / (yRange[1] - yRange[0])) * (HL - padL.top - padL.bottom);
  const yTicks = $derived(niceTicks(yRange[0], yRange[1], zoom ? 6 : 4));
  const xTicks = $derived(Array.from({ length: Math.round(Math.log10(nmax)) + 1 }, (_, i) => 10 ** i));
  const series = $derived.by(() => {
    void n;
    return seriesIndices(n).map((k) => [k, (4 * darts.cum[k]) / k] as const);
  });
  const path = $derived(series.map(([k, v], i) => `${i ? 'L' : 'M'}${lx(k).toFixed(1)},${ly(v).toFixed(1)}`).join(' '));
  const bandPath = $derived.by(() => {
    const steps = 90;
    const ks = Array.from({ length: steps + 1 }, (_, i) => 10 ** ((i / steps) * Math.log10(nmax)));
    const up = ks.map((k, i) => `${i ? 'L' : 'M'}${lx(k).toFixed(1)},${ly(Math.PI + 1.96 * sdPi(k)).toFixed(1)}`);
    const dn = ks.map((k) => `L${lx(k).toFixed(1)},${ly(Math.PI - 1.96 * sdPi(k)).toFixed(1)}`).reverse();
    return `${up.join('')}${dn.join('')}Z`;
  });
  const last = $derived(series.length ? series[series.length - 1] : null);

  // The status is read out only when the darts stop arriving, not at every Auto step.
  let announce = $state('');
  $effect(() => {
    const text = summary;
    if (!autoOn) announce = text;
  });

  function throwDarts(k: number) {
    if (darts.throw(k) > 0) n = darts.n;
    if (n >= MAX_DARTS) stopAuto();
  }
  function restart(s: number) {
    stopAuto();
    seed = s;
    darts = new Darts(mulberry32(seed));
    n = 0;
  }
  function stopAuto() {
    autoOn = false;
    clearInterval(timer);
  }
  function toggleAuto() {
    if (autoOn) return stopAuto();
    if (full) restart(seed);
    autoOn = true;
    timer = setInterval(() => throwDarts(10), 200);
  }

  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (lite) stopAuto();
    };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => {
      window.removeEventListener('lml-lite-change', sync);
      clearInterval(timer);
    };
  });

  const arenaLabel = $derived(
    `A unit square with a quarter circle of radius 1 drawn inside it. ${n} dart${n === 1 ? '' : 's'} thrown, ${hits} inside the quarter circle, shown as blue dots, and ${n - hits} outside, shown as pink crosses.`,
  );
  const lineLabel = $derived(
    `Line chart of the running estimate of pi against the number of darts on a log axis, with a shaded band of plus or minus 1.96 standard deviations around pi that narrows as the number of darts grows.`,
  );
</script>

<div class="widget darts">
  <p class="widget-title">Darts at a square: estimating π</p>

  <div class="chips" role="group" aria-label="Throw this many darts">
    {#each [1, 10, 100, 1000, 10000] as k}
      <button type="button" class="btn btn-small" disabled={full} aria-label={`Throw ${k} dart${k === 1 ? '' : 's'}`} onclick={() => throwDarts(k)}>Throw {k.toLocaleString('en-US')}</button>
    {/each}
    {#if !lite}
      <button type="button" class="btn btn-small" aria-pressed={autoOn} onclick={toggleAuto}>{autoOn ? 'Stop auto' : 'Auto'}</button>
    {/if}
  </div>
  <div class="chips" role="group" aria-label="Seed">
    <button type="button" class="btn btn-small" onclick={() => restart(newSeed())}>New seed</button>
    <button type="button" class="btn btn-small" onclick={() => restart(seed)}>Restart with the same seed</button>
    <span class="seed">seed <b data-testid="seed">{seed}</b></span>
  </div>
  {#if lite}<p class="widget-hint">Auto-throwing is off in Lite Mode and with reduced motion. Use the buttons.</p>{/if}

  <div class="status" data-testid="status">{summary}{#if full}{' '}The limit of {MAX_DARTS.toLocaleString('en-US')} darts is reached. Press New seed or Restart to start again.{/if}</div>

  <div class="sr-only" aria-live="polite">{announce}</div>

  <p class="chart-title">The square</p>
  <div class="chart" bind:clientWidth={wArena}>
    <svg viewBox={`0 0 ${wArena} ${HA}`} width="100%" height={HA} role="img" aria-label={arenaLabel} data-testid="arena">
      <path d={quarter} class="region" />
      <g class="axis">
        <rect x={px(0)} y={py(1)} width={side} height={side} class="frame" />
        {#each [0, 0.5, 1] as t}
          <text x={ox - 6} y={py(t) + 4} text-anchor="end">{t}</text>
          <text x={px(t)} y={oy + 16} text-anchor="middle">{t}</text>
        {/each}
        <text class="title" x={ox + side / 2} y={HA - 6} text-anchor="middle">x</text>
      </g>
      <path d={arc} class="arc" />
      <path d={arena.misses} class="miss" />
      <path d={arena.hits} class="hit" />
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><circle cx="6" cy="6" r="3.2" class="hit-fill" /></svg>hit: inside the quarter circle, <i>x</i>² + <i>y</i>² &lt; 1</span>
    <span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" class="miss" /></svg>miss: outside</span>
  </p>
  {#if n > SHOWN}<p class="widget-hint">The square shows the latest {SHOWN.toLocaleString('en-US')} darts. The counts and the chart below use all {n.toLocaleString('en-US')}.</p>{/if}

  <p class="chart-title">Running estimate of π against the number of darts</p>
  <div class="chart" bind:clientWidth={wLine}>
    <svg viewBox={`0 0 ${wLine} ${HL}`} width="100%" height={HL} role="img" aria-label={lineLabel}>
      <defs>
        <clipPath id="darts-clip"><rect x={padL.left} y={padL.top} width={Math.max(0, wLine - padL.left - padL.right)} height={HL - padL.top - padL.bottom} /></clipPath>
      </defs>
      <g class="grid">
        {#each yTicks as t (t)}<line x1={padL.left} x2={wLine - padL.right} y1={ly(t)} y2={ly(t)} />{/each}
        {#each xTicks as t (t)}<line x1={lx(t)} x2={lx(t)} y1={padL.top} y2={HL - padL.bottom} />{/each}
      </g>
      <g class="axis">
        <line x1={padL.left} x2={wLine - padL.right} y1={HL - padL.bottom} y2={HL - padL.bottom} />
        <line x1={padL.left} x2={padL.left} y1={padL.top} y2={HL - padL.bottom} />
        {#each yTicks as t (t)}<text x={padL.left - 6} y={ly(t) + 4} text-anchor="end">{fmt(t, 1)}</text>{/each}
        {#each xTicks as t}
          <text x={Math.min(Math.max(lx(t), padL.left + 8), wLine - padL.right - 12)} y={HL - padL.bottom + 15} text-anchor="middle">{tickLabel(t)}</text>
        {/each}
        <text class="title" x={(padL.left + wLine - padL.right) / 2} y={HL - 6} text-anchor="middle">number of darts n (log scale)</text>
      </g>
      <g clip-path="url(#darts-clip)">
        <path d={bandPath} class="bandfill" />
        <line class="truth" x1={padL.left} x2={wLine - padL.right} y1={ly(Math.PI)} y2={ly(Math.PI)} />
        {#if series.length > 1}<path d={path} class="run" />{/if}
        {#if last}<circle cx={lx(last[0])} cy={ly(last[1])} r="3.5" class="dot" />{/if}
      </g>
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw run-sw"></span>running estimate 4 × hits / <i>n</i></span>
    <span class="lg"><span class="sw truth-sw"></span>π = 3.1416</span>
    <span class="lg"><span class="sw band-sw"></span>π ± 1.96 sd, where about 95% of runs should fall</span>
  </p>
  <div class="chips">
    <button type="button" class="btn btn-small" aria-pressed={zoom} onclick={() => (zoom = !zoom)}>{zoom ? 'Show the full range 0 to 4' : 'Zoom in on π'}</button>
  </div>
  {#if zoom}<p class="widget-hint">Zoomed: the vertical range is {fmt(yRange[0], 2)} to {fmt(yRange[1], 2)}. The line is cut off wherever it leaves this range.</p>{/if}

  <div class="readouts two" data-testid="readouts">
    <span>darts thrown n = <b data-testid="n">{n}</b></span>
    <span>hits = <b data-testid="hits">{hits}</b></span>
    <span>estimate 4 × hits / n = <b data-testid="est">{n ? fmt(est, 4) : '—'}</b></span>
    <span>error, estimate − π = <b data-testid="err">{n ? sgn(err) + fmt(Math.abs(err), 4) : '—'}</b></span>
    <span>band half-width 1.96 sd = <b data-testid="band">{n ? fmt(band, 4) : '—'}</b></span>
    <span>inside the band? <b data-testid="inside">{n ? (inside ? 'yes' : 'no') : '—'}</b></span>
    <span class="full">standard error from the data, 4√(p̂(1 − p̂)/n) with p̂ = hits/n: <b data-testid="se">{n ? fmt(seHat, 4) : '—'}</b></span>
  </div>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0.5rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
  .seed { font-size: 0.85rem; color: var(--text-muted); font-family: var(--font-mono); }
  .chart-title { margin: 1rem 0.25rem 0.1rem; font-weight: 600; font-size: 0.9rem; }
  .chart { width: 100%; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  svg.key { display: inline-block; width: 12px; height: 12px; vertical-align: -1px; margin-right: 0.3rem; }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .frame { fill: none; stroke: var(--c-axis); stroke-width: 1.25; }
  .region { fill: var(--c-value); opacity: 0.1; }
  .arc { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .hit { fill: none; stroke: var(--c-value); stroke-width: 4; stroke-linecap: round; }
  .hit-fill { fill: var(--c-value); }
  .miss { fill: none; stroke: var(--c-second); stroke-width: 1.6; stroke-linecap: round; }
  .truth { stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 6 4; }
  .run { fill: none; stroke: var(--c-value); stroke-width: 2; stroke-linejoin: round; }
  .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .bandfill { fill: var(--c-second); opacity: 0.16; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-right: 0.3rem; vertical-align: middle; }
  .truth-sw { height: 3px; background: repeating-linear-gradient(90deg, var(--c-second) 0 4px, transparent 4px 7px); }
  .run-sw { height: 3px; background: var(--c-value); }
  .band-sw { background: var(--c-second); opacity: 0.3; }
  .readouts b { color: var(--c-value); }
</style>
