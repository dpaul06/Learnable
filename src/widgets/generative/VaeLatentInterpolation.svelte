<script lang="ts">
  // P8.3 signature widget: the decoder of a small VAE (2-D latent, trained on the 8x8 digits) runs in the browser.
  // Pick two points A and B in the latent plane (a held-out digit's code, or drag the marker), slide t from 0 to 1 and
  // watch the decoded picture along the straight line (1 - t) zA + t zB. A seeded button decodes draws from N(0, I).
  import Plot from '../kit/Plot.svelte';
  import { draggable } from '../kit/drag';
  import {
    decode, pixelsFromString, MU, LABELS, PIX, N_CODES, indicesOf, lerp, dist, nearest, priorSamples, clampZ,
  } from './vaeFns';

  const PALETTE = ['#1f77b4', '#ff7f0e', '#2ca02c', '#d62728', '#9467bd', '#8c564b', '#e377c2', '#7f7f7f', '#bcbd22', '#17becf'];
  const digitsList = Array.from({ length: 10 }, (_, i) => i);
  const idx8 = Array.from({ length: 8 }, (_, i) => i);

  let digA = $state(3), exA = $state(0), freeA = $state(false);
  let digB = $state(8), exB = $state(0), freeB = $state(false);
  let zA = $state<number[]>([...MU[indicesOf(3)[0]]]);
  let zB = $state<number[]>([...MU[indicesOf(8)[0]]]);
  let t = $state(0.5);
  let seed = $state(1);
  let samples = $state<number[][]>([]);

  const listA = $derived(indicesOf(digA));
  const listB = $derived(indicesOf(digB));
  const zt = $derived(lerp(zA, zB, t));
  const pt = $derived(decode(zt));
  const strip = $derived([0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1].map((u) => decode(lerp(zA, zB, u))));
  const near = $derived(nearest(zt));
  const r = $derived(Math.hypot(zt[0], zt[1]));
  const sampleImgs = $derived(samples.map((z) => decode(z)));
  const origA = $derived(freeA ? null : pixelsFromString(PIX[listA[exA % listA.length]]));
  const origB = $derived(freeB ? null : pixelsFromString(PIX[listB[exB % listB.length]]));

  function pickA(d: number, e: number) { digA = d; exA = e; freeA = false; zA = [...MU[indicesOf(d)[e % indicesOf(d).length]]]; }
  function pickB(d: number, e: number) { digB = d; exB = e; freeB = false; zB = [...MU[indicesOf(d)[e % indicesOf(d).length]]]; }
  function moveA(x: number, y: number) { zA = [clampZ(x), clampZ(y)]; freeA = true; }
  function moveB(x: number, y: number) { zB = [clampZ(x), clampZ(y)]; freeB = true; }
  function key(e: KeyboardEvent, which: 'A' | 'B') {
    const step = e.shiftKey ? 0.5 : 0.1;
    const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
    const dy = e.key === 'ArrowUp' ? step : e.key === 'ArrowDown' ? -step : 0;
    if (!dx && !dy) return;
    e.preventDefault();
    const z = which === 'A' ? zA : zB;
    (which === 'A' ? moveA : moveB)(z[0] + dx, z[1] + dy);
  }
  function draw() { samples = priorSamples(seed, 16); }
  const f2 = (v: number) => (v < 0 ? '−' : '') + Math.abs(v).toFixed(2);
  const pair = (z: number[]) => `(${f2(z[0])}, ${f2(z[1])})`;
  const describe = (free: boolean, d: number, e: number, n: number) => (free ? 'a point you moved' : `digit ${d}, example ${(e % n) + 1} of ${n}`);
</script>

{#snippet img(p: number[], cls = '')}
  <svg viewBox="0 0 8 8" class={`pic ${cls}`} aria-hidden="true">
    {#each idx8 as rr (rr)}{#each idx8 as c (c)}
      <rect x={c} y={rr} width="1.02" height="1.02" class="px" style={`--a:${p[rr * 8 + c]}`} />
    {/each}{/each}
  </svg>
{/snippet}

<div class="widget vli" data-testid="vli-root" data-za={JSON.stringify(zA)} data-zb={JSON.stringify(zB)} data-t={t}
  data-zt={JSON.stringify(zt.map((v) => Math.round(v * 1e6) / 1e6))} data-sum={pt.reduce((s, v) => s + v, 0).toFixed(4)}
  data-nsamples={samples.length} data-seed={seed} role="group" aria-label="Latent interpolation between two digits">
  <div class="wrap">
    <Plot x={[-3.2, 3.2]} y={[-3.2, 3.2]} aspect={1} maxHeight={460} pad={{ top: 8, right: 8, bottom: 22, left: 28 }}
      label={`Latent plane of the VAE. The codes of ${N_CODES} held-out digits are drawn as small digits. The path runs from A at ${pair(zA)} to B at ${pair(zB)}; the current point is at ${pair(zt)}.`}>
      {#snippet children(s)}
        {@const o = [s.sx(0), s.sy(0)]}
        <ellipse cx={o[0]} cy={o[1]} rx={s.sx(1) - o[0]} ry={o[1] - s.sy(1)} class="ring" />
        <ellipse cx={o[0]} cy={o[1]} rx={s.sx(2) - o[0]} ry={o[1] - s.sy(2)} class="ring" />
        {#each MU as m, i (i)}
          <text x={s.sx(m[0])} y={s.sy(m[1]) + 3.5} text-anchor="middle" class="glyph" style={`fill:${PALETTE[LABELS[i]]}`}>{LABELS[i]}</text>
        {/each}
        {#each samples as q, i (i)}
          <path d={`M${s.sx(q[0])},${s.sy(q[1]) - 5} l5,5 l-5,5 l-5,-5 z`} class="smp" data-testid="vli-sample" />
        {/each}
        <line x1={s.sx(zA[0])} y1={s.sy(zA[1])} x2={s.sx(zB[0])} y2={s.sy(zB[1])} class="path" />
        <circle cx={s.sx(zt[0])} cy={s.sy(zt[1])} r="7" class="cur" data-testid="vli-cur" />
        <g class="end a" tabindex="0" role="button" aria-label={`Endpoint A at ${pair(zA)}. Arrow keys move it, shift for bigger steps.`}
          data-testid="vli-A" onkeydown={(e) => key(e, 'A')} {@attach draggable(() => s, moveA)}>
          <circle cx={s.sx(zA[0])} cy={s.sy(zA[1])} r="13" />
          <text x={s.sx(zA[0])} y={s.sy(zA[1]) + 4.5} text-anchor="middle">A</text>
        </g>
        <g class="end b" tabindex="0" role="button" aria-label={`Endpoint B at ${pair(zB)}. Arrow keys move it, shift for bigger steps.`}
          data-testid="vli-B" onkeydown={(e) => key(e, 'B')} {@attach draggable(() => s, moveB)}>
          <circle cx={s.sx(zB[0])} cy={s.sy(zB[1])} r="13" />
          <text x={s.sx(zB[0])} y={s.sy(zB[1]) + 4.5} text-anchor="middle">B</text>
        </g>
      {/snippet}
    </Plot>
  </div>
  <p class="widget-hint">Small digits: codes of held-out digits. Dashed circles: distance 1 and 2 from the centre (a prior draw lands inside them 39% and 86% of the time). Drag A or B, or focus one and use the arrow keys.</p>

  <div class="pick" role="group" aria-label="Endpoint A">
    <span class="tag a">A</span>
    <label>Digit <select data-testid="vli-digA" value={digA} onchange={(e) => pickA(+e.currentTarget.value, 0)}>{#each digitsList as d (d)}<option value={d}>{d}</option>{/each}</select></label>
    <button type="button" class="btn btn-small" data-testid="vli-nextA" onclick={() => pickA(digA, (freeA ? 0 : exA) + 1)}>Another example</button>
    <span class="desc" data-testid="vli-descA">{describe(freeA, digA, exA, listA.length)}</span>
  </div>
  <div class="pick" role="group" aria-label="Endpoint B">
    <span class="tag b">B</span>
    <label>Digit <select data-testid="vli-digB" value={digB} onchange={(e) => pickB(+e.currentTarget.value, 0)}>{#each digitsList as d (d)}<option value={d}>{d}</option>{/each}</select></label>
    <button type="button" class="btn btn-small" data-testid="vli-nextB" onclick={() => pickB(digB, (freeB ? 0 : exB) + 1)}>Another example</button>
    <span class="desc" data-testid="vli-descB">{describe(freeB, digB, exB, listB.length)}</span>
  </div>

  <div class="tsl">
    <label for="vli-t"><span>Position t on the line from A to B</span><output for="vli-t" data-testid="vli-t-out">{t.toFixed(2)}</output></label>
    <input id="vli-t" type="range" min="0" max="1" step="0.01" bind:value={t} aria-valuetext={`t = ${t.toFixed(2)}`} data-testid="vli-t" />
  </div>

  <div class="trio">
    <figure><div class="orig">{#if origA}{@render img(origA)}{:else}<span class="na">moved</span>{/if}</div><figcaption>A as it was</figcaption></figure>
    <figure class="big"><div class="decoded">{@render img(pt, 'bigpic')}</div><figcaption>decoded at t = {t.toFixed(2)}</figcaption></figure>
    <figure><div class="orig">{#if origB}{@render img(origB)}{:else}<span class="na">moved</span>{/if}</div><figcaption>B as it was</figcaption></figure>
  </div>

  <div class="strip" role="group" aria-label="Decoded pictures at seven values of t">
    {#each strip as p, i (i)}
      <figure><div class="mini">{@render img(p)}</div><figcaption>{(i / 6).toFixed(2).replace(/0$/, '')}</figcaption></figure>
    {/each}
  </div>

  <p class="readout" role="status" data-testid="vli-readout">
    z = {pair(zt)}, distance from the centre {r.toFixed(2)}. The nearest held-out code belongs to a <b>{near.digit}</b> ({near.d.toFixed(2)} away). Length of the path: {dist(zA, zB).toFixed(2)}.
  </p>

  <div class="smprow">
    <label class="seed">Seed <input type="number" min="0" max="9999" step="1" bind:value={seed} data-testid="vli-seed" /></label>
    <button type="button" class="btn btn-small" data-testid="vli-draw" onclick={draw}>Sample 16 from the prior</button>
    <button type="button" class="btn btn-small" data-testid="vli-clear" disabled={samples.length === 0} onclick={() => (samples = [])}>Clear</button>
  </div>
  {#if samples.length}
    <div class="samples" data-testid="vli-samples" aria-label={`Sixteen pictures decoded from draws of the prior with seed ${seed}`}>
      {#each sampleImgs as p, i (i)}<div class="mini">{@render img(p)}</div>{/each}
    </div>
    <p class="widget-hint">Seed {seed}: 16 draws of z ~ N(0, I) (diamonds on the plane), each decoded.</p>
  {/if}
  <p class="widget-hint">Decoder: 2 → 64 → 64 → 64, trained with β = 1 on 1437 digits; it runs in your browser.</p>
</div>

<style>
  .vli { max-width: 480px; margin-left: auto; margin-right: auto; }
  .ring { fill: none; stroke: var(--c-neutral); stroke-width: 1.2; stroke-dasharray: 4 4; }
  .glyph { font-size: 10px; font-weight: 700; opacity: 0.8; pointer-events: none; font-family: var(--font-sans); }
  .path { stroke: var(--text); stroke-width: 1.6; stroke-dasharray: 2 3; pointer-events: none; }
  .cur { fill: var(--bg-elev); stroke: var(--text); stroke-width: 2.4; pointer-events: none; }
  .smp { fill: none; stroke: var(--text); stroke-width: 1.6; pointer-events: none; }
  .end { cursor: grab; outline: none; }
  .end circle { stroke-width: 2.4; fill: var(--bg-elev); }
  .end.a circle { stroke: var(--c-value); }
  .end.b circle { stroke: var(--c-second); }
  .end text { font-weight: 800; font-size: 13px; pointer-events: none; }
  .end.a text { fill: var(--c-value); }
  .end.b text { fill: var(--c-second); }
  .end:focus-visible circle { stroke-width: 4.5; }
  .pick { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.6rem; margin: 0.35rem 0; }
  .pick label { font-size: 0.9rem; display: inline-flex; align-items: center; gap: 0.3rem; }
  .pick select, .seed input { font: inherit; min-height: 36px; padding: 0 0.4rem; border: 1px solid var(--border, #888); border-radius: 6px; background: var(--bg-elev); color: var(--text); }
  .seed input { width: 5rem; }
  .tag { display: inline-flex; width: 1.7rem; height: 1.7rem; align-items: center; justify-content: center; border-radius: 50%; font-weight: 800; border: 2px solid; }
  .tag.a { color: var(--c-value); border-color: var(--c-value); }
  .tag.b { color: var(--c-second); border-color: var(--c-second); }
  .desc { font-size: 0.8rem; color: var(--text-muted); flex-basis: 100%; }
  .tsl label { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.9rem; font-weight: 600; }
  .tsl output { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .tsl input[type='range'] { width: 100%; height: 36px; margin: 0; accent-color: var(--accent); cursor: pointer; touch-action: pan-y; }
  figure { margin: 0; text-align: center; font-size: 0.75rem; color: var(--text-muted); line-height: 1.2; }
  .trio { display: flex; justify-content: center; align-items: flex-end; gap: 0.6rem; margin: 0.5rem 0; }
  .trio figure { flex: 0 1 80px; min-width: 0; }
  .trio figure.big { flex: 0 1 150px; }
  .orig { aspect-ratio: 1; display: flex; align-items: center; justify-content: center; }
  .na { font-size: 0.75rem; }
  .pic { display: block; width: 100%; height: auto; border: 1px solid color-mix(in srgb, var(--text-muted) 60%, transparent); }
  .strip { display: grid; grid-template-columns: repeat(7, 1fr); gap: 3px; margin: 0.4rem 0; }
  .samples { display: grid; grid-template-columns: repeat(8, 1fr); gap: 3px; margin: 0.4rem 0; }
  .px { fill: color-mix(in srgb, var(--text) calc(var(--a) * 100%), var(--bg-elev)); }
  .smprow { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; margin-top: 0.6rem; }
  .seed { font-size: 0.9rem; display: inline-flex; align-items: center; gap: 0.3rem; }
  .readout { font-size: 0.9rem; margin: 0.4rem 0; }
  :global(html[data-lite='true']) .vli * { transition: none; animation: none; }
</style>
