<script lang="ts">
  // P3.B5: gradient boosting for squared error, one round at a time. Top: the data, the current ensemble (blue) and the residuals
  // (orange segments). Middle: those residuals as dots and the next small tree fitted to them (pink steps). Bottom: training and
  // validation MSE after every round, with the cursor at the current round and the best validation round marked.
  // Lite Mode (or reduced motion) hides Play: use the round slider, Step or Jump to best, which change the picture at once.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { clamp, fmt } from '../kit/math';
  import { XT, YT, XV, YV, MAX_ROUNDS, X_MAX, boost, ensemble, stepPath, ensembleCuts, thresholds, predictTree } from './boostingFns';

  let { initialNu = 0.3, initialDepth = 2, initialRound = 0 }: { initialNu?: number; initialDepth?: number; initialRound?: number } = $props();

  let nu = $state(initialNu);
  let depth = $state(initialDepth);
  let m = $state(initialRound);
  let showVal = $state(true);
  let lite = $state(false);
  let reduced = $state(false);
  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  const animOK = $derived(!lite && !reduced);

  // nu moves in steps of 0.05; rounding keeps float noise out of the tree code
  const model = $derived(boost(Math.round(nu * 100) / 100, depth));
  const curve = $derived(stepPath(ensembleCuts(model, m), (x) => ensemble(model, m, x)));
  const Ft = $derived(XT.map((x) => ensemble(model, m, x)));
  const resid = $derived(YT.map((y, i) => y - Ft[i]));
  const nextTree = $derived(m < MAX_ROUNDS ? model.trees[m] : undefined);   // the tree that round m + 1 would add
  const nextSteps = $derived(nextTree ? stepPath(thresholds(nextTree), (x) => predictTree(nextTree, x)) : []);
  const probe = $derived([0.5, 1.5, 2.5, 3.5, 4.5, 5.5].map((x) => ensemble(model, m, x)));
  const tr = $derived(model.train[m]);
  const va = $derived(model.val[m]);
  const f3 = (v: number) => (v < 0.001 ? v.toFixed(4) : fmt(v, 3));
  const overfitting = $derived(m > model.best && model.val[m] > model.val[model.best] + 0.0005);

  function stop() { clearInterval(timer); timer = undefined; playing = false; }
  function stepOnce() { stop(); m = m >= MAX_ROUNDS ? 0 : m + 1; }
  function reset() { stop(); m = 0; }
  function best() { stop(); m = model.best; }
  function play() {
    if (!animOK) return;
    if (playing) { stop(); return; }
    if (m >= MAX_ROUNDS) m = 0;
    playing = true;
    timer = setInterval(() => { if (m >= MAX_ROUNDS) { stop(); return; } m += 1; }, 450);
  }
  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  const path = (pts: [number, number][], sc: { sx: (x: number) => number; sy: (y: number) => number }, lo: number, hi: number) =>
    pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sc.sx(x).toFixed(1)} ${sc.sy(clamp(y, lo, hi)).toFixed(1)}`).join('');

  // ------------------------------------------------------------ MSE chart
  let W = $state(360);
  const cw = $derived(Math.min(W > 60 ? W : 360, 560));
  const ch = 170, cl = 40, cr = 12, ct = 10, cb = 30;
  const bw = $derived(cw - cl - cr), bh = ch - ct - cb;
  const YMAX = 1;
  const cx = (k: number) => cl + (k / MAX_ROUNDS) * bw;
  const cy = (v: number) => ct + (1 - clamp(v, 0, YMAX) / YMAX) * bh;
  const line = (arr: number[]) => arr.map((v, k) => `${cx(k).toFixed(1)},${cy(v).toFixed(1)}`).join(' ');
  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const xTicks = [0, 25, 50, 75, 100];

  const status = $derived.by(() => {
    if (m === 0) return 'Round 0: the model predicts the mean of the training targets everywhere. The orange segments are the residuals. The pink steps in the middle plot are the tree that round 1 would add.';
    const base = `Round ${m}: ${m} tree${m === 1 ? '' : 's'} added, each scaled by ν = ${fmt(model.nu, 2)}.`;
    if (overfitting) return `${base} Validation MSE is above its lowest value (round ${model.best}), while training MSE keeps falling: the extra trees are fitting noise.`;
    if (m === model.best) return `${base} This is the round with the lowest validation MSE.`;
    return base;
  });
</script>

<div class="widget boost" data-m={m} data-nu={fmt(model.nu, 2)} data-tree-depth={depth} data-playing={playing} data-lite={lite}
  data-pred={JSON.stringify(probe.map((v) => +v.toFixed(6)))}>
  <Plot x={[0, X_MAX]} y={[-1, 3.2]} aspect={0.62} minHeight={210} maxHeight={330} pad={{ top: 10, right: 12, bottom: 28, left: 34 }} xLabel="x" yLabel="y"
    label={`Training points, the ensemble after ${m} rounds in blue and the residuals as orange segments. Training mean squared error ${fmt(tr, 3)}.`}>
    {#snippet children(sc)}
      {#if showVal}
        {#each XV as x, i (i)}<rect class="val" x={sc.sx(x) - 3} y={sc.sy(YV[i]) - 3} width="6" height="6" />{/each}
      {/if}
      {#each XT as x, i (i)}
        <line class="res" x1={sc.sx(x)} x2={sc.sx(x)} y1={sc.sy(Ft[i])} y2={sc.sy(YT[i])} />
      {/each}
      <path class="ens" d={path(curve, sc, -3, 6)} data-testid="bst-curve" />
      {#each XT as x, i (i)}<circle class="pt" cx={sc.sx(x)} cy={sc.sy(YT[i])} r="3.6" />{/each}
    {/snippet}
  </Plot>
  <div class="legend">
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="3.6" class="pt" /></svg> training point</span>
    {#if showVal}<span class="sw"><svg width="14" height="14" aria-hidden="true"><rect x="4" y="4" width="6" height="6" class="val" /></svg> validation point</span>{/if}
    <span class="sw"><svg width="28" height="12" aria-hidden="true"><line x1="1" y1="6" x2="27" y2="6" class="ens" /></svg> ensemble after round m</span>
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><line x1="7" y1="1" x2="7" y2="13" class="res" /></svg> residual</span>
  </div>

  <Plot x={[0, X_MAX]} y={[-2, 2]} aspect={0.36} minHeight={130} maxHeight={190} pad={{ top: 8, right: 12, bottom: 24, left: 34 }} xLabel="x" yLabel="residual"
    label={`The residuals of the current ensemble as orange dots, and the next tree fitted to them as pink steps.`}>
    {#snippet children(sc)}
      <line class="zero" x1={sc.box.left} x2={sc.box.right} y1={sc.sy(0)} y2={sc.sy(0)} />
      {#each XT as x, i (i)}<circle class="rdot" cx={sc.sx(x)} cy={sc.sy(clamp(resid[i], -2, 2))} r="3.4" />{/each}
      {#if nextTree}<path class="tree" d={path(nextSteps, sc, -3, 3)} data-testid="bst-tree" />{/if}
    {/snippet}
  </Plot>
  <div class="legend">
    <span class="sw"><svg width="14" height="14" aria-hidden="true"><circle cx="7" cy="7" r="3.4" class="rdot" /></svg> residual of a training point</span>
    <span class="sw"><svg width="28" height="12" aria-hidden="true"><line x1="1" y1="6" x2="27" y2="6" class="tree" /></svg> the next tree, fitted to the residuals</span>
  </div>

  <p class={`status ${overfitting ? 'bad' : 'ok'}`} aria-live="polite" data-testid="bst-status">{status}</p>

  <div class="widget-row" role="group" aria-label="Round controls">
    <button type="button" class="btn btn-small" data-testid="bst-step" onclick={stepOnce}>{m >= MAX_ROUNDS ? 'Back to round 0' : 'Add a tree (step)'}</button>
    {#if animOK}<button type="button" class="btn btn-small" data-testid="bst-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>{/if}
    <button type="button" class="btn btn-small" data-testid="bst-reset" onclick={reset} disabled={m === 0}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="bst-best" onclick={best}>Jump to the best validation round</button>
  </div>
  <div class="widget-controls two">
    <Slider label="Round m (trees added)" bind:value={m} min={0} max={MAX_ROUNDS} step={1} digits={0} oninput={stop} />
    <Slider label="Learning rate ν" bind:value={nu} min={0.05} max={1} step={0.05} digits={2} />
  </div>
  <div class="widget-row" role="radiogroup" aria-label="Tree depth">
    <span class="lab">Tree depth:</span>
    {#each [1, 2, 3] as d (d)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={depth === d} class:active={depth === d} data-testid={`bst-depth-${d}`} onclick={() => (depth = d)}>{d === 1 ? '1 (stump)' : d}</button>
    {/each}
    <label class="chk"><input type="checkbox" bind:checked={showVal} data-testid="bst-showval" /> Show validation points</label>
  </div>
  {#if !animOK}<p class="widget-hint" data-testid="bst-lite-note">Lite Mode or reduced motion is on, so there is no Play button: use the round slider or the buttons, which change the picture at once.</p>{/if}

  <div class="readouts two" data-testid="bst-readouts">
    <div>round m = <b data-testid="bst-m">{m}</b></div>
    <div>training MSE = <b data-testid="bst-train">{f3(tr)}</b></div>
    <div>validation MSE = <b data-testid="bst-val">{f3(va)}</b></div>
    <div>lowest validation MSE: round <b data-testid="bst-bestround">{model.best}</b> (<b data-testid="bst-bestval">{fmt(model.val[model.best], 3)}</b>)</div>
  </div>

  <div class="chart-box" bind:clientWidth={W}>
    <p class="chart-title">Mean squared error after each round</p>
    <svg viewBox={`0 0 ${cw} ${ch}`} width={cw} height={ch} role="img" data-testid="bst-chart"
      aria-label={`Training and validation mean squared error against the round. At round ${m}: training ${fmt(tr, 3)}, validation ${fmt(va, 3)}. The lowest validation error is at round ${model.best}.`}>
      <rect class="frame" x={cl} y={ct} width={bw} height={bh} />
      <g class="axes">
        {#each yTicks as t (t)}
          <line class="grid" x1={cl} x2={cl + bw} y1={cy(t)} y2={cy(t)} />
          <text x={cl - 5} y={cy(t) + 4} text-anchor="end">{fmt(t, 2)}</text>
        {/each}
        {#each xTicks as t (t)}<text x={cx(t)} y={ct + bh + 15} text-anchor="middle">{t}</text>{/each}
        <text class="axis-label" x={cl + bw} y={ch - 3} text-anchor="end">round</text>
      </g>
      <line class="best" x1={cx(model.best)} x2={cx(model.best)} y1={ct} y2={ct + bh} />
      <polyline class="l-train" points={line(model.train)} fill="none" />
      <polyline class="l-val" points={line(model.val)} fill="none" />
      <line class="cursor" x1={cx(m)} x2={cx(m)} y1={ct} y2={ct + bh} />
      <circle class="m-train" cx={cx(m)} cy={cy(tr)} r="4" />
      <rect class="m-val" x={cx(m) - 3.8} y={cy(va) - 3.8} width="7.6" height="7.6" />
    </svg>
    <div class="legend">
      <span class="sw"><svg width="26" height="12" aria-hidden="true"><line x1="1" y1="6" x2="25" y2="6" class="l-train" /></svg> training MSE</span>
      <span class="sw"><svg width="26" height="12" aria-hidden="true"><line x1="1" y1="6" x2="25" y2="6" class="l-val" /></svg> validation MSE</span>
      <span class="sw"><svg width="14" height="14" aria-hidden="true"><line x1="7" y1="1" x2="7" y2="13" class="best" /></svg> best validation round</span>
    </div>
  </div>
  <p class="widget-hint">The data are made up: y = sin(1.4x) + 0.25x plus random noise with standard deviation 0.4, with 30 training and 30 validation points. The model starts at the training mean and adds least-squares trees, each fitted to the current residuals and scaled by ν. Error values above 1 are drawn at the top edge of the error chart.</p>
</div>

<style>
  .lab { font-size: 0.9rem; font-weight: 600; }
  .pt { fill: var(--text); stroke: var(--bg-elev); stroke-width: 1; }
  .val { fill: none; stroke: var(--text-muted); stroke-width: 1.4; }
  .ens { fill: none; stroke: var(--c-value); stroke-width: 2.8; stroke-linejoin: round; }
  .res { stroke: var(--c-grad); stroke-width: 2; opacity: 0.9; }
  .rdot { fill: var(--c-grad); stroke: var(--bg-elev); stroke-width: 1; }
  .zero { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 3 3; }
  .tree { fill: none; stroke: var(--c-second); stroke-width: 3; stroke-linejoin: round; }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.3rem 0.9rem; font-size: 0.8rem; color: var(--text-muted); margin: 0.3rem 0 0.5rem; }
  .sw { display: inline-flex; align-items: center; gap: 0.35rem; }
  .sw svg { flex: none; }
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .chk { display: inline-flex; align-items: center; gap: 0.45rem; font-size: 0.9rem; min-height: 44px; }
  .chk input { width: 20px; height: 20px; accent-color: var(--accent); }
  .readouts div { overflow-wrap: anywhere; }
  .chart-box { margin-top: 0.8rem; }
  .chart-box svg { display: block; margin: 0 auto; max-width: 100%; font-family: var(--font-sans); }
  .frame { fill: var(--bg-sunken); stroke: var(--border); }
  .axes text { fill: var(--text-muted); font-size: 11.5px; }
  .axes .axis-label { font-style: italic; font-size: 12.5px; }
  .axes .grid { stroke: var(--border); stroke-width: 1; }
  .l-train { stroke: var(--c-value); stroke-width: 2.4; fill: none; }
  .l-val { stroke: var(--c-second); stroke-width: 2.4; fill: none; }
  .best { stroke: var(--c-good); stroke-width: 2; stroke-dasharray: 5 3; }
  .cursor { stroke: var(--text); stroke-width: 1.2; }
  .m-train { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .m-val { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .chart-title { margin: 0.4rem 0.25rem 0.2rem; font-size: 0.85rem; color: var(--text-muted); }
</style>
