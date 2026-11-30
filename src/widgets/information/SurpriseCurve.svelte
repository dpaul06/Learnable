<script lang="ts">
  // P1.E1: probability against surprise. One panel shows the curve -log p with a movable point and named events;
  // the other shows two independent events whose surprises add. Bits or nats; the probability axis starts at 1/1024.
  import Plot, { type Scales } from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt, niceTicks } from '../kit/math';
  import { placeLabels, tickRects, type LabelIn } from '../linear-algebra/labels';
  import { PMIN, U_MAX, type Base, clampP, bitsOf, natsOf, surprise, uOf, pOfU, fmtP, fmtS, oneIn, powerOfTwo, same, MODEL_RIGHT, MODEL_WRONG } from './surpriseMath';

  const EVENTS = [
    { key: 'coin', name: 'Fair coin', mark: 'coin', p: 0.5 },
    { key: 'die', name: 'Die face', mark: 'die face', p: 1 / 6 },
    { key: 'k1024', name: '1 in 1024', mark: '1 in 1024', p: PMIN },
    { key: 'right', name: 'Model right', mark: '0.99', p: MODEL_RIGHT },
    { key: 'wrong', name: 'Model wrong', mark: '0.01', p: MODEL_WRONG },
  ];
  const PAIRS = [
    { key: 'hh', name: 'Two fair coins', a: 0.5, b: 0.5 },
    { key: 'cd', name: 'Coin and die', a: 0.5, b: 1 / 6 },
    { key: 'rare', name: 'Two rare events', a: 1 / 32, b: 1 / 32 },
  ];

  let panel = $state<'one' | 'two'>('one');
  let base = $state<Base>('bits');
  let p = $state(0.5);
  let p1 = $state(0.5);
  let p2 = $state(0.25);

  const bits = $derived(bitsOf(p));
  const nats = $derived(natsOf(p));
  const here = $derived(surprise(p, base));
  const yMax = $derived(surprise(PMIN, base) * 1.06);
  const u = $derived(uOf(p));
  const n = $derived(base === 'bits' ? 'bits' : 'nats');

  const NS = 320;
  const ps = Array.from({ length: NS + 1 }, (_, i) => PMIN * Math.pow(1 / PMIN, i / NS));
  const curve = (s: Scales) => ps.map((q) => `${s.sx(q)},${s.sy(surprise(q, base))}`).join(' ');

  const setP = (v: number) => (p = clampP(v));
  const fromSlider = (v: number) => (p = pOfU(v));
  let dragging = false;
  function down(e: PointerEvent, s: Scales) {
    dragging = true;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    setP(s.toData(e).x);
    e.preventDefault();
  }
  const move = (e: PointerEvent, s: Scales) => { if (dragging) setP(s.toData(e).x); };
  function up(e: PointerEvent) {
    dragging = false;
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
  }
  // Keys move along the slider: 0.1 bit per arrow press, 1 bit (halving or doubling p) per Page key.
  function keys(e: KeyboardEvent) {
    const step = (d: number) => (p = pOfU(Math.min(U_MAX, Math.max(0, u + d))));
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') step(10);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') step(-10);
    else if (e.key === 'PageUp') step(100);
    else if (e.key === 'PageDown') step(-100);
    else if (e.key === 'Home') p = PMIN;
    else if (e.key === 'End') p = 1;
    else return;
    e.preventDefault();
  }

  function labelsFor(s: Scales) {
    const items: LabelIn[] = EVENTS.map((ev, i) => {
      const x = s.sx(ev.p), y = s.sy(surprise(ev.p, base));
      return { text: ev.mark, x, y, ang: [-0.7, -0.7, 0.5, -2.4, -0.7][i], size: 12, alt: [{ x, y, ang: -1.2 }, { x, y, ang: 0.9 }] };
    });
    const r = (x: number, y: number, h: number) => ({ l: x - h, r: x + h, t: y - h, b: y + h });
    const avoid = [...tickRects(s, [-0.035, 1.035], [-yMax * 0.045, yMax]), r(s.sx(p), s.sy(here), 16), ...EVENTS.map((ev) => r(s.sx(ev.p), s.sy(surprise(ev.p, base)), 6))];
    return placeLabels(items, s, avoid);
  }

  const status = $derived.by(() => {
    const b = fmtS(bits), nt = fmtS(nats);
    const k = powerOfTwo(p);
    if (p >= 1) return 'p = 1: the event was certain, so the surprise is 0. Hearing it tells you nothing new.';
    if (same(p, PMIN)) return `p = 1/1024: ${b} bits (${nt} nats), like ten fair coin flips all landing as guessed. The slider and the plot stop here, but the curve keeps rising without limit as p gets closer to 0. An impossible event (p = 0) would have infinite surprise.`;
    if (same(p, MODEL_RIGHT)) return `A model that gave 0.99 to the true answer is hardly surprised: ${b} bits (${nt} nats). A confident correct prediction costs almost nothing.`;
    if (same(p, MODEL_WRONG)) return `A model that gave the true answer only 0.01 is very surprised: ${b} bits (${nt} nats), the same as about 6.6 fair coin flips all landing as guessed. A confident wrong prediction is expensive.`;
    if (k >= 1) return `p = 1/${2 ** k}: exactly ${k} bit${k === 1 ? '' : 's'} (${nt} nats). Each halving of the probability adds 1 bit, which is ${fmt(Math.LN2, 3)} nats.`;
    if (p >= 0.9) return `A likely event (p = ${fmtP(p)}) is not very surprising: ${b} bits (${nt} nats).`;
    if (p < 0.02) return `A rare event (p = ${fmtP(p)}) is very surprising: ${b} bits (${nt} nats). Halving p adds 1 more bit, so the curve climbs slowly but never levels off.`;
    return `p = ${fmtP(p)} gives ${b} bits (${nt} nats). Doubling or halving p moves the surprise by exactly 1 bit.`;
  });

  // Two independent events.
  const b1 = $derived(surprise(p1, base)), b2 = $derived(surprise(p2, base));
  const pBoth = $derived(p1 * p2);
  const bothDirect = $derived(surprise(pBoth, base));
  const SCALE = $derived(base === 'bits' ? 20 : 20 * Math.LN2);
  const ticks = $derived(niceTicks(0, SCALE, 5));
  const pct = (x: number) => `${Math.min(100, (x / SCALE) * 100)}%`;
  const bothBits = $derived(bitsOf(p1) + bitsOf(p2));
  const status2 = $derived.by(() => {
    const sum = `${fmtS(b1)} + ${fmtS(b2)} = ${fmtS(b1 + b2)} ${n}`;
    if (p1 >= 1 && p2 >= 1) return 'Both events are certain: 0 + 0 = 0. Nothing is learned.';
    if (p1 >= 1 || p2 >= 1) return `A certain event (p = 1) adds 0, so the pair is exactly as surprising as the other event alone: ${fmtS(b1 + b2)} ${n}.`;
    return `If the two events are independent, P(both) = ${fmtP(p1)} × ${fmtP(p2)} = ${fmtP(pBoth)}, and the surprises add: ${sum}, which equals −log of ${fmtP(pBoth)} computed directly. Together they are like ${fmt(bothBits, 2)} fair coin flips. This adding needs independence.`;
  });
</script>

<div class="widget sc" data-panel={panel} data-base={base} data-p={String(p)}>
  <p class="widget-title">Probability and surprise</p>

  <div class="widget-row" role="group" aria-label="Panel">
    <button type="button" class="btn btn-small" class:active={panel === 'one'} aria-pressed={panel === 'one'} data-testid="sc-panel-one" onclick={() => (panel = 'one')}>One event</button>
    <button type="button" class="btn btn-small" class:active={panel === 'two'} aria-pressed={panel === 'two'} data-testid="sc-panel-two" onclick={() => (panel = 'two')}>Two independent events</button>
  </div>
  <div class="widget-row" role="group" aria-label="Units">
    <span class="lab">Units:</span>
    <button type="button" class="btn btn-small" class:active={base === 'bits'} aria-pressed={base === 'bits'} data-testid="sc-base-bits" onclick={() => (base = 'bits')}>Bits (log base 2)</button>
    <button type="button" class="btn btn-small" class:active={base === 'nats'} aria-pressed={base === 'nats'} data-testid="sc-base-nats" onclick={() => (base = 'nats')}>Nats (natural log)</button>
  </div>

  {#if panel === 'one'}
    <div class="widget-row chips" role="group" aria-label="Named events">
      {#each EVENTS as ev (ev.key)}
        <button type="button" class="btn btn-small" class:active={same(p, ev.p)} aria-pressed={same(p, ev.p)} data-testid={`sc-ev-${ev.key}`} onclick={() => setP(ev.p)}>{ev.name}</button>
      {/each}
    </div>

    <Plot x={[-0.035, 1.035]} y={[-yMax * 0.045, yMax]} aspect={0.66} minHeight={210} maxHeight={320} grid={false}
      pad={{ top: 12, right: 16, bottom: 26, left: 42 }}
      label={`The surprise of an event, minus the log of its probability p in ${n}, for p from 1 in 1024 to 1. The curve is 0 at p = 1 and rises steeply as p gets small. The chosen point is p = ${fmtP(p)}, ${fmtS(here)} ${n}.`}>
      {#snippet children(s)}
        <polyline class="curve" points={curve(s)} />
        <line class="drop" x1={s.sx(p)} x2={s.sx(p)} y1={s.sy(here)} y2={s.box.bottom} />
        <line class="drop" x1={s.box.left} x2={s.sx(p)} y1={s.sy(here)} y2={s.sy(here)} />
        {#each EVENTS as ev (ev.key)}
          <circle class={`mk mk-${ev.key}`} cx={s.sx(ev.p)} cy={s.sy(surprise(ev.p, base))} r="4.5" />
        {/each}
        {#each labelsFor(s) as l (l.text)}
          <text class="mlab" x={l.x} y={l.y} text-anchor="middle">{l.text}</text>
        {/each}
        <rect class="grab" data-testid="sc-grab" x={s.box.left} y={s.box.top} width={s.box.right - s.box.left} height={s.box.bottom - s.box.top}
          onpointerdown={(e) => down(e, s)} onpointermove={(e) => move(e, s)} onpointerup={up} onpointercancel={up} />
        <g class="handle" role="slider" tabindex="0" data-testid="sc-handle" aria-label="Probability p" aria-valuemin={PMIN} aria-valuemax="1" aria-valuenow={p}
          aria-valuetext={`p = ${fmtP(p)}, surprise ${fmtS(here)} ${n}`} onkeydown={keys}>
          <circle class="ring" cx={s.sx(p)} cy={s.sy(here)} r="14" />
          <circle class="face" cx={s.sx(p)} cy={s.sy(here)} r="8" />
        </g>
      {/snippet}
    </Plot>
    <p class="legend">Horizontal: probability p, from 1 in 1024 (about 0.001) to 1. Vertical: surprise, {base === 'bits' ? '−log₂ p in bits' : '−ln p in nats'}. The curve does not stop at the left edge; the plot does.</p>

    <div class="widget-controls">
      <Slider label="Probability p (slider is linear in bits)" value={Math.round(u)} min={0} max={U_MAX} step={1} oninput={fromSlider} format={() => fmtP(p)} />
    </div>

    <div class="readouts two" data-testid="sc-readouts">
      <div>p = <b data-testid="sc-p">{fmtP(p)}</b></div>
      <div>one in 1/p: <b data-testid="sc-onein">{oneIn(p)}</b></div>
      <div>surprise in bits = <b data-testid="sc-bits">{fmtS(bits)}</b></div>
      <div>surprise in nats = <b data-testid="sc-nats">{fmtS(nats)}</b></div>
      <div class="full">like <b data-testid="sc-flips">{fmt(bits, 2)}</b> fair coin flips, each landing as guessed (a whole number only when p is a power of 1/2)</div>
    </div>
    <p class="status" data-testid="sc-status" aria-live="polite">{status}</p>
    <p class="widget-hint">Drag on the plot, or focus the dot and use the arrow keys (0.1 bit per press; Page Up and Page Down move 1 bit, which doubles or halves p; Home and End jump to 1 in 1024 and 1).</p>
  {:else}
    <div class="widget-row chips" role="group" aria-label="Pairs of events">
      {#each PAIRS as pr (pr.key)}
        <button type="button" class="btn btn-small" class:active={same(p1, pr.a) && same(p2, pr.b)} aria-pressed={same(p1, pr.a) && same(p2, pr.b)} data-testid={`sc-pair-${pr.key}`} onclick={() => { p1 = pr.a; p2 = pr.b; }}>{pr.name}</button>
      {/each}
    </div>
    <div class="widget-controls two">
      <Slider label="Event 1: probability p₁" value={Math.round(uOf(p1))} min={0} max={U_MAX} step={1} oninput={(v) => (p1 = pOfU(v))} format={() => fmtP(p1)} />
      <Slider label="Event 2: probability p₂" value={Math.round(uOf(p2))} min={0} max={U_MAX} step={1} oninput={(v) => (p2 = pOfU(v))} format={() => fmtP(p2)} />
    </div>

    <div class="bars" data-testid="sc-bars">
      <div class="row">
        <div class="name"><span>Event 1 alone</span><b class="c1" data-testid="sc-i1">{fmtS(b1)} {n}</b></div>
        <div class="track" role="img" aria-label={`Event 1: ${fmtS(b1)} ${n}`}><span class="seg s1" style:width={pct(b1)}></span></div>
      </div>
      <div class="row">
        <div class="name"><span>Event 2 alone</span><b class="c2" data-testid="sc-i2">{fmtS(b2)} {n}</b></div>
        <div class="track" role="img" aria-label={`Event 2: ${fmtS(b2)} ${n}`}><span class="seg s2" style:width={pct(b2)}></span></div>
      </div>
      <div class="row">
        <div class="name"><span>Stacked: I₁ + I₂</span><b data-testid="sc-sum">{fmtS(b1 + b2)} {n}</b></div>
        <div class="track" role="img" aria-label={`Event 1 then event 2 stacked: ${fmtS(b1 + b2)} ${n}`}><span class="seg s1" style:width={pct(b1)}></span><span class="seg s2" style:width={pct(b2)}></span></div>
      </div>
      <div class="row">
        <div class="name"><span>Both: −log of p₁ × p₂ = {fmtP(pBoth)}</span><b data-testid="sc-both">{fmtS(bothDirect)} {n}</b></div>
        <div class="track" role="img" aria-label={`Both together, computed from the product of the probabilities: ${fmtS(bothDirect)} ${n}`}><span class="seg s3" style:width={pct(bothDirect)}></span></div>
      </div>
      <div class="axis" aria-hidden="true">
        {#each ticks as t (t)}<span style:left={pct(t)}>{fmt(t)}</span>{/each}
      </div>
      <p class="legend">Horizontal: surprise in {n}, from 0 to {fmt(SCALE, 2)}. The last two bars always have the same length.</p>
    </div>

    <div class="readouts two" data-testid="sc-readouts2">
      <div>p₁ = <b>{fmtP(p1)}</b> ({oneIn(p1)})</div>
      <div>p₂ = <b>{fmtP(p2)}</b> ({oneIn(p2)})</div>
      <div>P(both) = p₁ × p₂ = <b data-testid="sc-pboth">{fmtP(pBoth)}</b></div>
      <div>both are like <b data-testid="sc-flips2">{fmt(bothBits, 2)}</b> fair coin flips</div>
    </div>
    <p class="status" data-testid="sc-status2" aria-live="polite">{status2}</p>
    <p class="widget-hint">The two events must be independent for P(both) to equal p₁ × p₂. If they depend on each other, P(both) = p₁ × P(event 2 given event 1), and the second surprise is measured after the first is known.</p>
  {/if}
</div>

<style>
  .active { border-color: var(--accent); background: var(--accent-soft); }
  .lab { font-size: 0.875rem; font-weight: 600; color: var(--text-muted); }
  .chips { margin-top: 0.5rem; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .drop { stroke: var(--c-value); stroke-width: 1.25; stroke-dasharray: 3 4; }
  .mk { stroke: var(--bg-elev); stroke-width: 1.5; fill: var(--c-neutral); }
  .mk-right { fill: var(--c-good); }
  .mk-wrong { fill: var(--c-bad); }
  .mlab { fill: var(--text-muted); font-size: 12px; font-weight: 600; }
  .grab { fill: transparent; cursor: crosshair; }
  .handle { pointer-events: none; outline: none; }
  .handle .face { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2.5; }
  .handle .ring { fill: none; stroke: transparent; stroke-width: 3; }
  .handle:focus-visible .ring { stroke: var(--text); }
  .legend { margin: 0.2rem 0.25rem 0.4rem; font-size: 0.82rem; color: var(--text-muted); }
  .readouts div { overflow-wrap: anywhere; }
  .readouts b { color: var(--c-value); }
  .bars { margin: 0.7rem 0.25rem 0.2rem; padding: 0 0.9rem; display: grid; gap: 0.55rem; position: relative; }
  .name { display: flex; justify-content: space-between; gap: 0.6rem; flex-wrap: wrap; font-size: 0.85rem; color: var(--text-muted); }
  .name b { color: var(--text); font-variant-numeric: tabular-nums; }
  .name b.c1 { color: var(--c-value); }
  .name b.c2 { color: var(--c-second); }
  .track { height: 22px; background: var(--bg-sunken); border-radius: 4px; display: flex; overflow: hidden; }
  .seg { display: block; height: 100%; min-width: 0; }
  .s1 { background: var(--c-value); }
  .s2 { background: var(--c-second); }
  .s3 { background: repeating-linear-gradient(45deg, var(--c-neutral) 0 5px, color-mix(in srgb, var(--c-neutral) 35%, transparent) 5px 10px); }
  .axis { position: relative; height: 1.1rem; font-size: 0.75rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .axis span { position: absolute; transform: translateX(-50%); }
  .bars .legend { margin: 0; }
</style>
