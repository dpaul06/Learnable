<script lang="ts">
  // P8.11 signature widget: the full latent-diffusion pipeline, stage by stage, with a tiny model trained for the lesson.
  // Stage 1 is the P8.3 VAE (2-D latent, 8x8 digits). Stage 2 is a class-conditional noise-predicting network trained on
  // the 2-D codes (latentDiffusionFns.ts). The "prompt" is a digit; the text encoder of Stable Diffusion is replaced by a
  // learned 8-number embedding of the digit. Every stage shows its tensor shape for Stable Diffusion v1 (model card and
  // config of CompVis/stable-diffusion) and for this toy. Guidance on = two network passes per step (scale 3).
  import Plot from '../kit/Plot.svelte';
  import { onMount } from 'svelte';
  import { T, NCLS, MU, LABELS, decode, sample, runNoise, frameInfo, N_FRAMES, type Vec } from './latentDiffusionFns';

  const GUIDE = 3;
  const idx8 = Array.from({ length: 8 }, (_, i) => i);
  const digitsList = Array.from({ length: NCLS }, (_, i) => i);

  let prompt = $state(7);
  let guided = $state(true);
  let seed = $state(1);
  let frame = $state(0);
  let playing = $state(false);
  let lite = $state(false);
  let gallery = $state<number[][]>([]);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const traj = $derived.by(() => {
    const n = runNoise(seed);
    return sample(n.zT, n.draws, prompt, guided ? GUIDE : 1);
  });
  const info = $derived(frameInfo(frame));
  const zIdx = $derived(frame <= 0 ? -1 : Math.min(Math.max(frame - 1, 0), T));
  const zNow = $derived<Vec | null>(zIdx < 0 ? null : traj.zs[zIdx]);
  const stepNow = $derived(frame >= 2 ? traj.steps[Math.min(frame - 2, T - 1)] : null);
  const imgZ = $derived(zNow ? decode(zNow) : null);
  const imgGuess = $derived(frame >= T + 2 ? decode(traj.zs[T]) : stepNow ? decode(stepNow.z0) : null);
  const passes = $derived(info.done * traj.passesPerStep);
  const path = $derived(zIdx < 0 ? [] : traj.zs.slice(0, zIdx + 1));

  const phase = $derived(frame === 0 ? 'text' : frame === 1 ? 'noise' : frame <= T + 1 ? 'loop' : 'decode');
  const stageOf = (n: number) => {
    const active = (phase === 'text' && n <= 2) || (phase === 'noise' && n === 3) || (phase === 'loop' && (n === 4 || n === 5)) || (phase === 'decode' && n === 6);
    const doneNow = phase === 'noise' ? n <= 2 : phase === 'loop' ? n <= 3 : phase === 'decode' ? n <= 5 : false;
    return { active, done: doneNow && !active };
  };

  /** Subscripts in plain strings: z_T, z_(t−1), ε_θ become real subscripts (authored strings only). */
  const m = (str: string) => str.replace(/_\(([^)]*)\)/g, '<sub>$1</sub>').replace(/_([A-Za-zθ0-9])/g, '<sub>$1</sub>');
  const shade = (v: number) => Math.max(0, Math.min(1, v));
  const f2 = (v: number) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
  const pair = (z: Vec) => `(${f2(z[0])}, ${f2(z[1])})`;

  function stop() { playing = false; if (timer) { clearTimeout(timer); timer = undefined; } }
  function step(d: number) { stop(); frame = Math.max(0, Math.min(N_FRAMES - 1, frame + d)); }
  function reset() { stop(); frame = 0; }
  function tick() {
    if (!playing) return;
    if (frame < N_FRAMES - 1) frame += 1;
    if (frame >= N_FRAMES - 1) { stop(); return; }
    timer = setTimeout(tick, frame < 2 ? 600 : 100);
  }
  function play() {
    if (playing) { stop(); return; }
    if (frame >= N_FRAMES - 1) frame = 0;
    playing = true;
    timer = setTimeout(tick, 400);
  }
  function pick(d: number) { stop(); prompt = d; frame = 0; gallery = []; }
  function toggleGuide() { stop(); guided = !guided; frame = 0; gallery = []; }
  function newNoise() { stop(); seed += 1; frame = 0; }
  function makeGallery() {
    stop();
    gallery = Array.from({ length: 8 }, (_, i) => {
      const n = runNoise(1000 + i + 1);
      return Array.from(decode(sample(n.zT, n.draws, prompt, guided ? GUIDE : 1).zs[T]));
    });
  }
  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => { stop(); window.removeEventListener('lml-lite-change', sync); };
  });

  const stages = $derived([
    { n: 1, name: 'Tokenizer', sd: '77 token ids', toy: '1 id (the digit)', desc: 'Cuts the prompt into numbered pieces.' },
    { n: 2, name: 'Text encoder τ(y)', sd: '77 × 768', toy: '8 numbers', desc: 'Frozen CLIP text half in SD v1; runs once. The toy: a table.' },
    { n: 3, name: 'Start noise z_T', sd: '4 × 64 × 64 = 16,384', toy: '2 numbers', desc: 'A draw of N(0, I) with the latent’s shape.' },
    { n: 4, name: 'U-Net ε_θ(z_t, t, τ(y))', sd: '4×64×64 in and out', toy: '2 in, 2 out', desc: 'Guesses the noise; the prompt enters here.' },
    { n: 5, name: 'Sampler update', sd: 'z_t to z_(t−1), same shape', toy: 'same', desc: 'Removes part of the noise, adds a fresh bit.' },
    { n: 6, name: 'Decoder D(z_0)', sd: '3 × 512 × 512 = 786,432', toy: '1 × 8 × 8 = 64', desc: 'One pass at the end: latent to picture.' },
  ]);

  const status = $derived(
    phase === 'text' ? `Prompt: digit ${prompt}. The tokenizer and the text encoder run once.`
    : phase === 'noise' ? `Start: z_T at ${pair(traj.zs[0])}, a draw of pure noise.`
    : phase === 'loop' ? `Denoising step ${info.done} of ${T} (t from ${info.t + 1} to ${info.t}). U-Net passes so far: ${passes}. Latent now at ${pair(zNow!)}.`
    : `Decoder: z_0 at ${pair(traj.zs[T])} becomes the 8 × 8 picture. ${T * traj.passesPerStep} U-Net passes in all.`,
  );
</script>

{#snippet img(p: ArrayLike<number> | null, cls = '')}
  <svg viewBox="0 0 8 8" class={`pic ${cls}`} aria-hidden="true">
    {#if p}{#each idx8 as rr (rr)}{#each idx8 as cc (cc)}
      <rect x={cc} y={rr} width="1.02" height="1.02" class="px" style={`--a:${shade(p[rr * 8 + cc])}`} />
    {/each}{/each}{/if}
  </svg>
{/snippet}

<div class="widget ldp" data-testid="ldp-root" data-frame={frame} data-t={info.t} data-done={info.done} data-passes={passes} data-prompt={prompt}
  data-guided={guided} data-seed={seed} data-lite={lite} data-phase={phase}
  data-z={zNow ? JSON.stringify(zNow.map((v) => Math.round(v * 1e6) / 1e6)) : ''} data-sum={imgZ ? Array.from(imgZ).reduce((s, v) => s + v, 0).toFixed(4) : ''}
  data-final={JSON.stringify(traj.zs[T].map((v) => Math.round(v * 1e6) / 1e6))} role="group" aria-label="Latent diffusion pipeline, step by step">
  <div class="rowlab" id="ldp-prompt-label">Prompt (the toy&rsquo;s “text” is a digit)</div>
  <div class="digits" role="group" aria-labelledby="ldp-prompt-label">
    {#each digitsList as d (d)}
      <button type="button" class="btn btn-small" aria-pressed={prompt === d} data-testid={`ldp-prompt-${d}`} onclick={() => pick(d)}>{d}</button>
    {/each}
  </div>
  <div class="pick">
    <button type="button" class="btn btn-small" aria-pressed={guided} data-testid="ldp-guide" onclick={toggleGuide}>Guidance {guided ? `on (s = ${GUIDE}, 2 passes per step)` : 'off (1 pass per step)'}</button>
    <button type="button" class="btn btn-small" data-testid="ldp-newnoise" onclick={newNoise}>New noise (seed {seed})</button>
  </div>
  <div class="pick">
    {#if !lite}<button type="button" class="btn btn-small" data-testid="ldp-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>{/if}
    <button type="button" class="btn btn-small" data-testid="ldp-back" disabled={frame === 0} onclick={() => step(-1)}>Back</button>
    <button type="button" class="btn btn-small" data-testid="ldp-step" disabled={frame === N_FRAMES - 1} onclick={() => step(1)}>Step</button>
    <button type="button" class="btn btn-small" data-testid="ldp-reset" onclick={reset}>Reset</button>
  </div>
  <div class="tsl">
    <label for="ldp-frame"><span>Position in the pipeline</span><output for="ldp-frame" data-testid="ldp-frame-out">{frame} of {N_FRAMES - 1}</output></label>
    <input id="ldp-frame" type="range" min="0" max={N_FRAMES - 1} step="1" value={frame} oninput={(e) => { stop(); frame = +e.currentTarget.value; }}
      aria-valuetext={`${phase === 'loop' ? `denoising step ${info.done} of ${T}` : phase === 'text' ? 'text encoding' : phase === 'noise' ? 'start noise' : 'decoding'}`} data-testid="ldp-frame" />
  </div>

  <ol class="stages" aria-label="Pipeline stages">
    {#each stages as s (s.n)}
      {@const st = stageOf(s.n)}
      <li class="stage" class:active={st.active} class:done={st.done} class:inloop={s.n === 4 || s.n === 5} data-testid={`ldp-stage-${s.n}`} data-active={st.active}>
        <div class="head"><span class="num">{s.n}</span><span class="name">{@html m(s.name)}</span><span class="mark">{st.active ? 'now' : st.done ? 'done' : ''}</span></div>
        <div class="shapes"><span class="chip sd"><b>SD v1</b> {@html m(s.sd)}</span><span class="chip toy"><b>toy</b> {@html m(s.toy)}</span></div>
        <p class="desc">{@html m(s.desc)}{#if s.n === 4}{" "}<span data-testid="ldp-passes-row">Passes this step: <b>{traj.passesPerStep}</b>{guided ? ' (prompt, empty prompt)' : ''}.</span>{/if}{#if s.n === 5}{" "}<span>Step counter: <b data-testid="ldp-counter">{info.done} of {T}</b>.</span>{/if}</p>
      </li>
    {/each}
  </ol>

  <p class="readout" role="status" data-testid="ldp-readout">{@html m(status)}</p>

  <Plot x={[-3.2, 3.2]} y={[-3.2, 3.2]} aspect={0.72} maxHeight={300} pad={{ top: 8, right: 8, bottom: 22, left: 28 }}
    label={`Latent plane of the VAE with the codes of held-out digits as small digits; the codes of digit ${prompt} are in bold. The path of the latent from the start noise to its current position${zNow ? ` ${pair(zNow)}` : ''}.`}>
    {#snippet children(s)}
      {#each MU as m, i (i)}
        <text x={s.sx(m[0])} y={s.sy(m[1]) + 3.5} text-anchor="middle" class={LABELS[i] === prompt ? 'glyph hit' : 'glyph'}>{LABELS[i]}</text>
      {/each}
      {#if path.length > 1}<polyline class="path" points={path.map((q) => `${s.sx(q[0])},${s.sy(q[1])}`).join(' ')} />{/if}
      {#if path.length > 0}
        <rect x={s.sx(path[0][0]) - 5} y={s.sy(path[0][1]) - 5} width="10" height="10" class="start" />
        <circle cx={s.sx(path[path.length - 1][0])} cy={s.sy(path[path.length - 1][1])} r="6.5" class="cur" data-testid="ldp-cur" />
      {/if}
    {/snippet}
  </Plot>
  <p class="widget-hint">Small digits: held-out codes (bold: the prompt&rsquo;s digit). Square: the start {@html m("z_T")}. Circle: the latent now.</p>

  <div class="trio">
    <figure><div>{@render img(imgZ, 'bigpic')}</div><figcaption>{@html m("D(z_t): the latent now, decoded")}</figcaption></figure>
    <figure><div>{@render img(imgGuess, 'bigpic')}</div><figcaption>D of the network&rsquo;s guess of the clean latent</figcaption></figure>
  </div>
  <div class="smprow">
    <button type="button" class="btn btn-small" data-testid="ldp-gallery-btn" onclick={makeGallery}>Make 8 digits {prompt} (seeds 1001 to 1008)</button>
  </div>
  {#if gallery.length}
    <div class="samples" data-testid="ldp-gallery" aria-label={`Eight pictures made for the prompt ${prompt}, guidance ${guided ? 'on' : 'off'}, seeds 1001 to 1008, none left out`}>
      {#each gallery as p, i (i)}<div class="mini">{@render img(p)}</div>{/each}
    </div>
    <p class="widget-hint">The first eight seeds in order, none picked. A 2-D latent is small, so some samples may not look like the prompt.</p>
  {/if}
  <p class="widget-hint">Toy: the VAE of P8.3 and a 20,442-number network, 100 steps, run in your browser. The SD v1 shapes come from its model card and config.</p>
</div>

<style>
  .ldp { max-width: 480px; margin-left: auto; margin-right: auto; }
  .rowlab { font-size: 0.8rem; color: var(--text-muted); margin: 0.4rem 0 0.15rem; }
  .digits { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-bottom: 0.3rem; }
  .digits :global(.btn) { min-height: 36px; }
  .pick { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.5rem; margin: 0.35rem 0; }
  .tsl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .tsl output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .tsl input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .stages { list-style: none; margin: 0.4rem 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
  .stage { border: 1px solid color-mix(in srgb, var(--text-muted) 45%, transparent); border-radius: 8px; padding: 0.35rem 0.5rem; background: var(--bg-elev); }
  .stage.inloop { border-left: 5px solid var(--c-neutral); }
  .stage.active { border-color: var(--c-value); border-width: 2px; background: color-mix(in srgb, var(--c-value) 10%, var(--bg-elev)); padding: calc(0.35rem - 1px) calc(0.5rem - 1px); }
  .stage.inloop.active { border-left-width: 5px; }
  .stage.done { opacity: 0.8; }
  .head { display: flex; align-items: baseline; gap: 0.4rem; font-size: 0.88rem; }
  .num { display: inline-flex; width: 1.3rem; height: 1.3rem; border-radius: 50%; border: 1.5px solid var(--text-muted); align-items: center; justify-content: center; font-size: 0.75rem; font-weight: 700; flex: none; }
  .active .num { background: var(--c-value); border-color: var(--c-value); color: var(--bg-elev); }
  .name { font-weight: 700; min-width: 0; overflow-wrap: anywhere; }
  .mark { margin-left: auto; font-size: 0.72rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--text-muted); }
  .active .mark { color: var(--c-value); }
  .shapes { display: flex; flex-wrap: wrap; gap: 3px 6px; margin: 0.2rem 0; font-size: 0.74rem; font-family: var(--font-mono); }
  .chip { border: 1px solid color-mix(in srgb, var(--text-muted) 50%, transparent); border-radius: 5px; padding: 0 0.3rem; line-height: 1.5; overflow-wrap: anywhere; }
  .chip b { font-family: var(--font-sans); font-weight: 700; margin-right: 0.15rem; }
  .chip.toy { border-style: dashed; }
  .desc { margin: 0.1rem 0 0; font-size: 0.78rem; line-height: 1.35; color: var(--text-muted); }
  .readout { font-size: 0.9rem; margin: 0.5rem 0; }
  .glyph { font-size: 9px; font-weight: 600; fill: var(--text-muted); opacity: 0.55; pointer-events: none; font-family: var(--font-sans); }
  .glyph.hit { font-size: 12px; font-weight: 800; fill: var(--c-second); opacity: 1; }
  .path { fill: none; stroke: var(--c-value); stroke-width: 1.8; pointer-events: none; }
  .start { fill: var(--bg-elev); stroke: var(--c-value); stroke-width: 2.2; pointer-events: none; }
  .cur { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; pointer-events: none; }
  figure { margin: 0; text-align: center; font-size: 0.75rem; color: var(--text-muted); line-height: 1.2; }
  .trio { display: flex; justify-content: center; align-items: flex-start; gap: 0.8rem; margin: 0.5rem 0; }
  .trio figure { flex: 0 1 125px; min-width: 0; }
  .pic { display: block; width: 100%; height: auto; aspect-ratio: 1; border: 1px solid color-mix(in srgb, var(--text-muted) 60%, transparent); }
  .px { fill: color-mix(in srgb, var(--text) calc(var(--a) * 100%), var(--bg-elev)); }
  .mini { aspect-ratio: 1; }
  .samples { display: grid; grid-template-columns: repeat(8, 1fr); gap: 3px; margin: 0.4rem 0; }
  .smprow { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-top: 0.6rem; }
  :global(html[data-lite='true']) .ldp * { transition: none; animation: none; }
</style>
