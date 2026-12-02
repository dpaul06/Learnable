<script lang="ts">
  // P4.16 signature widget: the backward pass through a deep stack. The gradient starts at the output (right) and travels to layer 1
  // (left); the bar of each layer shows the length of its gradient on a log scale. Controls: activation, depth, weight scale,
  // skip connections and clipping by global norm.
  import { onMount, untrack } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { ACTS, MAX_DEPTH, WIDTH, gradientBars, clipFactor, type ActId } from './gradientFlowFns';

  let act = $state<ActId>('sigmoid');
  let depth = $state(20);
  let gain = $state(1);
  let skip = $state(false);
  let clipOn = $state(false);
  let clipC = $state(1);
  let seed = $state(1);
  const CLIPS = [0.1, 1, 10, 100];

  const bars = $derived(gradientBars(act, depth, gain, skip, seed));
  const cf = $derived(clipFactor(bars, clipC));
  const factor = $derived(clipOn ? cf.factor : 1);
  const shownBars = $derived(bars.map((b) => b * factor));

  const LO = -30, HI = 12;
  const lg = (v: number) => (v > 0 ? Math.max(LO, Math.min(HI, Math.log10(v))) : LO);
  const off = (v: number) => v > 0 && (Math.log10(v) < LO || Math.log10(v) > HI);

  // off-scale marker: a small triangle at the foot (too small) or at the top (too large) of the bar
  const mark = (cx: number, v: number, yLo: number, yHi: number) =>
    Math.log10(v) > HI ? `M${cx - 3} ${yHi + 9}L${cx + 3} ${yHi + 9}L${cx} ${yHi + 3}Z` : `M${cx - 3} ${yLo - 9}L${cx + 3} ${yLo - 9}L${cx} ${yLo - 3}Z`;

  function num(v: number): string {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1000 || a < 0.001) {
      const [m, e] = v.toExponential(2).split('e');
      return `${m}e${e.replace('-', '−').replace('+', '')}`;
    }
    return String(parseFloat(v.toPrecision(3)));
  }

  // ---------- playback ----------
  let revealed = $state<number | null>(null); // null: everything shown; otherwise the number of layers reached, counted from the output
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);
  let timer: ReturnType<typeof setInterval> | undefined;
  function stop() { playing = false; clearInterval(timer); }
  function play() {
    if (playing) { stop(); return; }
    if (calm) { revealed = null; return; }
    revealed = 0;
    playing = true;
    timer = setInterval(() => {
      if (revealed === null || revealed >= depth) { revealed = null; stop(); } else revealed += 1;
    }, 110);
  }
  function step() {
    stop();
    revealed = revealed === null ? 1 : revealed >= depth ? null : revealed + 1;
  }
  function showAll() { stop(); revealed = null; }
  $effect(() => {
    void [act, depth, gain, skip, seed];
    untrack(() => { stop(); revealed = null; });
  });
  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) { stop(); revealed = null; } };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  const reach = $derived(revealed === null ? depth : revealed); // layers reached, counted from the output
  const frontLayer = $derived(depth - reach + 1); // the layer the backward pass has just reached
  const isShown = (l: number) => l >= frontLayer;

  const last = $derived(shownBars[depth - 1]);
  const first = $derived(shownBars[0]);
  const ratio = $derived(bars[0] / bars[depth - 1]);
  const perLayer = $derived(depth > 1 ? Math.pow(ratio, 1 / (depth - 1)) : 1);
  const finished = $derived(revealed === null);
  const layers = $derived(Array.from({ length: depth }, (_, k) => k + 1));
  const verdict = $derived(
    ratio < 1e-3 ? 'The gradient fades: layer 1 gets almost nothing.' : ratio > 1e3 ? 'The gradient blows up on the way back.' : 'The gradient keeps a usable size.');
  const actName = $derived(ACTS.find((a) => a.id === act)!.name);
</script>

<div class="widget gf" data-testid="gf-root" data-act={act} data-layers={depth} data-gain={gain} data-skip={skip} data-clip={clipOn} data-clip-c={clipC} data-seed={seed}
  data-bars={JSON.stringify(bars)} data-factor={factor} data-revealed={revealed === null ? 'all' : revealed}>
  <div class="widget-row" role="group" aria-label="Activation function">
    {#each ACTS as a (a.id)}
      <button type="button" class="btn btn-small" class:active={act === a.id} aria-pressed={act === a.id} data-testid={`gf-act-${a.id}`} onclick={() => (act = a.id)}>{a.name}</button>
    {/each}
    <button type="button" class="btn btn-small" class:active={skip} aria-pressed={skip} data-testid="gf-skip" onclick={() => (skip = !skip)}>Skip connections</button>
  </div>
  <div class="widget-controls two">
    <Slider label="Depth (layers)" bind:value={depth} min={5} max={MAX_DEPTH} step={1} format={(v) => String(v)} />
    <Slider label="Weight scale" bind:value={gain} min={0.2} max={3} step={0.05} digits={2} format={(v) => `×${v.toFixed(2)}`} />
  </div>
  <p class="widget-hint">Weight scale: every weight is drawn with standard deviation scale÷√{WIDTH} (×1 is the LeCun rule of P4.12; ×1.4 is close to He&#39;s 1.41). {WIDTH} units per layer.</p>

  <div class="widget-row" role="group" aria-label="Gradient clipping">
    <button type="button" class="btn btn-small" class:active={clipOn} aria-pressed={clipOn} data-testid="gf-clip" onclick={() => (clipOn = !clipOn)}>Clip by global norm</button>
    {#each CLIPS as c (c)}
      <button type="button" class="btn btn-small" class:active={clipC === c} aria-pressed={clipC === c} disabled={!clipOn} data-testid={`gf-c-${c}`} onclick={() => (clipC = c)}>c = {c}</button>
    {/each}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="gf-play" onclick={play}>{playing ? 'Pause' : 'Play the backward pass'}</button>
    <button type="button" class="btn btn-small" data-testid="gf-step" onclick={step}>Step</button>
    <button type="button" class="btn btn-small" data-testid="gf-all" onclick={showAll}>Show all</button>
    <button type="button" class="btn btn-small" data-testid="gf-reseed" onclick={() => (seed = seed >= 5 ? 1 : seed + 1)}>New random weights</button>
    <span class="seed">seed {seed} of 5</span>
  </div>

  <Plot x={[0.5, depth + 0.5]} y={[LO, HI]} aspect={0.5} minHeight={240} pad={{ top: 12, right: 12, bottom: 28, left: 34 }}
    label={`Bar chart, log scale. For each of the ${depth} layers, the length of its gradient. The backward pass starts at the output on the right with a gradient of length 1. ${actName}, weight scale ${gain.toFixed(2)}${skip ? ', with skip connections' : ''}${clipOn ? `, clipped to a total length of ${clipC}` : ''}. Layer ${depth}: ${num(last)}.${finished ? ` Layer 1: ${num(first)}.` : ''}`}>
    {#snippet children(s)}
      {@const slot = (s.box.right - s.box.left) / depth}
      {@const bw = Math.max(3, slot * 0.72)}
      <line class="one" x1={s.box.left} x2={s.box.right} y1={s.sy(0)} y2={s.sy(0)} />
      {#each layers as l (l)}
        {@const cx = s.sx(l)}
        {#if clipOn && factor < 1 && isShown(l)}
          <rect class="ghost" x={cx - bw / 2} y={s.sy(lg(bars[l - 1]))} width={bw} height={Math.max(1, s.sy(LO) - s.sy(lg(bars[l - 1])))} />
          {#if off(bars[l - 1])}<path class="offs-ghost" d={mark(cx, bars[l - 1], s.sy(LO), s.sy(HI))} />{/if}
        {/if}
        {#if isShown(l)}
          <rect class="bar" class:front={l === frontLayer && !finished} x={cx - bw / 2} y={s.sy(lg(shownBars[l - 1]))} width={bw}
            height={Math.max(2, s.sy(LO) - s.sy(lg(shownBars[l - 1])))} />
          <circle class="cap" cx={cx} cy={s.sy(lg(shownBars[l - 1]))} r={Math.min(3.2, bw / 2 + 0.5)} />
          {#if off(shownBars[l - 1])}<path class="offs" d={mark(cx, shownBars[l - 1], s.sy(LO), s.sy(HI))} />{/if}
        {:else}
          <rect class="slot" x={cx - bw / 2} y={s.sy(LO) - 2} width={bw} height="2" />
        {/if}
      {/each}
      {#if !finished && frontLayer >= 1}
        <line class="front-line" x1={s.sx(frontLayer)} x2={s.sx(frontLayer)} y1={s.box.top} y2={s.box.bottom} />
      {/if}
    {/snippet}
  </Plot>
  <p class="widget-hint axis-note">Bar height: the length of that layer&#39;s gradient as a power of 10 (the scale reads 0 for length 1, the dotted line where the backward pass starts, and −20 for 10<sup>−20</sup>). Layer 1 is next to the input, the output is on the right, so the pass travels from right to left. A small triangle at the foot or the top of a bar means the value is off the scale; an outlined triangle marks a dashed bar.</p>

  <ul class="readouts">
    <li><span>Layer {depth} (first reached)</span><b class="g" data-testid="gf-last">{num(last)}</b></li>
    <li><span>Layer 1 (last reached)</span><b class="g" data-testid="gf-first">{finished ? num(first) : '…'}</b></li>
    <li><span>Layer 1 ÷ layer {depth}</span><b class="g" data-testid="gf-ratio">{finished ? num(ratio) : '…'}</b></li>
    <li><span>Typical factor per layer</span><b class="g" data-testid="gf-per">{finished ? `×${num(perLayer)}` : '…'}</b></li>
    {#if clipOn}
      <li><span>Total length before clipping</span><b class="g" data-testid="gf-norm">{num(cf.norm)}</b></li>
      <li><span>Scale applied (c ÷ length, at most 1)</span><b class="g" data-testid="gf-fac">{num(cf.factor)}</b></li>
    {/if}
  </ul>
  <p class="status" data-testid="gf-verdict" aria-live="polite">{finished ? verdict : 'The gradient is travelling back from the output…'}{#if clipOn && finished}{' '}Clipping changed the total length, not the ratio between layers.{/if}</p>

  <details class="tbl-wrap">
    <summary>Show the length at every layer</summary>
    <table class="tbl" aria-label="Gradient length per layer">
      <thead><tr><th scope="col">Layer</th><th scope="col" class="cg">Length</th>{#if clipOn}<th scope="col" class="cg">Before clipping</th>{/if}</tr></thead>
      <tbody>
        {#each layers as l (l)}
          <tr><th scope="row">{l}</th><td class="cg" data-testid={`gf-t-${l}`}>{num(shownBars[l - 1])}</td>{#if clipOn}<td class="cg">{num(bars[l - 1])}</td>{/if}</tr>
        {/each}
      </tbody>
    </table>
  </details>
  <p class="widget-hint">A made-up input and a made-up starting gradient (length 1). Plain layers use <i>h</i> = activation(<b>W</b><i>h</i>); skip connections use <i>h</i> = <i>h</i> + activation(<b>W</b><i>h</i>). The length of a layer&#39;s gradient is the length of ∂L/∂<i>z</i>, which is also the gradient of that layer&#39;s bias. In Lite Mode, Play shows the final bars at once.</p>
</div>

<style>
  .gf { --gc: var(--c-grad); }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .seed { font-size: 0.85rem; color: var(--text-muted); align-self: center; }
  .bar { fill: var(--gc); opacity: 0.85; }
  .bar.front { opacity: 1; stroke: var(--text); stroke-width: 1.5; }
  .cap { fill: var(--gc); stroke: var(--bg-elev); stroke-width: 1; }
  .ghost { fill: none; stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 3 2; }
  .slot { fill: var(--c-axis); }
  .offs { fill: var(--text); }
  .offs-ghost { fill: none; stroke: var(--text); stroke-width: 1.2; }
  .one { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 2 3; }
  .front-line { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 4 3; }
  .axis-note { margin-bottom: 0.4rem; }
  .readouts { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts span { min-width: 0; }
  .readouts b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .g { color: var(--c-grad); }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
  .tbl-wrap { margin: 0.6rem 0.25rem 0; font-size: 0.9rem; }
  .tbl-wrap summary { cursor: pointer; min-height: 36px; display: flex; align-items: center; }
  .tbl { width: 100%; border-collapse: collapse; margin-top: 0.4rem; font-size: 0.88rem; font-variant-numeric: tabular-nums; }
  .tbl th, .tbl td { padding: 0.12rem 0.4rem; text-align: right; border-bottom: 1px solid var(--c-grid); }
  .tbl tbody th { text-align: left; font-weight: 500; }
  .cg { color: var(--c-grad); }
</style>
