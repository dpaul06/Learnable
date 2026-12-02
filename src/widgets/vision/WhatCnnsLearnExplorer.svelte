<script lang="ts">
  // P5.8: look inside a small CNN trained by code on made-up 16x16 pictures. Two views:
  //  maps  - the feature maps of each conv layer (one tile per channel); tap a tile to enlarge it (layer 1 also shows its kernel)
  //  heat  - saliency, Grad-CAM or occlusion over the picture, for the trained net or the same net with random weights
  // Everything shown was computed by scripts/p5-8-what-cnns-learn.py; nothing animates, so Lite Mode needs no special case.
  import { fmt } from '../kit/math';
  import { diverging } from './kernelsFns';
  import Pix from './WhatCnnsLearnPix.svelte';
  import { S, CLASSES, LAYERS, ITEMS, KERNELS, BIASES, heatMap, shareIn, boxShare, ramp, sum, type Method } from './whatCnnsLearnFns';

  let pick = $state(0);
  let view = $state<'maps' | 'heat'>('maps');
  let layer = $state(0);
  let chan = $state(0);
  let eachScale = $state(false);
  let method = $state<Method>('gradcam');
  let random = $state(false);
  let clsSel = $state<number | null>(null);
  let showBoxes = $state(true);

  const it = $derived(ITEMS[pick]);
  const cls = $derived(clsSel ?? it.pred);
  const L = $derived(LAYERS[layer]);
  const chanOk = $derived(Math.min(chan, L.channels - 1));
  const gray = (v: number) => [v, v, v];
  const imgRgb = $derived(Array.from(it.img, (v) => gray(v)).flat());

  // ---- feature maps
  const layerMax = $derived(Math.max(...it.mapMax[layer]));
  function tileRgb(c: number) {
    const den = eachScale ? it.mapMax[layer][c] : layerMax;
    const k = den > 0 ? it.mapMax[layer][c] / den : 0;
    const out: number[] = [];
    for (const u of it.maps[layer][c]) { const g = Math.round(u * k); out.push(g, g, g); }
    return out;
  }
  const bigRgb = $derived(tileRgb(chanOk));
  const kernel = $derived(layer === 0 ? KERNELS[chanOk] : null);
  const kmax = $derived(KERNELS.reduce((m, k) => Math.max(m, ...k.map(Math.abs)), 0));

  // ---- heat maps
  const kind: 'blue' | 'orange' = $derived(method === 'occlusion' ? 'blue' : 'orange');
  const heat = $derived(heatMap(it, method, random, cls));
  const peak = $derived(Math.max(...heat));
  const heatRgb = $derived(heat.map((v) => ramp(v, kind)).flat());
  const overRgb = $derived.by(() => {
    const col = kind === 'orange' ? [255, 150, 30] : [70, 150, 255];
    const out: number[] = [];
    for (let i = 0; i < S * S; i++) {
      const a = 0.85 * heat[i], g = it.img[i];
      out.push(Math.round(g * (1 - a) + col[0] * a), Math.round(g * (1 - a) + col[1] * a), Math.round(g * (1 - a) + col[2] * a));
    }
    return out;
  });
  const barCss = $derived(`linear-gradient(to right, rgb(0,0,0), rgb(${ramp(1, kind).join(',')}))`);
  const maxLabel = $derived.by(() => {
    if (method === 'occlusion') return '1 (probability falls by 1)';
    const m = method === 'saliency' ? (random ? it.salRMax : it.salMax)[cls] : (random ? it.camRMax : it.camMax)[cls];
    return `${fmt(m, 3)} (largest value in this map)`;
  });
  const inBox = $derived(shareIn(heat, it.box));
  const inDis = $derived(shareIn(heat, it.dis));
  const prob = $derived((random ? it.probsRandom : it.probs)[cls]);
  const topCh = $derived.by(() => {
    const a = it.alpha[cls];
    return a.map((v, k) => ({ k, v })).sort((x, y) => Math.abs(y.v) - Math.abs(x.v)).slice(0, 3);
  });
  function mapRgb(l: number, c: number) {
    const k = it.mapMax[l][c] > 0 ? 1 : 0;
    const out: number[] = [];
    for (const u of it.maps[l][c]) { const g = Math.round(u * k); out.push(g, g, g); }
    return out;
  }
  const sgn = (v: number) => (v >= 0 ? '+' : '−') + fmt(Math.abs(v), 3);
  const METHODS: { id: Method; name: string }[] = [{ id: 'saliency', name: 'Saliency' }, { id: 'gradcam', name: 'Grad-CAM' }, { id: 'occlusion', name: 'Occlusion' }];
  function setRandom(v: boolean) { random = v; if (v && method === 'occlusion') method = 'gradcam'; }
  function choose(i: number) { pick = i; clsSel = null; }
</script>

<div class="widget wcl" data-testid="wcl-root" data-pick={pick} data-view={view} data-layer={layer + 1} data-chan={chanOk} data-method={method} data-model={random ? 'random' : 'trained'} data-class={cls}
  data-share-box={fmt(inBox, 4)} data-share-dis={fmt(inDis, 4)} data-prob={fmt(prob, 4)}>
  <div class="widget-title">Picture (16 by 16, made by code)</div>
  <div class="thumbs" role="group" aria-label="Choose a picture">
    {#each ITEMS as t, i (i)}
      <button type="button" class="thumb" class:active={pick === i} aria-pressed={pick === i} data-testid={`wcl-pic-${i}`}
        aria-label={`Picture ${i + 1}: true class ${CLASSES[t.cls]}, the network says ${CLASSES[t.pred]}`} onclick={() => choose(i)}>
        <Pix rgb={Array.from(t.img, (v) => gray(v)).flat()} w={S} h={S} label="" />
        <span>{CLASSES[t.cls]}{t.cls !== t.pred ? ' ✗' : ''}</span>
      </button>
    {/each}
  </div>
  <p class="small" data-testid="wcl-verdict">True class: <strong>{CLASSES[it.cls]}</strong>. The trained network says <strong>{CLASSES[it.pred]}</strong> ({fmt(it.probs[it.pred] * 100, 1)}%){it.cls === it.pred ? '' : ', which is wrong'}.</p>

  <div class="widget-row" role="group" aria-label="What to look at">
    <button type="button" class="btn btn-small" class:active={view === 'maps'} aria-pressed={view === 'maps'} data-testid="wcl-view-maps" onclick={() => (view = 'maps')}>Feature maps</button>
    <button type="button" class="btn btn-small" class:active={view === 'heat'} aria-pressed={view === 'heat'} data-testid="wcl-view-heat" onclick={() => (view = 'heat')}>Heat maps</button>
  </div>

  {#if view === 'maps'}
    <div class="widget-row" role="group" aria-label="Which layer">
      {#each LAYERS as l, i (l.id)}
        <button type="button" class="btn btn-small" class:active={layer === i} aria-pressed={layer === i} data-testid={`wcl-layer-${l.id}`} onclick={() => (layer = i)}>Layer {l.id}</button>
      {/each}
      <button type="button" class="btn btn-small" class:active={eachScale} aria-pressed={eachScale} data-testid="wcl-each" onclick={() => (eachScale = !eachScale)}>Scale each map alone</button>
    </div>
    <p class="small" data-testid="wcl-layer-info">Layer {L.id}: <strong>{L.channels} maps</strong>, each <strong>{L.size}×{L.size}</strong> pixels. One pixel of a map sees a <strong>{L.rf}×{L.rf}</strong> patch of the picture (P5.6).</p>
    <div class="tiles" class:t1={layer === 0} role="group" aria-label={`The ${L.channels} feature maps of layer ${L.id}. Pick one to enlarge it.`}>
      {#each Array.from({ length: L.channels }, (_, c) => c) as c (c)}
        <button type="button" class="tile" class:active={chanOk === c} aria-pressed={chanOk === c} data-testid={`wcl-tile-${c}`} aria-label={`Map ${c + 1} of ${L.channels}`} onclick={() => (chan = c)}>
          <Pix rgb={tileRgb(c)} w={L.size} h={L.size} label="" />
        </button>
      {/each}
    </div>
    <div class="detail" data-testid="wcl-detail">
      <figure>
        <figcaption>Input</figcaption>
        <div class="frame"><Pix rgb={imgRgb} w={S} h={S} label={`Input picture, true class ${CLASSES[it.cls]}`} /></div>
      </figure>
      <figure>
        <figcaption>Layer {L.id}, map {chanOk + 1}</figcaption>
        <div class="frame"><Pix rgb={bigRgb} w={L.size} h={L.size} label={`Feature map ${chanOk + 1} of layer ${L.id}, ${L.size} by ${L.size}`} /></div>
      </figure>
    </div>
    <p class="small">Largest value in this map: <strong data-testid="wcl-chanmax">{fmt(it.mapMax[layer][chanOk], 2)}</strong>. White is {eachScale ? 'this map’s own largest value' : `the largest value in layer ${L.id} (${fmt(layerMax, 2)})`}, black is 0 (after ReLU).</p>
    {#if kernel}
      <div class="kern" data-testid="wcl-kernel">
        <span class="cap">The kernel that made this map: 5×5 weights (blue positive, pink negative)</span>
        <div class="kgrid" role="img" aria-label={`Kernel weights, 5 by 5: ${kernel.map((v) => fmt(v, 2)).join(', ')}`}>
          {#each kernel as v, i (i)}<span style:background={`rgb(${diverging(v / kmax).join(',')})`}>{fmt(v, 2)}</span>{/each}
        </div>
        <span class="small">Sum of the 25 weights: <strong data-testid="wcl-ksum">{fmt(sum(kernel), 2)}</strong>. Bias: {fmt(BIASES[chanOk], 2)}.</span>
      </div>
    {:else}
      <p class="small">Each map in layer {L.id} has a kernel of {L.kernel} = {L.id === 2 ? 72 : 144} weights, one 3×3 slice for every map of the layer before (P5.5). That is too many numbers to draw as one picture, so we look at what it computes instead.</p>
    {/if}
  {:else}
    <div class="widget-row" role="group" aria-label="Method">
      {#each METHODS as m (m.id)}
        <button type="button" class="btn btn-small" class:active={method === m.id} aria-pressed={method === m.id} disabled={m.id === 'occlusion' && random} data-testid={`wcl-m-${m.id}`} onclick={() => (method = m.id)}>{m.name}</button>
      {/each}
    </div>
    <div class="widget-row" role="group" aria-label="Which network">
      <button type="button" class="btn btn-small" class:active={!random} aria-pressed={!random} data-testid="wcl-trained" onclick={() => setRandom(false)}>Trained network</button>
      <button type="button" class="btn btn-small" class:active={random} aria-pressed={random} data-testid="wcl-random" onclick={() => setRandom(true)}>Random weights</button>
    </div>
    <div class="widget-row" role="group" aria-label="Which class score to explain">
      <span class="lab">Explain the score of</span>
      {#each CLASSES as n, c (c)}
        <button type="button" class="btn btn-small" class:active={cls === c} aria-pressed={cls === c} data-testid={`wcl-c-${c}`} onclick={() => (clsSel = c)}>{n}{c === it.pred && !random ? ' (predicted)' : ''}</button>
      {/each}
    </div>
    <div class="detail">
      <figure>
        <figcaption>Heat map alone</figcaption>
        <div class="frame"><Pix rgb={heatRgb} w={S} h={S} label={`${method} heat map for ${CLASSES[cls]}`} /></div>
      </figure>
      <figure>
        <figcaption>On the picture</figcaption>
        <div class="frame">
          <Pix rgb={overRgb} w={S} h={S} label="The heat map drawn over the picture" />
          {#if showBoxes}
            <svg viewBox="0 0 {S} {S}" aria-hidden="true">
              <rect x={it.box[1]} y={it.box[0]} width="7" height="7" class="halo" /><rect x={it.box[1]} y={it.box[0]} width="7" height="7" class="boxr" />
              <rect x={it.dis[1]} y={it.dis[0]} width="2" height="2" class="halo" /><rect x={it.dis[1]} y={it.dis[0]} width="2" height="2" class="disr" />
            </svg>
          {/if}
        </div>
      </figure>
    </div>
    <div class="legend" data-testid="wcl-legend">
      <div class="bar" style:background={barCss}></div>
      <div class="ticks"><span>0</span><span>{maxLabel}</span></div>
    </div>
    {#if peak === 0}<p class="small" data-testid="wcl-allblack">All black: every value of this map is 0 for this picture and class (after the ReLU nothing is left), so there is no heat to show.</p>{/if}
    {#if random}<p class="small note">Occlusion is switched off for random weights: it was computed only for the trained network.</p>{/if}
    <div class="widget-row"><button type="button" class="btn btn-small" class:active={showBoxes} aria-pressed={showBoxes} data-testid="wcl-boxes" onclick={() => (showBoxes = !showBoxes)}>Outline the shape and the blob</button></div>
    {#if showBoxes}<p class="small">Solid outline: the 7×7 box around the shape. Dashed outline: the 2×2 distractor blob (it says nothing about the class).</p>{/if}
    <p class="calc" aria-live="polite" data-testid="wcl-calc">
      {random ? 'Random network' : 'Trained network'}, class <strong>{CLASSES[cls]}</strong>: probability <strong>{fmt(prob * 100, 1)}%</strong>.
      Share of the heat inside the shape’s box: <strong>{fmt(inBox * 100, 0)}%</strong> (the box covers {fmt(boxShare(it.box) * 100, 0)}% of the picture).
      Inside the blob: <strong>{fmt(inDis * 100, 0)}%</strong> (it covers {fmt(boxShare(it.dis) * 100, 1)}%).
    </p>
    <p class="small note">
      {#if method === 'saliency'}Orange: the size of the gradient of the class score with respect to each pixel (P4.8). Brightest is this map’s largest value (not comparable between maps).
      {:else if method === 'gradcam'}Orange: the weighted sum of the 32 maps of layer 3 (4×4), weights from gradients, then ReLU, then stretched to 16×16. Brightest is this map’s largest value.
      {:else}Blue: the drop in the class probability when a 3×3 square of the picture is set to black, one square per position (14×14 positions, drawn at the square’s centre). Brightest is a drop of 1. No gradients are used.{/if}
      {random ? ' This network has the same layers but random weights (it guesses one class for every picture).' : ''}
    </p>
    {#if method === 'gradcam' && !random}
      <div class="top" data-testid="wcl-top">
        <span class="cap">Three layer-3 maps with the largest weights α for “{CLASSES[cls]}” (each shown on its own scale)</span>
        <div class="toprow">
          {#each topCh as t (t.k)}
            <div><div class="frame small-frame"><Pix rgb={mapRgb(2, t.k)} w={4} h={4} label={`Layer 3 map ${t.k + 1}`} /></div>
              <span class="small nw">map {t.k + 1}<br />α = <strong class:g={t.v > 0} class:n={t.v < 0}>{sgn(t.v)}</strong></span></div>
          {/each}
        </div>
      </div>
    {/if}
  {/if}
</div>

<style>
  .wcl { display: grid; gap: 0.55rem; }
  .lab { font-size: 0.85rem; opacity: 0.8; align-self: center; }
  .small { font-size: 0.85rem; margin: 0; }
  .note { opacity: 0.85; }
  .thumbs { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 4px; }
  .thumb { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 2px; border: 2px solid var(--border); border-radius: 4px; background: transparent; color: inherit; cursor: pointer; font-size: 0.68rem; min-width: 0; min-height: 44px; }
  .thumb :global(canvas) { border-radius: 2px; }
  .thumb span { white-space: nowrap; }
  .thumb.active { border-color: var(--c-value); }
  .tiles { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 3px; }
  .tiles.t1 { grid-template-columns: repeat(4, minmax(0, 1fr)); max-width: 260px; }
  .tile { padding: 2px; border: 2px solid var(--border); border-radius: 3px; background: transparent; cursor: pointer; min-width: 0; line-height: 0; }
  .tile.active { border-color: var(--c-value); }
  .tile:focus-visible, .thumb:focus-visible { outline: 3px solid var(--c-value); outline-offset: 2px; }
  .detail { display: grid; grid-template-columns: repeat(2, minmax(0, 170px)); gap: 0.6rem; justify-content: center; }
  .detail figure { margin: 0; min-width: 0; }
  .detail figcaption { font-size: 0.75rem; margin-bottom: 0.2rem; }
  .frame { position: relative; line-height: 0; border: 1px solid var(--border); border-radius: 4px; }
  .frame svg { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
  .halo { fill: none; stroke: #fff; stroke-width: 0.5; }
  .boxr { fill: none; stroke: #1b1d22; stroke-width: 0.22; }
  .disr { fill: none; stroke: #1b1d22; stroke-width: 0.22; stroke-dasharray: 0.5 0.35; }
  .legend { max-width: 340px; }
  .bar { height: 10px; border: 1px solid var(--border); border-radius: 3px; }
  .ticks { display: flex; justify-content: space-between; font-size: 0.72rem; gap: 0.4rem; }
  .cap { display: block; font-size: 0.75rem; opacity: 0.85; margin-bottom: 0.2rem; }
  .kgrid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 2px; max-width: 280px; font-variant-numeric: tabular-nums; }
  .kgrid span { text-align: center; padding: 0.2rem 0; font-size: 0.72rem; border-radius: 3px; color: #111; min-width: 0; }
  .calc { margin: 0; overflow-wrap: anywhere; }
  .toprow { display: flex; gap: 0.8rem; }
  .toprow > div { width: 84px; text-align: center; }
  .small-frame { width: 64px; margin: 0 auto 2px; }
  .nw { white-space: nowrap; }
  strong.g { color: var(--c-grad); }
  strong.n { color: var(--c-grad); }
</style>
