<script lang="ts">
  // P5.13 widget: a transposed convolution computed by scattering. Every input value times the kernel is added into the output at
  // the position (i*s, j*s). Choose the input size n, kernel size k, stride s, padding p and output padding o, pick an input cell
  // to see its contribution, and switch to the number of inputs that reach each output cell (uneven for k not divisible by s).
  import { TC_INPUTS, tcKernel, tcSize, transposedConv } from './segmentationFns';

  let n = $state(2);
  let k = $state(3);
  let s = $state(2);
  let p = $state(0);
  let o = $state(0);
  let view = $state<'values' | 'counts'>('values');
  let selR = $state(0);
  let selC = $state(0);

  const x = $derived(TC_INPUTS[n]);
  const K = $derived(tcKernel(k));
  const oEff = $derived(Math.min(o, s - 1));
  const size = $derived(tcSize(n, k, s, p, oEff));
  const R = $derived(transposedConv(x, K, s, p, oEff));
  const i = $derived(Math.min(selR, n - 1));
  const j = $derived(Math.min(selC, n - 1));
  const G = $derived(R.grid.length); // the whole scatter grid
  const cellG = $derived(Math.max(14, Math.min(40, Math.floor(300 / Math.max(G, 1)))));
  const cellI = 34;
  const maxCount = $derived(Math.max(1, ...R.gridCounts.flat()));
  const uneven = $derived(k % s !== 0);
  const showNum = $derived(cellG >= 22);
  const idxN = $derived(Array.from({ length: n }, (_, a) => a));
  const idxG = $derived(Array.from({ length: G }, (_, a) => a));
  const kept = (a: number, b: number) => a >= p && a < p + size && b >= p && b < p + size;
  const inBlock = (a: number, b: number) => a >= i * s && a < i * s + k && b >= j * s && b < j * s + k;
  const formula = $derived(`(${n} − 1)·${s} − 2·${p} + (${k} − 1) + ${oEff} + 1 = ${size}`);
  const label = $derived(`Transposed convolution of a ${n} by ${n} input with a ${k} by ${k} kernel, stride ${s}, padding ${p}, output padding ${oEff}. ` + (R.valid ? `Output ${size} by ${size}.` : 'The output size would be zero or less, so PyTorch raises an error.'));

  function setS(v: number) { s = v; if (o > v - 1) o = v - 1; }
  function pickKey(e: KeyboardEvent) {
    let a = i, b = j;
    if (e.key === 'ArrowUp') a--;
    else if (e.key === 'ArrowDown') a++;
    else if (e.key === 'ArrowLeft') b--;
    else if (e.key === 'ArrowRight') b++;
    else return;
    e.preventDefault();
    selR = Math.max(0, Math.min(n - 1, a)); selC = Math.max(0, Math.min(n - 1, b));
  }
  const fmtV = (v: number) => String(v);
</script>

<div class="widget tcx" data-testid="tc-root" data-out={JSON.stringify(R.out)} data-counts={JSON.stringify(R.counts)} data-size={size} data-valid={R.valid}
  data-n={n} data-k={k} data-s={s} data-p={p} data-o={oEff} data-uneven={uneven} data-view={view} role="group" aria-label={label}>
  <div class="widget-row" role="group" aria-label="Input size">
    <span class="lab">Input</span>
    {#each [2, 3] as v (v)}<button type="button" class="btn btn-small" class:active={n === v} aria-pressed={n === v} data-testid={`tc-n-${v}`} onclick={() => (n = v)}>{v}×{v}</button>{/each}
    <span class="lab">Kernel k</span>
    {#each [1, 2, 3, 4] as v (v)}<button type="button" class="btn btn-small" class:active={k === v} aria-pressed={k === v} data-testid={`tc-k-${v}`} onclick={() => (k = v)}>{v}</button>{/each}
  </div>
  <div class="widget-row" role="group" aria-label="Stride, padding and output padding">
    <span class="lab">Stride s</span>
    {#each [1, 2, 3] as v (v)}<button type="button" class="btn btn-small" class:active={s === v} aria-pressed={s === v} data-testid={`tc-s-${v}`} onclick={() => setS(v)}>{v}</button>{/each}
    <span class="lab">Padding p</span>
    {#each [0, 1, 2] as v (v)}<button type="button" class="btn btn-small" class:active={p === v} aria-pressed={p === v} data-testid={`tc-p-${v}`} onclick={() => (p = v)}>{v}</button>{/each}
    <span class="lab">Output padding</span>
    {#each [0, 1, 2] as v (v)}<button type="button" class="btn btn-small" class:active={oEff === v} aria-pressed={oEff === v} aria-disabled={v > s - 1} data-testid={`tc-o-${v}`} onclick={() => { if (v <= s - 1) o = v; }}>{v}</button>{/each}
  </div>
  <div class="widget-row" role="group" aria-label="What to show">
    <button type="button" class="btn btn-small" class:active={view === 'values'} aria-pressed={view === 'values'} data-testid="tc-view-values" onclick={() => (view = 'values')}>Values</button>
    <button type="button" class="btn btn-small" class:active={view === 'counts'} aria-pressed={view === 'counts'} data-testid="tc-view-counts" onclick={() => (view = 'counts')}>How many inputs reach each cell</button>
  </div>

  <p class="readout" role="status" data-testid="tc-readout">
    Output size: <b data-testid="tc-formula">{formula}</b><br />
    {#if R.valid}{#if uneven}<span class="warn">k is not divisible by s: uneven overlap</span>{:else}<span class="ok">k is divisible by s: even overlap away from the border</span>{/if}{:else}<span class="bad">size 0 or less: PyTorch raises an error</span>{/if}
  </p>

  {#if R.valid}
    <div class="grids">
      <div class="gcol">
        <div class="cap">Input {n}×{n}. Pick a cell, or use the arrow keys.</div>
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <svg viewBox={`0 0 ${n * cellI} ${n * cellI}`} class="grid" style={`max-width:${n * cellI}px`} role="group" tabindex="0" aria-label={`Input, ${n} by ${n}. Selected row ${i}, column ${j}, value ${x[i][j]} (counted from 0). Arrow keys move the selection.`} data-testid="tc-input" onkeydown={pickKey}>
          {#each idxN as a (a)}{#each idxN as b (b)}
            <rect x={b * cellI} y={a * cellI} width={cellI} height={cellI} role="presentation" class="inp" class:sel={a === i && b === j} onclick={() => { selR = a; selC = b; }} data-r={a} data-c={b} />
            <text x={b * cellI + cellI / 2} y={a * cellI + cellI / 2 + 5} class="num fwd">{x[a][b]}</text>
          {/each}{/each}
        </svg>
        <div class="cap kcap">Kernel {k}×{k} (the same for every input)</div>
        <svg viewBox={`0 0 ${k * 26} ${k * 26}`} class="grid" style={`max-width:${k * 26}px`} role="img" aria-label={`Kernel, ${k} by ${k}, values ${K.map((r) => r.join(' ')).join(' / ')}`} data-testid="tc-kernel">
          {#each K as row, a (a)}{#each row as v, b (b)}
            <rect x={b * 26} y={a * 26} width="26" height="26" class="kern" />
            <text x={b * 26 + 13} y={a * 26 + 18} class="num">{v}</text>
          {/each}{/each}
        </svg>
      </div>
      <div class="gcol">
        <div class="cap">Output {size}×{size}{#if p > 0 || oEff > 0}{' '}(the grey margin is cut off by padding{oEff > 0 ? '; output padding keeps more cells at the bottom and right' : ''}){/if}</div>
        <svg viewBox={`0 0 ${G * cellG} ${G * cellG}`} class="grid" style={`max-width:${G * cellG}px`} role="img" aria-label={view === 'values' ? `Output values: ${R.out.map((r) => r.join(' ')).join(' / ')}` : `Number of inputs reaching each output cell: ${R.counts.map((r) => r.join(' ')).join(' / ')}`} data-testid="tc-output">
          {#each idxG as a (a)}{#each idxG as b (b)}
            {@const kp = kept(a, b)}
            {@const extra = a >= R.full || b >= R.full}
            <rect x={b * cellG} y={a * cellG} width={cellG} height={cellG} class="og" class:cut={!kp} class:extra={extra && kp}
              class:blk={inBlock(a, b)} style={view === 'counts' ? `--a:${0.1 + 0.7 * (R.gridCounts[a][b] / maxCount)}` : ''} class:cnt={view === 'counts'} />
            {#if showNum && kp}
              <text x={b * cellG + cellG / 2} y={a * cellG + cellG / 2 + 4} class="num" class:fwd={view === 'values'}>{view === 'values' ? fmtV(R.grid[a][b]) : R.gridCounts[a][b]}</text>
            {/if}
          {/each}{/each}
          <rect x={j * s * cellG + 1} y={i * s * cellG + 1} width={k * cellG - 2} height={k * cellG - 2} class="win" data-testid="tc-block" />
          <rect x={p * cellG} y={p * cellG} width={size * cellG} height={size * cellG} class="keepframe" />
        </svg>
      </div>
    </div>
    <p class="widget-hint" data-testid="tc-hint">
      Input cell ({i}, {j}) has the value <b>{x[i][j]}</b>. It adds {x[i][j]} × kernel to the dashed block: output rows {i * s - p} to {i * s + k - 1 - p}, columns {j * s - p} to {j * s + k - 1 - p}{(i * s - p < 0 || j * s - p < 0 || i * s + k - 1 - p >= size || j * s + k - 1 - p >= size) ? ' (parts outside the frame are cut off)' : ''}.
      {#if view === 'counts'}With k = {k} and s = {s}, {k % s === 0 ? 'k is divisible by s, so the overlap is even away from the edges.' : 'k is not divisible by s, so the overlap alternates: the pattern behind checkerboard artifacts.'}{/if}
    </p>
  {:else}
    <p class="widget-hint bad" data-testid="tc-error">With these settings the output would have size {size}. Lower the padding p, or raise the kernel k, the stride s or the input size.</p>
  {/if}
  <ul class="legend">
    <li><span class="sw blksw"></span> block written by the picked input cell</li>
    <li><span class="sw cutsw"></span> cut off by padding</li>
    {#if oEff > 0}<li><span class="sw extrasw"></span> beyond the last block (output padding; nothing is written there)</li>{/if}
  </ul>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn[aria-disabled="true"] { opacity: 0.45; cursor: default; }
  .lab { font-size: 0.85rem; color: var(--text-muted); }
  .readout { margin: 0.4rem 0; font-size: 0.95rem; }
  .ok { color: var(--c-good); font-weight: 600; }
  .warn { color: var(--text); font-weight: 600; }
  .bad { color: var(--c-bad); font-weight: 600; }
  .grids { display: flex; flex-wrap: wrap; gap: 0.7rem 1.4rem; margin: 0.5rem 0; align-items: flex-start; }
  .gcol { min-width: 0; }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin-bottom: 3px; max-width: 300px; }
  .kcap { margin-top: 0.6rem; }
  .grid { display: block; width: 100%; height: auto; outline-offset: 3px; }
  .inp { fill: var(--bg-elev); stroke: color-mix(in srgb, var(--text-muted) 55%, transparent); stroke-width: 0.8; cursor: pointer; }
  .inp.sel { stroke: var(--text); stroke-width: 2.6; }
  .kern { fill: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); stroke: color-mix(in srgb, var(--text-muted) 45%, transparent); stroke-width: 0.8; }
  .og { fill: var(--bg-elev); stroke: color-mix(in srgb, var(--text-muted) 45%, transparent); stroke-width: 0.8; }
  .og.blk { fill: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); }
  .og.cnt { fill: color-mix(in srgb, var(--c-second) calc(var(--a) * 100%), var(--bg-elev)); }
  .og.cut { fill: color-mix(in srgb, var(--text-muted) 22%, var(--bg-elev)); opacity: 0.7; }
  .og.extra { stroke-dasharray: 2 2; }
  .win { fill: none; stroke: var(--text); stroke-width: 2.2; stroke-dasharray: 5 3; pointer-events: none; }
  .keepframe { fill: none; stroke: var(--c-value); stroke-width: 2; pointer-events: none; }
  .none { display: none; }
  .num { font-size: 12px; text-anchor: middle; font-variant-numeric: tabular-nums; fill: var(--text); font-weight: 600; paint-order: stroke; stroke: var(--bg); stroke-width: 3px; stroke-linejoin: round; pointer-events: none; }
  .num.fwd { fill: var(--c-value); }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; padding: 0; margin: 0.3rem 0; font-size: 0.82rem; color: var(--text-muted); }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .sw { display: inline-flex; width: 16px; height: 16px; border: 1px solid var(--c-grid); border-radius: 3px; }
  .blksw { border: 2px dashed var(--text); background: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); }
  .cutsw { background: color-mix(in srgb, var(--text-muted) 30%, var(--bg-elev)); }
  .extrasw { border: 1px dashed var(--text-muted); }
  :global(html[data-lite='true']) .tcx * { transition: none; animation: none; }
</style>
