<script lang="ts">
  // P6.9 signature visual: a recurrent layer (or two) over a five-word sentence. Time runs downward.
  // Blue arrows go forward in time (down), pink arrows go backward (up). Pick a position to see which words the
  // top layer's output at that position depends on, and pick the number of layers, one or both directions and the
  // cell to read the parameter count (input size 100, 128 units per direction). Static: nothing is animated.
  import { SENTENCE, T, D_IN, D_H, nodeWords, cone, stackParams, fmtInt, type Cell } from './birnnFns';

  let bi = $state(true);
  let layers = $state(1);
  let cell = $state<Cell>('LSTM');
  let pos = $state(1); // 0-based: "bank"

  const top = $derived(layers);
  const fwdWords = $derived(nodeWords(top, 'F', pos, bi));
  const bwdWords = $derived(bi ? nodeWords(top, 'B', pos, bi) : []);
  const union = $derived([...new Set([...fwdWords, ...bwdWords])].sort((a, b) => a - b));
  const nodes = $derived(new Set(cone(top, bi, pos)));
  const per = $derived(stackParams(cell, layers, bi));
  const total = $derived(per.reduce((a, b) => a + b, 0));

  const ROW0 = 58, DY = 48, R = 11;
  const rowY = (i: number) => ROW0 + i * DY;
  const pairCx = (l: number) => 144 + (l - 1) * 98;
  const half = $derived(bi ? 34 : 18);
  const fx = (l: number) => (bi ? pairCx(l) - 16 : pairCx(l));
  const bx = (l: number) => pairCx(l) + 16;
  const outX = $derived(pairCx(layers) + half + 44);
  const H = ROW0 + (T - 1) * DY + 36;

  const list = (a: number[]) => a.map((i) => `“${SENTENCE[i]}”`).join(', ');
  const call = $derived(`nn.${cell}(${D_IN}, ${D_H}${layers > 1 ? `, num_layers=${layers}` : ''}${bi ? ', bidirectional=True' : ''})`);
  const glyph = (i: number) => (fwdWords.includes(i) && bwdWords.includes(i) ? '↔' : fwdWords.includes(i) ? '→' : bwdWords.includes(i) ? '←' : '');

  function keyNav(e: KeyboardEvent) {
    const k = e.key;
    let n = pos;
    if (k === 'ArrowRight' || k === 'ArrowDown') n = Math.min(T - 1, pos + 1);
    else if (k === 'ArrowLeft' || k === 'ArrowUp') n = Math.max(0, pos - 1);
    else return;
    e.preventDefault();
    pos = n;
    const btn = (e.currentTarget as HTMLElement).querySelector<HTMLButtonElement>(`[data-pos="${n}"]`);
    btn?.focus();
  }
</script>

<div class="widget bd" data-testid="bd-root" data-bi={bi ? 1 : 0} data-layers={layers} data-cell={cell} data-pos={pos} data-fwd={JSON.stringify(fwdWords)} data-bwd={JSON.stringify(bwdWords)} data-union={JSON.stringify(union)}
  data-cone={JSON.stringify([...nodes])} data-params={total} data-per={JSON.stringify(per)}>
  <div class="widget-row" role="group" aria-label="Direction">
    <span class="lab">Direction:</span>
    <button type="button" class="btn btn-small" class:active={!bi} aria-pressed={!bi} data-testid="bd-uni" onclick={() => (bi = false)}>Forward only</button>
    <button type="button" class="btn btn-small" class:active={bi} aria-pressed={bi} data-testid="bd-bi" onclick={() => (bi = true)}>Both directions</button>
  </div>
  <div class="widget-row" role="group" aria-label="Number of layers">
    <span class="lab">Layers:</span>
    {#each [1, 2] as n (n)}
      <button type="button" class="btn btn-small" class:active={layers === n} aria-pressed={layers === n} data-testid={`bd-layers-${n}`} onclick={() => (layers = n)}>{n}</button>
    {/each}
    <span class="lab sp">Cell:</span>
    {#each ['RNN', 'GRU', 'LSTM'] as c (c)}
      <button type="button" class="btn btn-small" class:active={cell === c} aria-pressed={cell === c} data-testid={`bd-cell-${c}`} onclick={() => (cell = c as Cell)}>{c}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Position (arrow keys move it)" onkeydown={keyNav}>
    <span class="lab">Position:</span>
    {#each SENTENCE as w, i (i)}
      <button type="button" class="btn btn-small" class:active={pos === i} aria-pressed={pos === i} data-pos={i} data-testid={`bd-pos-${i}`} onclick={() => (pos = i)}>{i + 1} {w}</button>
    {/each}
  </div>

  <svg viewBox={`0 0 340 ${H}`} role="img" aria-labelledby="bd-t bd-d" data-testid="bd-svg">
    <title id="bd-t">{layers} recurrent {layers === 1 ? 'layer' : 'layers'}, {bi ? 'both directions' : 'forward only'}, over five words</title>
    <desc id="bd-d">Time runs downward. Blue arrows run forward in time, pink arrows run backward. Selected position {pos + 1}, “{SENTENCE[pos]}”. The top layer’s output there depends on the words {list(union)}.</desc>
    <defs>
      <marker id="bd-af" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" class="mf" /></marker>
      <marker id="bd-ab" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" class="mb" /></marker>
      <marker id="bd-an" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" class="mn" /></marker>
    </defs>
    <text x="43" y="16" text-anchor="middle" class="hd">words</text>
    {#each Array.from({ length: layers }, (_, k) => k + 1) as l (l)}
      <text x={pairCx(l)} y="16" text-anchor="middle" class="hd">layer {l}</text>
      <text x={pairCx(l)} y="31" text-anchor="middle" class="hd sm">{bi ? '→ and ←' : '→'}</text>
    {/each}
    <text x={outX} y="16" text-anchor="middle" class="hd">output</text>

    <rect x="0" y={rowY(pos) - 22} width="340" height="44" rx="8" class="band" />

    {#each SENTENCE as w, i (i)}
      <rect x="2" y={rowY(i) - 15} width="86" height="30" rx="7" class="word" class:dep={union.includes(i)} />
      <text x="8" y={rowY(i) + 4} class="wt" class:dep={union.includes(i)}>{w}</text>
      <text x="82" y={rowY(i) + 5} text-anchor="end" class="wg">{glyph(i)}</text>
      <line x1="88" y1={rowY(i)} x2={pairCx(1) - half - 3} y2={rowY(i)} class="arrow n" marker-end="url(#bd-an)" />
    {/each}

    {#each Array.from({ length: layers }, (_, k) => k + 1) as l (l)}
      {#each SENTENCE as _w, i (i)}
        <rect x={pairCx(l) - half} y={rowY(i) - 17} width={half * 2} height="34" rx="9" class="pair" />
        {#if l < layers}
          <line x1={pairCx(l) + half} y1={rowY(i)} x2={pairCx(l + 1) - half - 3} y2={rowY(i)} class="arrow n" marker-end="url(#bd-an)" />
        {/if}
      {/each}
      {#each SENTENCE as _w, i (i)}
        {#if i < T - 1}
          <line x1={fx(l)} y1={rowY(i) + R} x2={fx(l)} y2={rowY(i + 1) - R - 3} class="arrow f" marker-end="url(#bd-af)" />
          {#if bi}<line x1={bx(l)} y1={rowY(i + 1) - R} x2={bx(l)} y2={rowY(i) + R + 3} class="arrow b" marker-end="url(#bd-ab)" />{/if}
        {/if}
      {/each}
      {#each SENTENCE as _w, i (i)}
        <circle cx={fx(l)} cy={rowY(i)} r={R} class="nd f" class:on={nodes.has(`${l}F${i}`)} class:sel={l === top && i === pos} data-testid={`bd-node-${l}F${i}`} />
        <text x={fx(l)} y={rowY(i) + 4} text-anchor="middle" class="ng" class:on={nodes.has(`${l}F${i}`)}>→</text>
        {#if bi}
          <circle cx={bx(l)} cy={rowY(i)} r={R} class="nd b" class:on={nodes.has(`${l}B${i}`)} class:sel={l === top && i === pos} data-testid={`bd-node-${l}B${i}`} />
          <text x={bx(l)} y={rowY(i) + 4} text-anchor="middle" class="ng" class:on={nodes.has(`${l}B${i}`)}>←</text>
        {/if}
      {/each}
    {/each}

    {#each SENTENCE as _w, i (i)}
      <line x1={pairCx(layers) + half} y1={rowY(i)} x2={outX - 14} y2={rowY(i)} class="arrow n" marker-end="url(#bd-an)" />
      <rect x={outX - 12} y={rowY(i) - 11} width="24" height="22" rx="5" class="out" class:sel={i === pos} />
      <text x={outX} y={rowY(i) + 4} text-anchor="middle" class="ot" class:sel={i === pos}>y{i + 1}</text>
    {/each}
  </svg>

  <div class="panel" data-testid="bd-panel" aria-live="polite">
    <p><b>Output at position {pos + 1}, “{SENTENCE[pos]}”.</b>
      Forward half: reads {list(fwdWords)}.
      {#if bi}Backward half: reads {list(bwdWords)}.{/if}
      {#if bi}Together the output depends on {union.length === T ? 'all five words' : list(union)}.{:else}The output depends on {list(union)} only, never on the words after it.{/if}</p>
    <p><b>Size.</b> <code>{call}</code> has <b data-testid="bd-total">{fmtInt(total)}</b> parameters{layers > 1 ? ` (layer 1: ${fmtInt(per[0])}, layer 2: ${fmtInt(per[1])})` : ''}. Each position's output has <b>{bi ? 2 * D_H : D_H}</b> numbers.</p>
  </div>
  <p class="note">Filled circles are the units that the selected output depends on. Blue is forward in time, pink is backward, and each unit also carries an arrow glyph. A word marked → is read by the forward half, ← by the backward half, ↔ by both.</p>
</div>

<style>
  .bd .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .bd button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .lab { font-size: 0.85rem; font-weight: 600; align-self: center; }
  .lab.sp { margin-left: 0.4rem; }
  svg { width: 100%; max-width: 420px; height: auto; display: block; margin: 0.6rem auto 0; }
  .hd { font-size: 11px; font-weight: 700; fill: var(--text-muted); font-family: var(--font-sans, sans-serif); }
  .hd.sm { font-weight: 400; }
  .band { fill: var(--accent-soft); opacity: 0.55; }
  .word { fill: var(--bg, transparent); stroke: var(--c-neutral); stroke-width: 1.3; }
  .word.dep { stroke: var(--text); stroke-width: 2; fill: var(--accent-soft); }
  .wt { font-size: 12.5px; fill: var(--text-muted); font-family: var(--font-sans, sans-serif); }
  .wt.dep { fill: var(--text); font-weight: 700; }
  .wg { font-size: 13px; font-weight: 700; fill: var(--text); }
  .pair { fill: none; stroke: var(--c-neutral); stroke-width: 1; stroke-dasharray: 3 3; }
  .arrow { fill: none; stroke-width: 1.5; }
  .arrow.f { stroke: var(--c-value); }
  .arrow.b { stroke: var(--c-second); }
  .arrow.n { stroke: var(--c-neutral); }
  .mf { fill: var(--c-value); }
  .mb { fill: var(--c-second); }
  .mn { fill: var(--c-neutral); }
  .nd { fill: var(--bg, transparent); stroke-width: 1.6; }
  .nd.f { stroke: var(--c-value); }
  .nd.b { stroke: var(--c-second); }
  .nd.f.on { fill: var(--c-value); }
  .nd.b.on { fill: var(--c-second); }
  .nd.sel { stroke: var(--text); stroke-width: 3; }
  .ng { font-size: 12px; font-weight: 700; fill: var(--text); }
  .ng.on { fill: var(--bg, #fff); }
  .out { fill: var(--bg, transparent); stroke: var(--c-neutral); stroke-width: 1.3; }
  .out.sel { stroke: var(--text); stroke-width: 2.4; fill: var(--accent-soft); }
  .ot { font-size: 11px; fill: var(--text-muted); font-family: var(--font-sans, sans-serif); }
  .ot.sel { fill: var(--text); font-weight: 700; }
  .panel { padding: 0.35rem 0.6rem; border: 1px solid var(--border); border-radius: 8px; margin-top: 0.5rem; }
  .panel p { margin: 0.35rem 0; font-size: 0.88rem; overflow-wrap: anywhere; }
  .panel code { overflow-wrap: anywhere; }
  .note { margin: 0.4rem 0 0; color: var(--text-muted); font-size: 0.8rem; overflow-wrap: anywhere; }
  :global(html[data-lite='true']) .bd * { transition: none; animation: none; }
</style>
