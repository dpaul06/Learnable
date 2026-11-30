<script lang="ts">
  // P1.A1: shift, stretch and flip a base function: g(x) = a · f(k · (x − c)) + d.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { curvePath, signed } from './curve';

  const BASES = [
    { id: 'exp', name: '2ˣ', f: (x: number) => 2 ** x },
    { id: 'sqrt', name: '√x', f: (x: number) => (x >= 0 ? Math.sqrt(x) : NaN) },
    { id: 'sq', name: 'x²', f: (x: number) => x * x },
    { id: 'abs', name: '|x|', f: (x: number) => Math.abs(x) },
  ];

  let baseId = $state('exp');
  let a = $state(1);
  let k = $state(1);
  let c = $state(0);
  let d = $state(0);

  const base = $derived(BASES.find((b) => b.id === baseId)!);
  const g = $derived((x: number) => a * base.f(k * (x - c)) + d);
  const VIEW = 6;

  const inner = $derived(k === 1 ? '' : k === -1 ? '−' : fmt(k));
  const inside = $derived(k === 1 ? `x${c === 0 ? '' : signed(fmt(-c))}` : c === 0 ? `${inner}x` : `${inner}(x${signed(fmt(-c))})`);
  const formula = $derived(`g(x) = ${a === 1 ? '' : a === -1 ? '−' : fmt(a) + ' · '}f(${inside})${d === 0 ? '' : signed(fmt(d))}`);

  const f0 = $derived(base.f(0));
  const notes = $derived.by(() => {
    const out: string[] = [];
    if (d !== 0) out.push(`${d > 0 ? '+' : '−'} ${fmt(Math.abs(d))} outside: the whole graph moves ${d > 0 ? 'up' : 'down'} by ${fmt(Math.abs(d))}.`);
    if (c !== 0) out.push(`${c > 0 ? 'x − ' + fmt(c) : 'x + ' + fmt(-c)} inside: the graph moves ${c > 0 ? 'right' : 'left'} by ${fmt(Math.abs(c))}. (Inside changes feel backwards: whatever f did at 0, g now does at ${fmt(c)}.)`);
    if (Math.abs(a) !== 1) out.push(`${fmt(a)} outside: heights are multiplied by ${fmt(Math.abs(a))}, so the graph is ${Math.abs(a) > 1 ? 'stretched taller' : 'squashed flatter'}.`);
    if (a < 0) out.push('A negative number outside flips the graph upside down (heights change sign).');
    if (Math.abs(k) !== 1) out.push(`${fmt(k)} inside: the graph is ${Math.abs(k) > 1 ? 'squeezed' : 'stretched'} sideways by a factor of ${fmt(Math.abs(k) > 1 ? Math.abs(k) : 1 / Math.abs(k))}.`);
    if (k < 0) out.push('A negative number inside mirrors the graph left to right (around the line x = ' + fmt(c) + ').');
    if (!out.length) out.push('Nothing changed yet: g is the same as f. Move a slider.');
    return out;
  });
  const check = $derived(Number.isFinite(f0)
    ? `Check: f(0) = ${fmt(f0)}, so g(${fmt(c)}) = ${fmt(a)} × ${fmt(f0)}${signed(fmt(d))} = ${fmt(a * f0 + d)}.`
    : '');

  const reset = () => { a = 1; k = 1; c = 0; d = 0; };
</script>

<div class="widget transform">
  <p class="widget-title">Shift, stretch and flip</p>
  <div class="tabs" role="group" aria-label="Choose the base function f">
    {#each BASES as b (b.id)}
      <button type="button" class="btn btn-small" aria-pressed={baseId === b.id} onclick={() => (baseId = b.id)}>f(x) = {b.name}</button>
    {/each}
  </div>

  <p class="formula" data-testid="tformula" aria-live="polite">{formula}</p>

  <div class="square">
    <Plot x={[-VIEW, VIEW]} y={[-VIEW, VIEW]} aspect={1} maxHeight={460} axesAtZero xLabel="x" yLabel="y"
      pad={{ top: 10, right: 10, bottom: 10, left: 10 }}
      label={`Dashed grey: the original f. Solid blue: the transformed graph ${formula}.`}>
      {#snippet children(s)}
        <path d={curvePath(base.f, -VIEW, VIEW, s.sx, s.sy)} class="orig" />
        <path d={curvePath(g, -VIEW, VIEW, s.sx, s.sy)} class="curve" />
        {#if Number.isFinite(f0)}
          <circle cx={s.sx(0)} cy={s.sy(f0)} r="4.5" fill="var(--c-neutral)" />
          <circle cx={s.sx(c)} cy={s.sy(a * f0 + d)} r="5" fill="var(--c-value)" />
        {/if}
      {/snippet}
    </Plot>
  </div>
  <p class="widget-hint"><span class="swatch dashed"></span> original f (dashed grey) &nbsp; <span class="swatch solid"></span> new graph g (solid blue). The two dots are the point (0, f(0)) and where it ends up.</p>

  <div class="sliders">
    <Slider label="a: outside multiplier" bind:value={a} min={-3} max={3} step={0.25} />
    <Slider label="d: shift up" bind:value={d} min={-4} max={4} step={0.5} />
    <Slider label="k: inside multiplier" bind:value={k} min={-3} max={3} step={0.25} />
    <Slider label="c: shift right" bind:value={c} min={-4} max={4} step={0.5} />
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" onclick={() => (a = -a)}>Flip upside down</button>
    <button type="button" class="btn btn-small" onclick={() => (k = -k)}>Mirror left–right</button>
    <button type="button" class="btn btn-small" onclick={reset}>Reset</button>
  </div>

  <ul class="notes" aria-live="polite">
    {#each notes as n (n)}<li>{n}</li>{/each}
  </ul>
  {#if check}<p class="calc">{check}</p>{/if}
</div>

<style>
  .tabs { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.5rem; }
  .tabs button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .formula { font-family: var(--font-mono); font-weight: 700; font-size: 1.05rem; margin: 0.2rem 0.25rem 0.5rem; overflow-wrap: anywhere; }
  .square { max-width: 460px; margin: 0 auto; }
  .curve { fill: none; stroke: var(--c-value); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
  .orig { fill: none; stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 6 5; }
  .swatch { display: inline-block; width: 1.4rem; height: 0; border-top: 3px solid var(--c-value); vertical-align: middle; }
  .swatch.dashed { border-top: 2px dashed var(--c-neutral); }
  .sliders { display: grid; gap: 0.35rem; margin-top: 0.6rem; }
  @media (min-width: 40rem) { .sliders { grid-template-columns: 1fr 1fr; column-gap: 1.25rem; } }
  .notes { margin: 0.6rem 0.25rem 0; padding-left: 1.2rem; font-size: 0.92rem; }
  .calc { font-family: var(--font-mono); font-size: 0.88rem; margin: 0.4rem 0.25rem 0; overflow-wrap: anywhere; }
</style>
