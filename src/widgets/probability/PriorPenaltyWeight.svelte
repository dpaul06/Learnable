<script lang="ts">
  // P1.D11: one weight w. The data pull it toward z (its maximum-likelihood value), the prior pulls it toward 0.
  // The widget draws the negative log-likelihood, the prior's penalty (the negative log prior) and their sum; the MAP is the lowest point of the sum.
  import { fmt } from '../kit/math';
  import Slider from '../kit/Slider.svelte';
  import { dataTerm, penalty, mapWeight, strength, weightVerdict, type PriorKind } from './priorPenalty';

  let z = $state(3);
  let kind = $state<PriorKind>('gaussian');
  let spread = $state(1);

  const w = $derived(mapWeight(z, kind, spread));
  const lam = $derived(strength(kind, spread));
  const v = $derived(weightVerdict(z, kind, spread));

  let wC = $state(320);
  const H = 250;
  const pad = { top: 40, right: 14, bottom: 40, left: 34 };
  const XR = 5;
  const YMAX = 10;
  const M = 400;
  const ws = Array.from({ length: M + 1 }, (_, i) => -XR + (2 * XR * i) / M);
  const sx = (x: number) => pad.left + ((x + XR) / (2 * XR)) * (wC - pad.left - pad.right);
  const sy = (y: number) => H - pad.bottom - (y / YMAX) * (H - pad.top - pad.bottom);
  const path = (f: (x: number) => number) => ws.map((x, i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(f(x)).toFixed(1)}`).join('');
  const dPath = $derived(path((x) => dataTerm(x, z)));
  const pPath = $derived(path((x) => penalty(x, kind, spread)));
  const tPath = $derived(path((x) => dataTerm(x, z) + penalty(x, kind, spread)));
  const clipId = `clip-${Math.random().toString(36).slice(2, 8)}`;
  const rowY = { z: 12, map: 26 };
  const label = $derived(
    `Curves against the weight w from −5 to 5: the data's negative log-likelihood with its lowest point at ${fmt(z, 1)}, the penalty from a ${kind === 'gaussian' ? 'Gaussian' : 'Laplace'} prior, and their sum, whose lowest point, the MAP weight, is ${fmt(w, 3)}.`,
  );
</script>

<div class="widget ppw">
  <p class="widget-title">One weight: the data pull one way, the prior pulls to zero</p>

  <div class="chips" role="group" aria-label="Kind of prior">
    <span class="chip-label">Prior</span>
    <button type="button" class="btn btn-small" aria-pressed={kind === 'gaussian'} onclick={() => (kind = 'gaussian')}>Gaussian (L2)</button>
    <button type="button" class="btn btn-small" aria-pressed={kind === 'laplace'} onclick={() => (kind = 'laplace')}>Laplace (L1)</button>
  </div>
  <div class="widget-controls two">
    <Slider label="Best weight for the data alone" bind:value={z} min={-4} max={4} step={0.1} digits={1} />
    <Slider label={kind === 'gaussian' ? 'Prior spread τ (small = strong prior)' : 'Prior scale β (small = strong prior)'} bind:value={spread} min={0.2} max={5} step={0.1} digits={1} />
  </div>

  <div class="status {v.kind}" aria-live="polite" data-testid="status">{v.text}</div>

  <div class="chart" bind:clientWidth={wC}>
    <svg viewBox={`0 0 ${wC} ${H}`} width="100%" height={H} role="img" aria-label={label}>
      <defs><clipPath id={clipId}><rect x={pad.left} y={sy(YMAX)} width={wC - pad.left - pad.right} height={sy(0) - sy(YMAX)} /></clipPath></defs>
      <g class="grid">
        {#each [0, 2, 4, 6, 8, 10] as t}<line x1={pad.left} x2={wC - pad.right} y1={sy(t)} y2={sy(t)} />{/each}
      </g>
      <g class="axis">
        <line x1={pad.left} x2={wC - pad.right} y1={sy(0)} y2={sy(0)} />
        <line x1={sx(0)} x2={sx(0)} y1={sy(YMAX)} y2={sy(0)} class="zero" />
        {#each [0, 2, 4, 6, 8, 10] as t}<text x={pad.left - 6} y={sy(t) + 4} text-anchor="end">{t}</text>{/each}
        {#each [-4, -2, 0, 2, 4] as t}<text x={sx(t)} y={sy(0) + 15} text-anchor="middle">{fmt(t, 0)}</text>{/each}
        <text class="title" x={(pad.left + wC - pad.right) / 2} y={H - 6} text-anchor="middle">weight w</text>
      </g>
      <g clip-path={`url(#${clipId})`}>
        <path d={dPath} class="c-data" />
        <path d={pPath} class="c-pen" />
        <path d={tPath} class="c-sum" />
      </g>
      <line class="drop z" x1={sx(z)} x2={sx(z)} y1={rowY.z} y2={sy(0)} />
      <path class="mk z" d={`M${sx(z)},${rowY.z - 6}L${sx(z) + 6},${rowY.z}L${sx(z)},${rowY.z + 6}L${sx(z) - 6},${rowY.z}Z`} />
      <line class="drop map" x1={sx(w)} x2={sx(w)} y1={rowY.map} y2={sy(0)} />
      <circle class="mk map" cx={sx(w)} cy={rowY.map} r="5.5" />
    </svg>
  </div>
  <p class="legend">
    <span class="lg"><span class="sw data-sw"></span>data: negative log-likelihood</span>
    <span class="lg"><span class="sw pen-sw"></span>prior: its penalty (negative log prior)</span>
    <span class="lg"><span class="sw sum-sw"></span>sum</span>
  </p>
  <p class="legend">
    <span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><path class="mk z" d="M6,0L12,6L6,12L0,6Z" /></svg>MLE (lowest point of the data curve)</span>
    <span class="lg"><svg class="key" viewBox="0 0 12 12" aria-hidden="true"><circle class="mk map" cx="6" cy="6" r="5" /></svg>MAP (lowest point of the sum)</span>
  </p>

  <div class="readouts two" data-testid="readouts">
    <span>MLE weight = <b data-testid="z">{fmt(z, 2)}</b></span>
    <span>MAP weight = <b data-testid="w">{fmt(w, 3)}</b></span>
    <span>λ in ½(w − z)² + λ × penalty = <b data-testid="lam">{fmt(lam, 2)}</b></span>
    <span>kept from the data = <b data-testid="kept">{z === 0 ? '—' : fmt(100 * (w / z), 0) + '%'}</b></span>
  </div>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; margin: 0.6rem 0.25rem 0; }
  .chip-label { font-size: 0.85rem; font-weight: 700; color: var(--text-muted); min-width: 2.6rem; }
  button[aria-pressed='true'] { background: var(--accent); color: var(--bg); border-color: var(--accent); }
  .chart { width: 100%; margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  svg.key { display: inline-block; width: 12px; height: 12px; vertical-align: -1px; margin-right: 0.3rem; overflow: visible; }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axis line { stroke: var(--c-axis); stroke-width: 1.25; }
  .axis line.zero { stroke-dasharray: 2 4; opacity: 0.7; }
  .axis text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axis text.title { font-style: italic; font-weight: 600; font-size: 12px; }
  .c-data { fill: none; stroke: var(--c-value); stroke-width: 2.2; stroke-dasharray: 6 4; }
  .c-pen { fill: none; stroke: var(--c-second); stroke-width: 2.2; }
  .c-sum { fill: none; stroke: var(--c-good); stroke-width: 3; }
  .drop { stroke-width: 1.4; stroke-dasharray: 3 3; opacity: 0.8; }
  .drop.z { stroke: var(--c-value); }
  .drop.map { stroke: var(--c-good); }
  .mk { stroke: var(--bg-elev); stroke-width: 1.5; }
  .mk.z { fill: var(--c-value); }
  .mk.map { fill: var(--c-good); }
  .legend { margin: 0.25rem 0.25rem 0; font-size: 0.82rem; color: var(--text-muted); display: flex; flex-wrap: wrap; gap: 0.15rem 0.9rem; align-items: center; }
  .lg { display: inline-block; }
  .sw { display: inline-block; width: 16px; height: 0; margin-right: 0.3rem; vertical-align: middle; border-top: 3px solid; }
  .data-sw { border-color: var(--c-value); border-top-style: dashed; }
  .pen-sw { border-color: var(--c-second); }
  .sum-sw { border-color: var(--c-good); border-top-width: 4px; }
  .readouts b { color: var(--c-value); }
</style>
