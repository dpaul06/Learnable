<script lang="ts">
  // P11.9: continuous flow of data. Sixteen points in the plane are carried by a hand-set vector field f(h, t).
  // Grey: the ODE solution (a fine RK4 solve). Blue: a network of n steps (Euler = a residual net, or RK4 = four
  // evaluations of f per step). The maths is in odeFlow.ts (the spec compares it with a NumPy reference).
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { START, NS, RES, field, path, refAt, refPath, endErrors, meanOf, maxOf, layerAt, layerJ, nfe, type Method, type Vec } from './odeFlow';

  const N = START.length;
  const S = 320, HALF = 2.4, PX = S / (2 * HALF);
  const sx = (x: number) => S / 2 + x * PX;
  const sy = (y: number) => S / 2 - y * PX;
  const pts = (a: Vec[]) => a.map((v) => `${sx(v[0]).toFixed(1)},${sy(v[1]).toFixed(1)}`).join(' ');

  let ni = $state(2); // index into NS
  let method = $state<Method>('euler');
  let j = $state(0); // time slider position, t = j / RES
  let sel = $state(5);
  let showField = $state(true);
  let playing = $state(false);
  let lite = $state(false);
  let nodeEls: (SVGGElement | null)[] = $state(Array(N).fill(null));
  let timer: ReturnType<typeof setInterval> | undefined;

  const n = $derived(NS[ni]);
  const t = $derived(j / RES);
  const k = $derived(layerAt(j, n));
  const paths = $derived(START.map((p) => path(p, n, method)));
  const refs = START.map((_, i) => refPath(i));
  const errs = $derived(NS.map((m) => endErrors(m, method)));
  const errNow = $derived(errs[ni]);
  const here = $derived(paths.map((p) => p[k]));
  const there = $derived(START.map((_, i) => refAt(i, j)));
  const dNow = $derived(meanOf(here.map((h, i) => Math.hypot(h[0] - there[i][0], h[1] - there[i][1]))));
  const arrows = $derived.by(() => {
    const out: { x1: number; y1: number; x2: number; y2: number }[] = [];
    for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) {
      const gx = a * 0.7, gy = b * 0.7;
      const f = field([gx, gy], t);
      const len = Math.hypot(f[0], f[1]);
      if (len < 1e-9) continue;
      const s = Math.min(len, 2.5) * 0.12 / len;
      out.push({ x1: sx(gx), y1: sy(gy), x2: sx(gx + f[0] * s), y2: sy(gy + f[1] * s) });
    }
    return out;
  });

  const f3 = (x: number) => (Math.abs(x) < 0.0005 ? 0 : x).toFixed(3).replace('-', '\u2212');
  const f2 = (x: number) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('-', '\u2212');
  const fv = (v: Vec) => `(${f2(v[0])}, ${f2(v[1])})`;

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
    }, 70);
  }
  function stepNext() { stop(); j = Math.min(RES, layerJ(k + 1, n)); }
  function stepBack() {
    stop();
    const kk = layerJ(k, n) === j ? k - 1 : k; // from inside a layer go to its start
    j = Math.max(0, layerJ(kk, n));
  }
  function reset() { stop(); j = 0; }
  function move(d: number) {
    sel = (sel + d + N) % N;
    queueMicrotask(() => nodeEls[sel]?.focus());
  }
  function onkey(e: KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
  }
  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches; if (lite) stop(); };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => { stop(); window.removeEventListener('lml-lite-change', sync); };
  });
</script>

<div class="widget of" data-testid="of-root" data-n={n} data-method={method} data-j={j} data-sel={sel} data-err={errNow ? meanOf(errNow).toFixed(6) : ''}
  data-lite={lite} data-playing={playing} data-dnow={dNow.toFixed(6)}>
  <div class="widget-row" role="group" aria-label="What each step does">
    <button type="button" class="btn btn-small" class:active={method === 'euler'} aria-pressed={method === 'euler'} data-testid="of-euler" onclick={() => (method = 'euler')}>Euler: a residual net</button>
    <button type="button" class="btn btn-small" class:active={method === 'rk4'} aria-pressed={method === 'rk4'} data-testid="of-rk4" onclick={() => (method = 'rk4')}>RK4: four evaluations</button>
    <button type="button" class="btn btn-small" class:active={showField} aria-pressed={showField} data-testid="of-field" onclick={() => (showField = !showField)}>Field arrows</button>
  </div>
  <div class="sl"><Slider label="Steps n" bind:value={ni} min={0} max={NS.length - 1} step={1} digits={0} format={(v) => String(NS[v])} /></div>

  <svg class="plane" viewBox={`0 0 ${S} ${S}`} role="group" aria-label="The plane with sixteen points. Arrow keys move the selected point.">
    <defs>
      <marker id="of-head" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0 L6 3 L0 6 z" class="head" /></marker>
    </defs>
    <circle class="unit" cx={sx(0)} cy={sy(0)} r={PX} />
    {#if showField}
      {#each arrows as a, i (i)}
        <line class="arrow" x1={a.x1} y1={a.y1} x2={a.x2} y2={a.y2} marker-end="url(#of-head)" />
      {/each}
    {/if}
    {#each refs as r, i (i)}
      <polyline class="ode" class:sel={i === sel} points={pts(r)} />
    {/each}
    {#each paths as p, i (i)}
      <polyline class="net" class:sel={i === sel} points={pts(p.slice(0, k + 1))} />
      {#if n <= 8}
        {#each p.slice(0, k + 1) as v, q (q)}
          <circle class="vtx" cx={sx(v[0])} cy={sy(v[1])} r="2.2" />
        {/each}
      {/if}
    {/each}
    {#each START as _, i (i)}
      <circle class="oden" cx={sx(there[i][0])} cy={sy(there[i][1])} r="5.5" />
      <circle class="neti" cx={sx(here[i][0])} cy={sy(here[i][1])} r="3.6" />
    {/each}
    {#each START as p, i (i)}
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <g bind:this={nodeEls[i]} class="start" class:sel={i === sel} role="button" tabindex={i === sel ? 0 : -1} aria-pressed={i === sel}
        aria-label={`Point ${i + 1} of 16, starts at ${fv(p)}. Now: ODE ${fv(there[i])}, network ${fv(here[i])}.`}
        data-testid={`of-pt-${i}`} onclick={() => (sel = i)} onkeydown={onkey} onfocus={() => (sel = i)}>
        <circle class="hit" cx={sx(p[0])} cy={sy(p[1])} r="14" />
        <rect class="sq" x={sx(p[0]) - 3} y={sy(p[1]) - 3} width="6" height="6" />
        {#if i === sel}<circle class="ring" cx={sx(p[0])} cy={sy(p[1])} r="9" />{/if}
      </g>
    {/each}
  </svg>
  <ul class="legend" aria-label="Legend">
    <li><span class="k sq"></span>start (tap one to select it)</li>
    <li><span class="k ode"></span>ODE solution and its position (ring)</li>
    <li><span class="k net"></span>network of {n} step{n === 1 ? '' : 's'} (dot)</li>
  </ul>

  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="of-back" disabled={j === 0} onclick={stepBack}>◀ Back</button>
    <button type="button" class="btn btn-small btn-primary" data-testid="of-step" disabled={j >= RES} onclick={stepNext}>Step ▶</button>
    <button type="button" class="btn btn-small" data-testid="of-play" disabled={lite} onclick={play}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="of-reset" onclick={reset}>Reset</button>
  </div>
  {#if lite}<p class="note" data-testid="of-lite">Lite Mode: Play is off. Use Step and the time slider.</p>{/if}
  <div class="sl"><Slider label="Time t" bind:value={j} min={0} max={RES} step={1} digits={0} format={(v) => (v / RES).toFixed(3)} /></div>
  <p class="status" data-testid="of-status" aria-live="polite">
    t = {(t).toFixed(3)}: the network has done {k} of {n} step{n === 1 ? '' : 's'}. Mean distance to the ODE now: {f3(dNow)}.
  </p>

  <div class="panel" data-testid="of-panel">
    <p class="ph">Point {sel + 1}, starting at {fv(START[sel])}</p>
    <table class="tb">
      <tbody>
        <tr data-testid="of-row-end"><td>ODE at t = 1</td><td>{fv(refAt(sel, RES))}</td></tr>
        <tr data-testid="of-row-netend"><td>network at t = 1</td><td>{fv(paths[sel][n])}</td></tr>
        <tr class="tot" data-testid="of-row-dist"><td>distance at t = 1</td><td>{f3(errNow[sel])}</td></tr>
      </tbody>
    </table>
  </div>

  <table class="tb conv" aria-label="Error at t = 1 for each number of steps" data-testid="of-conv">
    <thead><tr><th>steps n</th><th>f calls</th><th>mean dist. at t = 1</th><th>largest</th></tr></thead>
    <tbody>
      {#each NS as m, q (m)}
        <tr class:cur={q === ni} data-testid={`of-conv-${m}`}>
          <td>{m}</td><td>{nfe(m, method)}</td><td>{f3(meanOf(errs[q]))}</td><td>{f3(maxOf(errs[q]))}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="scale">Distance at t = 1 between the network and the ODE solution, averaged over the 16 points ({method === 'euler' ? 'Euler' : 'RK4'} steps). “f calls” counts evaluations of the field.</p>
</div>

<style>
  .widget-row .btn { min-height: 44px; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .sl { margin-top: 0.4rem; max-width: 30rem; }
  .plane { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.4rem auto 0; touch-action: manipulation; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 8px; }
  .unit { fill: none; stroke: var(--border); stroke-width: 1; stroke-dasharray: 3 4; }
  .arrow { stroke: var(--text-muted); stroke-width: 1.1; opacity: 0.55; }
  .head { fill: var(--text-muted); }
  .ode { fill: none; stroke: var(--text-muted); stroke-width: 1.3; opacity: 0.75; }
  .ode.sel { stroke-width: 2.6; opacity: 1; }
  .net { fill: none; stroke: var(--c-value); stroke-width: 1.4; stroke-linejoin: round; }
  .net.sel { stroke-width: 2.8; }
  .vtx { fill: var(--c-value); }
  .oden { fill: none; stroke: var(--text); stroke-width: 1.8; }
  .neti { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; }
  .start { cursor: pointer; outline: none; }
  .hit { fill: transparent; }
  .sq { fill: var(--text); }
  .ring { fill: none; stroke: var(--accent); stroke-width: 2.5; }
  .start:focus-visible .ring, .start:focus-visible .hit { stroke: var(--accent); stroke-width: 2.5; }
  .legend { list-style: none; margin: 0.3rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.1rem 0.8rem; font-size: 0.78rem; }
  .legend .k { display: inline-block; vertical-align: middle; margin-right: 0.3rem; }
  .legend .k.sq { width: 0.55rem; height: 0.55rem; background: var(--text); }
  .legend .k.ode { width: 0.8rem; height: 0.8rem; border: 2px solid var(--text); border-radius: 50%; }
  .legend .k.net { width: 0.65rem; height: 0.65rem; background: var(--c-value); border-radius: 50%; }
  .note { margin: 0.3rem 0 0; font-size: 0.82rem; color: var(--text-muted); }
  .status { margin: 0.4rem 0.1rem 0.2rem; font-size: 0.9rem; font-weight: 600; }
  .panel { margin-top: 0.4rem; padding: 0.4rem 0.5rem; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 8px; }
  .ph { margin: 0 0 0.3rem; font-size: 0.85rem; font-weight: 600; }
  .tb { width: 100%; border-collapse: collapse; font-size: 0.8rem; font-variant-numeric: tabular-nums; }
  .tb th, .tb td { text-align: left; padding: 0.15rem 0.3rem; border-bottom: 1px solid var(--border); }
  .tb .tot td { font-weight: 700; color: var(--c-value); border-bottom: none; }
  .conv { margin-top: 0.6rem; }
  .conv th { font-size: 0.72rem; }
  .conv tr.cur td { font-weight: 700; background: var(--accent-soft); }
  .scale { margin: 0.2rem 0.1rem; font-size: 0.8rem; color: var(--text-muted); }
</style>
