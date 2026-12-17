<script lang="ts">
  // P11.7: eight phones, each holding its own examples, fit a straight line together without sharing the examples.
  // Each round every phone runs E local gradient steps from the global line and sends back only its change (w, b);
  // the server averages the changes (FedAvg, weighted by data size), or, with DP on, clips each change to norm C,
  // adds Gaussian noise of standard deviation z*C to the sum and divides by 8. The maths is in fedCore.ts.
  import { onMount, untrack } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { K, ROUNDS, SIZES, X, Y, SEEDS, CENTRAL, DELTA, partition, run, epsilon, mse, norm2, type Mode, type Theta } from './fedCore';

  const E_CHOICES = [1, 5, 20, 100];
  let mode = $state<Mode>('iid');
  let E = $state(5);
  let dp = $state(false);
  let C = $state(1);
  let z = $state(1);
  let seed = $state(0);
  let t = $state(0);
  let sel = $state(5);
  let playing = $state(false);
  let lite = $state(false);
  let timer = 0;
  let raf = 0;
  let resetBtn: HTMLButtonElement | null = $state(null);

  const dpArg = $derived(dp ? { C, z } : null);
  const full = $derived(run(mode, E, ROUNDS, dpArg, seed));
  const other = $derived(run(mode === 'iid' ? 'non' : 'iid', E, ROUNDS, dpArg, seed));
  const part = $derived(partition(mode));
  const th = $derived(full.theta[t]);
  const prev = $derived(full.theta[Math.max(0, t - 1)]);
  const locals = $derived(t > 0 ? full.deltas[t - 1].map((d): Theta => [prev[0] + d[0], prev[1] + d[1]]) : []);
  const eps = $derived(epsilon(z, t));
  const f2 = (v: number) => fmt(v, 2);
  const f3 = (v: number) => fmt(v, 3);

  let shown = $state<Theta>([0, 0]);
  $effect(() => {
    const target = th;
    const from = untrack(() => shown);
    cancelAnimationFrame(raf);
    if (lite || (from[0] === target[0] && from[1] === target[1])) { shown = target; return; }
    const t0 = performance.now();
    const tick = (now: number) => {
      const u = Math.min(1, (now - t0) / 450);
      shown = [from[0] + (target[0] - from[0]) * u, from[1] + (target[1] - from[1]) * u];
      if (u < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });

  function setT(n: number) { t = n; }
  function reset() { playing = false; t = 0; }
  function step(n = 1) {
    const to = Math.min(ROUNDS, t + n);
    t = to;
    if (to >= ROUNDS) { playing = false; queueMicrotask(() => resetBtn?.focus()); }
  }
  function pick(fn: () => void) { fn(); playing = false; t = 0; }
  $effect(() => {
    if (!playing) { clearInterval(timer); return; }
    timer = window.setInterval(() => { if (t >= ROUNDS) { playing = false; } else step(1); }, 800);
    return () => clearInterval(timer);
  });
  onMount(() => {
    const sync = () => {
      lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (lite) playing = false;
    };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => { window.removeEventListener('lml-lite-change', sync); cancelAnimationFrame(raf); clearInterval(timer); };
  });

  // ---- data plot ----
  const PW = 326, PH = 196, L = 30, R = 8, T0 = 8, B = 26;
  const px = (x: number) => L + ((x + 2) / 4) * (PW - L - R);
  const py = (y: number) => PH - B - ((y + 4) / 8) * (PH - B - T0);
  function seg(w: number, b: number) {
    // keep the true slope inside the box: shorten the x range where the line leaves the box
    let x0 = -2, x1 = 2;
    if (Math.abs(w) > 1e-9) {
      const a = (-4 - b) / w, c = (4 - b) / w;
      x0 = Math.max(x0, Math.min(a, c)); x1 = Math.min(x1, Math.max(a, c));
    } else if (b < -4 || b > 4) { x0 = 0; x1 = 0; }
    if (x1 < x0) { x0 = 0; x1 = 0; }
    return { x1: px(x0), y1: py(w * x0 + b), x2: px(x1), y2: py(w * x1 + b) };
  }

  // ---- distance chart (log scale) ----
  const CW = 326, CH = 110, CL = 38, CR = 10, CT = 8, CB = 28;
  const LO = Math.log10(0.003), HI = Math.log10(3);
  const cx = (r: number) => CL + ((CW - CL - CR) * r) / ROUNDS;
  const cy = (d: number) => CH - CB - ((CH - CT - CB) * (Math.log10(Math.max(d, 0.003)) - LO)) / (HI - LO);
  const path = (d: number[], upto: number) => d.slice(0, upto + 1).map((v, r) => `${cx(r).toFixed(1)},${cy(v).toFixed(1)}`).join(' ');

  const deltasNow = $derived(t > 0 ? full.deltas[t - 1] : null);
  const scaleNow = $derived(t > 0 ? full.scale[t - 1] : null);
  const test = $derived(mse(th));
  const dist = $derived(full.dist[t]);
  const epsText = $derived(!dp ? 'none (no noise)' : z <= 0 ? 'no guarantee (z = 0 only clips)' : t === 0 ? 'ε = 0 so far' : `ε ≈ ${fmt(eps, 1)} at δ = 10⁻⁵ (zCDP bound)${eps > 20 ? '; essentially no protection' : ''}`);
</script>

<div class="widget fp" data-testid="fp-root" data-mode={mode} data-e={E} data-dp={dp} data-c={C} data-z={z} data-seed={seed} data-t={t}
  data-w={th[0]} data-b={th[1]} data-dist={dist} data-mse={test} data-eps={dp && z > 0 ? eps : ''} data-playing={playing} data-lite={lite}>
  <div class="widget-row" role="group" aria-label="How the examples are split over the phones">
    <button type="button" class="btn" class:active={mode === 'iid'} aria-pressed={mode === 'iid'} data-testid="fp-iid" onclick={() => pick(() => (mode = 'iid'))}>IID split</button>
    <button type="button" class="btn" class:active={mode === 'non'} aria-pressed={mode === 'non'} data-testid="fp-non" onclick={() => pick(() => (mode = 'non'))}>Non-IID split</button>
  </div>

  <div class="widget-row" role="group" aria-label="Local steps per round">
    <span class="lbl">Steps E</span>
    {#each E_CHOICES as e (e)}
      <button type="button" class="btn" class:active={E === e} aria-pressed={E === e} data-testid={`fp-e-${e}`} onclick={() => pick(() => (E = e))}>{e}</button>
    {/each}
  </div>

  <div class="widget-row" role="group" aria-label="Aggregation rule">
    <button type="button" class="btn" class:active={!dp} aria-pressed={!dp} data-testid="fp-plain" onclick={() => pick(() => (dp = false))}>Plain FedAvg</button>
    <button type="button" class="btn" class:active={dp} aria-pressed={dp} data-testid="fp-dp" onclick={() => pick(() => (dp = true))}>Clip and noise (DP)</button>
  </div>
  {#if dp}
    <div class="sl">
      <Slider label="Clip norm C" bind:value={C} min={0.25} max={2} step={0.25} digits={2} oninput={() => { playing = false; t = 0; }} />
      <Slider label="Noise multiplier z" bind:value={z} min={0} max={4} step={0.5} digits={1} oninput={() => { playing = false; t = 0; }} />
      <div class="widget-row">
        <button type="button" class="btn" data-testid="fp-seed" onclick={() => pick(() => (seed = (seed + 1) % SEEDS))}>New noise draw</button>
        <span class="lbl" data-testid="fp-seed-label">draw {seed + 1} of {SEEDS}</span>
      </div>
    </div>
  {/if}

  <div class="widget-row">
    <button type="button" class="btn btn-primary" data-testid="fp-step" disabled={t >= ROUNDS} onclick={() => step(1)}>Step ▶ one round</button>
    <button type="button" class="btn" data-testid="fp-ten" disabled={t >= ROUNDS} onclick={() => step(10)}>+10 rounds</button>
    {#if !lite}
      <button type="button" class="btn" data-testid="fp-play" disabled={t >= ROUNDS && !playing} aria-pressed={playing} onclick={() => (playing = !playing)}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
    <button type="button" class="btn" data-testid="fp-reset" bind:this={resetBtn} onclick={reset}>Reset</button>
  </div>
  {#if lite}<p class="note" data-testid="fp-lite">Lite Mode: nothing moves by itself. Press Step to run one round.</p>{/if}

  <svg class="plot" viewBox={`0 0 ${PW} ${PH}`} role="img" data-testid="fp-plot"
    aria-label={`Scatter plot of 160 examples with the global line y = ${f2(th[0])} x + ${f2(th[1])} after ${t} rounds, and the centralised line y = ${f2(CENTRAL[0])} x + ${f2(CENTRAL[1])}.`}>
    <line class="ax" x1={L} y1={py(0)} x2={PW - R} y2={py(0)} />
    <line class="ax" x1={px(0)} y1={T0} x2={px(0)} y2={PH - B} />
    <rect class="frame" x={L} y={T0} width={PW - L - R} height={PH - B - T0} />
    {#each [-2, 0, 2] as v (v)}<text class="tk" x={px(v)} y={PH - B + 12} text-anchor="middle">{v < 0 ? '−' + -v : v}</text>{/each}
    {#each [-4, 0, 4] as v (v)}<text class="tk" x={L - 4} y={py(v) + 3} text-anchor="end">{v < 0 ? '−' + -v : v}</text>{/each}
    <text class="tk" x={(L + PW - R) / 2} y={PH - 2} text-anchor="middle">x</text>
    <text class="tk" x="6" y={T0 + 8}>y</text>
    {#each X as xv, i (i)}
      {#if !part[sel].includes(i)}<circle class="pt" cx={px(xv)} cy={py(Y[i])} r="2.2" />{/if}
    {/each}
    {#each part[sel] as i (i)}
      <rect class="mine" x={px(X[i]) - 3} y={py(Y[i]) - 3} width="6" height="6" />
    {/each}
    <line class="cen" {...seg(CENTRAL[0], CENTRAL[1])} />
    {#if t > 0}
      <line class="old" {...seg(prev[0], prev[1])} />
      {#each locals as lw, k (k)}
        <line class="loc" class:selected={k === sel} {...seg(lw[0], lw[1])} />
      {/each}
    {/if}
    <line class="glob" {...seg(shown[0], shown[1])} />
  </svg>
  <ul class="legend" aria-label="Legend">
    <li><span class="sw glob"></span>global line</li>
    <li><span class="sw old"></span>start of round</li>
    <li><span class="sw loc"></span>phones, {E} step{E === 1 ? '' : 's'}</li>
    <li><span class="sw cen"></span>one-server line</li>
    <li class="wide"><span class="sq"></span>squares: phone {sel + 1}’s examples; dots: the others</li>
  </ul>

  <p class="status" data-testid="fp-status" aria-live="polite">
    Round {t} of {ROUNDS}. Line y = {f2(th[0])} x {th[1] < 0 ? '−' : '+'} {f2(Math.abs(th[1]))}. Test error {f3(test)} (one-server line: {f3(mse(CENTRAL))}). Distance {f3(dist)}. Privacy: {epsText}.
  </p>

  <svg class="chart" viewBox={`0 0 ${CW} ${CH}`} role="img" data-testid="fp-chart"
    aria-label={`Distance of the global parameters from the one-server solution on a log scale: ${f3(full.dist[0])} at round 0, ${f3(dist)} at round ${t}. The dashed curve is the same run with the ${mode === 'iid' ? 'non-IID' : 'IID'} split.`}>
    <line class="ax" x1={CL} y1={CH - CB} x2={CW - CR} y2={CH - CB} />
    <line class="ax" x1={CL} y1={CT} x2={CL} y2={CH - CB} />
    {#each [0.01, 0.1, 1] as v (v)}
      <line class="grid" x1={CL} y1={cy(v)} x2={CW - CR} y2={cy(v)} />
      <text class="tk" x={CL - 4} y={cy(v) + 3} text-anchor="end">{v}</text>
    {/each}
    {#each [0, 10, 20, 30] as r (r)}<text class="tk" x={cx(r)} y={CH - CB + 12} text-anchor="middle">{r}</text>{/each}
    <text class="tk" x={(CL + CW - CR) / 2} y={CH - 2} text-anchor="middle">round</text>
    <polyline class="oth" points={path(other.dist, t)} />
    <polyline class="cur" points={path(full.dist, t)} />
    <circle class="dot" cx={cx(t)} cy={cy(dist)} r="4.5" />
  </svg>
  <p class="cap">Distance of the global (w, b) from the one-server solution (log scale). Dashed: the {mode === 'iid' ? 'non-IID' : 'IID'} split.</p>

  <div class="widget-controls">
    <Slider label="Phone shown" bind:value={sel} min={0} max={K - 1} step={1} digits={0} format={(v) => String(v + 1)} />
  </div>
  <table class="tb" data-testid="fp-table" aria-label="Update of each phone in the last round">
    <thead><tr><th>Phone</th><th>Examples</th><th>Size of update</th><th>{dp ? 'Kept after clip' : 'Weight'}</th></tr></thead>
    <tbody>
      {#each SIZES as n, k (k)}
        <tr class:cur={k === sel} data-testid={`fp-row-${k}`}>
          <td>{k + 1}</td><td>{n}</td>
          <td>{deltasNow ? f3(norm2(deltasNow[k])) : '—'}</td>
          <td>{dp ? (scaleNow ? `${Math.round(scaleNow[k] * 100)}%` : '—') : `${Math.round((n / 160) * 1000) / 10}%`}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p class="cap" data-testid="fp-note">{dp ? `Update sent = the change (w, b) clipped to size at most ${f2(C)}. The server adds ${f2(z * C)} × a standard normal number to each coordinate of the sum, then divides by ${K}.` : 'The server averages the changes, each phone weighted by its share of the 160 examples.'}</p>
</div>

<style>
  .fp .btn { min-height: 44px; min-width: 44px; padding: 0.3rem 0.7rem; font-size: 0.9rem; }
  .fp .active { border-color: var(--accent); background: var(--accent-soft); }
  .fp .btn-primary { background: var(--accent); color: var(--bg); }
  .lbl { font-size: 0.88rem; font-weight: 600; }
  .note { margin: 0.3rem 0.1rem 0; font-size: 0.84rem; color: var(--text-muted); }
  .cap { margin: 0.15rem 0.1rem 0.3rem; font-size: 0.8rem; color: var(--text-muted); }
  .sl { display: grid; gap: 0.4rem; margin-top: 0.5rem; max-width: 30rem; }
  .plot, .chart { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.5rem auto 0; }
  .frame { fill: none; stroke: var(--border); }
  .ax { stroke: var(--border); stroke-width: 1.2; }
  .grid { stroke: var(--border); stroke-width: 1; stroke-dasharray: 2 3; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .pt { fill: var(--c-neutral); opacity: 0.6; }
  .mine { fill: var(--c-second); }
  .cen { stroke: var(--text-muted); stroke-width: 2; stroke-dasharray: 6 4; }
  .old { stroke: var(--c-value); stroke-width: 1.6; stroke-dasharray: 2 3; opacity: 0.8; }
  .loc { stroke: var(--c-second); stroke-width: 1; opacity: 0.45; }
  .loc.selected { stroke-width: 2.4; opacity: 1; }
  .glob { stroke: var(--c-value); stroke-width: 3.4; stroke-linecap: round; }
  .legend { list-style: none; margin: 0.3rem 0.1rem; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 0.1rem 0.5rem; font-size: 0.78rem; }
  .legend .wide { grid-column: 1 / -1; }
  .sw { display: inline-block; width: 1.2rem; height: 0; border-top: 3px solid; margin-right: 0.3rem; vertical-align: middle; }
  .sw.glob { border-color: var(--c-value); border-top-width: 4px; }
  .sw.old { border-color: var(--c-value); border-top-style: dotted; }
  .sw.loc { border-color: var(--c-second); border-top-width: 2px; }
  .sw.cen { border-color: var(--text-muted); border-top-style: dashed; }
  .sq { display: inline-block; width: 0.55rem; height: 0.55rem; background: var(--c-second); margin: 0 0.95rem 0 0.5rem; vertical-align: middle; }
  .status { margin: 0.5rem 0.1rem 0.2rem; font-size: 0.88rem; font-weight: 600; }
  .oth { fill: none; stroke: var(--text-muted); stroke-width: 1.6; stroke-dasharray: 4 3; }
  .cur { fill: none; stroke: var(--c-value); stroke-width: 2.6; stroke-linejoin: round; }
  .dot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; }
  .tb { width: 100%; border-collapse: collapse; font-size: 0.8rem; font-variant-numeric: tabular-nums; margin-top: 0.3rem; }
  .tb th, .tb td { text-align: left; padding: 0.06rem 0.3rem; border-bottom: 1px solid var(--border); }
  .tb tr.cur td { font-weight: 700; background: var(--accent-soft); }
  :global(html[data-lite='true']) .fp * { transition: none; animation: none; }
</style>
