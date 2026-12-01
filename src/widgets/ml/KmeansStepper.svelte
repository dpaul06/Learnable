<script lang="ts">
  // P3.C1 signature widget: step through k-means (Lloyd's algorithm) on made-up 2-D points. "Assign" gives every point to
  // its nearest centre; "Update" moves every centre to the mean of its points. The WCSS (sum of squared distances to the
  // assigned centre) is shown after every step and never goes up.
  import { onDestroy, tick as svelteTick } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { PRESETS } from './kmeansPresets';
  import { SIDE, initRandom, initPlusPlus, newRun, stepAssign, stepUpdate, nextStep, runToEnd, markerPath, MAX_ITER, type Run } from './kmeansFns';

  const GLYPH = ['●', '■', '▲', '◆', '▼', '✚'];
  const NAMES = ['blue circles', 'vermilion squares', 'green triangles', 'purple diamonds', 'sky-blue inverted triangles', 'yellow crosses'];
  const NSTARTS = 12;

  let presetId = $state('blobs');
  let k = $state(3);
  let seeding = $state<'random' | 'pp'>('random');
  let start = $state(0); // 0..11, shown as 1..12
  let playing = $state(false);
  let cw = $state(340);
  let timer: ReturnType<typeof setInterval> | null = null;

  const preset = $derived(PRESETS.find((p) => p.id === presetId) ?? PRESETS[0]);
  const pts = $derived(preset.pts);
  const init = $derived(seeding === 'pp' ? initPlusPlus(pts, k, preset.starts[start]) : initRandom(pts, k, preset.starts[start]));
  let run = $state<Run>(newRun(initRandom(PRESETS[0].pts, 3, PRESETS[0].starts[0])));
  // A new run whenever the data, k, seeding or start changes (and on the first render).
  $effect(() => {
    stopPlay();
    run = newRun(init);
  });

  const S = $derived(Math.max(240, Math.min(cw, 480)));
  const px = (x: number) => (x / SIDE) * S;
  const py = (y: number) => S - (y / SIDE) * S;

  const shownA = $derived(run.a && run.a.length === pts.length ? run.a : null);
  const next = $derived(nextStep(run));
  const lastWcss = $derived(run.hist.length ? run.hist[run.hist.length - 1].wcss : null);
  const counts = $derived(Array.from({ length: run.C.length }, (_, j) => (run.a ? run.a.filter((v) => v === j).length : 0)));
  const fmt = (v: number) => v.toFixed(2);

  const chart = $derived.by(() => {
    const h = run.hist;
    if (h.length === 0) return { d: '', dots: [] as { x: number; y: number; step: string }[], max: 0 };
    const W = 320;
    const H = 64;
    const mx = Math.max(...h.map((e) => e.wcss));
    const n = Math.max(h.length - 1, 1);
    const dots = h.map((e, i) => ({ x: 8 + (i / n) * (W - 16), y: 6 + (1 - e.wcss / mx) * (H - 12), step: e.step }));
    return { d: dots.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(''), dots, max: mx };
  });

  function stopPlay() {
    playing = false;
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }
  onDestroy(stopPlay);

  function doAssign() {
    run = stepAssign(pts, run);
  }
  function doUpdate() {
    run = stepUpdate(pts, run);
  }
  let assignBtn = $state<HTMLButtonElement | null>(null);
  let updateBtn = $state<HTMLButtonElement | null>(null);
  let resetBtn = $state<HTMLButtonElement | null>(null);
  // A disabled button loses keyboard focus, so move focus to the button for the next step.
  async function pressed(kind: 'assign' | 'update') {
    if (kind === 'assign') doAssign();
    else doUpdate();
    await svelteTick();
    const n = nextStep(run);
    (n === 'update' ? updateBtn : n === 'assign' ? assignBtn : resetBtn)?.focus();
  }
  function tick() {
    const n = nextStep(run);
    if (n === 'assign') doAssign();
    else if (n === 'update') doUpdate();
    if (nextStep(run) === 'done') stopPlay();
  }
  function togglePlay() {
    if (playing) return stopPlay();
    if (nextStep(run) === 'done') return;
    if (document.documentElement.dataset.lite === 'true') {
      run = runToEnd(pts, run); // Lite Mode: no animation, go straight to the end
      return;
    }
    playing = true;
    timer = setInterval(tick, 750);
  }
  function toEnd() {
    stopPlay();
    run = runToEnd(pts, run);
  }
  function reset() {
    stopPlay();
    run = newRun(init);
  }
  function newStart() {
    start = (start + 1) % NSTARTS;
  }
  function choosePreset(id: string) {
    presetId = id;
  }
  function setK(v: number) {
    k = Math.round(v);
  }

  const status = $derived.by(() => {
    if (run.phase === 'start') return `Start ${start + 1} of ${NSTARTS} (${seeding === 'pp' ? 'k-means++ seeding' : 'random points as centres'}): the large marks are the ${run.C.length} starting centres and the points are not assigned yet. Press Assign.`;
    if (run.converged) return `Converged after ${run.iter} Assign steps: this Assign changed no point, so the next Update would change nothing. Final WCSS ${fmt(run.hist[run.hist.length - 1].wcss)}. A different start can end somewhere else.`;
    if (run.iter >= MAX_ITER) return `Stopped after ${MAX_ITER} iterations.`;
    if (run.phase === 'assigned') return `Assign ${run.iter}: every point took the colour and shape of its nearest centre. WCSS ${fmt(run.hist[run.hist.length - 1].wcss)}. Press Update to move the centres.`;
    return `Update ${run.iter}: each centre moved to the mean of its points${run.empty ? ` (${run.empty} empty cluster${run.empty > 1 ? 's' : ''} kept its old position)` : ''}. WCSS ${fmt(run.hist[run.hist.length - 1].wcss)}, lower than or equal to before. Press Assign.`;
  });
  const histChips = $derived(run.hist.slice(-8));
</script>

<div class="widget km" data-testid="km-root" data-init={JSON.stringify(run.init)} data-centroids={JSON.stringify(run.C)} data-assign={run.a ? run.a.join('') : ''} data-hist={JSON.stringify(run.hist.map((e) => e.wcss))} data-iter={run.iter} data-converged={run.converged} data-next={next}>
  <div class="widget-row" role="radiogroup" aria-label="Data set">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={presetId === p.id} class:active={presetId === p.id} data-testid={`km-preset-${p.id}`} onclick={() => choosePreset(p.id)}>{p.name}</button>
    {/each}
  </div>

  <Slider label="k (number of clusters)" value={k} min={2} max={6} step={1} digits={0} oninput={setK} />

  <div class="widget-row" role="radiogroup" aria-label="How the starting centres are chosen">
    <span class="lbl">Start from:</span>
    <button type="button" class="btn btn-small" role="radio" aria-checked={seeding === 'random'} class:active={seeding === 'random'} data-testid="km-seed-random" onclick={() => (seeding = 'random')}>k random points</button>
    <button type="button" class="btn btn-small" role="radio" aria-checked={seeding === 'pp'} class:active={seeding === 'pp'} data-testid="km-seed-pp" onclick={() => (seeding = 'pp')}>k-means++</button>
    <button type="button" class="btn btn-small" data-testid="km-newstart" onclick={newStart}>New start ({start + 1} of {NSTARTS})</button>
  </div>

  <div class="plane" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${S} ${S}`} width={S} height={S} role="img" aria-label={`Plane with ${pts.length} points and ${run.C.length} cluster centres. Iteration ${run.iter}. ${status}`} data-testid="km-plane">
      <rect class="frame" x="0.5" y="0.5" width={S - 1} height={S - 1} />
      {#each run.trail as t, j (j)}
        {#if t.length > 1}
          <polyline class={`trail c${j}`} points={t.map((p) => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(' ')} />
          {#each t.slice(0, -1) as p, i (i)}
            <circle class={`tdot c${j}`} cx={px(p[0])} cy={py(p[1])} r="2.6" />
          {/each}
        {/if}
      {/each}
      {#each pts as p, i (i)}
        {#if shownA}
          <path class={`pt f${shownA[i]}`} d={markerPath(shownA[i], px(p[0]), py(p[1]), 4.6)} />
        {:else}
          <circle class="pt fnone" cx={px(p[0])} cy={py(p[1])} r="4" />
        {/if}
      {/each}
      {#each run.C as c, j (j)}
        <path class={`cen f${j}`} d={markerPath(j, px(c[0]), py(c[1]), 10.5)} />
      {/each}
    </svg>
  </div>

  <div class="widget-row">
    <button type="button" class="btn btn-small primary" data-testid="km-assign" bind:this={assignBtn} disabled={next !== 'assign'} onclick={() => pressed('assign')}>Assign</button>
    <button type="button" class="btn btn-small primary" data-testid="km-update" bind:this={updateBtn} disabled={next !== 'update'} onclick={() => pressed('update')}>Update</button>
    <button type="button" class="btn btn-small" data-testid="km-play" disabled={next === 'done'} aria-pressed={playing} onclick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="km-end" disabled={next === 'done'} onclick={toEnd}>Run to the end</button>
    <button type="button" class="btn btn-small" data-testid="km-reset" bind:this={resetBtn} onclick={reset}>Reset this start</button>
  </div>

  <div class="readouts two">
    <div class="c-value">iteration: <b data-testid="km-iter">{run.iter}</b> Assign step{run.iter === 1 ? '' : 's'}</div>
    <div>WCSS: <b data-testid="km-wcss">{lastWcss === null ? 'not yet' : fmt(lastWcss)}</b></div>
  </div>

  <p class="status" data-testid="km-status" aria-live="polite">{status}</p>

  {#if run.hist.length}
    <div class="hist">
      <svg viewBox="0 0 320 64" width="100%" height="64" role="img" aria-label="WCSS after each step: it never goes up" class="spark" data-testid="km-spark">
        <path class="line" d={chart.d} />
        {#each chart.dots as dp, i (i)}
          <circle class={dp.step === 'A' ? 'dA' : 'dU'} cx={dp.x} cy={dp.y} r="3.2" />
        {/each}
      </svg>
      <p class="widget-hint">WCSS after each step (hollow dot: Assign, filled dot: Update). The last {histChips.length}: {#each histChips as e, i (i)}<span class="chip">{e.step}{e.iter} {fmt(e.wcss)}</span>{/each}</p>
    </div>
  {/if}

  <ul class="legend" aria-label="Clusters">
    {#each run.C as _c, j (j)}
      <li><span class={`g c${j}`} aria-hidden="true">{GLYPH[j]}</span> <span class="sr">{NAMES[j]},</span> {run.a ? `${counts[j]} points,` : 'no points assigned yet,'} centre ({fmt(run.C[j][0])}, {fmt(run.C[j][1])})</li>
    {/each}
  </ul>

  <p class="widget-hint">Made-up points. Small marks are the data points, large marks with a thick outline are the centres, and the dashed path behind each centre is where it has been. Marks differ in shape as well as colour. Rules used: ties go to the centre with the lower number; a centre that loses all its points stays where it is (scikit-learn instead moves it onto a far-away point). In Lite Mode, Play goes to the end at once.</p>
</div>

<style>
  .km { --k0: #0072b2; --k1: #d55e00; --k2: #009e73; --k3: #cc79a7; --k4: #3a8fc4; --k5: #8a7300; --kn: var(--text-muted); }
  :global([data-theme='dark']) .km { --k0: #4aa3df; --k1: #ff8a4c; --k2: #2fc79a; --k3: #e29bc2; --k4: #86d0f5; --k5: #f0e442; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-small[disabled] { opacity: 0.5; cursor: not-allowed; }
  .lbl { font-size: 0.875rem; color: var(--text-muted); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .plane { width: 100%; display: flex; justify-content: center; margin-top: 0.6rem; }
  .plane svg { display: block; max-width: 100%; height: auto; border-radius: 4px; }
  .frame { fill: none; stroke: var(--c-axis); stroke-width: 1; }
  .f0 { fill: var(--k0); } .f1 { fill: var(--k1); } .f2 { fill: var(--k2); } .f3 { fill: var(--k3); } .f4 { fill: var(--k4); } .f5 { fill: var(--k5); }
  .pt { stroke: var(--bg-elev); stroke-width: 1; }
  .fnone { fill: var(--kn); opacity: 0.7; }
  .cen { stroke: var(--text); stroke-width: 2.6; stroke-linejoin: round; }
  .trail { fill: none; stroke-width: 2; stroke-dasharray: 4 3; opacity: 0.9; }
  .trail.c0 { stroke: var(--k0); } .trail.c1 { stroke: var(--k1); } .trail.c2 { stroke: var(--k2); } .trail.c3 { stroke: var(--k3); } .trail.c4 { stroke: var(--k4); } .trail.c5 { stroke: var(--k5); }
  .tdot.c0 { fill: var(--k0); } .tdot.c1 { fill: var(--k1); } .tdot.c2 { fill: var(--k2); } .tdot.c3 { fill: var(--k3); } .tdot.c4 { fill: var(--k4); } .tdot.c5 { fill: var(--k5); }
  .spark { display: block; margin-top: 0.5rem; }
  .spark .line { fill: none; stroke: var(--text-muted); stroke-width: 1.5; }
  .spark .dA { fill: var(--bg-elev); stroke: var(--text); stroke-width: 1.6; }
  .spark .dU { fill: var(--text); stroke: var(--text); stroke-width: 1.6; }
  .chip { display: inline-block; margin: 0 0.35rem 0 0.2rem; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .legend { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.875rem; font-variant-numeric: tabular-nums; }
  .legend .g { display: inline-block; width: 1.2em; text-align: center; }
  .legend .g.c0 { color: var(--k0); } .legend .g.c1 { color: var(--k1); } .legend .g.c2 { color: var(--k2); } .legend .g.c3 { color: var(--k3); } .legend .g.c4 { color: var(--k4); } .legend .g.c5 { color: var(--k5); }
</style>
