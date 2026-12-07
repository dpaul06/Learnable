<script lang="ts">
  // P8.12 signature widget: curved vs straight sampling trajectories on a known 3-component Gaussian mixture in the plane.
  // No network is trained: the score of the diffusion (probability-flow ODE, DDIM) and the velocity of flow matching are the
  // EXACT fields of the mixture (see flowMatchingFns.ts, checked against NumPy). The student picks a method and a number of
  // Euler steps; the 240 points carry noise to data in that many steps. Play/Step/Reset walk through the steps; Lite Mode and
  // reduced motion remove Play. The three methods are always scored side by side at the chosen number of steps.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import {
    METHODS, METHOD_NAME, STEP_CHOICES, MU, S, N_PTS, N_TRACK, Study, slicedW1, onMode, type Method,
  } from './flowMatchingFns';

  const SHORT: Record<Method, string> = { pf: 'Diffusion ODE', ddim: 'Diffusion DDIM', flow: 'Flow matching' };

  let method = $state<Method>('flow');
  let choice = $state(2); // index into STEP_CHOICES (4 steps)
  let seed = $state(1);
  let j = $state(STEP_CHOICES[2]); // steps done; starts finished so the result is visible without pressing anything
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);

  const n = $derived(STEP_CHOICES[choice]);
  const study = $derived(new Study(seed));
  const runs = $derived(study.runs(n));
  const scores = $derived.by(() => {
    const out = {} as Record<Method, { sw: number; on: number }>;
    for (const m of METHODS) {
      const fin = runs[m].xs[n];
      out[m] = { sw: slicedW1(fin), on: onMode(fin) };
    }
    return out;
  });
  const run = $derived(runs[method]);

  let raf = 0;
  let last = 0;
  function stop() { playing = false; cancelAnimationFrame(raf); }
  function loop(now: number) {
    if (!playing) return;
    const gap = n >= 32 ? 30 : 450;
    if (now - last > gap) { last = now; j = Math.min(n, j + 1); if (j >= n) stop(); }
    if (playing) raf = requestAnimationFrame(loop);
  }
  function toggle() {
    if (playing) { stop(); return; }
    if (calm) return;
    if (j >= n) j = 0;
    playing = true; last = 0;
    raf = requestAnimationFrame(loop);
  }
  function stepOnce() { stop(); j = j >= n ? 1 : j + 1; }
  function reset() { stop(); j = 0; }
  const finish = () => { stop(); j = n; };
  function pickMethod(m: Method) { method = m; finish(); }
  function pickSteps(v: number) { choice = v; finish(); }
  function newNoise() { seed = seed >= 6 ? 1 : seed + 1; finish(); }

  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  const f2 = (v: number) => v.toFixed(2);
  const f3 = (v: number) => v.toFixed(3);
  const pct = (v: number) => `${Math.round(100 * v)}%`;

  const status = $derived.by(() => {
    const who = METHOD_NAME[method];
    if (j === 0) return `${who}, ${n} ${n === 1 ? 'step' : 'steps'}: the 240 points start as Gaussian noise. Press Step or Play.`;
    if (j < n) return `${who}: step ${j} of ${n}.`;
    const sc = scores[method];
    if (sc.on < 0.2) return `${who} with ${n} ${n === 1 ? 'step' : 'steps'}: only ${pct(sc.on)} of the points are near a data blob. The steps were too big for this path.`;
    if (sc.on < 0.9) return `${who} with ${n} ${n === 1 ? 'step' : 'steps'}: ${pct(sc.on)} of the points are near a data blob. Too few steps for this path.`;
    return `${who} with ${n} steps: ${pct(sc.on)} of the points are near a data blob. Enough steps.`;
  });

  // ---------- drawing ----------
  type Sc = { sx: (x: number) => number; sy: (y: number) => number };
  const dot = (x: number, y: number, r = 3) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const ptsPath = (a: Float64Array, s: Sc) => {
    let d = '';
    for (let i = 0; i < N_PTS; i++) d += dot(s.sx(a[2 * i]), s.sy(a[2 * i + 1]));
    return d;
  };
  const tracks = Array.from({ length: N_TRACK }, (_, q) => q);
  const line = (xs: Float64Array[], q: number, upto: number, s: Sc) => {
    let d = '';
    for (let k = 0; k <= upto; k++) d += `${k ? 'L' : 'M'}${s.sx(xs[k][2 * q]).toFixed(1)} ${s.sy(xs[k][2 * q + 1]).toFixed(1)}`;
    return d;
  };
  const stepDots = (xs: Float64Array[], q: number, upto: number, s: Sc) => {
    let d = '';
    for (let k = 1; k <= upto; k++) d += dot(s.sx(xs[k][2 * q]), s.sy(xs[k][2 * q + 1]), 2.4);
    return d;
  };
  const fine = $derived(study.fine[method]);
  const label = $derived(`Two-dimensional plot of 240 points carried from noise to three data blobs. ${status}`);
</script>

<div class="widget fm" data-testid="fm-root" data-method={method} data-n={n} data-j={j} data-seed={seed} data-playing={playing}
  data-lite={calm} data-sw={f3(scores[method].sw)} data-on={f2(scores[method].on)} data-straight={f3(study.straight[method])}>
  <p class="widget-hint tag">Exact fields of a known three-blob distribution, not trained networks. Both families start from the same 240 noise points.</p>
  <div class="widget-row" role="group" aria-label="Method">
    {#each METHODS as m (m)}
      <button type="button" class="btn btn-small" class:active={method === m} aria-pressed={method === m} data-testid={`fm-m-${m}`} onclick={() => pickMethod(m)}>{SHORT[m]}</button>
    {/each}
  </div>
  <Slider label="Euler steps" bind:value={choice} min={0} max={STEP_CHOICES.length - 1} step={1} format={(v) => String(STEP_CHOICES[v])} oninput={pickSteps} />

  <Plot x={[-3.6, 3.6]} y={[-3.6, 3.6]} aspect={1} minHeight={240} maxHeight={420} pad={{ top: 8, right: 10, bottom: 24, left: 28 }} {label}>
    {#snippet children(s)}
      {#each MU as c, i (i)}
        <circle class="ring" cx={s.sx(c[0])} cy={s.sy(c[1])} r={Math.abs(s.sx(3 * S) - s.sx(0))} />
      {/each}
      {#each tracks as q (q)}
        <path class="fine" d={line(fine.xs, q, fine.n, s)} />
      {/each}
      {#key `${method}-${n}-${seed}-${j}`}
        {#each tracks as q (q)}
          <path class={`eul ${method}`} d={line(run.xs, q, j, s)} />
          {#if n <= 8}<path class={`stp ${method}`} d={stepDots(run.xs, q, j, s)} />{/if}
        {/each}
        <path class={`pts ${method}`} d={ptsPath(run.xs[j], s)} />
      {/key}
    {/snippet}
  </Plot>
  <ul class="legend">
    <li><svg width="22" height="14" aria-hidden="true"><line x1="1" x2="21" y1="7" y2="7" class="fine-l" /></svg><span>true path of the ODE (200 small steps)</span></li>
    <li><svg width="22" height="14" aria-hidden="true"><line x1="1" x2="21" y1="7" y2="7" class={`eul-l ${method}`} /></svg><span>the {n} Euler {n === 1 ? 'step' : 'steps'} taken (18 followed){n <= 8 ? ', dots mark the steps' : ''}</span></li>
    <li><svg width="22" height="14" aria-hidden="true"><circle cx="11" cy="7" r="5" class="ring-l" /></svg><span>within 3 standard deviations of a blob</span></li>
  </ul>

  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="fm-play" disabled={calm} onclick={toggle}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="fm-step" onclick={stepOnce}>Step</button>
    <button type="button" class="btn btn-small" data-testid="fm-reset" onclick={reset}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="fm-new" onclick={newNoise}>New noise</button>
  </div>
  {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no Play: use Step.</p>{/if}

  <table class="scores" data-testid="fm-table">
    <caption>Result after {n} {n === 1 ? 'step' : 'steps'} (all {N_PTS} points)</caption>
    <thead><tr><th scope="col">Method</th><th scope="col">Distance to data</th><th scope="col">Near a blob</th><th scope="col">Straightness</th></tr></thead>
    <tbody>
      {#each METHODS as m (m)}
        <tr class:sel={m === method} data-testid={`fm-row-${m}`}>
          <th scope="row">{SHORT[m]}</th>
          <td data-testid={`fm-sw-${m}`}>{f3(scores[m].sw)}</td>
          <td data-testid={`fm-on-${m}`}>{pct(scores[m].on)}</td>
          <td data-testid={`fm-s-${m}`}>{f2(study.straight[m])}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="status" data-testid="fm-status" aria-live="polite">{status}</p>
  <p class="widget-hint">Distance to data: sliced Wasserstein distance to a fixed sample of the mixture (lower is better). The starting noise scores {f2(slicedW1(study.start))}. Even 240 fresh data points score between about 0.04 and 0.22, so compare methods at the same step count, and look for big gaps. Straightness (Liu et al.): 0 means a straight line at constant speed; it does not depend on the number of steps.</p>
</div>

<style>
  .fm .tag { margin-top: 0; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .ring { fill: none; stroke: var(--c-neutral); stroke-width: 1.1; stroke-dasharray: 4 3; }
  .fine { fill: none; stroke: var(--c-neutral); stroke-width: 1; opacity: 0.55; }
  .eul { fill: none; stroke-width: 1.8; }
  .eul.flow, .eul-l.flow { stroke: var(--c-value); }
  .eul.pf, .eul-l.pf { stroke: var(--c-second); stroke-dasharray: 7 4; }
  .eul.ddim, .eul-l.ddim { stroke: var(--c-second); stroke-dasharray: 2 3; }
  .eul-l { stroke-width: 1.8; }
  .stp.flow { fill: var(--c-value); }
  .stp.pf, .stp.ddim { fill: var(--c-second); }
  .stp { stroke: var(--bg); stroke-width: 0.6; }
  .pts { opacity: 0.8; }
  .pts.flow { fill: var(--c-value); }
  .pts.pf, .pts.ddim { fill: var(--c-second); }
  .fine-l { stroke: var(--c-neutral); stroke-width: 1.2; opacity: 0.7; }
  .ring-l { fill: none; stroke: var(--c-neutral); stroke-width: 1.2; stroke-dasharray: 3 2; }
  .legend { list-style: none; margin: 0.3rem 0.25rem 0.4rem; padding: 0; display: grid; gap: 0.15rem; font-size: 0.88rem; }
  .legend li { display: flex; align-items: center; gap: 0.4rem; }
  .legend svg { flex: none; }
  .scores { width: 100%; border-collapse: collapse; font-size: 0.86rem; margin-top: 0.6rem; }
  .scores caption { text-align: left; font-weight: 600; padding-bottom: 0.2rem; }
  .scores th, .scores td { padding: 0.2rem 0.25rem; border-bottom: 1px solid var(--c-grid); text-align: right; font-variant-numeric: tabular-nums; }
  .scores th[scope='col'] { font-size: 0.78rem; vertical-align: bottom; }
  .scores th[scope='row'], .scores th:first-child { text-align: left; }
  .scores tr.sel th, .scores tr.sel td { background: var(--accent-soft); }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
</style>
