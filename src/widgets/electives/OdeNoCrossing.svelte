<script lang="ts">
  // P11.9: a flow cannot map x to -x in one dimension. Three models of the map from x (at t = 0) to the output (t = 1):
  // the ODE flow of dh/dt = -a h, a residual net of n Euler steps of the same field, and an augmented ODE that adds
  // a second coordinate z and turns (h, z) by half a turn. The maths is in odeCross.ts (the spec checks it).
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { XS, RES, NSTEPS, A_VALUES, odeH, eulerPath, eulerEnd, eulerFactor, augState, layerAt, layerJ } from './odeCross';

  type Mode = 'ode' | 'euler' | 'aug';
  let mode = $state<Mode>('ode');
  let ai = $state(3); // a = 2
  let ni = $state(0); // n = 1
  let j = $state(0);
  let playing = $state(false);
  let lite = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const a = $derived(A_VALUES[ai]);
  const n = $derived(NSTEPS[ni]);
  const t = $derived(j / RES);
  const k = $derived(layerAt(j, n));
  const f3 = (x: number) => (Math.abs(x) < 0.0005 ? 0 : x).toFixed(3).replace('-', '\u2212');
  const f2 = (x: number) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('-', '\u2212');

  // plot 1: time (horizontal) against h
  const W = 320, H = 210, L = 38, R = 14, T = 12, B = 28;
  const hx = (tt: number) => L + (W - L - R) * tt;
  const hy = (h: number) => T + ((H - T - B) * (1.5 - h)) / 3;
  const line = (ys: number[], ts: number[]) => ts.map((tt, i) => `${hx(tt).toFixed(1)},${hy(ys[i]).toFixed(1)}`).join(' ');
  const T49 = Array.from({ length: 49 }, (_, i) => i / 48);
  // plot 2: the (h, z) plane for the augmented flow
  const PW = 300, PH = 200;
  const px = (h: number) => PW / 2 + h * 85;
  const py = (z: number) => PH / 2 - z * 85;

  const curves = $derived(XS.map((x) => {
    if (mode === 'ode') return { x, pts: line(T49.map((tt) => odeH(x, a, tt)), T49), upto: '' };
    if (mode === 'aug') return { x, pts: line(T49.map((tt) => augState(x, tt)[0]), T49), upto: '' };
    const p = eulerPath(x, a, n);
    const ts = p.map((_, q) => q / n);
    return { x, pts: line(p, ts), upto: line(p.slice(0, k + 1), ts.slice(0, k + 1)) };
  }));
  const now = $derived(XS.map((x) => {
    if (mode === 'ode') return odeH(x, a, t);
    if (mode === 'aug') return augState(x, t)[0];
    return eulerPath(x, a, n)[k];
  }));
  const nowZ = $derived(XS.map((x) => augState(x, t)[1]));
  const arcs = $derived(XS.map((x) => {
    const pts = T49.map((tt) => augState(x, tt));
    return pts.map((p) => `${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(' ');
  }));
  const end = $derived(mode === 'ode' ? odeH(1, a, 1) : mode === 'euler' ? eulerEnd(1, a, n) : augState(1, 1)[0]);
  const crossed = $derived(mode === 'euler' && eulerFactor(a, n) < 0);
  const verdict = $derived.by(() => {
    if (mode === 'ode') return `The curves of x = 1 and x = \u22121 never meet: they stay on opposite sides of 0 and end ${f3(odeH(1, a, 1))} and ${f3(odeH(-1, a, 1))}, never at \u22121 and 1.`;
    if (mode === 'euler') {
      if (Math.abs(eulerFactor(a, n)) < 1e-9) return `Each layer multiplies by 0, so everything lands on 0 (the map is not one-to-one). The end value is ${f3(end)}.`;
      if (crossed) return `Each layer multiplies by ${f2(eulerFactor(a, n))}, a negative number, so the curves swap sides between two layers: they cross where the net has no state. The end value is ${f3(end)}.`;
      return `Each layer multiplies by ${f2(eulerFactor(a, n))}, which is not negative, so the curves keep their order and x = 1 ends at ${f3(end)}, not \u22121.`;
    }
    return 'In the (t, h) plot the curves cross at t = 0.5, but at that time the points differ in z (+1 and \u22121), so the states never coincide. The output is \u2212x exactly.';
  });

  function stop() {
    playing = false;
    if (timer) { clearInterval(timer); timer = undefined; }
  }
  function play() {
    if (lite) return;
    if (playing) { stop(); return; }
    if (j >= RES) j = 0;
    playing = true;
    timer = setInterval(() => {
      j = Math.min(RES, j + 1);
      if (j >= RES) stop();
    }, 60);
  }
  const nn = $derived(mode === 'euler' ? n : 48);
  function stepNext() { stop(); j = Math.min(RES, layerJ(layerAt(j, nn) + 1, nn)); }
  function stepBack() {
    stop();
    const kk = layerAt(j, nn);
    j = Math.max(0, layerJ(layerJ(kk, nn) === j ? kk - 1 : kk, nn));
  }
  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches; if (lite) stop(); };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => { stop(); window.removeEventListener('lml-lite-change', sync); };
  });
  const names: Record<Mode, string> = { ode: 'ODE flow in 1-D', euler: 'Residual net in 1-D', aug: 'Augmented flow (2-D)' };
</script>

<div class="widget oc" data-testid="oc-root" data-mode={mode} data-a={a} data-n={n} data-j={j} data-end={end.toFixed(6)} data-crossed={crossed} data-lite={lite} data-playing={playing}>
  <div class="widget-row" role="group" aria-label="Model">
    {#each ['ode', 'euler', 'aug'] as m (m)}
      <button type="button" class="btn btn-small" class:active={mode === m} aria-pressed={mode === m} data-testid={`oc-mode-${m}`} onclick={() => (mode = m as Mode)}>{names[m as Mode]}</button>
    {/each}
  </div>
  {#if mode !== 'aug'}
    <div class="sl"><Slider label="Field strength a, in f(h) = −a·h" bind:value={ai} min={0} max={A_VALUES.length - 1} step={1} digits={0} format={(v) => A_VALUES[v].toFixed(1)} /></div>
  {/if}
  {#if mode === 'euler'}
    <div class="sl"><Slider label="Layers n" bind:value={ni} min={0} max={NSTEPS.length - 1} step={1} digits={0} format={(v) => String(NSTEPS[v])} /></div>
  {/if}

  <svg class="plot" viewBox={`0 0 ${W} ${H}`} role="img"
    aria-label={`Time against h for the starting values −1, −0.5, 0, 0.5 and 1. ${names[mode]}. The value that starts at 1 ends at ${f3(end)}; the goal is −1.`}>
    <line class="ax" x1={L} y1={hy(0)} x2={W - R} y2={hy(0)} />
    <line class="ax" x1={L} y1={T} x2={L} y2={H - B} />
    {#each [1, 0, -1] as v (v)}
      <text class="tk" x={L - 6} y={hy(v) + 4} text-anchor="end">{v === -1 ? '\u22121' : v}</text>
    {/each}
    <text class="tk" x={hx(0)} y={H - 12} text-anchor="middle">0</text>
    <text class="tk" x={hx(1)} y={H - 12} text-anchor="middle">1</text>
    <text class="tk" x={(hx(0) + hx(1)) / 2} y={H - 2} text-anchor="middle">time t (depth)</text>
    <text class="tk" x={12} y={hy(0) + 4} text-anchor="middle" transform={`rotate(-90 12 ${hy(0)})`}>h</text>
    {#each curves as c (c.x)}
      {#if c.x !== 1 && c.x !== -1}<polyline class="thin" points={c.pts} />{/if}
    {/each}
    {#each curves as c (c.x)}
      {#if c.x === 1 || c.x === -1}
        <polyline class={c.x === 1 ? 'c1' : 'c2'} class:faint={mode === 'euler'} points={c.pts} />
        {#if mode === 'euler'}<polyline class={c.x === 1 ? 'c1' : 'c2'} points={c.upto} />{/if}
      {/if}
    {/each}
    <!-- targets at t = 1: hollow marks at -x -->
    <circle class="tgt1" cx={hx(1)} cy={hy(-1)} r="8" />
    <rect class="tgt2" x={hx(1) - 7} y={hy(1) - 7} width="14" height="14" />
    {#each XS as x, i (x)}
      {#if x === 1}<circle class="m1" cx={hx(t)} cy={hy(now[i])} r="5" />
      {:else if x === -1}<rect class="m2" x={hx(t) - 4.5} y={hy(now[i]) - 4.5} width="9" height="9" />
      {:else}<circle class="m0" cx={hx(t)} cy={hy(now[i])} r="3" />{/if}
    {/each}
  </svg>

  {#if mode === 'aug'}
    <svg class="plot plane" viewBox={`0 0 ${PW} ${PH}`} role="img"
      aria-label="The plane of h and z. The point that starts at (1, 0) moves along the upper half circle to (−1, 0); the point that starts at (−1, 0) moves along the lower half circle to (1, 0).">
      <line class="ax" x1={px(-1.7)} y1={py(0)} x2={px(1.7)} y2={py(0)} />
      <line class="ax" x1={px(0)} y1={py(-1.1)} x2={px(0)} y2={py(1.1)} />
      <text class="tk" x={px(1.7)} y={py(0) - 5} text-anchor="end">h</text>
      <text class="tk" x={px(0) + 5} y={py(1.1) + 8}>z</text>
      {#each XS as x, i (x)}
        <polyline class={x === 1 ? 'c1' : x === -1 ? 'c2' : 'thin'} points={arcs[i]} />
      {/each}
      <circle class="tgt1" cx={px(-1)} cy={py(0)} r="8" />
      <rect class="tgt2" x={px(1) - 7} y={py(0) - 7} width="14" height="14" />
      {#each XS as x, i (x)}
        {#if x === 1}<circle class="m1" cx={px(now[i])} cy={py(nowZ[i])} r="5" />
        {:else if x === -1}<rect class="m2" x={px(now[i]) - 4.5} y={py(nowZ[i]) - 4.5} width="9" height="9" />
        {:else}<circle class="m0" cx={px(now[i])} cy={py(nowZ[i])} r="3" />{/if}
      {/each}
    </svg>
  {/if}
  <ul class="legend" aria-label="Legend">
    <li><span class="k m1"></span>starts at 1 (goal: ring at −1)</li>
    <li><span class="k m2"></span>starts at −1 (goal: square at 1)</li>
    <li><span class="k m0"></span>starts at −0.5, 0, 0.5</li>
  </ul>

  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="oc-back" disabled={j === 0} onclick={stepBack}>◀ Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="oc-step" disabled={j >= RES} onclick={stepNext}>Step ▶</button>
    <button type="button" class="btn btn-small" data-testid="oc-play" disabled={lite} onclick={play}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="oc-reset" onclick={() => { stop(); j = 0; }}>Reset</button>
  </div>
  {#if lite}<p class="note" data-testid="oc-lite">Lite Mode: Play is off. Use Step and the time slider.</p>{/if}
  <div class="sl"><Slider label="Time t" bind:value={j} min={0} max={RES} step={1} digits={0} format={(v) => (v / RES).toFixed(3)} /></div>

  <p class="status" data-testid="oc-end">The value that starts at 1 ends at <strong>{f3(end)}</strong>. The goal is −1.</p>
  <p class="verdict" data-testid="oc-verdict">{verdict}</p>
</div>

<style>
  .widget-row .btn { min-height: 44px; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .sl { margin-top: 0.4rem; max-width: 30rem; }
  .plot { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.4rem auto 0; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 8px; }
  .ax { stroke: var(--border); stroke-width: 1.5; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .thin { fill: none; stroke: var(--text-muted); stroke-width: 1; opacity: 0.6; }
  .c1 { fill: none; stroke: var(--c-value); stroke-width: 2.6; stroke-linejoin: round; }
  .c2 { fill: none; stroke: var(--c-second); stroke-width: 2.6; stroke-linejoin: round; stroke-dasharray: 7 3; }
  .faint { opacity: 0.3; }
  .tgt1 { fill: none; stroke: var(--c-value); stroke-width: 2; }
  .tgt2 { fill: none; stroke: var(--c-second); stroke-width: 2; }
  .m1 { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .m2 { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1.5; }
  .m0 { fill: var(--text-muted); }
  .legend { list-style: none; margin: 0.3rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.8rem; font-size: 0.78rem; }
  .legend .k { display: inline-block; vertical-align: middle; margin-right: 0.3rem; }
  .legend .k.m1 { width: 0.7rem; height: 0.7rem; background: var(--c-value); border-radius: 50%; }
  .legend .k.m2 { width: 0.65rem; height: 0.65rem; background: var(--c-second); }
  .legend .k.m0 { width: 0.5rem; height: 0.5rem; background: var(--text-muted); border-radius: 50%; }
  .note { margin: 0.3rem 0 0; font-size: 0.82rem; color: var(--text-muted); }
  .status { margin: 0.5rem 0.1rem 0.2rem; font-size: 0.9rem; }
  .verdict { margin: 0.2rem 0.1rem; font-size: 0.86rem; }
</style>
