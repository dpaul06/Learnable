<script lang="ts">
  // P1.C2: the product rule as the growth of a rectangle. Width f, height g. When x grows by dx the width grows by f'·dx and the
  // height by g'·dx. The area gains two thin strips (first order in dx) and a small corner (second order).
  import Slider from '../kit/Slider.svelte';
  import { clamp } from '../kit/math';
  import { g as num } from './numfmt';

  let f = $state(3);
  let gg = $state(2);
  let df = $state(1);
  let dg = $state(1.5);
  let dx = $state(0.5);
  let width = $state(330);

  // The view shows 0 to MAXV on both axes: the smallest of a few steps that holds the grown rectangle, so the rectangle fills the picture.
  const MAXV = $derived([1, 1.5, 2, 3, 4, 5, 6, 7.5].find((m) => m >= Math.max(f + df * dx, gg + dg * dx) * 1.08) ?? 7.5);
  const tickStep = $derived(MAXV > 5 ? 2 : MAXV > 2 ? 1 : 0.5);
  const ticks = $derived(Array.from({ length: Math.floor(MAXV / tickStep + 1e-9) + 1 }, (_, i) => +(i * tickStep).toFixed(1)));
  const size = $derived(Math.round(clamp(width, 240, 460)));
  const k = $derived((size - 34) / MAXV);          // pixels per unit
  const ox = 30, oy = $derived(size - 24);
  const X = (v: number) => ox + v * k;
  const Y = (v: number) => oy - v * k;

  const dW = $derived(df * dx);   // the extra width
  const dH = $derived(dg * dx);   // the extra height
  const A = $derived(f * gg);
  const sRight = $derived(df * gg * dx);        // f'·g·dx
  const sTop = $derived(f * dg * dx);           // f·g'·dx
  const corner = $derived(df * dg * dx * dx);   // f'·g'·dx²
  const total = $derived((f + dW) * (gg + dH) - f * gg);
  const rule = $derived(df * gg + f * dg);      // (f g)' by the product rule
  const quotientChange = $derived(total / dx);  // the change in area per unit of dx
  const share = $derived(total > 0 ? (corner / total) * 100 : 0);

  const pct = (v: number) => (v < 0.05 ? '0' : v < 10 ? v.toFixed(1) : String(Math.round(v)));
</script>

<div class="widget pr-widget" data-f={String(f)} data-g={String(gg)} data-df={String(df)} data-dg={String(dg)} data-dx={String(dx)}>
  <p class="widget-title">Product rule: a growing rectangle</p>

  <div class="pr-plot" bind:clientWidth={width}>
    <svg viewBox={`0 0 ${size} ${size}`} width="100%" height={size} role="img"
      aria-label={`A rectangle ${num(f)} wide and ${num(gg)} high, area ${num(A)}. After x grows by ${num(dx)} the width grows by ${num(dW)} and the height by ${num(dH)}. The area gains a strip of ${num(sTop)} on top, a strip of ${num(sRight)} on the right and a small corner of ${num(corner, 3)}.`}>
      <g class="axes">
        <line x1={ox} x2={size - 4} y1={oy} y2={oy} /><line x1={ox} x2={ox} y1={4} y2={oy} />
        {#each ticks as t (t)}
          <text x={X(t)} y={oy + 15} text-anchor="middle">{t}</text>
          {#if t > 0}<text x={ox - 5} y={Y(t) + 4} text-anchor="end">{t}</text>{/if}
        {/each}
      </g>
      <rect class="base" data-testid="pr-base" x={X(0)} y={Y(gg)} width={f * k} height={gg * k} />
      <rect class="strip" data-testid="pr-top" x={X(0)} y={Y(gg + dH)} width={f * k} height={dH * k} />
      <rect class="strip" data-testid="pr-right" x={X(f)} y={Y(gg)} width={dW * k} height={gg * k} />
      <rect class="corner" data-testid="pr-corner" x={X(f)} y={Y(gg + dH)} width={dW * k} height={dH * k} />
      {#if dW * k > 40 && dH * k > 14}<text class="t-corner" x={X(f + dW / 2)} y={Y(gg + dH / 2) + 4} text-anchor="middle">corner</text>{/if}
      {#if f * k > 96 && gg * k > 22}<text class="t-base" x={X(f / 2)} y={Y(gg / 2) + 5} text-anchor="middle">f · g = {num(A)}</text>{/if}
      {#if dH * k > 14 && f * k > 80}<text class="t-grad" x={X(f / 2)} y={Y(gg + dH / 2) + 4} text-anchor="middle">f · g′ · dx</text>{/if}
      {#if dW * k > 14 && gg * k > 80}<text class="t-grad rot" transform={`rotate(-90 ${X(f + dW / 2) + 4} ${Y(gg / 2)})`} x={X(f + dW / 2) + 4} y={Y(gg / 2)} text-anchor="middle">f′ · g · dx</text>{/if}
    </svg>
  </div>

  <div class="widget-controls two">
    <Slider label="f (width)" bind:value={f} min={0.5} max={4} step={0.1} digits={1} />
    <Slider label="g (height)" bind:value={gg} min={0.5} max={4} step={0.1} digits={1} />
    <Slider label="f′ (how fast the width grows per unit of x)" bind:value={df} min={0} max={3} step={0.1} digits={1} />
    <Slider label="g′ (how fast the height grows per unit of x)" bind:value={dg} min={0} max={3} step={0.1} digits={1} />
    <Slider label="dx (how far x moves)" bind:value={dx} min={0.01} max={1} step={0.01} digits={2} />
  </div>

  <div class="readouts" data-testid="pr-readouts">
    <div data-testid="pr-area">area now: f · g = {num(f)} × {num(gg)} = <b>{num(A)}</b></div>
    <div class="c-grad" data-testid="pr-top-v">top strip: f · g′ · dx = <b>{num(sTop, 4)}</b></div>
    <div class="c-grad" data-testid="pr-right-v">right strip: f′ · g · dx = <b>{num(sRight, 4)}</b></div>
    <div class="c-second" data-testid="pr-corner-v">corner: f′ · g′ · dx² = <b>{num(corner, 3)}</b></div>
    <div data-testid="pr-total">new area − old area = <b>{num(total, 5)}</b> = strips + corner (corner is {pct(share)}% of it)</div>
    <div data-testid="pr-ratio">change per unit of dx = <b>{num(quotientChange, 5)}</b> against f′ · g + f · g′ = <b>{num(rule, 5)}</b></div>
  </div>
  <p class="status" data-testid="pr-status" aria-live="polite">
    {#if total <= 0}Both rates are 0, so nothing grows. Raise f′ or g′ to see the strips and the corner.{:else if share < 5}The corner is only {pct(share)}% of the change, so the two strips are nearly all of it. Making dx smaller still shrinks the corner faster than the strips: it has dx² in it.{:else}Here the corner is {pct(share)}% of the change, easy to see. It shrinks much faster than the strips as dx gets smaller: make dx smaller and watch.{/if}
  </p>
  <p class="widget-hint">Blue is the rectangle now. Orange are the two strips that the growth adds along its edges: their areas are f′·g·dx and f·g′·dx, so their sum divided by dx is f′·g + f·g′, the product rule. Pink is the small corner, f′·g′·dx², which has a second factor of dx and disappears from the rate as dx goes to 0. The scale of the picture changes in steps so the rectangle fills most of it; labels that do not fit are left out (the numbers below always show). Here f′ and g′ are kept at 0 or more so that the rectangle only grows; the same algebra holds when a rate is negative.</p>
</div>

<style>
  .pr-plot { width: 100%; max-width: 460px; margin: 0 auto; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); overflow: hidden; }
  svg { display: block; font-family: var(--font-sans); touch-action: pan-y; }
  .axes line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .base { fill: var(--c-value); opacity: 0.35; stroke: var(--c-value); stroke-width: 2; }
  .strip { fill: var(--c-grad); opacity: 0.75; stroke: var(--c-grad); stroke-width: 1.5; }
  .corner { fill: var(--c-second); stroke: var(--c-second); stroke-width: 2; }
  .t-base { fill: var(--text); font-size: 14px; font-weight: 700; }
  .t-corner { fill: #fff; font-size: 11px; font-weight: 700; }
  .t-grad { fill: var(--text); font-size: 12px; font-weight: 700; }
  .readouts div { overflow-wrap: anywhere; }
</style>
