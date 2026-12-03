<script lang="ts">
  // P6.6 signature widget: gradient strength versus distance back in time.
  // A fixed 8-unit tanh RNN with W_hh = s * (orthogonal matrix). The gradient at the last step has length 1; each bar is the length
  // of the gradient that reaches the state k steps earlier (log scale). Open diamonds: the same without tanh (exactly s^k).
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { gradientByDistance, K_MAX } from './bpttFns';

  let s = $state(0.7);
  let u = $state(0.1);
  const PRESETS = [
    { id: 'shrink', name: 'Shrinks (s 0.7)', s: 0.7, u: 0.1 },
    { id: 'edge', name: 'Edge (s 1, no input)', s: 1, u: 0 },
    { id: 'grow', name: 'Grows (s 1.5, no input)', s: 1.5, u: 0 },
    { id: 'sat', name: 'Saturated (s 1.5, big input)', s: 1.5, u: 1 },
  ];
  const run = $derived(gradientByDistance(s, u));
  const ks = Array.from({ length: K_MAX + 1 }, (_, k) => k);

  const LO = -12, HI = 8;
  const lg = (v: number) => (v > 0 ? Math.max(LO, Math.min(HI, Math.log10(v))) : LO);
  const off = (v: number) => v > 0 && (Math.log10(v) < LO || Math.log10(v) > HI);
  const mark = (cx: number, v: number, yLo: number, yHi: number) =>
    Math.log10(v) > HI ? `M${cx - 3} ${yHi + 9}L${cx + 3} ${yHi + 9}L${cx} ${yHi + 3}Z` : `M${cx - 3} ${yLo - 9}L${cx + 3} ${yLo - 9}L${cx} ${yLo - 3}Z`;

  function num(v: number): string {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1000 || a < 0.001) {
      const [m, e] = v.toExponential(2).split('e');
      return `${m}e${e.replace('-', '−').replace('+', '')}`;
    }
    return String(parseFloat(v.toPrecision(3)));
  }

  const g10 = $derived(run.grad[10]);
  const g30 = $derived(run.grad[K_MAX]);
  const perStep = $derived(Math.pow(run.grad[K_MAX], 1 / K_MAX));
  const verdict = $derived(
    g30 < 0.1 ? 'The gradient fades: a state 30 steps back gets almost nothing.' : g30 > 10 ? 'The gradient blows up on the way back.' : 'The gradient keeps a usable size over 30 steps.');
  const active = $derived(PRESETS.find((p) => Math.abs(p.s - s) < 1e-9 && Math.abs(p.u - u) < 1e-9)?.id);
</script>

<div class="widget bg" data-testid="bg-root" data-s={s} data-u={u} data-grad={JSON.stringify(run.grad)} data-slope={run.slope}>
  <div class="widget-row" role="group" aria-label="Presets">
    {#each PRESETS as p (p.id)}
      <button type="button" class="btn btn-small" class:active={active === p.id} aria-pressed={active === p.id} data-testid={`bg-p-${p.id}`} onclick={() => { s = p.s; u = p.u; }}>{p.name}</button>
    {/each}
  </div>
  <div class="widget-controls two">
    <Slider label="Scale s of the recurrent matrix" bind:value={s} min={0.4} max={2} step={0.05} digits={2} format={(v) => v.toFixed(2)} />
    <Slider label="Input size u" bind:value={u} min={0} max={1} step={0.05} digits={2} format={(v) => v.toFixed(2)} />
  </div>
  <p class="widget-hint">The matrix is <b>W</b><sub>hh</sub> = s·<b>Q</b> with <b>Q</b> a fixed rotation-like (orthogonal) matrix, so it stretches or shrinks every direction by exactly s. Inputs are fixed random numbers times u.</p>

  <Plot x={[-0.7, K_MAX + 0.7]} y={[LO, HI]} aspect={0.55} minHeight={250} pad={{ top: 12, right: 12, bottom: 34, left: 34 }} xLabel="" yLabel=""
    label={`Bar chart, log scale. For each distance k from 0 to ${K_MAX} steps back, the length of the gradient that reaches that state, when the gradient at the last step has length 1. Scale ${s.toFixed(2)}, input size ${u.toFixed(2)}. At 10 steps back: ${num(g10)}. At ${K_MAX} steps back: ${num(g30)}. Without tanh it would be ${num(run.lin[10])} at 10 steps back.`}>
    {#snippet children(sc)}
      {@const slot = (sc.box.right - sc.box.left) / (K_MAX + 1)}
      {@const bw = Math.max(3, slot * 0.7)}
      <line class="one" x1={sc.box.left} x2={sc.box.right} y1={sc.sy(0)} y2={sc.sy(0)} />
      {#each ks as k (k)}
        {@const cx = sc.sx(k)}
        <rect class="bar" class:ten={k === 10} x={cx - bw / 2} y={sc.sy(lg(run.grad[k]))} width={bw} height={Math.max(2, sc.sy(LO) - sc.sy(lg(run.grad[k])))} />
        {#if off(run.grad[k])}<path class="offs" d={mark(cx, run.grad[k], sc.sy(LO), sc.sy(HI))} />{/if}
        {#if k > 0}
          <path class="ref" d={`M${cx} ${sc.sy(lg(run.lin[k])) - 4}L${cx + 4} ${sc.sy(lg(run.lin[k]))}L${cx} ${sc.sy(lg(run.lin[k])) + 4}L${cx - 4} ${sc.sy(lg(run.lin[k]))}Z`} />
        {/if}
      {/each}
    {/snippet}
  </Plot>
  <p class="widget-hint axis-note">Horizontal axis: k, the number of steps back. Bar height is the length of the gradient as a power of 10: 0 (the dotted line) is length 1, the length at the last step. The bar for k = 10 has a dark outline. Open diamonds: what the length would be without tanh (exactly s<sup>k</sup>). A small triangle on a bar means the value is off the scale.</p>

  <ul class="readouts">
    <li><span>Gradient 10 steps back (tanh)</span><b class="g" data-testid="bg-g10">{num(g10)}</b></li>
    <li><span>Gradient 10 steps back (no tanh, s<sup>10</sup>)</span><b data-testid="bg-lin10">{num(run.lin[10])}</b></li>
    <li><span>Gradient 30 steps back (tanh)</span><b class="g" data-testid="bg-g30">{num(g30)}</b></li>
    <li><span>Typical factor per step over 30 steps</span><b class="g" data-testid="bg-per">×{num(perStep)}</b></li>
    <li><span>Average slope of tanh (1 − h²)</span><b data-testid="bg-slope">{num(run.slope)}</b></li>
  </ul>
  <p class="status" data-testid="bg-verdict" aria-live="polite">{verdict}</p>

  <details class="tbl-wrap">
    <summary>Show the length at every distance</summary>
    <table class="tbl" aria-label="Gradient length per distance">
      <thead><tr><th scope="col">Steps back k</th><th scope="col" class="cg">With tanh</th><th scope="col">Without tanh</th></tr></thead>
      <tbody>
        {#each ks as k (k)}
          <tr><th scope="row">{k}</th><td class="cg" data-testid={`bg-t-${k}`}>{num(run.grad[k])}</td><td>{num(run.lin[k])}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
</div>

<style>
  .bg .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .bg button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .bar { fill: var(--c-grad); opacity: 0.85; }
  .bar.ten { stroke: var(--text); stroke-width: 1.5; opacity: 1; }
  .ref { fill: var(--bg-elev); stroke: var(--text-muted); stroke-width: 1.3; }
  .offs { fill: var(--text); }
  .one { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 2 3; }
  .axis-note { margin-bottom: 0.4rem; }
  .readouts { list-style: none; margin: 0.4rem 0 0; padding: 0; display: grid; gap: 0.2rem; font-size: 0.9rem; }
  .readouts li { display: flex; justify-content: space-between; gap: 0.75rem; border-bottom: 1px solid var(--c-grid); padding: 0.15rem 0.25rem; }
  .readouts span { min-width: 0; }
  .readouts b { font-variant-numeric: tabular-nums; white-space: nowrap; }
  .g { color: var(--c-grad); }
  .status { margin: 0.5rem 0.25rem 0; font-size: 0.92rem; font-weight: 600; }
  .tbl-wrap { margin: 0.6rem 0.25rem 0; font-size: 0.9rem; }
  .tbl-wrap summary { cursor: pointer; min-height: 36px; display: flex; align-items: center; }
  .tbl { width: 100%; border-collapse: collapse; margin-top: 0.4rem; font-size: 0.88rem; font-variant-numeric: tabular-nums; }
  .tbl th, .tbl td { padding: 0.12rem 0.4rem; text-align: right; border-bottom: 1px solid var(--c-grid); }
  .tbl tbody th { text-align: left; font-weight: 500; }
  .cg { color: var(--c-grad); }
</style>
