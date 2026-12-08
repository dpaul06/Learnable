<script lang="ts">
  // P10.A4: the logit lens on GPT-2 small (124M, MIT licence), precomputed offline with PyTorch/Transformers.
  // gpt2LensData.json holds, for three prompts, the top three guesses (with probabilities) read from the stream at the
  // LAST token after the embedding (0) and after each of the 12 blocks (1 to 12). Row 12 is the model's real output.
  import { fmt } from '../kit/math';
  import data from './gpt2LensData.json';

  type Row = { k: number; norm: number; top: [string, number][] };
  type Item = { prompt: string; tokens: string[]; rows: Row[] };
  const items = data as unknown as Item[];
  let which = $state(1);
  let block = $state(12);
  const item = $derived(items[which]);
  const rows = $derived(item.rows);
  const show = (s: string) => s.replace(/^ /, '␣');
  const label = (k: number) => (k === 0 ? 'Embedding' : k === 12 ? 'Block 12 (output)' : `Block ${k}`);
  function setBlock(k: number) { block = Math.max(0, Math.min(12, k)); }
  function onKey(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); setBlock(block + 1); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); setBlock(block - 1); }
  }
</script>

<div class="rg" data-testid="rg-root" data-which={which} data-block={block}>
  <p class="rg-title">Prompt</p>
  <div class="rg-row" role="group" aria-label="Choose a prompt">
    {#each items as it, i (it.prompt)}
      <button type="button" class="rg-pill" aria-pressed={which === i} data-testid={`rg-prompt-${i}`} onclick={() => (which = i)}>{it.prompt}</button>
    {/each}
  </div>
  <p class="rg-title">Read the stream after <span class="rg-sub">(the last token is “{item.tokens[item.tokens.length - 1].trim()}”)</span></p>
  <div class="rg-row rg-nav">
    <button type="button" class="btn btn-small" data-testid="rg-back" aria-disabled={block === 0} onclick={() => setBlock(block - 1)}>← Earlier</button>
    <button type="button" class="btn btn-small" data-testid="rg-next" aria-disabled={block === 12} onclick={() => setBlock(block + 1)}>Later →</button>
    <span class="rg-sub" data-testid="rg-which">{label(block)}</span>
  </div>
  <ol class="rg-list" role="group" aria-label="Lens guesses after each block" onkeydown={onKey}>
    {#each rows as r (r.k)}
      <li>
        <button type="button" class="rg-line" class:now={r.k === block} class:past={r.k < block} aria-pressed={r.k === block} aria-label={`${label(r.k)}: ${r.top.map((t) => `${t[0].trim()} ${fmt(t[1] * 100, 0)} percent`).join(', ')}`} data-testid={`rg-row-${r.k}`} onclick={() => setBlock(r.k)}>
          <span class="rg-k">{r.k === 0 ? 'in' : r.k}</span>
          <span class="rg-top" data-testid={`rg-top-${r.k}`}>{show(r.top[0][0])} <span class="rg-p">{fmt(r.top[0][1] * 100, 0)}%</span></span>
          <span class="rg-rest">{r.top.slice(1).map((t) => `${show(t[0])} ${fmt(t[1] * 100, 0)}%`).join(' · ')}</span>
        </button>
      </li>
    {/each}
  </ol>
  <p class="rg-hint" data-testid="rg-norm">At the selected point the stream’s length is {rows[block].norm.toFixed(1)}.</p>
  <p class="rg-hint">GPT-2 small (124M, MIT licence), run once on a computer; ␣ is a leading space. Each row applies the final LayerNorm and the unembedding to the stream after that block, at the last token. The top row of the list is the embedding alone; the bottom row is the model’s real output.</p>
</div>

<style>
  .rg { max-width: 32rem; margin-inline: auto; }
  .rg button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .rg-title { margin: 0.7rem 0 0.3rem; font-size: 0.88rem; font-weight: 600; }
  .rg-sub { font-weight: 400; color: var(--text-muted); font-size: 0.8rem; }
  .rg-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
  .rg-pill { min-height: 44px; padding: 0.2rem 0.6rem; font: 600 0.78rem var(--font-body, inherit); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; text-align: left; }
  .rg-pill[aria-pressed='true'] { background: var(--c-value); border-color: var(--c-value); color: #fff; }
  .rg :global(.btn[aria-disabled='true']) { opacity: 0.5; cursor: not-allowed; }
  .rg-list { list-style: none; margin: 0.5rem 0 0; padding: 0; display: grid; gap: 2px; }
  .rg-line { display: grid; grid-template-columns: 1.6rem 6.4rem 1fr; align-items: baseline; gap: 0.3rem; width: 100%; min-height: 36px; padding: 0.15rem 0.4rem; text-align: left; font: 0.8rem var(--font-mono); color: var(--text); background: var(--bg-elev); border: 1px solid var(--border); border-radius: 4px; cursor: pointer; }
  .rg-line.past { border-color: var(--c-value); }
  .rg-line.now { background: var(--c-value); border-color: var(--c-value); color: #fff; }
  .rg-k { color: inherit; opacity: 0.75; }
  .rg-top { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .rg-p { font-weight: 400; }
  .rg-rest { font-size: 0.68rem; opacity: 0.85; overflow-wrap: anywhere; }
  .rg-hint { margin: 0.5rem 0 0; font-size: 0.78rem; color: var(--text-muted); }
</style>
