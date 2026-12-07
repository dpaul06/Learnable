<script lang="ts">
  // P8.6 second visual: a small normalizing flow (6 affine coupling layers, trained on two moons) bends Gaussian noise
  // into the moons, one layer at a time. Slide the stage from 0 (noise) to 6 (data). The shading is the density of the
  // variable at that stage, computed with the change-of-variables formula; the probe shows its log-density as
  // ln N(z) plus the log-determinants of the layers between that point and the noise.
  import Plot from '../kit/Plot.svelte';
  import { draggable } from '../kit/drag';
  import { K, DATA, atStage, stageLogDensity, gaussianDraws, densityGrid, type P2 } from './flowFns';

  const LIM = 3, GRID = 56, NPTS = 250;
  let stage = $state(0);
  let seed = $state(1);
  let showData = $state(true);
  let probe = $state<P2>([0.5, 1.0]);
  let url = $state('');

  const noise = $derived(gaussianDraws(seed, NPTS));
  const pts = $derived(noise.map((z) => atStage(z, stage)));
  const info = $derived(stageLogDensity(probe, stage));
  const clampP = (v: number) => Math.max(-LIM, Math.min(LIM, v));
  function move(x: number, y: number) { probe = [clampP(x), clampP(y)]; }
  function key(e: KeyboardEvent) {
    const step = e.shiftKey ? 0.5 : 0.1;
    const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
    const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    move(probe[0] + dx, probe[1] + dy);
  }

  $effect(() => {
    const g = densityGrid(stage, GRID, LIM);
    let mx = 0;
    for (const v of g) if (v > mx) mx = v;
    const cv = document.createElement('canvas');
    cv.width = GRID; cv.height = GRID;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const im = ctx.createImageData(GRID, GRID);
    for (let i = 0; i < g.length; i++) {
      const a = Math.sqrt(g[i] / (mx || 1));
      im.data[4 * i] = 47; im.data[4 * i + 1] = 127; im.data[4 * i + 2] = 224; im.data[4 * i + 3] = Math.round(235 * a);
    }
    ctx.putImageData(im, 0, 0);
    url = cv.toDataURL();
  });

  const f2 = (v: number) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
  const f1 = (v: number) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(1);
  const sumLd = $derived(info.logdets.reduce((s, v) => s + v, 0));
  const caption = $derived(stage === 0 ? 'pure noise' : stage === K ? 'the learned model of the data' : `noise after ${stage} of ${K} inverse layers`);
</script>

<div class="widget fcs" data-testid="fcs-root" role="group" aria-label="A normalizing flow bending noise into two moons"
  data-stage={stage} data-probe={JSON.stringify(probe)} data-logp={info.logp.toFixed(5)} data-sumld={sumLd.toFixed(5)} data-url={url ? 1 : 0}>
  <Plot x={[-LIM, LIM]} y={[-LIM, LIM]} aspect={1} maxHeight={420} pad={{ top: 8, right: 8, bottom: 22, left: 28 }}
    label={`Plane of the variable at stage ${stage} of ${K}: ${caption}. Shading is its density. ${NPTS} points are shown. The probe is at ${f2(probe[0])}, ${f2(probe[1])}.`}>
    {#snippet children(s)}
      {#if url}<image href={url} x={s.sx(-LIM)} y={s.sy(LIM)} width={s.sx(LIM) - s.sx(-LIM)} height={s.sy(-LIM) - s.sy(LIM)} preserveAspectRatio="none" class="heat" />{/if}
      {#if showData}
        {#each DATA as d, i (i)}<circle cx={s.sx(d[0])} cy={s.sy(d[1])} r="1.6" class="dat" />{/each}
      {/if}
      {#each pts as p, i (i)}
        {#if noise[i][0] < 0}
          <circle cx={s.sx(p[0])} cy={s.sy(p[1])} r="2.6" class="pa" data-testid="fcs-pt" />
        {:else}
          <rect x={s.sx(p[0]) - 2.3} y={s.sy(p[1]) - 2.3} width="4.6" height="4.6" class="pb" data-testid="fcs-pt" />
        {/if}
      {/each}
      <g class="probe" tabindex="0" role="button" aria-label={`Probe at ${f2(probe[0])}, ${f2(probe[1])}. Arrow keys move it, shift for bigger steps.`}
        data-testid="fcs-probe" onkeydown={key} {@attach draggable(() => s, move)}>
        <circle cx={s.sx(probe[0])} cy={s.sy(probe[1])} r="13" />
        <path d={`M${s.sx(probe[0]) - 6},${s.sy(probe[1])} h12 M${s.sx(probe[0])},${s.sy(probe[1]) - 6} v12`} />
      </g>
    {/snippet}
  </Plot>
  <p class="widget-hint">Brighter blue: higher density at this stage (scaled to the stage's peak). Circles and squares: noise draws with a negative or non-negative first coordinate. Rings: 300 training points, which match the density only at stage 6. Drag the probe, or focus it and use the arrow keys.</p>

  <div class="tsl">
    <label for="fcs-stage"><span>Stage: {caption}</span><output for="fcs-stage" data-testid="fcs-stage-out">{stage} of {K}</output></label>
    <input id="fcs-stage" type="range" min="0" max={K} step="1" bind:value={stage} aria-valuetext={`stage ${stage} of ${K}, ${caption}`} data-testid="fcs-stage" />
  </div>
  <div class="row">
    <label class="chk"><input type="checkbox" bind:checked={showData} data-testid="fcs-showdata" /> Show training points</label>
    <button type="button" class="btn btn-small" data-testid="fcs-redraw" onclick={() => (seed += 1)}>New noise draw</button>
  </div>

  <p class="readout" role="status" aria-live="polite" data-testid="fcs-readout">
    Probe at ({f2(probe[0])}, {f2(probe[1])}). {#if stage === 0}No layer lies between this point and the noise, so the density is the Gaussian one: ln p = {f2(info.logp)}.{:else}Mapped to noise it is z = ({f2(info.z[0])}, {f2(info.z[1])}), with ln N(z) = {f2(info.logpz)}. The {stage} layer{stage === 1 ? '' : 's'} on the way have log-scales {info.logdets.map(f2).join(', ')}, which add up to {f2(sumLd)}. So <b>ln p = {f2(info.logpz)} + ({f2(sumLd)}) = {f2(info.logp)}</b>.{/if}
  </p>
</div>

<style>
  .fcs { max-width: 480px; margin-left: auto; margin-right: auto; }
  .heat { image-rendering: auto; pointer-events: none; }
  .dat { fill: none; stroke: var(--c-neutral); stroke-width: 0.8; pointer-events: none; }
  .pa { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 0.6; pointer-events: none; }
  .pb { fill: var(--text); stroke: var(--bg-elev); stroke-width: 0.6; pointer-events: none; }
  .probe { cursor: grab; outline: none; }
  .probe circle { fill: color-mix(in srgb, var(--bg-elev) 55%, transparent); stroke: var(--c-value); stroke-width: 2.4; }
  .probe path { stroke: var(--c-value); stroke-width: 2.2; fill: none; }
  .probe:focus-visible circle { stroke-width: 4.5; }
  .tsl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .tsl output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 700; color: var(--accent); white-space: nowrap; flex-shrink: 0; }
  .tsl input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  .row { display: flex; flex-wrap: wrap; gap: 0.6rem 1rem; align-items: center; margin: 0.3rem 0; }
  .chk { font-size: 0.9rem; display: inline-flex; align-items: center; gap: 0.4rem; min-height: 36px; }
  .readout { font-size: 0.9rem; margin: 0.4rem 0; }
  :global(html[data-lite='true']) .fcs * { transition: none; animation: none; }
</style>
