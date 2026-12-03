<script lang="ts">
  // P6.1 signature widget: type a sentence, see its tokens, their ids in a small vocabulary built from an 8-sentence
  // corpus, <unk> for tokens the vocabulary does not have, the one-hot rows (hot cell marked by a filled square with a
  // 1, not by colour alone) and the bag of words (the sum of the rows). Words or characters; lowercase and
  // <bos>/<eos> are switches. Any input is safe: the text is cut to MAX_CHARS characters and at most MAX_ROWS rows
  // are drawn, and both facts are said on the page.
  import { VOCABS, MAX_CHARS, MAX_ROWS, encode, oneHot, bag, show, type Mode } from './textTokenFns';

  const EXAMPLES = [
    { label: 'the cat sat on the mat.', text: 'the cat sat on the mat.' },
    { label: 'Capital letters', text: 'The Cat sat on the Mat.' },
    { label: 'A new word', text: 'the cat and the zebra ran.' },
    { label: 'Order: dog saw cat', text: 'the dog saw the cat.' },
    { label: 'Order: cat saw dog', text: 'the cat saw the dog.' },
    { label: 'Emoji', text: 'the cat \u{1F600} sat.' },
  ];

  let text = $state('the cat sat on the mat.');
  let mode = $state<Mode>('words');
  let lower = $state(true);
  let bosEos = $state(false);

  const vocab = $derived(VOCABS[mode]);
  const V = $derived(vocab.tokens.length);
  const enc = $derived(encode(text, mode, lower, bosEos));
  const T = $derived(enc.ids.length);
  const rows = $derived(enc.ids.slice(0, MAX_ROWS));
  const hot = $derived(oneHot(rows, V));
  const b = $derived(bag(enc.ids, V));
  const nUnk = $derived(enc.unk.filter(Boolean).length);
  const usedIds = $derived(new Set(enc.ids));
  const label = (t: string) => {
    const c = Array.from(t);
    return c.length > 6 ? c.slice(0, 5).join('') + '…' : t;
  };
</script>

<div class="widget tx" data-testid="tx-root" data-mode={mode} data-v={V} data-lower={lower} data-boseos={bosEos}
  data-tokens={JSON.stringify(enc.tokens)} data-ids={JSON.stringify(enc.ids)} data-unk={JSON.stringify(enc.unk)}
  data-bag={JSON.stringify(b)} data-clipped={enc.clipped} data-nunk={nUnk}>
  <label class="field" for="tx-input"><span>Type a sentence</span></label>
  <input id="tx-input" class="inp" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" data-testid="tx-input" bind:value={text} />
  {#if enc.clipped}<p class="note" data-testid="tx-clipped">The widget reads only the first {MAX_CHARS} characters.</p>{/if}
  <div class="widget-row" role="group" aria-label="Examples">
    {#each EXAMPLES as ex, i (i)}
      <button type="button" class="btn btn-small" data-testid={`tx-ex-${i}`} onclick={() => (text = ex.text)}>{ex.label}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Options">
    <button type="button" class="btn btn-small" class:active={mode === 'words'} aria-pressed={mode === 'words'} data-testid="tx-mode-words" onclick={() => (mode = 'words')}>Words</button>
    <button type="button" class="btn btn-small" class:active={mode === 'chars'} aria-pressed={mode === 'chars'} data-testid="tx-mode-chars" onclick={() => (mode = 'chars')}>Characters</button>
    <button type="button" class="btn btn-small" class:active={lower} aria-pressed={lower} data-testid="tx-lower" onclick={() => (lower = !lower)}>Lowercase</button>
    <button type="button" class="btn btn-small" class:active={bosEos} aria-pressed={bosEos} data-testid="tx-bos" onclick={() => (bosEos = !bosEos)}>Add &lt;bos&gt; &lt;eos&gt;</button>
  </div>

  <div class="cap">Vocabulary, {V} entries: <b>id token</b> (count in the corpus). Entries used by your sentence are underlined.</div>
  <ul class="vocab" data-testid="tx-vocab">
    {#each vocab.tokens as t, i (i)}
      <li class:used={usedIds.has(i)}><b>{i}</b> <span class="tk">{show(t)}</span>{#if i >= 4}<span class="n">({vocab.counts[i]})</span>{/if}</li>
    {/each}
  </ul>

  <div class="cap">Tokens and ids. A dashed chip with a question mark is not in the vocabulary, so it becomes <b>&lt;unk&gt;</b> (id 1).</div>
  <div class="strip" data-testid="tx-strip">
    {#each enc.tokens as t, k (k)}
      <span class="chip" class:unk={enc.unk[k]} aria-label={enc.unk[k] ? `${show(t)}, unknown, id 1` : `${show(t)}, id ${enc.ids[k]}`}>
        <span class="ct">{enc.unk[k] ? '?' : ''}{show(t)}</span><span class="ci">{enc.ids[k]}</span>
      </span>
    {/each}
    {#if T === 0}<span class="empty">no tokens: type something above</span>{/if}
  </div>

  {#if T > 0}
    <div class="cap">One-hot matrix, shape (T, V) = ({T}, {V}). Each row has one filled square with a 1 at the id of its token.</div>
    <div class="mat" data-testid="tx-matrix" style={`--v: ${V}`} role="table" aria-label={`One-hot matrix, ${T} tokens by ${V} vocabulary entries`}>
      <div class="mrow head" role="row"><span class="lab">id</span>{#each vocab.tokens as _, i (i)}<span class="hd" role="columnheader">{i}</span>{/each}</div>
      {#each hot as r, k (k)}
        <div class="mrow" role="row" data-testid={`tx-row-${k}`}>
          <span class="lab" class:unk={enc.unk[k]}><span class="ln">{enc.unk[k] ? '?' : ''}{label(show(enc.tokens[k]))}</span><span class="li">{enc.ids[k]}</span></span>
          {#each r as v, i (i)}<span class="cell" class:one={v === 1} role="cell" aria-label={v === 1 ? `1 at id ${i}` : undefined}>{v}</span>{/each}
        </div>
      {/each}
      <div class="mrow sum" role="row" data-testid="tx-bag"><span class="lab"><span class="ln">sum</span></span>{#each b as v, i (i)}<span class="cell" class:pos={v > 0} role="cell">{v}</span>{/each}</div>
    </div>
    {#if T > MAX_ROWS}<p class="note" data-testid="tx-rows">Showing the first {MAX_ROWS} of {T} rows. The sum row uses all {T} tokens.</p>{/if}
    <p class="readout" data-testid="tx-readout">T = <b>{T}</b> tokens, V = <b>{V}</b>, so the one-hot matrix has {(T * V).toLocaleString('en-US')} numbers and only {T} of them are 1. Unknown tokens: <b>{nUnk}</b> of {T}.</p>
    <p class="widget-hint">The <b>sum</b> row is the bag of words: how many times each vocabulary entry occurs. Compare the two order examples: the rows differ, the sum row does not.</p>
  {/if}
</div>

<style>
  .tx .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .field { font-size: 0.9rem; font-weight: 600; display: block; margin-bottom: 2px; }
  .inp { width: 100%; box-sizing: border-box; font: inherit; font-size: 1rem; padding: 8px 10px; background: var(--bg-elev); color: var(--text); border: 1.5px solid var(--c-grid); border-radius: 8px; }
  .inp:focus-visible, .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .note { font-size: 0.82rem; color: var(--c-bad); margin: 0.25rem 0; }
  .cap { font-size: 0.8rem; color: var(--text-muted); margin: 0.55rem 0 0.25rem; }
  .vocab { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 3px 8px; font-size: 0.8rem; }
  .vocab li { white-space: nowrap; }
  .vocab .tk { font-family: var(--font-mono); }
  .vocab .n { color: var(--text-muted); margin-left: 2px; font-size: 0.72rem; }
  .vocab li.used { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; text-decoration-color: var(--c-value); }
  .strip { display: flex; flex-wrap: wrap; gap: 4px; min-height: 2rem; }
  .chip { display: inline-flex; align-items: baseline; gap: 4px; padding: 3px 7px; border: 1.5px solid var(--c-value); border-radius: 8px; background: var(--bg-elev); font-size: 0.85rem; }
  .chip.unk { border-style: dashed; border-color: var(--c-bad); }
  .ct { font-family: var(--font-mono); white-space: pre; }
  .ci { font-size: 0.72rem; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .empty { font-size: 0.85rem; color: var(--text-muted); align-self: center; }
  .mat { display: flex; flex-direction: column; gap: 1px; }
  .mrow { display: grid; grid-template-columns: 2.9rem repeat(var(--v), minmax(0, 1fr)); gap: 1px; align-items: center; }
  .lab { display: flex; justify-content: space-between; gap: 3px; font-size: 0.74rem; padding-right: 3px; min-width: 0; overflow: hidden; }
  .lab.unk .ln { color: var(--c-bad); }
  .ln { font-family: var(--font-mono); white-space: pre; overflow: hidden; }
  .li { color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .hd { font-size: 0.65rem; letter-spacing: -0.07em; text-align: center; color: var(--text-muted); font-variant-numeric: tabular-nums; }
  .cell { font-size: 0.65rem; text-align: center; line-height: 1.5; color: var(--text-muted); border: 1px solid var(--c-grid); border-radius: 2px; font-variant-numeric: tabular-nums; }
  .cell.one { background: var(--c-value); border-color: var(--text); color: var(--bg-elev); font-weight: 800; }
  .sum { margin-top: 3px; padding-top: 3px; border-top: 1.5px solid var(--text-muted); }
  .sum .cell.pos { background: var(--accent-soft); color: var(--text); font-weight: 800; border-color: var(--c-value); }
  .readout { font-size: 0.9rem; margin: 0.45rem 0 0.2rem; }
  :global(html[data-lite='true']) .tx * { transition: none; animation: none; }
</style>
