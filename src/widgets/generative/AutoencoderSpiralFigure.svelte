<script lang="ts">
  // P8.2: PCA with one number against a small autoencoder with one number, on a curved arm of points.
  // The data and both rebuilds are computed by the NumPy cell of the lesson (same seed); nothing is trained here.
  import Plot from '../kit/Plot.svelte';
  import { fmt } from '../kit/math';
  import d from './autoencoderSpiralData.json';

  type Mode = 'data' | 'pca' | 'ae';
  let mode = $state<Mode>('pca');
  const modes: { id: Mode; text: string }[] = [
    { id: 'data', text: 'Data only' },
    { id: 'pca', text: 'PCA, 1 number' },
    { id: 'ae', text: 'Autoencoder, 1 number' },
  ];

  const rebuilt = $derived(mode === 'pca' ? d.samplePca : mode === 'ae' ? d.sampleAe : []);
  const oddRebuilt = $derived(mode === 'pca' ? d.oddPca : mode === 'ae' ? d.oddAe : null);
  const readout = $derived(
    mode === 'pca'
      ? `Mean squared error ${d.errPca}. The odd point (0, 0) has error ${d.oddErrPca}, less than the average of the normal points.`
      : mode === 'ae'
        ? `Mean squared error ${d.errAe.toFixed(3)}. The odd point (0, 0) has error ${d.oddErrAe.toFixed(2)}, hundreds of times the average of the normal points.`
        : 'Three hundred points on a curved arm, with a little noise. One number (the position along the arm) describes each point.',
  );
</script>

<div class="widget" data-testid="asp-root">
  <p class="widget-title">One number per point: a straight line or a curve?</p>
  <div class="seg" role="group" aria-label="What to draw">
    {#each modes as m (m.id)}
      <button type="button" class="btn btn-small" aria-pressed={mode === m.id} data-testid={`asp-${m.id}`} onclick={() => (mode = m.id)}>{m.text}</button>
    {/each}
  </div>
  <div class="sq">
    <Plot x={[-1.6, 1.0]} y={[-1.95, 1.05]} aspect={3 / 2.6} maxHeight={480} grid={false} pad={{ top: 8, right: 8, bottom: 22, left: 34 }} xLabel="x₁" yLabel="x₂"
      label={`Three hundred points on a curved arm. ${readout}`}>
      {#snippet children(s)}
        {#each d.points as p, i (i)}
          <circle cx={s.sx(p[0])} cy={s.sy(p[1])} r="2.6" class="pt" />
        {/each}
        {#if mode === 'pca'}
          <line x1={s.sx(d.pcaLine[0][0])} y1={s.sy(d.pcaLine[0][1])} x2={s.sx(d.pcaLine[1][0])} y2={s.sy(d.pcaLine[1][1])} class="rb" />
        {:else if mode === 'ae'}
          <polyline points={d.aeCurve.map((p) => `${s.sx(p[0])},${s.sy(p[1])}`).join(' ')} class="rb" fill="none" />
        {/if}
        {#each rebuilt as r, i (i)}
          <line x1={s.sx(d.sample[i][0])} y1={s.sy(d.sample[i][1])} x2={s.sx(r[0])} y2={s.sy(r[1])} class="res" />
          <rect x={s.sx(r[0]) - 3} y={s.sy(r[1]) - 3} width="6" height="6" class="rp" />
        {/each}
        <!-- the odd point -->
        {#if oddRebuilt}
          <line x1={s.sx(0)} y1={s.sy(0)} x2={s.sx(oddRebuilt[0])} y2={s.sy(oddRebuilt[1])} class="res odd" />
          <rect x={s.sx(oddRebuilt[0]) - 4} y={s.sy(oddRebuilt[1]) - 4} width="8" height="8" class="rp" />
        {/if}
        <polygon points={`${s.sx(0)},${s.sy(0) - 9} ${s.sx(0) + 9},${s.sy(0)} ${s.sx(0)},${s.sy(0) + 9} ${s.sx(0) - 9},${s.sy(0)}`} class="oddpt" />
        <text class="lbl" x={s.sx(0) + 13} y={s.sy(0) - 8}>odd point</text>
      {/snippet}
    </Plot>
  </div>
  <p class="legend">
    <span><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="4" class="pt" /></svg> data</span>
    <span><svg width="12" height="12" aria-hidden="true"><rect x="2" y="2" width="8" height="8" class="rp" /></svg> rebuilt point</span>
    <span><svg width="12" height="12" aria-hidden="true"><polygon points="6,1 11,6 6,11 1,6" class="oddpt" /></svg> odd point</span>
  </p>
  <p class="status" data-testid="asp-readout" aria-live="polite">{readout}</p>
</div>

<style>
  .seg { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 0.5rem; }
  .btn[aria-pressed='true'] { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); }
  .sq { max-width: 480px; margin: 0 auto; }
  .pt { fill: var(--c-value); opacity: 0.55; }
  .rb { stroke: var(--c-second); stroke-width: 2.5; stroke-linejoin: round; }
  .res { stroke: var(--c-neutral); stroke-width: 1; }
  .res.odd { stroke: var(--text); stroke-dasharray: 4 3; stroke-width: 1.5; }
  .rp { fill: var(--c-second); stroke: var(--bg-elev); stroke-width: 1; }
  .oddpt { fill: var(--text); stroke: var(--bg-elev); stroke-width: 1.5; }
  .lbl { font-size: 12px; font-weight: 700; fill: var(--text); paint-order: stroke; stroke: var(--bg-elev); stroke-width: 4px; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.2rem 1rem; justify-content: center; font-size: 0.82rem; color: var(--text-muted); margin: 0.4rem 0 0; }
  .legend svg { vertical-align: middle; }
  .status { margin: 0.4rem 0.25rem 0; font-size: 0.9rem; }
</style>
