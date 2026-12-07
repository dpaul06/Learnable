<script lang="ts">
  // P8.9 signature widget: the vector field of scores over 2-D data. The data is a known mixture of Gaussians, so the score of the
  // noised distribution at any noise level t is a closed form (scoreFieldFns.ts): this is the exact score, not a trained network.
  // Four samplers start from the same noise: Langevin (at the chosen level), annealed Langevin, the DDPM sampler and DDIM.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp } from '../kit/math';
  import {
    ABAR, T, MIXTURES, MOONS, STEP_CHOICES, N_TRACKS, LANGEVIN_STEPS, ANNEAL_LEVELS,
    Sampler, scoreAt, epsExact, sigmaOf, densityGrid, type Method, type Mixture,
  } from './scoreFieldFns';

  const R = 3;
  const GRID = Array.from({ length: 12 }, (_, i) => -2.75 + 0.5 * i);
  const BG = 32;
  const ARROW = 21; // longest arrow in pixels
  const METHODS: { id: Method; name: string }[] = [
    { id: 'langevin', name: 'Langevin' },
    { id: 'annealed', name: 'Annealed Langevin' },
    { id: 'ddpm', name: 'DDPM steps' },
    { id: 'ddim', name: 'DDIM steps' },
  ];

  let mix = $state.raw<Mixture>(MOONS);
  let method = $state<Method>('ddim');
  let tLevel = $state(150);
  let sIdx = $state(STEP_CHOICES.indexOf(50));
  let seed = $state(1);
  let follow = $state(true);
  let playing = $state(false);
  let tick = $state(0);
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);
  let px = $state(0.9);
  let py = $state(0.9);

  const S = $derived(STEP_CHOICES[sIdx]);
  let sampler = $state.raw(new Sampler(MOONS, { method: 'ddim', S: 50, t: 150, seed: 1 }));

  function reset() {
    stop();
    sampler = new Sampler(mix, { method, S, t: tLevel, seed });
    tick++;
  }
  function pickMix(m: Mixture) { mix = m; follow = true; reset(); }
  function pickMethod(m: Method) { method = m; follow = true; reset(); }
  function advance(n: number) {
    for (let i = 0; i < n && sampler.step(); i++);
    if (sampler.done) stop();
    tick++;
  }
  let raf = 0;
  let jumpRaf = 0;
  function loop() {
    advance(Math.max(1, Math.ceil(sampler.total / 120)));
    if (playing) raf = requestAnimationFrame(loop);
  }
  function stop() { playing = false; cancelAnimationFrame(raf); cancelAnimationFrame(jumpRaf); }
  function toggle() {
    if (playing) { stop(); return; }
    if (calm || sampler.done) return;
    playing = true;
    raf = requestAnimationFrame(loop);
  }
  // Finish runs in chunks, one per animation frame, so that no single update blocks the page for long
  function finish() {
    stop();
    const chunk = Math.max(1, Math.ceil(sampler.total / 60));
    const go = () => {
      advance(chunk);
      if (!sampler.done) jumpRaf = requestAnimationFrame(go);
    };
    go();
  }
  function nextSeed() { seed = seed >= 8 ? 1 : seed + 1; reset(); }
  function onLevel() { follow = false; if (method === 'langevin') reset(); else tick++; }

  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  // the noise level that the arrows show
  const shown = $derived.by(() => { void tick; return follow && method !== 'langevin' ? sampler.nextLevel : tLevel; });
  const field = $derived.by(() => {
    const out: { x: number; y: number; sx: number; sy: number; mag: number }[] = [];
    const o = [0, 0, 0];
    for (const gy of GRID) for (const gx of GRID) {
      scoreAt(mix, gx, gy, shown, o);
      out.push({ x: gx, y: gy, sx: o[0], sy: o[1], mag: Math.hypot(o[0], o[1]) });
    }
    return out;
  });
  const bg = $derived(densityGrid(mix, shown, -R, R, BG));
  const probe = $derived.by(() => {
    const o = scoreAt(mix, px, py, shown, [0, 0, 0]);
    const e = epsExact(mix, px, py, shown, [0, 0, 0]);
    return { sx: o[0], sy: o[1], ex: e[0], ey: e[1] };
  });
  const pts = $derived.by(() => { void tick; return { x: sampler.x.slice(), g: sampler.groups() }; });
  const view = $derived.by(() => {
    void tick;
    const st = sampler.stats();
    return { ...st, k: sampler.k, total: sampler.total, level: sampler.level, done: sampler.done };
  });
  const status = $derived.by(() => {
    const v = view;
    const name = METHODS.find((m) => m.id === method)!.name;
    if (v.k === 0) return `${name}: ${v.total} steps are planned. Press Step or Play. Every method starts from the same noise cloud.`;
    if (!v.done) return `${name}: step ${v.k} of ${v.total}, using the score at noise level t = ${Math.round(v.level)}.`;
    if (method === 'langevin' && tLevel > 0) return `Langevin finished at noise level t = ${tLevel}: the samples follow the noised distribution, which is wider than the data. Set t to 0 to aim at the data.`;
    return `${name} finished after ${v.total} score evaluations. Share in the ${mix.groupNames[1]}: ${pct(v.groupB)} (data: ${pct(mix.shareB)}).`;
  });

  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const f2 = (v: number) => v.toFixed(2).replace('-', '−');
  const f3 = (v: number) => v.toFixed(3).replace('-', '−');
  const traj = (s: { sx: (x: number) => number; sy: (y: number) => number }, j: number, _dep: number) => {
    const stride = Math.max(1, Math.ceil(sampler.k / 200));
    let d = '';
    for (let k = 0; k <= sampler.k; k += stride) {
      const b = k * 2 * N_TRACKS + 2 * j;
      d += `${k === 0 ? 'M' : 'L'}${s.sx(sampler.track[b]).toFixed(1)} ${s.sy(sampler.track[b + 1]).toFixed(1)}`;
    }
    const b = sampler.k * 2 * N_TRACKS + 2 * j;
    return d + `L${s.sx(sampler.track[b]).toFixed(1)} ${s.sy(sampler.track[b + 1]).toFixed(1)}`;
  };
  function key(e: KeyboardEvent) {
    const d = e.shiftKey ? 0.5 : 0.1;
    const dx = e.key === 'ArrowRight' ? d : e.key === 'ArrowLeft' ? -d : 0;
    const dy = e.key === 'ArrowUp' ? d : e.key === 'ArrowDown' ? -d : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    px = clamp(px + dx, -R, R);
    py = clamp(py + dy, -R, R);
  }
  const move = (x: number, y: number) => { px = clamp(x, -R, R); py = clamp(y, -R, R); };
</script>

<div class="widget sf" data-testid="sf-root" data-method={method} data-mix={mix.id} data-k={view.k} data-total={view.total} data-level={Math.round(view.level)}
  data-shown={shown} data-stray={view.stray.toFixed(3)} data-groupb={view.groupB.toFixed(3)} data-seed={seed} data-s={S} data-playing={playing} data-lite={calm}>
  <p class="widget-hint tag">The exact score of a known mixture of Gaussians, not a trained network. Nothing is downloaded and nothing is learned: the {mix.K}-component mixture is the data.</p>
  <div class="widget-row" role="group" aria-label="Data">
    {#each MIXTURES as m (m.id)}
      <button type="button" class="btn btn-small" class:active={mix.id === m.id} aria-pressed={mix.id === m.id} data-testid={`sf-mix-${m.id}`} onclick={() => pickMix(m)}>{m.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Sampling method">
    {#each METHODS as m (m.id)}
      <button type="button" class="btn btn-small" class:active={method === m.id} aria-pressed={method === m.id} data-testid={`sf-method-${m.id}`} onclick={() => pickMethod(m.id)}>{m.name}</button>
    {/each}
  </div>

  <Plot x={[-R, R]} y={[-R, R]} aspect={1} minHeight={300} maxHeight={470} pad={{ top: 8, right: 8, bottom: 24, left: 28 }} xLabel="x" yLabel="y"
    label={`Score field of the noised data at noise level t = ${shown} (alpha bar ${f3(ABAR[shown])}). Orange arrows point towards higher density. ${view.k} of ${view.total} sampler steps done. ${status}`}>
    {#snippet children(s)}
      {#each { length: BG * BG } as _, i (i)}
        {@const g = bg[i]}
        {#if g > 0.02}
          <rect class="bg" x={s.sx(-R + (i % BG) * ((2 * R) / BG))} y={s.sy(R - (Math.floor(i / BG) + 1) * ((2 * R) / BG))}
            width={Math.max(0, (s.sx(R) - s.sx(-R)) / BG + 0.6)} height={Math.max(0, (s.sy(-R) - s.sy(R)) / BG + 0.6)} opacity={0.5 * Math.sqrt(g)} />
        {/if}
      {/each}
      {#each field as a (`${a.x},${a.y}`)}
        {@const len = ARROW * Math.tanh(a.mag / 2)}
        {@const ux = a.mag > 1e-9 ? a.sx / a.mag : 0}
        {@const uy = a.mag > 1e-9 ? a.sy / a.mag : 0}
        {@const cx = s.sx(a.x)}
        {@const cy = s.sy(a.y)}
        {@const ar = arrowGeometry(cx - (ux * len) / 2, cy + (uy * len) / 2, cx + (ux * len) / 2, cy - (uy * len) / 2, 6)}
        {#if len > 1.5}
          <line class="arrow" x1={ar.shaft.x1} y1={ar.shaft.y1} x2={ar.shaft.x2} y2={ar.shaft.y2} opacity={0.4 + 0.6 * Math.min(1, a.mag / 3)} />
          <polygon class="arrowhead" points={ar.head} opacity={0.4 + 0.6 * Math.min(1, a.mag / 3)} />
        {/if}
      {/each}
      {#if view.k > 0}
        {#each { length: N_TRACKS } as _, j (j)}
          <path class="track" d={traj(s, j, tick)} />
        {/each}
      {/if}
      {#each { length: sampler.n } as _, p (p)}
        {@const X = pts.x[2 * p]}
        {@const Y = pts.x[2 * p + 1]}
        {#if Math.abs(X) <= R && Math.abs(Y) <= R}
          {#if pts.g[p] === 0}
            <circle class="dot a" cx={s.sx(X)} cy={s.sy(Y)} r="2.7" />
          {:else}
            <rect class="dot b" x={s.sx(X) - 2.6} y={s.sy(Y) - 2.6} width="5.2" height="5.2" />
          {/if}
        {/if}
      {/each}
      <g class="probe" tabindex="0" role="button" aria-label={`Probe at ${f2(px)}, ${f2(py)}. Arrow keys move it, shift for bigger steps. Score ${f2(probe.sx)}, ${f2(probe.sy)}.`}
        data-testid="sf-probe" onkeydown={key} {@attach draggable(() => s, move)}>
        <circle cx={s.sx(px)} cy={s.sy(py)} r="16" fill="transparent" />
        <circle class="ring" cx={s.sx(px)} cy={s.sy(py)} r="6.5" />
        <circle class="core" cx={s.sx(px)} cy={s.sy(py)} r="2" />
      </g>
    {/snippet}
  </Plot>
  <ul class="legend">
    <li><svg width="30" height="12" aria-hidden="true"><line x1="3" x2="25" y1="6" y2="6" class="arrow" /><polygon class="arrowhead" points="28,6 22,2.5 22,9.5" /></svg><span>score arrow (length is squashed, at most {ARROW} px)</span></li>
    <li><svg width="12" height="12" aria-hidden="true"><circle class="dot a" cx="6" cy="6" r="3.2" /></svg><span>sample ({mix.groupNames[0]})</span></li>
    <li><svg width="12" height="12" aria-hidden="true"><rect class="dot b" x="2" y="2" width="8" height="8" /></svg><span>sample ({mix.groupNames[1]})</span></li>
    <li><svg width="12" height="12" aria-hidden="true"><circle class="ring" cx="6" cy="6" r="4.5" /></svg><span>probe (drag or arrow keys)</span></li>
  </ul>
  <p class="widget-hint">Grey shading is the density at this level. Circle or square only says which {mix.id === 'moons' ? 'moon' : 'blob'} the nearest centre belongs to; the sampler does not see it. Samples outside the plot are counted but not drawn.</p>

  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="sf-play" disabled={calm || view.done} onclick={toggle}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="sf-step" disabled={view.done} onclick={() => { stop(); advance(1); }}>Step</button>
    <button type="button" class="btn btn-small" data-testid="sf-finish" disabled={view.done} onclick={finish}>Finish</button>
    <button type="button" class="btn btn-small" data-testid="sf-reset" onclick={reset}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="sf-seed" onclick={nextSeed}>Seed {seed} (next)</button>
  </div>
  {#if method === 'ddpm'}<p class="widget-hint">DDPM steps use the DDIM formula with &eta; = 1, which has noise variance &beta;&#771;<sub>t</sub> = (1 &minus; &alpha;&#772;<sub>t&minus;1</sub>)/(1 &minus; &alpha;&#772;<sub>t</sub>)&middot;&beta;<sub>t</sub>, not &beta;<sub>t</sub> as in Algorithm 2 of Ho et al.</p>{/if}
  {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no autoplay: use Step and Finish.</p>{/if}

  <div class="widget-controls two">
    <Slider label="Noise level t of the arrows" bind:value={tLevel} min={0} max={T} step={10} format={(v) => `t = ${v}`} oninput={onLevel} />
    <Slider label="Steps S (DDPM and DDIM)" bind:value={sIdx} min={0} max={STEP_CHOICES.length - 1} step={1} format={(i) => `S = ${STEP_CHOICES[i]}`} oninput={() => { if (method === 'ddpm' || method === 'ddim') reset(); }} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" class:active={follow} aria-pressed={follow} data-testid="sf-follow" disabled={method === 'langevin'} onclick={() => { follow = !follow; tick++; }}>Arrows follow the sampler</button>
    <span class="hint2">{method === 'langevin' ? `Langevin uses the slider level (${LANGEVIN_STEPS} steps).` : method === 'annealed' ? `${ANNEAL_LEVELS} levels from t = 1000 to 0, 15 steps each.` : `${S} steps from t = 1000 to 0.`}</span>
  </div>

  <ul class="readouts">
    <li><span>Noise level shown, <i>t</i></span><b data-testid="sf-t">{shown}</b></li>
    <li><span><i>&alpha;&#772;<sub>t</sub></i> and &radic;(1 &minus; <i>&alpha;&#772;<sub>t</sub></i>)</span><b data-testid="sf-abar">{f3(ABAR[shown])} and {f3(sigmaOf(shown))}</b></li>
    <li><span>Score evaluations per sample so far</span><b data-testid="sf-calls">{view.k}</b></li>
    <li><span>Samples in the {mix.groupNames[1]} (data {pct(mix.shareB)})</span><b data-testid="sf-groupb">{view.k === 0 ? '\u2014' : pct(view.groupB)}</b></li>
    <li><span>Stray: more than 3 s from every centre</span><b data-testid="sf-stray">{view.k === 0 ? '\u2014' : pct(view.stray)}</b></li>
    <li><span>Probe: score</span><b data-testid="sf-score">({f2(probe.sx)}, {f2(probe.sy)})</b></li>
    <li><span>Probe: exact noise prediction</span><b data-testid="sf-eps">({f2(probe.ex)}, {f2(probe.ey)})</b></li>
  </ul>
  <p class="status" data-testid="sf-status" aria-live="polite">{status}</p>
</div>

<style>
  .sf { --ca: var(--c-grad); }
  .tag { margin-top: 0; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .hint2 { font-size: 0.85rem; color: var(--text-muted); align-self: center; }
  .bg { fill: var(--c-neutral); }
  .arrow { stroke: var(--ca); stroke-width: 1.7; stroke-linecap: round; }
  .arrowhead { fill: var(--ca); }
  .track { fill: none; stroke: var(--c-value); stroke-width: 1.2; opacity: 0.55; }
  .dot.a { fill: var(--c-value); stroke: var(--bg); stroke-width: 0.6; }
  .dot.b { fill: var(--c-second); stroke: var(--bg); stroke-width: 0.6; }
  .probe { cursor: grab; outline: none; }
  .probe .ring { fill: none; stroke: var(--text); stroke-width: 2; }
  .probe .core { fill: var(--text); }
  .probe:focus-visible .ring { stroke: var(--accent); stroke-width: 3.4; }
  .legend { list-style: none; margin: 0.3rem 0.25rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.15rem 1rem; font-size: 0.88rem; }
  .legend li { display: flex; align-items: center; gap: 0.4rem; }
  .legend svg { flex: none; }
  .legend .ring { fill: none; stroke: var(--text); stroke-width: 2; }
  .readouts { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts span { min-width: 0; }
  .readouts b { font-variant-numeric: tabular-nums; text-align: right; }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
</style>
