<script lang="ts">
  // P4.4 signature widget, part 1: toggle up to three activation functions and see each function (blue) and its derivative (orange)
  // on one set of axes, with a slider for z and readouts of f(z) and f'(z). Each chosen activation has its own line style and marker.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { ACTS, actById, type ActId } from './activationFns';

  const MAX = 3;
  const DASH = ['', '8 4', '2 4'];
  const SHAPE = ['circle', 'square', 'triangle'];
  const SHAPE_NAME = ['solid line, circle', 'dashed line, square', 'dotted line, triangle'];

  let chosen = $state<ActId[]>(['sigmoid', 'relu']);
  let z = $state(0.5);

  function toggle(id: ActId) {
    if (chosen.includes(id)) {
      if (chosen.length > 1) chosen = chosen.filter((c) => c !== id);
    } else chosen = chosen.length >= MAX ? [...chosen.slice(1), id] : [...chosen, id];
  }

  const X0 = -4, X1 = 4;
  function path(f: (v: number) => number) {
    const n = 160;
    return (sx: (v: number) => number, sy: (v: number) => number) => {
      let d = '';
      for (let i = 0; i <= n; i++) {
        const v = X0 + ((X1 - X0) * i) / n;
        d += `${i ? 'L' : 'M'}${sx(v).toFixed(1)} ${sy(f(v)).toFixed(1)}`;
      }
      return d;
    };
  }
  const zr = $derived(Math.round(z * 100) / 100);
  const rows = $derived(chosen.map((id, k) => { const a = actById(id); return { id, k, a, f: a.f(zr), d: a.df(zr) }; }));
  const cornerNote = $derived(zr === 0 && chosen.some((c) => c === 'relu' || c === 'leaky' || c === 'step'));
</script>

<div class="widget ac" data-testid="ac-root" data-z={zr} data-chosen={chosen.join(',')} data-values={JSON.stringify(rows.map((r) => [r.id, r.f, r.d]))}>
  <div class="widget-row" role="group" aria-label="Activation functions to show (up to three)">
    {#each ACTS as a (a.id)}
      <button type="button" class="btn btn-small" class:active={chosen.includes(a.id)} aria-pressed={chosen.includes(a.id)} data-testid={`ac-btn-${a.id}`} onclick={() => toggle(a.id)}>{a.name}</button>
    {/each}
  </div>
  <p class="widget-hint">Press a name to add or remove it. At most three show at once, so choosing a fourth drops the oldest.</p>

  <Plot x={[X0, X1]} y={[-1.5, 4]} aspect={0.8} minHeight={240} xLabel="z" label={`Chosen activation functions in blue and their derivatives in orange, for z from −4 to 4. Chosen: ${rows.map((r) => r.a.name).join(', ')}. At z = ${fmt(zr)}: ${rows.map((r) => `${r.a.name} value ${fmt(r.f, 3)}, slope ${fmt(r.d, 3)}`).join('; ')}.`} axesAtZero={true}>
    {#snippet children(s)}
      <line class="zline" x1={s.sx(zr)} x2={s.sx(zr)} y1={s.box.top} y2={s.box.bottom} />
      {#each rows as r (r.id)}
        {#if r.id === 'step'}
          <path class="fn" stroke-dasharray={DASH[r.k]} d={`M${s.sx(X0)} ${s.sy(0)}L${s.sx(0)} ${s.sy(0)}M${s.sx(0)} ${s.sy(1)}L${s.sx(X1)} ${s.sy(1)}`} />
          <circle class="hollow" cx={s.sx(0)} cy={s.sy(0)} r="3.5" />
          <circle class="solid" cx={s.sx(0)} cy={s.sy(1)} r="3.5" />
        {:else}
          <path class="fn" stroke-dasharray={DASH[r.k]} d={path(r.a.f)(s.sx, s.sy)} />
        {/if}
        <path class="dfn" stroke-dasharray={DASH[r.k]} d={r.id === 'step' ? `M${s.sx(X0)} ${s.sy(0)}L${s.sx(X1)} ${s.sy(0)}` : path(r.a.df)(s.sx, s.sy)} />
      {/each}
      {#each rows as r (r.id)}
        {@const x = s.sx(zr)}
        {@const yf = s.sy(r.f)}
        {@const yd = s.sy(r.d)}
        {#if r.k === 0}
          <circle class="mf" cx={x} cy={yf} r="5" /><circle class="md" cx={x} cy={yd} r="5" />
        {:else if r.k === 1}
          <rect class="mf" x={x - 4.5} y={yf - 4.5} width="9" height="9" /><rect class="md" x={x - 4.5} y={yd - 4.5} width="9" height="9" />
        {:else}
          <polygon class="mf" points={`${x},${yf - 6} ${x - 5.5},${yf + 4} ${x + 5.5},${yf + 4}`} /><polygon class="md" points={`${x},${yd - 6} ${x - 5.5},${yd + 4} ${x + 5.5},${yd + 4}`} />
        {/if}
      {/each}
    {/snippet}
  </Plot>

  <Slider label="z (the input to the activation)" value={z} min={-4} max={4} step={0.05} digits={2} oninput={(v) => (z = v)} />

  <ul class="legend" aria-label="Readouts">
    {#each rows as r (r.id)}
      <li>
        <svg width="46" height="14" aria-hidden="true"><line class="fn" x1="2" x2="44" y1="4" y2="4" stroke-dasharray={DASH[r.k]} /><line class="dfn" x1="2" x2="44" y1="11" y2="11" stroke-dasharray={DASH[r.k]} /></svg>
        <span><b>{r.a.name}</b> <span class="sr">({SHAPE_NAME[r.k]})</span>: <span class="cv">f({fmt(zr)}) = <b data-testid={`ac-f-${r.id}`}>{fmt(r.f, 3)}</b></span>, <span class="cg">f′({fmt(zr)}) = <b data-testid={`ac-d-${r.id}`}>{fmt(r.d, 3)}</b></span></span>
      </li>
    {/each}
  </ul>
  <p class="widget-hint">Each chosen activation has its own line style and marker (solid and circle, dashed and square, dotted and triangle). The vertical line marks z. The step jumps at 0, so its slope is 0 wherever it exists and the orange line lies along the axis. {cornerNote ? 'At exactly z = 0 the ReLU, Leaky ReLU and step have a corner or jump with no true slope, and the number shown is the convention PyTorch uses.' : ''} Leaky ReLU uses slope 0.01 and ELU uses α = 1.</p>
</div>

<style>
  .ac { --fc: var(--c-value); --gc: var(--c-grad); }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .fn { fill: none; stroke: var(--fc); stroke-width: 2.4; }
  .dfn { fill: none; stroke: var(--gc); stroke-width: 2.4; }
  .zline { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 2 3; }
  .mf { fill: var(--fc); stroke: var(--bg-elev); stroke-width: 1.5; }
  .md { fill: var(--gc); stroke: var(--bg-elev); stroke-width: 1.5; }
  .hollow { fill: var(--bg-elev); stroke: var(--fc); stroke-width: 2; }
  .solid { fill: var(--fc); }
  .legend { list-style: none; margin: 0.6rem 0 0; padding: 0; display: grid; gap: 0.35rem; font-size: 0.9rem; font-variant-numeric: tabular-nums; }
  .legend li { display: flex; gap: 0.5rem; align-items: flex-start; }
  .legend svg { flex: none; margin-top: 0.3rem; }
  .cv { color: var(--c-value); }
  .cg { color: var(--c-grad); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
