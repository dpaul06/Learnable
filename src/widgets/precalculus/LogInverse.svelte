<script lang="ts">
  // P1.A2: b^x and log_b(x) are mirror images; "b^e = y" and "log_b y = e" say the same thing.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { curvePath } from './curve';

  const BASES = [
    { id: '2', name: '2', b: 2, max: 3, ln: 'log₂' },
    { id: '10', name: '10', b: 10, max: 0.9, ln: 'log₁₀' },
    { id: 'e', name: 'e', b: Math.E, max: 2, ln: 'ln' },
  ];
  let bid = $state('2');
  let e = $state(3);
  const B = $derived(BASES.find((x) => x.id === bid)!);
  const ec = $derived(Math.min(e, B.max));
  const y = $derived(B.b ** ec);
  const bTxt = $derived(bid === 'e' ? 'e' : B.name);
  const LO = -3, HI = 9;
  const expo = $derived((x: number) => B.b ** x);
  const lg = $derived((x: number) => (x > 0 ? Math.log(x) / Math.log(B.b) : NaN));
</script>

<div class="widget loginv">
  <p class="widget-title">Log is the undo button for powers</p>
  <div class="tabs" role="group" aria-label="Choose the base b">
    {#each BASES as b (b.id)}
      <button type="button" class="btn btn-small" aria-pressed={bid === b.id} onclick={() => { bid = b.id; e = Math.min(e, b.max); }}>base {b.name}</button>
    {/each}
  </div>
  <Slider label="Exponent" bind:value={e} min={-2} max={B.max} step={bid === '10' ? 0.1 : 0.25} digits={2} />
  <p class="line" data-testid="power">{bTxt}<sup>{fmt(ec)}</sup> = {fmt(y, 3)}</p>
  <p class="line" data-testid="logline">{B.ln}({fmt(y, 3)}) = {fmt(ec)}</p>
  <p class="widget-hint">Both lines say the same thing: the power of {bTxt} that gives {fmt(y, 3)} is {fmt(ec)}.</p>

  <div class="square">
    <Plot x={[LO, HI]} y={[LO, HI]} aspect={1} maxHeight={440} axesAtZero xLabel="x" yLabel="y"
      pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`Blue: y = ${bTxt} to the power x. Pink: y = ${B.ln} of x, its mirror image in the dashed line y = x. The point (${fmt(ec)}, ${fmt(y, 3)}) is on the blue curve and the point (${fmt(y, 3)}, ${fmt(ec)}) on the pink one.`}>
      {#snippet children(s)}
        <line x1={s.sx(LO)} y1={s.sy(LO)} x2={s.sx(HI)} y2={s.sy(HI)} class="mirror" />
        <path d={curvePath(expo, LO, HI, s.sx, s.sy)} class="c1" />
        <path d={curvePath(lg, 0.001, HI, s.sx, s.sy, 400)} class="c2" />
        <line x1={s.sx(ec)} y1={s.sy(y)} x2={s.sx(y)} y2={s.sy(ec)} class="link" />
        <circle cx={s.sx(ec)} cy={s.sy(y)} r="5.5" fill="var(--c-value)" />
        <circle cx={s.sx(y)} cy={s.sy(ec)} r="5.5" fill="var(--c-second)" />
      {/snippet}
    </Plot>
  </div>
  <p class="widget-hint"><span class="sw b"></span> {bTxt}ˣ (power) &nbsp; <span class="sw p"></span> {B.ln}(x) (its inverse) &nbsp; dashed: the mirror line y = x. Swapping the two coordinates of a point on one curve gives a point on the other.</p>
</div>

<style>
  .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.5rem; }
  .tabs button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .line { font-family: var(--font-mono); font-weight: 700; font-size: 1.05rem; margin: 0.3rem 0.25rem 0; }
  .square { max-width: 440px; margin: 0.6rem auto 0; }
  .c1 { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; }
  .c2 { fill: none; stroke: var(--c-second); stroke-width: 3; stroke-linecap: round; }
  .mirror { stroke: var(--c-neutral); stroke-width: 1.5; stroke-dasharray: 5 5; }
  .link { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 2 4; }
  .sw { display: inline-block; width: 1.4rem; border-top: 3px solid; vertical-align: middle; }
  .sw.b { border-color: var(--c-value); } .sw.p { border-color: var(--c-second); }
</style>
