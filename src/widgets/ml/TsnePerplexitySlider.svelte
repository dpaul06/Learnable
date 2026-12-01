<script lang="ts">
  // P3.C4: step through precomputed t-SNE layouts of made-up 10-D data (perplexities 2 to 100, two random starts).
  import Slider from '../kit/Slider.svelte';
  import { fmt } from '../kit/math';
  import fixtureJson from './tsneFixture.json';
  import { layout, countGroups, clusterSpreads, centreDists, relative, type TsneFixture } from './tsneFns';

  const F = fixtureJson as unknown as TsneFixture;
  const NAMES = ['A', 'B', 'C'];
  const PAIRS = ['A–B', 'A–C', 'B–C'];

  let preset = $state('clusters');
  let pIdx = $state(3);
  let seed = $state(0);

  const perp = $derived(F.perplexities[pIdx]);
  const pts = $derived(layout(F, preset, pIdx, seed));
  const groups = $derived(countGroups(pts));
  const isClusters = $derived(preset === 'clusters');
  const trueSize = relative(F.trueSpread);
  const trueDist = relative(F.trueCentreDist);
  const mapSize = $derived(isClusters ? relative(clusterSpreads(pts, F.labels)) : []);
  const mapDist = $derived(isClusters ? relative(centreDists(pts, F.labels)) : []);

  const X = (v: number) => 50 + 46 * v;
  const Y = (v: number) => 50 - 46 * v;
  const R = 1.25;
  const tri = (cx: number, cy: number) => `${cx},${cy - R * 1.25} ${cx - R * 1.15},${cy + R * 0.95} ${cx + R * 1.15},${cy + R * 0.95}`;

  const verdict = $derived.by(() => {
    if (!isClusters) {
      return groups >= 6
        ? `There is no structure in these data, yet the map shows ${groups} separate groups. At perplexity ${perp} each point looks at only a few neighbours, and chance neighbours look like clumps.`
        : groups >= 2
          ? `These data are pure noise, yet the map still shows ${groups} groups at perplexity ${perp}. Try a lower perplexity and the false groups multiply.`
          : `These data are pure noise, and at perplexity ${perp} the map is one blob, which is the honest picture.`;
    }
    if (groups > 4) return `The data hold 3 clusters, but at perplexity ${perp} the map breaks them into ${groups} pieces.`;
    if (groups === 3) return `Three groups, as in the data. Now compare the sizes and distances below with the true ones before trusting anything else about the picture.`;
    if (groups === 4) return `The data hold 3 clusters, but at perplexity ${perp} the map shows 4 groups: one cluster has split.`;
    return `The map shows ${groups} groups.`;
  });
  const plotLabel = $derived(`t-SNE map of ${pts.length} made-up points, ${isClusters ? 'three true clusters shown by marker shape' : 'pure noise'}, perplexity ${perp}, run ${seed === 0 ? 'A' : 'B'}. The map shows ${groups} separate groups.`);
</script>

<div class="widget tsne-widget" data-testid="tsne-root">
  <p class="widget-title">Perplexity slider: same data, different pictures</p>

  <div class="widget-row">
    <button class="btn btn-small" class:on={isClusters} type="button" aria-pressed={isClusters} data-testid="tsne-preset-clusters" onclick={() => (preset = 'clusters')}>Three clusters</button>
    <button class="btn btn-small" class:on={!isClusters} type="button" aria-pressed={!isClusters} data-testid="tsne-preset-noise" onclick={() => (preset = 'noise')}>Pure noise</button>
    <button class="btn btn-small" class:on={seed === 0} type="button" aria-pressed={seed === 0} data-testid="tsne-seed-0" onclick={() => (seed = 0)}>Run A</button>
    <button class="btn btn-small" class:on={seed === 1} type="button" aria-pressed={seed === 1} data-testid="tsne-seed-1" onclick={() => (seed = 1)}>Run B</button>
  </div>

  <div class="cbox">
    <Slider label="Perplexity" bind:value={pIdx} min={0} max={F.perplexities.length - 1} step={1} format={(v) => String(F.perplexities[v])} />
  </div>

  <div class="square">
    <svg class="map" viewBox="0 0 100 100" role="img" aria-label={plotLabel} data-testid="tsne-svg">
      <rect x="1" y="1" width="98" height="98" class="frame" />
      {#each pts as p, i (i)}
        {@const cx = X(p[0])}
        {@const cy = Y(p[1])}
        {@const k = isClusters ? F.labels[i] : 3}
        {#if k === 1}
          <rect class={`pt c${k}`} data-testid="tsne-pt" x={cx - R} y={cy - R} width={R * 2} height={R * 2} />
        {:else if k === 2}
          <polygon class={`pt c${k}`} data-testid="tsne-pt" points={tri(cx, cy)} />
        {:else}
          <circle class={`pt c${k}`} data-testid="tsne-pt" {cx} {cy} r={R * 1.05} />
        {/if}
      {/each}
    </svg>
  </div>

  {#if isClusters}
    <div class="legend">
      <span><svg width="14" height="14" aria-hidden="true"><circle class="pt c0" cx="7" cy="7" r="5" /></svg> A: 60 points, tight</span>
      <span><svg width="14" height="14" aria-hidden="true"><rect class="pt c1" x="2" y="2" width="10" height="10" /></svg> B: 50, medium</span>
      <span><svg width="14" height="14" aria-hidden="true"><polygon class="pt c2" points="7,1 13,12 1,12" /></svg> C: 40, spread out</span>
    </div>
  {/if}

  <p class="status" data-testid="tsne-status" aria-live="polite">{verdict}</p>

  <div class="readouts">
    <div class="full">Separate groups the eye would see: <b data-testid="tsne-groups">{groups}</b> <span class="muted">(points closer than 4 typical nearest-neighbour gaps are linked; groups of 5 or more points are counted)</span></div>
    {#if isClusters}
      <div class="full tbl" role="table" aria-label="True and drawn sizes and distances, each scaled so that the three average 1">
        <div class="row head" role="row"><span role="columnheader">Cluster size (RMS spread)</span><span role="columnheader">True</span><span role="columnheader">Map</span></div>
        {#each NAMES as n, k (n)}
          <div class="row" role="row"><span role="cell">{n}</span><span role="cell" data-testid={`tsne-true-size-${k}`}>{fmt(trueSize[k], 2)}</span><span role="cell" data-testid={`tsne-map-size-${k}`}>{fmt(mapSize[k], 2)}</span></div>
        {/each}
        <div class="row head" role="row"><span role="columnheader">Centre distance</span><span role="columnheader">True</span><span role="columnheader">Map</span></div>
        {#each PAIRS as n, k (n)}
          <div class="row" role="row"><span role="cell">{n}</span><span role="cell" data-testid={`tsne-true-dist-${k}`}>{fmt(trueDist[k], 2)}</span><span role="cell" data-testid={`tsne-map-dist-${k}`}>{fmt(mapDist[k], 2)}</span></div>
        {/each}
      </div>
    {/if}
  </div>
  <p class="widget-hint">Each map is a stored t-SNE run of 150 made-up points in 10 dimensions. Move the slider to change the perplexity, and switch between run A and run B, which differ only in the random start. Sizes and distances are scaled so that the three values average 1; the true values come from the 10-dimensional data. The slider also works with the arrow keys.</p>
</div>

<style>
  .square { max-width: 440px; margin: 0.5rem auto 0; }
  svg.map { width: 100%; height: auto; display: block; }
  .frame { fill: var(--bg-sunken); stroke: var(--text-muted); stroke-width: 0.4; }
  .pt { stroke: var(--surface, #fff); stroke-width: 0.25; }
  .c0 { fill: var(--c-value); }
  .c1 { fill: var(--c-second); }
  .c2 { fill: var(--c-good); }
  .c3 { fill: var(--c-neutral); }
  .btn.on { outline: 2px solid var(--accent); outline-offset: 1px; }
  .cbox { margin-top: 0.5rem; padding: 0 0.25rem; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 0.9rem; justify-content: center; font-size: 0.82rem; color: var(--text-muted); margin-top: 0.3rem; }
  .legend span { display: inline-flex; align-items: center; gap: 0.3rem; }
  .muted { color: var(--text-muted); font-size: 0.82rem; }
  .tbl { display: grid; gap: 0.1rem; font-size: 0.88rem; }
  .row { display: grid; grid-template-columns: 1fr 3.5rem 3.5rem; gap: 0.4rem; }
  .row span:nth-child(n + 2) { text-align: right; font-variant-numeric: tabular-nums; }
  .row.head { font-weight: 700; color: var(--text-muted); margin-top: 0.3rem; }
  .readouts div { overflow-wrap: anywhere; }
</style>
