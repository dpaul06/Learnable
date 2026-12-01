<script lang="ts">
  // P2.2: a 3 x 4 array A. "Slice" shows which cells A[rows, cols] selects and what shape comes back;
  // "Reduce" shows which way an axis collapses (sum, mean, max, min, argmax), with keepdims.
  import { A, ROWS, COLS, FNS, sliceArray, sliceText, shapeText, reduceArray, reduceText, fmtNum, type Fn, type Axis } from './arrayExplorerFns';

  let mode = $state<'slice' | 'reduce'>('slice');
  let rowText = $state('0:2');
  let colText = $state('1:3');
  let fn = $state<Fn>('sum');
  let axis = $state<Axis>(0);
  let keepdims = $state(false);

  const PRESETS: { id: string; label: string; r: string; c: string }[] = [
    { id: 'row', label: 'A[1]', r: '1', c: ':' },
    { id: 'row2d', label: 'A[1:2]', r: '1:2', c: ':' },
    { id: 'col', label: 'A[:, 2]', r: ':', c: '2' },
    { id: 'block', label: 'A[0:2, 1:3]', r: '0:2', c: '1:3' },
    { id: 'every2', label: 'A[:, ::2]', r: ':', c: '::2' },
    { id: 'last', label: 'A[-1, -2:]', r: '-1', c: '-2:' },
    { id: 'rev', label: 'A[::-1, ::-1]', r: '::-1', c: '::-1' },
  ];
  const AXES: { v: Axis; label: string }[] = [
    { v: null, label: 'none' },
    { v: 0, label: 'axis=0' },
    { v: 1, label: 'axis=1' },
  ];

  const sl = $derived(sliceArray(rowText, colText));
  const rd = $derived(reduceArray(fn, axis, keepdims));
  const winnerSet = $derived(new Set(rd.winners.map(([i, j]) => `${i},${j}`)));

  const sliceCode = $derived(`A[${rowText.trim() || '?'}, ${colText.trim() || '?'}]`);
  const sliceNote = $derived.by(() => {
    if (!sl.ok) return '';
    if (sl.scalar) return 'Two integers pick one number. You get a single number, not an array.';
    return 'Basic slicing gives a view: the result shares memory with A, so changing it changes A.';
  });
  const axisNote = $derived(
    axis === null
      ? 'No axis: every cell is combined into one number.'
      : axis === 0
        ? 'axis=0: the rows collapse. Each column is combined from top to bottom (arrow ↓).'
        : 'axis=1: the columns collapse. Each row is combined from left to right (arrow →).',
  );
  const status = $derived(
    mode === 'slice'
      ? sl.ok
        ? `${sliceCode} selects ${sl.count} cell${sl.count === 1 ? '' : 's'}. Shape ${shapeText(sl.shape)}.`
        : sl.message
      : `${rd.code} gives shape ${shapeText(rd.shape)}.`,
  );

  function pick(p: (typeof PRESETS)[number]) {
    rowText = p.r;
    colText = p.c;
  }
</script>

<div class="widget arrex" data-testid="ae">
  <p class="widget-title">Which cells, which way</p>

  <div class="chips" role="group" aria-label="What to explore">
    <button type="button" class="btn btn-small" data-testid="ae-mode-slice" aria-pressed={mode === 'slice'} onclick={() => (mode = 'slice')}>Slice</button>
    <button type="button" class="btn btn-small" data-testid="ae-mode-reduce" aria-pressed={mode === 'reduce'} onclick={() => (mode = 'reduce')}>Reduce along an axis</button>
  </div>

  {#if mode === 'slice'}
    <div class="chips">
      <label class="field"><span>rows</span>
        <input type="text" inputmode="text" autocomplete="off" spellcheck="false" bind:value={rowText} data-testid="ae-rows" aria-label="Row index or slice, for example 0:2" />
      </label>
      <label class="field"><span>columns</span>
        <input type="text" inputmode="text" autocomplete="off" spellcheck="false" bind:value={colText} data-testid="ae-cols" aria-label="Column index or slice, for example 1:3" />
      </label>
    </div>
    <div class="chips" role="group" aria-label="Example slices">
      {#each PRESETS as p}
        <button type="button" class="btn btn-small mono" data-testid={`ae-preset-${p.id}`} onclick={() => pick(p)}>{p.label}</button>
      {/each}
    </div>
  {:else}
    <div class="chips" role="group" aria-label="Function">
      {#each FNS as f}
        <button type="button" class="btn btn-small mono" data-testid={`ae-fn-${f}`} aria-pressed={fn === f} onclick={() => (fn = f)}>{f}</button>
      {/each}
    </div>
    <div class="chips" role="group" aria-label="Axis">
      {#each AXES as a}
        <button type="button" class="btn btn-small mono" data-testid={`ae-axis-${a.v === null ? 'none' : a.v}`} aria-pressed={axis === a.v} onclick={() => (axis = a.v)}>{a.label}</button>
      {/each}
      <label class="check"><input type="checkbox" bind:checked={keepdims} data-testid="ae-keep" /><span>keepdims</span></label>
    </div>
  {/if}

  <div class="gridwrap">
    <table class="grid" aria-label="The array A, 3 rows by 4 columns">
      <thead>
        <tr>
          <th class="corner" class:wide={mode === 'reduce' && axis === 0}></th>
          {#each A[0] as _, j}<th scope="col">{j}</th>{/each}
          {#if mode === 'reduce' && axis === 1}<th class="arrowhead" aria-hidden="true"></th><th scope="col" class="reshead">result</th>{/if}
        </tr>
      </thead>
      <tbody>
        {#each A as row, i}
          <tr>
            <th scope="row">{i}</th>
            {#each row as v, j}
              {@const on = mode === 'slice' ? sl.ok && sl.sel[i][j] : false}
              {@const win = mode === 'reduce' && winnerSet.has(`${i},${j}`)}
              <td class:on class:win data-testid={`ae-cell-${i}-${j}`} data-sel={on ? '1' : '0'} data-win={win ? '1' : '0'}>{v}{#if win}<span class="star" aria-hidden="true">*</span>{/if}</td>
            {/each}
            {#if mode === 'reduce' && axis === 1}
              <td class="arrow" aria-hidden="true">→</td>
              {#if rd.shape.length > 0}<td class="res" data-testid={`ae-res-${i}`}>{fmtNum(rd.values[i])}</td>{/if}
            {/if}
          </tr>
        {/each}
        {#if mode === 'reduce' && axis === 0}
          <tr class="arrows" aria-hidden="true"><th></th>{#each A[0] as _}<td>↓</td>{/each}</tr>
          <tr>
            <th scope="row" class="reshead">result</th>
            {#each rd.values as v, j}<td class="res" data-testid={`ae-res-${j}`}>{fmtNum(v)}</td>{/each}
          </tr>
        {/if}
      </tbody>
    </table>
  </div>

  {#if mode === 'reduce' && axis === null}
    <p class="single">Every cell goes in: result <b class="res-inline" data-testid="ae-res-0">{fmtNum(rd.values[0])}</b></p>
  {/if}

  <div class="out" aria-live="polite">
    <p class="code" data-testid="ae-code">{mode === 'slice' ? sliceCode : rd.code}</p>
    {#if mode === 'slice'}
      {#if sl.ok}
        <pre class="res-text" data-testid="ae-result">{sliceText(sl)}</pre>
        <p class="line"><b>shape</b> <span class="mono" data-testid="ae-shape">{shapeText(sl.shape)}</span></p>
        <p class="widget-hint" data-testid="ae-note">{sliceNote}</p>
      {:else}
        <p class="warn" role="alert" data-testid="ae-error">{sl.message}</p>
      {/if}
    {:else}
      <pre class="res-text" data-testid="ae-result">{reduceText(rd)}</pre>
      <p class="line"><b>shape</b> <span class="mono" data-testid="ae-shape">{shapeText(rd.shape)}</span></p>
      <p class="widget-hint" data-testid="ae-note">{axisNote}{rd.winners.length ? ' A star marks the winning cell of each group. If there is a tie, the first cell wins (as in argmax).' : ''}{fn === 'mean' ? ' Means are rounded to 2 decimals here.' : ''}</p>
    {/if}
    <span class="sr-only" data-testid="ae-status">{status}</span>
  </div>
</div>

<style>
  .chips { display: flex; flex-wrap: wrap; align-items: center; gap: 0.45rem 0.5rem; margin: 0.5rem 0.25rem 0; }
  .chips button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .mono { font-family: var(--font-mono); }
  .field { display: inline-flex; align-items: center; gap: 0.35rem; font-size: 0.9rem; }
  .field input { width: 5.2rem; min-height: 2.5rem; font: inherit; font-family: var(--font-mono); padding: 0 0.4rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg-elev); color: var(--text); }
  .check { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; min-height: 2.5rem; font-family: var(--font-mono); }
  .check input { width: 1.2rem; height: 1.2rem; }
  .gridwrap { margin: 0.7rem 0.25rem 0; overflow-x: auto; }
  .grid { border-collapse: separate; border-spacing: 2px; font-family: var(--font-mono); font-size: 1rem; width: max-content; max-width: 100%; table-layout: fixed; }
  .grid th { font-weight: 600; font-size: 0.8rem; color: var(--text-muted); width: 1.6rem; text-align: center; padding: 0; }
  .grid thead th[scope='col'] { width: 2.6rem; }
  .grid th.arrowhead { width: 1.5rem; }
  .grid th.wide { width: 3.3rem; }
  .grid thead th.reshead, .grid th.reshead { width: 3.3rem; font-size: 0.72rem; }
  .grid td { width: 2.6rem; height: 2.4rem; padding: 0; text-align: center; border: 2px solid var(--border); border-radius: 6px; background: var(--bg-elev); color: var(--text-muted); position: relative; }
  .grid td.on { border-color: var(--c-value); background: color-mix(in srgb, var(--c-value) 22%, var(--bg-elev)); color: var(--text); font-weight: 700; }
  .grid td.win { border-style: dashed; border-color: var(--c-good); color: var(--text); font-weight: 700; }
  .star { position: absolute; top: 0; right: 4px; font-size: 0.8rem; color: var(--c-good); }
  .grid td.res { border-color: var(--c-second); background: color-mix(in srgb, var(--c-second) 18%, var(--bg-elev)); color: var(--text); font-weight: 700; }
  .grid td.arrow, .arrows td { border: none; background: none; color: var(--c-second); width: 1.5rem; font-weight: 700; height: 1.6rem; }
  .arrows td { width: 2.6rem; }
  .single { margin: 0.5rem 0.25rem 0; font-size: 0.95rem; }
  .res-inline { font-family: var(--font-mono); color: var(--c-second); font-size: 1.1rem; }
  .out { margin: 0.6rem 0.25rem 0; }
  .code { font-family: var(--font-mono); margin: 0; font-weight: 700; overflow-wrap: anywhere; }
  .res-text { font-family: var(--font-mono); margin: 0.3rem 0; padding: 0.4rem 0.6rem; background: var(--bg-elev); border: 1px solid var(--border); border-radius: 6px; width: fit-content; max-width: 100%; overflow-x: auto; }
  .line { margin: 0.2rem 0; font-size: 0.92rem; }
  .warn { color: var(--c-bad); margin: 0.3rem 0; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
