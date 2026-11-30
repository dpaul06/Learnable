<script lang="ts">
  // P1.B4 signature widget: the unit ball of the p-norm, morphing with p, and a draggable vector whose norms are shown.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { draggable } from '../kit/drag';
  import { arrowGeometry, clamp, fmt, snap } from '../kit/math';
  import { placeLabels, tickRects } from './labels';
  import { ballPoints, pnorm, type V } from './norms';

  const LIM = 1.75;
  let v = $state<V>({ x: 0.75, y: 0.5 });
  let s = $state(50); // slider position: p = 1 / (1 − s/100); s = 100 means ∞
  let low = $state(false); // allow p below 1 (not a norm)

  const p = $derived(s >= 100 ? Infinity : 1 / (1 - s / 100));
  const pText = $derived(p === Infinity ? '∞' : fmt(p, 2));
  const pLabel = $derived((p === 1 ? 'L1' : p === 2 ? 'L2' : p === Infinity ? 'L∞' : 'Lp'));

  const n1 = $derived(pnorm(v, 1));
  const n2 = $derived(pnorm(v, 2));
  const ni = $derived(pnorm(v, Infinity));
  const np_ = $derived(pnorm(v, p));

  const place = (x: number, y: number): V => ({ x: clamp(snap(x, 0.25), -LIM, LIM), y: clamp(snap(y, 0.25), -LIM, LIM) });
  const pts = (list: V[], sx: (x: number) => number, sy: (y: number) => number) => list.map((q) => `${sx(q.x)},${sy(q.y)}`).join(' ');

  const zero = $derived(v.x === 0 && v.y === 0);
  const status = $derived.by(() => {
    const where = zero
      ? 'The zero vector is the centre of the ball: its norm is 0 in every p.'
      : Math.abs(np_ - 1) < 1e-9
        ? `${pLabel === 'Lp' ? 'This p-norm' : 'The ' + pLabel + ' norm'} of v is exactly 1, so the tip sits on the edge of the unit ball.`
        : np_ < 1
          ? `The ${pLabel === 'Lp' ? 'p-' : pLabel + ' '}norm of v is ${fmt(np_, 3)}, less than 1, so the tip is inside the unit ball.`
          : `The ${pLabel === 'Lp' ? 'p-' : pLabel + ' '}norm of v is ${fmt(np_, 3)}, more than 1, so the tip is outside the unit ball.`;
    if (p < 1) return where + ' With p below 1 this is not a true norm: the ball is pinched in (not convex) and the triangle inequality fails.';
    return where;
  });

  function setP(kind: 'l1' | 'l2' | 'linf') {
    s = kind === 'l1' ? 0 : kind === 'l2' ? 50 : 100;
  }
  function toggleLow(on: boolean) {
    low = on;
    if (!on && s < 0) s = 0;
  }

  function keyMove(e: KeyboardEvent) {
    const step = 0.25;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    v = place(v.x + m[0], v.y + m[1]);
  }
</script>

<div class="widget nb-widget">
  <p class="widget-title">Drag the tip of <span class="c-value">v</span>, and slide <i>p</i> from 1 to ∞</p>
  <div class="square">
    <Plot x={[-2, 2]} y={[-2, 2]} aspect={1} maxHeight={480} axesAtZero pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`The unit ball of the ${pLabel === 'Lp' ? 'p' : pLabel} norm with p = ${pText}. Vector v is (${fmt(v.x)}, ${fmt(v.y)}): L1 norm ${fmt(n1, 3)}, L2 norm ${fmt(n2, 3)}, L-infinity norm ${fmt(ni, 3)}.`}>
      {#snippet children(sc)}
        {@const o = { x: sc.sx(0), y: sc.sy(0) }}
        {@const tip = { x: sc.sx(v.x), y: sc.sy(v.y) }}
        <!-- reference outlines for L1, L2, L-infinity -->
        <polygon class="ref r1" points={pts(ballPoints(1), sc.sx, sc.sy)} />
        <polygon class="ref r2" points={pts(ballPoints(2), sc.sx, sc.sy)} />
        <polygon class="ref ri" points={pts(ballPoints(Infinity), sc.sx, sc.sy)} />
        <!-- the current unit ball -->
        <polygon class="ball" data-testid="nb-ball" points={pts(ballPoints(p), sc.sx, sc.sy)} />
        <!-- the ball of the same size as v's norm: v's tip sits exactly on it -->
        {#if !zero && np_ > 0}
          <polygon class="same" points={pts(ballPoints(p, np_), sc.sx, sc.sy)} />
        {/if}
        {@const g = arrowGeometry(o.x, o.y, tip.x, tip.y, 12)}
        <line {...g.shaft} class="vec" />
        <polygon points={g.head} fill="var(--c-value)" />
        <circle cx={o.x} cy={o.y} r="4" fill="var(--text)" />
        {#each placeLabels([{ text: 'v', x: tip.x, y: tip.y, ang: zero ? -Math.PI / 4 : Math.atan2(tip.y - o.y, tip.x - o.x), size: 18 }], sc, tickRects(sc, [-2, 2], [-2, 2])) as l (l.text)}
          <text class="lbl" x={l.x} y={l.y} text-anchor="middle" fill="var(--c-value)" data-testid="nb-label">{l.text}</text>
        {/each}
        <g class="handle" tabindex="0" role="button" data-testid="nb-handle"
          aria-label={`Tip of vector v at (${fmt(v.x)}, ${fmt(v.y)}). Drag, or use the arrow keys to move it.`}
          onkeydown={keyMove}
          {@attach draggable(() => sc, (x, y) => { v = place(x, y); })}>
          <circle cx={tip.x} cy={tip.y} r="22" fill="transparent" />
          <circle class="handle-ring" cx={tip.x} cy={tip.y} r="8" fill="var(--bg-elev)" stroke="var(--c-value)" stroke-width="2.5" />
        </g>
      {/snippet}
    </Plot>
  </div>

  <div class="sliderwrap">
    <Slider label="p (the shape of the ball)" bind:value={s} min={low ? -100 : 0} max={100} step={1} format={() => (p === Infinity ? 'p = ∞' : `p = ${pText}`)} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="nb-l1" class:active={p === 1} onclick={() => setP('l1')}>p = 1 (L1)</button>
    <button type="button" class="btn btn-small" data-testid="nb-l2" class:active={p === 2} onclick={() => setP('l2')}>p = 2 (L2)</button>
    <button type="button" class="btn btn-small" data-testid="nb-linf" class:active={p === Infinity} onclick={() => setP('linf')}>p = ∞ (L∞)</button>
    <label class="chk"><input type="checkbox" checked={low} data-testid="nb-low" onchange={(e) => toggleLow(e.currentTarget.checked)} /> Also allow p below 1</label>
  </div>

  <div class="readouts two">
    <div class="full"><span class="c-value"><b>v</b></span> = ({fmt(v.x)}, {fmt(v.y)})</div>
    <div data-testid="nb-n1">L1 = |{fmt(v.x)}| + |{fmt(v.y)}| = {fmt(n1, 3)}</div>
    <div data-testid="nb-n2">L2 = √({fmt(v.x * v.x, 4)} + {fmt(v.y * v.y, 4)}) = {fmt(n2, 3)}</div>
    <div data-testid="nb-ninf">L∞ = max(|{fmt(v.x)}|, |{fmt(v.y)}|) = {fmt(ni, 3)}</div>
    <div data-testid="nb-np">p = {pText}: norm of v = {fmt(np_, 3)}</div>
  </div>
  <p class="status" data-testid="nb-status" aria-live="polite">{status}</p>
  <p class="widget-hint">The grey shape is the <b>unit ball</b> for the chosen <i>p</i>: every point whose norm is exactly 1. The dashed grey outlines are always the L1 diamond, the L2 circle and the L∞ square. The dashed <span class="c-value">blue</span> outline is the same shape scaled up or down until it passes through the tip of <span class="c-value">v</span>.</p>
</div>

<style>
  .square { max-width: 480px; margin: 0 auto; }
  .ref { fill: none; stroke: var(--c-neutral); stroke-width: 1.25; stroke-dasharray: 3 4; opacity: 0.8; }
  .ball { fill: color-mix(in srgb, var(--c-neutral) 22%, transparent); stroke: var(--text); stroke-width: 2.5; stroke-linejoin: round; }
  .same { fill: none; stroke: var(--c-value); stroke-width: 2; stroke-dasharray: 7 5; stroke-linejoin: round; }
  .vec { stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; }
  .lbl { font-weight: 800; font-style: italic; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; font-size: 18px; }
  .sliderwrap { margin-top: 0.6rem; max-width: 520px; }
  .chk { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 36px; cursor: pointer; }
  .chk input { width: 1.1rem; height: 1.1rem; accent-color: var(--accent); }
  .btn.active { background: var(--accent); border-color: var(--accent); color: var(--bg); }
</style>
