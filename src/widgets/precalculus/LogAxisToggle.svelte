<script lang="ts">
  // P1.A2: the same data on a linear y-axis and on a log y-axis. We plot log10(y) and label the ticks 10^k.
  import Slider from '../kit/Slider.svelte';
  import { niceTicks } from '../kit/math';

  type Data = { id: string; name: string; xName: string; xMax: number; xStep: number; f: (x: number) => number; note: string; unit: string };
  const SETS: Data[] = [
    { id: 'bact', name: 'Doubling bacteria', xName: 'hours', xMax: 20, xStep: 1, f: (x) => 100 * 2 ** x, unit: 'bacteria',
      note: 'N = 100 · 2^t. Each hour multiplies the count by 2, so log₁₀ N rises by log₁₀ 2 ≈ 0.301 per hour: a straight line.' },
    { id: 'money', name: 'Money at 5% a year', xName: 'years', xMax: 100, xStep: 1, f: (x) => 1000 * 1.05 ** x, unit: 'money',
      note: 'M = 1000 · 1.05^t. Each year multiplies by 1.05, so log₁₀ M rises by log₁₀ 1.05 ≈ 0.0212 per year: a straight line, but a gentle one.' },
    { id: 'loss', name: 'Training loss (made-up)', xName: 'step', xMax: 1500, xStep: 10, f: (x) => 5 * Math.exp(-x / 150) + 0.001, unit: 'loss',
      note: 'Made-up numbers: loss = 5·e^(−step/150) + 0.001. It falls by the same factor every 150 steps until it hits the 0.001 floor, where the log line bends flat.' },
  ];

  const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
  const pow10 = (k: number) => '10' + String(k).split('').map((c) => SUP[c] ?? c).join('');
  function short(n: number) {
    const a = Math.abs(n);
    if (a >= 1e9) return +(n / 1e9).toPrecision(3) + ' B';
    if (a >= 1e6) return +(n / 1e6).toPrecision(3) + ' M';
    if (a >= 1e3) return +(n / 1e3).toPrecision(3) + ' k';
    return String(+n.toPrecision(3));
  }
  function nice(n: number) {
    if (n >= 1e4) return n.toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (n >= 1) return String(+n.toPrecision(4));
    return String(+n.toPrecision(3));
  }

  let setId = $state('bact');
  let log = $state(false);
  let xv = $state(10);
  let width = $state(600);

  const D = $derived(SETS.find((s) => s.id === setId)!);
  const xs = $derived(Array.from({ length: Math.round(D.xMax / D.xStep) + 1 }, (_, i) => i * D.xStep));
  const ys = $derived(xs.map(D.f));
  const ymin = $derived(Math.min(...ys));
  const ymax = $derived(Math.max(...ys));
  const xvc = $derived(Math.min(xv, D.xMax));
  const yv = $derived(D.f(xvc));

  const height = $derived(Math.round(Math.min(340, Math.max(230, width * 0.6))));
  const box = $derived({ l: 54, r: width - 14, t: 14, b: height - 32 });
  const lo = $derived(Math.floor(Math.log10(ymin)));
  const hi = $derived(Math.ceil(Math.log10(ymax)));
  // y value in plot units: y itself (linear) or log10 y (log)
  const yTop = $derived(log ? hi : niceTicks(0, ymax, 4).at(-1)!);
  const yBot = $derived(log ? lo : 0);
  const val = (y: number) => (log ? Math.log10(y) : y);
  const sx = (x: number) => box.l + (x / D.xMax) * (box.r - box.l);
  const sy = $derived((y: number) => box.b - ((val(y) - yBot) / (yTop - yBot)) * (box.b - box.t));
  const xticks = $derived(niceTicks(0, D.xMax, Math.max(3, Math.round(width / 90))));
  const yticks = $derived(log ? Array.from({ length: hi - lo + 1 }, (_, i) => lo + i) : niceTicks(0, yTop, 4));
  const path = $derived(xs.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join(''));
  const tickY = (t: number) => (log ? box.b - ((t - yBot) / (yTop - yBot)) * (box.b - box.t) : sy(t));

  const status = $derived(log
    ? `Log axis: each gridline is 10 times the one below. Between ${pow10(lo)} and ${pow10(hi)} every power of 10 gets the same height.`
    : `Linear axis: each gridline adds the same amount. Small values are squashed against the bottom.`);
</script>

<div class="widget logaxis">
  <p class="widget-title">Linear axis or log axis?</p>
  <div class="row" role="group" aria-label="Choose the data">
    {#each SETS as s (s.id)}
      <button type="button" class="btn btn-small" aria-pressed={setId === s.id} onclick={() => { setId = s.id; xv = Math.round(s.xMax / 2); }}>{s.name}</button>
    {/each}
  </div>
  <div class="row" role="group" aria-label="Choose the y-axis scale">
    <button type="button" class="btn btn-small" aria-pressed={!log} onclick={() => (log = false)}>Linear y-axis</button>
    <button type="button" class="btn btn-small" aria-pressed={log} onclick={() => (log = true)}>Log y-axis</button>
  </div>

  <div class="plot" bind:clientWidth={width}>
    <svg viewBox={`0 0 ${width} ${height}`} {width} {height} role="img"
      aria-label={`${D.name} drawn on a ${log ? 'log' : 'linear'} y-axis. ${log ? 'The y-axis shows powers of 10.' : ''}`}>
      <g class="grid">
        {#each yticks as t (t)}<line x1={box.l} x2={box.r} y1={tickY(t)} y2={tickY(t)} />{/each}
      </g>
      <g class="axes">
        <line x1={box.l} x2={box.r} y1={box.b} y2={box.b} />
        <line x1={box.l} x2={box.l} y1={box.t} y2={box.b} />
        {#each xticks as t (t)}<text x={sx(t)} y={box.b + 16} text-anchor="middle">{t}</text>{/each}
        {#each yticks as t (t)}<text x={box.l - 6} y={tickY(t) + 4} text-anchor="end" data-testid="ytick">{log ? pow10(t) : short(t)}</text>{/each}
        <text class="axis-label" x={box.r} y={box.b + 28} text-anchor="end">{D.xName}</text>
      </g>
      <path d={path} class="curve" />
      <line x1={sx(xvc)} x2={sx(xvc)} y1={sy(yv)} y2={box.b} class="guide" />
      <circle cx={sx(xvc)} cy={sy(yv)} r="6" class="dot" />
    </svg>
  </div>

  <Slider label={`Look at ${D.xName} =`} bind:value={xv} min={0} max={D.xMax} step={D.xStep} digits={0} />
  <p class="calc" data-testid="logreadout">At {D.xName} {xvc}: y = {nice(yv)}, and log₁₀ y = {Math.log10(yv).toFixed(2)} (so y is about {pow10(Math.round(Math.log10(yv)))} to the nearest power of 10).</p>
  <p class="widget-hint" data-testid="logstatus" aria-live="polite">{status}</p>
  <p class="widget-hint">{D.note}</p>
</div>

<style>
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.5rem; }
  .row button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .plot { width: 100%; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); }
  .axes line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis-label { font-style: italic; font-weight: 600; font-size: 13px !important; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; }
  .guide { stroke: var(--c-second); stroke-dasharray: 4 4; }
  .dot { fill: var(--c-second); stroke: var(--bg); stroke-width: 2; }
  .calc { font-family: var(--font-mono); font-size: 0.88rem; margin: 0.4rem 0.25rem 0; overflow-wrap: anywhere; }
</style>
