<script lang="ts">
  // P4.20 signature widget: gradient flow with and without skip connections, and a tiny training run. Top: one backward pass at
  // initialization through a stack of blocks (orange bars on a log scale, with the skip path drawn when skips are on). Bottom: the
  // same stack trained by gradient descent with and without skips (loss curves). The maths lives in residualFlowFns.ts.
  import { onMount, untrack } from 'svelte';
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { MAX_BLOCKS, STEPS, N, B, Net, Trainer, type Opts } from './residualFlowFns';

  let skip = $state(false);
  let zero = $state(false);
  let scaled = $state(false);
  let blocks = $state(24);
  let gain = $state(0.8);
  let seed = $state(1);
  let lr = $state(0.003);
  let boxW = $state(320);
  const PADL = 34, PADR = 12;
  const LRS = [0.001, 0.003, 0.01];

  const opts = $derived<Opts>({ blocks, g: gain, zero: skip && zero, scaled: skip && scaled, seed });
  const result = $derived(new Net(opts, skip).run());
  const bars = $derived(result.gradH); // length blocks + 1: index 0 is next to the input, index blocks is at the output

  const LO = -16, HI = 12;
  const lg = (v: number) => (v > 0 ? Math.max(LO, Math.min(HI, Math.log10(v))) : LO);
  const off = (v: number) => v > 0 && (Math.log10(v) < LO || Math.log10(v) > HI);
  const mark = (cx: number, v: number, yLo: number, yHi: number) =>
    Math.log10(v) > HI ? `M${cx - 3} ${yHi + 9}L${cx + 3} ${yHi + 9}L${cx} ${yHi + 3}Z` : `M${cx - 3} ${yLo - 9}L${cx + 3} ${yLo - 9}L${cx} ${yLo - 3}Z`;
  function num(v: number): string {
    if (!Number.isFinite(v)) return 'too large';
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1000 || a < 0.001) {
      const [m, e] = v.toExponential(2).split('e');
      return `${m}e${e.replace('-', '−').replace('+', '')}`;
    }
    return String(parseFloat(v.toPrecision(3)));
  }

  // ---------- playback of the backward pass ----------
  let revealed = $state<number | null>(null); // null: all shown; otherwise the number of bars reached, counted from the output
  let playing = $state(false);
  let lite = $state(false);
  let reduced = $state(false);
  const calm = $derived(lite || reduced);
  let timer: ReturnType<typeof setInterval> | undefined;
  function stop() { playing = false; clearInterval(timer); }
  function play() {
    if (playing) { stop(); return; }
    if (calm) { revealed = null; return; }
    revealed = 1;
    playing = true;
    timer = setInterval(() => {
      if (revealed === null || revealed >= blocks + 1) { revealed = null; stop(); } else revealed += 1;
    }, 110);
  }
  function step() { stop(); revealed = revealed === null ? 1 : revealed >= blocks + 1 ? null : revealed + 1; }
  function showAll() { stop(); revealed = null; }
  const reach = $derived(revealed === null ? blocks + 1 : revealed);
  const front = $derived(blocks + 1 - reach); // index of the bar the pass has just reached
  const finished = $derived(revealed === null);
  const isShown = (i: number) => i >= front;

  // ---------- training ----------
  type Curve = { losses: number[]; diverged: boolean };
  let curves = $state<{ plain: Curve; res: Curve } | null>(null);
  let training = $state(false);
  let trainTimer: ReturnType<typeof setTimeout> | undefined;
  let runId = 0;
  function cancelTrain() { runId++; clearTimeout(trainTimer); training = false; }
  function train() {
    if (training) return;
    const id = ++runId;
    const o = untrack(() => ({ blocks, g: gain, zero: false, scaled: false, seed }));
    const oRes = untrack(() => ({ ...o, zero, scaled }));
    const rate = untrack(() => lr);
    const tp = new Trainer(o, false, rate);
    const tr = new Trainer(oRes, true, rate);
    const snap = () => ({ plain: { losses: [...tp.losses], diverged: tp.diverged }, res: { losses: [...tr.losses], diverged: tr.diverged } });
    training = true;
    curves = snap();
    const chunk = calm ? 40 : 6;
    const tick = () => {
      if (id !== runId) return;
      tp.advance(chunk);
      tr.advance(chunk);
      const finishedAll = tp.done && tr.done;
      if (!calm || finishedAll) curves = snap();
      if (finishedAll) { training = false; return; }
      trainTimer = setTimeout(tick, calm ? 0 : 16);
    };
    trainTimer = setTimeout(tick, 0);
  }
  // any change of the settings stops a run and clears the old curves
  $effect(() => {
    void [skip, zero, scaled, blocks, gain, seed, lr];
    untrack(() => { cancelTrain(); curves = null; });
  });
  $effect(() => {
    void [skip, zero, scaled, blocks, gain, seed];
    untrack(() => { stop(); revealed = null; });
  });
  onMount(() => {
    const read = () => { lite = document.documentElement.dataset.lite === 'true'; if (lite) { stop(); revealed = null; } };
    const mq = matchMedia('(prefers-reduced-motion: reduce)');
    const readMq = () => { reduced = mq.matches; };
    read(); readMq();
    window.addEventListener('lml-lite-change', read);
    mq.addEventListener('change', readMq);
    return () => { stop(); cancelTrain(); window.removeEventListener('lml-lite-change', read); mq.removeEventListener('change', readMq); };
  });

  const outLen = $derived(bars[blocks]);
  const inLen = $derived(bars[0]);
  const ratio = $derived(inLen / outLen);
  const verdict = $derived(
    !Number.isFinite(ratio) ? 'The numbers are too large to show.' :
    ratio < 1e-3 ? 'The gradient fades: the first block gets almost nothing.' :
    ratio > 1e3 ? 'The gradient grows on the way back: the sum of paths is large.' : 'The gradient keeps a usable size all the way back.');
  const layers = $derived(Array.from({ length: blocks + 1 }, (_, k) => k));

  // training plot
  const TLO = -3, THI = 6;
  const tl = (v: number) => Math.max(TLO, Math.min(THI, Math.log10(Math.max(v, 1e-30))));
  const path = (c: Curve, s: { sx: (x: number) => number; sy: (y: number) => number }) => c.losses.map((v, t) => `${t === 0 ? 'M' : 'L'}${s.sx(t).toFixed(1)} ${s.sy(tl(v)).toFixed(1)}`).join('');
  const finalText = (c: Curve | undefined) => {
    if (!c) return '…';
    const last = c.losses[c.losses.length - 1];
    return c.diverged ? `diverged at step ${c.losses.length - 1}` : num(last);
  };
  const trainedAll = $derived(curves !== null && !training);
  const trainVerdict = $derived.by(() => {
    if (!curves || training) return '';
    const p = curves.plain, r = curves.res;
    if (r.diverged && !p.diverged) return 'The residual stack blew up: skips alone let the sum of paths grow. Try the zero-init or the branch scale.';
    if (r.diverged && p.diverged) return 'Both runs blew up at this learning rate. Try a smaller one.';
    const lp = p.losses[p.losses.length - 1], lr2 = r.losses[r.losses.length - 1];
    if (p.diverged) return 'The plain stack blew up at this learning rate; the residual stack trained.';
    return lr2 < lp ? 'The residual stack reached a lower training loss than the plain stack.' : 'The plain stack reached the same or a lower training loss here.';
  });
</script>

<div class="widget rf" data-testid="rf-root" data-blocks={blocks} data-gain={gain} data-skip={skip} data-zero={zero} data-scaled={scaled} data-seed={seed}
  data-bars={JSON.stringify(bars)} data-loss0={result.loss} data-revealed={revealed === null ? 'all' : revealed} data-lr={lr}
  data-plain={curves ? JSON.stringify(curves.plain.losses) : ''} data-res={curves ? JSON.stringify(curves.res.losses) : ''}
  data-plain-div={curves ? curves.plain.diverged : ''} data-res-div={curves ? curves.res.diverged : ''} data-training={training}>
  <div class="widget-row" role="group" aria-label="Block options">
    <button type="button" class="btn btn-small" class:active={skip} aria-pressed={skip} data-testid="rf-skip" onclick={() => (skip = !skip)}>Skip connections</button>
    <button type="button" class="btn btn-small" class:active={zero} aria-pressed={zero} data-testid="rf-zero" onclick={() => (zero = !zero)}>Zero-init last layer</button>
    <button type="button" class="btn btn-small" class:active={scaled} aria-pressed={scaled} data-testid="rf-scaled" onclick={() => (scaled = !scaled)}>Branch ÷ √blocks</button>
  </div>
  <p class="widget-hint">Zero-init and the branch scale change the residual branch only, so they do nothing while skips are off (the training run below still uses them for its residual stack).</p>
  <div class="widget-controls two">
    <Slider label="Blocks" bind:value={blocks} min={4} max={MAX_BLOCKS} step={1} format={(v) => String(v)} />
    <Slider label="Weight scale" bind:value={gain} min={0.5} max={1.5} step={0.05} digits={2} format={(v) => `×${v.toFixed(2)}`} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small btn-primary" data-testid="rf-play" onclick={play}>{playing ? 'Pause' : 'Play the backward pass'}</button>
    <button type="button" class="btn btn-small" data-testid="rf-step" onclick={step}>Step</button>
    <button type="button" class="btn btn-small" data-testid="rf-all" onclick={showAll}>Show all</button>
    <button type="button" class="btn btn-small" data-testid="rf-reseed" onclick={() => (seed = seed >= 3 ? 1 : seed + 1)}>New random weights</button>
    <span class="seed">seed {seed} of 3</span>
  </div>

  <div class="skipbox" bind:clientWidth={boxW} aria-hidden="true">
    {#if skip}
      {@const x0 = PADL + (0.5 / (blocks + 1)) * (boxW - PADL - PADR)}
      {@const x1 = PADL + ((blocks + 0.5) / (blocks + 1)) * (boxW - PADL - PADR)}
      <svg width={boxW} height="40" viewBox={`0 0 ${boxW} 40`}>
        <path class="hop-main" d={`M${x1} 9L${x0} 9`} />
        <path class="hop-head" d={`M${x0 + 7} 4L${x0} 9L${x0 + 7} 14`} />
        {#each Array.from({ length: blocks }, (_, k) => k + 1) as l (l)}
          {#if isShown(l - 1)}
            {@const xa = PADL + ((l + 0.5) / (blocks + 1)) * (boxW - PADL - PADR)}
            {@const xb = PADL + ((l - 0.5) / (blocks + 1)) * (boxW - PADL - PADR)}
            <path class="hop" d={`M${xa} 36Q${(xa + xb) / 2} 16 ${xb} 36`} />
          {/if}
        {/each}
      </svg>
    {/if}
  </div>
  <Plot x={[-0.5, blocks + 0.5]} y={[LO, HI]} aspect={0.62} minHeight={270} pad={{ top: 12, right: 12, bottom: 28, left: 34 }}
    label={`Bar chart, log scale: the length of the gradient at the input of the stack and after each of the ${blocks} blocks, from the output on the right back to the input on the left. ${skip ? 'Skip connections on' : 'Skip connections off'}, weight scale ${gain.toFixed(2)}. At the output: ${num(outLen)}.${finished ? ` At the input: ${num(inLen)}.` : ''}`}>
    {#snippet children(s)}
      {@const slot = (s.box.right - s.box.left) / (blocks + 1)}
      {@const bw = Math.max(3, slot * 0.72)}
      {#if skip}
        <line class="idline" x1={s.box.left} x2={s.box.right} y1={s.sy(lg(outLen))} y2={s.sy(lg(outLen))} />
      {/if}
      {#each layers as i (i)}
        {@const cx = s.sx(i)}
        {#if isShown(i)}
          <rect class="bar" class:front={i === front && !finished} x={cx - bw / 2} y={s.sy(lg(bars[i]))} width={bw} height={Math.max(2, s.sy(LO) - s.sy(lg(bars[i])))} />
          <circle class="cap" cx={cx} cy={s.sy(lg(bars[i]))} r={Math.min(3.2, bw / 2 + 0.5)} />
          {#if off(bars[i])}<path class="offs" d={mark(cx, bars[i], s.sy(LO), s.sy(HI))} />{/if}
        {:else}
          <rect class="slot" x={cx - bw / 2} y={s.sy(LO) - 2} width={bw} height="2" />
        {/if}
      {/each}
      {#if !finished}
        <line class="front-line" x1={s.sx(front)} x2={s.sx(front)} y1={s.box.top} y2={s.box.bottom} />
      {/if}
    {/snippet}
  </Plot>
  <p class="widget-hint axis-note">Bar height: the length of the gradient as a power of 10 (0 means length 1). The right-hand bar is at the output of the last block, the left-hand bar is at the input of the first. The pass travels right to left. {#if skip}Skip on: the long arrow is the direct path and the small arcs are the skips around each block; the dashed line is the length that the direct path alone delivers.{:else}Skip off: every block multiplies the gradient by its own factor.{/if} A small triangle on a bar means the value is off the scale.</p>

  <ul class="readouts">
    <li><span>Gradient at the output</span><b class="g" data-testid="rf-out">{num(outLen)}</b></li>
    <li><span>Gradient at the input</span><b class="g" data-testid="rf-in">{finished ? num(inLen) : '…'}</b></li>
    <li><span>Input ÷ output</span><b class="g" data-testid="rf-ratio">{finished ? num(ratio) : '…'}</b></li>
    <li><span>Loss before training</span><b data-testid="rf-loss0">{num(result.loss)}</b></li>
  </ul>
  <p class="status" data-testid="rf-verdict" aria-live="polite">{finished ? verdict : 'The gradient is travelling back from the output…'}</p>

  <h4 class="sub">Train it: plain against residual</h4>
  <p class="widget-hint">Same depth, same starting weights, same {B} made-up points, {STEPS} steps of plain gradient descent with learning rate:</p>
  <div class="widget-row" role="group" aria-label="Learning rate">
    {#each LRS as r (r)}
      <button type="button" class="btn btn-small" class:active={lr === r} aria-pressed={lr === r} data-testid={`rf-lr-${r}`} onclick={() => (lr = r)}>{r}</button>
    {/each}
    <button type="button" class="btn btn-small btn-primary" data-testid="rf-train" disabled={training} onclick={train}>{training ? 'Training…' : curves ? 'Train again' : `Train ${STEPS} steps`}</button>
  </div>
  <Plot x={[0, STEPS]} y={[TLO, THI]} aspect={0.6} minHeight={220} pad={{ top: 12, right: 12, bottom: 28, left: 34 }}
    label={`Training loss on a log scale against the step, for the plain stack and the residual stack. ${curves ? `Plain: ${finalText(curves.plain)}. Residual: ${finalText(curves.res)}.` : 'Press Train to draw the curves.'}`}>
    {#snippet children(s)}
      {#if curves}
        <path class="l-plain" d={path(curves.plain, s)} />
        <path class="l-res" d={path(curves.res, s)} />
        {#each [curves.plain, curves.res] as c, k (k)}
          {#if c.losses.length > 0}
            {@const t = c.losses.length - 1}
            {#if k === 0}
              <circle class="m-plain" cx={s.sx(t)} cy={s.sy(tl(c.losses[t]))} r="4.5" />
            {:else}
              <rect class="m-res" x={s.sx(t) - 4} y={s.sy(tl(c.losses[t])) - 4} width="8" height="8" />
            {/if}
          {/if}
        {/each}
      {/if}
    {/snippet}
  </Plot>
  <p class="widget-hint axis-note">Loss as a power of 10 (0 means a loss of 1; −3 means 0.001). A curve that jumps off the top blew up and stops there.</p>
  <ul class="legend">
    <li><svg width="34" height="12" aria-hidden="true"><line x1="1" x2="33" y1="6" y2="6" class="l-plain" /><circle cx="17" cy="6" r="4" class="m-plain" /></svg> Plain stack (dashed, circle end)</li>
    <li><svg width="34" height="12" aria-hidden="true"><line x1="1" x2="33" y1="6" y2="6" class="l-res" /><rect x="13" y="2" width="8" height="8" class="m-res" /></svg> Residual stack (solid, square end)</li>
  </ul>
  <ul class="readouts">
    <li><span>Plain: loss after {STEPS} steps</span><b data-testid="rf-train-plain">{curves && !training ? finalText(curves.plain) : '…'}</b></li>
    <li><span>Residual: loss after {STEPS} steps</span><b data-testid="rf-train-res">{curves && !training ? finalText(curves.res) : '…'}</b></li>
  </ul>
  <p class="status" data-testid="rf-train-verdict" aria-live="polite">{trainedAll ? trainVerdict : training ? 'Training both stacks…' : 'Press Train to compare them.'}</p>

  <details class="tbl-wrap">
    <summary>Show the gradient length at every position</summary>
    <table class="tbl" aria-label="Gradient length per position">
      <thead><tr><th scope="col">Position</th><th scope="col" class="cg">Length</th></tr></thead>
      <tbody>
        {#each layers as i (i)}
          <tr><th scope="row">{i === 0 ? 'input' : i === blocks ? `after block ${i} (output)` : `after block ${i}`}</th><td class="cg" data-testid={`rf-t-${i}`}>{num(bars[i])}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
  <p class="widget-hint">Each block has two weight layers: <i>F</i>(<i>h</i>) = <b>W</b><sub>2</sub> relu(<b>W</b><sub>1</sub> <i>h</i>), {N} units wide. A plain block outputs <i>F</i>(<i>h</i>); a residual block outputs <i>h</i> + <i>F</i>(<i>h</i>). The gradient length is the length of ∂L/∂<i>h</i> over all {B} points. Weight scale ×1 is He&#39;s rule (P4.12). In Lite Mode, Play shows the final bars at once and training draws only the finished curves.</p>
</div>

<style>
  .rf { --gc: var(--c-grad); }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn-primary.active { color: var(--bg); }
  .seed { font-size: 0.85rem; color: var(--text-muted); align-self: center; }
  .bar { fill: var(--gc); opacity: 0.85; }
  .bar.front { opacity: 1; stroke: var(--text); stroke-width: 1.5; }
  .cap { fill: var(--gc); stroke: var(--bg-elev); stroke-width: 1; }
  .slot { fill: var(--c-axis); }
  .offs { fill: var(--text); }
  .front-line { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 4 3; }
  .skipbox { min-height: 40px; }
  .hop-main { stroke: var(--gc); stroke-width: 3; fill: none; }
  .hop-head { stroke: var(--gc); stroke-width: 3; fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .hop { stroke: var(--gc); stroke-width: 1.5; fill: none; opacity: 0.8; }
  .idline { stroke: var(--text); stroke-width: 1.5; stroke-dasharray: 6 4; }
  .axis-note { margin-bottom: 0.4rem; }
  .sub { margin: 0.9rem 0.25rem 0.2rem; font-size: 1rem; }
  .l-plain { stroke: var(--c-second); stroke-width: 2.2; stroke-dasharray: 6 4; fill: none; }
  .l-res { stroke: var(--c-value); stroke-width: 2.2; fill: none; }
  .m-plain { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1; }
  .m-res { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1; }
  .legend { list-style: none; margin: 0.2rem 0.25rem 0; padding: 0; display: grid; gap: 0.15rem; font-size: 0.88rem; }
  .legend li { display: flex; align-items: center; gap: 0.5rem; }
  .readouts { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts span { min-width: 0; }
  .readouts b { font-variant-numeric: tabular-nums; text-align: right; }
  .g { color: var(--c-grad); white-space: nowrap; }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
  .tbl-wrap { margin: 0.6rem 0.25rem 0; font-size: 0.9rem; }
  .tbl-wrap summary { cursor: pointer; min-height: 36px; display: flex; align-items: center; }
  .tbl { width: 100%; border-collapse: collapse; margin-top: 0.4rem; font-size: 0.88rem; font-variant-numeric: tabular-nums; }
  .tbl th, .tbl td { padding: 0.12rem 0.4rem; text-align: right; border-bottom: 1px solid var(--c-grid); }
  .tbl tbody th { text-align: left; font-weight: 500; }
  .cg { color: var(--c-grad); }
</style>
