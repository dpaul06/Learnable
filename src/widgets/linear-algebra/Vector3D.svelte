<script lang="ts">
  // P1.B1: a 3-D vector drawn with a plain SVG projection; sliders set the entries and the viewing angle.
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';

  let x = $state(3);
  let y = $state(2);
  let z = $state(2.5);
  let yaw = $state(35);

  const TILT = (25 * Math.PI) / 180;
  const S = 22;
  const W = 360, H = 330, CX = 180, CY = 175;
  const proj = (px: number, py: number, pz: number) => {
    const t = (yaw * Math.PI) / 180;
    const xr = px * Math.cos(t) - py * Math.sin(t);
    const yr = px * Math.sin(t) + py * Math.cos(t); // depth: farther points look slightly higher
    return { u: CX + S * xr, v: CY - S * (pz * Math.cos(TILT) + yr * Math.sin(TILT)) };
  };
  const P = (px: number, py: number, pz: number) => { const q = proj(px, py, pz); return `${q.u.toFixed(1)},${q.v.toFixed(1)}`; };

  const A = 4.5;
  const axes = $derived([
    { name: 'x', end: proj(A + 0.5, 0, 0), from: proj(-A, 0, 0), to: proj(A, 0, 0) },
    { name: 'y', end: proj(0, A + 0.5, 0), from: proj(0, -A, 0), to: proj(0, A, 0) },
    { name: 'z', end: proj(0, 0, A + 0.5), from: proj(0, 0, -A), to: proj(0, 0, A) },
  ]);
  const floor = $derived([[-A, -A], [A, -A], [A, A], [-A, A]].map(([a, b]) => P(a, b, 0)).join(' '));
  const tip = $derived(proj(x, y, z));
  const orig = $derived(proj(0, 0, 0));
  const len = $derived(Math.hypot(x, y, z));
</script>

<div class="widget vec3-widget">
  <p class="widget-title">A vector with three entries</p>
  <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img"
    aria-label={`A 3-D picture of the vector (${fmt(x)}, ${fmt(y)}, ${fmt(z)}) drawn as an arrow from the origin, with the three axes x, y and z.`}>
    <polygon class="floor" points={floor} />
    {#each axes as a (a.name)}
      <line class="axis" x1={a.from.u} y1={a.from.v} x2={a.to.u} y2={a.to.v} />
      <text class="axis-label" x={a.end.u} y={a.end.v + 4} text-anchor="middle">{a.name}</text>
    {/each}
    <polyline class="stairs" points={`${P(0, 0, 0)} ${P(x, 0, 0)} ${P(x, y, 0)} ${P(x, y, z)}`} />
    <line class="shaft" x1={orig.u} y1={orig.v} x2={tip.u} y2={tip.v} />
    <circle class="tip" cx={tip.u} cy={tip.v} r="6" />
    <circle cx={orig.u} cy={orig.v} r="3.5" fill="var(--text)" />
  </svg>

  <div class="sliders">
    <Slider label="x (first entry)" bind:value={x} min={-4} max={4} step={0.5} />
    <Slider label="y (second entry)" bind:value={y} min={-4} max={4} step={0.5} />
    <Slider label="z (third entry)" bind:value={z} min={-4} max={4} step={0.5} />
    <Slider label="Turn the view" bind:value={yaw} min={0} max={360} step={5} digits={0} format={(n) => `${n}°`} />
  </div>

  <div class="readouts two">
    <div data-testid="v3-list"><span class="c-value"><b><i>v</i></b></span> = ({fmt(x)}, {fmt(y)}, {fmt(z)})</div>
    <div data-testid="v3-dim">3 entries, so <span class="c-value"><b><i>v</i></b></span> lives in ℝ³</div>
    <div class="full muted">Length ≈ {fmt(len)} (the 3-D Pythagoras rule; P1.B4). The dashed staircase walks along x, then y, then z.</div>
  </div>
  <p class="widget-hint">A screen is flat, so this is a projection: depth is only suggested. Turn the view to see the arrow from other sides. Beyond three entries there is nothing to draw, but the list works exactly the same.</p>
</div>

<style>
  svg { display: block; max-width: 460px; margin: 0 auto; font-family: var(--font-sans); }
  .floor { fill: color-mix(in srgb, var(--c-value) 7%, transparent); stroke: var(--c-grid); stroke-width: 1; }
  .axis { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis-label { fill: var(--text-muted); font-size: 14px; font-style: italic; font-weight: 700; }
  .stairs { fill: none; stroke: var(--text-muted); stroke-width: 1.5; stroke-dasharray: 5 4; }
  .shaft { stroke: var(--c-value); stroke-width: 3.5; stroke-linecap: round; }
  .tip { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 2; }
  .sliders { display: grid; gap: 0.2rem 1.25rem; margin-top: 0.4rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr; } }
  .muted { color: var(--text-muted); font-size: 0.88rem; }
</style>
