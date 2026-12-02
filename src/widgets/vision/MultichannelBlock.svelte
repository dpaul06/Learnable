<script lang="ts">
  // P5.5 signature widget: a 2-channel 3x3 input volume, 2x2 kernel blocks (one per output channel, up to 3), and a window
  // that steps over the 4 valid positions. The drawing stacks the channel slices (front slice = channel 0). The panel below
  // shows, for the selected output channel and position, the products of every input channel and their sum plus the bias.
  import { tick } from 'svelte';
  import { MC_INPUT, MC_KERNELS, MC_BIAS, sliceProducts, sumGrid, convolveVolume, outSize } from './multichannelFns';
  import { fmt } from '../kit/math';

  const CIN = MC_INPUT.length;
  const N = MC_INPUT[0].length;
  const K = MC_KERNELS[0][0].length;
  const M = outSize(N, K);

  let cout = $state(2);
  let block = $state(0);
  let pos = $state(0);

  const sel = $derived(Math.min(pos, M * M - 1));
  const si = $derived(Math.floor(sel / M));
  const sj = $derived(sel % M);
  const bsel = $derived(Math.min(block, cout - 1));
  const out = $derived(convolveVolume(MC_INPUT, MC_KERNELS, MC_BIAS, cout));
  const prods = $derived(MC_INPUT.map((_, c) => sliceProducts(MC_INPUT, MC_KERNELS, bsel, c, si, sj)));
  const sums = $derived(prods.map(sumGrid));
  const total = $derived(sums.reduce((s, v) => s + v, 0) + MC_BIAS[bsel]);
  const params = $derived(cout * (CIN * K * K + 1));
  const maxAbs = $derived(Math.max(1, ...out.flat(2).map((v) => Math.abs(v))));

  // Drawing geometry (viewBox units are pixels).
  const cs = 24, dx = 14, dy = 12, oxIn = 40, oxOut = 186, top = 14;
  const inW = N * cs + (CIN - 1) * dx;
  const sliceX = (ox: number, c: number) => ox + c * dx;
  const sliceY = (n: number, c: number) => top + (n - 1 - c) * dy;
  const VH = top + 3 * cs + 2 * dy + 20;
  const VW = oxOut + 3 * cs + 2 * dx + 6;
  const order = (n: number) => Array.from({ length: n }, (_, i) => n - 1 - i); // back slice first

  const outStyle = (v: number) => {
    const pct = Math.min(Math.abs(v) / maxAbs, 1) * 45;
    const col = v >= 0 ? 'var(--c-value)' : 'var(--c-neutral)';
    return `background: color-mix(in srgb, ${col} ${pct.toFixed(0)}%, var(--bg-elev));`;
  };

  let outBtns: HTMLButtonElement[] = [];
  const step = (d: number) => { pos = (sel + d + M * M) % (M * M); };
  async function onKey(e: KeyboardEvent) {
    const key = e.key;
    let ni = si, nj = sj;
    if (key === 'ArrowRight') nj = Math.min(M - 1, sj + 1);
    else if (key === 'ArrowLeft') nj = Math.max(0, sj - 1);
    else if (key === 'ArrowDown') ni = Math.min(M - 1, si + 1);
    else if (key === 'ArrowUp') ni = Math.max(0, si - 1);
    else return;
    e.preventDefault();
    pos = ni * M + nj;
    await tick();
    outBtns[ni * M + nj]?.focus();
  }
</script>

<div class="widget mc" data-testid="mc-root" data-cout={cout} data-block={bsel} data-pos={sel} data-value={total}
  data-sums={JSON.stringify(sums)} data-params={params} data-out={JSON.stringify(out)}>
  <div class="widget-row">
    <span class="cap inline">Output channels (kernel blocks):</span>
    {#each [1, 2, 3] as n (n)}
      <button type="button" class="btn btn-small" class:active={cout === n} aria-pressed={cout === n} data-testid={`mc-cout-${n}`} onclick={() => (cout = n)}>{n}</button>
    {/each}
  </div>

  <svg class="drawing" viewBox={`0 0 ${VW} ${VH}`} role="img"
    aria-label={`Input volume with ${CIN} channel slices of ${N} by ${N} numbers and a window of ${K} by ${K} at row ${si}, column ${sj} that spans every channel. Output volume with ${cout} feature maps of ${M} by ${M}; the value at row ${si}, column ${sj} is highlighted in each.`}>
    {#each order(CIN) as c (c)}
      {@const x0 = sliceX(oxIn, c)}
      {@const y0 = sliceY(CIN, c)}
      <g>
        {#each MC_INPUT[c] as row, i (i)}
          {#each row as v, j (j)}
            {@const inWin = i >= si && i < si + K && j >= sj && j < sj + K}
            <rect x={x0 + j * cs} y={y0 + i * cs} width={cs} height={cs} class="cell" class:win={inWin} />
          {/each}
        {/each}
        <rect x={x0 + sj * cs} y={y0 + si * cs} width={K * cs} height={K * cs} class="frame" />
        <text x={oxIn - 4} y={y0 + 8} class="lab" text-anchor="end">ch {c}</text>
      </g>
    {/each}
    {#each [[0, 0], [K, 0], [K, K], [0, K]] as [u, v], n (n)}
      <line x1={sliceX(oxIn, 0) + (sj + u) * cs} y1={sliceY(CIN, 0) + (si + v) * cs} x2={sliceX(oxIn, CIN - 1) + (sj + u) * cs} y2={sliceY(CIN, CIN - 1) + (si + v) * cs} class="edge" />
    {/each}
    {#each MC_INPUT[0] as row, i (i)}
      {#each row as v, j (j)}
        <text x={oxIn + j * cs + cs / 2} y={sliceY(CIN, 0) + i * cs + cs / 2 + 4} class="num" text-anchor="middle">{v}</text>
      {/each}
    {/each}
    <text x={oxIn + inW / 2 + 4} y={VH - 4} class="lab" text-anchor="middle">input volume</text>

    <text x={oxIn + inW + 12} y={top + 36} class="arrow" text-anchor="middle">&rarr;</text>

    {#each order(cout) as o (o)}
      {@const x0 = sliceX(oxOut, o)}
      {@const y0 = sliceY(cout, o)}
      <g>
        {#each out[o] as row, i (i)}
          {#each row as v, j (j)}
            <rect x={x0 + j * cs} y={y0 + i * cs} width={cs} height={cs} class="cell" class:win={i === si && j === sj} class:chosen={o === bsel} />
          {/each}
        {/each}
        <text x={oxOut - 4} y={y0 + 8} class="lab" text-anchor="end">out {o}</text>
      </g>
    {/each}
    {#each out[0] as row, i (i)}
      {#each row as v, j (j)}
        <text x={oxOut + j * cs + cs / 2} y={sliceY(cout, 0) + i * cs + cs / 2 + 4} class="num" text-anchor="middle">{fmt(v)}</text>
      {/each}
    {/each}
    <text x={oxOut + (M * cs + (cout - 1) * dx) / 2} y={VH - 4} class="lab" text-anchor="middle">output volume</text>
  </svg>
  <p class="widget-hint">Front slice = channel 0; the output slice with numbers is output 0. The window block spans every input channel. Each output slice is the feature map of one kernel block.</p>

  <div class="widget-row">
    <span class="cap inline">Show kernel block:</span>
    {#each Array.from({ length: cout }, (_, o) => o) as o (o)}
      <button type="button" class="btn btn-small" class:active={bsel === o} aria-pressed={bsel === o} data-testid={`mc-block-${o}`} onclick={() => (block = o)}>Output {o}</button>
    {/each}
  </div>

  <div class="chans">
    {#each prods as g, c (c)}
      <div class="chan" data-testid={`mc-chan-${c}`}>
        <div class="cap">Channel {c}: window &times; kernel slice</div>
        <div class="pg" style={`grid-template-columns: repeat(${K}, 3.3rem);`}>
          {#each g as r, a (a)}
            {#each r as p, d (d)}
              <span class="prod" title={`${MC_INPUT[c][si + a][sj + d]} times ${MC_KERNELS[bsel][c][a][d]} is ${p}`}><i>{MC_INPUT[c][si + a][sj + d]}&times;{fmt(MC_KERNELS[bsel][c][a][d])}</i><b>{fmt(p)}</b></span>
            {/each}
          {/each}
        </div>
        <div class="chs" data-testid={`mc-sum-${c}`}>sum: <b class="val">{fmt(sums[c])}</b></div>
      </div>
    {/each}
  </div>

  <p class="readout" data-testid="mc-readout" aria-live="polite">
    Output {bsel}, position {sel + 1} of {M * M} (row {si}, column {sj}): {sums.map((s) => fmt(s)).join(' + ')} + bias {fmt(MC_BIAS[bsel])} = <b class="val">{fmt(total)}</b>.
  </p>

  <div class="cap">Feature map of output {bsel}, {M}&times;{M}. Tap a cell, or use the arrow keys, to move the window.</div>
  <div class="ogrid" style={`grid-template-columns: repeat(${M}, 3.4rem);`} role="group" aria-label={`Feature map of output ${bsel}`} tabindex="-1" onkeydown={onKey} data-testid="mc-out">
    {#each out[bsel] as r, i (i)}
      {#each r as v, j (j)}
        <button type="button" class="ocell" class:sel={i === si && j === sj} style={outStyle(v)} bind:this={outBtns[i * M + j]}
          tabindex={i === si && j === sj ? 0 : -1} aria-pressed={i === si && j === sj} data-testid={`mc-out-${i}-${j}`}
          aria-label={`Output ${bsel}, row ${i}, column ${j}, value ${v}`} onclick={() => (pos = i * M + j)}>{fmt(v)}</button>
      {/each}
    {/each}
  </div>
  <div class="widget-row">
    <button type="button" class="btn btn-small" data-testid="mc-prev" onclick={() => step(-1)}>&larr; Previous position</button>
    <button type="button" class="btn btn-small" data-testid="mc-next" onclick={() => step(1)}>Next position &rarr;</button>
  </div>

  <p class="readout" data-testid="mc-params">
    Weights: {cout} &times; {CIN} &times; {K} &times; {K} = {cout * CIN * K * K}, plus {cout} biases = <b>{params}</b> learned numbers. Output volume: {cout} &times; {M} &times; {M}.
  </p>
</div>

<style>
  .mc .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin: 0.5rem 0 0.25rem; }
  .cap.inline { margin: 0; align-self: center; }
  .drawing { width: 100%; max-width: 340px; height: auto; display: block; margin: 0.4rem 0 0; }
  .cell { fill: var(--bg-elev); stroke: var(--c-grid); stroke-width: 1; }
  .cell.win { fill: color-mix(in srgb, var(--c-value) 28%, var(--bg-elev)); }
  .cell.chosen.win { stroke: var(--c-value); stroke-width: 1.5; }
  .frame { fill: none; stroke: var(--c-value); stroke-width: 2.5; }
  .edge { stroke: var(--c-value); stroke-width: 1.2; stroke-dasharray: 3 2; }
  .num { font-size: 11px; fill: var(--text); font-variant-numeric: tabular-nums; paint-order: stroke; stroke: var(--bg-elev); stroke-width: 2px; stroke-linejoin: round; }
  .lab { font-size: 10.5px; fill: var(--text-muted); }
  .arrow { font-size: 18px; fill: var(--text-muted); }
  .chans { display: flex; flex-wrap: wrap; gap: 0.2rem 1.2rem; }
  .pg, .ogrid { display: grid; gap: 3px; width: max-content; }
  .prod { display: grid; place-items: center; height: 2.5rem; border: 1px solid var(--c-grid); border-radius: 6px; line-height: 1.05; background: var(--bg-elev); }
  .prod i { font-style: normal; font-size: 0.62rem; color: var(--text-muted); }
  .prod b { font-size: 0.9rem; color: var(--c-value); font-variant-numeric: tabular-nums; }
  .chs { font-size: 0.85rem; margin-top: 0.2rem; }
  .ocell { font: inherit; font-size: 0.95rem; font-weight: 600; font-variant-numeric: tabular-nums; height: 2.75rem; min-width: 44px; border: 1.5px solid var(--c-grid); border-radius: 6px; color: var(--text); cursor: pointer; }
  .ocell.sel { border: 3px solid var(--c-value); }
  .ocell:focus-visible, .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .readout { font-size: 0.9rem; margin: 0.4rem 0; overflow-wrap: anywhere; }
  .val { color: var(--c-value); }
  :global(html[data-lite='true']) .mc * { transition: none; animation: none; }
</style>
