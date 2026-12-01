<script lang="ts">
  // P3.A8: decision regions of the trained 3-class softmax model on the made-up 2-D data. Move the query point, read its logits and probabilities.
  import Slider from '../kit/Slider.svelte';
  import { softmaxT, logits, showP, showNum, CLASS_NAMES, DATA_X, DATA_Y } from './softmaxFns';

  const LIM = 4.5;
  const SIZE = 300;
  const G = 30; // grid cells per side
  const toPx = (v: number) => ((v + LIM) / (2 * LIM)) * SIZE;
  const toPy = (v: number) => SIZE - ((v + LIM) / (2 * LIM)) * SIZE;

  // One colored cell per grid square: the class with the largest logit; opacity grows with its probability.
  const cells: { x: number; y: number; k: number; o: number }[] = [];
  for (let i = 0; i < G; i++) {
    for (let j = 0; j < G; j++) {
      const x1 = -LIM + ((i + 0.5) / G) * 2 * LIM;
      const x2 = -LIM + ((j + 0.5) / G) * 2 * LIM;
      const p = softmaxT(logits([x1, x2]));
      const k = p.indexOf(Math.max(...p));
      cells.push({ x: (i / G) * SIZE, y: SIZE - ((j + 1) / G) * SIZE, k, o: 0.12 + 0.5 * ((p[k] - 1 / 3) / (2 / 3)) });
    }
  }

  let q = $state([0.5, -0.5]);
  let showData = $state(true);
  const z = $derived(logits(q));
  const p = $derived(softmaxT(z));
  const top = $derived(p.indexOf(Math.max(...p)));
  const cs = SIZE / G;

  function tap(e: MouseEvent) {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 * LIM - LIM;
    const y = (1 - (e.clientY - r.top) / r.height) * 2 * LIM - LIM;
    q = [Math.round(Math.max(-LIM, Math.min(LIM, x)) * 10) / 10, Math.round(Math.max(-LIM, Math.min(LIM, y)) * 10) / 10];
  }
  const shapes = ['circle', 'square', 'triangle'];
</script>

<div class="widget srm">
  <p class="widget-title">Three classes, linear boundaries</p>
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
  <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label="Map of the three decision regions with the 24 training points and the query point" onclick={tap} data-testid="srm-map">
    {#each cells as cell}
      <rect x={cell.x} y={cell.y} width={cs} height={cs} shape-rendering="crispEdges" fill={`var(--k${cell.k})`} opacity={cell.o} />
    {/each}
    <line x1={toPx(0)} y1="0" x2={toPx(0)} y2={SIZE} class="axis" />
    <line x1="0" y1={toPy(0)} x2={SIZE} y2={toPy(0)} class="axis" />
    {#if showData}
      {#each DATA_X as pt, i}
        {@const k = DATA_Y[i]}
        {#if k === 0}
          <circle cx={toPx(pt[0])} cy={toPy(pt[1])} r="4.5" class="pt k0" />
        {:else if k === 1}
          <rect x={toPx(pt[0]) - 4} y={toPy(pt[1]) - 4} width="8" height="8" class="pt k1" />
        {:else}
          <polygon points={`${toPx(pt[0])},${toPy(pt[1]) - 5.5} ${toPx(pt[0]) - 5},${toPy(pt[1]) + 4} ${toPx(pt[0]) + 5},${toPy(pt[1]) + 4}`} class="pt k2" />
        {/if}
      {/each}
    {/if}
    <circle cx={toPx(q[0])} cy={toPy(q[1])} r="9" class="query" />
    <circle cx={toPx(q[0])} cy={toPy(q[1])} r="2" class="queryDot" />
    <text x={SIZE - 4} y={toPy(0) - 4} text-anchor="end" class="tick">x₁</text>
    <text x={toPx(0) + 4} y="11" class="tick">x₂</text>
  </svg>

  <div class="legend">
    <span class="k0">● Class A</span><span class="k1">■ Class B</span><span class="k2">▲ Class C</span>
    <label class="chk"><input type="checkbox" bind:checked={showData} data-testid="srm-data" /> show the 24 points</label>
  </div>

  <div class="widget-controls two">
    <Slider label="Query x₁" bind:value={q[0]} min={-4.5} max={4.5} step={0.1} digits={1} />
    <Slider label="Query x₂" bind:value={q[1]} min={-4.5} max={4.5} step={0.1} digits={1} />
  </div>

  <div class="readouts">
    <span class="full">logits z: <b data-testid="srm-z">{z.map((v) => showNum(v, 2)).join(', ')}</b></span>
    <span class="full c-value">probabilities p: <b data-testid="srm-p">{p.map(showP).join(', ')}</b></span>
    <span class="full">predicted class (largest logit): <b data-testid="srm-top">{CLASS_NAMES[top]}</b></span>
  </div>
  <p class="widget-hint">
    Shading shows the predicted class, and the color is stronger where the model is more sure. Where two regions meet, their logits are equal and the two probabilities tie. Tap the map or use the sliders to move the query point. The model is the one trained in the lesson (200 steps of gradient descent on the 24 made-up points).
  </p>
</div>

<style>
  .srm { --k0: var(--c-value); --k1: var(--c-second); --k2: #0f8a8a; }
  :global([data-theme='dark']) .srm { --k2: #3cc6c6; }
  svg { display: block; width: 100%; max-width: 420px; margin: 0 auto; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg); cursor: crosshair; touch-action: manipulation; }
  .axis { stroke: var(--c-axis); stroke-width: 1; stroke-dasharray: 3 3; }
  .pt { stroke: var(--text); stroke-width: 1; }
  .pt.k0 { fill: var(--k0); } .pt.k1 { fill: var(--k1); } .pt.k2 { fill: var(--k2); }
  .query { fill: none; stroke: var(--text); stroke-width: 2.5; }
  .queryDot { fill: var(--text); }
  .tick { fill: var(--text-muted); font-size: 11px; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; justify-content: center; margin-top: 0.5rem; font-size: 0.88rem; font-weight: 600; }
  .legend .k0 { color: var(--k0); } .legend .k1 { color: var(--k1); } .legend .k2 { color: var(--k2); }
  .chk { font-weight: 500; color: var(--text); }
  .widget-controls { margin-top: 0.75rem; }
  .readouts { overflow-wrap: anywhere; }
</style>
