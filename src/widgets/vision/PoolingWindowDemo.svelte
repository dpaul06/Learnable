<script lang="ts">
  // P5.6 widget: max and average pooling of a small 8x8 image (values 0-9). Choose the window k and stride s, shift the image by
  // whole pixels and see which outputs change, pick an output cell to see its window, and switch to the gradient of the sum of
  // all outputs (orange): max pooling gives 1 to the first maximum of each window, average pooling gives 1/k^2 to each cell.
  import { STROKE, DOT, N, shiftImg, pool, gradSum, outLen, type PoolKind } from './poolingFns';

  let img = $state<'stroke' | 'dot'>('stroke');
  let kind = $state<PoolKind>('max');
  let k = $state(2);
  let s = $state(2);
  let shift = $state(0);
  let view = $state<'values' | 'grad'>('values');
  let selR = $state(0);
  let selC = $state(1);

  const base = $derived(img === 'stroke' ? STROKE : DOT);
  const shifted = $derived(shiftImg(base, shift));
  const m = $derived(outLen(k, s));
  const P = $derived(pool(shifted, kind, k, s));
  const P0 = $derived(pool(base, kind, k, s));
  const G = $derived(gradSum(shifted, kind, k, s));
  const r = $derived(Math.min(selR, m - 1));
  const c = $derived(Math.min(selC, m - 1));
  const changed = $derived(P.out.map((row, i) => row.map((v, j) => Math.abs(v - P0.out[i][j]) > 1e-9)));
  const nChanged = $derived(changed.flat().filter(Boolean).length);
  // A shift by a multiple of the stride moves every output by shift/s cells (the cells that enter at the edge are ignored).
  const q = $derived(shift !== 0 && shift % s === 0 ? shift / s : 0);
  const moved = $derived(q !== 0 && P.out.every((row, i) => row.every((v, j) => j - q < 0 || j - q >= m || Math.abs(v - P0.out[i][j - q]) < 1e-9)));
  // The cell that wins the window of the selected output (max pooling).
  const win = $derived<[number, number]>(P.arg[r][c]);
  const unread = (a: number, b: number) => a >= (m - 1) * s + k || b >= (m - 1) * s + k;

  const cell = 30;
  const fmtV = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2));
  const fmtG = (v: number) => (v === 0 ? '0' : Number.isInteger(v) ? String(v) : v.toFixed(2));
  const maxG = $derived(Math.max(1e-9, ...G.flat()));
  const label = $derived(`${kind === 'max' ? 'Max' : 'Average'} pooling, window ${k} by ${k}, stride ${s}: output ${m} by ${m}. Shift ${shift}. ${nChanged} of ${m * m} outputs differ from the unshifted image.`);

  function pickKey(e: KeyboardEvent) {
    let a = r, b = c;
    if (e.key === 'ArrowUp') a--;
    else if (e.key === 'ArrowDown') a++;
    else if (e.key === 'ArrowLeft') b--;
    else if (e.key === 'ArrowRight') b++;
    else return;
    e.preventDefault();
    selR = Math.max(0, Math.min(m - 1, a)); selC = Math.max(0, Math.min(m - 1, b));
  }
  const idxN = Array.from({ length: N }, (_, i) => i);
  const idxM = $derived(Array.from({ length: m }, (_, i) => i));
</script>

<div class="widget pwd" data-testid="pw-root" data-out={JSON.stringify(P.out)} data-grad={JSON.stringify(G)} data-m={m}
  data-changed={nChanged} data-moved={moved} data-shift={shift} data-kind={kind} data-k={k} data-s={s} data-img={img} data-view={view} role="group" aria-label={label}>
  <div class="widget-row" role="group" aria-label="Image">
    <button type="button" class="btn btn-small" class:active={img === 'stroke'} aria-pressed={img === 'stroke'} data-testid="pw-img-stroke" onclick={() => (img = 'stroke')}>A stroke</button>
    <button type="button" class="btn btn-small" class:active={img === 'dot'} aria-pressed={img === 'dot'} data-testid="pw-img-dot" onclick={() => (img = 'dot')}>One bright pixel</button>
  </div>
  <div class="widget-row" role="group" aria-label="Pooling type">
    <button type="button" class="btn btn-small" class:active={kind === 'max'} aria-pressed={kind === 'max'} data-testid="pw-max" onclick={() => (kind = 'max')}>Max pooling</button>
    <button type="button" class="btn btn-small" class:active={kind === 'avg'} aria-pressed={kind === 'avg'} data-testid="pw-avg" onclick={() => (kind = 'avg')}>Average pooling</button>
  </div>
  <div class="widget-row" role="group" aria-label="Window size">
    <span class="lab">Window k</span>
    {#each [2, 3] as v (v)}<button type="button" class="btn btn-small" class:active={k === v} aria-pressed={k === v} data-testid={`pw-k-${v}`} onclick={() => (k = v)}>{v}×{v}</button>{/each}
    <span class="lab">Stride s</span>
    {#each [1, 2, 3] as v (v)}<button type="button" class="btn btn-small" class:active={s === v} aria-pressed={s === v} data-testid={`pw-s-${v}`} onclick={() => (s = v)}>{v}</button>{/each}
  </div>
  <div class="widget-row" role="group" aria-label="Shift the image">
    <span class="lab">Shift</span>
    <button type="button" class="btn btn-small" aria-label="Shift one pixel left" aria-disabled={shift <= -2} data-testid="pw-left" onclick={() => (shift = Math.max(-2, shift - 1))}>◀ left</button>
    <output class="shv" data-testid="pw-shift">{shift > 0 ? `+${shift}` : shift < 0 ? `−${-shift}` : '0'} px</output>
    <button type="button" class="btn btn-small" aria-label="Shift one pixel right" aria-disabled={shift >= 2} data-testid="pw-right" onclick={() => (shift = Math.min(2, shift + 1))}>right ▶</button>
    <button type="button" class="btn btn-small" aria-disabled={shift === 0} data-testid="pw-reset" onclick={() => (shift = 0)}>Reset</button>
  </div>
  <div class="widget-row" role="group" aria-label="What to show">
    <button type="button" class="btn btn-small" class:active={view === 'values'} aria-pressed={view === 'values'} data-testid="pw-view-values" onclick={() => (view = 'values')}>Values</button>
    <button type="button" class="btn btn-small" class:active={view === 'grad'} aria-pressed={view === 'grad'} data-testid="pw-view-grad" onclick={() => (view = 'grad')}>Gradient of the sum of the outputs</button>
  </div>

  <p class="readout" role="status" data-testid="pw-readout">Output size: ⌊({N} − {k}) / {s}⌋ + 1 = <b>{m}×{m}</b>. {#if shift === 0}The image is not shifted.{:else}After shifting by {shift > 0 ? shift : -shift} pixel{Math.abs(shift) === 1 ? '' : 's'}, <b>{nChanged} of {m * m}</b> outputs differ from the unshifted image{nChanged === 0 ? ': the output did not change.' : '.'}{#if moved} The shift is a multiple of the stride, so the output is the unshifted output moved by {Math.abs(q)} cell{Math.abs(q) === 1 ? '' : 's'} {q > 0 ? 'right' : 'left'}.{/if}{/if}</p>
  {#if (m - 1) * s + k < N}<p class="widget-hint">The last {N - ((m - 1) * s + k)} column(s) and row(s) of the image are never read (the floor of P5.4).</p>{/if}

  <div class="grids">
    <div class="gcol">
      <div class="cap">{view === 'values' ? 'Input (values 0–9)' : 'Input: gradient of the sum of the outputs'}</div>
      <svg viewBox={`0 0 ${N * cell} ${N * cell}`} class="grid" style={`max-width:${N * cell}px`} role="img" aria-label={label} data-testid="pw-input">
        {#each idxN as a (a)}
          {#each idxN as b (b)}
            <rect x={b * cell} y={a * cell} width={cell} height={cell} class="px"
              style={view === 'values' ? `--a:${0.06 + 0.7 * (shifted[a][b] / 9)}` : `--a:${G[a][b] > 0 ? 0.15 + 0.6 * (G[a][b] / maxG) : 0.04}`}
              class:grd={view === 'grad'} />
            <text x={b * cell + cell / 2} y={a * cell + cell / 2 + 4} class="num" class:gnum={view === 'grad'} class:dim={view === 'grad' && G[a][b] === 0}>{view === 'values' ? shifted[a][b] : fmtG(G[a][b])}</text>
            {#if view === 'values' && unread(a, b)}
              <line x1={b * cell + 4} y1={a * cell + 4} x2={(b + 1) * cell - 4} y2={(a + 1) * cell - 4} class="xmark" />
              <line x1={(b + 1) * cell - 4} y1={a * cell + 4} x2={b * cell + 4} y2={(a + 1) * cell - 4} class="xmark" />
            {/if}
          {/each}
        {/each}
        <rect x={c * s * cell + 1} y={r * s * cell + 1} width={k * cell - 2} height={k * cell - 2} class="win" />
        {#if kind === 'max'}
          <polygon points={`${win[1] * cell + cell / 2},${win[0] * cell + 2} ${(win[1] + 1) * cell - 2},${win[0] * cell + cell / 2} ${win[1] * cell + cell / 2},${(win[0] + 1) * cell - 2} ${win[1] * cell + 2},${win[0] * cell + cell / 2}`} class="winner" />
        {/if}
      </svg>
    </div>
    <div class="gcol">
      <div class="cap">Output ({m}×{m}). Pick a cell, or use the arrow keys.</div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <svg viewBox={`0 0 ${m * cell} ${m * cell}`} class="grid" style={`max-width:${m * cell}px`} role="group" tabindex="0" aria-label={`Output, ${m} by ${m}. Selected row ${r}, column ${c} (counted from 0). Arrow keys move the selection.`}
        data-testid="pw-output" onkeydown={pickKey}>
        {#each idxM as a (a)}
          {#each idxM as b (b)}
            <rect x={b * cell} y={a * cell} width={cell} height={cell} role="presentation" class="out" class:sel={a === r && b === c} class:chg={shift !== 0 && changed[a][b]}
              onclick={() => { selR = a; selC = b; }} data-r={a} data-c={b} />
            <text x={b * cell + cell / 2} y={a * cell + cell / 2 + 4} class="num fwd" class:selnum={a === r && b === c}>{fmtV(P.out[a][b])}</text>
            {#if shift !== 0 && changed[a][b]}<text x={(b + 1) * cell - 3} y={a * cell + 9} class="delta">Δ</text>{/if}
          {/each}
        {/each}
      </svg>
    </div>
  </div>

  <ul class="legend">
    <li><span class="sw winsw"></span> window of the selected output</li>
    {#if kind === 'max'}<li><span class="sw diasw">◇</span> its maximum (the cell that gets the gradient)</li>{/if}
    {#if shift !== 0}<li><span class="sw dsw">Δ</span> output differs from the unshifted image</li>{/if}
    {#if view === 'values'}<li><span class="sw xsw">✕</span> never read</li>{/if}
  </ul>
  <p class="widget-hint" data-testid="pw-hint">
    {#if view === 'grad'}{#if kind === 'max'}Orange numbers: how many windows send their gradient to this pixel. A pixel that is not the maximum of any window gets 0.{:else}Orange numbers: (number of windows that read the pixel) × 1/{k * k}.{/if}{:else}Selected output: {fmtV(P.out[r][c])}{#if kind === 'max'}, the maximum of its window, at row {win[0]}, column {win[1]}{/if}.{/if}
    Nothing is learned here: pooling has no weights.
  </p>
</div>

<style>
  .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .btn[aria-disabled="true"] { opacity: 0.45; cursor: default; }
  .lab { font-size: 0.85rem; color: var(--text-muted); }
  .shv { min-width: 3.4rem; text-align: center; font-family: var(--font-mono); font-weight: 700; color: var(--accent); }
  .readout { margin: 0.4rem 0; font-size: 0.95rem; }
  .grids { display: flex; flex-wrap: wrap; gap: 0.7rem 1.4rem; margin: 0.5rem 0; align-items: flex-start; }
  .gcol { min-width: 0; }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin-bottom: 3px; max-width: 240px; }
  .grid { display: block; width: 100%; height: auto; outline-offset: 3px; }
  .px { fill: color-mix(in srgb, var(--c-value) calc(var(--a) * 100%), var(--bg-elev)); stroke: color-mix(in srgb, var(--text-muted) 45%, transparent); stroke-width: 0.8; }
  .px.grd { fill: color-mix(in srgb, var(--c-grad) calc(var(--a) * 100%), var(--bg-elev)); }
  .out { fill: var(--bg-elev); stroke: color-mix(in srgb, var(--text-muted) 55%, transparent); stroke-width: 0.8; cursor: pointer; }
  .out.sel { stroke: var(--text); stroke-width: 2.6; }
  .out.chg { fill: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .num { font-size: 12px; text-anchor: middle; font-variant-numeric: tabular-nums; fill: var(--text); font-weight: 600; paint-order: stroke; stroke: var(--bg); stroke-width: 3px; stroke-linejoin: round; pointer-events: none; }
  .num.fwd { fill: var(--c-value); font-size: 11px; }
  .num.gnum { fill: var(--c-grad); }
  .num.dim { fill: var(--text-muted); font-weight: 400; }
  .delta { font-size: 10px; fill: var(--c-bad); text-anchor: end; font-weight: 700; pointer-events: none; }
  .win { fill: none; stroke: var(--text); stroke-width: 2.2; stroke-dasharray: 5 3; pointer-events: none; }
  .winner { fill: none; stroke: var(--text); stroke-width: 2; pointer-events: none; }
  .xmark { stroke: var(--c-bad); stroke-width: 2; stroke-linecap: round; pointer-events: none; }
  .legend { list-style: none; display: flex; flex-wrap: wrap; gap: 0.3rem 1rem; padding: 0; margin: 0.3rem 0; font-size: 0.82rem; color: var(--text-muted); }
  .legend li { display: flex; align-items: center; gap: 0.35rem; }
  .sw { display: inline-flex; align-items: center; justify-content: center; width: 16px; height: 16px; border: 1px solid var(--c-grid); border-radius: 3px; font-size: 11px; line-height: 1; }
  .winsw { border: 2px dashed var(--text); }
  .diasw { color: var(--text); }
  .dsw { color: var(--c-bad); font-weight: 700; background: color-mix(in srgb, var(--c-bad) 12%, var(--bg-elev)); }
  .xsw { color: var(--c-bad); font-weight: 700; }
  :global(html[data-lite='true']) .pwd * { transition: none; animation: none; }
</style>
