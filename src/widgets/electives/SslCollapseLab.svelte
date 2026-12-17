<script lang="ts">
  // P11.5: 24 items in 2-D, a 2x2 linear encoder trained live in the page with one of four losses. The plot shows where the encoder puts the
  // 24 items; the readout shows the spread of each dimension, their correlation and the effective rank. Maths: sslCollapse.ts.
  import { onDestroy, onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { MODES, MAX_STEP, N, setup, stepW, embed, stats, termsAt, verdict, type Mode, type Mat } from './sslCollapse';

  const SEED = 0;
  const base = setup(SEED);
  const LABEL: Record<Mode, string> = { pull: 'Pull only', nce: '+ negatives (InfoNCE)', var: '+ variance', vicreg: '+ variance + covariance' };
  const LONG: Record<Mode, string> = {
    pull: 'only pulling the two views of each item together',
    nce: 'pulling views together and pushing other items away (InfoNCE, temperature 0.5)',
    var: 'pulling views together plus a variance term',
    vicreg: 'pulling views together plus variance and covariance terms (VICReg)',
  };

  let mode = $state<Mode>('pull');
  let step = $state(0);
  let playing = $state(false);
  let lite = $state(false);
  let announce = $state('');
  let timer: ReturnType<typeof setInterval> | undefined;

  // snapshots of W for every step already computed, per mode
  const cache: Record<Mode, Mat[]> = { pull: [base.W], nce: [base.W], var: [base.W], vicreg: [base.W] };
  function wAt(m: Mode, t: number): Mat {
    const c = cache[m];
    while (c.length <= t) c.push(stepW(m, c[c.length - 1], base.X, SEED, c.length - 1));
    return c[t];
  }

  const W = $derived(wAt(mode, step));
  const Z = $derived(embed(mode, W, base.X));
  const Z0 = $derived(embed(mode, base.W, base.X));
  const st = $derived(stats(Z));
  const terms = $derived(termsAt(mode, W, base.X, SEED, step));
  const vd = $derived(verdict(st, step));
  const bound = $derived(Math.log(N) - terms.nce);

  const R = 2.5;
  // viewBox 320: centre 160, 56 px per unit
  const U = 56;
  const px = (x: number) => 160 + Math.max(-R, Math.min(R, x)) * U;
  const py = (y: number) => 160 - Math.max(-R, Math.min(R, y)) * U;
  const fx = (v: number) => (Math.abs(v) < 0.0005 ? '0.000' : v.toFixed(3));

  const f2 = (v: number) => v.toFixed(2);
  const label = $derived(
    `Embeddings of ${N} items after ${step} training steps with ${LONG[mode]}. Standard deviation of the two dimensions ${f2(st.sd[0])} and ${f2(st.sd[1])}, ` +
      `correlation ${f2(st.corr)}, effective rank ${f2(st.rank)}.`,
  );

  function marker(g: number, s: number): string {
    if (g === 1) return `M${-s} ${-s}H${s}V${s}H${-s}Z`;
    return `M0 ${-s * 1.25}L${s * 1.15} ${s * 0.85}H${-s * 1.15}Z`;
  }

  function stop() {
    playing = false;
    if (timer) clearInterval(timer);
    timer = undefined;
  }
  function play() {
    if (lite) return;
    if (step >= MAX_STEP) step = 0;
    playing = true;
    timer = setInterval(() => {
      if (step >= MAX_STEP) stop();
      else step = Math.min(MAX_STEP, step + 2);
    }, 60);
  }
  const say = () => { announce = `${LABEL[mode]}, step ${step}. ${verdictText(vd)}`; };
  function pick(m: Mode) { stop(); mode = m; say(); }
  function go(t: number) { stop(); step = Math.max(0, Math.min(MAX_STEP, t)); say(); }

  function verdictText(v: typeof vd): string {
    if (v === 'complete') return `Complete collapse: every item is within ${f2(st.maxAbs)} of the same point, so the embedding no longer tells the items apart.`;
    if (v === 'dimensional') return `Dimensional collapse: the points lie on a line (correlation ${f2(st.corr).replace('-', '\u2212')}, effective rank ${f2(st.rank)}). One direction carries all the variation.`;
    if (v === 'spread') return `Spread: both dimensions are used (effective rank ${f2(st.rank)} of a possible 2) and each has a healthy spread.`;
    if (v === 'start') return 'Step 0: the random start of the encoder. Train it to see what this loss does.';
    return 'In between: the embedding is still changing.';
  }

  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true' || matchMedia('(prefers-reduced-motion: reduce)').matches; if (lite) stop(); };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => window.removeEventListener('lml-lite-change', sync);
  });
  onDestroy(() => { if (timer) clearInterval(timer); });
</script>

<div class="widget scl" data-testid="scl-root" data-mode={mode} data-step={step} data-sd1={st.sd[0].toFixed(4)} data-sd2={st.sd[1].toFixed(4)}
  data-corr={st.corr.toFixed(4)} data-rank={st.rank.toFixed(4)} data-loss={terms.total.toFixed(4)} data-inv={terms.inv.toFixed(4)} data-v={terms.v.toFixed(4)}
  data-c={terms.c.toFixed(4)} data-nce={terms.nce.toFixed(4)} data-verdict={vd} role="group" aria-label="Collapse laboratory">
  <div class="modes" role="group" aria-label="Loss">
    {#each MODES as m (m)}
      <button type="button" class="btn btn-small mode" class:active={mode === m} aria-pressed={mode === m} data-testid={`scl-mode-${m}`} onclick={() => pick(m)}>{LABEL[m]}</button>
    {/each}
  </div>

  <svg class="plot" viewBox="0 0 320 320" role="img" aria-label={label} data-testid="scl-plot">
    {#each [-2, -1, 0, 1, 2] as g (g)}
      <line x1={px(g)} y1={py(-R)} x2={px(g)} y2={py(R)} stroke={g === 0 ? 'var(--c-axis)' : 'var(--c-grid)'} stroke-width={g === 0 ? 1.2 : 1} />
      <line x1={px(-R)} y1={py(g)} x2={px(R)} y2={py(g)} stroke={g === 0 ? 'var(--c-axis)' : 'var(--c-grid)'} stroke-width={g === 0 ? 1.2 : 1} />
      {#if g !== 0}
        <text x={px(g)} y={py(0) + 13} text-anchor="middle" class="tick">{g}</text>
        <text x={px(0) - 5} y={py(g) + 4} text-anchor="end" class="tick">{g}</text>
      {/if}
    {/each}
    {#if mode === 'nce'}
      <circle cx={px(0)} cy={py(0)} r={U} fill="none" stroke="var(--c-neutral)" stroke-width="1.2" stroke-dasharray="4 3" />
    {/if}
    {#if step > 0}
      {#each Z0 as p, i (i)}
        <circle cx={px(p[0])} cy={py(p[1])} r="2.2" fill="none" stroke="var(--c-neutral)" stroke-width="1" opacity="0.55" />
      {/each}
    {/if}
    {#each Z as p, i (i)}
      <g transform={`translate(${px(p[0])} ${py(p[1])})`} data-testid={i === 0 ? 'scl-pt0' : undefined}>
        {#if base.group[i] === 0}<circle r="5" class={`mk g${base.group[i]}`} />{:else}<path d={marker(base.group[i], 4.6)} class={`mk g${base.group[i]}`} />{/if}
      </g>
    {/each}
    <text x="314" y={py(0) - 5} text-anchor="end" class="axl">dim 1</text>
    <text x={px(0) + 5} y="12" class="axl">dim 2</text>
  </svg>
  <p class="legend" aria-hidden="true"><span class="lg g0">&#9679; group A</span><span class="lg g1">&#9632; group B</span><span class="lg g2">&#9650; group C</span><span class="lg ghost">&#9675; start (step 0)</span></p>

  <Slider label="Training step" value={step} oninput={(v) => { stop(); step = v; }} min={0} max={MAX_STEP} step={1} digits={0} format={(v) => String(v)} />
  <div class="widget-row ctl">
    <button type="button" class="btn btn-small" data-testid="scl-plus10" onclick={() => go(step + 10)}>+ 10 steps</button>
    <button type="button" class="btn btn-small" data-testid="scl-end" onclick={() => go(MAX_STEP)}>Train to step {MAX_STEP}</button>
    {#if !lite}
      <button type="button" class="btn btn-small" data-testid="scl-play" onclick={() => (playing ? stop() : play())}>{playing ? 'Pause' : 'Play'}</button>
    {/if}
    <button type="button" class="btn btn-small" data-testid="scl-reset" onclick={() => go(0)}>Back to step 0</button>
  </div>

  <p class="sr" aria-live="polite" data-testid="scl-live">{announce}</p>
  <div class="stats" data-testid="scl-readout">
    <div class="stat"><span class="sl">Step</span><b data-testid="scl-step">{step}</b></div>
    <div class="stat"><span class="sl">Spread of dimension 1 (std)</span><b data-testid="scl-sd1">{fx(st.sd[0])}</b></div>
    <div class="stat"><span class="sl">Spread of dimension 2 (std)</span><b data-testid="scl-sd2">{fx(st.sd[1])}</b></div>
    <div class="stat"><span class="sl">Correlation of the two dimensions</span><b data-testid="scl-corr">{st.corr.toFixed(2).replace('-', '\u2212')}</b></div>
    <div class="stat"><span class="sl">Effective rank (1 to 2)</span><b data-testid="scl-rank">{st.rank.toFixed(2)}</b></div>
    <div class="stat"><span class="sl">Loss on the next batch</span><b data-testid="scl-loss">{terms.total.toFixed(3)}</b></div>
  </div>
  {#if mode === 'var' || mode === 'vicreg'}
    <p class="terms" data-testid="scl-terms">Loss terms: invariance <b>{terms.inv.toFixed(3)}</b>, variance <b>{terms.v.toFixed(3)}</b>{#if mode === 'vicreg'}, covariance <b>{terms.c.toFixed(3)}</b>{:else}, covariance not used{/if}.</p>
  {:else if mode === 'nce'}
    <p class="terms" data-testid="scl-bound">With {N} items per batch, ln {N} = {Math.log(N).toFixed(3)}, so ln {N} &minus; loss = <b>{bound.toFixed(3)}</b> nats: the loss certifies at least that much information shared by the two views (a lower bound that can never exceed ln {N}).</p>
  {/if}
  <p class="verdict" class:warn={vd === 'complete' || vd === 'dimensional'} class:good={vd === 'spread'} data-testid="scl-verdict">{verdictText(vd)}</p>
  <p class="widget-hint">Toy set-up: 24 points in 2-D; the two views of a point add noise of std 0.2 (dimension 1) and 0.6 (dimension 2). The encoder is one 2&times;2 matrix, trained by gradient descent with fresh noise at every step. InfoNCE compares directions, so its points sit on the dashed unit circle.</p>
</div>

<style>
  .scl { --g0: #1f6fd1; --g1: #c2307a; --g2: #7a4fd1; }
  :global([data-theme='dark']) .scl { --g0: #5aa2ff; --g1: #f06fae; --g2: #b393ff; }
  .modes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.4rem; }
  .mode { min-height: 44px; white-space: normal; line-height: 1.2; }
  .modes .active { border-color: var(--accent); background: var(--accent-soft); }
  .plot { width: 100%; max-width: 360px; height: auto; display: block; margin: 0.4rem auto 0; }
  .tick { font-size: 10px; fill: var(--text-muted); }
  .axl { font-size: 11px; fill: var(--text-muted); font-style: italic; }
  .mk { stroke: var(--bg-elev); stroke-width: 1; }
  .mk.g0 { fill: var(--g0); } .mk.g1 { fill: var(--g1); } .mk.g2 { fill: var(--g2); }
  .legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 0.2rem 0.8rem; margin: 0.1rem 0 0.4rem; font-size: 0.8rem; }
  .lg.g0 { color: var(--g0); } .lg.g1 { color: var(--g1); } .lg.g2 { color: var(--g2); } .lg.ghost { color: var(--text-muted); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .ctl { margin: 0.3rem 0; }
  .stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 0.4rem; margin: 0.4rem 0; }
  .stat { border: 1px solid var(--c-grid); border-radius: 8px; padding: 0.3rem 0.5rem; display: grid; gap: 1px; background: var(--bg-elev); }
  .sl { font-size: 0.76rem; color: var(--text-muted); }
  .stat b { font-size: 1.2rem; font-variant-numeric: tabular-nums; color: var(--c-value); }
  .terms { margin: 0.3rem 0; font-size: 0.88rem; }
  .verdict { margin: 0; padding: 0.35rem 0.6rem; border-radius: 6px; border-left: 4px solid var(--c-neutral); font-size: 0.9rem; }
  .verdict.good { border-color: var(--c-good); background: color-mix(in srgb, var(--c-good) 10%, var(--bg-elev)); }
  .verdict.warn { border-color: var(--c-bad); background: color-mix(in srgb, var(--c-bad) 10%, var(--bg-elev)); }
  :global(html[data-lite='true']) .scl * { transition: none; animation: none; }
</style>
