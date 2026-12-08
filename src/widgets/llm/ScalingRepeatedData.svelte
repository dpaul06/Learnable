<script lang="ts">
  // P10.B3: what repeated passes over the same data are worth, with the fitted decay of Muennighoff et al. 2023 (Eq. 5, R_D* = 15.39).
  import Slider from '../kit/Slider.svelte';
  import { effectiveTokens, RD_STAR } from './ScalingLawsMath';

  let le = $state(0.6); // log10 of epochs
  const epochs = $derived(Math.round(Math.pow(10, le) * 100) / 100);
  const eff = $derived(effectiveTokens(1, epochs)); // in units of the unique tokens
  const share = $derived(eff / epochs);
  const ceiling = 1 + RD_STAR;
  const marginal = $derived(effectiveTokens(1, epochs + 1) - eff); // worth of the next pass

  const quick = [1, 4, 16, 40, 100];
  let cw = $state(320);
  const H = 230;
  const P = { l: 44, r: 14, t: 18, b: 42 };
  const X: [number, number] = [0, 2];
  const Y: [number, number] = [0, 100];
  const sx = (e: number) => P.l + ((e - X[0]) / (X[1] - X[0])) * (cw - P.l - P.r);
  const sy = (v: number) => P.t + ((Y[1] - v) / (Y[1] - Y[0])) * (H - P.t - P.b);
  const grid = Array.from({ length: 81 }, (_, i) => (2 * i) / 80);
  const fitLine = $derived(grid.map((e) => `${sx(e).toFixed(1)},${sy(effectiveTokens(1, Math.pow(10, e))).toFixed(1)}`).join(' '));
  const freshLine = $derived(grid.map((e) => `${sx(e).toFixed(1)},${sy(Math.pow(10, e)).toFixed(1)}`).join(' '));
  const ticksX = [0, 1, 2];
  const ticksY = [0, 20, 40, 60, 80, 100];
  const fmt1 = (v: number) => (v >= 10 ? v.toFixed(1) : v.toFixed(2));
</script>

<div class="widget srd" data-testid="srd-root" data-epochs={epochs} data-eff={eff.toFixed(4)}>
  <p class="widget-title">What is a repeated token worth?</p>
  <div class="widget-row" role="group" aria-label="Epochs">
    {#each quick as q (q)}
      <button type="button" class="btn btn-small" class:active={epochs === q} aria-pressed={epochs === q} data-testid={`srd-e-${q}`} onclick={() => (le = Math.log10(q))}>{q} {q === 1 ? 'epoch' : 'epochs'}</button>
    {/each}
  </div>
  <div class="widget-controls">
    <Slider label="Passes over the same unique data (epochs)" value={le} min={0} max={2} step={0.02} digits={2} format={() => fmt1(epochs)} oninput={(v) => (le = v)} />
  </div>
  <div class="chart" bind:clientWidth={cw}>
    <svg viewBox={`0 0 ${cw} ${H}`} width="100%" height={H} role="img"
      aria-label={`Effective unique tokens against epochs, both on the scale of the unique data. After ${fmt1(epochs)} epochs the fit gives ${fmt1(eff)} times the unique data, against ${fmt1(epochs)} if repeats were as good as new data.`}>
      <defs><clipPath id="srd-clip"><rect x={P.l} y={P.t} width={Math.max(0, cw - P.l - P.r)} height={H - P.t - P.b} /></clipPath></defs>
      <g class="grid">
        {#each ticksX as e (e)}<line x1={sx(e)} x2={sx(e)} y1={P.t} y2={H - P.b} />{/each}
        {#each ticksY as v (v)}<line x1={P.l} x2={cw - P.r} y1={sy(v)} y2={sy(v)} />{/each}
      </g>
      <g class="axes">
        {#each ticksX as e (e)}<text x={sx(e)} y={H - P.b + 15} text-anchor="middle">{10 ** e}</text>{/each}
        {#each ticksY as v (v)}<text x={P.l - 5} y={sy(v) + 4} text-anchor="end">{v}</text>{/each}
        <text class="axis-label" x={(cw + P.l - P.r) / 2} y={H - 4} text-anchor="middle">epochs (log scale)</text>
        <text class="axis-label" x={P.l} y={P.t - 6}>worth, in units of the unique tokens</text>
      </g>
      <g clip-path="url(#srd-clip)">
        <polyline class="fresh" points={freshLine} />
        <polyline class="fit" points={fitLine} data-testid="srd-fit" />
        <line class="ceil" x1={P.l} x2={cw - P.r} y1={sy(ceiling)} y2={sy(ceiling)} />
        <circle class="now" cx={sx(le)} cy={sy(eff)} r="6.5" />
        <rect class="nowfresh" x={sx(le) - 5} y={sy(epochs) - 5} width="10" height="10" />
      </g>
    </svg>
  </div>
  <p class="widget-hint"><span class="c-neutral">- - -</span> repeats as good as new data (square). <span class="c-value">—</span> the fit (circle). Dotted: the ceiling 1 + R<sub>D</sub>* = {ceiling.toFixed(1)}.</p>
  <div class="readouts">
    <div>tokens processed: <b data-testid="srd-processed">{fmt1(epochs)}</b> times the unique data</div>
    <div>worth by the fit: <b data-testid="srd-eff">{fmt1(eff)}</b> times, which is <b data-testid="srd-share">{(share * 100).toFixed(0)}</b>% of what processing them as new data would give</div>
    <div>the next pass adds: <b data-testid="srd-marg">{marginal.toFixed(2)}</b> unique-data units, instead of 1</div>
  </div>
  <p class="status" data-testid="srd-status" aria-live="polite">
    {#if epochs <= 4}
      Up to about 4 epochs the fit says repeated data is worth nearly as much as new data (the paper reports negligible changes in loss for up to 4 epochs at a fixed compute budget).
    {:else if epochs < 40}
      Past about 4 epochs each extra pass is worth less and less: the next pass adds {marginal.toFixed(2)} unique-data units, not 1.
    {:else}
      At this many epochs an extra pass adds almost nothing ({marginal.toFixed(2)} unique-data units). The fit saturates at {ceiling.toFixed(1)} times the unique data, however long you train.
    {/if}
  </p>
  <p class="widget-hint">Eq. 5 of Muennighoff et al. (2023) with their fitted R<sub>D</sub>* = 15.39 (models up to 9B parameters, up to 900B tokens). The constant belongs to their setup, not to nature.</p>
</div>

<style>
  .btn.active { border-color: var(--accent); background: var(--accent-soft); }
  .chart { margin-top: 0.6rem; }
  svg { display: block; overflow: visible; font-family: var(--font-sans); }
  .grid line { stroke: var(--c-grid); stroke-width: 1; }
  .axes text { fill: var(--text-muted); font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .axes .axis-label { font-style: italic; font-weight: 600; font-size: 12px; }
  .fresh { fill: none; stroke: var(--c-neutral); stroke-width: 2; stroke-dasharray: 5 4; }
  .fit { fill: none; stroke: var(--c-value); stroke-width: 2.8; }
  .ceil { stroke: var(--c-value); stroke-width: 1.2; stroke-dasharray: 1.5 3; }
  .now { fill: var(--c-value); stroke: var(--bg-elev); stroke-width: 1.5; }
  .nowfresh { fill: var(--c-neutral); stroke: var(--bg-elev); stroke-width: 1.5; }
  .readouts { font-family: var(--font-sans); font-size: 0.85rem; }
  .readouts b { color: var(--c-value); font-family: var(--font-mono); }
  .c-neutral { color: var(--c-neutral); font-weight: 700; }
  .c-value { color: var(--c-value); font-weight: 700; }
</style>
