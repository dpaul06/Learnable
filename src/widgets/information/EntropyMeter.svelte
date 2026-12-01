<script lang="ts">
  // P1.E2: reshape a distribution and watch its entropy. Panel one: bars you drag (the others share what is left, so the
  // probabilities always sum to 1), the surprise and the contribution of each outcome, and an entropy meter against log2 K.
  // Panel two: the entropy of a two-outcome source, H(p), with a draggable p.
  import Plot, { type Scales } from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { fmtS } from './surpriseMath';
  import {
    KMIN, KMAX, LETTERS, EPS, PRESETS, termBits, surpriseBits, entropyBits, binaryEntropy, setBar, resizeTo, uniform, sameDist,
    fmtProb, isPowerOfHalf,
  } from './entropyMath';

  let panel = $state<'bars' | 'coin'>('bars');
  let p = $state<number[]>([0.5, 0.25, 0.125, 0.125]);
  let q = $state(0.9); // the coin's probability of heads (panel two)

  const k = $derived(p.length);
  const H = $derived(entropyBits(p));
  const Hn = $derived(H * Math.LN2);
  const maxH = $derived(Math.log2(k));
  const eff = $derived(Math.pow(2, H));
  const METER_MAX = 3; // log2 of 8, the largest K
  const zeros = $derived(p.filter((x) => x <= EPS).length);
  const nz = $derived(k - zeros);
  const certain = $derived(p.some((x) => x >= 1 - EPS));
  const flat = $derived(p.filter((x) => x > EPS).every((x) => Math.abs(x - 1 / nz) < 1e-6));
  const allHalves = $derived(p.every((x) => x <= EPS || isPowerOfHalf(x)));

  // ---- bar chart geometry (own SVG so the x axis can carry letters instead of numbers) ----
  const PAD = { left: 34, right: 8, top: 22, bottom: 24 };
  const CH = 232;
  let W = $state(320);
  let svg: SVGSVGElement | undefined = $state();
  const bottom = CH - PAD.bottom;
  const plotW = $derived(Math.max(60, W - PAD.left - PAD.right));
  const cw = $derived(plotW / k);
  const sy = (v: number) => bottom - v * (bottom - PAD.top);
  const cx = (i: number) => PAD.left + (i + 0.5) * cw;

  const snap01 = (v: number) => Math.round(v * 100) / 100;
  function set(i: number, h: number) { p = setBar(p, i, h); }
  let dragIdx = $state(-1);
  function at(e: PointerEvent) {
    const r = svg!.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const py = ((e.clientY - r.top) / r.height) * CH;
    return { i: Math.min(k - 1, Math.max(0, Math.floor((px - PAD.left) / cw))), h: (bottom - py) / (bottom - PAD.top) };
  }
  function down(e: PointerEvent) {
    const a = at(e);
    dragIdx = a.i;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    set(a.i, snap01(a.h));
    e.preventDefault();
  }
  const move = (e: PointerEvent) => { if (dragIdx >= 0) set(dragIdx, snap01(at(e).h)); };
  function up(e: PointerEvent) {
    dragIdx = -1;
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
  }
  function keys(e: KeyboardEvent, i: number) {
    const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.01 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.01 : e.key === 'PageUp' ? 0.1 : e.key === 'PageDown' ? -0.1 : 0;
    if (d) set(i, p[i] + d);
    else if (e.key === 'Home') set(i, 0);
    else if (e.key === 'End') set(i, 1);
    else return;
    e.preventDefault();
  }
  const setK = (v: number) => { p = resizeTo(p, Math.round(v)); };

  const status = $derived.by(() => {
    const h = fmtS(H);
    if (certain) return `All the probability is on one outcome, so H = 0 bits. Nothing is uncertain: you would not need to ask or send anything.`;
    if (flat && zeros === 0) return `All ${k} outcomes are equally likely, so H = log₂ ${k} = ${fmtS(maxH)} bits, the largest entropy possible with ${k} outcomes. The effective number of outcomes 2^H is ${k}.`;
    if (flat) return `${zeros} bar${zeros === 1 ? ' has' : 's have'} p = 0 and add${zeros === 1 ? 's' : ''} nothing to H (0 × log 0 is taken as 0). The other ${nz} are equally likely, so H = log₂ ${nz} = ${h} bits, just as if the empty bars were not there. The maximum for K = ${k} would need all ${k} bars equal.`;
    const z = zeros > 0 ? `${zeros} bar${zeros === 1 ? ' has' : 's have'} p = 0 and add${zeros === 1 ? 's' : ''} 0 to H. ` : '';
    const dy = allHalves ? ' Every probability is a power of ½, so each surprise is a whole number of bits and the best code spends exactly H bits per symbol on average.' : '';
    return `${z}H = ${h} bits, which is ${fmt((H / maxH) * 100, 0)}% of the maximum log₂ ${k} = ${fmtS(maxH)}. The flatter the bars, the closer to the maximum; the more one bar dominates, the closer to 0.${dy}`;
  });

  // ---- panel two: the binary entropy function ----
  const NS = 200;
  const bcurve = (s: Scales) => Array.from({ length: NS + 1 }, (_, i) => `${s.sx(i / NS)},${s.sy(binaryEntropy(i / NS))}`).join(' ');
  const Hq = $derived(binaryEntropy(q));
  const setQ = (v: number) => (q = Math.min(1, Math.max(0, Math.round(v * 100) / 100)));
  let qDrag = false;
  function qdown(e: PointerEvent, s: Scales) {
    qDrag = true;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setQ(s.toData(e).x);
    e.preventDefault();
  }
  const qmove = (e: PointerEvent, s: Scales) => { if (qDrag) setQ(s.toData(e).x); };
  function qup(e: PointerEvent) { qDrag = false; (e.currentTarget as Element).releasePointerCapture?.(e.pointerId); }
  function qkeys(e: KeyboardEvent) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') setQ(q + 0.01);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') setQ(q - 0.01);
    else if (e.key === 'PageUp') setQ(q + 0.1);
    else if (e.key === 'PageDown') setQ(q - 0.1);
    else if (e.key === 'Home') setQ(0);
    else if (e.key === 'End') setQ(1);
    else return;
    e.preventDefault();
  }
  const QCHIPS = [0.5, 0.9, 0.99, 0.1];
  const qstatus = $derived.by(() => {
    const h = fmtS(Hq);
    if (q <= EPS || q >= 1 - EPS) return `p = ${q}: the result is certain, so H = 0 bits. The impossible outcome has p = 0 and adds nothing (0 × log 0 is taken as 0).`;
    if (Math.abs(q - 0.5) < 1e-9) return 'p = 0.5: a fair coin, the most uncertain a two-outcome source can be. H = 1 bit, the top of the curve.';
    const tail = q < 0.5 ? `The curve is symmetric: swapping heads and tails (p and 1 − p) gives the same H.` : `The curve is symmetric: H(${q}) equals H(${fmtS(1 - q)}).`;
    return `H(${q}) = ${h} bits. A skewed coin is easier to predict than a fair one, so its average surprise is lower. ${tail}`;
  });

  // With more than 5 bars the labels sit close together on a phone, so they use 2 decimals.
  const fmtProb2 = (v: number) => { if (v <= 1e-12) return '0'; const t = String(+v.toFixed(2)); return t === '0' ? '<0.01' : t; };
</script>

<div class="widget em" data-panel={panel} data-h={String(H)} data-k={String(k)}>
  <p class="widget-title">Reshape a distribution, watch the entropy</p>
  <div class="widget-row" role="group" aria-label="Panel">
    <button type="button" class="btn btn-small" class:active={panel === 'bars'} aria-pressed={panel === 'bars'} data-testid="em-panel-bars" onclick={() => (panel = 'bars')}>Bars: K outcomes</button>
    <button type="button" class="btn btn-small" class:active={panel === 'coin'} aria-pressed={panel === 'coin'} data-testid="em-panel-coin" onclick={() => (panel = 'coin')}>One coin: H(p)</button>
  </div>

  {#if panel === 'bars'}
    <div class="widget-row chips" role="group" aria-label="Presets">
      {#each PRESETS as pr (pr.key)}
        <button type="button" class="btn btn-small" class:active={sameDist(p, pr.p)} aria-pressed={sameDist(p, pr.p)} data-testid={`em-pre-${pr.key}`} onclick={() => (p = [...pr.p])}>{pr.name}</button>
      {/each}
    </div>
    <div class="widget-controls">
      <Slider label="Number of outcomes K" value={k} min={KMIN} max={KMAX} step={1} oninput={setK} format={(v) => String(Math.round(v))} />
    </div>

    <div class="chart" bind:clientWidth={W}>
      <svg bind:this={svg} viewBox={`0 0 ${W} ${CH}`} width="100%" height={CH} role="group"
        aria-label={`Bar chart of ${k} probabilities that sum to 1. Drag a bar, or focus it and use the arrow keys.`}>
        {#each [0, 0.5, 1] as t (t)}
          <line class="grid" x1={PAD.left} x2={W - PAD.right} y1={sy(t)} y2={sy(t)} />
          <text class="yt" x={PAD.left - 6} y={sy(t) + 4} text-anchor="end">{t}</text>
        {/each}
        {#each p as v, i (i)}
          <rect class="bar" class:drag={dragIdx === i} class:zero={v <= EPS} x={cx(i) - cw * 0.35} y={v <= EPS ? bottom - 2 : sy(v)} width={cw * 0.7} height={v <= EPS ? 2 : v * (bottom - PAD.top)} />
          <text class="pl" x={cx(i)} y={sy(v) - 5} text-anchor="middle">{k > 5 ? fmtProb2(v) : fmtProb(v)}</text>
          <text class="let" x={cx(i)} y={CH - 6} text-anchor="middle">{LETTERS[i]}</text>
        {/each}
        <rect class="grab" data-testid="em-grab" x={PAD.left} y={PAD.top - 12} width={plotW} height={bottom - PAD.top + 12}
          onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} />
        {#each p as v, i (i)}
          <g class="hand" role="slider" tabindex="0" data-testid={`em-bar-${i}`} aria-label={`Probability of outcome ${LETTERS[i]}`}
            aria-orientation="vertical" aria-valuemin="0" aria-valuemax="1" aria-valuenow={v}
            aria-valuetext={`${LETTERS[i]}: p = ${fmtProb(v)}, surprise ${v <= EPS ? 'infinite' : fmtS(surpriseBits(v)) + ' bits'}`}
            onkeydown={(e) => keys(e, i)}>
            <rect class="ring" x={cx(i) - cw / 2 + 1} y={PAD.top - 12} width={cw - 2} height={bottom - PAD.top + 12} rx="3" />
          </g>
        {/each}
      </svg>
    </div>
    <p class="legend">Vertical: probability. Letters are the outcomes. Dragging one bar rescales the others so that the probabilities always add up to 1.</p>

    <div class="rowcap">Surprise −log₂ p in bits (a bar with p = 0 would be infinitely surprising)</div>
    <div class="cells" style:margin-left={`${PAD.left}px`} style:margin-right={`${PAD.right}px`} style:grid-template-columns={`repeat(${k}, 1fr)`} data-testid="em-surprise">
      {#each p as v, i (i)}<span>{v <= EPS ? '∞' : fmt(surpriseBits(v), 2)}</span>{/each}
    </div>
    <div class="rowcap">Contribution p × surprise, in bits (these add up to H)</div>
    <div class="cells" style:margin-left={`${PAD.left}px`} style:margin-right={`${PAD.right}px`} style:grid-template-columns={`repeat(${k}, 1fr)`} data-testid="em-terms">
      {#each p as v, i (i)}<span>{fmt(termBits(v), k > 5 ? 2 : 3)}</span>{/each}
    </div>

    <div class="rowcap">Entropy meter, in bits (full width is 3 bits; the line marks the maximum log₂ {k} = {fmtS(maxH)})</div>
    <div class="meter" role="img" aria-label={`Entropy ${fmtS(H)} bits; the maximum for ${k} outcomes is ${fmtS(maxH)} bits`}>
      <div class="track">
        {#each p as v, i (i)}<span class="seg" class:alt={i % 2 === 1} style:width={`${(termBits(v) / METER_MAX) * 100}%`}></span>{/each}
        <span class="maxline" style:left={`${(maxH / METER_MAX) * 100}%`}></span>
      </div>
      <div class="ticks" aria-hidden="true">
        {#each [0, 1, 2, 3] as t (t)}<span style:left={`${(t / METER_MAX) * 100}%`}>{t}</span>{/each}
      </div>
    </div>

    <div class="readouts two" data-testid="em-readouts">
      <div>entropy H = <b data-testid="em-bits">{fmtS(H)}</b> bits</div>
      <div>in nats: <b data-testid="em-nats">{fmtS(Hn)}</b></div>
      <div>maximum log₂ K = <b data-testid="em-max">{fmtS(maxH)}</b> bits</div>
      <div>effective outcomes 2<sup>H</sup> = <b data-testid="em-eff">{fmt(eff, 2)}</b></div>
    </div>
    <p class="status" data-testid="em-status" aria-live="polite">{status}</p>
    <p class="widget-hint">Drag on the chart (it snaps to 0.01), or Tab to a bar and use the arrow keys (0.01), Page Up and Page Down (0.1), Home (0) and End (1). Raising K adds outcomes with p = 0. Lowering K removes the last ones and rescales the rest. Probabilities and surprises are rounded for display.</p>
  {:else}
    <div class="widget-row chips" role="group" aria-label="Coin presets">
      {#each QCHIPS as c (c)}
        <button type="button" class="btn btn-small" class:active={Math.abs(q - c) < 1e-9} aria-pressed={Math.abs(q - c) < 1e-9} data-testid={`em-q-${c}`} onclick={() => setQ(c)}>p = {c}</button>
      {/each}
    </div>
    <Plot x={[0, 1]} y={[-0.04, 1.22]} aspect={0.62} minHeight={210} maxHeight={320} grid={false} pad={{ top: 12, right: 14, bottom: 28, left: 38 }}
      label={`The entropy of a coin as a function of p, the probability of heads. It is 0 bits at p = 0 and p = 1, and reaches its maximum of 1 bit at p = 0.5. The chosen point is p = ${q}, ${fmtS(Hq)} bits.`}>
      {#snippet children(s)}
        <line class="maxl" x1={s.box.left} x2={s.box.right} y1={s.sy(1)} y2={s.sy(1)} />
        <polyline class="curve" points={bcurve(s)} />
        <line class="drop" x1={s.sx(q)} x2={s.sx(q)} y1={s.sy(Hq)} y2={s.box.bottom} />
        <text class="maxt" x={s.sx(0.5)} y={s.sy(1) - 12} text-anchor="middle">maximum: 1 bit</text>
        <rect class="grab" data-testid="em-qgrab" x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top}
          onpointerdown={(e) => qdown(e, s)} onpointermove={(e) => qmove(e, s)} onpointerup={qup} onpointercancel={qup} />
        <g class="qhand" role="slider" tabindex="0" data-testid="em-qhandle" aria-label="Probability of heads p" aria-valuemin="0" aria-valuemax="1" aria-valuenow={q}
          aria-valuetext={`p = ${q}, entropy ${fmtS(Hq)} bits`} onkeydown={qkeys}>
          <circle class="ring" cx={s.sx(q)} cy={s.sy(Hq)} r="14" />
          <circle class="face" cx={s.sx(q)} cy={s.sy(Hq)} r="8" />
        </g>
      {/snippet}
    </Plot>
    <p class="legend">Horizontal: p, the probability of heads. Vertical: entropy H(p) in bits. The curve is the average surprise p × (−log₂ p) + (1 − p) × (−log₂(1 − p)).</p>
    <div class="widget-controls">
      <Slider label="Probability of heads p" value={q} min={0} max={1} step={0.01} oninput={(v) => setQ(v)} format={(v) => String(+v.toFixed(2))} />
    </div>
    <div class="readouts two" data-testid="em-qreadouts">
      <div>surprise of heads: <b data-testid="em-qh">{q <= EPS ? '∞' : fmtS(surpriseBits(q))}</b> bits</div>
      <div>surprise of tails: <b data-testid="em-qt">{1 - q <= EPS ? '∞' : fmtS(surpriseBits(1 - q))}</b> bits</div>
      <div class="full">average surprise H(p) = <b data-testid="em-qbits">{fmtS(Hq)}</b> bits = <b data-testid="em-qnats">{fmtS(Hq * Math.LN2)}</b> nats</div>
    </div>
    <p class="status" data-testid="em-qstatus" aria-live="polite">{qstatus}</p>
    <p class="widget-hint">Drag on the plot (it snaps to 0.01), or focus the dot and use the arrow keys (0.01), Page Up and Page Down (0.1), Home and End (p = 0 and p = 1).</p>
  {/if}
</div>

<style>
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .chips { margin-top: 0.5rem; }
  .chart { width: 100%; }
  svg { display: block; overflow: visible; touch-action: none; user-select: none; -webkit-user-select: none; font-family: var(--font-sans); }
  .grid { stroke: var(--c-grid); stroke-width: 1; }
  .yt { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .bar { fill: var(--c-value); }
  .bar.drag { fill: color-mix(in srgb, var(--c-value) 75%, var(--text)); }
  .bar.zero { fill: var(--c-neutral); }
  .pl { fill: var(--text); font-size: 11.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .let { fill: var(--text-muted); font-size: 13px; font-weight: 700; }
  .grab { fill: transparent; cursor: ns-resize; }
  .hand { pointer-events: none; outline: none; }
  .hand .ring { fill: none; stroke: transparent; stroke-width: 2.5; }
  .hand:focus-visible .ring { stroke: var(--text); }
  .legend { margin: 0.2rem 0.25rem 0.4rem; font-size: 0.82rem; color: var(--text-muted); }
  .rowcap { margin: 0.55rem 0.25rem 0.15rem; font-size: 0.82rem; color: var(--text-muted); }
  .cells { display: grid; font-size: 0.74rem; font-variant-numeric: tabular-nums; text-align: center; }
  .cells span { white-space: nowrap; }
  .meter { margin: 0.2rem 0.6rem 0.2rem; }
  .track { position: relative; display: flex; height: 22px; background: var(--bg-sunken); border-radius: 4px; overflow: hidden; }
  .seg { display: block; height: 100%; min-width: 0; background: var(--c-value); border-right: 1px solid var(--bg-elev); }
  .seg.alt { background: color-mix(in srgb, var(--c-value) 60%, var(--bg-elev)); }
  .maxline { position: absolute; top: 0; bottom: 0; width: 0; border-left: 2px dashed var(--text); }
  .ticks { position: relative; height: 1.1rem; font-size: 0.75rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .ticks span { position: absolute; transform: translateX(-50%); }
  .readouts div { overflow-wrap: anywhere; }
  .readouts b { color: var(--c-value); }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .maxl { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 5 4; }
  .maxt { fill: var(--text-muted); font-size: 12px; font-weight: 600; }
  .drop { stroke: var(--c-value); stroke-width: 1.25; stroke-dasharray: 3 4; }
  .qhand { pointer-events: none; outline: none; }
  .qhand .face { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .qhand .ring { fill: none; stroke: transparent; stroke-width: 3; }
  .qhand:focus-visible .ring { stroke: var(--text); }
</style>
