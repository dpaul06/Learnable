<script lang="ts">
  // P6.2 second widget: perplexity of n-gram models of Alice's Adventures in Wonderland on the text they were counted
  // from (first 80%) and on held-out text (last 20%), with no smoothing, add-k smoothing or interpolation.
  // Teaches what the generator cannot: zero probabilities make held-out perplexity infinite, add-k with a large k is
  // worse than a small k, and training perplexity says little about new text.
  import { onMount } from 'svelte';
  import Slider from '../kit/Slider.svelte';
  import { loadAlice, perplexity, unseenShare, K_GRID, LAM_GRID, type AliceData, type Method } from './ngramFns';

  let order = $state(2);
  let kind = $state<'mle' | 'addk' | 'interp'>('addk');
  let kIdx = $state(2);
  let lamIdx = $state(6);
  let data = $state<AliceData | null>(null);
  let err = $state('');

  onMount(async () => {
    try { data = await loadAlice(); } catch { err = 'The Alice data could not be loaded. Reload the page to try again.'; }
  });

  const method = $derived<Method>(kind === 'mle' ? { kind: 'mle' } : kind === 'addk' ? { kind: 'addk', k: K_GRID[kIdx] } : { kind: 'interp', lam: LAM_GRID[lamIdx] });
  const res = $derived(data ? { train: perplexity(data.model, order, data.train, method), test: perplexity(data.model, order, data.test, method), unseen: unseenShare(data.model, order, data.test) } : null);
  const V = $derived(data ? data.model.V : 1283);

  const LOGMAX = Math.log10(2000);
  const width = (p: number | null) => (p === null ? 100 : Math.min(100, Math.max(1, (Math.log10(Math.max(p, 1)) / LOGMAX) * 100)));
  const show = (p: number | null) => (p === null ? 'infinite' : p >= 100 ? Math.round(p).toLocaleString('en-US') : p.toFixed(1));
  const pct = (p: number) => (p * 100).toFixed(1) + '%';
  const methodName = $derived(kind === 'mle' ? 'no smoothing' : kind === 'addk' ? `add-k, k = ${K_GRID[kIdx]}` : `interpolation, weight ${LAM_GRID[lamIdx]}`);
</script>

<div class="widget np" data-testid="np-root" data-order={order} data-kind={kind} data-par={kind === 'addk' ? K_GRID[kIdx] : kind === 'interp' ? LAM_GRID[lamIdx] : 0} data-train={res ? (res.train === null ? 'inf' : res.train) : ''} data-test={res ? (res.test === null ? 'inf' : res.test) : ''} data-unseen={res ? res.unseen : ''}>
  <div class="widget-row" role="group" aria-label="Order of the model">
    {#each [1, 2, 3] as n (n)}
      <button type="button" class="btn btn-small" class:active={order === n} aria-pressed={order === n} data-testid={`np-o-${n}`} onclick={() => (order = n)}>{['Unigram', 'Bigram', 'Trigram'][n - 1]}</button>
    {/each}
  </div>
  <div class="widget-row" role="group" aria-label="Smoothing method">
    <button type="button" class="btn btn-small" class:active={kind === 'mle'} aria-pressed={kind === 'mle'} data-testid="np-m-mle" onclick={() => (kind = 'mle')}>None (counts only)</button>
    <button type="button" class="btn btn-small" class:active={kind === 'addk'} aria-pressed={kind === 'addk'} data-testid="np-m-addk" onclick={() => (kind = 'addk')}>Add-k</button>
    <button type="button" class="btn btn-small" class:active={kind === 'interp'} aria-pressed={kind === 'interp'} data-testid="np-m-interp" onclick={() => (kind = 'interp')}>Interpolate</button>
  </div>
  {#if kind === 'addk'}
    <Slider label="k (pseudo-count)" bind:value={kIdx} min={0} max={K_GRID.length - 1} step={1} digits={0} format={(v) => String(K_GRID[v])} />
  {:else if kind === 'interp'}
    <Slider label="Weight of the highest order" bind:value={lamIdx} min={0} max={LAM_GRID.length - 1} step={1} digits={0} format={(v) => String(LAM_GRID[v])} />
    {#if order === 1}<p class="note">A unigram model has no lower order to mix with, so nothing changes.</p>{/if}
  {/if}

  {#if err}<p class="err" role="alert">{err}</p>
  {:else if !res}<p class="note" role="status">Loading the Alice counts (about 82 KB)…</p>
  {:else}
    <div class="bars" role="group" aria-label={`Perplexity of the ${['unigram', 'bigram', 'trigram'][order - 1]} model with ${methodName}`}>
      <div class="row"><span class="wd">Uniform guess</span><span class="bar"><i class="u" style={`width:${width(V)}%`}></i></span><span class="pv" data-testid="np-uniform">{V.toLocaleString('en-US')}</span></div>
      <div class="row"><span class="wd">Training text</span><span class="bar"><i class="tr" style={`width:${width(res.train)}%`}></i></span><span class="pv" data-testid="np-train">{show(res.train)}</span></div>
      <div class="row"><span class="wd">Held-out text</span><span class="bar"><i class="te" class:inf={res.test === null} style={`width:${width(res.test)}%`}></i></span><span class="pv" data-testid="np-test">{show(res.test)}</span></div>
    </div>
    <p class="read" data-testid="np-read">{#if res.test === null}A token of the held-out text has probability <b>0</b> under this model, so its perplexity is infinite.{' '}{/if}Held-out tokens whose {order === 1 ? 'word' : order === 2 ? 'word pair' : 'word triple'} never occurs in the training text: <b data-testid="np-unseen">{pct(res.unseen)}</b>.</p>
  {/if}
  <p class="widget-hint">Log scale. A hatched bar with the word infinite means a held-out token has probability zero. The first two tokens of each text are not scored. Best values read off this text are optimistic: the lesson picks them on one half and reports the other. <b>&lt;unk&gt;</b> is predicted like any word; the held-out text has more of it (9.1% against 3.6%).</p>
</div>

<style>
  .np .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .np .btn:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .note, .read { margin: 0.45rem 0; font-size: 0.9rem; }
  .note { color: var(--text-muted); }
  .err { color: var(--c-bad); font-size: 0.9rem; }
  .bars { display: grid; gap: 6px; margin-top: 0.5rem; }
  .row { display: grid; grid-template-columns: 6.4rem minmax(2rem, 1fr) 4.3rem; align-items: center; gap: 0.4rem; font-size: 0.85rem; }
  .wd { white-space: nowrap; }
  .bar { display: block; height: 16px; background: var(--c-grid); border-radius: 3px; overflow: hidden; }
  .bar i { display: block; height: 100%; }
  .bar .u { background: var(--c-neutral); }
  .bar .tr { background: var(--c-value); }
  .bar .te { background: var(--c-second); }
  .bar .te.inf { background: repeating-linear-gradient(45deg, var(--c-second) 0 6px, transparent 6px 10px); }
  .pv { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.8rem; text-align: right; white-space: nowrap; }
  :global(html[data-lite='true']) .np * { transition: none; animation: none; }
</style>
