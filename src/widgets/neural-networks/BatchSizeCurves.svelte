<script lang="ts">
  // P4.15: a batch-size slider on training-loss curves. Logistic regression on 256 made-up 2-D points, plain mini-batch SGD,
  // a fixed budget of 20 epochs (5120 examples seen). Nothing is animated, so Lite Mode needs no special case.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, clamp } from '../kit/math';
  import { N, EPOCHS, BUDGET, BREF, BATCH_SIZES, NEAR, makeData, optimum, fullLoss, W0, run, etaFor, reachStep, type Run } from './batchSizeFns';

  const data = makeData();
  const opt = optimum(data);
  const startLoss = fullLoss(W0, data);

  let bIdx = $state(3);                       // B = 8
  let logEta = $state(-1.52);
  let scale = $state(false);
  let axis = $state<'examples' | 'steps'>('examples');
  type Pin = { label: string; run: Run };
  let pins = $state<Pin[]>([]);
  let lite = $state(false);
  let W = $state(360);

  const B = $derived(BATCH_SIZES[bIdx]);
  const eta0 = $derived(Number((10 ** logEta).toPrecision(2)));   // two significant digits, so 0.030 and 0.30 are exact
  const eta = $derived(etaFor(B, eta0, scale));
  const cur = $derived(run(data, B, eta));

  const etaTxt = (v: number) => (v >= 10 ? fmt(v, 1) : v >= 1 ? fmt(v, 2) : v >= 0.1 ? fmt(v, 3) : v >= 0.01 ? fmt(v, 4) : fmt(v, 5));
  const lossTxt = (v: number) => (!Number.isFinite(v) ? '—' : v > 99 ? 'over 99' : fmt(v, 3));
  const label = (b: number, e: number) => `B = ${b}, η = ${etaTxt(e)}`;

  function pin() {
    if (pins.length >= 3) return;
    pins = [...pins, { label: label(B, eta), run: cur }];
  }
  const PIN_DASH = ['7 3', '2 3', '10 3 2 3'];
  const PIN_CLASS = ['p0', 'p1', 'p2'];

  // ------------------------------------------------------------ chart
  const ch = 250, cl = 40, cr = 24, ct = 10, cb = 42;
  const Wp = $derived(Math.min(W > 60 ? W : 360, 560));
  const cbw = $derived(Wp - cl - cr);
  const LMAX = Math.log10(BUDGET);
  const YMAX = 2.6;
  const xOf = (v: number) => cl + (Math.log10(Math.max(v, 1)) / LMAX) * cbw;
  const yOf = (l: number) => ct + (1 - clamp(l, 0, YMAX) / YMAX) * (ch - ct - cb);
  const xv = (r: Run, step: number) => (axis === 'steps' ? step : step * r.B);
  const solid = (r: Run) => r.ckSteps.map((s, i) => `${xOf(xv(r, s)).toFixed(1)},${yOf(r.ckLoss[i]).toFixed(1)}`).join(' ');
  const faint = (r: Run) => {
    const k = Math.max(1, Math.ceil(r.steps / 500));
    const out: string[] = [];
    for (let t = 0; t < r.steps; t += k) out.push(`${xOf(xv(r, t + 1)).toFixed(1)},${yOf(r.batchLoss[t]).toFixed(1)}`);
    return out.join(' ');
  };
  const xTicks = [1, 10, 100, 1000, BUDGET];
  const yTicks = [0, 1, 2];

  const gap = $derived(cur.final - opt.loss);
  const reach = $derived(reachStep(cur, opt.loss));
  const reachTxt = $derived(reach === null ? 'not reached' : `${reach} steps, ${reach * B} examples`);
  const status = $derived.by(() => {
    const head = `With B = ${B} the loss on all ${N} points ends at ${lossTxt(cur.final)} after ${cur.steps} steps of η = ${etaTxt(eta)}; the lowest possible is ${fmt(opt.loss, 3)}.`;
    const peak = Math.max(...cur.ckLoss);
    if (!Number.isFinite(peak) || peak > startLoss + 0.01) return { cls: 'bad', text: `${head} The loss rose above its starting value, ${fmt(startLoss, 3)}: the step is too large for this loss, so the curve bounces instead of settling.` };
    if (gap <= NEAR) return { cls: 'ok', text: `${head} That is within ${NEAR} of the lowest.` };
    return { cls: 'warn', text: `${head} Not yet within ${NEAR} of the lowest: with this budget there are too few steps at this rate, or the noise is too large for it.` };
  });

  const ariaChart = $derived(`Chart of the loss on all ${N} points against ${axis === 'steps' ? 'steps' : 'examples seen'} on a log scale. Current setting B = ${B}, η = ${etaTxt(eta)}: final loss ${lossTxt(cur.final)}. ${pins.length} pinned curves.`);

  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; };
    readLite();
    window.addEventListener('lml-lite-change', readLite);
    return () => window.removeEventListener('lml-lite-change', readLite);
  });
</script>

<div class="widget bs-widget" data-testid="bs-root" data-lite={lite} data-axis={axis}>
  <div class="widget-controls">
    <Slider label="Batch size B (1 to 256 = all the data)" bind:value={bIdx} min={0} max={BATCH_SIZES.length - 1} step={1} digits={0} format={(v) => String(BATCH_SIZES[v])} />
    <Slider label={scale ? `Base learning rate η₀ (used at B = ${BREF})` : 'Learning rate η'} bind:value={logEta} min={-3} max={0} step={0.01} digits={2} format={(v) => etaTxt(Number((10 ** v).toPrecision(2)))} />
  </div>
  <div class="widget-row opts">
    <label class="chk"><input type="checkbox" bind:checked={scale} data-testid="bs-scale" /> Scale η with B: η = η₀ · B / {BREF}</label>
  </div>
  <div class="widget-row" role="group" aria-label="Horizontal axis">
    <span class="lab">Horizontal axis:</span>
    <button type="button" class="btn btn-small" aria-pressed={axis === 'examples'} class:active={axis === 'examples'} data-testid="bs-axis-examples" onclick={() => (axis = 'examples')}>Examples seen</button>
    <button type="button" class="btn btn-small" aria-pressed={axis === 'steps'} class:active={axis === 'steps'} data-testid="bs-axis-steps" onclick={() => (axis = 'steps')}>Steps</button>
  </div>

  <dl class="read" data-testid="bs-readout">
    <div><dt>Steps per epoch</dt><dd data-testid="bs-spe">{cur.stepsPerEpoch}</dd></div>
    <div><dt>Steps in {EPOCHS} epochs</dt><dd data-testid="bs-steps">{cur.steps}</dd></div>
    <div><dt>Learning rate used</dt><dd data-testid="bs-eta">{etaTxt(eta)}</dd></div>
    <div><dt>Final loss</dt><dd data-testid="bs-final">{lossTxt(cur.final)}</dd></div>
    <div class="wide"><dt>First within {NEAR} of the lowest</dt><dd data-testid="bs-reach">{reachTxt}</dd></div>
  </dl>
  <p class={`status ${status.cls}`} aria-live="polite" data-testid="bs-status">{status.text}</p>

  <div class="chart-box" bind:clientWidth={W}>
    <svg viewBox={`0 0 ${Wp} ${ch}`} width={Wp} height={ch} role="img" aria-label={ariaChart} data-testid="bs-chart">
      <defs><clipPath id="bs-clip"><rect x={cl} y={ct} width={cbw} height={ch - ct - cb} /></clipPath></defs>
      <rect class="frame" x={cl} y={ct} width={cbw} height={ch - ct - cb} />
      <g class="axes">
        {#each yTicks as v (v)}
          <line class="grid" x1={cl} x2={cl + cbw} y1={yOf(v)} y2={yOf(v)} />
          <text x={cl - 6} y={yOf(v) + 4} text-anchor="end">{v}</text>
        {/each}
        {#each xTicks as v (v)}
          <line class="grid v" x1={xOf(v)} x2={xOf(v)} y1={ct} y2={ch - cb} />
          <text x={xOf(v)} y={ch - cb + 16} text-anchor="middle">{v === BUDGET ? String(v) : v >= 1000 ? '1000' : String(v)}</text>
        {/each}
        <text class="axis-label" x={cl + cbw} y={ch - 6} text-anchor="end">{axis === 'steps' ? 'steps taken (log scale)' : 'examples seen (log scale)'}</text>
      </g>
      <g clip-path="url(#bs-clip)">
        <line class="floor" x1={cl} x2={cl + cbw} y1={yOf(opt.loss)} y2={yOf(opt.loss)} />
        {#each pins as p, i (i)}
          <polyline class={`pin ${PIN_CLASS[i]}`} fill="none" stroke-dasharray={PIN_DASH[i]} points={solid(p.run)} data-testid={`bs-pin-${i}`} />
        {/each}
        <polyline class="raw" fill="none" points={faint(cur)} data-testid="bs-raw" />
        <polyline class="main" fill="none" points={solid(cur)} data-testid="bs-main" />
      </g>
    </svg>
  </div>

  <ul class="legend" aria-label="Chart key">
    <li><svg width="34" height="12" aria-hidden="true"><line x1="1" y1="6" x2="33" y2="6" class="main" /></svg> Loss on all {N} points (now)</li>
    <li><svg width="34" height="12" aria-hidden="true"><line x1="1" y1="6" x2="33" y2="6" class="raw" /></svg> Loss on each step’s own batch (noisy)</li>
    <li><svg width="34" height="12" aria-hidden="true"><line x1="1" y1="6" x2="33" y2="6" class="floor" /></svg> Lowest possible loss, {fmt(opt.loss, 3)}</li>
    {#each pins as p, i (i)}
      <li><svg width="34" height="12" aria-hidden="true"><line x1="1" y1="6" x2="33" y2="6" class={`pin ${PIN_CLASS[i]}`} stroke-dasharray={PIN_DASH[i]} /></svg> Pinned: {p.label}</li>
    {/each}
  </ul>

  <div class="widget-row" role="group" aria-label="Pinned curves">
    <button type="button" class="btn btn-small" data-testid="bs-pin" onclick={pin} disabled={pins.length >= 3}>Pin this curve</button>
    <button type="button" class="btn btn-small" data-testid="bs-clear" onclick={() => (pins = [])} disabled={pins.length === 0}>Clear pins</button>
    <span class="note">{pins.length} of 3 pinned</span>
  </div>
  <p class="widget-hint">The vertical axis stops at 2.6, so a larger loss runs off the top. Fixed: 256 made-up points, logistic regression starting from the same weights, plain SGD with the data shuffled every epoch, 20 epochs, seeded. Change one control, pin, change another.</p>
</div>

<style>
  .lab { font-size: 0.9rem; font-weight: 600; }
  svg { font-family: var(--font-sans); }
  .chart-box { max-width: 560px; margin: 0.5rem auto 0; }
  .chart-box svg { display: block; margin: 0 auto; max-width: 100%; }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12px; }
  .axes .grid { stroke: var(--border); stroke-width: 1; }
  .axes .grid.v { opacity: 0.6; }
  .main { stroke: var(--c-value); stroke-width: 2.6; fill: none; stroke-linejoin: round; }
  .raw { stroke: var(--c-value); stroke-width: 1.1; opacity: 0.3; fill: none; stroke-linejoin: round; }
:global([data-theme='dark']) .raw { opacity: 0.5; }
  .floor { stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 2 4; fill: none; }
  .pin { stroke-width: 2.2; fill: none; stroke-linejoin: round; }
  .p0 { stroke: var(--c-second); } .p1 { stroke: var(--c-good); } .p2 { stroke: var(--text); }
  .read { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.3rem 0.8rem; margin: 0.5rem 0.25rem; }
  .read div { display: flex; justify-content: space-between; gap: 0.5rem; font-size: 0.88rem; }
  .read .wide { grid-column: 1 / -1; }
  .read dt { color: var(--text-muted); }
  .read dd { margin: 0; font-family: var(--font-mono); font-weight: 600; font-variant-numeric: tabular-nums; }
  .legend { list-style: none; margin: 0.4rem 0.25rem; padding: 0; display: grid; gap: 0.15rem; font-size: 0.82rem; }
  .legend li { display: flex; align-items: center; gap: 0.5rem; }
  .legend svg { flex: none; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .chk { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; min-height: 44px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent); }
  .note { font-size: 0.82rem; color: var(--text-muted); }
  .opts { gap: 0.4rem 1.2rem; }
</style>
