<script lang="ts">
  // P1.D8: a Galton board. Each ball meets n rows of pegs and goes right with probability p at each peg, so the bin it lands in
  // (the number of right moves) is binomial(n, p). The bars show the relative frequency of the balls dropped so far; the dots are the
  // exact binomial probabilities and the curve is the Gaussian with the same mean np and variance np(1-p).
  // Random numbers come from a seeded mulberry32 generator (new random seed at every reset). In Lite Mode balls land instantly.
  import { onMount, untrack } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks } from '../kit/math';
  import { mulberry32 } from './dice';
  import { binomPmf, gaussPdf } from './distGallery';

  let { initialRows = 12 }: { initialRows?: number } = $props();

  const MAX_BALLS = 100000;
  let rows = $state(initialRows);
  let p = $state(0.5);
  let rawCounts = $state<number[]>(new Array(initialRows + 1).fill(0));
  let falling = $state<{ path: number[]; s: number }[]>([]); // path[s] = number of right moves after s pegs; s < 0 means waiting
  let showBinom = $state(true);
  let showGauss = $state(true);
  let lite = $state(false);
  let rng = mulberry32(Math.floor(Math.random() * 2 ** 32));
  let timer: ReturnType<typeof setInterval> | undefined;

  // the counts always have one entry per bin, even for the moment between a slider move and the reset
  const counts = $derived(rawCounts.length === rows + 1 ? rawCounts : new Array(rows + 1).fill(0));
  const total = $derived(counts.reduce((a, b) => a + b, 0));
  const mean = $derived(rows * p);
  const sd = $derived(Math.sqrt(rows * p * (1 - p)));
  const pmf = $derived(Array.from({ length: rows + 1 }, (_, k) => binomPmf(rows, p, k)));
  const freq = $derived(counts.map((c) => (total > 0 ? c / total : 0)));
  const obsMean = $derived(total > 0 ? counts.reduce((s, c, k) => s + c * k, 0) / total : 0);
  const obsSd = $derived(total > 0 ? Math.sqrt(counts.reduce((s, c, k) => s + c * (k - obsMean) ** 2, 0) / total) : 0);
  const gap = $derived(total > 0 ? Math.max(...freq.map((f, k) => Math.abs(f - pmf[k]))) : 0);
  const tallest = $derived(total > 0 ? counts.indexOf(Math.max(...counts)) : -1);
  const np = $derived(rows * p);
  const nq = $derived(rows * (1 - p));
  const full = $derived(total >= MAX_BALLS);

  // layout
  let w = $state(320);
  const rs = 11; // vertical distance between peg rows
  const padX = 8;
  const topPad = 14;
  const pegH = $derived(topPad + rows * rs + 6);
  const HH = 130; // histogram height
  const bottomPad = 40;
  const H = $derived(pegH + HH + bottomPad);
  const dx = $derived((w - 2 * padX) / (rows + 1));
  const binX = (k: number) => padX + (k + 0.5) * dx;
  const ballX = (s: number, k: number) => w / 2 + (k - s / 2) * dx;
  const ballY = (s: number) => topPad + s * rs - rs / 2;
  const ymax = $derived.by(() => {
    const v = Math.max(...pmf, ...freq, gaussPdf(mean, mean, sd) || 0) * 1.1;
    const ticks = niceTicks(0, v, 4);
    const top = ticks[ticks.length - 1];
    return top >= v ? top : top + (ticks[1] - ticks[0]);
  });
  const yTicks = $derived(niceTicks(0, ymax, 4));
  const hy = (v: number) => pegH + HH - (v / ymax) * HH;
  const every = $derived(dx >= 20 ? 1 : 2);
  const curve = $derived.by(() => {
    const pts: string[] = [];
    const steps = 120;
    for (let i = 0; i <= steps; i++) {
      const k = -0.5 + ((rows + 1) * i) / steps;
      pts.push(`${i ? 'L' : 'M'}${binX(k).toFixed(1)},${hy(gaussPdf(k, mean, sd)).toFixed(1)}`);
    }
    return pts.join(' ');
  });
  const pegs = $derived.by(() => {
    const out: { x: number; y: number }[] = [];
    for (let r = 0; r < rows; r++) for (let j = 0; j <= r; j++) out.push({ x: w / 2 + (j - r / 2) * dx, y: topPad + r * rs });
    return out;
  });
  const visibleBalls = $derived(falling.filter((b) => b.s >= 0 && b.s <= rows));

  const fitText = $derived(
    np >= 10 && nq >= 10
      ? `np = ${fmt(np, 2)} and n(1−p) = ${fmt(nq, 2)} are both at least about 10, the usual rule of thumb for a good Gaussian fit.`
      : `np = ${fmt(np, 2)} and n(1−p) = ${fmt(nq, 2)}: ${np < 10 && nq < 10 ? 'both are' : 'one of them is'} below about 10, so the Gaussian curve is only a rough fit.`,
  );
  const status = $derived(
    (total === 0
      ? `No balls landed yet. The dots and curve show the theory for ${rows} rows and p = ${fmt(p, 2)}.`
      : `${total.toLocaleString('en-US')} ball${total === 1 ? '' : 's'} landed. The average bin is ${fmt(obsMean, 2)} (theory np = ${fmt(mean, 2)}), and the tallest bar is bin ${tallest}.`) +
      (falling.length > 0 ? ` ${falling.length} still falling.` : '') +
      ` ${fitText}` +
      (full ? ` The limit of ${MAX_BALLS.toLocaleString('en-US')} balls is reached. Press Reset to start again.` : ''),
  );

  function oneBall(): number[] {
    const path = [0];
    for (let s = 1; s <= rows; s++) path.push(path[s - 1] + (rng() < p ? 1 : 0));
    return path;
  }
  function drop(k: number) {
    const m = Math.min(k, MAX_BALLS - total - falling.length);
    if (m <= 0) return;
    if (lite || m > 20) {
      const c = counts.slice();
      for (let i = 0; i < m; i++) c[oneBall()[rows]]++;
      rawCounts = c;
      return;
    }
    const add = Array.from({ length: m }, (_, i) => ({ path: oneBall(), s: -2 * i }));
    falling = [...falling, ...add];
    if (!timer) timer = setInterval(tick, 70);
  }
  function tick() {
    const c = counts.slice();
    const next: { path: number[]; s: number }[] = [];
    for (const b of falling) {
      const s = b.s + 1;
      if (s > rows) c[b.path[rows]]++;
      else next.push({ path: b.path, s });
    }
    rawCounts = c;
    falling = next;
    if (next.length === 0) stopTimer();
  }
  function stopTimer() {
    clearInterval(timer);
    timer = undefined;
  }
  function reset() {
    stopTimer();
    falling = [];
    rawCounts = new Array(rows + 1).fill(0);
    rng = mulberry32(Math.floor(Math.random() * 2 ** 32));
  }

  // any change of rows or p starts a new board
  $effect(() => {
    void rows;
    void p;
    untrack(reset);
  });

  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (lite && falling.length) {
        // let the falling balls land at once
        const c = counts.slice();
        for (const b of falling) c[b.path[rows]]++;
        rawCounts = c;
        falling = [];
        stopTimer();
      }
    };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => {
      window.removeEventListener('lml-lite-change', sync);
      clearInterval(timer);
    };
  });

  const chartLabel = $derived(
    `Galton board with ${rows} rows of pegs and probability ${fmt(p, 2)} of going right. Bars show the relative frequency of ${total} landed balls in each of the ${rows + 1} bins, next to the binomial probabilities and the Gaussian curve.`,
  );
</script>

<div class="widget galton">
  <p class="widget-title">Galton board</p>

  <div class="widget-controls two">
    <Slider label="Rows of pegs, n" bind:value={rows} min={2} max={20} step={1} digits={0} oninput={() => reset()} />
    <Slider label="Chance of going right at a peg, p" bind:value={p} min={0.1} max={0.9} step={0.05} digits={2} oninput={() => reset()} />
  </div>

  <div class="chips" role="group" aria-label="Drop this many balls">
    {#each [1, 10, 100, 1000] as k}
      <button type="button" class="btn btn-small" disabled={full} aria-label={`Drop ${k} ball${k === 1 ? '' : 's'}`} onclick={() => drop(k)}>Drop {k}</button>
    {/each}
    <button type="button" class="btn btn-small" onclick={reset}>Reset</button>
  </div>
  {#if lite}<p class="widget-hint">Lite Mode (or reduced motion): balls land instantly, with no falling animation.</p>{/if}

  <div class="status" aria-live="polite" data-testid="status">{status}</div>

  <div class="chart" bind:clientWidth={w}>
    <svg viewBox={`0 0 ${w} ${H}`} width="100%" height={H} role="img" aria-label={chartLabel}>
      <g class="pegs">
        {#each pegs as g}<circle cx={g.x} cy={g.y} r="2" />{/each}
      </g>
      {#each visibleBalls as b}
        <circle class="ball" cx={ballX(b.s, b.path[b.s])} cy={ballY(b.s)} r="3.5" />
      {/each}
      <g class="grid">
        {#each yTicks as t (t)}<line x1={padX} x2={w - padX} y1={hy(t)} y2={hy(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={padX} x2={w - padX} y1={hy(0)} y2={hy(0)} />
        {#each yTicks as t (t)}<text class="yl" x={padX + 2} y={hy(t) - 3} text-anchor="start">{fmt(t, 2)}</text>{/each}
        {#each pmf as _, k}
          {#if k % every === 0}<text x={binX(k)} y={hy(0) + 15} text-anchor="middle">{k}</text>{/if}
        {/each}
        <text class="title" x={w / 2} y={hy(0) + 33} text-anchor="middle">bin k = number of right moves</text>
      </g>
      {#each freq as f, k}
        <rect class="bar" x={binX(k) - dx * 0.4} y={hy(f)} width={dx * 0.8} height={Math.max(0, hy(0) - hy(f))} />
      {/each}
      {#if showGauss}<path d={curve} class="curve" />{/if}
      {#if showBinom}
        {#each pmf as q, k}<circle class="pmf" cx={binX(k)} cy={hy(q)} r="3" />{/each}
      {/if}
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw bar-sw"></span>observed relative frequency</span>
    {#if showBinom}<span class="lg"><span class="sw pmf-sw"></span>exact binomial probability</span>{/if}
    {#if showGauss}<span class="lg"><span class="sw curve-sw"></span>Gaussian, mean np, variance np(1−p)</span>{/if}
  </p>
  <div class="chips">
    <button type="button" class="btn btn-small" aria-pressed={showBinom} onclick={() => (showBinom = !showBinom)}>Binomial dots</button>
    <button type="button" class="btn btn-small" aria-pressed={showGauss} onclick={() => (showGauss = !showGauss)}>Gaussian curve</button>
  </div>

  <div class="readouts two" data-testid="readouts">
    <span>balls landed = <b data-testid="total">{total}</b></span>
    <span>largest bar vs dot gap = <b data-testid="gap">{total ? fmt(gap, 3) : '—'}</b></span>
    <span>mean bin = <b data-testid="mean">{total ? fmt(obsMean, 2) : '—'}</b></span>
    <span>np = <b data-testid="np">{fmt(mean, 2)}</b></span>
    <span>sd of bins = <b data-testid="sd">{total ? fmt(obsSd, 2) : '—'}</b></span>
    <span>√(np(1−p)) = <b data-testid="sdt">{fmt(sd, 2)}</b></span>
  </div>

  <details class="tbl">
    <summary>Counts for every bin</summary>
    <table aria-label="Counts, relative frequencies and binomial probabilities of every bin">
      <thead><tr><th scope="col">bin k</th><th scope="col">count</th><th scope="col">freq.</th><th scope="col">exact P</th></tr></thead>
      <tbody>
        {#each pmf as q, k}
          <tr><th scope="row">{k}</th><td data-testid="cnt">{counts[k]}</td><td>{total ? fmt(freq[k], 3) : '—'}</td><td>{fmt(q, 4)}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0.6rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .chart { width: 100%; margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .pegs circle { fill: var(--c-axis); }
  .ball { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.yl { font-size: 10.5px; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .bar { fill: var(--c-value); opacity: 0.7; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2; stroke-linejoin: round; }
  .pmf { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1; }
  .legend { margin: 0.2rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 14px; height: 10px; margin-right: 0.3rem; vertical-align: middle; }
  .bar-sw { background: var(--c-value); opacity: 0.7; }
  .pmf-sw { width: 10px; border-radius: 50%; background: var(--c-second); }
  .curve-sw { height: 3px; background: var(--text); }
  .readouts b { color: var(--c-value); }
  .tbl { margin: 0.7rem 0.25rem 0; font-size: 0.85rem; }
  .tbl summary { cursor: pointer; font-weight: 600; min-height: 32px; }
  .tbl table { border-collapse: collapse; width: 100%; font-family: var(--font-mono); font-size: 0.8rem; margin-top: 0.4rem; }
  .tbl th, .tbl td { border: 1px solid var(--border); padding: 0.2rem 0.35rem; text-align: right; }
  .tbl thead th { text-align: center; font-family: var(--font-sans); font-size: 0.78rem; }
  .tbl tbody th { text-align: center; color: var(--c-value); }
</style>
