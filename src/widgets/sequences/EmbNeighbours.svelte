<script lang="ts">
  // P6.4 widget 1: nearest neighbours by cosine in a real pretrained space (GloVe glove.6B, 50 numbers per word).
  // Two searches: among the words shipped with the page, or among all 400,000 words (precomputed, loaded on request).
  import { GROUPS, WORDS, INDEX, V, HAND, neighbours } from './embFns';

  type Full = { neighbours: Record<string, [string, number][]> };
  const N = 8;
  let word = $state('frog');
  let mode = $state<'page' | 'full'>('page');
  let full = $state.raw<Full | null>(null);
  let loading = $state(false);
  let failed = $state(false);
  const c2 = (x: number) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('-', '−');

  const list = $derived.by(() => {
    if (mode === 'full' && full) return (full.neighbours[word] ?? []).map(([w, c]) => ({ w, c, onPage: INDEX.has(w) }));
    return neighbours(INDEX.get(word)!, N).map((h) => ({ w: WORDS[h.id], c: h.cos, onPage: true }));
  });

  async function setMode(m: 'page' | 'full') {
    if (m === 'full' && !full) {
      if (loading) return;
      loading = true; failed = false;
      try { full = ((await import('./embFull.json')) as { default: Full }).default; }
      catch { failed = true; loading = false; return; }
      loading = false;
    }
    mode = m;
  }
</script>

<div class="widget emb" data-testid="emb-nn-root" data-word={word} data-mode={mode} data-top={list[0]?.w ?? ''}>
  <label class="pick">Word
    <select data-testid="emb-nn-select" value={word} onchange={(e) => (word = e.currentTarget.value)}>
      {#each GROUPS as g (g.key)}
        <optgroup label={g.label}>{#each g.words as w (w)}<option value={w}>{w}</option>{/each}</optgroup>
      {/each}
    </select>
  </label>
  <div class="widget-row" role="group" aria-label="Which words to search">
    <span class="lab">Search among</span>
    <button type="button" class="btn btn-small" class:active={mode === 'page'} aria-pressed={mode === 'page'} data-testid="emb-nn-page" onclick={() => setMode('page')}>{V} words on this page</button>
    <button type="button" class="btn btn-small" class:active={mode === 'full'} aria-pressed={mode === 'full'} data-testid="emb-nn-full" onclick={() => setMode('full')}>{loading ? 'Loading…' : 'All 400,000 words (34 KB)'}</button>
  </div>
  {#if failed}<p class="status" role="alert">The 400,000-word lists could not be loaded. The page search still works.</p>{/if}
  <ol class="near" data-testid="emb-nn-list" aria-label={`Nearest words to ${word} by cosine, ${mode === 'full' ? 'among 400,000 words' : `among ${V} words`}`}>
    {#each list as n (n.w)}
      <li data-word={n.w} data-cos={n.c.toFixed(2)}>
        <span class="w">{n.w}</span>
        <span class="bar" aria-hidden="true"><i style={`width:${Math.max(0, Math.min(1, n.c)) * 100}%`}></i></span>
        <span class="cs">{c2(n.c)}</span>
      </li>
    {/each}
  </ol>
  <p class="widget-hint">The word itself is never listed. Neighbours reflect the news and encyclopedia text GloVe was trained on. Among the {V} page words the neighbours can be weaker than among all 400,000; those lists exist for the {HAND.length} words in the menu.</p>
</div>

<style>
  .emb .lab { font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .emb .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .emb .btn:focus-visible, .emb select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .pick { display: flex; align-items: center; gap: 0.5rem; font-size: 0.85rem; font-weight: 600; margin: 0.2rem 0 0.4rem; }
  .pick select { min-height: 44px; font: inherit; padding: 0 0.4rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); max-width: 60%; }
  .near { list-style: none; margin: 0.4rem 0; padding: 0; }
  .near li { display: grid; grid-template-columns: 7.2rem 1fr 3rem; align-items: center; gap: 0.5rem; padding: 0.2rem 0; border-bottom: 1px solid var(--border); font-size: 0.92rem; }
  .w { font-weight: 700; overflow-wrap: anywhere; }
  .bar { display: block; height: 0.6rem; background: var(--border); border-radius: 3px; overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--c-value); }
  .cs { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.8rem; color: var(--text-muted); text-align: right; }
  .status { margin: 0.3rem 0; font-size: 0.9rem; color: var(--c-bad); }
  :global(html[data-lite='true']) .emb * { transition: none; animation: none; }
</style>
