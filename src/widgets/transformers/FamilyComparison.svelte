<script lang="ts">
  // P7.10 signature widget: the three ways to use the Transformer (encoder-only, decoder-only, encoder-decoder) and the
  // prefix LM as a fourth in-between pattern. For the chosen family it shows the blocks, the attention masks as small
  // pictures (hatched = blocked, solid = allowed; rows = queries, columns = keys), the training objective on ONE
  // invented 10-word sentence (which tokens are inputs, which give a loss) and the facts. Nothing is computed by a
  // trained model: masks and rows are worked out by hand in familiesFns.ts (checked by tests/P7.10.spec.ts).
  import { FAMILIES, FACTS, masksFor, objectiveFor, readCount, type Family } from './familiesFns';

  let fam = $state<Family>('encoder');
  let q = $state(2); // 0-based query position of the row to follow (positions 1 to 4)

  const pics = $derived(masksFor(fam));
  const obj = $derived(objectiveFor(fam));
  const facts = $derived(FACTS[fam]);

  const CELL = 15;
  const LEFT = 14;
  const TOP = 14;

  const reads = $derived(pics.map((p) => ({ title: p.title, n: readCount(p, q), of: p.cols })));
  const idx = [0, 1, 2, 3];

  let qBtns: HTMLButtonElement[] = [];
  function onQKey(e: KeyboardEvent) {
    const at = qBtns.indexOf(e.target as HTMLButtonElement);
    const from = at >= 0 ? at : q;
    let to = from;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = Math.min(3, from + 1);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = Math.max(0, from - 1);
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = 3;
    else return;
    e.preventDefault();
    q = to;
    qBtns[to]?.focus();
  }

  const short: Record<Family, string> = { encoder: 'Encoder-only', decoder: 'Decoder-only', encdec: 'Encoder-decoder', prefix: 'Prefix LM' };
</script>

<div class="widget fc" data-testid="fc-root" data-family={fam} data-q={q}>
  <svg width="0" height="0" class="fc-defs" aria-hidden="true" focusable="false">
    <defs>
      <pattern id="fc-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="5" height="5" class="fc-hbg" />
        <line x1="0" y1="0" x2="0" y2="5" class="fc-hline" />
      </pattern>
    </defs>
  </svg>

  <p class="fc-cap">Family</p>
  <div class="widget-row fc-fams" role="group" aria-label="Family">
    {#each FAMILIES as f (f)}
      <button type="button" class="btn btn-small fc-fam" aria-pressed={fam === f} data-testid={`fc-fam-${f}`} onclick={() => { fam = f; }}>{short[f]}</button>
    {/each}
  </div>

  <h4 class="fc-h">{facts.name}: the blocks</h4>
  <div class="fc-blocks" data-testid="fc-blocks">
    {#if fam === 'encdec'}
      <div class="fc-two">
        <div class="fc-col">
          <div class="fc-tok">source tokens</div>
          <div class="fc-arrow" aria-hidden="true">↓</div>
          <div class="fc-box">Encoder blocks<br /><span class="fc-sm">full self-attention</span></div>
        </div>
        <div class="fc-mid" aria-hidden="true">memory →</div>
        <div class="fc-col">
          <div class="fc-tok">target so far</div>
          <div class="fc-arrow" aria-hidden="true">↓</div>
          <div class="fc-box">Decoder blocks<br /><span class="fc-sm">causal self-attention, then cross-attention</span></div>
          <div class="fc-arrow" aria-hidden="true">↓</div>
          <div class="fc-tok">next-token probabilities</div>
        </div>
      </div>
    {:else if fam === 'encoder'}
      <div class="fc-col one">
        <div class="fc-tok">tokens, with [CLS] at the start</div>
        <div class="fc-arrow" aria-hidden="true">↓</div>
        <div class="fc-box">Encoder blocks<br /><span class="fc-sm">full self-attention</span></div>
        <div class="fc-arrow" aria-hidden="true">↓</div>
        <div class="fc-tok">one vector per token, then a small head on top</div>
      </div>
    {:else}
      <div class="fc-col one">
        <div class="fc-tok">{fam === 'prefix' ? 'prefix tokens, then the rest' : 'tokens so far'}</div>
        <div class="fc-arrow" aria-hidden="true">↓</div>
        <div class="fc-box">Decoder-style blocks<br /><span class="fc-sm">{fam === 'prefix' ? 'prefix read both ways, causal after' : 'causal self-attention, no cross-attention'}</span></div>
        <div class="fc-arrow" aria-hidden="true">↓</div>
        <div class="fc-tok">next-token probabilities at every position</div>
      </div>
    {/if}
  </div>

  <h4 class="fc-h">Who may read whom</h4>
  <p class="fc-cap">Position to follow (a row in each picture)</p>
  <div class="widget-row" role="group" aria-label="Position to follow" onkeydown={onQKey}>
    {#each idx as i (i)}
      <button type="button" class="btn btn-small fc-q" aria-pressed={q === i} data-testid={`fc-q-${i}`} bind:this={qBtns[i]} onclick={() => { q = i; }}>{i + 1}</button>
    {/each}
  </div>
  <div class="fc-pics" data-testid="fc-pics">
    {#each pics as p, k (k)}
      <figure class="fc-pic" data-testid={`fc-pic-${k}`}>
        <svg viewBox={`0 0 ${LEFT + CELL * p.cols + 2} ${TOP + CELL * p.rows + 2}`} width={LEFT + CELL * p.cols + 2} height={TOP + CELL * p.rows + 2} role="img" aria-label={`${p.title}: ${p.rows} queries by ${p.cols} keys. Hatched cells are blocked.`}>
          <text class="fc-ax" x={LEFT} y="10">keys →</text>
          {#each p.allowed as row, i (i)}
            <text class="fc-ax fc-rn" class:on={i === q} x={LEFT - 3} y={TOP + CELL * i + CELL / 2 + 3.5} text-anchor="end">{i + 1}</text>
            {#each row as ok, j (j)}
              <rect x={LEFT + CELL * j} y={TOP + CELL * i} width={CELL} height={CELL} class="fc-c" class:ok fill={ok ? undefined : 'url(#fc-hatch)'} data-testid={`fc-cell-${k}-${i}-${j}`} data-allowed={ok ? 'true' : 'false'} />
            {/each}
          {/each}
          {#if q < p.rows}
            <rect x={LEFT - 0.5} y={TOP + CELL * q - 0.5} width={CELL * p.cols + 1} height={CELL + 1} class="fc-sel" />
          {/if}
        </svg>
        <figcaption>{p.title} ({p.rows}×{p.cols})</figcaption>
      </figure>
    {/each}
  </div>
  <p class="fc-note">Solid cell: the query may read that key. Hatched cell: blocked. The outlined row is the position chosen above.</p>
  <p class="fc-status" data-testid="fc-status" aria-live="polite">
    {#each reads as r, k (k)}
      {#if r.n === null}
        <span class="fc-line"><b>{r.title}:</b> only {pics[k].rows} positions, so there is no position {q + 1}.</span>
      {:else}
        <span class="fc-line"><b>{r.title}:</b> position {q + 1} reads {r.n} of {r.of}.</span>
      {/if}
    {/each}
  </p>

  <h4 class="fc-h">What it is trained on (one invented sentence)</h4>
  <p class="fc-note">Sentence: “the old cat sat on the warm mat all day” (words stand in for tokens). Framed bold token in the last row: gives a loss term. Dashed faint: no loss. Dotted in an input row: changed, no loss itself.</p>
  <div class="fc-obj" data-testid="fc-obj">
    {#each obj.rows as r, k (k)}
      <div class="fc-orow">
        <span class="fc-olab">{r.label}</span>
        <span class="fc-chips">
          {#each r.chips as c, j (j)}
            <span class="fc-chip" class:loss={c.loss} class:changed={c.changed} data-loss={c.loss ? 'true' : 'false'}>{c.text}</span>
          {/each}
        </span>
      </div>
    {/each}
  </div>
  <p class="fc-status" data-testid="fc-loss" data-loss={obj.lossCount} data-of={obj.of}><b>Loss on {obj.lossCount} of {obj.of} target positions.</b> {obj.note}</p>

  <dl class="fc-facts" data-testid="fc-facts">
    <dt>Trained to</dt><dd>{facts.trained}</dd>
    <dt>Typical uses</dt><dd>{facts.uses}</dd>
    <dt>Examples</dt><dd>{facts.models}</dd>
  </dl>
</div>

<style>
  .fc { max-width: 36rem; margin-inline: auto; --on: #ffffff; --hl: #8d929d; }
  .fc button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .fc-defs { position: absolute; }
  .fc-cap { margin: 0.2rem 0 0; font-size: 0.82rem; font-weight: 600; color: var(--text-muted); }
  .fc-h { margin: 0.9rem 0 0.3rem; font-size: 0.92rem; }
  .fc .btn[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: var(--on); }
  :global([data-theme='dark']) .fc { --on: #0b1020; }
  .fc-fams { margin-top: 0.25rem; }
  .fc-fam, .fc-q { min-height: 44px; }
  .fc-q { min-width: 44px; }
  .fc-blocks { padding: 0.4rem; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--bg-elev); }
  .fc-two { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 0.3rem; align-items: center; }
  .fc-col { display: grid; gap: 0.15rem; justify-items: center; text-align: center; }
  .fc-col.one { max-width: 18rem; margin-inline: auto; }
  .fc-tok { font-size: 0.78rem; color: var(--text-muted); }
  .fc-box { width: 100%; padding: 0.3rem 0.4rem; border: 2px solid var(--c-value); border-radius: var(--radius-sm); font-size: 0.82rem; font-weight: 600; box-sizing: border-box; }
  .fc-sm { font-weight: 400; font-size: 0.74rem; color: var(--text-muted); }
  .fc-arrow, .fc-mid { font: 600 0.8rem var(--font-mono); color: var(--c-value); }
  .fc-mid { writing-mode: horizontal-tb; font-size: 0.72rem; max-width: 3.2rem; text-align: center; }
  .fc-pics { display: flex; flex-wrap: wrap; gap: 0.5rem 0.9rem; margin-top: 0.5rem; justify-content: flex-start; }
  .fc-pic { margin: 0; max-width: 100%; }
  .fc-pic svg { display: block; max-width: 100%; height: auto; }
  .fc-pic figcaption { font-size: 0.74rem; color: var(--text-muted); max-width: 8rem; }
  .fc-c { stroke: var(--c-grid); stroke-width: 0.5; }
  .fc-c.ok { fill: color-mix(in srgb, var(--c-value) 70%, var(--bg-elev)); }
  .fc-hbg { fill: var(--bg-elev); }
  .fc-hline { stroke: var(--hl); stroke-width: 1.3; }
  .fc-sel { fill: none; stroke: var(--text); stroke-width: 1.8; }
  .fc-ax { font-size: 9px; fill: var(--text-muted); }
  .fc-rn.on { fill: var(--text); font-weight: 700; }
  .fc-note { margin: 0.3rem 0 0; font-size: 0.8rem; color: var(--text-muted); }
  .fc-status { margin: 0.5rem 0 0; padding: 0.2rem 0 0.2rem 0.6rem; border-left: 4px solid var(--c-value); font-size: 0.86rem; }
  .fc-line { display: block; }
  .fc-obj { display: grid; gap: 0.5rem; margin-top: 0.4rem; }
  .fc-olab { display: block; font-size: 0.78rem; font-weight: 600; color: var(--text-muted); }
  .fc-chips { display: flex; flex-wrap: wrap; gap: 0.2rem; margin-top: 0.15rem; }
  .fc-chip { padding: 0.1rem 0.35rem; font: 0.76rem var(--font-mono); border: 1px dashed var(--border-strong); border-radius: 4px; color: var(--text-muted); }
  .fc-chip.changed { border: 2px dotted var(--text); color: var(--text); }
  .fc-chip.loss { border: 2px solid var(--c-value); color: var(--text); font-weight: 700; background: color-mix(in srgb, var(--c-value) 14%, var(--bg-elev)); }
  .fc-facts { display: grid; grid-template-columns: 1fr; gap: 0; margin: 0.7rem 0 0; font-size: 0.84rem; }
  .fc-facts dt { margin-top: 0.35rem; font-weight: 600; font-size: 0.78rem; color: var(--text-muted); }
  .fc-facts dd { margin: 0; }
  :global(html[data-lite='true']) .fc * { transition: none; animation: none; }
</style>
