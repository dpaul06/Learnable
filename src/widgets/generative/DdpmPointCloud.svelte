<script lang="ts">
  // P8.8 signature widget: a 2-D point cloud diffusing and being denoised. Forward: the real Markov chain of Eq. 2 on 200
  // two-moons points, shown at step t (a slider or Play). Reverse: Algorithm 2 on 240 particles that start as N(0, I), with
  // the noise predictor either computed exactly for the 200 points (no training) or a small trained network. The maths and the
  // data live in ddpmFns.ts and ddpmMoonsNet.json (made by scripts/p8-8-ddpm-toy.py). Lite Mode and reduced motion turn Play off.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import {
    T, N_PTS, N_TRACK, N_TRAIN, TRAIN, abar, beta, forwardChain, forwardStats, Sampler, samplerStats, N_PARAMS,
    type Denoiser,
  } from './ddpmFns';

  let mode = $state<'forward' | 'reverse'>('forward');
  let tF = $state(0);
  let denoiser = $state<Denoiser>('exact');
  let noise = $state(true);
  let seed = $state(1);
  let playing = $state(false);
  let tick = $state(0); // bumped after every change of the sampler, so the drawing updates
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);

  const chain = forwardChain(7);
  const smp = new Sampler(1);

  // ---------- controls ----------
  function stop() { playing = false; cancelAnimationFrame(raf); }
  function advance(n: number) {
    smp.denoiser = denoiser;
    smp.noise = noise;
    for (let i = 0; i < n; i++) if (!smp.step()) break;
    if (smp.t <= 0) stop();
    tick++;
  }
  function resetRev(newSeed = seed) { stop(); seed = newSeed; smp.reset(newSeed); tick++; }
  let raf = 0;
  let last = 0;
  function loop(now: number) {
    if (!playing) return;
    if (now - last > 45) {
      last = now;
      if (mode === 'forward') { tF = Math.min(T, tF + 1); if (tF >= T) stop(); }
      else advance(1);
    }
    if (playing) raf = requestAnimationFrame(loop);
  }
  function toggle() {
    if (playing) { stop(); return; }
    if (calm) return;
    if (mode === 'forward') { if (tF >= T) tF = 0; }
    else if (smp.t <= 0) resetRev();
    playing = true;
    last = 0;
    raf = requestAnimationFrame(loop);
  }
  function setMode(m: 'forward' | 'reverse') { stop(); mode = m; }
  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  // ---------- numbers shown ----------
  const rt = $derived.by(() => { void tick; return smp.t; });
  const t = $derived(mode === 'forward' ? tF : rt);
  const fwd = $derived(forwardStats(chain, tF));
  const rev = $derived.by(() => { void tick; return samplerStats(smp.x); });
  const sci = (v: number) => {
    if (v === 0) return '0';
    if (v >= 0.001) return v.toFixed(v >= 0.1 ? 3 : 4);
    const e = Math.floor(Math.log10(v));
    return `${(v / 10 ** e).toFixed(1)}×10${String(e).replace('-', '⁻').replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)])}`;
  };
  const f2 = (v: number) => v.toFixed(2);
  const f3 = (v: number) => v.toFixed(3);

  const status = $derived.by(() => {
    if (mode === 'forward') {
      if (tF === 0) return 'Step 0: the 200 training points, a clean two-moons shape.';
      if (tF >= T) return `Step ${T}: only noise is left. The points are a round cloud with spread about 1, whatever the shape was: this is N(0, I), the starting point of sampling.`;
      return `Step ${tF}: a share ${f2(fwd.sqrtAbar)} of each original point is left, plus noise of size ${f2(fwd.sqrtOneMinus)}.`;
    }
    void tick;
    const who = denoiser === 'exact' ? 'the exact noise predictor' : 'the trained network';
    if (rt === T) return `Step ${T}: 240 points drawn from N(0, I). Press Step or Play to remove noise with ${who}.`;
    if (rt === 0) {
      if (!noise) return `Done, but without fresh noise the points have collapsed: their spread is ${f2(rev.spread)} instead of about 1.`;
      return denoiser === 'exact'
        ? `Done. The points sit on the 200 training points (average distance ${f3(rev.nearest)}): the exact predictor can only reproduce them.`
        : `Done. The points lie on the two moons but not on the training points (average distance ${f3(rev.nearest)}): the network has smoothed between them.`;
    }
    return `Step ${rt} of ${T} left: ${who}, ${noise ? 'with' : 'without'} fresh noise z.`;
  });

  // ---------- drawing ----------
  const R = 3.2;
  const dot = (x: number, y: number, r = R) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const diamond = (x: number, y: number, r = 6) => `M${x.toFixed(1)} ${(y - r).toFixed(1)}L${(x + r).toFixed(1)} ${y.toFixed(1)}L${x.toFixed(1)} ${(y + r).toFixed(1)}L${(x - r).toFixed(1)} ${y.toFixed(1)}Z`;
  type S = { sx: (x: number) => number; sy: (y: number) => number };
  const refPath = (s: S) => TRAIN.map((p) => dot(s.sx(p[0]), s.sy(p[1]), 2.6)).join('');
  const ptsPath = (a: Float64Array, n: number, s: S) => {
    let d = '';
    for (let i = 0; i < n; i++) d += dot(s.sx(a[2 * i]), s.sy(a[2 * i + 1]));
    return d;
  };
  const trailPath = (xy: ArrayLike<number>, s: S) => {
    let d = '';
    for (let k = 0; k < xy.length; k += 2) d += `${k ? 'L' : 'M'}${s.sx(xy[k]).toFixed(1)} ${s.sy(xy[k + 1]).toFixed(1)}`;
    return d;
  };
  // forward trails: the chain's positions of the first N_TRACK points at steps 0..tF
  const fwdTrail = (q: number, s: S) => {
    let d = '';
    for (let k = 0; k <= tF; k++) d += `${k ? 'L' : 'M'}${s.sx(chain[k][2 * q]).toFixed(1)} ${s.sy(chain[k][2 * q + 1]).toFixed(1)}`;
    return d;
  };
  const tracks = Array.from({ length: N_TRACK }, (_, q) => q);
  const plotLabel = $derived(`Two-dimensional point cloud. ${status}`);
  const frac = (v: number) => v.toFixed(2);
</script>

<div class="widget dp" data-testid="dp-root" data-mode={mode} data-t={t} data-denoiser={denoiser} data-noise={noise} data-seed={seed}
  data-spread={mode === 'forward' ? f3(fwd.spread) : f3(rev.spread)} data-nearest={f3(rev.nearest)} data-meansq={f3(fwd.meanSq)}
  data-playing={playing} data-lite={calm}>
  <p class="widget-hint tag">A toy in two dimensions. The 200 training points are computed on the page, T = {T} steps instead of 1000, and the network ({N_PARAMS} numbers) was trained for this lesson.</p>
  <div class="widget-row" role="group" aria-label="Direction">
    <button type="button" class="btn btn-small" class:active={mode === 'forward'} aria-pressed={mode === 'forward'} data-testid="dp-mode-forward" onclick={() => setMode('forward')}>Forward: data to noise</button>
    <button type="button" class="btn btn-small" class:active={mode === 'reverse'} aria-pressed={mode === 'reverse'} data-testid="dp-mode-reverse" onclick={() => setMode('reverse')}>Reverse: noise to data</button>
  </div>

  <Plot x={[-3.5, 3.5]} y={[-3.5, 3.5]} aspect={1} minHeight={240} maxHeight={420} pad={{ top: 8, right: 10, bottom: 24, left: 28 }} label={plotLabel}>
    {#snippet children(s)}
      <circle class="ring2" cx={s.sx(0)} cy={s.sy(0)} r={Math.abs(s.sx(2) - s.sx(0))} />
      {#if mode === 'reverse'}<path class="ref" d={refPath(s)} />{/if}
      {#if mode === 'forward'}
        <path class="pts" d={ptsPath(chain[tF], N_TRAIN, s)} />
        {#each tracks as q (q)}
          <path class="trail" d={fwdTrail(q, s)} />
          <path class="mark" d={diamond(s.sx(chain[tF][2 * q]), s.sy(chain[tF][2 * q + 1]))} />
        {/each}
      {:else}
        {#key tick}
          <path class="pts" d={ptsPath(smp.x, N_PTS, s)} />
          {#each tracks as q (q)}
            <path class="trail" d={trailPath(smp.paths[q], s)} />
            <path class="mark" d={diamond(s.sx(smp.x[2 * q]), s.sy(smp.x[2 * q + 1]))} />
          {/each}
        {/key}
      {/if}
    {/snippet}
  </Plot>
  <ul class="legend">
    <li><svg width="16" height="14" aria-hidden="true"><circle cx="8" cy="7" r="3.2" class="pts-l" /></svg><span>{mode === 'forward' ? '200 points at step t' : '240 particles'}</span></li>
    <li><svg width="16" height="14" aria-hidden="true"><path d="M8 1L14 7L8 13L2 7Z" class="mark-l" /></svg><span>6 followed, with path</span></li>
    {#if mode === 'reverse'}<li><svg width="16" height="14" aria-hidden="true"><circle cx="8" cy="7" r="2.6" class="ref-l" /></svg><span>200 training points</span></li>{/if}
    <li><svg width="22" height="14" aria-hidden="true"><line x1="1" x2="21" y1="7" y2="7" class="ring-l" /></svg><span>circle of radius 2</span></li>
  </ul>

  {#if mode === 'forward'}
    <div class="widget-row">
      <button type="button" class="btn btn-small btn-primary" data-testid="dp-play" disabled={calm} onclick={toggle}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" class="btn btn-small" data-testid="dp-fstep" disabled={tF >= T} onclick={() => { stop(); tF = Math.min(T, tF + 1); }}>+1 step</button>
      <button type="button" class="btn btn-small" data-testid="dp-freset" onclick={() => { stop(); tF = 0; }}>Reset</button>
    </div>
    <Slider label="Step t" bind:value={tF} min={0} max={T} step={1} format={(v) => `${v} of ${T}`} oninput={stop} />
    <ul class="readouts">
      <li><span>noise added at this step, <i>β<sub>t</sub></i></span><b data-testid="dp-beta">{tF === 0 ? 'none yet' : sci(beta(tF))}</b></li>
      <li><span><i>ᾱ<sub>t</sub></i> (share of signal, squared)</span><b data-testid="dp-abar">{sci(abar(tF))}</b></li>
      <li><span>signal share √<i>ᾱ<sub>t</sub></i></span><b data-testid="dp-sa">{f3(fwd.sqrtAbar)}</b></li>
      <li><span>noise size √(1 − <i>ᾱ<sub>t</sub></i>), the formula</span><b data-testid="dp-formula">{f3(fwd.sqrtOneMinus)}</b></li>
      <li><span>noise size measured on the points</span><b data-testid="dp-measured">{tF === 0 ? '0.000' : f3(fwd.spread)}</b></li>
      <li><span>mean of a squared coordinate (data: {f3(fwd.meanSqData)})</span><b data-testid="dp-meansq">{f3(fwd.meanSq)}</b></li>
    </ul>
  {:else}
    <div class="widget-row">
      <button type="button" class="btn btn-small btn-primary" data-testid="dp-play" disabled={calm} onclick={toggle}>{playing ? 'Pause' : 'Play'}</button>
      <button type="button" class="btn btn-small" data-testid="dp-step" disabled={rt <= 0} onclick={() => { stop(); advance(1); }}>Step</button>
      <button type="button" class="btn btn-small" data-testid="dp-step5" disabled={rt <= 0} onclick={() => { stop(); advance(5); }}>Step ×5</button>
      <button type="button" class="btn btn-small" data-testid="dp-reset" onclick={() => resetRev()}>Reset</button>
      <button type="button" class="btn btn-small" data-testid="dp-newnoise" onclick={() => resetRev(seed >= 9 ? 1 : seed + 1)}>New noise</button>
    </div>
    <div class="widget-row" role="group" aria-label="Noise predictor">
      <span class="lab">Noise predictor</span>
      <button type="button" class="btn btn-small" class:active={denoiser === 'exact'} aria-pressed={denoiser === 'exact'} data-testid="dp-den-exact" onclick={() => (denoiser = 'exact')}>Exact</button>
      <button type="button" class="btn btn-small" class:active={denoiser === 'network'} aria-pressed={denoiser === 'network'} data-testid="dp-den-network" onclick={() => (denoiser = 'network')}>Trained network</button>
    </div>
    <div class="widget-row" role="group" aria-label="Fresh noise in each step">
      <span class="lab">Fresh noise <i>z</i></span>
      <button type="button" class="btn btn-small" class:active={noise} aria-pressed={noise} data-testid="dp-noise-on" onclick={() => (noise = true)}>On</button>
      <button type="button" class="btn btn-small" class:active={!noise} aria-pressed={!noise} data-testid="dp-noise-off" onclick={() => (noise = false)}>Off</button>
    </div>
    <ul class="readouts">
      <li><span>steps left, <i>t</i></span><b data-testid="dp-t">{rt}</b></li>
      <li><span><i>ᾱ<sub>t</sub></i> at this step</span><b data-testid="dp-abar">{sci(abar(rt))}</b></li>
      <li><span>spread of the cloud (data: about 0.99)</span><b data-testid="dp-spread">{f2(rev.spread)}</b></li>
      <li><span>distance to the nearest training point</span><b data-testid="dp-nearest">{f3(rev.nearest)}</b></li>
    </ul>
  {/if}
  {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no Play: use the slider, +1 step, Step and Step ×5.</p>{/if}
  <p class="status" data-testid="dp-status" aria-live="polite">{status}</p>
  <p class="widget-hint">Both predictors are for the 200 points shown; the exact one is E[ε | x<sub>t</sub>], computed without training. A change of setting takes effect from the next step.</p>
</div>

<style>
  .dp .tag { margin-top: 0; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .lab { font-size: 0.88rem; font-weight: 600; align-self: center; }
  .pts { fill: var(--c-value); opacity: 0.8; }
  .ref { fill: none; stroke: var(--c-neutral); stroke-width: 1.2; }
  .ring2 { fill: none; stroke: var(--c-neutral); stroke-width: 1.3; stroke-dasharray: 5 4; }
  .trail { fill: none; stroke: var(--c-second); stroke-width: 1.4; opacity: 0.85; }
  .mark { fill: var(--c-second); stroke: var(--bg); stroke-width: 1.2; }
  .pts-l { fill: var(--c-value); }
  .mark-l { fill: var(--c-second); }
  .ref-l { fill: none; stroke: var(--c-neutral); stroke-width: 1.4; }
  .ring-l { stroke: var(--c-neutral); stroke-width: 1.4; stroke-dasharray: 5 3; }
  .legend { list-style: none; margin: 0.3rem 0.25rem 0.4rem; padding: 0; display: flex; flex-wrap: wrap; gap: 0.15rem 1rem; font-size: 0.88rem; }
  .legend li { display: flex; align-items: center; gap: 0.4rem; }
  .legend svg { flex: none; }
  .readouts { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts span { min-width: 0; }
  .readouts b { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
</style>
