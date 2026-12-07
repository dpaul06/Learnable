<script lang="ts">
  // P8.4 signature widget: a toy 1-D GAN trained live in the browser. Real data is a mixture of two Gaussians; the generator G
  // (1 -> 12 -> 1) turns a noise number into a sample; the discriminator D (1 -> 12 -> 1) says "real" with a probability.
  // The plot shows the real density, the density of what G makes, D(x), and the optimal D* for the current G. The maths lives in
  // ganToyFns.ts. Playing runs a few training iterations per animation frame; Lite Mode and reduced motion turn autoplay off.
  import { onMount } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { ToyGan, X_LO, X_HI, BATCH, HID, KDE_N } from './ganToyFns';

  const LRS = [0.0002, 0.0005, 0.001, 0.002, 0.003, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2];
  const PRESETS = [
    { id: 'works', name: 'Works', lrD: 0.003, lrG: 0.003, k: 1, seed: 1, note: 'Both learning rates 0.003, one D step per G step.' },
    { id: 'collapse', name: 'Mode collapse', lrD: 0.0005, lrG: 0.01, k: 1, seed: 2, note: 'G learns 20 times faster than D.' },
    { id: 'wild', name: 'Rates too large', lrD: 0.1, lrG: 0.1, k: 1, seed: 6, note: 'Both learning rates 0.1.' },
  ] as const;
  const SPEEDS = [1, 5, 20];
  const MAX_STEPS = 5000;

  let preset = $state<string>('works');
  let lrDi = $state(LRS.indexOf(0.003));
  let lrGi = $state(LRS.indexOf(0.003));
  let k = $state(1);
  let seed = $state(1);
  let speed = $state(5);
  let playing = $state(false);
  let tick = $state(0); // bumped after every change of the model, so the drawing updates
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);

  const gan = new ToyGan({ lrD: 0.003, lrG: 0.003, k: 1, saturating: false, seed: 1 });

  function applySettings() {
    gan.s.lrD = LRS[lrDi];
    gan.s.lrG = LRS[lrGi];
    gan.s.k = k;
  }
  function reset() {
    stop();
    gan.s.seed = seed;
    applySettings();
    gan.reset();
    tick++;
  }
  function choose(p: (typeof PRESETS)[number]) {
    preset = p.id;
    lrDi = LRS.indexOf(p.lrD);
    lrGi = LRS.indexOf(p.lrG);
    k = p.k;
    seed = p.seed;
    reset();
  }
  function advance(n: number) {
    applySettings();
    for (let i = 0; i < n && gan.step < MAX_STEPS; i++) gan.iterate();
    if (gan.step >= MAX_STEPS) stop();
    tick++;
  }
  let raf = 0;
  let jumpRaf = 0;
  function loop() {
    advance(speed);
    if (playing) raf = requestAnimationFrame(loop);
  }
  // "+100 steps" runs in chunks of 25, one chunk per animation frame, so that no single update blocks the page for long
  function jump(n: number) {
    stop();
    let left = n;
    const chunk = () => {
      advance(Math.min(left, 25));
      left -= 25;
      if (left > 0) jumpRaf = requestAnimationFrame(chunk);
    };
    chunk();
  }
  function stop() { playing = false; cancelAnimationFrame(raf); cancelAnimationFrame(jumpRaf); }
  function toggle() {
    if (playing) { stop(); return; }
    if (calm || gan.step >= MAX_STEPS) return;
    playing = true;
    raf = requestAnimationFrame(loop);
  }
  function custom() { preset = ''; }
  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; if (reduced) stop(); };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    applySettings();
    tick++;
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  const view = $derived.by(() => {
    void tick;
    const c = gan.curves();
    const s = gan.samples();
    let v = 0, off = 0, left = 0, mid = 0, inside = 0, sum = 0;
    for (let i = 0; i < s.length; i++) {
      if (s[i] < X_LO || s[i] > X_HI) off++;
      else { inside++; sum += s[i]; if (s[i] < 0) left++; if (Math.abs(s[i]) < 0.75) mid++; }
    }
    // the spread is measured on the samples inside the plot only
    const mi = inside ? sum / inside : 0;
    for (let i = 0; i < s.length; i++) if (s[i] >= X_LO && s[i] <= X_HI) v += (s[i] - mi) ** 2;
    const rug: number[] = [];
    for (let i = 6; i < s.length; i += 12) rug.push(s[i]);
    return { c, rug, sd: Math.sqrt(v / Math.max(1, inside)), off: off / s.length, left: inside ? left / inside : 0, mid: inside ? mid / inside : 0, inside, last: gan.last, means: gan.means(), step: gan.step };
  });

  const status = $derived.by(() => {
    const v = view;
    if (v.step === 0) return 'Step 0: G has random weights, so it makes an arbitrary blob that has nothing to do with the data yet. Press Play, Step or +100 steps.';
    if (v.off > 0.5) return 'Most of what G makes is far outside the plot: D has just won, and G has to find its way back.';
    if (v.sd < 0.3 || v.inside === 0) return `Mode collapse: G puts almost all its samples in one narrow spike (spread ${v.sd.toFixed(2)}, real data about 1.55), so only one peak is covered.`;
    if (v.left < 0.3 || v.left > 0.7) return `G covers the two peaks unevenly: ${Math.round(v.left * 100)}% of its samples are on the left, the real data has 50%.`;
    if (v.mid > 0.15) return `G has both peaks, but ${Math.round(v.mid * 100)}% of its samples are in the gap between them, where real data has about 3%.`;
    return 'G has both peaks, about half on each side. D(x) is close to 0.5 where the two densities agree.';
  });

  // ---------- drawing helpers ----------
  const YMAX = 1.05;
  const line = (xs: Float64Array, ys: Float64Array, s: { sx: (x: number) => number; sy: (y: number) => number }, skipNaN = false) => {
    let d = '', pen = false;
    for (let i = 0; i < xs.length; i++) {
      if (skipNaN && !Number.isFinite(ys[i])) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${s.sx(xs[i]).toFixed(1)} ${s.sy(Math.min(ys[i], YMAX)).toFixed(1)}`;
      pen = true;
    }
    return d;
  };
  const area = (xs: Float64Array, ys: Float64Array, s: { sx: (x: number) => number; sy: (y: number) => number }) =>
    `${line(xs, ys, s)}L${s.sx(xs[xs.length - 1]).toFixed(1)} ${s.sy(0).toFixed(1)}L${s.sx(xs[0]).toFixed(1)} ${s.sy(0).toFixed(1)}Z`;

  // loss chart: the history is thinned to at most about 240 points
  const hist = $derived.by(() => {
    void tick;
    const h = gan.hist;
    const stride = Math.max(1, Math.ceil(h.length / 240));
    const out: { step: number; d: number; g: number }[] = [];
    for (let i = 0; i < h.length; i += stride) out.push({ step: h[i].step, d: h[i].dLoss, g: h[i].gLoss });
    const last = h[h.length - 1];
    if (out[out.length - 1].step !== last.step) out.push({ step: last.step, d: last.dLoss, g: last.gLoss });
    return out;
  });
  const XMAX = $derived(Math.max(100, Math.ceil(view.step / 100) * 100));
  const LYMAX = 4;
  const lpath = (key: 'd' | 'g', s: { sx: (x: number) => number; sy: (y: number) => number }) =>
    hist.slice(1).map((p, i) => `${i === 0 ? 'M' : 'L'}${s.sx(p.step).toFixed(1)} ${s.sy(Math.max(0, Math.min(LYMAX, p[key]))).toFixed(1)}`).join('');
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const f2 = (v: number) => v.toFixed(2);
</script>

<div class="widget gt" data-testid="gt-root" data-step={view.step} data-left={view.left.toFixed(3)} data-sd={view.sd.toFixed(3)} data-mid={view.mid.toFixed(3)}
  data-off={view.off.toFixed(3)} data-dreal={view.means.dReal.toFixed(3)} data-dfake={view.means.dFake.toFixed(3)} data-dloss={view.last.dLoss.toFixed(3)}
  data-gloss={view.last.gLoss.toFixed(3)} data-lrd={LRS[lrDi]} data-lrg={LRS[lrGi]} data-k={k} data-seed={seed} data-preset={preset} data-playing={playing} data-lite={calm}>
  <p class="widget-hint tag">A toy, trained live in your browser: two tiny networks ({HID} hidden units each), {BATCH} samples per step, no data downloaded.</p>
  <div class="widget-row" role="group" aria-label="Presets">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={preset === p.id} aria-pressed={preset === p.id} data-testid={`gt-preset-${p.id}`} onclick={() => choose(p)}>{p.name}</button>
    {/each}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="gt-play" disabled={calm || view.step >= MAX_STEPS} onclick={toggle}>{playing ? 'Pause' : 'Play'}</button>
    <button type="button" class="btn btn-small" data-testid="gt-step" disabled={view.step >= MAX_STEPS} onclick={() => { stop(); advance(1); }}>Step</button>
    <button type="button" class="btn btn-small" data-testid="gt-100" disabled={view.step >= MAX_STEPS} onclick={() => jump(100)}>+100 steps</button>
    <button type="button" class="btn btn-small" data-testid="gt-reset" onclick={reset}>Reset</button>
    <span class="seed">step {view.step}</span>
  </div>
  {#if calm}<p class="widget-hint">Lite Mode or reduced motion is on, so there is no autoplay: use Step and +100 steps.</p>{/if}

  <Plot x={[X_LO, X_HI]} y={[0, YMAX]} aspect={0.66} minHeight={230} pad={{ top: 10, right: 12, bottom: 28, left: 34 }} xLabel="x"
    label={`Real density (blue solid), density of the generated samples (pink dashed) and the discriminator D(x) (green), on one axis from 0 to 1. Step ${view.step}. ${status}`}>
    {#snippet children(s)}
      <path class="a-real" d={area(view.c.x, view.c.real, s)} />
      <path class="a-gen" d={area(view.c.x, view.c.gen, s)} />
      <path class="l-best" d={line(view.c.x, view.c.best, s, true)} />
      <path class="l-real" d={line(view.c.x, view.c.real, s)} />
      <path class="l-gen" d={line(view.c.x, view.c.gen, s)} />
      <path class="l-d" d={line(view.c.x, view.c.d, s)} />
      {#each view.rug as r, i (i)}
        {#if r >= X_LO && r <= X_HI}<line class="rug" x1={s.sx(r)} x2={s.sx(r)} y1={s.sy(0)} y2={s.sy(0) - 9} />{/if}
      {/each}
    {/snippet}
  </Plot>
  <ul class="legend">
    <li><svg width="30" height="12" aria-hidden="true"><line x1="1" x2="29" y1="6" y2="6" class="l-real" /></svg><span>Real</span></li>
    <li><svg width="30" height="12" aria-hidden="true"><line x1="1" x2="29" y1="6" y2="6" class="l-gen" /></svg><span><i>G</i>&rsquo;s samples (48 ticks)</span></li>
    <li><svg width="30" height="12" aria-hidden="true"><line x1="1" x2="29" y1="6" y2="6" class="l-d" /></svg><span><i>D</i>(<i>x</i>)</span></li>
    <li><svg width="30" height="12" aria-hidden="true"><line x1="1" x2="29" y1="6" y2="6" class="l-best" /></svg><span>Best <i>D</i> for this <i>G</i></span></li>
  </ul>
  <p class="widget-hint">One vertical axis, 0 to 1: a probability for D(<i>x</i>), the height for the densities (a taller spike is cut off).</p>

  <Plot x={[0, XMAX]} y={[0, LYMAX]} aspect={0.5} minHeight={170} pad={{ top: 10, right: 12, bottom: 28, left: 34 }} xLabel="step"
    label={`Losses against the training step. Discriminator loss (green solid): ${f2(view.last.dLoss)}. Generator loss (pink dashed): ${f2(view.last.gLoss)}.`}>
    {#snippet children(s)}
      <line class="ref" x1={s.sx(0)} x2={s.sx(XMAX)} y1={s.sy(2 * Math.LN2)} y2={s.sy(2 * Math.LN2)} />
      <path class="l-gen" d={lpath('g', s)} />
      <path class="l-dl" d={lpath('d', s)} />
    {/snippet}
  </Plot>
  <ul class="legend">
    <li><svg width="30" height="12" aria-hidden="true"><line x1="1" x2="29" y1="6" y2="6" class="l-dl" /></svg><span><i>D</i>&rsquo;s loss</span></li>
    <li><svg width="30" height="12" aria-hidden="true"><line x1="1" x2="29" y1="6" y2="6" class="l-gen" /></svg><span><i>G</i>&rsquo;s loss, &minus;log <i>D</i>(<i>G</i>(<i>z</i>))</span></li>
    <li><svg width="30" height="12" aria-hidden="true"><line x1="1" x2="29" y1="6" y2="6" class="ref" /></svg><span>2 ln 2 = 1.386 (<i>D</i> guessing)</span></li>
  </ul>

  <ul class="readouts">
    <li><span>Mean D: on real data</span><b data-testid="gt-dreal">{f2(view.means.dReal)}</b></li>
    <li><span>Mean D: on G&rsquo;s samples</span><b data-testid="gt-dfake">{f2(view.means.dFake)}</b></li>
    <li><span>Spread inside the plot (real: 1.55)</span><b data-testid="gt-sd">{view.off > 0.5 ? 'n/a' : f2(view.sd)}</b></li>
    <li><span>G&rsquo;s samples on the left of 0</span><b data-testid="gt-left">{view.inside ? pct(view.left) : 'none inside'}</b></li>
    <li><span>G&rsquo;s samples outside the plot</span><b data-testid="gt-off">{pct(view.off)}</b></li>
  </ul>
  <p class="status" data-testid="gt-status" aria-live="polite">{status}</p>

  <div class="widget-controls two">
    <Slider label="D learning rate" bind:value={lrDi} min={0} max={LRS.length - 1} step={1} format={(i) => String(LRS[i])} oninput={custom} />
    <Slider label="G learning rate" bind:value={lrGi} min={0} max={LRS.length - 1} step={1} format={(i) => String(LRS[i])} oninput={custom} />
  </div>
  <div class="widget-row" role="group" aria-label="D steps per G step">
    <span class="lab">D steps per G step (k)</span>
    {#each [1, 2, 5] as kk (kk)}
      <button type="button" class="btn btn-small" class:active={k === kk} aria-pressed={k === kk} data-testid={`gt-k-${kk}`} onclick={() => { k = kk; custom(); }}>{kk}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Speed">
    <span class="lab">Speed (steps per frame)</span>
    {#each SPEEDS as sp (sp)}
      <button type="button" class="btn btn-small" class:active={speed === sp} aria-pressed={speed === sp} data-testid={`gt-speed-${sp}`} onclick={() => (speed = sp)}>{sp}</button>
    {/each}
    <button type="button" class="btn btn-small" data-testid="gt-seed" onclick={() => { seed = seed >= 8 ? 1 : seed + 1; custom(); reset(); }}>Seed {seed} (next)</button>
  </div>
  <p class="widget-hint">Real data: two bell curves at &minus;1.5 and 1.5 (standard deviation 0.4). Adam with &beta;<sub>1</sub> = 0.5. The presets are settings that did this on the seeds shown; other seeds behave differently. A slider keeps the run going, Reset restarts with the chosen seed, and the run stops at {MAX_STEPS} steps.</p>
</div>

<style>
  .gt { --cd: var(--c-good); --cg: var(--c-second); }
  .tag { margin-top: 0; }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .seed { font-size: 0.85rem; color: var(--text-muted); align-self: center; font-variant-numeric: tabular-nums; }
  .lab { font-size: 0.88rem; font-weight: 600; align-self: center; }
  .a-real { fill: var(--c-value); opacity: 0.14; }
  .a-gen { fill: var(--c-second); opacity: 0.14; }
  .l-real { stroke: var(--c-value); stroke-width: 2.4; fill: none; }
  .l-gen { stroke: var(--cg); stroke-width: 2.4; stroke-dasharray: 7 4; fill: none; }
  .l-d { stroke: var(--cd); stroke-width: 2.4; stroke-dasharray: 12 3 3 3; fill: none; }
  .l-dl { stroke: var(--cd); stroke-width: 2.4; fill: none; }
  .l-best { stroke: var(--c-neutral); stroke-width: 1.6; stroke-dasharray: 2 3; fill: none; }
  .ref { stroke: var(--c-neutral); stroke-width: 1.4; stroke-dasharray: 2 3; }
  .rug { stroke: var(--cg); stroke-width: 1.5; opacity: 0.9; }
  .legend { list-style: none; margin: 0.3rem 0.25rem 0; padding: 0; display: flex; flex-wrap: wrap; gap: 0.15rem 1rem; font-size: 0.88rem; }
  .legend li { display: flex; align-items: center; gap: 0.4rem; }
  .legend svg { flex: none; }
  .readouts { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts span { min-width: 0; }
  .readouts b { font-variant-numeric: tabular-nums; text-align: right; }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
</style>
