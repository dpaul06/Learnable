<script lang="ts">
  // P6.10 signature widget: generate names from the trained character-level GRU, in the browser, with a temperature.
  // The random numbers come from a seeded generator (mulberry32), so a seed and a temperature give the same names (in the same browser).
  import { mulberry32 } from '../probability/dice';
  import Slider from '../kit/Slider.svelte';
  import {
    loadModel, loadNames, logitsAfter, nameLogProb, sampleName, softmaxT, MAX_LEN,
    type CharlmModel, type Sample,
  } from './charlmFns';

  const COUNT = 10;
  const BIG = 1000;
  const TEMPS = [0, 0.5, 1, 1.5];

  let model = $state<CharlmModel | null>(null);
  let err = $state('');
  let T = $state(1);
  let seed = $state(1);
  let prefix = $state('ma');
  let lists = $state<{ train: Set<string>; held: Set<string> } | null>(null);
  let listLoading = $state(false);
  let big = $state<{ T: number; seed: number; train: number; held: number; fresh: number; distinct: number } | null>(null);
  let counting = $state(false);
  let sampleBtn: HTMLButtonElement | undefined = $state();

  $effect(() => {
    loadModel().then((m) => (model = m)).catch(() => (err = 'The model could not be loaded. Reload the page and try again.'));
  });

  const samples = $derived.by<Sample[]>(() => {
    if (!model) return [];
    const rng = mulberry32(seed);
    return Array.from({ length: COUNT }, () => sampleName(model!, T, rng));
  });

  const clean = $derived(prefix.toLowerCase().replace(/[^a-z]/g, '').slice(0, 12));
  const bars = $derived.by(() => {
    if (!model) return null;
    const ids = [...clean].map((c) => model!.vocab.indexOf(c));
    const p = softmaxT(logitsAfter(model, ids), T);
    const order = [...Array(p.length).keys()].sort((a, b) => p[b] - p[a] || a - b);
    return { p, rows: order.slice(0, 8), rest: order.slice(8).reduce((s, i) => s + p[i], 0), restN: order.length - 8 };
  });

  const tag = (name: string) => (!lists ? '' : lists.train.has(name) ? 'train' : lists.held.has(name) ? 'held' : 'new');
  const tagText = { train: 'in the training list', held: 'in the held-out list', new: 'not in either list' } as const;
  const oneIn = (logp: number) => Math.round(Math.exp(-logp)).toLocaleString('en-US');
  const pf = (p: number) => (p > 0 && p < 0.0005 ? '<0.001' : p.toFixed(3));
  const pct = (x: number) => (100 * x).toFixed(1) + '%';
  const tLabel = (v: number) => (v === 0 ? '0 (greedy)' : v.toFixed(1));

  function setT(v: number) {
    T = Math.min(2, Math.max(0, Math.round(v * 10) / 10));
    big = null;
  }
  function setSeed(v: number) {
    seed = Number.isFinite(v) ? Math.min(99999, Math.max(0, Math.floor(Math.abs(v)))) : 1;
    big = null;
  }
  function newSamples() {
    seed = seed >= 99999 ? 1 : seed + 1;
    big = null;
    sampleBtn?.focus();
  }
  function addLetter(i: number) {
    if (i > 0 && clean.length < 12) prefix = clean + model!.vocab[i];
  }
  async function loadLists() {
    listLoading = true;
    err = '';
    try {
      lists = await loadNames();
    } catch {
      err = 'The name lists could not be loaded. Check the connection and try again.';
    }
    listLoading = false;
  }
  async function countBig() {
    if (!model || !lists || counting) return;
    counting = true;
    const rng = mulberry32(seed);
    const T0 = T;
    const seen = new Set<string>();
    let tr = 0, ho = 0;
    for (let i = 0; i < BIG; i++) {
      const s = sampleName(model, T0, rng).name;
      seen.add(s);
      if (lists.train.has(s)) tr++;
      else if (lists.held.has(s)) ho++;
      if (i % 100 === 99) await new Promise((r) => setTimeout(r, 0));
    }
    big = { T: T0, seed, train: tr / BIG, held: ho / BIG, fresh: (BIG - tr - ho) / BIG, distinct: seen.size };
    counting = false;
  }
  const typedLp = $derived(model && clean ? nameLogProb(model, clean) : null);
</script>

<div class="widget cl" data-testid="cl-root" data-t={T} data-seed={seed} data-names={JSON.stringify(samples.map((s) => s.name))} data-prefix={clean} data-ready={model ? 1 : 0} data-lists={lists ? 1 : 0}>
  {#if err}<p class="err" role="alert">{err}</p>{/if}
  {#if !model && !err}<p class="note" data-testid="cl-loading">Loading the model (about 89 KB)…</p>{/if}

  <Slider label="Temperature T" bind:value={T} min={0} max={2} step={0.1} format={tLabel} oninput={() => { T = Math.round(T * 10) / 10; big = null; }} />
  <div class="widget-row" role="group" aria-label="Temperature presets">
    {#each TEMPS as v (v)}
      <button type="button" class="btn btn-small" class:active={T === v} aria-pressed={T === v} data-testid={`cl-t-${v}`} onclick={() => setT(v)}>{v === 0 ? 'Greedy' : v}</button>
    {/each}
    <label class="seed">Seed <input type="number" min="0" max="99999" step="1" value={seed} data-testid="cl-seed" onchange={(e) => setSeed(e.currentTarget.valueAsNumber)} /></label>
    <button type="button" class="btn btn-small btn-primary" data-testid="cl-new" bind:this={sampleBtn} onclick={newSamples}>New samples</button>
  </div>

  <ol class="names" data-testid="cl-names" aria-label="Ten generated names">
    {#each samples as s, i (i)}
      <li data-testid="cl-name" data-name={s.name} data-tag={tag(s.name)}>
        <span class="nm">{s.name === '' ? '(empty)' : s.name}</span>
        {#if tag(s.name)}<span class={`chip ${tag(s.name)}`} data-testid="cl-chip"><span aria-hidden="true">{tag(s.name) === 'train' ? '●' : tag(s.name) === 'held' ? '◆' : '○'}</span> {tagText[tag(s.name) as 'train' | 'held' | 'new']}</span>{/if}
        <span class="odds" data-testid="cl-odds">{s.name === '' ? '' : `model: 1 in ${oneIn(s.logp)}`}</span>
      </li>
    {/each}
  </ol>

  {#if !lists}
    <div class="widget-row">
      <button type="button" class="btn btn-small" data-testid="cl-load" disabled={listLoading} onclick={loadLists}>{listLoading ? 'Loading…' : 'Mark names in the lists (211 KB download)'}</button>
    </div>
  {:else}
    <div class="widget-row">
      <button type="button" class="btn btn-small" data-testid="cl-count" disabled={counting} onclick={countBig}>{counting ? 'Counting…' : `Count ${BIG.toLocaleString('en-US')} samples`}</button>
    </div>
    {#if big}
      <p class="read" data-testid="cl-big">At T = {big.T === 0 ? '0 (greedy)' : big.T.toFixed(1)}, seed {big.seed}, in {BIG.toLocaleString('en-US')} names: <b data-testid="cl-big-train">{pct(big.train)}</b> are training names, <b data-testid="cl-big-held">{pct(big.held)}</b> are held-out names, <b data-testid="cl-big-new">{pct(big.fresh)}</b> are in neither list; {big.distinct.toLocaleString('en-US')} are different from each other.</p>
    {/if}
  {/if}

  <h4 class="sub">Next letter after a prefix, at this temperature</h4>
  <div class="widget-row">
    <label class="pre">Prefix <input type="text" maxlength="12" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={prefix} data-testid="cl-prefix" aria-describedby="cl-pre-help" /></label>
  </div>
  <p class="note" id="cl-pre-help">Letters a to z, at most 12. Press a bar to add that letter.</p>
  {#if bars && model}
    <div class="bars" data-testid="cl-bars" role="group" aria-label="Probability of each next character. Press a letter to add it to the prefix.">
      {#each bars.rows as i (i)}
        {#if i === 0}
          <div class="row end" data-testid="cl-row" data-ch="." data-p={bars.p[i]}><span class="wd">end</span><span class="bar"><i style={`width:${Math.max(bars.p[i] * 100, 0.5)}%`}></i></span><span class="pv">{pf(bars.p[i])}</span></div>
        {:else}
          <button type="button" class="row" data-testid="cl-row" data-ch={model.vocab[i]} data-p={bars.p[i]} aria-label={`${model.vocab[i]}: probability ${pf(bars.p[i])}. Press to add it.`} onclick={() => addLetter(i)}><span class="wd">{model.vocab[i]}</span><span class="bar"><i style={`width:${Math.max(bars.p[i] * 100, 0.5)}%`}></i></span><span class="pv">{pf(bars.p[i])}</span></button>
        {/if}
      {/each}
      <div class="row rest" data-testid="cl-rest"><span class="wd">{bars.restN} more</span><span class="bar"></span><span class="pv">{pf(bars.rest)}</span></div>
    </div>
    {#if typedLp !== null}<p class="read" data-testid="cl-typed">The model gives the whole name “{clean}” the probability 1 in <b>{oneIn(typedLp)}</b> (at T = 1).</p>{/if}
  {/if}
  <p class="widget-hint">In the same browser, the same seed and temperature give the same names. Names have at most {MAX_LEN} letters. Bars show the probabilities after dividing the scores by T; at T = 0 all of it is on one letter. Blue bars are values computed by the model.</p>
</div>

<style>
  .cl .widget-row .active { border-color: var(--accent); background: var(--accent-soft); }
  .cl .btn:focus-visible, .cl .row:focus-visible, .cl input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  .seed, .pre { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.85rem; font-weight: 600; }
  .seed input { width: 5.2rem; }
  .pre input { width: 11rem; font-family: var(--font-mono); }
  .seed input, .pre input { min-height: 36px; padding: 0 0.4rem; font-size: 0.9rem; border: 1px solid var(--border); border-radius: 6px; background: var(--bg); color: var(--text); }
  .names { margin: 0.6rem 0; padding: 0; list-style: none; display: grid; gap: 4px; counter-reset: n; }
  .names li { counter-increment: n; display: grid; grid-template-columns: 1.4rem minmax(5.2rem, 1fr) auto; grid-template-areas: 'i nm odds' '. chip chip'; align-items: baseline; column-gap: 0.4rem; row-gap: 0.1rem; padding: 0.3rem 0.5rem; border: 1px solid var(--border); border-radius: 8px; min-width: 0; }
  .names li::before { content: counter(n); grid-area: i; font-size: 0.75rem; color: var(--text-muted); text-align: right; }
  .nm { grid-area: nm; font-family: var(--font-mono); font-size: 1.05rem; font-weight: 600; overflow-wrap: anywhere; }
  .odds { grid-area: odds; font-size: 0.75rem; color: var(--text-muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
  .chip { grid-area: chip; font-size: 0.78rem; justify-self: start; padding: 0 0.4rem; border-radius: 999px; border: 1px solid var(--border); }
  .chip.train { color: var(--c-second); border-color: var(--c-second); }
  .chip.held { color: var(--c-good); border-color: var(--c-good); }
  .chip.new { color: var(--text-muted); }
  .sub { margin: 0.9rem 0 0.3rem; font-size: 0.95rem; }
  .read, .note { margin: 0.45rem 0; font-size: 0.88rem; overflow-wrap: anywhere; }
  .note { color: var(--text-muted); }
  .err { color: var(--c-bad); font-size: 0.9rem; }
  .bars { display: grid; gap: 3px; }
  .row { display: grid; grid-template-columns: 4.2rem minmax(2rem, 1fr) 3rem; align-items: center; gap: 0.4rem; width: 100%; min-height: 34px; padding: 0 0.4rem; font: inherit; font-size: 0.85rem; text-align: left; color: var(--text); background: transparent; border: 1px solid var(--border); border-radius: 6px; }
  button.row { cursor: pointer; }
  button.row:hover { background: var(--accent-soft); }
  .row.end, .row.rest { border-style: dashed; color: var(--text-muted); }
  .wd { font-family: var(--font-mono); white-space: nowrap; }
  .bar { display: block; height: 14px; background: var(--c-grid); border-radius: 3px; overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--c-value); }
  .pv { font-variant-numeric: tabular-nums; font-family: var(--font-mono); font-size: 0.78rem; text-align: right; white-space: nowrap; }
  :global(html[data-lite='true']) .cl * { transition: none; animation: none; }
</style>
