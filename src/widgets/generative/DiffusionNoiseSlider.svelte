<script lang="ts">
  // P8.7 signature widget. One slider t from 0 (clean) to T = 100 (pure noise) with two modes.
  //  "Add noise":    x_t = sqrt(abar_t) x0 + sqrt(1 - abar_t) eps for a held-out 8x8 digit and a fixed noise draw (seeded).
  //  "Remove noise": a small network trained for this lesson (diffusionFns.ts) turns pure noise into a digit, step by step;
  //                  the slider scrubs the finished chain, Play/Step/Reset move along it.
  import Plot from '../kit/Plot.svelte';
  import { onMount } from 'svelte';
  import { mulberry32 } from '../probability/dice';
  import {
    T, ABAR, SIGNAL, NOISE, SNR, noised, gaussians, runNoise, sample, toPixels, PIX, indicesOf, corr,
  } from './diffusionFns';

  const idx8 = Array.from({ length: 8 }, (_, i) => i);
  const digitsList = Array.from({ length: 10 }, (_, i) => i);
  const STRIP = [0, 10, 25, 50, 75, 100];

  let mode = $state<'add' | 'remove'>('add');
  let t = $state(40);
  let digit = $state(3), ex = $state(0);
  let seedA = $state(1);
  let seedR = $state(1);
  let playing = $state(false);
  let lite = $state(false);
  let gallery = $state<number[][]>([]);
  let making = $state(false);
  let timer: ReturnType<typeof setInterval> | undefined;

  const list = $derived(indicesOf(digit));
  const x0 = $derived(toPixels(PIX[list[ex % list.length]]));
  const eps = $derived(gaussians(mulberry32(seedA * 104729 + 5), 64));
  const traj = $derived.by(() => {
    if (mode !== 'remove') return null;
    const n = runNoise(seedR);
    return sample(n.xT, n.zs);
  });

  const imgNow = $derived<ArrayLike<number>>(mode === 'add' ? noised(x0, eps, t) : traj!.xs[T - t]);
  const guessNow = $derived<ArrayLike<number> | null>(mode === 'remove' ? (t >= 1 ? traj!.x0s[T - t] : traj!.xs[T]) : null);
  const strip = $derived(STRIP.map((u) => (mode === 'add' ? noised(x0, eps, u) : traj!.xs[T - u])));
  const stripGuess = $derived(mode === 'remove' ? STRIP.map((u) => (u >= 1 ? traj!.x0s[T - u] : traj!.xs[T])) : []);
  const c = $derived(mode === 'add' ? corr(imgNow, x0) : null);

  const shade = (v: number) => Math.max(0, Math.min(1, (v + 1) / 2));
  const f3 = (v: number) => v.toFixed(3);
  const snrText = (v: number) => (!isFinite(v) ? 'no noise' : v < 0.001 ? 'under 0.001' : v >= 100 ? v.toFixed(0) : v >= 1 ? v.toFixed(1) : v.toFixed(3));

  function setMode(m: 'add' | 'remove') {
    stop(); mode = m; t = m === 'remove' ? T : 40;
  }
  function stop() { playing = false; if (timer) { clearInterval(timer); timer = undefined; } }
  function stepDown() { if (t > 0) t -= 1; }
  function play() {
    if (playing) { stop(); return; }
    if (t <= 0) t = T;
    playing = true;
    timer = setInterval(() => { if (t > 0) t -= 1; if (t <= 0) stop(); }, 90);
  }
  function reset() { stop(); t = T; }
  function newNoise() { stop(); if (mode === 'add') seedA += 1; else { seedR += 1; t = T; } }
  async function makeGallery() {
    making = true; stop(); gallery = [];
    for (let s = 1; s <= 8; s++) {
      await new Promise((r) => setTimeout(r, 0));
      const n = runNoise(1000 + s);
      gallery = [...gallery, Array.from(sample(n.xT, n.zs).xs[T])];
    }
    making = false;
  }
  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => { stop(); window.removeEventListener('lml-lite-change', sync); };
  });
</script>

{#snippet img(p: ArrayLike<number>, cls = '')}
  <svg viewBox="0 0 8 8" class={`pic ${cls}`} aria-hidden="true">
    {#each idx8 as rr (rr)}{#each idx8 as cc (cc)}
      <rect x={cc} y={rr} width="1.02" height="1.02" class="px" style={`--a:${shade(p[rr * 8 + cc])}`} />
    {/each}{/each}
  </svg>
{/snippet}

<div class="widget dns" data-testid="dns-root" data-mode={mode} data-t={t} data-seed-a={seedA} data-seed-r={seedR} data-lite={lite}
  data-snr={isFinite(SNR(t)) ? SNR(t).toFixed(4) : 'inf'} data-signal={SIGNAL(t).toFixed(4)} data-noise={NOISE(t).toFixed(4)}
  data-corr={c === null ? '' : c.toFixed(4)} data-sum={Array.from(imgNow).reduce((s, v) => s + v, 0).toFixed(4)}
  role="group" aria-label="Noising and denoising a digit">
  <div class="modes" role="group" aria-label="Direction">
    <button type="button" class="btn btn-small" aria-pressed={mode === 'add'} data-testid="dns-mode-add" onclick={() => setMode('add')}>Add noise to a digit</button>
    <button type="button" class="btn btn-small" aria-pressed={mode === 'remove'} data-testid="dns-mode-remove" onclick={() => setMode('remove')}>Remove noise (generate)</button>
  </div>

  {#if mode === 'add'}
    <div class="pick">
      <label>Digit <select data-testid="dns-digit" value={digit} onchange={(e) => { digit = +e.currentTarget.value; ex = 0; }}>{#each digitsList as d (d)}<option value={d}>{d}</option>{/each}</select></label>
      <button type="button" class="btn btn-small" data-testid="dns-next" onclick={() => (ex += 1)}>Another example</button>
      <button type="button" class="btn btn-small" data-testid="dns-newnoise" onclick={newNoise}>New noise (seed {seedA})</button>
    </div>
  {:else}
    <div class="pick">
      <button type="button" class="btn btn-small" data-testid="dns-newnoise" onclick={newNoise}>New noise (seed {seedR})</button>
      {#if !lite}<button type="button" class="btn btn-small" data-testid="dns-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>{/if}
      <button type="button" class="btn btn-small" data-testid="dns-step" onclick={() => { stop(); stepDown(); }}>Step</button>
      <button type="button" class="btn btn-small" data-testid="dns-reset" onclick={reset}>Reset</button>
    </div>
  {/if}

  <div class="tsl">
    <label for="dns-t"><span>{mode === 'add' ? 'Noise step t (0 = clean, 100 = pure noise)' : 'Step t of the chain (100 = pure noise, 0 = done)'}</span><output for="dns-t" data-testid="dns-t-out">{t}</output></label>
    <input id="dns-t" type="range" min="0" max={T} step="1" value={t} oninput={(e) => { stop(); t = +e.currentTarget.value; }} aria-valuetext={`t = ${t} of ${T}`} data-testid="dns-t" />
  </div>

  <div class="trio">
    {#if mode === 'add'}
      <figure><div class="orig">{@render img(x0)}</div><figcaption>clean digit {digit}</figcaption></figure>
      <figure class="big"><div>{@render img(imgNow, 'bigpic')}</div><figcaption>x at t = {t}</figcaption></figure>
    {:else}
      <figure class="big"><div>{@render img(imgNow, 'bigpic')}</div><figcaption>x at t = {t}</figcaption></figure>
      <figure class="big"><div>{@render img(guessNow ?? imgNow, 'bigpic')}</div><figcaption>network&rsquo;s guess of the clean digit</figcaption></figure>
    {/if}
  </div>

  <p class="readout" role="status" data-testid="dns-readout">
    Signal share <b>{f3(SIGNAL(t))}</b>, noise share <b>{f3(NOISE(t))}</b>, signal-to-noise ratio <b>{snrText(SNR(t))}</b>.
    {#if mode === 'add'}Correlation of this picture with the clean digit: <b>{c!.toFixed(2)}</b>.
    {:else if t === 0}Finished: 100 denoising steps turned noise into this picture.
    {:else if t === T}Pure noise. Press Play or Step, or drag the slider left.
    {:else}{T - t} of {T} denoising steps done.{/if}
  </p>

  <Plot x={[0, T]} y={[0, 1.05]} aspect={0.42} minHeight={140} maxHeight={200} pad={{ top: 8, right: 12, bottom: 30, left: 34 }} xLabel="step t"
    label={`Signal share (solid) and noise share (dashed) against the step t. At t = ${t} the signal share is ${f3(SIGNAL(t))} and the noise share is ${f3(NOISE(t))}.`}>
    {#snippet children(s)}
      <polyline class="sig" points={ABAR.map((a, i) => `${s.sx(i)},${s.sy(Math.sqrt(a))}`).join(' ')} />
      <polyline class="noi" points={ABAR.map((a, i) => `${s.sx(i)},${s.sy(Math.sqrt(1 - a))}`).join(' ')} />
      <line x1={s.sx(t)} x2={s.sx(t)} y1={s.sy(0)} y2={s.sy(1.05)} class="mark" />
      <circle cx={s.sx(t)} cy={s.sy(SIGNAL(t))} r="5" class="dot sigd" />
      <rect x={s.sx(t) - 4.5} y={s.sy(NOISE(t)) - 4.5} width="9" height="9" class="dot noid" />
    {/snippet}
  </Plot>
  <p class="widget-hint"><span class="key sigk"></span> signal share (solid, circle) <span class="key noik"></span> noise share (dashed, square)</p>

  <div class="rows" role="group" aria-label="Pictures at six values of t">
    <div class="rowlab">{mode === 'add' ? 'x at t =' : 'x at t ='}</div>
    <div class="strip">
      {#each strip as p, i (i)}<figure><div class="mini">{@render img(p)}</div><figcaption>{STRIP[i]}</figcaption></figure>{/each}
    </div>
    {#if mode === 'remove'}
      <div class="rowlab">Network&rsquo;s guess of the clean digit at that step</div>
      <div class="strip">
        {#each stripGuess as p, i (i)}<figure><div class="mini">{@render img(p)}</div><figcaption>{STRIP[i]}</figcaption></figure>{/each}
      </div>
    {/if}
  </div>

  {#if mode === 'remove'}
    <div class="smprow">
      <button type="button" class="btn btn-small" data-testid="dns-gallery-btn" disabled={making} onclick={makeGallery}>{making ? 'Sampling…' : 'Make 8 samples (seeds 1001 to 1008)'}</button>
    </div>
    {#if gallery.length}
      <div class="samples" data-testid="dns-gallery" aria-label="Eight generated digits from seeds 1001 to 1008, not picked">
        {#each gallery as p, i (i)}<div class="mini">{@render img(p)}</div>{/each}
      </div>
      <p class="widget-hint">The first eight seeds in order, none left out: this is what the model typically makes.</p>
    {/if}
  {/if}
  <p class="widget-hint">Pictures show pixel values from −1 (the background colour) to 1 (the text colour); values beyond that range are clipped for display. Network: 64 pixels and the step in, 64 noise values out, 65,152 numbers, trained on 1437 digits; it runs in your browser.</p>
</div>

<style>
  .dns { max-width: 480px; margin-left: auto; margin-right: auto; }
  .modes { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.5rem; }
  .pick { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.5rem; margin: 0.35rem 0; }
  .pick label { font-size: 0.9rem; display: inline-flex; align-items: center; gap: 0.3rem; }
  .pick select { font: inherit; min-height: 36px; padding: 0 0.4rem; border: 1px solid var(--border, #888); border-radius: 6px; background: var(--bg-elev); color: var(--text); }
  .tsl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .tsl output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .tsl input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  figure { margin: 0; text-align: center; font-size: 0.75rem; color: var(--text-muted); line-height: 1.2; }
  .trio { display: flex; justify-content: center; align-items: flex-end; gap: 0.8rem; margin: 0.5rem 0; }
  .trio figure { flex: 0 1 80px; min-width: 0; }
  .trio figure.big { flex: 0 1 150px; }
  .orig { aspect-ratio: 1; display: flex; align-items: center; justify-content: center; }
  .pic { display: block; width: 100%; height: auto; border: 1px solid color-mix(in srgb, var(--text-muted) 60%, transparent); }
  .px { fill: color-mix(in srgb, var(--text) calc(var(--a) * 100%), var(--bg-elev)); }
  .readout { font-size: 0.9rem; margin: 0.4rem 0; }
  .sig { fill: none; stroke: var(--c-value); stroke-width: 2.4; }
  .noi { fill: none; stroke: var(--c-second); stroke-width: 2.4; stroke-dasharray: 6 4; }
  .mark { stroke: var(--text-muted); stroke-width: 1.2; stroke-dasharray: 2 3; }
  .dot { stroke: var(--bg-elev); stroke-width: 1.5; }
  .sigd { fill: var(--c-value); }
  .noid { fill: var(--c-second); }
  .key { display: inline-block; width: 1.6rem; height: 0; border-top: 3px solid; vertical-align: middle; margin: 0 0.2rem 0 0.4rem; }
  .sigk { border-color: var(--c-value); }
  .noik { border-color: var(--c-second); border-top-style: dashed; }
  .rowlab { font-size: 0.8rem; color: var(--text-muted); margin: 0.4rem 0 0.15rem; }
  .strip { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; }
  .samples { display: grid; grid-template-columns: repeat(8, 1fr); gap: 3px; margin: 0.4rem 0; }
  .smprow { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-top: 0.6rem; }
  :global(html[data-lite='true']) .dns * { transition: none; animation: none; }
</style>
