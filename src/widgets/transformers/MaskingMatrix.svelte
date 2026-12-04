<script lang="ts">
  // P7.8 signature widget: an 8 x 8 attention matrix (rows = queries, columns = keys) for six real tokens and two pad
  // tokens. Toggles: causal mask, padding mask, pad side, scores before or weights after the softmax. Blocked cells are
  // hatched and show no number (scores view: -inf). A selected query row is drawn as bars. Numbers: maskingFns.ts
  // (invented two-number query and key vectors, nothing trained).
  import { T, sequence, scores, allowedMatrix, maskedWeights, rowSum, blockedCount, type Side } from './maskingFns';
  import { cellAlpha } from './multiheadFns';

  let causal = $state(false);
  let padMask = $state(false);
  let side = $state<Side>('right');
  let view = $state<'weights' | 'scores'>('weights');
  let row = $state(5);

  const seq = $derived(sequence(side));
  const U = $derived(scores(seq));
  const allowed = $derived(allowedMatrix(seq, causal, padMask));
  const res = $derived(maskedWeights(U, allowed));
  const A = $derived(res.A);
  const blocked = $derived(blockedCount(allowed));

  const W = 330;
  const LEFT = 40;
  const TOP = 40;
  const SUMW = 34;
  const cell = Math.floor((W - LEFT - SUMW) / T);
  const H = TOP + cell * T + 2;
  const fmt = (x: number) => (Math.abs(x) < 0.005 ? '0.00' : x.toFixed(2));
  const sc1 = (x: number) => x.toFixed(2);
  const textOn = (w: number) => (w > 0.5 ? 'var(--cell-on)' : 'var(--text)');

  const label = (i: number) => `${i + 1} ${seq.tokens[i]}`;
  const rowW = $derived(A[row]);
  const readsLater = $derived(rowW.reduce((s, w, j) => s + (j > row ? w : 0), 0));
  const readsPad = $derived(rowW.reduce((s, w, j) => s + (seq.isPad[j] ? w : 0), 0));
  const nAllowed = $derived(allowed[row].filter(Boolean).length);

  let btns: HTMLButtonElement[] = [];
  function onKey(e: KeyboardEvent) {
    const at = btns.indexOf(e.target as HTMLButtonElement);
    const from = at >= 0 ? at : row;
    let to = from;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(T - 1, from + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, from - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = T - 1;
    else return;
    e.preventDefault();
    row = to;
    btns[to]?.focus();
  }
  const idx = Array.from({ length: T }, (_, i) => i);
</script>

<div class="widget ms" data-testid="ms-root" data-causal={causal} data-pad={padMask} data-side={side} data-view={view} data-row={row} data-blocked={blocked}>
  <div class="ms-group" role="group" aria-label="Masks">
    <div class="widget-row">
      <button type="button" class="btn btn-small" aria-pressed={causal} data-testid="ms-causal" onclick={() => { causal = !causal; }}>Causal: {causal ? 'on' : 'off'}</button>
      <button type="button" class="btn btn-small" aria-pressed={padMask} data-testid="ms-padding" onclick={() => { padMask = !padMask; }}>Padding: {padMask ? 'on' : 'off'}</button>
    </div>
  </div>
  <div class="ms-group" role="group" aria-label="Where the two pad tokens are: at the end (right padding) or at the start (left padding)">
    <div class="widget-row">
      <button type="button" class="btn btn-small" aria-pressed={side === 'right'} data-testid="ms-side-right" onclick={() => { side = 'right'; }}>Pads: end</button>
      <button type="button" class="btn btn-small" aria-pressed={side === 'left'} data-testid="ms-side-left" onclick={() => { side = 'left'; }}>Pads: start</button>
    </div>
  </div>
  <div class="ms-group" role="group" aria-label="What the matrix shows: scores before the softmax, or weights after it">
    <div class="widget-row">
      <button type="button" class="btn btn-small" aria-pressed={view === 'scores'} data-testid="ms-view-scores" onclick={() => { view = 'scores'; }}>Scores</button>
      <button type="button" class="btn btn-small" aria-pressed={view === 'weights'} data-testid="ms-view-weights" onclick={() => { view = 'weights'; }}>Weights</button>
    </div>
  </div>

  <svg class="ms-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Attention ${view === 'weights' ? 'weights' : 'scores'} for ${T} positions. Each row is one query, each column one key. Hatched cells are blocked by a mask.`} data-testid="ms-heat">
    <defs>
      <pattern id="ms-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" class="ms-hbg" />
        <line x1="0" y1="0" x2="0" y2="6" class="ms-hline" />
      </pattern>
    </defs>
    <text class="ms-ax" x={LEFT - 4} y="11" text-anchor="end">query ↓</text>
    <text class="ms-ax" x={LEFT + 2} y="11">key →</text>
    <text class="ms-ax" x={LEFT + cell * T + 3} y={TOP - 4}>sum</text>
    {#each seq.tokens as tok, j (j)}
      <text class="ms-col" class:pad={seq.isPad[j]} transform={`translate(${LEFT + cell * j + cell / 2 + 3},${TOP - 4}) rotate(-90)`} text-anchor="start">{tok}</text>
    {/each}
    {#each seq.tokens as tok, i (i)}
      <text class="ms-row" class:on={i === row} class:pad={seq.isPad[i]} x={LEFT - 4} y={TOP + cell * i + cell / 2 + 3.5} text-anchor="end">{tok}</text>
      {#each A[i] as w, j (j)}
        {#if allowed[i][j]}
          <rect x={LEFT + cell * j} y={TOP + cell * i} width={cell} height={cell} class="ms-c" style={view === 'weights' ? `fill: color-mix(in srgb, var(--c-value) ${(cellAlpha(w) * 100).toFixed(1)}%, var(--bg-elev));` : 'fill: var(--bg-elev);'} data-testid={`ms-cell-${i}-${j}`} data-blocked="false" data-w={w.toFixed(4)} />
          <text class="ms-num" x={LEFT + cell * j + cell / 2} y={TOP + cell * i + cell / 2 + 3} text-anchor="middle" style={`fill: ${view === 'weights' ? textOn(w) : 'var(--text)'};`}>{view === 'weights' ? fmt(w) : sc1(U[i][j])}</text>
        {:else}
          <rect x={LEFT + cell * j} y={TOP + cell * i} width={cell} height={cell} class="ms-c ms-blk" fill="url(#ms-hatch)" data-testid={`ms-cell-${i}-${j}`} data-blocked="true" data-w="0" />
          {#if view === 'scores'}
            <text class="ms-inf" x={LEFT + cell * j + cell / 2} y={TOP + cell * i + cell / 2 + 3} text-anchor="middle">−∞</text>
          {/if}
        {/if}
      {/each}
      <text class="ms-sum" x={LEFT + cell * T + 5} y={TOP + cell * i + cell / 2 + 3.5}>{res.none[i] ? 'none' : view === 'weights' ? fmt(rowSum(A[i])) : ''}</text>
    {/each}
    <rect x={LEFT - 0.5} y={TOP + cell * row - 0.5} width={cell * T + 1} height={cell + 1} class="ms-sel" />
  </svg>
  <p class="ms-note">Hatched cells are blocked: the query may not read that key. Numbers are rounded to two decimals. “sum” is the total of the row’s weights ({view === 'weights' ? 'shown' : 'shown in the weights view'}); “none” means the row has no allowed key.</p>

  <p class="ms-cap ms-capb">Query token to follow</p>
  <div class="widget-row ms-toks" role="group" aria-label="Query token" onkeydown={onKey}>
    {#each idx as i (i)}
      <button type="button" class="btn btn-small ms-tok" class:pad={seq.isPad[i]} aria-pressed={row === i} data-testid={`ms-q-${i}`} bind:this={btns[i]} onclick={() => { row = i; }}>{label(i)}</button>
    {/each}
  </div>

  <div class="ms-bars" data-testid="ms-bars">
    <p class="ms-cap">Row {row + 1} (“{seq.tokens[row]}”): the weight on each key</p>
    {#each idx as j (j)}
      <div class="ms-bar" class:blk={!allowed[row][j]} data-testid={`ms-bar-${j}`}>
        <span class="ms-bl" class:pad={seq.isPad[j]}>{label(j)}</span>
        <span class="ms-track">{#if allowed[row][j]}<span class="ms-fill" style={`width: ${(rowW[j] * 100).toFixed(1)}%`}></span>{:else}<span class="ms-hat"></span>{/if}</span>
        <span class="ms-bv">{allowed[row][j] ? fmt(rowW[j]) : 'blocked'}</span>
      </div>
    {/each}
  </div>

  <p class="ms-status" data-testid="ms-status" aria-live="polite">
    {#if res.none[row]}
      <b>Row {row + 1} (“{seq.tokens[row]}”) has no allowed key.</b> A plain softmax of a row of −∞ is NaN. Here its weights are drawn as 0; real code has to decide what such a row does.
    {:else}
      <b>Row {row + 1} (“{seq.tokens[row]}”) can read {nAllowed} of {T} tokens.</b> Its weights add up to {fmt(rowSum(rowW))}. Weight on later tokens: <b>{fmt(readsLater)}</b>. Weight on pad tokens: <b>{fmt(readsPad)}</b>.
    {/if}
    Blocked cells in the whole matrix: {blocked} of {T * T}.
  </p>
</div>

<style>
  .ms { --cell-on: #ffffff; --hl: #8d929d; }
  :global([data-theme='dark']) .ms { --cell-on: #0b1020; }
  .ms-group { margin-bottom: 0.3rem; }
  .ms-cap { display: block; font-size: 0.82rem; font-weight: 600; color: var(--text-muted); }
  .ms-capb { margin: 0.5rem 0 0; }
  .ms .widget-row { margin-top: 0.25rem; }
  .ms .btn[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--cell-on); }
  .ms button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .ms-svg { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.4rem auto 0; }
  .ms-c { stroke: var(--c-grid); stroke-width: 0.5; }
  .ms-hbg { fill: var(--bg-elev); }
  .ms-hline { stroke: var(--hl); stroke-width: 1.4; }
  .ms-sel { fill: none; stroke: var(--text); stroke-width: 1.6; }
  .ms-num { font-size: 9px; font-family: var(--font-mono); }
  .ms-inf { font-size: 9px; font-family: var(--font-mono); fill: var(--text-muted); }
  .ms-col { font-size: 10px; fill: var(--text); font-family: var(--font-mono); }
  .ms-row { font-size: 10px; fill: var(--text-muted); font-family: var(--font-mono); }
  .ms-row.on { fill: var(--text); font-weight: 700; }
  .ms-col.pad, .ms-row.pad { font-style: italic; }
  .ms-ax { font-size: 9px; fill: var(--text-muted); }
  .ms-sum { font-size: 9px; fill: var(--text-muted); font-family: var(--font-mono); }
  .ms-note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); }
  .ms-tok.pad { font-style: italic; }
  .ms-bars { margin-top: 0.6rem; }
  .ms-bar { display: grid; grid-template-columns: 4.6rem minmax(0, 1fr) 3.4rem; align-items: center; gap: 0.4rem; margin-top: 0.2rem; font-size: 0.8rem; }
  .ms-bl { font-family: var(--font-mono); }
  .ms-bl.pad { font-style: italic; }
  .ms-track { display: block; height: 0.9rem; border: 1px solid var(--border-strong); background: var(--bg-elev); position: relative; }
  .ms-fill { display: block; height: 100%; background: var(--c-value); }
  .ms-hat { display: block; height: 100%; background: repeating-linear-gradient(45deg, var(--hl) 0 1.5px, transparent 1.5px 6px); }
  .ms-bv { font-family: var(--font-mono); text-align: right; }
  .ms-bar.blk .ms-bv { color: var(--text-muted); font-size: 0.72rem; }
  .ms-status { margin: 0.6rem 0 0; padding: 0.2rem 0 0.2rem 0.6rem; border-left: 4px solid var(--c-value); font-size: 0.88rem; }
  :global(html[data-lite='true']) .ms * { transition: none; animation: none; }
</style>
