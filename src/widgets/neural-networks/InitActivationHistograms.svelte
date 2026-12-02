<script lang="ts">
  // P4.12 signature widget: a 10-layer stack of 64 units, run forward and backward for a chosen activation and a chosen
  // initialization. Small histograms show the activations of every layer; the plot shows the standard deviation of the
  // activations (blue) and of the gradient (orange) layer by layer on a log scale.
  import Plot from '../kit/Plot.svelte';
  import { ACTS, INITS, LAYERS, BINS, histRange, runStack, type ActId, type InitId } from './initFns';

  let act = $state<ActId>('relu');
  let init = $state<InitId>('large');
  let seed = $state(1);

  const res = $derived(runStack(act, init, seed));
  const rule = $derived(INITS.find((i) => i.id === init)!.rule);
  const range = $derived(histRange(act));

  const LO = -14, HI = 8;
  const lg = (v: number) => (v > 0 ? Math.min(HI, Math.max(LO, Math.log10(v))) : LO);

  function num(v: number): string {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1000 || a < 0.001) {
      const [m, e] = v.toExponential(1).split('e');
      return `${m}e${e.replace('-', '−').replace('+', '')}`;
    }
    return String(parseFloat(v.toPrecision(3)));
  }

  const actNote = $derived(
    act === 'relu' ? 'Each small histogram spans 0 to 4; the last bar collects every value above 4.' :
    act === 'tanh' ? 'Each small histogram spans −1 to 1.' : 'Each small histogram spans 0 to 1.');
  const layers = $derived(Array.from({ length: LAYERS }, (_, k) => k + 1));
  const aStd = $derived(res.actStd.slice(1));
  const gStd = $derived(res.gradStd);
  const hmax = $derived(res.hist.map((h) => Math.max(...h)));
</script>

<div class="widget ih" data-testid="ih-root" data-act={act} data-init={init} data-seed={seed}
  data-act-std={JSON.stringify(aStd)} data-grad-std={JSON.stringify(gStd)}>
  <div class="widget-row" role="group" aria-label="Activation function">
    {#each ACTS as a (a.id)}
      <button type="button" class="btn btn-small" class:active={act === a.id} aria-pressed={act === a.id} data-testid={`ih-act-${a.id}`} onclick={() => (act = a.id)}>{a.name}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="How the starting weights are drawn">
    {#each INITS as i (i.id)}
      <button type="button" class="btn btn-small" class:active={init === i.id} aria-pressed={init === i.id} data-testid={`ih-init-${i.id}`} onclick={() => (init = i.id)}>{i.name}</button>
    {/each}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="ih-reseed" onclick={() => (seed = seed >= 5 ? 1 : seed + 1)}>Draw new random weights</button>
    <span class="seed">seed {seed} of 5</span>
  </div>
  <p class="rule"><b>{INITS.find((i) => i.id === init)!.name}:</b> {rule}.</p>

  <p class="widget-hint">Activations of layers 1 to 10 (128 made-up inputs, 64 units per layer). {actNote} Under each: the layer and the standard deviation of its activations. Each is scaled to its own tallest bar.</p>
  <div class="grid" role="group" aria-label="Histograms of the activations in each layer">
    {#each layers as l (l)}
      <div class="cell">
        <svg viewBox={`0 0 ${BINS * 3} 36`} width="100%" aria-hidden="true" preserveAspectRatio="none">
          <line class="base" x1="0" x2={BINS * 3} y1="35.5" y2="35.5" />
          {#each res.hist[l - 1] as c, k (k)}
            {#if c > 0}<rect class="bar" x={k * 3} y={35 - (c / hmax[l - 1]) * 33} width="2.4" height={(c / hmax[l - 1]) * 33} />{/if}
          {/each}
        </svg>
        <div class="lab">L{l}</div>
        <div class="val" data-testid={`ih-a-${l}`}>{num(aStd[l - 1])}</div>
      </div>
    {/each}
  </div>

  <Plot x={[1, LAYERS]} y={[LO, HI]} aspect={0.62} minHeight={230} xLabel="layer" yLabel="log₁₀ of std" pad={{ top: 18, right: 14, bottom: 30, left: 38 }}
    label={`Standard deviation of the activations (blue, solid, circles) and of the gradient (orange, dashed, squares) in layers 1 to 10, on a log scale from 10 to the power −14 up to 10 to the power 8. Layer 1 activations ${num(aStd[0])}, layer 10 activations ${num(aStd[LAYERS - 1])}; layer 1 gradient ${num(gStd[0])}, layer 10 gradient ${num(gStd[LAYERS - 1])}.`}>
    {#snippet children(s)}
      <line class="one" x1={s.box.left} x2={s.box.right} y1={s.sy(0)} y2={s.sy(0)} />
      <path class="aline" d={aStd.map((v, k) => `${k ? 'L' : 'M'}${s.sx(k + 1).toFixed(1)} ${s.sy(lg(v)).toFixed(1)}`).join('')} />
      <path class="gline" d={gStd.map((v, k) => `${k ? 'L' : 'M'}${s.sx(k + 1).toFixed(1)} ${s.sy(lg(v)).toFixed(1)}`).join('')} />
      {#each aStd as v, k (k)}<circle class="am" cx={s.sx(k + 1)} cy={s.sy(lg(v))} r="4" />{/each}
      {#each gStd as v, k (k)}<rect class="gm" x={s.sx(k + 1) - 3.5} y={s.sy(lg(v)) - 3.5} width="7" height="7" />{/each}
    {/snippet}
  </Plot>
  <ul class="legend" aria-label="Plot legend">
    <li><svg width="40" height="12" aria-hidden="true"><line class="aline" x1="2" x2="38" y1="6" y2="6" /><circle class="am" cx="20" cy="6" r="4" /></svg> activations (forward), solid line and circles</li>
    <li><svg width="40" height="12" aria-hidden="true"><line class="gline" x1="2" x2="38" y1="6" y2="6" /><rect class="gm" x="16.5" y="2.5" width="7" height="7" /></svg> gradient at each layer (backward), dashed line and squares</li>
  </ul>
  <p class="widget-hint">The dotted line is a standard deviation of 1 (the ideal). A point on the bottom edge means 10<sup>−14</sup> or smaller, or exactly 0. The gradient starts as N(0, 1) numbers arriving at layer 10 and travels back to layer 1, so read the orange line from right to left.</p>

  <table class="tbl" aria-label="Standard deviation per layer">
    <thead><tr><th scope="col">Layer</th><th scope="col" class="cv">Activations</th><th scope="col" class="cg">Gradient</th></tr></thead>
    <tbody>
      {#each layers as l (l)}
        <tr><th scope="row">{l}</th><td class="cv" data-testid={`ih-tv-${l}`}>{num(aStd[l - 1])}</td><td class="cg" data-testid={`ih-tg-${l}`}>{num(gStd[l - 1])}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .ih { --fc: var(--c-value); --gc: var(--c-grad); }
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .seed { font-size: 0.85rem; color: var(--text-muted); align-self: center; }
  .rule { margin: 0.4rem 0 0.2rem; font-size: 0.92rem; }
  .grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 0.4rem 0.3rem; }
  .cell { min-width: 0; text-align: center; }
  .cell svg { display: block; height: 40px; background: var(--bg-elev); border: 1px solid var(--c-grid); border-radius: 3px; }
  .base { stroke: var(--c-axis); stroke-width: 0.5; vector-effect: non-scaling-stroke; }
  .bar { fill: var(--fc); }
  .lab { font-size: 0.72rem; color: var(--text-muted); line-height: 1.2; margin-top: 2px; }
  .val { font-size: 0.72rem; font-variant-numeric: tabular-nums; color: var(--c-value); font-weight: 600; line-height: 1.2; white-space: nowrap; }
  .aline { fill: none; stroke: var(--fc); stroke-width: 2.4; }
  .gline { fill: none; stroke: var(--gc); stroke-width: 2.4; stroke-dasharray: 7 4; }
  .one { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 2 3; }
  .am { fill: var(--fc); stroke: var(--bg-elev); stroke-width: 1.5; }
  .gm { fill: var(--gc); stroke: var(--bg-elev); stroke-width: 1.5; }
  .legend { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 0.25rem; font-size: 0.88rem; }
  .legend li { display: flex; gap: 0.5rem; align-items: center; }
  .legend svg { flex: none; }
  .tbl { width: 100%; border-collapse: collapse; margin-top: 0.6rem; font-size: 0.88rem; font-variant-numeric: tabular-nums; }
  .tbl th, .tbl td { padding: 0.15rem 0.4rem; text-align: right; border-bottom: 1px solid var(--c-grid); }
  .tbl thead th { font-weight: 600; }
  .tbl tbody th { text-align: left; font-weight: 500; }
  .cv { color: var(--c-value); }
  .cg { color: var(--c-grad); }
</style>
