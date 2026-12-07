<script lang="ts">
  // Two 1-D Gaussians, "real" N(0, s^2) and "generated" N(theta, s^2). Slide theta and compare the
  // Jensen–Shannon divergence (flat once the bumps stop overlapping) with the Wasserstein-1 distance
  // (always |theta|) and their slopes. Everything is computed here in TypeScript.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { distances, jsSlope, LN2 } from './ganVariantsFns';

  let theta = $state(1);
  let sigma = $state(0.5);

  const cur = $derived(distances(theta, sigma));
  const jsSl = $derived(jsSlope(theta, sigma));
  const w1Sl = $derived(theta > 0 ? 1 : 0);

  const THETAS = Array.from({ length: 61 }, (_, i) => i * 0.1);
  const curve = $derived(THETAS.map((t) => distances(t, sigma).js));

  const dens = $derived.by(() => {
    const out: { x: number; p: number; q: number }[] = [];
    for (let x = -3; x <= 9.0001; x += 0.1) {
      const g = (m: number) => Math.exp(-0.5 * ((x - m) / sigma) ** 2) / (sigma * Math.sqrt(2 * Math.PI));
      out.push({ x, p: g(0), q: g(theta) });
    }
    return out;
  });
  const ymaxDens = $derived(Math.max(0.9, (1 / (sigma * Math.sqrt(2 * Math.PI))) * 1.3));

  function pathOf(pts: [number, number][], sx: (v: number) => number, sy: (v: number) => number) {
    return pts.map((p, i) => `${i ? 'L' : 'M'}${sx(p[0]).toFixed(1)} ${sy(p[1]).toFixed(1)}`).join('');
  }
  const jsPts = $derived(THETAS.map((t, i) => [t, curve[i]] as [number, number]));
  // Length of the little slope segment, in data units of theta.
  const SEG = 0.6;
</script>

<div class="widget ws" data-testid="ws-widget">
  <p class="widget-title">Sliding one distribution away from the other</p>
  <div class="sliders">
    <Slider label="Shift θ (generated bump moves right)" bind:value={theta} min={0} max={6} step={0.1} digits={1} />
    <Slider label="Width σ of both bumps" bind:value={sigma} min={0.3} max={1.2} step={0.1} digits={1} />
  </div>

  <p class="ptitle">The two distributions</p>
  <Plot x={[-3, 9]} y={[0, ymaxDens]} aspect={0.32} minHeight={120} maxHeight={180} xLabel="x" label={`Two bell curves of width ${fmt(sigma, 1)}: real data centred at 0 and generated data centred at ${fmt(theta, 1)}.`}>
    {#snippet children(s)}
      <path class="dp" d={pathOf(dens.map((d) => [d.x, d.p]), s.sx, s.sy)} />
      <path class="dq" d={pathOf(dens.map((d) => [d.x, d.q]), s.sx, s.sy)} />
      <text class="lab p" x={theta < 2.2 ? s.sx(0) - 6 : s.sx(0)} y={s.box.top + 11} text-anchor={theta < 2.2 ? 'end' : 'middle'}>real</text>
      <text class="lab q" x={theta < 2.2 ? s.sx(theta) + 6 : s.sx(theta)} y={s.box.top + 11} text-anchor={theta < 2.2 ? 'start' : 'middle'}>generated</text>
    {/snippet}
  </Plot>

  <p class="ptitle">Jensen–Shannon divergence (nats) as θ grows</p>
  <Plot x={[0, 6.5]} y={[0, 0.95]} aspect={0.34} minHeight={120} maxHeight={180} xLabel="θ" label={`Jensen–Shannon divergence against the shift: it rises and flattens at ln 2, about 0.693. At the current shift it is ${fmt(cur.js, 3)}.`}>
    {#snippet children(s)}
      <line class="cap" x1={s.box.left} x2={s.box.right} y1={s.sy(LN2)} y2={s.sy(LN2)} />
      <text class="lab" x={s.box.right - 4} y={s.sy(LN2) - 10} text-anchor="end">ln 2 = 0.693</text>
      <path class="curve" d={pathOf(jsPts, s.sx, s.sy)} />
      <line class="slope" x1={s.sx(theta - SEG / 2)} x2={s.sx(theta + SEG / 2)} y1={s.sy(cur.js - (jsSl * SEG) / 2)} y2={s.sy(cur.js + (jsSl * SEG) / 2)} />
      <circle class="mark" cx={s.sx(theta)} cy={s.sy(cur.js)} r="5.5" />
    {/snippet}
  </Plot>

  <div class="readouts two" data-testid="ws-readouts">
    <div>JS = <b data-testid="ws-js">{fmt(cur.js, 3)}</b> nats</div>
    <div>W₁ = <b data-testid="ws-w1">{fmt(cur.w1, 2)}</b> (always θ)</div>
    <div class="grad">slope of JS: <b data-testid="ws-jsslope">{fmt(jsSl, 3)}</b></div>
    <div class="grad">slope of W₁: <b data-testid="ws-w1slope">{theta > 0 ? '1' : '—'}</b>{#if theta === 0}&nbsp;(undefined at 0){/if}</div>
    <div class="full" data-testid="ws-note">
      {#if theta === 0}The bumps coincide, so both distances are 0.
      {:else if jsSl < 0.01}JS has gone flat: nudging the generated bump barely changes it, so a loss built on it gives the generator almost no direction. W₁ still has slope 1.
      {:else if theta >= 5.95}θ is at its largest. With bumps this wide JS still has a small slope; make them narrower to see it vanish.
      {:else}The bumps still overlap, so JS still has a slope. Slide θ to the right and watch it fade.{/if}
    </div>
  </div>
  <p class="widget-hint">The orange segment on the JS plot is its slope (gradient) with respect to θ. The real bump is blue, the generated one is pink and dashed. JS is computed on a grid of 2,801 points between −14 and 14; its slope is a central difference with step 0.01. A negative shift would mirror the picture.</p>
</div>

<style>
  .sliders { display: grid; gap: 0.3rem; }
  @media (min-width: 640px) { .sliders { grid-template-columns: 1fr 1fr; gap: 1rem; } }
  .ptitle { margin: 0.5rem 0 0.1rem; font-size: 0.88rem; font-weight: 600; }
  .dp { fill: none; stroke: var(--c-value); stroke-width: 2.5; }
  .dq { fill: none; stroke: var(--c-second); stroke-width: 2.5; stroke-dasharray: 7 4; }
  .lab { font-size: 11.5px; fill: var(--text-muted); }
  .lab.p { fill: var(--c-value); font-weight: 600; }
  .lab.q { fill: var(--c-second); font-weight: 600; }
  .cap { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 3 4; }
  .curve { fill: none; stroke: var(--text); stroke-width: 2.5; }
  .slope { stroke: var(--c-grad); stroke-width: 4; stroke-linecap: round; }
  .mark { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2.5; }
  .grad b { color: var(--c-grad); }
  .readouts div { overflow-wrap: anywhere; }
</style>
