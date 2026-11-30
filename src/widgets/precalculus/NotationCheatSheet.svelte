<script lang="ts">
  // P1.A4: searchable, filterable, printable notation cheat sheet.
  import { onMount, tick } from 'svelte';
  import { CATS, ENTRIES, type Cat } from './notationData';

  let cat = $state<Cat | 'all'>('all');
  let q = $state('');
  let openSet = $state<Set<string>>(new Set());
  let allOpen = $state(false);

  const key = (e: { sym: string; cat: string }) => e.cat + ':' + e.sym;
  const shown = $derived(
    ENTRIES.filter((e) => {
      if (cat !== 'all' && e.cat !== cat) return false;
      const s = q.trim().toLowerCase();
      if (!s) return true;
      return (e.sym + ' ' + e.say + ' ' + e.mean + ' ' + e.ex).toLowerCase().includes(s);
    }),
  );
  const isOpen = (e: { sym: string; cat: string }) => allOpen || openSet.has(key(e));
  function toggle(e: { sym: string; cat: string }) {
    const n = new Set(openSet);
    if (n.has(key(e))) n.delete(key(e)); else n.add(key(e));
    openSet = n;
  }
  const catName = (c: string) => CATS.find((x) => x.id === c)!.name;

  async function printSheet() {
    cat = 'all';
    q = '';
    await tick();
    document.body.classList.add('ns-printing');
    window.print();
  }
  onMount(() => {
    const off = () => document.body.classList.remove('ns-printing');
    const on = () => document.body.classList.add('ns-printing');
    window.addEventListener('afterprint', off);
    window.addEventListener('beforeprint', on);
    return () => { window.removeEventListener('afterprint', off); window.removeEventListener('beforeprint', on); off(); };
  });
</script>

<div class="widget ns">
  <p class="widget-title">Notation cheat sheet</p>
  <div class="noprint">
    <label class="search">
      <span class="lbl">Search symbols, words or examples</span>
      <input type="search" bind:value={q} placeholder="try: argmax, ∈, learning rate" data-testid="ns-search" />
    </label>
    <div class="row" role="group" aria-label="Filter by category">
      <button type="button" class="btn btn-small" aria-pressed={cat === 'all'} onclick={() => (cat = 'all')}>All</button>
      {#each CATS as c}
        <button type="button" class="btn btn-small" aria-pressed={cat === c.id} onclick={() => (cat = c.id)}>{c.name}</button>
      {/each}
    </div>
    <div class="row ctl">
      <button type="button" class="btn btn-small" aria-pressed={allOpen} onclick={() => (allOpen = !allOpen)}>{allOpen ? 'Collapse all' : 'Expand all'}</button>
      <button type="button" class="btn btn-small btn-primary" onclick={printSheet}>Print the full sheet</button>
    </div>
    <p class="count" data-testid="ns-count" aria-live="polite">{shown.length} of {ENTRIES.length} symbols. Tap a symbol to see its meaning.</p>
  </div>

  <h3 class="print-title">Machine learning notation cheat sheet</h3>
  <ul class="list" data-testid="ns-list">
    {#each shown as e (key(e))}
      <li class="item" class:open={isOpen(e)}>
        <button type="button" class="head" aria-expanded={isOpen(e)} onclick={() => toggle(e)}>
          <span class="sym">{e.sym}</span>
          <span class="say">{e.say}</span>
          <span class="tag">{catName(e.cat)}</span>
        </button>
        <div class="detail">
          <p><strong>Read aloud:</strong> {e.say}</p>
          <p><strong>Meaning:</strong> {e.mean}</p>
          {#if e.ex}<p class="ex"><strong>Example:</strong> {e.ex}</p>{/if}
        </div>
      </li>
    {/each}
  </ul>
  {#if shown.length === 0}<p class="empty">No symbol matches. Try a shorter word.</p>{/if}
  <p class="print-note">Notation differs between authors and papers: always check the definitions near the formula.</p>
</div>

<style>
  .search { display: block; margin: 0 0.25rem 0.5rem; }
  .lbl { display: block; font-size: 0.82rem; color: var(--text-muted); margin-bottom: 0.2rem; }
  input[type='search'] { width: 100%; box-sizing: border-box; font: inherit; padding: 0.55rem 0.6rem; min-height: 44px; border: 2px solid var(--border); border-radius: var(--radius); background: var(--bg); color: var(--text); }
  .row { display: flex; flex-wrap: wrap; gap: 0.4rem; margin: 0 0.25rem 0.4rem; }
  .row button[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--bg); }
  .count { font-size: 0.85rem; color: var(--text-muted); margin: 0.2rem 0.25rem 0.5rem; }
  .list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.35rem; }
  .item { border: 1px solid var(--border); border-radius: var(--radius); overflow: hidden; }
  .head { display: grid; grid-template-columns: minmax(5.5rem, 8rem) 1fr; gap: 0.1rem 0.6rem; align-items: baseline; width: 100%; text-align: left; font: inherit; background: transparent; color: var(--text); border: 0; padding: 0.55rem 0.7rem; min-height: 44px; cursor: pointer; }
  .head:hover { background: var(--bg-sunken); }
  .sym { font-family: var(--font-mono); font-weight: 700; color: var(--c-value); overflow-wrap: anywhere; }
  .say { font-size: 0.9rem; }
  .tag { grid-column: 2; font-size: 0.72rem; color: var(--text-muted); }
  .detail { display: none; padding: 0.1rem 0.8rem 0.7rem; font-size: 0.9rem; background: var(--bg-sunken); }
  .detail p { margin: 0.3rem 0; }
  .item.open .detail { display: block; }
  .ex { font-family: var(--font-mono); font-size: 0.85rem; overflow-wrap: anywhere; }
  .empty { margin: 0.6rem 0.25rem; }
  .print-title, .print-note { display: none; }

  @media print {
    :global(body.ns-printing *) { visibility: hidden; }
    :global(body.ns-printing .ns), :global(body.ns-printing .ns *) { visibility: visible; }
    :global(body.ns-printing .ns) { position: absolute; left: 0; top: 0; width: 100%; border: 0; box-shadow: none; background: #fff; color: #000; }
    .noprint, .widget-title { display: none !important; }
    .print-title, .print-note { display: block; }
    .print-title { margin: 0 0 0.5rem; font-size: 14pt; }
    .print-note { font-size: 9pt; margin-top: 0.5rem; }
    .detail { display: block !important; background: #fff; padding: 0 0.4rem 0.3rem; font-size: 9pt; }
    .item { break-inside: avoid; border-color: #999; }
    .list { display: block; columns: 2; column-gap: 1rem; }
    .item { margin-bottom: 0.3rem; }
    .head { padding: 0.2rem 0.4rem; min-height: 0; color: #000; }
    .sym { color: #000; }
    .tag { display: none; }
  }
</style>
