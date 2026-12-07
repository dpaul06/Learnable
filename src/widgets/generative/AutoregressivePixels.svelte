<script lang="ts">
  // P8.6 signature widget: a tiny autoregressive image model (a MADE-style masked network, trained on binarised 8x8
  // digits) draws an image one pixel at a time in raster order. The student steps (or plays) through the 64 pixels,
  // sees the context the model reads, its probability for the next pixel and the running log-likelihood in bits,
  // and can score a held-out digit against a scrambled copy of the same pixels.
  import { onMount, untrack } from 'svelte';
  import { mulberry32 } from '../probability/dice';
  import { condProbs, probOf, heldOut, indicesOf, scramble, bitsPerPixel, independentBits, sum } from './madeFns';

  const digitsList = Array.from({ length: 10 }, (_, i) => i);
  const idx8 = Array.from({ length: 8 }, (_, i) => i);

  let seed = $state(1), rows = $state(0), digit = $state(3), ex = $state(0);
  let img = $state<number[]>(new Array(64).fill(-1)); // -1: not drawn yet, 0: light, 1: dark
  let pos = $state(0);
  let costs = $state<number[]>([]);
  let last = $state<{ i: number; v: number; p: number; bits: number } | null>(null);
  let playing = $state(false);
  let lite = $state(false);
  let rng = mulberry32(1);
  let timer: ReturnType<typeof setInterval> | undefined;

  const seedN = $derived(Number.isFinite(seed) ? Math.trunc(seed) : 0);
  const list = $derived(indicesOf(digit));
  const real = $derived(heldOut(list[ex % list.length]));
  const scr = $derived(scramble(real, seedN + 1000));
  const known = $derived(img.map((v) => (v < 0 ? 0 : v)));
  const pCur = $derived(pos < 64 ? condProbs(known)[pos] : null);
  const total = $derived(sum(costs));
  const realBits = $derived(bitsPerPixel(real));
  const scrBits = $derived(bitsPerPixel(scr));
  const realTot = $derived(sum(realBits)), scrTot = $derived(sum(scrBits));
  const indReal = $derived(sum(independentBits(real))), indScr = $derived(sum(independentBits(scr)));

  function stop() { playing = false; if (timer) { clearInterval(timer); timer = undefined; } }
  function reset() {
    stop();
    rng = mulberry32(seedN);
    const given = rows * 8;
    img = Array.from({ length: 64 }, (_, i) => (i < given ? real[i] : -1));
    pos = given; costs = []; last = null;
  }
  $effect(() => { void [seedN, rows, digit, ex]; untrack(reset); });

  function step() {
    if (pos >= 64) { stop(); return; }
    const p = condProbs(known)[pos];
    const v = rng() < p ? 1 : 0;
    const bits = -Math.log2(probOf(p, v));
    img[pos] = v;
    costs = [...costs, bits];
    last = { i: pos, v, p, bits };
    pos += 1;
    if (pos >= 64) stop();
  }
  function finish() { stop(); while (pos < 64) step(); }
  function play() {
    if (playing) { stop(); return; }
    if (pos >= 64) reset();
    playing = true;
    timer = setInterval(step, 120);
  }
  onMount(() => {
    const sync = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) stop(); };
    sync();
    window.addEventListener('lml-lite-change', sync);
    return () => { stop(); window.removeEventListener('lml-lite-change', sync); };
  });

  const f2 = (v: number) => v.toFixed(2);
  const f1 = (v: number) => v.toFixed(1);
  const rc = (i: number) => `row ${Math.floor(i / 8) + 1}, column ${(i % 8) + 1}`;
  const describe = $derived(`digit ${digit}, example ${(ex % list.length) + 1} of ${list.length}`);
</script>

{#snippet grid(cells: number[], cur: number, dots: number[] | null, label: string, cls = '')}
  <svg viewBox="-0.05 -0.05 8.1 8.1" class={`pic ${cls}`} role="img" aria-label={label}>
    {#each idx8 as rr (rr)}{#each idx8 as c (c)}
      {@const i = rr * 8 + c}
      {@const v = cells[i]}
      <rect x={c} y={rr} width="0.98" height="0.98" class={`px ${v < 0 ? 'unk' : v === 1 ? 'on' : 'off'} ${cur >= 0 && i < cur && v >= 0 ? 'ctx' : ''}`} />
      {#if dots}<circle cx={c + 0.49} cy={rr + 0.49} r={0.44 * Math.min(1, dots[i] / 3)} class="dot" />{/if}
    {/each}{/each}
    {#if cur >= 0 && cur < 64}<rect x={cur % 8 - 0.02} y={Math.floor(cur / 8) - 0.02} width="1.02" height="1.02" class="now" />{/if}
  </svg>
{/snippet}

<div class="widget arp" data-testid="arp-root" role="group" aria-label="Drawing a digit one pixel at a time"
  data-pos={pos} data-img={known.join('')} data-seed={seedN} data-total={total.toFixed(4)} data-p={pCur === null ? '' : pCur.toFixed(5)}
  data-lite={lite} data-playing={playing} data-real={real.join('')} data-scr={scr.join('')}
  data-realbits={realTot.toFixed(4)} data-scrbits={scrTot.toFixed(4)} data-indreal={indReal.toFixed(4)} data-indscr={indScr.toFixed(4)}>
  <div class="ctl">
    <label class="seed">Seed <input type="number" min="0" max="9999" step="1" bind:value={seed} data-testid="arp-seed" /></label>
    <label class="rows">Rows copied from a real digit: <output data-testid="arp-rows-out">{rows}</output>
      <input type="range" min="0" max="4" step="1" bind:value={rows} aria-valuetext={`${rows} rows copied`} data-testid="arp-rows" /></label>
  </div>
  <div class="pick" role="group" aria-label="The real held-out digit used for copied rows and for scoring">
    <label>Real digit <select data-testid="arp-digit" value={digit} onchange={(e) => { digit = +e.currentTarget.value; ex = 0; }}>{#each digitsList as d (d)}<option value={d}>{d}</option>{/each}</select></label>
    <button type="button" class="btn btn-small" data-testid="arp-next" onclick={() => (ex += 1)}>Another example</button>
    <span class="desc" data-testid="arp-desc">{describe}</span>
  </div>

  <div class="stage">
    {@render grid(img, pos, null, `Image so far: ${pos} of 64 pixels known. The next pixel is ${pos < 64 ? rc(pos) : 'none, the image is complete'}.`, 'main')}
    <p class="widget-hint">Filled (ink): dark pixel; in dark mode the ink is drawn white. Empty: light pixel. Dotted grey: not drawn yet. Thin blue edge: the context, every earlier pixel. Thick blue frame: the current pixel.</p>
  </div>

  <div class="btns">
    <button type="button" class="btn" data-testid="arp-step" onclick={step}>Step</button>
    {#if !lite}<button type="button" class="btn" data-testid="arp-play" aria-pressed={playing} onclick={play}>{playing ? 'Pause' : 'Play'}</button>{/if}
    <button type="button" class="btn" data-testid="arp-finish" onclick={finish}>Finish</button>
    <button type="button" class="btn" data-testid="arp-reset" onclick={reset}>Reset</button>
  </div>

  <div class="read" role="status" aria-live="polite" data-testid="arp-readout">
    {#if pCur !== null}
      <p class="line"><b>Now:</b> pixel {pos + 1} of 64 ({rc(pos)}). The model reads the {pos} pixels before it.</p>
      <div class="bars" data-testid="arp-bars" role="img" aria-label={`Probability that this pixel is dark ${f2(pCur)}, light ${f2(1 - pCur)}`}>
        <div class="bar"><span class="lab">dark</span><span class="track"><span class="fill" style={`width:${pCur * 100}%`}></span></span><b>{f2(pCur)}</b></div>
        <div class="bar"><span class="lab">light</span><span class="track"><span class="fill alt" style={`width:${(1 - pCur) * 100}%`}></span></span><b>{f2(1 - pCur)}</b></div>
      </div>
    {:else}
      <p class="line"><b>All 64 pixels are known.</b></p>
    {/if}
    {#if last}
      <p class="line" data-testid="arp-last">Last draw: pixel {last.i + 1} ({rc(last.i)}) came out <b>{last.v === 1 ? 'dark' : 'light'}</b>. Its probability was {f2(probOf(last.p, last.v))}, which costs {f2(last.bits)} bits.</p>
    {/if}
    <p class="line" data-testid="arp-total">Pixels drawn by the model: {costs.length}. Their log-likelihood, as a cost: <b>{f1(total)} bits</b>{costs.length ? ` (${f2(total / costs.length)} bits per pixel)` : ''}.</p>
  </div>

  <h4 class="sub">Score a real digit and a scrambled copy</h4>
  <div class="score">
    <figure>{@render grid(real, -1, realBits, `The real held-out digit, with a dot on each pixel whose size is the surprise of that pixel in bits. Total ${f1(realTot)} bits.`)}
      <figcaption>Real digit<br /><b data-testid="arp-realbits">{f1(realTot)} bits</b> ({f2(realTot / 64)} per pixel)<br /><span class="muted">pixels on their own: {f1(indReal)}</span></figcaption></figure>
    <figure>{@render grid(scr, -1, scrBits, `The same pixels in a scrambled order, with a dot on each pixel whose size is the surprise of that pixel in bits. Total ${f1(scrTot)} bits.`)}
      <figcaption>Scrambled<br /><b data-testid="arp-scrbits">{f1(scrTot)} bits</b> ({f2(scrTot / 64)} per pixel)<br /><span class="muted">pixels on their own: {f1(indScr)}</span></figcaption></figure>
  </div>
  <p class="widget-hint">Pink dot: the surprise of that pixel given the pixels before it (bigger dot, more bits; the dot stops growing at 3 bits). "Pixels on their own": the same picture scored with every pixel independent. The seed also sets the shuffle.</p>
</div>

<style>
  .arp { max-width: 480px; margin-left: auto; margin-right: auto; }
  .ctl { display: flex; flex-wrap: wrap; gap: 0.4rem 1rem; align-items: center; }
  .ctl label, .pick label { font-size: 0.9rem; display: inline-flex; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
  .rows { flex: 1 1 14rem; }
  .rows input[type='range'] { width: 8rem; height: 36px; accent-color: var(--accent); touch-action: pan-y; }
  .rows output { font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .seed input, .pick select { font: inherit; min-height: 36px; padding: 0 0.4rem; border: 1px solid var(--border, #888); border-radius: 6px; background: var(--bg-elev); color: var(--text); }
  .seed input { width: 5rem; }
  .pick { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.6rem; margin: 0.4rem 0; }
  .desc { font-size: 0.8rem; color: var(--text-muted); flex-basis: 100%; }
  .stage { display: flex; flex-direction: column; align-items: center; margin: 0.4rem 0; }
  .pic { display: block; width: 100%; height: auto; }
  .pic.main { max-width: 260px; }
  .score .pic { max-width: 150px; }
  .px { stroke: none; }
  .px.on { fill: var(--text); }
  .px.off { fill: var(--bg-elev); stroke: color-mix(in srgb, var(--text-muted) 45%, transparent); stroke-width: 0.03; }
  .px.unk { fill: color-mix(in srgb, var(--c-neutral) 18%, var(--bg-elev)); stroke: var(--c-neutral); stroke-width: 0.04; stroke-dasharray: 0.1 0.12; }
  .px.ctx { stroke: var(--c-value); stroke-width: 0.07; }
  .now { fill: none; stroke: var(--c-value); stroke-width: 0.17; pointer-events: none; }
  .dot { fill: var(--c-second); opacity: 0.9; stroke: var(--bg-elev); stroke-width: 0.04; pointer-events: none; }
  .btns { display: flex; flex-wrap: wrap; gap: 0.5rem; margin: 0.5rem 0; }
  .read .line { margin: 0.3rem 0; font-size: 0.9rem; }
  .bars { display: grid; gap: 0.3rem; margin: 0.3rem 0; }
  .bar { display: grid; grid-template-columns: 3rem 1fr 2.6rem; gap: 0.4rem; align-items: center; font-size: 0.9rem; }
  .track { display: block; height: 14px; background: color-mix(in srgb, var(--c-neutral) 25%, var(--bg-elev)); border-radius: 7px; overflow: hidden; }
  .fill { display: block; height: 100%; background: var(--c-value); }
  .fill.alt { background: var(--c-neutral); }
  .bar b { font-variant-numeric: tabular-nums; text-align: right; }
  .sub { margin: 0.9rem 0 0.3rem; font-size: 1rem; }
  .score { display: flex; gap: 0.8rem; justify-content: center; }
  .score figure { margin: 0; flex: 1 1 0; min-width: 0; text-align: center; font-size: 0.8rem; line-height: 1.3; }
  .muted { color: var(--text-muted); }
  :global(html[data-lite='true']) .arp * { transition: none; animation: none; }
</style>
