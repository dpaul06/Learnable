<script lang="ts">
  // P11.8: magnitude pruning on one trained network (run 0 of scripts/p11-8-pruning.py). The slider sets how many weights
  // to remove; the histogram shows the size of every weight and the cut, the grid shows the first layer with the cut weights
  // blanked, and the bars compare one global cut with cutting the same share from every layer.
  import Slider from '../kit/Slider.svelte';
  import { K_MAX, N_WEIGHTS, LAYER_SIZES, kept, sparsityPct, threshold, layerKept, W1, HIST, HIST_EDGES } from './pruneLab';

  let k = $state(10);
  const fmt1 = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
  const fmtInt = (n: number) => n.toLocaleString('en-US');

  const HW = 340, HH = 150, PL = 30, PR = 8, PT = 10, PB = 36;
  const nb = HIST.length;
  const lo = HIST_EDGES[0], hi = HIST_EDGES[nb];
  const HX = (e: number) => PL + ((HW - PL - PR) * (e - lo)) / (hi - lo);
  const maxCount = Math.max(...HIST);
  const HY = (c: number) => HH - PB - ((HH - PT - PB) * c) / maxCount;
  const thr = $derived(threshold(k));
  const logThr = $derived(thr > 0 ? Math.log10(thr) : -Infinity);
  const bars = $derived(HIST.map((c, i) => ({ x: HX(HIST_EDGES[i]), w: HX(HIST_EDGES[i + 1]) - HX(HIST_EDGES[i]) - 0.8, y: HY(c), h: HH - PB - HY(c), cut: (HIST_EDGES[i] + HIST_EDGES[i + 1]) / 2 <= logThr })));

  const G = 4.2; // cell size of the first-layer grid
  const gridPaths = $derived.by(() => {
    let pos = '', neg = '', nPos = 0, nNeg = 0;
    for (let r = 0; r < 64; r++) {
      for (let c = 0; c < 64; c++) {
        const w = W1[r][c];
        if (Math.abs(w) > thr) {
          const d = `M${(c * G).toFixed(1)},${(r * G).toFixed(1)}h${G - 0.4}v${G - 0.4}h${-(G - 0.4)}z`;
          if (w > 0) { pos += d; nPos++; } else { neg += d; nNeg++; }
        }
      }
    }
    return { pos, neg, nPos, nNeg };
  });

  const share = $derived(kept(k) / N_WEIGHTS);
  const layers = $derived(
    LAYER_SIZES.map((size, i) => ({
      name: ['Layer 1', 'Layer 2', 'Layer 3'][i],
      size,
      global: layerKept('oneshot', k)[i],
      even: Math.round(share * size),
    })),
  );
</script>

<div class="widget pt" data-testid="pt-root" data-k={k}>
  <Slider label="Weights pruned" bind:value={k} min={0} max={K_MAX} step={1} digits={0} format={(v) => `${fmt1(sparsityPct(Math.round(v)))}%`} />
  <p class="when" data-testid="pt-when">
    {#if thr > 0}Cut every weight whose size is at most <strong>{thr.toFixed(4)}</strong>: {fmtInt(kept(k))} of {fmtInt(N_WEIGHTS)} weights stay.{:else}Nothing is cut: all {fmtInt(N_WEIGHTS)} weights stay.{/if}
  </p>

  <svg class="hist" viewBox={`0 0 ${HW} ${HH}`} role="img"
    aria-label={`Histogram of the sizes of the ${fmtInt(N_WEIGHTS)} weights of the trained network on a log scale. ${thr > 0 ? `Weights of size ${thr.toFixed(4)} or less are cut, which leaves ${fmtInt(kept(k))}.` : 'Nothing is cut.'}`}>
    <line class="axis" x1={PL} y1={HH - PB} x2={HW - PR} y2={HH - PB} />
    {#each bars as b}
      <rect x={b.x} y={b.y} width={Math.max(0.5, b.w)} height={Math.max(0, b.h)} class={b.cut ? 'bar cutbar' : 'bar keepbar'} />
    {/each}
    {#if thr > 0}
      <line class="thr" x1={HX(logThr)} y1={PT - 4} x2={HX(logThr)} y2={HH - PB} />
    {/if}
    {#each [-3, -2, -1, 0] as e}
      <text class="tk" x={HX(e)} y={HH - PB + 13} text-anchor="middle">{e === 0 ? '1' : e === -1 ? '0.1' : e === -2 ? '0.01' : '≤0.001'}</text>
    {/each}
    <text class="tk" x={(PL + HW - PR) / 2} y={HH - 5} text-anchor="middle">size of a weight, |w| (log scale)</text>
    <text class="tk" x={PL - 4} y={PT + 6} text-anchor="end">{maxCount}</text>
    <text class="tk" x={PL - 4} y={HH - PB} text-anchor="end">0</text>
  </svg>
  <p class="note"><span class="dot cutdot"></span> cut <span class="dot keepdot"></span> kept. Bars count weights; the three layers are pooled.</p>

  <div class="gridwrap">
    <svg class="w1" viewBox={`0 0 ${64 * G} ${64 * G}`} role="img"
      aria-label={`First-layer weights, 64 hidden units by 64 pixels: ${gridPaths.nPos} positive and ${gridPaths.nNeg} negative weights are kept, the rest are blank.`}>
      <rect x="0" y="0" width={64 * G} height={64 * G} class="gbg" />
      <path d={gridPaths.pos} class="gpos" />
      <path d={gridPaths.neg} class="gneg" />
    </svg>
    <p class="note gcap"><span class="dot posdot"></span> positive <span class="dot negdot"></span> negative, blank = cut.
      Row = a hidden unit, column = a pixel. <span data-testid="pt-l1">{fmtInt(gridPaths.nPos + gridPaths.nNeg)}</span> of 4,096 kept.</p>
  </div>

  <table class="tb" data-testid="pt-table">
    <thead><tr><th>Layer</th><th>One global cut</th><th>Same share in each layer</th></tr></thead>
    <tbody>
      {#each layers as l, i}
        <tr>
          <th>{l.name}</th>
          <td data-testid={`pt-global-${i}`}>{fmtInt(l.global)} of {fmtInt(l.size)}</td>
          <td data-testid={`pt-even-${i}`}>{fmtInt(l.even)} of {fmtInt(l.size)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .when { margin: 0.3rem 0 0; font-size: 0.85rem; color: var(--text-muted); }
  .hist { display: block; width: 100%; max-width: 30rem; height: auto; margin: 0.4rem auto 0; }
  .axis { stroke: var(--c-axis); stroke-width: 1; }
  .tk { font-size: 10.5px; fill: var(--text-muted); }
  .bar { stroke: none; }
  .keepbar { fill: var(--c-value); }
  .cutbar { fill: var(--c-neutral); opacity: 0.55; }
  .thr { stroke: var(--text); stroke-width: 1.6; stroke-dasharray: 4 3; }
  .note { margin: 0.3rem 0.1rem 0; font-size: 0.8rem; color: var(--text-muted); }
  .dot { display: inline-block; width: 0.7rem; height: 0.7rem; margin: 0 0.15rem 0 0.4rem; vertical-align: -0.05rem; border: 1px solid var(--border); }
  .cutdot { background: var(--c-neutral); opacity: 0.55; }
  .keepdot, .posdot { background: var(--c-value); }
  .negdot { background: var(--c-second); }
  .gridwrap { display: grid; justify-items: center; margin-top: 0.8rem; }
  .w1 { width: 100%; max-width: 17rem; height: auto; display: block; border: 1px solid var(--text-muted); }
  .gbg { fill: var(--bg-elev); }
  .gpos { fill: var(--c-value); }
  .gneg { fill: var(--c-second); }
  .gcap { text-align: center; max-width: 24rem; }
  .tb { width: 100%; max-width: 30rem; border-collapse: collapse; font-size: 0.82rem; font-variant-numeric: tabular-nums; margin-top: 0.7rem; table-layout: fixed; }
  .tb th:first-child { width: 22%; }
  .tb td { white-space: nowrap; }
  .tb th, .tb td { padding: 0.25rem 0.3rem; border-bottom: 1px solid var(--border); text-align: left; }
  .tb td { text-align: right; font-weight: 600; }
  .tb thead th { font-size: 0.76rem; vertical-align: bottom; }
  .tb thead th:nth-child(n + 2) { text-align: right; }
</style>
