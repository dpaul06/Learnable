<script lang="ts">
  // P1.A5: stretch and shift the sigmoid: σ(a·z + b). The 0.5 crossing is at z = −b/a.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { curvePath } from './curve';

  const sig = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
  const VIEW = 6;
  let a = $state(1);
  let b = $state(0);

  const g = $derived((z: number) => sig(a * z + b));
  const cross = $derived(a === 0 ? NaN : -b / a);
  const inView = $derived(Number.isFinite(cross) && Math.abs(cross) <= VIEW);
  const slopeAt = $derived(Number.isFinite(cross) ? (g(cross + 0.01) - g(cross)) / 0.01 : 0);
  const sign = (v: number) => (v < 0 ? `− ${fmt(-v)}` : `+ ${fmt(v)}`);
  const formula = $derived(`σ(${fmt(a)}·z ${sign(b)})`);
  const reset = () => { a = 1; b = 0; };
  const note = $derived.by(() => {
    if (a === 0) return `With a = 0 the input z is ignored: the output is always σ(${fmt(b)}) = ${fmt(sig(b), 3)}. A flat line, no S-curve.`;
    const parts = [`The curve passes through 0.5 at z = −b/a = ${fmt(-b)} / ${fmt(a)} = ${fmt(cross)}.`];
    parts.push(`Slope there (measured numerically): ${fmt(slopeAt, 3)}, about a/4 = ${fmt(a / 4, 3)}.`);
    parts.push(a < 0 ? 'a is negative, so the curve is mirrored: it falls from 1 to 0.' : Math.abs(a) >= 10 ? 'a is large: the curve is almost a step.' : Math.abs(a) >= 4 ? 'a is fairly large: the S is steep.' : '');
    return parts.filter(Boolean).join(' ');
  });
</script>

<div class="widget shift">
  <p class="widget-title">Stretch and shift the sigmoid</p>
  <p class="formula" data-testid="sh-formula" aria-live="polite">{formula}</p>
  <Plot x={[-VIEW, VIEW]} y={[-0.1, 1.1]} aspect={0.5} minHeight={200} maxHeight={320} xLabel="z" pad={{ top: 10, right: 12, bottom: 28, left: 34 }}
    label={`Dashed grey: the plain sigmoid. Solid blue: ${formula}. ${a === 0 ? 'It is a flat line.' : `It crosses 0.5 at z = ${fmt(cross)}.`}`}>
    {#snippet children(s)}
      <line x1={s.box.left} x2={s.box.right} y1={s.sy(0.5)} y2={s.sy(0.5)} class="half" />
      <path d={curvePath(sig, -VIEW, VIEW, s.sx, s.sy)} class="orig" />
      <path d={curvePath(g, -VIEW, VIEW, s.sx, s.sy, 480)} class="curve" />
      {#if inView}
        <line x1={s.sx(cross)} x2={s.sx(cross)} y1={s.sy(0)} y2={s.sy(0.5)} class="drop" />
        <circle cx={s.sx(cross)} cy={s.sy(0.5)} r="6" fill="var(--c-second)" stroke="var(--bg-elev)" stroke-width="2" />
      {/if}
    {/snippet}
  </Plot>
  <div class="sliders">
    <Slider label="a: steepness (inside multiplier)" bind:value={a} min={-6} max={10} step={0.5} digits={1} />
    <Slider label="b: shift (inside, added)" bind:value={b} min={-6} max={6} step={0.5} digits={1} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" onclick={() => { a = 10; }}>Make it step-like (a = 10)</button>
    <button type="button" class="btn btn-small" onclick={reset}>Reset</button>
  </div>
  <p class="note" aria-live="polite" data-testid="sh-note">{note}</p>
  <p class="widget-hint">Dashed grey is the plain σ(z). The pink dot marks where the new curve crosses 0.5.</p>
</div>

<style>
  .formula { font-family: var(--font-mono); font-weight: 700; font-size: 1.05rem; margin: 0.2rem 0.25rem 0.5rem; overflow-wrap: anywhere; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; }
  .orig { fill: none; stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 6 5; }
  .half { stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 2 4; }
  .drop { stroke: var(--c-second); stroke-width: 1.5; stroke-dasharray: 4 3; }
  .sliders { display: grid; gap: 0.35rem; margin-top: 0.6rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr; column-gap: 1.25rem; } }
  .note { margin: 0.6rem 0.25rem 0; font-size: 0.92rem; }
</style>
