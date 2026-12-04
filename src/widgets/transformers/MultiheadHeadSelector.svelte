<script lang="ts">
  // P7.5 signature widget: the four heads of a small trained model on four sentences. A sentence selector, a head
  // selector, a (T, T) heatmap of the chosen head (rows are queries), a query-token selector with a head-by-head table,
  // and the shape strip: four (T, d_k) blocks side by side, then the output matrix W_O. Numbers: multiheadFns.ts.
  import { SENTENCES, N_HEADS, D_MODEL, D_K, HEAD_FACTS, topKeys, pct, cellAlpha } from './multiheadFns';

  let si = $state(0);
  let head = $state(1);
  let query = $state(2);

  const s = $derived(SENTENCES[si]);
  const T = $derived(s.tokens.length);
  const q = $derived(Math.min(query, T - 1));
  const W = 300;
  const LEFT = 50;
  const TOP = 50;
  const cell = $derived(Math.min(26, (W - LEFT - 2) / T));
  const H = $derived(TOP + cell * T + 2);
  const A = $derived(s.weights[head]);

  const pick = (i: number) => { si = i; query = Math.min(query, SENTENCES[i].tokens.length - 1); };
  const label = (i: number) => s.tokens[i];
  const mini = 78;
  const miniCell = $derived(mini / T);
  const textOn = (w: number) => (w > 0.5 ? 'var(--cell-on)' : 'var(--text)');
  const headsIdx = Array.from({ length: N_HEADS }, (_, i) => i);
</script>

<div class="widget mh" data-testid="mh-root" data-sentence={si} data-head={head} data-query={q}>
  <div class="mh-group" role="group" aria-label="Sentence">
    <span class="mh-cap">Sentence</span>
    <div class="widget-row">
      {#each SENTENCES as sen, i (i)}
        <button type="button" class="btn btn-small" aria-pressed={si === i} data-testid={`mh-sent-${i}`} onclick={() => pick(i)}>{i + 1}</button>
      {/each}
    </div>
    <p class="mh-sent">{s.tokens.join(' ')}</p>
  </div>

  <div class="mh-group" role="group" aria-label="Head">
    <span class="mh-cap">Head</span>
    <div class="widget-row">
      {#each headsIdx as h (h)}
        <button type="button" class="btn btn-small" aria-pressed={head === h} data-testid={`mh-head-${h}`} onclick={() => { head = h; }}>Head {h + 1}</button>
      {/each}
    </div>
  </div>

  <div class="mh-group">
    <span class="mh-cap">Query token (the row to follow)</span>
    <div class="widget-row" role="group" aria-label="Query token">
      {#each s.tokens as tok, i (i)}
        <button type="button" class="btn btn-small mh-tok" aria-pressed={q === i} data-testid={`mh-q-${i}`} onclick={() => { query = i; }}>{tok}</button>
      {/each}
    </div>
  </div>

  <svg class="mh-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Attention weights of head ${head + 1}. Each row is one query token, each column one key token, each row adds up to 1.`} data-testid="mh-heat">
    <text class="mh-ax" x={LEFT - 4} y="12" text-anchor="end">query ↓</text>
    <text class="mh-ax" x={LEFT + 2} y="12">key →</text>
    {#each s.tokens as tok, j (j)}
      <text class="mh-col" transform={`translate(${LEFT + cell * j + cell / 2 + 3},${TOP - 4}) rotate(-90)`} text-anchor="start">{tok}</text>
    {/each}
    {#each s.tokens as tok, i (i)}
      <text class="mh-row" class:on={i === q} x={LEFT - 4} y={TOP + cell * i + cell / 2 + 3.5} text-anchor="end">{tok}</text>
      {#each A[i] as w, j (j)}
        <rect x={LEFT + cell * j} y={TOP + cell * i} width={cell} height={cell} class="mh-c" style={`fill: color-mix(in srgb, var(--c-value) ${(cellAlpha(w) * 100).toFixed(1)}%, var(--bg-elev));`} data-testid={`mh-cell-${i}-${j}`} data-w={w} />
        {#if w >= 0.05}
          <text class="mh-num" x={LEFT + cell * j + cell / 2} y={TOP + cell * i + cell / 2 + 3} text-anchor="middle" style={`fill: ${textOn(w)};`}>{w >= 0.995 ? '1' : w.toFixed(2).slice(1)}</text>
        {/if}
      {/each}
    {/each}
    <rect x={LEFT - 0.5} y={TOP + cell * q - 0.5} width={cell * T + 1} height={cell + 1} class="mh-sel" />
  </svg>
  <p class="mh-note">Numbers are written for weights of 0.05 or more (.77 means 0.77, 1 means 0.995 or more). The outlined row is the query token “{s.tokens[q]}”.</p>

  <p class="mh-status" data-testid="mh-status"><b>Head {head + 1}, “{label(q)}”:</b>
    {#each topKeys(s, head, q, 2).filter((k, n) => n === 0 || k.w >= 0.05) as k, n (k.key)}{n > 0 ? ' and ' : ' puts '}<b>{pct(k.w)}&nbsp;%</b> of its weight on “{label(k.key)}”{/each}.
  </p>

  <div class="mh-tablewrap">
    <table class="mh-table" data-testid="mh-table">
      <caption>What “{label(q)}” reads, head by head (strongest key)</caption>
      <thead><tr><th scope="col">Head</th><th scope="col">Strongest key</th><th scope="col">Weight</th></tr></thead>
      <tbody>
        {#each headsIdx as h (h)}
          {@const t = topKeys(s, h, q, 1)[0]}
          <tr class:on={h === head} data-testid={`mh-row-${h}`}>
            <th scope="row">{h + 1}</th><td>{label(t.key)}</td><td>{pct(t.w)}&nbsp;%</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>

  <p class="mh-fact" data-testid="mh-fact"><b>Head {head + 1}: {HEAD_FACTS[head].name}.</b> Measured on 2,000 held-out windows (the last tenth of the book) without masks, it {HEAD_FACTS[head].note}.</p>

  <div class="mh-minis" role="group" aria-label="All four heads at a glance">
    {#each headsIdx as h (h)}
      <button type="button" class="mh-mini" class:on={head === h} aria-pressed={head === h} aria-label={`Show head ${h + 1}`} data-testid={`mh-mini-${h}`} onclick={() => { head = h; }}>
        <svg viewBox={`0 0 ${mini} ${mini}`} aria-hidden="true">
          {#each s.weights[h] as row, i (i)}
            {#each row as w, j (j)}
              <rect x={miniCell * j} y={miniCell * i} width={miniCell + 0.3} height={miniCell + 0.3} style={`fill: color-mix(in srgb, var(--c-value) ${(cellAlpha(w) * 100).toFixed(1)}%, var(--bg-elev));`} />
            {/each}
          {/each}
        </svg>
        <span>Head {h + 1}</span>
      </button>
    {/each}
  </div>

  <div class="mh-strip" data-testid="mh-strip">
    <p class="mh-cap">What happens next: join the four heads, then multiply by W<sub>O</sub></p>
    <div class="mh-blocks" aria-hidden="true">
      {#each headsIdx as h (h)}
        <span class="mh-blk" class:on={head === h}>{h + 1}</span>
      {/each}
    </div>
    <p class="mh-shapes">
      Each head gives <i>Z</i><sub>i</sub> of shape ({T}, {D_K}). Side by side: ({T}, {N_HEADS}·{D_K}) = ({T}, {N_HEADS * D_K}). Times <i>W</i><sub>O</sub> of shape ({N_HEADS * D_K}, {D_MODEL}): ({T}, {D_MODEL}), one vector of {D_MODEL} numbers per token.
    </p>
  </div>
</div>

<style>
  .mh { --cell-on: #ffffff; }
  :global([data-theme='dark']) .mh { --cell-on: #0b1020; }
  .mh-group { margin-bottom: 0.5rem; }
  .mh-cap { display: block; font-size: 0.82rem; font-weight: 600; color: var(--text-muted); }
  .mh .widget-row { margin-top: 0.25rem; }
  .mh .btn[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--cell-on); }
  .mh-sent { margin: 0.3rem 0 0; font-family: var(--font-mono); font-size: 0.85rem; }
  .mh button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .mh-svg { display: block; width: 100%; max-width: 26rem; height: auto; margin: 0.4rem auto 0; }
  .mh-c { stroke: var(--c-grid); stroke-width: 0.5; }
  .mh-sel { fill: none; stroke: var(--text); stroke-width: 1.6; }
  .mh-num { font-size: 8.5px; font-family: var(--font-mono); }
  .mh-col { font-size: 10px; fill: var(--text); font-family: var(--font-mono); }
  .mh-row { font-size: 10px; fill: var(--text-muted); font-family: var(--font-mono); }
  .mh-row.on { fill: var(--text); font-weight: 700; }
  .mh-ax { font-size: 9px; fill: var(--text-muted); }
  .mh-note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); }
  .mh-status { margin: 0.6rem 0 0; padding: 0.2rem 0 0.2rem 0.6rem; border-left: 4px solid var(--c-value); font-size: 0.9rem; }
  .mh-tablewrap { overflow-x: auto; margin-top: 0.6rem; }
  .mh-table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
  .mh-table caption { text-align: left; font-size: 0.82rem; font-weight: 600; color: var(--text-muted); padding-bottom: 0.2rem; }
  .mh-table th, .mh-table td { padding: 0.25rem 0.4rem; border-bottom: 1px solid var(--c-grid); }
  .mh-table tbody th { background: transparent; font-weight: 600; }
  .mh-table thead th { background: transparent; font-size: 0.78rem; color: var(--text-muted); }
  .mh-table tr.on td, .mh-table tr.on th { background: color-mix(in srgb, var(--c-value) 12%, transparent); font-weight: 700; }
  .mh-fact { margin: 0.6rem 0 0; font-size: 0.86rem; }
  .mh-minis { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 0.4rem; margin-top: 0.6rem; }
  .mh-mini { display: grid; gap: 0.15rem; justify-items: center; padding: 0.3rem; font: inherit; font-size: 0.74rem; color: var(--text); background: var(--bg-elev); border: 1px solid var(--border-strong); border-radius: var(--radius-sm); cursor: pointer; touch-action: manipulation; }
  .mh-mini svg { width: 100%; max-width: 4.2rem; height: auto; }
  .mh-mini.on { border-color: var(--accent); box-shadow: 0 0 0 2px var(--accent); font-weight: 700; }
  .mh-strip { margin-top: 0.8rem; padding-top: 0.5rem; border-top: 1px solid var(--c-grid); }
  .mh-blocks { display: flex; gap: 3px; margin-top: 0.3rem; }
  .mh-blk { flex: 1; text-align: center; padding: 0.25rem 0; font-size: 0.8rem; font-weight: 700; border: 1px solid var(--c-value); color: var(--c-value); border-radius: 3px; }
  .mh-blk.on { background: var(--c-value); color: var(--cell-on); }
  .mh-shapes { margin: 0.35rem 0 0; font-size: 0.84rem; }
  :global(html[data-lite='true']) .mh * { transition: none; animation: none; }
</style>
