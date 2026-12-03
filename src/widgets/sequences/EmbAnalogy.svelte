<script lang="ts">
  // P6.4 widget 2: "a is to b as c is to ?" with word vectors. The answer vector is b - a + c (every vector scaled to
  // length 1 first), and the answer is the word with the largest cosine to it. By the usual rule the three input words
  // are left out; the toggle lets them back in.
  import { GROUPS, WORDS, INDEX, V, analogy } from './embFns';

  type Full = { analogies: Record<string, { excl: [string, number][]; incl: [string, number][] }> };
  const PRESETS: [string, string, string][] = [
    ['man', 'king', 'woman'], ['france', 'paris', 'italy'], ['walk', 'walked', 'swim'], ['big', 'bigger', 'small'],
    ['germany', 'berlin', 'japan'], ['man', 'uncle', 'woman'], ['man', 'doctor', 'woman'], ['man', 'programmer', 'woman'],
  ];
  let a = $state('man');
  let b = $state('king');
  let c = $state('woman');
  let exclude = $state(true);
  let full = $state.raw<Full | null>(null);
  let failed = $state(false);
  const c2 = (x: number) => (Math.abs(x) < 0.005 ? 0 : x).toFixed(2).replace('-', '−');

  const key = $derived(`${a}|${b}|${c}`);
  const hits = $derived(analogy(INDEX.get(a)!, INDEX.get(b)!, INDEX.get(c)!, 5, exclude).map((h) => ({ w: WORDS[h.id], c: h.cos })));
  const isPreset = $derived(PRESETS.some((p) => p.join('|') === key));
  const fullHits = $derived(full && full.analogies[key] ? (exclude ? full.analogies[key].excl : full.analogies[key].incl) : null);
  const inputs = $derived(new Set([a, b, c]));

  $effect(() => {
    if (isPreset && !full && !failed) {
      import('./embFull.json').then((m) => { full = (m as unknown as { default: Full }).default; }).catch(() => { failed = true; });
    }
  });
  function preset(p: [string, string, string]) { [a, b, c] = p; }
</script>

<div class="widget emb" data-testid="emb-an-root" data-key={key} data-exclude={exclude} data-top={hits[0]?.w ?? ''}>
  <label class="pick ex"><span class="lab">Example</span>
    <select data-testid="emb-an-preset" value={isPreset ? key : ''} onchange={(e) => { if (e.currentTarget.value) preset(e.currentTarget.value.split('|') as [string, string, string]); }}>
      <option value="" disabled>choose an example…</option>
      {#each PRESETS as p (p.join('|'))}<option value={p.join('|')}>{p[0]} : {p[1]} :: {p[2]}</option>{/each}
    </select>
  </label>
  <div class="q">
    {#each [['a', 0], ['b', 1], ['c', 2]] as [id, n] (id)}
      <label class="pick"><span class="lab">{n === 0 ? 'a' : n === 1 ? 'b' : 'c'}</span>
        <select data-testid={`emb-an-${id}`} value={n === 0 ? a : n === 1 ? b : c} onchange={(e) => { const v = e.currentTarget.value; if (n === 0) a = v; else if (n === 1) b = v; else c = v; }}>
          {#each GROUPS as g (g.key)}
            <optgroup label={g.label}>{#each g.words as w (w)}<option value={w}>{w}</option>{/each}</optgroup>
          {/each}
        </select>
      </label>
    {/each}
  </div>
  <p class="sentence" data-testid="emb-an-sentence"><b>{a}</b> is to <b>{b}</b> as <b>{c}</b> is to <b>?</b></p>
  <p class="formula">Answer vector = <span class="v">v({b})</span> − <span class="v">v({a})</span> + <span class="v">v({c})</span>, then the nearest words by cosine.</p>
  <div class="widget-row" role="group" aria-label="Input words">
    <span class="lab">The three input words</span>
    <button type="button" class="btn btn-small" class:active={exclude} aria-pressed={exclude} data-testid="emb-an-excl" onclick={() => (exclude = true)}>Left out</button>
    <button type="button" class="btn btn-small" class:active={!exclude} aria-pressed={!exclude} data-testid="emb-an-incl" onclick={() => (exclude = false)}>Allowed as answers</button>
  </div>
  <p class="h">Among the {V} words on this page</p>
  <ol class="near" data-testid="emb-an-list" aria-label={`Best answers among ${V} words`}>
    {#each hits as h (h.w)}
      <li data-word={h.w} data-cos={h.c.toFixed(2)}><span class="w">{h.w}</span>{#if inputs.has(h.w)}<span class="tag">input word</span>{/if}<span class="cs">{c2(h.c)}</span></li>
    {/each}
  </ol>
  {#if fullHits}
    <p class="h">Among all 400,000 words (precomputed from the full file)</p>
    <ol class="near" data-testid="emb-an-full-list" aria-label="Best answers among 400,000 words">
      {#each fullHits as h (h[0])}
        <li data-word={h[0]} data-cos={h[1].toFixed(2)}><span class="w">{h[0]}</span>{#if inputs.has(h[0])}<span class="tag">input word</span>{/if}<span class="cs">{c2(h[1])}</span></li>
      {/each}
    </ol>
  {:else if isPreset && !failed}
    <p class="widget-hint">Loading the 400,000-word answers…</p>
  {:else}
    <p class="widget-hint">The 400,000-word answers are precomputed for the eight example questions only. Pick one of them to compare.</p>
  {/if}
  <p class="widget-hint">Cosine between the answer vector and the word. The page words are a sample, so the best page word can differ from the best of 400,000.</p>
</div>

<style>
  .emb .lab { font-size: 0.85rem; font-weight: 600; color: var(--text-muted); }
  .emb .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .emb .btn:focus-visible, .emb select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .q { display: flex; flex-wrap: wrap; gap: 0.4rem 0.8rem; margin: 0.4rem 0; }
  .pick { display: flex; align-items: center; gap: 0.4rem; }
  .pick select { min-height: 44px; font: inherit; padding: 0 0.3rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); width: 7.5rem; }
  .pick.ex select { width: auto; max-width: 70%; }
  .sentence { margin: 0.3rem 0; font-size: 1.05rem; }
  .formula { margin: 0.2rem 0 0.5rem; font-size: 0.88rem; color: var(--text-muted); }
  .v { color: var(--c-value); font-weight: 600; }
  .h { margin: 0.6rem 0 0.1rem; font-size: 0.85rem; font-weight: 700; }
  .near { list-style: none; margin: 0.2rem 0; padding: 0; }
  .near li { display: flex; align-items: center; gap: 0.5rem; padding: 0.2rem 0; border-bottom: 1px solid var(--border); font-size: 0.92rem; }
  .w { font-weight: 700; overflow-wrap: anywhere; }
  .tag { font-size: 0.72rem; font-weight: 700; padding: 0 0.35rem; border: 1px solid var(--c-bad); color: var(--c-bad); border-radius: 4px; white-space: nowrap; }
  .cs { margin-left: auto; font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.8rem; color: var(--text-muted); }
  :global(html[data-lite='true']) .emb * { transition: none; animation: none; }
</style>
