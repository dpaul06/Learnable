<script lang="ts">
  // P3.C2 signature widget: expectation-maximization for a Gaussian mixture on made-up 2-D points, one half-step at a time.
  // The E-step colours every point by its responsibilities; the M-step moves each component's ellipses (1σ solid, 2σ dashed).
  // Lite Mode (or reduced motion) hides Play: use the step buttons or "Jump to convergence", which change the picture at once.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { PRESETS, MAX_K, MAX_ITER, TOL, SIDE, REG, initParams, eStep, mStep, logLik, fit, ellipse, type Params } from './gmmEmFns.ts';

  const NAMES = ['blue circle', 'pink square', 'amber triangle', 'teal diamond', 'violet hexagon'];
  const GLYPH = ['●', '■', '▲', '◆', '⬢'];

  let presetId = $state('round');
  let k = $state(3);
  let seed = $state(1);
  let params = $state<Params>(initParams(PRESETS[0].pts, 3, 1));
  let resp = $state<Float64Array | null>(null);
  let phase = $state<'init' | 'e' | 'm'>('init');
  let iter = $state(0);
  let history = $state<number[]>([logLik(PRESETS[0].pts, params)]);
  let converged = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  let playing = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;
  let cw = $state(340);

  const preset = $derived(PRESETS.find((p) => p.id === presetId) ?? PRESETS[0]);
  const pts = $derived(preset.pts);
  const animOK = $derived(!lite && !reduced);
  const llNow = $derived(history[history.length - 1]);
  const gain = $derived(history.length > 1 ? history[history.length - 1] - history[history.length - 2] : null);

  function stop() { clearInterval(timer); timer = undefined; playing = false; }
  function reset(newSeed = seed) {
    stop();
    seed = newSeed;
    params = initParams(pts, k, seed);
    resp = null; phase = 'init'; iter = 0; converged = false;
    history = [logLik(pts, params)];
  }
  function choosePreset(id: string) {
    const p = PRESETS.find((q) => q.id === id) ?? PRESETS[0];
    presetId = id; k = p.k; seed = 1;
    params = initParams(p.pts, k, 1);
    stop(); resp = null; phase = 'init'; iter = 0; converged = false;
    history = [logLik(p.pts, params)];
  }
  function setK(v: number) { k = Math.round(v); reset(seed); }
  function doE() {
    if (phase === 'e') return;
    resp = eStep(pts, params).resp;
    phase = 'e';
  }
  function doM() {
    if (phase !== 'e' || !resp) return;
    params = mStep(pts, resp, k, params);
    const nl = logLik(pts, params);
    const prev = history[history.length - 1];
    history = [...history, nl];
    iter += 1; phase = 'm';
    if (nl - prev < TOL || iter >= MAX_ITER) { converged = true; stop(); }
  }
  function stepE() { stop(); doE(); }
  function stepM() { stop(); doM(); }
  function play() {
    if (!animOK) return;
    if (playing) { stop(); return; }
    if (converged) return;
    playing = true;
    timer = setInterval(() => { if (converged) { stop(); return; } if (phase === 'e') doM(); else doE(); }, 550);
  }
  function jump() {
    stop();
    const f = fit(pts, initParams(pts, k, seed));
    params = f.th;
    history = f.history;
    iter = f.history.length - 1;
    resp = eStep(pts, params).resp;
    phase = 'e';
    converged = true;
  }
  onMount(() => {
    const readLite = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    readLite();
    reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.addEventListener('lml-lite-change', readLite);
    return () => { window.removeEventListener('lml-lite-change', readLite); clearInterval(timer); };
  });

  // ---- geometry
  const S = $derived(Math.max(260, Math.min(cw, 480)));
  const px = (x: number) => (x / SIDE) * S;
  const py = (y: number) => S - (y / SIDE) * S;
  const sc = $derived(S / SIDE);
  const best = (i: number) => {
    if (!resp) return -1;
    let b = 0;
    for (let j = 1; j < k; j++) if (resp[i * k + j] > resp[i * k + b]) b = j;
    return b;
  };
  const ells = $derived(params.cov.map((c) => ({ e1: ellipse(c, 1), e2: ellipse(c, 2) })));
  const hexPts = (x: number, y: number, r: number) => Array.from({ length: 6 }, (_, i) => `${(x + r * Math.cos(Math.PI / 6 + (i * Math.PI) / 3)).toFixed(1)},${(y + r * Math.sin(Math.PI / 6 + (i * Math.PI) / 3)).toFixed(1)}`).join(' ');

  const nk = $derived(params.pi.map((p) => p * pts.length));
  const collapsed = $derived(params.cov.some((c, j) => ellipse(c, 1).l2 < 3 * REG && params.pi[j] > 1e-6));

  // ---- log-likelihood chart
  const ch = 120, cl = 54, cr = 10, ct = 10, cb = 26;
  const cwid = $derived(Math.max(240, Math.min(cw, 480)));
  const xmax = $derived(Math.max(10, history.length - 1));
  const ymin = $derived(Math.min(...history));
  const ymax = $derived(Math.max(...history));
  const yspan = $derived(Math.max(ymax - ymin, 1e-6));
  const lx = (t: number) => cl + (t / xmax) * (cwid - cl - cr);
  const ly = (v: number) => ct + (1 - (v - ymin) / yspan) * (ch - ct - cb);
  const llLine = $derived(history.map((v, t) => `${lx(t).toFixed(1)},${ly(v).toFixed(1)}`).join(' '));
  const f1 = (v: number) => v.toFixed(2).replace('-', '−');

  const limitHit = $derived(converged && gain !== null && gain >= TOL);
  const stopMsg = $derived(limitHit ? `Stopped at the limit of ${MAX_ITER} iterations: the log-likelihood was still creeping up (the last change was ${gain !== null ? gain.toExponential(1) : ''}).` : `Converged after ${iter} iterations: another iteration changes the log-likelihood by less than ${TOL.toExponential(0)}.`);
  const status = $derived.by(() => {
    if (phase === 'init') return `Starting guess (start ${seed}): ${k} circles on ${k} data points, equal weights. Press E-step: every point gets a responsibility for each component.`;
    if (phase === 'e' && iter === 0) return 'E-step done: each point is coloured by the component that has the largest responsibility, and is paler where the responsibility is shared. Press M-step: each component refits using these responsibilities as weights.';
    if (phase === 'e') return converged ? stopMsg : 'E-step done with the new parameters. Press M-step to refit again.';
    if (converged) return stopMsg;
    return 'M-step done: the ellipses moved and the log-likelihood rose or stayed the same (the variance floor can cause a change of about 1e-6 downwards near the end). The point colours are still the old responsibilities until the next E-step.';
  });
  const dataStr = $derived(JSON.stringify({ pi: params.pi.map((v) => +v.toFixed(6)), mu: params.mu.map((m) => m.map((v) => +v.toFixed(6))), cov: params.cov.map((c) => c.map((v) => +v.toFixed(6))) }));
  const respStr = $derived(resp ? JSON.stringify(Array.from(resp.slice(0, 3 * k)).map((v) => +v.toFixed(6))) : '[]');
</script>

<div class="widget gm" data-testid="gm-widget" data-iter={iter} data-phase={phase} data-ll={llNow.toFixed(6)} data-k={k} data-seed={seed} data-preset={presetId} data-params={dataStr} data-resp={respStr} data-converged={converged} data-lite={lite} data-playing={playing}>
  <div class="widget-row" role="radiogroup" aria-label="Data set">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" role="radio" aria-checked={presetId === p.id} class:active={presetId === p.id} data-testid={`gm-preset-${p.id}`} onclick={() => choosePreset(p.id)}>{p.name}</button>
    {/each}
  </div>
  <Slider label="Number of components k" value={k} min={1} max={MAX_K} step={1} digits={0} oninput={setK} />

  <div class="plane" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${S} ${S}`} width={S} height={S} role="img" data-testid="gm-plane"
      aria-label={`${pts.length} points and ${k} Gaussian components. Iteration ${iter}, log-likelihood ${f1(llNow)}.`}>
      <rect class="frame" x="0.5" y="0.5" width={S - 1} height={S - 1} />
      {#each pts as p, i (i)}
        {@const b = best(i)}
        {@const op = b < 0 ? 0.8 : 0.28 + 0.72 * (resp ? resp[i * k + b] : 1)}
        {#if b < 0}<circle class="pt n" cx={px(p[0])} cy={py(p[1])} r="3.6" />
        {:else if b === 0}<circle class="pt c0" style:opacity={op} cx={px(p[0])} cy={py(p[1])} r="3.8" />
        {:else if b === 1}<rect class="pt c1" style:opacity={op} x={px(p[0]) - 3.4} y={py(p[1]) - 3.4} width="6.8" height="6.8" />
        {:else if b === 2}<path class="pt c2" style:opacity={op} d={`M${px(p[0])} ${py(p[1]) - 4.6}L${px(p[0]) + 4.2} ${py(p[1]) + 3.2}L${px(p[0]) - 4.2} ${py(p[1]) + 3.2}Z`} />
        {:else if b === 3}<path class="pt c3" style:opacity={op} d={`M${px(p[0])} ${py(p[1]) - 4.6}L${px(p[0]) + 4.2} ${py(p[1])}L${px(p[0])} ${py(p[1]) + 4.6}L${px(p[0]) - 4.2} ${py(p[1])}Z`} />
        {:else}<polygon class="pt c4" style:opacity={op} points={hexPts(px(p[0]), py(p[1]), 4.4)} />{/if}
      {/each}
      {#each params.mu as m, j (j)}
        {@const e1 = ells[j].e1}
        {@const e2 = ells[j].e2}
        {@const ang = (-e1.angle * 180) / Math.PI}
        <g class={`ell c${j}`} data-testid={`gm-ell-${j}`}>
          <ellipse class="e2" cx={px(m[0])} cy={py(m[1])} rx={e2.a * sc} ry={e2.b * sc} transform={`rotate(${ang.toFixed(2)} ${px(m[0]).toFixed(2)} ${py(m[1]).toFixed(2)})`} />
          <ellipse class="e1" cx={px(m[0])} cy={py(m[1])} rx={e1.a * sc} ry={e1.b * sc} transform={`rotate(${ang.toFixed(2)} ${px(m[0]).toFixed(2)} ${py(m[1]).toFixed(2)})`} />
          <circle class="ctr" cx={px(m[0])} cy={py(m[1])} r="6" />
          <text class="ctxt" x={px(m[0])} y={py(m[1]) + 3.6} text-anchor="middle">{j + 1}</text>
        </g>
      {/each}
    </svg>
  </div>

  <div class="legend" aria-label="Components">
    {#each params.pi as p, j (j)}
      <span class={`chip c${j}`} data-testid={`gm-chip-${j}`}><span class="g" aria-hidden="true">{GLYPH[j]}</span> {j + 1} <span class="sr">({NAMES[j]})</span>: π = {p.toFixed(2)}, μ = ({params.mu[j][0].toFixed(1)}, {params.mu[j][1].toFixed(1)})</span>
    {/each}
  </div>

  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="gm-e" disabled={phase === 'e'} onclick={stepE}>E-step</button>
    <button type="button" class="btn btn-small" data-testid="gm-m" disabled={phase !== 'e'} onclick={stepM}>M-step</button>
    {#if animOK}<button type="button" class="btn btn-small" data-testid="gm-play" aria-pressed={playing} disabled={converged} onclick={play}>{playing ? 'Pause' : 'Play'}</button>{/if}
    <button type="button" class="btn btn-small" data-testid="gm-jump" onclick={jump}>Jump to convergence</button>
    <button type="button" class="btn btn-small" data-testid="gm-reset" onclick={() => reset(seed)}>Reset</button>
    <button type="button" class="btn btn-small" data-testid="gm-new" onclick={() => reset(seed + 1)}>New start</button>
  </div>

  <div class="readouts two">
    <div>iteration: <b data-testid="gm-iter">{iter}</b></div>
    <div>start: <b data-testid="gm-seed">{seed}</b></div>
    <div class="full c-value">log-likelihood: <b data-testid="gm-ll">{f1(llNow)}</b>{#if gain !== null}&nbsp;<span class="dim" data-testid="gm-gain">(change {Math.abs(gain) < 0.005 ? 'about 0' : (gain >= 0 ? '+' : '−') + Math.abs(gain).toFixed(2)})</span>{/if}</div>
  </div>

  <svg class="llchart" viewBox={`0 0 ${cwid} ${ch}`} width={cwid} height={ch} role="img" aria-label={`Log-likelihood after each iteration, from ${f1(history[0])} to ${f1(llNow)}.`} data-testid="gm-chart">
    <line class="ax" x1={cl} y1={ct} x2={cl} y2={ch - cb} />
    <line class="ax" x1={cl} y1={ch - cb} x2={cwid - cr} y2={ch - cb} />
    <polyline class="llline" points={llLine} />
    <circle class="lldot" cx={lx(history.length - 1)} cy={ly(llNow)} r="4" />
    <text class="tick" x={cl - 5} y={ct + 4} text-anchor="end">{f1(ymax)}</text>
    {#if history.length > 1}<text class="tick" x={cl - 5} y={ch - cb} text-anchor="end">{f1(ymin)}</text>{/if}
    <text class="tick" x={cl} y={ch - 9} text-anchor="middle">0</text>
    <text class="tick" x={cwid - cr} y={ch - 9} text-anchor="end">{xmax} iterations</text>
  </svg>

  <p class="status" class:warn={collapsed} data-testid="gm-status" aria-live="polite">{status}</p>
  {#if collapsed}<p class="status warn" data-testid="gm-collapse">A component has shrunk onto a few points: its narrow axis is almost down to the variance floor of {REG}. This is the singularity from the likelihood: the floor stops the likelihood from growing without limit.</p>{/if}
  <p class="widget-hint">{preset.note} Points are drawn in the colour and shape of their most responsible component, and paler when the responsibility is shared. Solid ellipse: one standard deviation (about 39% of a component’s points). Dashed: two (about 86%). “New start” picks different starting centres: some starts end in a worse solution, which the log-likelihood shows.</p>
  {#if !animOK}<p class="widget-hint" data-testid="gm-lite-note">Lite Mode or reduced motion is on, so there is no Play button: use the step buttons or “Jump to convergence”.</p>{/if}
</div>

<style>
  .gm { --g0: var(--c-value); --g1: var(--c-second); --g2: #9a6b00; --g3: #0f8b8d; --g4: #7a4fc4; }
  :global([data-theme='dark']) .gm { --g2: #e8c547; --g3: #3cc8c8; --g4: #b497ff; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-small[disabled] { opacity: 0.5; cursor: not-allowed; }
  .plane { width: 100%; display: flex; justify-content: center; margin-top: 0.6rem; }
  svg { display: block; max-width: 100%; height: auto; }
  .frame { fill: none; stroke: var(--c-axis); stroke-width: 1; }
  .pt.n { fill: var(--c-neutral); opacity: 0.8; }
  .pt.c0 { fill: var(--g0); } .pt.c1 { fill: var(--g1); } .pt.c2 { fill: var(--g2); } .pt.c3 { fill: var(--g3); } .pt.c4 { fill: var(--g4); }
  .ell.c0 { --g: var(--g0); } .ell.c1 { --g: var(--g1); } .ell.c2 { --g: var(--g2); } .ell.c3 { --g: var(--g3); } .ell.c4 { --g: var(--g4); }
  .ell .e1 { fill: none; stroke: var(--g); stroke-width: 2.4; }
  .ell .e2 { fill: none; stroke: var(--g); stroke-width: 1.6; stroke-dasharray: 5 4; }
  .ell .ctr { fill: var(--bg-elev); stroke: var(--g); stroke-width: 2; }
  .ell .ctxt { fill: var(--text); font-size: 9px; font-weight: 700; pointer-events: none; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.35rem 0.9rem; margin-top: 0.5rem; font-size: 0.82rem; }
  .chip { display: inline-flex; gap: 0.25rem; align-items: baseline; font-variant-numeric: tabular-nums; }
  .chip.c0 { color: var(--g0); } .chip.c1 { color: var(--g1); } .chip.c2 { color: var(--g2); } .chip.c3 { color: var(--g3); } .chip.c4 { color: var(--g4); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .dim { color: var(--text-muted); font-size: 0.85rem; }
  .llchart { margin: 0.5rem auto 0; }
  .llchart .ax { stroke: var(--c-axis); stroke-width: 1; }
  .llchart .llline { fill: none; stroke: var(--c-value); stroke-width: 2; stroke-linejoin: round; }
  .llchart .lldot { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .llchart .tick { fill: var(--text-muted); font-size: 11px; }
</style>
