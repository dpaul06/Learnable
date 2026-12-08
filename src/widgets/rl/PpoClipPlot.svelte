<script lang="ts">
  // P9.7 signature widget: one term of the PPO clipped surrogate objective, L^CLIP = min(r A, clip(r, 1 - eps, 1 + eps) A), against the
  // probability ratio r (Schulman et al., 2017, Eq. 7 and Figure 1, drawn here from our own functions in ppoFns.ts).
  // Student controls: the advantage A (its sign decides which side is clipped), epsilon, and the point r. The orange segment is the slope
  // (the gradient with respect to r); the grey bands are the flat regions where it is zero. "Gradient step" moves r along the slope.
  import Plot from '../kit/Plot.svelte';
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import { lClip, unclipped, clippedTerm, slope, region } from './ppoFns';

  let adv = $state(1);
  let eps = $state(0.2);
  let r = $state(1);

  const R_MAX = 2;
  const ETA = 0.1;
  const POLD = 0.25;
  const yMax = $derived(Math.max(1.2, 2 * Math.abs(adv)) * 1.1);
  const curve = $derived.by(() => {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 200; i++) { const x = (i / 200) * R_MAX; pts.push([x, lClip(x, adv, eps)]); }
    return pts;
  });
  const cur = $derived(lClip(r, adv, eps));
  const raw = $derived(unclipped(r, adv));
  const clp = $derived(clippedTerm(r, adv, eps));
  const sl = $derived(slope(r, adv, eps));
  const reg = $derived(region(r, adv, eps));
  const minPicks = $derived(Math.abs(raw - clp) < 1e-12 ? 'both are equal' : raw < clp ? 'r × A (unclipped)' : 'clipped term');

  // the flat band: above 1 + eps when A > 0, below 1 - eps when A < 0
  const flat = $derived<[number, number] | null>(adv > 0 ? [1 + eps, R_MAX] : adv < 0 ? [0, 1 - eps] : [0, R_MAX]);

  const status = $derived.by(() => {
    if (adv === 0) return 'The advantage is 0: this sample says nothing about the action, so the objective is flat everywhere.';
    if (reg === 'inside') return 'Inside the range: the min picks r × A and the gradient flows. The sample pushes r ' + (adv > 0 ? 'up' : 'down') + '.';
    if (reg === 'flat') return adv > 0
      ? 'Above 1 + ε with a good action: the clipped term is the smaller one, so the slope is 0. The incentive to raise r further is gone.'
      : 'Below 1 − ε with a bad action: the clipped term is the smaller one, so the slope is 0. The incentive to lower r further is gone.';
    return adv > 0
      ? 'Below 1 − ε with a good action: the min picks r × A, so the gradient flows and pushes r back up. A mistake is never ignored.'
      : 'Above 1 + ε with a bad action: the min picks r × A, so the gradient flows and pushes r back down. A mistake is never ignored.';
  });

  function stepGrad() { r = Math.min(R_MAX, Math.max(0, +(r + ETA * sl).toFixed(6))); }
  const d3 = (v: number) => fmt(Math.abs(v) < 0.0005 ? 0 : v, 3);
</script>

<div class="widget ppo" data-testid="ppo-root" data-r={r.toFixed(6)} data-adv={adv} data-eps={eps} data-value={cur.toFixed(6)} data-slope={sl.toFixed(6)} data-region={reg}>
  <Plot x={[0, R_MAX]} y={[-yMax, yMax]} aspect={0.72} minHeight={230} pad={{ top: 12, right: 12, bottom: 38, left: 44 }}
    label={`One term of the clipped objective against the ratio r, for advantage ${adv} and epsilon ${eps}. The point r = ${fmt(r, 2)} has value ${d3(cur)} and slope ${d3(sl)}.`}>
    {#snippet children(s)}
      {#if flat}
        <rect x={s.sx(flat[0])} y={s.box.top} width={s.sx(flat[1]) - s.sx(flat[0])} height={s.box.bottom - s.box.top} class="band" data-testid="ppo-band" />
        {#if adv !== 0 && s.sx(flat[1]) - s.sx(flat[0]) > 34}
          <text x={(s.sx(flat[0]) + s.sx(flat[1])) / 2} y={s.sy(0) + (adv >= 0 ? 14 : -6)} text-anchor="middle" class="note">{s.sx(flat[1]) - s.sx(flat[0]) > 120 ? 'flat: zero gradient' : 'flat'}</text>
        {/if}
      {/if}
      <line x1={s.sx(1 - eps)} x2={s.sx(1 - eps)} y1={s.box.top} y2={s.box.bottom} class="edge" />
      <line x1={s.sx(1 + eps)} x2={s.sx(1 + eps)} y1={s.box.top} y2={s.box.bottom} class="edge" />
      <line x1={s.sx(1)} x2={s.sx(1)} y1={s.box.top} y2={s.box.bottom} class="one" />
      <line x1={s.box.left} x2={s.box.right} y1={s.sy(0)} y2={s.sy(0)} class="zero" />
      <polyline points={Array.from({ length: 41 }, (_, i) => { const x = (i / 40) * R_MAX; return `${s.sx(x)},${s.sy(unclipped(x, adv))}`; }).join(' ')} class="raw" data-testid="ppo-raw" />
      <polyline points={Array.from({ length: 41 }, (_, i) => { const x = (i / 40) * R_MAX; return `${s.sx(x)},${s.sy(clippedTerm(x, adv, eps))}`; }).join(' ')} class="clipped" />
      <polyline points={curve.map(([x, y]) => `${s.sx(x)},${s.sy(y)}`).join(' ')} class="main" data-testid="ppo-curve" />
      {#if sl !== 0}
        <line x1={s.sx(r - 0.18)} y1={s.sy(cur - 0.18 * sl)} x2={s.sx(r + 0.18)} y2={s.sy(cur + 0.18 * sl)} class="tan" data-testid="ppo-tangent" />
      {/if}
      <text x={s.box.right} y={s.box.bottom + 28} text-anchor="end" class="tick">probability ratio r</text>
      <circle cx={s.sx(r)} cy={s.sy(cur)} r="6" class="dot" />
      <text x={s.sx(1 - eps)} y={s.box.bottom + 14} text-anchor={eps < 0.12 ? 'end' : 'middle'} class="tick">1−ε</text>
      <text x={s.sx(1 + eps)} y={s.box.bottom + 14} text-anchor={eps < 0.12 ? 'start' : 'middle'} class="tick">1+ε</text>
    {/snippet}
  </Plot>
  <p class="cap">
    <span class="key main"></span> L<sup>CLIP</sup> &nbsp; <span class="key raw"></span> <i>r</i>·Â (no clipping) &nbsp; <span class="key clipped"></span> clipped term &nbsp; <span class="key tan"></span> slope
  </p>

  <div class="readout" aria-live="polite" data-testid="ppo-readout">
    <table>
      <tbody>
        <tr><th scope="row"><i>r</i>·Â</th><td data-testid="ppo-raw-val">{d3(raw)}</td></tr>
        <tr><th scope="row">clip(<i>r</i>)·Â</th><td data-testid="ppo-clip-val">{d3(clp)}</td></tr>
        <tr><th scope="row">L<sup>CLIP</sup> = min, picks</th><td data-testid="ppo-val">{d3(cur)}</td></tr>
        <tr><th scope="row">slope (gradient)</th><td class="grad" data-testid="ppo-slope">{d3(sl)}</td></tr>
      </tbody>
    </table>
    <p data-testid="ppo-status">{status}</p>
    <p class="widget-hint">The min picks: {minPicks}. An old probability of {POLD} becomes {fmt(POLD * r, 3)}.</p>
  </div>

  <div class="sliders">
    <Slider label="Advantage Â of the sample" bind:value={adv} min={-2} max={2} step={0.25} digits={2} />
    <Slider label="Clip range ε" bind:value={eps} min={0.05} max={0.5} step={0.05} digits={2} />
    <Slider label="Ratio r = π_new / π_old" bind:value={r} min={0} max={R_MAX} step={0.01} digits={2} />
  </div>
  <div class="widget-row" role="group" aria-label="Move r by gradient ascent">
    <button type="button" class="btn btn-small btn-primary" data-testid="ppo-step" onclick={stepGrad}>Gradient step: r ← r + 0.1 × slope</button>
    <button type="button" class="btn btn-small" data-testid="ppo-reset" onclick={() => (r = 1)}>Reset r to 1</button>
  </div>
</div>

<style>
  .band { fill: var(--c-neutral); opacity: 0.18; }
  .note { fill: var(--text-muted); font-size: 11px; }
  .edge { stroke: var(--text-muted); stroke-width: 1; stroke-dasharray: 3 3; }
  .one { stroke: var(--c-axis); stroke-width: 1; }
  .zero { stroke: var(--c-axis); stroke-width: 1; }
  .main { fill: none; stroke: var(--c-value); stroke-width: 3.5; stroke-linejoin: round; }
  .raw { fill: none; stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 6 4; }
  .clipped { fill: none; stroke: var(--c-second); stroke-width: 2; stroke-dasharray: 2 3; }
  .tan { stroke: var(--c-grad); stroke-width: 3.5; stroke-linecap: round; }
  .dot { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2.5; }
  .tick { fill: var(--text-muted); font-size: 10px; }
  .cap { font-size: 0.82rem; margin: 0.2rem 0; }
  .key { display: inline-block; width: 1.3rem; height: 0; border-top: 3px solid; vertical-align: middle; }
  .key.main { border-color: var(--c-value); border-top-width: 4px; }
  .key.raw { border-color: var(--c-neutral); border-top-style: dashed; }
  .key.clipped { border-color: var(--c-second); border-top-style: dotted; }
  .key.tan { border-color: var(--c-grad); border-top-width: 4px; }
  .readout { border: 2px solid var(--accent); border-radius: 8px; padding: 0.2rem 0.7rem 0.3rem; margin: 0.5rem 0; background: var(--accent-soft); font-size: 0.9rem; }
  .readout table { display: table; width: 100%; table-layout: auto; border-collapse: collapse; font-variant-numeric: tabular-nums; }
  .readout th { text-align: left; font-weight: 400; padding: 0.1rem 0.2rem; background: none; border: 0; }
  .readout td { text-align: right; font-weight: 700; padding: 0.1rem 0.2rem; border: 0; }
  .readout td.grad { color: var(--c-grad); }
  .readout p { margin: 0.35rem 0; }
  .sliders { display: grid; gap: 0.3rem; margin: 0.5rem 0 0.4rem; }
</style>
